import Product from '../../models/sanPham.js';
import Category from '../../models/danhMuc.js';
import StockHistory from '../../models/khoHang.js';

/**
 * Hiển thị danh sách tồn kho sản phẩm và 10 lịch sử nhập/xuất kho gần nhất
 */
export const getInventory = async (req, res) => {
    try {
        const [products, recentHistory, categories] = await Promise.all([
            Product.find({}).sort({ so_luong_tong: 1 }).lean(),
            StockHistory.find({}).sort({ created_at: -1 }).limit(10).lean(),
            Category.find({}).lean()
        ]);

        const catMap = {};
        categories.forEach(c => { catMap[c._id.toString()] = c.ten_danhmuc; });

        res.render('khoHang', {
            title: 'Châu Anh Admin — Quản Lý Tồn Kho & Nhập Hàng',
            activeTab: 'inventory',
            products: products.map(p => ({
                ...p,
                category_name: catMap[p.danhmuc_id?.toString()] || 'Chưa phân loại'
            })),
            recentHistory
        });
    } catch (error) {
        console.error('Error loading inventory:', error);
        res.redirect('/admin');
    }
};

/**
 * Hiển thị toàn bộ lịch sử biến động kho hàng (Nhập kho, Xuất hàng, Hoàn trả) có phân trang & lọc tháng
 */
export const getInventoryHistory = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.p) || 1);
        const limit = 20;
        const skip = (page - 1) * limit;
        const monthFilter = req.query.month || null;

        const query = {};
        if (monthFilter) {
            const start = new Date(`${monthFilter}-01T00:00:00.000Z`);
            const end = new Date(start);
            end.setMonth(end.getMonth() + 1);
            query.created_at = { $gte: start, $lt: end };
        }

        const [totalHistory, rawHistory] = await Promise.all([
            StockHistory.countDocuments(query),
            StockHistory.find(query).sort({ created_at: -1 }).skip(skip).limit(limit).lean()
        ]);

        // Thu thập ID và Tên sản phẩm để lấy hình ảnh sản phẩm liên quan
        const productIds = [];
        const productNames = [];
        rawHistory.forEach(item => {
            if (item.sanpham_id) {
                productIds.push(item.sanpham_id);
                if (!isNaN(item.sanpham_id)) productIds.push(Number(item.sanpham_id));
            }
            if (item.ten_sanpham) {
                productNames.push(item.ten_sanpham);
            }
        });

        const relatedProducts = (productIds.length > 0 || productNames.length > 0)
            ? await Product.find({
                $or: [
                    ...(productIds.length > 0 ? [{ _id: { $in: productIds } }] : []),
                    ...(productNames.length > 0 ? [{ ten_sanpham: { $in: productNames } }] : [])
                ]
            }).select('_id ten_sanpham hinh_anh chat_lieu mau_sac').lean()
            : [];

        const productMapById = {};
        const productMapByName = {};
        relatedProducts.forEach(p => {
            if (p._id !== undefined) productMapById[p._id.toString()] = p;
            if (p.ten_sanpham) productMapByName[p.ten_sanpham.trim().toLowerCase()] = p;
        });

        const history = rawHistory.map(item => {
            const prod = (item.sanpham_id ? productMapById[item.sanpham_id.toString()] : null) 
                      || (item.ten_sanpham ? productMapByName[item.ten_sanpham.trim().toLowerCase()] : null)
                      || {};

            return {
                ...item,
                hinh_anh: item.hinh_anh || prod.hinh_anh || '',
                chat_lieu: prod.chat_lieu || '',
                mau_sac: prod.mau_sac || ''
            };
        });

        const totalPages = Math.ceil(totalHistory / limit);

        res.render('lichSuKho', {
            title: 'Châu Anh Admin — Lịch Sử Biến Động Xuất Nhập Kho',
            activeTab: 'inventory',
            history,
            totalHistory,
            totalPages,
            currentPage: page,
            monthFilter
        });
    } catch (error) {
        console.error('Error loading inventory history:', error);
        res.redirect('/admin/inventory');
    }
};

/**
 * Xử lý nhập thêm số lượng hàng hóa vào kho và ghi nhận lịch sử nhập kho
 */
export const postImportStock = async (req, res) => {
    try {
        const { sanpham_id, so_luong_nhap, gia_nhap, nha_cung_cap, ghi_chu } = req.body;
        const qty = Number(so_luong_nhap) || 0;

        const product = await Product.findOne({
            $or: [{ _id: isNaN(sanpham_id) ? sanpham_id : Number(sanpham_id) }, { _id: sanpham_id }]
        });

        if (product && qty > 0) {
            product.so_luong_tong = (Number(product.so_luong_tong) || 0) + qty;
            if (gia_nhap) product.gia_nhap = Number(gia_nhap);
            await product.save();

            // Ghi nhật ký lịch sử nhập kho kèm hình ảnh sản phẩm
            await StockHistory.create({
                sanpham_id: product._id,
                ten_sanpham: product.ten_sanpham,
                hinh_anh: product.hinh_anh || '',
                so_luong_nhap: qty,
                loai: 'nhap',
                gia_nhap: Number(gia_nhap) || Number(product.gia_nhap) || 0,
                nha_cung_cap: nha_cung_cap || 'Tổng kho Châu Anh',
                ghi_chu: ghi_chu || 'Nhập hàng bổ sung kho',
                nguoi_nhap: req.session.adminUser?.ho_ten || req.session.adminUser?.email || 'Admin Châu Anh',
                created_at: new Date()
            });
        }

        res.redirect('/admin/inventory');
    } catch (error) {
        console.error('Error importing stock:', error);
        res.redirect('/admin/inventory');
    }
};
