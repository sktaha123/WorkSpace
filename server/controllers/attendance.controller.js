const { supabaseAdmin } = require('../config/supabase');
const { actorRole, isManager, canReviewOwn } = require('../utils/roles');
const { manages, departmentManagerOf } = require('../utils/departments');
const { LEAVE_TYPES, normalizeEnum, upper } = require('../utils/enums');
const { pushNotification } = require('../utils/push');

// --- ATTENDANCE ---

exports.clockIn = async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];

    const { data: existing } = await supabaseAdmin
      .from('attendance')
      .select('*')
      .eq('company_id', req.company.id)
      .eq('user_id', req.user.id)
      .eq('date', today)
      .maybeSingle();

    if (existing?.status === 'PRESENT' || existing?.clock_in) {
      return res.status(200).json({ success: true, message: 'Already marked as present today!', attendance: existing });
    }

    const clockInTime = new Date().toISOString();

    const upsertData = {
      company_id: req.company.id,
      user_id: req.user.id,
      date: today,
      clock_in: clockInTime,
      clock_out: null,
      status: 'PRESENT',
      auto_closed: false,
    };

    const { data: attendance, error } = await supabaseAdmin
      .from('attendance')
      .upsert(upsertData, { onConflict: 'company_id,user_id,date' })
      .select()
      .single();

    if (error) throw error;

    req.io?.to(`company_${req.company.id}`).emit('attendance_updated', { userId: req.user.id, action: 'CLOCK_IN', attendance });

    res.status(200).json({ success: true, message: 'Clocked in successfully!', attendance });
  } catch (error) {
    console.error('Clock In Error:', error.message);
    res.status(500).json({ success: false, message: 'Clock in failed.' });
  }
};

exports.clockOut = async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];

    const { data: attendance } = await supabaseAdmin
      .from('attendance')
      .select('*')
      .eq('company_id', req.company.id)
      .eq('user_id', req.user.id)
      .eq('date', today)
      .maybeSingle();

    if (!attendance?.clock_in) {
      return res.status(400).json({ success: false, message: 'You must clock in first.' });
    }

    if (attendance.clock_out) {
      return res.status(400).json({ success: false, message: 'You have already clocked out for today.' });
    }

    const clockOut = new Date();
    const durationMinutes = Math.max(1, Math.round(
      (clockOut.getTime() - new Date(attendance.clock_in).getTime()) / 60000
    ));

    const { data: updated, error } = await supabaseAdmin
      .from('attendance')
      .update({
        clock_out: clockOut.toISOString(),
        duration_minutes: durationMinutes,
        auto_closed: false,
      })
      .eq('id', attendance.id)
      .select()
      .single();

    if (error) throw error;

    req.io?.to(`company_${req.company.id}`).emit('attendance_updated', { userId: req.user.id, action: 'CLOCK_OUT', attendance: updated });

    res.status(200).json({ success: true, message: `Clocked out! ${durationMinutes} mins logged.`, attendance: updated });
  } catch (error) {
    console.error('Clock Out Error:', error.message);
    res.status(500).json({ success: false, message: 'Clock out failed.' });
  }
};

