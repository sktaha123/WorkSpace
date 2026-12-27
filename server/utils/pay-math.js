// What somebody earned in a month (docs/pay.md). Pure functions, days are YYYY-MM-DD.
//
// Different kinds of rules add up. Of rules of one kind only one counts for the same day, piece of work or goal:
// somebody's own before the one for everyone, then the more exact one, then the newest. Steps (OVER, TARGET, FULL) with
// different numbers add up: 1 more above 500, and another 1 above 1000.
const { addDays } = require('./clock');

const cents = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const lastDay = (monthStart) => addDays(new Date(Date.UTC(Number(monthStart.slice(0, 4)), Number(monthStart.slice(5, 7)), 1)).toISOString().slice(0, 10), -1);
const holds = (rule, day) => rule.starts_on <= day && (!rule.ends_on || day <= rule.ends_on);

/** Goes on by itself, whether somebody works or not. */
const runsOn = (rule) => ['MONTH', 'GOAL'].includes(rule.kind) || (rule.kind === 'ALLOWANCE' && rule.per === 'MONTH');
const STEPS = ['OVER', 'TARGET', 'FULL'];

/** Rules of one kind that are for this person. Those for everyone leave the owner out. */
const rulesFor = (rules, kind, person) => rules.filter((r) => r.kind === kind
  && (r.user_id ? r.user_id === person.user_id : person.role !== 'OWNER' && (person.active || !runsOn(r))));
const exact = (rule) => (rule.about === 'SERVICE' ? 2 : rule.task_word ? 1 : 0);
const best = (rules) => [...rules].sort((a, b) => Boolean(b.user_id) - Boolean(a.user_id) || exact(b) - exact(a) || (a.starts_on < b.starts_on ? 1 : a.starts_on > b.starts_on ? -1 : 0))[0];

/** Adds up per rule, in the order the rules first count. */
const tally = () => {
  const lines = new Map();
  return {
    add: (rule, count, task = null) => {
      const line = lines.get(rule.id) || { rule, count: 0, tasks: new Set() };
      line.count += count;
      if (task) line.tasks.add(task);
      lines.set(rule.id, line);
    },
    all: () => [...lines.values()],
  };
};
const lineOf = (rule, more) => ({ rule_id: rule.id, kind: rule.kind, about: rule.about, label: rule.label || null, rate: Number(rule.amount), ...more });

/** An amount a month, shared by its days. */
const monthly = (mine, person, { start, end }) => {
  const days = Number(lastDay(`${start.slice(0, 7)}-01`).slice(8));
  const found = tally();
  for (let day = start; day <= end; day = addDays(day, 1)) {
    const rule = best(mine.filter((r) => holds(r, day) && (r.user_id || !person.joined || person.joined <= day)));
    if (rule) found.add(rule, 1);
  }
  return found.all().map(({ rule, count }) => lineOf(rule, { count, of: days, amount: cents((Number(rule.amount) * count) / days) }));
};

const salary = (rules, person, period) => monthly(rulesFor(rules, 'MONTH', person), person, period);

/** An amount for each of these days. */
const perDay = (mine, days) => {
  const found = tally();
  days.forEach(({ day }) => {
    const rule = best(mine.filter((r) => holds(r, day)));
    if (rule) found.add(rule, 1);
  });
  return found.all().map(({ rule, count }) => lineOf(rule, { count, amount: cents(Number(rule.amount) * count) }));
};

const ownDays = (person, facts) => facts.days.filter((d) => d.user_id === person.user_id);
const daysWorked = (rules, person, period, facts) => perDay(rulesFor(rules, 'DAY', person), ownDays(person, facts));
/** On top, for a day the company is closed. */
const daysOff = (rules, person, period, facts) => perDay(rulesFor(rules, 'OFFDAY', person), ownDays(person, facts).filter((d) => d.off));

/** Travel, food, rent: each by its own name. */
const allowances = (rules, person, period, facts) => {
  const all = rulesFor(rules, 'ALLOWANCE', person);
  const nameOf = (r) => `${r.per} ${r.task_word.toLowerCase()}`;
  return [...new Set(all.map(nameOf))].flatMap((name) => {
    const mine = all.filter((r) => nameOf(r) === name);
    return mine[0].per === 'MONTH' ? monthly(mine, person, period) : perDay(mine, ownDays(person, facts));
  }).map((line) => ({ ...line, label: all.find((r) => r.id === line.rule_id).task_word }));
};

