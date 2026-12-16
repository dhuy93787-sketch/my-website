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
import StockHistory from '../../models/khoHang.js';
import User from '../../models/nguoiDung.js';
import { authLimiter } from '../../middlewares/securityMiddleware.js';
import { translateTextToEn } from '../../utils/translateToEn.js';
import { invalidateAiCatalogCache } from '../../controllers/sanPhamController.js';
import { buildBoutiqueSlug, getProductUrl } from '../../utils/productUrl.js';
import { setOrderingState } from '../../utils/storeSettings.js';
import { executeAdvancedAdminAction } from '../../utils/aiIntelligence.js';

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

// 12.5. Đổi mật khẩu & Tên đăng nhập Quản trị viên (Admin)
router.get('/change-password', async (req, res) => {
    try {
        const adminSession = req.session.adminUser;
        const currentAdmin = await User.findById(adminSession._id || adminSession.id).lean() || adminSession;
        const success = req.session.admin_pw_success || null;
        const error = req.session.admin_pw_error || null;
        delete req.session.admin_pw_success;
        delete req.session.admin_pw_error;

        res.render('doiMatKhauAdmin', {
            title: 'Đổi mật khẩu Admin — Châu Anh',
            activeTab: 'change-password',
            currentAdmin,
            success,
            error
        });
    } catch (e) {
        console.error('Lỗi tải trang đổi mật khẩu admin:', e);
        res.redirect('/admin');
    }
});

router.post('/change-password', authLimiter, async (req, res) => {
    try {
        const adminSession = req.session.adminUser;
        const { current_password, new_email, new_password, confirm_password } = req.body || {};

        if (typeof current_password !== 'string' || typeof new_password !== 'string' || typeof confirm_password !== 'string') {
            req.session.admin_pw_error = 'Dữ liệu không hợp lệ. Vui lòng thử lại!';
            return req.session.save(() => res.redirect('/admin/change-password'));
        }

        const adminDoc = await User.findById(adminSession._id || adminSession.id);
        if (!adminDoc) {
            req.session.admin_pw_error = 'Không tìm thấy tài khoản quản trị trong cơ sở dữ liệu!';
            return req.session.save(() => res.redirect('/admin/change-password'));
        }

        if (!adminDoc.comparePassword(current_password)) {
            req.session.admin_pw_error = 'Mật khẩu hiện tại không chính xác!';
            return req.session.save(() => res.redirect('/admin/change-password'));
        }

        if (new_password.length < 8) {
            req.session.admin_pw_error = 'Mật khẩu mới phải có ít nhất 8 ký tự!';
            return req.session.save(() => res.redirect('/admin/change-password'));
        }

        const weakList = ['admin123', '12345678', 'password', '123456789', 'qwerty123'];
        if (weakList.includes(new_password.toLowerCase())) {
            req.session.admin_pw_error = 'Mật khẩu quá yếu và dễ đoán. Vui lòng chọn mật khẩu mạnh hơn!';
            return req.session.save(() => res.redirect('/admin/change-password'));
        }

        if (new_password !== confirm_password) {
            req.session.admin_pw_error = 'Xác nhận mật khẩu mới không khớp!';
            return req.session.save(() => res.redirect('/admin/change-password'));
        }

        // Cập nhật tên đăng nhập / email nếu có thay đổi
        const cleanedEmail = typeof new_email === 'string' ? new_email.trim().toLowerCase() : '';
        if (cleanedEmail && cleanedEmail !== (adminDoc.email || '').toLowerCase()) {
            const existed = await User.findOne({ email: cleanedEmail, _id: { $ne: adminDoc._id } }).lean();
            if (existed) {
                req.session.admin_pw_error = 'Tên đăng nhập / Email này đã được tài khoản khác sử dụng!';
                return req.session.save(() => res.redirect('/admin/change-password'));
            }
            adminDoc.email = cleanedEmail;
        }

        adminDoc.password_hash = User.hashPassword(new_password);
        await adminDoc.save();

        // Đồng bộ lại session quản trị hiện tại
        req.session.adminUser.email = adminDoc.email;
        req.session.admin_pw_success = 'Đổi mật khẩu quản trị thành công! Từ giờ mật khẩu cũ sẽ không còn đăng nhập được trên bất kỳ thiết bị nào.';
        return req.session.save(() => res.redirect('/admin/change-password'));
    } catch (e) {
        console.error('Lỗi đổi mật khẩu admin:', e);
        req.session.admin_pw_error = 'Đã có lỗi xảy ra khi cập nhật mật khẩu. Vui lòng thử lại!';
        return req.session.save(() => res.redirect('/admin/change-password'));
    }
});

