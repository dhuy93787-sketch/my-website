import express from 'express';
import * as tongQuanController from '../controllers/tongQuanController.js';

const router = express.Router();

// Bảng điều khiển tổng quan AI & Thống kê
router.get('/', tongQuanController.getDashboard);
router.get('/dashboard', tongQuanController.getDashboard);
router.get('/check-updates', tongQuanController.checkUpdatesAjax);

export default router;
