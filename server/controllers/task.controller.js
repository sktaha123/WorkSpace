const { supabaseAdmin } = require('../config/supabase');
const { actorRole, isManager } = require('../utils/roles');
const { can, canForTask, canDeleteTask, taskRights, decidersFor } = require('../utils/permissions');
const { findInCompany, canAccessTask, requireTask, areActiveMembers } = require('../utils/access');
const { isHttpsUrl, isDay, isUuid, words } = require('../utils/input');
const { allRows } = require('../utils/rows');
const { clock, dayOf } = require('../utils/clock');
const { plan, readSchedule } = require('../utils/repeats');
const { addProjectMembers, visibleProjectIds } = require('../utils/projects');
const { tell } = require('../utils/notify');
const { photosOf, isStale } = require('../utils/photos');
const { decide, reopen, becameTask } = require('../utils/suggestions');
const { messageForTask, claimMessage, copyPhoto, showOnMessage, TAKEN } = require('../utils/message-tasks');
const { readSteps, addSteps, inOrder, stepsLeft, MAX_STEP } = require('../utils/steps');
const { SALE, readItems, ownServices, saveSale } = require('../utils/sales');
const { stagesOf, readDetails, detailsLeft } = require('../config/work');
const { sentForReview } = require('../utils/due');
const { readGoalLink, withGoals } = require('../utils/goals');
const { manages } = require('../utils/departments');
const { privatePath, signPath, signMany, signTaskProofs, stripProof } = require('../utils/storage');
const { storeFiles, dropFiles, taskFiles, answerRefusal } = require('../utils/company-files');

const { TASK_STATUSES, SUBTASK_STATUSES, TASK_PRIORITIES, lower, normalizeEnum } = require('../utils/enums');

// Must match the CHECK constraint on task_comments.content (migration 07).
const MAX_COMMENT_LENGTH = 5000;
const MAX_CUSTOMER = 80; // as on receipts
const MAX_TITLE = 200;
const MAX_DESCRIPTION = 5000;
const MAX_EFFORT = 5; // the CHECK on tasks.effort_points
const MAX_REJECT_REASON_LENGTH = 2000;

/** A deadline as a form sends it: a day, or a moment. Empty means none. */
const isDeadline = (value) => !value || isDay(value) || (typeof value === 'string' && value.length < 40 && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value)));

/** What is wrong with the words, dates and size of a task as sent, or null. Only what was sent is looked at. */
const fieldsError = ({ title, description, deadline, dueDate, effortPoints }) => {
  if (typeof title === 'string' && title.trim().length > MAX_TITLE) return `The task's name can have up to ${MAX_TITLE} letters.`;
  if (description && (typeof description !== 'string' || description.length > MAX_DESCRIPTION)) return `The details can have up to ${MAX_DESCRIPTION} letters.`;
  if (!isDeadline(deadline) || !isDeadline(dueDate)) return 'The due date is not a valid date.';
  if (effortPoints && !(Number.isInteger(Number(effortPoints)) && effortPoints >= 1 && effortPoints <= MAX_EFFORT)) return `Effort goes from 1 to ${MAX_EFFORT}.`;
  return null;
};

/** Tells these people about a task, in the app and on their phones. Whoever did it is not told. */
const tellAbout = (req, task, people, title, message, type, link = '/tasks') => tell(req.io, people.filter((id) => id !== req.user.id),
  { company_id: req.company.id, title, message, type, link }, { related_entity_id: task.id, entity_type: 'TASK', actor_id: req.user.id });

const nameOf = (req) => req.user.name || req.user.username || 'Someone';

/** Work was sent: everyone who may approve it hears of it. */
const tellReviewers = async (req, task) => {
  try {
    const deciders = await decidersFor(req.company, 'TASKS_APPROVE', task.assigned_to, task.created_by);
    await tellAbout(req, task, deciders, 'Work to approve', `${nameOf(req)} finished '${task.title}'.`, 'TASK_REVIEW', '/verifications');
  } catch (error) { // the work was sent; that must not look like a failure
    console.error('Tell reviewers:', error.message);
  }
};

/** { taskId: why it was sent back last } for the tasks waiting to be put right. */
const sentBack = async (tasks) => {
  const ids = tasks.filter((t) => t.verification_status === 'REJECTED' && ['TODO', 'IN_PROGRESS'].includes(t.status)).map((t) => t.id);
  if (!ids.length) return {};
  const { data, error } = await supabaseAdmin.from('task_rejections')
    .select('task_id, reason, created_at, reviewer:rejected_by(name)').in('task_id', ids).order('created_at', { ascending: true });
  if (error) { console.error('Sent back:', error.message); return {}; } // the tasks matter more than this
  return Object.fromEntries(data.map((r) => [r.task_id, { reason: r.reason, by: r.reviewer?.name || null, at: r.created_at }]));
};

/** How to reach the customer of a task (docs/customers.md). */
const CONTACT = ', contact:customers(id, phone, address)';
const seesContact = (req) => can(req, 'CUSTOMERS_CONTACT') || can(req, 'CUSTOMERS_SEE');

const seesPrices = (req) => can(req, 'PRICES_SEE');
/** Why this work cannot be sent yet, or null: a step that must be ticked, or a detail that must be filled in. */
const workLeft = async (req, task) => (await stepsLeft(task)) || detailsLeft(req.company, task);

const RECENT_DAYS = 30;

/**
 * GET /tasks?projectId&status&assignedTo&finished=recent. With `finished=recent`, finished work that nobody touched for
 * 30 days is left out, and `older` says how many there are: a company collects thousands.
 */
