const { supabaseAdmin } = require('../config/supabase');

exports.getTasks = async (req, res) => {
  try {
    const { projectId, status, assignedTo } = req.query;

    let query = supabaseAdmin
      .from('tasks')
      .select('*, projects(id, name)')
      .eq('company_id', req.company.id)
      .order('updated_at', { ascending: false });

    if (projectId) query = query.eq('project_id', projectId);
    if (status) query = query.eq('status', status);
    if (assignedTo) query = query.eq('assigned_to', assignedTo);

    // Employees only see their own assigned tasks
    if (req.membership.role === 'EMPLOYEE' && !assignedTo) {
      query = query.eq('assigned_to', req.user.id);
    }

    const { data: tasks, error } = await query;
    if (error) throw error;

    // Fetch assignee and creator profiles
    const userIds = [
      ...tasks.map(t => t.assigned_to),
      ...tasks.map(t => t.created_by),
    ].filter(Boolean);

    let profilesMap = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url')
        .in('id', userIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const result = tasks.map(t => ({
      ...t,
      assignee: profilesMap[t.assigned_to] || null,
      creator: profilesMap[t.created_by] || null,
    }));

    res.status(200).json({ success: true, tasks: result });
  } catch (error) {
    console.error('Get Tasks Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch tasks.' });
  }
};

const recalculateProjectProgress = async (projectId) => {
  if (!projectId) return;
  try {
    const { data: tasks } = await supabaseAdmin
      .from('tasks')
      .select('status')
      .eq('project_id', projectId);

    if (tasks) {
      const total = tasks.length;
      const completed = tasks.filter(t => t.status === 'COMPLETED').length;
      const progress = total > 0 ? Math.round((completed / total) * 100) : 0;

      await supabaseAdmin
        .from('projects')
        .update({ progress, updated_at: new Date().toISOString() })
        .eq('id', projectId);
    }
  } catch (err) {
    console.error('Recalculate project progress error:', err.message);
  }
};

exports.createTask = async (req, res) => {
  try {
    const { projectId, title, description, status, priority, deadline, assignedTo, checklists } = req.body;

    const { data: task, error } = await supabaseAdmin
      .from('tasks')
      .insert({
        company_id: req.company.id,
        project_id: projectId || null,
        title,
        description,
        status: status || 'TODO',
        priority: priority || 'MEDIUM',
        deadline: deadline || null,
        assigned_to: assignedTo || null,
        checklists: Array.isArray(checklists) ? checklists : [],
        created_by: req.user.id,
      })
      .select()
      .single();

    if (error) throw error;

    if (task.project_id) {
      await recalculateProjectProgress(task.project_id);
    }

    // Real-time notification for assignee
    if (assignedTo) {
      const { data: notification } = await supabaseAdmin
        .from('notifications')
        .insert({
          user_id: assignedTo,
          company_id: req.company.id,
          title: 'New Task Assigned',
          message: `You have been assigned to task: '${title}'`,
          type: 'TASK_ASSIGNED',
          link: '/tasks',
          is_read: false,
        })
        .select()
        .single();

      req.io?.to(`company_${req.company.id}`).emit('notification', notification);
    }

    res.status(201).json({ success: true, message: 'Task created!', task });
  } catch (error) {
    console.error('Create Task Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to create task.' });
  }
};

exports.updateTaskStatus = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { status, priority, assignedTo, checklists } = req.body;

    const updates = { updated_at: new Date().toISOString() };
    if (status) updates.status = status;
    if (priority) updates.priority = priority;
    if (assignedTo !== undefined) updates.assigned_to = assignedTo;
    if (Array.isArray(checklists)) updates.checklists = checklists;

    const { data: task, error } = await supabaseAdmin
      .from('tasks')
      .update(updates)
      .eq('id', taskId)
      .eq('company_id', req.company.id)
      .select()
      .single();

    if (error) throw error;

    if (task.project_id) {
      await recalculateProjectProgress(task.project_id);
    }

    req.io?.to(`company_${req.company.id}`).emit('task_updated', task);
    res.status(200).json({ success: true, message: 'Task updated.', task });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error updating task.' });
  }
};

exports.addTaskComment = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { content } = req.body;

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

    res.status(201).json({ success: true, comment: { ...comment, profiles: profile } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error posting comment.' });
  }
};

exports.uploadTaskFile = async (req, res) => {
  try {
    const { taskId } = req.params;
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded.' });

    const fileName = `tasks/${taskId}/${Date.now()}_${req.file.originalname}`;
    const { error: uploadError } = await supabaseAdmin.storage
      .from('worksphere-files')
      .upload(fileName, req.file.buffer, { contentType: req.file.mimetype });

    if (uploadError) throw uploadError;

    const { data: pub } = supabaseAdmin.storage.from('worksphere-files').getPublicUrl(fileName);

    const { data: taskFile, error } = await supabaseAdmin
      .from('task_files')
      .insert({
        task_id: taskId,
        file_name: req.file.originalname,
        file_url: pub.publicUrl,
        file_type: req.file.mimetype,
        file_size: req.file.size,
        uploaded_by: req.user.id,
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ success: true, message: 'File uploaded!', file: taskFile });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error uploading file.' });
  }
};
