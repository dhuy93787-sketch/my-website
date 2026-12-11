import Order from '../../models/donHang.js';
import Product from '../../models/sanPham.js';
import StockHistory from '../../models/khoHang.js';
import { getShippingStatusConfig } from './vanChuyenController.js';
import { isMailerConfigured, sendOrderStatusUpdateEmail, sendOrderCancelledEmail, sendOrderConfirmationEmail } from '../../utils/sendEmail.js';
import { syncOrderWithPayOS, getPayOSPaymentInfo, autoRefundPayOS } from '../../config/payos.js';

/**
 * Hiển thị danh sách tất cả các đơn hàng, phân trang và tìm kiếm theo mã đơn / người nhận / sđt
 */
export const getOrders = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.p) || 1);
        const limit = 20;
        const skip = (page - 1) * limit;
        const search = req.query.search?.trim();
        const statusFilter = req.query.status;

        // TỰ ĐỘNG ĐỒNG BỘ: Kiểm tra ngay các đơn PayOS đang chờ xử lý để cập nhật kịp thời
        try {
            const pendingPayOS = await Order.find({
                phuong_thuc_tt: 'payos',
                trang_thai_tt: { $ne: 'da_thanh_toan' },
                trang_thai_donhang: { $ne: 'da_huy' },
                payos_order_code: { $ne: null }
            }).limit(10);

            if (pendingPayOS.length > 0) {
                await Promise.all(pendingPayOS.map(ord => syncOrderWithPayOS(ord)));
            }
        } catch (syncErr) {
            console.warn('[Admin Orders] Lỗi tự động kiểm tra PayOS ngầm:', syncErr.message);
        }

        const query = {};
        if (search) {
            query.$or = [
                { ma_donhang: { $regex: search, $options: 'i' } },
                { nguoi_nhan: { $regex: search, $options: 'i' } },
                { dien_thoai: { $regex: search, $options: 'i' } }
            ];
        }
        if (statusFilter === 'doi_tra') {
            query.$and = [
                ...(query.$and || []),
                { $or: [{ trang_thai_donhang: 'doi_tra' }, { trang_thai_van_chuyen: 'hoan_hang' }] }
            ];
        } else if (statusFilter) {
            query.trang_thai_donhang = statusFilter;
        }

        const [totalOrders, orders, returnOrdersCount] = await Promise.all([
            Order.countDocuments(query),
            Order.find(query).sort({ created_at: -1 }).skip(skip).limit(limit).lean(),
            Order.countDocuments({ $or: [{ trang_thai_donhang: 'doi_tra' }, { trang_thai_van_chuyen: 'hoan_hang' }] })
        ]);

        const totalPages = Math.ceil(totalOrders / limit);

        res.render('donHang', {
            title: 'Châu Anh Admin — Quản Lý Đơn Hàng',
            orders,
            totalOrders,
            returnOrdersCount,
            totalPages,
            currentPage: page,
            activeTab: 'orders',
            searchQuery: search || '',
            statusFilter: statusFilter || '',
            syncedMsg: req.query.payos_all_synced === '1' ? `Đã đồng bộ thành công PayOS (${req.query.updated || 0} đơn cập nhật mới)` : null
        });
    } catch (error) {
        console.error('Lỗi khi lấy danh sách đơn hàng:', error);
        res.redirect('/admin');
    }
};

/**
 * Xem chi tiết đơn hàng (Sản phẩm đã mua, địa chỉ, thanh toán, hành trình vận chuyển)
 */
export const getOrderDetail = async (req, res) => {
    try {
        const id = req.params.id;
        const order = await Order.findOne({
            $or: [{ _id: isNaN(id) ? id : Number(id) }, { ma_donhang: id }]
        });

        if (!order) return res.redirect('/admin/orders');

        // TỰ ĐỘNG ĐỒNG BỘ: Kiểm tra trạng thái trực tiếp từ PayOS API nếu là đơn PayOS
        let payosInfo = null;
        if (order.phuong_thuc_tt === 'payos' && order.payos_order_code) {
            try {
                const syncResult = await syncOrderWithPayOS(order);
                payosInfo = syncResult.info;
            } catch (syncErr) {
                console.warn('[Admin Order Detail] Lỗi kiểm tra PayOS:', syncErr.message);
            }
        }

        // Đánh dấu admin đã xem thông báo đơn mới
        if (!order.is_admin_seen) {
            order.is_admin_seen = true;
            await order.save();
        }

        res.render('chiTietDonHang', {
            title: `Chi Tiết Đơn Hàng #${order.ma_donhang}`,
            order: order.toObject(),
            activeTab: 'orders',
            shippingConfig: getShippingStatusConfig(),
            payosInfo,
            syncedStatus: req.query.payos_status || null
        });
    } catch (error) {
        console.error('Lỗi khi tải chi tiết đơn hàng:', error);
        res.redirect('/admin/orders');
    }
};

