-- ============================================================
-- WorkSphere: schema export (READ-ONLY)
--
-- One SELECT. It changes nothing. It returns ONE cell (column
-- "schema_export") holding a replayable SQL script that describes
-- the live public schema: tables, constraints, indexes, functions,
-- triggers (including the auth.users trigger), RLS flags, policies
-- and every grant, plus comment lines for things that cannot be
-- replayed (default privileges, storage buckets, publications,
-- extensions, row counts).
--
-- Run it BEFORE any Phase 0 migration and save the cell to a file
-- OUTSIDE the OneDrive folder, e.g.
--   C:\WorkSphereBackups\2026-12-10\schema_before_phase0.sql
--
-- It is also the rollback source: supabase/rollback/undo_phase0.sql
-- re-applies the function, policy and grant sections from this file.
--
-- Known limits: identity or generated columns are flagged but not
-- reproduced; sequences, views and materialised views are not
-- covered (none existed at the 2026-12-05 audit); dashboard-level
-- settings (Auth providers, SMTP, API keys) are not in the database.
-- ============================================================
with
tables as (
  select c.oid,
         c.relname,
         c.relrowsecurity,
         c.relforcerowsecurity,
         c.relacl,
         c.relowner,
         format('%I.%I', n.nspname, c.relname) as qname
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
),
parts(sec, sub, stmt) as (

  -- 10 header and environment notes
  select 10, 0, '-- WorkSphere schema export generated ' || now()::text
  union all
  select 10, 1, '-- server_version ' || current_setting('server_version')
  union all
  select 10, 2, '-- extensions: ' || string_agg(extname || ' ' || extversion, ', ' order by extname)
  from pg_extension

  -- 20 tables
  union all
  select 20, 0,
    format('create table %s (%s);', t.qname,
      (select string_agg(
          format('%I %s%s%s',
                 a.attname,
                 format_type(a.atttypid, a.atttypmod),
                 coalesce(' default ' || pg_get_expr(d.adbin, d.adrelid), ''),
                 case when a.attnotnull then ' not null' else '' end),
          ', ' order by a.attnum)
       from pg_attribute a
       left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
       where a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped))
  from tables t
  union all
  select 20, 9, '-- WARNING identity or generated column on ' || t.qname || '.' || a.attname
  from tables t
  join pg_attribute a on a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped
  where a.attidentity <> '' or a.attgenerated <> ''

  -- 30 constraints: primary and unique first, then check, then foreign keys
  union all
  select 30,
         case con.contype when 'p' then 1 when 'u' then 2 when 'c' then 3 else 4 end,
         format('alter table %s add constraint %I %s;', t.qname, con.conname, pg_get_constraintdef(con.oid))
  from pg_constraint con
  join tables t on t.oid = con.conrelid
  where con.contype in ('p', 'u', 'c', 'f')

  -- 40 indexes not created by a primary key or unique constraint
  union all
  select 40, 0, i.indexdef || ';'
  from pg_indexes i
  where i.schemaname = 'public'
    and i.indexname not in (
      select conname from pg_constraint
      where connamespace = 'public'::regnamespace and contype in ('p', 'u'))

  -- 50 functions (complete CREATE OR REPLACE statements, with search_path settings)
  union all
  select 50, 0, pg_get_functiondef(p.oid) || ';'
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'

  -- 60 triggers on public tables and on auth.users
  union all
  select 60, 0, pg_get_triggerdef(tg.oid) || ';'
  from pg_trigger tg
  join tables t on t.oid = tg.tgrelid
  where not tg.tgisinternal
  union all
  select 60, 1, pg_get_triggerdef(tg.oid) || ';'
  from pg_trigger tg
  where tg.tgrelid = 'auth.users'::regclass and not tg.tgisinternal

  -- 70 row level security flags
  union all
  select 70, 0,
         format('alter table %s %s row level security;', t.qname,
                case when t.relrowsecurity then 'enable' else 'disable' end)
  from tables t
  union all
  select 70, 1, format('alter table %s force row level security;', t.qname)
  from tables t where t.relforcerowsecurity

  -- 80 policies
  union all
  select 80, 0,
    format('create policy %I on %s as %s for %s to %s%s%s;',
      pol.polname,
      t.qname,
      case when pol.polpermissive then 'permissive' else 'restrictive' end,
      case pol.polcmd when 'r' then 'select' when 'a' then 'insert' when 'w' then 'update'
                      when 'd' then 'delete' else 'all' end,
      case when pol.polroles = '{0}'::oid[] then 'public'
           else (select string_agg(r.rolname, ', ' order by r.rolname) from pg_roles r where r.oid = any (pol.polroles)) end,
      case when pol.polqual is not null
           then format(' using (%s)', pg_get_expr(pol.polqual, pol.polrelid)) else '' end,
      case when pol.polwithcheck is not null
           then format(' with check (%s)', pg_get_expr(pol.polwithcheck, pol.polrelid)) else '' end)
  from pg_policy pol
  join tables t on t.oid = pol.polrelid

  -- 90 table grants: reset, then grant exactly what exists today
  union all
  select 90, 0, format('revoke all on %s from public, anon, authenticated, service_role;', t.qname)
  from tables t
  union all
  select 90, 1,
         format('grant %s on %s to %s;',
                string_agg(a.privilege_type, ', ' order by a.privilege_type),
                t.qname,
                case when a.grantee = 0 then 'public' else a.grantee::regrole::text end)
  from tables t
  cross join lateral aclexplode(coalesce(t.relacl, acldefault('r', t.relowner))) a
  where a.grantee <> t.relowner
  group by t.qname, a.grantee

  -- 91 column grants
  union all
  select 91, 0,
         format('grant %s (%I) on %s to %s;',
                string_agg(a.privilege_type, ', ' order by a.privilege_type),
                att.attname,
                t.qname,
                case when a.grantee = 0 then 'public' else a.grantee::regrole::text end)
  from tables t
  join pg_attribute att on att.attrelid = t.oid and att.attacl is not null and not att.attisdropped
  cross join lateral aclexplode(att.attacl) a
  group by t.qname, att.attname, a.grantee

  -- 92 function grants (a missing ACL means the default: EXECUTE for PUBLIC)
  union all
  select 92, 0,
         format('revoke all on function %s from public, anon, authenticated, service_role;', p.oid::regprocedure)
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  union all
  select 92, 1,
         format('grant execute on function %s to %s;',
                p.oid::regprocedure,
                case when a.grantee = 0 then 'public' else a.grantee::regrole::text end)
  from pg_proc p
  cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
  where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
    and a.privilege_type = 'EXECUTE' and a.grantee <> p.proowner

  -- 95 settings that must be restored by hand
  union all
  select 95, 0,
         format('-- default privileges: owner=%s schema=%s objtype=%s acl=%s',
                d.defaclrole::regrole,
                case when d.defaclnamespace = 0 then '(global)' else d.defaclnamespace::regnamespace::text end,
                d.defaclobjtype, d.defaclacl)
  from pg_default_acl d
  union all
  select 95, 1, '-- schema public acl: ' || coalesce(n.nspacl::text, '(default)')
  from pg_namespace n where n.nspname = 'public'

  -- 96 storage and 97 publications (documentation only)
  union all
  select 96, 0,
         format('-- bucket %s public=%s file_size_limit=%s allowed_mime_types=%s',
                b.id, b.public, coalesce(b.file_size_limit::text, 'none'), coalesce(b.allowed_mime_types::text, 'none'))
  from storage.buckets b
  union all
  select 96, 1, '-- storage.objects policies: ' || count(*)::text
  from pg_policies where schemaname = 'storage'
  union all
  select 97, 0,
         format('-- publication %s tables: %s', p.pubname,
                coalesce((select string_agg(pt.schemaname || '.' || pt.tablename, ', ')
                          from pg_publication_tables pt where pt.pubname = p.pubname), '(none)'))
  from pg_publication p

  -- 98 row counts, to confirm a later restore is complete
  union all
  select 98, 0,
         format('-- rows %s: %s', t.qname,
                (xpath('/row/c/text()',
                       query_to_xml(format('select count(*) as c from %s', t.qname), false, true, '')))[1]::text)
  from tables t
)
select string_agg(stmt, E'\n' order by sec, sub, stmt) as schema_export
from parts;