exports.getTasks = async (req, res) => {
  try {
    const { projectId, status, assignedTo } = req.query;

    if ((projectId && !isUuid(projectId)) || (assignedTo && !isUuid(assignedTo)) || (status && !TASK_STATUSES.includes(status))) {
      return res.status(400).json({ success: false, message: 'Those filters are not valid.' });
    }

    const since = req.query.finished === 'recent' ? new Date(Date.now() - RECENT_DAYS * 86400000).toISOString() : null;
    const narrow = (query) => {
      if (projectId) query = query.eq('project_id', projectId);
      if (status) query = query.eq('status', status);
      // Employees only ever see their own tasks, whatever filter they send.
      if (actorRole(req) === 'EMPLOYEE') {
        // A department manager also sees their people's tasks.
        query = query.in('assigned_to', [req.user.id, ...(req.team?.userIds || [])]);
      } else if (assignedTo) {
        query = query.eq('assigned_to', assignedTo);
      }
      return query;
    };
    const from = (columns, options) => supabaseAdmin.from('tasks').select(columns, options).eq('company_id', req.company.id);

    const [tasks, { count: older, error: olderError }] = await Promise.all([
      allRows(() => {
        const query = narrow(from(`*, projects(id, name, status, priority, objective_id), subtasks(*), photos:task_photos(kind), repeat:task_repeats(frequency, weekdays, month_day, paused)${seesContact(req) ? CONTACT : ''}${seesPrices(req) ? SALE : ''}`)
          .order('updated_at', { ascending: false })
          .order('id', { ascending: true }));
        return since ? query.or(`status.neq.COMPLETED,updated_at.gte.${since}`) : query;
      }),
      since ? narrow(from('id', { count: 'exact', head: true }).eq('status', 'COMPLETED').lt('updated_at', since)) : { count: 0 },
    ]);
    if (olderError) throw olderError;

    // Fetch assignee and creator profiles
    const userIds = Array.from(new Set([
      ...tasks.map(t => t.assigned_to),
      ...tasks.map(t => t.created_by),
    ].filter(Boolean)));

    const [{ data: profiles, error: profilesError }, linked, back] = await Promise.all([
      userIds.length ? supabaseAdmin.from('profiles').select('id, name, username, avatar_url').in('id', userIds) : { data: [] },
      withGoals(req.company.id, tasks),
      sentBack(tasks),
    ]);
    if (profilesError) throw profilesError;
    const profilesMap = Object.fromEntries(profiles.map((p) => [p.id, p]));

    const result = linked.map(t => ({
      ...t,
      rights: taskRights(req, t),
      subtasks: inOrder(t.subtasks),
      sent_back: back[t.id] || null,
      assignee: profilesMap[t.assigned_to] || null,
      creator: profilesMap[t.created_by] || null,
    }));

    res.status(200).json({ success: true, tasks: await signTaskProofs(result), older: older || 0 });
  } catch (error) {
    console.error('Get Tasks Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load tasks. Try again.' });
  }
};

exports.createTask = async (req, res) => {
  let suggestion = null; // accepted, but not a task yet
  try {
    const {
      projectId,
      description,
      status,
      priority,
      deadline,
      assignedTo,
      checklists,
      permissions,
      effortPoints,
      dueDate,
      repeat: sentRepeat,
    } = req.body;
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const customer = typeof req.body.customer === 'string' ? req.body.customer.trim() : '';

    if (!assignedTo) {
      return res.status(400).json({
        success: false,
        message: 'Task creation failed: An assignee must be selected for every task.',
      });
    }

    if (!title) {
      return res.status(400).json({
        success: false,
        message: 'Task title is required.',
      });
    }
    const wrong = fieldsError({ title, description, deadline, dueDate, effortPoints });
    if (wrong) return res.status(400).json({ success: false, message: wrong });
    if (customer.length > MAX_CUSTOMER) {
      return res.status(400).json({ success: false, message: `The customer's name can have up to ${MAX_CUSTOMER} letters.` });
    }

    if (status && !TASK_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }
    const taskPriority = priority ? normalizeEnum(priority, TASK_PRIORITIES, lower) : 'medium';
    if (!taskPriority) {
      return res.status(400).json({ success: false, message: `Priority must be one of: ${TASK_PRIORITIES.join(', ')}.` });
    }

    if (!(await areActiveMembers(req.company.id, [assignedTo]))) {
      return res.status(400).json({ success: false, message: 'Assignee must be an active member.' });
    }

    // Work that starts out finished would never be looked at.
    if (['REVIEW', 'COMPLETED'].includes(status) && !canForTask(req, 'TASKS_APPROVE', { assigned_to: assignedTo, created_by: req.user.id })) {
      return res.status(400).json({ success: false, message: 'A new task starts as to do or in progress.' });
    }

    // A department manager gives tasks to their own people, without a project or in one they belong to.
    if (!isManager(req)) {
      if (!manages(req, assignedTo)) {
        return res.status(403).json({ success: false, message: 'You can give tasks only to people in your department.' });
      }
      if (projectId && !(await visibleProjectIds(req.company.id, req.user.id)).has(projectId)) {
        return res.status(403).json({ success: false, message: 'You can add tasks only to projects you belong to.' });
      }
    }

    const project = projectId ? await findInCompany('projects', projectId, req.company.id, 'id, name') : null;
    if (projectId && !project) {
      return res.status(404).json({ success: false, message: 'Selected project does not exist in this workspace.' });
    }

    const goal = await readGoalLink(req.company.id, req.body.objectiveId);
    if (goal.error) return res.status(400).json({ success: false, message: goal.error });
    const steps = readSteps(req.body.steps);
    if (steps.error) return res.status(400).json({ success: false, message: steps.error });
    const details = readDetails(req.company, req.body.details || {});
    if (details.error) return res.status(400).json({ success: false, message: details.error });
    const priced = readItems(req.body.items || []);
    if (priced.error) return res.status(400).json({ success: false, message: priced.error });
    if (priced.value.length && !seesPrices(req)) return res.status(403).json({ success: false, message: 'You cannot set prices.' });
    const items = await ownServices(req.company.id, priced.value);

    const taskPermissions = permissions || {
      can_create_subtasks: true,
      can_edit_task: false,
      can_reassign_task: false,
      can_mark_complete: true,
      can_invite_collaborators: false,
      requires_proof_of_work: false,
    };

    // A repeating task: the schedule is kept apart, and this is its first task (docs/repeating-tasks.md).
    let schedule = null;
    if (sentRepeat) {
      if (!isDay(deadline)) return res.status(400).json({ success: false, message: 'Choose the first due date of the repeating task.' });
      schedule = readSchedule(sentRepeat, deadline);
      if (schedule.error) return res.status(400).json({ success: false, message: schedule.error });
    }

    // Made from a chat message (docs/chat-plan.md).
    let source = null;
    if (req.body.messageId) {
      const answer = await messageForTask(req, req.body.messageId);
      if (!answer.found) return res.status(answer.code).json({ success: false, message: answer.message });
      source = answer.found;
    }

    // Accepting what an employee suggested (docs/suggest-a-task.md). From here on it is decided, unless this fails.
    if (req.body.suggestionId) {
      const decision = await decide(req, req.body.suggestionId, 'ACCEPTED');
      if (!decision.suggestion) return res.status(decision.code).json({ success: false, message: decision.message });
      suggestion = decision.suggestion;
    }

    let repeat = null;
    if (schedule) {
      const { data, error: repeatError } = await supabaseAdmin
        .from('task_repeats')
        .insert({
          company_id: req.company.id,
          project_id: projectId || null,
          customer: customer || null,
          objective_id: goal.value || null,
          title,
          description: description || null,
          priority: taskPriority,
          effort_points: effortPoints || 1,
          permissions: taskPermissions,
          items,
          details: details.value,
          assigned_to: assignedTo,
          created_by: req.user.id,
          ...schedule.value,
          ...plan(schedule.value, deadline, clock().today),
        })
        .select('id')
        .single();
      if (repeatError) throw repeatError;
      repeat = data;
    }

    const { data: task, error } = await supabaseAdmin
      .from('tasks')
      .insert({
        ...(repeat && { repeat_id: repeat.id, repeat_on: deadline }),
        company_id: req.company.id,
        project_id: projectId || null,
        customer: customer || null,
        objective_id: goal.value || null,
        title,
        description,
        status: status || 'TODO',
        ...(status === 'COMPLETED' && { reviewed_at: new Date().toISOString() }),
        priority: taskPriority,
        deadline: deadline || null,
        due_date: dueDate || null,
        effort_points: effortPoints || 1,
        assigned_to: assignedTo,
        checklists: Array.isArray(checklists) ? checklists : [],
        permissions: taskPermissions,
        details: details.value,
        created_by: req.user.id,
      })
      .select('*, projects(id, name)')
      .single();

    if (error) {
      if (repeat) await supabaseAdmin.from('task_repeats').delete().eq('id', repeat.id);
      throw error;
    }
    const undo = async () => {
      await supabaseAdmin.from('tasks').delete().eq('id', task.id);
      if (repeat) await supabaseAdmin.from('task_repeats').delete().eq('id', repeat.id);
    };
    let claimed = true;
    try {
      await addSteps(task, steps.value, req.user.id);
      if (items.length) await saveSale(task, items);
      if (source) claimed = await claimMessage(source, task);
    } catch (stepError) { // a task without the steps it was given would be the wrong task
      await undo();
      throw stepError;
    }
    if (!claimed) {
      await undo();
      if (suggestion) await reopen(suggestion);
      return res.status(TAKEN.code).json({ success: false, message: TAKEN.message });
    }
    let note = null;
    if (source) {
      showOnMessage(req, source, task);
      if (req.body.withPhoto) note = await copyPhoto(req, source, task);
    }

    if (suggestion) {
      const accepted = suggestion;
      suggestion = null;
      await becameTask(req, accepted, task);
    }

    // Whoever gets a task is part of its project. The task stands even if this fails.
    if (projectId) await addProjectMembers(projectId, [assignedTo]).catch((e) => console.error('Add assignee to project:', e.message));

    await tellAbout(req, task, [assignedTo], 'New task',
      `${nameOf(req)} gave you '${title}'${customer ? ` for ${customer}` : project ? ` in ${project.name}` : ''}.`, 'TASK_ASSIGNED');
    req.io?.to(`company_${req.company.id}`).emit('task_created', stripProof(task));

    res.status(201).json({ success: true, message: 'Task created.', task: { ...task, rights: taskRights(req, task) }, ...(note && { note }) });
  } catch (error) {
    if (suggestion) await reopen(suggestion);
    console.error('Create Task Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not create task. Try again.' });
  }
};

