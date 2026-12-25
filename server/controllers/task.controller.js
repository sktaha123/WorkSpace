const { supabaseAdmin } = require('../config/supabase');
const { actorRole, isManager, canReviewOwn } = require('../utils/roles');
const { findInCompany, canAccessTask, requireTask, areActiveMembers } = require('../utils/access');
const { isHttpsUrl, isDay } = require('../utils/input');
const { clock, dayOf } = require('../utils/clock');
const { plan, readSchedule } = require('../utils/repeats');
const { addProjectMembers, visibleProjectIds } = require('../utils/projects');
const { pushNotification } = require('../utils/push');
const { tell } = require('../utils/notify');
const { photosOf, isStale } = require('../utils/photos');
const { decide, reopen, becameTask } = require('../utils/suggestions');
const { messageForTask, claimMessage, copyPhoto, showOnMessage, TAKEN } = require('../utils/message-tasks');
const { readSteps, addSteps, inOrder, stepsLeft, MAX_STEP } = require('../utils/steps');
const { sentForReview } = require('../utils/due');
const { readGoalLink, withGoals } = require('../utils/goals');
const { manages, departmentManagerOf } = require('../utils/departments');
const { privatePath, signPath, signMany, signTaskProofs, stripProof } = require('../utils/storage');
const { storeFiles, dropFiles, taskFiles, answerRefusal } = require('../utils/company-files');

const { TASK_STATUSES, SUBTASK_STATUSES, TASK_PRIORITIES, lower, normalizeEnum } = require('../utils/enums');

// Must match the CHECK constraint on task_comments.content (migration 07).
const MAX_COMMENT_LENGTH = 5000;
const MAX_CUSTOMER = 80; // as on receipts
// The revision comment adds a short prefix to the rejection reason.
const MAX_REJECT_REASON_LENGTH = 2000;

// Notification recipients: active managers of this company only.
const activeManagerIds = async (companyId) => {
  const { data } = await supabaseAdmin
    .from('company_members')
    .select('user_id')
    .eq('company_id', companyId)
    .eq('status', 'ACTIVE')
    .in('role', ['OWNER', 'ADMIN', 'MANAGER']);
  return (data || []).map((m) => m.user_id);
};

// Who hears that a task waits for review: company managers and the assignee's department manager.
const reviewerIds = async (companyId, assigneeId) => {
  const [managers, lead] = await Promise.all([activeManagerIds(companyId), departmentManagerOf(companyId, assigneeId)]);
  return [...new Set([...managers, ...(lead ? [lead] : [])])];
};

exports.getTasks = async (req, res) => {
  try {
    const { projectId, status, assignedTo } = req.query;

    let query = supabaseAdmin
      .from('tasks')
      .select('*, projects(id, name, status, priority, objective_id), subtasks(*), photos:task_photos(kind), repeat:task_repeats(frequency, weekdays, month_day, paused)')
      .eq('company_id', req.company.id)
      .order('updated_at', { ascending: false });

    if (projectId) query = query.eq('project_id', projectId);
    if (status) query = query.eq('status', status);
    // Employees only ever see their own tasks, whatever filter they send.
    if (actorRole(req) === 'EMPLOYEE') {
      // A department manager also sees their people's tasks.
      query = query.in('assigned_to', [req.user.id, ...(req.team?.userIds || [])]);
    } else if (assignedTo) {
      query = query.eq('assigned_to', assignedTo);
    }

    const { data: tasks, error } = await query;
    if (error) throw error;

    // Fetch assignee and creator profiles
    const userIds = Array.from(new Set([
      ...tasks.map(t => t.assigned_to),
      ...tasks.map(t => t.created_by),
    ].filter(Boolean)));

    let profilesMap = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url')
        .in('id', userIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const result = (await withGoals(req.company.id, tasks)).map(t => ({
      ...t,
      subtasks: inOrder(t.subtasks),
      assignee: profilesMap[t.assigned_to] || null,
      creator: profilesMap[t.created_by] || null,
    }));

    res.status(200).json({ success: true, tasks: await signTaskProofs(result) });
  } catch (error) {
    console.error('Get Tasks Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch tasks.' });
  }
};

