// One day of a company: what was finished, what is left and who was in. The page and the evening alert both use it
// (docs/day-summary.md).
const { supabaseAdmin } = require('../config/supabase');
const { clock, dayOf, addDays, startOf } = require('./clock');
const { photosOf } = require('./photos');
const { doneAt } = require('./weekly-summary');
const { withNumbers } = require('./goal-numbers');

const LOOK_BACK_DAYS = 30;
const PHOTOS_SHOWN = 12;

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

const TASK = 'id, title, customer, status, assigned_to, deadline';

/** What was finished that day, newest first: approved, or sent and still waiting for approval. */
const finishedOn = async (companyId, day) => {
  const [from, to] = [startOf(day), startOf(addDays(day, 1))];
  const since = from.toISOString();
  const FIELDS = `${TASK}, reviewed_at, updated_at, submitted_at`;
  const [approved, waiting] = await Promise.all([
    read(supabaseAdmin.from('tasks').select(FIELDS).eq('company_id', companyId).eq('status', 'COMPLETED')
      .or(`reviewed_at.gte."${since}",and(reviewed_at.is.null,updated_at.gte."${since}")`)),
    read(supabaseAdmin.from('tasks').select(FIELDS).eq('company_id', companyId).eq('status', 'REVIEW')
      .gte('submitted_at', since).lt('submitted_at', to.toISOString())),
  ]);
  return [
    ...approved.map((task) => ({ task, at: doneAt(task) })).filter(({ at }) => at < to),
    ...waiting.map((task) => ({ task, at: new Date(task.submitted_at) })),
  ].sort((a, b) => b.at - a.at);
};

/**
 * What today asked for and what came in, for the goals of the whole company: [{ id, title, unit, done, target, people }].
 * `only`: from the goals to a function that says what may be seen of one (utils/goal-view.js).
 */
const goalsToday = async (companyId, now = new Date(), only = () => (goal) => goal) => {
  const goals = await read(supabaseAdmin.from('objectives').select('*').eq('company_id', companyId).eq('level', 'COMPANY').eq('status', 'ACTIVE')
    .order('created_at', { ascending: true }));
  const see = await only(goals);
  const numbers = (await withNumbers(companyId, goals, { now })).map(see).filter(Boolean).filter((g) => !g.over && !g.waits)
    .flatMap((goal) => goal.keyResults.filter((k) => k.today).map((k) => ({ goal, k })));
  const ids = [...new Set(numbers.flatMap(({ k }) => k.shares.map((s) => s.user_id)))];
  const profiles = ids.length ? await read(supabaseAdmin.from('profiles').select('id, name, avatar_url').in('id', ids)) : [];
  return numbers.map(({ goal, k }) => ({
    id: k.id, goal_id: goal.id, title: goal.keyResults.length > 1 ? k.title : goal.title, unit: k.unit, type: k.type, ...k.today,
    people: k.shares.filter((s) => s.today).map((s) => ({ person: profiles.find((p) => p.id === s.user_id) || null, health: s.health, ...s.today })),
  }));
};

