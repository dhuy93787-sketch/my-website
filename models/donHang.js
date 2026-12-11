import mongoose from 'mongoose';

/**
 * Schema Chi tiết sản phẩm trong đơn hàng
 */
const orderItemSchema = new mongoose.Schema({
    sanpham_id: { type: mongoose.Schema.Types.Mixed, required: true }, // ID sản phẩm
    ten_sanpham: { type: String, required: true },                      // Tên sản phẩm tại thời điểm mua
    hinh_anh: { type: String, default: '' },                            // Ảnh sản phẩm
    so_luong: { type: Number, required: true, default: 1 },             // Số lượng đặt
    don_gia: { type: Number, required: true },                          // Đơn giá bán
    thanh_tien: { type: Number, required: true },                       // Thành tiền = đơn giá * số lượng
    mau_sac: { type: String, default: '' },                             // Màu sắc đã chọn
    kich_thuoc: { type: String, default: '' }                           // Kích thước đã chọn
}, { _id: false });

/**
 * Schema Nhật ký hành trình vận chuyển (Shipping Logs)
 */
const shippingLogSchema = new mongoose.Schema({
    trang_thai_vc: { 
        type: String, 
        enum: ['cho_lay_hang', 'da_lay_hang', 'dang_van_chuyen', 'dang_phan_cong', 'dang_giao', 'da_giao', 'that_bai', 'hoan_hang'],
        required: true 
    },
    mo_ta: { type: String, default: '' },                               // Diễn giải trạng thái kiện hàng
    dia_diem: { type: String, default: '' },                            // Bưu cục / Trạm trung chuyển
    nguoi_cap_nhat: { type: String, default: 'Admin' },                 // Người thực hiện cập nhật
    ma_van_don: { type: String, default: '' },                          // Mã vận đơn vận chuyển
    created_at: { type: Date, default: Date.now }                       // Thời điểm ghi nhận
});

/**
 * Schema Đơn hàng chính (Order Model)
 */
const orderSchema = new mongoose.Schema({
    _id: { type: mongoose.Schema.Types.Mixed },                         // Mã đơn dạng số hoặc ObjectId
    ma_donhang: { type: String, unique: true, required: true },          // Mã đơn hiển thị (VD: DH123456)
    user_id: { type: mongoose.Schema.Types.Mixed, default: null },      // ID khách hàng (nếu có tài khoản)
    nguoi_nhan: { type: String, required: true },                       // Họ tên người nhận hàng
    dien_thoai: { type: String, required: true },                       // Số điện thoại nhận hàng
    email: { type: String, default: '' },                               // Email người đặt
    dia_chi: { type: String, required: true },                          // Địa chỉ giao nhận chi tiết (đầy đủ)
    tinh_thanh: { type: String, default: '' },                          // Tỉnh / Thành phố phục vụ thống kê & Ads
    quan_huyen: { type: String, default: '' },                          // Quận / Huyện
    phuong_xa: { type: String, default: '' },                           // Phường / Xã
    ghi_chu: { type: String, default: '' },                             // Ghi chú đơn hàng của khách
    
    // Phương thức thanh toán
    phuong_thuc_tt: { 
        type: String, 
        enum: ['cod', 'bank_transfer', 'momo', 'payos'],
        default: 'cod' 
    },
    // Trạng thái thanh toán
    trang_thai_tt: { 
        type: String, 
        enum: ['chua_thanh_toan', 'da_thanh_toan', 'cho_xac_nhan', 'cho_hoan_tien', 'da_hoan_tien'],
        default: 'chua_thanh_toan' 
    },
    // Trạng thái đơn hàng tổng thể
    trang_thai_donhang: { 
        type: String, 
        enum: ['cho_xu_ly', 'da_xac_nhan', 'dang_giao', 'hoan_thanh', 'doi_tra', 'da_huy'],
        default: 'cho_xu_ly' 
    },
    
    // Thông tin vận chuyển & Logistics
    ma_van_don: { type: String, default: '' },                          // Mã vận đơn từ đơn vị vận chuyển
    don_vi_vc: { type: String, default: 'Giao Hàng Nhanh (GHN)' },       // Đơn vị giao nhận hàng
    trang_thai_van_chuyen: {
        type: String,
        enum: ['cho_lay_hang', 'da_lay_hang', 'dang_van_chuyen', 'dang_phan_cong', 'dang_giao', 'da_giao', 'that_bai', 'hoan_hang', ''],
        default: 'cho_lay_hang'
    },
    thong_tin_van_chuyen: { type: String, default: '' },                // Thông tin bổ sung lộ trình
    shipping_logs: [shippingLogSchema],                                 // Danh sách lịch sử cập nhật trạng thái vận chuyển
    da_hoan_kho: { type: Boolean, default: false },                     // Đã hoàn trả lại số lượng vào kho hay chưa
    is_admin_seen: { type: Boolean, default: false },                   // Quản trị viên đã xem thông báo đơn mới chưa

    // Thông tin tài chính đơn hàng
    tong_tien_hang: { type: Number, required: true, default: 0 },       // Tổng tiền hàng trước giảm giá
    giam_gia: { type: Number, default: 0 },                             // Số tiền được giảm
    ma_giam_gia: { type: String, default: '' },                         // Mã khuyến mãi đã dùng
    phi_van_chuyen: { type: Number, default: 0 },                       // Phí ship giao hàng
    tong_thanh_toan: { type: Number, required: true, default: 0 },      // Tổng tiền cuối cùng khách phải trả
    
    // Danh sách các mặt hàng đã mua
    san_pham: [orderItemSchema],
    
    // Thông tin thanh toán trực tuyến PayOS / Chuyển khoản
    payos_order_code: { type: Number, default: null },                  // Mã đơn hàng hệ thống PayOS
    bang_chung_tt: { type: String, default: null },                     // Link hình ảnh bill chuyển khoản ngân hàng

    // Thông tin tài khoản người thanh toán & hoàn tiền PayOS Payout tự động
    payer_bank_account: { type: String, default: '' },                  // Số tài khoản ngân hàng của khách đã chuyển tiền
    payer_bank_code: { type: String, default: '' },                     // Mã định danh ngân hàng (BIN / Bank code, VD: MB, VCB)
    payer_bank_name: { type: String, default: '' },                     // Tên ngân hàng người chuyển
    payer_account_name: { type: String, default: '' },                  // Họ tên chủ tài khoản người chuyển
    refund_reference_id: { type: String, default: '' },                 // Mã tham chiếu giao dịch chi hộ / hoàn tiền PayOS
    refund_at: { type: Date, default: null },                           // Thời điểm hoàn tiền thành công
    refund_amount: { type: Number, default: 0 },                        // Số tiền đã hoàn lại
    refund_note: { type: String, default: '' },                         // Ghi chú hoàn tiền
    created_at: { type: Date, default: Date.now },                      // Ngày giờ đặt hàng
    updated_at: { type: Date, default: Date.now }                       // Ngày giờ cập nhật gần nhất
}, {
    collection: 'donhang',
    timestamps: false
});

const Order = mongoose.model('Order', orderSchema);
export default Order;
