import Coupon from '../../models/khuyenMai.js';
import { invalidateAiCouponsCache } from '../../utils/aiIntelligence.js';

/**
 * Hiển thị danh sách tất cả các phiếu giảm giá / coupon khuyến mãi
 */
export const getCoupons = async (req, res) => {
    const coupons = await Coupon.find({}).sort({ created_at: -1 }).lean();
    res.render('khuyenMai', {
        title: 'Mã Giảm Giá — Châu Anh Admin',
        coupons,
        activeTab: 'coupons'
    });
};

/**
 * Tạo mã khuyến mãi mới (mức giảm, loại giảm theo % hoặc tiền, đơn hàng tối thiểu, ngày hết hạn)
 */
export const postAddCoupon = async (req, res) => {
    try {
        const { ma_giam_gia, muc_giam, loai, gia_tri_toi_thieu, ngay_ket_thuc } = req.body;
        await Coupon.create({
            _id: Date.now(),
            ma_giam_gia: ma_giam_gia.trim().toUpperCase(),
            muc_giam: Number(muc_giam) || 0,
            loai: loai || 'phan_tram',
            gia_tri_toi_thieu: Number(gia_tri_toi_thieu) || 0,
            ngay_bat_dau: new Date(),
            ngay_ket_thuc: new Date(ngay_ket_thuc),
            trang_thai: 1,
            created_at: new Date()
        });
        invalidateAiCouponsCache();
        res.redirect('/admin/coupons');
    } catch (error) {
        console.error('Lỗi khi thêm mã giảm giá:', error);
        invalidateAiCouponsCache();
        res.redirect('/admin/coupons');
    }
};

/**
 * Xóa một mã giảm giá theo ID
 */
export const deleteCoupon = async (req, res) => {
    try {
        const id = req.params.id;
        await Coupon.deleteOne({ $or: [{ _id: isNaN(id) ? id : Number(id) }, { _id: id }] });
        invalidateAiCouponsCache();
        res.redirect('/admin/coupons');
    } catch (error) {
        console.error('Lỗi khi xóa mã giảm giá:', error);
        invalidateAiCouponsCache();
        res.redirect('/admin/coupons');
    }
};
