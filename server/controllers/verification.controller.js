const { supabaseAdmin } = require('../config/supabase');
const { isHttpsUrl, isUuid } = require('../utils/input');
const { tell } = require('../utils/notify');

// Identity numbers and ID document links are no longer collected or returned.
const FIELDS = 'id, company_id, submitted_by, identity_holder_name, business_registration_number, company_document_link, additional_notes, status, rejection_reason, reviewed_by, reviewed_at, created_at, updated_at';

// POST /api/companies/:companyId/verification (Owner / Admin)
// The database trigger trg_sync_verification is the only writer of
// companies.is_verified and companies.verification_status.
exports.submitVerification = async (req, res) => {
  try {
    const {
      identityHolderName,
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

    if (!isHttpsUrl(companyDocumentLink)) {
      return res.status(400).json({ success: false, message: 'Document link must start with https://' });
    }

    // Check if company already has a pending or approved verification
    const { data: existing } = await supabaseAdmin
      .from('company_verifications')
      .select('id, status')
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
        message: 'Your company is already verified.',
      });
    }

    const { data: verification, error } = await supabaseAdmin
      .from('company_verifications')
      .insert({
        company_id: req.company.id,
        submitted_by: req.user.id,
        identity_holder_name: String(identityHolderName).trim().slice(0, 200),
        business_registration_number: String(businessRegistrationNumber).trim().slice(0, 100),
        company_document_link: companyDocumentLink,
        additional_notes: additionalNotes ? String(additionalNotes).slice(0, 2000) : null,
        status: 'PENDING',
      })
      .select(FIELDS)
      .single();

    if (error) throw error;

    // Notify Super Admins
    const { data: superAdmins } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('system_role', 'SUPER_ADMIN');

    await tell(req.io, (superAdmins || []).map((admin) => admin.id), {
      company_id: req.company.id,
      title: 'New company verification request',
      message: `${req.company.name} submitted a business verification request.`,
      type: 'COMPANY_VERIFICATION_SUBMITTED',
      link: '/superadmin',
    }, { related_entity_id: verification.id, entity_type: 'COMPANY_VERIFICATION' });

    res.status(201).json({
      success: true,
      message: 'Sent. We will look at it and let you know.',
      verification,
    });
  } catch (error) {
    console.error('Submit Verification Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not submit verification request. Try again.' });
  }
};

// GET /api/companies/:companyId/verification (Owner / Admin)
exports.getCompanyVerificationStatus = async (req, res) => {
  try {
    const { data: verification, error } = await supabaseAdmin
      .from('company_verifications')
      .select(FIELDS)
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
    res.status(500).json({ success: false, message: 'Could not load verification status. Try again.' });
  }
};

// GET /api/superadmin/verifications (Super Admin only; enforced by the route)
exports.getAllVerificationRequests = async (req, res) => {
  try {
    const { status } = req.query;

    let query = supabaseAdmin
      .from('company_verifications')
      .select(`${FIELDS}, company:companies(id, name, logo, industry, address, unique_id)`)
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
    res.status(500).json({ success: false, message: 'Could not load verification requests. Try again.' });
  }
};

// PATCH /api/superadmin/verifications/:id/review (Super Admin only; enforced by the route)
exports.reviewVerification = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, rejectionReason } = req.body; // APPROVED or REJECTED

    if (!isUuid(id)) return res.status(404).json({ success: false, message: 'Pending verification application not found.' });
    if (!['APPROVED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status. Must be APPROVED or REJECTED.' });
    }

    if (status === 'REJECTED' && !rejectionReason?.trim()) {
      return res.status(400).json({ success: false, message: 'Please provide a rejection reason.' });
    }

    // Only a pending request can be reviewed. The trigger then updates the company.
    const { data: verification, error } = await supabaseAdmin
      .from('company_verifications')
      .update({
        status,
        rejection_reason: status === 'REJECTED' ? rejectionReason.trim() : null,
        reviewed_by: req.user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('status', 'PENDING')
      .select(FIELDS)
      .maybeSingle();
    if (error) throw error;

    if (!verification) {
      return res.status(404).json({ success: false, message: 'Pending verification application not found.' });
    }

    const isApproved = status === 'APPROVED';
    const notifTitle = isApproved ? 'Company verified' : 'Verification request rejected';
    const notifMsg = isApproved
      ? 'Your company is verified. Everyone can see it on its page.'
      : `Your verification request was not approved: ${rejectionReason.trim()}`;

    await tell(req.io, [verification.submitted_by], {
      company_id: verification.company_id,
      title: notifTitle,
      message: notifMsg,
      type: isApproved ? 'COMPANY_VERIFICATION_APPROVED' : 'COMPANY_VERIFICATION_REJECTED',
      link: '/company-verification',
    });

    res.status(200).json({
      success: true,
      message: isApproved ? 'Company verified.' : 'Request not approved.',
      verification,
    });
  } catch (error) {
    console.error('Review Verification Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not review verification application. Try again.' });
  }
};
