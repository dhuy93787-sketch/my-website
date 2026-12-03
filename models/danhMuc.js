import mongoose from 'mongoose';

/**
 * Schema Danh mục sản phẩm (Category)
 * Dùng để phân loại các dòng nón, phụ kiện trên website
 */
const categorySchema = new mongoose.Schema({
    _id: { type: mongoose.Schema.Types.Mixed },                 // Khóa chính (hỗ trợ cả ObjectId và Number id)
    ten_danhmuc: { type: String, required: true },              // Tên danh mục (ví dụ: Nón Snapback, Nón Bucket,...)
    slug: { type: String, unique: true },                       // Đường dẫn thân thiện SEO (ví dụ: non-snapback)
    mo_ta: { type: String, default: '' },                       // Mô tả ngắn về danh mục
    created_at: { type: Date, default: Date.now }               // Ngày tạo danh mục
}, {
    collection: 'danhmuc',
    timestamps: false
});

const Category = mongoose.model('Category', categorySchema);
export default Category;