/** Whoever has the task hears that someone else gave it to them, took it away or changed what is asked. */
const tellAssignee = async (req, before, after) => {
  if (after.status === 'COMPLETED') return;
  const send = (userId, title, message) => tell(req.io, [userId === req.user.id ? null : userId],
    { company_id: req.company.id, title, message, type: 'TASK_ASSIGNED', link: '/tasks' }, { related_entity_id: after.id, entity_type: 'TASK', actor_id: req.user.id });
  if (after.assigned_to !== before.assigned_to) {
    await send(after.assigned_to, 'New task', `${nameOf(req)} gave you '${after.title}'${after.customer ? ` for ${after.customer}` : ''}.`);
    await send(before.assigned_to, 'Task given to someone else', `${nameOf(req)} gave '${before.title}' to someone else.`);
    return;
  }
  const photo = (task) => Boolean(task.permissions?.requires_proof_of_work);
  const day = (task) => (task.deadline ? dayOf(task.deadline) : '');
  const changed = [
    before.title !== after.title && 'title',
    day(before) !== day(after) && 'due date',
    (before.customer || '') !== (after.customer || '') && 'customer',
    (before.description || '') !== (after.description || '') && 'description',
    photo(before) !== photo(after) && 'photo rule',
  ].filter(Boolean);
  if (changed.length) await send(after.assigned_to, 'Task changed', `${nameOf(req)} changed the ${changed.join(', ').replace(/, ([^,]+)$/, ' and $1')} of '${after.title}'.`);
};

