import express from 'express';
import dotenv from 'dotenv';
import dns from 'dns';

// Ưu tiên kết nối IPv4 và DNS công khai ổn định cho cả Mongoose lẫn MongoStore
if (dns.setDefaultResultOrder) {
    dns.setDefaultResultOrder('ipv4first');
}
try {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (_) {}
import path from 'path';
import { fileURLToPath } from 'url';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';

import connectDB from './config/db.js';
import i18nMiddleware from './middlewares/i18n.js';
import { validateUserSession } from './middlewares/authMiddleware.js';
import { sanitizeNoSQL, globalLimiter, maskMongoUri } from './middlewares/securityMiddleware.js';
import webRoutes from './routes/web.js';
import adminRoutes from './admin/routes/adminRoutes.js';
import apiRoutes from './routes/api.js';
import { createTransporter, getActiveMailProvider } from './utils/sendEmail.js';
import { getActiveSeasonalTheme, getVietnamYear } from './utils/seasonalTheme.js';
import { isCloudinaryConfigured, resolveMediaUrl } from './config/cloudinary.js';
import { repairCorruptedProductTranslations } from './utils/translateToEn.js';
import { getProductUrl, ensureBoutiqueProductSlugs } from './utils/productUrl.js';
import { getOrderingState } from './utils/storeSettings.js';

// Cấu hình môi trường & đường dẫn thư mục gốc
dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Kết nối cơ sở dữ liệu MongoDB
const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/chauanh';
connectDB();

const app = express();
const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);
app.disable('x-powered-by'); // Ẩn thông tin framework Express khỏi HTTP header
app.set('trust proxy', 1);   // Nhận diện chuẩn HTTPS & IP thật khi chạy sau Reverse Proxy (Render / Nginx / Cloudflare)
const PORT = process.env.PORT || 3000;

