import Product from '../../models/sanPham.js';
import Category from '../../models/danhMuc.js';
import StockHistory from '../../models/khoHang.js';
import { translateTextToEn, cleanTranslationText } from '../../utils/translateToEn.js';
import { invalidateAiCatalogCache } from '../../controllers/sanPhamController.js';
import { buildBoutiqueSlug } from '../../utils/productUrl.js';
import { isCloudinaryConfigured, uploadFileToCloudinary } from '../../config/cloudinary.js';

const VN_NON_WORD = '[^a-zA-Z0-9àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđĐ]';

/**
 * Tạo regex tìm kiếm hỗ trợ cả tiếng Việt có dấu và không dấu
 * exactWordBoundary = true giúp từ ngắn (như "da", "dù", "be") không bị match nhầm từ khác (như "đại", "đang")
 */
function createVietnameseRegex(keyword, exactWordBoundary = false) {
    if (!keyword) return null;
    const charMap = {
        'a': '[aàáảãạăằắẳẵặâầấẩẫậ]',
        'e': '[eèéẻẽẹêềếểễệ]',
        'i': '[iìíỉĩị]',
        'o': '[oòóỏõọôồốổỗộơờớởỡợ]',
        'u': '[uùúủũụưừứửữự]',
        'y': '[yỳýỷỹỵ]',
        'd': '[dđ]'
    };
    const normalized = keyword
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd');

    let pattern = '';
    for (const ch of normalized) {
        const lower = ch.toLowerCase();
        if (charMap[lower]) {
            pattern += charMap[lower];
        } else if (/[.*+?^${}()|[\]\\]/.test(ch)) {
            pattern += '\\' + ch;
        } else {
            pattern += ch;
        }
    }

    if (exactWordBoundary) {
        return new RegExp(`(?:^|${VN_NON_WORD})${pattern}(?:${VN_NON_WORD}|$)`, 'i');
    }
    return new RegExp(pattern, 'i');
}

/**
 * API bật / tắt trạng thái bán sản phẩm nhanh 1-click trong Admin
 */
export const toggleProductStatus = async (req, res) => {
    try {
        const rawId = req.params.id;
        const idQuery = isNaN(rawId) ? rawId : Number(rawId);
        const product = await Product.findOne({ $or: [{ _id: idQuery }, { _id: rawId }] });
        if (!product) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm.' });
        }

        const nextStatus = product.trang_thai === 1 ? 0 : 1;
        product.trang_thai = nextStatus;
        await product.save();
        invalidateAiCatalogCache();

        const activeCount = await Product.countDocuments({ trang_thai: 1 });
        return res.json({
            success: true,
            trang_thai: nextStatus,
            activeCount,
            message: nextStatus === 1
                ? `Đã bật bán "${product.ten_sanpham}" trên cửa hàng.`
                : `Đã tắt bán (ẩn) "${product.ten_sanpham}" khỏi cửa hàng.`
        });
    } catch (error) {
        console.error('Lỗi bật/tắt trạng thái sản phẩm:', error);
        return res.status(500).json({ success: false, message: 'Không thể cập nhật trạng thái sản phẩm.' });
    }
};

/**
 * API gợi ý tìm kiếm sản phẩm trực tiếp (Autocomplete dropdown) trong trang Admin
 */
export const searchProductsJson = async (req, res) => {
    try {
        const q = (req.query.q || '').trim();
        if (!q) {
            return res.json({ success: true, products: [] });
        }

        const categories = await Category.find({}).lean();
        const catMap = {};
        categories.forEach(c => { catMap[String(c._id)] = c.ten_danhmuc; });

        const words = q.split(/\s+/).filter(Boolean);
        const searchRegex = createVietnameseRegex(q, false);

        const matchedCatIds = categories
            .filter(c => searchRegex && searchRegex.test(c.ten_danhmuc || ''))
            .map(c => c._id);

        const orConditions = [
            { ten_sanpham: searchRegex },
            { chat_lieu: searchRegex },
            { mau_sac: searchRegex },
            { slug: searchRegex }
        ];
        if (matchedCatIds.length > 0) {
            orConditions.push({ id_danhmuc: { $in: matchedCatIds } });
        }
        if (/^\d+$/.test(q)) {
            orConditions.push({ _id: Number(q) });
        }

        const query = words.length > 1
            ? {
                $or: [
                    ...orConditions,
                    {
                        $and: words.map(w => {
                            const wRx = createVietnameseRegex(w, false);
                            return {
                                $or: [
                                    { ten_sanpham: wRx },
                                    { chat_lieu: wRx },
                                    { mau_sac: wRx }
                                ]
                            };
                        })
                    }
                ]
            }
            : { $or: orConditions };

        const items = await Product.find(query)
            .select('_id ten_sanpham hinh_anh gia so_luong_tong trang_thai id_danhmuc chat_lieu mau_sac')
            .sort({ created_at: -1 })
            .limit(8)
            .lean();

        const formatted = items.map(p => ({
            _id: p._id,
            ten_sanpham: p.ten_sanpham,
            hinh_anh: p.hinh_anh,
            gia: Number(p.gia) || 0,
            so_luong_tong: Number(p.so_luong_tong) || 0,
            trang_thai: p.trang_thai,
            ten_danhmuc: catMap[String(p.id_danhmuc)] || 'Thiết kế',
            chat_lieu: p.chat_lieu || ''
        }));

        return res.json({ success: true, products: formatted });
    } catch (error) {
        console.error('Lỗi tìm kiếm nhanh sản phẩm Admin:', error);
        return res.status(500).json({ success: false, products: [] });
    }
};

