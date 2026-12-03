import mongoose from 'mongoose';

/**
 * Schema Ý kiến đóng góp & Liên hệ của khách hàng (Feedback)
 * Lưu trữ phản hồi trải nghiệm dịch vụ, góp ý giao diện hoặc thắc mắc
 */
const feedbackSchema = new mongoose.Schema({
    ho_ten: { type: String, required: true },              // Họ và tên người gửi góp ý
    email: { type: String, default: '' },                  // Địa chỉ email liên hệ
    so_sao: { type: Number, min: 1, max: 5, default: 5 },  // Điểm đánh giá trải nghiệm dịch vụ (1 - 5 sao)
    noi_dung: { type: String, required: true },            // Nội dung chi tiết lời góp ý/phản hồi
    hinh_anh: { type: String, default: null },             // Hình ảnh đính kèm (nếu có)
    trang_thai: { type: Number, default: 1 },              // Trạng thái: 1 = Hiển thị / Đã duyệt, 0 = Ẩn
    is_read: { type: Boolean, default: false },            // Trạng thái đã xem: false = Chưa xem (Mới), true = Đã xem
    reply_content: { type: String, default: null },        // Nội dung phản hồi của quản trị viên
    replied_at: { type: Date, default: null },             // Thời gian quản trị viên phản hồi
    replied_by: { type: String, default: null },           // Tên quản trị viên phản hồi
    created_at: { type: Date, default: Date.now }          // Thời gian gửi
}, {
    collection: 'gopy',
    timestamps: false
});

const Feedback = mongoose.model('Feedback', feedbackSchema);
export default Feedback;
