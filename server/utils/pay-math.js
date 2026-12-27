// What somebody earned in a month (docs/pay.md). Pure functions, days are YYYY-MM-DD.
//
// Different kinds of rules add up. Of rules of one kind only one counts for the same day, piece of work or goal:
// somebody's own before the one for everyone, then the more exact one, then the newest.
const { addDays } = require('./clock');

const cents = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const lastDay = (monthStart) => addDays(new Date(Date.UTC(Number(monthStart.slice(0, 4)), Number(monthStart.slice(5, 7)), 1)).toISOString().slice(0, 10), -1);
const holds = (rule, day) => rule.starts_on <= day && (!rule.ends_on || day <= rule.ends_on);

/** Rules of one kind that are for this person. Those for everyone leave the owner out. */
const rulesFor = (rules, kind, person) => rules.filter((r) => r.kind === kind
  && (r.user_id ? r.user_id === person.user_id : person.role !== 'OWNER' && (person.active || !['MONTH', 'GOAL'].includes(kind))));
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
const lineOf = (rule, more) => ({ kind: rule.kind, about: rule.about, label: rule.label || null, rate: Number(rule.amount), ...more });

const salary = (rules, person, { start, end }) => {
  const mine = rulesFor(rules, 'MONTH', person);
  const days = Number(lastDay(`${start.slice(0, 7)}-01`).slice(8));
  const found = tally();
  for (let day = start; day <= end; day = addDays(day, 1)) {
    const rule = best(mine.filter((r) => holds(r, day) && (r.user_id || !person.joined || person.joined <= day)));
    if (rule) found.add(rule, 1);
  }
  return found.all().map(({ rule, count }) => lineOf(rule, { count, of: days, amount: cents((Number(rule.amount) * count) / days) }));
};

const daysWorked = (rules, person, period, facts) => {
  const mine = rulesFor(rules, 'DAY', person);
  const found = tally();
  facts.days.filter((d) => d.user_id === person.user_id).forEach(({ day }) => {
    const rule = best(mine.filter((r) => holds(r, day)));
    if (rule) found.add(rule, 1);
  });
  return found.all().map(({ rule, count }) => lineOf(rule, { count, amount: cents(Number(rule.amount) * count) }));
};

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

/**
 * One person's month: { lines, total }.
 *   person   { user_id, role, active, joined }
 *   facts    { days: [{ user_id, day }], tasks: [{ id, title, assigned_to, day, items }],
 *              entries: [{ key_result_id, user_id, day, amount }], goals: Map(key result → [{ end, met, own, people }]),
 *              extras: [{ id, user_id, day, amount, note }], paidTasks: Map(person → Set of tasks paid in another month) }
 */
const payOf = (rules, person, period, facts) => {
  const paid = facts.paidTasks?.get(person.user_id);
  const tasks = facts.tasks.filter((t) => t.assigned_to === person.user_id && !paid?.has(t.id));
  const lines = [salary, daysWorked, shares, perTask, bonuses].flatMap((part) => part(rules, person, period, facts, tasks)).filter((l) => l.amount !== 0);
  facts.extras.filter((e) => e.user_id === person.user_id).forEach((e) => lines.push({ kind: 'EXTRA', id: e.id, label: e.note, day: e.day, amount: Number(e.amount) }));
  return { lines, total: cents(lines.reduce((sum, l) => sum + l.amount, 0)) };
};

/** Two rules that would be about the same thing for the same people. */
const sameThing = (a, b) => ['user_id', 'kind', 'about', 'service_id', 'key_result_id'].every((k) => (a[k] || null) === (b[k] || null))
  && (a.task_word || '').toLowerCase() === (b.task_word || '').toLowerCase();

module.exports = { payOf, sameThing, holds, lastDay, cents };
