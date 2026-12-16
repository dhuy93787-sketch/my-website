import Product from '../models/sanPham.js';
import Coupon from '../models/khuyenMai.js';
import Cart from '../models/gioHang.js';
import { getProductUrl } from '../utils/productUrl.js';
import { getOrderingState } from '../utils/storeSettings.js';

const attachCartUrls = (items = []) => items.map(item => ({
    ...item,
    url: getProductUrl(item)
}));

/**
 * Đồng bộ giỏ hàng phiên làm việc vào Database cho tài khoản
 */
export const syncCartToDb = async (userId, cartItems) => {
    if (!userId) return;
    try {
        const cleanItems = (cartItems || []).map(item => ({
            sanpham_id: item.sanpham_id,
            ten_sanpham: item.ten_sanpham,
            ten_sanpham_en: item.ten_sanpham_en || '',
            hinh_anh: item.hinh_anh,
            gia: Number(item.gia) || 0,
            so_luong: Math.max(1, parseInt(item.so_luong) || 1),
            mau_sac: item.mau_sac || 'Mặc định',
            kich_thuoc: item.kich_thuoc || 'One size'
        }));

        if (cleanItems.length === 0) {
            await Cart.deleteOne({ user_id: userId });
        } else {
            await Cart.findOneAndUpdate(
                { user_id: userId },
                {
                    user_id: userId,
                    items: cleanItems,
                    updated_at: new Date()
                },
                { upsert: true, new: true }
            );
        }
    } catch (err) {
        console.error('[Cart Sync] Lỗi lưu giỏ hàng vào Database:', err.message);
    }
};

/**
 * Khôi phục giỏ hàng đã lưu trong Database và hợp nhất với giỏ hàng khách vãng lai
 */
export const restoreAndMergeCart = async (userId, currentSessionCart = []) => {
    if (!userId) return currentSessionCart || [];
    try {
        const savedCart = await Cart.findOne({ user_id: userId }).lean();
        const savedItems = (savedCart?.items || []).map(item => ({
            sanpham_id: item.sanpham_id,
            ten_sanpham: item.ten_sanpham,
            ten_sanpham_en: item.ten_sanpham_en || '',
            hinh_anh: item.hinh_anh,
            gia: Number(item.gia) || 0,
            so_luong: Math.max(1, parseInt(item.so_luong) || 1),
            mau_sac: item.mau_sac || 'Mặc định',
            kich_thuoc: item.kich_thuoc || 'One size'
        }));

        if (savedItems.length === 0) {
            if (currentSessionCart && currentSessionCart.length > 0) {
                await syncCartToDb(userId, currentSessionCart);
            }
            return currentSessionCart || [];
        }

        // Hợp nhất (merge) giỏ hàng đã lưu với giỏ hiện tại
        const mergedItems = [...savedItems];
        (currentSessionCart || []).forEach(guestItem => {
            const existingIdx = mergedItems.findIndex(item =>
                String(item.sanpham_id) === String(guestItem.sanpham_id) &&
                String(item.mau_sac || '') === String(guestItem.mau_sac || '') &&
                String(item.kich_thuoc || '') === String(guestItem.kich_thuoc || '')
            );
            if (existingIdx > -1) {
                mergedItems[existingIdx].so_luong += (parseInt(guestItem.so_luong) || 1);
            } else {
                mergedItems.push(guestItem);
            }
        });

        await syncCartToDb(userId, mergedItems);
        return mergedItems;
    } catch (err) {
        console.error('[Cart Restore] Lỗi khôi phục giỏ hàng:', err.message);
        return currentSessionCart || [];
    }
};

/**
 * Hiển thị trang giỏ hàng của khách
 */
