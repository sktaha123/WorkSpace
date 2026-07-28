const { supabaseAdmin } = require('../config/supabase');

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
      .single();

    if (existing?.clock_in) {
      return res.status(400).json({ success: false, message: 'Already clocked in today!' });
    }

    const upsertData = {
      company_id: req.company.id,
      user_id: req.user.id,
      date: today,
      clock_in: new Date().toISOString(),
      status: 'PRESENT',
    };

    const { data: attendance, error } = await supabaseAdmin
      .from('attendance')
      .upsert(upsertData, { onConflict: 'company_id,user_id,date' })
      .select()
      .single();

    if (error) throw error;
    res.status(200).json({ success: true, message: 'Clocked in!', attendance });
  } catch (error) {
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
      .single();

    if (!attendance?.clock_in) {
      return res.status(400).json({ success: false, message: 'You must clock in first.' });
    }

    const clockOut = new Date();
    const durationMinutes = Math.round(
      (clockOut.getTime() - new Date(attendance.clock_in).getTime()) / 60000
    );

    const { data: updated, error } = await supabaseAdmin
      .from('attendance')
      .update({ clock_out: clockOut.toISOString(), duration_minutes: durationMinutes })
      .eq('id', attendance.id)
      .select()
      .single();

    if (error) throw error;
    res.status(200).json({ success: true, message: `Clocked out! ${durationMinutes} mins logged.`, attendance: updated });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Clock out failed.' });
  }
};

exports.getCompanyAttendance = async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const { date = today } = req.query;

    const { data: attendances, error } = await supabaseAdmin
      .from('attendance')
      .select('*')
      .eq('company_id', req.company.id)
      .eq('date', date);

    if (error) throw error;

    const userIds = attendances?.map(a => a.user_id) || [];
    let profilesMap = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url')
        .in('id', userIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const result = attendances?.map(a => ({
      ...a,
      profiles: profilesMap[a.user_id] || { id: a.user_id, name: 'User', username: 'user' }
    })) || [];

    res.status(200).json({ success: true, attendances: result });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching attendance.' });
  }
};

// --- LEAVES ---

exports.applyLeave = async (req, res) => {
  try {
    const { leaveType, startDate, endDate, reason } = req.body;

    const { data: leave, error } = await supabaseAdmin
      .from('leaves')
      .insert({
        company_id: req.company.id,
        user_id: req.user.id,
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        reason,
        status: 'PENDING',
      })
      .select()
      .single();

    if (error) throw error;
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

    if (req.membership.role === 'EMPLOYEE') {
      query = query.eq('user_id', req.user.id);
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

    req.io?.to(`company_${req.company.id}`).emit('notification', notification);

    res.status(200).json({ success: true, message: `Leave ${status.toLowerCase()}.`, leave });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error reviewing leave.' });
  }
};
