const { supabaseAdmin } = require('../config/supabase');

exports.getDashboardStats = async (req, res) => {
  try {
    const companyId = req.company.id;
    const userId = req.user.id;

    // Support both parameter naming styles: fromDate/toDate or startDate/endDate
    const { range = '30d', fromDate, toDate, startDate: qStartDate, endDate: qEndDate } = req.query;

    const actualFromDate = fromDate || qStartDate;
    const actualToDate = toDate || qEndDate;

    const now = new Date();
    let startDate = new Date();
    let endDate = new Date();

    if (actualFromDate && actualToDate) {
      startDate = new Date(actualFromDate);
      endDate = new Date(actualToDate);
      // Include the entire end date until 23:59:59
      endDate.setHours(23, 59, 59, 999);
    } else {
      switch (range) {
        case 'last_week':
        case '7d': {
          const dayOfWeek = now.getDay();
          const distanceToLastMonday = (dayOfWeek + 6) % 7 + 7;
          startDate.setDate(now.getDate() - distanceToLastMonday);
          startDate.setHours(0, 0, 0, 0);
          endDate = new Date(startDate);
          endDate.setDate(startDate.getDate() + 6);
          endDate.setHours(23, 59, 59, 999);
          break;
        }
        case 'this_month':
        case 'month':
          startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
          endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
          break;
        case 'last_year':
        case 'year':
          startDate = new Date(now.getFullYear() - 1, 0, 1, 0, 0, 0, 0);
          endDate = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999);
          break;
        case 'today':
          startDate.setHours(0, 0, 0, 0);
          break;
        case '30d':
        default:
          startDate.setDate(now.getDate() - 30);
          break;
      }
    }

    const todayStr = now.toISOString().split('T')[0];

    // Parallel Database Queries
    const [
      { count: totalEmployees },
      { count: totalProjects },
      { count: completedProjects },
      { data: tasks },
      { count: todayAttendanceCount },
      { count: myAssignedTasks },
      { count: myCompletedTasks },
      { data: rawActivities },
      { count: totalVerifiedCompanies },
      { count: totalPlatformCompanies },
    ] = await Promise.all([
      supabaseAdmin.from('company_members').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('status', 'ACTIVE'),
      supabaseAdmin.from('projects').select('*', { count: 'exact', head: true }).eq('company_id', companyId),
      supabaseAdmin.from('projects').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('status', 'COMPLETED'),
      supabaseAdmin.from('tasks').select('id, status, created_at, deadline, priority, assigned_to').eq('company_id', companyId),
      supabaseAdmin.from('attendance').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('date', todayStr).eq('status', 'PRESENT'),
      supabaseAdmin.from('tasks').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('assigned_to', userId).neq('status', 'COMPLETED'),
      supabaseAdmin.from('tasks').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('assigned_to', userId).eq('status', 'COMPLETED'),
      supabaseAdmin.from('activity_logs').select('*').eq('company_id', companyId).order('created_at', { ascending: false }).limit(10),
      supabaseAdmin.from('companies').select('*', { count: 'exact', head: true }).eq('is_verified', true),
      supabaseAdmin.from('companies').select('*', { count: 'exact', head: true }),
    ]);

    let todoCount = 0;
    let inProgressCount = 0;
    let reviewCount = 0;
    let completedCount = 0;
    let overdueCount = 0;

    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    
    let performanceMap = {};
    let employeeTaskCountMap = {};

    const activeRange = range;
    const isWeekly = activeRange === 'last_week' || activeRange === '7d';
    const isYearly = activeRange === 'last_year' || activeRange === 'year';

    (tasks || []).forEach(t => {
      const isOverdue = t.deadline && new Date(t.deadline) < now && t.status !== 'COMPLETED';
      if (isOverdue) overdueCount++;

      if (t.status === 'TODO') todoCount++;
      else if (t.status === 'IN_PROGRESS') inProgressCount++;
      else if (t.status === 'REVIEW') reviewCount++;
      else if (t.status === 'COMPLETED') completedCount++;

      // Filter tasks within date bounds
      if (t.created_at) {
        const taskDate = new Date(t.created_at);
        if (taskDate >= startDate && taskDate <= endDate) {
          let label = '';
          if (isWeekly) {
            label = dayNames[taskDate.getDay()]; // e.g. Mon, Tue
          } else if (isYearly) {
            label = monthNames[taskDate.getMonth()]; // e.g. Jan, Feb
          } else {
            label = `${taskDate.getDate()} ${monthNames[taskDate.getMonth()]}`; // e.g. 12 Aug
          }

          if (!performanceMap[label]) {
            performanceMap[label] = { label, tasks: 0, completed: 0, overdue: 0 };
          }
          performanceMap[label].tasks++;
          if (t.status === 'COMPLETED') performanceMap[label].completed++;
          if (isOverdue) performanceMap[label].overdue++;
        }
      }

      // Track per-employee task statistics
      if (t.assigned_to) {
        if (!employeeTaskCountMap[t.assigned_to]) {
          employeeTaskCountMap[t.assigned_to] = { total: 0, completed: 0 };
        }
        employeeTaskCountMap[t.assigned_to].total++;
        if (t.status === 'COMPLETED') employeeTaskCountMap[t.assigned_to].completed++;
      }
    });

    const pendingTasks = todoCount + inProgressCount + reviewCount;
    const completedTasksCount = completedCount;
    const totalTasks = (tasks || []).length;
    const performance = Object.values(performanceMap);

    // Fetch employee profiles for team leaderboard
    const empUserIds = Object.keys(employeeTaskCountMap);
    let productivityData = [];
    if (empUserIds.length > 0) {
      const { data: empProfiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username')
        .in('id', empUserIds);

      productivityData = empProfiles?.map(p => ({
        name: p.name || p.username || 'Employee',
        total: employeeTaskCountMap[p.id]?.total || 0,
        completed: employeeTaskCountMap[p.id]?.completed || 0,
        completionRate: employeeTaskCountMap[p.id]?.total > 0
          ? Math.round((employeeTaskCountMap[p.id].completed / employeeTaskCountMap[p.id].total) * 100)
          : 0,
      })).slice(0, 10) || [];
    }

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

    const taskCompletionRate = totalTasks > 0
      ? Math.round((completedCount / totalTasks) * 100)
      : 0;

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
        pendingTasks: pendingTasks || 0,
        completedTasksCount: completedTasksCount || 0,
        overdueTasksCount: overdueCount || 0,
        todayAttendanceCount: todayAttendanceCount || 0,
        myAssignedTasks: myAssignedTasks || 0,
        myCompletedTasks: myCompletedTasks || 0,
        verifiedCompaniesCount: totalVerifiedCompanies || 0,
        totalPlatformCompanies: totalPlatformCompanies || 0,
        taskCompletionRate,
      },
      chartData: {
        performance: performance.length > 0 ? performance : [],
        taskDistribution: [
          { name: 'Todo', value: todoCount },
          { name: 'In Progress', value: inProgressCount },
          { name: 'Under Review', value: reviewCount },
          { name: 'Completed', value: completedCount },
          { name: 'Overdue', value: overdueCount },
        ].filter(item => item.value > 0),
        productivity: productivityData,
      },
      recentActivities,
    });
  } catch (error) {
    console.error('Dashboard Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch dashboard metrics.' });
  }
};