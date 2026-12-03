import Product from '../models/sanPham.js';
import Category from '../models/danhMuc.js';
import Feedback from '../models/gopY.js';
import Coupon from '../models/khuyenMai.js';

/**
 * Hiển thị Trang chủ website (Home Page)
 * Tải sản phẩm nổi bật, sản phẩm mới nhất, danh mục, ý kiến đánh giá và danh sách voucher
 */
export const getHome = async (req, res) => {
    try {
        const [featuredProducts, newProducts, categories, feedbacks, coupons] = await Promise.all([
            Product.find({ trang_thai: 1, is_featured: 1 }).limit(4).lean(),
            Product.find({ trang_thai: 1 }).sort({ created_at: -1, _id: -1 }).limit(8).lean(),
            Category.find({}).lean(),
            Feedback.find({ trang_thai: 1 }).sort({ created_at: -1 }).limit(6).lean(),
            Coupon.find({ trang_thai: 1 }).sort({ created_at: -1 }).lean()
        ]);

        res.render('trangChu', {
            title: 'H-CAP — Nghệ Thuật Thời Trang & Bộ Sưu Tập Nón Độc Bản',
            featuredProducts: featuredProducts.length > 0 ? featuredProducts : newProducts.slice(0, 4),
            newProducts,
            categories,
            feedbacks,
            coupons: (coupons && coupons.length > 0) ? coupons : [
                { ma_giam_gia: 'HCAP50K', muc_giam: 50000, loai: 'so_tien', gia_tri_toi_thieu: 300000 },
                { ma_giam_gia: 'FREESHIP', muc_giam: 30000, loai: 'so_tien', gia_tri_toi_thieu: 500000 },
                { ma_giam_gia: 'HCAPNEW10', muc_giam: 10, loai: 'phan_tram', gia_tri_toi_thieu: 200000 },
                { ma_giam_gia: 'VIP20K', muc_giam: 20000, loai: 'so_tien', gia_tri_toi_thieu: 150000 }
            ],
            page: 'home'
        });
    } catch (error) {
        console.error('Error loading home page:', error);
        res.status(500).render('trangChu', {
            title: 'H-CAP',
            featuredProducts: [],
            newProducts: [],
            categories: [],
            feedbacks: [],
            page: 'home',
            error: 'Không thể tải dữ liệu trang chủ.'
        });
    }
};

/**
 * Hiển thị trang giới thiệu thương hiệu H-CAP (About Us)
 */
export const getAbout = (req, res) => {
    const isEn = req.session.lang === 'en';
    res.render('gioiThieu', {
        title: isEn ? 'About Us — H-CAP Luxury Headwear' : 'Giới Thiệu — H-CAP Luxury Headwear',
        page: 'gioithieu'
    });
};

/**
 * Hiển thị trang chính sách bảo hành & điều khoản sử dụng
 */
export const getPolicy = (req, res) => {
    const isEn = req.session.lang === 'en';
    res.render('chinhSach', {
        title: isEn ? 'Policies & Terms — H-CAP' : 'Chính Sách & Điều Khoản — H-CAP',
        page: 'policy'
    });
};