/**
 * Hiển thị danh sách sản phẩm, hỗ trợ tìm kiếm tối ưu theo từ khóa liên quan,
 * đa trường (tên, chất liệu, màu sắc, danh mục, mô tả, slug, mã ID)
 */
export const getProducts = async (req, res) => {
    try {
        const search = req.query.search?.trim();
        const categories = await Category.find({}).lean();
        const catMap = {};
        categories.forEach(c => { catMap[c._id.toString()] = c.ten_danhmuc; });

        let query = {};
        if (search) {
            const words = search.split(/\s+/).filter(Boolean);
            const searchRegex = createVietnameseRegex(search, words.length === 1 && search.length <= 3);

            // Tìm danh mục khớp với từ khóa tìm kiếm (phục vụ lọc theo danh mục)
            const matchedCategoryIds = categories
                .filter(c => {
                    if (!c.ten_danhmuc) return false;
                    return (searchRegex && searchRegex.test(c.ten_danhmuc)) || 
                           c.ten_danhmuc.toLowerCase().includes(search.toLowerCase());
                })
                .map(c => c._id);

            if (words.length > 1) {
                // Mỗi từ đơn phải khớp ít nhất một thuộc tính (tên, chất liệu, màu, thương hiệu, mô tả, danh mục)
                const andConditions = words.map(word => {
                    const isShort = word.length <= 3;
                    const wRegex = createVietnameseRegex(word, isShort);
                    const wordMatchedCats = categories
                        .filter(c => c.ten_danhmuc && wRegex.test(c.ten_danhmuc))
                        .map(c => c._id);

                    const orPerWord = [
                        { ten_sanpham: wRegex },
                        { ten_sanpham_en: wRegex },
                        { slug: createVietnameseRegex(word, false) },
                        { chat_lieu: wRegex },
                        { mau_sac: wRegex },
                        { thuong_hieu: wRegex },
                        { mo_ta: wRegex }
                    ];

                    if (wordMatchedCats.length > 0) {
                        orPerWord.push({ danhmuc_id: { $in: wordMatchedCats } });
                    }

                    return { $or: orPerWord };
                });

                // Đồng thời hỗ trợ khớp toàn bộ chuỗi tìm kiếm hoặc danh mục
                const exactOr = [
                    { ten_sanpham: searchRegex },
                    { slug: createVietnameseRegex(search, false) },
                    { mo_ta: searchRegex }
                ];
                if (matchedCategoryIds.length > 0) {
                    exactOr.push({ danhmuc_id: { $in: matchedCategoryIds } });
                }
                if (!isNaN(search)) {
                    exactOr.push({ _id: Number(search) });
                }

                query = {
                    $or: [
                        { $and: andConditions },
                        ...exactOr
                    ]
                };
            } else {
                // Tìm kiếm 1 từ đơn
                const singleRegex = searchRegex;
                const orConditions = [
                    { ten_sanpham: singleRegex },
                    { ten_sanpham_en: singleRegex },
                    { slug: createVietnameseRegex(search, false) },
                    { chat_lieu: singleRegex },
                    { mau_sac: singleRegex },
                    { thuong_hieu: singleRegex },
                    { mo_ta: singleRegex }
                ];

                if (matchedCategoryIds.length > 0) {
                    orConditions.push({ danhmuc_id: { $in: matchedCategoryIds } });
                }

                if (!isNaN(search)) {
                    orConditions.push({ _id: Number(search) });
                }

                query = { $or: orConditions };
            }
        }

        let products = await Product.find(query).sort({ created_at: -1 }).lean();

        // Ưu tiên hiển thị sản phẩm khớp từ khóa trong tên lên trước
        if (search && products.length > 1) {
            const lowerSearch = search.toLowerCase();
            products.sort((a, b) => {
                const aName = (a.ten_sanpham || '').toLowerCase();
                const bName = (b.ten_sanpham || '').toLowerCase();
                const aHas = aName.includes(lowerSearch);
                const bHas = bName.includes(lowerSearch);
                if (aHas && !bHas) return -1;
                if (!aHas && bHas) return 1;
                return 0;
            });
        }

        res.render('sanPham', {
            title: 'Châu Anh Admin — Quản Lý Danh Mục Sản Phẩm Cao Cấp',
            activeTab: 'products',
            products: products.map(p => ({
                ...p,
                category_name: catMap[p.danhmuc_id?.toString()] || 'Chưa phân loại'
            })),
            categories,
            searchQuery: search || ''
        });
    } catch (error) {
        console.error('Error fetching products:', error);
        res.redirect('/admin');
    }
};

