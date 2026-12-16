import express from 'express';
import * as homeController from '../controllers/trangChuController.js';
import * as productController from '../controllers/sanPhamController.js';
import * as cartController from '../controllers/gioHangController.js';
import * as orderController from '../controllers/donHangController.js';
import * as authController from '../controllers/xacThucController.js';
import * as feedbackController from '../controllers/phanHoiController.js';
import { requireAuth, requireGuest } from '../middlewares/authMiddleware.js';
import { authLimiter, otpLimiter } from '../middlewares/securityMiddleware.js';
import { upload } from '../middlewares/upload.js';

const router = express.Router();

// ==========================================
// 1. TRANG CHỦ & CÁC TRANG NỘI DUNG TĨNH
// ==========================================
router.get('/', homeController.getHome);
router.get('/gioithieu', homeController.getAbout);
router.get('/policy', homeController.getPolicy);

// ==========================================
// 2. DANH MỤC, CHI TIẾT SẢN PHẨM & AI STYLIST
// ==========================================
router.get('/sanpham', productController.getProducts);
router.get('/sanphamchitiet/:id', productController.getProductDetail);
router.get('/sanphamchitiet', productController.getProductDetail); // Hỗ trợ query params ?id=...
router.get('/san-pham/:id', productController.getProductDetail);   // Alias chuẩn Boutique tiếng Việt
router.post('/comment', productController.postComment);
router.get('/ai-stylist', productController.aiStylist);

// ==========================================
// 3. GIỎ HÀNG & MÃ KHUYẾN MÃI
// ==========================================
router.get('/giohang', cartController.getCart);
router.get('/cart', cartController.getCart);
router.post('/cart/add', cartController.addToCart);
router.post('/cart/update', cartController.updateCart);
router.get('/cart/remove/:index', cartController.removeFromCart);
router.post('/cart/coupon', cartController.applyCoupon);

// ==========================================
// 4. THANH TOÁN, ĐẶT HÀNG & THEO DÕI ĐƠN
// ==========================================
router.get('/order', orderController.getCheckout);
router.post('/order', orderController.placeOrder);
router.get('/success', orderController.getSuccess);
router.post('/upload-payment', upload.single('payment_proof'), orderController.uploadPaymentProof);
router.get('/my-orders', requireAuth, orderController.getMyOrders);
router.post('/my-orders/cancel/:id', requireAuth, orderController.cancelOrder);
router.post('/order/cancel/:id', requireAuth, orderController.cancelOrder);
router.post('/my-orders/reorder/:id', requireAuth, orderController.reorderOrder);

// ==========================================
// 5. CỔNG THANH TOÁN PAYOS (VIETQR ONLINE)
// ==========================================
router.get('/payos/success', orderController.getPayOSSuccess);
router.get('/payos/cancel', orderController.getPayOSCancel);
router.get('/payos/pay/:orderId', orderController.continuePayOSPayment);
router.post('/payos/webhook', orderController.handlePayOSWebhook);
router.post('/ghn/webhook', orderController.handleGHNWebhook);

// ==========================================
// 6. GÓP Ý & ĐÁNH GIÁ TRẢI NGHIỆM
// ==========================================
router.get('/feedback', feedbackController.getFeedback);
router.post('/feedback', upload.single('feedback_image'), feedbackController.postFeedback);

// ==========================================
// 7. XÁC THỰC TÀI KHOẢN (ĐĂNG NHẬP, ĐĂNG KÝ, QUÊN MẬT KHẨU — CÓ CHỐNG BRUTE-FORCE & SPAM)
// ==========================================
router.get('/login', requireGuest, authController.getLogin);
router.post('/login', requireGuest, authLimiter, authController.postLogin);
router.get('/registration', requireGuest, authController.getRegister);
router.post('/registration', requireGuest, authLimiter, authController.postRegister);
router.get('/verify-otp', requireGuest, authController.getVerifyOtp);
router.post('/verify-otp', requireGuest, authLimiter, authController.postVerifyOtp);
router.post('/resend-otp', requireGuest, otpLimiter, authController.resendOtp);
router.get('/resend-otp', requireGuest, otpLimiter, authController.resendOtp);
router.get('/logout', authController.logout);
router.get('/forgetpassword', authController.getForgotPassword);
router.post('/forgetpassword', otpLimiter, authController.postForgotPassword);
router.get('/resetpassword', authController.getResetPassword);
router.post('/resetpassword', authLimiter, authController.postResetPassword);

export default router;
