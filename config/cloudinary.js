import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import dotenv from 'dotenv';
dotenv.config();

let configured = false;

export const isCloudinaryConfigured = () => {
    const hasUrl = Boolean((process.env.CLOUDINARY_URL || '').trim());
    const hasTriplet = Boolean(
        (process.env.CLOUDINARY_CLOUD_NAME || '').trim() &&
        (process.env.CLOUDINARY_API_KEY || '').trim() &&
        (process.env.CLOUDINARY_API_SECRET || '').trim()
    );
    return hasUrl || hasTriplet;
};

const ensureConfigured = () => {
    if (configured || !isCloudinaryConfigured()) return;
    if ((process.env.CLOUDINARY_CLOUD_NAME || '').trim()) {
        cloudinary.config({
            cloud_name: process.env.CLOUDINARY_CLOUD_NAME.trim(),
            api_key: process.env.CLOUDINARY_API_KEY.trim(),
            api_secret: process.env.CLOUDINARY_API_SECRET.trim(),
            secure: true
        });
    } else {
        cloudinary.config({ secure: true });
    }
    configured = true;
};

/**
 * Tải file ảnh hoặc video từ ổ đĩa tạm lên Cloudinary lưu trữ vĩnh viễn
 * Tự động dọn file tạm sau khi tải thành công để tiết kiệm dung lượng trên Render
 */
export const uploadFileToCloudinary = async (localFilePath, folder = 'chauanh/products', resourceType = 'auto') => {
    if (!isCloudinaryConfigured() || !localFilePath) return null;
    ensureConfigured();
    try {
        const result = await cloudinary.uploader.upload(localFilePath, {
            folder,
            resource_type: resourceType,
            overwrite: false,
            unique_filename: true
        });
        if (result && result.secure_url) {
            // Xóa file tạm trên server sau khi đã lưu vĩnh viễn lên Cloudinary
            fs.unlink(localFilePath, () => {});
            return result.secure_url;
        }
        return null;
    } catch (err) {
        console.error('[Cloudinary] Lỗi tải file lên đám mây:', err.message);
        return null;
    }
};

/**
 * Tải ảnh base64 (từ khung chat AI Admin) trực tiếp lên Cloudinary
 */
export const uploadBase64ToCloudinary = async (base64Data, mimeType = 'image/jpeg', folder = 'chauanh/products') => {
    if (!isCloudinaryConfigured() || !base64Data) return null;
    ensureConfigured();
    try {
        const dataUri = `data:${mimeType};base64,${base64Data}`;
        const result = await cloudinary.uploader.upload(dataUri, {
            folder,
            resource_type: 'image',
            unique_filename: true
        });
        return result?.secure_url || null;
    } catch (err) {
        console.error('[Cloudinary] Lỗi tải ảnh base64:', err.message);
        return null;
    }
};

/**
 * Chuẩn hóa đường dẫn ảnh/video cho giao diện (hỗ trợ cả URL Cloudinary https:// và file cục bộ /content/)
 */
export const resolveMediaUrl = (val, fallback = 'chauanh_p1_1.jpg') => {
    const raw = (val || '').toString().trim();
    if (!raw) return fallback ? (fallback.startsWith('/') || /^https?:\/\//i.test(fallback) ? fallback : `/content/${fallback}`) : '';
    if (/^https?:\/\//i.test(raw) || raw.startsWith('/') || raw.startsWith('data:')) {
        return raw;
    }
    return `/content/${raw}`;
};

export default {
    isCloudinaryConfigured,
    uploadFileToCloudinary,
    uploadBase64ToCloudinary,
    resolveMediaUrl
};