exports.updateTaskStatus = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { status, priority, assignedTo, checklists, title, description, deadline, permissions, effortPoints, dueDate, objectiveId, projectId } = req.body;
    const customer = typeof req.body.customer === 'string' ? req.body.customer.trim() : undefined;
    const wrong = fieldsError(req.body);
    if (wrong) return res.status(400).json({ success: false, message: wrong });

    // Only managers, the assignee and the creator can reach a task at all.
    const existingTask = await requireTask(req, res, taskId);
    if (!existingTask) return;

    // What someone above gave you is your work, whatever your role: you do it, and they decide (utils/permissions.js).
    const edits = canForTask(req, 'TASKS_GIVE', existingTask, { own: true });
    const approves = canForTask(req, 'TASKS_APPROVE', existingTask);
    const isAssignee = existingTask.assigned_to === req.user.id;
    const isCreator = existingTask.created_by === req.user.id;
    const taskPerms = existingTask.permissions || {};
    const deny = (message) => res.status(403).json({ success: false, message });

    if (status && !TASK_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }
    const newPriority = priority ? normalizeEnum(priority, TASK_PRIORITIES, lower) : undefined;
    if (priority && !newPriority) {
      return res.status(400).json({ success: false, message: `Priority must be one of: ${TASK_PRIORITIES.join(', ')}.` });
    }

    if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
      return res.status(400).json({ success: false, message: 'Task title is required.' });
    }
    if (customer?.length > MAX_CUSTOMER) {
      return res.status(400).json({ success: false, message: `The customer's name can have up to ${MAX_CUSTOMER} letters.` });
    }

    // A step of the company's own says which status it is (config/work.js).
    const stage = req.body.stage === undefined ? null : stagesOf(req.company).find((s) => s.id === req.body.stage);
    if (stage === undefined || (stage && status && stage.kind !== status)) return res.status(400).json({ success: false, message: 'That step is no longer there.' });

    // B5: completing your own work, as anything but an Owner, goes to review.
    let finalStatus = stage ? stage.kind : status;
    if (finalStatus === 'COMPLETED' && existingTask.status !== 'COMPLETED' && !approves) finalStatus = 'REVIEW';
    if (existingTask.status === 'COMPLETED' && finalStatus && finalStatus !== 'COMPLETED' && !approves) {
      return deny('This work was approved. Only someone who approves it can open it again.');
    }

    if (!edits) {
      // "Changed" means present AND different, so unchanged form values are allowed.
      const changes = (value, current) =>
        value !== undefined && JSON.stringify(value) !== JSON.stringify(current);

      if (changes(permissions, existingTask.permissions)
          || changes(newPriority, existingTask.priority)
          || changes(deadline, existingTask.deadline)
          || changes(dueDate, existingTask.due_date)
          || changes(customer, existingTask.customer || '')
          || changes(projectId === undefined ? undefined : projectId || null, existingTask.project_id ?? null)
          || changes(effortPoints, existingTask.effort_points)) {
        return deny('Only managers can change those fields.');
      }
      if (changes(finalStatus, existingTask.status) && !approves
          && !((isAssignee || isCreator) && taskPerms.can_mark_complete !== false)) {
        return deny('You do not have permission to update task status.');
      }
      if ((changes(title, existingTask.title)
          || changes(description, existingTask.description)
          || changes(checklists, existingTask.checklists)
          || changes(objectiveId === undefined ? undefined : objectiveId || null, existingTask.objective_id ?? null)) && !taskPerms.can_edit_task) {
        return deny('You do not have permission to edit this task.');
      }
      if (changes(assignedTo, existingTask.assigned_to) && !taskPerms.can_reassign_task) {
        return deny('You do not have permission to reassign this task.');
      }
    }
    // Another step of the same status: whoever does the work, until it is finished.
    if (stage && stage.kind === existingTask.status && stage.id !== existingTask.stage && !edits && !approves
        && !((isAssignee || isCreator) && taskPerms.can_mark_complete !== false && stage.kind !== 'COMPLETED')) {
      return deny('You do not have permission to move this task.');
    }
    const working = ['TODO', 'IN_PROGRESS'].includes(existingTask.status);
    let details = null;
    if (req.body.details !== undefined) {
      if (!edits && !(working && (isAssignee || isCreator))) return deny('You do not have permission to change the details.');
      details = readDetails(req.company, req.body.details, existingTask.details || {});
      if (details.error) return res.status(400).json({ success: false, message: details.error });
    }
    let items = null;
    if (req.body.items !== undefined) {
      if (!seesPrices(req) || !(edits || (working && taskPerms.can_edit_task))) return deny('You do not have permission to change the price.');
      const priced = readItems(req.body.items);
      if (priced.error) return res.status(400).json({ success: false, message: priced.error });
      items = await ownServices(req.company.id, priced.value);
    }

    // Whoever approves the work may move it on as it is. Everyone else, also a manager with work of their own, shows it first.
    if (!approves) {
      if (finalStatus === 'REVIEW' && existingTask.status !== 'REVIEW') {
        const left = await workLeft(req, details ? { ...existingTask, details: details.value } : existingTask);
        if (left) return res.status(400).json({ success: false, message: left });
      }
      if (finalStatus === 'REVIEW' && taskPerms.requires_proof_of_work
          && !['APPROVED', 'PENDING'].includes(existingTask.verification_status)) {
        return res.status(400).json({
          success: false,
          requiresProof: true,
          message: 'Proof of work (image upload < 5MB) is required to submit this task for review.',
        });
      }
    }

    if (edits && !isManager(req) && assignedTo !== undefined
        && assignedTo !== existingTask.assigned_to && !manages(req, assignedTo)) {
      return deny('You can give tasks only to people in your department.');
    }

    if (assignedTo && assignedTo !== existingTask.assigned_to
        && !(await areActiveMembers(req.company.id, [assignedTo]))) {
      return res.status(400).json({ success: false, message: 'Assignee must be an active member.' });
    }

    const newProject = projectId && projectId !== existingTask.project_id ? projectId : null;
    if (newProject) {
      if (!(await findInCompany('projects', newProject, req.company.id, 'id'))) {
        return res.status(404).json({ success: false, message: 'Selected project does not exist in this workspace.' });
      }
      if (!isManager(req) && !(await visibleProjectIds(req.company.id, req.user.id)).has(newProject)) {
        return deny('You can add tasks only to projects you belong to.');
      }
    }

    const goal = await readGoalLink(req.company.id, objectiveId, existingTask.objective_id);
    if (goal.error) return res.status(400).json({ success: false, message: goal.error });

    const now = new Date().toISOString();
    const updates = { updated_at: now };
    if (goal.value !== undefined) updates.objective_id = goal.value;
    if (finalStatus) updates.status = finalStatus;
    if (stage && stage.kind === finalStatus) updates.stage = stage.id;
    else if (finalStatus && finalStatus !== existingTask.status) updates.stage = null;
    if (details) updates.details = details.value;
    if (newPriority) updates.priority = newPriority;
    if (title) updates.title = title.trim();
    if (customer !== undefined) updates.customer = customer || null;
    if (projectId !== undefined) updates.project_id = projectId || null;
    if (description !== undefined) updates.description = description;
    if (deadline !== undefined) updates.deadline = deadline || null;
    if (dueDate !== undefined) updates.due_date = dueDate || null;
    if (effortPoints !== undefined) updates.effort_points = effortPoints || 1;
    if (assignedTo !== undefined) updates.assigned_to = assignedTo || null;
    if (Array.isArray(checklists)) updates.checklists = checklists;
    if (permissions) updates.permissions = permissions;

    // Workflow timestamps
    if (finalStatus === 'REVIEW' && existingTask.status !== 'REVIEW') {
      Object.assign(updates, sentForReview(existingTask, new Date(now)));
    }
    if (finalStatus === 'COMPLETED' && existingTask.status !== 'COMPLETED') {
      updates.reviewed_at = now;
    } else if (existingTask.status === 'COMPLETED' && !existingTask.reviewed_at) {
      // Pay and goals count it on the day it was finished, whatever changes later.
      updates.reviewed_at = existingTask.updated_at;
    }

    if (items) await saveSale(existingTask, items);

    const { data: task, error } = await supabaseAdmin
      .from('tasks')
      .update(updates)
      .eq('id', taskId)
      .eq('company_id', req.company.id)
      .select('*, projects(id, name)')
      .single();

    if (error) throw error;

    if (task.project_id && (newProject || (assignedTo && assignedTo !== existingTask.assigned_to))) {
      await addProjectMembers(task.project_id, [task.assigned_to]).catch((e) => console.error('Add assignee to project:', e.message));
    }

    await tellAssignee(req, existingTask, task);

    // AUTO-COMPLETE SUBTASKS IF TASK IS COMPLETED
    if (finalStatus === 'COMPLETED') {
      await supabaseAdmin
        .from('subtasks')
        .update({ status: 'COMPLETED', updated_at: new Date().toISOString() })
        .eq('task_id', taskId)
        .neq('status', 'COMPLETED'); // Only update non-completed subtasks
    }

    if (finalStatus === 'REVIEW' && existingTask.status !== 'REVIEW') await tellReviewers(req, task);
    if (finalStatus === 'COMPLETED' && existingTask.status !== 'COMPLETED') {
      const approved = existingTask.status === 'REVIEW';
      await tellAbout(req, task, [existingTask.created_by, task.assigned_to],
        approved ? 'Work approved' : 'Task finished', `${nameOf(req)} ${approved ? 'approved' : 'finished'} '${task.title}'.`, 'TASK_COMPLETED');
    }

    req.io?.to(`company_${req.company.id}`).emit('task_updated', stripProof(task));
    const [signedTask] = await signTaskProofs([task]);
    res.status(200).json({ success: true, message: 'Task updated.', task: { ...signedTask, rights: taskRights(req, task) } });
  } catch (error) {
    console.error('Update Task Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not save task. Try again.' });
  }
};

