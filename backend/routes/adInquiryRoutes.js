import express from 'express';
import { createAdInquiry } from '../controllers/adInquiryController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/', protect, createAdInquiry);

export default router;
