// Reads what a month of pay is made of (docs/pay.md). pay-math.js does the adding up.
const { supabaseAdmin } = require('../config/supabase');
const { clock, addDays, startOf } = require('./clock');
const { reachedIn } = require('./goal-numbers');
const { payOf, holds } = require('./pay-math');
const { allRows } = require('./rows');

const RULE = 'id, user_id, kind, amount, about, service_id, key_result_id, task_word, own_part, starts_on, ends_on, created_at, service:services(name), number:key_results(objective:objectives(title))';
const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/** A rule as the screens and the sums use it. `label`: the service or the goal it is about. */
const ruleOut = ({ service, number, created_at: _made, ...rule }) => ({ ...rule, amount: Number(rule.amount), label: service?.name || number?.objective?.title || null });

/** Every rule that holds on some day from `from` on. Without `from`, all of them. */
const loadRules = async (companyId, from = null) => (await allRows(() => {
  const query = supabaseAdmin.from('pay_rules').select(RULE).eq('company_id', companyId).order('created_at').order('id');
  return from ? query.or(`ends_on.is.null,ends_on.gte.${from}`) : query;
})).map(ruleOut);

const loadPeople = async (companyId) => (await allRows(() => supabaseAdmin.from('company_members')
  .select('id, user_id, role, status, joined_at, profile:profiles!fk_company_members_profiles(name, username, avatar_url)').eq('company_id', companyId).order('id')))
  .map((m) => ({
    user_id: m.user_id, role: m.role, active: m.status === 'ACTIVE', joined: m.joined_at ? clock(new Date(m.joined_at)).today : null,
    name: m.profile?.name || m.profile?.username || 'Someone', avatar_url: m.profile?.avatar_url || null,
  }));

/** Everything the rules count between two days. `userId`: only this person's. */
const loadFacts = async (companyId, rules, { start, end }, { userId = null, month = null } = {}) => {
  const has = (...kinds) => rules.some((r) => kinds.includes(r.kind));
  const own = (query, column) => (userId ? query.eq(column, userId) : query);
  const from = startOf(start).toISOString();
  const until = startOf(addDays(end, 1)).toISOString();
  const between = (column) => `${column}.gte."${from}",${column}.lt."${until}"`;
  const entryGoals = [...new Set(rules.filter((r) => r.kind === 'PERCENT' && r.key_result_id).map((r) => r.key_result_id))];
  const [days, tasks, entries, goals, extras, paid] = await Promise.all([
    has('DAY') ? allRows(() => own(supabaseAdmin.from('attendance').select('id, user_id, day:date').eq('company_id', companyId).eq('status', 'PRESENT').gte('date', start).lte('date', end), 'user_id').order('id')) : [],
    has('PERCENT', 'TASK') ? allRows(() => own(supabaseAdmin.from('tasks').select('id, title, assigned_to, reviewed_at, updated_at, sale:task_sales(items)').eq('company_id', companyId).eq('status', 'COMPLETED')
      .not('assigned_to', 'is', null).or(`and(${between('reviewed_at')}),and(reviewed_at.is.null,${between('updated_at')})`), 'assigned_to').order('id')) : [],
    entryGoals.length ? allRows(() => own(supabaseAdmin.from('goal_entries').select('id, key_result_id, user_id, day, amount').eq('company_id', companyId).in('key_result_id', entryGoals).gte('day', start).lte('day', end), 'user_id').order('id')) : [],
    reachedIn(companyId, [...new Set(rules.filter((r) => r.kind === 'GOAL' && r.key_result_id).map((r) => r.key_result_id))], { start, end }),
    month ? allRows(() => own(supabaseAdmin.from('pay_extras').select('id, user_id, day, amount, note').eq('company_id', companyId).gte('day', start).lte('day', end), 'user_id').order('day').order('id')) : [],
    month && has('PERCENT', 'TASK') ? allRows(() => own(supabaseAdmin.from('pay_months').select('id, user_id, lines').eq('company_id', companyId).neq('month', month), 'user_id').order('id')) : [],
  ]);
  const paidTasks = new Map();
  paid.forEach((p) => {
    if (!paidTasks.has(p.user_id)) paidTasks.set(p.user_id, new Set());
    p.lines.forEach((l) => (l.tasks || []).forEach((id) => paidTasks.get(p.user_id).add(id)));
  });
  return {
    days, entries: entries.map((e) => ({ ...e, amount: Number(e.amount) })), goals, extras, paidTasks,
    tasks: tasks.map((t) => ({ id: t.id, title: t.title, assigned_to: t.assigned_to, day: clock(new Date(t.reviewed_at || t.updated_at)).today, items: t.sale?.items || [] })),
  };
};

