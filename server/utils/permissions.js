// May this person do this, and for whom? What each role may do is in config/permissions.js. Two rules are the same in
// every company: nobody decides about their own work or leave, except an Owner, and nobody about someone on the same
// step or above. Mount withTeam (utils/departments.js) before anything that asks about a person.
const { supabaseAdmin } = require('../config/supabase');
const { levelOf, roleHas } = require('../config/permissions');
const { actorRole, can, canReviewOwn } = require('./roles');
const { manages, departmentManagerOf } = require('./departments');

const refuse = (res) => res.status(403).json({ success: false, message: 'You do not have permission to do this.' });

const forLeads = (req, key) => levelOf(req.company, key) === 'LEAD';
/** A department manager, where this is given to them: only for their own people. */
const leads = (req, key) => forLeads(req, key) && Boolean(req.team?.departmentIds.size);

/** For lists: this person's things may be seen by whoever has `key`. */
const reaches = (req, key, userId) => can(req, key) || (forLeads(req, key) && manages(req, userId));

/** Whose things a list shows: null for everyone's, or the ids of this person and the people they lead. Any one of `keys` will do. */
const visibleIds = (req, ...keys) => {
  if (keys.some((key) => can(req, key))) return null;
  return [req.user.id, ...(keys.some((key) => forLeads(req, key)) ? req.team?.userIds || [] : [])];
};

/** Below them on the ladder. Without withTeam that is unknown, and the answer is no. */
const isBelow = (req, userId) => actorRole(req) === 'OWNER' || (req.seniors ? !req.seniors.has(userId) : false);

/** For decisions about a person. */
const canFor = (req, key, userId) => {
  if (userId === req.user.id) return can(req, key) && canReviewOwn(req);
  return can(req, key) ? isBelow(req, userId) : forLeads(req, key) && manages(req, userId);
};

/** The same about a task: whoever gave it also decides about it. Never about their own work, which `own` allows for a change. */
const canForTask = (req, key, task, { own = false } = {}) => {
  if (canFor(req, key, task.assigned_to)) return true;
  return can(req, key) && task.created_by === req.user.id && (own || task.assigned_to !== req.user.id);
};

const taskRights = (req, task) => ({
  can_edit: canForTask(req, 'TASKS_GIVE', task, { own: true }),
  can_approve: canForTask(req, 'TASKS_APPROVE', task),
  can_delete: canDeleteTask(req, task),
});
/** A department manager deletes only tasks they made. */
const canDeleteTask = (req, task) => canForTask(req, 'TASKS_DELETE', task, { own: true })
  || (forLeads(req, 'TASKS_DELETE') && task.created_by === req.user.id);

/** Middleware: for the whole company. */
const allow = (key) => (req, res, next) => (can(req, key) ? next() : refuse(res));
/** Middleware: the same, or for their own department. The controller checks the person. */
const allowLead = (key) => (req, res, next) => (can(req, key) || leads(req, key) ? next() : refuse(res));

/** The active people who may decide about this person, so that only they are asked. `giver`: whoever gave the work. */
const decidersFor = async (company, key, userId, giver = null) => {
  const { data, error } = await supabaseAdmin.from('company_members').select('user_id, role')
    .eq('company_id', company.id).eq('status', 'ACTIVE');
  if (error) throw error;
  const theirs = data.find((m) => m.user_id === userId)?.role;
  const above = (role) => role === 'OWNER' || !['OWNER', 'ADMIN', 'MANAGER'].includes(theirs) || (role === 'ADMIN' && theirs === 'MANAGER');
  const lead = levelOf(company, key) === 'LEAD' ? await departmentManagerOf(company.id, userId) : null;
  return data.filter((m) => m.user_id !== userId
    && (m.user_id === lead || (roleHas(company, m.role, key) && (above(m.role) || m.user_id === giver)))).map((m) => m.user_id);
};

module.exports = { can, forLeads, reaches, visibleIds, canFor, canForTask, canDeleteTask, taskRights, allow, allowLead, decidersFor };
