import Order from '../models/donHang.js';
import Product from '../models/sanPham.js';
import Cart from '../models/gioHang.js';
import StockHistory from '../models/khoHang.js';
import Coupon from '../models/khuyenMai.js';
import { sendOrderConfirmationEmail, sendOrderCancelledEmail, sendOrderStatusUpdateEmail } from '../utils/sendEmail.js';
import { syncCartToDb } from './gioHangController.js';
import { getPayOS, createPayOSLink, verifyPayOSWebhook, syncOrderWithPayOS, getPayOSPaymentInfo, autoRefundPayOS, cleanAccountName } from '../config/payos.js';
import { mapGHNStatus } from '../config/ghn.js';
import { isCloudinaryConfigured, uploadFileToCloudinary } from '../config/cloudinary.js';
import { getOrderingState } from '../utils/storeSettings.js';

/**
 * Xác định URL gốc công khai chuẩn xác của website cho ReturnURL / CancelURL của PayOS
 * Luôn ưu tiên tên miền thật đang truy cập (ví dụ https://chauanh.onrender.com), tránh nhảy về localhost:3000
 */
const resolveBaseUrl = (req) => {
    const reqHost = req?.get?.('host') || '';
    const forwardedProto = (req?.headers?.['x-forwarded-proto'] || '').toString().split(',')[0].trim();
    const proto = forwardedProto || req?.protocol || 'https';

    if (reqHost && !reqHost.includes('localhost') && !reqHost.includes('127.0.0.1')) {
        const finalProto = (reqHost.endsWith('.onrender.com') || reqHost.endsWith('chauanh.store') || process.env.RENDER) ? 'https' : proto;
        return `${finalProto}://${reqHost}`.replace(/\/$/, '');
    }

    const envUrl = (process.env.BASE_URL || '').trim();
    if (envUrl && !envUrl.includes('localhost') && !envUrl.includes('127.0.0.1')) {
        return envUrl.replace(/\/$/, '');
    }

    if (process.env.RENDER_EXTERNAL_URL) {
        return process.env.RENDER_EXTERNAL_URL.trim().replace(/\/$/, '');
    }

    return (reqHost ? `${proto}://${reqHost}` : (envUrl || 'http://localhost:3000')).replace(/\/$/, '');
};

/**
 * Chuẩn bị danh sách sản phẩm khớp 100% với số tiền thanh toán cho cổng PayOS
 */
const buildPayOSItems = (items, totalAmount, shippingFee = 0, orderCode = '') => {
    let payosItems = [];
    let itemsSum = 0;
    if (Array.isArray(items) && items.length > 0) {
        payosItems = items.map(item => {
            const qty = Math.max(1, parseInt(item.so_luong) || 1);
            const price = Math.max(0, Math.round(Number(item.don_gia || item.gia) || 0));
            itemsSum += qty * price;
            return {
                name: (item.ten_sanpham || 'Châu Anh').slice(0, 45),
                quantity: qty,
                price
            };
        });
    }

    if (shippingFee > 0) {
        payosItems.push({
            name: 'Phi van chuyen',
            quantity: 1,
            price: Math.round(shippingFee)
        });
        itemsSum += Math.round(shippingFee);
    }

    // Nếu có giảm giá voucher khiến tổng items không bằng totalAmount hoặc không có items
    if (itemsSum !== totalAmount || payosItems.length === 0) {
        return [{
            name: `Don hang #${orderCode || 'CHAUANH'}`.slice(0, 45),
            quantity: 1,
            price: totalAmount
        }];
    }
    return payosItems;
};

/**
 * Hiển thị trang thanh toán đơn hàng (Checkout)
 * Kiểm tra tính hợp lệ của mã giảm giá trong Database theo thời gian thực (báo hết hạn nếu có)
 * Tính toán tạm tính, mã giảm giá, phí giao hàng và tổng tiền
 */
export const getCheckout = async (req, res) => {
    const orderingState = await getOrderingState();
    if (!orderingState.enabled) {
        return res.redirect('/giohang?ordering_paused=1');
    }

    const cart = req.session.cart || [];
    // Nếu giỏ hàng trống thì chuyển hướng về trang giỏ hàng
    if (cart.length === 0) {
        return res.redirect('/giohang');
    }

    let discount = req.session.discount || 0;
    let appliedCoupon = req.session.coupon || null;
    let couponError = req.session.coupon_error || null;
    let couponSuccess = req.session.coupon_success || null;
    let checkoutNotice = req.session.checkout_notice || null;
    let checkoutDraft = req.session.checkout_draft || null;
    delete req.session.coupon_error;
    delete req.session.coupon_success;
    delete req.session.checkout_notice;
    delete req.session.checkout_draft;

    // Kiểm tra tính hiệu lực của mã giảm giá đã áp dụng trong Database (bỏ qua nếu là thưởng trực tiếp từ Vòng Quay May Mắn)
    if (appliedCoupon && appliedCoupon.ma_giam_gia && !appliedCoupon.is_spin_reward) {
        try {
            const checkCoupon = await Coupon.findOne({ ma_giam_gia: appliedCoupon.ma_giam_gia }).lean();
            const now = new Date();

            if (!checkCoupon) {
                couponError = `Mã giảm giá "${appliedCoupon.ma_giam_gia}" không còn tồn tại trên hệ thống!`;
                req.session.coupon = null;
                req.session.discount = 0;
                discount = 0;
                appliedCoupon = null;
            } else if (checkCoupon.trang_thai === 0) {
                couponError = `Mã giảm giá "${checkCoupon.ma_giam_gia}" hiện đang tạm khóa hoặc đã ngưng áp dụng!`;
                req.session.coupon = null;
                req.session.discount = 0;
                discount = 0;
                appliedCoupon = null;
            } else if (checkCoupon.ngay_ket_thuc && new Date(checkCoupon.ngay_ket_thuc) < now) {
                const expDate = new Date(checkCoupon.ngay_ket_thuc);
                const expDateStr = `${expDate.getDate().toString().padStart(2, '0')}/${(expDate.getMonth() + 1).toString().padStart(2, '0')}/${expDate.getFullYear()}`;
                couponError = `Mã giảm giá "${checkCoupon.ma_giam_gia}" đã hết hạn sử dụng (hết hạn ngày ${expDateStr}) và đã được gỡ bỏ khỏi đơn hàng!`;
                req.session.coupon = null;
                req.session.discount = 0;
                discount = 0;
                appliedCoupon = null;
            }
        } catch (e) {
            console.error('Lỗi kiểm tra coupon tại checkout:', e);
        }
    }

    // Bổ sung tên tiếng Anh cho các sản phẩm trong giỏ hàng nếu chưa có
    if (cart.length > 0) {
        try {
            const productIds = cart.map(i => i.sanpham_id).filter(Boolean);
            const products = await Product.find({ _id: { $in: productIds } })
                .select('_id ten_sanpham ten_sanpham_en')
                .lean();
            const pMap = new Map(products.map(p => [String(p._id), p]));
            cart.forEach(item => {
                const p = pMap.get(String(item.sanpham_id));
                if (p) {
                    item.ten_sanpham_en = p.ten_sanpham_en || '';
                }
            });
        } catch (e) {
            console.error('Lỗi nạp tên tiếng Anh cho checkout:', e);
        }
    }

    const subtotal = cart.reduce((sum, item) => sum + (item.gia * item.so_luong), 0);
    // Đơn hàng từ 500k trở lên được miễn phí ship, ngược lại phí 30k
    const shippingFee = subtotal >= 500000 ? 0 : 30000;
    const total = Math.max(0, subtotal - discount + shippingFee);

    // Gợi ý voucher phù hợp với giá cả đơn hàng hiện tại
    // Chỉ hiển thị voucher khi đơn hàng đạt giá trị tối thiểu, nếu không hợp lý thì mảng rỗng []
    let eligibleCoupons = [];
    try {
        const now = new Date();
        const activeCoupons = await Coupon.find({
            trang_thai: 1,
            ngay_ket_thuc: { $gte: now },
            $or: [
                { ngay_bat_dau: { $exists: false } },
                { ngay_bat_dau: null },
                { ngay_bat_dau: { $lte: now } }
            ]
        }).sort({ gia_tri_toi_thieu: 1 }).lean();

        eligibleCoupons = activeCoupons.filter(c => {
            const min = parseFloat(c.gia_tri_toi_thieu?.toString() || 0);
            return subtotal >= min;
        });
    } catch (err) {
        console.error('Lỗi nạp eligibleCoupons checkout:', err);
    }

    // Nếu chưa có checkoutDraft nhưng khách đã đăng nhập, tự động nạp sẵn thông tin giao hàng từ đơn gần nhất của tài khoản
    if (!checkoutDraft && req.session.user) {
        try {
            const lastOrder = await Order.findOne({
                $or: [
                    { user_id: req.session.user._id },
                    { user_id: isNaN(req.session.user._id) ? null : Number(req.session.user._id) }
                ]
            }).sort({ created_at: -1 }).lean();

            if (lastOrder) {
                const addrParts = (lastOrder.dia_chi || '').split(',').map(s => s.trim()).filter(Boolean);
                const parsedProvince = lastOrder.tinh_thanh || (addrParts.length >= 1 ? addrParts[addrParts.length - 1] : '');
                const parsedDistrict = lastOrder.quan_huyen || (addrParts.length >= 2 ? addrParts[addrParts.length - 2] : '');
                const parsedWard = lastOrder.phuong_xa || (addrParts.length >= 3 ? addrParts[addrParts.length - 3] : '');
                const parsedDetail = addrParts.length >= 4 ? addrParts.slice(0, addrParts.length - 3).join(', ') : (addrParts[0] || lastOrder.dia_chi || '');

                checkoutDraft = {
                    fullname: lastOrder.nguoi_nhan || req.session.user.ho_ten || '',
                    phone: lastOrder.dien_thoai || req.session.user.dien_thoai || '',
                    email: lastOrder.email || req.session.user.email || '',
                    province: parsedProvince,
                    district: parsedDistrict,
                    ward: parsedWard,
                    detail_address: parsedDetail,
                    address: lastOrder.dia_chi || req.session.user.dia_chi || '',
                    notes: '',
                    payment_method: lastOrder.phuong_thuc_tt || 'cod'
                };
            }
        } catch (e) {
            console.warn('Không thể tự nạp địa chỉ từ đơn gần nhất:', e.message);
        }
    }

    res.render('thanhToan', {
        title: 'Thanh Toán Đơn Hàng — Châu Anh',
        cart,
        subtotal,
        discount,
        shippingFee,
        total,
        appliedCoupon,
        eligibleCoupons,
        couponError,
        couponSuccess,
        checkoutNotice,
        checkoutDraft,
        page: 'order'
    });
};