exports.addTaskComment = async (req, res) => {
  try {
    const { taskId } = req.params;
    const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';

    if (!content) {
      return res.status(400).json({ success: false, message: 'Comment content cannot be empty.' });
    }
    if (content.length > MAX_COMMENT_LENGTH) {
      return res.status(400).json({ success: false, message: `Comments are limited to ${MAX_COMMENT_LENGTH} characters.` });
    }
    const task = await requireTask(req, res, taskId);
    if (!task) return;

    const { data: comment, error } = await supabaseAdmin
      .from('task_comments')
      .insert({ task_id: taskId, user_id: req.user.id, content })
      .select()
      .single();

    if (error) throw error;

    const profile = { id: req.user.id, name: req.user.name, avatar_url: req.user.avatar_url || null };
    await tellAbout(req, task, [task.assigned_to, task.created_by], `Note on '${task.title}'`,
      `${nameOf(req)} wrote on '${task.title}': ${content.slice(0, 300)}`, 'TASK_COMMENT_ADDED');

    res.status(201).json({ success: true, comment: { ...comment, profiles: profile } });
  } catch (error) {
    console.error('Add Comment Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not send the note. Try again.' });
  }
};

exports.createSubtask = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { title, assignedTo, dueDate } = req.body;

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Write the step first.' });
    }
    if (title.trim().length > MAX_STEP) {
      return res.status(400).json({ success: false, message: `A step can have up to ${MAX_STEP} letters.` });
    }

    const task = await requireTask(req, res, taskId);
    if (!task) return;
    const theirs = [task.assigned_to, task.created_by].includes(req.user.id) && task.permissions?.can_create_subtasks !== false;
    if (!theirs && !canForTask(req, 'TASKS_GIVE', task, { own: true })) {
      return res.status(403).json({ success: false, message: 'You cannot add subtasks to this task.' });
    }
    if (assignedTo && !(await areActiveMembers(req.company.id, [assignedTo]))) {
      return res.status(400).json({ success: false, message: 'Assignee must be an active member.' });
    }

    const { data: subtask, error } = await supabaseAdmin
      .from('subtasks')
      .insert({
        task_id: taskId,
        company_id: req.company.id,
        title: title.trim(),
        assigned_to: assignedTo || null,
        due_date: dueDate || null,
        created_by: req.user.id,
        status: 'TODO',
      })
      .select()
      .single();

    if (error) throw error;

    if (assignedTo) await tellAbout(req, task, [assignedTo], 'Step for you', `${nameOf(req)} gave you the step '${title.trim()}' in '${task.title}'.`, 'SUBTASK_ASSIGNED');

    res.status(201).json({ success: true, message: 'Step added.', subtask });
  } catch (error) {
    console.error('Create Subtask Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not create subtask. Try again.' });
  }
};