// 1. Bảo mật HTTP Security Headers (Chống Clickjacking, MIME sniffing, HSTS HTTPS...)
app.use(helmet({
    contentSecurityPolicy: false,        // Giữ tương thích Tailwind CDN, Google Fonts, FontAwesome, PayOS & Google Maps
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    frameguard: { action: 'sameorigin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: isProduction ? { maxAge: 31536000, includeSubDomains: true } : false
}));

// Endpoint Health-check siêu nhẹ (giữ Render không ngủ đông, đặt trước CORS/RateLimit/Session để không tốn tải MongoDB)
app.get('/health', (req, res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.status(200).json({ status: 'ok', uptime: Math.floor(process.uptime()) });
});

// 2. Cấu hình CORS chặt chẽ theo danh sách tên miền được phép & cho phép mọi request Same-Origin (cùng Host)
const allowedOrigins = new Set(
    [
        ...(process.env.ALLOWED_ORIGINS || '').split(','),
        process.env.SITE_URL || '',
        process.env.BASE_URL || '',
        process.env.RENDER_EXTERNAL_URL || '',
        'https://chauanh.store',
        'https://www.chauanh.store'
    ]
        .map(o => o.trim().replace(/\/+$/, '').toLowerCase())
        .filter(Boolean)
);

app.use(cors((req, callback) => {
    const origin = req.header('Origin');
    // Cho phép request không kèm Origin (GET thông thường, server-to-server, webhook PayOS/GHN)
    if (!origin) {
        return callback(null, { origin: true, credentials: true });
    }

    const normalizedOrigin = origin.trim().replace(/\/+$/, '').toLowerCase();
    let isSameHost = false;
    try {
        const originHost = new URL(origin).host.toLowerCase();
        const reqHost = (req.get('host') || '').toLowerCase();
        isSameHost = Boolean(originHost && reqHost && originHost === reqHost);
    } catch (_) {}

    if (
        isSameHost ||
        allowedOrigins.has(normalizedOrigin) ||
        normalizedOrigin.endsWith('.chauanh.store') ||
        normalizedOrigin.endsWith('.onrender.com') ||
        normalizedOrigin.startsWith('http://localhost:') ||
        normalizedOrigin.startsWith('http://127.0.0.1:')
    ) {
        return callback(null, { origin: true, credentials: true });
    }

    return callback(new Error(`Nguồn truy cập (CORS) không được phép: ${origin}`));
}));

// 3. Body Parser, Cookie Parser, Giới hạn tần suất & Chống NoSQL Injection
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(globalLimiter);
app.use(sanitizeNoSQL);

// 4. Cấu hình các thư mục file tĩnh (KHÔNG public /node_modules để tránh lộ phiên bản thư viện)
// Hỗ trợ tương thích ngược 100% nếu bất kỳ giao diện nào ghép /content/ trước URL Cloudinary https://...
app.use('/content', (req, res, next) => {
    const rawUrl = req.url || '';
    if (rawUrl.startsWith('/https://') || rawUrl.startsWith('/http://')) {
        return res.redirect(301, rawUrl.slice(1));
    }
    next();
});
app.use('/content', express.static(path.join(__dirname, 'content'), { dotfiles: 'deny' }));
app.use('/public', express.static(path.join(__dirname, 'public'), { dotfiles: 'deny' }));

// Helper mediaUrl, productUrl & currentYear (thời gian thực múi giờ VN) toàn cục cho mọi template EJS
app.use((req, res, next) => {
    res.locals.mediaUrl = resolveMediaUrl;
    res.locals.productUrl = getProductUrl;
    res.locals.currentYear = getVietnamYear();
    next();
});

// 5. Cấu hình Quản lý Phiên (Session) lưu trữ trực tiếp vào MongoDB (Cookie bảo mật chuẩn Hosting HTTPS)
const sessionSecret = process.env.SESSION_SECRET || 'chauanh_luxury_secret_session_2026_change_me';
if (isProduction && !process.env.SESSION_SECRET) {
    console.warn('⚠️ [Security] Chưa thiết lập SESSION_SECRET trong biến môi trường! Hãy đặt chuỗi ngẫu nhiên mạnh trên Hosting.');
}
app.use(session({
    name: 'chauanh.sid',
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    proxy: true,
    store: MongoStore.create({
        mongoUrl: mongoUri,
        collectionName: 'sessions',
        ttl: 14 * 24 * 60 * 60 // Lưu session trong 14 ngày
    }),
    cookie: {
        maxAge: 14 * 24 * 60 * 60 * 1000,
        httpOnly: true,
        sameSite: 'lax',
        secure: isProduction
    }
}));

// Thiết lập Template Engine EJS cho cả thư mục Views Khách hàng và Views Admin
app.set('view engine', 'ejs');
app.set('views', [
    path.join(__dirname, 'views'),
    path.join(__dirname, 'admin/views')
]);

// Middleware đa ngôn ngữ và các biến toàn cục cho view (giỏ hàng, user, format tiền)
app.use(i18nMiddleware);

// Đính kèm trạng thái bật/tắt nhận đặt hàng toàn cửa hàng vào mọi giao diện Khách hàng
app.use(async (req, res, next) => {
    if (req.path.startsWith('/content/') || req.path.startsWith('/public/')) return next();
    const state = await getOrderingState();
    const isEn = res.locals.lang === 'en';
    res.locals.storeOrdering = {
        enabled: state.enabled,
        message: isEn ? state.messageEn : state.messageVi,
        messageVi: state.messageVi,
        messageEn: state.messageEn
    };
    next();
});

// Middleware kiểm tra tính tồn tại của tài khoản người dùng trong Database thời gian thực
app.use(validateUserSession);

// Middleware tương thích URL cũ dạng PHP (?page=...)
app.use((req, res, next) => {
    if (req.path === '/' || req.path === '/index.php') {
        const page = req.query.page;
        if (page) {
            switch (page) {
                case 'sanpham': return res.redirect('/sanpham');
                case 'sanphamchitiet': return res.redirect(`/sanphamchitiet/${req.query.id || ''}`);
                case 'giohang':
                case 'cart': return res.redirect('/giohang');
                case 'order': return res.redirect('/order');
                case 'my_orders': return res.redirect('/my-orders');
                case 'feedback': return res.redirect('/feedback');
                case 'gioithieu': return res.redirect('/gioithieu');
                case 'policy': return res.redirect('/policy');
                case 'login': return res.redirect('/login');
                case 'registration': return res.redirect('/registration');
                case 'forgetpassword': return res.redirect('/forgetpassword');
                case 'resetpassword': return res.redirect(`/resetpassword?token=${req.query.token || ''}`);
                case 'success': return res.redirect(`/success?order_id=${req.query.order_id || ''}`);
            }
        }
    }
    
    // Middleware tương thích URL cũ của Admin2 PHP
    if (req.path.startsWith('/Admin2') || req.path.startsWith('/admin2')) {
        const page = req.query.page;
        if (page) {
            switch (page) {
                case 'dashboard':
                case 'categories': return res.redirect('/admin/dashboard');
                case 'marketing': return res.redirect('/admin/marketing');
                case 'shipping': return res.redirect('/admin/shipping');
                case 'inventory': return res.redirect('/admin/inventory');
                case 'inventory_history': return res.redirect('/admin/inventory/history');
                case 'products': return res.redirect('/admin/products');
                case 'add_product': return res.redirect('/admin/products/add');
                case 'edit_product': return res.redirect(`/admin/products/edit/${req.query.id || ''}`);
                case 'orders': return res.redirect('/admin/orders');
                case 'order_detail': return res.redirect(`/admin/orders/${req.query.id || ''}`);
                case 'users': return res.redirect('/admin/users');
                case 'feedback': return res.redirect('/admin/feedback');
                case 'login': return res.redirect('/admin/login');
                default: return res.redirect('/admin');
            }
        }
        return res.redirect('/admin');
    }

    // Tự động kích hoạt giao diện trang trí theo dịp lễ Tết trong năm (Noel, Tết, 14/2, 8/3, Trung Thu, 20/10)
    res.locals.seasonalTheme = req.path.startsWith('/admin') ? null : getActiveSeasonalTheme(req);

    next();
});

// Đăng ký các nhóm định tuyến (Routes)
app.use('/', webRoutes);         // Tuyến đường giao diện người mua (Storefront)
app.use('/admin', adminRoutes);  // Tuyến đường trang quản trị hệ thống (Admin)
app.use('/api', apiRoutes);      // Tuyến đường API (AI Stylist, tìm kiếm nhanh, dịch thuật)

// Xử lý lỗi 404 Không tìm thấy trang
app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ success: false, message: 'API endpoint không tồn tại.' });
    }
    try {
        res.status(404).render('404', {
            title: '404 - Không Tìm Thấy Trang — Châu Anh',
            page: '404',
            error: 'Trang bạn đang tìm kiếm không tồn tại, phiên đăng nhập đã hết hạn hoặc đã được di chuyển.'
        });
    } catch (e) {
        res.status(404).send('404 — Không tìm thấy trang.');
    }
});

