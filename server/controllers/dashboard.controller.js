const { supabaseAdmin } = require('../config/supabase');
const { can } = require('../utils/permissions');
const { hasFeature } = require('../config/levels');
const { isLate } = require('../utils/due');
const { goalViewer } = require('../utils/goal-view');
const { weeklySummary } = require('../utils/weekly-summary');
const { daySummary, goalsToday, withPhotos, LOOK_BACK_DAYS } = require('../utils/day-summary');
const { customersOn, inLines } = require('../utils/site-diary');
const { clock, addDays, mondayOf } = require('../utils/clock');
const { isDay, isUuid } = require('../utils/input');
const { allRows } = require('../utils/rows');

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const REVIEW_MS = 48 * 60 * 60 * 1000; // work that waits longer than this for an answer is shown as waiting too long
const LONGEST_RANGE = 366; // days

/** The first and last day of a period, in the company's calendar. */
const RANGES = {
  today: (today) => [today, today],
  this_week: (today) => [mondayOf(today), addDays(mondayOf(today), 6)],
  last_week: (today) => [addDays(mondayOf(today), -7), addDays(mondayOf(today), -1)],
  this_month: (today) => [`${today.slice(0, 7)}-01`, lastOfMonth(today)],
  last_month: (today) => { const end = addDays(`${today.slice(0, 7)}-01`, -1); return [`${end.slice(0, 7)}-01`, end]; },
  ytd: (today) => [`${today.slice(0, 4)}-01-01`, lastOfMonth(today)],
  last_year: (today) => { const year = Number(today.slice(0, 4)) - 1; return [`${year}-01-01`, `${year}-12-31`]; },
};
const lastOfMonth = (day) => {
  const [year, month] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
};

/** What the chart calls the point a day belongs to: a weekday, a month, or the day itself. */
const labeller = (range) => (day) => {
  if (['this_week', 'last_week'].includes(range)) return DAY_NAMES[new Date(`${day}T00:00:00Z`).getUTCDay()];
  const month = MONTH_NAMES[Number(day.slice(5, 7)) - 1];
  return ['ytd', 'last_year'].includes(range) ? month : `${Number(day.slice(8, 10))} ${month}`;
};

