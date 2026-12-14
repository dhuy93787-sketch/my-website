import Product from '../models/sanPham.js';
import Cart from '../models/gioHang.js';

const CORRUPTED_TRANSLATION_REGEX = /mymemory\s*warning|you used all available free translations|mymemory\.translated\.net|query length limit exceeded|max allowed query|please select two distinct languages|invalid email provided/i;

/**
 * Kiểm tra xem chuỗi bản dịch có phải thông báo lỗi quota từ MyMemory / API dịch hay không
 */
export function isCorruptedTranslation(str) {
    if (!str || typeof str !== 'string') return false;
    return CORRUPTED_TRANSLATION_REGEX.test(str);
}

/**
 * Làm sạch trường bản dịch: trả về '' nếu rỗng hoặc dính chuỗi cảnh báo lỗi dịch
 */
export function cleanTranslationText(str) {
    const trimmed = String(str || '').trim();
    if (!trimmed || isCorruptedTranslation(trimmed)) return '';
    return trimmed;
}

/**
 * Dịch tự động văn bản Tiếng Việt -> Tiếng Anh (chuyên cho thời trang Châu Anh)
 * Ưu tiên Gemini AI -> Google Translate (gtx) -> MyMemory (có kiểm tra quota),
 * nếu tất cả đều lỗi thì trả về '' thay vì lưu chuỗi lỗi vào Database.
 */
