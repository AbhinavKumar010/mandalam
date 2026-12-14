import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { uploadMedia } from '../middleware/imageUpload.js';
import {
  createPost,
  getFeedPosts,
  getSavedPosts,
  updatePostCaption,
  toggleSavePost,
  toggleLikePost,
  addComment,
} from '../controllers/postController.js';

const router = express.Router();

router.route('/')
  .get(protect, getFeedPosts)
  .post(protect, uploadMedia('media'), createPost);

router.get('/saved', protect, getSavedPosts);
router.patch('/:id', protect, updatePostCaption);
router.put('/:id/save', protect, toggleSavePost);
router.put('/:id/like', protect, toggleLikePost);
router.post('/:id/comment', protect, addComment);

export default router;