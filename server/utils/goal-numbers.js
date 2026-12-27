// Where goals stand. The numbers come from the work itself, from amounts people add, or from check-ins
// (docs/goals.md). The database gives sums per day and person (goal_numbers, migration 52); goal-math.js judges them.
const { supabaseAdmin } = require('../config/supabase');
const { clock, addDays } = require('./clock');
const { loadRules } = require('./leave');
const { periodOf, earlierPeriods, targetOn, paceOf, todayOf, judge, summarise } = require('./goal-math');

const EARLIER_SHOWN = 6;
const IDS_AT_ONCE = 100;
/** Sources that are a share of something, in percent, or a number of things that should stay low. */
const SHARES_OF = { ON_TIME: ['tasks', 'on_time', 'dated'], FIRST_TIME: ['tasks', 'first_time', 'done'], HAPPY: ['answers', 'good', 'answered'] };
const PERCENT_SOURCES = Object.keys(SHARES_OF);
/** Sources that can be split between people. */
const SPLIT_SOURCES = ['ENTRIES', 'TASKS_DONE', 'SALES'];

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

const inGroups = async (table, columns, column, ids) => {
  const groups = [];
  for (let i = 0; i < ids.length; i += IDS_AT_ONCE) groups.push(ids.slice(i, i + IDS_AT_ONCE));
  return (await Promise.all(groups.map((some) => read(supabaseAdmin.from(table).select(columns).in(column, some).order('created_at', { ascending: true }))))).flat();
};

const factsSince = async (companyId, from, words) => {
  const { data, error } = await supabaseAdmin.rpc('goal_numbers', { p_company: companyId, p_from: from, p_words: ['', ...words] });
  if (error) throw error;
  return data;
};

const total = (rows, key) => rows.reduce((sum, row) => sum + Number(row[key]), 0);

/** The people whose work counts for a goal: null for everyone's. */
const peopleOf = (goal, members) => {
  if (goal.level === 'INDIVIDUAL') return new Set([goal.owner_id]);
  if (goal.level === 'DEPARTMENT') return new Set(members.filter((m) => m.department_id === goal.department_id).map((m) => m.user_id));
  return null;
};

/** What a number was from one day to another. `person`: only what that person added to it. */
const valueOf = (keyResult, goal, facts, { start, end }, people, person = null) => {
  const within = (rows, anyone = false) => rows.filter((r) => r.day >= start && r.day <= end
    && (person ? r.person === person : anyone || !people || people.has(r.person)));
  const { source } = keyResult;
  if (source === 'ENTRIES') return Number(keyResult.start_value) * (person ? 0 : 1) + total(within(facts.entries.filter((e) => e.kr === keyResult.id), true), 'amount');
  if (source === 'TASKS_DONE') return total(within(facts.tasks.filter((t) => t.word === (keyResult.task_word || ''))), 'done');
  if (source === 'SALES') return total(within(facts.tasks.filter((t) => t.word === (keyResult.task_word || ''))), 'sales');
  if (source === 'COMPLAINTS') return total(within(facts.answers), 'wrong');
  if (SHARES_OF[source]) {
    const [table, part, whole] = SHARES_OF[source];
    const rows = within(facts[table].filter((r) => table === 'answers' || r.word === (keyResult.task_word || '')));
    const all = total(rows, whole);
    return all ? Math.round((total(rows, part) / all) * 1000) / 10 : null;
  }
  if (source === 'WORK') {
    const work = facts.work.find((w) => w.goal === goal.id);
    return work ? Math.round((work.done / work.total) * 1000) / 10 : 0;
  }
  const checkins = facts.checkins.filter((c) => c.kr === keyResult.id && c.day >= start && c.day <= end).sort((a, b) => (a.day < b.day ? 1 : -1));
  return checkins.length ? Number(checkins[0].value) : null;
};

/** The same now. A number typed by hand for a goal that does not repeat keeps its last value, however old. */
const valueNow = (keyResult, goal, facts, period, people) => {
  if (keyResult.source === 'CHECKIN' && !goal.repeats && keyResult.aim === 'REACH') return Number(keyResult.current_value);
  return valueOf(keyResult, goal, facts, period, people);
};

/**
 * Adds to each goal: `period`, `progress` (key_result_count, progress_pct, elapsed_pct, health) and `keyResults`, each
 * with its own `progress` and `shares`. Those that come in day by day also have `today`: what it asks for and what came in.
 *   since     a day: also `moved` and `updated`, what changed since then
 *   earlier   true: also `earlier`, how its number did in the periods before
 */
