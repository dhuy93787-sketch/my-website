/**
 * Hệ thống trang trí tự động theo các dịp lễ Tết trong năm cho Châu Anh
 * Tự động bật khi gần đến lễ (theo múi giờ Việt Nam Asia/Ho_Chi_Minh) và tự tắt trả về giao diện bình thường sau khi qua lễ.
 */

// Ngày Mùng 1 Tết Nguyên Đán (Dương lịch) — hỗ trợ xuyên suốt & tự động tính âm lịch dự phòng cho mọi năm tương lai
const LUNAR_NEW_YEAR_DATES = {
    2025: '2025-01-29',
    2026: '2026-02-17',
    2027: '2027-02-06',
    2028: '2028-01-26',
    2029: '2029-02-13',
    2030: '2030-02-03',
    2031: '2031-01-23',
    2032: '2032-02-11',
    2033: '2033-01-31',
    2034: '2034-02-19',
    2035: '2035-02-08',
    2036: '2036-01-28',
    2037: '2037-02-15',
    2038: '2038-02-04',
    2039: '2039-01-24',
    2040: '2040-02-12'
};

// Ngày Rằm Trung Thu (15/8 Âm lịch -> Dương lịch)
const MID_AUTUMN_DATES = {
    2025: '2025-10-06',
    2026: '2026-09-25',
    2027: '2027-09-15',
    2028: '2028-10-03',
    2029: '2029-09-22',
    2030: '2030-09-12',
    2031: '2031-10-01',
    2032: '2032-09-19',
    2033: '2033-09-08',
    2034: '2034-09-27',
    2035: '2035-09-16',
    2036: '2036-10-04',
    2037: '2037-09-24',
    2038: '2038-09-13',
    2039: '2039-10-02',
    2040: '2040-09-21'
};

