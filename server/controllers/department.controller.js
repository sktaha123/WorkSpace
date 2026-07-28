const { supabaseAdmin } = require('../config/supabase');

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
        .select('*')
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

    const { data: department, error } = await supabaseAdmin
      .from('departments')
      .insert({ company_id: req.company.id, name: name.trim(), description: description?.trim() || null, manager_id: managerId || null })
      .select()
      .single();

    if (error) throw error;

    // Update manager's role & department in company_members if provided
    if (managerId) {
      await supabaseAdmin
        .from('company_members')
        .update({ role: 'MANAGER', department_id: department.id })
        .eq('company_id', req.company.id)
        .eq('user_id', managerId);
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

    const updates = { department_id: departmentId };
    if (role && ['EMPLOYEE', 'MANAGER', 'ADMIN'].includes(role)) {
      updates.role = role;
    }

    const { data: member, error } = await supabaseAdmin
      .from('company_members')
      .update(updates)
      .eq('company_id', req.company.id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;

    // Fetch user profile
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('*')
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

    const { data: member, error } = await supabaseAdmin
      .from('company_members')
      .update({ department_id: null })
      .eq('company_id', req.company.id)
      .eq('department_id', departmentId)
      .eq('user_id', userId)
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

    if (!role || !['EMPLOYEE', 'MANAGER', 'ADMIN'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Valid role (EMPLOYEE, MANAGER, ADMIN) is required.' });
    }

    const { data: member, error } = await supabaseAdmin
      .from('company_members')
      .update({ role })
      .eq('company_id', req.company.id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('*')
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
