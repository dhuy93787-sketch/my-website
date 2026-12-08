import Product from '../../models/sanPham.js';
import Category from '../../models/danhMuc.js';
import Order from '../../models/donHang.js';
import User from '../../models/nguoiDung.js';
import Feedback from '../../models/gopY.js';
import Comment from '../../models/binhLuan.js';
import StockHistory from '../../models/khoHang.js';
import { getShippingStatusConfig } from './vanChuyenController.js';

/**
 * Hiển thị Bảng điều khiển Tổng quan (Dashboard) cho Quản trị viên
 * Thống kê doanh thu, lợi nhuận, giá trị tồn kho, đơn hàng mới và cảnh báo tồn kho thấp
 */
export const getDashboard = async (req, res) => {
    try {
        const monthFilter = req.query.month || new Date().toISOString().slice(0, 7); // YYYY-MM
        const startOfMonth = new Date(`${monthFilter}-01T00:00:00.000Z`);
        const nextMonthDate = new Date(startOfMonth);
        nextMonthDate.setMonth(nextMonthDate.getMonth() + 1);

        const [
            totalProducts,
            totalOrders,
            totalUsers,
            categories,
            allProducts,
            monthOrders,
            recentOrders,
            recentInventoryHistory,
            newOrdersCount,
            unreadFeedbackCount,
            unreadCommentCount,
            activeShippingCount
        ] = await Promise.all([
            Product.countDocuments({}),
            Order.countDocuments({}),
            User.countDocuments({}),
            Category.find({}).lean(),
            Product.find({}).lean(),
            Order.find({
                created_at: { $gte: startOfMonth, $lt: nextMonthDate },
                trang_thai_donhang: { $ne: 'da_huy' }
            }).lean(),
            Order.find({}).sort({ created_at: -1 }).limit(5).lean(),
            StockHistory.find({}).sort({ created_at: -1 }).limit(5).lean(),
            Order.countDocuments({ $or: [{ is_admin_seen: false }, { trang_thai_donhang: 'cho_xu_ly' }] }),
            Feedback.countDocuments({ is_read: { $ne: true } }),
            Comment.countDocuments({ is_read: { $ne: true } }),
            Order.countDocuments({
                trang_thai_van_chuyen: { $in: ['cho_lay_hang', 'da_lay_hang', 'dang_van_chuyen', 'dang_phan_cong', 'dang_giao'] },
                trang_thai_donhang: { $ne: 'da_huy' }
            })
        ]);

        // Tính doanh thu & lợi nhuận ước tính trong tháng
        let monthRevenue = 0;
        let monthProfit = 0;
        const prodCostMap = {};
        allProducts.forEach(p => {
            prodCostMap[p._id.toString()] = Number(p.gia_nhap) || 0;
        });

        monthOrders.forEach(ord => {
            monthRevenue += Number(ord.tong_thanh_toan) || 0;
            if (Array.isArray(ord.san_pham)) {
                ord.san_pham.forEach(item => {
                    const cost = prodCostMap[item.sanpham_id?.toString()] || 0;
                    const price = Number(item.don_gia) || 0;
                    const qty = Number(item.so_luong) || 0;
                    monthProfit += (price - cost) * qty;
                });
            }
        });

        // Tính tổng giá trị kho hàng theo giá vốn và giá bán lẻ
        let totalInventoryValue = 0;
        let totalInventoryRetail = 0;
        let lowStockCount = 0;

        allProducts.forEach(p => {
            const stock = Number(p.so_luong_tong) || 0;
            const cost = Number(p.gia_nhap) || 0;
            const price = Number(p.gia) || 0;
            totalInventoryValue += stock * cost;
            totalInventoryRetail += stock * price;
            if (stock <= 10) lowStockCount++;
        });

        const pendingPayosCount = monthOrders.filter(o => 
            o.phuong_thuc_tt === 'payos' && o.trang_thai_tt !== 'da_thanh_toan'
        ).length;

        res.render('tongQuan', {
            title: 'Châu Anh Admin — Bảng Điều Khiển AI Cao Cấp',
            activeTab: 'dashboard',
            monthFilter,
            stats: {
                totalProducts,
                totalOrders,
                totalUsers,
                monthOrdersCount: monthOrders.length,
                monthRevenue,
                monthProfit,
                totalInventoryValue,
                totalInventoryRetail,
                lowStockCount,
                pendingPayosCount
            },
            recentOrders,
            recentInventoryHistory,
            newOrdersCount,
            unreadFeedbackCount: unreadFeedbackCount + unreadCommentCount,
            activeShippingCount,
            shippingConfig: getShippingStatusConfig()
        });
    } catch (error) {
        console.error('Error loading admin dashboard:', error);
        res.status(500).send('Lỗi tải dữ liệu bảng điều khiển quản trị: ' + error.message);
    }
};

/**
 * API kiểm tra cập nhật thời gian thực (Số đơn mới, số góp ý chưa đọc, số kiện hàng đang giao)
 */
export const checkUpdatesAjax = async (req, res) => {
    try {
        const [newOrdersCount, unreadFeedbackCount, unreadCommentCount, activeShippingCount] = await Promise.all([
            Order.countDocuments({ $or: [{ is_admin_seen: false }, { trang_thai_donhang: 'cho_xu_ly' }] }),
            Feedback.countDocuments({ is_read: { $ne: true } }),
            Comment.countDocuments({ is_read: { $ne: true } }),
            Order.countDocuments({
                trang_thai_van_chuyen: { $in: ['cho_lay_hang', 'da_lay_hang', 'dang_van_chuyen', 'dang_phan_cong', 'dang_giao'] },
                trang_thai_donhang: { $ne: 'da_huy' }
            })
        ]);

        res.json({
            status: 'success',
            order_count: newOrdersCount,
            feedback_count: unreadFeedbackCount + unreadCommentCount,
            active_shipping_count: activeShippingCount
        });
    } catch (error) {
        res.status(500).json({ status: 'error', message: error.message });
    }
};
