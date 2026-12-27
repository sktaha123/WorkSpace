const express = require('express');
const router = express.Router();
const companyController = require('../controllers/company.controller');
const accountController = require('../controllers/account.controller');
const closingController = require('../controllers/closing.controller');
const joinController = require('../controllers/join.controller');
const storageController = require('../controllers/storage.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess, authorizeRoles } = require('../middleware/tenant.middleware');
const { allow } = require('../utils/permissions');
const { logoUpload } = require('../middleware/upload.middleware');
const { loginLimiter, lookupLimiter, uploadLimiter } = require('../middleware/rate-limit.middleware');

router.post('/', authenticateToken, uploadLimiter, logoUpload.single('logo'), companyController.createCompany);
router.get('/my-companies', authenticateToken, companyController.getUserCompanies);
router.get('/my-invites', authenticateToken, companyController.getMyInvitations);
router.post('/invitations/respond', authenticateToken, companyController.respondToInvitation);

// Global company search (Navbar)
router.get('/search', authenticateToken, companyController.searchCompaniesGlobal);

// Public company profile (any authenticated user)
router.get('/public/:companyId', authenticateToken, companyController.getPublicCompany);

// Company-scoped routes
router.get('/:companyId', authenticateToken, checkCompanyAccess, companyController.getCompanyDetails);

// Company Profile Update
router.put(
  '/:companyId/profile',
  authenticateToken,
  checkCompanyAccess,
  allow('COMPANY_PROFILE'),
  uploadLimiter, logoUpload.single('logo'),
  companyController.updateCompanyProfile
);

// How much of the app the company sees. It changes everyone's screens, so only the Owner decides.
router.patch('/:companyId/setup', authenticateToken, checkCompanyAccess, authorizeRoles('OWNER'), companyController.updateSetup);
router.patch('/:companyId/permissions', authenticateToken, checkCompanyAccess, authorizeRoles('OWNER'), companyController.updatePermissions);
// Its own steps, details and currency (docs/work-setup.md)
router.patch('/:companyId/work', authenticateToken, checkCompanyAccess, allow('WORK_SETUP'), companyController.updateWork);

// The Owner gives the company to another member and becomes an Admin.
router.post('/:companyId/hand-over', loginLimiter, authenticateToken, checkCompanyAccess, authorizeRoles('OWNER'), accountController.handOver);

// Closing the company, and taking its data along (docs/close-company.md)
router.get('/:companyId/export', lookupLimiter, authenticateToken, checkCompanyAccess, authorizeRoles('OWNER'), closingController.exportCompany);
router.post('/:companyId/close', loginLimiter, authenticateToken, checkCompanyAccess, authorizeRoles('OWNER'), closingController.closeCompany);
router.post('/:companyId/reopen', loginLimiter, authenticateToken, closingController.reopenCompany);

// File space
router.get('/:companyId/storage', authenticateToken, checkCompanyAccess, allow('COMPANY_FILES'), storageController.getStorage);
router.post('/:companyId/storage/clear-chat', authenticateToken, checkCompanyAccess, allow('COMPANY_FILES'), storageController.clearChat);

// Approved B3: only Owners and Admins invite.
router.get('/:companyId/search-users', authenticateToken, checkCompanyAccess, allow('PEOPLE_INVITE'), companyController.searchUsersToInvite);
router.get('/:companyId/invitations', authenticateToken, checkCompanyAccess, allow('PEOPLE_INVITE'), companyController.getPendingInvitations);

router.post(
  '/:companyId/invite',
  authenticateToken,
  checkCompanyAccess,
  allow('PEOPLE_INVITE'),
  companyController.inviteUser
);

// Join by link (docs/join-by-link.md)
const deciders = [authenticateToken, checkCompanyAccess, allow('PEOPLE_INVITE')];
router.get('/:companyId/join-link', deciders, joinController.getLink);
router.post('/:companyId/join-link', deciders, joinController.makeLink);
router.delete('/:companyId/join-link', deciders, joinController.turnOffLink);
router.get('/:companyId/join-requests', deciders, joinController.getRequests);
router.post('/:companyId/join-requests/:requestId', deciders, joinController.decide);

router.put(
  '/:companyId/members/:memberId',
  authenticateToken,
  checkCompanyAccess,
  allow('PEOPLE_MANAGE'),
  companyController.updateMemberRole
);

router.delete(
  '/:companyId/members/:memberId',
  authenticateToken,
  checkCompanyAccess,
  allow('PEOPLE_MANAGE'),
  companyController.removeMember
);

module.exports = router;