/**
 * Hiển thị form thêm sản phẩm thời trang mới
 */
export const getAddProduct = async (req, res) => {
    const categories = await Category.find({}).lean();
    res.render('themSanPham', {
        title: 'Thêm Sản Phẩm Mới — Châu Anh',
        categories,
        activeTab: 'products'
    });
};

/**
 * Xử lý thêm sản phẩm mới (Lưu ảnh đại diện, album ảnh phụ, slug SEO và khởi tạo lịch sử kho ban đầu)
 */
export const postAddProduct = async (req, res) => {
    try {
        const {
            ten_sanpham,
            ten_sanpham_en,
            gia,
            gia_nhap,
            gia_cu,
            danhmuc_id,
            chat_lieu,
            thuong_hieu,
            mau_sac,
            so_luong_tong,
            mo_ta,
            mo_ta_en,
            is_featured
        } = req.body;

        const slug = ten_sanpham
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');

        let mainImage = 'chauanh_p1_1.jpg';
        const galleryImages = [];
        let productVideo = '';
        const useCloud = isCloudinaryConfigured();

        if (req.files) {
            if (req.files.hinh_anh && req.files.hinh_anh.length > 0) {
                const f = req.files.hinh_anh[0];
                const cloudUrl = useCloud ? await uploadFileToCloudinary(f.path, 'chauanh/products', 'image') : null;
                mainImage = cloudUrl || f.filename;
            }
            if (req.files.hinh_anh_phu && req.files.hinh_anh_phu.length > 0) {
                for (const f of req.files.hinh_anh_phu) {
                    const cloudUrl = useCloud ? await uploadFileToCloudinary(f.path, 'chauanh/products', 'image') : null;
                    galleryImages.push(cloudUrl || f.filename);
                }
            }
            if (req.files.video_sanpham && req.files.video_sanpham.length > 0) {
                const f = req.files.video_sanpham[0];
                const cloudUrl = useCloud ? await uploadFileToCloudinary(f.path, 'chauanh/videos', 'video') : null;
                productVideo = cloudUrl || ('videos/' + f.filename);
            }
        } else if (req.file) {
            const cloudUrl = useCloud ? await uploadFileToCloudinary(req.file.path, 'chauanh/products', 'image') : null;
            mainImage = cloudUrl || req.file.filename;
        }

        // Xử lý danh sách nhiều màu sắc
        let colorArray = [];
        if (Array.isArray(req.body.danh_sach_mau)) {
            colorArray = req.body.danh_sach_mau.map(c => c.trim()).filter(Boolean);
        } else if (req.body.danh_sach_mau) {
            try {
                const parsed = JSON.parse(req.body.danh_sach_mau);
                if (Array.isArray(parsed)) colorArray = parsed.map(c => c.trim()).filter(Boolean);
            } catch(e) {
                colorArray = req.body.danh_sach_mau.split(/[,;\/]+/).map(c => c.trim()).filter(Boolean);
            }
        } else if (mau_sac) {
            colorArray = mau_sac.split(/[,;\/]+/).map(c => c.trim()).filter(Boolean);
        }
        if (colorArray.length === 0) colorArray = ['Đen'];
        const formattedMauSac = colorArray.join(', ');

        const newId = Date.now();

        // Tự động dịch tên & mô tả sang tiếng Anh khi thêm sản phẩm mới (bỏ qua nếu dính chuỗi lỗi dịch)
        const cleanedTenEn = cleanTranslationText(ten_sanpham_en);
        const cleanedMoTaEn = cleanTranslationText(mo_ta_en);
        const finalTenEn = cleanedTenEn || await translateTextToEn(ten_sanpham);
        const finalMoTaEn = cleanedMoTaEn || (mo_ta && mo_ta.trim() ? await translateTextToEn(mo_ta) : '');

        await Product.create({
            _id: newId,
            ten_sanpham,
            ten_sanpham_en: finalTenEn,
            slug: buildBoutiqueSlug(ten_sanpham, newId),
            gia: Number(gia) || 0,
            gia_nhap: Number(gia_nhap) || 0,
            gia_cu: gia_cu ? Number(gia_cu) : null,
            danhmuc_id: isNaN(danhmuc_id) ? danhmuc_id : Number(danhmuc_id),
            chat_lieu: chat_lieu || 'Thiết kế Châu Anh',
            thuong_hieu: thuong_hieu || 'Châu Anh',
            mau_sac: formattedMauSac,
            danh_sach_mau: colorArray,
            so_luong_tong: Number(so_luong_tong) || 0,
            mo_ta: mo_ta || '',
            mo_ta_en: finalMoTaEn,
            hinh_anh: mainImage,
            hinh_anh_phu: galleryImages,
            video_sanpham: productVideo,
            is_featured: is_featured ? 1 : 0,
            trang_thai: 1,
            created_at: new Date()
        });

        // Ghi nhận lịch sử khởi tạo tồn kho
        if (Number(so_luong_tong) > 0) {
            await StockHistory.create({
                sanpham_id: newId,
                ten_sanpham,
                hinh_anh: mainImage || '',
                so_luong_nhap: Number(so_luong_tong),
                loai: 'nhap',
                gia_nhap: Number(gia_nhap) || 0,
                nha_cung_cap: 'Khởi tạo sản phẩm mới',
                ghi_chu: 'Tạo sản phẩm ban đầu',
                nguoi_nhap: req.session.adminUser?.ho_ten || 'Admin Châu Anh'
            });
        }

        invalidateAiCatalogCache();
        res.redirect('/admin/products');
    } catch (error) {
        console.error('Error adding product:', error);
        res.redirect('/admin/products/add');
    }
};

