import Order from '../../models/donHang.js';

/**
 * Cấu hình danh sách các trạng thái vận chuyển và badge màu sắc tương ứng
 */
export const getShippingStatusConfig = () => ({
    'cho_lay_hang': { label: 'Chờ lấy hàng', color: 'amber', icon: '📦', badge: 'cyber-badge-amber' },
    'da_lay_hang': { label: 'Đã lấy hàng', color: 'blue', icon: '🚚', badge: 'cyber-badge-blue' },
    'dang_van_chuyen': { label: 'Đang vận chuyển', color: 'indigo', icon: '🛣️', badge: 'cyber-badge-purple' },
    'dang_phan_cong': { label: 'Đang phân công GH', color: 'cyan', icon: '🗺️', badge: 'cyber-badge-cyan' },
    'dang_giao': { label: 'Shipper đang giao', color: 'orange', icon: '🏃', badge: 'cyber-badge-amber' },
    'da_giao': { label: 'Đã giao thành công', color: 'emerald', icon: '✅', badge: 'cyber-badge-emerald' },
    'that_bai': { label: 'Giao thất bại', color: 'rose', icon: '❌', badge: 'cyber-badge-rose' },
    'hoan_hang': { label: 'Hoàn hàng', color: 'purple', icon: '↩️', badge: 'cyber-badge-purple' }
});

/**
 * Hiển thị trung tâm điều phối vận chuyển (Shipping Hub)
 * Lọc theo trạng thái vận chuyển, đơn hàng, mã vận đơn và ngày tạo
 */
export const getShipping = async (req, res) => {
    try {
        const { trang_thai_vc, trang_thai_dh, search, date_from, date_to } = req.query;
        const page = Math.max(1, parseInt(req.query.p) || 1);
        const limit = 20;
        const skip = (page - 1) * limit;

        const query = { trang_thai_donhang: { $ne: 'da_huy' } };

        if (trang_thai_vc) query.trang_thai_van_chuyen = trang_thai_vc;
        if (trang_thai_dh) query.trang_thai_donhang = trang_thai_dh;
        if (search && search.trim()) {
            const s = search.trim();
            query.$or = [
                { ma_donhang: { $regex: s, $options: 'i' } },
                { ma_van_don: { $regex: s, $options: 'i' } },
                { nguoi_nhan: { $regex: s, $options: 'i' } },
                { dien_thoai: { $regex: s, $options: 'i' } }
            ];
        }
        if (date_from || date_to) {
            query.created_at = {};
            if (date_from) query.created_at.$gte = new Date(`${date_from}T00:00:00.000Z`);
            if (date_to) query.created_at.$lte = new Date(`${date_to}T23:59:59.999Z`);
        }

        const [totalOrders, orders, statusStats] = await Promise.all([
            Order.countDocuments(query),
            Order.find(query).sort({ created_at: -1 }).skip(skip).limit(limit).lean(),
            Order.aggregate([
                { $match: { trang_thai_donhang: { $ne: 'da_huy' } } },
                { $group: { _id: '$trang_thai_van_chuyen', count: { $sum: 1 } } }
            ])
        ]);

        const totalPages = Math.ceil(totalOrders / limit);
        const shippingConfig = getShippingStatusConfig();
        const countsByStatus = {};
        statusStats.forEach(s => { if (s._id) countsByStatus[s._id] = s.count; });

        res.render('vanChuyen', {
            title: 'Châu AnhLogistics — Quản Lý & Điều Phối Vận Chuyển',
            activeTab: 'shipping',
            orders,
            totalOrders,
            totalPages,
            currentPage: page,
            filters: { trang_thai_vc, trang_thai_dh, search, date_from, date_to },
            shippingConfig,
            countsByStatus
        });
    } catch (error) {
        console.error('Error loading shipping hub:', error);
        res.status(500).send('Lỗi tải dữ liệu vận chuyển: ' + error.message);
    }
};