/**
 * Xử lý đặt hàng mới (Place Order)
 * Lưu thông tin đơn, giảm số lượng tồn kho, gửi email thông báo và chuyển hướng thanh toán
 */
export const placeOrder = async (req, res) => {
    try {
        const orderingState = await getOrderingState();
        if (!orderingState.enabled) {
            const isEn = (req.session?.lang || res.locals?.lang) === 'en';
            const pauseMsg = isEn ? orderingState.messageEn : orderingState.messageVi;
            if (req.xhr || req.headers.accept?.includes('json')) {
                return res.status(403).json({ success: false, orderingPaused: true, message: pauseMsg });
            }
            return res.redirect('/giohang?ordering_paused=1');
        }

        const cart = req.session.cart || [];
        if (cart.length === 0) {
            return res.redirect('/giohang');
        }

        const {
            fullname,
            phone,
            email,
            province,
            district,
            ward,
            detail_address,
            address,
            notes,
            payment_method = 'cod'
        } = req.body;

        // Tính lại giá từng sản phẩm & số lượng trực tiếp từ Database (chống sửa giá từ phía client/session)
        const productIds = cart.map(i => (isNaN(i.id_sanpham) ? i.id_sanpham : Number(i.id_sanpham))).filter(Boolean);
        const dbProducts = await Product.find({ _id: { $in: productIds } }).select('_id gia gia_khuyen_mai trang_thai').lean();
        const dbPriceMap = new Map();
        dbProducts.forEach(p => {
            const salePrice = Number(p.gia_khuyen_mai) || 0;
            const basePrice = Number(p.gia) || 0;
            const effectivePrice = (salePrice > 0 && salePrice < basePrice) ? salePrice : basePrice;
            dbPriceMap.set(String(p._id), effectivePrice);
        });
        for (const item of cart) {
            item.so_luong = Math.max(1, parseInt(item.so_luong, 10) || 1);
            const dbPrice = dbPriceMap.get(String(item.id_sanpham));
            if (typeof dbPrice === 'number' && dbPrice > 0) {
                item.gia = dbPrice;
            }
        }

        let discount = 0;
        let coupon = req.session.coupon || null;
        const subtotal = cart.reduce((sum, item) => sum + (item.gia * item.so_luong), 0);
        const shippingFee = subtotal >= 500000 ? 0 : 30000;

        // Kiểm tra lại tính hợp lệ và TÍNH LẠI mức giảm của mã giảm giá 100% từ Database
        if (coupon && coupon.ma_giam_gia) {
            const checkCoupon = await Coupon.findOne({ ma_giam_gia: coupon.ma_giam_gia }).lean();
            const now = new Date();
            const minOrderVal = parseFloat(checkCoupon?.gia_tri_toi_thieu?.toString() || 0);

            if (!checkCoupon || checkCoupon.trang_thai === 0 || (checkCoupon.ngay_ket_thuc && new Date(checkCoupon.ngay_ket_thuc) < now) || subtotal < minOrderVal) {
                const code = coupon.ma_giam_gia;
                req.session.coupon = null;
                req.session.discount = 0;
                discount = 0;
                coupon = null;

                const expDate = checkCoupon?.ngay_ket_thuc ? new Date(checkCoupon.ngay_ket_thuc) : null;
                const expDateStr = expDate ? `${expDate.getDate().toString().padStart(2, '0')}/${(expDate.getMonth() + 1).toString().padStart(2, '0')}/${expDate.getFullYear()}` : '';
                const expiredMsg = expDateStr
                    ? `Mã giảm giá "${code}" không còn hiệu lực hoặc chưa đạt giá trị đơn tối thiểu! Mã đã tự động gỡ bỏ, vui lòng kiểm tra lại tổng tiền.`
                    : `Mã giảm giá "${code}" không còn hiệu lực hoặc đã hết hạn!`;

                return res.render('thanhToan', {
                    title: 'Thanh Toán Đơn Hàng — Châu Anh',
                    cart,
                    subtotal,
                    discount: 0,
                    shippingFee,
                    total: Math.max(0, subtotal + shippingFee),
                    appliedCoupon: null,
                    couponError: expiredMsg,
                    error: expiredMsg,
                    page: 'order'
                });
            } else {
                const mucGiam = parseFloat(checkCoupon.muc_giam?.toString() || 0);
                if (checkCoupon.loai === 'phan_tram') {
                    discount = Math.round(subtotal * (Math.min(100, Math.max(0, mucGiam)) / 100));
                } else {
                    discount = Math.min(subtotal, Math.max(0, mucGiam));
                }
                req.session.discount = discount;
            }
        }

        const total = Math.max(0, subtotal - discount + shippingFee);

        // Chuẩn hóa và kiểm tra địa chỉ (bắt buộc chọn Tỉnh/Thành để phục vụ Ads và giao vận)
        const selectedProvince = (province || '').trim();
        const selectedDistrict = (district || '').trim();
        const selectedWard = (ward || '').trim();
        const detailAddr = (detail_address || '').trim();

        if (!selectedProvince) {
            return res.render('thanhToan', {
                title: 'Thanh Toán Đơn Hàng — Châu Anh',
                cart,
                subtotal,
                discount,
                shippingFee,
                total,
                appliedCoupon,
                page: 'order',
                error: 'Vui lòng chọn Tỉnh / Thành phố từ danh sách để hệ thống định vị giao hàng và ghi nhận thống kê chính xác.'
            });
        }

        // Tạo chuỗi địa chỉ giao hàng hoàn chỉnh chuẩn format: [Số nhà, đường], [Phường/Xã], [Quận/Huyện], [Tỉnh/TP]
        let fullFormattedAddress = '';
        if (address && address.trim().includes(selectedProvince)) {
            fullFormattedAddress = address.trim();
        } else {
            const addressParts = [];
            if (detailAddr) addressParts.push(detailAddr);
            else if (address) addressParts.push(address.trim());
            if (selectedWard) addressParts.push(selectedWard);
            if (selectedDistrict) addressParts.push(selectedDistrict);
            if (selectedProvince) addressParts.push(selectedProvince);
            fullFormattedAddress = addressParts.join(', ');
        }

        // Sinh mã đơn hàng duy nhất: HCAP + 4 số cuối timestamp + 2 số ngẫu nhiên
        const timestamp = Date.now();
        const randNum = Math.floor(10 + Math.random() * 90);
        const orderCode = 'HCAP' + timestamp.toString().slice(-4) + randNum.toString();

        // Tạo bản ghi đơn hàng mới trong cơ sở dữ liệu
        const newOrder = await Order.create({
            _id: timestamp + randNum,
            ma_donhang: orderCode,
            user_id: req.session.user ? req.session.user._id : null,
            nguoi_nhan: fullname,
            dien_thoai: phone,
            email: email || (req.session.user ? req.session.user.email : ''),
            dia_chi: fullFormattedAddress,
            tinh_thanh: selectedProvince,
            quan_huyen: selectedDistrict,
            phuong_xa: selectedWard,
            ghi_chu: notes || '',
            phuong_thuc_tt: payment_method,
            trang_thai_tt: (payment_method === 'cod') ? 'chua_thanh_toan' : 'cho_xac_nhan',
            trang_thai_donhang: 'cho_xu_ly',
            tong_tien_hang: subtotal,
            giam_gia: discount,
            ma_giam_gia: coupon ? coupon.ma_giam_gia : '',
            phi_van_chuyen: shippingFee,
            tong_thanh_toan: total,
            san_pham: cart.map(item => ({
                sanpham_id: item.sanpham_id,
                ten_sanpham: item.ten_sanpham,
                hinh_anh: item.hinh_anh,
                so_luong: item.so_luong,
                don_gia: item.gia,
                thanh_tien: item.gia * item.so_luong,
                mau_sac: item.mau_sac,
                kich_thuoc: item.kich_thuoc
            })),
            created_at: new Date(),
            updated_at: new Date()
        });

        // Trừ số lượng tồn kho của các sản phẩm vừa mua và ghi nhật ký xuất kho bán hàng
        for (const item of cart) {
            if (item.sanpham_id) {
                await Product.updateOne(
                    { _id: isNaN(item.sanpham_id) ? item.sanpham_id : Number(item.sanpham_id) },
                    { $inc: { so_luong_tong: -item.so_luong } }
                );

                // Ghi nhận biến động xuất kho bán hàng
                await StockHistory.create({
                    sanpham_id: item.sanpham_id,
                    ten_sanpham: item.ten_sanpham || '',
                    hinh_anh: item.hinh_anh || '',
                    so_luong_nhap: -Math.abs(item.so_luong),
                    loai: 'xuat',
                    gia_nhap: 0,
                    nha_cung_cap: `Đơn hàng #${orderCode}`,
                    ghi_chu: `Xuất bán đơn hàng #${orderCode}`,
                    nguoi_nhap: fullname || (req.session.user ? req.session.user.ho_ten : 'Khách mua hàng'),
                    user_email: email || (req.session.user ? req.session.user.email : ''),
                    donhang_id: newOrder._id || orderCode,
                    created_at: new Date()
                });
            }
        }

        // Lưu tạm thông tin giao hàng vừa nhập để nếu khách hủy trên cổng PayOS thì quay về trang thanh toán vẫn giữ nguyên form
        req.session.checkout_draft = {
            fullname: fullname || '',
            phone: phone || '',
            email: email || (req.session.user ? req.session.user.email : ''),
            province: selectedProvince,
            district: selectedDistrict,
            ward: selectedWard,
            detail_address: detailAddr,
            notes: notes || ''
        };

        // Xóa giỏ hàng và voucher trong phiên làm việc của khách & trong Database
        if (req.session.user) {
            await Cart.deleteOne({ user_id: req.session.user._id });
        }
        req.session.cart = [];
        req.session.coupon = null;
        req.session.discount = 0;
        // Lưu mã đơn hàng vừa đặt vào session hiện tại để chỉ chính chủ trình duyệt này mới xem được trang /success & tải bill
        const prevRecent = Array.isArray(req.session.recentOrderCodes) ? req.session.recentOrderCodes : [];
        req.session.recentOrderCodes = [...new Set([...prevRecent.slice(-9), String(orderCode)])];

        // Xử lý riêng nếu khách chọn phương thức thanh toán trực tuyến PayOS
        if (payment_method === 'payos') {
            const payOS = getPayOS();
            if (payOS) {
                try {
                    const baseUrl = resolveBaseUrl(req);
                    // Sinh mã số nguyên an toàn cho PayOS
                    const payosOrderCode = Number(`${timestamp.toString().slice(-6)}${randNum}`);
                    const finalAmount = Math.round(total);

                    const paymentLinkData = {
                        orderCode: payosOrderCode,
                        amount: finalAmount,
                        description: `TT ${orderCode}`.replace(/[^a-zA-Z0-9 ]/g, '').slice(0, 25),
                        items: buildPayOSItems(cart, finalAmount, Math.round(shippingFee || 0), orderCode),
                        returnUrl: `${baseUrl}/payos/success?order_id=${orderCode}`,
                        cancelUrl: `${baseUrl}/payos/cancel?order_id=${orderCode}`
                    };

                    const paymentLink = await createPayOSLink(paymentLinkData);
                    if (paymentLink && paymentLink.checkoutUrl) {
                        newOrder.payos_order_code = payosOrderCode;
                        await newOrder.save();
                        return req.session.save(() => res.redirect(paymentLink.checkoutUrl));
                    }
                } catch (payosErr) {
                    console.error('[PayOS] Lỗi khi tạo link thanh toán PayOS:', payosErr.message || payosErr);
                    return res.redirect(`/success?order_id=${orderCode}&payos_error=1`);
                }
            } else {
                console.warn('[PayOS] Chưa cấu hình API Key trong file .env. Chuyển sang thanh toán VietQR trực tiếp.');
                return res.redirect(`/success?order_id=${orderCode}&payos_missing_key=1`);
            }
        }

        // Đơn COD / phương thức thường: xóa bản nháp thanh toán và gửi email xác nhận đặt hàng ngay
        delete req.session.checkout_draft;
        sendOrderConfirmationEmail(newOrder).catch(err => {
            console.error('Lỗi ngầm khi gửi email xác nhận:', err.message);
        });

        res.redirect(`/success?order_id=${orderCode}`);
    } catch (error) {
        console.error('Error placing order:', error);
        res.status(500).render('order', {
            title: 'Thanh Toán Đơn Hàng',
            cart: req.session.cart || [],
            subtotal: 0,
            discount: 0,
            shippingFee: 0,
            total: 0,
            appliedCoupon: null,
            page: 'order',
            error: 'Đã có lỗi xảy ra khi tạo đơn hàng: ' + (error.message || 'Vui lòng thử lại!')
        });
    }
};

