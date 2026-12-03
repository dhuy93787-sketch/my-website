import express from 'express';
import { requireAdmin } from '../../middlewares/authMiddleware.js';

// Import các sub-routes chuyên trách đặt tên thuần Việt
import xacThucRoutes from './xacThucRoutes.js';
import tongQuanRoutes from './tongQuanRoutes.js';
import marketingRoutes from './marketingRoutes.js';
import sanPhamRoutes from './sanPhamRoutes.js';
import danhMucRoutes from './danhMucRoutes.js';
import donHangRoutes from './donHangRoutes.js';
import vanChuyenRoutes from './vanChuyenRoutes.js';
import khoHangRoutes from './khoHangRoutes.js';
import khuyenMaiRoutes from './khuyenMaiRoutes.js';
import nguoiDungRoutes from './nguoiDungRoutes.js';
import gopYRoutes from './gopYRoutes.js';
import Feedback from '../../models/gopY.js';
import Comment from '../../models/binhLuan.js';
import Order from '../../models/donHang.js';

const router = express.Router();

// 1. Phân hệ Xác thực & Đăng nhập Admin
router.use('/', xacThucRoutes);

// 2. Middleware bảo vệ toàn bộ các phân hệ Admin nội bộ
router.use(requireAdmin);

// Middleware nạp số lượng thông báo unread cho header của mọi trang Admin
router.use(async (req, res, next) => {
    try {
        const [unreadFeedback, unreadComments, unreadOrders, activeShipping] = await Promise.all([
            Feedback.countDocuments({ is_read: { $ne: true } }),
            Comment.countDocuments({ is_read: { $ne: true } }),
            Order.countDocuments({ $or: [{ is_admin_seen: false }, { trang_thai_donhang: 'cho_xu_ly' }] }),
            Order.countDocuments({
                trang_thai_van_chuyen: { $in: ['cho_lay_hang', 'da_lay_hang', 'dang_van_chuyen', 'dang_phan_cong', 'dang_giao'] },
                trang_thai_donhang: { $ne: 'da_huy' }
            })
        ]);
        res.locals.unreadFeedbackCount = unreadFeedback + unreadComments;
        res.locals.newOrdersCount = unreadOrders;
        res.locals.activeShippingCount = activeShipping;
    } catch (e) {
        res.locals.unreadFeedbackCount = 0;
    }
    next();
});

// 3. Phân hệ Tổng quan & Bảng điều khiển AI
router.use('/', tongQuanRoutes);

// 4. Phân hệ Marketing & Xu hướng
router.use('/', marketingRoutes);

// 5. Phân hệ Quản lý Sản phẩm Studio
router.use('/', sanPhamRoutes);

// 6. Phân hệ Quản lý Danh mục
router.use('/', danhMucRoutes);

// 7. Phân hệ Quản lý Đơn hàng & Hóa đơn
router.use('/', donHangRoutes);

// 8. Phân hệ Vận chuyển & Điều phối Logistics
router.use('/', vanChuyenRoutes);

// 9. Phân hệ Quản lý Kho hàng & Nhập kho
router.use('/', khoHangRoutes);

// 10. Phân hệ Quản lý Mã giảm giá (Coupons)
router.use('/', khuyenMaiRoutes);

// 11. Phân hệ Quản lý Thành viên & Phân quyền
router.use('/', nguoiDungRoutes);

// 12. Phân hệ Quản lý Góp ý & Bình luận Khách hàng
router.use('/', gopYRoutes);

export default router;
