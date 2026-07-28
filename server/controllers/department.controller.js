const { supabaseAdmin } = require('../config/supabase');

exports.getDepartments = async (req, res) => {
  try {
    const { data: departments, error } = await supabaseAdmin
      .from('departments')
      .select('*')
      .eq('company_id', req.company.id);

    if (error) throw error;

    const managerIds = departments?.map(d => d.manager_id).filter(Boolean) || [];
    let profilesMap = {};
    if (managerIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url')
        .in('id', managerIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const result = departments.map(d => ({
      ...d,
      manager: profilesMap[d.manager_id] || null,
    }));

    res.status(200).json({ success: true, departments: result });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch departments.' });
  }
};

exports.createDepartment = async (req, res) => {
  try {
    const { name, description, managerId } = req.body;

    const { data: department, error } = await supabaseAdmin
      .from('departments')
      .insert({ company_id: req.company.id, name, description, manager_id: managerId || null })
      .select()
      .single();

    if (error) throw error;

    // Update manager's role in company_members if provided
    if (managerId) {
      await supabaseAdmin
        .from('company_members')
        .update({ role: 'MANAGER', department_id: department.id })
        .eq('company_id', req.company.id)
        .eq('user_id', managerId);
    }

    res.status(201).json({ success: true, message: 'Department created!', department });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create department.' });
  }
};
