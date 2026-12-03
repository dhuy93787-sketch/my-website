import express from 'express';
import * as donHangController from '../controllers/donHangController.js';

const router = express.Router();

// Quản lý đơn hàng & In hóa đơn
router.get('/orders/sync-payos', donHangController.syncAllPayOSOrders);
router.get('/orders', donHangController.getOrders);
router.get('/orders/:id/sync-payos', donHangController.syncSinglePayOSOrder);
router.post('/orders/:id/sync-payos', donHangController.syncSinglePayOSOrder);
router.get('/orders/:id', donHangController.getOrderDetail);
router.post('/orders/:id/status', donHangController.postUpdateOrderStatus);
router.get('/orders/:id/delete', donHangController.deleteOrder);
router.get('/orders/:id/invoice', donHangController.printInvoice);

export default router;
