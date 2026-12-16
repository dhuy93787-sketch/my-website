import Order from '../models/donHang.js';
import Coupon from '../models/khuyenMai.js';
import Product from '../models/sanPham.js';
import Comment from '../models/binhLuan.js';
import Feedback from '../models/gopY.js';
import { extractBoutiqueHash } from './productUrl.js';

// Cache nhẹ 25 giây cho danh sách Voucher đang hoạt động để khách chat không bị trễ DB
let activeCouponsCache = {
    items: null,
    expiresAt: 0
};

export function invalidateAiCouponsCache() {
    activeCouponsCache.expiresAt = 0;
}

const ORDER_STATUS_VI = {
    cho_xu_ly: 'Chờ xác nhận',
    da_xac_nhan: 'Đã xác nhận — Đang chuẩn bị hàng',
    dang_giao: 'Đang giao hàng',
    hoan_thanh: 'Giao thành công',
    doi_tra: 'Đổi / Trả hàng',
    da_huy: 'Đã hủy'
};

const ORDER_STATUS_EN = {
    cho_xu_ly: 'Pending confirmation',
    da_xac_nhan: 'Confirmed — Preparing order',
    dang_giao: 'Out for delivery',
    hoan_thanh: 'Delivered',
    doi_tra: 'Return / Exchange',
    da_huy: 'Cancelled'
};

const PAY_STATUS_VI = {
    chua_thanh_toan: 'Chưa thanh toán (COD / Chờ TT)',
    da_thanh_toan: 'Đã thanh toán ✓',
    cho_xac_nhan: 'Chờ xác nhận chuyển khoản',
    cho_hoan_tien: 'Đang xử lý hoàn tiền',
    da_hoan_tien: 'Đã hoàn tiền'
};

const SHIP_STATUS_VI = {
    cho_lay_hang: 'Chờ đơn vị vận chuyển lấy hàng',
    da_lay_hang: 'Đơn vị vận chuyển đã lấy hàng',
    dang_van_chuyen: 'Đang luân chuyển giữa các bưu cục',
    dang_phan_cong: 'Đang phân công bưu tá giao',
    dang_giao: 'Bưu tá đang giao đến bạn',
    da_giao: 'Đã giao thành công',
    that_bai: 'Giao chưa thành công (sẽ giao lại)',
    hoan_hang: 'Đang hoàn hàng về kho'
};

/**
 * Lấy danh sách Voucher đang còn hiệu lực (có cache RAM 25 giây)
 */
export async function getActiveCouponsForAi(forceRefresh = false) {
    const nowMs = Date.now();
    if (!forceRefresh && activeCouponsCache.items && nowMs < activeCouponsCache.expiresAt) {
        return activeCouponsCache.items;
    }

    try {
        const now = new Date();
        const raw = await Coupon.find({
            trang_thai: 1,
            ngay_ket_thuc: { $gte: now },
            $or: [
                { ngay_bat_dau: { $exists: false } },
                { ngay_bat_dau: null },
                { ngay_bat_dau: { $lte: now } }
            ]
        }).sort({ gia_tri_toi_thieu: 1 }).lean();

        const formatted = raw.map(c => {
            const mucGiam = parseFloat(c.muc_giam?.toString() || 0);
            const minOrder = parseFloat(c.gia_tri_toi_thieu?.toString() || 0);
            const exp = c.ngay_ket_thuc ? new Date(c.ngay_ket_thuc) : null;
            const expStr = exp
                ? `${String(exp.getDate()).padStart(2, '0')}/${String(exp.getMonth() + 1).padStart(2, '0')}/${exp.getFullYear()}`
                : '';
            return {
                code: c.ma_giam_gia,
                loai: c.loai,
                muc_giam: mucGiam,
                gia_tri_toi_thieu: minOrder,
                han_dung: expStr,
                label_vi: c.loai === 'phan_tram'
                    ? `Giảm ${mucGiam}%${minOrder > 0 ? ` (đơn từ ${minOrder.toLocaleString('vi-VN')}₫)` : ' (mọi đơn hàng)'}`
                    : `Giảm ${mucGiam.toLocaleString('vi-VN')}₫${minOrder > 0 ? ` (đơn từ ${minOrder.toLocaleString('vi-VN')}₫)` : ' (mọi đơn hàng)'}`,
                label_en: c.loai === 'phan_tram'
                    ? `${mucGiam}% OFF${minOrder > 0 ? ` (orders from ${minOrder.toLocaleString('vi-VN')}₫)` : ''}`
                    : `${mucGiam.toLocaleString('vi-VN')}₫ OFF${minOrder > 0 ? ` (orders from ${minOrder.toLocaleString('vi-VN')}₫)` : ''}`
            };
        });

        activeCouponsCache = {
            items: formatted,
            expiresAt: nowMs + 25000
        };
        return formatted;
    } catch (err) {
        return [];
    }
}