// 12.6. Bật / Tắt Xác thực 2 lớp (2FA Email OTP) & Email nhận cảnh báo đăng nhập Admin
router.post('/security-2fa', authLimiter, async (req, res) => {
    try {
        const adminSession = req.session.adminUser;
        const { two_factor_email, two_factor_enabled } = req.body || {};
        const adminDoc = await User.findById(adminSession._id || adminSession.id);
        if (!adminDoc) {
            req.session.admin_pw_error = 'Không tìm thấy tài khoản quản trị!';
            return req.session.save(() => res.redirect('/admin/change-password'));
        }

        const cleanEmail = typeof two_factor_email === 'string' ? two_factor_email.trim().toLowerCase() : '';
        const enable2FA = two_factor_enabled === 'on' || two_factor_enabled === 'true' || two_factor_enabled === '1';

        if (enable2FA && (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail))) {
            req.session.admin_pw_error = 'Vui lòng nhập một địa chỉ Gmail / Email hợp lệ để nhận mã OTP 2FA!';
            return req.session.save(() => res.redirect('/admin/change-password'));
        }

        adminDoc.two_factor_email = cleanEmail;
        adminDoc.two_factor_enabled = enable2FA;
        await adminDoc.save();

        req.session.admin_pw_success = enable2FA
            ? `Đã BẬT bảo mật 2 lớp (2FA OTP qua Email ${cleanEmail}) & cảnh báo đăng nhập thành công!`
            : `Đã cập nhật cấu hình bảo mật (Email cảnh báo: ${cleanEmail || 'Mặc định hệ thống'}).`;
        return req.session.save(() => res.redirect('/admin/change-password'));
    } catch (e) {
        console.error('Lỗi cập nhật 2FA Admin:', e);
        req.session.admin_pw_error = 'Không thể cập nhật cấu hình 2FA. Vui lòng thử lại!';
        return req.session.save(() => res.redirect('/admin/change-password'));
    }
});

