import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Product from '../models/sanPham.js';
import Category from '../models/danhMuc.js';
import Comment from '../models/binhLuan.js';
import Order from '../models/donHang.js';
import StockHistory from '../models/khoHang.js';
import { ensureProductsTranslatedEn, translateTextToEn, isCorruptedTranslation, cleanTranslationText } from '../utils/translateToEn.js';
import { isCloudinaryConfigured, uploadBase64ToCloudinary } from '../config/cloudinary.js';
import { buildBoutiqueSlug, extractBoutiqueHash, getProductUrl } from '../utils/productUrl.js';
import { getOrderingState, setOrderingState } from '../utils/storeSettings.js';
import {
    getActiveCouponsForAi,
    resolveViewingProductFromPath,
    lookupCustomerOrdersForAi,
    buildAdminExecutiveSnapshot,
    executeAdvancedAdminAction
} from '../utils/aiIntelligence.js';

const __spFilename = fileURLToPath(import.meta.url);
const __spDirname = path.dirname(__spFilename);

// Bộ nhớ đệm (In-Memory Cache 30 giây) cho danh mục & sản phẩm của Trợ lý AI Khách Hàng — giảm ~1 giây truy vấn MongoDB mỗi tin nhắn
let aiCustomerCatalogCache = {
    products: null,
    categories: null,
    expiresAt: 0
};

export function invalidateAiCatalogCache() {
    aiCustomerCatalogCache.expiresAt = 0;
}

async function saveAiBase64Image(base64Data, mimeType = 'image/jpeg') {
    try {
        if (!base64Data) return '';
        if (isCloudinaryConfigured()) {
            const cloudUrl = await uploadBase64ToCloudinary(base64Data, mimeType, 'chauanh/products');
            if (cloudUrl) return cloudUrl;
        }
        const extMap = { 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/jpeg': '.jpg', 'image/jpg': '.jpg' };
        const ext = extMap[String(mimeType).toLowerCase()] || '.jpg';
        const filename = `ai_prod_${Date.now()}_${Math.floor(Math.random() * 10000)}${ext}`;
        const contentDir = path.join(__spDirname, '..', 'content');
        if (!fs.existsSync(contentDir)) fs.mkdirSync(contentDir, { recursive: true });
        fs.writeFileSync(path.join(contentDir, filename), Buffer.from(base64Data, 'base64'));
        return filename;
    } catch (e) {
        console.warn('[AI Save Image] Failed:', e.message);
        return '';
    }
}


export const getProducts = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.p) || 1);
        const limit = 12;
        const skip = (page - 1) * limit;

        const { 
            sort = 'latest', 
            material = '', 
            q = '', 
            category = '',
            price_range = '',
            min_price = '',
            max_price = '',
            discount_only = '',
            in_stock = ''
        } = req.query;

        // Xây dựng câu truy vấn bộ lọc MongoDB
        const query = { trang_thai: 1 };

        if (material) {
            const materialMap = {
                'silk': 'lụa',
                'velvet': 'nhung',
                'tweed': 'tweed',
                'cashmere': 'cashmere',
                'lace': 'ren',
                'leather': 'da',
                'fabric': 'vải',
                'wool': 'dạ'
            };
            const mapped = materialMap[material.trim().toLowerCase()];
            if (mapped) {
                query.chat_lieu = new RegExp(mapped + '|' + material, 'i');
            } else {
                query.chat_lieu = new RegExp(material, 'i');
            }
        }

        if (category) {
            query.danhmuc_id = isNaN(category) ? category : Number(category);
        }

        // Bộ lọc khoảng giá thời trang cao cấp (hỗ trợ cả mức mới & cũ)
        if (price_range === 'under_1m') {
            query.gia = { $lt: 1000000 };
        } else if (price_range === '1m_2m') {
            query.gia = { $gte: 1000000, $lte: 2000000 };
        } else if (price_range === 'above_2m') {
            query.gia = { $gt: 2000000 };
        } else if (price_range === 'under_300') {
            query.gia = { $lt: 300000 };
        } else if (price_range === '300_600') {
            query.gia = { $gte: 300000, $lte: 600000 };
        } else if (price_range === 'above_600') {
            query.gia = { $gt: 600000 };
        } else if (min_price || max_price) {
            query.gia = {};
            if (min_price && !isNaN(min_price)) query.gia.$gte = Number(min_price);
            if (max_price && !isNaN(max_price)) query.gia.$lte = Number(max_price);
        }

        if (discount_only === '1') {
            query.gia_cu = { $exists: true, $ne: null, $gt: 0 };
        }

        if (in_stock === '1') {
            query.so_luong_tong = { $gt: 0 };
        }

        if (q && q.trim()) {
            const trimmedQ = q.trim();
            const words = trimmedQ.split(/\s+/).filter(Boolean);
            if (words.length > 1) {
                // Tách từng từ đơn: Sản phẩm khớp nếu mỗi từ xuất hiện trong tên, mô tả, chất liệu hoặc thương hiệu
                query.$and = words.map(word => {
                    const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    const wRegex = new RegExp(esc, 'i');
                    return {
                        $or: [
                            { ten_sanpham: wRegex },
                            { ten_sanpham_en: wRegex },
                            { mo_ta: wRegex },
                            { chat_lieu: wRegex },
                            { thuong_hieu: wRegex }
                        ]
                    };
                });
            } else {
                const esc = trimmedQ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const regex = new RegExp(esc, 'i');
                query.$or = [
                    { ten_sanpham: regex },
                    { ten_sanpham_en: regex },
                    { mo_ta: regex },
                    { chat_lieu: regex },
                    { thuong_hieu: regex }
                ];
            }
        }

        // Xây dựng tùy chọn sắp xếp
        let sortOption = { created_at: -1, _id: -1 };
        if (sort === 'price_asc') {
            sortOption = { gia: 1 };
        } else if (sort === 'price_desc') {
            sortOption = { gia: -1 };
        } else if (sort === 'oldest') {
            sortOption = { created_at: 1, _id: 1 };
        } else if (sort === 'name_asc') {
            sortOption = { ten_sanpham: 1 };
        } else if (sort === 'featured') {
            sortOption = { is_featured: -1, created_at: -1 };
        }

        const [products, totalCount, categories, materials] = await Promise.all([
            Product.find(query).sort(sortOption).skip(skip).limit(limit).lean(),
            Product.countDocuments(query),
            Category.find({}).lean(),
            Product.distinct('chat_lieu', { trang_thai: 1, chat_lieu: { $nin: ['', null] } }).catch(() => [])
        ]);

        const isEn = res.locals.lang === 'en';
        if (isEn) {
            await ensureProductsTranslatedEn(products);
        }

        const totalPages = Math.ceil(totalCount / limit) || 1;

        res.render('danhSachSanPham', {
            title: isEn ? 'Fashion Collection — Châu Anh' : 'Bộ Sưu Tập Thời Trang — Châu Anh',
            products,
            categories,
            materials: materials && materials.length ? materials : ['Lụa Tơ Tằm', 'Nhung Lụa', 'Dạ Tweed', 'Da Thật'],
            currentPage: page,
            totalPages,
            totalProducts: totalCount,
            currentSort: sort,
            currentMaterial: material,
            currentKeyword: q,
            currentCategory: category,
            currentPriceRange: price_range,
            currentMinPrice: min_price,
            currentMaxPrice: max_price,
            currentDiscountOnly: discount_only,
            currentInStock: in_stock,
            page: 'sanpham'
        });
    } catch (error) {
        console.error('Error fetching products:', error);
        res.status(500).render('danhSachSanPham', {
            title: 'Bộ Sưu Tập Thời Trang — Châu Anh',
            products: [],
            categories: [],
            materials: ['Lụa Tơ Tằm', 'Nhung Lụa', 'Dạ Tweed', 'Da Thật'],
            currentPage: 1,
            totalPages: 1,
            totalProducts: 0,
            currentSort: 'latest',
            currentMaterial: '',
            currentKeyword: '',
            currentCategory: '',
            currentPriceRange: '',
            currentMinPrice: '',
            currentMaxPrice: '',
            currentDiscountOnly: '',
            currentInStock: '',
            page: 'sanpham',
            error: 'Lỗi khi tải danh sách sản phẩm.'
        });
    }
};

export const getProductDetail = async (req, res) => {
    try {
        const rawParam = String(req.params.id || req.query.id || '').trim();
        let product = null;

        if (rawParam) {
            const orFilters = [{ slug: rawParam }];
            const hashSuffix = extractBoutiqueHash(rawParam);
            if (hashSuffix) {
                orFilters.push({ slug: new RegExp(`(?:^|-)${hashSuffix}$`, 'i') });
            }
            if (!isNaN(rawParam)) {
                orFilters.push({ _id: Number(rawParam) });
            }
            orFilters.push({ _id: rawParam });

            product = await Product.findOne({ $or: orFilters }).lean();
        }

        const isAdminPreview = Boolean(req.session && req.session.adminUser);
        if (!product || (product.trang_thai !== 1 && !isAdminPreview)) {
            return res.status(404).render('404', {
                title: 'Sản phẩm tạm ngừng bán — Châu Anh',
                page: '404',
                error: 'Sản phẩm này không tồn tại hoặc hiện đã tạm ngừng bán.'
            });
        }

        // Chuẩn hóa đường dẫn sang Boutique SEO Slug + Hash & tự động chuyển hướng 301 nếu khách vào bằng ID số cũ
        const canonicalSlug = buildBoutiqueSlug(product.ten_sanpham, product._id);
        if (product.slug !== canonicalSlug) {
            product.slug = canonicalSlug;
            Product.updateOne({ _id: product._id }, { $set: { slug: canonicalSlug } }).catch(() => {});
        }
        if (req.params.id !== canonicalSlug) {
            const extraParams = new URLSearchParams();
            for (const [k, v] of Object.entries(req.query || {})) {
                if (k !== 'id' && v !== undefined && v !== null) extraParams.set(k, String(v));
            }
            const qs = extraParams.toString();
            return res.redirect(301, `/sanphamchitiet/${canonicalSlug}${qs ? '?' + qs : ''}`);
        }

        const [relatedProducts, comments, category] = await Promise.all([
            Product.find({ 
                _id: { $ne: product._id }, 
                danhmuc_id: product.danhmuc_id, 
                trang_thai: 1 
            }).limit(4).lean(),
            Comment.find({ sanpham_id: product._id, trang_thai: 1 }).sort({ created_at: -1 }).lean(),
            Category.findOne({ _id: product.danhmuc_id }).lean()
        ]);

        // Nếu sản phẩm từng bị dính chuỗi lỗi dịch MYMEMORY WARNING thì làm sạch & tự phục hồi ngay
        if (isCorruptedTranslation(product.ten_sanpham_en) || isCorruptedTranslation(product.mo_ta_en)) {
            await ensureProductsTranslatedEn(product, true);
        } else {
            product.ten_sanpham_en = cleanTranslationText(product.ten_sanpham_en);
            product.mo_ta_en = cleanTranslationText(product.mo_ta_en);
        }

        const isEn = res.locals.lang === 'en';
        if (isEn) {
            await ensureProductsTranslatedEn(product, true);
            await ensureProductsTranslatedEn(relatedProducts);
        }

        res.render('chiTietSanPham', {
            title: `${(isEn && product.ten_sanpham_en) ? product.ten_sanpham_en : product.ten_sanpham} — Châu Anh`,
            product,
            relatedProducts,
            comments,
            category,
            page: 'sanphamchitiet'
        });
    } catch (error) {
        console.error('Error in product detail:', error);
        res.redirect('/sanpham');
    }
};

export const postComment = async (req, res) => {
    try {
        const { sanpham_id, ho_ten, noi_dung, so_sao } = req.body;
        const userId = req.session.user ? req.session.user._id : null;

        const normalizedId = isNaN(sanpham_id) ? sanpham_id : Number(sanpham_id);
        const isSpamComment = /google'?s?\s+search\s+index|searchindexer|searchregister|indexlive|https?:\/\/|[a-z0-9\-]+\.(?:pro|live|xyz|top|click)\b/i.test(`${ho_ten || ''} ${noi_dung || ''}`);
        if (!isSpamComment && noi_dung && String(noi_dung).trim()) {
            await Comment.create({
                sanpham_id: normalizedId,
                user_id: userId,
                ho_ten: ho_ten || (req.session.user ? req.session.user.ho_ten : 'Khách hàng'),
                noi_dung,
                so_sao: Number(so_sao) || 5,
                is_read: false,
                created_at: new Date()
            });
        }

        const prod = await Product.findOne({ _id: normalizedId }).select('_id ten_sanpham slug').lean();
        res.redirect(`${getProductUrl(prod || normalizedId)}#comments`);
    } catch (error) {
        console.error('Error posting comment:', error);
        res.redirect('back');
    }
};