// Xử lý lỗi ngoại lệ toàn cục 500 (Global Error Handler — không lộ chi tiết kỹ thuật khi chạy Production)
app.use((err, req, res, next) => {
    console.error('Lỗi hệ thống chưa được bắt:', err);
    if (req.path.startsWith('/api/')) {
        return res.status(500).json({
            success: false,
            message: isProduction ? 'Đã có lỗi máy chủ xảy ra. Vui lòng thử lại sau.' : (err.message || 'Internal Server Error')
        });
    }
    const safeMsg = isProduction
        ? 'Đã có lỗi xảy ra trong quá trình xử lý. Vui lòng thử lại sau.'
        : (err.message || 'Đã có lỗi xảy ra trong quá trình xử lý.');
    res.status(500).send(`
        <div style="font-family: Inter, sans-serif; text-align: center; padding: 60px 20px;">
            <h1 style="color: #6E1423; font-family: Georgia, serif;">500 — Lỗi Máy Chủ</h1>
            <p style="color: #64748b; max-width: 480px; margin: 12px auto 24px;">${safeMsg}</p>
            <a href="/" style="display:inline-block; background:#6E1423; color:#fff; padding:10px 24px; border-radius:9999px; font-weight:600; text-decoration:none;">← Về Trang Chủ Châu Anh</a>
        </div>
    `);
});

