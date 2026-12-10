import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

/**
 * Schema Sổ địa chỉ giao hàng của người dùng
 */
const addressSchema = new mongoose.Schema({
    id_address: { type: mongoose.Schema.Types.Mixed }, // Mã định danh địa chỉ
    ho_ten: String,                                    // Tên người nhận
    dien_thoai: String,                                // Số điện thoại liên hệ
    dia_chi: String,                                   // Địa chỉ chi tiết (số nhà, tên đường)
    thanh_pho: String,                                 // Tỉnh / Thành phố
    quan_huyen: String,                                // Quận / Huyện
    phuong_xa: String,                                 // Phường / Xã
    ghi_chu: String,                                   // Ghi chú giao hàng
    mac_dinh: { type: Number, default: 0 }             // 1 = Địa chỉ mặc định, 0 = Địa chỉ phụ
}, { _id: false });

/**
 * Schema Người Dùng & Quản Trị Viên (User Model)
 * Quản lý tài khoản, mật khẩu, quyền hạn và phân nhóm
 */
const userSchema = new mongoose.Schema({
    _id: { type: mongoose.Schema.Types.Mixed },                                           // Khóa chính
    email: { type: String, required: true, unique: true },                                // Email đăng nhập duy nhất
    password_hash: { type: String, required: true },                                      // Mật khẩu đã băm (hash bcrypt)
    ho_ten: { type: String, default: '' },                                                // Họ và tên
    dien_thoai: { type: String, default: '' },                                            // Số điện thoại
    role: { type: String, enum: ['admin', 'customer', 'staff', 'user'], default: 'customer' }, // Vai trò người dùng trong hệ thống
    trang_thai: { type: Number, default: 1 },                                             // 1 = Đang hoạt động, 0 = Bị khóa
    addresses: [addressSchema],                                                           // Danh sách địa chỉ nhận hàng
    reset_token: { type: String, default: null },                                         // Token đặt lại mật khẩu
    reset_token_expires: { type: Date, default: null },                                   // Hạn dùng của token đặt lại mật khẩu
    verify_token: { type: String, default: null },                                        // Token kích hoạt tài khoản
    two_factor_enabled: { type: Boolean, default: false },                                // Bật xác thực 2 lớp (2FA OTP qua Email) cho Admin
    two_factor_email: { type: String, default: '' },                                      // Email nhận mã 2FA OTP & cảnh báo đăng nhập Admin
    failed_login_attempts: { type: Number, default: 0 },                                  // Số lần nhập sai mật khẩu liên tiếp
    lock_until: { type: Date, default: null },                                            // Thời điểm mở khóa nếu bị khóa tạm do nhập sai nhiều lần
    created_at: { type: Date, default: Date.now }                                         // Thời điểm tạo tài khoản
}, {
    collection: 'users',
    timestamps: false
});

/**
 * Phương thức so sánh mật khẩu (Hỗ trợ cả hash PHP $2y$ và Node.js $2a$ / $2b$)
 */
userSchema.methods.comparePassword = function(candidatePassword) {
    if (!this.password_hash) return false;
    let hash = this.password_hash;
    if (hash.startsWith('$2y$')) {
        hash = '$2a$' + hash.substring(4);
    }
    try {
        return bcrypt.compareSync(candidatePassword, hash);
    } catch (e) {
        return false;
    }
};

/**
 * Hàm tĩnh (Static method) tạo chuỗi hash bcrypt từ mật khẩu gốc
 */
userSchema.statics.hashPassword = function(password) {
    const salt = bcrypt.genSaltSync(10);
    return bcrypt.hashSync(password, salt);
};

const User = mongoose.model('User', userSchema);
export default User;