/**
 * Cập nhật trạng thái đơn hàng, trạng thái thanh toán và mã vận đơn
 */
export const postUpdateOrderStatus = async (req, res) => {
    try {
        const id = req.params.id;
        const { trang_thai_donhang, trang_thai_tt, ma_van_don, don_vi_vc, send_email_notify, update_note } = req.body;

        const order = await Order.findOne({
            $or: [{ _id: isNaN(id) ? id : Number(id) }, { ma_donhang: id }]
        });

        if (order) {
            const oldStatus = order.trang_thai_donhang;
            const statusChanged = trang_thai_donhang && trang_thai_donhang !== oldStatus;

            if (trang_thai_donhang) order.trang_thai_donhang = trang_thai_donhang;
            if (trang_thai_tt) order.trang_thai_tt = trang_thai_tt;
            if (ma_van_don !== undefined) order.ma_van_don = ma_van_don.trim();
            if (don_vi_vc !== undefined) order.don_vi_vc = don_vi_vc.trim();
            order.updated_at = new Date();
            await order.save();

            // Tự động gửi email thông báo trạng thái đơn hàng mới cho khách (nếu bật gửi hoặc có đổi trạng thái)
            if (statusChanged || send_email_notify === '1' || send_email_notify === 'true') {
                sendOrderStatusUpdateEmail({
                    order,
                    newStatus: order.trang_thai_donhang,
                    trackingNumber: order.ma_van_don,
                    carrier: order.don_vi_vc,
                    note: update_note || ''
                }).catch(err => console.error('[Mailer] Lỗi gửi email cập nhật trạng thái đơn:', err.message));
            }
        }

        res.redirect(`/admin/orders/${id}?updated=1`);
    } catch (error) {
        console.error('Lỗi khi cập nhật trạng thái đơn:', error);
        res.redirect('/admin/orders');
    }
};

/**
 * Gửi lại email hóa đơn xác nhận đơn hàng cho khách từ Admin
 */
export const resendOrderEmail = async (req, res) => {
    try {
        const id = req.params.id;
        const order = await Order.findOne({
            $or: [{ _id: isNaN(id) ? id : Number(id) }, { ma_donhang: id }]
        });

        if (!order) {
            return res.redirect('/admin/orders');
        }

        if (!order.email || !order.email.includes('@')) {
            return res.redirect(`/admin/orders/${id}?email_sent=error&msg=${encodeURIComponent('Đơn hàng chưa có email khách hàng hợp lệ')}`);
        }
        if (!isMailerConfigured()) {
            return res.redirect(`/admin/orders/${id}?email_sent=error&msg=${encodeURIComponent('Chưa cấu hình tài khoản gửi mail')}`);
        }

        // Đẩy vào hàng đợi gửi ngầm để trang Admin phản hồi tức thì, không bị treo chờ SMTP
        sendOrderConfirmationEmail(order).then(result => {
            if (!result.success) {
                console.error(`[Admin ResendEmail] Gửi lại email đơn #${order.ma_donhang} thất bại:`, result.error || result.message);
            }
        }).catch(err => {
            console.error('[Admin ResendEmail] Lỗi ngầm khi gửi lại email đơn hàng:', err.message);
        });

        return res.redirect(`/admin/orders/${id}?email_sent=success`);
    } catch (error) {
        console.error('Lỗi khi gửi lại email đơn hàng:', error);
        res.redirect('/admin/orders');
    }
};

/**
 * Hủy đơn hàng và hoàn trả số lượng sản phẩm về kho
 */
