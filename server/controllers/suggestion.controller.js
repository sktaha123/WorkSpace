// "Suggest a task": an employee says what needs doing, and someone who may give out tasks decides (docs/suggest-a-task.md).
// Accepting happens in createTask, with `suggestionId`.
const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('../utils/input');
const { can, forLeads } = require('../utils/permissions');
const { levelOf } = require('../config/permissions');
const { departmentManagerOf } = require('../utils/departments');
const { photoTime } = require('../utils/photos');
const { decide } = require('../utils/suggestions');
const { privatePath, signMany } = require('../utils/storage');
const { storeFiles, dropFiles, answerRefusal } = require('../utils/company-files');
const { tell } = require('../utils/notify');

const MAX = { title: 120, customer: 80, note: 500, answer: 200 };
const MAX_OPEN = 10;
const MINE_SHOWN = 5;
const MINE_DAYS = 14;
const FIELDS = 'id, title, customer, note, photo, status, answer, task_id, created_by, created_at';

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};
const failed = (res, what, message, error) => {
  console.error(`${what} error:`, error.message);
  res.status(500).json({ success: false, message });
};
const refuse = (res, code, message) => res.status(code).json({ success: false, message });
const text = (value) => (typeof value === 'string' ? value.trim() : '');

// GET /tasks/suggestions   { toDecide, mine }
exports.getSuggestions = async (req, res) => {
  try {
    const all = () => supabaseAdmin.from('task_suggestions').select(FIELDS).eq('company_id', req.company.id);
    const people = forLeads(req, 'TASKS_GIVE') ? [...(req.team?.userIds || [])] : [];
    const [waiting, own] = await Promise.all([
      can(req, 'TASKS_GIVE') ? read(all().eq('status', 'PENDING').order('created_at'))
        : people.length ? read(all().eq('status', 'PENDING').in('created_by', people).order('created_at')) : [],
      read(all().eq('created_by', req.user.id).order('created_at', { ascending: false }).limit(MAX_OPEN + MINE_SHOWN)),
    ]);
    const toDecide = waiting.filter((s) => s.created_by !== req.user.id);
    const since = new Date(Date.now() - MINE_DAYS * 86400000);
    const mine = own.filter((s) => s.status === 'PENDING' || new Date(s.created_at) >= since).slice(0, MAX_OPEN);

    const ids = [...new Set(toDecide.map((s) => s.created_by))];
    const [profiles, urls] = await Promise.all([
      ids.length ? read(supabaseAdmin.from('profiles').select('id, name, username, avatar_url').in('id', ids)) : [],
      signMany([...toDecide, ...mine].map((s) => s.photo?.path)),
    ]);
    const show = ({ photo, ...s }) => ({ ...s, photo_url: urls[photo?.path] ?? null });
    res.status(200).json({
      success: true,
      toDecide: toDecide.map((s) => ({ ...show(s), person: profiles.find((p) => p.id === s.created_by) || null })),
      mine: mine.map(show),
    });
  } catch (error) {
    failed(res, 'Get suggestions', 'Could not load the suggestions.', error);
  }
};