const withNumbers = async (companyId, goals, { now = new Date(), since = null, earlier = false } = {}) => {
  if (!goals.length) return [];
  const { today } = clock(now);
  const ids = goals.map((g) => g.id);
  const cycleIds = [...new Set(goals.map((g) => g.cycle_id).filter(Boolean))];
  const [cycles, keyResults, { rules, holidays }] = await Promise.all([
    cycleIds.length ? inGroups('okr_cycles', 'id, name, start_date, end_date, status, created_at', 'id', cycleIds) : [],
    inGroups('key_results', '*', 'objective_id', ids),
    loadRules(companyId),
  ]);
  const cycleOf = new Map(cycles.map((c) => [c.id, c]));
  const periods = new Map(goals.map((g) => [g.id, periodOf(g, cycleOf.get(g.cycle_id), today)]));
  const before = new Map(goals.map((g) => [g.id, earlier ? earlierPeriods(g, today, EARLIER_SHOWN) : []]));

  const from = [since, ...[...periods.values()].map((p) => p?.start), ...[...before.values()].map((list) => list.at(-1)?.start)].filter(Boolean).sort()[0] || today;
  const words = [...new Set(keyResults.map((k) => k.task_word).filter(Boolean))];
  const splits = keyResults.filter((k) => SPLIT_SOURCES.includes(k.source)).map((k) => k.id);
  const [facts, shares, members] = await Promise.all([
    keyResults.length ? factsSince(companyId, from, words) : { tasks: [], answers: [], entries: [], checkins: [], work: [] },
    splits.length ? inGroups('goal_shares', 'id, key_result_id, user_id, target, created_at', 'key_result_id', splits) : [],
    goals.some((g) => g.level === 'DEPARTMENT') ? read(supabaseAdmin.from('company_members').select('user_id, department_id').eq('company_id', companyId).eq('status', 'ACTIVE')) : [],
  ]);

  return goals.map((goal) => {
    const period = periods.get(goal.id);
    const cycle = cycleOf.get(goal.cycle_id) || null;
    if (!period) return { ...goal, cycle, period, keyResults: [], progress: summarise(goal, [], null) };
    const pace = paceOf(goal, period, today, { rules, holidays });
    const people = peopleOf(goal, members);
    const onlyToday = { start: today, end: today };
    // What came in today, without the amount the goal started with.
    const cameIn = (k, person) => valueOf({ ...k, start_value: 0 }, goal, facts, onlyToday, people, person);
    const numbers = keyResults.filter((k) => k.objective_id === goal.id).map((k) => ({
      ...k,
      progress: judge(k, valueNow(k, goal, facts, period, people), pace),
      today: SPLIT_SOURCES.includes(k.source) && k.aim === 'REACH' ? todayOf(Number(k.target_value), valueNow(k, goal, facts, period, people), cameIn(k), pace) : null,
      shares: shares.filter((s) => s.key_result_id === k.id).map((s) => {
        const value = valueOf(k, goal, facts, period, people, s.user_id);
        const target = s.target === null ? null : Number(s.target);
        return { user_id: s.user_id, target, today: target === null ? null : todayOf(target, value, cameIn(k, s.user_id), pace), ...(target === null ? { value, progress_pct: null, health: null, need_per_day: null } : judge({ ...k, start_value: 0 }, value, pace, target)) };
      }),
    }));
    const progress = summarise(goal, numbers, pace);
    const result = {
      ...goal, cycle, period: { ...period, days_left: pace.left, ended: pace.ended }, progress, keyResults: numbers,
      over: pace.ended || cycle?.status === 'CLOSED',
      waits: today < period.start, // its first day is still to come
    };
    if (since) Object.assign(result, movedSince(goal, numbers, facts, period, people, pace, since, progress));
    if (earlier) {
      const [main] = numbers;
      result.earlier = !main ? [] : before.get(goal.id).map((p) => {
        const value = valueOf(main, goal, facts, p, people);
        const target = targetOn(main, p.end);
        return { ...p, value: value ?? (main.aim === 'REACH' ? Number(main.start_value) : null), target, met: value === null ? null : judge(main, value, { ended: true, left: 0, elapsed: 100 }, target).health === 'ON_TRACK' };
      });
    }
    return result;
  });
};