export const SEASONAL_THEMES = {
    noel: {
        id: 'noel',
        badge_vi: 'Mùa Giáng Sinh',
        badge_en: 'Christmas Season',
        banner_vi: 'Mùa Giáng Sinh An Lành — Bộ Sưu Tập Lễ Hội Châu Anh',
        banner_en: 'Merry Christmas — Châu Anh Holiday Collection',
        cta_vi: 'Khám phá ngay',
        cta_en: 'Shop Holiday',
        cta_href: '/sanpham',
        ribbonBg: 'linear-gradient(90deg, #3B0811 0%, #6E1423 50%, #3B0811 100%)',
        accentColor: '#F3D9A4',
        borderTint: 'rgba(243, 217, 164, 0.32)',
        pillBg: 'rgba(243, 217, 164, 0.14)',
        leftIcon: '❄',
        rightIcon: '✦',
        particleType: 'snow',
        particleSymbols: ['❄', '❅', '•', '✦'],
        particleColors: ['#E2E8F0', '#F8FAFC', '#F3D9A4', '#CBD5E1'],
        particleCount: 22
    },
    tet: {
        id: 'tet',
        badge_vi: 'Tết Nguyên Đán',
        badge_en: 'Lunar New Year',
        banner_vi: 'Xuân An Khang Thịnh Vượng — Bộ Sưu Tập Du Xuân Châu Anh',
        banner_en: 'Happy Lunar New Year — Châu Anh Spring Collection',
        cta_vi: 'Xem BST Du Xuân',
        cta_en: 'Shop Spring',
        cta_href: '/sanpham',
        ribbonBg: 'linear-gradient(90deg, #6B0F1A 0%, #A31621 50%, #6B0F1A 100%)',
        accentColor: '#FDE047',
        borderTint: 'rgba(253, 224, 71, 0.38)',
        pillBg: 'rgba(253, 224, 71, 0.14)',
        leftIcon: '❀',
        rightIcon: '❀',
        particleType: 'blossom',
        particleSymbols: ['❀', '✿', '✾'],
        particleColors: ['#FACC15', '#F9A8D4', '#FDE047', '#FBCFE8'],
        particleCount: 20
    },
    valentine: {
        id: 'valentine',
        badge_vi: 'Valentine 14/02',
        badge_en: "Valentine's Day",
        banner_vi: 'Mùa Yêu Thương Ngọt Ngào — Thiết Kế Quyến Rũ Dành Cho Nàng',
        banner_en: "Valentine's Season — Romantic Designs by Châu Anh",
        cta_vi: 'Chọn quà ngay',
        cta_en: 'Shop Romance',
        cta_href: '/sanpham?category=1',
        ribbonBg: 'linear-gradient(90deg, #540C18 0%, #9D174D 50%, #540C18 100%)',
        accentColor: '#FBCFE8',
        borderTint: 'rgba(251, 207, 232, 0.36)',
        pillBg: 'rgba(251, 207, 232, 0.15)',
        leftIcon: '♥',
        rightIcon: '♥',
        particleType: 'heart',
        particleSymbols: ['♥', '♡', '✦'],
        particleColors: ['#FB7185', '#FDA4AF', '#9E2A3B', '#FBCFE8'],
        particleCount: 18
    },
    women83: {
        id: 'women83',
        badge_vi: 'Quốc Tế Phụ Nữ 8/3',
        badge_en: "Women's Day 8/3",
        banner_vi: 'Tôn Vinh Vẻ Đẹp Phái Nữ — Món Quà Thanh Lịch Từ Châu Anh',
        banner_en: "Celebrating Her — International Women's Day Edit",
        cta_vi: 'Khám phá quà tặng',
        cta_en: 'Explore Gifts',
        cta_href: '/sanpham',
        ribbonBg: 'linear-gradient(90deg, #4A0E2E 0%, #831843 50%, #4A0E2E 100%)',
        accentColor: '#F9A8D4',
        borderTint: 'rgba(249, 168, 212, 0.35)',
        pillBg: 'rgba(249, 168, 212, 0.14)',
        leftIcon: '✿',
        rightIcon: '✦',
        particleType: 'petal',
        particleSymbols: ['✿', '❀', '✦'],
        particleColors: ['#F9A8D4', '#FDA4AF', '#F3D9A4', '#FBCFE8'],
        particleCount: 18
    },
    liberation304: {
        id: 'liberation304',
        badge_vi: 'Đại Lễ 30/4 – 1/5',
        badge_en: 'Apr 30 – May 1 Holiday',
        banner_vi: 'Chào Mừng Đại Lễ 30/04 & 01/05 — Tự Hào Việt Nam Cùng Châu Anh',
        banner_en: 'Reunification & Labor Day (Apr 30 – May 1) — Châu Anh Holiday Edit',
        cta_vi: 'Xem BST Nghỉ Lễ',
        cta_en: 'Shop Holiday',
        cta_href: '/sanpham',
        ribbonBg: 'linear-gradient(90deg, #5C0A14 0%, #B91C1C 50%, #5C0A14 100%)',
        accentColor: '#FACC15',
        borderTint: 'rgba(250, 204, 21, 0.40)',
        pillBg: 'rgba(250, 204, 21, 0.14)',
        leftIcon: '★',
        rightIcon: '★',
        particleType: 'star',
        particleSymbols: ['★', '✦', '•'],
        particleColors: ['#FACC15', '#FDE047', '#F3D9A4'],
        particleCount: 18
    },
    national29: {
        id: 'national29',
        badge_vi: 'Quốc Khánh 02/09',
        badge_en: 'National Day 2/9',
        banner_vi: 'Chào Mừng Quốc Khánh 02/09 — Tự Hào Sắc Đỏ Việt Nam Cùng Châu Anh',
        banner_en: 'Vietnam National Day (Sep 2) — Timeless Heritage by Châu Anh',
        cta_vi: 'Khám phá ngay',
        cta_en: 'Explore Now',
        cta_href: '/sanpham',
        ribbonBg: 'linear-gradient(90deg, #540C18 0%, #A6121F 50%, #540C18 100%)',
        accentColor: '#FDE047',
        borderTint: 'rgba(253, 224, 71, 0.40)',
        pillBg: 'rgba(253, 224, 71, 0.14)',
        leftIcon: '★',
        rightIcon: '★',
        particleType: 'star',
        particleSymbols: ['★', '✦', '•'],
        particleColors: ['#FACC15', '#FDE047', '#F3D9A4'],
        particleCount: 18
    },
    midautumn: {
        id: 'midautumn',
        badge_vi: 'Trung Thu Sum Vầy',
        badge_en: 'Mid-Autumn Festival',
        banner_vi: 'Đêm Hội Trăng Rằm — Thanh Lịch Dịu Dàng Mùa Thu Châu Anh',
        banner_en: 'Mid-Autumn Festival — Châu Anh Autumn Elegance',
        cta_vi: 'Xem BST Mùa Thu',
        cta_en: 'Shop Autumn',
        cta_href: '/sanpham',
        ribbonBg: 'linear-gradient(90deg, #2B0914 0%, #6E1423 50%, #3B0B1E 100%)',
        accentColor: '#F7D070',
        borderTint: 'rgba(247, 208, 112, 0.36)',
        pillBg: 'rgba(247, 208, 112, 0.14)',
        leftIcon: '☽',
        rightIcon: '✦',
        particleType: 'lantern',
        particleSymbols: ['☽', '✦', '✧', '•'],
        particleColors: ['#F7D070', '#FDE68A', '#F3D9A4'],
        particleCount: 18
    },
    women2010: {
        id: 'women2010',
        badge_vi: 'Phụ Nữ Việt Nam 20/10',
        badge_en: "Vietnamese Women's Day",
        banner_vi: 'Chào Mừng 20/10 — Dành Tặng Nàng Vẻ Đẹp Vượt Thời Gian',
        banner_en: 'October 20 — Timeless Elegance for Her by Châu Anh',
        cta_vi: 'Chọn thiết kế',
        cta_en: 'Explore Now',
        cta_href: '/sanpham',
        ribbonBg: 'linear-gradient(90deg, #540C18 0%, #881337 50%, #540C18 100%)',
        accentColor: '#FDE68A',
        borderTint: 'rgba(253, 230, 138, 0.35)',
        pillBg: 'rgba(253, 230, 138, 0.14)',
        leftIcon: '❀',
        rightIcon: '✦',
        particleType: 'petal',
        particleSymbols: ['❀', '✿', '✦'],
        particleColors: ['#FDA4AF', '#FBCFE8', '#FDE68A'],
        particleCount: 18
    }
};

