import mongoose from 'mongoose';

/**
 * Schema Sản Phẩm (Product Model)
 * Quản lý thông tin chi tiết của nón, mũ thời trang, phụ kiện
 */
const productSchema = new mongoose.Schema({
    _id: { type: mongoose.Schema.Types.Mixed },                         // Khóa chính (hỗ trợ Number hoặc ObjectId)
    ten_sanpham: { type: String, required: true },                      // Tên sản phẩm tiếng Việt
    ten_sanpham_en: { type: String, default: '' },                      // Tên sản phẩm tiếng Anh (đa ngôn ngữ)
    slug: { type: String, unique: true },                               // Đường dẫn URL chuẩn SEO
    gia: { 
        type: mongoose.Schema.Types.Mixed,                              // Giá bán hiện tại
        required: true,
        get: v => (v && typeof v === 'object' && v.$numberDecimal) ? parseFloat(v.$numberDecimal) : (v ? parseFloat(v.toString()) : 0)
    },
    gia_nhap: { 
        type: mongoose.Schema.Types.Mixed,                              // Giá vốn nhập hàng (phục vụ tính lợi nhuận)
        default: 0,
        get: v => (v && typeof v === 'object' && v.$numberDecimal) ? parseFloat(v.$numberDecimal) : (v ? parseFloat(v.toString()) : 0)
    },
    gia_cu: { 
        type: mongoose.Schema.Types.Mixed,                              // Giá gốc trước khi giảm giá (nếu có gạch giá)
        default: null,
        get: v => (v && typeof v === 'object' && v.$numberDecimal) ? parseFloat(v.$numberDecimal) : (v ? parseFloat(v.toString()) : null)
    },
    chat_lieu: { type: String, default: 'Vải' },                        // Chất liệu sản phẩm (Cotton, Kaki, Vải dù,...)
    hinh_anh: { type: String, default: '' },                            // Ảnh đại diện chính
    hinh_anh_phu: { type: [String], default: [] },                      // Bộ sưu tập hình ảnh chi tiết phụ (Gallery)
    video_sanpham: { type: String, default: '' },                       // Video giới thiệu sản phẩm (MP4/WebM/MOV)
    mo_ta: { type: String, default: '' },                               // Mô tả chi tiết tiếng Việt
    mo_ta_en: { type: String, default: '' },                            // Mô tả chi tiết tiếng Anh
    danhmuc_id: { type: mongoose.Schema.Types.Mixed, default: 1 },      // Khóa ngoại liên kết danh mục
    thuong_hieu: { type: String, default: 'CapZone' },                  // Thương hiệu sản phẩm
    mau_sac: { type: String, default: 'Đen' },                          // Chuỗi màu sắc (VD: "Đen, Trắng, Be")
    danh_sach_mau: { type: [String], default: [] },                     // Mảng danh sách các màu sắc cho phép chọn
    kich_thuoc: { type: String, default: 'One size' },                  // Kích thước chuẩn
    so_luong_tong: { type: Number, default: 0 },                        // Số lượng tồn kho sẵn có
    trang_thai: { type: Number, default: 1 },                           // 1 = Đang bán, 0 = Tạm ẩn
    is_featured: { type: Number, default: 0 },                          // 1 = Sản phẩm nổi bật (trang chủ), 0 = Bình thường
    bien_the: [{                                                        // Danh sách biến thể màu / kích thước chi tiết
        mau_sac: String,
        kich_thuoc: String,
        so_luong: Number,
        hinh_anh: String
    }],
    created_at: { type: Date, default: Date.now }                       // Ngày tạo sản phẩm
}, {
    collection: 'sanpham',
    timestamps: false,
    toJSON: { getters: true },
    toObject: { getters: true }
});

// Hàm hỗ trợ chuyển đổi giá bán về kiểu Number chuẩn xác
productSchema.methods.getPriceNumber = function() {
    if (!this.gia) return 0;
    return typeof this.gia === 'number' ? this.gia : parseFloat(this.gia.toString());
};

// Hàm hỗ trợ chuyển đổi giá cũ về kiểu Number
productSchema.methods.getOldPriceNumber = function() {
    if (!this.gia_cu) return null;
    return typeof this.gia_cu === 'number' ? this.gia_cu : parseFloat(this.gia_cu.toString());
};

// Index tối ưu hiệu năng khi cửa hàng mở rộng lên hàng nghìn sản phẩm
productSchema.index({ trang_thai: 1, created_at: -1 });
productSchema.index({ trang_thai: 1, danhmuc_id: 1, gia: 1 });
productSchema.index({ trang_thai: 1, is_featured: -1 });
productSchema.index({ trang_thai: 1, chat_lieu: 1 });

const Product = mongoose.model('Product', productSchema);
export default Product;