const daySummary = async (companyId, now = new Date(), day = clock(now).today) => {
  const { today } = clock(now);
  const isToday = day === today;
  const tomorrow = addDays(today, 1);
  const [finished, open, members, attendance, leaves, answers, holidays] = await Promise.all([
    finishedOn(companyId, day),
    isToday ? read(supabaseAdmin.from('tasks').select(`${TASK}, stuck_reason, stuck_note`).eq('company_id', companyId)
      .neq('status', 'COMPLETED').order('deadline', { ascending: true })) : [],
    read(supabaseAdmin.from('company_members').select('user_id').eq('company_id', companyId).eq('status', 'ACTIVE')),
    read(supabaseAdmin.from('attendance').select('user_id, clock_in').eq('company_id', companyId).eq('date', day)),
    read(supabaseAdmin.from('leaves').select('user_id, start_date, end_date').eq('company_id', companyId).eq('status', 'APPROVED')
      .lte('start_date', isToday ? tomorrow : day).gte('end_date', day)),
    read(supabaseAdmin.from('receipts').select('id, task_id, customer, title, answer, answered_at').eq('company_id', companyId)
      .gte('answered_at', startOf(day).toISOString()).lt('answered_at', startOf(addDays(day, 1)).toISOString())
      .order('answered_at', { ascending: false })),
    read(supabaseAdmin.from('holidays').select('day, name').eq('company_id', companyId).in('day', [day, tomorrow])),
  ]);

  const undone = open.filter((t) => t.status !== 'REVIEW');
  const dueBy = (t, limit) => Boolean(t.deadline) && dayOf(t.deadline) <= limit;
  const left = undone.filter((t) => dueBy(t, today) || t.stuck_reason);

  const ids = [...new Set([...members.map((m) => m.user_id), ...[...finished.map((f) => f.task), ...left].map((t) => t.assigned_to)].filter(Boolean))];
  const profiles = ids.length ? await read(supabaseAdmin.from('profiles').select('id, name, avatar_url').in('id', ids)) : [];
  const byId = new Map(profiles.map((p) => [p.id, p]));
  const person = (id) => byId.get(id) || null;
  const show = (t) => ({ id: t.id, title: t.title, customer: t.customer || null, person: person(t.assigned_to) });
  const away = (on) => new Set(leaves.filter((l) => l.start_date <= on && on <= l.end_date).map((l) => l.user_id));

  const logs = new Map(attendance.map((a) => [a.user_id, a]));
  const onLeave = away(day);
  const awayTomorrow = away(tomorrow);
  const holidayOn = (on) => holidays.find((h) => h.day === on)?.name || null;
  const people = members.map(({ user_id: id }) => ({
    id,
    name: person(id)?.name || 'Member',
    avatar: person(id)?.avatar_url || null,
    state: logs.has(id) ? 'IN' : onLeave.has(id) ? 'LEAVE' : 'OUT',
    at: logs.get(id)?.clock_in || null,
  }));

  return {
    day,
    today,
    holiday: holidayOn(day),
    finished: finished.map(({ task, at }) => ({ ...show(task), waiting: task.status === 'REVIEW', at: at.toISOString() })),
    left: left.map((t) => ({ ...show(t), due: t.deadline ? dayOf(t.deadline) : null, stuck_reason: t.stuck_reason || null, stuck_note: t.stuck_note || null })),
    people,
    inCount: people.filter((p) => p.state === 'IN').length,
    // A job that was put right shows only the last answer.
    customers: answers.filter((a, i) => answers.findIndex((b) => b.task_id === a.task_id) === i),
    tomorrow: isToday ? {
      holiday: holidayOn(tomorrow),
      due: undone.filter((t) => t.deadline && dayOf(t.deadline) === tomorrow).length,
      away: people.filter((p) => awayTomorrow.has(p.id)).map((p) => p.name),
    } : null,
  };
};

/** Adds the newest After photo to finished tasks, for the page. The alert does not need them. */
const withPhotos = async (summary) => {
  const photos = await photosOf(summary.finished.map((t) => t.id));
  let room = PHOTOS_SHOWN;
  return {
    ...summary,
    finished: summary.finished.map((task) => {
      const photo = room > 0 ? (photos[task.id] || []).filter((p) => p.kind === 'AFTER' && p.url).at(-1) : null;
      if (photo) room -= 1;
      return { ...task, photo: photo ? { url: photo.url, taken_at: photo.taken_at } : null };
    }),
  };
};

const amount = (unit, value) => {
  const money = /^[$₹€£]$/.test(unit || '');
  const text = Math.abs(Math.round(value)).toLocaleString(unit === '$' || unit === '€' || unit === '£' ? 'en-US' : 'en-IN');
  return `${value < 0 ? '-' : ''}${money ? unit : ''}${text}${unit && !money ? ` ${unit}` : ''}`;
};
/** The first goal that asked something of today, as it stands at the end of the day, and who is behind with it. */
const goalLine = (goals) => {
  if (!goals.length) return null;
  const goal = goals.find((g) => g.done) || goals[0];
  const behind = goal.people.filter((p) => p.health === 'OFF_TRACK');
  return [
    `${goal.title}: ${amount(goal.unit, goal.done)} today, ${goal.done >= goal.target ? 'target reached' : `the target was ${amount(goal.unit, Math.ceil(goal.target))}`}`,
    behind.length === 1 && behind[0].person ? `${behind[0].person.name} is behind` : behind.length > 1 && `${behind.length} people are behind`,
  ].filter(Boolean).join('. ');
};

/** The day in one line, or null when nobody was in, nothing was finished and nothing came in for a goal. */
const inShort = ({ finished, left, people, inCount, holiday, goals = [] }) => {
  if (!finished.length && !inCount && !goals.some((g) => g.done)) return null;
  const stuck = left.filter((t) => t.stuck_reason).length;
  const waiting = finished.filter((t) => t.waiting).length;
  return [
    goalLine(goals),
    `${finished.length} ${finished.length === 1 ? 'task' : 'tasks'} finished${waiting ? `, ${waiting} to approve` : ''}`,
    left.length ? `${left.length} not finished${stuck ? `, ${stuck} stuck` : ''}` : 'Nothing left over',
    holiday ? `Closed for ${holiday}, ${inCount} in` : `${inCount} of ${people.length} ${people.length === 1 ? 'person was' : 'people were'} in`,
  ].filter(Boolean).join('. ').concat('.');
};

module.exports = { daySummary, goalsToday, withPhotos, inShort, LOOK_BACK_DAYS };
