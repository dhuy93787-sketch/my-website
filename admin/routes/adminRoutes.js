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
import Product from '../../models/sanPham.js';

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

// 13. API Thực Thi Lệnh Quản Trị Trực Tiếp Từ Trợ Lý AI Admin (Chỉ Admin đã xác thực mới gọi được)
router.post('/ai-execute', async (req, res) => {
    try {
        const { type, productIds = [], value = null } = req.body || {};
        const cleanIds = (Array.isArray(productIds) ? productIds : [])
            .map(id => (isNaN(id) ? id : Number(id)))
            .filter(Boolean);

        if (!type || cleanIds.length === 0) {
            return res.status(400).json({ success: false, message: 'Thiếu loại lệnh hoặc danh sách sản phẩm cần thực thi.' });
        }

        const targets = await Product.find({ _id: { $in: cleanIds } }).select('_id ten_sanpham gia so_luong_tong').lean();
        if (targets.length === 0) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm tương ứng trong kho.' });
        }
        const names = targets.map(t => t.ten_sanpham).join(', ');

        if (type === 'delete_products') {
            const del = await Product.deleteMany({ _id: { $in: cleanIds } });
            return res.json({
                success: true,
                message: `Đã xóa vĩnh viễn **${del.deletedCount} sản phẩm** theo lệnh của bạn: **${names}**.`
            });
        }

        if (type === 'hide_products') {
            const upd = await Product.updateMany({ _id: { $in: cleanIds } }, { $set: { trang_thai: 0 } });
            return res.json({
                success: true,
                message: `Đã ẩn **${upd.modifiedCount} sản phẩm** khỏi cửa hàng: **${names}**.`
            });
        }

        if (type === 'show_products') {
            const upd = await Product.updateMany({ _id: { $in: cleanIds } }, { $set: { trang_thai: 1 } });
            return res.json({
                success: true,
                message: `Đã mở bán lại **${upd.modifiedCount} sản phẩm**: **${names}**.`
            });
        }

        if (type === 'update_price') {
            const newPrice = Number(value);
            if (!newPrice || newPrice < 1000) {
                return res.status(400).json({ success: false, message: 'Mức giá mới không hợp lệ.' });
            }
            await Product.updateMany({ _id: { $in: cleanIds } }, { $set: { gia: newPrice } });
            return res.json({
                success: true,
                message: `Đã cập nhật giá bán mới **${newPrice.toLocaleString('vi-VN')}₫** cho: **${names}**.`
            });
        }

        if (type === 'update_stock') {
            const newQty = Math.max(0, parseInt(value, 10) || 0);
            await Product.updateMany({ _id: { $in: cleanIds } }, { $set: { so_luong_tong: newQty } });
            return res.json({
                success: true,
                message: `Đã cập nhật tồn kho thành **${newQty} sản phẩm** cho: **${names}**.`
            });
        }

        if (type === 'feature_products') {
            const flag = value === 0 || value === false ? 0 : 1;
            await Product.updateMany({ _id: { $in: cleanIds } }, { $set: { is_featured: flag } });
            return res.json({
                success: true,
                message: flag ? `Đã ghim nổi bật lên Trang Chủ: **${names}**.` : `Đã gỡ khỏi mục Nổi Bật: **${names}**.`
            });
        }

        return res.status(400).json({ success: false, message: `Lệnh "${type}" chưa được hỗ trợ.` });
    } catch (err) {
        console.error('[Admin AI Execute Error]:', err);
        return res.status(500).json({ success: false, message: 'Có lỗi xảy ra khi thực thi lệnh quản trị.' });
    }
});

export default router;
