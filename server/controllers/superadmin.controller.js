const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('../utils/input');

// Access is enforced by requireSuperAdmin in superadmin.routes.js.

exports.getAllCompanies = async (req, res) => {
  try {
    const count = (table) => supabaseAdmin.from(table).select('*', { count: 'exact', head: true });
    const [{ data: companies, error }, ...counts] = await Promise.all([
      supabaseAdmin.from('companies').select('*, company_members(id)'),
      count('profiles'),
      count('projects'),
      count('company_verifications').eq('status', 'PENDING'),
      count('companies').eq('is_verified', true),
    ]);
    const failed = error || counts.find((c) => c.error)?.error;
    if (failed) throw failed;
    const [totalUsers, totalProjects, pendingVerifications, verifiedCompanies] = counts.map((c) => c.count);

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
    res.status(500).json({ success: false, message: 'Could not load companies. Try again.' });
  }
};

exports.toggleCompanyStatus = async (req, res) => {
  try {
    const { companyId } = req.params;
    const { status } = req.body;

    if (!['ACTIVE', 'SUSPENDED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }

    if (!isUuid(companyId)) return res.status(404).json({ success: false, message: 'Company not found.' });

    const { data: company, error } = await supabaseAdmin
      .from('companies')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', companyId)
      .neq('status', 'CLOSED') // only its owner opens it again
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!company) return res.status(409).json({ success: false, message: 'The owner closed this company.' });

    res.status(200).json({ success: true, message: `Company status changed to ${status}.`, company });
  } catch (error) {
    console.error('Toggle Company Status Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not update company status. Try again.' });
  }
};