exports.updateSubtask = async (req, res) => {
  try {
    const { subtaskId } = req.params;
    const { status } = req.body;
    const title = words(req.body.title, MAX_STEP + 1);
    if (title?.length > MAX_STEP) return res.status(400).json({ success: false, message: `A step can have up to ${MAX_STEP} letters.` });

    // The subtask and its task must belong to this company, and the caller must
    // be a manager, involved in the task, or the subtask's assignee.
    const existingSubtask = await findInCompany('subtasks', subtaskId, req.company.id);
    const parent = existingSubtask
      && await findInCompany('tasks', existingSubtask.task_id, req.company.id);
    if (!parent || !(canAccessTask(req, parent) || existingSubtask.assigned_to === req.user.id)) {
      return res.status(404).json({ success: false, message: 'Subtask not found.' });
    }
    if (status && !SUBTASK_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }

    const approves = canForTask(req, 'TASKS_APPROVE', parent);
    const decides = approves || canForTask(req, 'TASKS_GIVE', parent, { own: true });
    if (!decides && ![parent.assigned_to, parent.created_by, existingSubtask.assigned_to].includes(req.user.id)) {
      return res.status(403).json({ success: false, message: 'This is not your task.' });
    }
    const allNeeded = Boolean(parent.permissions?.requires_steps);
    // Approved work stays approved: its steps would open it again.
    if (status && ((parent.status === 'COMPLETED' && !approves) || (parent.status === 'REVIEW' && allNeeded && !decides))) {
      return res.status(409).json({ success: false, message: 'This work was already sent. Its steps cannot change now.' });
    }
    if (title && title !== existingSubtask.title && !decides && existingSubtask.created_by !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only your manager can change the words of this step.' });
    }

    const updates = { updated_at: new Date().toISOString() };
    if (status) {
      updates.status = status;
      if (status !== existingSubtask.status) {
        const done = status === 'COMPLETED';
        Object.assign(updates, { done_at: done ? updates.updated_at : null, done_by: done ? req.user.id : null });
      }
    }
    if (title) updates.title = title;

    const { data: subtask, error } = await supabaseAdmin
      .from('subtasks')
      .update(updates)
      .eq('id', subtaskId)
      .eq('company_id', req.company.id)
      .select()
      .single();

    if (error) throw error;

    let proofStillRequired = false;
    let held = false;
    if (existingSubtask?.task_id) {
      // Auto-complete logic for parent task
      if (status) {
        const { data: allSubtasks } = await supabaseAdmin
          .from('subtasks')
          .select('status')
          .eq('task_id', existingSubtask.task_id);

        const allCompleted = allSubtasks?.every(s => s.status === 'COMPLETED');
        const { data: parentTask } = await supabaseAdmin
          .from('tasks')
          .select('id, status, project_id, title')
          .eq('id', existingSubtask.task_id)
          .single();

        // B5: finishing your own work, as anything but an Owner, goes to review.
        const targetStatus = approves ? 'COMPLETED' : 'REVIEW';
        held = !approves && Boolean(detailsLeft(req.company, parent)); // something must still be filled in

        // Same rule as updateTaskStatus: a task that requires proof of work cannot reach
        // review through its subtasks. The assignee must submit proof first.
        proofStillRequired = targetStatus === 'REVIEW'
          && Boolean(parent.permissions?.requires_proof_of_work)
          && !['APPROVED', 'PENDING'].includes(parent.verification_status);

        // With steps that must all be ticked, the last tick does not send the work: the person says when it is done.
        if (allCompleted && !allNeeded && !proofStillRequired && !held
            && parentTask?.status !== targetStatus && parentTask?.status !== 'COMPLETED') {
          await supabaseAdmin.from('tasks').update({
            status: targetStatus,
            updated_at: new Date().toISOString(),
            ...(targetStatus === 'REVIEW' ? sentForReview(parent) : { reviewed_at: new Date().toISOString() }),
          }).eq('id', parentTask.id);
          req.io?.to(`company_${req.company.id}`).emit('task_updated', { ...parentTask, status: targetStatus });

          if (targetStatus === 'REVIEW') await tellReviewers(req, parent);
        } else if (!allCompleted && parentTask?.status === 'COMPLETED') {
          await supabaseAdmin.from('tasks').update({ status: 'IN_PROGRESS', updated_at: new Date().toISOString() }).eq('id', parentTask.id);
          req.io?.to(`company_${req.company.id}`).emit('task_updated', { ...parentTask, status: 'IN_PROGRESS' });
        }
      }

    }

    res.status(200).json({
      success: true,
      message: proofStillRequired
        ? 'Subtask updated. Submit proof of work to send the task for review.'
        : 'Subtask updated.',
      subtask,
      requiresProof: proofStillRequired,
      held,
    });
  } catch (error) {
    console.error('Update Subtask Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not change the step. Try again.' });
  }
};

exports.deleteSubtask = async (req, res) => {
  try {
    const { subtaskId } = req.params;

    const subtask = await findInCompany('subtasks', subtaskId, req.company.id);
    const parent = subtask && await findInCompany('tasks', subtask.task_id, req.company.id);
    if (!parent) return res.status(404).json({ success: false, message: 'Subtask not found.' });

    const approves = canForTask(req, 'TASKS_APPROVE', parent);
    const decides = approves || canForTask(req, 'TASKS_GIVE', parent, { own: true });
    if (!decides && subtask.created_by !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You do not have permission to delete this subtask.' });
    }
    // The same rule as for ticking a step.
    if ((parent.status === 'COMPLETED' && !approves) || (parent.status === 'REVIEW' && !decides && parent.permissions?.requires_steps)) {
      return res.status(409).json({ success: false, message: 'This work was already sent. Its steps cannot change now.' });
    }

    const { error } = await supabaseAdmin
      .from('subtasks')
      .delete()
      .eq('id', subtaskId)
      .eq('company_id', req.company.id);

    if (error) throw error;

    res.status(200).json({ success: true, message: 'Subtask deleted.' });
  } catch (error) {
    console.error('Delete Subtask Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not delete the step. Try again.' });
  }
};

exports.deleteTask = async (req, res) => {
  try {
    const { taskId } = req.params;

    const task = await findInCompany('tasks', taskId, req.company.id, 'id, created_by, assigned_to');
    if (!task || !canAccessTask(req, task)) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }

    if (!canDeleteTask(req, task)) {
      return res.status(403).json({ success: false, message: 'Only the person who gave this task, or someone above, can delete it.' });
    }

    const files = await taskFiles(req.company.id, 'id', taskId);
    const { error } = await supabaseAdmin
      .from('tasks')
      .delete()
      .eq('id', taskId)
      .eq('company_id', req.company.id);

    if (error) throw error;
    await dropFiles(files);

    req.io?.to(`company_${req.company.id}`).emit('task_deleted', { taskId });
    res.status(200).json({ success: true, message: 'Task deleted.' });
  } catch (error) {
    console.error('Delete Task Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not delete task. Try again.' });
  }
};