export const getCart = async (req, res) => {
    // Nếu khách đã đăng nhập mà session cart trống, tự động nạp từ DB
    if (req.session.user && (!req.session.cart || req.session.cart.length === 0)) {
        req.session.cart = await restoreAndMergeCart(req.session.user._id, []);
    }

    const cart = req.session.cart || [];

    // Tự động bổ sung tên tiếng Anh cho các sản phẩm trong giỏ hàng nếu chưa có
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
            console.error('Lỗi nạp tên tiếng Anh cho giỏ hàng:', e);
        }
    }

    const discount = req.session.discount || 0;
    const appliedCoupon = req.session.coupon || null;
    const couponError = req.session.coupon_error || null;
    const couponSuccess = req.session.coupon_success || null;
    delete req.session.coupon_error;
    delete req.session.coupon_success;

    const subtotal = cart.reduce((sum, item) => sum + (item.gia * item.so_luong), 0);
    const total = Math.max(0, subtotal - discount);

    // Gợi ý voucher đang áp dụng phù hợp với giá cả đơn hàng hiện tại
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
        console.error('Lỗi nạp eligibleCoupons giỏ hàng:', err);
    }

    res.render('gioHang', {
        title: 'Giỏ Hàng — Châu Anh',
        cart,
        subtotal,
        discount,
        appliedCoupon,
        eligibleCoupons,
        couponError,
        couponSuccess,
        total,
        page: 'giohang'
    });
};

/**
 * Thêm sản phẩm vào giỏ hàng (hỗ trợ cả request Form submit thông thường và AJAX fetch)
 */
