import express from 'express';
import * as khoHangController from '../controllers/khoHangController.js';

const router = express.Router();

// Quản lý kho hàng & Lịch sử biến động
router.get('/inventory', khoHangController.getInventory);
router.get('/inventory/history', khoHangController.getInventoryHistory);
router.post('/inventory/import', khoHangController.postImportStock);

export default router;