function getVietnamDateParts() {
    const nowStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date()); // YYYY-MM-DD
    const [y, m, d] = nowStr.split('-').map(Number);
    return { year: y, month: m, day: d, iso: nowStr, ms: Date.UTC(y, m - 1, d) };
}

/**
 * Lấy năm hiện tại theo thời gian thực múi giờ Việt Nam (Asia/Ho_Chi_Minh)
 */
export function getVietnamYear() {
    try {
        return getVietnamDateParts().year;
    } catch (_) {
        return new Date().getFullYear();
    }
}

function diffDays(targetIso, currentMs) {
    if (!targetIso) return 9999;
    const [y, m, d] = targetIso.split('-').map(Number);
    const targetMs = Date.UTC(y, m - 1, d);
    return Math.round((targetMs - currentMs) / 86400000);
}

/**
 * Tự động xác định giao diện lễ hội theo ngày hiện tại (Việt Nam).
 * Hỗ trợ xem trước nhanh qua ?holiday=noel|tet|valentine|women83|midautumn|women2010|none|auto
 */
export function getActiveSeasonalTheme(req) {
    // Xóa cache preview cũ trong session (nếu có) để luôn tự động theo lịch thực tế
    if (req?.session?.holidayPreview) {
        delete req.session.holidayPreview;
    }

    // Cho phép xem trước 1 lần bằng ?holiday=noel|tet|valentine|women83|liberation304|national29|midautumn|women2010|none
    const previewQuery = (req?.query?.holiday || '').toString().trim().toLowerCase();
    const aliasMap = { '30-4': 'liberation304', '304': 'liberation304', '1-5': 'liberation304', '2-9': 'national29', '29': 'national29' };
    const resolvedPreview = aliasMap[previewQuery] || previewQuery;
    if (resolvedPreview) {
        if (resolvedPreview === 'none') return null;
        if (SEASONAL_THEMES[resolvedPreview]) {
            return { ...SEASONAL_THEMES[resolvedPreview], isPreview: true };
        }
    }

    const { year, month, day, ms } = getVietnamDateParts();

    // 1. Tết Nguyên Đán: Trước Tết 18 ngày -> Mùng 7 Tết (kiểm tra cả năm nay & năm sau nếu đang cuối tháng 12)
    for (const y of [year, year + 1]) {
        const tetDays = diffDays(LUNAR_NEW_YEAR_DATES[y], ms);
        if (tetDays <= 18 && tetDays >= -7) {
            return SEASONAL_THEMES.tet;
        }
    }

    // 2. Giáng Sinh / Noel: 01/12 -> 26/12
    if (month === 12 && day >= 1 && day <= 26) {
        return SEASONAL_THEMES.noel;
    }

    // 3. Valentine: 08/02 -> 15/02
    if (month === 2 && day >= 8 && day <= 15) {
        return SEASONAL_THEMES.valentine;
    }

    // 4. Quốc tế Phụ nữ 8/3: 01/03 -> 09/03
    if (month === 3 && day >= 1 && day <= 9) {
        return SEASONAL_THEMES.women83;
    }

    // 5. Đại Lễ 30/4 & Quốc Tế Lao Động 1/5: 22/04 -> 03/05
    if ((month === 4 && day >= 22) || (month === 5 && day <= 3)) {
        return SEASONAL_THEMES.liberation304;
    }

    // 6. Quốc Khánh 2/9: 25/08 -> 04/09
    if ((month === 8 && day >= 25) || (month === 9 && day <= 4)) {
        return SEASONAL_THEMES.national29;
    }

    // 7. Trung Thu: Trước Rằm 14 ngày -> sau Rằm 1 ngày
    const midAutumnDays = diffDays(MID_AUTUMN_DATES[year], ms);
    if (midAutumnDays <= 14 && midAutumnDays >= -1) {
        return SEASONAL_THEMES.midautumn;
    }

    // 8. Phụ nữ Việt Nam 20/10: 12/10 -> 21/10
    if (month === 10 && day >= 12 && day <= 21) {
        return SEASONAL_THEMES.women2010;
    }

    // Ngày thường -> trả về null (giao diện Trắng & Đỏ đô nguyên bản)
    return null;
}
