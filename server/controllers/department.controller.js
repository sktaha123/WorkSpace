const { supabaseAdmin } = require('../config/supabase');
const { isOwnerOrAdmin, roleChangeError } = require('../utils/roles');
const { areActiveMembers, departmentInCompany, findInCompany } = require('../utils/access');
const { isUuid } = require('../utils/input');

// Profile fields safe to show to other members. Never phone, resume or settings.
const PUBLIC_PROFILE = 'id, name, username, avatar_url, skills';

const MAX_NAME = 80;
const MAX_ABOUT = 500;
const textError = (name, description) => {
  if (typeof name !== 'string' || !name.trim()) return 'Department name is required.';
  if (name.trim().length > MAX_NAME) return `The name can have up to ${MAX_NAME} letters.`;
  return description && (typeof description !== 'string' || description.length > MAX_ABOUT) ? `The description can have up to ${MAX_ABOUT} letters.` : null;
};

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
    const [{ data: departments, error }, { data: companyMembers, error: memberError }] = await Promise.all([
      supabaseAdmin.from('departments').select('*').eq('company_id', req.company.id).order('created_at', { ascending: true }),
      supabaseAdmin.from('company_members').select('*').eq('company_id', req.company.id).eq('status', 'ACTIVE'),
    ]);
    if (error || memberError) throw error || memberError;

    const userIds = companyMembers.map((m) => m.user_id).filter(Boolean);
    const { data: profiles, error: profileError } = userIds.length
      ? await supabaseAdmin.from('profiles').select(PUBLIC_PROFILE).in('id', userIds) : { data: [] };
    if (profileError) throw profileError;
    const profilesMap = Object.fromEntries(profiles.map((p) => [p.id, p]));

    const membersWithProfiles = companyMembers.map(m => ({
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
    res.status(500).json({ success: false, message: 'Could not load departments. Try again.' });
  }
};

/**
 * The manager joins the department. Their company role does not change: running a department
 * is a position, with powers over that department only (utils/departments.js).
 */
const joinAsManager = async (companyId, departmentId, userId) => {
  const { error } = await supabaseAdmin.from('company_members')
    .update({ department_id: departmentId })
    .eq('company_id', companyId)
    .eq('user_id', userId);
  if (error) throw error;
};

exports.createDepartment = async (req, res) => {
  try {
    const { name, description, managerId } = req.body;

    const wrong = textError(name, description);
    if (wrong) return res.status(400).json({ success: false, message: wrong });

    if (managerId && !(await areActiveMembers(req.company.id, [managerId]))) {
      return res.status(400).json({ success: false, message: 'Manager must be an active member.' });
    }

    const { data: department, error } = await supabaseAdmin
      .from('departments')
      .insert({ company_id: req.company.id, name: name.trim(), description: description?.trim() || null, manager_id: managerId || null })
      .select()
      .single();

    if (error) throw error;

    if (managerId) await joinAsManager(req.company.id, department.id, managerId);

    res.status(201).json({ success: true, message: 'Department created', department });
  } catch (error) {
    console.error('Create Department Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not create department. Try again.' });
  }
};

/** Changes only the fields that were sent. An empty managerId leaves the department without a manager. */
exports.updateDepartment = async (req, res) => {
  try {
    const department = await findInCompany('departments', req.params.departmentId, req.company.id, 'id, manager_id');
    if (!department) return res.status(404).json({ success: false, message: 'Department not found.' });

    const { name, description, managerId } = req.body;
    const updates = {};
    if (name !== undefined) {
      const wrong = textError(name, description);
      if (wrong) return res.status(400).json({ success: false, message: wrong });
      updates.name = name.trim();
    }
    if (description !== undefined) updates.description = String(description || '').trim() || null;
    // Sending the manager it already has changes nothing, so an edit of the name never moves anyone.
    const newManager = managerId !== undefined && (managerId || null) !== department.manager_id;
    if (newManager) {
      if (managerId && !(await areActiveMembers(req.company.id, [managerId]))) {
        return res.status(400).json({ success: false, message: 'Manager must be an active member.' });
      }
      updates.manager_id = managerId || null;
    }

    if (Object.keys(updates).length > 0) {
      const { error } = await supabaseAdmin
        .from('departments')
        .update(updates)
        .eq('id', department.id)
        .eq('company_id', req.company.id);
      if (error) throw error;
    }
    // The earlier manager stays in the department as a member.
    if (newManager && managerId) await joinAsManager(req.company.id, department.id, managerId);

    res.status(200).json({ success: true, message: 'Department saved.' });
  } catch (error) {
    console.error('Update Department Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not save the department. Try again.' });
  }
};

/** Its people stay in the company, without a department. A department with goals is kept: goals cannot change department. */
exports.deleteDepartment = async (req, res) => {
  try {
    const department = await findInCompany('departments', req.params.departmentId, req.company.id, 'id');
    if (!department) return res.status(404).json({ success: false, message: 'Department not found.' });

    const { count, error: goalError } = await supabaseAdmin
      .from('objectives')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', req.company.id)
      .eq('department_id', department.id);
    if (goalError) throw goalError;
    if (count > 0) {
      return res.status(409).json({
        success: false,
        message: `This department has ${count} ${count === 1 ? 'goal' : 'goals'}, so it cannot be deleted. You can rename it instead.`,
      });
    }

    // Delete first: if the database refuses, nobody has lost their department.
    const { error } = await supabaseAdmin
      .from('departments')
      .delete()
      .eq('id', department.id)
      .eq('company_id', req.company.id);
    if (error?.code === '23503') {
      return res.status(409).json({ success: false, message: 'Something still belongs to this department, so it cannot be deleted. You can rename it instead.' });
    }
    if (error) throw error;

    // company_members.department_id has no foreign key, so it is cleared here.
    const { error: memberError } = await supabaseAdmin
      .from('company_members')
      .update({ department_id: null })
      .eq('company_id', req.company.id)
      .eq('department_id', department.id);
    if (memberError) console.error('Delete Department members error:', memberError.message);

    res.status(200).json({ success: true, message: 'Department deleted.' });
  } catch (error) {
    console.error('Delete Department Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not delete the department. Try again.' });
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
    res.status(500).json({ success: false, message: 'Could not assign member. Try again.' });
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
    res.status(500).json({ success: false, message: 'Could not remove member from department. Try again.' });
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
      message: 'Role changed',
      member: { ...member, profiles: profile || null },
    });
  } catch (error) {
    console.error('Update Role Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not update member role. Try again.' });
  }
};
