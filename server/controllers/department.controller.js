const { supabaseAdmin } = require('../config/supabase');
const { isOwnerOrAdmin, roleChangeError } = require('../utils/roles');
const { areActiveMembers, departmentInCompany } = require('../utils/access');
const { isUuid } = require('../utils/input');

// Profile fields safe to show to other members. Never phone, resume or settings.
const PUBLIC_PROFILE = 'id, name, username, avatar_url, skills';

const getMember = async (companyId, userId) => {
  if (!isUuid(userId)) return null;
  const { data } = await supabaseAdmin
    .from('company_members')
    .select('*')
    .eq('company_id', companyId)
    .eq('user_id', userId)
    .eq('status', 'ACTIVE')
    .maybeSingle();
  return data;
};

/**
 * B4: Managers may only move Employees, and only within departments they manage.
 * Returns an error message, or null when the move is allowed.
 */
const moveError = async (req, departmentId, member) => {
  if (isOwnerOrAdmin(req)) return null;
  const { data: dept } = await supabaseAdmin
    .from('departments')
    .select('manager_id')
    .eq('id', departmentId)
    .eq('company_id', req.company.id)
    .maybeSingle();
  if (dept?.manager_id !== req.user.id || member.role !== 'EMPLOYEE') {
    return 'Managers can only move Employees within their own departments.';
  }
  return null;
};

exports.getDepartments = async (req, res) => {
  try {
    const { data: departments, error } = await supabaseAdmin
      .from('departments')
      .select('*')
      .eq('company_id', req.company.id)
      .order('created_at', { ascending: true });

    if (error) throw error;

    // Fetch members for this company
    const { data: companyMembers } = await supabaseAdmin
      .from('company_members')
      .select('*')
      .eq('company_id', req.company.id)
      .eq('status', 'ACTIVE');

    // Fetch profiles for member user IDs
    const userIds = (companyMembers || []).map(m => m.user_id).filter(Boolean);
    let profilesMap = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select(PUBLIC_PROFILE)
        .in('id', userIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const membersWithProfiles = (companyMembers || []).map(m => ({
      ...m,
      profiles: profilesMap[m.user_id] || { id: m.user_id, name: 'User', username: 'user' },
    }));

    const result = (departments || []).map(d => {
      const deptMembers = membersWithProfiles.filter(m => m.department_id === d.id);
      const manager = deptMembers.find(m => m.user_id === d.manager_id)?.profiles ||
                      membersWithProfiles.find(m => m.user_id === d.manager_id)?.profiles || null;

      return {
        ...d,
        manager,
        members: deptMembers.map(m => ({
          id: m.id,
          user_id: m.user_id,
          role: m.role,
          profile: m.profiles,
        })),
        memberCount: deptMembers.length,
      };
    });

    res.status(200).json({ success: true, departments: result });
  } catch (error) {
    console.error('Get Departments Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch departments.' });
  }
};

exports.createDepartment = async (req, res) => {
  try {
    const { name, description, managerId } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Department name is required.' });
    }

    if (managerId && !(await areActiveMembers(req.company.id, [managerId]))) {
      return res.status(400).json({ success: false, message: 'Manager must be an active member.' });
    }

    const { data: department, error } = await supabaseAdmin
      .from('departments')
      .insert({ company_id: req.company.id, name: name.trim(), description: description?.trim() || null, manager_id: managerId || null })
      .select()
      .single();

    if (error) throw error;

    if (managerId) {
      const members = () => supabaseAdmin.from('company_members');
      await members()
        .update({ department_id: department.id })
        .eq('company_id', req.company.id)
        .eq('user_id', managerId);
      // Promote Employees only. Never demote an Owner or Admin.
      await members()
        .update({ role: 'MANAGER' })
        .eq('company_id', req.company.id)
        .eq('user_id', managerId)
        .eq('role', 'EMPLOYEE');
    }

    res.status(201).json({ success: true, message: 'Department created!', department });
  } catch (error) {
    console.error('Create Department Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to create department.' });
  }
};

exports.assignMember = async (req, res) => {
  try {
    const { departmentId } = req.params;
    const { userId, role } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, message: 'User ID is required.' });
    }

    if (!(await departmentInCompany(req.company.id, departmentId))) {
      return res.status(404).json({ success: false, message: 'Department not found.' });
    }

    const current = await getMember(req.company.id, userId);
    if (!current) {
      return res.status(404).json({ success: false, message: 'Member not found.' });
    }

    const blocked = await moveError(req, departmentId, current);
    if (blocked) return res.status(403).json({ success: false, message: blocked });

    const updates = { department_id: departmentId };
    if (role && role !== current.role) {
      const problem = roleChangeError(req, current, role);
      if (problem) return res.status(403).json({ success: false, message: problem });
      updates.role = role;
    }

    const { data: member, error } = await supabaseAdmin
      .from('company_members')
      .update(updates)
      .eq('id', current.id)
      .select()
      .single();

    if (error) throw error;

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select(PUBLIC_PROFILE)
      .eq('id', userId)
      .single();

    res.status(200).json({
      success: true,
      message: 'Member assigned to department.',
      member: { ...member, profiles: profile || null },
    });
  } catch (error) {
    console.error('Assign Member Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to assign member.' });
  }
};

exports.removeMember = async (req, res) => {
  try {
    const { departmentId, userId } = req.params;

    const current = await getMember(req.company.id, userId);
    if (!current || current.department_id !== departmentId) {
      return res.status(404).json({ success: false, message: 'Member not found in this department.' });
    }

    const blocked = await moveError(req, departmentId, current);
    if (blocked) return res.status(403).json({ success: false, message: blocked });

    const { data: member, error } = await supabaseAdmin
      .from('company_members')
      .update({ department_id: null })
      .eq('id', current.id)
      .select()
      .single();

    if (error) throw error;

    res.status(200).json({ success: true, message: 'Member removed from department.', member });
  } catch (error) {
    console.error('Remove Member Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to remove member from department.' });
  }
};

exports.updateMemberRole = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role } = req.body;

    const current = await getMember(req.company.id, userId);
    if (!current) {
      return res.status(404).json({ success: false, message: 'Member not found.' });
    }

    const problem = roleChangeError(req, current, role);
    if (problem) return res.status(403).json({ success: false, message: problem });

    const { data: member, error } = await supabaseAdmin
      .from('company_members')
      .update({ role })
      .eq('id', current.id)
      .select()
      .single();

    if (error) throw error;

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select(PUBLIC_PROFILE)
      .eq('id', userId)
      .single();

    res.status(200).json({
      success: true,
      message: 'Role updated successfully.',
      member: { ...member, profiles: profile || null },
    });
  } catch (error) {
    console.error('Update Role Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to update member role.' });
  }
};