export const addToCart = async (req, res) => {
    const isJsonReqEarly = req.xhr || req.headers.accept?.includes('json') || req.headers['content-type']?.includes('json');
    const orderingState = await getOrderingState();
    if (!orderingState.enabled) {
        const isEn = (req.session?.lang || res.locals?.lang) === 'en';
        const pauseMsg = isEn ? orderingState.messageEn : orderingState.messageVi;
        if (isJsonReqEarly) {
            return res.status(403).json({
                success: false,
                orderingPaused: true,
                message: pauseMsg
            });
        }
        const backUrl = req.headers.referer || '/sanpham';
        const sep = backUrl.includes('?') ? '&' : '?';
        return res.redirect(`${backUrl}${sep}ordering_paused=1`);
    }

    // Bắt buộc đăng nhập mới được thêm vào giỏ hàng
    if (!req.session.user) {
        const isJsonReq = req.xhr || req.headers.accept?.includes('json') || req.headers['content-type']?.includes('json');
        if (isJsonReq) {
            return res.status(401).json({ 
                success: false, 
                requireLogin: true,
                message: 'Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng!' 
            });
        }
        req.session.returnTo = req.headers.referer || '/sanpham';
        return res.redirect('/login');
    }

    try {
        const { product_id, quantity = 1, color = '', size = '' } = req.body;
        const qty = Math.max(1, parseInt(quantity) || 1);

        // Tìm sản phẩm theo ID hoặc Slug
        const product = await Product.findOne({
            $or: [
                { _id: isNaN(product_id) ? product_id : Number(product_id) },
                { slug: product_id }
            ]
        }).lean();

        const isJsonReq = req.xhr || req.headers.accept?.includes('json') || req.headers['content-type']?.includes('json');

        if (!product) {
            if (isJsonReq) {
                return res.status(404).json({ success: false, message: 'Sản phẩm không tồn tại' });
            }
            return res.redirect('/sanpham');
        }

        // Trích xuất danh sách màu sắc của sản phẩm (hỗ trợ tách dấu phẩy, chấm phẩy, gạch chéo, &)
        let rawColors = [];
        if (product.danh_sach_mau && product.danh_sach_mau.length > 0) {
            rawColors = product.danh_sach_mau.flatMap(c => String(c).split(/[,;\/&]+/)).map(s => s.trim()).filter(Boolean);
        } else if (product.mau_sac) {
            rawColors = String(product.mau_sac).split(/[,;\/&]+/).map(s => s.trim()).filter(Boolean);
        }
        const availableColors = [...new Set(rawColors)];

        // Trích xuất danh sách kích thước của sản phẩm (VD: "S, M, L" -> ["S", "M", "L"]; "Freesize" -> ["Freesize"])
        const availableSizes = [...new Set(
            String(product.kich_thuoc || 'Freesize')
                .split(/[,;\/]+/)
                .map(s => s.trim())
                .filter(Boolean)
        )];

        const hasMultipleColors = availableColors.length > 1;
        const hasMultipleSizes = availableSizes.length > 1;
        const selectedColor = (color || '').trim();
        const selectedSize = (size || '').trim();

        const missingColor = hasMultipleColors && (!selectedColor || selectedColor === 'Mặc định');
        const missingSize = hasMultipleSizes && (!selectedSize || selectedSize === 'One size' || !availableSizes.includes(selectedSize));

        // BẮT BUỘC CHỌN MÀU / SIZE: Nếu sản phẩm có nhiều màu hoặc nhiều size mà khách chưa chọn
        if (missingColor || missingSize) {
            if (isJsonReq) {
                const msg = (missingColor && missingSize)
                    ? 'Vui lòng chọn màu sắc và kích thước trước khi thêm vào giỏ hàng!'
                    : (missingColor
                        ? 'Sản phẩm có nhiều màu sắc, vui lòng chọn màu bạn muốn mua!'
                        : 'Sản phẩm có nhiều kích thước, vui lòng chọn size phù hợp!');
                return res.status(400).json({
                    success: false,
                    requireSelection: true,
                    requireColor: missingColor,
                    requireSize: missingSize,
                    product_id: product._id,
                    product: {
                        _id: product._id,
                        ten_sanpham: product.ten_sanpham,
                        ten_sanpham_en: product.ten_sanpham_en || '',
                        hinh_anh: product.hinh_anh || 'chauanh_p1_1.jpg',
                        gia: typeof product.gia === 'number' ? product.gia : parseFloat(product.gia?.toString() || 0)
                    },
                    colors: availableColors,
                    sizes: availableSizes,
                    message: msg
                });
            }
            return res.redirect(`${getProductUrl(product)}?error_variant=1`);
        }

        // Nếu chỉ có 1 màu / 1 size hoặc khách đã chọn đầy đủ -> thêm thẳng vào giỏ hàng
        const finalColor = selectedColor || (availableColors[0] || product.mau_sac || 'Tiêu chuẩn');
        const finalSize = selectedSize || (availableSizes[0] || product.kich_thuoc || 'Freesize');

        if (!req.session.cart) {
            req.session.cart = [];
        }

        const price = typeof product.gia === 'number' ? product.gia : parseFloat(product.gia?.toString() || 0);

        // Kiểm tra xem sản phẩm cùng màu sắc và kích cỡ đã có trong giỏ chưa
        const existingIndex = req.session.cart.findIndex(item => 
            String(item.sanpham_id) === String(product._id) &&
            item.mau_sac === finalColor &&
            item.kich_thuoc === finalSize
        );

        if (existingIndex > -1) {
            req.session.cart[existingIndex].so_luong += qty;
        } else {
            req.session.cart.push({
                sanpham_id: product._id,
                ten_sanpham: product.ten_sanpham,
                ten_sanpham_en: product.ten_sanpham_en || '',
                hinh_anh: product.hinh_anh,
                gia: price,
                so_luong: qty,
                mau_sac: finalColor,
                kich_thuoc: finalSize
            });
        }

        // Tự động đồng bộ giỏ hàng vào Database nếu người dùng đã đăng nhập
        if (req.session.user) {
            await syncCartToDb(req.session.user._id, req.session.cart);
        }

        // Trả kết quả JSON nếu gọi qua AJAX
        if (isJsonReq) {
            const cart = req.session.cart || [];
            const count = cart.reduce((sum, item) => sum + item.so_luong, 0);
            const subtotal = cart.reduce((sum, item) => sum + (item.gia * item.so_luong), 0);
            return res.json({ 
                success: true, 
                message: 'Đã thêm vào giỏ hàng thành công!',
                cartCount: count,
                subtotal,
                cart: attachCartUrls(cart),
                addedProductId: product._id
            });
        }

        res.redirect('/giohang');
    } catch (error) {
        console.error('Error adding to cart:', error);
        res.redirect('/giohang');
    }
};

/**
 * Cập nhật số lượng sản phẩm trong giỏ hàng
 */
