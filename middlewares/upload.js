import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Đảm bảo các thư mục lưu trữ file tải lên đã tồn tại
const uploadDirs = [
    'content/uploads',
    'content/feedback',
    'content/payments'
];

uploadDirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
});

/**
 * Cấu hình nơi lưu và cách đặt tên file upload của Multer
 */
const storage = multer.diskStorage({
    // Xác định thư mục đích theo loại trường input upload
    destination: function (req, file, cb) {
        if (file.fieldname === 'feedback_image' || file.fieldname === 'hinh_anh_gopy') {
            cb(null, 'content/feedback'); // Ảnh đóng góp ý kiến
        } else if (file.fieldname === 'payment_proof' || file.fieldname === 'bang_chung_tt') {
            cb(null, 'content/payments'); // Ảnh bill thanh toán ngân hàng
        } else {
            cb(null, 'content');          // Ảnh sản phẩm và ảnh khác
        }
    },
    // Đặt tên file ngẫu nhiên và an toàn tránh trùng lặp
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '_' + Math.round(Math.random() * 1E6);
        const ext = path.extname(file.originalname);
        const name = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
        cb(null, `${uniqueSuffix}_${name}${ext}`);
    }
});

/**
 * Bộ lọc định dạng file: Chỉ cho phép các định dạng hình ảnh phổ biến
 */
const fileFilter = (req, file, cb) => {
    const allowedExt = /^\.(jpe?g|png|webp|gif)$/i;
    const allowedMime = /^image\/(jpeg|png|webp|gif)$/i;
    const extOk = allowedExt.test(path.extname(file.originalname).toLowerCase());
    const mimeOk = allowedMime.test(file.mimetype);
    if (extOk && mimeOk) {
        return cb(null, true);
    }
    cb(new Error('Chỉ chấp nhận file hình ảnh hợp lệ (jpg, jpeg, png, webp, gif)!'));
};

/**
 * Cấu hình Multer chính với giới hạn dung lượng tối đa 10MB
 */
export const upload = multer({
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // Giới hạn 10MB mỗi file
    fileFilter: fileFilter
});

/**
 * Middleware upload ảnh chính và nhiều ảnh phụ cho sản phẩm
 */
export const uploadProductMedia = upload.fields([
    { name: 'hinh_anh', maxCount: 1 },       // 1 ảnh đại diện chính
    { name: 'hinh_anh_phu', maxCount: 10 }   // Tối đa 10 ảnh phụ gallery
]);

export default upload;