/**
 * Xử lý callback thành công từ cổng thanh toán PayOS (Return URL)
 */
export const getPayOSSuccess = async (req, res) => {
    try {
        const orderId = req.query.order_id;
        const orderCode = req.query.orderCode;
        const payosId = req.query.id;

        const queryCond = [];
        if (orderId) queryCond.push({ ma_donhang: orderId });
        if (orderCode && !isNaN(orderCode)) queryCond.push({ payos_order_code: Number(orderCode) });
        if (orderId && !isNaN(orderId)) queryCond.push({ payos_order_code: Number(orderId) });

        let order = null;
        if (queryCond.length > 0) {
            order = await Order.findOne({ $or: queryCond });
        }

        if (order) {
            const wasAlreadyPaid = order.trang_thai_tt === 'da_thanh_toan';
            // BẢO MẬT: CHỈ xác nhận đã thanh toán thông qua API chính thức của PayOS (syncOrderWithPayOS)
            // Tuyệt đối KHÔNG tin tưởng tham số query URL (?status=PAID&code=00) để chống giả mạo thanh toán 0đ!
            await syncOrderWithPayOS(order);

            delete req.session.checkout_draft;

            // Gửi email xác nhận đơn hàng ngay sau khi PayOS xác thực thanh toán thành công
            if (!wasAlreadyPaid && order.trang_thai_tt === 'da_thanh_toan') {
                sendOrderConfirmationEmail(order).catch(err => {
                    console.error('[PayOS ReturnURL] Lỗi ngầm khi gửi email xác nhận đơn:', err.message);
                });
            }

            const isPaidFlag = order.trang_thai_tt === 'da_thanh_toan' ? '&payos_paid=1' : '';
            console.log(`[PayOS ReturnURL] Đơn hàng #${order.ma_donhang} — Trạng thái xác thực từ PayOS: ${order.trang_thai_tt}`);
            return res.redirect(`/success?order_id=${order.ma_donhang}${isPaidFlag}`);
        }

        res.redirect(`/success?${orderId ? 'order_id=' + encodeURIComponent(orderId) : ''}`);
    } catch (error) {
        console.error('Error handling PayOS success:', error);
        res.redirect('/');
    }
};