export const updateCart = async (req, res) => {
    try {
        const { updates } = req.body;
        if (updates && Array.isArray(updates) && req.session.cart) {
            updates.forEach(u => {
                const idx = parseInt(u.index);
                const qty = parseInt(u.quantity);
                if (!isNaN(idx) && req.session.cart[idx]) {
                    if (qty <= 0) {
                        req.session.cart.splice(idx, 1);
                    } else {
                        req.session.cart[idx].so_luong = qty;
                    }
                }
            });
        } else if (req.body.index !== undefined && req.body.quantity !== undefined) {
            const idx = parseInt(req.body.index);
            const qty = parseInt(req.body.quantity);
            if (req.session.cart && req.session.cart[idx]) {
                if (qty <= 0) {
                    req.session.cart.splice(idx, 1);
                } else {
                    req.session.cart[idx].so_luong = qty;
                }
            }
        }

        // Tự động đồng bộ giỏ hàng vào Database nếu người dùng đã đăng nhập
        if (req.session.user) {
            await syncCartToDb(req.session.user._id, req.session.cart);
        }

        if (req.xhr || req.headers.accept?.includes('json') || req.headers['content-type']?.includes('json')) {
            const cart = req.session.cart || [];
            const subtotal = cart.reduce((sum, item) => sum + (item.gia * item.so_luong), 0);
            const cartCount = cart.reduce((sum, item) => sum + item.so_luong, 0);
            return res.json({ success: true, subtotal, cartCount, cart: attachCartUrls(cart) });
        }

        res.redirect('/giohang');
    } catch (error) {
        console.error('Error updating cart:', error);
        res.redirect('/giohang');
    }
};

export const getCartJson = async (req, res) => {
    try {
        if (req.session.user && (!req.session.cart || req.session.cart.length === 0)) {
            req.session.cart = await restoreAndMergeCart(req.session.user._id, []);
        }
        const cart = req.session.cart || [];
        const subtotal = cart.reduce((sum, item) => sum + (item.gia * item.so_luong), 0);
        const cartCount = cart.reduce((sum, item) => sum + item.so_luong, 0);
        return res.json({ success: true, cart: attachCartUrls(cart), cartCount, subtotal });
    } catch (error) {
        return res.status(500).json({ success: false, cart: [], cartCount: 0, subtotal: 0 });
    }
};

/**
 * Xóa một mục khỏi giỏ hàng
 */
export const removeFromCart = async (req, res) => {
    const index = parseInt(req.params.index ?? req.body.index);
    if (req.session.cart && !isNaN(index) && req.session.cart[index]) {
        req.session.cart.splice(index, 1);
        if (req.session.user) {
            await syncCartToDb(req.session.user._id, req.session.cart);
        }
    }
    res.redirect('/giohang');
};

/**
 * Áp dụng mã khuyến mãi giảm giá cho giỏ hàng
 */
/**
 * Áp dụng mã khuyến mãi giảm giá (Coupon/Voucher) cho giỏ hàng và trang thanh toán
 * Phân biệt rõ ràng khi mã hết hạn sử dụng, chưa đến hạn hoặc không tồn tại
 */