/**
 * Cập nhật mốc nhật ký vận chuyển (Milestone log) cho đơn hàng
 */
export const postAddShippingLog = async (req, res) => {
    try {
        const { donhang_id, trang_thai_vc, mo_ta, dia_diem, ma_van_don, don_vi_vc } = req.body;
        const updater = req.session.adminUser?.ho_ten || req.session.adminUser?.email || 'Admin Châu Anh';

        if (!donhang_id || !trang_thai_vc || !mo_ta) {
            if (req.xhr || req.headers.accept?.includes('json') || req.query.ajax) {
                return res.json({ success: false, message: 'Vui lòng điền đầy đủ trạng thái và mô tả vận chuyển!' });
            }
            return res.redirect('back');
        }

        const order = await Order.findOne({
            $or: [{ _id: isNaN(donhang_id) ? donhang_id : Number(donhang_id) }, { ma_donhang: donhang_id }]
        });

        if (!order) {
            if (req.xhr || req.headers.accept?.includes('json') || req.query.ajax) {
                return res.json({ success: false, message: 'Không tìm thấy đơn hàng tương ứng!' });
            }
            return res.redirect('/admin/shipping');
        }

        const logEntry = {
            trang_thai_vc,
            mo_ta,
            dia_diem: dia_diem || 'Trung tâm khai thác Châu Anh',
            nguoi_cap_nhat: updater,
            ma_van_don: ma_van_don || order.ma_van_don || '',
            created_at: new Date()
        };

        order.trang_thai_van_chuyen = trang_thai_vc;
        if (ma_van_don) order.ma_van_don = ma_van_don.trim();
        if (don_vi_vc) order.don_vi_vc = don_vi_vc.trim();
        order.shipping_logs = order.shipping_logs || [];
        order.shipping_logs.push(logEntry);

        // Tự động đồng bộ trạng thái đơn hàng theo mốc giao nhận
        if (trang_thai_vc === 'da_giao') {
            order.trang_thai_donhang = 'hoan_thanh';
            order.trang_thai_tt = 'da_thanh_toan';
        } else if (trang_thai_vc === 'da_lay_hang' || trang_thai_vc === 'dang_van_chuyen' || trang_thai_vc === 'dang_phan_cong' || trang_thai_vc === 'dang_giao') {
            order.trang_thai_donhang = 'dang_giao';
        } else if (trang_thai_vc === 'cho_lay_hang') {
            if (order.trang_thai_donhang === 'cho_xu_ly') {
                order.trang_thai_donhang = 'da_xac_nhan';
            }
        }

        order.updated_at = new Date();
        await order.save();

        if (req.xhr || req.headers.accept?.includes('json') || req.query.ajax) {
            return res.json({ success: true, message: 'Đã cập nhật mốc vận chuyển thành công!', log: logEntry });
        }
        res.redirect('/admin/shipping');
    } catch (error) {
        console.error('Error adding shipping log:', error);
        if (req.xhr || req.headers.accept?.includes('json') || req.query.ajax) {
            return res.json({ success: false, message: 'Lỗi: ' + error.message });
        }
        res.redirect('/admin/shipping');
    }
};

/**
 * Lấy lịch sử hành trình các mốc vận chuyển của đơn hàng qua AJAX
 */
export const getShippingLogsAjax = async (req, res) => {
    try {
        const id = req.params.id || req.query.id;
        const order = await Order.findOne({
            $or: [{ _id: isNaN(id) ? id : Number(id) }, { ma_donhang: id }]
        }).lean();

        if (!order) {
            return res.json({ status: 'error', message: 'Không tìm thấy đơn hàng', logs: [] });
        }

        res.json({
            status: 'success',
            order_id: order._id,
            ma_donhang: order.ma_donhang,
            ma_van_don: order.ma_van_don,
            trang_thai_van_chuyen: order.trang_thai_van_chuyen,
            logs: order.shipping_logs || []
        });
    } catch (error) {
        res.json({ status: 'error', message: error.message, logs: [] });
    }
};