/**
 * Hàm hỗ trợ tự động hủy đơn và hoàn trả tồn kho vào sản phẩm khi hủy PayOS
 */
const cancelAndRefundStock = async (order, reason = 'Khách hàng hủy thanh toán trên cổng PayOS', updater = 'Hệ Thống PayOS') => {
    if (!order || order.trang_thai_donhang === 'da_huy') return false;

    // Hoàn trả lại số lượng tồn kho sản phẩm nếu chưa hoàn kho
    if (!order.da_hoan_kho && Array.isArray(order.san_pham)) {
        for (const item of order.san_pham) {
            if (item.sanpham_id) {
                await Product.updateOne(
                    { _id: isNaN(item.sanpham_id) ? item.sanpham_id : Number(item.sanpham_id) },
                    { $inc: { so_luong_tong: item.so_luong } }
                );

                // Ghi nhận biến động hoàn kho do hủy đơn
                await StockHistory.create({
                    sanpham_id: item.sanpham_id,
                    ten_sanpham: item.ten_sanpham || '',
                    hinh_anh: item.hinh_anh || '',
                    so_luong_nhap: Math.abs(item.so_luong),
                    loai: 'hoan_kho',
                    gia_nhap: 0,
                    nha_cung_cap: `Đơn hàng #${order.ma_donhang}`,
                    ghi_chu: `Hoàn kho do hủy đơn #${order.ma_donhang}`,
                    nguoi_nhap: updater || 'Hệ Thống PayOS',
                    user_email: order.email || '',
                    donhang_id: order._id || order.ma_donhang,
                    created_at: new Date()
                });
            }
        }
        order.da_hoan_kho = true;
    }

    // Cập nhật trạng thái đơn hàng sang đã hủy
    order.trang_thai_donhang = 'da_huy';
    order.trang_thai_tt = 'chua_thanh_toan';
    order.is_admin_seen = false; // Bật cờ để Admin nhận biết đơn có thay đổi / cần xử lý
    order.updated_at = new Date();

    // Ghi nhận nhật ký vận chuyển
    if (!order.shipping_logs) order.shipping_logs = [];
    order.shipping_logs.push({
        trang_thai_vc: 'that_bai',
        mo_ta: reason,
        dia_diem: 'Cổng Thanh Toán PayOS',
        nguoi_cap_nhat: updater,
        created_at: new Date()
    });

    await order.save();
    return true;
};

/**
 * Xử lý callback khi người dùng bấm Hủy thanh toán trên cổng PayOS:
 * Khôi phục sản phẩm vào giỏ hàng, hoàn lại tồn kho đơn nháp và đưa khách quay về thẳng trang Thanh Toán (/order)
 */