/**
 * Nhận diện sản phẩm khách đang mở xem trên trình duyệt dựa vào đường dẫn currentPath
 */
export function resolveViewingProductFromPath(currentPath = '', allProducts = []) {
    if (!currentPath || typeof currentPath !== 'string' || !Array.isArray(allProducts) || !allProducts.length) {
        return null;
    }
    const cleanPath = currentPath.split('?')[0].split('#')[0].trim();
    const match = cleanPath.match(/\/(?:sanphamchitiet|san-pham)\/([^\/]+)/i);
    if (!match || !match[1]) return null;

    const param = decodeURIComponent(match[1]).trim();
    const hash = extractBoutiqueHash(param);

    return allProducts.find(p => {
        if (p.slug && p.slug.toLowerCase() === param.toLowerCase()) return true;
        if (hash && p.slug && p.slug.toLowerCase().endsWith(hash.toLowerCase())) return true;
        if (String(p._id) === param) return true;
        return false;
    }) || null;
}

/**
 * Tra cứu đơn hàng bảo mật cho Khách hàng ngay trong khung Chat
 * - Nếu đã đăng nhập: tự lấy tối đa 3 đơn gần nhất của chính tài khoản đó (hoặc đơn khớp mã nếu khách gõ mã).
 * - Nếu chưa đăng nhập: yêu cầu khớp CẢ mã đơn (VD: DH...) VÀ số điện thoại nhận hàng (hoặc 4 số cuối SĐT) để bảo mật thông tin cá nhân.
 */
