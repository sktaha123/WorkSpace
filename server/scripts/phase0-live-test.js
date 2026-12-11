/**
 * Phase 0 live integration test (stage F).
 *
 * Runs against the REAL Supabase project configured in server/.env.
 * It creates clearly named throwaway data ("P0 TEST <tag>", users
 * p0<role><tag>@example.com), starts the Express server on port 5055,
 * runs the T-tests from docs/phase-0-plan.md, then deletes everything it
 * created. Passwords are random, held in memory only, never printed.
 *
 *   $env:P0_LIVE_TEST = 'yes'; node scripts/phase0-live-test.js
 *
 * It lives in scripts/ (not test/) so `npm test` never runs it by accident.
 */
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

if (process.env.P0_LIVE_TEST !== 'yes') {
  console.error('Refusing to run: set P0_LIVE_TEST=yes to confirm this touches the live project.');
  process.exit(2);
}

const { supabaseAdmin, createAuthClient } = require('../config/supabase');
const { io: ioClient } = require(require.resolve('socket.io-client', {
  paths: [path.join(__dirname, '..', '..', 'client')],
}));

const PORT = 5055;
const BASE = `http://127.0.0.1:${PORT}`;
const SUPABASE_URL = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
const tag = crypto.randomBytes(3).toString('hex');

