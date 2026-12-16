import crypto from 'crypto';
import Product from '../models/sanPham.js';

const getHashSecret = () => (
    process.env.URL_HASH_SECRET ||
    'chauanh_luxury_boutique_url_hmac_v1_2026'
);

/**
 * Chuẩn hóa tên thiết kế tiếng Việt sang chuỗi SEO Slug thanh lịch (VD: "ÁO TD CUT 2012" -> "ao-td-cut-2012")
 */
export function slugifyBoutiqueName(name = '') {
    const clean = String(name || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 72)
        .replace(/-+$/g, '');
    return clean || 'thiet-ke-chau-anh';
}

/**
 * Sinh mã định danh băm bảo mật HMAC-SHA256 12 ký tự (tiền tố "ca" + 10 ký tự hex) từ ID gốc
 * Không thể đoán ngược hay cộng trừ dò quét ID tuần tự
 */
export function generateProductHash(productId) {
    const hmac = crypto
        .createHmac('sha256', getHashSecret())
        .update(`chauanh:product:${String(productId)}`)
        .digest('hex')
        .slice(0, 10);
    return `ca${hmac}`;
}

/**
 * Tạo đường dẫn chuẩn Boutique: <ten-thiet-ke>-ca<10-hex-hash>
 * Ví dụ: ao-td-cut-2012-ca9f82c1d4a7
 */
export function buildBoutiqueSlug(name, productId) {
    const base = slugifyBoutiqueName(name);
    const hash = generateProductHash(productId);
    return `${base}-${hash}`;
}

/**
 * Tách hậu tố mã hash (ca + 10 ký tự hex) từ tham số URL nếu có
 */
export function extractBoutiqueHash(slugOrParam = '') {
    const match = String(slugOrParam || '').trim().toLowerCase().match(/(?:^|-)(ca[0-9a-f]{10})$/);
    return match ? match[1] : null;
}

/**
 * Trả về đường dẫn chi tiết sản phẩm chuẩn Boutique cho EJS & API
 */
export function getProductUrl(productOrId) {
    if (!productOrId) return '/sanpham';

    if (typeof productOrId === 'object') {
        const id = productOrId._id ?? productOrId.sanpham_id ?? productOrId.id;
        const existingSlug = String(productOrId.slug || '').trim();
        if (existingSlug && /(?:^|-)ca[0-9a-f]{10}$/.test(existingSlug)) {
            return `/sanphamchitiet/${existingSlug}`;
        }
        if (id !== undefined && id !== null && productOrId.ten_sanpham) {
            return `/sanphamchitiet/${buildBoutiqueSlug(productOrId.ten_sanpham, id)}`;
        }
        if (existingSlug) {
            return `/sanphamchitiet/${existingSlug}`;
        }
        if (id !== undefined && id !== null) {
            return `/sanphamchitiet/${id}`;
        }
        return '/sanpham';
    }

    return `/sanphamchitiet/${encodeURIComponent(String(productOrId).trim())}`;
}

/**
 * Tự động nâng cấp toàn bộ sản phẩm hiện có trong MongoDB sang chuẩn Boutique SEO Slug + HMAC Hash
 */
export async function ensureBoutiqueProductSlugs() {
    try {
        const products = await Product.find({}).select('_id ten_sanpham slug').lean();
        const bulkOps = [];

        for (const p of products) {
            if (p._id === undefined || p._id === null) continue;
            const expectedSlug = buildBoutiqueSlug(p.ten_sanpham, p._id);
            if (p.slug !== expectedSlug) {
                bulkOps.push({
                    updateOne: {
                        filter: { _id: p._id },
                        update: { $set: { slug: expectedSlug } }
                    }
                });
            }
        }

        if (bulkOps.length > 0) {
            await Product.bulkWrite(bulkOps, { ordered: false });
            console.log(`✨ [Boutique URL] Đã nâng cấp ${bulkOps.length} đường dẫn sản phẩm sang chuẩn SEO Slug + Hash.`);
        }
    } catch (err) {
        console.warn('⚠️ [Boutique URL] Không thể đồng bộ slug sản phẩm:', err.message);
    }
}