exports.getCompanyAttendance = async (req, res) => {
  try {
    const { date, dateFrom, dateTo, search } = req.query;
    const today = new Date().toISOString().split('T')[0];

    let query = supabaseAdmin
      .from('attendance')
      .select('*')
      .eq('company_id', req.company.id)
      .order('date', { ascending: false })
      .order('clock_in', { ascending: false });

    // B7: employees see only their own attendance; a department manager also their people's.
    if (actorRole(req) === 'EMPLOYEE') query = query.in('user_id', [req.user.id, ...(req.team?.userIds || [])]);

    if (dateFrom && dateTo) {
      query = query.gte('date', dateFrom).lte('date', dateTo);
    } else if (date) {
      query = query.eq('date', date);
    } else {
      // Default to recent attendance logs (last 200 records)
      query = query.limit(200);
    }

    const { data: attendances, error } = await query;
    if (error) throw error;

    const userIds = Array.from(new Set((attendances?.map(a => a.user_id) || []).filter(Boolean)));
    let profilesMap = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url')
        .in('id', userIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    let result = attendances?.map(a => ({
      ...a,
      profiles: profilesMap[a.user_id] || { id: a.user_id, name: 'Employee', username: 'user' }
    })) || [];

    // Filter by employee name if search query provided
    if (search?.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter(a =>
        a.profiles?.name?.toLowerCase().includes(q) ||
        a.profiles?.username?.toLowerCase().includes(q)
      );
    }

    res.status(200).json({ success: true, attendances: result });
  } catch (error) {
    console.error('Get Company Attendance Error:', error.message);
    res.status(500).json({ success: false, message: 'Error fetching attendance.' });
  }
};

// Scheduled job function to auto-close open attendance logs for previous days
exports.autoClosePreviousDayAttendance = async () => {
  try {
    const today = new Date().toISOString().split('T')[0];

    // Find all attendance records where clock_out is NULL and date < today
    const { data: openLogs, error } = await supabaseAdmin
      .from('attendance')
      .select('*')
      .is('clock_out', null)
      .lt('date', today);

    if (error) throw error;
    if (!openLogs || openLogs.length === 0) return 0;

    let closedCount = 0;
    for (const log of openLogs) {
      const endOfDay = new Date(`${log.date}T23:59:59.999Z`);
      const clockInTime = new Date(log.clock_in || `${log.date}T09:00:00.000Z`);
      const durationMinutes = Math.max(1, Math.round((endOfDay.getTime() - clockInTime.getTime()) / 60000));

      await supabaseAdmin
        .from('attendance')
        .update({
          clock_out: endOfDay.toISOString(),
          duration_minutes: durationMinutes,
          auto_closed: true,
        })
        .eq('id', log.id)
        .is('clock_out', null);

      closedCount++;
    }

    console.log(`⏱️ Auto-closed ${closedCount} open attendance records from past days.`);
    return closedCount;
  } catch (err) {
    console.error('Auto Close Attendance Error:', err.message);
  }
};

// --- LEAVES ---

exports.applyLeave = async (req, res) => {
  try {
    const { leaveType, startDate, endDate, reason } = req.body;

    const type = normalizeEnum(leaveType, LEAVE_TYPES, upper);
    if (!type) {
      return res.status(400).json({ success: false, message: `Leave type must be one of: ${LEAVE_TYPES.join(', ')}.` });
    }

    const { data: leave, error } = await supabaseAdmin
      .from('leaves')
      .insert({
        company_id: req.company.id,
        user_id: req.user.id,
        leave_type: type,
        start_date: startDate,
        end_date: endDate,
        reason,
        status: 'PENDING',
      })
      .select()
      .single();

    if (error) throw error;

    // Notify company managers and the applicant's department manager
    const [{ data: admins }, { data: applicant }] = await Promise.all([
      supabaseAdmin
        .from('company_members')
        .select('user_id')
        .eq('company_id', req.company.id)
        .eq('status', 'ACTIVE')
        .in('role', ['OWNER', 'ADMIN', 'MANAGER']),
      supabaseAdmin
        .from('profiles')
        .select('name')
        .eq('id', req.user.id)
        .single(),
    ]);

    const lead = await departmentManagerOf(req.company.id, req.user.id);
    const recipients = [...new Set([...(admins || []).map(a => a.user_id), ...(lead ? [lead] : [])])];

    if (recipients.length) {
      const notifications = recipients.map(userId => ({
        user_id: userId,
        company_id: req.company.id,
        title: 'New Leave Request',
        message: `${applicant?.name || 'An employee'} applied for ${leaveType} leave (${startDate} → ${endDate}).`,
        type: 'LEAVE_REQUEST',
        link: '/leaves',
        is_read: false,
      }));
      const { data: inserted } = await supabaseAdmin
        .from('notifications')
        .insert(notifications)
        .select();
      inserted?.forEach(n => req.io?.to(`user_${n.user_id}`).emit('notification', n));
    }

    res.status(201).json({ success: true, message: 'Leave application submitted!', leave });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to submit leave.' });
  }
};

exports.getLeaves = async (req, res) => {
  try {
    let query = supabaseAdmin
      .from('leaves')
      .select('*')
      .eq('company_id', req.company.id)
      .order('created_at', { ascending: false });

    if (actorRole(req) === 'EMPLOYEE') {
      query = query.in('user_id', [req.user.id, ...(req.team?.userIds || [])]);
    }

    const { data: leaves, error } = await query;
    if (error) throw error;

    const userIds = leaves?.map(l => l.user_id) || [];
    let profilesMap = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url')
        .in('id', userIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const result = leaves?.map(l => ({
      ...l,
      profiles: profilesMap[l.user_id] || { id: l.user_id, name: 'User', username: 'user' }
    })) || [];

    res.status(200).json({ success: true, leaves: result });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch leaves.' });
  }
};

exports.reviewLeave = async (req, res) => {
  try {
    const { leaveId } = req.params;
    const { status, reviewerComment } = req.body;

    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }

    const { data: existing } = await supabaseAdmin
      .from('leaves')
      .select('user_id, status')
      .eq('id', leaveId)
      .eq('company_id', req.company.id)
      .maybeSingle();
    if (!existing || (!isManager(req) && existing.user_id !== req.user.id && !manages(req, existing.user_id))) {
      return res.status(404).json({ success: false, message: 'Leave not found.' });
    }
    // B5: nobody approves their own leave, except an Owner.
    if (existing.user_id === req.user.id && !canReviewOwn(req)) {
      return res.status(403).json({ success: false, message: 'You cannot review your own leave.' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(409).json({ success: false, message: 'This leave has already been reviewed.' });
    }

    const { data: leave, error } = await supabaseAdmin
      .from('leaves')
      .update({
        status,
        reviewed_by: req.user.id,
        reviewer_comment: reviewerComment || null,
      })
      .eq('id', leaveId)
      .eq('company_id', req.company.id)
      .select()
      .single();

    if (error) throw error;

    // Send notification to leave applicant
    const { data: notification } = await supabaseAdmin
      .from('notifications')
      .insert({
        user_id: leave.user_id,
        company_id: req.company.id,
        title: `Leave ${status}`,
        message: `Your leave request from ${leave.start_date} to ${leave.end_date} was ${status.toLowerCase()}.`,
        type: status === 'APPROVED' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
        link: '/leaves',
        is_read: false,
      })
      .select()
      .single();

    req.io?.to(`user_${leave.user_id}`).emit('notification', notification);
    if (leave.user_id !== req.user.id) pushNotification(notification);

    res.status(200).json({ success: true, message: `Leave ${status.toLowerCase()}.`, leave });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error reviewing leave.' });
  }
};
