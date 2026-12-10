import express from 'express';
import * as productController from '../controllers/sanPhamController.js';
import * as cartController from '../controllers/gioHangController.js';
import Coupon from '../models/khuyenMai.js';
import { aiLimiter, apiLimiter } from '../middlewares/securityMiddleware.js';

const router = express.Router();
router.use(apiLimiter);

/**
 * 1. Trợ lý AI Chat tư vấn size số, cân nặng & sản phẩm trực tiếp theo kho Châu Anh
 */
router.post('/ai-chat', aiLimiter, productController.aiChatAssistant);
router.get('/ai-chat', aiLimiter, productController.aiChatAssistant);
router.get('/ai-stylist', aiLimiter, productController.aiStylist);
router.post('/ai-stylist', aiLimiter, productController.aiStylist);

/**
 * 2. Tìm kiếm nhanh Autocomplete (Gợi ý tức thì khi gõ từ khóa)
 */
router.get('/search', productController.searchAutocomplete);

/**
 * 3. Giỏ hàng AJAX (Lấy, thêm và cập nhật giỏ hàng không cần tải lại trang)
 */
router.get('/cart', cartController.getCartJson);
router.post('/cart/add', cartController.addToCart);
router.post('/cart/update', cartController.updateCart);

/**
 * 3.1. API Gợi ý Voucher phù hợp với đơn hàng
 * Chỉ hiển thị những voucher đang có hiệu lực và giá trị đơn hàng thỏa mãn điều kiện tối thiểu
 * Nếu giá đơn hàng không hợp lý / không đủ điều kiện thì trả về mảng rỗng []
 */
router.get('/coupons', async (req, res) => {
    try {
        const subtotal = parseFloat(req.query.subtotal || req.session?.cart?.reduce((sum, item) => sum + (item.gia * item.so_luong), 0) || 0);
        const now = new Date();

        // Tìm các voucher đang mở, chưa hết hạn và đã đến ngày bắt đầu
        const activeCoupons = await Coupon.find({
            trang_thai: 1,
            ngay_ket_thuc: { $gte: now },
            $or: [
                { ngay_bat_dau: { $exists: false } },
                { ngay_bat_dau: null },
                { ngay_bat_dau: { $lte: now } }
            ]
        }).sort({ gia_tri_toi_thieu: 1 }).lean();

        // Lọc tùy theo giá cả đơn hàng: chỉ voucher có gia_tri_toi_thieu <= subtotal
        // Nếu giá đơn hàng không đủ điều kiện của voucher nào thì không hiển thị voucher nào
        const eligibleCoupons = activeCoupons.filter(c => {
            const min = parseFloat(c.gia_tri_toi_thieu?.toString() || 0);
            return subtotal >= min;
        }).map(c => ({
            ma_giam_gia: c.ma_giam_gia,
            muc_giam: parseFloat(c.muc_giam?.toString() || 0),
            loai: c.loai,
            gia_tri_toi_thieu: parseFloat(c.gia_tri_toi_thieu?.toString() || 0),
            ngay_ket_thuc: c.ngay_ket_thuc
        }));

        return res.json({
            success: true,
            subtotal,
            coupons: eligibleCoupons
        });
    } catch (error) {
        console.error('Lỗi API coupons:', error);
        return res.status(500).json({ success: false, coupons: [] });
    }
});

/**
 * 4. API Dịch Thuật Đa Ngôn Ngữ (Tiếng Việt -> Tiếng Anh)
 * Tự động dịch tên và mô tả sản phẩm sang tiếng Anh phục vụ giao diện đa ngữ
 */
router.all('/translate', async (req, res) => {
    try {
        const text = (req.query.text || req.query.q || req.body.text || '').trim();
        if (!text) {
            return res.json({ success: true, translation: '' });
        }

        let translated = '';

        // Phương án 1: Gọi Google Translate API
        try {
            const gRes = await fetch(`https://translate.googleapis.com/translate_a/t?client=dict-chrome-ex&sl=vi&tl=en&q=${encodeURIComponent(text)}`);
            const gData = await gRes.json();
            if (Array.isArray(gData) && gData[0]) {
                translated = typeof gData[0] === 'string' ? gData[0] : (gData[0][0] || '');
            }
        } catch (e) {
            console.warn('Google Translate API error:', e.message);
        }

        // Phương án dự phòng 2: Gọi MyMemory Translation API
        if (!translated) {
            try {
                const mRes = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=vi|en`);
                const mData = await mRes.json();
                if (mData?.responseData?.translatedText) {
                    translated = mData.responseData.translatedText;
                }
            } catch (e) {
                console.warn('MyMemory fallback error:', e.message);
            }
        }

        // Định dạng chữ hoa đầu từ (Title Case) cho bản dịch tiếng Anh
        if (translated) {
            translated = translated
                .split(' ')
                .filter(Boolean)
                .map(w => w.charAt(0).toUpperCase() + w.slice(1))
                .join(' ');
        }

        return res.json({
            success: true,
            original: text,
            translation: translated || text
        });
    } catch (error) {
        console.error('Lỗi khi dịch thuật:', error);
        return res.status(500).json({ success: false, translation: '', error: error.message });
    }
});

// Đã gỡ bỏ /api/send-otp (lỗ hổng spam mail & lộ mã OTP) và /api/spin-claim (chức năng cũ đã bỏ) để bảo mật Production.

export default router;
