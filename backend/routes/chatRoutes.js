import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import {
  deleteMessage,
  getRoomMessages,
  getChatUsers,
  saveMessage,
  saveMediaMessage,
} from '../controllers/chatController.js';
import { uploadChatMedia } from '../middleware/imageUpload.js';

const router = express.Router();

router.get('/users', protect, getChatUsers);
router.post('/media', protect, uploadChatMedia('media'), saveMediaMessage);
router.delete('/messages/:messageId', protect, deleteMessage);
router.get('/:roomId', protect, getRoomMessages);
router.post('/send', protect, saveMessage);

export default router;