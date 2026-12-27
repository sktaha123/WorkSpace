const { supabaseAdmin } = require('../config/supabase');
const { visibleIds, reaches, canFor, decidersFor } = require('../utils/permissions');
const { LEAVE_TYPES, normalizeEnum, upper } = require('../utils/enums');
const { pushNotification } = require('../utils/push');
const { tell } = require('../utils/notify');
const { areActiveMembers } = require('../utils/access');
const { isUuid, isDay } = require('../utils/input');
const { clock, addDays, startOf } = require('../utils/clock');
const { allRows } = require('../utils/rows');
const logger = require('../utils/logger');
const { countDays, loadRules, loadBalances, effectOf } = require('../utils/leave');

// --- ATTENDANCE ---

exports.clockIn = async (req, res) => {
  try {
    const { today } = clock();

    const { data: existing } = await supabaseAdmin
      .from('attendance')
      .select('*')
      .eq('company_id', req.company.id)
      .eq('user_id', req.user.id)
      .eq('date', today)
      .maybeSingle();

    if (existing?.status === 'PRESENT' || existing?.clock_in) {
      return res.status(200).json({ success: true, message: 'You are already marked present today', attendance: existing });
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

    res.status(200).json({ success: true, message: 'You are marked present', attendance });
  } catch (error) {
    console.error('Clock In Error:', error.message);
    res.status(500).json({ success: false, message: 'Clock in failed.' });
  }
};

exports.clockOut = async (req, res) => {
  try {
    const { today } = clock();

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

    res.status(200).json({ success: true, message: `Clocked out, ${durationMinutes} minutes logged`, attendance: updated });
  } catch (error) {
    console.error('Clock Out Error:', error.message);
    res.status(500).json({ success: false, message: 'Clock out failed.' });
  }
};

exports.getCompanyAttendance = async (req, res) => {
  try {
    const { date, dateFrom, dateTo, search } = req.query;

    if ([date, dateFrom, dateTo].some((day) => day && !isDay(day))) {
      return res.status(400).json({ success: false, message: 'Choose a day.' });
    }

    const base = () => {
      const query = supabaseAdmin
        .from('attendance')
        .select('*')
        .eq('company_id', req.company.id)
        .order('date', { ascending: false })
        .order('clock_in', { ascending: false })
        .order('id', { ascending: true });
      // B7: employees see only their own attendance; a department manager also their people's.
      const ids = visibleIds(req, 'ATTENDANCE_SEE', 'ATTENDANCE_MARK');
      return ids ? query.in('user_id', ids) : query;
    };

    let attendances;
    if (dateFrom && dateTo) {
      attendances = await allRows(() => base().gte('date', dateFrom).lte('date', dateTo));
    } else if (date) {
      attendances = await allRows(() => base().eq('date', date));
    } else {
      // Without a day: the newest records
      const { data, error } = await base().limit(200);
      if (error) throw error;
      attendances = data;
    }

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
    res.status(500).json({ success: false, message: 'Could not load attendance. Try again.' });
  }
};

// Who marks attendance for other people is the company's choice (ATTENDANCE_MARK; the Owner, unless they changed it).
// Never for themself or someone above, and only for today and the 7 days before it.
const CORRECTION_DAYS = 7;
const TOO_OLD = `Attendance can only be changed for the last ${CORRECTION_DAYS} days.`;
const NOT_YOURS = 'You cannot change the attendance of this person.';
const tooOld = (date) => date < addDays(clock().today, -CORRECTION_DAYS);

/**
 * Adds a day someone forgot to mark. The record has no clock_in, which is what tells it apart from a day
 * the person marked themself. An existing record is never changed.
 */
exports.addMissedDay = async (req, res) => {
  try {
    const { userId, date } = req.body;
    if (!isUuid(userId)) return res.status(400).json({ success: false, message: 'Choose a person.' });
    if (!isDay(date)) return res.status(400).json({ success: false, message: 'Choose a day.' });
    if (date > clock().today) {
      return res.status(400).json({ success: false, message: 'That day has not happened yet.' });
    }
    if (!canFor(req, 'ATTENDANCE_MARK', userId)) return res.status(403).json({ success: false, message: NOT_YOURS });
    if (tooOld(date)) return res.status(403).json({ success: false, message: TOO_OLD });
    if (!(await areActiveMembers(req.company.id, [userId]))) {
      return res.status(400).json({ success: false, message: 'That person is not an active member.' });
    }

    const { data: attendance, error } = await supabaseAdmin
      .from('attendance')
      .insert({ company_id: req.company.id, user_id: userId, date, clock_in: null, clock_out: null, status: 'PRESENT', auto_closed: false })
      .select()
      .single();
    // One record per person and day (unique in the database).
    if (error?.code === '23505') {
      return res.status(409).json({ success: false, message: 'Already marked present that day.' });
    }
    if (error) throw error;

    if (userId !== req.user.id) {
      const { data: notification } = await supabaseAdmin
        .from('notifications')
        .insert({
          user_id: userId,
          company_id: req.company.id,
          title: 'Attendance corrected',
          message: `${req.user.name || 'A manager'} marked you present on ${shortDay(date)}.`,
          actor_id: req.user.id,
          type: 'ATTENDANCE_CORRECTED',
          link: '/attendance',
          is_read: false,
        })
        .select()
        .single();
      if (notification) req.io?.to(`user_${userId}`).emit('notification', notification);
    }

    res.status(201).json({ success: true, message: 'Marked present.', attendance });
  } catch (error) {
    console.error('Add Missed Day Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not mark that day.' });
  }
};