// POST /tasks/suggestions   title, customer, note, and maybe a photo: file, inApp, age
exports.suggest = async (req, res) => {
  try {
    const received = Date.now();
    if (can(req, 'TASKS_GIVE')) return refuse(res, 403, 'You can create the task yourself.');
    const [title, customer, note] = [req.body.title, req.body.customer, req.body.note].map(text);
    if (!title) return refuse(res, 400, 'Write what needs to be done.');
    for (const [name, value] of Object.entries({ title, customer, note })) {
      if (value.length > MAX[name]) return refuse(res, 400, `Use up to ${MAX[name]} letters for the ${name}.`);
    }
    const open = await read(supabaseAdmin.from('task_suggestions').select('id')
      .eq('company_id', req.company.id).eq('created_by', req.user.id).eq('status', 'PENDING'));
    if (open.length >= MAX_OPEN) return refuse(res, 409, `${MAX_OPEN} of your suggestions are still waiting for an answer.`);

    let photo = null;
    if (req.file) {
      const path = privatePath('proof', req.company.id, req.user.id, req.file.originalname);
      await storeFiles(req.company, [{ path, buffer: req.file.buffer, type: req.file.mimetype }]);
      photo = { path, ...photoTime(req.body, received) };
    }
    const { error } = await supabaseAdmin.from('task_suggestions').insert({
      company_id: req.company.id, created_by: req.user.id, title, customer: customer || null, note: note || null, photo,
    });
    if (error) {
      if (photo) await dropFiles([photo.path]);
      throw error;
    }

    await tellDeciders(req, title).catch((e) => console.error('Suggestion alert error:', e.message));
    res.status(201).json({ success: true, message: 'Sent to your manager.' });
  } catch (error) {
    if (answerRefusal(res, error)) return;
    failed(res, 'Suggest task', 'Could not send that. Please try again.', error);
  }
};

/** The person's department manager. Without one, the Owner. */
const tellDeciders = async (req, title) => {
  const lead = levelOf(req.company, 'TASKS_GIVE') === 'LEAD' ? await departmentManagerOf(req.company.id, req.user.id) : null;
  const [members, person] = await Promise.all([
    read(supabaseAdmin.from('company_members').select('user_id, role').eq('company_id', req.company.id).eq('status', 'ACTIVE')),
    read(supabaseAdmin.from('profiles').select('name, username').eq('id', req.user.id).maybeSingle()),
  ]);
  const near = members.filter((m) => m.user_id === lead);
  await tell(req.io, (near.length ? near : members.filter((m) => m.role === 'OWNER')).map((m) => m.user_id), {
    company_id: req.company.id,
    title: `${person?.name || person?.username || 'Someone'} suggests a task`,
    message: `${person?.name || person?.username || 'Someone'} suggests: ${title}`,
    type: 'TASK_SUGGESTED',
    link: '/dashboard',
  }, { actor_id: req.user.id });
};

// DELETE /tasks/suggestions/:suggestionId   Your own, until someone has decided.
exports.withdraw = async (req, res) => {
  try {
    const { suggestionId } = req.params;
    const gone = isUuid(suggestionId) ? await read(supabaseAdmin.from('task_suggestions').delete()
      .eq('id', suggestionId).eq('company_id', req.company.id).eq('created_by', req.user.id).eq('status', 'PENDING').select('photo')) : [];
    if (!gone.length) return refuse(res, 404, 'Someone has already decided about this suggestion.');
    await dropFiles(gone.filter((s) => s.photo).map((s) => s.photo.path));
    res.status(200).json({ success: true, message: 'Suggestion taken back.' });
  } catch (error) {
    failed(res, 'Withdraw suggestion', 'Could not take that back. Please try again.', error);
  }
};

// POST /tasks/suggestions/:suggestionId/decline   { answer }
exports.decline = async (req, res) => {
  try {
    const answer = text(req.body.answer);
    if (answer.length > MAX.answer) return refuse(res, 400, `Use up to ${MAX.answer} letters.`);
    const { suggestion, code, message } = await decide(req, req.params.suggestionId, 'DECLINED', answer || null);
    if (!suggestion) return refuse(res, code, message);
    if (suggestion.photo) {
      await read(supabaseAdmin.from('task_suggestions').update({ photo: null }).eq('id', suggestion.id));
      await dropFiles([suggestion.photo.path]);
    }
    await tell(req.io, [suggestion.created_by], {
      company_id: req.company.id, title: 'Your suggestion: not now', message: `${req.user.name || 'A manager'} said not now to '${suggestion.title}'${answer ? `: ${answer}` : '.'}`, type: 'SUGGESTION_DECLINED', link: '/dashboard',
    }, { actor_id: req.user.id });
    res.status(200).json({ success: true, message: 'They have been told.' });
  } catch (error) {
    failed(res, 'Decline suggestion', 'Could not save that. Please try again.', error);
  }
};