export const deleteOrder = async (req, res) => {
    try {
        const id = req.params.id;
        const order = await Order.findOne({
            $or: [{ _id: isNaN(id) ? id : Number(id) }, { ma_donhang: id }]
        });

        if (order && !order.da_hoan_kho) {
            if (Array.isArray(order.san_pham)) {
                for (const item of order.san_pham) {
                    if (item.sanpham_id) {
                        await Product.updateOne(
                            { _id: isNaN(item.sanpham_id) ? item.sanpham_id : Number(item.sanpham_id) },
                            { $inc: { so_luong_tong: item.so_luong } }
                        );

                        // Ghi nhận biến động hoàn kho bên admin
                        await StockHistory.create({
                            sanpham_id: item.sanpham_id,
                            ten_sanpham: item.ten_sanpham || '',
                            hinh_anh: item.hinh_anh || '',
                            so_luong_nhap: Math.abs(item.so_luong),
                            loai: 'hoan_kho',
                            gia_nhap: 0,
                            nha_cung_cap: `Đơn hàng #${order.ma_donhang}`,
                            ghi_chu: `Admin hủy đơn & hoàn kho #${order.ma_donhang}`,
                            nguoi_nhap: req.session.adminUser?.ho_ten || 'Admin',
                            user_email: req.session.adminUser?.email || '',
                            donhang_id: order._id || order.ma_donhang,
                            created_at: new Date()
                        });
                    }
                }
            }
            // Tự động hoàn tiền nếu đơn PayOS đã thanh toán
            if (order.phuong_thuc_tt === 'payos' && order.trang_thai_tt === 'da_thanh_toan') {
                try {
                    const refundRes = await autoRefundPayOS(order, 'Hủy bởi Admin');
                    order.trang_thai_tt = 'da_hoan_tien';
                    order.refund_reference_id = refundRes.referenceId || '';
                    order.refund_at = new Date();
                    order.refund_amount = order.tong_thanh_toan;
                    order.refund_note = `Admin hủy đơn & tự động hoàn tiền qua PayOS Payout: ${(order.tong_thanh_toan || 0).toLocaleString('vi-VN')} ₫ về STK ${order.payer_bank_account}.`;
                    console.log(`[Admin PayOS Refund] ✅ ${order.refund_note}`);
                } catch (refundErr) {
                    console.warn(`[Admin PayOS Refund] Chưa hoàn tiền tự động được:`, refundErr.message);
                    order.trang_thai_tt = 'cho_hoan_tien';
                    order.refund_note = `Chờ hoàn tiền: ${refundErr.message}`;
                }
            }

            order.trang_thai_donhang = 'da_huy';
            order.da_hoan_kho = true;
            await order.save();

            // Gửi email thông báo hủy đơn tới khách hàng
            sendOrderCancelledEmail({
                order,
                reason: 'Đơn hàng đã được hủy bởi Quản trị viên Châu Anh',
                cancelledBy: req.session.adminUser?.ho_ten || 'Ban Quản Trị Châu Anh'
            }).catch(err => console.error('[Mailer] Lỗi gửi email hủy đơn từ Admin:', err.message));
        }

        res.redirect('/admin/orders?deleted=1');
    } catch (error) {
        console.error('Lỗi khi hủy đơn hàng:', error);
        res.redirect('/admin/orders');
    }
};

/**
 * Trang in phiếu hóa đơn bán lẻ chuyên nghiệp
 */
export const printInvoice = async (req, res) => {
    try {
        const id = req.params.id;
        const order = await Order.findOne({
            $or: [{ _id: isNaN(id) ? id : Number(id) }, { ma_donhang: id }]
        }).lean();

        if (!order) return res.redirect('/admin/orders');

        res.render('hoaDon', {
            title: `Hóa Đơn Bán Lẻ #${order.ma_donhang} — Châu Anh`,
            order
        });
    } catch (error) {
        console.error('Lỗi khi tải trang in hóa đơn:', error);
        res.redirect('/admin/orders');
    }
};

/**
 * Đồng bộ thủ công 1 đơn hàng PayOS từ trang chi tiết
 */
export const syncSinglePayOSOrder = async (req, res) => {
    try {
        const id = req.params.id;
        const order = await Order.findOne({
            $or: [{ _id: isNaN(id) ? id : Number(id) }, { ma_donhang: id }]
        });
        if (!order) return res.redirect('/admin/orders');

        const syncResult = await syncOrderWithPayOS(order);
        const statusText = syncResult.status === 'PAID' ? 'Đã thanh toán thành công' : (syncResult.status || 'Chưa thanh toán');
        res.redirect(`/admin/orders/${id}?payos_synced=1&payos_status=${encodeURIComponent(statusText)}`);
    } catch (err) {
        console.error('Lỗi khi đồng bộ đơn PayOS:', err);
        res.redirect(`/admin/orders/${req.params.id}?payos_error=1`);
    }
};

/**
 * Đồng bộ thủ công tất cả đơn PayOS từ nút bấm trên thanh công cụ
 */
export const syncAllPayOSOrders = async (req, res) => {
    try {
        const orders = await Order.find({
            phuong_thuc_tt: 'payos',
            payos_order_code: { $ne: null }
        }).sort({ created_at: -1 }).limit(20);

        let updatedCount = 0;
        for (const ord of orders) {
            const resSync = await syncOrderWithPayOS(ord);
            if (resSync.updated) updatedCount++;
        }
        res.redirect(`/admin/orders?payos_all_synced=1&updated=${updatedCount}`);
    } catch (err) {
        console.error('Lỗi khi sync tất cả đơn PayOS:', err);
        res.redirect('/admin/orders');
    }
};