/** Takes back a day added by hand. A day the person marked themself cannot be removed. */
exports.removeMissedDay = async (req, res) => {
  try {
    const { attendanceId } = req.params;
    const { data: record, error: readError } = isUuid(attendanceId)
      ? await supabaseAdmin
        .from('attendance')
        .select('id, user_id, date, clock_in')
        .eq('id', attendanceId)
        .eq('company_id', req.company.id)
        .maybeSingle()
      : { data: null };
    if (readError) throw readError;
    if (!record) {
      return res.status(404).json({ success: false, message: 'Attendance record not found.' });
    }
    if (!canFor(req, 'ATTENDANCE_MARK', record.user_id)) return res.status(403).json({ success: false, message: NOT_YOURS });
    if (tooOld(record.date)) return res.status(403).json({ success: false, message: TOO_OLD });
    if (record.clock_in) {
      return res.status(409).json({ success: false, message: 'They marked this day themselves, so it cannot be removed.' });
    }

    const { error } = await supabaseAdmin
      .from('attendance')
      .delete()
      .eq('id', record.id)
      .eq('company_id', req.company.id);
    if (error) throw error;

    res.status(200).json({ success: true, message: 'Removed.' });
  } catch (error) {
    console.error('Remove Missed Day Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not remove that day.' });
  }
};

// Scheduled job function to auto-close open attendance logs for previous days
exports.autoClosePreviousDayAttendance = async () => {
  try {
    const { today } = clock();

    // Find all attendance records where clock_out is NULL and date < today.
    // A day added by hand has no clock_in: its hours are unknown, so none are made up for it.
    const { data: openLogs, error } = await supabaseAdmin
      .from('attendance')
      .select('*')
      .is('clock_out', null)
      .not('clock_in', 'is', null)
      .lt('date', today);

    if (error) throw error;
    if (!openLogs || openLogs.length === 0) return 0;

    let closedCount = 0;
    for (const log of openLogs) {
      const endOfDay = new Date(startOf(addDays(log.date, 1)).getTime() - 1);
      const clockInTime = new Date(log.clock_in);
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

    logger.info('attendance_closed', { count: closedCount });
    return closedCount;
  } catch (err) {
    console.error('Auto Close Attendance Error:', err.message);
  }
};

// --- LEAVES ---

const LONGEST_LEAVE = 366;
const MAX_REASON = 1000;

/** What is wrong with the days of a leave, or null. */
const leaveDaysError = (startDate, endDate) => {
  if (!isDay(startDate) || !isDay(endDate)) return 'Choose the first and the last day.';
  if (endDate < startDate) return 'The last day cannot be before the first day.';
  if (countDays(startDate, endDate) > LONGEST_LEAVE) return 'One request can be a year at most.';
  return null;
};
exports.leaveDaysError = leaveDaysError;

const shortDay = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

exports.applyLeave = async (req, res) => {
  try {
    const { leaveType, startDate, endDate, reason } = req.body;

    const type = normalizeEnum(leaveType, LEAVE_TYPES, upper);
    if (!type) {
      return res.status(400).json({ success: false, message: `Leave type must be one of: ${LEAVE_TYPES.join(', ')}.` });
    }
    const wrong = leaveDaysError(startDate, endDate)
      || (typeof reason === 'string' && reason.trim() ? null : 'Say why you need the time off.')
      || (reason.trim().length > MAX_REASON ? `The reason can have up to ${MAX_REASON} letters.` : null);
    if (wrong) return res.status(400).json({ success: false, message: wrong });

    const { data: leave, error } = await supabaseAdmin
      .from('leaves')
      .insert({
        company_id: req.company.id,
        user_id: req.user.id,
        leave_type: type,
        start_date: startDate,
        end_date: endDate,
        reason: reason.trim(),
        status: 'PENDING',
      })
      .select()
      .single();

    if (error) throw error;

    // Everyone who may decide hears of it. The request is saved, so a failure here must not look like one.
    const [recipients, { data: applicant }] = await Promise.all([
      decidersFor(req.company, 'LEAVE_DECIDE', req.user.id).catch((e) => { console.error('Tell leave deciders:', e.message); return []; }),
      supabaseAdmin
        .from('profiles')
        .select('name')
        .eq('id', req.user.id)
        .single(),
    ]);

    const days = startDate === endDate ? `on ${shortDay(startDate)}` : `from ${shortDay(startDate)} to ${shortDay(endDate)}`;
    await tell(req.io, recipients, {
      company_id: req.company.id,
      title: 'New leave request',
      message: `${applicant?.name || 'A team member'} asks for ${type.toLowerCase()} leave ${days}.`,
      type: 'LEAVE_REQUEST',
      link: '/leaves',
    }, { actor_id: req.user.id });

    res.status(201).json({ success: true, message: 'Leave request sent', leave });
  } catch (error) {
    console.error('Apply Leave Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not submit leave. Try again.' });
  }
};

