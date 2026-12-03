import express from 'express';
import * as khuyenMaiController from '../controllers/khuyenMaiController.js';

const router = express.Router();

// Quản lý mã giảm giá (Coupon)
router.get('/coupons', khuyenMaiController.getCoupons);
router.post('/coupons/add', khuyenMaiController.postAddCoupon);
router.get('/coupons/delete/:id', khuyenMaiController.deleteCoupon);

export default router;