export const getPayOSCancel = async (req, res) => {
    try {
        const orderId = req.query.order_id;
        const orderCode = req.query.orderCode;
        const orConds = [];
        if (orderId) {
            orConds.push({ ma_donhang: orderId });
            if (!isNaN(orderId)) {
                orConds.push({ payos_order_code: Number(orderId) });
                orConds.push({ _id: Number(orderId) });
            }
        }
        if (orderCode && !isNaN(orderCode)) {
            orConds.push({ payos_order_code: Number(orderCode) });
        }

        const order = orConds.length > 0 ? await Order.findOne({ $or: orConds }) : null;

        if (order && order.trang_thai_tt !== 'da_thanh_toan') {
            // 1. Khôi phục toàn bộ sản phẩm của đơn vừa hủy trở lại giỏ hàng để trang /order hiển thị đầy đủ
            const restoredItems = (order.san_pham || []).map(item => ({
                sanpham_id: item.sanpham_id,
                ten_sanpham: item.ten_sanpham,
                hinh_anh: item.hinh_anh,
                gia: Number(item.don_gia) || 0,
                so_luong: Math.max(1, parseInt(item.so_luong) || 1),
                mau_sac: item.mau_sac || 'Mặc định',
                kich_thuoc: item.kich_thuoc || 'One size'
            }));

            if (restoredItems.length > 0) {
                req.session.cart = restoredItems;
                if (req.session.user && req.session.user._id) {
                    await syncCartToDb(req.session.user._id, restoredItems);
                }
            }

            // 2. Khôi phục lại mã giảm giá (nếu đơn trước đó có áp dụng voucher hoặc thưởng vòng quay)
            if (order.ma_giam_gia && Number(order.giam_gia) > 0) {
                if (order.ma_giam_gia.startsWith('VONGQUAY_')) {
                    req.session.coupon = {
                        ma_giam_gia: order.ma_giam_gia,
                        loai: 'so_tien',
                        muc_giam: Number(order.giam_gia),
                        gia_tri_toi_thieu: 0,
                        is_spin_reward: true
                    };
                    req.session.discount = Number(order.giam_gia) || 0;
                } else {
                    const foundCoupon = await Coupon.findOne({ ma_giam_gia: order.ma_giam_gia, trang_thai: 1 }).lean();
                    if (foundCoupon) {
                        req.session.coupon = foundCoupon;
                        req.session.discount = Number(order.giam_gia) || 0;
                    }
                }
            }

            // 3. Khôi phục thông tin người nhận vào bản nháp trang thanh toán (nếu chưa có trong session)
            if (!req.session.checkout_draft) {
                req.session.checkout_draft = {
                    fullname: order.nguoi_nhan || '',
                    phone: order.dien_thoai || '',
                    email: order.email || '',
                    province: order.tinh_thanh || '',
                    district: order.quan_huyen || '',
                    ward: order.phuong_xa || '',
                    detail_address: '',
                    notes: order.ghi_chu || ''
                };
            }

            // 4. Hủy đơn nháp chưa thanh toán và hoàn lại số lượng tồn kho
            if (order.trang_thai_donhang !== 'da_huy') {
                await cancelAndRefundStock(
                    order,
                    'Khách hàng hủy giao dịch trên cổng PayOS và quay về trang thanh toán',
                    'Khách hàng'
                );
            }

            console.log(`[PayOS Cancel] Khách hủy thanh toán PayOS đơn #${order.ma_donhang} -> Đã khôi phục giỏ hàng & chuyển về /order.`);
        }

        req.session.checkout_notice = 'Bạn đã hủy giao dịch thanh toán qua PayOS. Giỏ hàng của bạn vẫn được giữ nguyên — vui lòng kiểm tra lại hoặc chọn phương thức thanh toán khác.';
        return req.session.save(() => res.redirect('/order'));
    } catch (error) {
        console.error('Error handling PayOS cancel:', error);
        return res.redirect('/order');
    }
};

/**
 * Tiếp tục kết nối thanh toán đơn hàng qua cổng PayOS (cho đơn chưa thanh toán)
 */
export const continuePayOSPayment = async (req, res) => {
    try {
        const orderId = req.params.orderId;
        if (!orderId) {
            return res.redirect('/my-orders');
        }

        const order = await Order.findOne({
            $or: [
                { ma_donhang: orderId },
                { _id: isNaN(orderId) ? orderId : Number(orderId) }
            ]
        });

        if (!order) {
            console.error(`[PayOS Retry] Không tìm thấy đơn hàng: ${orderId}`);
            return res.redirect('/my-orders');
        }

        // Kiểm tra quyền: nếu tài khoản có đăng nhập thì chỉ xem đơn của mình
        if (req.session.user && order.user_id && String(order.user_id) !== String(req.session.user._id)) {
            return res.redirect('/my-orders');
        }

        // Nếu đơn hàng đã bị hủy
        if (order.trang_thai_donhang === 'da_huy') {
            return res.redirect(`/my-orders?error=${encodeURIComponent('Đơn hàng này đã bị hủy, không thể tiếp tục thanh toán.')}`);
        }

        // Nếu đơn hàng đã thanh toán rồi
        if (order.trang_thai_tt === 'da_thanh_toan') {
            return res.redirect(`/my-orders?info=${encodeURIComponent('Đơn hàng này đã được thanh toán thành công!')}`);
        }

        const payOS = getPayOS();
        if (!payOS) {
            console.error('[PayOS Retry] Chưa cấu hình PayOS trong file .env');
            return res.redirect(`/success?order_id=${order.ma_donhang}&payos_error=1`);
        }

        const baseUrl = resolveBaseUrl(req);
        
        // Tạo orderCode số nguyên duy nhất cho giao dịch mới trên PayOS
        const timestamp = Date.now().toString().slice(-6);
        const randNum = Math.floor(100 + Math.random() * 900);
        const payosOrderCode = Number(`${timestamp}${randNum}`);
        const finalAmount = Math.round(Number(order.tong_thanh_toan) || 0);

        const paymentLinkData = {
            orderCode: payosOrderCode,
            amount: finalAmount,
            description: `TT ${order.ma_donhang}`.replace(/[^a-zA-Z0-9 ]/g, '').slice(0, 25),
            items: buildPayOSItems(order.san_pham, finalAmount, Math.round(order.phi_van_chuyen || 0), order.ma_donhang),
            returnUrl: `${baseUrl}/payos/success?order_id=${order.ma_donhang}`,
            cancelUrl: `${baseUrl}/payos/cancel?order_id=${order.ma_donhang}`
        };

        const paymentLink = await createPayOSLink(paymentLinkData);
        if (paymentLink && paymentLink.checkoutUrl) {
            order.payos_order_code = payosOrderCode;
            order.phuong_thuc_tt = 'payos';
            await order.save();
            return res.redirect(paymentLink.checkoutUrl);
        } else {
            throw new Error('Cổng PayOS không trả về đường dẫn thanh toán.');
        }
    } catch (err) {
        console.error('[PayOS Retry] Lỗi khi tạo link thanh toán PayOS:', err.message || err);
        return res.redirect(`/success?order_id=${req.params.orderId}&payos_error=1`);
    }
};

/**
 * Xử lý Webhook IPN nhận kết quả thanh toán từ Server PayOS
 */
