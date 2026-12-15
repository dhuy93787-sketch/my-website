import User from '../models/nguoiDung.js';

/**
 * Middleware kiểm tra phiên đăng nhập người dùng (Frontend Khách hàng)
 * Nếu tài khoản đã bị Admin xóa hoặc bị khóa thì lập tức hủy session, không để vào trang 404
 */
export const validateUserSession = async (req, res, next) => {
    // Bỏ qua truy vấn kiểm tra User trên mỗi request API/AJAX (như /api/ai-chat, /api/search) để giảm độ trễ MongoDB
    if (req.path.startsWith('/api/')) {
        if (req.session && req.session.user) {
            res.locals.user = req.session.user;
        }
        return next();
    }
    if (req.session && req.session.user) {
        try {
            const userId = req.session.user._id || req.session.user.id;
            const userInDb = await User.findOne({
                $or: [
                    { _id: isNaN(userId) ? userId : Number(userId) },
                    { _id: userId },
                    { email: req.session.user.email }
                ]
            }).lean();

            // Nếu tài khoản không còn trong database (đã bị Admin xóa) hoặc bị khóa
            if (!userInDb || userInDb.trang_thai === 0) {
                const wasBlocked = userInDb && userInDb.trang_thai === 0;
                delete req.session.user;
                res.locals.user = null;
                req.session.login_error = wasBlocked 
                    ? 'Tài khoản của bạn đã bị khóa bởi Quản trị viên!' 
                    : 'Tài khoản của bạn đã bị xóa khỏi hệ thống!';
                delete req.session.auth_error;
                delete req.session.register_error;
                
                // Nếu đang cố truy cập các trang cá nhân/đơn hàng thì chuyển hướng ngay về /login thay vì 404
                if (req.path.startsWith('/my-orders') || req.path.startsWith('/order') || req.path === '/giohang') {
                    return req.session.save(() => {
                        res.redirect('/login');
                    });
                }
            } else {
                res.locals.user = req.session.user;
            }
        } catch (err) {
            console.error('Lỗi khi kiểm tra tính hợp lệ của tài khoản:', err);
        }
    }
    next();
};

/**
 * Middleware bắt buộc đăng nhập
 * Nếu tài khoản không tồn tại trong DB thì lập tức hủy session và chuyển về /login (không vào 404)
 */
export const requireAuth = async (req, res, next) => {
    if (!req.session.user) {
        req.session.returnTo = req.originalUrl;
        return res.redirect('/login');
    }

    try {
        const userId = req.session.user._id || req.session.user.id;
        const userInDb = await User.findOne({
            $or: [
                { _id: isNaN(userId) ? userId : Number(userId) },
                { _id: userId },
                { email: req.session.user.email }
            ]
        }).lean();

        if (!userInDb || userInDb.trang_thai === 0) {
            delete req.session.user;
            res.locals.user = null;
            req.session.login_error = 'Tài khoản của bạn đã bị xóa hoặc không còn tồn tại trên hệ thống!';
            delete req.session.auth_error;
            delete req.session.register_error;
            return req.session.save(() => {
                res.redirect('/login');
            });
        }
    } catch (e) {
        console.error('Lỗi kiểm tra auth:', e);
    }

    next();
};

export const SERVER_BOOT_ID = 'hcap_stable_boot_2026';

/**
 * Middleware kiểm tra quyền Quản trị viên (Admin) hoặc Nhân viên (Staff)
 * Ngăn chặn người dùng thường hoặc khách vãng lai truy cập trái phép vào trang quản trị
 */
export const requireAdmin = (req, res, next) => {
    const urlPath = req.originalUrl || req.path || '';
    const isPollingOrApi =
        urlPath.includes('/check-updates') ||
        urlPath.includes('/products/search') ||
        urlPath.includes('/ai-execute') ||
        urlPath.includes('/ai-chat') ||
        urlPath.includes('/api/');
    const isAjax = isPollingOrApi || req.xhr || req.headers.accept?.includes('application/json') || req.headers['x-requested-with'] === 'XMLHttpRequest';
    const admin = req.session.adminUser;
    const isCurrentSessionValid = admin && (admin.role === 'admin' || admin.role === 'staff');

    // Nếu chưa đăng nhập -> Xóa session cũ và chuyển về /admin/login hoặc báo lỗi JSON
    if (!isCurrentSessionValid) {
        delete req.session.adminUser;
        if (isAjax) {
            return res.status(401).json({ success: false, message: 'Phiên đăng nhập quản trị đã hết hạn. Vui lòng đăng nhập lại!' });
        }
        // Chỉ lưu adminReturnTo cho các trang HTML thật sự (không lưu API/polling)
        if (req.method === 'GET' && !isPollingOrApi) {
            req.session.adminReturnTo = req.originalUrl;
        }
        req.session.admin_auth_error = 'Vui lòng đăng nhập với tài khoản Quản trị viên!';
        return res.redirect('/admin/login');
    }

    res.locals.adminUser = admin;
    next();
};

/**
 * Middleware dành cho khách (chưa đăng nhập)
 * Nếu người dùng đã đăng nhập rồi thì tự động chuyển hướng về trang chủ
 */
export const requireGuest = (req, res, next) => {
    if (req.session.user) {
        return res.redirect('/');
    }
    next();
};