export async function lookupCustomerOrdersForAi({ req, message = '', isEn = false }) {
    const lower = message.toLowerCase();
    const codeMatch = message.match(/\b(DH[A-Z0-9\-]{4,20}|CA[A-Z0-9\-]{4,20})\b/i);
    const phoneMatch = message.replace(/[\s.\-]/g, '').match(/(?:0|\+84)\d{8,10}|\b\d{4}\b/);

    const isAskingOrder =
        Boolean(codeMatch) ||
        /đơn hàng|don hang|đơn của tôi|don cua toi|đơn của mình|don cua minh|kiểm tra đơn|kiem tra don|tra cứu đơn|tra cuu don|giao tới đâu|giao toi dau|bao giờ giao|bao gio giao|tình trạng đơn|tinh trang don|my order|track order|order status/i.test(lower);

    if (!isAskingOrder) {
        return { isAskingOrder: false, orders: [], contextNote: '', needPhoneVerification: false };
    }

    const formatOrderCard = (o) => {
        const itemsSummary = (o.san_pham || [])
            .slice(0, 3)
            .map(it => `${it.ten_sanpham} (x${it.so_luong || 1}${it.kich_thuoc ? ', ' + it.kich_thuoc : ''})`)
            .join(', ');
        const createdDate = o.created_at ? new Date(o.created_at) : null;
        const dateStr = createdDate
            ? `${String(createdDate.getDate()).padStart(2, '0')}/${String(createdDate.getMonth() + 1).padStart(2, '0')}/${createdDate.getFullYear()}`
            : '';
        return {
            ma_donhang: o.ma_donhang,
            trang_thai_key: o.trang_thai_donhang,
            trang_thai: isEn ? (ORDER_STATUS_EN[o.trang_thai_donhang] || o.trang_thai_donhang) : (ORDER_STATUS_VI[o.trang_thai_donhang] || o.trang_thai_donhang),
            thanh_toan: PAY_STATUS_VI[o.trang_thai_tt] || o.trang_thai_tt,
            van_chuyen: SHIP_STATUS_VI[o.trang_thai_van_chuyen] || o.trang_thai_van_chuyen || 'Đang cập nhật',
            ma_van_don: o.ma_van_don || '',
            tong_thanh_toan: Number(o.tong_thanh_toan || 0),
            san_pham_tom_tat: itemsSummary,
            ngay_dat: dateStr
        };
    };

    const user = req.session?.user;
    if (user && (user._id !== undefined || user.email)) {
        const userFilter = {
            $or: [
                { user_id: user._id },
                ...(isNaN(user._id) ? [] : [{ user_id: Number(user._id) }]),
                ...(user.email ? [{ email: user.email }] : [])
            ]
        };
        if (codeMatch) {
            userFilter.ma_donhang = new RegExp(`^${codeMatch[1]}$`, 'i');
        }
        const orders = await Order.find(userFilter).sort({ created_at: -1 }).limit(3).lean();
        const cards = orders.map(formatOrderCard);
        const contextNote = cards.length
            ? `ĐƠN HÀNG THỰC TẾ CỦA KHÁCH ĐANG ĐĂNG NHẬP:\n` + cards.map(c => `- Mã đơn #${c.ma_donhang} (${c.ngay_dat}): Trạng thái [${c.trang_thai}] | Vận chuyển: ${c.van_chuyen}${c.ma_van_don ? ' (MVĐ: ' + c.ma_van_don + ')' : ''} | Thanh toán: ${c.thanh_toan} | Tổng: ${c.tong_thanh_toan.toLocaleString('vi-VN')}đ | Món: ${c.san_pham_tom_tat}`).join('\n')
            : `Khách đang đăng nhập nhưng hiện chưa có đơn hàng nào${codeMatch ? ` khớp mã ${codeMatch[1]}` : ''} trên hệ thống.`;
        return { isAskingOrder: true, orders: cards, contextNote, needPhoneVerification: false };
    }

    // Khách vãng lai chưa đăng nhập -> cần cả Mã đơn + SĐT để xác thực bảo mật
    if (codeMatch) {
        const order = await Order.findOne({ ma_donhang: new RegExp(`^${codeMatch[1]}$`, 'i') }).lean();
        if (!order) {
            return {
                isAskingOrder: true,
                orders: [],
                contextNote: `Khách tra cứu mã đơn ${codeMatch[1]} nhưng mã đơn này không tồn tại trên hệ thống.`,
                needPhoneVerification: false
            };
        }
        const orderDigits = String(order.dien_thoai || '').replace(/\D/g, '');
        const inputDigits = phoneMatch ? phoneMatch[0].replace(/\D/g, '') : '';
        const phoneVerified = inputDigits.length >= 4 && orderDigits.endsWith(inputDigits.slice(-4));
        if (!phoneVerified) {
            return {
                isAskingOrder: true,
                orders: [],
                contextNote: `Khách chưa đăng nhập và hỏi mã đơn #${order.ma_donhang} nhưng chưa cung cấp đúng SĐT đặt hàng. Hãy nhắc khách đăng nhập tài khoản hoặc nhắn kèm 4 số cuối SĐT nhận hàng cùng mã đơn #${order.ma_donhang} để bảo mật thông tin.`,
                needPhoneVerification: true
            };
        }
        const card = formatOrderCard(order);
        return {
            isAskingOrder: true,
            orders: [card],
            contextNote: `ĐƠN HÀNG TRA CỨU ĐÃ XÁC THỰC SĐT:\n- Mã đơn #${card.ma_donhang} (${card.ngay_dat}): Trạng thái [${card.trang_thai}] | Vận chuyển: ${card.van_chuyen} | Thanh toán: ${card.thanh_toan} | Tổng: ${card.tong_thanh_toan.toLocaleString('vi-VN')}đ | Món: ${card.san_pham_tom_tat}`,
            needPhoneVerification: false
        };
    }

    return {
        isAskingOrder: true,
        orders: [],
        contextNote: 'Khách chưa đăng nhập và muốn kiểm tra đơn hàng. Hãy hướng dẫn khách Đăng nhập tài khoản (nút góc trên) hoặc nhắn Mã đơn hàng kèm SĐT nhận hàng (VD: "Kiểm tra đơn DH123456 SĐT 0912...") để mình tra cứu ngay.',
        needPhoneVerification: true
    };
}

