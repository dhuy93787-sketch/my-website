import express from 'express';
import * as vanChuyenController from '../controllers/vanChuyenController.js';

const router = express.Router();

// Hub Vận chuyển & Điều phối logistics
router.get('/shipping', vanChuyenController.getShipping);
router.post('/shipping/add-log', vanChuyenController.postAddShippingLog);
router.get('/shipping/logs/:id', vanChuyenController.getShippingLogsAjax);

export default router;