// AI Stylist recommendations endpoint - Hệ thống đề xuất AI thông minh đa chiều 4.0
export const aiStylist = async (req, res) => {
    try {
        const rawPrompt = (req.query.prompt || req.body.prompt || '').trim();
        const prompt = rawPrompt.toLowerCase();
        
        // 1. Phân tích các chiều dữ liệu (Semantic Dimensions)
        const intents = {
            colors: [],
            materials: [],
            styles: [],
            faceShapes: [],
            contexts: [],
            priceMax: null,
            priceMin: null,
            isCheap: false,
            isLuxury: false
        };

        // 1.1 Phân tích Mức giá & Ngân sách
        if (prompt.match(/dưới 200|<=?\s*200|< 200|200k trở xuống|giá rẻ|sinh viên|tiết kiệm|bình dân/)) {
            intents.priceMax = 200000;
            intents.isCheap = true;
        } else if (prompt.match(/dưới 300|<=?\s*300|< 300|300k trở xuống|tầm trung/)) {
            intents.priceMax = 300000;
        } else if (prompt.match(/dưới 500|<=?\s*500|< 500|500k trở xuống/)) {
            intents.priceMax = 500000;
        } else if (prompt.match(/cao cấp|xịn|luxury|luxe|đẳng cấp|sang trọng|tiền triệu|vip/)) {
            intents.isLuxury = true;
        }

        // 1.2 Phân tích Màu sắc
        const colorDict = [
            { key: 'đen', synonyms: ['đen', 'black', 'tối màu', 'all black'] },
            { key: 'trắng', synonyms: ['trắng', 'white', 'sáng màu', 'all white'] },
            { key: 'xám', synonyms: ['xám', 'ghi', 'grey', 'gray'] },
            { key: 'nâu', synonyms: ['nâu', 'bò', 'caramel', 'brown', 'da bò'] },
            { key: 'be', synonyms: ['be', 'kem', 'cream', 'beige', 'sữa'] },
            { key: 'xanh', synonyms: ['xanh', 'blue', 'navy', 'xanh dương', 'xanh lá', 'rêu', 'denim'] },
            { key: 'camo', synonyms: ['camo', 'rằn ri', 'quân đội', 'lính'] },
            { key: 'đỏ', synonyms: ['đỏ', 'red', 'đỏ đô', 'maroon'] }
        ];
        colorDict.forEach(c => {
            if (c.synonyms.some(s => prompt.includes(s))) {
                intents.colors.push(c.key);
            }
        });

        // 1.3 Phân tích Chất liệu thời trang cao cấp
        if (prompt.match(/da|leather|da thật|calfskin|túi|clutch/)) intents.materials.push('da');
        if (prompt.match(/lụa|silk|organza|satin|tơ tằm|mềm|mát/)) intents.materials.push('lụa');
        if (prompt.match(/tweed|dạ|boucle|cashmere|khoác|vest|blazer/)) intents.materials.push('tweed', 'dạ', 'cashmere');
        if (prompt.match(/nhung|velvet/)) intents.materials.push('nhung');
        if (prompt.match(/ren|lace/)) intents.materials.push('ren');

        // 1.4 Phân tích Bối cảnh & Phong cách thời trang
        if (prompt.match(/dạ hội|tiệc|gala|sự kiện|sang trọng|quyến rũ|đầm|váy/)) {
            intents.styles.push('evening');
        }
        if (prompt.match(/công sở|blazer|vest|đi làm|thanh lịch|quý phái|tối giản|minimalist|quần/)) {
            intents.styles.push('office');
        }
        if (prompt.match(/tweed|tiểu thư|cổ điển|paris|vintage|retro|classic/)) {
            intents.styles.push('tweed');
        }
        if (prompt.match(/dạo phố|nhẹ nhàng|nàng thơ|lụa|hẹn hò|trà chiều|mùa hè|du lịch/)) {
            intents.styles.push('resort');
        }
        if (prompt.match(/mùa đông|thu đông|khoác|cashmere|ấm/)) {
            intents.styles.push('winter');
        }
        if (prompt.match(/túi|phụ kiện|quà|tặng|sinh nhật|vợ|bạn gái|mẹ|vip/)) {
            intents.styles.push('gift');
        }

        // 2. Lấy danh sách toàn bộ thiết kế đang mở bán
        const allProducts = await Product.find({ trang_thai: 1 }).lean();

        // 3. Tính điểm độ tương thích (Châu Anh Matching Algorithm)
        const scoredProducts = allProducts.map(product => {
            let score = 55;
            const reasons = [];

            const pName = (product.ten_sanpham || '').toLowerCase();
            const pDesc = (product.mo_ta || '').toLowerCase();
            const pColor = (product.mau_sac || '').toLowerCase();
            const pMaterial = (product.chat_lieu || '').toLowerCase();
            const pPrice = typeof product.gia === 'number' ? product.gia : parseFloat(product.gia?.toString() || '0');

            if (intents.priceMax) {
                if (pPrice <= intents.priceMax) {
                    score += 35;
                    reasons.push(`Mức giá ${pPrice.toLocaleString('vi-VN')}₫ phù hợp ngân sách`);
                } else {
                    score -= 35;
                }
            } else if (intents.isLuxury) {
                if (pPrice >= 1500000) {
                    score += 35;
                    reasons.push('Thuộc dòng Châu Anh chế tác thủ công giới hạn');
                }
            }

            if (intents.colors.length > 0) {
                const hasColor = intents.colors.some(c => pColor.includes(c) || pName.includes(c) || pDesc.includes(c));
                if (hasColor) {
                    score += 40;
                    reasons.push(`Sắc độ ${product.mau_sac || 'chủ đạo'} tôn da và hợp gu`);
                }
            }

            if (intents.materials.length > 0) {
                const hasMat = intents.materials.some(m => pMaterial.includes(m) || pName.includes(m) || pDesc.includes(m));
                if (hasMat) {
                    score += 35;
                    reasons.push(`Chất liệu ${product.chat_lieu || 'thượng hạng'} mềm mịn, đứng phom`);
                }
            }

            if (intents.styles.includes('evening') && (pName.includes('đầm') || pMaterial.includes('nhung') || pMaterial.includes('ren'))) {
                score += 40;
                reasons.push('Phom chiết eo & chất liệu bắt sáng nhẹ tôn trọn đường cong dạ tiệc');
            }
            if (intents.styles.includes('office') && (pName.includes('blazer') || pName.includes('sơ mi') || pName.includes('quần'))) {
                score += 40;
                reasons.push('Đường cắt may sắc sảo, tôn khí chất thanh lịch nơi công sở & gặp gỡ đối tác');
            }
            if (intents.styles.includes('tweed') && (pName.includes('tweed') || pMaterial.includes('tweed'))) {
                score += 45;
                reasons.push('Tinh thần tiểu thư Paris cổ điển với viền dệt đỏ đô sang trọng');
            }
            if (intents.styles.includes('resort') && (pMaterial.includes('lụa') || pColor.includes('kem'))) {
                score += 35;
                reasons.push('Lụa tơ tằm rủ nhẹ bay bổng, thanh thoát cho buổi trà chiều & dạo phố');
            }
            if (intents.styles.includes('winter') && (pName.includes('khoác') || pMaterial.includes('cashmere') || pMaterial.includes('tweed'))) {
                score += 40;
                reasons.push('Giữ ấm êm ái mà vẫn giữ phom dáng kiêu kỳ mùa thu đông');
            }
            if (intents.styles.includes('gift') && (pName.includes('túi') || pName.includes('clutch') || product.is_featured === 1)) {
                score += 40;
                reasons.push('Đóng hộp quà Châu Anh sang trọng, món quà tinh tế đầy đẳng cấp');
            }

            if (rawPrompt) {
                const words = rawPrompt.toLowerCase().split(/\s+/).filter(w => w.length > 1);
                words.forEach(word => {
                    if (pName.includes(word)) score += 18;
                    if (pDesc.includes(word)) score += 10;
                });
            }

            if (product.is_featured === 1) score += 10;

            const matchRate = Math.min(99, Math.max(82, Math.round((score / 165) * 100)));
            const finalReason = reasons.length > 0
                ? reasons.slice(0, 2).join(' • ')
                : 'Đường cắt may Châu Anh chuẩn mực, chất liệu tuyển chọn tôn khí chất thanh lịch';

            return {
                ...product,
                score,
                match_rate: matchRate,
                ai_reason: finalReason
            };
        });

        scoredProducts.sort((a, b) => b.score - a.score);
        const topProducts = scoredProducts.slice(0, 8);

        let adviceTag = '✨ Châu Anh Stylist AI';
        let adviceText = '';
        const tips = [];
        const detectedTags = [];

        if (intents.styles.includes('evening')) {
            detectedTags.push('Bối cảnh: Dạ tiệc & Sự kiện');
            adviceTag = '👑 Tuyệt Tác Đầm Dạ Hội — Kiêu Sa & Quyến Rũ';
            adviceText = 'Sắc đỏ đô nhung và ren Pháp của Châu Anh được thiết kế để tôn vinh làn da sáng và đường nét thanh thoát dưới ánh đèn buổi tiệc.';
            tips.push('Phối cùng túi clutch ánh kim hoặc đỏ đô đồng điệu và trang sức ngọc trai / vàng mảnh.');
            tips.push('Giày cao gót mũi nhọn màu nude hoặc kem nhạt sẽ giúp vóc dáng thêm thanh mảnh.');
        } else if (intents.styles.includes('office')) {
            detectedTags.push('Phong cách: Quý cô Thanh lịch');
            adviceTag = '✨ Tailoring Thanh Lịch — Khí Chất Nữ Lãnh Đạo';
            adviceText = 'Sự kết hợp giữa áo blazer đỏ rượu vang hoặc sơ mi lụa cổ nơ cùng quần palazzo kem ngà tạo nên tổng thể vừa quyền lực vừa mềm mại.';
            tips.push('Sơ vin áo lụa kem nhạt cùng quần suông lưng cao để kéo dài tỷ lệ đôi chân.');
            tips.push('Điểm xuyết thêm túi xách da phom cứng phối khăn lụa đặc trưng của Châu Anh.');
        } else if (intents.styles.includes('tweed')) {
            detectedTags.push('Phong cách: Parisian Tweed');
            adviceTag = '🥂 Tinh Thần Cổ Điển Pháp — Set Dạ Tweed Độc Bản';
            adviceText = 'Chất liệu dạ tweed dệt nổi trên nền kem nhạt điểm viền đỏ đô mang đến vẻ đẹp tiểu thư đài các, sang trọng vượt thời gian.';
            tips.push('Có thể diện nguyên set đồng bộ hoặc tách lẻ áo khoác tweed phối cùng chân váy lụa.');
        } else if (intents.styles.includes('gift')) {
            detectedTags.push('Mục đích: Quà tặng & Phụ kiện VIP');
            adviceTag = '🎁 Gợi Ý Quà Tặng Thượng Lưu Tinh Tế';
            adviceText = 'Các mẫu túi da thật chế tác thủ công và thiết kế lụa của Châu Anh luôn được đóng gói chỉn chu trong hộp cứng sắc kem – đỏ đô sang trọng.';
            tips.push('Hỗ trợ thiệp viết tay theo yêu cầu và đổi mẫu linh hoạt trong 7 ngày.');
        } else if (rawPrompt) {
            adviceTag = `✨ Đề Xuất Thiết Kế Cho: "${rawPrompt}"`;
            adviceText = `AI Stylist của Châu Anh đã phân tích gu thẩm mỹ "${rawPrompt}" để tuyển chọn những thiết kế hài hòa nhất về phom dáng, chất liệu và bảng màu đỏ đô – kem nhạt.`;
            tips.push('Chạm vào từng thiết kế bên dưới để xem chi tiết chất liệu và bảng màu.');
        } else {
            adviceTag = `✨ Bộ Sưu Tập Châu Anh ${res.locals?.currentYear || new Date().getFullYear()}`;
            adviceText = 'Hội tụ nghệ thuật cắt may thủ công tinh xảo trên nền lụa tơ tằm, nhung lụa, dạ tweed và da thật trong hai gam màu biểu tượng: Đỏ Đô & Kem Nhạt.';
            tips.push('Phối hợp sắc đỏ đô trầm ấm cùng phụ kiện kem nhạt để tạo điểm nhấn sang trọng, hài hòa.');
        }

        const advice = {
            tag: adviceTag,
            text: adviceText,
            tips: tips,
            detected_tags: detectedTags,
            accuracy: '98%'
        };

        if (req.xhr || req.headers.accept?.includes('json') || req.query.format === 'json') {
            if (!aiPowered && mode === 'admin' && /doanh thu|lợi nhuận|loi nhuan|báo cáo|bao cao|tỉnh|tinh|bán chạy|ban chay|bán nhiều|ban nhieu|tháng|thang/.test(lowerMsg) && adminReportTextFallback) {
            reply = adminReportTextFallback;
            finalProducts = [];
        }

        return res.json({
                success: true,
                products: topProducts,
                advice,
                count: topProducts.length,
                prompt: rawPrompt
            });
        }

        res.render('trangChu', {
            title: 'AI Stylist — Châu Anh',
            featuredProducts: topProducts,
            newProducts: topProducts,
            categories: [],
            feedbacks: [],
            page: 'home'
        });
    } catch (error) {
        console.error('Error in AI Stylist:', error);
        res.status(500).json({ success: false, message: 'Lỗi phân tích AI Stylist', error: error.message });
    }
};

// Hàm hỗ trợ loại bỏ dấu tiếng Việt chuẩn xác
const removeVietnameseTones = (str) => {
    if (!str) return '';
    return str
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();
};

// API tự động gợi ý tìm kiếm sản phẩm theo từ khóa (Fuzzy & Tokenized Relevance Search)
export const searchAutocomplete = async (req, res) => {
    try {
        const q = (req.query.q || '').trim();
        if (!q) return res.json({ results: [] });

        const qLower = q.toLowerCase();
        const qNoTone = removeVietnameseTones(q);

        // Tách các từ đơn (tokens)
        const tokens = qLower.split(/\s+/).filter(Boolean);
        const tokensNoTone = qNoTone.split(/\s+/).filter(Boolean);

        // Lấy tất cả sản phẩm đang kinh doanh
        const products = await Product.find({ trang_thai: 1 })
            .select('_id ten_sanpham ten_sanpham_en gia gia_cu hinh_anh slug chat_lieu thuong_hieu')
            .lean();

        // Chấm điểm mức độ liên quan cho từng sản phẩm
        const scoredProducts = [];

        for (const p of products) {
            const tenLower = (p.ten_sanpham || '').toLowerCase();
            const tenNoTone = removeVietnameseTones(p.ten_sanpham || '');
            const tenEnLower = (p.ten_sanpham_en || '').toLowerCase();
            const chatLieuLower = (p.chat_lieu || '').toLowerCase();
            const chatLieuNoTone = removeVietnameseTones(p.chat_lieu || '');
            const thuongHieuLower = (p.thuong_hieu || '').toLowerCase();

            let score = 0;

            // 1. Khớp chính xác toàn bộ cụm từ
            if (tenLower.includes(qLower)) {
                score += 150;
            } else if (tenNoTone.includes(qNoTone)) {
                score += 120;
            }

            if (chatLieuLower.includes(qLower) || chatLieuNoTone.includes(qNoTone)) {
                score += 80;
            }

            // 2. Khớp từng từ đơn (Tokenized Matching)
            let matchedTokenCount = 0;
            tokens.forEach((t, i) => {
                const tNoTone = tokensNoTone[i] || t;
                let tokenHit = false;

                if (tenLower.includes(t)) {
                    score += 40;
                    tokenHit = true;
                } else if (tenNoTone.includes(tNoTone)) {
                    score += 30;
                    tokenHit = true;
                } else if (tenEnLower.includes(t)) {
                    score += 25;
                    tokenHit = true;
                }

                if (chatLieuLower.includes(t) || chatLieuNoTone.includes(tNoTone)) {
                    score += 35;
                    tokenHit = true;
                }

                if (thuongHieuLower.includes(t)) {
                    score += 20;
                    tokenHit = true;
                }

                if (tokenHit) matchedTokenCount++;
            });

            // Thưởng điểm cao nếu sản phẩm chứa ĐẦY ĐỦ tất cả các từ trong cụm từ tìm kiếm (VD: có cả "nón" và "da")
            if (tokens.length > 1 && matchedTokenCount === tokens.length) {
                score += 100;
            }

            // Nếu có sự liên quan
            if (score > 0) {
                let numGia = 0;
                if (p.gia && typeof p.gia === 'object' && p.gia.$numberDecimal) {
                    numGia = parseFloat(p.gia.$numberDecimal);
                } else if (p.gia) {
                    numGia = parseFloat(p.gia.toString());
                }

                let numGiaCu = null;
                if (p.gia_cu && typeof p.gia_cu === 'object' && p.gia_cu.$numberDecimal) {
                    numGiaCu = parseFloat(p.gia_cu.$numberDecimal);
                } else if (p.gia_cu) {
                    numGiaCu = parseFloat(p.gia_cu.toString());
                }

                let imgUrl = '/content/chauanh_p1_1.jpg';
                if (p.hinh_anh) {
                    if (p.hinh_anh.startsWith('http') || p.hinh_anh.startsWith('/')) {
                        imgUrl = p.hinh_anh;
                    } else {
                        imgUrl = `/content/${p.hinh_anh}`;
                    }
                }

                scoredProducts.push({
                    _id: p._id,
                    ten_sanpham: p.ten_sanpham,
                    ten_sanpham_en: p.ten_sanpham_en || '',
                    gia: numGia,
                    gia_cu: numGiaCu,
                    hinh_anh: imgUrl,
                    chat_lieu: p.chat_lieu || 'Vải',
                    thuong_hieu: p.thuong_hieu || 'Châu Anh',
                    slug: p.slug || buildBoutiqueSlug(p.ten_sanpham, p._id),
                    url: getProductUrl(p),
                    score,
                    matchedAll: matchedTokenCount === tokens.length
                });
            }
        }

        // Sắp xếp: Ưu tiên đơn khớp nhiều từ nhất, sau đó đến score cao nhất
        scoredProducts.sort((a, b) => {
            if (a.matchedAll && !b.matchedAll) return -1;
            if (!a.matchedAll && b.matchedAll) return 1;
            return b.score - a.score;
        });

        // Lấy tối đa 6 sản phẩm liên quan nhất
        const topResults = scoredProducts.slice(0, 6);

        res.json({ results: topResults });
    } catch (error) {
        console.error('Lỗi API searchAutocomplete:', error);
        res.status(500).json({ results: [], error: error.message });
    }
};