export const applyCoupon = async (req, res) => {
    try {
        const { coupon_code, redirect_to, action } = req.body;
        const returnUrl = redirect_to || req.headers.referer || '/giohang';
        const isAjax = req.xhr || req.headers.accept?.includes('application/json');

        // Thao tác hủy áp dụng mã
        if (action === 'remove' || (typeof coupon_code === 'string' && coupon_code.trim() === '')) {
            const oldCode = req.session.coupon?.ma_giam_gia || '';
            req.session.coupon = null;
            req.session.discount = 0;
            req.session.coupon_success = oldCode ? `Đã gỡ bỏ mã giảm giá ${oldCode} thành công.` : null;
            
            if (isAjax) {
                return res.json({ success: true, message: 'Đã gỡ bỏ mã giảm giá.', discount: 0 });
            }
            return res.redirect(returnUrl);
        }

        const code = (coupon_code || '').trim().toUpperCase();

        // 1. Tìm mã giảm giá trong cơ sở dữ liệu
        const coupon = await Coupon.findOne({ ma_giam_gia: code }).lean();

        // Nếu mã không hề tồn tại
        if (!coupon) {
            const msg = `Mã giảm giá "${code}" không tồn tại trong hệ thống!`;
            req.session.coupon_error = msg;
            if (isAjax) return res.status(400).json({ success: false, message: msg });
            return res.redirect(returnUrl);
        }

        const now = new Date();

        // 2. Kiểm tra nếu mã ĐÃ HẾT HẠN SỬ DỤNG
        if (coupon.ngay_ket_thuc && new Date(coupon.ngay_ket_thuc) < now) {
            const expDate = new Date(coupon.ngay_ket_thuc);
            const formattedExpDate = `${expDate.getDate().toString().padStart(2, '0')}/${(expDate.getMonth() + 1).toString().padStart(2, '0')}/${expDate.getFullYear()}`;
            const msg = `Mã giảm giá "${code}" đã hết hạn sử dụng vào ngày ${formattedExpDate}!`;
            
            req.session.coupon_error = msg;
            // Nếu session đang lưu mã này thì xóa bỏ
            if (req.session.coupon?.ma_giam_gia === code) {
                req.session.coupon = null;
                req.session.discount = 0;
            }

            if (isAjax) return res.status(400).json({ success: false, message: msg });
            return res.redirect(returnUrl);
        }

        // 3. Kiểm tra nếu mã CHƯA ĐẾN NGÀY ÁP DỤNG
        if (coupon.ngay_bat_dau && new Date(coupon.ngay_bat_dau) > now) {
            const startDate = new Date(coupon.ngay_bat_dau);
            const formattedStartDate = `${startDate.getDate().toString().padStart(2, '0')}/${(startDate.getMonth() + 1).toString().padStart(2, '0')}/${startDate.getFullYear()}`;
            const msg = `Mã giảm giá "${code}" chưa đến thời gian áp dụng (bắt đầu từ ${formattedStartDate})!`;
            
            req.session.coupon_error = msg;
            if (isAjax) return res.status(400).json({ success: false, message: msg });
            return res.redirect(returnUrl);
        }

        // 4. Kiểm tra nếu mã ĐANG BỊ KHÓA / TẠM TẮT
        if (coupon.trang_thai === 0) {
            const msg = `Mã giảm giá "${code}" hiện đang tạm khóa hoặc đã ngưng áp dụng!`;
            req.session.coupon_error = msg;
            if (isAjax) return res.status(400).json({ success: false, message: msg });
            return res.redirect(returnUrl);
        }

        // 5. Kiểm tra giá trị đơn hàng tối thiểu
        const cart = req.session.cart || [];
        const subtotal = cart.reduce((sum, item) => sum + (item.gia * item.so_luong), 0);

        const minOrder = parseFloat(coupon.gia_tri_toi_thieu?.toString() || 0);
        if (subtotal < minOrder) {
            const msg = `Mã "${code}" chỉ áp dụng cho đơn hàng từ ${minOrder.toLocaleString('vi-VN')}₫ trở lên! (Giỏ hàng hiện tại: ${subtotal.toLocaleString('vi-VN')}₫)`;
            req.session.coupon_error = msg;
            if (isAjax) return res.status(400).json({ success: false, message: msg });
            return res.redirect(returnUrl);
        }

        // 6. Tính toán số tiền được giảm
        let discount = 0;
        const discountVal = parseFloat(coupon.muc_giam?.toString() || 0);

        if (coupon.loai === 'phan_tram') {
            discount = Math.round((subtotal * discountVal) / 100);
        } else {
            discount = discountVal;
        }

        req.session.coupon = coupon;
        req.session.discount = discount;
        const successMsg = `Áp dụng thành công mã "${code}"! Giảm ${discount.toLocaleString('vi-VN')}₫`;
        req.session.coupon_success = successMsg;

        if (isAjax) {
            return res.json({
                success: true,
                message: successMsg,
                code,
                discount,
                newTotal: Math.max(0, subtotal - discount)
            });
        }

        res.redirect(returnUrl);
    } catch (error) {
        console.error('Error applying coupon:', error);
        req.session.coupon_error = 'Đã có lỗi xảy ra khi kiểm tra mã giảm giá!';
        res.redirect(req.body?.redirect_to || '/giohang');
    }
};
