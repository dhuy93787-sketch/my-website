import rateLimit from 'express-rate-limit';

/**
 * Đệ quy làm sạch object để ngăn chặn tấn công NoSQL Injection (MongoDB operators: $, .)
 */
function stripDangerousKeys(value) {
    if (Array.isArray(value)) {
        return value.map(stripDangerousKeys);
    }
    if (value && typeof value === 'object' && !(value instanceof Date)) {
        const clean = {};
        for (const key of Object.keys(value)) {
            if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor' || key === 'prototype') {
                continue;
            }
            clean[key] = stripDangerousKeys(value[key]);
        }
        return clean;
    }
    return value;
}

/**
 * Middleware chống NoSQL Injection & Prototype Pollution trên body, query, params
 */
export const sanitizeNoSQL = (req, res, next) => {
    if (req.body && typeof req.body === 'object') {
        req.body = stripDangerousKeys(req.body);
    }
    if (req.query && typeof req.query === 'object') {
        req.query = stripDangerousKeys(req.query);
    }
    if (req.params && typeof req.params === 'object') {
        req.params = stripDangerousKeys(req.params);
    }
    next();
};

/**
 * Chuẩn hóa URL chuyển hướng nội bộ — chống lỗ hổng Open Redirect (phishing)
 * Chỉ cho phép đường dẫn tương đối bắt đầu bằng "/" và không bắt đầu bằng "//"
 */
export const getSafeRedirectUrl = (url, fallback = '/') => {
    if (typeof url !== 'string') return fallback;
    const trimmed = url.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
        return fallback;
    }
    return trimmed;
};

/**
 * Ẩn thông tin mật khẩu khi ghi log kết nối MongoDB
 */
export const maskMongoUri = (uri) => {
    if (!uri || typeof uri !== 'string') return '';
    return uri.replace(/(mongodb(?:\+srv)?:\/\/[^:]+:)([^@]+)(@)/i, '$1****$3');
};

/**
 * Giới hạn tần suất chung cho toàn website (chống flood / DoS nhẹ)
 */
export const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 phút
    max: 600,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path.startsWith('/content/') || req.path.startsWith('/public/'),
    message: 'Quá nhiều yêu cầu từ thiết bị của bạn. Vui lòng thử lại sau ít phút.'
});

/**
 * Giới hạn brute-force cho đăng nhập, đăng ký, Admin login (15 lần / 15 phút)
 */
export const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        const isAjax = req.xhr || req.headers.accept?.includes('application/json');
        const msg = 'Bạn đã thử quá nhiều lần. Vui lòng chờ 15 phút rồi thử lại!';
        if (isAjax) {
            return res.status(429).json({ success: false, message: msg });
        }
        if (req.originalUrl.startsWith('/admin')) {
            if (req.session) req.session.admin_auth_error = msg;
            return res.redirect('/admin/login');
        }
        if (req.session) req.session.login_error = msg;
        return res.redirect('/login');
    }
});

/**
 * Giới hạn chống spam gửi email OTP / quên mật khẩu (6 lần / 15 phút)
 */
export const otpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 6,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        const isAjax = req.xhr || req.headers.accept?.includes('application/json');
        const msg = 'Bạn đã yêu cầu gửi mã xác thực quá nhiều lần. Vui lòng chờ 15 phút!';
        if (isAjax) {
            return res.status(429).json({ success: false, message: msg });
        }
        if (req.session) req.session.login_error = msg;
        return res.redirect('/login');
    }
});

/**
 * Giới hạn bảo vệ hạn mức Gemini API cho Trợ lý AI Chat (30 câu hỏi / 15 phút / IP)
 */
export const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        reply: 'Bạn đang trò chuyện với Trợ lý AI quá nhanh. Vui lòng nghỉ một chút và thử lại sau vài phút nhé!'
    }
});

/**
 * Giới hạn chung cho các API công khai
 */
export const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Quá nhiều yêu cầu API. Vui lòng thử lại sau.' }
});
