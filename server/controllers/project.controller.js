const { supabaseAdmin } = require('../config/supabase');

exports.getProjects = async (req, res) => {
  try {
    const { data: projects, error } = await supabaseAdmin
      .from('projects')
      .select('*, tasks(id, status, priority)')
      .eq('company_id', req.company.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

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
      const total = p.tasks?.length || 0;
      const completed = p.tasks?.filter(t => t.status === 'COMPLETED').length || 0;
      return {
        ...p,
        creator: profilesMap[p.created_by] || null,
        calculatedProgress: total > 0 ? Math.round((completed / total) * 100) : (p.progress || 0),
      };
    });

    res.status(200).json({ success: true, projects: projectList });
  } catch (error) {
    console.error('Get Projects Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch projects.' });
  }
};

exports.createProject = async (req, res) => {
  try {
    const { name, description, priority, deadline, due_date, budget, memberIds = [] } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({ success: false, message: 'Project name is required.' });
    }

    const { data: project, error } = await supabaseAdmin
      .from('projects')
      .insert({
        company_id: req.company.id,
        name: name.trim(),
        description: description || '',
        priority: priority || 'MEDIUM',
        due_date: due_date || deadline || null,
        budget: budget !== undefined && budget !== '' ? Number(budget) : 0,
        created_by: req.user.id,
        progress: 0,
        status: 'IN_PROGRESS',
      })
      .select()
      .single();

    if (error) throw error;

    // Safely assign members if project_members table exists
    try {
      const allMembers = Array.isArray(memberIds) ? memberIds : [memberIds];
      if (!allMembers.includes(req.user.id)) allMembers.push(req.user.id);

      const memberInserts = allMembers.map(userId => ({
        project_id: project.id,
        user_id: userId,
        role: userId === req.user.id ? 'LEAD' : 'MEMBER',
      }));

      await supabaseAdmin.from('project_members').upsert(memberInserts, { onConflict: 'project_id,user_id' });
    } catch (mErr) {
      console.warn('project_members insert warning (non-fatal):', mErr.message);
    }

    res.status(201).json({ success: true, message: 'Project created successfully!', project });
  } catch (error) {
    console.error('Create Project Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to create project.' });
  }
};

exports.getProjectById = async (req, res) => {
  try {
    const { projectId } = req.params;

    const { data: project, error } = await supabaseAdmin
      .from('projects')
      .select('*, tasks(*)')
      .eq('id', projectId)
      .eq('company_id', req.company.id)
      .single();

    if (error || !project) {
      return res.status(404).json({ success: false, message: 'Project not found.' });
    }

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

    const tasks = project.tasks?.map(t => ({
      ...t,
      assignee: profilesMap[t.assigned_to] || null,
    })) || [];

    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t => t.status === 'COMPLETED').length;
    const calculatedProgress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : (project.progress || 0);

    res.status(200).json({
      success: true,
      project: {
        ...project,
        calculatedProgress,
        creator: profilesMap[project.created_by] || null,
        tasks,
      },
    });
  } catch (error) {
    console.error('Get Project By Id Error:', error.message);
    res.status(500).json({ success: false, message: 'Error fetching project.' });
  }
};
