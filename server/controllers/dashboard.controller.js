const { supabaseAdmin } = require('../config/supabase');

exports.getDashboardStats = async (req, res) => {
  try {
    const companyId = req.company.id;
    const userId = req.user.id;
    const today = new Date().toISOString().split('T')[0];

    // Parallel queries for performance
    const [
      { count: totalEmployees },
      { count: totalProjects },
      { count: completedProjects },
      { data: tasks },
      { count: todayAttendanceCount },
      { count: myAssignedTasks },
      { count: myCompletedTasks },
      { data: rawActivities },
    ] = await Promise.all([
      supabaseAdmin.from('company_members').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('status', 'ACTIVE'),
      supabaseAdmin.from('projects').select('*', { count: 'exact', head: true }).eq('company_id', companyId),
      supabaseAdmin.from('projects').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('status', 'COMPLETED'),
      supabaseAdmin.from('tasks').select('status, created_at').eq('company_id', companyId),
      supabaseAdmin.from('attendance').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('date', today).eq('status', 'PRESENT'),
      supabaseAdmin.from('tasks').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('assigned_to', userId).neq('status', 'COMPLETED'),
      supabaseAdmin.from('tasks').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('assigned_to', userId).eq('status', 'COMPLETED'),
      supabaseAdmin.from('activity_logs').select('*').eq('company_id', companyId).order('created_at', { ascending: false }).limit(10),
    ]);

    // Process Tasks
    let todoCount = 0;
    let inProgressCount = 0;
    let reviewCount = 0;
    let completedCount = 0;
    
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    let performanceMap = {};

    (tasks || []).forEach(t => {
      if (t.status === 'TODO') todoCount++;
      else if (t.status === 'IN_PROGRESS') inProgressCount++;
      else if (t.status === 'REVIEW') reviewCount++;
      else if (t.status === 'COMPLETED') completedCount++;

      if (t.created_at) {
        const date = new Date(t.created_at);
        const month = monthNames[date.getMonth()];
        if (!performanceMap[month]) performanceMap[month] = { month, tasks: 0, completed: 0 };
        performanceMap[month].tasks++;
        if (t.status === 'COMPLETED') performanceMap[month].completed++;
      }
    });

    const pendingTasks = todoCount + inProgressCount + reviewCount;
    const completedTasksCount = completedCount;
    const performance = Object.values(performanceMap);

    // Fetch activity user profiles
    const userIds = rawActivities?.map(a => a.user_id).filter(Boolean) || [];
    let profilesMap = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, avatar_url')
        .in('id', userIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const recentActivities = rawActivities?.map(a => ({
      ...a,
      profiles: profilesMap[a.user_id] || null,
    })) || [];

    const taskCompletionRate = totalProjects > 0
      ? Math.round((completedProjects / totalProjects) * 100)
      : (totalProjects === 0 && completedTasksCount > 0 ? 100 : 0);

    res.status(200).json({
      success: true,
      role: req.membership.role,
      stats: {
        totalEmployees: totalEmployees || 1,
        totalProjects: totalProjects || 0,
        completedProjects: completedProjects || 0,
        pendingTasks: pendingTasks || 0,
        completedTasksCount: completedTasksCount || 0,
        todayAttendanceCount: todayAttendanceCount || 0,
        myAssignedTasks: myAssignedTasks || 0,
        myCompletedTasks: myCompletedTasks || 0,
        taskCompletionRate,
      },
      chartData: {
        performance: performance.length > 0 ? performance : [],
        taskDistribution: [
          { name: 'Todo', value: todoCount },
          { name: 'In Progress', value: inProgressCount },
          { name: 'Review', value: reviewCount },
          { name: 'Completed', value: completedCount },
        ].filter(item => item.value > 0), // hide empty slices
      },
      recentActivities,
    });
  } catch (error) {
    console.error('Dashboard Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch dashboard metrics.' });
  }
};