// Khởi chạy máy chủ Express
app.listen(PORT, () => {
    console.log(`🚀 [Châu Anh] Node.js Server đang chạy tại: http://localhost:${PORT} (${isProduction ? 'PRODUCTION' : 'DEV'})`);
    console.log(`🛍️ Giao diện mua hàng: http://localhost:${PORT}`);
    console.log(`🔐 Quản trị viên (Admin): http://localhost:${PORT}/admin`);
    console.log(`🍃 Đã kết nối cơ sở dữ liệu MongoDB: ${maskMongoUri(mongoUri)}`);
    console.log(`☁️ [Cloudinary] Lưu trữ ảnh/video đám mây: ${isCloudinaryConfigured() ? 'ĐÃ KÍCH HOẠT (Vĩnh viễn)' : 'Chưa cấu hình (đang dùng thư mục /content cục bộ)'}`);

    // Tự động dọn sạch bản dịch lỗi & nâng cấp đường dẫn sản phẩm sang chuẩn Boutique SEO Slug + Hash
    repairCorruptedProductTranslations();
    ensureBoutiqueProductSlugs();

    // Kiểm tra kênh gửi email đang hoạt động (ưu tiên HTTPS API trên Render, SMTP khi chạy local)
    const mailProvider = getActiveMailProvider();
    if (mailProvider === 'smtp') {
        const mailer = createTransporter();
        if (mailer) {
            mailer.verify()
                .then(() => console.log('📧 [Mailer] Kết nối SMTP Pool (Port 465 Direct TLS) đã sẵn sàng!'))
                .catch(err => console.warn('⚠️ [Mailer] Không thể warm-up SMTP (nếu đang chạy Render Free, hãy dùng BREVO_API_KEY / GAS_MAIL_URL qua HTTPS):', err.message));
        }
    } else if (mailProvider) {
        console.log(`📧 [Mailer] Đang dùng kênh gửi mail HTTPS siêu tốc: ${mailProvider.toUpperCase()} (Port 443)`);
    } else {
        console.warn('⚠️ [Mailer] Chưa cấu hình kênh gửi email.');
    }

    // Tự động giữ máy chủ Render thức 24/7 (tự ping mỗi 13 phút qua URL công khai để tránh ngủ đông sau 15 phút)
    const keepAliveUrls = [...new Set(
        [process.env.RENDER_EXTERNAL_URL, process.env.SITE_URL]
            .map(u => (u || '').trim().replace(/\/+$/, ''))
            .filter(u => u.startsWith('https://') || u.startsWith('http://'))
    )];

    if (isProduction && keepAliveUrls.length > 0) {
        const PING_INTERVAL_MS = 13 * 60 * 1000; // 13 phút
        console.log(`⏰ [Keep-Alive 24/7] Đã bật giữ máy chủ thức 24/7 (13 phút/lần): ${keepAliveUrls.map(u => `${u}/health`).join(', ')}`);

        const pingTimer = setInterval(async () => {
            for (const baseUrl of keepAliveUrls) {
                try {
                    const controller = new AbortController();
                    const timeout = setTimeout(() => controller.abort(), 10000);
                    await fetch(`${baseUrl}/health`, {
                        method: 'GET',
                        headers: { 'User-Agent': 'ChauAnh-KeepAlive/1.0' },
                        signal: controller.signal
                    });
                    clearTimeout(timeout);
                } catch (err) {
                    console.warn(`⚠️ [Keep-Alive] Không thể ping ${baseUrl}/health:`, err.message);
                }
            }
        }, PING_INTERVAL_MS);

        if (pingTimer.unref) pingTimer.unref();
    }
});