/**
 * Tổng hợp bức tranh điều hành thời gian thực cho CEO / Admin AI:
 * - So sánh Hôm nay vs Hôm qua
 * - Đơn mới chờ xác nhận (cho_xu_ly / cho_xac_nhan)
 * - Cảnh báo sản phẩm sắp cháy hàng (tồn <= 5) hoặc hết hàng (= 0)
 * - Danh sách Mã giảm giá (Voucher) hiện có
 * - Bình luận & Góp ý mới chưa đọc của khách hàng
 */
export async function buildAdminExecutiveSnapshot(allProducts = []) {
    try {
        const now = new Date();
        const vnNowStr = now.toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' });
        const vnNow = new Date(vnNowStr);
        const y = vnNow.getFullYear();
        const m = vnNow.getMonth();
        const d = vnNow.getDate();

        const todayStartUtc = new Date(Date.UTC(y, m, d, 0, 0, 0) - 7 * 3600000);
        const yesterdayStartUtc = new Date(todayStartUtc.getTime() - 86400000);

        const [recentOrders, pendingOrders, allCoupons, recentComments, recentFeedbacks] = await Promise.all([
            Order.find({ created_at: { $gte: yesterdayStartUtc } })
                .select('ma_donhang nguoi_nhan dien_thoai tinh_thanh tong_thanh_toan trang_thai_donhang trang_thai_tt trang_thai_van_chuyen created_at')
                .lean(),
            Order.find({
                $or: [
                    { trang_thai_donhang: 'cho_xu_ly' },
                    { trang_thai_tt: 'cho_xac_nhan' }
                ]
            })
                .sort({ created_at: -1 })
                .limit(10)
                .select('ma_donhang nguoi_nhan dien_thoai tinh_thanh tong_thanh_toan phuong_thuc_tt trang_thai_donhang trang_thai_tt san_pham created_at')
                .lean(),
            Coupon.find({}).sort({ created_at: -1 }).limit(12).lean(),
            Comment.find({}).sort({ created_at: -1 }).limit(10).lean(),
            Feedback.find({}).sort({ created_at: -1 }).limit(10).lean()
        ]);

        const isValidOrder = (o) => o && o.trang_thai_donhang !== 'da_huy' && o.trang_thai_donhang !== 'doi_tra';
        const todayOrders = recentOrders.filter(o => new Date(o.created_at) >= todayStartUtc && isValidOrder(o));
        const yesterdayOrders = recentOrders.filter(o => {
            const dt = new Date(o.created_at);
            return dt >= yesterdayStartUtc && dt < todayStartUtc && isValidOrder(o);
        });

        const todayGMV = todayOrders.reduce((s, o) => s + Number(o.tong_thanh_toan || 0), 0);
        const yesterdayGMV = yesterdayOrders.reduce((s, o) => s + Number(o.tong_thanh_toan || 0), 0);

        // Cảnh báo tồn kho thấp (<= 5) trên các mẫu đang mở bán
        const lowStockProducts = allProducts
            .filter(p => p.trang_thai === 1 && Number(p.so_luong_tong ?? 0) <= 5)
            .sort((a, b) => Number(a.so_luong_tong ?? 0) - Number(b.so_luong_tong ?? 0))
            .slice(0, 10);

        // Sản phẩm đang giảm giá (có gia_cu > gia)
        const onSaleProducts = allProducts.filter(p => {
            const g = Number(p.gia?.toString() || 0);
            const gc = p.gia_cu ? Number(p.gia_cu?.toString() || 0) : 0;
            return gc > g;
        });

        const pendingLines = pendingOrders.length
            ? pendingOrders.map(o => {
                const items = (o.san_pham || []).map(i => `${i.ten_sanpham} x${i.so_luong || 1}`).join(', ');
                return `  • #${o.ma_donhang} | Khách: ${o.nguoi_nhan} (${o.dien_thoai}${o.tinh_thanh ? ', ' + o.tinh_thanh : ''}) | ${Number(o.tong_thanh_toan || 0).toLocaleString('vi-VN')}₫ | TT: ${o.phuong_thuc_tt?.toUpperCase()} (${o.trang_thai_tt}) | Món: ${items}`;
            }).join('\n')
            : '  • Không có đơn hàng nào đang tồn đọng chờ duyệt.';

        const lowStockLines = lowStockProducts.length
            ? lowStockProducts.map(p => `  • [ID:${p._id}] ${p.ten_sanpham}: còn ${Number(p.so_luong_tong ?? 0)} sp`).join('\n')
            : '  • Kho hàng dồi dào (tất cả mẫu đang bán đều > 5 sản phẩm).';

        const couponLines = allCoupons.length
            ? allCoupons.map(c => {
                const val = parseFloat(c.muc_giam?.toString() || 0);
                const min = parseFloat(c.gia_tri_toi_thieu?.toString() || 0);
                const exp = c.ngay_ket_thuc ? new Date(c.ngay_ket_thuc) : null;
                const expired = exp && exp < now;
                const statusStr = c.trang_thai !== 1 ? 'ĐANG TẮT' : (expired ? 'ĐÃ HẾT HẠN' : 'ĐANG MỞ');
                return `  • Mã [${c.ma_giam_gia}] (${statusStr}): Giảm ${c.loai === 'phan_tram' ? val + '%' : val.toLocaleString('vi-VN') + '₫'} | Đơn tối thiểu: ${min.toLocaleString('vi-VN')}₫ | HSD: ${exp ? exp.toLocaleDateString('vi-VN') : 'KGH'}`;
            }).join('\n')
            : '  • Chưa có mã giảm giá nào.';

        const unreadCount = recentComments.filter(c => !c.is_read).length + recentFeedbacks.filter(f => !f.is_read).length;
        const reviewLines = [
            ...recentFeedbacks.map(f => `  • [Góp ý ID:${f._id}] ${f.ho_ten} (${f.so_sao}★${!f.is_read ? ', MỚI' : ''}): "${String(f.noi_dung || '').slice(0, 90)}"`),
            ...recentComments.map(c => `  • [Bình luận SP ID:${c._id}] ${c.ho_ten} (${c.so_sao}★${!c.is_read ? ', MỚI' : ''}): "${String(c.noi_dung || '').slice(0, 90)}"`)
        ];

        return `
BÁO CÁO ĐIỀU HÀNH THỜI GIAN THỰC (REAL-TIME EXECUTIVE RADAR):
- Đơn đặt hôm nay: ${todayOrders.length} đơn (Tổng giá trị đặt hôm nay: ${todayGMV.toLocaleString('vi-VN')}₫) | Hôm qua: ${yesterdayOrders.length} đơn (${yesterdayGMV.toLocaleString('vi-VN')}₫)
- Số mẫu đang chạy Flash Sale / Giảm giá: ${onSaleProducts.length} mẫu
- ĐƠN HÀNG MỚI ĐANG CHỜ XÁC NHẬN (${pendingOrders.length} đơn):
${pendingLines}
- CẢNH BÁO TỒN KHO THẤP / HẾT HÀNG (<= 5 sp):
${lowStockLines}
- DANH SÁCH VOUCHER / MÃ GIẢM GIÁ:
${couponLines}
- DANH SÁCH GÓP Ý & BÌNH LUẬN GẦN ĐÂY (${recentFeedbacks.length} góp ý, ${recentComments.length} bình luận SP — ${unreadCount} mục chưa đọc):
${reviewLines.length ? reviewLines.join('\n') : '  • Hiện chưa có bình luận hay góp ý nào.'}`;
    } catch (err) {
        console.warn('⚠️ [Admin Executive Snapshot] Error:', err.message);
        return '';
    }
}

