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

import connectDB from './config/db.js';
import i18nMiddleware from './middlewares/i18n.js';
import { validateUserSession } from './middlewares/authMiddleware.js';
import webRoutes from './routes/web.js';
import adminRoutes from './admin/routes/adminRoutes.js';
import apiRoutes from './routes/api.js';
import { createTransporter, getActiveMailProvider } from './utils/sendEmail.js';
import { getActiveSeasonalTheme } from './utils/seasonalTheme.js';

// Cấu hình môi trường & đường dẫn thư mục gốc
dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Kết nối cơ sở dữ liệu MongoDB
const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/shopnon';
connectDB();

const app = express();
app.set('trust proxy', 1); // Hỗ trợ nhận diện chuẩn HTTPS & Host khi chạy sau Reverse Proxy (Render)
const PORT = process.env.PORT || 3000;

// Cấu hình Body Parser và CORS
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Cấu hình các thư mục file tĩnh (ảnh, css, js client)
app.use('/content', express.static(path.join(__dirname, 'content')));
app.use('/public', express.static(path.join(__dirname, 'public')));
app.use('/node_modules', express.static(path.join(__dirname, 'node_modules')));

// Cấu hình Quản lý Phiên (Session) lưu trữ trực tiếp vào MongoDB
app.use(session({
    secret: process.env.SESSION_SECRET || 'hcap_luxury_secret_session_2026',
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
        mongoUrl: mongoUri,
        collectionName: 'sessions',
        ttl: 14 * 24 * 60 * 60 // Lưu session trong 14 ngày
    }),
    cookie: {
        maxAge: 14 * 24 * 60 * 60 * 1000,
        httpOnly: true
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
            title: '404 - Không Tìm Thấy Trang — H-CAP',
            page: '404',
            error: 'Trang bạn đang tìm kiếm không tồn tại, phiên đăng nhập đã hết hạn hoặc đã được di chuyển.'
        });
    } catch (e) {
        res.status(404).send('404 — Không tìm thấy trang.');
    }
});

// Xử lý lỗi ngoại lệ toàn cục 500 (Global Error Handler)
app.use((err, req, res, next) => {
    console.error('Lỗi hệ thống chưa được bắt:', err);
    res.status(500).send(`
        <div style="font-family: sans-serif; text-align: center; padding: 50px;">
            <h1 style="color: #0D3B2C;">500 — Lỗi Máy Chủ</h1>
            <p style="color: #64748b;">${err.message || 'Đã có lỗi xảy ra trong quá trình xử lý.'}</p>
            <a href="/" style="color: #10b981; font-weight: bold; text-decoration: none;">← Về Trang Chủ H-CAP</a>
        </div>
    `);
});

// Khởi chạy máy chủ Express
app.listen(PORT, () => {
    console.log(`🚀 [H-CAP] Node.js Server đang chạy tại: http://localhost:${PORT}`);
    console.log(`🛍️ Giao diện mua hàng: http://localhost:${PORT}`);
    console.log(`🔐 Quản trị viên (Admin): http://localhost:${PORT}/admin`);
    console.log(`🍃 Đã kết nối cơ sở dữ liệu MongoDB: ${mongoUri}`);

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
});
