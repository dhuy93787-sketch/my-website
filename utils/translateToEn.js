import Product from '../models/sanPham.js';

/**
 * Dịch tự động văn bản Tiếng Việt -> Tiếng Anh (chuyên cho thời trang Châu Anh)
 * Ưu tiên Google Translate -> Gemini -> MyMemory, có timeout an toàn để không làm treo request.
 */
export async function translateTextToEn(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return '';

    // Nếu đã hoàn toàn là ASCII tiếng Anh không dấu tiếng Việt và có chữ cái, vẫn kiểm tra nhanh
    const hasVietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(text);
    if (!hasVietnamese && /^[a-z0-9\s.,!?&'"+-/%():–—]+$/i.test(text)) {
        return text;
    }

    // 1. Ưu tiên Gemini AI (dịch chuẩn thuật ngữ thời trang cao cấp tự nhiên như boutique quốc tế)
    const geminiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
    if (geminiKey) {
        try {
            const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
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
                            parts: [{ text: `Translate the following Vietnamese women's fashion product name or description into natural, refined luxury English (note: "TD" = long-sleeve/midi, "tay con" = cap-sleeve, "cổ lọ" = mock neck, "viền ren ngực" = lace-trimmed bustier, "dạ" = wool tweed, "yếm" = halter). Keep brand name "Châu Anh" unchanged. Return ONLY the English text with no quotes or explanation:\n\n${text}` }]
                        }],
                        generationConfig: { temperature: 0.2, maxOutputTokens: 300, thinkingConfig: { thinkingBudget: 0 } }
                    })
                }
            );
            clearTimeout(tid);
            if (res.ok) {
                const data = await res.json();
                const parts = data?.candidates?.[0]?.content?.parts || [];
                const out = parts.filter(p => !p.thought && p.text).map(p => p.text).join('').trim().replace(/^["']|["']$/g, '');
                if (out) return out;
            }
        } catch (e) {
            // Fallback sang Google Translate
        }
    }

    // 2. Google Translate endpoint fallback (nhanh ~250ms)
    try {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 4500);
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=vi&tl=en&dt=t&q=${encodeURIComponent(text)}`;
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(tid);
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data) && Array.isArray(data[0])) {
                const joined = data[0].map(seg => (Array.isArray(seg) ? seg[0] : '')).join('').trim();
                if (joined) {
                    return joined.replace(/\bChau Anh\b/gi, 'Châu Anh');
                }
            }
        }
    } catch (e) {
        // Fallback tiếp sang MyMemory
    }

    // 3. MyMemory API fallback
    try {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 450))}&langpair=vi|en`, { signal: controller.signal });
        clearTimeout(tid);
        if (res.ok) {
            const data = await res.json();
            const out = data?.responseData?.translatedText?.trim();
            if (out) return out;
        }
    } catch (e) {
        // Ignore
    }

    return text;
}

/**
 * Đảm bảo danh sách sản phẩm (hoặc 1 sản phẩm) đều đã có tên & mô tả tiếng Anh
 * khi người dùng đang bật chế độ ngôn ngữ EN. Tự dịch và lưu cache vào MongoDB.
 */
export async function ensureProductsTranslatedEn(input, translateDesc = false) {
    if (!input) return input;
    const isArray = Array.isArray(input);
    const list = isArray ? input : [input];

    const missing = list.filter(p => p && (
        (!p.ten_sanpham_en || !p.ten_sanpham_en.trim()) ||
        (translateDesc && p.mo_ta && (!p.mo_ta_en || !p.mo_ta_en.trim()))
    ));

    if (missing.length === 0) return input;

    await Promise.all(missing.map(async (p) => {
        try {
            const updates = {};
            if (!p.ten_sanpham_en || !p.ten_sanpham_en.trim()) {
                const enName = await translateTextToEn(p.ten_sanpham);
                if (enName) {
                    p.ten_sanpham_en = enName;
                    updates.ten_sanpham_en = enName;
                }
            }
            if (translateDesc && p.mo_ta && (!p.mo_ta_en || !p.mo_ta_en.trim())) {
                const enDesc = await translateTextToEn(p.mo_ta);
                if (enDesc) {
                    p.mo_ta_en = enDesc;
                    updates.mo_ta_en = enDesc;
                }
            }
            if (Object.keys(updates).length > 0 && p._id !== undefined) {
                Product.updateOne({ _id: p._id }, { $set: updates }).catch(() => {});
            }
        } catch (err) {
            // Không chặn render nếu lỗi dịch 1 sản phẩm
        }
    }));

    return input;
}
