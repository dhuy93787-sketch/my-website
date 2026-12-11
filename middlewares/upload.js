import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Đảm bảo các thư mục lưu trữ file tải lên đã tồn tại
const uploadDirs = [
    'content/uploads',
    'content/feedback',
    'content/payments',
    'content/videos'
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
        } else if (file.fieldname === 'video_sanpham') {
            cb(null, 'content/videos');   // Video sản phẩm (MP4/WebM/MOV)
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
 * Bộ lọc định dạng file: Chấp nhận hình ảnh và video sản phẩm hợp lệ
 */
const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'video_sanpham') {
        const allowedVidExt = /^\.(mp4|webm|mov|m4v)$/i;
        const allowedVidMime = /^video\/(mp4|webm|quicktime|x-m4v)$/i;
        if (allowedVidExt.test(ext) && allowedVidMime.test(file.mimetype)) {
            return cb(null, true);
        }
        return cb(new Error('Chỉ chấp nhận file video hợp lệ (mp4, webm, mov)!'));
    }

    const allowedExt = /^\.(jpe?g|png|webp|gif)$/i;
    const allowedMime = /^image\/(jpeg|png|webp|gif)$/i;
    const extOk = allowedExt.test(ext);
    const mimeOk = allowedMime.test(file.mimetype);
    if (extOk && mimeOk) {
        return cb(null, true);
    }
    cb(new Error('Chỉ chấp nhận file hình ảnh hợp lệ (jpg, jpeg, png, webp, gif)!'));
};

/**
 * Cấu hình Multer chính với giới hạn dung lượng tối đa 50MB (hỗ trợ video sản phẩm)
 */
export const upload = multer({
    storage: storage,
    limits: { fileSize: 50 * 1024 * 1024 },
    fileFilter: fileFilter
});

/**
 * Middleware upload ảnh chính, nhiều ảnh phụ và video giới thiệu cho sản phẩm
 */
export const uploadProductMedia = upload.fields([
    { name: 'hinh_anh', maxCount: 1 },       // 1 ảnh đại diện chính
    { name: 'hinh_anh_phu', maxCount: 10 },  // Tối đa 10 ảnh phụ gallery
    { name: 'video_sanpham', maxCount: 1 }   // 1 video giới thiệu sản phẩm
]);

export default upload;