// ===== AI CHAT TƯ VẤN SIZE SỐ, CÂN NẶNG & SẢN PHẨM TRỰC TIẾP THEO KHO SHOP =====
const CHAU_ANH_SIZE_CHART = [
    { size: 'S',  weightMin: 40, weightMax: 49, heightMin: 148, heightMax: 160, bust: '80–84', waist: '62–66', hip: '86–90' },
    { size: 'M',  weightMin: 49, weightMax: 55, heightMin: 155, heightMax: 166, bust: '84–88', waist: '66–70', hip: '90–94' },
    { size: 'L',  weightMin: 55, weightMax: 62, heightMin: 160, heightMax: 170, bust: '88–92', waist: '70–75', hip: '94–98' },
    { size: 'XL', weightMin: 62, weightMax: 72, heightMin: 162, heightMax: 176, bust: '92–98', waist: '75–81', hip: '98–104' }
];

function extractBodyMetrics(text) {
    const t = text.toLowerCase();
    let heightCm = null;
    let weightKg = null;
    let waistCm = null;
    let bustCm = null;

    // 1. Chiều cao: 1m58, 1m6, 1.62m, 162cm, cao 160
    const mHeight = t.match(/1\s*[m\.,]\s*(\d{1,2})\b/);
    if (mHeight) {
        const dec = mHeight[1].length === 1 ? Number(mHeight[1]) * 10 : Number(mHeight[1]);
        heightCm = 100 + dec;
    } else {
        const cmHeight = t.match(/(?:cao\s*)?(1[4-8]\d)\s*(?:cm)?\b/);
        if (cmHeight) heightCm = Number(cmHeight[1]);
    }

    // 2. Cân nặng: 48kg, 52 cân, 55 ký, nặng 50
    const kgMatch = t.match(/(\d{2}(?:[.,]\d)?)\s*(?:kg|kí|ký|cân|can)\b/) || t.match(/(?:nặng|nang)\s*(\d{2}(?:[.,]\d)?)\b/);
    if (kgMatch) {
        const val = parseFloat(kgMatch[1].replace(',', '.'));
        if (val >= 35 && val <= 95) weightKg = val;
    }

    // 3. Số đo eo / ngực nếu khách có cung cấp
    const waistMatch = t.match(/(?:eo|vòng\s*2|v2)\s*[:=]?\s*(\d{2})\b/);
    if (waistMatch) waistCm = Number(waistMatch[1]);

    const bustMatch = t.match(/(?:ngực|nguc|vòng\s*1|v1)\s*[:=]?\s*(\d{2,3})\b/);
    if (bustMatch) bustCm = Number(bustMatch[1]);

    return { heightCm, weightKg, waistCm, bustCm };
}

function calculateRecommendedSize({ heightCm, weightKg, waistCm, bustCm }) {
    if (!heightCm && !weightKg && !waistCm && !bustCm) return null;

    let scoreIdx = 1; // 0=S, 1=M, 2=L, 3=XL
    let fitNote = '';

    if (weightKg !== null) {
        if (weightKg < 48.5) scoreIdx = 0;
        else if (weightKg < 54.5) scoreIdx = 1;
        else if (weightKg < 61.5) scoreIdx = 2;
        else scoreIdx = 3;
    } else if (waistCm !== null) {
        if (waistCm <= 65) scoreIdx = 0;
        else if (waistCm <= 70) scoreIdx = 1;
        else if (waistCm <= 75) scoreIdx = 2;
        else scoreIdx = 3;
    } else if (heightCm !== null) {
        if (heightCm < 156) scoreIdx = 0;
        else if (heightCm < 163) scoreIdx = 1;
        else if (heightCm < 169) scoreIdx = 2;
        else scoreIdx = 3;
    }

    // Điều chỉnh theo tỷ lệ chiều cao + cân nặng
    if (heightCm !== null && weightKg !== null) {
        if (heightCm >= 166 && scoreIdx === 0) {
            scoreIdx = 1;
            fitNote = 'Vì bạn có chiều cao nổi bật, tăng lên size M sẽ giúp độ dài váy/áo và cầu vai chuẩn phom thanh lịch hơn.';
        } else if (heightCm <= 154 && weightKg >= 53 && scoreIdx === 1) {
            fitNote = 'Nếu bạn thích mặc thoải mái phần eo hoặc chọn phom ôm sát, có thể cân nhắc nhích lên size L.';
        } else if (waistCm !== null && waistCm > 70 && scoreIdx < 2) {
            scoreIdx = 2;
            fitNote = `Với vòng eo ${waistCm}cm, chọn size L sẽ giúp tôn dáng nhẹ nhàng và thoải mái khi cử động.`;
        } else if (weightKg >= 48 && weightKg <= 50 && scoreIdx === 0) {
            fitNote = 'Bạn đang ở ngưỡng giao giữa S và M — thích ôm tôn dáng chọn S, thích mặc thoáng nhẹ chọn M.';
        } else if (weightKg >= 54 && weightKg <= 56 && scoreIdx === 1) {
            fitNote = 'Bạn đang ở ngưỡng giao giữa M và L — phom suông chọn M, phom ôm eo hoặc chất liệu ít co giãn chọn L.';
        }
    }

    const chart = CHAU_ANH_SIZE_CHART[scoreIdx];
    return { ...chart, fitNote };
}

function stripVnTones(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase();
}

