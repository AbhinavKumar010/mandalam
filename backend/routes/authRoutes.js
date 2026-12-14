import express from 'express';
import {
  deactivateCurrentAccount,
  getCurrentUser,
  loginUser,
  reactivateAccount,
  registerUser,
  updateProfilePicture,
} from '../controllers/authController.js';
import { protect, protectForTermsAcceptance } from '../middleware/authMiddleware.js';
import { uploadProfileImage } from '../middleware/imageUpload.js';
import { acceptCurrentTerms } from '../controllers/termsController.js';

const router = express.Router();

router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/reactivate', reactivateAccount);
router.post('/terms/accept', protectForTermsAcceptance, acceptCurrentTerms);
router.get('/me', protect, getCurrentUser);
router.patch('/profile-picture', protect, uploadProfileImage('profilePic'), updateProfilePicture);
router.patch('/deactivate', protect, deactivateCurrentAccount);

export default router;