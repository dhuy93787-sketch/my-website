import mongoose from 'mongoose';

/**
 * Schema chi tiết từng món hàng trong giỏ
 */
const cartItemSchema = new mongoose.Schema({
    sanpham_id: { type: mongoose.Schema.Types.Mixed, required: true }, // ID sản phẩm
    ten_sanpham: String,                                              // Tên sản phẩm
    ten_sanpham_en: { type: String, default: '' },                    // Tên sản phẩm tiếng Anh
    hinh_anh: String,                                                 // Hình ảnh đại diện
    gia: Number,                                                      // Đơn giá tại thời điểm thêm
    so_luong: { type: Number, default: 1, min: 1 },                   // Số lượng mua
    mau_sac: { type: String, default: '' },                           // Màu sắc đã chọn
    kich_thuoc: { type: String, default: '' }                         // Kích thước đã chọn
}, { _id: false });

/**
 * Schema giỏ hàng chính (Cart)
 * Hỗ trợ lưu trữ cho cả người dùng đã đăng nhập (user_id) và khách vãng lai (session_id)
 */
const cartSchema = new mongoose.Schema({
    user_id: { type: mongoose.Schema.Types.Mixed, default: null },     // ID tài khoản (nếu đã đăng nhập)
    session_id: { type: String, default: null },                       // ID phiên cookie (nếu là khách vãng lai)
    items: [cartItemSchema],                                           // Danh sách các sản phẩm trong giỏ
    updated_at: { type: Date, default: Date.now }                      // Thời gian cập nhật giỏ hàng gần nhất
}, {
    collection: 'giohang',
    timestamps: false
});

const Cart = mongoose.model('Cart', cartSchema);
export default Cart;