exports.getLeaves = async (req, res) => {
  try {
    const leaves = await allRows(() => {
      const query = supabaseAdmin
        .from('leaves')
        .select('*')
        .eq('company_id', req.company.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true });
      const ids = visibleIds(req, 'ATTENDANCE_SEE', 'LEAVE_DECIDE');
      return ids ? query.in('user_id', ids) : query;
    });

    // Who decides on a request sees what it leaves the person with.
    const { rules, holidays } = await loadRules(req.company.id);
    const waiting = rules ? (leaves || []).filter((l) => l.status === 'PENDING') : [];
    const days = waiting.flatMap((l) => [l.start_date, l.end_date]).sort();
    const { balanceOf } = waiting.length
      ? await loadBalances(req.company.id, rules, [...new Set(waiting.map((l) => l.user_id))], days[0], days.at(-1))
      : {};

    const userIds = [...new Set(leaves.map(l => l.user_id))];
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
      can_decide: l.status === 'PENDING' && canFor(req, 'LEAVE_DECIDE', l.user_id),
      days: countDays(l.start_date, l.end_date, rules, holidays),
      balance: waiting.includes(l) ? effectOf(l, rules, balanceOf) : null,
      profiles: profilesMap[l.user_id] || { id: l.user_id, name: 'User', username: 'user' }
    })) || [];

    res.status(200).json({ success: true, leaves: result });
  } catch (error) {
    console.error('Get Leaves Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load leaves. Try again.' });
  }
};

/** The person who asked can take the request back while nobody has decided on it. */
exports.cancelLeave = async (req, res) => {
  try {
    const { leaveId } = req.params;
    if (!isUuid(leaveId)) return res.status(404).json({ success: false, message: 'Leave not found.' });

    // The status is part of the delete, so a request approved a moment ago is not removed.
    const { data: cancelled, error } = await supabaseAdmin
      .from('leaves')
      .delete()
      .eq('id', leaveId)
      .eq('company_id', req.company.id)
      .eq('user_id', req.user.id)
      .eq('status', 'PENDING')
      .select('id');
    if (error) throw error;

    if (cancelled.length === 0) {
      const { data: existing } = await supabaseAdmin
        .from('leaves')
        .select('id')
        .eq('id', leaveId)
        .eq('company_id', req.company.id)
        .eq('user_id', req.user.id)
        .maybeSingle();
      return existing
        ? res.status(409).json({ success: false, message: 'This leave has already been reviewed.' })
        : res.status(404).json({ success: false, message: 'Leave not found.' });
    }

    res.status(200).json({ success: true, message: 'Leave request cancelled.' });
  } catch (error) {
    console.error('Cancel Leave Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not cancel the request.' });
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
    if (!existing || (existing.user_id !== req.user.id && !reaches(req, 'LEAVE_DECIDE', existing.user_id))) {
      return res.status(404).json({ success: false, message: 'Leave not found.' });
    }
    // B5: nobody approves their own leave, except an Owner, and nobody that of someone on their step or above.
    if (!canFor(req, 'LEAVE_DECIDE', existing.user_id)) {
      return res.status(403).json({ success: false, message: existing.user_id === req.user.id ? 'You cannot review your own leave.' : 'Someone above this person decides their leave.' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(409).json({ success: false, message: 'This leave has already been reviewed.' });
    }

    const { data: leave, error } = await supabaseAdmin
      .from('leaves')
      .update({
        status,
        reviewed_by: req.user.id,
        reviewer_comment: typeof reviewerComment === 'string' ? reviewerComment.trim().slice(0, MAX_REASON) || null : null,
      })
      .eq('id', leaveId)
      .eq('company_id', req.company.id)
      .eq('status', 'PENDING')
      .select()
      .maybeSingle();

    if (error) throw error;
    // Cancelled or decided by someone else since it was read above.
    if (!leave) return res.status(409).json({ success: false, message: 'This request was just cancelled or reviewed.' });

    // Send notification to leave applicant
    const { data: notification } = await supabaseAdmin
      .from('notifications')
      .insert({
        user_id: leave.user_id,
        company_id: req.company.id,
        title: status === 'APPROVED' ? 'Leave approved' : 'Leave not approved',
        actor_id: req.user.id,
        message: `${req.user.name || 'A manager'} ${status === 'APPROVED' ? 'approved' : 'did not approve'} your leave ${leave.start_date === leave.end_date ? `on ${shortDay(leave.start_date)}` : `from ${shortDay(leave.start_date)} to ${shortDay(leave.end_date)}`}${leave.reviewer_comment ? `: ${leave.reviewer_comment}` : '.'}`,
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
    console.error('Review Leave Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not save your answer. Try again.' });
  }
};