exports.uploadTaskFile = async (req, res) => {
  try {
    const { taskId } = req.params;
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please choose a file to upload.' });
    }
    if (!(await requireTask(req, res, taskId))) return;

    const path = privatePath('task', req.company.id, taskId, req.file.originalname);
    await storeFiles(req.company, [{ path, buffer: req.file.buffer, type: req.file.mimetype }]);

    const { data: file, error } = await supabaseAdmin
      .from('task_files')
      .insert({
        task_id: taskId,
        file_name: String(req.file.originalname).slice(0, 255),
        file_path: path,
        file_type: req.file.mimetype,
        file_size: req.file.size,
        uploaded_by: req.user.id,
      })
      .select()
      .single();

    if (error) {
      // Do not leave an object in the bucket that no row points to.
      await dropFiles([path]);
      throw error;
    }

    res.status(201).json({ success: true, file: { ...file, file_url: await signPath(file.file_path) } });
  } catch (error) {
    if (answerRefusal(res, error)) return;
    console.error('Upload Task File Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not upload the file. Try again.' });
  }
};

exports.submitTaskVerification = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { note } = req.body;

    const existingTask = await requireTask(req, res, taskId);
    if (!existingTask) return;
    if (!['TODO', 'IN_PROGRESS'].includes(existingTask.status)) {
      return res.status(409).json({ success: false, message: 'This task is already finished or with your manager.' });
    }
    const left = canForTask(req, 'TASKS_APPROVE', existingTask) ? null : await workLeft(req, existingTask);
    if (left) return res.status(400).json({ success: false, message: left });

    // The photos were saved one by one as they were taken (photo.controller.js). Apps from before that send the
    // file here; it becomes a photo like the others. The type and size were checked by the upload middleware.
    let imageUrl;
    if (req.file) {
      imageUrl = privatePath('proof', req.company.id, taskId, req.file.originalname);
      await storeFiles(req.company, [{ path: imageUrl, buffer: req.file.buffer, type: req.file.mimetype }]);
      const { error: photoError } = await supabaseAdmin.from('task_photos').insert({
        company_id: req.company.id, task_id: taskId, kind: 'AFTER', path: imageUrl, taken_at: new Date().toISOString(), taken_by: req.user.id,
      });
      if (photoError) {
        await dropFiles([imageUrl]);
        throw photoError;
      }
    } else {
      const { data: last, error: lastError } = await supabaseAdmin.from('task_photos')
        .select('path, created_at').eq('task_id', taskId).eq('kind', 'AFTER').order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (lastError) throw lastError;
      if (!last || isStale(existingTask, last)) {
        return res.status(400).json({ success: false, message: last ? 'Take a new photo of the finished work.' : 'Take a photo of the finished work first.' });
      }
      imageUrl = last.path;
    }

    // Update task status to REVIEW and record verification info
    const { data: updatedTask, error: updateErr } = await supabaseAdmin
      .from('tasks')
      .update({
        status: 'REVIEW',
        verification_image_url: imageUrl,
        verification_note: words(note, 2000),
        verification_status: 'PENDING',
        updated_at: new Date().toISOString(),
        ...sentForReview(existingTask),
      })
      .eq('id', taskId)
      .eq('company_id', req.company.id)
      .select('*, projects(id, name)')
      .single();

    if (updateErr) throw updateErr;

    await tellReviewers(req, updatedTask);

    req.io?.to(`company_${req.company.id}`).emit('task_updated', stripProof(updatedTask));

    const [signedTask] = await signTaskProofs([updatedTask]);
    res.status(200).json({
      success: true,
      message: 'Sent for approval.',
      task: signedTask,
    });
  } catch (error) {
    if (answerRefusal(res, error)) return;
    console.error('Submit Task Verification Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not submit task verification. Try again.' });
  }
};

const ANSWERED = 'This work is not waiting for approval any more.';

exports.reviewTaskVerification = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { action, reason } = req.body;

    if (!['APPROVE', 'REJECT'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Action must be APPROVE or REJECT.' });
    }
    if (action === 'REJECT' && !words(reason, MAX_REJECT_REASON_LENGTH)) {
      return res.status(400).json({ success: false, message: 'A reason for rejection is required.' });
    }
    if (action === 'REJECT' && reason.trim().length > MAX_REJECT_REASON_LENGTH) {
      return res.status(400).json({ success: false, message: `The reason is limited to ${MAX_REJECT_REASON_LENGTH} characters.` });
    }

    const existingTask = await findInCompany('tasks', taskId, req.company.id);

    if (!existingTask) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }

    // B5: nobody reviews their own work, except an Owner, and nobody that of someone on their step or above.
    if (!canForTask(req, 'TASKS_APPROVE', existingTask)) {
      if (!canAccessTask(req, existingTask)) return res.status(404).json({ success: false, message: 'Task not found.' });
      return res.status(403).json({ success: false, message: existingTask.assigned_to === req.user.id ? 'You cannot review your own work.' : 'Someone above this person approves their work.' });
    }
    if (existingTask.status !== 'REVIEW') return res.status(409).json({ success: false, message: ANSWERED });

    const isApproved = action === 'APPROVE';
    const finalStatus = isApproved ? 'COMPLETED' : 'IN_PROGRESS';
    const verifStatus = isApproved ? 'APPROVED' : 'REJECTED';
    const now = new Date().toISOString();

    const updatePayload = {
      status: finalStatus,
      verification_status: verifStatus,
      updated_at: now,
    };

    if (isApproved) {
      updatePayload.reviewed_at = now;
    } else {
      // Rejection: increment counter and clear submitted_at so timeline resets
      updatePayload.rejection_count = (existingTask.rejection_count || 0) + 1;
    }

    const { data: task, error } = await supabaseAdmin
      .from('tasks')
      .update(updatePayload)
      .eq('id', taskId)
      .eq('company_id', req.company.id)
      .eq('status', 'REVIEW') // two managers may answer at the same moment
      .select('*, projects(id, name)')
      .maybeSingle();

    if (error) throw error;
    if (!task) return res.status(409).json({ success: false, message: ANSWERED });

    if (!isApproved) {
      // Log rejection to audit table
      const { error: logError } = await supabaseAdmin.from('task_rejections').insert({
        task_id: taskId,
        rejected_by: req.user.id,
        reason: reason.trim(),
      });
      if (logError) console.error('Sent back log error:', logError.message);
      // The reason also stands in the notes of the task.
      const { error: commentErr } = await supabaseAdmin.from('task_comments').insert({
        task_id: taskId,
        user_id: req.user.id,
        content: `Sent back: ${reason.trim()}`,
      });
      if (commentErr) console.error('Revision comment error:', commentErr.message);
    }

    if (isApproved) {
      await supabaseAdmin
        .from('subtasks')
        .update({ status: 'COMPLETED', updated_at: now })
        .eq('task_id', taskId)
        .neq('status', 'COMPLETED');
    }

    await tellAbout(req, task, [existingTask.assigned_to], isApproved ? 'Work approved' : 'Work sent back',
      isApproved ? `${nameOf(req)} approved '${task.title}'.` : `${nameOf(req)} sent back '${task.title}': ${reason.trim()}`, isApproved ? 'TASK_COMPLETED' : 'TASK_REVIEW');

    req.io?.to(`company_${req.company.id}`).emit('task_updated', stripProof(task));

    const [signedTask] = await signTaskProofs([task]);
    res.status(200).json({
      success: true,
      message: isApproved ? 'Approved.' : 'Sent back.',
      task: signedTask,
    });
  } catch (error) {
    console.error('Review Task Verification Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not process verification review. Try again.' });
  }
};

