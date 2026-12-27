const { supabaseAdmin } = require('../config/supabase');
const { actorRole, isManager } = require('../utils/roles');
const { areActiveMembers, findInCompany, isChatParticipant } = require('../utils/access');
const { isUuid, isDay } = require('../utils/input');
const { addProjectMembers, visibleProjectIds, membersByProject } = require('../utils/projects');
const { readGoalLink } = require('../utils/goals');
const { goalNames } = require('../utils/goal-view');
const { signTaskProofs } = require('../utils/storage');
const { taskFiles, dropFiles } = require('../utils/company-files');
const { clearChat, projectChat, openProjectChat, projectChatChanged, tellApps } = require('../utils/chat-people');
const { presentChats } = require('./chat.controller');
const { PROJECT_PRIORITIES, normalizeEnum, upper } = require('../utils/enums');

exports.getProjects = async (req, res) => {
  try {
    const { data: all, error } = await supabaseAdmin
      .from('projects')
      .select('*, tasks(id, status, priority)')
      .eq('company_id', req.company.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    // Employees see only the projects they are part of.
    const visible = actorRole(req) === 'EMPLOYEE' ? await visibleProjectIds(req.company.id, req.user.id) : null;
    const projects = visible ? all.filter((p) => visible.has(p.id)) : all;
    const members = await membersByProject(projects.map((p) => p.id));

    // Fetch creator profiles
    const creatorIds = Array.from(new Set((projects?.map(p => p.created_by) || []).filter(Boolean)));
    let profilesMap = {};
    if (creatorIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, avatar_url')
        .in('id', creatorIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const projectList = projects.map(p => {
      return {
        ...p,
        creator: profilesMap[p.created_by] || null,
        members: members.get(p.id),
        calculatedProgress: p.progress || 0,
      };
    });

    res.status(200).json({ success: true, projects: projectList });
  } catch (error) {
    console.error('Get Projects Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load projects. Try again.' });
  }
};

exports.createProject = async (req, res) => {
  try {
    const { name, description, priority, deadline, due_date, budget, memberIds = [] } = req.body;

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Project name is required.' });
    }
    const projectPriority = priority ? normalizeEnum(priority, PROJECT_PRIORITIES, upper) : 'MEDIUM';
    if (!projectPriority) {
      return res.status(400).json({ success: false, message: `Priority must be one of: ${PROJECT_PRIORITIES.join(', ')}.` });
    }

    const due = due_date || deadline || null;
    if (due && !isDay(due)) return res.status(400).json({ success: false, message: 'The deadline is not a valid date.' });
    const amount = Number(budget || 0);
    if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ success: false, message: 'The budget must be a number, 0 or more.' });

    const requestedMembers = (Array.isArray(memberIds) ? memberIds : [memberIds]).filter(Boolean);
    if (!(await areActiveMembers(req.company.id, requestedMembers))) {
      return res.status(400).json({ success: false, message: 'Project members must belong to this workspace.' });
    }

    const goal = await readGoalLink(req.company.id, req.body.objectiveId);
    if (goal.error) return res.status(400).json({ success: false, message: goal.error });

    const { data: project, error } = await supabaseAdmin
      .from('projects')
      .insert({
        company_id: req.company.id,
        objective_id: goal.value || null,
        name: name.trim(),
        description: description || '',
        priority: projectPriority,
        due_date: due,
        budget: amount,
        created_by: req.user.id,
        progress: 0,
        status: 'IN_PROGRESS',
      })
      .select()
      .single();

    if (error) throw error;

    // The creator leads the project. A failure here must not hide that the project exists.
    let membersSaved = true;
    try {
      const { error: leadError } = await supabaseAdmin
        .from('project_members')
        .upsert({ project_id: project.id, user_id: req.user.id, role: 'LEAD' }, { onConflict: 'project_id,user_id' });
      if (leadError) throw leadError;
      await addProjectMembers(project.id, requestedMembers);
    } catch (mErr) {
      membersSaved = false;
      console.error('Create Project members error:', mErr.message);
    }

    res.status(201).json({
      success: true,
      message: membersSaved ? 'Project created.' : 'Project created, but its people were not saved. Add them from the project page.',
      membersSaved,
      project,
    });
  } catch (error) {
    console.error('Create Project Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not create project. Try again.' });
  }
};