exports.getDashboardStats = async (req, res) => {
  try {
    const companyId = req.company.id;
    const userId = req.user.id;
    // Whoever does not see reports gets their own numbers, as an employee does.
    const role = can(req, 'REPORTS_SEE') ? req.membership.role : 'EMPLOYEE';

    const { fromDate, toDate, projectId } = req.query;
    const custom = Boolean(fromDate && toDate);
    const range = custom ? 'custom' : Object.hasOwn(RANGES, req.query.range) ? req.query.range : 'this_month';
    if (custom && (!isDay(fromDate) || !isDay(toDate) || toDate < fromDate || toDate > addDays(fromDate, LONGEST_RANGE))) {
      return res.status(400).json({ success: false, message: 'Choose a first and a last day, at most a year apart.' });
    }
    const oneProject = projectId && projectId !== 'all';
    if (oneProject && !isUuid(projectId)) return res.status(400).json({ success: false, message: 'Project not found.' });

    const now = new Date();
    const { today } = clock(now);
    const [firstDay, lastDay] = custom ? [fromDate, toDate] : RANGES[range](today);
    const labelOf = labeller(range);
    const performanceMap = {};
    for (let day = firstDay; day <= lastDay; day = addDays(day, 1)) {
      performanceMap[labelOf(day)] ||= { day, label: labelOf(day), completed: 0, created: 0, rejected: 0 };
    }
    /** Adds one to the point of the chart that a moment falls on. */
    const mark = (moment, what) => {
      if (!moment) return;
      const day = clock(new Date(moment)).today;
      if (day >= firstDay && day <= lastDay) performanceMap[labelOf(day)][what] += 1;
    };

    const tasksQuery = () => {
      const query = supabaseAdmin
        .from('tasks')
        .select('id, status, created_at, updated_at, submitted_at, reviewed_at, deadline, due_date, assigned_to, project_id, rejection_count, effort_points, is_late, verification_status')
        .eq('company_id', companyId)
        .order('id', { ascending: true });
      if (oneProject) query.eq('project_id', projectId);
      if (role === 'EMPLOYEE') query.eq('assigned_to', userId);
      return query;
    };
    const count = (table) => supabaseAdmin.from(table).select('id', { count: 'exact', head: true }).eq('company_id', companyId);

    const [tasks, ...answers] = await Promise.all([
      allRows(tasksQuery),
      count('attendance').eq('date', today).eq('status', 'PRESENT'),
      count('tasks').eq('assigned_to', userId).neq('status', 'COMPLETED'),
      count('tasks').eq('assigned_to', userId).eq('status', 'COMPLETED'),
      supabaseAdmin.from('projects').select('id, name, status').eq('company_id', companyId).order('name'),
      supabaseAdmin.from('company_members').select('user_id, role, department_id').eq('company_id', companyId).eq('status', 'ACTIVE'),
      supabaseAdmin.from('departments').select('id, name, manager_id').eq('company_id', companyId),
    ]);
    // Zeros in place of numbers that could not be read would look like the truth.
    const failed = answers.find((answer) => answer.error);
    if (failed) throw failed.error;
    const [{ count: todayAttendanceCount }, { count: myAssignedTasks }, { count: myCompletedTasks },
      { data: projects }, { data: allMembers }, { data: departments }] = answers;

    let todoCount = 0, inProgressCount = 0, reviewCount = 0, completedCount = 0, overdueCount = 0;
    let reviewSlaBreaches = 0;
    let totalSubmitted = 0;
    let firstPassApprovals = 0;
    let totalResolutionMs = 0;
    let resolvedCount = 0;

    const employeeTaskMap = {}; // userId => { total, completed, firstPass, rejected, late, onTime }

    tasks.forEach(t => {
      const isOverdue = t.status !== 'COMPLETED' && isLate(t, now);
      if (isOverdue) overdueCount++;
      if (t.status === 'TODO') todoCount++;
      else if (t.status === 'IN_PROGRESS') inProgressCount++;
      else if (t.status === 'REVIEW') {
        reviewCount++;
        // SLA breach: in review for more than 48h
        const reviewEnteredAt = new Date(t.submitted_at || t.updated_at);
        if ((now - reviewEnteredAt) > REVIEW_MS) reviewSlaBreaches++;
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

      // The chart. A task counts as sent back once, however often that happened.
      if (t.status === 'COMPLETED') mark(t.reviewed_at || t.updated_at, 'completed');
      mark(t.created_at, 'created');
      if ((t.rejection_count || 0) > 0) mark(t.submitted_at || t.updated_at, 'rejected');

      // Per-member accumulation
      // Bug fix: em.submitted previously double-counted (once in COMPLETED block, once in submitted_at block)
      if (t.assigned_to) {
        if (!employeeTaskMap[t.assigned_to]) {
          employeeTaskMap[t.assigned_to] = { total: 0, completed: 0, firstPass: 0, rejected: 0, late: 0, onTime: 0, submitted: 0, dated: 0, overdue: 0 };
        }
        const em = employeeTaskMap[t.assigned_to];
        em.total++;
        if (t.status === 'COMPLETED') {
          em.completed++;
        }
        if ((t.rejection_count || 0) > 0) em.rejected++;
        if (t.is_late) em.late++;
        if (isOverdue) em.overdue++;
        // Single source of truth for submitted
        const memberWentThroughReview = !!(t.submitted_at || (t.verification_status && t.verification_status !== 'NONE'));
        if (memberWentThroughReview) {
          em.submitted++;
          if (t.status === 'COMPLETED' && (t.rejection_count || 0) === 0) em.firstPass++;
          // Only work with a due date can be on time or late.
          if (t.submitted_at && (t.due_date || t.deadline)) {
            em.dated++;
            if (!isLate(t, t.submitted_at)) em.onTime++;
          }
        }
      }
    });

    const performance = Object.values(performanceMap);
    const totalTasks = tasks.length;
    const pendingTasks = todoCount + inProgressCount + reviewCount;
    const taskCompletionRate = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;
    const firstTimeApprovalRate = totalSubmitted > 0 ? Math.round((firstPassApprovals / totalSubmitted) * 100) : 0;
    const avgResolutionHours = resolvedCount > 0 ? Math.round(totalResolutionMs / resolvedCount / 1000 / 3600 * 10) / 10 : 0;

    // Team member performance matrix
    const empUserIds = Object.keys(employeeTaskMap);
    let teamMatrix = [];
    let productivity = [];
    if (empUserIds.length > 0) {
      const { data: empProfiles, error: profilesError } = await supabaseAdmin.from('profiles').select('id, name, username, avatar_url').in('id', empUserIds);
      if (profilesError) throw profilesError;
      const memberRoleMap = {};
      allMembers.forEach(m => { memberRoleMap[m.user_id] = m.role; });

      const mappedProfiles = (empProfiles || []).map(p => {
        const em = employeeTaskMap[p.id] || {};
        const firstPassRate = em.submitted > 0 ? Math.round((em.firstPass / em.submitted) * 100) : (em.completed > 0 ? 100 : 0);
        const rejectionRate = em.total > 0 ? Math.round((em.rejected / em.total) * 100) : 0;
        const onTimeRate = em.dated > 0 ? Math.round((em.onTime / em.dated) * 100) : null;
        return {
          id: p.id,
          name: p.name || p.username || 'Unknown',
          avatar_url: p.avatar_url || null,
          role: memberRoleMap[p.id] || 'EMPLOYEE',
          assignedTasks: em.total || 0,
          completed: em.completed || 0,
          overdue: em.overdue || 0,
          checked: em.submitted || 0,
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
    departments.forEach(d => { deptMap[d.id] = { id: d.id, name: d.name, manager_id: d.manager_id, total: 0, completed: 0, overdue: 0, effortTotal: 0 }; });

    // Build dept member map
    const memberDeptMap = {};
    allMembers.forEach(m => { if (m.department_id) memberDeptMap[m.user_id] = m.department_id; });

    tasks.forEach(t => {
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
    tasks.forEach(t => {
      if (!t.project_id) return;
      if (!projectTaskMap[t.project_id]) projectTaskMap[t.project_id] = { total: 0, completed: 0, overdue: 0, effortTotal: 0 };
      const pm = projectTaskMap[t.project_id];
      pm.total++;
      pm.effortTotal += (t.effort_points || 1);
      if (t.status === 'COMPLETED') pm.completed++;
      const isOverdue = t.status !== 'COMPLETED' && isLate(t, now);
      if (isOverdue) pm.overdue++;
    });

    const projectHealth = projects.map(p => {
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
        totalEmployees: allMembers.length || 1,
        totalProjects: projects.length,
        completedProjects: projects.filter((p) => p.status === 'COMPLETED').length,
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
      projects: projects.filter((p) => role !== 'EMPLOYEE' || projectTaskMap[p.id]).map(({ id, name }) => ({ id, name })),
    });
  } catch (error) {
    console.error('Dashboard Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load dashboard metrics. Try again.' });
  }
};

/** Last week, and where things stand now. For the people who run the company; it covers everyone's work. */
exports.getWeeklySummary = async (req, res) => {
  if (!can(req, 'REPORTS_SEE')) return res.status(403).json({ success: false, message: 'Permission denied.' });
  try {
    res.status(200).json({ success: true, summary: await weeklySummary(req.company.id, new Date(), (goals) => goalViewer(req, goals)) });
  } catch (error) {
    console.error('Weekly Summary Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load the weekly summary. Try again.' });
  }
};

/** One day: today, or `?day=` of the last 30. For the same people. */
exports.getDaySummary = async (req, res) => {
  if (!can(req, 'REPORTS_SEE')) return res.status(403).json({ success: false, message: 'Permission denied.' });
  try {
    const { today } = clock();
    const day = req.query.day || today;
    if (!isDay(day) || day > today || day < addDays(today, -LOOK_BACK_DAYS)) {
      return res.status(400).json({ success: false, message: `Choose one of the last ${LOOK_BACK_DAYS} days.` });
    }
    const [summary, customers, goals] = await Promise.all([
      daySummary(req.company.id, new Date(), day).then(withPhotos),
      customersOn(req.company.id, day),
      day === clock().today && hasFeature(req.company, 'GOALS') ? goalsToday(req.company.id, new Date(), (goals) => goalViewer(req, goals)) : [],
    ]);
    res.status(200).json({ success: true, summary: { ...summary, goals, workFor: inLines(customers) } });
  } catch (error) {
    console.error('Day Summary Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load the day. Try again.' });
  }
};