// 13. API Thực Thi Lệnh Quản Trị Trực Tiếp Từ Trợ Lý AI Admin (Chỉ Admin đã xác thực mới gọi được)
router.post('/ai-execute', async (req, res) => {
    res.on('finish', () => { if (res.statusCode < 400) invalidateAiCatalogCache(); });
    try {
        const { type, productIds = [], value = null, productData = null } = req.body || {};

        if (['confirm_orders', 'create_coupon', 'toggle_coupon', 'delete_coupon', 'flash_sale', 'clear_sale', 'mark_reviews_read', 'delete_reviews'].includes(type)) {
            const allProds = await Product.find({}).lean();
            const resultMsg = await executeAdvancedAdminAction(req.body, allProds, req.session?.adminUser?.ho_ten || 'Admin Châu Anh');
            return res.json({
                success: Boolean(resultMsg),
                message: resultMsg || 'Không thể thực thi lệnh quản trị này.'
            });
        }

        if (type === 'pause_ordering' || type === 'resume_ordering') {
            const wantEnable = type === 'resume_ordering';
            const updated = await setOrderingState({
                enabled: wantEnable,
                customMessageVi: typeof value === 'string' ? value : '',
                updatedBy: req.session?.adminUser?.ho_ten || 'Admin Châu Anh'
            });
            return res.json({
                success: true,
                message: wantEnable
                    ? 'Đã mở lại chức năng nhận đặt hàng trên toàn cửa hàng Châu Anh.'
                    : `Đã tạm khóa nhận đặt hàng (khách vẫn xem sản phẩm bình thường). Thông báo: "${updated.messageVi}"`
            });
        }

        // Hỗ trợ đăng sản phẩm mới trực tiếp từ Trợ lý AI Admin (tự soạn ghi chú & màu sắc)
        if (type === 'create_product' && productData && productData.ten_sanpham) {
            const newId = Date.now();
            const tenVi = String(productData.ten_sanpham).trim();
            const slugBase = tenVi.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
            const rawColors = Array.isArray(productData.danh_sach_mau) && productData.danh_sach_mau.length
                ? productData.danh_sach_mau.map(c => String(c).trim()).filter(Boolean)
                : String(productData.mau_sac || 'Đỏ Đô, Đen').split(/[,;\/]+/).map(c => c.trim()).filter(Boolean);
            const finalColors = rawColors.length ? rawColors : ['Đỏ Đô'];
            const gia = Math.max(1000, Number(productData.gia) || 890000);
            const giaNhap = Math.max(0, Number(productData.gia_nhap) || Math.round(gia * 0.55));
            const qty = Math.max(0, parseInt(productData.so_luong_tong, 10) || 20);
            const moTaVi = String(productData.mo_ta || '').trim();
            const tenEn = String(productData.ten_sanpham_en || '').trim() || await translateTextToEn(tenVi);
            const moTaEn = String(productData.mo_ta_en || '').trim() || (moTaVi ? await translateTextToEn(moTaVi) : '');
            const mainImg = String(productData.hinh_anh || 'chauanh_p1_1.jpg').trim();

            const created = await Product.create({
                _id: newId,
                ten_sanpham: tenVi,
                ten_sanpham_en: tenEn,
                slug: buildBoutiqueSlug(tenVi, newId),
                gia,
                gia_nhap: giaNhap,
                danhmuc_id: isNaN(productData.danhmuc_id) ? (productData.danhmuc_id || 1) : Number(productData.danhmuc_id),
                chat_lieu: String(productData.chat_lieu || 'Thiết kế Châu Anh').trim(),
                thuong_hieu: 'Châu Anh',
                mau_sac: finalColors.join(', '),
                danh_sach_mau: finalColors,
                kich_thuoc: String(productData.kich_thuoc || 'S, M, L').trim(),
                so_luong_tong: qty,
                mo_ta: moTaVi,
                mo_ta_en: moTaEn,
                hinh_anh: mainImg,
                hinh_anh_phu: [],
                video_sanpham: '',
                is_featured: productData.is_featured === 0 ? 0 : 1,
                trang_thai: 1,
                created_at: new Date()
            });

            if (qty > 0) {
                await StockHistory.create({
                    sanpham_id: newId,
                    ten_sanpham: tenVi,
                    hinh_anh: mainImg,
                    so_luong_nhap: qty,
                    loai: 'nhap',
                    gia_nhap: giaNhap,
                    nha_cung_cap: 'Trợ lý AI Admin',
                    ghi_chu: 'Đăng sản phẩm mới qua AI Admin',
                    nguoi_nhap: req.session.adminUser?.ho_ten || 'Admin Châu Anh'
                }).catch(() => {});
            }

            return res.json({
                success: true,
                message: `Đã đăng thành công sản phẩm mới **${created.ten_sanpham}** (${gia.toLocaleString('vi-VN')}₫ • Màu: ${finalColors.join(', ')} • Kho: ${qty}). Bạn có thể bấm nút bên dưới để bổ sung thêm ảnh phụ hoặc video!`,
                createdProduct: {
                    _id: created._id,
                    ten_sanpham: created.ten_sanpham,
                    gia,
                    mau_sac: finalColors.join(', '),
                    kich_thuoc: created.kich_thuoc,
                    so_luong: qty,
                    hinh_anh: mainImg,
                    adminUrl: `/admin/products/edit/${created._id}`,
                    storeUrl: getProductUrl(created)
                }
            });
        }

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