export const handlePayOSWebhook = async (req, res) => {
    try {
        // Bắt buộc xác thực chữ ký HMAC từ PayOS trước khi xử lý bất kỳ cập nhật nào
        const webhookData = await verifyPayOSWebhook(req.body);
        if (!webhookData || !webhookData.orderCode) {
            console.warn('[PayOS Webhook] Từ chối webhook không hợp lệ hoặc sai chữ ký!');
            return res.status(400).json({ code: '01', message: 'Invalid signature' });
        }

        // Khớp đơn hàng theo mã đơn PayOS
        const order = await Order.findOne({
            $or: [
                { payos_order_code: webhookData.orderCode },
                { payos_order_code: Number(webhookData.orderCode) }
            ]
        });

        if (order) {
            const isCancelled = req.body?.data?.status === 'CANCELLED' ||
                                req.body?.desc?.toLowerCase().includes('cancel') ||
                                webhookData?.status === 'CANCELLED' ||
                                req.body?.cancel === true;

            if (isCancelled && order.trang_thai_tt !== 'da_thanh_toan' && order.trang_thai_donhang !== 'da_huy') {
                await cancelAndRefundStock(
                    order,
                    `PayOS Webhook thông báo hủy thanh toán (Mã GD: ${webhookData.orderCode}). Đơn hàng tự động hủy & hoàn kho.`,
                    'PayOS Webhook'
                );
                console.log(`[PayOS Webhook] ❌ Đơn hàng #${order.ma_donhang} đã hủy tự động qua Webhook.`);
            } else if (order.trang_thai_tt !== 'da_thanh_toan' && !isCancelled) {
                // Kiểm tra số tiền thực nhận từ PayOS phải khớp (>= tổng tiền đơn hàng)
                const paidAmount = Number(webhookData.amount || req.body?.data?.amount || 0);
                const expectedAmount = Number(order.tong_tien || 0);
                if (expectedAmount > 0 && paidAmount > 0 && paidAmount < expectedAmount) {
                    console.warn(`[PayOS Webhook] ⚠️ Số tiền chuyển (${paidAmount}) nhỏ hơn tổng đơn #${order.ma_donhang} (${expectedAmount})!`);
                    return res.json({ code: '00', message: 'amount mismatch logged' });
                }

                const tx = webhookData || req.body?.data || {};
                if (tx.counterAccountNumber) {
                    order.payer_bank_account = tx.counterAccountNumber;
                    order.payer_bank_code = tx.counterAccountBankId || tx.counterAccountBankName || '';
                    order.payer_bank_name = tx.counterAccountBankName || '';
                    order.payer_account_name = cleanAccountName(tx.counterAccountName || '');
                }

                order.trang_thai_tt = 'da_thanh_toan';
                order.trang_thai_donhang = 'da_xac_nhan';
                order.updated_at = new Date();
                if (!order.shipping_logs) order.shipping_logs = [];
                order.shipping_logs.push({
                    trang_thai_vc: 'cho_lay_hang',
                    mo_ta: `Thanh toán xác nhận tự động từ PayOS Webhook (đã xác thực chữ ký). Mã giao dịch: ${webhookData.orderCode}`,
                    dia_diem: 'PayOS IPN Server',
                    nguoi_cap_nhat: 'PayOS Webhook',
                    created_at: new Date()
                });
                await order.save();
                sendOrderConfirmationEmail(order).catch(err => {
                    console.error('[PayOS Webhook] Lỗi ngầm khi gửi email xác nhận đơn:', err.message);
                });
                console.log(`[PayOS Webhook] ✅ Đơn hàng #${order.ma_donhang} đã thanh toán tự động – cập nhật thành công.`);
            }
        }
        return res.json({ code: '00', message: 'success' });
    } catch (error) {
        console.error('[PayOS Webhook] Lỗi xử lý webhook:', error.message);
        return res.status(400).json({ code: '01', message: 'Webhook verification failed' });
    }
};

/**
 * Webhook nhận cập nhật trạng thái vận đơn tự động thời gian thực từ Giao Hàng Nhanh (GHN)
 */
export const handleGHNWebhook = async (req, res) => {
    try {
        const body = req.body || {};
        const orderCode = String(body.OrderCode || body.order_code || '').trim();
        const clientOrderCode = String(body.ClientOrderCode || body.client_order_code || '').trim();
        const ghnStatus = String(body.Status || body.status || '').trim();

        if (!orderCode && !clientOrderCode) {
            return res.status(200).json({ code: 200, message: 'OK (ping)' });
        }

        const orConds = [];
        if (orderCode) orConds.push({ ma_van_don: orderCode });
        if (clientOrderCode) orConds.push({ ma_donhang: clientOrderCode });

        const order = await Order.findOne({ $or: orConds });
        if (!order) {
            return res.status(200).json({ code: 200, message: 'Order not found' });
        }

        const mapped = mapGHNStatus(ghnStatus);
        if (mapped) {
            const prevVc = order.trang_thai_van_chuyen;
            const prevDh = order.trang_thai_donhang;
            order.trang_thai_van_chuyen = mapped.vc;
            order.trang_thai_donhang = mapped.dh;
            if (orderCode && !order.ma_van_don) order.ma_van_don = orderCode;
            if (mapped.vc === 'da_giao') {
                order.trang_thai_tt = 'da_thanh_toan';
            }

            if (prevVc !== mapped.vc || body.Description) {
                order.shipping_logs = order.shipping_logs || [];
                order.shipping_logs.push({
                    trang_thai_vc: mapped.vc,
                    mo_ta: body.Description ? `[GHN] ${mapped.label} (${body.Description})` : `[GHN] ${mapped.label}`,
                    dia_diem: body.Warehouse || 'Hệ thống Giao Hàng Nhanh (GHN)',
                    nguoi_cap_nhat: 'GHN Webhook',
                    ma_van_don: order.ma_van_don || orderCode,
                    created_at: new Date()
                });
            }

            order.updated_at = new Date();
            await order.save();

            if (prevDh !== mapped.dh && order.email && ['dang_giao', 'hoan_thanh', 'da_huy'].includes(mapped.dh)) {
                sendOrderStatusUpdateEmail(order, mapped.dh).catch(() => {});
            }
            console.log(`[GHN Webhook] ✅ Đơn #${order.ma_donhang} (${orderCode}) -> ${ghnStatus} (${mapped.vc})`);
        }

        return res.status(200).json({ code: 200, message: 'Success' });
    } catch (error) {
        console.error('[GHN Webhook] Lỗi xử lý:', error.message);
        return res.status(200).json({ code: 200, message: 'Handled' });
    }
};

/**
 * Kiểm tra quyền sở hữu đơn hàng (chống lỗ hổng IDOR dò mã đơn trên /success và /upload-payment)
 */
const canAccessOrder = (req, order) => {
    if (!order) return false;
    if (req.session?.adminUser) return true;
    const recentCodes = Array.isArray(req.session?.recentOrderCodes) ? req.session.recentOrderCodes : [];
    if (recentCodes.includes(String(order.ma_donhang))) return true;
    if (req.session?.user && order.user_id !== null && order.user_id !== undefined) {
        if (String(order.user_id) === String(req.session.user._id || req.session.user.id)) return true;
    }
    return false;
};

/**
 * Hiển thị màn hình thông báo đặt hàng thành công kèm mã QR chuyển khoản VietQR
 */
