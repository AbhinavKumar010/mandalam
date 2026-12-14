import express from 'express';
import { adminOnly } from '../middleware/adminMiddleware.js';
import { protect } from '../middleware/authMiddleware.js';
import {
  getAdminAdInquiries,
  getAdminOverview,
  getAdminReports,
  getAdminTerms,
  getAdminUsers,
  removeReportedContent,
  updateAdInquiryStatus,
  updateAdminTerms,
  updateReportStatus,
  updateUserStatus,
} from '../controllers/adminController.js';

const router = express.Router();

router.use(protect, adminOnly);
router.get('/overview', getAdminOverview);
router.get('/terms', getAdminTerms);
router.put('/terms', updateAdminTerms);
router.get('/users', getAdminUsers);
router.patch('/users/:userId/status', updateUserStatus);
router.get('/reports', getAdminReports);
router.get('/ad-inquiries', getAdminAdInquiries);
router.patch('/ad-inquiries/:inquiryId/status', updateAdInquiryStatus);
router.patch('/reports/:reportId/status', updateReportStatus);
router.post('/reports/:reportId/remove-content', removeReportedContent);

export default router;