export async function translateTextToEn(rawText) {
    const text = cleanTranslationText(rawText);
    if (!text) return '';

    // Nếu văn bản vốn đã là tiếng Anh không dấu tiếng Việt
    const hasVietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(text);
    if (!hasVietnamese && /^[a-z0-9\s.,!?&'"+-/%():–—\n\r]+$/i.test(text)) {
        return text;
    }

    // 1. Ưu tiên Gemini AI (dịch chuẩn thuật ngữ thời trang cao cấp tự nhiên)
    const geminiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
    if (geminiKey) {
        const candidateModels = [...new Set([
            process.env.GEMINI_MODEL,
            'gemini-2.5-flash',
            'gemini-2.0-flash',
            'gemini-3.5-flash',
            'gemini-3-flash-preview'
        ].filter(Boolean))];

        for (const model of candidateModels) {
            try {
                const controller = new AbortController();
                const tid = setTimeout(() => controller.abort(), 6000);
                const res = await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        signal: controller.signal,
                        body: JSON.stringify({
                            contents: [{
                                role: 'user',
                                parts: [{ text: `Translate the following Vietnamese women's fashion product name or description into natural, refined luxury English (note: "TD" = long-sleeve/midi, "tay con" = cap-sleeve, "cổ lọ" = mock neck, "viền ren ngực" = lace-trimmed bustier, "dạ" = wool tweed, "yếm" = halter). Preserve line breaks if multiline. Keep brand name "Châu Anh" unchanged. Return ONLY the English text with no quotes or explanation:\n\n${text}` }]
                            }],
                            generationConfig: { temperature: 0.2, maxOutputTokens: 500 }
                        })
                    }
                );
                clearTimeout(tid);
                if (res.ok) {
                    const data = await res.json();
                    const parts = data?.candidates?.[0]?.content?.parts || [];
                    const out = cleanTranslationText(
                        parts.filter(p => !p.thought && p.text).map(p => p.text).join('').trim().replace(/^["']|["']$/g, '')
                    );
                    if (out) return out;
                }
            } catch (_) {
                // Thử model kế tiếp hoặc fallback sang Google Translate
            }
        }
    }

    // 2. Google Translate endpoint fallback (nhanh ~250ms, giữ nguyên xuống dòng)
    try {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 5000);
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=vi&tl=en&dt=t&q=${encodeURIComponent(text)}`;
        const res = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: controller.signal
        });
        clearTimeout(tid);
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data) && Array.isArray(data[0])) {
                const joined = cleanTranslationText(
                    data[0].map(seg => (Array.isArray(seg) ? seg[0] : '')).join('')
                );
                if (joined) {
                    return joined.replace(/\bChau Anh\b/gi, 'Châu Anh');
                }
            }
        }
    } catch (_) {
        // Fallback tiếp sang MyMemory
    }

    // 3. MyMemory API fallback (kiểm tra chặt quotaFinished & responseStatus để KHÔNG BAO GIỜ nhận chuỗi MYMEMORY WARNING)
    if (text.length <= 450) {
        try {
            const controller = new AbortController();
            const tid = setTimeout(() => controller.abort(), 4000);
            const res = await fetch(
                `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=vi|en`,
                { signal: controller.signal }
            );
            clearTimeout(tid);
            if (res.ok) {
                const data = await res.json();
                const statusOk = !data?.quotaFinished && Number(data?.responseStatus || 200) === 200;
                const out = statusOk ? cleanTranslationText(data?.responseData?.translatedText) : '';
                if (out) return out;
            }
        } catch (_) {
            // Ignore
        }
    }

    return '';
}

/**
 * Đảm bảo danh sách sản phẩm (hoặc 1 sản phẩm) đều có bản dịch tiếng Anh sạch,
 * tự động xóa & dịch lại nếu phát hiện bản dịch cũ bị dính MYMEMORY WARNING.
 */
export async function ensureProductsTranslatedEn(input, translateDesc = false) {
    if (!input) return input;
    const isArray = Array.isArray(input);
    const list = isArray ? input : [input];

    // Trước tiên làm sạch ngay trên object trả về cho giao diện (kể cả khi đang xem tiếng Việt)
    for (const p of list) {
        if (!p) continue;
        if (isCorruptedTranslation(p.ten_sanpham_en)) p.ten_sanpham_en = '';
        if (isCorruptedTranslation(p.mo_ta_en)) p.mo_ta_en = '';
    }

    const missing = list.filter(p => p && (
        !cleanTranslationText(p.ten_sanpham_en) ||
        (translateDesc && p.mo_ta && !cleanTranslationText(p.mo_ta_en))
    ));

    if (missing.length === 0) return input;

    await Promise.all(missing.map(async (p) => {
        try {
            const updates = {};
            if (!cleanTranslationText(p.ten_sanpham_en)) {
                const enName = await translateTextToEn(p.ten_sanpham);
                p.ten_sanpham_en = enName || '';
                updates.ten_sanpham_en = p.ten_sanpham_en;
            }
            if (translateDesc && p.mo_ta && !cleanTranslationText(p.mo_ta_en)) {
                const enDesc = await translateTextToEn(p.mo_ta);
                p.mo_ta_en = enDesc || '';
                updates.mo_ta_en = p.mo_ta_en;
            }
            if (Object.keys(updates).length > 0 && p._id !== undefined) {
                Product.updateOne({ _id: p._id }, { $set: updates }).catch(() => {});
            }
        } catch (_) {
            // Không chặn render nếu lỗi dịch 1 sản phẩm
        }
    }));

    return input;
}

/**
 * Tự động quét và sửa toàn bộ sản phẩm / giỏ hàng trong MongoDB từng bị lưu nhầm chuỗi "MYMEMORY WARNING..."
 */
export async function repairCorruptedProductTranslations() {
    try {
        const corruptedProducts = await Product.find({
            $or: [
                { ten_sanpham_en: CORRUPTED_TRANSLATION_REGEX },
                { mo_ta_en: CORRUPTED_TRANSLATION_REGEX }
            ]
        }).lean();

        if (corruptedProducts.length > 0) {
            console.log(`🧹 [Translation Clean] Phát hiện ${corruptedProducts.length} sản phẩm bị lỗi chuỗi MYMEMORY WARNING. Đang làm sạch & dịch lại...`);

            // Bước 1: Xóa ngay chuỗi lỗi trong DB để giao diện sạch tức thì
            await Product.updateMany(
                { ten_sanpham_en: CORRUPTED_TRANSLATION_REGEX },
                { $set: { ten_sanpham_en: '' } }
            );
            await Product.updateMany(
                { mo_ta_en: CORRUPTED_TRANSLATION_REGEX },
                { $set: { mo_ta_en: '' } }
            );

            // Bước 2: Dịch lại chuẩn xác từng sản phẩm bằng Google Translate / Gemini
            for (const p of corruptedProducts) {
                const updates = {};
                if (isCorruptedTranslation(p.ten_sanpham_en) && p.ten_sanpham) {
                    const cleanNameEn = await translateTextToEn(p.ten_sanpham);
                    if (cleanNameEn) updates.ten_sanpham_en = cleanNameEn;
                }
                if (isCorruptedTranslation(p.mo_ta_en) && p.mo_ta) {
                    const cleanDescEn = await translateTextToEn(p.mo_ta);
                    if (cleanDescEn) updates.mo_ta_en = cleanDescEn;
                }
                if (Object.keys(updates).length > 0) {
                    await Product.updateOne({ _id: p._id }, { $set: updates });
                }
            }
            console.log(`✅ [Translation Clean] Đã khôi phục xong ${corruptedProducts.length} sản phẩm.`);
        }

        // Làm sạch luôn giỏ hàng nếu từng lưu cache ten_sanpham_en bị lỗi
        await Cart.updateMany(
            { 'items.ten_sanpham_en': CORRUPTED_TRANSLATION_REGEX },
            { $set: { 'items.$[elem].ten_sanpham_en': '' } },
            { arrayFilters: [{ 'elem.ten_sanpham_en': CORRUPTED_TRANSLATION_REGEX }] }
        ).catch(() => {});
    } catch (err) {
        console.warn('⚠️ [Translation Clean] Không thể quét dữ liệu dịch cũ:', err.message);
    }
}