export const getSuccess = async (req, res) => {
    try {
        const orderId = typeof req.query.order_id === 'string' ? req.query.order_id.trim() : '';
        let payosPaid = req.query.payos_paid === '1';
        const payosCancel = req.query.payos_cancel === '1';
        const payosMissingKey = req.query.payos_missing_key === '1';
        const payosError = req.query.payos_error === '1';
        let order = null;
        if (orderId) {
            order = await Order.findOne({ ma_donhang: orderId });
            // Chặn người lạ dò mã đơn hàng để xem trộm tên, SĐT và địa chỉ khách hàng (chống IDOR)
            if (order && !canAccessOrder(req, order)) {
                return res.redirect(req.session?.user ? '/my-orders' : '/');
            }
            // Tự động kiểm tra và đồng bộ trạng thái nếu là đơn PayOS
            if (order && order.phuong_thuc_tt === 'payos' && order.payos_order_code) {
                if (order.trang_thai_tt !== 'da_thanh_toan') {
                    const syncRes = await syncOrderWithPayOS(order);
                    if (syncRes.status === 'PAID') {
                        payosPaid = true;
                    }
                } else {
                    payosPaid = true;
                }
            }
            if (order) {
                order = order.toObject();
            }
        }

        // Thông tin tài khoản ngân hàng để tạo mã VietQR
        const bankInfo = {
            bankId: 'MB', // Ngân hàng Quân Đội MBBank
            accountNo: '0388889999',
            accountName: 'CONG TY TNHH CHAU ANH',
            amount: order ? order.tong_thanh_toan : 0,
            memo: order ? order.ma_donhang : 'THANHTOAN'
        };

        const vietQrUrl = `https://img.vietqr.io/image/${bankInfo.bankId}-${bankInfo.accountNo}-compact2.png?amount=${bankInfo.amount}&addInfo=${encodeURIComponent(bankInfo.memo)}&accountName=${encodeURIComponent(bankInfo.accountName)}`;

        res.render('datHangThanhCong', {
            title: 'Đặt Hàng Thành Công — Châu Anh',
            order,
            bankInfo,
            vietQrUrl,
            payosPaid,
            payosCancel,
            payosMissingKey,
            payosError,
            page: 'success'
        });
    } catch (error) {
        console.error('Error loading success page:', error);
        res.redirect('/');
    }
};

/**
 * Tải lên hình ảnh biên lai / bill chuyển khoản thanh toán
 */
export const uploadPaymentProof = async (req, res) => {
    try {
        const order_id = typeof req.body?.order_id === 'string' ? req.body.order_id.trim() : '';
        if (!req.file || !order_id) {
            return res.redirect(order_id ? `/success?order_id=${encodeURIComponent(order_id)}` : '/');
        }

        const existingOrder = await Order.findOne({ ma_donhang: order_id }).lean();
        if (!existingOrder || !canAccessOrder(req, existingOrder)) {
            return res.status(403).redirect(req.session?.user ? '/my-orders' : '/');
        }

        const cloudProof = isCloudinaryConfigured()
            ? await uploadFileToCloudinary(req.file.path, 'chauanh/payments', 'image')
            : null;
        const fileName = cloudProof || req.file.filename;

        await Order.updateOne(
            { ma_donhang: order_id },
            { 
                bang_chung_tt: fileName,
                trang_thai_tt: 'cho_xac_nhan',
                updated_at: new Date()
            }
        );

        res.redirect(`/success?order_id=${encodeURIComponent(order_id)}&uploaded=1`);
    } catch (error) {
        console.error('Error uploading payment proof:', error);
        res.redirect('back');
    }
};

/**
 * Lấy danh sách lịch sử đơn hàng của khách hàng đang đăng nhập
 */
export const getMyOrders = async (req, res) => {
    try {
        if (!req.session.user) {
            return res.redirect('/login');
        }

        const currentUserId = req.session.user._id;

        // Chỉ truy vấn các đơn hàng thuộc về chính tài khoản người dùng hiện tại
        // Đảm bảo khi Admin xóa tài khoản và người dùng đăng ký/đăng nhập lại sẽ set lại từ đầu (không bị dính đơn cũ)
        const orders = await Order.find({ 
            $or: [
                { user_id: currentUserId },
                { user_id: isNaN(currentUserId) ? null : Number(currentUserId) }
            ]
        }).sort({ created_at: -1 }).lean();

        res.render('donHangCuaToi', {
            title: 'Đơn Hàng Của Tôi — Châu Anh',
            orders,
            page: 'my_orders',
            successMessage: req.query.canceled === '1' ? 'Đã hủy đơn hàng thành công!' : null,
            infoMessage: req.query.info || null,
            errorMessage: req.query.error || null
        });
    } catch (error) {
        console.error('Error fetching my orders:', error);
        res.render('donHangCuaToi', {
            title: 'Đơn Hàng Của Tôi',
            orders: [],
            page: 'my_orders',
            error: 'Lỗi khi tải lịch sử đơn hàng.'
        });
    }
};

/**
 * Khách hàng thực hiện hủy đơn hàng (chỉ hủy được khi đơn chưa được vận chuyển lấy hàng)
 */
export const cancelOrder = async (req, res) => {
    try {
        if (!req.session.user) {
            return res.redirect('/login');
        }

        const orderId = req.params.id || req.body.order_id;
        const reason = req.body.reason || 'Khách hàng tự hủy trên giao diện';

        // Tìm đơn hàng khớp mã đơn và thuộc sở hữu của người dùng hiện tại
        const order = await Order.findOne({
            $and: [
                {
                    $or: [
                        { _id: isNaN(orderId) ? orderId : Number(orderId) },
                        { ma_donhang: orderId }
                    ]
                },
                {
                    $or: [
                        { user_id: req.session.user._id },
                        { user_id: isNaN(req.session.user._id) ? null : Number(req.session.user._id) }
                    ]
                }
            ]
        });

        if (!order) {
            return res.redirect('/my-orders?error=' + encodeURIComponent('Không tìm thấy đơn hàng hoặc bạn không có quyền hủy đơn này.'));
        }

        // Kiểm tra điều kiện: chỉ cho phép hủy khi chưa bàn giao đơn vị vận chuyển
        const nonCancellableStatuses = ['da_lay_hang', 'dang_van_chuyen', 'dang_phan_cong', 'dang_giao', 'da_giao', 'hoan_hang'];
        const currentShippingStatus = order.trang_thai_van_chuyen || '';

        if (order.trang_thai_donhang === 'da_huy') {
            return res.redirect('/my-orders?error=' + encodeURIComponent('Đơn hàng này đã bị hủy trước đó.'));
        }

        if (order.trang_thai_donhang === 'hoan_thanh') {
            return res.redirect('/my-orders?error=' + encodeURIComponent('Đơn hàng đã hoàn tất giao hàng, không thể hủy.'));
        }

        if (nonCancellableStatuses.includes(currentShippingStatus)) {
            return res.redirect('/my-orders?error=' + encodeURIComponent('Đơn hàng đã được đơn vị vận chuyển lấy hàng/đang giao. Bạn không thể tự hủy đơn lúc này!'));
        }

        // Hoàn trả lại số lượng tồn kho sản phẩm
        if (!order.da_hoan_kho && Array.isArray(order.san_pham)) {
            for (const item of order.san_pham) {
                if (item.sanpham_id) {
                    await Product.updateOne(
                        { _id: isNaN(item.sanpham_id) ? item.sanpham_id : Number(item.sanpham_id) },
                        { $inc: { so_luong_tong: item.so_luong } }
                    );

                    // Ghi nhận biến động hoàn kho do khách tự hủy đơn
                    await StockHistory.create({
                        sanpham_id: item.sanpham_id,
                        ten_sanpham: item.ten_sanpham || '',
                        hinh_anh: item.hinh_anh || '',
                        so_luong_nhap: Math.abs(item.so_luong),
                        loai: 'hoan_kho',
                        gia_nhap: 0,
                        nha_cung_cap: `Đơn hàng #${order.ma_donhang}`,
                        ghi_chu: `Hoàn kho do khách hủy đơn #${order.ma_donhang}`,
                        nguoi_nhap: req.session.user?.ho_ten || 'Khách hàng',
                        user_email: req.session.user?.email || '',
                        donhang_id: order._id || order.ma_donhang,
                        created_at: new Date()
                    });
                }
            }
            order.da_hoan_kho = true;
        }

        // Cập nhật trạng thái đơn hàng thành đã hủy
        order.trang_thai_donhang = 'da_huy';
        order.updated_at = new Date();

        // TỰ ĐỘNG HOÀN TIỀN NẾU ĐƠN ĐÃ THANH TOÁN QUA PAYOS
        let refundLogNote = '';
        if (order.phuong_thuc_tt === 'payos' && order.trang_thai_tt === 'da_thanh_toan') {
            try {
                const refundRes = await autoRefundPayOS(order, reason);
                order.trang_thai_tt = 'da_hoan_tien';
                order.refund_reference_id = refundRes.referenceId || '';
                order.refund_at = new Date();
                order.refund_amount = order.tong_thanh_toan;
                order.refund_note = `Đã tự động tạo lệnh hoàn tiền ${(order.tong_thanh_toan || 0).toLocaleString('vi-VN')} ₫ về STK ${order.payer_bank_account} (${order.payer_bank_code}) qua PayOS Payout.`;
                refundLogNote = ` • [Tự động hoàn tiền PayOS]: ${order.refund_note}`;
                console.log(`[PayOS Auto Refund] ✅ ${order.refund_note}`);
            } catch (refundErr) {
                console.warn(`[PayOS Auto Refund] Chưa hoàn tự động được cho đơn #${order.ma_donhang}:`, refundErr.message);
                order.trang_thai_tt = 'cho_hoan_tien';
                order.refund_note = `Chờ hoàn tiền thủ công: ${refundErr.message}`;
                refundLogNote = ` • [Chờ hoàn tiền]: Cần kiểm tra số dư chi hộ PayOS hoặc hoàn tiền thủ công.`;
            }
        }

        // Ghi lại lịch sử hành trình vận chuyển
        if (!order.shipping_logs) order.shipping_logs = [];
        order.shipping_logs.push({
            trang_thai_vc: 'that_bai',
            mo_ta: `Khách hàng hủy đơn (Trước khi lấy hàng). Lý do: ${reason}${refundLogNote}`,
            dia_diem: 'Châu Anh Online',
            nguoi_cap_nhat: req.session.user.ho_ten || 'Khách hàng',
            created_at: new Date()
        });

        await order.save();

        // Gửi email thông báo hủy đơn hàng tới khách hàng (chạy ngầm)
        sendOrderCancelledEmail({
            order,
            reason: reason || 'Khách hàng yêu cầu hủy đơn trên hệ thống',
            cancelledBy: req.session.user?.ho_ten || 'Khách hàng'
        }).catch(err => console.error('[Mailer] Lỗi gửi email hủy đơn:', err.message));

        res.redirect('/my-orders?canceled=1');
    } catch (error) {
        console.error('Error cancelling order:', error);
        res.redirect('/my-orders?error=' + encodeURIComponent('Đã xảy ra lỗi trong quá trình hủy đơn hàng.'));
    }
};

