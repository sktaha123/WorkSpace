const { supabaseAdmin } = require('../config/supabase');
const { isManager } = require('../utils/roles');
const { isLate } = require('../utils/due');
const { weeklySummary } = require('../utils/weekly-summary');
const { daySummary, withPhotos, LOOK_BACK_DAYS } = require('../utils/day-summary');
const { customersOn, inLines } = require('../utils/site-diary');
const { clock, addDays } = require('../utils/clock');
const { isDay } = require('../utils/input');

exports.getDashboardStats = async (req, res) => {
  try {
    const companyId = req.company.id;
    const userId = req.user.id;
    const role = req.membership.role;
    const departmentId = req.membership.department_id;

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
        case 'today':
          startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
          endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
          break;
        case 'this_week': {
          const dayOfWeek = now.getDay();
          startDate = new Date(now);
          startDate.setDate(now.getDate() - dayOfWeek);
          startDate.setHours(0, 0, 0, 0);
          endDate = new Date(startDate);
          endDate.setDate(startDate.getDate() + 6);
          endDate.setHours(23, 59, 59, 999);
          break;
        }
        case 'last_week': {
          const dayOfWeek = now.getDay();
          const daysToLastMon = (dayOfWeek === 0 ? 7 : dayOfWeek) + 6;
          startDate = new Date(now);
          startDate.setDate(now.getDate() - daysToLastMon);
          startDate.setHours(0, 0, 0, 0);
          endDate = new Date(startDate);
          endDate.setDate(startDate.getDate() + 6);
          endDate.setHours(23, 59, 59, 999);
          break;
        }
        case 'last_month': {
          startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
          endDate = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
          break;
        }
        case 'ytd':
          startDate = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
          endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
          break;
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
    const isWeekly = ['last_week', 'this_week'].includes(range);
    const isYearly = ['last_year', 'ytd'].includes(range);
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    // Pre-generate ordered buckets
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
      let cursor = new Date(startDate);
      while (cursor <= endDate) {
        bucketKeys.push(`${cursor.getDate()} ${monthNames[cursor.getMonth()]}`);
        cursor.setDate(cursor.getDate() + 1);
      }
    }

    const performanceMap = {};
    bucketKeys.forEach(k => { performanceMap[k] = { label: k, completed: 0, created: 0, rejected: 0 }; });

    // Build tasks query scoped by role
    let tasksQuery = supabaseAdmin
      .from('tasks')
      .select('id, status, created_at, updated_at, submitted_at, reviewed_at, deadline, due_date, assigned_to, project_id, rejection_count, effort_points, is_late, verification_status')
      .eq('company_id', companyId);

    if (projectId && projectId !== 'all') {
      tasksQuery = tasksQuery.eq('project_id', projectId);
    }
    // Manager sees only their dept; Employee only their tasks
    if (role === 'EMPLOYEE') {
      tasksQuery = tasksQuery.eq('assigned_to', userId);
    }

    const slaThresholdHours = 48;
    const slaThresholdMs = slaThresholdHours * 60 * 60 * 1000;

    const [
      { count: totalEmployees },
      { count: totalProjects },
      { count: completedProjects },
      { data: tasks },
      { count: todayAttendanceCount },
      { count: myAssignedTasks },
      { count: myCompletedTasks },
      { data: projects },
      { data: allMembers },
      { data: departments },
    ] = await Promise.all([
      supabaseAdmin.from('company_members').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('status', 'ACTIVE'),
      supabaseAdmin.from('projects').select('*', { count: 'exact', head: true }).eq('company_id', companyId),
      supabaseAdmin.from('projects').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('status', 'COMPLETED'),
      tasksQuery,
      supabaseAdmin.from('attendance').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('date', todayStr).eq('status', 'PRESENT'),
      supabaseAdmin.from('tasks').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('assigned_to', userId).neq('status', 'COMPLETED'),
      supabaseAdmin.from('tasks').select('*', { count: 'exact', head: true }).eq('company_id', companyId).eq('assigned_to', userId).eq('status', 'COMPLETED'),
      supabaseAdmin.from('projects').select('id, name').eq('company_id', companyId).order('name'),
      supabaseAdmin.from('company_members').select('user_id, role, department_id').eq('company_id', companyId).eq('status', 'ACTIVE'),
      supabaseAdmin.from('departments').select('id, name, manager_id').eq('company_id', companyId),
    ]);

    let todoCount = 0, inProgressCount = 0, reviewCount = 0, completedCount = 0, overdueCount = 0;
    let reviewSlaBreaches = 0;
    let totalSubmitted = 0;
    let firstPassApprovals = 0;
    let totalResolutionMs = 0;
    let resolvedCount = 0;

    const employeeTaskMap = {}; // userId => { total, completed, firstPass, rejected, late, onTime }

    (tasks || []).forEach(t => {
      const isOverdue = t.status !== 'COMPLETED' && isLate(t, now);
      if (isOverdue) overdueCount++;
      if (t.status === 'TODO') todoCount++;
      else if (t.status === 'IN_PROGRESS') inProgressCount++;
      else if (t.status === 'REVIEW') {
        reviewCount++;
        // SLA breach: in review for more than 48h
        const reviewEnteredAt = new Date(t.submitted_at || t.updated_at);
        if ((now - reviewEnteredAt) > slaThresholdMs) reviewSlaBreaches++;
      }
      else if (t.status === 'COMPLETED') {
        completedCount++;
        // Resolution speed — fall back to updated_at if reviewed_at is missing
        const resolvedAt = t.reviewed_at || t.updated_at;
        if (resolvedAt && t.created_at) {
          totalResolutionMs += (new Date(resolvedAt) - new Date(t.created_at));
          resolvedCount++;
        }
      }

      // First-pass rate: only tasks that actually went through review (submitted_at set
      // OR verification_status != NONE) count toward both numerator and denominator.
      // This prevents rates > 100% when tasks are completed without a review step.
      const wentThroughReview = !!(t.submitted_at || (t.verification_status && t.verification_status !== 'NONE'));
      if (wentThroughReview) {
        totalSubmitted++;
        if (t.status === 'COMPLETED' && (t.rejection_count || 0) === 0) {
          firstPassApprovals++;
        }
      }

      // Chart buckets — velocity trend
      // Bug fix: use reviewed_at || updated_at so completed tasks always land in a bucket
      if (t.status === 'COMPLETED') {
        const completedAt = new Date(t.reviewed_at || t.updated_at);
        if (completedAt >= startDate && completedAt <= endDate) {
          const label = isWeekly ? dayNames[completedAt.getDay()] : isYearly ? monthNames[completedAt.getMonth()] : `${completedAt.getDate()} ${monthNames[completedAt.getMonth()]}`;
          if (performanceMap[label] !== undefined) performanceMap[label].completed++;
        }
      }
      if (t.created_at) {
        const createdAt = new Date(t.created_at);
        if (createdAt >= startDate && createdAt <= endDate) {
          const label = isWeekly ? dayNames[createdAt.getDay()] : isYearly ? monthNames[createdAt.getMonth()] : `${createdAt.getDate()} ${monthNames[createdAt.getMonth()]}`;
          if (performanceMap[label] !== undefined) performanceMap[label].created++;
        }
      }
      // Bug fix: count +1 per rejected task (not cumulative rejection_count); use submitted_at as event date
      if ((t.rejection_count || 0) > 0) {
        const rejectedAt = new Date(t.submitted_at || t.updated_at);
        if (rejectedAt >= startDate && rejectedAt <= endDate) {
          const label = isWeekly ? dayNames[rejectedAt.getDay()] : isYearly ? monthNames[rejectedAt.getMonth()] : `${rejectedAt.getDate()} ${monthNames[rejectedAt.getMonth()]}`;
          if (performanceMap[label] !== undefined) performanceMap[label].rejected += 1;
        }
      }

      // Per-member accumulation
      // Bug fix: em.submitted previously double-counted (once in COMPLETED block, once in submitted_at block)
      if (t.assigned_to) {
        if (!employeeTaskMap[t.assigned_to]) {
          employeeTaskMap[t.assigned_to] = { total: 0, completed: 0, firstPass: 0, rejected: 0, late: 0, onTime: 0, submitted: 0 };
        }
        const em = employeeTaskMap[t.assigned_to];
        em.total++;
        if (t.status === 'COMPLETED') {
          em.completed++;
          if ((t.rejection_count || 0) === 0) em.firstPass++;
        }
        if ((t.rejection_count || 0) > 0) em.rejected++;
        if (t.is_late) em.late++;
        // Single source of truth for submitted
        const memberWentThroughReview = !!(t.submitted_at || (t.verification_status && t.verification_status !== 'NONE'));
        if (memberWentThroughReview) {
          em.submitted++;
          if (t.submitted_at && (t.due_date || t.deadline)) {
            if (!isLate(t, t.submitted_at)) em.onTime++;
          }
        }
      }
    });

    const performance = bucketKeys.map(k => performanceMap[k]);
    const totalTasks = (tasks || []).length;
    const pendingTasks = todoCount + inProgressCount + reviewCount;
    const taskCompletionRate = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;
    const firstTimeApprovalRate = totalSubmitted > 0 ? Math.round((firstPassApprovals / totalSubmitted) * 100) : 0;
    const avgResolutionHours = resolvedCount > 0 ? Math.round(totalResolutionMs / resolvedCount / 1000 / 3600 * 10) / 10 : 0;

    // Team member performance matrix
    const empUserIds = Object.keys(employeeTaskMap);
    let teamMatrix = [];
    let productivity = [];
    if (empUserIds.length > 0) {
      const { data: empProfiles } = await supabaseAdmin.from('profiles').select('id, name, username, avatar_url').in('id', empUserIds);
      const memberRoleMap = {};
      (allMembers || []).forEach(m => { memberRoleMap[m.user_id] = m.role; });

      const mappedProfiles = (empProfiles || []).map(p => {
        const em = employeeTaskMap[p.id] || {};
        const firstPassRate = em.submitted > 0 ? Math.round((em.firstPass / em.submitted) * 100) : (em.completed > 0 ? 100 : 0);
        const rejectionRate = em.total > 0 ? Math.round((em.rejected / em.total) * 100) : 0;
        const onTimeRate = em.submitted > 0 ? Math.round((em.onTime / em.submitted) * 100) : 0;
        return {
          id: p.id,
          name: p.name || p.username || 'Unknown',
          avatar_url: p.avatar_url || null,
          role: memberRoleMap[p.id] || 'EMPLOYEE',
          assignedTasks: em.total || 0,
          completed: em.completed || 0,
          firstPassRate,
          rejectionRate,
          onTimeRate,
        };
      }).sort((a, b) => b.completed - a.completed);

      teamMatrix = mappedProfiles;

      // Bug fix: productivity was missing from response — frontend leaderboard needs this shape
      productivity = mappedProfiles.map(p => ({
        name: p.name,
        avatar_url: p.avatar_url,
        completed: p.completed,
        total: p.assignedTasks,
      }));
    }

    // Department health matrix
    const deptMap = {};
    (departments || []).map(d => { deptMap[d.id] = { id: d.id, name: d.name, manager_id: d.manager_id, total: 0, completed: 0, overdue: 0, effortTotal: 0 }; });

    // Build dept member map
    const memberDeptMap = {};
    (allMembers || []).forEach(m => { if (m.department_id) memberDeptMap[m.user_id] = m.department_id; });

    (tasks || []).forEach(t => {
      const deptId = memberDeptMap[t.assigned_to];
      if (deptId && deptMap[deptId]) {
        const d = deptMap[deptId];
        d.total++;
        d.effortTotal += (t.effort_points || 1);
        if (t.status === 'COMPLETED') d.completed++;
        const isOverdue = t.status !== 'COMPLETED' && isLate(t, now);
        if (isOverdue) d.overdue++;
      }
    });

    const deptHealth = Object.values(deptMap).map(d => ({
      ...d,
      completionRate: d.total > 0 ? Math.round((d.completed / d.total) * 100) : 0,
      overdueRate: d.total > 0 ? Math.round((d.overdue / d.total) * 100) : 0,
      isHighRisk: d.total > 0 && (d.overdue / d.total) > 0.2,
    })).filter(d => d.total > 0);

    // Project health matrix
    const projectTaskMap = {};
    (tasks || []).forEach(t => {
      if (!t.project_id) return;
      if (!projectTaskMap[t.project_id]) projectTaskMap[t.project_id] = { total: 0, completed: 0, overdue: 0, effortTotal: 0 };
      const pm = projectTaskMap[t.project_id];
      pm.total++;
      pm.effortTotal += (t.effort_points || 1);
      if (t.status === 'COMPLETED') pm.completed++;
      const isOverdue = t.status !== 'COMPLETED' && isLate(t, now);
      if (isOverdue) pm.overdue++;
    });

    const projectHealth = (projects || []).map(p => {
      const pm = projectTaskMap[p.id] || { total: 0, completed: 0, overdue: 0, effortTotal: 0 };
      return {
        id: p.id,
        name: p.name,
        total: pm.total,
        completed: pm.completed,
        effortTotal: pm.effortTotal,
        overdue: pm.overdue,
        completionRate: pm.total > 0 ? Math.round((pm.completed / pm.total) * 100) : 0,
        overdueRate: pm.total > 0 ? Math.round((pm.overdue / pm.total) * 100) : 0,
        isHighRisk: pm.total > 0 && (pm.overdue / pm.total) > 0.2,
      };
    }).filter(p => p.total > 0);

    res.status(200).json({
      success: true,
      role,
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
        firstTimeApprovalRate,
        avgResolutionHours,
        reviewSlaBreaches,
        activeTasks: todoCount + inProgressCount,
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
        teamMatrix,
        productivity,
        deptHealth,
        projectHealth,
      },
      // Employees get the names of projects they have tasks in, not the whole list.
      projects: (projects || []).filter((p) => role !== 'EMPLOYEE' || projectTaskMap[p.id]),
    });
  } catch (error) {
    console.error('Dashboard Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch dashboard metrics.' });
  }
};

/** Last week, and where things stand now. For the people who run the company; it covers everyone's work. */
exports.getWeeklySummary = async (req, res) => {
  if (!isManager(req)) return res.status(403).json({ success: false, message: 'Permission denied.' });
  try {
    res.status(200).json({ success: true, summary: await weeklySummary(req.company.id) });
  } catch (error) {
    console.error('Weekly Summary Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to load the weekly summary.' });
  }
};

/** One day: today, or `?day=` of the last 30. For the same people. */
exports.getDaySummary = async (req, res) => {
  if (!isManager(req)) return res.status(403).json({ success: false, message: 'Permission denied.' });
  try {
    const { today } = clock();
    const day = req.query.day || today;
    if (!isDay(day) || day > today || day < addDays(today, -LOOK_BACK_DAYS)) {
      return res.status(400).json({ success: false, message: `Choose one of the last ${LOOK_BACK_DAYS} days.` });
    }
    const [summary, customers] = await Promise.all([
      daySummary(req.company.id, new Date(), day).then(withPhotos),
      customersOn(req.company.id, day),
    ]);
    res.status(200).json({ success: true, summary: { ...summary, workFor: inLines(customers) } });
  } catch (error) {
    console.error('Day Summary Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to load the day.' });
  }
};
