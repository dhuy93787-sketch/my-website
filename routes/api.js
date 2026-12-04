import express from 'express';
import * as productController from '../controllers/sanPhamController.js';
import * as cartController from '../controllers/gioHangController.js';
import Coupon from '../models/khuyenMai.js';
import { sendRegisterOtpEmail } from '../utils/sendEmail.js';

const router = express.Router();

/**
 * 1. AI Stylist API (Đề xuất nón thông minh theo mô tả phong cách, khuôn mặt, ngân sách)
 */
router.get('/ai-stylist', productController.aiStylist);
router.post('/ai-stylist', productController.aiStylist);

/**
 * 2. Tìm kiếm nhanh Autocomplete (Gợi ý tức thì khi gõ từ khóa)
 */
router.get('/search', productController.searchAutocomplete);

/**
 * 3. Giỏ hàng AJAX (Thêm và cập nhật giỏ hàng không cần tải lại trang)
 */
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

        // Chuẩn hóa thuật ngữ nón thời trang & định dạng chữ hoa đầu từ (Title Case)
        if (translated) {
            translated = translated
                .replace(/\bhood\b/gi, 'Cap')
                .replace(/\bconical hat\b/gi, 'Cap')
                .replace(/\bhat\b/gi, 'Cap')
                .replace(/\bhats\b/gi, 'Caps');

            // Viết hoa chữ cái đầu mỗi từ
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

/**
 * 5. API Gửi Mã Xác Thực OTP tới bất kỳ email nào nhập trên web
 */
router.all('/send-otp', async (req, res) => {
    try {
        const email = (req.body?.email || req.query?.email || '').trim().toLowerCase();
        if (!email || !email.includes('@')) {
            return res.status(400).json({ success: false, message: 'Vui lòng cung cấp địa chỉ email hợp lệ' });
        }

        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const ho_ten = req.body?.ho_ten || req.query?.ho_ten || 'Quý khách';

        const result = await sendRegisterOtpEmail({ email, ho_ten, otp });

        if (result.success) {
            return res.json({
                success: true,
                message: `Đã gửi mã xác thực tới ${email}`,
                recipient: email,
                otp: otp
            });
        } else {
            return res.status(500).json({
                success: false,
                message: result.message || result.error || 'Không thể gửi email'
            });
        }
    } catch (error) {
        console.error('Lỗi API gửi OTP:', error);
        return res.status(500).json({ success: false, message: error.message });
    }
});

/**
 * 6. API Tự động lưu & áp dụng Voucher trúng thưởng từ Vòng Quay May Mắn vào phiên thanh toán
 */
router.post('/spin-claim', async (req, res) => {
    try {
        if (!req.session || !req.session.user) {
            return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để nhận thưởng' });
        }

        const validAmounts = [10000, 20000, 50000, 100000, 200000];
        const amount = Number(req.body?.amount);
        if (!validAmounts.includes(amount)) {
            return res.status(400).json({ success: false, message: 'Mức thưởng không hợp lệ' });
        }

        const code = `VONGQUAY_${amount / 1000}K`;
        req.session.coupon = {
            ma_giam_gia: code,
            loai: 'so_tien',
            muc_giam: amount,
            gia_tri_toi_thieu: 0,
            is_spin_reward: true
        };
        req.session.discount = amount;
        req.session.save(() => {
            res.json({ success: true, code, discount: amount });
        });
    } catch (error) {
        console.error('Lỗi lưu phần thưởng vòng quay:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

export default router;