exports.getPendingVerifications = async (req, res) => {
  try {
    let query = supabaseAdmin
      .from('tasks')
      .select(`*, projects(id, name, priority), subtasks(id, title, status, done_at, created_at)${seesContact(req) ? CONTACT : ''}${seesPrices(req) ? SALE : ''}`)
      .eq('company_id', req.company.id)
      .eq('status', 'REVIEW')
      .order('updated_at', { ascending: false });
    if (!can(req, 'TASKS_APPROVE')) query = query.in('assigned_to', [...(req.team?.userIds || [])]);
    const { data: waiting, error } = await query;

    if (error) throw error;
    // Their own waits here too, for someone else to decide.
    const tasks = waiting.filter((t) => t.assigned_to === req.user.id || canForTask(req, 'TASKS_APPROVE', t));

    const photos = await photosOf((tasks || []).map((t) => t.id));
    const userIds = Array.from(new Set([
      ...(tasks || []).map(t => t.assigned_to),
      ...(tasks || []).map(t => t.created_by),
    ].filter(Boolean)));

    let profilesMap = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url')
        .in('id', userIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const result = (tasks || []).map(t => ({
      ...t,
      can_decide: canForTask(req, 'TASKS_APPROVE', t),
      subtasks: inOrder(t.subtasks),
      photos: photos[t.id] || [],
      assignee: profilesMap[t.assigned_to] || null,
      creator: profilesMap[t.created_by] || null,
    }));

    res.status(200).json({ success: true, verifications: await signTaskProofs(result) });
  } catch (error) {
    console.error('Get Pending Verifications Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load pending verifications. Try again.' });
  }
};

exports.submitProofOfWork = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { notes, documentLinks, imageUrls } = req.body;

    if (!(await requireTask(req, res, taskId))) return;

    const hasImage = Array.isArray(imageUrls) && imageUrls.length > 0;
    const hasLink = Array.isArray(documentLinks) && documentLinks.filter(l => l?.trim()).length > 0;

    if (!hasImage && !hasLink) {
      return res.status(400).json({ success: false, message: 'At least one image or document link is required.' });
    }

    const links = [...(documentLinks || []), ...(imageUrls || [])].filter(l => l?.trim());
    if (!links.every(isHttpsUrl)) {
      return res.status(400).json({ success: false, message: 'Links must start with https://' });
    }

    const { data: proof, error } = await supabaseAdmin
      .from('proof_of_work')
      .insert({
        task_id: taskId,
        submitted_by: req.user.id,
        image_urls: imageUrls || [],
        document_links: (documentLinks || []).filter(l => l?.trim()),
        notes: notes?.trim() || null,
      })
      .select()
      .single();

    if (error) throw error;

    res.status(201).json({ success: true, message: 'Proof of work saved.', proof });
  } catch (error) {
    console.error('Submit Proof of Work Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not submit proof of work. Try again.' });
  }
};

exports.getTaskTimeline = async (req, res) => {
  try {
    const { taskId } = req.params;
    if (!(await requireTask(req, res, taskId))) return;

    const [proofRes, rejectionsRes, commentsRes, filesRes] = await Promise.all([
      supabaseAdmin.from('proof_of_work')
        .select('*, submitter:submitted_by(id, name, avatar_url)')
        .eq('task_id', taskId)
        .order('created_at', { ascending: false }),
      supabaseAdmin.from('task_rejections')
        .select('*, reviewer:rejected_by(id, name, avatar_url)')
        .eq('task_id', taskId)
        .order('created_at', { ascending: false }),
      supabaseAdmin.from('task_comments')
        .select('*, profiles(id, name, avatar_url)')
        .eq('task_id', taskId)
        .order('created_at', { ascending: false })
        .limit(20),
      supabaseAdmin.from('task_files')
        .select('*, uploader:uploaded_by(id, name, avatar_url)')
        .eq('task_id', taskId)
        .order('uploaded_at', { ascending: false })
        .limit(50),
    ]);

    // A failed query must be an error, not an empty list that looks like "no data".
    const failed = [proofRes, rejectionsRes, commentsRes, filesRes].find((r) => r.error);
    if (failed) throw failed.error;

    const urls = await signMany((filesRes.data || []).map((f) => f.file_path));
    const files = (filesRes.data || []).map((f) => ({ ...f, file_url: urls[f.file_path] ?? null }));

    res.status(200).json({
      success: true,
      timeline: {
        proof: proofRes.data || [],
        rejections: rejectionsRes.data || [],
        comments: commentsRes.data || [],
        files,
      },
    });
  } catch (error) {
    console.error('Get Task Timeline Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load task timeline. Try again.' });
  }
};