const countsOf = (person, facts) => (facts.counts || []).filter((c) => c.user_id === person.user_id);
const pieces = (rules, person, period, facts) => {
  const mine = rulesFor(rules, 'PIECE', person);
  const found = tally();
  countsOf(person, facts).forEach((c) => {
    const rule = best(mine.filter((r) => r.item_id === c.item_id && holds(r, c.day)));
    if (rule) found.add(rule, c.qty);
  });
  return found.all().map(({ rule, count }) => lineOf(rule, { count: cents(count), amount: cents(Number(rule.amount) * count) }));
};

/**
 * Pay from a number on: `made` is [{ day, qty }], added up each day or over the whole period. OVER pays for each one
 * above the number, the others once when it is reached, on the day that happens.
 */
const steps = (mine, made) => {
  const found = tally();
  const byDay = new Map();
  made.forEach(({ day, qty }) => byDay.set(day, cents((byDay.get(day) || 0) + qty)));
  ['DAY', 'MONTH'].forEach((per) => {
    const levels = [...new Set(mine.filter((r) => r.per === per).map((r) => r.over_count))];
    let sum = 0;
    [...byDay].sort(([a], [b]) => (a < b ? -1 : 1)).forEach(([day, qty]) => {
      const before = per === 'DAY' ? 0 : sum;
      sum = cents(before + qty);
      const now = mine.filter((r) => r.per === per && holds(r, day));
      const own = now.filter((r) => r.user_id); // their own steps take the place of all those for everyone
      levels.forEach((level) => {
        const rule = best((own.length ? own : now).filter((r) => r.over_count === level));
        if (!rule) return;
        if (rule.kind === 'OVER') { const more = cents(Math.max(0, sum - level) - Math.max(0, before - level)); if (more > 0) found.add(rule, more); }
        else if (before < level && sum >= level) found.add(rule, 1);
      });
    });
  });
  return found.all().map(({ rule, count }) => lineOf(rule, { count: cents(count), over: rule.over_count, per: rule.per, amount: cents(Number(rule.amount) * count) }));
};
const itemSteps = (kind) => (rules, person, period, facts) => {
  const mine = rulesFor(rules, kind, person);
  const counts = countsOf(person, facts);
  return [...new Set(mine.map((r) => r.item_id))].flatMap((id) => steps(mine.filter((r) => r.item_id === id), counts.filter((c) => c.item_id === id)));
};
const fullMonth = (rules, person, period, facts) => steps(rulesFor(rules, 'FULL', person), ownDays(person, facts).map(({ day }) => ({ day, qty: 1 })));

/** An amount for each of these pieces of work: [{ id, day }]. */
const each = (mine, work) => {
  const found = tally();
  work.forEach(({ id, day }) => { const rule = best(mine.filter((r) => holds(r, day))); if (rule) found.add(rule, 1, id); });
  return found.all().map(({ rule, count, tasks }) => ({ rule, count, tasks: [...tasks] }));
};
const onTime = (rules, person, period, facts, tasks) => each(rulesFor(rules, 'ON_TIME', person), tasks.filter((t) => t.on_time))
  .map(({ rule, count, tasks: of }) => lineOf(rule, { count, amount: cents(Number(rule.amount) * count), tasks: of }));
// Without `tasks`: a customer often answers after the work itself was paid.
const happy = (rules, person, period, facts) => each(rulesFor(rules, 'HAPPY', person), (facts.answers || []).filter((a) => a.user_id === person.user_id))
  .map(({ rule, count }) => lineOf(rule, { count, amount: cents(Number(rule.amount) * count) }));

const shares = (rules, person, period, facts, tasks) => {
  const mine = rulesFor(rules, 'PERCENT', person);
  const found = tally();
  tasks.forEach((task) => (task.items || []).forEach((item) => {
    const rule = best(mine.filter((r) => r.about !== 'GOAL' && holds(r, task.day) && (r.about === 'ALL' || (r.service_id && r.service_id === item.service))));
    if (rule) found.add(rule, item.price * item.qty, task.id);
  }));
  facts.entries.filter((e) => e.user_id === person.user_id).forEach((entry) => {
    const rule = best(mine.filter((r) => r.about === 'GOAL' && r.key_result_id === entry.key_result_id && holds(r, entry.day)));
    if (rule) found.add(rule, entry.amount);
  });
  return found.all().map(({ rule, count, tasks: of }) => lineOf(rule, { base: cents(count), amount: cents((count * Number(rule.amount)) / 100), tasks: [...of] }));
};