const results = [];
const record = (id, name, pass, detail = '') => {
  results.push({ id, name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  -> ' + detail : ''}`);
};
const check = async (id, name, fn) => {
  try {
    const out = await fn();
    if (out === true) record(id, name, true);
    else record(id, name, false, String(out));
  } catch (e) {
    record(id, name, false, 'threw: ' + e.message);
  }
};
const must = async (p) => {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const expectStatus = (res, ...codes) => (codes.includes(res.status) ? true : `status ${res.status} ${JSON.stringify(res.body).slice(0, 160)}`);

// ---------- HTTP helpers ----------
const api = async (token, method, url, body, form) => {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(BASE + url, { method, headers, body: payload });
  let parsed = null;
  const text = await res.text();
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: res.status, body: parsed };
};
const rest = async (token, method, p, body) => {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${p}`, {
    method,
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${token || ANON}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, text: await res.text() };
};

// ---------- fixtures ----------
const users = {};
const ids = { A: null, B: null };
const mkUser = async (key) => {
  const username = `p0${key}${tag}`.toLowerCase();
  const email = `${username}@example.com`;
  const password = crypto.randomBytes(18).toString('base64url') + 'Aa1!';
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { username, full_name: `P0 ${key}` },
  });
  if (error) throw new Error(`createUser ${key}: ${error.message}`);
  const { data: s, error: se } = await createAuthClient().auth.signInWithPassword({ email, password });
  if (se) throw new Error(`signIn ${key}: ${se.message}`);
  users[key] = { id: data.user.id, email, password, username, token: s.session.access_token };
};

const startServer = () => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  child.on('exit', (code) => reject(new Error(`server exited ${code}: ${log.slice(-400)}`)));
  const t0 = Date.now();
  (async function poll() {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return resolve({ child, getLog: () => log });
    } catch { /* not up yet */ }
    if (Date.now() - t0 > 20000) return reject(new Error('server did not start: ' + log.slice(-400)));
    setTimeout(poll, 300);
  })();
});

const connectSocket = (token) => new Promise((resolve) => {
  const s = ioClient(BASE, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false, timeout: 4000 });
  s.on('connect', () => resolve({ socket: s }));
  s.on('connect_error', (e) => { s.close(); resolve({ error: e.message }); });
});
const collect = (socket, event) => {
  const got = [];
  socket.on(event, (m) => got.push(m));
  return got;
};

async function seed() {
  for (const k of ['owner', 'admin', 'admin2', 'manager', 'emp1', 'emp2', 'outsider', 'sadmin', 'joiner']) await mkUser(k);
  const mkCompany = async (label, ownerKey) => (await must(supabaseAdmin.from('companies').insert({
    name: `P0 TEST ${tag} ${label}`, unique_id: `P0T-${tag}-${label}`, invite_code: `P0T${tag}${label}`.toUpperCase(),
    owner_id: users[ownerKey].id,
  }).select('id').single())).id;
  ids.A = await mkCompany('A', 'owner');
  ids.B = await mkCompany('B', 'outsider');

  const member = (company_id, key, role, department_id = null) =>
    ({ company_id, user_id: users[key].id, role, status: 'ACTIVE', department_id });
  const depA = await must(supabaseAdmin.from('departments').insert({ company_id: ids.A, name: 'P0 Dept One', manager_id: users.manager.id }).select('id').single());
  const depB = await must(supabaseAdmin.from('departments').insert({ company_id: ids.A, name: 'P0 Dept Two', manager_id: users.admin.id }).select('id').single());
  ids.depA = depA.id; ids.depB = depB.id;
  await must(supabaseAdmin.from('company_members').insert([
    member(ids.A, 'owner', 'OWNER'), member(ids.A, 'admin', 'ADMIN'), member(ids.A, 'admin2', 'ADMIN'),
    member(ids.A, 'manager', 'MANAGER', ids.depA), member(ids.A, 'emp1', 'EMPLOYEE', ids.depA),
    member(ids.A, 'emp2', 'EMPLOYEE', ids.depB), member(ids.B, 'outsider', 'OWNER'),
  ]));
  const project = await must(supabaseAdmin.from('projects').insert({ company_id: ids.A, name: 'P0 Project', created_by: users.owner.id }).select('id').single());
  ids.project = project.id;
  const perms = { can_create_subtasks: true, can_edit_task: true, can_reassign_task: false, can_mark_complete: true, can_invite_collaborators: false };
  const mkTask = async (title, assigned, extra = {}) => (await must(supabaseAdmin.from('tasks').insert({
    company_id: ids.A, project_id: ids.project, title, status: 'TODO', assigned_to: users[assigned].id,
    created_by: users.manager.id, permissions: perms, ...extra,
  }).select('*').single()));
  ids.taskE1 = (await mkTask('P0 emp1 task', 'emp1')).id;
  ids.taskE2 = (await mkTask('P0 emp2 task', 'emp2')).id;
  const review = { status: 'REVIEW', verification_status: 'PENDING', verification_note: 'P0 proof note', verification_image_url: 'https://example.com/p0.png' };
  ids.taskAdmin = (await mkTask('P0 admin own task', 'admin', review)).id;
  ids.taskOwner = (await mkTask('P0 owner own task', 'owner', review)).id;
  ids.sub1 = (await must(supabaseAdmin.from('subtasks').insert({
    task_id: ids.taskE1, company_id: ids.A, title: 'P0 sub', status: 'TODO', assigned_to: users.emp1.id, created_by: users.manager.id,
  }).select('id').single())).id;
  ids.chatA = (await must(supabaseAdmin.from('chats').insert({ company_id: ids.A, type: 'COMPANY', name: 'p0 general', category: 'GENERAL' }).select('id').single())).id;
  ids.dm = (await must(supabaseAdmin.from('chats').insert({
    company_id: ids.A, type: 'DIRECT', category: 'DIRECT', initiator_user_id: users.emp1.id, recipient_user_id: users.emp2.id,
  }).select('id').single())).id;
  ids.msgA = (await must(supabaseAdmin.from('messages').insert({ chat_id: ids.chatA, sender_id: users.owner.id, content: 'p0 hello' }).select('id').single())).id;
  await must(supabaseAdmin.from('messages').insert({ chat_id: ids.dm, sender_id: users.emp1.id, content: 'p0 secret dm' }));
  // second company data, reachable only by A's ids from B's URL in T8
  ids.chatB = (await must(supabaseAdmin.from('chats').insert({ company_id: ids.B, type: 'COMPANY', name: 'p0 b', category: 'GENERAL' }).select('id').single())).id;
  const mrow = async (key) => (await must(supabaseAdmin.from('company_members').select('id').eq('company_id', ids.A).eq('user_id', users[key].id).single())).id;
  ids.mOwner = await mrow('owner'); ids.mAdmin2 = await mrow('admin2'); ids.mEmp2 = await mrow('emp2');
}

// ---------- tests ----------
async function runTests() {
  const U = users;
  const dbRole = async (id) => (await must(supabaseAdmin.from('profiles').select('system_role').eq('id', id).single())).system_role;

  // promote the throwaway Super Admin
  await must(supabaseAdmin.from('profiles').update({ system_role: 'SUPER_ADMIN' }).eq('id', U.sadmin.id));

  // --- T1-T4 direct REST access with a user token / anon
  await check('T1', 'client cannot set own system_role', async () => {
    const r = await rest(U.emp1.token, 'PATCH', `profiles?id=eq.${U.emp1.id}`, { system_role: 'SUPER_ADMIN' });
    const role = await dbRole(U.emp1.id);
    return (r.status >= 400 && role === 'USER') ? true : `status ${r.status} role now ${role} ${r.text.slice(0, 120)}`;
  });
  await check('T1b', 'client cannot update own profile directly (after 03; edits go through the API)', async () => {
    const r = await rest(U.emp1.token, 'PATCH', `profiles?id=eq.${U.emp1.id}`, { name: 'P0 emp1 renamed' });
    return r.status >= 400 ? true : `status ${r.status} ${r.text.slice(0, 120)}`;
  });
  await check('T2', 'client inserts rejected (invitations, project_members, notifications, attendance)', async () => {
    const bad = [];
    for (const [t, row] of [
      ['invitations', { company_id: ids.A, sender_id: U.emp1.id, recipient_email: 'x@example.com', role: 'OWNER', token: 'forged', status: 'PENDING', expires_at: new Date(Date.now() + 1e9).toISOString() }],
      ['project_members', { project_id: ids.project, user_id: U.emp1.id, role: 'LEAD' }],
      ['notifications', { user_id: U.emp1.id, title: 'x', message: 'x' }],
      ['attendance', { company_id: ids.A, user_id: U.emp1.id, date: '2026-12-10' }],
    ]) {
      const r = await rest(U.emp1.token, 'POST', t, row);
      if (r.status < 400) bad.push(`${t}:${r.status}`);
    }
    const inv = await must(supabaseAdmin.from('invitations').select('id').eq('token', 'forged'));
    if (inv.length) bad.push('forged invitation row exists');
    return bad.length ? bad.join(', ') : true;
  });
  await check('T3', 'owner cannot set is_verified through the REST API', async () => {
    const r = await rest(U.owner.token, 'PATCH', `companies?id=eq.${ids.A}`, { is_verified: true });
    const c = await must(supabaseAdmin.from('companies').select('is_verified').eq('id', ids.A).single());
    return (r.status >= 400 && c.is_verified === false) ? true : `status ${r.status} is_verified=${c.is_verified}`;
  });
  await check('T4', 'anon cannot read profiles.phone', async () => {
    const r = await rest(null, 'GET', 'profiles?select=phone&limit=1');
    return r.status >= 400 ? true : `status ${r.status} ${r.text.slice(0, 100)}`;
  });
  await check('T4b', 'anon cannot read profiles at all (after 03)', async () => {
    const r = await rest(null, 'GET', 'profiles?select=id,username&limit=1');
    return r.status >= 400 ? true : `status ${r.status} ${r.text.slice(0, 100)}`;
  });
  await check('T4c', 'client cannot call server-only functions', async () => {
    const r1 = await rest(U.emp1.token, 'POST', 'rpc/accept_invitation', { p_token: 'x', p_user_id: U.emp1.id });
    const r2 = await rest(U.emp1.token, 'POST', 'rpc/find_user_id_by_email', { p_email: 'x@example.com' });
    return (r1.status >= 400 && r2.status >= 400) ? true : `accept ${r1.status}, find ${r2.status}`;
  });
  await check('T4d', 'search_users works for a signed-in user and not for anon', async () => {
    const r1 = await fetch(`${SUPABASE_URL}/rest/v1/rpc/search_users`, {
      method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${U.emp1.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ search_query: 'p0owner' }),
    });
    const rows = await r1.json();
    const anon = await rest(null, 'POST', 'rpc/search_users', { search_query: 'p0owner' });
    return (r1.status === 200 && Array.isArray(rows) && rows.length >= 1 && anon.status >= 400) ? true : `auth ${r1.status} rows ${Array.isArray(rows) ? rows.length : '?'} anon ${anon.status}`;
  });

  // --- T8, T9: cross-tenant and DM isolation
  await check('T8', 'B owner using B URL cannot reach A chat/subtask/timeline/message/comment ids', async () => {
    const t = U.outsider.token;
    const rs = await Promise.all([
      api(t, 'GET', `/api/companies/${ids.B}/communication/chats/${ids.chatA}/messages`),
      api(t, 'POST', `/api/companies/${ids.B}/communication/chats/${ids.chatA}/messages`, { content: 'intrusion' }),
      api(t, 'POST', `/api/companies/${ids.B}/communication/messages/${ids.msgA}/reactions`, { emoji: '+' }),
      api(t, 'PATCH', `/api/companies/${ids.B}/tasks/subtasks/${ids.sub1}`, { status: 'COMPLETED' }),
      api(t, 'GET', `/api/companies/${ids.B}/tasks/${ids.taskE1}/timeline`),
      api(t, 'POST', `/api/companies/${ids.B}/tasks/${ids.taskE1}/comments`, { content: 'intrusion' }),
      api(t, 'PATCH', `/api/companies/${ids.B}/tasks/${ids.taskE1}/status`, { status: 'COMPLETED' }),
    ]);
    const bad = rs.map((r, i) => (r.status === 404 ? null : `#${i}:${r.status}`)).filter(Boolean);
    const sub = await must(supabaseAdmin.from('subtasks').select('status').eq('id', ids.sub1).single());
    const intr = await must(supabaseAdmin.from('messages').select('id').eq('content', 'intrusion'));
    if (sub.status !== 'TODO') bad.push('subtask changed');
    if (intr.length) bad.push('intrusion message stored');
    const direct = await api(t, 'GET', `/api/companies/${ids.A}/tasks`);
    if (direct.status !== 403) bad.push(`A url as outsider:${direct.status}`);
    return bad.length ? bad.join(', ') : true;
  });
  await check('T9', 'DM is visible only to its two participants (third member, Super Admin: 404, not listed)', async () => {
    const bad = [];
    for (const k of ['manager', 'owner', 'sadmin']) {
      const r = await api(U[k].token, 'GET', `/api/companies/${ids.A}/communication/chats/${ids.dm}/messages`);
      if (r.status !== 404) bad.push(`${k} read:${r.status}`);
      const l = await api(U[k].token, 'GET', `/api/companies/${ids.A}/communication/chats`);
      if ((l.body.chats || []).some((c) => c.id === ids.dm)) bad.push(`${k} lists it`);
    }
    const ok = await api(U.emp1.token, 'GET', `/api/companies/${ids.A}/communication/chats/${ids.dm}/messages`);
    if (ok.status !== 200 || !(ok.body.messages || []).length) bad.push(`participant:${ok.status}`);
    const ok2 = await api(U.emp2.token, 'GET', `/api/companies/${ids.A}/communication/chats`);
    if (!(ok2.body.chats || []).some((c) => c.id === ids.dm)) bad.push('participant 2 does not see the DM');
    return bad.length ? bad.join(', ') : true;
  });

  // --- T10 sockets
  await check('T10', 'socket: no token refused; outsider token gets no events; member does', async () => {
    const bad = [];
    const noTok = await connectSocket(null);
    if (!noTok.error) { bad.push('connected without token'); noTok.socket.close(); }
    const badTok = await connectSocket('not.a.jwt');
    if (!badTok.error) { bad.push('connected with garbage token'); badTok.socket.close(); }
    const out = await connectSocket(U.outsider.token);
    const mem = await connectSocket(U.emp1.token);
    if (out.error || mem.error) return `connect failed: ${out.error || mem.error}`;
    const outGot = collect(out.socket, 'new_message');
    const memGot = collect(mem.socket, 'new_message');
    for (const s of [out.socket, mem.socket]) {
      s.emit('join_company', ids.A); s.emit('user_online', { companyId: ids.A }); s.emit('join_chat', ids.chatA); s.emit('join_chat', ids.dm);
    }
    await sleep(2500); // each join_* runs a remote DB check; give them time to finish
    const post1 = await api(U.owner.token, 'POST', `/api/companies/${ids.A}/communication/chats/${ids.chatA}/messages`, { content: 'p0 broadcast' });
    const post2 = await api(U.emp2.token, 'POST', `/api/companies/${ids.A}/communication/chats/${ids.dm}/messages`, { content: 'p0 dm broadcast' });
    await sleep(1200);
    if (outGot.length) bad.push(`outsider received ${outGot.length}`);
    const mine = memGot.map((m) => m.content);
    if (!mine.includes('p0 broadcast')) bad.push(`member did not receive company message (post ${post1.status} ${JSON.stringify(post1.body).slice(0, 120)}; dm post ${post2.status}; received ${JSON.stringify(mine)})`);
    if (!mine.includes('p0 dm broadcast')) bad.push('participant did not receive DM');
    out.socket.close(); mem.socket.close();
    return bad.length ? bad.join(', ') : true;
  });
  await check('T10b', 'socket: a non-participant member cannot join a DM room', async () => {
    const m = await connectSocket(U.manager.token);
    if (m.error) return m.error;
    const got = collect(m.socket, 'new_message');
    m.socket.emit('join_company', ids.A); m.socket.emit('join_chat', ids.dm);
    await sleep(2000);
    await api(U.emp1.token, 'POST', `/api/companies/${ids.A}/communication/chats/${ids.dm}/messages`, { content: 'p0 dm two' });
    await sleep(900);
    m.socket.close();
    return got.length === 0 ? true : `manager received ${got.length} DM events`;
  });

  // --- T12 role hierarchy, T13 invitations
  await check('T12', 'role hierarchy rejects manager invite, admin->admin, edits to admin/owner, own demotion', async () => {
    const bad = [];
    const expect403 = async (label, p) => { const r = await p; if (r.status !== 403) bad.push(`${label}:${r.status}`); };
    await expect403('manager invites', api(U.manager.token, 'POST', `/api/companies/${ids.A}/invite`, { recipientIdentifier: U.joiner.username, role: 'EMPLOYEE' }));
    await expect403('admin invites ADMIN', api(U.admin.token, 'POST', `/api/companies/${ids.A}/invite`, { recipientIdentifier: U.joiner.username, role: 'ADMIN' }));
    await expect403('admin invites OWNER', api(U.admin.token, 'POST', `/api/companies/${ids.A}/invite`, { recipientIdentifier: U.joiner.username, role: 'OWNER' }));
    await expect403('admin demotes admin', api(U.admin.token, 'PUT', `/api/companies/${ids.A}/members/${ids.mAdmin2}`, { role: 'EMPLOYEE' }));
    await expect403('admin demotes owner', api(U.admin.token, 'PUT', `/api/companies/${ids.A}/members/${ids.mOwner}`, { role: 'EMPLOYEE' }));
    await expect403('owner demotes self', api(U.owner.token, 'PUT', `/api/companies/${ids.A}/members/${ids.mOwner}`, { role: 'EMPLOYEE' }));
    await expect403('manager edits member', api(U.manager.token, 'PUT', `/api/companies/${ids.A}/members/${ids.mEmp2}`, { role: 'MANAGER' }));
    await expect403('employee edits member', api(U.emp1.token, 'PUT', `/api/companies/${ids.A}/members/${ids.mEmp2}`, { role: 'MANAGER' }));
    const own = await must(supabaseAdmin.from('company_members').select('role').eq('id', ids.mOwner).single());
    if (own.role !== 'OWNER') bad.push('owner role changed');
    return bad.length ? bad.join(', ') : true;
  });

  let apiToken;
  await check('T13a', 'owner can invite; manager cannot see the token; token not in response', async () => {
    const r = await api(U.owner.token, 'POST', `/api/companies/${ids.A}/invite`, { recipientIdentifier: U.joiner.username, role: 'EMPLOYEE', message: 'p0' });
    if (r.status !== 201) return `status ${r.status} ${JSON.stringify(r.body).slice(0, 160)}`;
    if (JSON.stringify(r.body).includes('"token"')) return 'token present in response';
    apiToken = (await must(supabaseAdmin.from('invitations').select('token').eq('company_id', ids.A).eq('recipient_user_id', U.joiner.id).eq('status', 'PENDING').single())).token;
    return true;
  });
  await check('T13b', 'invite for another user cannot be accepted by someone else', async () => {
    const r = await api(U.outsider.token, 'POST', '/api/companies/invitations/respond', { token: apiToken, action: 'ACCEPT' });
    return expectStatus(r, 403, 404);
  });
  await check('T13c', 'expired invite cannot be accepted', async () => {
    const token = 'p0-exp-' + tag;
    await must(supabaseAdmin.from('invitations').insert({
      company_id: ids.A, sender_id: U.owner.id, recipient_user_id: U.joiner.id, recipient_username: U.joiner.username,
      role: 'EMPLOYEE', token, status: 'PENDING', expires_at: new Date(Date.now() - 3600e3).toISOString(),
    }));
    const r = await api(U.joiner.token, 'POST', '/api/companies/invitations/respond', { token, action: 'ACCEPT' });
    return expectStatus(r, 410);
  });
  await check('T13d', 'invite whose sender cannot assign the role is rejected', async () => {
    const token = 'p0-snd-' + tag;
    await must(supabaseAdmin.from('invitations').insert({
      company_id: ids.A, sender_id: U.manager.id, recipient_user_id: U.joiner.id, recipient_username: U.joiner.username,
      role: 'EMPLOYEE', token, status: 'PENDING', expires_at: new Date(Date.now() + 3600e3).toISOString(),
    }));
    const r = await api(U.joiner.token, 'POST', '/api/companies/invitations/respond', { token, action: 'ACCEPT' });
    return expectStatus(r, 403);
  });
  await check('T13e', 'a valid invite is accepted and creates exactly one EMPLOYEE membership', async () => {
    const r = await api(U.joiner.token, 'POST', '/api/companies/invitations/respond', { token: apiToken, action: 'ACCEPT' });
    if (r.status !== 200) return `status ${r.status} ${JSON.stringify(r.body).slice(0, 160)}`;
    const m = await must(supabaseAdmin.from('company_members').select('role,status').eq('company_id', ids.A).eq('user_id', U.joiner.id));
    const again = await api(U.joiner.token, 'POST', '/api/companies/invitations/respond', { token: apiToken, action: 'ACCEPT' });
    return (m.length === 1 && m[0].role === 'EMPLOYEE' && m[0].status === 'ACTIVE' && again.status === 404) ? true : `members ${JSON.stringify(m)} replay ${again.status}`;
  });

  // --- T14/T15 task scoping
  await check('T14', 'employee cannot touch others tasks, cannot change permissions, is scoped in lists', async () => {
    const bad = [];
    const r1 = await api(U.emp1.token, 'PATCH', `/api/companies/${ids.A}/tasks/${ids.taskE2}/status`, { status: 'COMPLETED' });
    if (![403, 404].includes(r1.status)) bad.push(`other task status:${r1.status}`);
    const before = await must(supabaseAdmin.from('tasks').select('permissions,priority,deadline').eq('id', ids.taskE1).single());
    await api(U.emp1.token, 'PATCH', `/api/companies/${ids.A}/tasks/${ids.taskE1}/status`, {
      permissions: { can_reassign_task: true, can_mark_complete: true }, priority: 'URGENT', deadline: '2030-01-01T00:00:00Z',
    });
    const after = await must(supabaseAdmin.from('tasks').select('permissions,priority,deadline').eq('id', ids.taskE1).single());
    if (JSON.stringify(before) !== JSON.stringify(after)) bad.push('employee changed permissions/priority/deadline');
    const list = await api(U.emp1.token, 'GET', `/api/companies/${ids.A}/tasks?assignedTo=${U.emp2.id}`);
    const leaked = (list.body.tasks || []).filter((t) => t.assigned_to === U.emp2.id && t.created_by !== U.emp1.id);
    if (list.status !== 200 || leaked.length) bad.push(`list leaked ${leaked.length} (status ${list.status})`);
    const tl = await api(U.emp1.token, 'GET', `/api/companies/${ids.A}/tasks/${ids.taskE2}/timeline`);
    if (tl.status !== 404) bad.push(`timeline of other task:${tl.status}`);
    return bad.length ? bad.join(', ') : true;
  });
  await check('T15', 'employee can update own task status and own subtask', async () => {
    const r1 = await api(U.emp1.token, 'PATCH', `/api/companies/${ids.A}/tasks/${ids.taskE1}/status`, { status: 'IN_PROGRESS' });
    const r2 = await api(U.emp1.token, 'PATCH', `/api/companies/${ids.A}/tasks/subtasks/${ids.sub1}`, { status: 'IN_PROGRESS' });
    return (r1.status === 200 && r2.status === 200) ? true : `task ${r1.status} subtask ${r2.status} ${JSON.stringify(r1.body).slice(0, 120)}`;
  });

  // --- T16 departments
  await check('T16', 'manager moves an Employee within own department only', async () => {
    const bad = [];
    const ok = await api(U.manager.token, 'POST', `/api/companies/${ids.A}/departments/${ids.depA}/members`, { userId: U.emp2.id });
    if (ok.status !== 200 && ok.status !== 201) bad.push(`own dept employee:${ok.status} ${JSON.stringify(ok.body).slice(0, 100)}`);
    const admin = await api(U.manager.token, 'POST', `/api/companies/${ids.A}/departments/${ids.depA}/members`, { userId: U.admin.id });
    if (admin.status !== 403) bad.push(`move admin:${admin.status}`);
    const other = await api(U.manager.token, 'POST', `/api/companies/${ids.A}/departments/${ids.depB}/members`, { userId: U.emp1.id });
    if (other.status !== 403) bad.push(`other dept:${other.status}`);
    return bad.length ? bad.join(', ') : true;
  });

  // --- T17 self review
  await check('T17', 'nobody but an Owner reviews their own leave or task proof', async () => {
    const bad = [];
    const leaveType = (await supabaseAdmin.from('leaves').select('leave_type').limit(1)).data?.[0]?.leave_type || 'SICK';
    const mk = async (key) => (await must(supabaseAdmin.from('leaves').insert({
      company_id: ids.A, user_id: U[key].id, leave_type: leaveType, start_date: '2030-01-02', end_date: '2030-01-03', reason: 'p0', status: 'PENDING',
    }).select('id').single())).id;
    const la = await mk('admin'); const lo = await mk('owner'); const le = await mk('emp1');
    const r1 = await api(U.admin.token, 'PATCH', `/api/companies/${ids.A}/attendance/leaves/${la}/review`, { status: 'APPROVED' });
    if (r1.status !== 403) bad.push(`admin own leave:${r1.status}`);
    const r2 = await api(U.owner.token, 'PATCH', `/api/companies/${ids.A}/attendance/leaves/${lo}/review`, { status: 'APPROVED' });
    if (r2.status !== 200) bad.push(`owner own leave:${r2.status}`);
    const r3 = await api(U.manager.token, 'PATCH', `/api/companies/${ids.A}/attendance/leaves/${le}/review`, { status: 'APPROVED' });
    if (r3.status !== 200) bad.push(`manager reviews employee leave:${r3.status}`);
    const r4 = await api(U.manager.token, 'PATCH', `/api/companies/${ids.A}/attendance/leaves/${le}/review`, { status: 'REJECTED' });
    if (r4.status !== 409) bad.push(`re-review:${r4.status}`);
    const r5 = await api(U.admin.token, 'POST', `/api/companies/${ids.A}/tasks/${ids.taskAdmin}/verify/review`, { action: 'APPROVE' });
    if (r5.status !== 403) bad.push(`admin own proof:${r5.status}`);
    const r6 = await api(U.owner.token, 'POST', `/api/companies/${ids.A}/tasks/${ids.taskOwner}/verify/review`, { action: 'APPROVE' });
    if (r6.status !== 200) bad.push(`owner own proof:${r6.status} ${JSON.stringify(r6.body).slice(0, 100)}`);
    const r7 = await api(U.manager.token, 'POST', `/api/companies/${ids.A}/tasks/${ids.taskAdmin}/verify/review`, { action: 'REJECT' });
    if (r7.status !== 400) bad.push(`reject without reason:${r7.status}`);
    const emp = await api(U.emp1.token, 'GET', `/api/companies/${ids.A}/attendance`);
    const foreign = (emp.body.attendances || []).filter((a) => (a.user_id || a.userId) && (a.user_id || a.userId) !== U.emp1.id);
    if (emp.status !== 200 || foreign.length) bad.push(`employee attendance scope:${emp.status}/${foreign.length}`);
    return bad.length ? bad.join(', ') : true;
  });

  // --- Phase 1 bug fixes (P1-0)
  await check('P1a', 'reject with a reason works end to end (status, verification_status, rejection_count)', async () => {
    const r = await api(U.manager.token, 'POST', `/api/companies/${ids.A}/tasks/${ids.taskAdmin}/verify/review`, { action: 'REJECT', reason: 'Please redo the screenshot' });
    if (r.status !== 200) return `reject ${r.status} ${JSON.stringify(r.body).slice(0, 140)}`;
    const t = await must(supabaseAdmin.from('tasks').select('status,verification_status,rejection_count').eq('id', ids.taskAdmin).single());
    return (t.status === 'IN_PROGRESS' && t.verification_status === 'REJECTED' && t.rejection_count === 1) ? true : `task ${JSON.stringify(t)}`;
  });
  await check('P1b', 'last subtask cannot push a proof-required task to review; a normal task still goes to review', async () => {
    const bad = [];
    const mkWithSub = async (title, requiresProof) => {
      const t = await must(supabaseAdmin.from('tasks').insert({
        company_id: ids.A, project_id: ids.project, title, status: 'IN_PROGRESS', assigned_to: U.emp1.id, created_by: U.manager.id,
        permissions: { can_create_subtasks: true, can_mark_complete: true, requires_proof_of_work: requiresProof },
      }).select('id').single());
      const s = await must(supabaseAdmin.from('subtasks').insert({
        task_id: t.id, company_id: ids.A, title: `${title} sub`, status: 'TODO', assigned_to: U.emp1.id, created_by: U.manager.id,
      }).select('id').single());
      return { task: t.id, sub: s.id };
    };
    const needs = await mkWithSub('P1 proof required', true);
    const r1 = await api(U.emp1.token, 'PATCH', `/api/companies/${ids.A}/tasks/subtasks/${needs.sub}`, { status: 'COMPLETED' });
    const t1 = await must(supabaseAdmin.from('tasks').select('status').eq('id', needs.task).single());
    if (r1.status !== 200 || r1.body.requiresProof !== true || t1.status !== 'IN_PROGRESS') bad.push(`proof task: ${r1.status} requiresProof=${r1.body.requiresProof} status=${t1.status}`);
    const plain = await mkWithSub('P1 no proof needed', false);
    const r2 = await api(U.emp1.token, 'PATCH', `/api/companies/${ids.A}/tasks/subtasks/${plain.sub}`, { status: 'COMPLETED' });
    const t2 = await must(supabaseAdmin.from('tasks').select('status').eq('id', plain.task).single());
    if (r2.status !== 200 || t2.status !== 'REVIEW') bad.push(`plain task: ${r2.status} status=${t2.status}`);
    return bad.length ? bad.join(', ') : true;
  });
  await check('P1c', 'invite_code is returned to Owners and Admins only', async () => {
    const bad = [];
    const hasCode = (c) => c && Object.prototype.hasOwnProperty.call(c, 'invite_code') && c.invite_code;
    for (const [k, expected] of [['owner', true], ['admin', true], ['manager', false], ['emp1', false]]) {
      const d = await api(U[k].token, 'GET', `/api/companies/${ids.A}`);
      if (d.status !== 200) { bad.push(`${k} details:${d.status}`); continue; }
      if (Boolean(hasCode(d.body.company)) !== expected) bad.push(`${k} details code=${Boolean(hasCode(d.body.company))}`);
      const mine = await api(U[k].token, 'GET', '/api/companies/my-companies');
      const co = (mine.body.memberships || []).find((m) => m.company_id === ids.A)?.companies;
      if (Boolean(hasCode(co)) !== expected) bad.push(`${k} my-companies code=${Boolean(hasCode(co))}`);
      const me = await api(U[k].token, 'GET', '/api/auth/profile');
      const co2 = (me.body.memberships || []).find((m) => m.company_id === ids.A)?.companies;
      if (me.status === 200 && Boolean(hasCode(co2)) !== expected) bad.push(`${k} profile code=${Boolean(hasCode(co2))}`);
    }
    return bad.length ? bad.join(', ') : true;
  });

  // --- Phase 1 P1-1: task_comments and task_files (migration 07)
  await check('P1d', 'task comments: create, limits, access, timeline, revision comment', async () => {
    const bad = [];
    const url = `/api/companies/${ids.A}/tasks/${ids.taskE2}/comments`;
    const ok = await api(U.emp2.token, 'POST', url, { content: '  first comment  ' });
    if (ok.status !== 201 || ok.body.comment?.content !== 'first comment') bad.push(`create:${ok.status} ${JSON.stringify(ok.body).slice(0, 100)}`);
    if (ok.status === 201 && ok.body.comment?.profiles?.id !== U.emp2.id) bad.push('comment has no author profile');
    for (const [label, content] of [['blank', '   '], ['missing', undefined], ['number', 5], ['5001', 'x'.repeat(5001)]]) {
      const r = await api(U.emp2.token, 'POST', url, { content });
      if (r.status !== 400) bad.push(`${label}:${r.status}`);
    }
    const max = await api(U.emp2.token, 'POST', url, { content: 'y'.repeat(5000) });
    if (max.status !== 201) bad.push(`5000 chars:${max.status}`);
    const other = await api(U.emp1.token, 'POST', url, { content: 'not my task' });
    if (![403, 404].includes(other.status)) bad.push(`other employee:${other.status}`);
    const out = await api(U.outsider.token, 'POST', url, { content: 'outsider' });
    if (![403, 404].includes(out.status)) bad.push(`outsider:${out.status}`);
    const mgr = await api(U.manager.token, 'POST', url, { content: 'manager note' });
    if (mgr.status !== 201) bad.push(`manager:${mgr.status}`);
    const tl = await api(U.emp2.token, 'GET', `/api/companies/${ids.A}/tasks/${ids.taskE2}/timeline`);
    const texts = (tl.body.timeline?.comments || []).map((c) => c.content);
    if (tl.status !== 200 || !texts.includes('first comment') || !texts.includes('manager note')) bad.push(`timeline:${tl.status} comments=${texts.length}`);
    if (tl.body.timeline && !(tl.body.timeline.comments || []).every((c) => c.profiles?.name)) bad.push('timeline comment without author name');
    const stored = await must(supabaseAdmin.from('task_comments').select('user_id').eq('task_id', ids.taskE2));
    if (stored.length !== 3 || stored.some((r) => !r.user_id)) bad.push(`stored rows:${stored.length}`);
    const longReject = await api(U.manager.token, 'POST', `/api/companies/${ids.A}/tasks/${ids.taskAdmin}/verify/review`, { action: 'REJECT', reason: 'r'.repeat(2001) });
    if (longReject.status !== 400) bad.push(`2001-char reject reason:${longReject.status}`);
    const rev = await must(supabaseAdmin.from('task_comments').select('content').eq('task_id', ids.taskAdmin).like('content', '%Revision Requested%'));
    if (rev.length !== 1) bad.push(`revision comment rows:${rev.length} (P1a must have run)`);
    return bad.length ? bad.join(', ') : true;
  });
  await check('P1e', 'task files: upload to private bucket, signed URL, listed in timeline, access and type limits', async () => {
    const bad = [];
    const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
    const form = (buf, type, name) => { const f = new FormData(); f.append('file', new Blob([buf], { type }), name); return f; };
    const url = `/api/companies/${ids.A}/tasks/${ids.taskE2}/files`;
    const up = await api(U.emp2.token, 'POST', url, undefined, form(PNG1, 'image/png', 'p1 attach.png'));
    if (up.status !== 201) return `upload ${up.status} ${JSON.stringify(up.body).slice(0, 160)}`;
    const file = up.body.file;
    if (!file?.file_url?.includes('/object/sign/worksphere-private/')) bad.push('response has no signed private URL');
    else {
      const got = await fetch(file.file_url);
      if (got.status !== 200) bad.push(`signed fetch ${got.status}`);
    }
    const row = await must(supabaseAdmin.from('task_files').select('*').eq('id', file.id).single());
    if (!row.file_path.startsWith(`task/${ids.A}/${ids.taskE2}/`) || /^https?:/i.test(row.file_path)) bad.push(`db path ${row.file_path}`);
    if (row.uploaded_by !== U.emp2.id || row.file_type !== 'image/png' || row.file_size !== PNG1.length) bad.push(`row ${JSON.stringify({ by: row.uploaded_by, type: row.file_type, size: row.file_size })}`);
    const pub = await fetch(`${SUPABASE_URL}/storage/v1/object/public/worksphere-private/${row.file_path}`);
    if (pub.status < 400) bad.push(`public URL answered ${pub.status}`);
    const tl = await api(U.emp2.token, 'GET', `/api/companies/${ids.A}/tasks/${ids.taskE2}/timeline`);
    const listed = (tl.body.timeline?.files || []).find((f) => f.id === file.id);
    if (!listed || !listed.file_url?.includes('/object/sign/') || listed.uploader?.id !== U.emp2.id) bad.push('file missing or unsigned in timeline');
    const none = await api(U.emp2.token, 'POST', url, undefined, new FormData());
    if (none.status !== 400) bad.push(`no file:${none.status}`);
    const html = await api(U.emp2.token, 'POST', url, undefined, form(Buffer.from('<script>1</script>'), 'text/html', 'x.html'));
    if (html.status !== 415) bad.push(`html:${html.status}`);
    const big = await api(U.emp2.token, 'POST', url, undefined, form(Buffer.alloc(11 * 1024 * 1024, 65), 'text/plain', 'big.txt'));
    if (big.status !== 413) bad.push(`11MB:${big.status}`);
    const other = await api(U.emp1.token, 'POST', url, undefined, form(PNG1, 'image/png', 'nope.png'));
    if (![403, 404].includes(other.status)) bad.push(`other employee:${other.status}`);
    const outTl = await api(U.outsider.token, 'GET', `/api/companies/${ids.A}/tasks/${ids.taskE2}/timeline`);
    if (![403, 404].includes(outTl.status) || JSON.stringify(outTl.body).includes('worksphere-private')) bad.push(`outsider timeline:${outTl.status}`);
    const after = await must(supabaseAdmin.from('task_files').select('id').eq('task_id', ids.taskE2));
    if (after.length !== 1) bad.push(`rejected uploads left rows:${after.length}`);
    return bad.length ? bad.join(', ') : true;
  });

  // --- Phase 1 P1-2: values the database will constrain are validated by the API first
  await check('P1f', 'priority, status, leave type and company type: bad values get 400, good ones are stored canonically', async () => {
    const bad = [];
    const base = `/api/companies/${ids.A}`;
    const mkTask = (extra) => api(U.manager.token, 'POST', `${base}/tasks`, {
      projectId: ids.project, assignedTo: U.emp1.id, title: `P1f ${tag}`, ...extra,
    });
    for (const [label, extra] of [['priority URGENT', { priority: 'URGENT' }], ['priority number', { priority: 5 }], ['status DONE', { status: 'DONE' }]]) {
      const r = await mkTask(extra);
      if (r.status !== 400) bad.push(`task ${label}:${r.status}`);
    }
    const good = await mkTask({ priority: 'HIGH' });
    if (good.status !== 201 || good.body.task?.priority !== 'high') bad.push(`task HIGH:${good.status} ${good.body.task?.priority}`);
    const dflt = await mkTask({});
    if (dflt.status !== 201 || dflt.body.task?.priority !== 'medium' || dflt.body.task?.status !== 'TODO') bad.push(`task defaults:${dflt.status}`);
    const upd = await api(U.manager.token, 'PATCH', `${base}/tasks/${ids.taskE1}/status`, { priority: 'urgent' });
    if (upd.status !== 400) bad.push(`task update priority urgent:${upd.status}`);

    const pbad = await api(U.manager.token, 'POST', `${base}/projects`, { name: `P1f bad ${tag}`, priority: 'URGENT' });
    if (pbad.status !== 400) bad.push(`project URGENT:${pbad.status}`);
    const pgood = await api(U.manager.token, 'POST', `${base}/projects`, { name: `P1f good ${tag}`, priority: 'high' });
    if (pgood.status !== 201 || pgood.body.project?.priority !== 'HIGH') bad.push(`project high:${pgood.status} ${pgood.body.project?.priority}`);

    const lbad = await api(U.emp1.token, 'POST', `${base}/attendance/leaves`, { leaveType: 'HOLIDAY', startDate: '2030-02-01', endDate: '2030-02-02', reason: 'p1f' });
    if (lbad.status !== 400) bad.push(`leave HOLIDAY:${lbad.status}`);
    const lmissing = await api(U.emp1.token, 'POST', `${base}/attendance/leaves`, { startDate: '2030-02-01', endDate: '2030-02-02', reason: 'p1f' });
    if (lmissing.status !== 400) bad.push(`leave without type:${lmissing.status}`);
    const lgood = await api(U.emp1.token, 'POST', `${base}/attendance/leaves`, { leaveType: 'sick', startDate: '2030-02-01', endDate: '2030-02-02', reason: 'p1f' });
    if (lgood.status !== 201 || lgood.body.leave?.leave_type !== 'SICK') bad.push(`leave sick:${lgood.status} ${lgood.body.leave?.leave_type}`);

    const cbad = await api(U.owner.token, 'PUT', `${base}/profile`, { companyType: 'SPACESHIP' });
    if (cbad.status !== 400) bad.push(`company SPACESHIP:${cbad.status}`);
    const cgood = await api(U.owner.token, 'PUT', `${base}/profile`, { companyType: 'hybrid' });
    const row = await must(supabaseAdmin.from('companies').select('company_type').eq('id', ids.A).single());
    if (cgood.status !== 200 || row.company_type !== 'HYBRID') bad.push(`company hybrid:${cgood.status} ${row.company_type}`);
    return bad.length ? bad.join(', ') : true;
  });

  // --- T19 verification, T18 super admin
  await check('T19', 'verification submit and approve; no identity fields; company becomes VERIFIED', async () => {
    const sub = await api(U.owner.token, 'POST', `/api/companies/${ids.A}/verification`, {
      identityHolderName: 'P0 Holder', businessRegistrationNumber: 'P0-REG-1', companyDocumentLink: 'https://example.com/doc.pdf',
      aadhaarNumber: '123412341234', nationalIdLink: 'https://example.com/id.png',
    });
    if (sub.status !== 201) return `submit ${sub.status} ${JSON.stringify(sub.body).slice(0, 140)}`;
    const text = JSON.stringify(sub.body).toLowerCase();
    if (text.includes('aadhaar') || text.includes('national_id')) return 'identity field in response';
    const row = await must(supabaseAdmin.from('company_verifications').select('*').eq('company_id', ids.A).single());
    if ('aadhaar_number' in row || 'national_id_link' in row) return 'identity columns still exist';
    const emp = await api(U.emp1.token, 'GET', `/api/companies/${ids.A}/verification`);
    if (emp.status !== 403) return `employee reads verification:${emp.status}`;
    const non = await api(U.owner.token, 'PATCH', `/api/superadmin/verifications/${row.id}/review`, { status: 'APPROVED' });
    if (non.status !== 403) return `owner approves own verification:${non.status}`;
    const rev = await api(U.sadmin.token, 'PATCH', `/api/superadmin/verifications/${row.id}/review`, { status: 'APPROVED' });
    if (rev.status !== 200) return `review ${rev.status} ${JSON.stringify(rev.body).slice(0, 140)}`;
    const c = await must(supabaseAdmin.from('companies').select('is_verified,verification_status').eq('id', ids.A).single());
    const list = await api(U.sadmin.token, 'GET', '/api/superadmin/verifications');
    const lt = JSON.stringify(list.body).toLowerCase();
    if (lt.includes('aadhaar') || lt.includes('national_id')) return 'identity field in superadmin list';
    return (c.is_verified === true && c.verification_status === 'VERIFIED') ? true : `company ${JSON.stringify(c)}`;
  });
  await check('T18', 'Super Admin routes follow the database flag only', async () => {
    const bad = [];
    const on = await api(U.sadmin.token, 'GET', '/api/superadmin/companies');
    if (on.status !== 200) bad.push(`flagged:${on.status}`);
    const emp = await api(U.emp1.token, 'GET', '/api/superadmin/companies');
    if (emp.status !== 403) bad.push(`employee:${emp.status}`);
    await must(supabaseAdmin.from('profiles').update({ system_role: 'USER' }).eq('id', U.sadmin.id));
    const off = await api(U.sadmin.token, 'GET', '/api/superadmin/companies');
    if (off.status !== 403) bad.push(`unflagged:${off.status}`);
    return bad.length ? bad.join(', ') : true;
  });

  // --- T20 uploads
  await check('T20', 'oversize file 413, SVG avatar 415, HTML chat file 415', async () => {
    const bad = [];
    const mk = (buf, type, name) => { const f = new FormData(); f.append('content', 'p0'); f.append('file', new Blob([buf], { type }), name); return f; };
    const big = await api(U.owner.token, 'POST', `/api/companies/${ids.A}/communication/chats/${ids.chatA}/messages`, undefined, mk(Buffer.alloc(11 * 1024 * 1024, 65), 'text/plain', 'big.txt'));
    if (big.status !== 413) bad.push(`11MB:${big.status}`);
    const html = await api(U.owner.token, 'POST', `/api/companies/${ids.A}/communication/chats/${ids.chatA}/messages`, undefined, mk(Buffer.from('<script>1</script>'), 'text/html', 'x.html'));
    if (html.status !== 415) bad.push(`html:${html.status}`);
    const f = new FormData(); f.append('avatar', new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>'], { type: 'image/svg+xml' }), 'a.svg');
    const svg = await api(U.owner.token, 'PUT', '/api/auth/profile', undefined, f);
    if (svg.status !== 415) bad.push(`svg:${svg.status}`);
    return bad.length ? bad.join(', ') : true;
  });

  // --- ST1..ST6 private storage (needs migration 06 applied and the new server code)
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const png = (name) => { const f = new FormData(); f.append('content', 'p0 file'); f.append('note', 'p0 note'); f.append('file', new Blob([PNG], { type: 'image/png' }), name); return f; };
  let proofPath = null;
  await check('ST1', 'proof upload: path stored, signed URL works, socket broadcast carries no proof fields', async () => {
    const bad = [];
    const spy = await connectSocket(U.emp2.token);
    if (spy.error) return spy.error;
    const seen = collect(spy.socket, 'task_updated');
    spy.socket.emit('join_company', ids.A);
    await sleep(1000);
    const r = await api(U.emp1.token, 'POST', `/api/companies/${ids.A}/tasks/${ids.taskE1}/verify`, undefined, png('p0 proof.png'));
    if (r.status !== 200) { spy.socket.close(); return `submit ${r.status} ${JSON.stringify(r.body).slice(0, 160)}`; }
    const url = r.body.task?.verification_image_url;
    if (!url || !url.includes('/object/sign/worksphere-private/')) bad.push(`not a signed private URL: ${String(url).slice(0, 80)}`);
    else {
      const img = await fetch(url);
      if (img.status !== 200 || !(img.headers.get('content-type') || '').startsWith('image/')) bad.push(`signed fetch ${img.status}`);
    }
    const row = await must(supabaseAdmin.from('tasks').select('verification_image_url').eq('id', ids.taskE1).single());
    proofPath = row.verification_image_url;
    if (!proofPath || /^https?:/i.test(proofPath) || !proofPath.startsWith(`proof/${ids.A}/${ids.taskE1}/`)) bad.push(`db value ${proofPath}`);
    await sleep(1200);
    spy.socket.close();
    const dump = JSON.stringify(seen);
    if (!seen.length) bad.push('no task_updated event received');
    if (dump.includes('verification_image_url') || dump.includes('verification_note') || dump.includes('worksphere-private')) bad.push('proof material in broadcast');
    return bad.length ? bad.join(', ') : true;
  });
  await check('ST2', 'private bucket: public URL form does not serve the object', async () => {
    if (!proofPath) return 'no proof path from ST1';
    const r = await fetch(`${SUPABASE_URL}/storage/v1/object/public/worksphere-private/${proofPath}`);
    return r.status >= 400 ? true : `public URL answered ${r.status}`;
  });
  await check('ST3', 'outsider and other-company owner get no proof URL', async () => {
    const bad = [];
    for (const k of ['outsider']) {
      const r = await api(U[k].token, 'GET', `/api/companies/${ids.A}/tasks/${ids.taskE1}/timeline`);
      if (![403, 404].includes(r.status) || JSON.stringify(r.body).includes('worksphere-private')) bad.push(`${k}:${r.status}`);
    }
    const b = await api(U.owner.token, 'GET', `/api/companies/${ids.B}/tasks`);
    if (JSON.stringify(b.body).includes(proofPath || 'no-path')) bad.push(`owner via company B:${b.status}`);
    return bad.length ? bad.join(', ') : true;
  });
  await check('ST4', 'B8: another employee never sees proof fields (task list, project detail)', async () => {
    const bad = [];
    const list = await api(U.emp2.token, 'GET', `/api/companies/${ids.A}/tasks`);
    if (JSON.stringify(list.body).includes('worksphere-private')) bad.push('task list leaks proof');
    const t = await must(supabaseAdmin.from('tasks').select('project_id').eq('id', ids.taskE1).single());
    if (t.project_id) {
      const pd = await api(U.emp2.token, 'GET', `/api/companies/${ids.A}/projects/${t.project_id}`);
      const others = (pd.body.project?.tasks || []).filter((x) => x.assigned_to !== U.emp2.id && x.created_by !== U.emp2.id);
      const leaky = others.filter((x) => 'verification_image_url' in x || 'verification_note' in x);
      if (pd.status !== 200 || !others.length) bad.push(`project detail check not exercised (${pd.status}, ${others.length} foreign tasks)`);
      if (leaky.length || JSON.stringify(pd.body).includes('worksphere-private')) bad.push(`project detail leaks proof on ${leaky.length} tasks`);
    }
    const mgr = await api(U.manager.token, 'GET', `/api/companies/${ids.A}/tasks`);
    const mine = (mgr.body.tasks || []).find((x) => x.id === ids.taskE1);
    if (!mine?.verification_image_url?.includes('/object/sign/')) bad.push('manager does not get a signed URL');
    return bad.length ? bad.join(', ') : true;
  });
  await check('ST5', 'DM attachment: participants get a signed URL, others get 404', async () => {
    const bad = [];
    const send = await api(U.emp1.token, 'POST', `/api/companies/${ids.A}/communication/chats/${ids.dm}/messages`, undefined, png('p0 dm.png'));
    if (![200, 201].includes(send.status)) return `send ${send.status} ${JSON.stringify(send.body).slice(0, 140)}`;
    const u1 = send.body.message?.file_url;
    if (!u1 || !u1.includes('/object/sign/worksphere-private/')) bad.push(`sender url ${String(u1).slice(0, 60)}`);
    const read = await api(U.emp2.token, 'GET', `/api/companies/${ids.A}/communication/chats/${ids.dm}/messages`);
    const m = (read.body.messages || []).find((x) => x.file_url);
    if (!m || !m.file_url.includes('/object/sign/')) bad.push('participant 2 gets no signed URL');
    else { const img = await fetch(m.file_url); if (img.status !== 200) bad.push(`signed fetch ${img.status}`); }
    for (const k of ['manager', 'sadmin']) {
      const r = await api(U[k].token, 'GET', `/api/companies/${ids.A}/communication/chats/${ids.dm}/messages`);
      // T18 may already have switched the Super Admin flag off (403); either way no access.
      if (![403, 404].includes(r.status) || JSON.stringify(r.body).includes('/object/sign/')) bad.push(`${k}:${r.status}`);
    }
    return bad.length ? bad.join(', ') : true;
  });
  await check('ST6', 'a submitted proof is also recorded in task_files with its private path', async () => {
    if (!proofPath) return 'no proof path from ST1';
    const rows = await must(supabaseAdmin.from('task_files').select('file_path,file_type,uploaded_by').eq('task_id', ids.taskE1));
    const hit = rows.find((r) => r.file_path === proofPath);
    return hit && hit.file_type === 'image/png' && hit.uploaded_by === U.emp1.id ? true : `rows ${JSON.stringify(rows)}`;
  });

  // --- O1-O9 OKR API (phase 3). Runs BEFORE T11, which removes emp2 from the company. Fixture roles: owner, admin (ADMIN), manager (manages Dept One), emp1 (Dept One),
  // emp2 (Dept Two), outsider (owner of company B).
  const okr = (key, method, path, body, company = ids.A) => api(U[key].token, method, `/api/companies/${company}/okrs${path}`, body);
  const okrIds = {};
  // T16 moves emp2 into Dept One. These checks need emp2 in Dept Two (a different department from the manager's).
  await must(supabaseAdmin.from('company_members').update({ department_id: ids.depB }).eq('company_id', ids.A).eq('user_id', U.emp2.id));
  await check('O1', 'cycles: owner and admin create; manager and employee cannot; bad dates rejected', async () => {
    const bad = [];
    const mk = await okr('owner', 'POST', '/cycles', { name: `P0 Q1 ${tag}`, start_date: '2027-01-01', end_date: '2027-03-31' });
    if (mk.status !== 201) bad.push(`owner create:${mk.status} ${JSON.stringify(mk.body).slice(0, 100)}`);
    okrIds.cycle = mk.body.cycle?.id;
    const adm = await okr('admin', 'POST', '/cycles', { name: `P0 past ${tag}`, start_date: '2020-01-01', end_date: '2020-12-31' });
    if (adm.status !== 201) bad.push(`admin create:${adm.status}`);
    okrIds.pastCycle = adm.body.cycle?.id;
    for (const k of ['manager', 'emp1']) {
      const r = await okr(k, 'POST', '/cycles', { name: `P0 nope ${k}`, start_date: '2027-01-01', end_date: '2027-02-01' });
      if (r.status !== 403) bad.push(`${k} create:${r.status}`);
    }
    const dates = await okr('owner', 'POST', '/cycles', { name: 'P0 bad', start_date: '2027-03-01', end_date: '2027-02-01' });
    if (dates.status !== 400) bad.push(`bad dates:${dates.status}`);
    const dup = await okr('owner', 'POST', '/cycles', { name: `P0 Q1 ${tag}`, start_date: '2028-01-01', end_date: '2028-02-01' });
    if (dup.status !== 409) bad.push(`duplicate name:${dup.status}`);
    const list = await okr('emp1', 'GET', '/cycles');
    if (list.status !== 200 || !(list.body.cycles || []).some((c) => c.id === okrIds.cycle)) bad.push('employee cannot read cycles');
    return bad.length ? bad.join(', ') : true;
  });

  await check('O2', 'objectives: who may create at each level (D11)', async () => {
    const bad = [];
    const obj = (key, body) => okr(key, 'POST', '/objectives', { cycle_id: okrIds.cycle, ...body });
    const co = await obj('admin', { level: 'COMPANY', title: 'P0 company goal', status: 'ACTIVE' });
    if (co.status !== 201) bad.push(`admin company:${co.status} ${JSON.stringify(co.body).slice(0, 100)}`);
    okrIds.company = co.body.objective?.id;
    if ((await obj('manager', { level: 'COMPANY', title: 'nope' })).status !== 403) bad.push('manager created a company objective');
    if ((await obj('emp1', { level: 'COMPANY', title: 'nope' })).status !== 403) bad.push('employee created a company objective');
    const d1 = await obj('manager', { level: 'DEPARTMENT', department_id: ids.depA, title: 'P0 dept one goal', status: 'ACTIVE', parent_id: okrIds.company });
    if (d1.status !== 201) bad.push(`manager own dept:${d1.status} ${JSON.stringify(d1.body).slice(0, 100)}`);
    okrIds.dept = d1.body.objective?.id;
    if ((await obj('manager', { level: 'DEPARTMENT', department_id: ids.depB, title: 'nope' })).status !== 403) bad.push('manager created in another department');
    if ((await obj('emp1', { level: 'DEPARTMENT', department_id: ids.depA, title: 'nope' })).status !== 403) bad.push('employee created a department objective');
    const mine = await obj('emp1', { level: 'INDIVIDUAL', title: 'P0 emp1 own goal', status: 'ACTIVE', parent_id: okrIds.dept });
    if (mine.status !== 201) bad.push(`employee own:${mine.status} ${JSON.stringify(mine.body).slice(0, 100)}`);
    okrIds.indiv = mine.body.objective?.id;
    if ((await obj('emp1', { level: 'INDIVIDUAL', owner_id: U.emp2.id, title: 'nope' })).status !== 403) bad.push('employee created for a colleague');
    const forEmp = await obj('manager', { level: 'INDIVIDUAL', owner_id: U.emp1.id, title: 'P0 for emp1 by manager' });
    if (forEmp.status !== 201) bad.push(`manager for own department member:${forEmp.status}`);
    okrIds.forEmp = forEmp.body.objective?.id;
    if ((await obj('manager', { level: 'INDIVIDUAL', owner_id: U.emp2.id, title: 'nope' })).status !== 403) bad.push('manager created for another department member');
    if ((await obj('owner', { level: 'INDIVIDUAL', owner_id: U.outsider.id, title: 'nope' })).status !== 400) bad.push('non-member owner accepted');
    if ((await obj('admin', { level: 'COMPANY', title: 'x', parent_id: okrIds.company })).status !== 400) bad.push('same-level parent accepted');
    return bad.length ? bad.join(', ') : true;
  });

  await check('O3', 'key results: manager adds to the department objective; employee cannot; employee can on their own', async () => {
    const bad = [];
    const kr = (key, id, body) => okr(key, 'POST', `/objectives/${id}/key-results`, body);
    const a = await kr('manager', okrIds.dept, { title: 'P0 numeric', type: 'NUMERIC', start_value: 0, target_value: 100, owner_id: U.emp1.id });
    if (a.status !== 201) bad.push(`manager add:${a.status} ${JSON.stringify(a.body).slice(0, 100)}`);
    okrIds.krNum = a.body.keyResult?.id;
    const b = await kr('manager', okrIds.dept, { title: 'P0 binary', type: 'BINARY', weight: 3 });
    okrIds.krBin = b.body.keyResult?.id;
    if (b.status !== 201) bad.push(`binary add:${b.status}`);
    if ((await kr('emp1', okrIds.dept, { title: 'nope', type: 'PERCENT' })).status !== 403) bad.push('employee added to a department objective');
    const own = await kr('emp1', okrIds.indiv, { title: 'P0 own pct', type: 'PERCENT' });
    if (own.status !== 201) bad.push(`employee own:${own.status}`);
    okrIds.krOwn = own.body.keyResult?.id;
    if ((await kr('manager', okrIds.dept, { title: 'same', type: 'NUMERIC', start_value: 4, target_value: 4 })).status !== 400) bad.push('target equal to start accepted');
    if ((await kr('manager', okrIds.dept, { title: 'big', type: 'PERCENT', target_value: 150 })).status !== 400) bad.push('percent target 150 accepted');
    const upd = await okr('manager', 'PATCH', `/key-results/${okrIds.krNum}`, { current_value: 5 });
    if (upd.status !== 400) bad.push(`direct current_value edit:${upd.status}`);
    return bad.length ? bad.join(', ') : true;
  });

  await check('O4', 'check-ins: allowed people only, values by type, progress follows the formula', async () => {
    const bad = [];
    const ci = (key, id, body) => okr(key, 'POST', `/key-results/${id}/checkins`, body);
    const r1 = await ci('emp1', okrIds.krNum, { value: 50, note: 'halfway', confidence: 'ON_TRACK' });
    if (r1.status !== 201 || r1.body.keyResult?.progress?.progress_pct !== 50) bad.push(`owner check-in:${r1.status} ${JSON.stringify(r1.body).slice(0, 120)}`);
    if ((await ci('emp2', okrIds.krNum, { value: 60 })).status !== 403) bad.push('unrelated employee checked in');
    if ((await ci('emp1', okrIds.krBin, { value: 1 })).status !== 403) bad.push('employee checked in on a key result they do not own');
    const mgr = await ci('manager', okrIds.krBin, { value: 1 });
    if (mgr.status !== 201) bad.push(`manager check-in:${mgr.status}`);
    // weights: numeric 50 percent (weight 1) and binary 100 percent (weight 3) -> 87.5
    const obj = await okr('emp2', 'GET', `/objectives/${okrIds.dept}`);
    if (obj.status !== 200 || Number(obj.body.objective?.progress?.progress_pct) !== 87.5) bad.push(`weighted progress:${obj.status} ${obj.body.objective?.progress?.progress_pct}`);
    if ((await ci('emp1', okrIds.krNum, { value: 'abc' })).status !== 400) bad.push('text value accepted');
    if ((await ci('manager', okrIds.krBin, { value: 2 })).status !== 400) bad.push('binary value 2 accepted');
    if ((await ci('emp1', okrIds.krOwn, { value: 120 })).status !== 400) bad.push('percent value 120 accepted');
    const over = await ci('emp1', okrIds.krNum, { value: 150 });
    if (over.body.keyResult?.progress?.progress_pct !== 100 || over.body.keyResult?.progress?.achieved_pct !== 150) bad.push('over-achievement not shown as bar 100 / raw 150');
    const hist = await okr('emp2', 'GET', `/key-results/${okrIds.krNum}/checkins`);
    if (hist.status !== 200 || (hist.body.checkins || []).length !== 2) bad.push(`history:${hist.status} ${(hist.body.checkins || []).length}`);
    // P3-5a: last_checkin_at is the newest check-in's time, and null for a key result with no check-ins.
    const det = await okr('emp2', 'GET', `/objectives/${okrIds.dept}`);
    const numKr = (det.body.objective?.keyResults || []).find((k) => k.id === okrIds.krNum);
    if (!numKr?.last_checkin_at || numKr.last_checkin_at !== hist.body.checkins?.[0]?.created_at) bad.push(`last_checkin_at on detail:${numKr?.last_checkin_at} vs ${hist.body.checkins?.[0]?.created_at}`);
    const indivDet = await okr('emp1', 'GET', `/objectives/${okrIds.indiv}`);
    const ownKr = (indivDet.body.objective?.keyResults || []).find((k) => k.id === okrIds.krOwn);
    if (!ownKr || ownKr.last_checkin_at !== null) bad.push(`last_checkin_at should be null without check-ins: ${ownKr?.last_checkin_at}`);
    const mineRes = await okr('emp1', 'GET', '/me');
    const mineKr = (mineRes.body.keyResults || []).find((k) => k.id === okrIds.krNum);
    if (mineRes.status !== 200 || mineKr?.last_checkin_at !== numKr?.last_checkin_at) bad.push(`last_checkin_at on /me:${mineRes.status} ${mineKr?.last_checkin_at}`);
    return bad.length ? bad.join(', ') : true;
  });

  await check('O5', 'objective edits, archive and delete rules', async () => {
    const bad = [];
    if ((await okr('emp1', 'PATCH', `/objectives/${okrIds.dept}`, { title: 'hijack' })).status !== 403) bad.push('employee edited a department objective');
    if ((await okr('manager', 'PATCH', `/objectives/${okrIds.company}`, { title: 'hijack' })).status !== 403) bad.push('manager edited a company objective');
    const ok = await okr('emp1', 'PATCH', `/objectives/${okrIds.indiv}`, { title: 'P0 emp1 renamed' });
    if (ok.status !== 200) bad.push(`employee edit own:${ok.status}`);
    if ((await okr('emp1', 'PATCH', `/objectives/${okrIds.indiv}`, { health_override: 'GREAT' })).status !== 400) bad.push('bad health accepted');
    const draft = await okr('admin', 'POST', '/objectives', { cycle_id: okrIds.cycle, level: 'COMPANY', title: 'P0 throwaway' });
    const draftId = draft.body.objective?.id;
    if (draft.body.objective?.status !== 'DRAFT') bad.push('new objective is not a draft');
    if ((await okr('manager', 'DELETE', `/objectives/${draftId}`)).status !== 403) bad.push('manager deleted a company draft');
    if ((await okr('admin', 'DELETE', `/objectives/${draftId}`)).status !== 200) bad.push('empty draft not deletable');
    if ((await okr('admin', 'DELETE', `/objectives/${okrIds.company}`)).status !== 409) bad.push('active objective with children deleted');
    if ((await okr('manager', 'DELETE', `/key-results/${okrIds.krNum}`)).status !== 409) bad.push('key result with history deleted');
    const arch = await okr('emp1', 'POST', `/objectives/${okrIds.indiv}/archive`);
    if (arch.status !== 200) bad.push(`archive:${arch.status}`);
    if ((await okr('emp1', 'POST', `/objectives/${okrIds.indiv}/key-results`, { title: 'late', type: 'PERCENT' })).status !== 403) bad.push('key result added to an archived objective');
    if ((await okr('emp1', 'POST', `/key-results/${okrIds.krOwn}/checkins`, { value: 10 })).status !== 403) bad.push('check-in on an archived objective');
    if ((await okr('emp1', 'PATCH', `/objectives/${okrIds.indiv}`, { status: 'ACTIVE' })).status !== 200) bad.push('restore failed');
    return bad.length ? bad.join(', ') : true;
  });

  await check('O6', 'tenant isolation: company B owner cannot reach company A OKRs by any route', async () => {
    const bad = [];
    const asB = (method, path, body) => okr('outsider', method, path, body, ids.B);
    const probes = [
      ['GET', `/objectives/${okrIds.dept}`], ['PATCH', `/objectives/${okrIds.dept}`, { title: 'x' }],
      ['POST', `/objectives/${okrIds.dept}/key-results`, { title: 'x', type: 'PERCENT' }],
      ['PATCH', `/key-results/${okrIds.krNum}`, { title: 'x' }], ['DELETE', `/key-results/${okrIds.krNum}`],
      ['POST', `/key-results/${okrIds.krNum}/checkins`, { value: 1 }], ['GET', `/key-results/${okrIds.krNum}/checkins`],
      ['POST', `/objectives/${okrIds.dept}/archive`], ['PATCH', `/cycles/${okrIds.cycle}`, { name: 'x' }],
      ['POST', `/cycles/${okrIds.cycle}/close`],
    ];
    for (const [m, p, b] of probes) {
      const r = await asB(m, p, b);
      if (![404, 403].includes(r.status)) bad.push(`${m} ${p.split('/')[1]}:${r.status}`);
    }
    const listB = await asB('GET', '/objectives');
    if (listB.status !== 200 || (listB.body.objectives || []).length) bad.push('company B sees objectives');
    const direct = await okr('outsider', 'GET', '/objectives', undefined, ids.A);
    if (direct.status !== 403) bad.push(`A url as outsider:${direct.status}`);
    const after = await must(supabaseAdmin.from('objectives').select('title').eq('id', okrIds.dept).single());
    if (after.title !== 'P0 dept one goal') bad.push('objective was changed');
    return bad.length ? bad.join(', ') : true;
  });

  await check('O7', 'closed cycle: only the Owner can still change it; objectives list and My OKRs work', async () => {
    const bad = [];
    const closed = await okr('admin', 'POST', `/cycles/${okrIds.cycle}/close`);
    if (closed.status !== 200 || closed.body.cycle?.status !== 'CLOSED') bad.push(`close:${closed.status}`);
    if ((await okr('admin', 'POST', `/cycles/${okrIds.cycle}/close`)).status !== 409) bad.push('closed twice');
    if ((await okr('admin', 'POST', '/objectives', { cycle_id: okrIds.cycle, level: 'COMPANY', title: 'late' })).status !== 403) bad.push('admin created in a closed cycle');
    if ((await okr('admin', 'PATCH', `/objectives/${okrIds.company}`, { title: 'late' })).status !== 403) bad.push('admin edited in a closed cycle');
    if ((await okr('emp1', 'POST', `/key-results/${okrIds.krNum}/checkins`, { value: 60 })).status !== 403) bad.push('employee checked in on a closed cycle');
    if ((await okr('admin', 'PATCH', `/cycles/${okrIds.cycle}`, { name: 'renamed' })).status !== 403) bad.push('admin edited a closed cycle');
    const o = await okr('owner', 'POST', `/key-results/${okrIds.krNum}/checkins`, { value: 60, note: 'owner correction' });
    if (o.status !== 201) bad.push(`owner check-in on a closed cycle:${o.status}`);
    const list = await okr('emp2', 'GET', `/objectives?cycle=${okrIds.cycle}`);
    if (list.status !== 200 || !(list.body.objectives || []).some((x) => x.id === okrIds.dept && x.progress)) bad.push('list missing the objective or its progress');
    const filtered = await okr('emp2', 'GET', '/objectives?level=INDIVIDUAL&owner=me');
    if (filtered.status !== 200 || (filtered.body.objectives || []).length !== 0) bad.push('owner=me filter wrong for emp2');
    if ((await okr('emp2', 'GET', '/objectives?cycle=not-a-uuid')).status !== 400) bad.push('bad cycle filter accepted');
    const mine = await okr('emp1', 'GET', `/me?cycle=${okrIds.cycle}`);
    if (mine.status !== 200 || !(mine.body.keyResults || []).some((k) => k.id === okrIds.krNum)) bad.push(`my okrs:${mine.status}`);
    return bad.length ? bad.join(', ') : true;
  });

  await check('O8', 'health: a slipping objective notifies its owner; the owner can override', async () => {
    const bad = [];
    const o = await okr('admin', 'POST', '/objectives', { cycle_id: okrIds.pastCycle, level: 'COMPANY', title: 'P0 past goal', status: 'ACTIVE' });
    const id = o.body.objective?.id;
    if (o.status !== 201) return `create:${o.status} ${JSON.stringify(o.body).slice(0, 100)}`;
    const k = await okr('admin', 'POST', `/objectives/${id}/key-results`, { title: 'P0 past kr', type: 'NUMERIC', start_value: 0, target_value: 100, owner_id: U.emp1.id });
    // A finished cycle: 95 of 100 is ON_TRACK, then slipping back to 10 is OFF_TRACK and must notify the owner.
    const up = await okr('emp1', 'POST', `/key-results/${k.body.keyResult?.id}/checkins`, { value: 95 });
    if (up.status !== 201 || up.body.objectiveProgress?.health !== 'ON_TRACK') bad.push(`first check-in:${up.status} health ${up.body.objectiveProgress?.health}`);
    const before = (await must(supabaseAdmin.from('notifications').select('id').eq('user_id', U.admin.id).eq('type', 'OKR'))).length;
    const ci = await okr('emp1', 'POST', `/key-results/${k.body.keyResult?.id}/checkins`, { value: 10 });
    if (ci.status !== 201 || ci.body.objectiveProgress?.health !== 'OFF_TRACK') bad.push(`check-in:${ci.status} health ${ci.body.objectiveProgress?.health}`);
    const after = (await must(supabaseAdmin.from('notifications').select('id').eq('user_id', U.admin.id).eq('type', 'OKR'))).length;
    if (after !== before + 1) bad.push(`owner notifications ${before} -> ${after}`);
    const ov = await okr('admin', 'PATCH', `/objectives/${id}`, { health_override: 'ON_TRACK' });
    const got = await okr('admin', 'GET', `/objectives/${id}`);
    if (ov.status !== 200 || got.body.objective?.progress?.health !== 'ON_TRACK') bad.push('override did not win');
    return bad.length ? bad.join(', ') : true;
  });

  await check('O9', 'the REST API gives clients no access to the OKR tables or views', async () => {
    const bad = [];
    for (const t of ['okr_cycles', 'objectives', 'key_results', 'okr_checkins', 'objective_progress', 'key_result_progress']) {
      const g = await rest(U.emp1.token, 'GET', `${t}?select=*&limit=1`);
      if (g.status < 400) bad.push(`read ${t}:${g.status}`);
      const w = await rest(U.emp1.token, 'POST', t, { company_id: ids.A });
      if (w.status < 400) bad.push(`write ${t}:${w.status}`);
      const a = await rest(null, 'GET', `${t}?select=*&limit=1`);
      if (a.status < 400) bad.push(`anon read ${t}:${a.status}`);
    }
    return bad.length ? bad.join(', ') : true;
  });

  // --- T11 removal evicts sockets (destructive for the fixture, so near the end)
  await check('T11', 'removed member with an open socket receives nothing afterwards', async () => {
    const s = await connectSocket(U.emp2.token);
    if (s.error) return s.error;
    const got = collect(s.socket, 'new_message');
    s.socket.emit('join_company', ids.A); s.socket.emit('join_chat', ids.chatA);
    await sleep(800);
    const del = await api(U.owner.token, 'DELETE', `/api/companies/${ids.A}/members/${ids.mEmp2}`);
    if (![200, 204].includes(del.status)) { s.socket.close(); return `remove ${del.status} ${JSON.stringify(del.body).slice(0, 120)}`; }
    await sleep(500);
    await api(U.owner.token, 'POST', `/api/companies/${ids.A}/communication/chats/${ids.chatA}/messages`, { content: 'p0 after removal' });
    await sleep(1200);
    s.socket.close();
    const after = await api(U.emp2.token, 'GET', `/api/companies/${ids.A}/tasks`);
    return (got.length === 0 && after.status === 403) ? true : `received ${got.length}, api ${after.status}`;
  });


  // --- T7 login (last: it locks this server instance's login limiter)
  await check('T7', 'username login: no email leak, same 401, rate limit after repeated failures', async () => {
    const bad = [];
    const good = await api(null, 'POST', '/api/auth/login', { username: U.emp1.username, password: U.emp1.password });
    if (good.status !== 200 || !good.body?.session?.access_token) bad.push(`valid login:${good.status}`);
    if (JSON.stringify(good.body).includes('@')) bad.push('email in valid login response');
    const wrong = await api(null, 'POST', '/api/auth/login', { username: U.emp1.username, password: 'wrong-password-1' });
    const unknown = await api(null, 'POST', '/api/auth/login', { username: 'nobody' + tag, password: 'wrong-password-1' });
    if (wrong.status !== 401 || unknown.status !== 401 || JSON.stringify(wrong.body) !== JSON.stringify(unknown.body)) bad.push(`responses differ: ${wrong.status}/${unknown.status}`);
    if (JSON.stringify(wrong.body).includes('@') || JSON.stringify(unknown.body).includes('@')) bad.push('email in failure response');
    const star = await api(null, 'POST', '/api/auth/login', { username: '*', password: 'x' });
    if (star.status !== 401) bad.push(`wildcard username:${star.status}`);
    let limited = 0;
    for (let i = 0; i < 14; i += 1) {
      const r = await api(null, 'POST', '/api/auth/login', { username: 'nobody' + tag, password: 'wrong-password-1' });
      if (r.status === 429) { limited = i + 3; break; }
    }
    if (!limited || limited > 12) bad.push(`rate limit hit after ${limited || 'never'} failures`);
    const exposed = await api(null, 'POST', '/api/auth/resolve-email', { username: U.emp1.username });
    if (exposed.status !== 404) bad.push(`resolve-email still answers:${exposed.status}`);
    return bad.length ? bad.join(', ') : true;
  });
}

// ---------- cleanup ----------
async function cleanup() {
  const errs = [];
  const run = async (label, p) => { try { const { error } = await p; if (error) errs.push(`${label}: ${error.message}`); } catch (e) { errs.push(`${label}: ${e.message}`); } };
  const cids = [ids.A, ids.B].filter(Boolean);
  const uids = Object.values(users).map((u) => u.id);
  // Private-bucket objects created by this run live under <kind>/<companyId>/<ownerId>/.
  for (const kind of ['proof', 'chat', 'task']) {
    for (const cid of cids) {
      try {
        const bucket = supabaseAdmin.storage.from('worksphere-private');
        const { data: owners } = await bucket.list(`${kind}/${cid}`);
        for (const o of owners || []) {
          const { data: files } = await bucket.list(`${kind}/${cid}/${o.name}`);
          const paths = (files || []).map((f) => `${kind}/${cid}/${o.name}/${f.name}`);
          if (paths.length) await bucket.remove(paths);
        }
      } catch (e) { errs.push(`storage cleanup ${kind}: ${e.message}`); }
    }
  }
  const sel = async (table, col, vals) => (vals.length ? ((await supabaseAdmin.from(table).select('id').in(col, vals)).data || []).map((r) => r.id) : []);
  const chatIds = await sel('chats', 'company_id', cids);
  const taskIds = await sel('tasks', 'company_id', cids);
  const projIds = await sel('projects', 'company_id', cids);
  const del = (table, col, vals) => (vals.length ? run(`delete ${table}`, supabaseAdmin.from(table).delete().in(col, vals)) : null);
  // OKR rows first: objectives, key results and cycles reference departments and each other without cascades.
  await del('okr_checkins', 'company_id', cids);
  await del('key_results', 'company_id', cids);
  await del('objectives', 'company_id', cids);
  await del('okr_cycles', 'company_id', cids);
  await del('messages', 'chat_id', chatIds);
  await del('chats', 'company_id', cids);
  await del('subtasks', 'task_id', taskIds);
  await del('proof_of_work', 'task_id', taskIds);
  await del('task_rejections', 'task_id', taskIds);
  await del('tasks', 'company_id', cids);
  await del('project_members', 'project_id', projIds);
  await del('projects', 'company_id', cids);
  await del('attendance', 'company_id', cids);
  await del('leaves', 'company_id', cids);
  await del('activity_logs', 'company_id', cids);
  await del('invitations', 'company_id', cids);
  await del('company_verifications', 'company_id', cids);
  await del('notifications', 'company_id', cids);
  await del('notifications', 'user_id', uids);
  await del('company_members', 'company_id', cids);
  await del('departments', 'company_id', cids);
  await del('companies', 'id', cids);
  for (const u of Object.values(users)) {
    const { error } = await supabaseAdmin.auth.admin.deleteUser(u.id);
    if (error) errs.push(`deleteUser ${u.username}: ${error.message}`);
  }
  await del('profiles', 'id', uids);
  const left = {
    companies: (await supabaseAdmin.from('companies').select('id').like('unique_id', `P0T-${tag}-%`)).data?.length,
    profiles: (await supabaseAdmin.from('profiles').select('id').like('username', `p0%${tag}`)).data?.length,
  };
  return { errs, left };
}

(async () => {
  let server;
  try {
    console.log(`Phase 0 live test, tag ${tag}, project host ${new URL(SUPABASE_URL).host}`);
    server = await startServer();
    record('T21', 'server starts cleanly and answers /api/health', true);
    await seed();
    await runTests();
  } catch (e) {
    record('HARNESS', 'harness error', false, e.message);
  } finally {
    if (server) server.child.removeAllListeners('exit');
    if (server) server.child.kill();
    const c = await cleanup();
    console.log('\nCleanup:', c.errs.length ? c.errs.join(' | ') : 'no errors', '| leftovers', JSON.stringify(c.left));
    const failed = results.filter((r) => !r.pass);
    console.log(`\n${results.length - failed.length}/${results.length} passed`);
    if (failed.length) failed.forEach((r) => console.log(`  FAILED ${r.id}: ${r.detail}`));
    process.exit(failed.length || c.errs.length ? 1 : 0);
  }
})();
