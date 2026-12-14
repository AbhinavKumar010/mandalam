import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { uploadMedia } from '../middleware/imageUpload.js';
import {
  addStoryComment,
  createStory,
  deleteStory,
  getActiveStories,
  getStoryAudience,
  requireVisibleStory,
  requireStoryOwner,
  toggleLikeStory,
  updateStory,
  updateStoryHiddenUsers,
} from '../controllers/storyController.js';

const router = express.Router();

router.route('/').get(protect, getActiveStories).post(protect, uploadMedia('image'), createStory);
router.get('/:id/audience', protect, requireStoryOwner, getStoryAudience);
router.patch('/:id/hidden-users', protect, requireStoryOwner, updateStoryHiddenUsers);
router.patch('/:id', protect, requireStoryOwner, uploadMedia('image'), updateStory);
router.put('/:id/like', protect, requireVisibleStory, toggleLikeStory);
router.post('/:id/comments', protect, requireVisibleStory, addStoryComment);
router.delete('/:id', protect, requireStoryOwner, deleteStory);

export default router;