const perTask = (rules, person, period, facts, tasks) => {
  const mine = rulesFor(rules, 'TASK', person);
  const found = tally();
  tasks.forEach((task) => {
    const now = mine.filter((r) => holds(r, task.day));
    const listed = now.filter((r) => r.about === 'SERVICE' && r.service_id && (task.items || []).some((i) => i.service === r.service_id));
    const others = now.filter((r) => r.about === 'ALL' && (!r.task_word || task.title.toLowerCase().includes(r.task_word.toLowerCase())));
    const top = best([...listed, ...others]);
    if (!top) return;
    if (top.about === 'ALL') { found.add(top, 1, task.id); return; }
    // Each service on the task by itself.
    new Set(listed.map((r) => r.service_id)).forEach((service) => {
      const rule = best(listed.filter((r) => r.service_id === service));
      if (Boolean(rule.user_id) !== Boolean(top.user_id)) return;
      found.add(rule, task.items.filter((i) => i.service === service).reduce((sum, i) => sum + i.qty, 0), task.id);
    });
  });
  return found.all().map(({ rule, count, tasks: of }) => lineOf(rule, { count: cents(count), word: rule.task_word || null, amount: cents(Number(rule.amount) * count), tasks: [...of] }));
};

const bonuses = (rules, person, period, facts) => {
  const mine = rulesFor(rules, 'GOAL', person).filter((r) => r.key_result_id);
  const found = tally();
  new Set(mine.map((r) => r.key_result_id)).forEach((id) => (facts.goals.get(id) || []).forEach((p) => {
    const rule = best(mine.filter((r) => r.key_result_id === id && holds(r, p.end)));
    if (!rule) return;
    // A goal of one department is for its own people, unless the rule names somebody.
    if (!rule.user_id && p.people && !p.people.has(person.user_id)) return;
    if (rule.own_part ? p.own.has(person.user_id) : p.met) found.add(rule, 1);
  }));
  return found.all().map(({ rule, count }) => lineOf(rule, { count, own: rule.own_part, amount: cents(Number(rule.amount) * count) }));
};

const PARTS = [salary, daysWorked, daysOff, pieces, itemSteps('OVER'), itemSteps('TARGET'), shares, perTask, onTime, happy, bonuses, fullMonth, allowances];

/**
 * One person's month: { lines, total }.
 *   person   { user_id, role, active, joined }
 *   facts    { days: [{ user_id, day, off }], tasks: [{ id, title, assigned_to, day, items, on_time }],
 *              counts: [{ user_id, item_id, day, qty }], answers: [{ id, user_id, day }] (tasks a customer was happy with),
 *              entries: [{ key_result_id, user_id, day, amount }], goals: Map(key result → [{ end, met, own, people }]),
 *              extras: [{ id, user_id, day, amount, note }], paidTasks: Map(person → Set of tasks paid in another month) }
 */
const payOf = (rules, person, period, facts) => {
  const paid = facts.paidTasks?.get(person.user_id);
  const tasks = facts.tasks.filter((t) => t.assigned_to === person.user_id && !paid?.has(t.id));
  const lines = PARTS.flatMap((part) => part(rules, person, period, facts, tasks)).filter((l) => l.amount !== 0).map(({ rule_id: _rule, ...line }) => line);
  facts.extras.filter((e) => e.user_id === person.user_id).forEach((e) => lines.push({ kind: 'EXTRA', id: e.id, label: e.note, day: e.day, amount: Number(e.amount) }));
  return { lines, total: cents(lines.reduce((sum, l) => sum + l.amount, 0)) };
};

/** Two rules that would be about the same thing for the same people. */
const sameThing = (a, b) => ['user_id', 'kind', 'about', 'service_id', 'key_result_id'].every((k) => (a[k] || null) === (b[k] || null))
  && (a.item_id || null) === (b.item_id || null) && (a.per || null) === (b.per || null) && (!STEPS.includes(a.kind) || a.over_count === b.over_count)
  && (a.task_word || '').toLowerCase() === (b.task_word || '').toLowerCase();

module.exports = { payOf, sameThing, runsOn, holds, lastDay, cents };
