const { supabaseAdmin } = require('../config/supabase');

// POST /api/companies/:companyId/verification (Company Admin/Owner)
exports.submitVerification = async (req, res) => {
  try {
    const {
      identityHolderName,
      nationalIdLink,
      aadhaarNumber,
      businessRegistrationNumber,
      companyDocumentLink,
      additionalNotes,
    } = req.body;

    if (!identityHolderName || !businessRegistrationNumber || !companyDocumentLink) {
      return res.status(400).json({
        success: false,
        message: 'Please provide Identity Holder Name, Business Registration Number, and Document Link.',
      });
    }

    // Check if company already has a pending or approved verification
    const { data: existing } = await supabaseAdmin
      .from('company_verifications')
      .select('*')
      .eq('company_id', req.company.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing && existing.status === 'PENDING') {
      return res.status(400).json({
        success: false,
        message: 'Your company already has a pending verification application under review.',
      });
    }

    if (existing && existing.status === 'APPROVED') {
      return res.status(400).json({
        success: false,
        message: 'Your company is already verified!',
      });
    }

    // Insert verification request
    const { data: verification, error } = await supabaseAdmin
      .from('company_verifications')
      .insert({
        company_id: req.company.id,
        submitted_by: req.user.id,
        identity_holder_name: identityHolderName,
        national_id_link: nationalIdLink || null,
        aadhaar_number: aadhaarNumber || null,
        business_registration_number: businessRegistrationNumber,
        company_document_link: companyDocumentLink,
        additional_notes: additionalNotes || null,
        status: 'PENDING',
      })
      .select()
      .single();

    if (error) throw error;

    // Update company verification_status
    await supabaseAdmin
      .from('companies')
      .update({ verification_status: 'PENDING' })
      .eq('id', req.company.id);

    // Notify Super Admins
    const { data: superAdmins } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('system_role', 'SUPER_ADMIN');

    if (superAdmins && superAdmins.length > 0) {
      const notifications = superAdmins.map((admin) => ({
        user_id: admin.id,
        company_id: req.company.id,
        title: 'New company verification request',
        message: `${req.company.name} submitted a business verification request.`,
        type: 'COMPANY_VERIFICATION_SUBMITTED',
        link: '/superadmin',
        is_read: false,
        related_entity_id: verification.id,
        entity_type: 'COMPANY_VERIFICATION',
      }));

      await supabaseAdmin.from('notifications').insert(notifications);
    }

    res.status(201).json({
      success: true,
      message: 'Company verification request submitted successfully! It is now under review by Super Admin.',
      verification,
    });
  } catch (error) {
    console.error('Submit Verification Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to submit verification request.' });
  }
};

// GET /api/companies/:companyId/verification (Company Members)
exports.getCompanyVerificationStatus = async (req, res) => {
  try {
    const { data: verification, error } = await supabaseAdmin
      .from('company_verifications')
      .select('*')
      .eq('company_id', req.company.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;

    res.status(200).json({
      success: true,
      companyStatus: req.company.verification_status,
      isVerified: req.company.is_verified,
      verification: verification || null,
    });
  } catch (error) {
    console.error('Get Verification Status Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch verification status.' });
  }
};

// GET /api/superadmin/verifications (Super Admin Only)
exports.getAllVerificationRequests = async (req, res) => {
  try {
    const isSuperAdmin = req.user.system_role === 'SUPER_ADMIN' || req.user.email === 'shaikhtaha10102006@gmail.com';
    if (!isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'Super Admin authorization required.' });
    }

    const { status } = req.query;

    let query = supabaseAdmin
      .from('company_verifications')
      .select('*, company:companies(id, name, logo, industry, address, unique_id)')
      .order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    const { data: verifications, error } = await query;
    if (error) throw error;

    // Fetch applicant profiles manually for max reliability
    const applicantIds = Array.from(new Set((verifications?.map(v => v.submitted_by) || []).filter(Boolean)));
    let profilesMap = {};
    if (applicantIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url')
        .in('id', applicantIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    const result = verifications?.map(v => ({
      ...v,
      applicant: profilesMap[v.submitted_by] || { id: v.submitted_by, name: 'Applicant' }
    })) || [];

    res.status(200).json({ success: true, verifications: result });
  } catch (error) {
    console.error('Get All Verification Requests Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch verification requests.' });
  }
};

// PATCH /api/superadmin/verifications/:id/review (Super Admin Only)
exports.reviewVerification = async (req, res) => {
  try {
    const isSuperAdmin = req.user.system_role === 'SUPER_ADMIN' || req.user.email === 'shaikhtaha10102006@gmail.com';
    if (!isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'Super Admin authorization required.' });
    }

    const { id } = req.params;
    const { status, rejectionReason } = req.body; // APPROVED or REJECTED

    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status. Must be APPROVED or REJECTED.' });
    }

    if (status === 'REJECTED' && !rejectionReason?.trim()) {
      return res.status(400).json({ success: false, message: 'Please provide a rejection reason.' });
    }

    const { data: verification, error } = await supabaseAdmin
      .from('company_verifications')
      .update({
        status,
        rejection_reason: status === 'REJECTED' ? rejectionReason : null,
        reviewed_by: req.user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error || !verification) {
      return res.status(404).json({ success: false, message: 'Verification application not found.' });
    }

    // Update target company
    const isApproved = status === 'APPROVED';
    await supabaseAdmin
      .from('companies')
      .update({
        is_verified: isApproved,
        verification_status: status,
      })
      .eq('id', verification.company_id);

    // Notify applicant & company admins
    const notifTitle = isApproved ? 'Company verified' : 'Verification request rejected';
    const notifMsg = isApproved
      ? 'Your company business verification has been approved! Green verified badge activated.'
      : `Your company verification request was rejected: ${rejectionReason}`;

    await supabaseAdmin.from('notifications').insert({
      user_id: verification.submitted_by,
      company_id: verification.company_id,
      title: notifTitle,
      message: notifMsg,
      type: isApproved ? 'COMPANY_VERIFICATION_APPROVED' : 'COMPANY_VERIFICATION_REJECTED',
      link: '/company-verification',
      is_read: false,
    });

    res.status(200).json({
      success: true,
      message: `Verification request ${status.toLowerCase()} successfully!`,
      verification,
    });
  } catch (error) {
    console.error('Review Verification Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to review verification application.' });
  }
};