exports.getProjectById = async (req, res) => {
  try {
    const { projectId } = req.params;

    const { data: project, error } = await supabaseAdmin
      .from('projects')
      .select('*, tasks(*, subtasks(id, status))')
      .eq('id', projectId)
      .eq('company_id', req.company.id)
      .single();

    if (error || !project) {
      return res.status(404).json({ success: false, message: 'Project not found.' });
    }
    // Same answer as a missing project, so ids cannot be probed.
    if (actorRole(req) === 'EMPLOYEE' && !(await visibleProjectIds(req.company.id, req.user.id)).has(project.id)) {
      return res.status(404).json({ success: false, message: 'Project not found.' });
    }
    const members = (await membersByProject([project.id])).get(project.id);

    // Fetch user profiles for assignees and creator
    const userIds = Array.from(new Set([project.created_by, ...(project.tasks?.map(t => t.assigned_to) || [])].filter(Boolean)));
    let profilesMap = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, avatar_url')
        .in('id', userIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    // B8: employees see task titles and status, but not proof material or notes on others' tasks.
    const PRIVATE_FIELDS = ['verification_image_url', 'verification_note', 'stuck_note', 'details'];
    const redact = (t) => (isManager(req) || [t.assigned_to, t.created_by].includes(req.user.id)
      ? t
      : Object.fromEntries(Object.entries(t).filter(([key]) => !PRIVATE_FIELDS.includes(key))));

    // Redact first, then sign whatever proof material is left.
    const tasks = await signTaskProofs((project.tasks || []).map(t => ({
      ...redact(t),
      assignee: profilesMap[t.assigned_to] || null,
    })));

    const calculatedProgress = project.progress || 0;
    const goals = await goalNames(req, [project.objective_id]);

    res.status(200).json({
      success: true,
      project: {
        ...project,
        calculatedProgress,
        creator: profilesMap[project.created_by] || null,
        goal: goals[project.objective_id] || null,
        members,
        tasks,
      },
    });
  } catch (error) {
    console.error('Get Project By Id Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load project. Try again.' });
  }
};

/** Changes only the fields that were sent. */
exports.updateProject = async (req, res) => {
  try {
    const project = await findInCompany('projects', req.params.projectId, req.company.id, 'id, objective_id');
    if (!project) return res.status(404).json({ success: false, message: 'Project not found.' });

    const { name, description, priority, budget } = req.body;
    const due = req.body.due_date !== undefined ? req.body.due_date : req.body.deadline;
    const updates = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) return res.status(400).json({ success: false, message: 'Project name is required.' });
      updates.name = name.trim();
    }
    if (description !== undefined) updates.description = String(description || '').trim();
    if (priority !== undefined) {
      updates.priority = normalizeEnum(priority, PROJECT_PRIORITIES, upper);
      if (!updates.priority) {
        return res.status(400).json({ success: false, message: `Priority must be one of: ${PROJECT_PRIORITIES.join(', ')}.` });
      }
    }
    if (due !== undefined) {
      if (due && !isDay(due)) return res.status(400).json({ success: false, message: 'The deadline is not a valid date.' });
      // Screens read due_date and fall back to the older deadline column, so both change together.
      updates.due_date = due || null;
      updates.deadline = due || null;
    }
    if (budget !== undefined) {
      const amount = Number(budget || 0);
      if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ success: false, message: 'The budget must be a number, 0 or more.' });
      updates.budget = amount;
    }
    const goal = await readGoalLink(req.company.id, req.body.objectiveId, project.objective_id);
    if (goal.error) return res.status(400).json({ success: false, message: goal.error });
    if (goal.value !== undefined) updates.objective_id = goal.value;
    if (Object.keys(updates).length === 0) return res.status(400).json({ success: false, message: 'Nothing to change.' });

    const { data: updated, error } = await supabaseAdmin
      .from('projects')
      .update(updates)
      .eq('id', project.id)
      .eq('company_id', req.company.id)
      .select()
      .single();
    if (error) throw error;
    if (updates.name) projectChatChanged(req.io, project.id);

    res.status(200).json({ success: true, message: 'Project saved.', project: updated });
  } catch (error) {
    console.error('Update Project Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not save the project. Try again.' });
  }
};

