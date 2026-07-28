const { supabaseAdmin } = require('../config/supabase');

exports.getAllCompanies = async (req, res) => {
  try {
    if (req.user.system_role !== 'SUPER_ADMIN') {
      return res.status(403).json({ success: false, message: 'Super Admin access required.' });
    }

    const { data: companies, error } = await supabaseAdmin
      .from('companies')
      .select('*, owner:owner_id(id, name, email), company_members(id)');

    if (error) throw error;

    const { count: totalUsers } = await supabaseAdmin
      .from('profiles')
      .select('*', { count: 'exact', head: true });

    const { count: totalProjects } = await supabaseAdmin
      .from('projects')
      .select('*', { count: 'exact', head: true });

    res.status(200).json({
      success: true,
      companies,
      stats: {
        totalCompanies: companies.length,
        totalUsers,
        totalProjects,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching companies.' });
  }
};

exports.toggleCompanyStatus = async (req, res) => {
  try {
    if (req.user.system_role !== 'SUPER_ADMIN') {
      return res.status(403).json({ success: false, message: 'Super Admin access required.' });
    }

    const { companyId } = req.params;
    const { status } = req.body;

    const { data: company, error } = await supabaseAdmin
      .from('companies')
      .update({ status })
      .eq('id', companyId)
      .select()
      .single();

    if (error) throw error;

    res.status(200).json({ success: true, message: `Company status changed to ${status}.`, company });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update company status.' });
  }
};
