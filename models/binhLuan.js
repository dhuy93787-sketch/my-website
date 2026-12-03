import mongoose from 'mongoose';

/**
 * Schema Bình luận và Đánh giá sao (Comment / Review)
 * Lưu trữ đánh giá của khách hàng đối với từng sản phẩm
 */
const commentSchema = new mongoose.Schema({
    sanpham_id: { type: mongoose.Schema.Types.Mixed, required: true }, // ID sản phẩm được đánh giá
    user_id: { type: mongoose.Schema.Types.Mixed, default: null },     // ID người dùng (nếu có tài khoản)
    ho_ten: { type: String, required: true },                          // Tên người đánh giá
    noi_dung: { type: String, required: true },                        // Nội dung nhận xét
    so_sao: { type: Number, min: 1, max: 5, default: 5 },              // Số sao đánh giá từ 1 đến 5 sao
    trang_thai: { type: Number, default: 1 },                          // Trạng thái: 1 = Hiển thị, 0 = Ẩn
    is_read: { type: Boolean, default: false },                        // Trạng thái đã xem: false = Chưa xem, true = Đã xem
    created_at: { type: Date, default: Date.now }                      // Thời gian gửi bình luận
}, {
    collection: 'binh_luan',
    timestamps: false
});

const Comment = mongoose.model('Comment', commentSchema);
export default Comment;