/** The database deletes the project's tasks, their comments and files, its member list and its chat with it. */
exports.deleteProject = async (req, res) => {
  try {
    if (!isUuid(req.params.projectId)) return res.status(404).json({ success: false, message: 'Project not found.' });
    // Its tasks go with it, and their files too.
    const files = await taskFiles(req.company.id, 'project_id', req.params.projectId);
    const project = await findInCompany('projects', req.params.projectId, req.company.id, 'id');
    const chat = project && await projectChat(project.id);
    if (chat) await clearChat(req.company.id, chat.id);
    const { data: deleted, error } = await supabaseAdmin
      .from('projects')
      .delete()
      .eq('id', req.params.projectId)
      .eq('company_id', req.company.id)
      .select('id');
    if (error) throw error;
    if (deleted.length === 0) return res.status(404).json({ success: false, message: 'Project not found.' });
    await dropFiles(files);
    if (chat) tellApps(req.io, chat.id, chat.chat_members.map((m) => m.user_id), true);

    res.status(200).json({ success: true, message: 'Project deleted.' });
  } catch (error) {
    console.error('Delete Project Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not delete the project. Try again.' });
  }
};

exports.addMembers = async (req, res) => {
  try {
    const project = await findInCompany('projects', req.params.projectId, req.company.id, 'id');
    if (!project) return res.status(404).json({ success: false, message: 'Project not found.' });

    const userIds = Array.isArray(req.body.userIds) ? req.body.userIds.filter(Boolean) : [];
    if (userIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Choose at least one person.' });
    }
    if (!(await areActiveMembers(req.company.id, userIds))) {
      return res.status(400).json({ success: false, message: 'Project members must belong to this workspace.' });
    }

    await addProjectMembers(project.id, userIds);
    projectChatChanged(req.io, project.id);
    const members = (await membersByProject([project.id])).get(project.id);
    res.status(200).json({ success: true, message: 'People added.', members });
  } catch (error) {
    console.error('Add Project Members Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not add people. Try again.' });
  }
};

exports.removeMember = async (req, res) => {
  try {
    const project = await findInCompany('projects', req.params.projectId, req.company.id, 'id');
    if (!project) return res.status(404).json({ success: false, message: 'Project not found.' });
    const { userId } = req.params;
    if (!isUuid(userId)) return res.status(404).json({ success: false, message: 'Not on this project.' });

    // Open work has to move to someone else first, or it would have no one on the project.
    const { data: open, error: taskError } = await supabaseAdmin
      .from('tasks')
      .select('id')
      .eq('project_id', project.id)
      .eq('assigned_to', userId)
      .neq('status', 'COMPLETED');
    if (taskError) throw taskError;
    if (open.length > 0) {
      return res.status(409).json({
        success: false,
        message: `Reassign their ${open.length} open ${open.length === 1 ? 'task' : 'tasks'} in this project first.`,
      });
    }

    // A repeating task would put them back on the project.
    const { data: repeats, error: repeatError } = await supabaseAdmin
      .from('task_repeats')
      .select('id')
      .eq('project_id', project.id)
      .eq('assigned_to', userId)
      .eq('paused', false);
    if (repeatError) throw repeatError;
    if (repeats.length > 0) {
      return res.status(409).json({ success: false, message: 'Give their repeating tasks in this project to someone else first.' });
    }

    const { data: removed, error } = await supabaseAdmin
      .from('project_members')
      .delete()
      .eq('project_id', project.id)
      .eq('user_id', userId)
      .select('user_id');
    if (error) throw error;
    if (removed.length === 0) return res.status(404).json({ success: false, message: 'Not on this project.' });
    projectChatChanged(req.io, project.id, { gone: [userId] });

    res.status(200).json({ success: true, message: 'Removed from the project.' });
  } catch (error) {
    console.error('Remove Project Member Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not remove the person. Try again.' });
  }
};

/** The chat of the project, for the people on it. Made the first time one of them opens it. */
exports.openChat = async (req, res) => {
  try {
    const project = await findInCompany('projects', req.params.projectId, req.company.id, 'id, company_id, name');
    const members = project && (await membersByProject([project.id])).get(project.id);
    // Same answer as a missing project, so ids cannot be probed.
    if (!members?.some((m) => m.user_id === req.user.id)) return res.status(404).json({ success: false, message: 'Only the people on a project have its chat.' });
    const chat = await openProjectChat(project);
    if (!isChatParticipant(chat, req.user.id)) return res.status(404).json({ success: false, message: 'Only the people on a project have its chat.' });
    const [presented] = await presentChats([chat], req.user.id);
    return res.status(200).json({ success: true, chat: presented });
  } catch (error) {
    console.error('Open Project Chat Error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not open the chat. Try again.' });
  }
};
