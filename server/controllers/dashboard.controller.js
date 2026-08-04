const { supabaseAdmin } = require('../config/supabase');

exports.getDashboardStats = async (req, res) => {
  try {
    const companyId = req.company.id;
    const userId = req.user.id;

    const { range = 'this_month', fromDate, toDate, projectId } = req.query;

    const now = new Date();
    let startDate;
    let endDate;

    if (fromDate && toDate) {
      startDate = new Date(fromDate);
      endDate = new Date(toDate);
      endDate.setHours(23, 59, 59, 999);
    } else {
      switch (range) {
        case 'last_week': {
          const dayOfWeek = now.getDay(); // 0=Sun
          const daysToLastMon = (dayOfWeek === 0 ? 7 : dayOfWeek) + 6;
          startDate = new Date(now);
          startDate.setDate(now.getDate() - daysToLastMon);
          startDate.setHours(0, 0, 0, 0);
          endDate = new Date(startDate);
          endDate.setDate(startDate.getDate() + 6);
          endDate.setHours(23, 59, 59, 999);
          break;
        }
        case 'last_year':
          startDate = new Date(now.getFullYear() - 1, 0, 1, 0, 0, 0, 0);
          endDate = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
          break;
        case 'this_month':
        default:
          startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
          endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
          break;
      }
    }

    const todayStr = now.toISOString().split('T')[0];
    const isWeekly = range === 'last_week';
    const isYearly = range === 'last_year';
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    // Pre-generate ordered buckets so chart always shows the full range with zeroes
    let bucketKeys = [];
    if (isWeekly) {
      for (let i = 0; i < 7; i++) {
        const d = new Date(startDate);
        d.setDate(startDate.getDate() + i);
        bucketKeys.push(dayNames[d.getDay()]);
      }
    } else if (isYearly) {
      bucketKeys = monthNames.slice();
    } else {
      // Day-by-day for month / custom range
      let cursor = new Date(startDate);
      while (cursor <= endDate) {
        bucketKeys.push(`${cursor.getDate()} ${monthNames[cursor.getMonth()]}`);
        cursor.setDate(cursor.getDate() + 1);
      }
    }

    const performanceMap = {};
    bucketKeys.forEach(k => { performanceMap[k] = { label: k, completed: 0, created: 0 }; });

    // Build tasks query, optionally scoped to a project
    let tasksQuery = supabaseAdmin
      .from('tasks')
      .select('id, status, created_at, updated_at, deadline, assigned_to, project_id')
      .eq('company_id', companyId);

    if (projectId && projectId !== 'all') {
      tasksQuery = tasksQuery.eq('project_id', projectId);
    }

    const [
      { count: totalEmployees },
      { count: totalProjects },
      { count: completedProjects },
      { data: tasks },
      { count: todayAttendanceCount },
      { count: myAssignedTasks },
      { count: myCompletedTasks },
      { data: projects },
    ] = await Promise.all([
      supabaseAdmin.from('company_members').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('status', 'ACTIVE'),
      supabaseAdmin.from('projects').select('*', { count: 'exact', head: true }).eq('company_id', companyId),
      supabaseAdmin.from('projects').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('status', 'COMPLETED'),
      tasksQuery,
      supabaseAdmin.from('attendance').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('date', todayStr).eq('status', 'PRESENT'),
      supabaseAdmin.from('tasks').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('assigned_to', userId).neq('status', 'COMPLETED'),
      supabaseAdmin.from('tasks').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('assigned_to', userId).eq('status', 'COMPLETED'),
      supabaseAdmin.from('projects').select('id, name').eq('company_id', companyId).order('name'),
    ]);

    let todoCount = 0, inProgressCount = 0, reviewCount = 0, completedCount = 0, overdueCount = 0;
    const employeeTaskCountMap = {};

    (tasks || []).forEach(t => {
      const isOverdue = t.deadline && new Date(t.deadline) < now && t.status !== 'COMPLETED';
      if (isOverdue) overdueCount++;
      if (t.status === 'TODO') todoCount++;
      else if (t.status === 'IN_PROGRESS') inProgressCount++;
      else if (t.status === 'REVIEW') reviewCount++;
      else if (t.status === 'COMPLETED') completedCount++;

      // Completion trend — keyed by updated_at (when task was actually completed)
      if (t.status === 'COMPLETED' && t.updated_at) {
        const completedAt = new Date(t.updated_at);
        if (completedAt >= startDate && completedAt <= endDate) {
          let label = '';
          if (isWeekly) label = dayNames[completedAt.getDay()];
          else if (isYearly) label = monthNames[completedAt.getMonth()];
          else label = `${completedAt.getDate()} ${monthNames[completedAt.getMonth()]}`;
          if (performanceMap[label] !== undefined) performanceMap[label].completed++;
        }
      }

      // Creation trend — keyed by created_at
      if (t.created_at) {
        const createdAt = new Date(t.created_at);
        if (createdAt >= startDate && createdAt <= endDate) {
          let label = '';
          if (isWeekly) label = dayNames[createdAt.getDay()];
          else if (isYearly) label = monthNames[createdAt.getMonth()];
          else label = `${createdAt.getDate()} ${monthNames[createdAt.getMonth()]}`;
          if (performanceMap[label] !== undefined) performanceMap[label].created++;
        }
      }

      if (t.assigned_to) {
        if (!employeeTaskCountMap[t.assigned_to]) employeeTaskCountMap[t.assigned_to] = { total: 0, completed: 0 };
        employeeTaskCountMap[t.assigned_to].total++;
        if (t.status === 'COMPLETED') employeeTaskCountMap[t.assigned_to].completed++;
      }
    });

    // Preserve bucket order in the performance array
    const performance = bucketKeys.map(k => performanceMap[k]);

    const totalTasks = (tasks || []).length;
    const pendingTasks = todoCount + inProgressCount + reviewCount;
    const taskCompletionRate = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

    // Employee productivity leaderboard
    const empUserIds = Object.keys(employeeTaskCountMap);
    let productivityData = [];
    if (empUserIds.length > 0) {
      const { data: empProfiles } = await supabaseAdmin.from('profiles').select('id, name, username, avatar_url').in('id', empUserIds);
      productivityData = (empProfiles || []).map(p => ({
        name: p.name || p.username || 'Employee',
        avatar_url: p.avatar_url || null,
        total: employeeTaskCountMap[p.id]?.total || 0,
        completed: employeeTaskCountMap[p.id]?.completed || 0,
        completionRate: employeeTaskCountMap[p.id]?.total > 0
          ? Math.round((employeeTaskCountMap[p.id].completed / employeeTaskCountMap[p.id].total) * 100)
          : 0,
      })).slice(0, 10);
    }

    res.status(200).json({
      success: true,
      role: req.membership.role,
      company: {
        id: req.company.id,
        name: req.company.name,
        isVerified: req.company.is_verified,
        verificationStatus: req.company.verification_status,
      },
      stats: {
        totalEmployees: totalEmployees || 1,
        totalProjects: totalProjects || 0,
        completedProjects: completedProjects || 0,
        totalTasks,
        pendingTasks,
        completedTasksCount: completedCount,
        overdueTasksCount: overdueCount,
        todayAttendanceCount: todayAttendanceCount || 0,
        myAssignedTasks: myAssignedTasks || 0,
        myCompletedTasks: myCompletedTasks || 0,
        taskCompletionRate,
      },
      chartData: {
        performance,
        taskDistribution: [
          { name: 'Todo', value: todoCount },
          { name: 'In Progress', value: inProgressCount },
          { name: 'Under Review', value: reviewCount },
          { name: 'Completed', value: completedCount },
          { name: 'Overdue', value: overdueCount },
        ].filter(item => item.value > 0),
        productivity: productivityData,
      },
      projects: projects || [],
    });
  } catch (error) {
    console.error('Dashboard Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch dashboard metrics.' });
  }
};