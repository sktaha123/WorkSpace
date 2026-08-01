const { supabaseAdmin } = require('../config/supabase');

const isSuperAdminUser = (user) => {
  return user && (user.system_role === 'SUPER_ADMIN' || user.email === 'shaikhtaha10102006@gmail.com');
};

exports.getAllCompanies = async (req, res) => {
  try {
    if (!isSuperAdminUser(req.user)) {
      return res.status(403).json({ success: false, message: 'Super Admin access required.' });
    }

    const { data: companies, error } = await supabaseAdmin
      .from('companies')
      .select('*, company_members(id)');

    if (error) throw error;

    // Manually fetch owner profiles for max reliability
    const ownerIds = Array.from(new Set((companies?.map(c => c.owner_id) || []).filter(Boolean)));
    let ownersMap = {};
    if (ownerIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url')
        .in('id', ownerIds);
      profiles?.forEach(p => { ownersMap[p.id] = p; });
    }

    const formattedCompanies = companies?.map(c => ({
      ...c,
      owner: ownersMap[c.owner_id] || { id: c.owner_id, name: 'Owner' }
    })) || [];

    const { count: totalUsers } = await supabaseAdmin
      .from('profiles')
      .select('*', { count: 'exact', head: true });

    const { count: totalProjects } = await supabaseAdmin
      .from('projects')
      .select('*', { count: 'exact', head: true });

    const { count: pendingVerifications } = await supabaseAdmin
      .from('company_verifications')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'PENDING');

    const { count: verifiedCompanies } = await supabaseAdmin
      .from('companies')
      .select('*', { count: 'exact', head: true })
      .eq('is_verified', true);

    res.status(200).json({
      success: true,
      companies: formattedCompanies,
      stats: {
        totalCompanies: formattedCompanies.length,
        totalUsers: totalUsers || 0,
        totalProjects: totalProjects || 0,
        pendingVerifications: pendingVerifications || 0,
        verifiedCompanies: verifiedCompanies || 0,
      },
    });
  } catch (error) {
    console.error('Super Admin All Companies Error:', error.message);
    res.status(500).json({ success: false, message: 'Error fetching companies.' });
  }
};

exports.toggleCompanyStatus = async (req, res) => {
  try {
    if (!isSuperAdminUser(req.user)) {
      return res.status(403).json({ success: false, message: 'Super Admin access required.' });
    }

    const { companyId } = req.params;
    const { status } = req.body;

    const { data: company, error } = await supabaseAdmin
      .from('companies')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', companyId)
      .select()
      .single();

    if (error) throw error;

    res.status(200).json({ success: true, message: `Company status changed to ${status}.`, company });
  } catch (error) {
    console.error('Toggle Company Status Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to update company status.' });
  }
};