/** The tasks behind a line are for the server alone. */
const lineOut = ({ tasks, ...line }) => (tasks?.length ? { ...line, from_tasks: tasks.length } : line);

/** A month of pay for one person, or for everyone who has any: [{ person, lines, total, paid }], `lines` as saved. */
const loadMonth = async (companyId, period, { userId = null } = {}) => {
  const [all, people, paidRows] = await Promise.all([
    loadRules(companyId, period.start),
    loadPeople(companyId),
    allRows(() => {
      const query = supabaseAdmin.from('pay_months').select('id, user_id, lines, total, currency, paid_at').eq('company_id', companyId).eq('month', period.start).order('id');
      return userId ? query.eq('user_id', userId) : query;
    }),
  ]);
  const rules = all.filter((r) => r.starts_on <= period.end && (!userId || !r.user_id || r.user_id === userId));
  const facts = await loadFacts(companyId, rules, period, { userId, month: period.start });
  return people.filter((p) => !userId || p.user_id === userId).map((person) => {
    const paid = paidRows.find((p) => p.user_id === person.user_id);
    if (paid) return { person, lines: paid.lines, total: Number(paid.total), paid: { id: paid.id, at: paid.paid_at, currency: paid.currency } };
    return { person, ...payOf(rules, person, period, facts), paid: null };
  }).filter((row) => userId || row.lines.length || row.paid);
};

/**
 * Somebody leaves: their own rules end today. A salary for everyone, which nobody could see the end of later, becomes
 * a rule of their own that ends today. Leaving goes on when this fails.
 */
const endPay = async (companyId, member) => {
  try {
    const { today } = clock();
    const rules = (await loadRules(companyId, today)).filter((r) => !r.user_id || r.user_id === member.user_id);
    const own = rules.filter((r) => r.user_id);
    const shared = !own.some((r) => r.kind === 'MONTH' && holds(r, today)) && rules.find((r) => !r.user_id && r.kind === 'MONTH' && holds(r, today));
    if (shared) {
      const joined = member.joined_at ? clock(new Date(member.joined_at)).today : shared.starts_on;
      await read(supabaseAdmin.from('pay_rules').insert({ company_id: companyId, user_id: member.user_id, kind: 'MONTH', amount: shared.amount, starts_on: joined > shared.starts_on ? joined : shared.starts_on, ends_on: today }));
    }
    const later = own.filter((r) => r.starts_on > today).map((r) => r.id);
    const now = own.filter((r) => r.starts_on <= today).map((r) => r.id);
    if (later.length) await read(supabaseAdmin.from('pay_rules').delete().eq('company_id', companyId).in('id', later));
    if (now.length) await read(supabaseAdmin.from('pay_rules').update({ ends_on: today }).eq('company_id', companyId).in('id', now));
  } catch (error) {
    console.error('Pay of a leaver:', error.message);
  }
};

/** Adds `has_pay` to the company of each membership: whether there is a Pay page for this person. Never throws. */
const markPay = async (userId, memberships) => {
  try {
    const ids = memberships.map((m) => m.companies?.id).filter(Boolean);
    if (!ids.length) return memberships;
    const has = new Set();
    await Promise.all([
      read(supabaseAdmin.from('pay_rules').select('company_id, user_id').in('company_id', ids).or(`user_id.is.null,user_id.eq.${userId}`)),
      read(supabaseAdmin.from('pay_months').select('company_id').in('company_id', ids).eq('user_id', userId)),
      read(supabaseAdmin.from('pay_extras').select('company_id').in('company_id', ids).eq('user_id', userId)),
    ].map(async (rows) => (await rows).forEach((r) => has.add(r.company_id))));
    return memberships.map((m) => (m.companies ? { ...m, companies: { ...m.companies, has_pay: m.role === 'OWNER' || has.has(m.companies.id) } } : m));
  } catch (error) {
    console.error('Who has pay:', error.message);
    return memberships;
  }
};

module.exports = { markPay, loadRules, loadPeople, loadFacts, loadMonth, lineOut, endPay };