/**
 * Thực thi các lệnh quản trị nâng cao cho AI Admin (Đơn hàng, Voucher, Flash Sale, Đánh dấu đã đọc góp ý)
 */
export async function executeAdvancedAdminAction(action = {}, allProducts = [], adminName = 'Admin Châu Anh') {
    const type = String(action?.type || '').trim();
    if (!type) return null;

    // 1. Xác nhận / duyệt đơn hàng (1 mã đơn cụ thể hoặc toàn bộ đơn đang chờ xử lý)
    if (type === 'confirm_orders') {
        const orderCodes = Array.isArray(action.orderCodes)
            ? action.orderCodes.map(c => String(c).trim().replace(/^#/, '')).filter(Boolean)
            : [];
        const filter = orderCodes.length > 0
            ? { ma_donhang: { $in: orderCodes.map(c => new RegExp(`^${c}$`, 'i')) }, trang_thai_donhang: 'cho_xu_ly' }
            : { trang_thai_donhang: 'cho_xu_ly' };

        const targets = await Order.find(filter).select('_id ma_donhang nguoi_nhan').lean();
        if (targets.length === 0) {
            return 'ℹ️ Hiện không có đơn hàng nào ở trạng thái **Chờ xác nhận** khớp với yêu cầu.';
        }
        await Order.updateMany(
            { _id: { $in: targets.map(t => t._id) } },
            { $set: { trang_thai_donhang: 'da_xac_nhan', is_admin_seen: true, updated_at: new Date() } }
        );
        return `✅ Đã **XÁC NHẬN ${targets.length} ĐƠN HÀNG** thành công: ${targets.map(t => `**#${t.ma_donhang}** (${t.nguoi_nhan})`).join(', ')}.`;
    }

    // 2. Tạo mã giảm giá (Voucher) mới
    if (type === 'create_coupon' && action.couponData) {
        const cd = action.couponData;
        const code = String(cd.ma_giam_gia || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        if (!code || code.length < 3) {
            return '⚠️ Mã giảm giá không hợp lệ (cần ít nhất 3 ký tự chữ/số).';
        }
        const loai = cd.loai === 'so_tien' || Number(cd.muc_giam) > 100 ? 'so_tien' : 'phan_tram';
        const mucGiam = Math.max(1, Number(cd.muc_giam) || 10);
        const minOrder = Math.max(0, Number(cd.gia_tri_toi_thieu) || 0);
        let endDate = cd.ngay_ket_thuc ? new Date(cd.ngay_ket_thuc) : null;
        if (!endDate || isNaN(endDate.getTime()) || endDate <= new Date()) {
            const days = Math.max(1, Number(cd.so_ngay) || 7);
            endDate = new Date(Date.now() + days * 86400000);
        }

        await Coupon.findOneAndUpdate(
            { ma_giam_gia: code },
            {
                $set: {
                    ma_giam_gia: code,
                    loai,
                    muc_giam: mucGiam,
                    gia_tri_toi_thieu: minOrder,
                    ngay_bat_dau: new Date(),
                    ngay_ket_thuc: endDate,
                    trang_thai: 1
                },
                $setOnInsert: { _id: Date.now(), created_at: new Date() }
            },
            { upsert: true, new: true }
        );
        invalidateAiCouponsCache();
        const discountDesc = loai === 'phan_tram' ? `${mucGiam}%` : `${mucGiam.toLocaleString('vi-VN')}₫`;
        return `🎟️ Đã tạo & kích hoạt mã Voucher **${code}** — Giảm **${discountDesc}** cho đơn từ **${minOrder.toLocaleString('vi-VN')}₫** (Hiệu lực đến **${endDate.toLocaleDateString('vi-VN')}**)!`;
    }

    // 3. Tắt / Mở / Xóa mã giảm giá
    if ((type === 'toggle_coupon' || type === 'delete_coupon') && action.code) {
        const code = String(action.code).trim().toUpperCase();
        if (type === 'delete_coupon') {
            const del = await Coupon.deleteOne({ ma_giam_gia: code });
            invalidateAiCouponsCache();
            return del.deletedCount > 0
                ? `🗑️ Đã xóa vĩnh viễn mã giảm giá **${code}**.`
                : `ℹ️ Không tìm thấy mã giảm giá **${code}** trong hệ thống.`;
        }
        const nextStatus = action.enable === false || action.value === 0 ? 0 : 1;
        const upd = await Coupon.findOneAndUpdate({ ma_giam_gia: code }, { $set: { trang_thai: nextStatus } }, { new: true });
        invalidateAiCouponsCache();
        if (!upd) return `ℹ️ Không tìm thấy mã giảm giá **${code}**.`;
        return nextStatus === 1
            ? `✅ Đã **MỞ LẠI** mã giảm giá **${code}** cho khách sử dụng.`
            : `🔒 Đã **TẠM TẮT** mã giảm giá **${code}**.`;
    }

    // 4. Chiến dịch Flash Sale / Giảm giá % hàng loạt hoặc theo sản phẩm (tự lưu gia_cu để hiện nhãn đỏ -% ngoài web)
    if (type === 'flash_sale') {
        const percent = Math.min(90, Math.max(1, Number(action.percent || action.value || 10)));
        const ids = Array.isArray(action.productIds) && action.productIds.length > 0
            ? new Set(action.productIds.map(id => String(id)))
            : null;

        const targets = ids
            ? allProducts.filter(p => ids.has(String(p._id)))
            : allProducts.filter(p => p.trang_thai === 1);

        if (targets.length === 0) return 'ℹ️ Không tìm thấy sản phẩm phù hợp để áp dụng Flash Sale.';

        const ops = targets.map(p => {
            const currentGia = Number(p.gia?.toString() || 0);
            const currentGiaCu = p.gia_cu ? Number(p.gia_cu?.toString() || 0) : 0;
            const baseOriginal = currentGiaCu > currentGia ? currentGiaCu : currentGia;
            const newSalePrice = Math.max(1000, Math.round((baseOriginal * (100 - percent)) / 100000) * 1000);
            return {
                updateOne: {
                    filter: { _id: p._id },
                    update: { $set: { gia_cu: baseOriginal, gia: newSalePrice } }
                }
            };
        });
        await Product.bulkWrite(ops, { ordered: false });
        return `🔥 Đã kích hoạt **FLASH SALE GIẢM ${percent}%** cho **${targets.length} sản phẩm** (tự động gắn giá gốc gạch ngang & huy hiệu \`-${percent}%\` trên cửa hàng)!`;
    }

    // 5. Kết thúc Flash Sale — khôi phục về giá gốc ban đầu
    if (type === 'clear_sale') {
        const ids = Array.isArray(action.productIds) && action.productIds.length > 0
            ? new Set(action.productIds.map(id => String(id)))
            : null;

        const targets = allProducts.filter(p => {
            if (ids && !ids.has(String(p._id))) return false;
            const g = Number(p.gia?.toString() || 0);
            const gc = p.gia_cu ? Number(p.gia_cu?.toString() || 0) : 0;
            return gc > g;
        });

        if (targets.length === 0) return 'ℹ️ Hiện không có sản phẩm nào đang giảm giá để khôi phục giá gốc.';

        const ops = targets.map(p => ({
            updateOne: {
                filter: { _id: p._id },
                update: { $set: { gia: Number(p.gia_cu?.toString() || p.gia), gia_cu: null } }
            }
        }));
        await Product.bulkWrite(ops, { ordered: false });
        return `✅ Đã kết thúc giảm giá và **khôi phục giá gốc** cho **${targets.length} sản phẩm**.`;
    }

    // 6. Đánh dấu đã đọc toàn bộ bình luận & góp ý mới
    if (type === 'mark_reviews_read') {
        await Promise.all([
            Comment.updateMany({ is_read: false }, { $set: { is_read: true } }),
            Feedback.updateMany({ is_read: false }, { $set: { is_read: true } })
        ]);
        return '✅ Đã đánh dấu **Đã xem** cho toàn bộ bình luận & góp ý mới.';
    }

    // 7. Xóa vĩnh viễn Bình luận sản phẩm & Góp ý khách hàng (theo số sao, spam quảng cáo, tên/từ khóa hoặc xóa tất cả)
    if (type === 'delete_reviews') {
        const filter = {};
        let hasCriteria = false;

        if (action.minStars !== undefined && action.minStars !== null || action.maxStars !== undefined && action.maxStars !== null) {
            const minS = Math.max(1, Number(action.minStars ?? 1));
            const maxS = Math.min(5, Number(action.maxStars ?? 5));
            filter.so_sao = { $gte: minS, $lte: maxS };
            hasCriteria = true;
        }

        if (action.onlySpam) {
            const spamRx = /search\s*index|searchindexer|searchregister|indexlive|google.*search|submit\s+[a-z0-9.\-]+\.(?:store|com|vn)|https?:\/\/|[a-z0-9\-]+\.(?:pro|live|xyz|top|click)\b/i;
            filter.$or = [
                { noi_dung: spamRx },
                { email: /domains@|search-|noreply@/i }
            ];
            hasCriteria = true;
        } else if (action.keyword && String(action.keyword).trim()) {
            const esc = String(action.keyword).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const kwRx = new RegExp(esc, 'i');
            filter.$or = [
                { ho_ten: kwRx },
                { noi_dung: kwRx },
                { email: kwRx }
            ];
            hasCriteria = true;
        }

        if (Array.isArray(action.reviewIds) && action.reviewIds.length > 0) {
            filter._id = { $in: action.reviewIds };
            hasCriteria = true;
        }

        if (!hasCriteria && !action.deleteAll) {
            return '⚠️ Vui lòng nêu rõ điều kiện bình luận/góp ý cần xóa (ví dụ: *"xóa bình luận 1 đến 3 sao"*, *"xóa góp ý spam"*, hoặc *"xóa tất cả góp ý"*).';
        }

        const scope = action.scope || 'all';
        let deletedFeedbacks = 0;
        let deletedComments = 0;

        if (scope === 'all' || scope === 'feedback') {
            const fbFilter = { ...filter };
            const resFb = await Feedback.deleteMany(fbFilter);
            deletedFeedbacks = resFb.deletedCount || 0;
        }
        if (scope === 'all' || scope === 'comment') {
            const cmFilter = { ...filter };
            if (cmFilter.$or) {
                cmFilter.$or = cmFilter.$or.filter(cond => !cond.email);
            }
            const resCm = await Comment.deleteMany(cmFilter);
            deletedComments = resCm.deletedCount || 0;
        }

        const totalDel = deletedFeedbacks + deletedComments;
        if (totalDel === 0) {
            return 'ℹ️ Không tìm thấy bình luận hay góp ý nào khớp điều kiện cần xóa.';
        }
        return `🗑️ Đã **XÓA VĨNH VIỄN ${totalDel} mục** khỏi hệ thống (${deletedFeedbacks} góp ý dịch vụ & ${deletedComments} đánh giá sản phẩm)!`;
    }

    return null;
}
