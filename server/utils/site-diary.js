// What was done for each customer on one day (docs/site-diary.md). It is read from the work itself: photos, ticked
// steps, work that was sent or approved, and what is stuck. Nobody writes it.
const { supabaseAdmin } = require('../config/supabase');
const { clock, dayOf, addDays, startOf } = require('./clock');
const { photosOf } = require('./photos');
const { doneAt } = require('./weekly-summary');

const FIELDS = 'id, title, customer, status, assigned_to, deadline, submitted_at, reviewed_at, updated_at, stuck_reason, stuck_note, stuck_at';

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/** Customers are names people type, so "sharma  clinic" and "Sharma Clinic" are the same one. */
const clean = (customer) => String(customer || '').trim().replace(/\s+/g, ' ');
const keyOf = (customer) => clean(customer).toLowerCase();

/** Work belongs to the day it was sent, not to the day someone approved it. */
const finishedAt = (task) => {
  if (!['COMPLETED', 'REVIEW'].includes(task.status)) return null;
  return task.submitted_at ? new Date(task.submitted_at) : doneAt(task);
};

/** Every customer someone worked for that day: [{ customer, tasks, people }], the busiest first. */
const customersOn = async (companyId, day, now = new Date()) => {
  const [from, to] = [startOf(day), startOf(addDays(day, 1))];
  const [a, b] = [from.toISOString(), to.toISOString()];
  const { today } = clock(now);
  const during = (at) => Boolean(at) && new Date(at) >= from && new Date(at) < to;
  const between = (column) => `${column}.gte."${a}",${column}.lt."${b}"`;
  const tasks = () => supabaseAdmin.from('tasks').select(FIELDS).eq('company_id', companyId).not('customer', 'is', null);

  const [ended, open, photos, steps] = await Promise.all([
    read(tasks().in('status', ['COMPLETED', 'REVIEW'])
      .or(`and(${between('submitted_at')}),and(${between('reviewed_at')}),and(reviewed_at.is.null,${between('updated_at')})`)),
    // What is open now says nothing about an earlier day, except work that got stuck then and still is.
    read(day === today ? tasks().in('status', ['TODO', 'IN_PROGRESS']).or(`deadline.lt."${addDays(day, 1)}T00:00:00Z",stuck_reason.not.is.null`)
      : tasks().gte('stuck_at', a).lt('stuck_at', b)),
    read(supabaseAdmin.from('task_photos').select('task_id, taken_at, taken_by').eq('company_id', companyId).gte('taken_at', a).lt('taken_at', b)),
    read(supabaseAdmin.from('subtasks').select('task_id, done_at, done_by').eq('company_id', companyId).gte('done_at', a).lt('done_at', b)),
  ]);

  const byId = new Map([...ended.filter((t) => during(finishedAt(t))), ...open].map((t) => [t.id, t]));
  const others = [...new Set([...photos, ...steps].map((x) => x.task_id))].filter((id) => !byId.has(id));
  if (others.length) (await read(tasks().in('id', others))).forEach((t) => byId.set(t.id, t));

  // Who did something, with the first and the last moment the app knows of.
  const signs = [
    ...photos.map((p) => [p.task_id, p.taken_by, p.taken_at]),
    ...steps.map((s) => [s.task_id, s.done_by, s.done_at]),
    ...[...byId.values()].filter((t) => during(finishedAt(t))).map((t) => [t.id, t.assigned_to, t.submitted_at]),
  ].filter(([id, person]) => person && byId.has(id));

  const ids = [...new Set([...signs.map(([, person]) => person), ...[...byId.values()].map((t) => t.assigned_to)].filter(Boolean))];
  const profiles = new Map((ids.length ? await read(supabaseAdmin.from('profiles').select('id, name, avatar_url').in('id', ids)) : []).map((p) => [p.id, p]));

  const groups = new Map();
  for (const task of byId.values()) {
    const key = keyOf(task.customer);
    if (!groups.has(key)) groups.set(key, { key, customer: clean(task.customer), tasks: [], people: new Map() });
    const at = finishedAt(task);
    const finished = during(at);
    groups.get(key).tasks.push({
      id: task.id,
      title: task.title,
      person: profiles.get(task.assigned_to) || null,
      state: finished ? (task.status === 'REVIEW' ? 'WAITING' : 'DONE') : task.stuck_reason ? 'STUCK' : 'OPEN',
      at: finished ? at.toISOString() : null,
      due: task.deadline ? dayOf(task.deadline) : null,
      stuck_reason: task.stuck_reason || null,
      stuck_note: task.stuck_note || null,
      photoCount: photos.filter((p) => p.task_id === task.id).length,
    });
  }
  for (const [taskId, id, at] of signs) {
    const { people } = groups.get(keyOf(byId.get(taskId).customer));
    const seen = people.get(id) || { id, name: profiles.get(id)?.name || 'Member', avatar_url: profiles.get(id)?.avatar_url || null, from: null, to: null };
    if (at) {
      if (!seen.from || new Date(at) < new Date(seen.from)) seen.from = at;
      if (!seen.to || new Date(at) > new Date(seen.to)) seen.to = at;
    }
    people.set(id, seen);
  }
  return [...groups.values()].map((g) => ({
    ...g,
    tasks: g.tasks.sort((x, y) => String(x.at || '9').localeCompare(String(y.at || '9'))),
    people: [...g.people.values()].sort((x, y) => String(x.from || '9').localeCompare(String(y.from || '9'))),
  })).sort((x, y) => y.tasks.length - x.tasks.length || x.customer.localeCompare(y.customer));
};

/** One line for each customer, for the page of the whole day. */
const inLines = (customers) => customers.map(({ customer, tasks, people }) => {
  const count = (state) => tasks.filter((t) => t.state === state).length;
  return { customer, done: count('DONE'), waiting: count('WAITING'), stuck: count('STUCK'), open: count('OPEN'), photos: tasks.reduce((sum, t) => sum + t.photoCount, 0), people: people.map((p) => p.name) };
});

/** One customer's day with its photos, or null when nothing was done for them. */
const customerDay = async (companyId, day, customer, now = new Date()) => {
  const found = (await customersOn(companyId, day, now)).find((c) => c.key === keyOf(customer));
  if (!found) return null;
  const photos = await photosOf(found.tasks.map((t) => t.id));
  const [from, to] = [startOf(day), startOf(addDays(day, 1))];
  return {
    customer: found.customer,
    people: found.people,
    tasks: found.tasks.map(({ photoCount, ...task }) => ({
      ...task,
      // The photo from before can be of an earlier day, and belongs to finished work.
      photos: (photos[task.id] || []).filter((p) => p.url && (task.at || (new Date(p.taken_at) >= from && new Date(p.taken_at) < to)))
        .map((p) => ({ id: p.id, kind: p.kind, url: p.url, taken_at: p.taken_at, time_known: p.time_known })),
    })),
  };
};

module.exports = { customersOn, customerDay, inLines, keyOf };
