const express = require('express');
const router = express.Router();
const companyController = require('../controllers/company.controller');
const { authenticateToken } = require('../middleware/auth.middleware');
const { checkCompanyAccess, authorizeRoles } = require('../middleware/tenant.middleware');
const multer = require('multer');

const upload = multer({ storage: multer.memoryStorage() });

router.post('/', authenticateToken, upload.single('logo'), companyController.createCompany);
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
  authorizeRoles('OWNER', 'ADMIN'),
  upload.single('logo'),
  companyController.updateCompanyProfile
);

// Toggle Directory Visibility
router.patch(
  '/:companyId/members/:memberId/directory-visibility',
  authenticateToken,
  checkCompanyAccess,
  companyController.toggleDirectoryVisibility
);

router.get('/:companyId/search-users', authenticateToken, checkCompanyAccess, companyController.searchUsersToInvite);
router.get('/:companyId/invitations', authenticateToken, checkCompanyAccess, authorizeRoles('OWNER', 'ADMIN', 'MANAGER'), companyController.getPendingInvitations);

router.post(
  '/:companyId/invite',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN', 'MANAGER'),
  companyController.inviteUser
);

router.put(
  '/:companyId/members/:memberId',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN'),
  companyController.updateMemberRole
);

router.delete(
  '/:companyId/members/:memberId',
  authenticateToken,
  checkCompanyAccess,
  authorizeRoles('OWNER', 'ADMIN'),
  companyController.removeMember
);

module.exports = router;