export const aiChatAssistant = async (req, res) => {
    try {
        const message = (req.body?.message || req.query?.message || '').toString().trim();
        const currentPath = (req.body?.currentPath || req.query?.currentPath || '').toString().trim();
        const history = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];
        const reqLang = (req.body?.lang || req.query?.lang || req.session?.lang || 'vi') === 'en' ? 'en' : 'vi';
        const isEn = reqLang === 'en';
        const mode = req.body?.mode === 'admin' ? 'admin' : 'customer';
        const isVerifiedAdmin = Boolean(
            req.session?.adminUser ||
            (req.session?.user && (req.session.user.vai_tro === 'admin' || req.session.user.role === 'admin'))
        );
        const isAdminMode = mode === 'admin' && isVerifiedAdmin;
        const rawImageBase64 = (req.body?.imageBase64 || '').toString().trim();
        const imageBase64 = rawImageBase64.includes(',') ? rawImageBase64.split(',').pop() : rawImageBase64;
        const imageMime = (req.body?.imageMime || 'image/jpeg').toString().trim();
        const hasImage = Boolean(imageBase64 && imageBase64.length > 50);

        if (!message && !hasImage) {
            if (!aiPowered && mode === 'admin' && /doanh thu|lợi nhuận|loi nhuan|báo cáo|bao cao|tỉnh|tinh|bán chạy|ban chay|bán nhiều|ban nhieu|tháng|thang/.test(lowerMsg) && adminReportTextFallback) {
            reply = adminReportTextFallback;
            finalProducts = [];
        }

        return res.json({
                success: true,
                reply: 'Chào bạn đến với **Châu Anh**! Bạn chỉ cần nhắn **chiều cao, cân nặng** (ví dụ: *1m58 nặng 48kg*) hoặc **mẫu đồ bạn đang tìm** (đầm, set đồ, áo, quần...), mình sẽ tư vấn size chuẩn và gợi ý ngay các thiết kế có sẵn tại shop nhé.',
                recommendedSize: null,
                products: [],
                quickReplies: [
                    'Cao 1m58 nặng 48kg mặc size gì?',
                    'Bảng size chuẩn Châu Anh',
                    'Gợi ý đầm đi tiệc dưới 1.5 triệu',
                    'Tư vấn set đồ công sở'
                ]
            });
        }

        const lowerMsgEarly = message.toLowerCase();
        const lowerNoAccentEarly = stripVnTones(lowerMsgEarly);

        // Xử lý TỨC THÌ lệnh của Quản trị viên — CHỈ KHI ĐANG Ở TRONG TRANG ADMIN (isAdminMode = mode === 'admin' && isVerifiedAdmin)
        // Tuyệt đối không thực thi lệnh Admin ở trang Khách hàng (mode === 'customer') và không khớp nhầm các câu hỏi "Tại sao...?"
        if (isAdminMode && !hasImage && message) {
            const isQuestionForm = /\?|tai sao|vi sao|sao lai|nhu the nao|la sao|co dang|dang bi|\bhoi\b/.test(lowerNoAccentEarly);
            const isPauseOrderingCmd =
                !isQuestionForm && (
                    /(khong cho|ko cho|k cho|dung cho|cam|chan|khoa|tam khoa|tat|dong|tam ngung|tam dung|ngung)\s+(?:ai\s+|khach\s+|khach hang\s+|nguoi dung\s+|moi nguoi\s+)?(dat hang|mua hang|nhan don|dat don|thanh toan|len don)/.test(lowerNoAccentEarly) ||
                    /^(tat|khoa|tam khoa|tam ngung)\s+(dat hang|nhan don)/.test(lowerNoAccentEarly)
                );

            const isNegativePrefix = /(khong|ko|chua|dung)\s+(cho|bat|mo)/.test(lowerNoAccentEarly);
            const isAskingOrdersInfo = isQuestionForm || /(xem|hoi|kiem tra|bao nhieu|thong ke|danh sach)\s+(don|dat hang)/.test(lowerNoAccentEarly);
            const isResumeOrderingCmd =
                !isPauseOrderingCmd &&
                !isNegativePrefix &&
                !isAskingOrdersInfo &&
                (
                    /(bat|bat lai|mo|mo lai|mo khoa|cho phep|cho|tiep tuc|khoi phuc)\s+(?:ai\s+|khach\s+|khach hang\s+|nguoi dung\s+|moi nguoi\s+|lai\s+)?(dat hang|mua hang|nhan don|dat don)/.test(lowerNoAccentEarly) ||
                    (/^(bat|mo|bat lai|mo lai)$/i.test(lowerNoAccentEarly.trim()) && history.some(h => /dat hang|nhan don|tam khoa/.test(stripVnTones((h?.text || '').toLowerCase()))))
                );

            if (isPauseOrderingCmd) {
                const customNoteMatch = message.match(/(?:thông báo|thong bao|ghi chú|ghi chu|lý do|ly do|nhắn|nhan)\s*[:\-]?\s*(.{6,220})$/i);
                const customMessageVi = customNoteMatch ? customNoteMatch[1].trim() : '';
                const adminActor = req.session?.adminUser?.ho_ten || req.session?.user?.ho_ten || 'Admin Châu Anh';
                const updated = await setOrderingState({
                    enabled: false,
                    customMessageVi,
                    updatedBy: adminActor
                });
                return res.json({
                    success: true,
                    aiPowered: true,
                    reply: `🔒 Đã **TẠM KHÓA NHẬN ĐẶT HÀNG** trên toàn cửa hàng **Châu Anh** theo lệnh của bạn!\n\n• **Hiển thị:** Khách hàng vẫn vào website xem đầy đủ hình ảnh, giá và thông tin sản phẩm bình thường.\n• **Chặn đặt đơn:** Mọi nút *Thêm vào giỏ / Tiến hành thanh toán / Đặt hàng* đều đã khóa và hiển thị thông báo:\n> *"${updated.messageVi}"*\n\nKhi nào muốn mở lại, bạn chỉ cần nhắn **"Bật đặt hàng"** hoặc **"Cho phép đặt hàng"** nhé!`,
                    recommendedSize: null,
                    detectedColors: [],
                    detectedStyle: '',
                    pendingAction: null,
                    executedActionResult: 'Đã tạm khóa chức năng đặt hàng (khách vẫn xem sản phẩm bình thường).',
                    products: [],
                    quickReplies: ['Bật đặt hàng', 'Báo cáo doanh thu tháng này']
                });
            }

            if (isResumeOrderingCmd) {
                const adminActor = req.session?.adminUser?.ho_ten || req.session?.user?.ho_ten || 'Admin Châu Anh';
                await setOrderingState({
                    enabled: true,
                    updatedBy: adminActor
                });
                return res.json({
                    success: true,
                    aiPowered: true,
                    reply: `✅ Đã **MỞ LẠI ĐẶT HÀNG** trên toàn cửa hàng **Châu Anh**!\n\nThông báo tạm ngưng đã được gỡ bỏ — khách hàng hiện có thể thêm sản phẩm vào giỏ và đặt mua bình thường ngay lập tức.`,
                    recommendedSize: null,
                    detectedColors: [],
                    detectedStyle: '',
                    pendingAction: null,
                    executedActionResult: 'Đã mở lại chức năng nhận đặt hàng trực tuyến.',
                    products: [],
                    quickReplies: ['Tạm khóa đặt hàng', 'Báo cáo doanh thu tháng này']
                });
            }

            // Fast-path chính xác 100% cho lệnh Admin XÓA BÌNH LUẬN / GÓP Ý / ĐÁNH GIÁ (theo số sao, spam quảng cáo, hoặc xóa hết)
            const isDeleteReviewCmd =
                !isQuestionForm &&
                /(xoa|go|don|loai bo)\b/.test(lowerNoAccentEarly) &&
                /(binh luan|gop y|danh gia|phan hoi|review|feedback|comment|spam|rac)/.test(lowerNoAccentEarly);

            if (isDeleteReviewCmd) {
                const actionPayload = { type: 'delete_reviews', scope: 'all' };
                const rangeMatch = lowerNoAccentEarly.match(/(\d)\s*(?:den|toi|-|~|hoac|va)\s*(\d)\s*sao/);
                const underMatch = lowerNoAccentEarly.match(/(?:duoi|nho hon|<|<=|tu)\s*(\d)\s*sao(?:\s*tro xuong)?|(\d)\s*sao\s*tro xuong/);
                const singleStarMatch = lowerNoAccentEarly.match(/\b([1-5])\s*sao\b/);

                if (rangeMatch) {
                    const a = Number(rangeMatch[1]);
                    const b = Number(rangeMatch[2]);
                    actionPayload.minStars = Math.min(a, b);
                    actionPayload.maxStars = Math.max(a, b);
                } else if (underMatch) {
                    const maxVal = Number(underMatch[1] || underMatch[2]);
                    const isStrictUnder = /\bduoi\s*\d|\bnho hon\s*\d|<\s*\d/.test(lowerNoAccentEarly) && !/<=/.test(lowerNoAccentEarly);
                    actionPayload.minStars = 1;
                    actionPayload.maxStars = Math.max(1, isStrictUnder ? maxVal - 1 : maxVal);
                } else if (singleStarMatch) {
                    actionPayload.minStars = Number(singleStarMatch[1]);
                    actionPayload.maxStars = Number(singleStarMatch[1]);
                }

                if (/spam|rac|quang cao|tieng anh|bot|seo/.test(lowerNoAccentEarly)) {
                    actionPayload.onlySpam = true;
                } else if (/tat ca|toan bo|het/.test(lowerNoAccentEarly) && !actionPayload.minStars) {
                    actionPayload.deleteAll = true;
                } else if (!actionPayload.minStars) {
                    const byAuthor = message.match(/(?:của|cua|tên|ten)\s+([A-Za-zÀ-ỹ0-9_.\-\s]{2,35})$/i);
                    if (byAuthor) actionPayload.keyword = byAuthor[1].trim();
                }

                const resultMsg = await executeAdvancedAdminAction(actionPayload, [], req.session?.adminUser?.ho_ten || 'Admin Châu Anh');
                return res.json({
                    success: true,
                    aiPowered: true,
                    reply: resultMsg,
                    recommendedSize: null,
                    detectedColors: [],
                    detectedStyle: '',
                    pendingAction: null,
                    executedActionResult: resultMsg,
                    products: [],
                    quickReplies: ['Xóa bình luận spam quảng cáo', 'Kiểm tra góp ý còn lại', 'Báo cáo doanh thu tháng này']
                });
            }
        }

        const orderingState = await getOrderingState();
        const isAskingSizeTableEarly = /^(bảng size|bang size|xem bảng size|xem bang size|bảng size chuẩn châu anh|bang size chuan chau anh|thông số size|thong so size|các size|cac size)[\s!?.]*$/i.test(lowerMsgEarly);
        const isPurePolicyEarly = /^(chính sách đổi trả|chinh sach doi tra|chính sách đổi size|chính sách đổi size của shop|chinh sach doi size cua shop|địa chỉ shop|dia chi shop)[\s!?.]*$/i.test(lowerMsgEarly);
        const isGreetingEarly = /^(hi|hello|chào|chao|xin chào|xin chao|chào shop|chao shop|shop ơi|shop oi|alo)[\s!?.]*$/i.test(lowerMsgEarly);

        // Phản hồi TỨC THÌ (< 5ms, không cần đợi DB hay Gemini) cho các câu chào hỏi / nút Bảng Size / Chính Sách cố định
        if (mode === 'customer' && !hasImage && !isEn && (isGreetingEarly || isAskingSizeTableEarly || isPurePolicyEarly)) {
            let fastReply = '';
            let fastQuick = [
                'Cao 1m60 nặng 52kg mặc size gì?',
                'Gợi ý đầm đi tiệc dưới 1.5 triệu',
                'Xem set đồ nữ thanh lịch',
                'Chính sách đổi size của shop'
            ];
            if (isGreetingEarly) {
                fastReply = `Chào bạn! Mình là **Trợ lý AI Châu Anh**.\n\nBạn chỉ cần nhắn **chiều cao & cân nặng** (ví dụ: *1m58 48kg*) hoặc **mẫu trang phục đang tìm** (đầm, set đồ, áo, quần...), mình sẽ báo **size chuẩn nhất** và gợi ý ngay các thiết kế có sẵn tại shop nhé!`;
            } else if (isAskingSizeTableEarly) {
                fastReply = `**Bảng size chuẩn thiết kế Châu Anh:**\n` +
                    CHAU_ANH_SIZE_CHART.map(s => `• **Size ${s.size}**: ${s.weightMin}–${s.weightMax}kg | ${s.heightMin}–${s.heightMax}cm (Ngực ${s.bust} • Eo ${s.waist} • Mông ${s.hip}cm)`).join('\n') +
                    `\n\nBạn nhắn thêm **chiều cao & cân nặng** của mình để mình chọn chính xác phom đồ vừa vặn nhất nhé!`;
                fastQuick = ['Cao 1m55 nặng 46kg mặc size gì?', 'Cao 1m60 nặng 52kg mặc size gì?', 'Gợi ý đầm đi tiệc sang trọng'];
            } else {
                fastReply = `**Chính sách mua sắm tại Châu Anh:**\n• **Đổi size / đổi mẫu linh hoạt trong 7 ngày** (còn nguyên tem mác, chưa qua sử dụng).\n• **Giao hàng toàn quốc**, được kiểm tra hàng trước khi nhận.\n• **Showroom:** Tân Bình, TP. Hồ Chí Minh • **Hotline/Zalo:** **0354 717 445** (08:30 – 21:30).`;
            }
            return res.json({
                success: true,
                aiPowered: true,
                reply: fastReply,
                recommendedSize: null,
                detectedColors: [],
                detectedStyle: '',
                pendingAction: null,
                executedActionResult: '',
                products: [],
                quickReplies: fastQuick
            });
        }

        // Lấy danh sách sản phẩm gọn nhẹ (projection) — dùng RAM Cache 30s cho khách hàng để phản hồi tức thì, Admin luôn lấy trực tiếp từ DB
        const isAuthenticatedAdmin = mode === 'admin' && Boolean(req.session && req.session.adminUser);
        let allProducts;
        let allCategories;
        const nowCacheMs = Date.now();

        if (!isAuthenticatedAdmin && aiCustomerCatalogCache.products && aiCustomerCatalogCache.categories && nowCacheMs < aiCustomerCatalogCache.expiresAt) {
            allProducts = aiCustomerCatalogCache.products;
            allCategories = aiCustomerCatalogCache.categories;
        } else {
            [allProducts, allCategories] = await Promise.all([
                Product.find(isAuthenticatedAdmin ? {} : { trang_thai: 1 })
                    .select('_id ten_sanpham ten_sanpham_en slug gia gia_cu chat_lieu mau_sac kich_thuoc mo_ta mo_ta_en danhmuc_id hinh_anh so_luong_tong is_featured trang_thai created_at')
                    .sort({ is_featured: -1, created_at: -1 })
                    .lean(),
                Category.find({}).select('_id ten_danhmuc').lean()
            ]);
            if (!isAuthenticatedAdmin) {
                aiCustomerCatalogCache = {
                    products: allProducts,
                    categories: allCategories,
                    expiresAt: nowCacheMs + 30000
                };
            }
        }

        const catMap = new Map(allCategories.map(c => [String(c._id), c.ten_danhmuc || '']));

        // Kết hợp ngữ cảnh hội thoại gần nhất để nhớ chiều cao / cân nặng nếu khách hỏi tiếp
        const combinedContext = [
            ...history.filter(h => h && h.role === 'user').map(h => h.text || ''),
            message
        ].join(' ');

        const currentMetrics = extractBodyMetrics(message);
        const contextMetrics = extractBodyMetrics(combinedContext);
        const metrics = (currentMetrics.heightCm || currentMetrics.weightKg || currentMetrics.waistCm || currentMetrics.bustCm)
            ? currentMetrics
            : contextMetrics;

        const sizeRec = calculateRecommendedSize(metrics);
        const lowerMsg = message.toLowerCase();
        const lowerNoAccent = stripVnTones(lowerMsg);

        // Xử lý trực tiếp siêu nhanh lệnh Admin bật/tắt TOÀN BỘ sản phẩm (chính xác 100% kể cả khi có hàng nghìn mẫu)
        if (isAuthenticatedAdmin && !hasImage) {
            const isAllTarget = /toan bo|tat ca|het|toàn bộ|tất cả|hết|all/.test(lowerNoAccent) && /san pham|mau|sp|hang|product/.test(lowerNoAccent);
            const isTurnOffAll = isAllTarget && /(?:^|\s)(tat|an|ngung|dung|khoa|hide|off)(?:\s|$)/.test(lowerNoAccent) && !/(mo|bat|hien|show|on)\s+lai/.test(lowerNoAccent);
            const isTurnOnAll = isAllTarget && /(?:^|\s)(mo|bat|hien|khoi phuc|show|on)(?:\s|$)/.test(lowerNoAccent);

            if (isTurnOffAll) {
                const upd = await Product.updateMany({}, { $set: { trang_thai: 0 } });
                invalidateAiCatalogCache();
                return res.json({
                    success: true,
                    aiPowered: true,
                    reply: `✅ Đã **tắt (ẩn) toàn bộ ${upd.matchedCount} sản phẩm** khỏi trang khách hàng theo lệnh của bạn.\n\nKhi nào cần mở bán lại, bạn chỉ cần nhắn **"Mở lại toàn bộ sản phẩm"** nhé!`,
                    recommendedSize: null,
                    detectedColors: [],
                    detectedStyle: '',
                    pendingAction: null,
                    executedActionResult: `Đã tắt toàn bộ ${upd.matchedCount} sản phẩm.`,
                    products: [],
                    quickReplies: ['Mở lại toàn bộ sản phẩm', 'Báo cáo doanh thu tháng này']
                });
            }

            if (isTurnOnAll) {
                const upd = await Product.updateMany({}, { $set: { trang_thai: 1 } });
                invalidateAiCatalogCache();
                return res.json({
                    success: true,
                    aiPowered: true,
                    reply: `✅ Đã **mở bán lại toàn bộ ${upd.matchedCount} sản phẩm** trên cửa hàng Châu Anh theo lệnh của bạn!`,
                    recommendedSize: null,
                    detectedColors: [],
                    detectedStyle: '',
                    pendingAction: null,
                    executedActionResult: `Đã mở bán lại toàn bộ ${upd.matchedCount} sản phẩm.`,
                    products: [],
                    quickReplies: ['Tắt toàn bộ sản phẩm', 'Báo cáo doanh thu tháng này']
                });
            }
        }

        // Phân tích ngân sách
        let maxPrice = null;
        let minPrice = null;
        const underMil = lowerMsg.match(/(?:dưới|duoi|<|tầm|tam|khoảng|khoang)\s*(\d+(?:[.,]\d+)?)\s*(?:tr|triệu|trieu)/);
        const underK = lowerMsg.match(/(?:dưới|duoi|<|tầm|tam)\s*(\d{3,4})\s*k\b/);
        const overMil = lowerMsg.match(/(?:trên|tren|>|từ|tu)\s*(\d+(?:[.,]\d+)?)\s*(?:tr|triệu|trieu)/);
        if (underMil) maxPrice = Math.round(parseFloat(underMil[1].replace(',', '.')) * 1000000);
        else if (underK) maxPrice = Number(underK[1]) * 1000;
        if (overMil) minPrice = Math.round(parseFloat(overMil[1].replace(',', '.')) * 1000000);

        // Chấm điểm mức độ khớp sản phẩm thực tế trong shop
        const keywordTokens = lowerNoAccent
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter(w => w.length >= 2 && !['mac', 'size', 'nang', 'cao', 'cho', 'hoi', 'shop', 'tu', 'van', 'gi', 'nao', 'co', 'khong', 'dep', 'nhe', 'voi', 'cua', 'chau', 'anh', 'muon', 'tim', 'mua', 'goi', 'duoi', 'tren', 'trieu'].includes(w));

        const scored = allProducts.map(p => {
            const gia = Number(p.gia?.toString() || 0);
            const catName = catMap.get(String(p.danhmuc_id)) || '';
            const fullText = stripVnTones(`${p.ten_sanpham || ''} ${p.chat_lieu || ''} ${p.mau_sac || ''} ${p.mo_ta || ''} ${catName}`);

            let score = p.noi_bat ? 5 : 0;

            // Khớp danh mục / loại đồ
            if ((lowerNoAccent.includes('dam') || lowerNoAccent.includes('vay') || lowerNoAccent.includes('tiec')) && (fullText.includes('dam') || fullText.includes('vay'))) score += 35;
            if ((lowerNoAccent.includes('set') || lowerNoAccent.includes('bo do') || lowerNoAccent.includes('cong so')) && fullText.includes('set')) score += 35;
            if ((lowerNoAccent.includes('ao') || lowerNoAccent.includes('blouse') || lowerNoAccent.includes('thun')) && (fullText.includes('ao') || catName.toLowerCase().includes('áo'))) score += 30;
            if ((lowerNoAccent.includes('quan') || lowerNoAccent.includes('jean')) && (fullText.includes('quan') || fullText.includes('jean'))) score += 35;

            // Khớp chất liệu / từ khóa chi tiết
            keywordTokens.forEach(tok => {
                if (fullText.includes(tok)) score += 18;
            });

            // Khớp tầm giá
            if (maxPrice !== null) {
                if (gia <= maxPrice) score += 25;
                else score -= 30;
            }
            if (minPrice !== null) {
                if (gia >= minPrice) score += 20;
                else score -= 20;
            }

            return {
                _id: p._id,
                ten_sanpham: p.ten_sanpham,
                ten_sanpham_en: p.ten_sanpham_en || '',
                slug: p.slug || buildBoutiqueSlug(p.ten_sanpham, p._id),
                gia,
                gia_cu: p.gia_cu ? Number(p.gia_cu.toString()) : null,
                chat_lieu: p.chat_lieu || 'Thiết kế Châu Anh',
                mau_sac: p.mau_sac || '',
                kich_thuoc: p.kich_thuoc || 'Freesize',
                mo_ta: p.mo_ta || '',
                mo_ta_en: p.mo_ta_en || '',
                danh_muc: catName,
                hinh_anh: p.hinh_anh || 'chauanh_p1_1.jpg',
                so_luong: p.so_luong_tong ?? 10,
                score
            };
        });

        scored.sort((a, b) => b.score - a.score);
        let matchedProducts = scored.filter(p => p.score > 10).slice(0, 3);
        if (matchedProducts.length === 0) {
            matchedProducts = scored.slice(0, 3);
        }

        // Xây dựng câu trả lời tự nhiên, chính xác dựa trên dữ liệu thực tế của shop
        let reply = '';
        let quickReplies = [
            'Cao 1m60 nặng 52kg mặc size gì?',
            'Gợi ý đầm đi tiệc dưới 1.5 triệu',
            'Xem set đồ nữ thanh lịch',
            'Chính sách đổi size của shop'
        ];

        const isAskingSizeTable = /bảng size|bang size|thông số size|thong so size|các size|cac size/.test(lowerMsg);
        const isGreeting = isGreetingEarly;

        const isAskingPolicy = /đổi size|doi size|đổi trả|doi tra|ship|giao hàng|giao hang|hotline|liên hệ|lien he/.test(lowerMsg);
        if (isGreeting) {
            reply = `Chào bạn! Mình là **Trợ lý AI Châu Anh**.\n\nBạn chỉ cần nhắn **chiều cao & cân nặng** (ví dụ: *1m58 48kg*) hoặc **loại trang phục muốn tìm** (đầm, set đồ, áo thiết kế, quần...), mình sẽ chọn **size chuẩn nhất** và gợi ý ngay các mẫu đang có sẵn tại shop cho bạn nhé!`;
        } else if (isAskingPolicy && !sizeRec) {
            reply = `Chính sách tại **Châu Anh**:\n• **Đổi size linh hoạt trong 7 ngày** nếu mặc chưa vừa (sản phẩm còn nguyên tem mác).\n• **Giao hàng toàn quốc** nhanh chóng, kiểm tra sản phẩm trước khi nhận.\n• Hotline hỗ trợ trực tiếp: **0354 717 445** (08:30 – 21:30 mỗi ngày).\n\nBạn có thể nhắn chiều cao và cân nặng để mình chọn sẵn size chuẩn nhất trước khi đặt nhé!`;
        } else if (isAskingSizeTable && !currentMetrics.heightCm && !currentMetrics.weightKg) {
            reply = `**Bảng size chuẩn thiết kế Châu Anh:**\n` +
                CHAU_ANH_SIZE_CHART.map(s => `• **Size ${s.size}**: ${s.weightMin}–${s.weightMax}kg | ${s.heightMin}–${s.heightMax}cm (Ngực ${s.bust} • Eo ${s.waist} • Mông ${s.hip}cm)`).join('\n') +
                `\n\nBạn nhắn thêm **chiều cao và cân nặng cụ thể** của bạn để mình tư vấn chính xác theo từng phom đồ nhé!`;
            quickReplies = ['1m55 nặng 46kg mặc size gì?', '1m60 nặng 53kg mặc size gì?', '1m65 nặng 58kg mặc size gì?'];
        } else if (sizeRec && (currentMetrics.heightCm || currentMetrics.weightKg || currentMetrics.waistCm || currentMetrics.bustCm)) {
            const metricParts = [];
            if (metrics.heightCm) metricParts.push(`cao **${metrics.heightCm}cm**`);
            if (metrics.weightKg) metricParts.push(`nặng **${metrics.weightKg}kg**`);
            if (metrics.waistCm) metricParts.push(`eo **${metrics.waistCm}cm**`);
            if (metrics.bustCm) metricParts.push(`ngực **${metrics.bustCm}cm**`);

            reply = `Với số đo ${metricParts.join(', ')}, bạn mặc chuẩn nhất là **Size ${sizeRec.size}** của **Châu Anh** *(thông số chuẩn: ${sizeRec.weightMin}–${sizeRec.weightMax}kg • Eo ${sizeRec.waist}cm • Ngực ${sizeRec.bust}cm)*.`;
            if (sizeRec.fitNote) {
                reply += `\n\n💡 *Lưu ý chọn phom:* ${sizeRec.fitNote}`;
            }
            reply += `\n\nDưới đây là **${matchedProducts.length} thiết kế đang có sẵn** tại shop rất phù hợp với bạn (nhấn vào từng mẫu để xem chi tiết & chọn **Size ${sizeRec.size}**):`;

            quickReplies = [
                `Gợi ý đầm size ${sizeRec.size} đi tiệc`,
                `Gợi ý set đồ nữ size ${sizeRec.size}`,
                `Mẫu nào dưới 1.2 triệu?`,
                'Chính sách đổi size nếu không vừa'
            ];
        } else {
            // Khách hỏi về sản phẩm / chất liệu / tầm giá / dịp mặc
            const priceText = maxPrice ? ` trong tầm giá dưới **${maxPrice.toLocaleString('vi-VN')}₫**` : '';
            const sizeHint = sizeRec ? ` (gợi ý **Size ${sizeRec.size}** theo số đo bạn vừa chia sẻ)` : '';
            reply = `Dựa trên các mẫu hiện có trong kho **Châu Anh**${priceText}${sizeHint}, mình gợi ý cho bạn **${matchedProducts.length} thiết kế nổi bật** dưới đây:\n\n` +
                matchedProducts.map((p, idx) => `${idx + 1}. **${p.ten_sanpham}** — ${p.gia.toLocaleString('vi-VN')}₫ *(${p.chat_lieu})*`).join('\n');

            if (!sizeRec) {
                reply += `\n\nBạn nhắn thêm **chiều cao & cân nặng** (ví dụ: *1m60 50kg*) để mình báo chính xác size **S / M / L / XL** phù hợp nhất cho các mẫu này nhé!`;
            }
        }

        // ===== TỔNG HỢP BÁO CÁO DOANH THU THÁNG, TỈNH/THÀNH & SẢN PHẨM BÁN CHẠY CHO ADMIN AI =====
        let adminReportSummary = '';
        let adminReportTextFallback = '';
        if (mode === 'admin') {
            const nowVn = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
            let targetYear = nowVn.getFullYear();
            let targetMonth = nowVn.getMonth() + 1; // 1..12

            const mMatch = lowerMsg.match(/tháng\s*(\d{1,2})(?:\s*[\/\-]\s*(\d{4}))?/i);
            if (mMatch) {
                const parsedM = parseInt(mMatch[1], 10);
                if (parsedM >= 1 && parsedM <= 12) targetMonth = parsedM;
                if (mMatch[2]) targetYear = parseInt(mMatch[2], 10);
            } else if (/tháng\s*trước|thang\s*truoc/.test(lowerMsg)) {
                targetMonth -= 1;
                if (targetMonth < 1) { targetMonth = 12; targetYear -= 1; }
            }

            const monthLabel = `${String(targetMonth).padStart(2, '0')}/${targetYear}`;
            const startDate = new Date(Date.UTC(targetYear, targetMonth - 1, 1, 0, 0, 0) - 7 * 3600000);
            const endDate = new Date(Date.UTC(targetYear, targetMonth, 1, 0, 0, 0) - 7 * 3600000);

            const monthOrdersAll = await Order.find({
                created_at: { $gte: startDate, $lt: endDate }
            }).lean();

            // CHỈ cộng doanh thu thực nhận khi GHN đã giao thành công (da_giao) hoặc đã xác nhận chuyển khoản/PayOS (da_thanh_toan)
            const isRealizedRev = (o) =>
                o &&
                o.trang_thai_donhang !== 'da_huy' &&
                o.trang_thai_donhang !== 'doi_tra' &&
                o.trang_thai_van_chuyen !== 'hoan_hang' &&
                o.trang_thai_tt !== 'da_hoan_tien' &&
                o.trang_thai_tt !== 'cho_hoan_tien' &&
                (o.trang_thai_van_chuyen === 'da_giao' || o.trang_thai_tt === 'da_thanh_toan');

            const validOrders = monthOrdersAll.filter(isRealizedRev);
            const returnOrdersCount = monthOrdersAll.filter(o => o.trang_thai_donhang === 'doi_tra' || o.trang_thai_van_chuyen === 'hoan_hang').length;
            const cancelledOrdersCount = monthOrdersAll.filter(o => o.trang_thai_donhang === 'da_huy').length;

            const costMap = new Map(allProducts.map(p => [String(p._id), Number(p.gia_nhap?.toString() || 0)]));
            let monthRevenue = 0;
            let monthProfit = 0;
            let totalUnitsSold = 0;
            const provinceStats = new Map();
            const productStats = new Map();

            validOrders.forEach(ord => {
                const ordTotal = Number(ord.tong_thanh_toan) || 0;
                monthRevenue += ordTotal;

                // Xác định Tỉnh / Thành phố
                let prov = (ord.tinh_thanh || '').trim();
                if (!prov && ord.dia_chi) {
                    const parts = String(ord.dia_chi).split(',').map(s => s.trim()).filter(Boolean);
                    prov = parts[parts.length - 1] || 'Chưa rõ tỉnh/thành';
                }
                if (!prov) prov = 'Chưa rõ tỉnh/thành';
                const pStat = provinceStats.get(prov) || { province: prov, orders: 0, revenue: 0 };
                pStat.orders += 1;
                pStat.revenue += ordTotal;
                provinceStats.set(prov, pStat);

                // Thống kê sản phẩm bán chạy & lợi nhuận
                if (Array.isArray(ord.san_pham)) {
                    ord.san_pham.forEach(item => {
                        const qty = Number(item.so_luong) || 0;
                        const unitPrice = Number(item.don_gia) || 0;
                        const unitCost = costMap.get(String(item.sanpham_id)) || 0;
                        const lineRev = Number(item.thanh_tien) || (unitPrice * qty);
                        totalUnitsSold += qty;
                        monthProfit += (unitPrice - unitCost) * qty;

                        const key = String(item.sanpham_id || item.ten_sanpham);
                        const cur = productStats.get(key) || { id: item.sanpham_id, name: item.ten_sanpham || 'Sản phẩm', qty: 0, revenue: 0 };
                        cur.qty += qty;
                        cur.revenue += lineRev;
                        productStats.set(key, cur);
                    });
                }
            });

            const topProvinces = [...provinceStats.values()].sort((a, b) => b.revenue - a.revenue || b.orders - a.orders).slice(0, 5);
            const topSoldProducts = [...productStats.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 5);

            const provLines = topProvinces.length
                ? topProvinces.map((p, i) => `${i + 1}. ${p.province}: ${p.orders} đơn — ${p.revenue.toLocaleString('vi-VN')}₫`).join('\n')
                : 'Chưa có đơn hàng trong tháng này.';
            const prodLines = topSoldProducts.length
                ? topSoldProducts.map((p, i) => `${i + 1}. ${p.name} [ID:${p.id}]: ${p.qty} sp — ${p.revenue.toLocaleString('vi-VN')}₫`).join('\n')
                : 'Chưa có sản phẩm bán ra trong tháng này.';

            // Phát hiện các sản phẩm đã lâu không bán được / chưa đụng tới
            const allValidOrders = await Order.find({ trang_thai_donhang: { $ne: 'da_huy' } }).select('san_pham created_at').lean();
            const soldProductIds = new Set();
            allValidOrders.forEach(o => {
                (o.san_pham || []).forEach(it => { if (it.sanpham_id) soldProductIds.add(String(it.sanpham_id)); });
            });
            const nowMs = Date.now();
            const staleProducts = allProducts
                .filter(p => !soldProductIds.has(String(p._id)))
                .sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0))
                .slice(0, 8);
            const staleLines = staleProducts.length
                ? staleProducts.map(p => `[ID:${p._id}] ${p.ten_sanpham} (tạo cách đây ${Math.max(0, Math.floor((nowMs - new Date(p.created_at || nowMs).getTime()) / 86400000))} ngày, chưa có đơn, kho: ${p.so_luong_tong ?? 0})`).join('\n')
                : 'Tất cả sản phẩm đều đã có đơn hàng.';

            const executiveSnapshot = await buildAdminExecutiveSnapshot(allProducts);

            adminReportSummary = `
DỮ LIỆU KINH DOANH THỰC TẾ THÁNG ${monthLabel} (LẤY TRỰC TIẾP TỪ MONGODB):
- Tổng đơn hợp lệ: ${validOrders.length} đơn (Đơn đã hủy: ${cancelledOrdersCount})
- Tổng số lượng sản phẩm đã bán: ${totalUnitsSold} sản phẩm
- Tổng doanh thu tháng ${monthLabel}: ${monthRevenue.toLocaleString('vi-VN')}₫
- Lợi nhuận ước tính tháng ${monthLabel}: ${monthProfit.toLocaleString('vi-VN')}₫
- Top Tỉnh / Thành phố mua nhiều nhất tháng ${monthLabel}:
${provLines}
- Top Sản phẩm bán chạy nhất tháng ${monthLabel}:
${prodLines}
- Sản phẩm tồn lâu / chưa phát sinh đơn hàng nào:
${staleLines}
${executiveSnapshot}`;

            adminReportTextFallback = `**Báo cáo kinh doanh Châu Anh — Tháng ${monthLabel}:**\n` +
                `• **Doanh thu:** ${monthRevenue.toLocaleString('vi-VN')}₫ (${validOrders.length} đơn hợp lệ, ${cancelledOrdersCount} đơn hủy)\n` +
                `• **Lợi nhuận ước tính:** ${monthProfit.toLocaleString('vi-VN')}₫ (${totalUnitsSold} sản phẩm đã bán)\n` +
                `• **Tỉnh/Thành bán nhiều nhất:** ${topProvinces.length ? topProvinces.map(p => `${p.province} (${p.orders} đơn • ${p.revenue.toLocaleString('vi-VN')}₫)`).join(', ') : 'Chưa phát sinh đơn mới'}\n` +
                `• **Sản phẩm bán chạy nhất:** ${topSoldProducts.length ? topSoldProducts.map(p => `${p.name} (${p.qty} sp)`).join(', ') : 'Chưa phát sinh đơn mới'}`;
        }

        // ===== NGỮ CẢNH THÔNG MINH CHO KHÁCH HÀNG: TRANG ĐANG XEM, GIỎ HÀNG, VOUCHER & TRA CỨU ĐƠN =====
        let viewingProduct = null;
        let activeCoupons = [];
        let orderLookup = { isAskingOrder: false, orders: [], contextNote: '', needPhoneVerification: false };
        let customerDynamicContext = '';
        const isAskingVoucher = /voucher|mã giảm|ma giam|khuyến mãi|khuyen mai|ưu đãi|uu dai|giảm giá|giam gia|coupon|discount|promo|code/i.test(lowerMsg);

        if (mode === 'customer') {
            viewingProduct = resolveViewingProductFromPath(currentPath, allProducts);
            [activeCoupons, orderLookup] = await Promise.all([
                getActiveCouponsForAi(),
                lookupCustomerOrdersForAi({ req, message, isEn })
            ]);

            if (viewingProduct) {
                const vpPrice = Number(viewingProduct.gia?.toString() || 0);
                customerDynamicContext += `\nSẢN PHẨM KHÁCH ĐANG MỞ XEM TRÊN MÀN HÌNH (khi khách nói "mẫu này", "áo này", "váy này", "phối với gì" là đang hỏi mẫu này): [ID:${viewingProduct._id}] ${viewingProduct.ten_sanpham} | Giá: ${vpPrice.toLocaleString('vi-VN')}đ | Size: ${viewingProduct.kich_thuoc || 'Freesize'} | Màu: ${viewingProduct.mau_sac || 'Như ảnh'} | Chất liệu: ${viewingProduct.chat_lieu || 'Thiết kế'} | Tồn kho: ${viewingProduct.so_luong_tong ?? 0}.`;
            }

            const sessionCart = Array.isArray(req.session?.cart) ? req.session.cart : [];
            const isAskingCartOrShip = /giỏ hàng|gio hang|freeship|phí ship|phi ship|vận chuyển|van chuyen|thanh toán|thanh toan|mua thêm|mua them|bao nhiêu tiền|bao nhieu tien/i.test(lowerMsg);
            if (sessionCart.length > 0 && (isAskingCartOrShip || isAskingVoucher)) {
                const cartSub = sessionCart.reduce((s, it) => s + (Number(it.gia || 0) * Number(it.so_luong || 1)), 0);
                const freeshipGap = Math.max(0, 1000000 - cartSub);
                customerDynamicContext += `\nGIỎ HÀNG HIỆN TẠI CỦA KHÁCH: ${sessionCart.length} món, tạm tính ${cartSub.toLocaleString('vi-VN')}đ (${freeshipGap > 0 ? `cần thêm ${freeshipGap.toLocaleString('vi-VN')}đ để được Freeship đơn từ 1.000.000đ` : 'đã đủ điều kiện Freeship'}).`;
            }

            if (activeCoupons.length > 0) {
                customerDynamicContext += `\nVOUCHER / MÃ GIẢM GIÁ ĐANG CÓ HIỆU LỰC CỦA SHOP: ` +
                    activeCoupons.slice(0, 4).map(c => `[${c.code}]: ${isEn ? c.label_en : c.label_vi} (HSD ${c.han_dung})`).join(' | ');
            } else if (isAskingVoucher) {
                customerDynamicContext += `\nVOUCHER: Hiện tại shop chưa mở mã giảm giá công khai nào, nhưng có ưu đãi Freeship toàn quốc cho đơn từ 1.000.000đ.`;
            }

            if (orderLookup.isAskingOrder && orderLookup.contextNote) {
                customerDynamicContext += `\n${orderLookup.contextNote}`;
            }
        }

        // ===== TÍCH HỢP GEMINI AI ĐẦY ĐỦ (VĂN BẢN + NHẬN DIỆN HÌNH ẢNH & MÀU SẮC + BÁO CÁO DOANH THU ADMIN) =====
        const geminiApiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
        let aiPowered = false;
        const adminWantsProductCards = hasImage || /tìm|mẫu|sản phẩm|san pham|đầm|dam|váy|vay|set|áo|ao|quần|quan|màu|mau|tồn kho|ton kho|hết hàng|het hang|sắp hết|sap het|bán chạy|ban chay|bán nhiều|ban nhieu|xóa|xoa|ẩn|an|giá|gia|sale|lâu|lau|ế|tồn|ton/.test(lowerMsg);
        let finalProducts = (mode === 'admin')
            ? (adminWantsProductCards ? matchedProducts : [])
            : ((isGreeting || orderLookup.isAskingOrder || (isAskingVoucher && !/đầm|váy|áo|set|quần|mẫu/.test(lowerMsg))) && !hasImage ? [] : matchedProducts);
        let finalSize = sizeRec ? sizeRec.size : null;
        let detectedColors = [];
        let detectedStyle = '';
        let pendingAction = null;
        let executedActionResult = '';

        if (geminiApiKey) {
            const isFastCustomerText = mode === 'customer' && !hasImage;
            // Đưa sản phẩm khách đang xem trên màn hình lên đầu danh sách ứng viên để AI luôn nắm trọn thông tin
            let candidatePool = scored;
            if (viewingProduct) {
                const vpScored = scored.find(p => String(p._id) === String(viewingProduct._id));
                if (vpScored) {
                    candidatePool = [vpScored, ...scored.filter(p => String(p._id) !== String(viewingProduct._id))];
                }
            }
            const topCandidates = candidatePool.slice(0, hasImage ? 35 : (mode === 'admin' ? 25 : 15));
            const descLimit = isFastCustomerText ? 70 : 100;
            const fullCatalog = topCandidates.map(p => {
                const gia = Number(p.gia || 0);
                const giaCu = p.gia_cu ? Number(p.gia_cu) : null;
                const catName = p.danh_muc || 'Thời trang nữ';
                const pTitle = (isEn && p.ten_sanpham_en) ? `${p.ten_sanpham_en} (${p.ten_sanpham})` : p.ten_sanpham;
                const shortDesc = ((isEn && p.mo_ta_en) ? p.mo_ta_en : (p.mo_ta || '')).replace(/\s+/g, ' ').trim().slice(0, descLimit);
                return `[ID:${p._id}] ${pTitle} | ${catName} | ${gia.toLocaleString('vi-VN')}đ${giaCu && giaCu > gia ? ` (gốc ${giaCu.toLocaleString('vi-VN')}đ)` : ''} | Size: ${p.kich_thuoc || 'Freesize'} | Chất liệu: ${p.chat_lieu || 'Thiết kế'} | Màu: ${p.mau_sac || 'Như ảnh'} | Kho: ${p.so_luong ?? 10}${shortDesc ? ` | ${shortDesc}` : ''}`;
            }).join('\n');

            const systemInstruction = isFastCustomerText
                ? `Bạn là Stylist & Trợ lý AI Chăm Sóc Khách Hàng cao cấp chính thức của thương hiệu thời trang nữ **Châu Anh** (hiện có ${allProducts.length} thiết kế).
PHONG CÁCH GIAO TIẾP:
- ${isEn ? 'Trả lời HOÀN TOÀN bằng TIẾNG ANH sang trọng, tinh tế (kể cả quickReplies).' : 'Tiếng Việt duyên dáng, ấm áp, tinh tế như chuyên viên tư vấn tại Boutique cao cấp (2–4 câu súc tích, thấu hiểu đúng trọng tâm câu hỏi, tuyệt đối KHÔNG trả lời máy móc hay lạc đề).'}
- HỎI GÌ TRẢ LỜI ĐÚNG ĐÓ: Nếu khách hỏi "Tại sao...", "Có hỗ trợ... không?", "Phối đồ thế nào?", hãy giải thích thông minh, hợp tình hợp lý và hướng dẫn tận tâm.

TÍNH NĂNG CÓ SẴN NGAY TRÊN KHUNG CHAT NÀY (HÃY HƯỚNG DẪN KHÁCH KHI KHÁCH HỎI):
- **CÓ hỗ trợ nhập bằng giọng nói (ghi âm giọng nói trực tiếp)**: Ngay bên trái ô nhập chữ có nút **Micro 🎙️**, khách chỉ cần bấm 1 lần vào nút Micro 🎙️ rồi nói (không cần nhấn giữ), hệ thống sẽ tự chuyển giọng nói tiếng Việt/Anh thành tin nhắn gửi đi ngay!
- **CÓ hỗ trợ tìm mẫu bằng hình ảnh**: Khách bấm nút **Camera 📷** bên trái (hoặc dán ảnh Ctrl+V / kéo thả ảnh vào khung chat) để AI nhận diện màu sắc, kiểu dáng và tìm mẫu giống nhất trong shop.
- **CÓ hỗ trợ thêm nhanh vào giỏ (nút 🛍️ trên thẻ sản phẩm), săn mã Voucher sao chép 1 chạm và tra cứu hành trình đơn hàng trực tiếp.**

BẢNG SIZE CHÂU ANH: S (40–49kg, 1m48–1m60, Eo 62–66) | M (49–55kg, 1m55–1m66, Eo 66–70) | L (55–62kg, 1m60–1m70, Eo 70–75) | XL (62–72kg, 1m62–1m76, Eo 75–81).${sizeRec ? ` (Số đo khách tương ứng: Size ${sizeRec.size}. ${sizeRec.fitNote || ''})` : ''}
THÔNG TIN SHOP: Tân Bình, TP.HCM | Giao toàn quốc, kiểm hàng trước khi nhận | Freeship đơn từ 1.000.000đ | Đổi size 7 ngày | COD hoặc QR PayOS | Hotline/Zalo: 0354 717 445.${!orderingState.enabled ? `\nTRẠNG THÁI ĐẶT HÀNG HIỆN TẠI: Website đang TẠM NGƯNG NHẬN ĐẶT HÀNG TRỰC TUYẾN. Nội dung thông báo của shop: "${orderingState.messageVi}". Nếu khách hỏi tại sao ngưng đặt hàng hoặc bao giờ mở lại, hãy giải thích khéo léo, nhẹ nhàng rằng Châu Anh đang tạm ngưng nhận đơn tự động trên web để kiểm kê/cập nhật kho & đảm bảo chất lượng phục vụ chu đáo nhất (hoặc theo đúng lý do trong thông báo trên), đồng thời mời khách thoải mái xem mẫu, ướm size trước và nhắn Zalo/Hotline **0354 717 445** nếu cần giữ mẫu riêng.` : '\nTRẠNG THÁI ĐẶT HÀNG HIỆN TẠI: Website đang MỞ NHẬN ĐẶT HÀNG TRỰC TUYẾN bình thường 24/7.'}${customerDynamicContext}

KHO SẢN PHẨM PHÙ HỢP:
${fullCatalog}

QUY TẮC JSON:
1. CHỈ giới thiệu sản phẩm có thật trong danh sách trên (đúng ID và giá, không bịa mẫu / không bịa mã giảm giá / không bịa trạng thái đơn).
2. CHỈ điền productIds (tối đa 3 ID) khi khách thực sự muốn tìm mẫu / xem sản phẩm / phối đồ / gợi ý trang phục; BẮT BUỘC để "productIds": [] nếu khách hỏi tính năng web (giọng nói, gửi ảnh), hỏi lý do ngưng đặt hàng, hỏi đơn hàng, hỏi voucher hoặc trò chuyện chung.
3. quickReplies (3 gợi ý ngắn) PHẢI liên quan tự nhiên tới câu chuyện vừa trả lời.
4. Trả về DUY NHẤT JSON hợp lệ:
{"reply":"Câu trả lời 2–4 câu duyên dáng, đúng trọng tâm, dùng **in đậm** tinh tế","recommendedSize":"S"|"M"|"L"|"XL"|null,"productIds":[],"quickReplies":["Gợi ý sát ngữ cảnh 1","Gợi ý 2","Gợi ý 3"]}`
                : `${mode === 'admin'
                    ? `Bạn là Trợ lý AI Toàn Năng của **Châu Anh Admin** (hiện có ${allProducts.length} thiết kế), có quyền THỰC THI LỆNH QUẢN TRỊ trực tiếp khi Admin ra lệnh!
1) **Báo cáo kinh doanh**: dùng CHÍNH XÁC số liệu thực tế bên dưới để báo cáo doanh thu, lợi nhuận, tỉnh/thành mua nhiều nhất, sản phẩm bán chạy nhất, hoặc liệt kê sản phẩm tồn lâu chưa bán.
2) **Tìm mẫu qua ảnh / màu sắc**: phân tích kiểu dáng, màu sắc và trỏ chính xác sản phẩm khớp trong kho.
3) **Thực thi lệnh Admin (bao gồm ĐĂNG SẢN PHẨM MỚI)**:
   - Khi Admin ra lệnh **đăng / tạo / thêm sản phẩm mới** (VD: "đăng sản phẩm Đầm lụa đỏ đô giá 1tr2", "tạo mẫu mới từ ảnh này giá 890k, tự viết mô tả và màu sắc"):
     * Tự động soạn **ghi chú / mô tả thời trang cao cấp chuẩn Châu Anh** (2–4 câu sang trọng, nêu phom dáng, chất liệu, dịp mặc) cho cả tiếng Việt (mo_ta) và tiếng Anh (mo_ta_en).
     * Tự động chọn **bảng màu sắc phù hợp** theo lệnh hoặc theo hình ảnh đính kèm (VD: "Đỏ Đô, Kem, Đen") vào trường mau_sac.
     * Tự chọn đúng danhmuc_id từ danh sách danh mục có sẵn: ${allCategories.map(c => `[ID:${c._id}] ${c.ten_danhmuc}`).join(', ')}.
     * Điền JSON: "adminAction": { "type": "create_product", "label": "Đăng sản phẩm mới: <Tên>", "productData": { "ten_sanpham": "...", "ten_sanpham_en": "...", "gia": 890000, "gia_nhap": 450000, "danhmuc_id": 1, "chat_lieu": "Lụa cao cấp", "mau_sac": "Đỏ Đô, Đen, Kem", "kich_thuoc": "S, M, L", "so_luong_tong": 20, "mo_ta": "...", "mo_ta_en": "...", "is_featured": 1 } }
     * BẮT BUỘC để "productIds": [] khi đang tạo sản phẩm mới (không hiển thị thẻ sản phẩm cũ gây nhiễu).
   - Khi Admin ra lệnh sửa/xóa sản phẩm có sẵn ("xóa sản phẩm X", "xóa các mẫu lâu chưa bán", "ẩn sản phẩm X", "mở bán lại X", "đổi giá X thành 850000", "cập nhật tồn kho X lên 30", "ghim nổi bật X"):
     * "adminAction": { "type": "delete_products" | "hide_products" | "show_products" | "update_price" | "update_stock" | "feature_products", "productIds": ["id1", ...], "value": number_or_null, "label": "Mô tả ngắn hành động" }
   - Khi Admin ra lệnh **tạm khóa / không cho khách đặt hàng** (nhưng vẫn hiển thị sản phẩm trên web) hoặc **mở lại cho phép đặt hàng** (Trạng thái hiện tại: ${orderingState.enabled ? 'ĐANG MỞ ĐẶT HÀNG' : 'ĐANG TẠM KHÓA ĐẶT HÀNG'}):
     * "adminAction": { "type": "pause_ordering" | "resume_ordering", "productIds": [], "value": "Thông báo tùy chỉnh nếu có hoặc null", "label": "Cập nhật trạng thái nhận đặt hàng" }
   - Khi Admin ra lệnh **duyệt / xác nhận đơn hàng mới** (VD: "xác nhận đơn DH123", "duyệt tất cả đơn mới chờ xử lý"):
     * "adminAction": { "type": "confirm_orders", "orderCodes": ["DH123"] /* hoặc [] nếu duyệt tất cả đơn đang chờ xử lý */ }
   - Khi Admin ra lệnh **tạo / tắt / mở / xóa Mã Giảm Giá (Voucher)**:
     * Tạo mới (VD: "tạo mã VIP20 giảm 20% đơn từ 500k trong 7 ngày", "tạo voucher GIAM100K giảm 100000 cho đơn từ 800000"):
       "adminAction": { "type": "create_coupon", "couponData": { "ma_giam_gia": "VIP20", "loai": "phan_tram" | "so_tien", "muc_giam": 20, "gia_tri_toi_thieu": 500000, "so_ngay": 7 } }
     * Tắt/Mở mã: "adminAction": { "type": "toggle_coupon", "code": "VIP20", "enable": false | true }
     * Xóa mã: "adminAction": { "type": "delete_coupon", "code": "VIP20" }
   - Khi Admin ra lệnh **chạy Flash Sale / giảm giá %** cho 1 số sản phẩm hoặc toàn cửa hàng (VD: "sale 15% mẫu Áo TD Cut", "flash sale giảm 10% toàn bộ cửa hàng") hoặc **kết thúc sale / khôi phục giá gốc**:
     * Bật sale: "adminAction": { "type": "flash_sale", "percent": 15, "productIds": ["id1"] /* hoặc [] nếu giảm toàn cửa hàng */ }
     * Tắt sale: "adminAction": { "type": "clear_sale", "productIds": [] }
   - Khi Admin ra lệnh **xóa bình luận / đánh giá / góp ý** (VD: "xóa bình luận 1 đến 2 sao", "xóa góp ý dưới 4 sao", "xóa bình luận spam/tiếng Anh", "xóa góp ý của Labonte", "xóa hết góp ý"):
     * "adminAction": { "type": "delete_reviews", "minStars": 1, "maxStars": 2, "onlySpam": false, "keyword": "", "deleteAll": false }
     * (LƯU Ý: CHỈ dùng "mark_reviews_read" khi Admin bảo "đánh dấu đã xem", TUYỆT ĐỐI KHÔNG dùng "mark_reviews_read" khi Admin bảo "xóa"!)
   - Khi Admin ra lệnh **đánh dấu đã xem các bình luận / góp ý mới**:
     * "adminAction": { "type": "mark_reviews_read" }
   - Nếu Admin chỉ hỏi báo cáo / thông tin bình thường (không ra lệnh thao tác) thì để "adminAction": null.