exports.createTask = async (req, res) => {
  let suggestion = null; // accepted, but not a task yet
  try {
    const {
      projectId,
      title,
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
    const customer = typeof req.body.customer === 'string' ? req.body.customer.trim() : '';

    if (!assignedTo) {
      return res.status(400).json({
        success: false,
        message: 'Task creation failed: An assignee must be selected for every task.',
      });
    }

    if (!title?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Task title is required.',
      });
    }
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
        priority: taskPriority,
        deadline: deadline || null,
        due_date: dueDate || null,
        effort_points: effortPoints || 1,
        assigned_to: assignedTo,
        checklists: Array.isArray(checklists) ? checklists : [],
        permissions: taskPermissions,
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

    // Real-time notification for assignee
    const { data: notification } = await supabaseAdmin
      .from('notifications')
      .insert({
        user_id: assignedTo,
        company_id: req.company.id,
        title: 'New task assigned',
        message: `You have been assigned to task '${title}'${customer ? ` for ${customer}` : project ? ` in project '${project.name}'` : ''}`,
        type: 'TASK_ASSIGNED',
        link: '/tasks',
        is_read: false,
        related_entity_id: task.id,
        entity_type: 'TASK',
      })
      .select()
      .single();

    req.io?.to(`user_${assignedTo}`).emit('notification', notification);
    if (assignedTo !== req.user.id) pushNotification(notification);
    req.io?.to(`company_${req.company.id}`).emit('task_created', stripProof(task));

    res.status(201).json({ success: true, message: 'Task created successfully!', task, ...(note && { note }) });
  } catch (error) {
    if (suggestion) await reopen(suggestion);
    console.error('Create Task Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to create task.' });
  }
};

