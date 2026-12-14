import express from 'express';
import { getCurrentTerms } from '../controllers/termsController.js';

const router = express.Router();

router.get('/', getCurrentTerms);

export default router;
