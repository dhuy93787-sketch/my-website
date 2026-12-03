import express from 'express';
import * as gopYController from '../controllers/gopYController.js';

const router = express.Router();

// Quản lý phản hồi góp ý & đánh giá sản phẩm
router.get('/feedback', gopYController.getAdminFeedback);
router.get('/feedback/delete/:id', gopYController.deleteFeedback);
router.get('/feedback/comment/delete/:id', gopYController.deleteComment);

export default router;