/** Whoever has the task hears that someone else gave it to them, took it away or changed what is asked. */
const tellAssignee = async (req, before, after) => {
  if (after.status === 'COMPLETED') return;
  const send = (userId, title, message) => tell(req.io, [userId === req.user.id ? null : userId],
    { company_id: req.company.id, title, message, type: 'TASK_ASSIGNED', link: '/tasks' }, { related_entity_id: after.id, entity_type: 'TASK' });
  if (after.assigned_to !== before.assigned_to) {
    await send(after.assigned_to, 'New task assigned', `You have been assigned to task '${after.title}'${after.customer ? ` for ${after.customer}` : ''}`);
    await send(before.assigned_to, 'Task given to someone else', `'${before.title}' is no longer yours.`);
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
  if (changed.length) await send(after.assigned_to, 'Task changed', `'${after.title}': see the new ${changed.join(', ').replace(/, ([^,]+)$/, ' and $1')}.`);
};

exports.updateTaskStatus = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { status, priority, assignedTo, checklists, title, description, deadline, permissions, effortPoints, dueDate, objectiveId, projectId } = req.body;
    const customer = typeof req.body.customer === 'string' ? req.body.customer.trim() : undefined;

    // Only managers, the assignee and the creator can reach a task at all.
    const existingTask = await requireTask(req, res, taskId);
    if (!existingTask) return;

    const manager = isManager(req) || manages(req, existingTask.assigned_to);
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

    // B5: completing your own work, as anything but an Owner, goes to review.
    let finalStatus = status;
    if (finalStatus === 'COMPLETED' && (!manager || (isAssignee && !canReviewOwn(req)))) {
      finalStatus = 'REVIEW';
    }

    if (!manager) {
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
      if (changes(finalStatus, existingTask.status)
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
      if (finalStatus === 'REVIEW' && existingTask.status !== 'REVIEW') {
        const left = await stepsLeft(existingTask);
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

    if (manager && !isManager(req) && assignedTo !== undefined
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
    if (newPriority) updates.priority = newPriority;
    if (title) updates.title = title.trim();
    if (customer !== undefined) updates.customer = customer || null;
    if (projectId !== undefined) updates.project_id = projectId || null;
    if (description !== undefined) updates.description = description;
    if (deadline !== undefined) updates.deadline = deadline || null;
    if (dueDate !== undefined) updates.due_date = dueDate;
    if (effortPoints !== undefined) updates.effort_points = effortPoints;
    if (assignedTo !== undefined) updates.assigned_to = assignedTo;
    if (Array.isArray(checklists)) updates.checklists = checklists;
    if (permissions) updates.permissions = permissions;

    // Workflow timestamps
    if (finalStatus === 'REVIEW' && existingTask.status !== 'REVIEW') {
      Object.assign(updates, sentForReview(existingTask, new Date(now)));
    }
    if (finalStatus === 'COMPLETED' && existingTask.status !== 'COMPLETED') {
      updates.reviewed_at = now;
    }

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

    // Trigger notification if status changed to REVIEW
    if (finalStatus === 'REVIEW' && existingTask.status !== 'REVIEW') {
      const managerIds = await reviewerIds(req.company.id, existingTask.assigned_to);

      if (managerIds.length > 0) {
        const { data: comp } = await supabaseAdmin.from('companies').select('name').eq('id', req.company.id).single();
        const companyName = comp ? comp.name : 'your company';

        const notifications = managerIds.map(managerId => ({
          user_id: managerId,
          company_id: req.company.id,
          title: 'Task ready for review',
          message: `Task '${task.title}' from company '${companyName}' is ready for review.`,
          type: 'TASK_REVIEW',
          link: '/tasks',
          is_read: false,
          related_entity_id: task.id,
          entity_type: 'TASK',
        }));
        await supabaseAdmin.from('notifications').insert(notifications);
      }
    }

    // Trigger notification if status changed to COMPLETED
    if (finalStatus === 'COMPLETED' && existingTask.status !== 'COMPLETED' && existingTask.created_by) {
      await supabaseAdmin.from('notifications').insert({
        user_id: existingTask.created_by,
        company_id: req.company.id,
        title: 'Task completed',
        message: `Task '${task.title}' was marked as completed.`,
        type: 'TASK_COMPLETED',
        link: '/tasks',
        is_read: false,
        related_entity_id: task.id,
        entity_type: 'TASK',
      });
    }

    req.io?.to(`company_${req.company.id}`).emit('task_updated', stripProof(task));
    const [signedTask] = await signTaskProofs([task]);
    res.status(200).json({ success: true, message: 'Task updated.', task: signedTask });
  } catch (error) {
    console.error('Update Task Error:', error.message);
    res.status(500).json({ success: false, message: 'Error updating task.' });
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
    if (!(await requireTask(req, res, taskId))) return;

    const { data: comment, error } = await supabaseAdmin
      .from('task_comments')
      .insert({ task_id: taskId, user_id: req.user.id, content })
      .select()
      .single();

    if (error) throw error;

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('id, name, avatar_url')
      .eq('id', req.user.id)
      .single();

    // Notify task assignee if someone else commented
    const { data: task } = await supabaseAdmin
      .from('tasks')
      .select('assigned_to, title')
      .eq('id', taskId)
      .single();

    if (task?.assigned_to && task.assigned_to !== req.user.id) {
      await supabaseAdmin.from('notifications').insert({
        user_id: task.assigned_to,
        company_id: req.company.id,
        title: 'New task comment',
        message: `${profile?.name || 'Someone'} commented on '${task.title}'`,
        type: 'TASK_COMMENT_ADDED',
        link: '/tasks',
        is_read: false,
        related_entity_id: taskId,
        entity_type: 'TASK',
      });
    }

    res.status(201).json({ success: true, comment: { ...comment, profiles: profile } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error posting comment.' });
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
    if (!isManager(req) && !manages(req, task.assigned_to) && task.permissions?.can_create_subtasks === false) {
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

    if (assignedTo && assignedTo !== req.user.id) {
      await supabaseAdmin.from('notifications').insert({
        user_id: assignedTo,
        company_id: req.company.id,
        title: 'Subtask assigned',
        message: `You were assigned a subtask: '${title}'`,
        type: 'SUBTASK_ASSIGNED',
        link: '/tasks',
        is_read: false,
        related_entity_id: taskId,
        entity_type: 'TASK',
      });
    }

    res.status(201).json({ success: true, message: 'Subtask created!', subtask });
  } catch (error) {
    console.error('Create Subtask Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to create subtask.' });
  }
};

exports.updateSubtask = async (req, res) => {
  try {
    const { subtaskId } = req.params;
    const { status, title } = req.body;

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

    const decides = isManager(req) || manages(req, parent.assigned_to);
    const allNeeded = Boolean(parent.permissions?.requires_steps);
    if (allNeeded && !decides && status && ['REVIEW', 'COMPLETED'].includes(parent.status)) {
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
        const completesDirectly = manages(req, parent.assigned_to)
          || (isManager(req) && (parent.assigned_to !== req.user.id || canReviewOwn(req)));
        const targetStatus = completesDirectly ? 'COMPLETED' : 'REVIEW';

        // Same rule as updateTaskStatus: a task that requires proof of work cannot reach
        // review through its subtasks. The assignee must submit proof first.
        proofStillRequired = targetStatus === 'REVIEW'
          && Boolean(parent.permissions?.requires_proof_of_work)
          && !['APPROVED', 'PENDING'].includes(parent.verification_status);

        // With steps that must all be ticked, the last tick does not send the work: the person says when it is done.
        if (allCompleted && !allNeeded && !proofStillRequired
            && parentTask?.status !== targetStatus && parentTask?.status !== 'COMPLETED') {
          await supabaseAdmin.from('tasks').update({
            status: targetStatus,
            updated_at: new Date().toISOString(),
            ...(targetStatus === 'REVIEW' ? sentForReview(parent) : {}),
          }).eq('id', parentTask.id);
          req.io?.to(`company_${req.company.id}`).emit('task_updated', { ...parentTask, status: targetStatus });

          if (targetStatus === 'REVIEW') {
            const managerIds = await reviewerIds(req.company.id, parent.assigned_to);

            if (managerIds.length > 0) {
              const { data: comp } = await supabaseAdmin.from('companies').select('name').eq('id', req.company.id).single();
              const companyName = comp ? comp.name : 'your company';

              const notifications = managerIds.map(managerId => ({
                user_id: managerId,
                company_id: req.company.id,
                title: 'Task ready for review',
                message: `Task '${parentTask.title}' from company '${companyName}' is ready for review.`,
                type: 'TASK_REVIEW',
                link: '/tasks',
                is_read: false,
                related_entity_id: parentTask.id,
                entity_type: 'TASK',
              }));
              await supabaseAdmin.from('notifications').insert(notifications);
            }
          }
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
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error updating subtask.' });
  }
};

exports.deleteSubtask = async (req, res) => {
  try {
    const { subtaskId } = req.params;

    const { data: subtask, error: subtaskError } = await supabaseAdmin
      .from('subtasks')
      .select('id, task_id, created_by, assigned_to, company_id')
      .eq('id', subtaskId)
      .eq('company_id', req.company.id)
      .single();

    if (subtaskError || !subtask) {
      return res.status(404).json({ success: false, message: 'Subtask not found.' });
    }

    const isAdmin = isManager(req);
    const isCreator = subtask.created_by === req.user.id;
    const isAssignee = subtask.assigned_to === req.user.id;

    if (!isAdmin && !isCreator && !isAssignee) {
      return res.status(403).json({ success: false, message: 'You do not have permission to delete this subtask.' });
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
    res.status(500).json({ success: false, message: 'Error deleting subtask.' });
  }
};

exports.deleteTask = async (req, res) => {
  try {
    const { taskId } = req.params;

    const { data: task, error: taskError } = await supabaseAdmin
      .from('tasks')
      .select('id, project_id, company_id, created_by')
      .eq('id', taskId)
      .eq('company_id', req.company.id)
      .single();

    // A department manager deletes only tasks they created.
    if (taskError || !task || (!isManager(req) && task.created_by !== req.user.id)) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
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
    res.status(500).json({ success: false, message: 'Error deleting task.' });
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
    res.status(500).json({ success: false, message: 'Error uploading file.' });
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
    const left = isManager(req) || manages(req, existingTask.assigned_to) ? null : await stepsLeft(existingTask);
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
        verification_note: note?.trim() || null,
        verification_status: 'PENDING',
        updated_at: new Date().toISOString(),
        ...sentForReview(existingTask),
      })
      .eq('id', taskId)
      .eq('company_id', req.company.id)
      .select('*, projects(id, name)')
      .single();

    if (updateErr) throw updateErr;

    // Notify managers, admins, owners
    const managerIds = await reviewerIds(req.company.id, updatedTask.assigned_to);

    if (managerIds.length > 0) {
      const { data: comp } = await supabaseAdmin.from('companies').select('name').eq('id', req.company.id).single();
      const companyName = comp ? comp.name : 'your company';

      const notifications = managerIds.map(managerId => ({
        user_id: managerId,
        company_id: req.company.id,
        title: 'Task verification submitted',
        message: `Proof of work submitted for task '${updatedTask.title}' in '${companyName}'.`,
        type: 'TASK_REVIEW',
        link: '/verifications',
        is_read: false,
        related_entity_id: taskId,
        entity_type: 'TASK',
      }));
      await supabaseAdmin.from('notifications').insert(notifications);
    }

    req.io?.to(`company_${req.company.id}`).emit('task_updated', stripProof(updatedTask));

    const [signedTask] = await signTaskProofs([updatedTask]);
    res.status(200).json({
      success: true,
      message: 'Proof of work submitted successfully! Task moved to Under Review.',
      task: signedTask,
    });
  } catch (error) {
    if (answerRefusal(res, error)) return;
    console.error('Submit Task Verification Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to submit task verification.' });
  }
};

exports.reviewTaskVerification = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { action, reason } = req.body;

    if (!['APPROVE', 'REJECT'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Action must be APPROVE or REJECT.' });
    }
    if (action === 'REJECT' && !reason?.trim()) {
      return res.status(400).json({ success: false, message: 'A reason for rejection is required.' });
    }
    if (action === 'REJECT' && reason.trim().length > MAX_REJECT_REASON_LENGTH) {
      return res.status(400).json({ success: false, message: `The reason is limited to ${MAX_REJECT_REASON_LENGTH} characters.` });
    }

    const existingTask = await findInCompany('tasks', taskId, req.company.id);

    if (!existingTask) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }

    // B5: nobody reviews their own work, except an Owner.
    if (existingTask.assigned_to === req.user.id && !canReviewOwn(req)) {
      return res.status(403).json({ success: false, message: 'You cannot review your own work.' });
    }
    if (!isManager(req) && !manages(req, existingTask.assigned_to)) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }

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
      .select('*, projects(id, name)')
      .single();

    if (error) throw error;

    if (!isApproved) {
      // Log rejection to audit table
      await supabaseAdmin.from('task_rejections').insert({
        task_id: taskId,
        rejected_by: req.user.id,
        reason: reason.trim(),
      });
      // Also post as a system comment so the reason appears in the task timeline
      const { error: commentErr } = await supabaseAdmin.from('task_comments').insert({
        task_id: taskId,
        user_id: req.user.id,
        content: `🔄 **Revision Requested:** ${reason.trim()}`,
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

    // Notify assignee
    if (existingTask.assigned_to) {
      const { data: notification } = await supabaseAdmin.from('notifications').insert({
        user_id: existingTask.assigned_to,
        company_id: req.company.id,
        title: isApproved ? 'Task verification approved' : 'Task revision requested',
        message: isApproved
          ? `Your proof of work for '${task.title}' was approved! Task marked as completed.`
          : `Your proof of work for '${task.title}' was sent back for revision: "${reason.trim()}".`,
        type: isApproved ? 'TASK_COMPLETED' : 'TASK_REVIEW',
        link: '/tasks',
        is_read: false,
        related_entity_id: task.id,
        entity_type: 'TASK',
      }).select().single();
      if (!isApproved) pushNotification(notification);
    }

    req.io?.to(`company_${req.company.id}`).emit('task_updated', stripProof(task));

    const [signedTask] = await signTaskProofs([task]);
    res.status(200).json({
      success: true,
      message: isApproved ? 'Task approved and marked as completed!' : 'Task revision requested.',
      task: signedTask,
    });
  } catch (error) {
    console.error('Review Task Verification Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to process verification review.' });
  }
};

exports.getPendingVerifications = async (req, res) => {
  try {
    let query = supabaseAdmin
      .from('tasks')
      .select('*, projects(id, name, priority), subtasks(id, title, status, done_at, created_at)')
      .eq('company_id', req.company.id)
      .eq('status', 'REVIEW')
      .order('updated_at', { ascending: false });
    if (!isManager(req)) query = query.in('assigned_to', [...(req.team?.userIds || [])]);
    const { data: tasks, error } = await query;

    if (error) throw error;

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
      subtasks: inOrder(t.subtasks),
      photos: photos[t.id] || [],
      assignee: profilesMap[t.assigned_to] || null,
      creator: profilesMap[t.created_by] || null,
    }));

    res.status(200).json({ success: true, verifications: await signTaskProofs(result) });
  } catch (error) {
    console.error('Get Pending Verifications Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch pending verifications.' });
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
    res.status(500).json({ success: false, message: 'Failed to submit proof of work.' });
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
    res.status(500).json({ success: false, message: 'Failed to fetch task timeline.' });
  }
};
