import Product from '../models/sanPham.js';
import Category from '../models/danhMuc.js';
import Comment from '../models/binhLuan.js';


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
                'leather': 'da',
                'mesh': 'lưới',
                'fabric': 'vải',
                '100% cotton twill': 'cotton twill',
                'cotton twill': 'cotton twill',
                'cotton': 'cotton',
                'khaki': 'kaki',
                'parachute fabric': 'vải dù',
                'wool': 'len',
                'corduroy': 'nhung'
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

        // Bộ lọc khoảng giá
        if (price_range === 'under_300') {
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

        const totalPages = Math.ceil(totalCount / limit) || 1;

        res.render('danhSachSanPham', {
            title: 'Bộ Sưu Tập Nón — H-CAP Luxury',
            products,
            categories,
            materials: materials && materials.length ? materials : ['Vải', 'Da', 'Lưới'],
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
        res.status(500).render('sanpham', {
            title: 'Bộ Sưu Tập Nón',
            products: [],
            categories: [],
            materials: ['Vải', 'Da', 'Lưới'],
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
        const id = req.params.id || req.query.id;
        let product = null;

        if (id) {
            // Kiểm tra ID dạng số hoặc ObjectId/Chuỗi
            product = await Product.findOne({ 
                $or: [
                    { _id: isNaN(id) ? id : Number(id) },
                    { slug: id }
                ]
            }).lean();
        }

        if (!product) {
            return res.status(404).render('home', {
                title: 'Không tìm thấy sản phẩm',
                featuredProducts: [],
                newProducts: [],
                categories: [],
                feedbacks: [],
                page: 'home',
                error: 'Sản phẩm không tồn tại hoặc đã ngừng kinh doanh.'
            });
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

        res.render('chiTietSanPham', {
            title: `${product.ten_sanpham} — H-CAP`,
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

        await Comment.create({
            sanpham_id: isNaN(sanpham_id) ? sanpham_id : Number(sanpham_id),
            user_id: userId,
            ho_ten: ho_ten || (req.session.user ? req.session.user.ho_ten : 'Khách hàng'),
            noi_dung,
            so_sao: Number(so_sao) || 5,
            is_read: false,
            created_at: new Date()
        });

        res.redirect(`/sanphamchitiet/${sanpham_id}#comments`);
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

        // 1.3 Phân tích Chất liệu
        if (prompt.match(/da|leather|da bò|da thật|da lộn/)) intents.materials.push('da');
        if (prompt.match(/lưới|mesh|thoáng|thoát khí|mồ hôi/)) intents.materials.push('lưới');
        if (prompt.match(/kaki|cotton|vải kaki|vải dù|vải/)) intents.materials.push('kaki', 'vải');
        if (prompt.match(/nhung|nhung tăm|corduroy|velvet/)) intents.materials.push('nhung');
        if (prompt.match(/jean|denim/)) intents.materials.push('jean');

        // 1.4 Phân tích Dáng mặt (Face Shapes)
        if (prompt.match(/mặt tròn|mặt to|má phúng phính|mặt bầu/)) intents.faceShapes.push('mặt tròn');
        if (prompt.match(/mặt vuông|mặt chữ điền|quai hàm góc cạnh/)) intents.faceShapes.push('mặt vuông');
        if (prompt.match(/mặt dài|trán cao|cằm nhọn/)) intents.faceShapes.push('mặt dài');
        if (prompt.match(/mặt trái xoan|mặt vline/)) intents.faceShapes.push('mặt trái xoan');

        // 1.5 Phân tích Phong cách & Bối cảnh sử dụng
        if (prompt.match(/tối giản|minimalist|basic|đơn giản|công sở|đi làm|đi học|thanh lịch|nhẹ nhàng|hàn quốc/)) {
            intents.styles.push('minimalist');
        }
        if (prompt.match(/streetwear|đường phố|snapback|hiphop|cool|ngầu|bụi|cá tính|swag|skate|y2k/)) {
            intents.styles.push('streetwear');
        }
        if (prompt.match(/vintage|cổ điển|retro|classic|quý ông|lịch lãm|luxe/)) {
            intents.styles.push('vintage');
        }
        if (prompt.match(/thể thao|sport|gym|chạy bộ|tennis|hoạt động|vận động/)) {
            intents.styles.push('sport');
        }
        if (prompt.match(/du lịch|đi biển|biển|mùa hè|chống nắng|che nắng|dã ngoại|picnic|nắng/)) {
            intents.styles.push('travel');
        }
        if (prompt.match(/đà lạt|mùa đông|lạnh|giữ ấm|sapa/)) {
            intents.styles.push('winter');
        }
        if (prompt.match(/quà|tặng|sinh nhật|bạn trai|bạn gái|người yêu|couple|cặp/)) {
            intents.styles.push('gift');
        }

        // 2. Lấy danh sách toàn bộ sản phẩm đang hoạt động
        const allProducts = await Product.find({ trang_thai: 1 }).lean();

        // 3. Tính điểm độ tương thích (Matching & Relevance Scoring Algorithm)
        const scoredProducts = allProducts.map(product => {
            let score = 50; // Điểm cơ sở
            const reasons = [];

            const pName = (product.ten_sanpham || '').toLowerCase();
            const pDesc = (product.mo_ta || '').toLowerCase();
            const pColor = (product.mau_sac || '').toLowerCase();
            const pMaterial = (product.chat_lieu || '').toLowerCase();
            const pPrice = typeof product.gia === 'number' ? product.gia : parseFloat(product.gia?.toString() || '0');

            // 3.1 Khớp giá
            if (intents.priceMax) {
                if (pPrice <= intents.priceMax) {
                    score += 35;
                    reasons.push(`Giá ${pPrice.toLocaleString('vi-VN')}₫ nằm trong ngân sách tiết kiệm`);
                } else {
                    score -= 40;
                }
            } else if (intents.isLuxury) {
                if (pPrice >= 300000 || pMaterial.includes('da')) {
                    score += 35;
                    reasons.push('Phân khúc cao cấp hoàn thiện thủ công tỉ mỉ');
                }
            }

            // 3.2 Khớp màu sắc
            if (intents.colors.length > 0) {
                const hasColor = intents.colors.some(c => pColor.includes(c) || pName.includes(c) || pDesc.includes(c));
                if (hasColor) {
                    score += 40;
                    reasons.push(`Tone màu ${product.mau_sac || 'chuẩn'} đúng gu yêu cầu`);
                }
            }

            // 3.3 Khớp chất liệu
            if (intents.materials.length > 0) {
                const hasMat = intents.materials.some(m => pMaterial.includes(m) || pName.includes(m) || pDesc.includes(m));
                if (hasMat) {
                    score += 35;
                    reasons.push(`Chất liệu ${product.chat_lieu || 'cao cấp'} tối ưu trải nghiệm`);
                }
            }

            // 3.4 Khớp phong cách
            if (intents.styles.includes('minimalist')) {
                if (pName.includes('basic') || pName.includes('classic') || pColor.includes('đen') || pColor.includes('trắng') || pColor.includes('xám')) {
                    score += 30;
                    reasons.push('Thiết kế tối giản, dễ phối cùng sơ mi, blazer và áo thun');
                }
            }
            if (intents.styles.includes('streetwear')) {
                if (pName.includes('snapback') || pName.includes('camo') || pName.includes('street') || pDesc.includes('cá tính') || pDesc.includes('hiphop')) {
                    score += 35;
                    reasons.push('Phom dáng snapback/streetwear cứng cáp, tôn chất cool ngầu');
                }
            }
            if (intents.styles.includes('vintage')) {
                if (pMaterial.includes('da') || pName.includes('vintage') || pColor.includes('nâu') || pDesc.includes('cổ điển')) {
                    score += 35;
                    reasons.push('Phong cách cổ điển lịch lãm, đậm chất quý ông');
                }
            }
            if (intents.styles.includes('sport')) {
                if (pMaterial.includes('lưới') || pName.includes('lưới') || pName.includes('thể thao') || pDesc.includes('thoáng khí')) {
                    score += 40;
                    reasons.push('Cấu trúc lưới thoáng mồ hôi siêu nhẹ, lý tưởng khi chạy bộ & tập luyện');
                }
            }
            if (intents.styles.includes('travel')) {
                if (pMaterial.includes('lưới') || pMaterial.includes('kaki') || pDesc.includes('nắng') || pDesc.includes('du lịch')) {
                    score += 30;
                    reasons.push('Vành nón che nắng tối ưu, chống tia UV cho chuyến du lịch');
                }
            }
            if (intents.styles.includes('winter')) {
                if (pMaterial.includes('da') || pMaterial.includes('kaki') || pColor.includes('nâu') || pColor.includes('đen')) {
                    score += 30;
                    reasons.push('Giữ ấm vùng đầu tốt, cực hợp không khí se lạnh Đà Lạt / Mùa đông');
                }
            }
            if (intents.styles.includes('gift')) {
                if (product.is_featured === 1 || pPrice >= 250000 || pName.includes('signature')) {
                    score += 35;
                    reasons.push('Đóng hộp cao cấp nguyên vẹn form, món quà hoàn hảo cho người nhận');
                }
            }

            // 3.5 Khớp dáng mặt
            if (intents.faceShapes.includes('mặt tròn')) {
                if (pName.includes('kết') || pName.includes('snapback') || pMaterial.includes('kaki') || pMaterial.includes('vải')) {
                    score += 30;
                    reasons.push('Chóp nón cao và vành uốn chuẩn giúp kéo dài và thon gọn đường nét gương mặt tròn');
                }
            }
            if (intents.faceShapes.includes('mặt vuông')) {
                if (pName.includes('lưỡi trai') || pDesc.includes('cong')) {
                    score += 30;
                    reasons.push('Vành cong mềm mại giúp làm dịu và cân bằng góc cạnh quai hàm');
                }
            }
            if (intents.faceShapes.includes('mặt dài')) {
                score += 25;
                reasons.push('Form ôm sát vòng đầu, cân đối tỉ lệ trán và khuôn mặt');
            }

            // 3.6 Khớp từ khóa tìm kiếm tự do nếu có
            if (rawPrompt) {
                const words = rawPrompt.toLowerCase().split(/\s+/).filter(w => w.length > 1);
                words.forEach(word => {
                    if (pName.includes(word)) score += 15;
                    if (pDesc.includes(word)) score += 10;
                });
            }

            // Điểm cộng sản phẩm nổi bật
            if (product.is_featured === 1) score += 10;

            // Tính Match Rate %
            const matchRate = Math.min(99, Math.max(78, Math.round((score / 170) * 100)));
            const finalReason = reasons.length > 0 
                ? reasons.slice(0, 2).join(' • ') 
                : 'Form chuẩn 6 múi ôm dáng, chất liệu tuyển chọn dễ dàng phối với mọi outfit hàng ngày';

            return {
                ...product,
                score,
                match_rate: matchRate,
                ai_reason: finalReason
            };
        });

        // 4. Sắp xếp theo điểm tương thích cao nhất
        scoredProducts.sort((a, b) => b.score - a.score);
        const topProducts = scoredProducts.slice(0, 8);

        // 5. Xây dựng Lời khuyên Stylist chi tiết & Chuyên sâu (Styling Advice)
        let adviceTag = '✨ H-CAP Fashion Stylist AI';
        let adviceText = '';
        const tips = [];
        const detectedTags = [];

        if (intents.faceShapes.length > 0) {
            const shape = intents.faceShapes[0];
            detectedTags.push(`Dáng mặt: ${shape}`);
            if (shape === 'mặt tròn') {
                adviceTag = '🧢 Gợi Ý Phom Nón Tôn Dáng Cho Gương Mặt Tròn';
                adviceText = 'Đối với gương mặt tròn hoặc đầy đặn, bí quyết là chọn nón có phần chóp cao vừa vặn (form snapback/kaki đứng form) và vành nón uốn cong nhẹ. Thiết kế này đánh lừa thị giác, tạo chiều sâu và giúp gương mặt trông thanh thoát, thon dài hơn rõ rệt.';
                tips.push('Đội nón hơi chếch nhẹ về phía sau đỉnh đầu, tránh kéo vành nón che kín đường chân mày.');
                tips.push('Kết hợp cùng áo thun cổ tròn/cổ chữ V tone màu tối (đen, than, navy) để tổng thể thon gọn nhất.');
            } else if (shape === 'mặt vuông') {
                adviceTag = '🧢 Cân Bằng Đường Nét Cho Gương Mặt Vuông';
                adviceText = 'Gương mặt vuông có xương quai hàm sắc nét đầy nam tính. Các mẫu nón lưỡi trai với độ cong vành mềm mại sẽ giúp trung hòa các góc cạnh, đem lại vẻ ngoài thanh lịch và cân đối hoàn hảo.';
                tips.push('Nên uốn nhẹ vành nón theo dáng cong oval tự nhiên.');
                tips.push('Ưu tiên chất liệu kaki cotton hoặc da mềm tone màu trầm nhã nhặn.');
            } else {
                adviceTag = '🧢 Tôn Dáng Gương Mặt Cân Xứng';
                adviceText = 'Cấu trúc nón H-CAP với 6 múi ôm vừa khít vòm đầu, độ sâu chóp chuẩn mực giúp tạo tỉ lệ vàng cho khuôn mặt dài hoặc trán cao.';
                tips.push('Đội nón ngang tầm chân mày để rút ngắn khoảng cách trán, tạo sự cuốn hút.');
            }
        } else if (intents.styles.includes('minimalist')) {
            detectedTags.push('Phong cách: Minimalism Tối Giản');
            adviceTag = '🕶️ Phong Cách Minimalism — Tối Giản Mà Đẳng Cấp';
            adviceText = 'Chủ nghĩa tối giản tập trung vào phom nón chuẩn mực, đường may giấu chỉ tinh xảo và các gam màu trung tính kinh điển (Đen, Trắng, Xám, Be). Đây là phụ kiện đắc lực giúp bạn xuất hiện chỉn chu từ chốn công sở đến buổi cà phê dạo phố.';
            tips.push('Phối chuẩn Hàn Quốc: Nón đen/be + Áo thun trơn basic + Quần Chinos/Trousers suông + Sneaker trắng.');
            tips.push('Đội nón xuôi theo đường chân mày để giữ vẻ lịch thiệp, hiện đại.');
        } else if (intents.styles.includes('streetwear')) {
            detectedTags.push('Phong cách: Streetwear & Cool Ngầu');
            adviceTag = '🔥 Streetwear & Cá Tính Đường Phố Đột Phá';
            adviceText = 'Dòng nón Streetwear của H-CAP sở hữu phom dáng snapback cứng cáp, họa tiết rằn ri camo hoặc thêu 3D nổi bật. Mảnh ghép hoàn hảo để khẳng định phong cách cá nhân tự do, phóng khoáng và dẫn đầu xu hướng.';
            tips.push('Mix match cực chất cùng áo thun Oversize, áo khoác Bomber/Varsity và quần túi hộp Cargo Pants.');
            tips.push('Có thể xoay ngược nón về sau hoặc đội hơi nghiêng nhẹ để tạo điểm nhấn hiphop năng động.');
        } else if (intents.styles.includes('vintage')) {
            detectedTags.push('Phong cách: Vintage & Nón Da Luxe');
            adviceTag = '👑 Vintage Lịch Lãm & Quý Ông Cổ Điển';
            adviceText = 'Sự kết hợp giữa chất liệu da cao cấp mềm mại và phom dáng cổ điển mang đến vẻ đẹp vĩnh cửu. Từng đường khâu thủ công tôn vinh phong thái chững chạc, sang trọng và độc bản.';
            tips.push('Rất ăn ý với áo khoác da biker, sơ mi Flannel, áo len dệt kim hoặc măng tô mùa thu đông.');
            tips.push('Bảo quản nơi khô ráo, thoa kem dưỡng da chuyên dụng định kỳ để giữ nón luôn bóng đẹp.');
        } else if (intents.styles.includes('sport')) {
            detectedTags.push('Phong cách: Thể Thao & Lưới Thoáng Khí');
            adviceTag = '⚡ Thể Thao Chuyên Dụng — Siêu Nhẹ & Thoát Ẩm';
            adviceText = 'Thiết kế lưới tản nhiệt 3D đa hướng giúp thoát mồ hôi siêu tốc và giảm áp lực lên da đầu. Nón luôn giữ đầu bạn khô ráo, mát mẻ suốt quá trình chạy bộ, tập gym hay chơi thể thao ngoài trời.';
            tips.push('Kết hợp cùng trang phục thể thao Dry-Fit, quần short dù và giày chạy bộ chuyên dụng.');
            tips.push('Khóa điều chỉnh phía sau êm ái, ôm chắc vòng đầu khi vận động cường độ cao.');
        } else if (intents.styles.includes('travel')) {
            detectedTags.push('Bối cảnh: Du Lịch & Che Nắng');
            adviceTag = '🌴 Du Lịch, Đi Biển & Chống Nắng Thời Thượng';
            adviceText = 'Độ phủ vành nón rộng tối ưu kết hợp sợi vải cản tia UV bảo vệ làn da của bạn dưới cái nắng gay gắt, đồng thời là phụ kiện "sống ảo" đỉnh cao cho mọi chuyến vi vu.';
            tips.push('Phối cùng áo sơ mi họa tiết Hawaii, kính râm thời trang và dép sandal hoặc slip-on.');
            tips.push('Form nón đàn hồi tốt, dễ dàng xếp gọn trong vali hoặc balo mà không sợ biến dạng.');
        } else if (intents.styles.includes('gift')) {
            detectedTags.push('Mục đích: Quà Tặng Cao Cấp');
            adviceTag = '🎁 Quà Tặng Tinh Tế Đóng Hộp Sang Trọng';
            adviceText = 'Tất cả sản phẩm đề xuất đều là những mẫu nón Best-seller form Unisex vừa vặn với mọi dáng đầu, được H-CAP đóng gói trong hộp cứng sang trọng chống móp méo.';
            tips.push('Nên ưu tiên tone màu đen, trắng hoặc da bò vì cực kỳ dễ mặc và không kén màu da.');
            tips.push('Hỗ trợ đổi size và mẫu trong vòng 7 ngày nếu người nhận muốn thay đổi.');
        } else if (intents.priceMax) {
            detectedTags.push(`Ngân sách: Dưới ${(intents.priceMax/1000).toFixed(0)}k`);
            adviceTag = `💰 Lựa Chọn Tiết Kiệm — Dưới ${(intents.priceMax/1000).toFixed(0)}k Chất Lượng Cao`;
            adviceText = `H-CAP chọn lọc các mẫu nón có mức giá cực kỳ ưu đãi (dưới ${(intents.priceMax/1000).toFixed(0)}k) nhưng vẫn đảm bảo chất liệu vải kaki tuyển chọn và form chuẩn 6 múi bền đẹp.`;
            tips.push('Sản phẩm hoàn thiện chắc chắn, đường may tỉ mỉ vượt trội trong phân khúc giá.');
        } else if (rawPrompt) {
            adviceTag = `🔍 AI Đề Xuất Theo Yêu Cầu: "${rawPrompt}"`;
            adviceText = `AI Stylist đã phân tích từ khóa "${rawPrompt}" và tổng hợp các mẫu nón có độ tương thích cao nhất về màu sắc, chất liệu và phom dáng.`;
            tips.push('Khám phá từng mẫu nón bên dưới để chọn đúng sở thích và nhu cầu của bạn.');
        } else {
            adviceTag = '✨ Gợi Ý Xu Hướng Nón Hot Nhất 2026';
            adviceText = 'Bộ sưu tập nón H-CAP hội tụ nghệ thuật thủ công tinh xảo, chất liệu vải nhập khẩu cao cấp và phom dáng chuẩn mực nâng tầm mọi phong cách.';
            tips.push('Chọn tone màu tương phản nhẹ với màu áo để tạo điểm nhấn hài hòa cho gương mặt.');
        }

        const advice = {
            tag: adviceTag,
            text: adviceText,
            tips: tips,
            detected_tags: detectedTags,
            accuracy: '98%'
        };

        if (req.xhr || req.headers.accept?.includes('json') || req.query.format === 'json') {
            return res.json({
                success: true,
                products: topProducts,
                advice,
                count: topProducts.length,
                prompt: rawPrompt
            });
        }

        res.render('trangChu', {
            title: 'AI Stylist — H-CAP',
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

                let imgUrl = '/content/modern_black.jpg';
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
                    thuong_hieu: p.thuong_hieu || 'H-CAP',
                    slug: p.slug,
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