${adminReportSummary}`
                    : `Bạn là Trợ lý AI tư vấn thời trang cao cấp chính thức của thương hiệu **Châu Anh** (Việt Nam, hiện có ${allProducts.length} thiết kế đang kinh doanh).
Khi khách gửi ảnh mẫu đồ muốn tìm, hãy phân tích kiểu dáng, màu sắc và gợi ý ngay các mẫu giống hoặc cùng tông màu đang có sẵn tại Châu Anh.`}
NGÔN NGỮ BẮT BUỘC: ${isEn ? 'Trả lời HOÀN TOÀN bằng TIẾNG ANH (natural luxury English), kể cả quickReplies, và dùng tên sản phẩm tiếng Anh.' : 'Trả lời bằng tiếng Việt có dấu tự nhiên, tinh tế (hoặc tiếng Anh nếu khách nhắn bằng tiếng Anh).'}
NHIỆM VỤ:
- Trả lời MỌI câu hỏi một cách thông minh, tự nhiên, lịch sự, ngắn gọn.
- Khi có HÌNH ẢNH đính kèm: nhận diện chính xác loại trang phục (đầm, set đồ, áo, quần...), các màu sắc chủ đạo (đỏ đô, trắng kem, đen, xám, be, xanh denim...), chất liệu & chi tiết nổi bật (ren, nơ, dạ tweed, cổ yếm, babydoll...) rồi chọn tối đa 4 sản phẩm khớp nhất về kiểu dáng hoặc màu sắc trong kho.

BẢNG SIZE CHUẨN CHÂU ANH:
- Size S: 40–49kg | 1m48–1m60 | Ngực 80–84cm | Eo 62–66cm | Mông 86–90cm
- Size M: 49–55kg | 1m55–1m66 | Ngực 84–88cm | Eo 66–70cm | Mông 90–94cm
- Size L: 55–62kg | 1m60–1m70 | Ngực 88–92cm | Eo 70–75cm | Mông 94–98cm
- Size XL: 62–72kg | 1m62–1m76 | Ngực 92–98cm | Eo 75–81cm | Mông 98–104cm
${sizeRec ? `(Gợi ý kỹ thuật từ số đo trong hội thoại: Size ${sizeRec.size}. ${sizeRec.fitNote || ''})` : ''}

THÔNG TIN SHOP CHÂU ANH:
- Địa chỉ: Tân Bình, Thành phố Hồ Chí Minh. Giao hàng toàn quốc, cho kiểm tra hàng trước khi nhận.
- Đổi trả: Hỗ trợ đổi size / đổi mẫu linh hoạt trong 7 ngày (còn nguyên tem mác, chưa qua sử dụng).
- Thanh toán: COD khi nhận hàng hoặc chuyển khoản QR PayOS tự động xác nhận.
- Hotline / Zalo: 0354 717 445 (08:30 – 21:30 mỗi ngày).

TOÀN BỘ SẢN PHẨM HIỆN CÓ TRONG KHO CHÂU ANH:
${fullCatalog}

QUY TẮC BẮT BUỘC:
1. CHỈ được gợi ý các sản phẩm có thật trong danh sách kho ở trên (dùng đúng ID và tên/giá thật, tuyệt đối KHÔNG bịa sản phẩm).
2. Trả về DUY NHẤT một JSON hợp lệ theo cấu trúc:
{
  "reply": "Câu trả lời rõ ràng, tự nhiên, có thể dùng **in đậm** và xuống dòng \\n (3–5 câu gọn đẹp)",
  "recommendedSize": "S" | "M" | "L" | "XL" | null,
  "detectedColors": ["Màu 1", "Màu 2"],
  "detectedStyle": "Mô tả ngắn kiểu dáng nhận diện từ ảnh (hoặc chuỗi rỗng nếu không có ảnh)",
  "productIds": ["id_1", "id_2", "id_3"],
  "adminAction": { "type": "delete_products", "productIds": ["id_1"], "value": null, "label": "Xóa sản phẩm ..." } /* hoặc null nếu KHÔNG có lệnh chỉnh sửa/xóa */,
  "quickReplies": ["Gợi ý hỏi tiếp 1", "Gợi ý hỏi tiếp 2", "Gợi ý hỏi tiếp 3"]
}
3. QUY TẮC HIỂN THỊ THẺ SẢN PHẨM (RẤT QUAN TRỌNG):
   - HỎI GÌ TRẢ LỜI ĐÓ, ngắn gọn, đi thẳng vào trọng tâm.
   - CHỈ điền productIds (tối đa 4 ID khi có ảnh, tối đa 3 ID khi tìm theo chữ) khi người dùng **gửi hình ảnh** HOẶC **hỏi trực tiếp về sản phẩm / tìm mẫu / màu sắc / tồn kho / gợi ý đồ**.
   - Nếu người dùng hỏi vấn đề KHÔNG liên quan đến việc xem thẻ sản phẩm (VD: hỏi chào hỏi, hỏi cách quản lý, hỏi doanh thu/lợi nhuận/tỉnh thành khi chưa có đơn, hỏi chính sách, trò chuyện thông thường...) thì BẮT BUỘC để "productIds": [] và "detectedColors": [], "detectedStyle": "".`;

            const userParts = [];
            if (hasImage) {
                userParts.push({
                    inlineData: {
                        mimeType: imageMime,
                        data: imageBase64
                    }
                });
            }
            userParts.push({
                text: message || (isEn
                    ? 'Please analyze this fashion photo, detect its colors and style, and find the closest matching products in the Châu Anh catalog.'
                    : 'Hãy phân tích hình ảnh trang phục này, nhận diện màu sắc và kiểu dáng, sau đó tìm và trỏ tới các sản phẩm khớp nhất trong kho Châu Anh.')
            });

            const geminiContents = [
                ...history
                    .filter(h => h && (h.role === 'user' || h.role === 'assistant') && h.text)
                    .slice(-6)
                    .map(h => ({
                        role: h.role === 'assistant' ? 'model' : 'user',
                        parts: [{ text: String(h.text).slice(0, 600) }]
                    })),
                { role: 'user', parts: userParts }
            ];

            // Ưu tiên gemini-3-flash-preview (~1.7s, thông minh & tự nhiên vượt trội) -> fallback tức thì sang gemini-3.1-flash-lite nếu bận
            const candidateModels = [
                'gemini-3-flash-preview',
                'gemini-3.1-flash-lite',
                process.env.GEMINI_MODEL || 'gemini-3.5-flash',
                'gemini-3.5-flash'
            ].filter((v, i, a) => v && a.indexOf(v) === i);

            const perModelTimeoutMs = isFastCustomerText ? 6500 : 11000;
            const maxOutTokens = isFastCustomerText ? 650 : 1500;

            for (const modelName of candidateModels) {
                try {
                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), perModelTimeoutMs);
                    const gRes = await fetch(
                        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
                        {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            signal: controller.signal,
                            body: JSON.stringify({
                                systemInstruction: { parts: [{ text: systemInstruction }] },
                                contents: geminiContents,
                                generationConfig: {
                                    temperature: 0.45,
                                    maxOutputTokens: maxOutTokens,
                                    responseMimeType: 'application/json',
                                    thinkingConfig: { thinkingBudget: 0 }
                                }
                            })
                        }
                    );
                    clearTimeout(timeoutId);

                    if (!gRes.ok) {
                        const errBody = await gRes.text().catch(() => '');
                        console.warn(`[Gemini ${modelName}] HTTP ${gRes.status}:`, errBody.slice(0, 180));
                        continue;
                    }

                    const gData = await gRes.json();
                    const parts = gData?.candidates?.[0]?.content?.parts || [];
                    const rawText = parts
                        .filter(pt => !pt.thought && typeof pt.text === 'string')
                        .map(pt => pt.text)
                        .join('')
                        .trim();
                    if (!rawText) continue;

                    // Parse JSON an toàn (chỉ chấp nhận JSON hoàn chỉnh, tránh lộ văn bản bị cắt)
                    const cleanedJson = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
                    let parsed = null;
                    try {
                        parsed = JSON.parse(cleanedJson);
                    } catch {
                        console.warn(`[Gemini ${modelName}] Invalid JSON, trying next model...`);
                        continue;
                    }

                    if (parsed && typeof parsed.reply === 'string' && parsed.reply.trim()) {
                        reply = parsed.reply.trim();
                        if (parsed.recommendedSize && ['S', 'M', 'L', 'XL'].includes(String(parsed.recommendedSize).toUpperCase())) {
                            finalSize = String(parsed.recommendedSize).toUpperCase();
                        }
                        if (Array.isArray(parsed.detectedColors)) {
                            detectedColors = parsed.detectedColors.map(c => String(c).trim()).filter(Boolean).slice(0, 4);
                        }
                        if (typeof parsed.detectedStyle === 'string' && parsed.detectedStyle.trim()) {
                            detectedStyle = parsed.detectedStyle.trim();
                        }
                        if (Array.isArray(parsed.productIds)) {
                            const byId = new Map(allProducts.map(p => [String(p._id), p]));
                            const picked = parsed.productIds
                                .map(id => byId.get(String(id)))
                                .filter(Boolean)
                                .slice(0, hasImage ? 4 : 3)
                                .map(p => ({
                                    _id: p._id,
                                    ten_sanpham: p.ten_sanpham,
                                    ten_sanpham_en: p.ten_sanpham_en || '',
                                    slug: p.slug || buildBoutiqueSlug(p.ten_sanpham, p._id),
                                    gia: Number(p.gia?.toString() || 0),
                                    chat_lieu: p.chat_lieu || 'Thiết kế Châu Anh',
                                    mau_sac: p.mau_sac || '',
                                    kich_thuoc: p.kich_thuoc || 'Freesize',
                                    so_luong: p.so_luong_tong ?? 0,
                                    hinh_anh: p.hinh_anh || 'chauanh_p1_1.jpg'
                                }));
                            // Nếu ở chế độ Admin và câu hỏi không liên quan đến tìm sản phẩm/ảnh, đảm bảo không hiện thẻ sản phẩm thừa
                            finalProducts = (mode === 'admin' && !adminWantsProductCards) ? [] : picked;
                        } else if (mode === 'admin' && !adminWantsProductCards) {
                            finalProducts = [];
                        }
                        if (Array.isArray(parsed.quickReplies) && parsed.quickReplies.length > 0) {
                            quickReplies = parsed.quickReplies.slice(0, 4).map(q => String(q).trim()).filter(Boolean);
                        }

                        // XỬ LÝ LỆNH QUẢN TRỊ ADMIN TỪ AI (CHỈ KHI ĐÃ XÁC THỰC ADMIN)
                        if (isAdminMode && parsed.adminAction && ['confirm_orders', 'create_coupon', 'toggle_coupon', 'delete_coupon', 'flash_sale', 'clear_sale', 'mark_reviews_read', 'delete_reviews'].includes(parsed.adminAction.type)) {
                            const adminActor = req.session?.adminUser?.ho_ten || req.session?.user?.ho_ten || 'Admin Châu Anh';
                            const advResult = await executeAdvancedAdminAction(parsed.adminAction, allProducts, adminActor);
                            if (advResult) {
                                executedActionResult = advResult;
                                invalidateAiCatalogCache();
                                reply = `${reply}\n\n${executedActionResult}`;
                                if (!['flash_sale', 'clear_sale'].includes(parsed.adminAction.type)) {
                                    finalProducts = [];
                                }
                            }
                        } else if (isAdminMode && parsed.adminAction && (parsed.adminAction.type === 'pause_ordering' || parsed.adminAction.type === 'resume_ordering')) {
                            const wantEnable = parsed.adminAction.type === 'resume_ordering';
                            const customNote = (!wantEnable && typeof parsed.adminAction.value === 'string') ? parsed.adminAction.value.trim() : '';
                            const adminActor = req.session?.adminUser?.ho_ten || req.session?.user?.ho_ten || 'Admin Châu Anh';
                            const updated = await setOrderingState({
                                enabled: wantEnable,
                                customMessageVi: customNote,
                                updatedBy: adminActor
                            });
                            executedActionResult = wantEnable
                                ? '✅ Đã **MỞ LẠI ĐẶT HÀNG** trên toàn cửa hàng Châu Anh!'
                                : `🔒 Đã **TẠM KHÓA ĐẶT HÀNG** (khách vẫn xem hình ảnh & sản phẩm bình thường). Thông báo hiển thị: *"${updated.messageVi}"*`;
                            reply = `${reply}\n\n${executedActionResult}`;
                            finalProducts = [];
                        } else if (isAdminMode && parsed.adminAction && parsed.adminAction.type === 'create_product' && parsed.adminAction.productData) {
                            const pd = parsed.adminAction.productData;
                            const uploadedFilename = hasImage ? await saveAiBase64Image(imageBase64, imageMime) : '';
                            const cleanName = String(pd.ten_sanpham || '').trim();
                            if (cleanName) {
                                const rawColors = String(pd.mau_sac || 'Đỏ Đô, Đen, Kem').split(/[,;\/]+/).map(c => c.trim()).filter(Boolean);
                                const prodDraft = {
                                    ten_sanpham: cleanName,
                                    ten_sanpham_en: String(pd.ten_sanpham_en || '').trim(),
                                    gia: Math.max(1000, Number(pd.gia) || 890000),
                                    gia_nhap: Math.max(0, Number(pd.gia_nhap) || Math.round((Number(pd.gia) || 890000) * 0.55)),
                                    danhmuc_id: pd.danhmuc_id !== undefined && pd.danhmuc_id !== null ? (isNaN(pd.danhmuc_id) ? pd.danhmuc_id : Number(pd.danhmuc_id)) : (allCategories[0]?._id || 1),
                                    chat_lieu: String(pd.chat_lieu || 'Thiết kế Châu Anh').trim(),
                                    mau_sac: rawColors.length ? rawColors.join(', ') : 'Đỏ Đô, Đen',
                                    danh_sach_mau: rawColors.length ? rawColors : ['Đỏ Đô', 'Đen'],
                                    kich_thuoc: String(pd.kich_thuoc || 'S, M, L').trim(),
                                    so_luong_tong: Math.max(0, parseInt(pd.so_luong_tong, 10) || 20),
                                    mo_ta: String(pd.mo_ta || '').trim(),
                                    mo_ta_en: String(pd.mo_ta_en || '').trim(),
                                    hinh_anh: uploadedFilename || 'chauanh_p1_1.jpg',
                                    is_featured: pd.is_featured === 0 || pd.is_featured === false ? 0 : 1
                                };
                                finalProducts = [];

                                const forcePublishNow = /đăng luôn|dang luon|tạo ngay|tao ngay|đăng ngay|dang ngay|lưu luôn|luu luon/.test(lowerMsg);
                                if (forcePublishNow) {
                                    const newId = Date.now();
                                    const boutiqueSlug = buildBoutiqueSlug(prodDraft.ten_sanpham, newId);
                                    const tenEn = prodDraft.ten_sanpham_en || await translateTextToEn(prodDraft.ten_sanpham);
                                    const moTaEn = prodDraft.mo_ta_en || (prodDraft.mo_ta ? await translateTextToEn(prodDraft.mo_ta) : '');
                                    const created = await Product.create({
                                        _id: newId,
                                        ten_sanpham: prodDraft.ten_sanpham,
                                        ten_sanpham_en: tenEn,
                                        slug: boutiqueSlug,
                                        gia: prodDraft.gia,
                                        gia_nhap: prodDraft.gia_nhap,
                                        danhmuc_id: prodDraft.danhmuc_id,
                                        chat_lieu: prodDraft.chat_lieu,
                                        thuong_hieu: 'Châu Anh',
                                        mau_sac: prodDraft.mau_sac,
                                        danh_sach_mau: prodDraft.danh_sach_mau,
                                        kich_thuoc: prodDraft.kich_thuoc,
                                        so_luong_tong: prodDraft.so_luong_tong,
                                        mo_ta: prodDraft.mo_ta,
                                        mo_ta_en: moTaEn,
                                        hinh_anh: prodDraft.hinh_anh,
                                        hinh_anh_phu: [],
                                        video_sanpham: '',
                                        is_featured: prodDraft.is_featured,
                                        trang_thai: 1,
                                        created_at: new Date()
                                    });
                                    if (prodDraft.so_luong_tong > 0) {
                                        await StockHistory.create({
                                            sanpham_id: newId,
                                            ten_sanpham: prodDraft.ten_sanpham,
                                            hinh_anh: prodDraft.hinh_anh,
                                            so_luong_nhap: prodDraft.so_luong_tong,
                                            loai: 'nhap',
                                            gia_nhap: prodDraft.gia_nhap,
                                            nha_cung_cap: 'Trợ lý AI Admin',
                                            ghi_chu: 'Đăng sản phẩm mới qua AI Admin',
                                            nguoi_nhap: req.session.adminUser?.ho_ten || 'Admin Châu Anh'
                                        }).catch(() => {});
                                    }
                                    executedActionResult = `✅ Đã đăng sản phẩm mới **${created.ten_sanpham}** (${prodDraft.gia.toLocaleString('vi-VN')}₫ • Màu: ${prodDraft.mau_sac} • Kho: ${prodDraft.so_luong_tong}). Bạn có thể bấm thẻ bên dưới để bổ sung thêm ảnh phụ hoặc video!`;
                                    invalidateAiCatalogCache();
                                    reply = `${reply}\n\n${executedActionResult}`;
                                    finalProducts = [{
                                        _id: created._id,
                                        ten_sanpham: created.ten_sanpham,
                                        ten_sanpham_en: created.ten_sanpham_en,
                                        slug: created.slug,
                                        gia: prodDraft.gia,
                                        chat_lieu: prodDraft.chat_lieu,
                                        mau_sac: prodDraft.mau_sac,
                                        kich_thuoc: prodDraft.kich_thuoc,
                                        so_luong: prodDraft.so_luong_tong,
                                        hinh_anh: prodDraft.hinh_anh
                                    }];
                                } else {
                                    pendingAction = {
                                        type: 'create_product',
                                        label: parsed.adminAction.label || `Đăng sản phẩm mới: ${prodDraft.ten_sanpham}`,
                                        productData: prodDraft
                                    };
                                }
                            }
                        } else if (isAdminMode && parsed.adminAction && parsed.adminAction.type && Array.isArray(parsed.adminAction.productIds) && parsed.adminAction.productIds.length > 0) {
                            const actType = String(parsed.adminAction.type);
                            const actIds = parsed.adminAction.productIds.map(id => (isNaN(id) ? id : Number(id))).filter(Boolean);
                            const byIdAll = new Map(allProducts.map(p => [String(p._id), p]));
                            const matchedTargets = actIds.map(id => byIdAll.get(String(id))).filter(Boolean);

                            if (matchedTargets.length > 0) {
                                const forceImmediate = /xóa ngay|xoa ngay|xóa luôn|xoa luon|xác nhận xóa|xac nhan xoa|thực hiện ngay|thuc hien ngay/.test(lowerMsg);

                                if (actType === 'delete_products' && !forceImmediate) {
                                    // Yêu cầu bấm 1 nút Xác Nhận Xóa để tránh xóa nhầm
                                    pendingAction = {
                                        type: 'delete_products',
                                        productIds: matchedTargets.map(t => t._id),
                                        value: null,
                                        label: parsed.adminAction.label || `Xóa ${matchedTargets.length} sản phẩm đã chọn`,
                                        targetNames: matchedTargets.map(t => t.ten_sanpham)
                                    };
                                } else {
                                    // Thực thi trực tiếp ngay lập tức theo lệnh Admin
                                    const targetIdList = matchedTargets.map(t => t._id);
                                    const targetNamesStr = matchedTargets.map(t => t.ten_sanpham).join(', ');
                                    if (actType === 'delete_products') {
                                        const del = await Product.deleteMany({ _id: { $in: targetIdList } });
                                        executedActionResult = `✅ Đã xóa vĩnh viễn **${del.deletedCount} sản phẩm**: ${targetNamesStr}.`;
                                    } else if (actType === 'hide_products') {
                                        await Product.updateMany({ _id: { $in: targetIdList } }, { $set: { trang_thai: 0 } });
                                        executedActionResult = `✅ Đã ẩn **${targetIdList.length} sản phẩm** khỏi cửa hàng: ${targetNamesStr}.`;
                                    } else if (actType === 'show_products') {
                                        await Product.updateMany({ _id: { $in: targetIdList } }, { $set: { trang_thai: 1 } });
                                        executedActionResult = `✅ Đã mở bán lại **${targetIdList.length} sản phẩm**: ${targetNamesStr}.`;
                                    } else if (actType === 'update_price' && Number(parsed.adminAction.value) >= 1000) {
                                        const nv = Number(parsed.adminAction.value);
                                        await Product.updateMany({ _id: { $in: targetIdList } }, { $set: { gia: nv } });
                                        executedActionResult = `✅ Đã cập nhật giá bán mới **${nv.toLocaleString('vi-VN')}₫** cho: ${targetNamesStr}.`;
                                    } else if (actType === 'update_stock' && parsed.adminAction.value !== null) {
                                        const nq = Math.max(0, parseInt(parsed.adminAction.value, 10) || 0);
                                        await Product.updateMany({ _id: { $in: targetIdList } }, { $set: { so_luong_tong: nq } });
                                        executedActionResult = `✅ Đã cập nhật tồn kho **${nq} sp** cho: ${targetNamesStr}.`;
                                    } else if (actType === 'feature_products') {
                                        const fl = parsed.adminAction.value === 0 || parsed.adminAction.value === false ? 0 : 1;
                                        await Product.updateMany({ _id: { $in: targetIdList } }, { $set: { is_featured: fl } });
                                        executedActionResult = fl ? `✅ Đã ghim nổi bật lên Trang Chủ: ${targetNamesStr}.` : `✅ Đã gỡ khỏi mục Nổi Bật: ${targetNamesStr}.`;
                                    }
                                    if (executedActionResult) {
                                        invalidateAiCatalogCache();
                                        reply = `${reply}\n\n${executedActionResult}`;
                                    }
                                }
                            }
                        }

                        // Fallback xác định lệnh Xóa nếu Admin ra lệnh rõ ràng nhưng Gemini quên điền adminAction
                        if (isAdminMode && !pendingAction && !executedActionResult && /(?:xóa|xoa|delete)\s/.test(lowerMsg)) {
                            const byIdAll = new Map(allProducts.map(p => [String(p._id), p]));
                            let fallbackTargets = [];
                            if (Array.isArray(parsed.productIds) && parsed.productIds.length > 0) {
                                fallbackTargets = parsed.productIds.map(id => byIdAll.get(String(id))).filter(Boolean);
                            }
                            if (fallbackTargets.length === 0 && matchedProducts.length > 0) {
                                fallbackTargets = [matchedProducts[0]];
                            }
                            if (fallbackTargets.length > 0) {
                                pendingAction = {
                                    type: 'delete_products',
                                    productIds: fallbackTargets.map(t => t._id),
                                    value: null,
                                    label: `Xóa ${fallbackTargets.length} sản phẩm theo lệnh Admin`,
                                    targetNames: fallbackTargets.map(t => t.ten_sanpham)
                                };
                            }
                        }

                        aiPowered = true;
                        break;
                    }
                } catch (e) {
                    console.warn(`[Gemini ${modelName}] Fallback:`, e.message);
                }
            }
        }

        if (!aiPowered && mode === 'admin' && /doanh thu|lợi nhuận|loi nhuan|báo cáo|bao cao|tỉnh|tinh|bán chạy|ban chay|bán nhiều|ban nhieu|tháng|thang/.test(lowerMsg) && adminReportTextFallback) {
            reply = adminReportTextFallback;
            finalProducts = [];
        }

        // Đính kèm thẻ Voucher tương tác hoặc Thẻ Tra Cứu Đơn Hàng cho khung Chat Khách Hàng
        let responseCoupons = [];
        if (mode === 'customer' && activeCoupons.length > 0) {
            const mentioned = activeCoupons.filter(c => reply && reply.toUpperCase().includes(c.code.toUpperCase()));
            if (isAskingVoucher) {
                responseCoupons = activeCoupons.slice(0, 3);
            } else if (mentioned.length > 0) {
                responseCoupons = mentioned.slice(0, 3);
            }
        }

        return res.json({
            success: true,
            aiPowered,
            reply,
            recommendedSize: finalSize,
            detectedColors,
            detectedStyle,
            pendingAction,
            executedActionResult,
            coupons: responseCoupons,
            orders: mode === 'customer' ? (orderLookup.orders || []) : [],
            products: finalProducts.map(p => ({
                _id: p._id,
                ten_sanpham: (isEn && p.ten_sanpham_en) ? p.ten_sanpham_en : p.ten_sanpham,
                gia: p.gia,
                chat_lieu: p.chat_lieu,
                mau_sac: p.mau_sac || '',
                kich_thuoc: p.kich_thuoc || 'Freesize',
                so_luong: p.so_luong ?? 0,
                hinh_anh: p.hinh_anh,
                recommended_size: finalSize,
                storeUrl: getProductUrl(p),
                adminUrl: `/admin/products/edit/${p._id}`
            })),
            quickReplies
        });
    } catch (error) {
        console.error('Lỗi API aiChatAssistant:', error);
        return res.status(500).json({
            success: false,
            reply: 'Xin lỗi bạn, trợ lý AI đang bận một chút. Bạn vui lòng thử nhắn lại hoặc gọi hotline 0354 717 445 nhé!',
            products: []
        });
    }
};