/** Points gained since a day, within the period the goal is in now, and whether anything came in since then. */
const movedSince = (goal, numbers, facts, period, people, pace, since, progress) => {
  if (since <= period.start) return { moved: Math.round(progress.progress_pct), updated: progress.progress_pct > 0 };
  const until = { start: period.start, end: addDays(since, -1) };
  // Linked work keeps no history of its own: it is left as it is.
  const then = numbers.map((k) => (k.source === 'WORK' ? k : { ...k, progress: judge(k, valueOf(k, goal, facts, until, people), pace) }));
  const recent = { start: since, end: period.end };
  const updated = numbers.some((k) => (k.source === 'ENTRIES' ? facts.entries.some((e) => e.kr === k.id && e.day >= since)
    : k.source === 'WORK' ? false : Boolean(valueOf(k, goal, facts, recent, people) ?? 0) || facts.checkins.some((c) => c.kr === k.id && c.day >= since)));
  return { moved: Math.round(progress.progress_pct - summarise(goal, then, pace).progress_pct), updated };
};

/** What a source would have given over the last 30 days, to help choose a target. */
const lastThirtyDays = async (companyId, { source, taskWord = null, level, departmentId = null, ownerId = null }, now = new Date()) => {
  const { today } = clock(now);
  const period = { start: addDays(today, -29), end: today };
  const goal = { level, department_id: departmentId, owner_id: ownerId };
  const [facts, members] = await Promise.all([
    factsSince(companyId, period.start, taskWord ? [taskWord] : []),
    level === 'DEPARTMENT' ? read(supabaseAdmin.from('company_members').select('user_id, department_id').eq('company_id', companyId).eq('status', 'ACTIVE')) : [],
  ]);
  return valueOf({ source, task_word: taskWord, start_value: 0 }, goal, facts, period, peopleOf(goal, members));
};

/**
 * For pay: the periods of these numbers that end between two days, and whether they were reached.
 * Map(key result → [{ start, end, met, own, people }]). `own`: the people who reached their own part. `people`: whose
 * goal it is, or null for everyone's. Something to reach counts as soon as it is; a level to keep only when it is over.
 */
const reachedIn = async (companyId, keyResultIds, { start, end }, now = new Date()) => {
  const found = new Map();
  if (!keyResultIds.length) return found;
  const { today } = clock(now);
  const keyResults = await inGroups('key_results', '*', 'id', keyResultIds);
  const goals = await inGroups('objectives', '*', 'id', [...new Set(keyResults.map((k) => k.objective_id))]);
  const cycleIds = [...new Set(goals.map((g) => g.cycle_id).filter(Boolean))];
  const cycles = cycleIds.length ? await inGroups('okr_cycles', 'id, start_date, end_date, created_at', 'id', cycleIds) : [];
  const wanted = keyResults.map((k) => {
    const goal = goals.find((g) => g.id === k.objective_id && g.company_id === companyId);
    if (!goal || goal.status === 'DRAFT') return null;
    const periods = [];
    let period = periodOf(goal, cycles.find((c) => c.id === goal.cycle_id), start);
    while (period && period.start <= end) {
      if (period.end >= start && period.end <= end) periods.push(period);
      period = goal.repeats ? periodOf(goal, null, addDays(period.end, 1)) : null;
    }
    return { k, goal, periods };
  }).filter((w) => w?.periods.length);
  if (!wanted.length) return found;
  const [facts, shares, members] = await Promise.all([
    factsSince(companyId, wanted.flatMap((w) => w.periods.map((p) => p.start)).sort()[0], [...new Set(keyResults.map((k) => k.task_word).filter(Boolean))]),
    inGroups('goal_shares', 'id, key_result_id, user_id, target, created_at', 'key_result_id', wanted.map((w) => w.k.id)),
    read(supabaseAdmin.from('company_members').select('user_id, department_id').eq('company_id', companyId).eq('status', 'ACTIVE')),
  ]);
  wanted.forEach(({ k, goal, periods }) => {
    const people = peopleOf(goal, members);
    found.set(k.id, periods.map((p) => {
      const ended = today > p.end;
      const value = !goal.repeats && k.source === 'CHECKIN' && k.aim === 'REACH' ? Number(k.current_value) : valueOf(k, goal, facts, p, people);
      const { progress_pct: pct, health } = judge(k, value, { ended, left: 0, elapsed: 100 }, targetOn(k, p.end));
      const own = shares.filter((s) => s.key_result_id === k.id && Number(s.target) > 0 && valueOf(k, goal, facts, p, people, s.user_id) >= Number(s.target));
      return { ...p, people, met: k.aim === 'REACH' ? pct >= 100 : ended && value !== null && health === 'ON_TRACK', own: new Set(own.map((s) => s.user_id)) };
    }));
  });
  return found;
};

module.exports = { PERCENT_SOURCES, SPLIT_SOURCES, withNumbers, lastThirtyDays, reachedIn };
