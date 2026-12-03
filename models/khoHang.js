import mongoose from 'mongoose';

/**
 * Schema Lịch sử Nhập / Xuất Kho Hàng (Stock History Model)
 * Lưu vết mọi hoạt động biến động số lượng tồn kho của sản phẩm
 */
const stockHistorySchema = new mongoose.Schema({
    sanpham_id: { type: mongoose.Schema.Types.Mixed, required: true }, // ID sản phẩm biến động kho
    ten_sanpham: { type: String, default: '' },                        // Tên sản phẩm lưu vết
    hinh_anh: { type: String, default: '' },                           // Ảnh đại diện sản phẩm
    so_luong_nhap: { type: Number, required: true },                   // Số lượng: số dương (+) nếu nhập/tăng, số âm (-) nếu xuất/giảm
    loai: { 
        type: String, 
        enum: ['nhap', 'xuat', 'giam', 'hoan_kho'], 
        default: 'nhap' 
    },                                                                 // Loại thao tác: nhập hàng, xuất kho, giảm trừ lỗi, hoàn kho đơn hủy
    gia_nhap: { type: Number, default: 0 },                            // Giá nhập vốn trên mỗi đơn vị
    nha_cung_cap: { type: String, default: 'Tổng kho H-CAP' },          // Nhà cung cấp / nguồn nhập hàng
    ghi_chu: { type: String, default: '' },                            // Diễn giải lý do nhập/xuất kho
    nguoi_nhap: { type: String, default: 'Admin' },                    // Tên người thực hiện
    user_email: { type: String, default: '' },                         // Email người thực hiện
    donhang_id: { type: mongoose.Schema.Types.Mixed, default: null },   // ID đơn hàng liên quan (nếu là xuất theo đơn / hoàn kho)
    created_at: { type: Date, default: Date.now }                      // Thời gian ghi nhận lịch sử
}, {
    collection: 'lich_su_nhap_kho',
    timestamps: false
});

const StockHistory = mongoose.model('StockHistory', stockHistorySchema);
export default StockHistory;