/**
 * Mua lại đơn hàng đã hủy (Reorder)
 * Tự động khôi phục các sản phẩm vào giỏ hàng và tự động điền sẵn thông tin giao hàng của tài khoản
 */
export const reorderOrder = async (req, res) => {
    try {
        const orderingState = await getOrderingState();
        if (!orderingState.enabled) {
            return res.redirect('/my-orders?ordering_paused=1');
        }

        if (!req.session.user) {
            return res.redirect('/login');
        }

        const orderId = req.params.id || req.body.order_id;
        const order = await Order.findOne({
            $and: [
                {
                    $or: [
                        { _id: isNaN(orderId) ? orderId : Number(orderId) },
                        { ma_donhang: orderId }
                    ]
                },
                {
                    $or: [
                        { user_id: req.session.user._id },
                        { user_id: isNaN(req.session.user._id) ? null : Number(req.session.user._id) }
                    ]
                }
            ]
        }).lean();

        if (!order || !Array.isArray(order.san_pham) || order.san_pham.length === 0) {
            return res.redirect('/my-orders?error=' + encodeURIComponent('Không tìm thấy sản phẩm để mua lại từ đơn hàng này.'));
        }

        // Nạp lại thông tin sản phẩm mới nhất từ DB để đảm bảo giá & ảnh chuẩn
        const productIds = order.san_pham.map(i => i.sanpham_id).filter(Boolean);
        const liveProducts = await Product.find({ _id: { $in: productIds } }).lean();
        const liveMap = new Map(liveProducts.map(p => [String(p._id), p]));

        const restoredCart = order.san_pham.map(item => {
            const p = liveMap.get(String(item.sanpham_id));
            const livePrice = p ? (typeof p.gia === 'number' ? p.gia : parseFloat(p.gia?.toString() || 0)) : (Number(item.don_gia) || 0);
            return {
                sanpham_id: item.sanpham_id,
                ten_sanpham: p?.ten_sanpham || item.ten_sanpham,
                ten_sanpham_en: p?.ten_sanpham_en || '',
                hinh_anh: p?.hinh_anh || item.hinh_anh || 'chauanh_p1_1.jpg',
                gia: livePrice,
                so_luong: Math.max(1, parseInt(item.so_luong, 10) || 1),
                mau_sac: item.mau_sac || p?.mau_sac || 'Mặc định',
                kich_thuoc: item.kich_thuoc || p?.kich_thuoc || 'One size'
            };
        });

        req.session.cart = restoredCart;
        await syncCartToDb(req.session.user._id, restoredCart);

        // Tách địa chỉ cũ (số nhà, phường/xã, quận/huyện, tỉnh/thành) và tự điền sẵn vào form thanh toán
        const rawAddr = (order.dia_chi || req.session.user.dia_chi || '').trim();
        const addrParts = rawAddr.split(',').map(s => s.trim()).filter(Boolean);
        const parsedProvince = order.tinh_thanh || (addrParts.length >= 1 ? addrParts[addrParts.length - 1] : '');
        const parsedDistrict = order.quan_huyen || (addrParts.length >= 2 ? addrParts[addrParts.length - 2] : '');
        const parsedWard = order.phuong_xa || (addrParts.length >= 3 ? addrParts[addrParts.length - 3] : '');
        const parsedDetail = addrParts.length >= 4
            ? addrParts.slice(0, addrParts.length - 3).join(', ')
            : (addrParts[0] || rawAddr);

        req.session.checkout_draft = {
            fullname: order.nguoi_nhan || req.session.user.ho_ten || '',
            phone: order.dien_thoai || req.session.user.dien_thoai || '',
            email: order.email || req.session.user.email || '',
            province: parsedProvince,
            district: parsedDistrict,
            ward: parsedWard,
            detail_address: parsedDetail,
            address: rawAddr,
            notes: order.ghi_chu || '',
            payment_method: order.phuong_thuc_tt || 'cod'
        };

        req.session.checkout_notice = `Đã khôi phục sản phẩm và tự động điền thông tin giao hàng từ đơn #${order.ma_donhang}. Bạn chỉ cần kiểm tra và xác nhận đặt hàng!`;

        return res.redirect('/order');
    } catch (error) {
        console.error('Error reordering order:', error);
        return res.redirect('/my-orders?error=' + encodeURIComponent('Không thể khôi phục đơn hàng lúc này, vui lòng thử lại.'));
    }
};