/**
 * Hiển thị form chỉnh sửa thông tin sản phẩm
 */
export const getEditProduct = async (req, res) => {
    try {
        const id = req.params.id;
        const product = await Product.findOne({
            $or: [{ _id: isNaN(id) ? id : Number(id) }, { _id: id }]
        }).lean();
        const categories = await Category.find({}).lean();

        if (!product) return res.redirect('/admin/products');
        product.ten_sanpham_en = cleanTranslationText(product.ten_sanpham_en);
        product.mo_ta_en = cleanTranslationText(product.mo_ta_en);

        res.render('suaSanPham', {
            title: `Chỉnh Sửa: ${product.ten_sanpham} — Châu Anh`,
            product,
            categories,
            activeTab: 'products'
        });
    } catch (error) {
        res.redirect('/admin/products');
    }
};

/**
 * Xử lý lưu các thay đổi chỉnh sửa sản phẩm
 */
export const postEditProduct = async (req, res) => {
    try {
        const id = req.params.id;
        const {
            ten_sanpham,
            ten_sanpham_en,
            gia,
            gia_nhap,
            gia_cu,
            danhmuc_id,
            chat_lieu,
            thuong_hieu,
            mau_sac,
            so_luong_tong,
            mo_ta,
            mo_ta_en,
            is_featured,
            trang_thai
        } = req.body;

        // Xử lý danh sách nhiều màu sắc
        let colorArray = [];
        if (Array.isArray(req.body.danh_sach_mau)) {
            colorArray = req.body.danh_sach_mau.map(c => c.trim()).filter(Boolean);
        } else if (req.body.danh_sach_mau) {
            try {
                const parsed = JSON.parse(req.body.danh_sach_mau);
                if (Array.isArray(parsed)) colorArray = parsed.map(c => c.trim()).filter(Boolean);
            } catch(e) {
                colorArray = req.body.danh_sach_mau.split(/[,;\/]+/).map(c => c.trim()).filter(Boolean);
            }
        } else if (mau_sac) {
            colorArray = mau_sac.split(/[,;\/]+/).map(c => c.trim()).filter(Boolean);
        }
        if (colorArray.length === 0) colorArray = ['Đen'];
        const formattedMauSac = colorArray.join(', ');

        // Tự động dịch sang tiếng Anh nếu chưa nhập hoặc bản cũ từng bị dính lỗi MyMemory
        const cleanedTenEn = cleanTranslationText(ten_sanpham_en);
        const cleanedMoTaEn = cleanTranslationText(mo_ta_en);
        const finalTenEn = cleanedTenEn || await translateTextToEn(ten_sanpham);
        const finalMoTaEn = cleanedMoTaEn || (mo_ta && mo_ta.trim() ? await translateTextToEn(mo_ta) : '');

        const updateData = {
            ten_sanpham,
            ten_sanpham_en: finalTenEn,
            slug: buildBoutiqueSlug(ten_sanpham, isNaN(id) ? id : Number(id)),
            gia: Number(gia) || 0,
            gia_nhap: Number(gia_nhap) || 0,
            gia_cu: gia_cu ? Number(gia_cu) : null,
            danhmuc_id: isNaN(danhmuc_id) ? danhmuc_id : Number(danhmuc_id),
            chat_lieu: chat_lieu || 'Thiết kế Châu Anh',
            thuong_hieu: thuong_hieu || 'Châu Anh',
            mau_sac: formattedMauSac,
            danh_sach_mau: colorArray,
            so_luong_tong: Number(so_luong_tong) || 0,
            mo_ta: mo_ta || '',
            mo_ta_en: finalMoTaEn,
            is_featured: is_featured ? 1 : 0,
            trang_thai: trang_thai ? 1 : 0
        };

        const pushData = {};

        if (req.body.remove_video === '1') {
            updateData.video_sanpham = '';
        }

        const useCloud = isCloudinaryConfigured();
        if (req.files) {
            if (req.files.hinh_anh && req.files.hinh_anh.length > 0) {
                const f = req.files.hinh_anh[0];
                const cloudUrl = useCloud ? await uploadFileToCloudinary(f.path, 'chauanh/products', 'image') : null;
                updateData.hinh_anh = cloudUrl || f.filename;
            }
            if (req.files.hinh_anh_phu && req.files.hinh_anh_phu.length > 0) {
                const newGallery = [];
                for (const f of req.files.hinh_anh_phu) {
                    const cloudUrl = useCloud ? await uploadFileToCloudinary(f.path, 'chauanh/products', 'image') : null;
                    newGallery.push(cloudUrl || f.filename);
                }
                pushData.hinh_anh_phu = { $each: newGallery };
            }
            if (req.files.video_sanpham && req.files.video_sanpham.length > 0) {
                const f = req.files.video_sanpham[0];
                const cloudUrl = useCloud ? await uploadFileToCloudinary(f.path, 'chauanh/videos', 'video') : null;
                updateData.video_sanpham = cloudUrl || ('videos/' + f.filename);
            }
        } else if (req.file) {
            const cloudUrl = useCloud ? await uploadFileToCloudinary(req.file.path, 'chauanh/products', 'image') : null;
            updateData.hinh_anh = cloudUrl || req.file.filename;
        }

        const updateQuery = { $set: updateData };
        if (Object.keys(pushData).length > 0) {
            updateQuery.$push = pushData;
        }

        await Product.updateOne(
            { $or: [{ _id: isNaN(id) ? id : Number(id) }, { _id: id }] },
            updateQuery
        );

        invalidateAiCatalogCache();
        res.redirect('/admin/products');
    } catch (error) {
        console.error('Error updating product:', error);
        res.redirect('back');
    }
};

/**
 * Xóa một hình ảnh trong album ảnh phụ (Gallery) của sản phẩm
 */
export const deleteProductGalleryImage = async (req, res) => {
    try {
        const { id, filename } = req.query;
        await Product.updateOne(
            { $or: [{ _id: isNaN(id) ? id : Number(id) }, { _id: id }] },
            { $pull: { hinh_anh_phu: filename } }
        );

        if (req.xhr || req.headers.accept?.includes('json') || req.query.ajax) {
            return res.json({ status: 'success', message: 'Đã xóa ảnh phụ thành công!' });
        }
        res.redirect(`/admin/products/edit/${id}`);
    } catch (error) {
        if (req.xhr || req.headers.accept?.includes('json') || req.query.ajax) {
            return res.json({ status: 'error', message: error.message });
        }
        res.redirect('back');
    }
};

/**
 * Xóa một sản phẩm theo ID
 */
export const deleteProduct = async (req, res) => {
    try {
        const id = req.params.id;
        await Product.deleteOne({ $or: [{ _id: isNaN(id) ? id : Number(id) }, { _id: id }] });
        invalidateAiCatalogCache();
        res.redirect('/admin/products');
    } catch (error) {
        res.redirect('/admin/products');
    }
};
