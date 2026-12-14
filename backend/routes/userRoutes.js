import express from 'express';
import { getUserProfile, reviewFollowRequest, toggleFollow } from '../controllers/userController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/:userId', protect, getUserProfile);
router.put('/:userId/follow', protect, toggleFollow);
router.post('/:userId/follow-requests/:requesterId', protect, reviewFollowRequest);

export default router;
