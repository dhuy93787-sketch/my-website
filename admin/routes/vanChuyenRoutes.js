import express from 'express';
import * as vanChuyenController from '../controllers/vanChuyenController.js';

const router = express.Router();

// Hub Vận chuyển & Điều phối logistics
router.get('/shipping', vanChuyenController.getShipping);
router.post('/shipping/add-log', vanChuyenController.postAddShippingLog);
router.get('/shipping/logs/:id', vanChuyenController.getShippingLogsAjax);

// Tích hợp trực tiếp Giao Hàng Nhanh (GHN Express)
router.post('/shipping/ghn/create/:id', vanChuyenController.postCreateGHNOrder);
router.post('/shipping/ghn/sync/:id', vanChuyenController.postSyncGHNOrder);
router.get('/shipping/ghn/print/:id', vanChuyenController.getPrintGHNLabel);

export default router;
