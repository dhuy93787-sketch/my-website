import mongoose from 'mongoose';

/**
 * Schema Phiếu giảm giá / Mã khuyến mãi (Coupon)
 * Quản lý mã giảm giá theo phần trăm hoặc số tiền trực tiếp
 */
const couponSchema = new mongoose.Schema({
    _id: { type: mongoose.Schema.Types.Mixed },                         // Khóa chính
    ma_giam_gia: { type: String, required: true, unique: true, uppercase: true, trim: true }, // Mã code khuyến mãi (VD: SALE50, FREESHIP)
    muc_giam: { 
        type: mongoose.Schema.Types.Mixed,                              // Mức giảm (số tiền hoặc %)
        required: true,
        get: v => (v && typeof v === 'object' && v.$numberDecimal) ? parseFloat(v.$numberDecimal) : (v ? parseFloat(v.toString()) : 0)
    },
    loai: { type: String, enum: ['phan_tram', 'so_tien'], default: 'phan_tram' }, // Loại giảm: phan_tram (%) hoặc so_tien (VNĐ)
    gia_tri_toi_thieu: { 
        type: mongoose.Schema.Types.Mixed,                              // Đơn hàng tối thiểu để được áp dụng mã
        default: 0,
        get: v => (v && typeof v === 'object' && v.$numberDecimal) ? parseFloat(v.$numberDecimal) : (v ? parseFloat(v.toString()) : 0)
    },
    ngay_bat_dau: { type: Date, default: Date.now },                    // Thời gian bắt đầu có hiệu lực
    ngay_ket_thuc: { type: Date, required: true },                      // Thời gian hết hạn
    trang_thai: { type: Number, default: 1 },                           // Trạng thái hoạt động: 1 = Đang áp dụng, 0 = Tạm tắt
    created_at: { type: Date, default: Date.now }                       // Ngày tạo mã
}, {
    collection: 'phieu_giam_gia',
    timestamps: false,
    toJSON: { getters: true },
    toObject: { getters: true }
});

const Coupon = mongoose.model('Coupon', couponSchema);
export default Coupon;
