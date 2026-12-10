import User from '../models/nguoiDung.js';
import crypto from 'crypto';
import { isMailerConfigured, sendPasswordResetEmail, sendRegisterOtpEmail, sendWelcomeEmail, sendPasswordChangedSuccessEmail, sendAdmin2FAOtpEmail, sendAdminLoginAlertEmail } from '../utils/sendEmail.js';
import { SERVER_BOOT_ID } from '../middlewares/authMiddleware.js';
import { getSafeRedirectUrl } from '../middlewares/securityMiddleware.js';
import { restoreAndMergeCart, syncCartToDb } from './gioHangController.js';

const getClientIp = (req) => {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
    return req.ip || req.socket?.remoteAddress || 'Không rõ';
};

const maskEmailAddr = (email) => {
    if (!email || !email.includes('@')) return '***';
    const [local, domain] = email.split('@');
    const visible = local.slice(0, Math.min(2, local.length));
    return `${visible}***@${domain}`;
};

const completeAdminSessionLogin = (req, res, user, rawReturnTo = '') => {
    const isBadReturn = rawReturnTo.includes('/check-updates') || rawReturnTo.includes('/products/search') || rawReturnTo.includes('/ai-');
    const redirectUrl = isBadReturn ? '/admin' : getSafeRedirectUrl(rawReturnTo, '/admin');

    // Giữ lại dữ liệu phiên khách hàng nếu đang mở cùng trình duyệt, sau đó cấp mới Session ID chống Session Fixation
    const preservedUser = req.session.user;
    const preservedCart = req.session.cart;
    const preservedLang = req.session.lang;
    const adminPayload = {
        _id: user._id,
        id: user._id,
        email: user.email,
        ho_ten: user.ho_ten || user.email,
        dien_thoai: user.dien_thoai || '',
        role: user.role
    };

    const alertEmail = (user.two_factor_email || '').trim() ||
        (user.email && user.email.includes('@') ? user.email.trim() : '') ||
        (process.env.ADMIN_ALERT_EMAIL || process.env.MAIL_USER || process.env.SMTP_USER || '').trim();

    if (alertEmail && isMailerConfigured()) {
        sendAdminLoginAlertEmail({
            to: alertEmail,
            adminEmail: user.email,
            ip: getClientIp(req),
            userAgent: req.headers['user-agent'] || 'Không rõ'
        }).catch(() => {});
    }

    req.session.regenerate((regenErr) => {
        if (!regenErr) {
            if (preservedUser) req.session.user = preservedUser;
            if (preservedCart) req.session.cart = preservedCart;
            if (preservedLang) req.session.lang = preservedLang;
        }
        req.session.adminUser = adminPayload;
        req.session.adminBootId = SERVER_BOOT_ID;
        req.session.save(() => {
            res.redirect(redirectUrl);
        });
    });
};

/**
 * Hiển thị trang đăng nhập tài khoản người dùng
 */
export const getLogin = (req, res) => {
    // Lưu returnTo vào session nếu là đường dẫn nội bộ hợp lệ (chống Open Redirect)
    if (req.query.returnTo) {
        req.session.returnTo = getSafeRedirectUrl(req.query.returnTo, '/');
    }

    const error = req.session.login_error || req.session.auth_error || null;
    const success = req.session.login_success || req.session.auth_success || null;

    delete req.session.login_error;
    delete req.session.auth_error;
    delete req.session.login_success;
    delete req.session.auth_success;
    delete req.session.register_error;

    req.session.save(() => {
        res.render('dangNhap', {
            title: 'Đăng Nhập — Châu Anh',
            error,
            success,
            page: 'login'
        });
    });
};

/**
 * Xử lý đăng nhập khách hàng & tài khoản quản trị
 */
export const postLogin = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
            req.session.login_error = 'Vui lòng nhập đầy đủ Email/Tên đăng nhập và Mật khẩu!';
            return req.session.save(() => res.redirect('/login'));
        }

        const trimmedInput = email.trim();
        const lowerInput = trimmedInput.toLowerCase();

        // Kiểm tra tài khoản trong Database (đã gỡ bỏ hoàn toàn backdoor mật khẩu cứng)
        const user = await User.findOne({
            $or: [
                { email: trimmedInput },
                { email: lowerInput },
                { ho_ten: trimmedInput }
            ]
        });

        if (!user) {
            req.session.login_error = 'Email/Tên đăng nhập hoặc mật khẩu không chính xác!';
            return req.session.save(() => res.redirect('/login'));
        }

        if (!user.comparePassword(password)) {
            req.session.login_error = 'Email/Tên đăng nhập hoặc mật khẩu không chính xác!';
            return req.session.save(() => res.redirect('/login'));
        }

        if (user.trang_thai === 0) {
            req.session.login_error = 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên!';
            return req.session.save(() => res.redirect('/login'));
        }

        // Thiết lập session đăng nhập người dùng (hoàn toàn độc lập với quản trị viên)
        req.session.user = {
            _id: user._id,
            id: user._id,
            email: user.email,
            ho_ten: user.ho_ten,
            dien_thoai: user.dien_thoai,
            role: user.role
        };

        // Khôi phục giỏ hàng đã lưu trước đó của tài khoản từ Database (hợp nhất với giỏ hiện tại)
        req.session.cart = await restoreAndMergeCart(user._id, req.session.cart || []);

        const returnUrl = getSafeRedirectUrl(req.session.returnTo || req.query.returnTo, '/');
        delete req.session.returnTo;

        req.session.save((err) => {
            res.redirect(returnUrl);
        });
    } catch (error) {
        console.error('Lỗi khi đăng nhập:', error);
        req.session.auth_error = 'Đã có lỗi xảy ra trong quá trình đăng nhập. Vui lòng thử lại!';
        res.redirect('/login');
    }
};

/**
 * Xử lý đăng nhập riêng biệt cho Cổng Quản trị (Admin Portal Login)
 */
export const postAdminLogin = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
            req.session.admin_auth_error = 'Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu!';
            return res.redirect('/admin/login');
        }

        const trimmedInput = email.trim();
        const lowerInput = trimmedInput.toLowerCase();

        // Kiểm tra tài khoản admin/nhân viên hoàn toàn qua Database đã băm bcrypt
        const user = await User.findOne({
            $or: [
                { email: trimmedInput },
                { email: lowerInput },
                { ho_ten: trimmedInput }
            ]
        });

        // Kiểm tra khóa tạm thời do nhập sai mật khẩu quá 5 lần liên tiếp
        if (user && user.lock_until && new Date(user.lock_until) > new Date()) {
            const minsLeft = Math.max(1, Math.ceil((new Date(user.lock_until).getTime() - Date.now()) / 60000));
            req.session.admin_auth_error = `Tài khoản quản trị tạm khóa do nhập sai mật khẩu nhiều lần. Vui lòng thử lại sau ${minsLeft} phút!`;
            return res.redirect('/admin/login');
        }

        if (!user || !user.comparePassword(password)) {
            if (user && (user.role === 'admin' || user.role === 'staff')) {
                const fails = (user.failed_login_attempts || 0) + 1;
                user.failed_login_attempts = fails;
                if (fails >= 5) {
                    user.lock_until = new Date(Date.now() + 15 * 60 * 1000);
                    user.failed_login_attempts = 0;
                }
                await user.save().catch(() => {});
            }
            req.session.admin_auth_error = 'Tài khoản quản trị hoặc mật khẩu không chính xác!';
            return res.redirect('/admin/login');
        }

        if (user.trang_thai === 0) {
            req.session.admin_auth_error = 'Tài khoản quản trị này đã bị khóa!';
            return res.redirect('/admin/login');
        }

        if (user.role !== 'admin' && user.role !== 'staff') {
            req.session.admin_auth_error = 'Tài khoản của bạn là tài khoản Khách hàng và chưa được Admin cấp quyền Nhân viên để truy cập trang quản trị!';
            return res.redirect('/admin/login');
        }

        // Đăng nhập đúng mật khẩu -> reset bộ đếm sai
        if (user.failed_login_attempts > 0 || user.lock_until) {
            user.failed_login_attempts = 0;
            user.lock_until = null;
            await user.save().catch(() => {});
        }

        const rawAdminReturn = req.session.adminReturnTo || '';
        delete req.session.adminReturnTo;

        // Nếu tài khoản Admin đã bật Xác thực 2 lớp (2FA Email OTP)
        const target2FAEmail = (user.two_factor_email || '').trim() || (user.email && user.email.includes('@') ? user.email.trim() : '');
        if (user.two_factor_enabled && target2FAEmail && isMailerConfigured()) {
            const otp = crypto.randomInt(100000, 999999).toString();
            req.session.pendingAdmin2FA = {
                userId: user._id,
                otp,
                email: target2FAEmail,
                expiresAt: Date.now() + 5 * 60 * 1000,
                attempts: 0,
                returnTo: rawAdminReturn
            };
            await sendAdmin2FAOtpEmail({
                to: target2FAEmail,
                adminEmail: user.email,
                otp,
                ip: getClientIp(req)
            });
            return req.session.save(() => res.redirect('/admin/verify-2fa'));
        }

        return completeAdminSessionLogin(req, res, user, rawAdminReturn);
    } catch (error) {
        console.error('Lỗi khi đăng nhập admin:', error);
        req.session.admin_auth_error = 'Đã có lỗi xảy ra. Vui lòng thử lại!';
        res.redirect('/admin/login');
    }
};

/**
 * Hiển thị & Xác thực mã OTP 2FA khi đăng nhập Admin
 */
export const getAdminVerify2FA = (req, res) => {
    const pending = req.session.pendingAdmin2FA;
    if (!pending || Date.now() > pending.expiresAt) {
        delete req.session.pendingAdmin2FA;
        req.session.admin_auth_error = 'Phiên xác thực 2FA đã hết hạn. Vui lòng đăng nhập lại!';
        return res.redirect('/admin/login');
    }
    const error = req.session.admin_2fa_error || null;
    delete req.session.admin_2fa_error;
    res.render('xacThuc2FAAdmin', {
        title: 'Xác Thực 2 Lớp Admin — Châu Anh',
        maskedEmail: maskEmailAddr(pending.email),
        error
    });
};

export const postAdminVerify2FA = async (req, res) => {
    try {
        const pending = req.session.pendingAdmin2FA;
        if (!pending || Date.now() > pending.expiresAt) {
            delete req.session.pendingAdmin2FA;
            req.session.admin_auth_error = 'Mã OTP 2FA đã hết hạn. Vui lòng đăng nhập lại!';
            return res.redirect('/admin/login');
        }

        const inputOtp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
        if (!inputOtp || inputOtp !== pending.otp) {
            pending.attempts = (pending.attempts || 0) + 1;
            if (pending.attempts >= 5) {
                delete req.session.pendingAdmin2FA;
                req.session.admin_auth_error = 'Bạn đã nhập sai mã 2FA quá 5 lần. Vui lòng đăng nhập lại!';
                return res.redirect('/admin/login');
            }
            req.session.admin_2fa_error = `Mã OTP không chính xác! Còn ${5 - pending.attempts} lần thử.`;
            return req.session.save(() => res.redirect('/admin/verify-2fa'));
        }

        const user = await User.findById(pending.userId);
        const returnTo = pending.returnTo || '/admin';
        delete req.session.pendingAdmin2FA;

        if (!user || user.trang_thai === 0) {
            req.session.admin_auth_error = 'Tài khoản quản trị không hợp lệ hoặc đã bị khóa!';
            return res.redirect('/admin/login');
        }

        return completeAdminSessionLogin(req, res, user, returnTo);
    } catch (e) {
        console.error('Lỗi xác thực 2FA Admin:', e);
        req.session.admin_auth_error = 'Đã có lỗi xảy ra khi xác thực 2FA.';
        return res.redirect('/admin/login');
    }
};

/**
 * Hiển thị trang đăng ký tài khoản khách hàng mới
 */
export const getRegister = (req, res) => {
    // Chỉ hiển thị lỗi nếu người dùng vừa thực hiện thao tác đăng ký nhưng gặp lỗi
    const error = req.session.register_error || null;
    const success = req.session.register_success || null;
    const old = req.session.register_old || {};

    // Dọn dẹp sạch thông báo để không bị lưu hoặc rò rỉ sang các lần tải trang sau
    delete req.session.register_error;
    delete req.session.register_success;
    delete req.session.register_old;
    delete req.session.auth_error; // Xóa dứt điểm lỗi login cũ nếu có

    req.session.save(() => {
        res.render('dangKy', {
            title: 'Đăng Ký Tài Khoản — Châu Anh',
            error,
            success,
            old,
            page: 'registration'
        });
    });
};

/**
 * Xử lý đăng ký tài khoản khách hàng mới (Bước 1: Kiểm tra thông tin & Gửi mã OTP xác thực email)
 */
export const postRegister = async (req, res) => {
    try {
        const ho_ten = (req.body.ho_ten || req.body.fullname || '').trim();
        const email = (req.body.email || '').trim().toLowerCase();
        const password = req.body.password || '';
        const confirm_password = req.body.confirm_password || '';
        const dien_thoai = (req.body.dien_thoai || req.body.phone || '').trim();

        if (!ho_ten || !email || !password) {
            req.session.register_old = { ho_ten, email, dien_thoai };
            req.session.register_error = 'Vui lòng điền đầy đủ các thông tin bắt buộc!';
            return req.session.save(() => res.redirect('/registration'));
        }

        if (password.length < 6) {
            req.session.register_old = { ho_ten, email, dien_thoai };
            req.session.register_error = 'Mật khẩu phải có ít nhất 6 ký tự!';
            return req.session.save(() => res.redirect('/registration'));
        }

        if (password !== confirm_password) {
            req.session.register_old = { ho_ten, email, dien_thoai };
            req.session.register_error = 'Mật khẩu xác nhận không khớp!';
            return req.session.save(() => res.redirect('/registration'));
        }

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            req.session.register_old = { ho_ten, email, dien_thoai };
            req.session.register_error = 'Email này đã được đăng ký trên hệ thống!';
            return req.session.save(() => res.redirect('/registration'));
        }

        // Chống gửi trùng lặp OTP (Debounce lock): Nếu vừa gửi OTP cho cùng email trong vòng 15 giây
        if (
            req.session.pending_registration &&
            req.session.pending_registration.email === email &&
            req.session.last_otp_sent_at &&
            Date.now() - req.session.last_otp_sent_at < 15000
        ) {
            console.log(`[Register] Bỏ qua yêu cầu gửi đúp OTP cho email: ${email}`);
            return res.redirect('/verify-otp');
        }

        req.session.last_otp_sent_at = Date.now();

        // Kiểm tra nhanh cấu hình gửi email trước khi gửi (0ms, không chờ mạng)
        if (!isMailerConfigured()) {
            console.error('[Register] Chưa cấu hình SMTP_USER/SMTP_PASS để gửi OTP.');
            req.session.register_old = { ho_ten, email, dien_thoai };
            req.session.register_error = 'Hệ thống gửi email chưa sẵn sàng. Vui lòng thử lại sau ít phút!';
            return req.session.save(() => res.redirect('/registration'));
        }

        // Tạo mã OTP ngẫu nhiên 6 chữ số và lưu ngay vào session để chuyển trang tức thì (không chặn chờ SMTP)
        const otp = Math.floor(100000 + Math.random() * 900000).toString();

        req.session.pending_registration = {
            ho_ten,
            email,
            dien_thoai,
            password_hash: User.hashPassword(password),
            otp,
            otp_expires: Date.now() + 5 * 60 * 1000, // 5 phút
            attempts: 0,
            max_attempts: 5
        };

        // Gửi email OTP chạy nền ưu tiên cao để trang chuyển sang /verify-otp ngay lập tức
        sendRegisterOtpEmail({ email, ho_ten, otp }).then(mailResult => {
            if (!mailResult.success) {
                console.error('[Register] Gửi mã xác thực nền thất bại:', mailResult.error || mailResult.message);
            }
        }).catch(err => {
            console.error('[Register] Lỗi nền khi gửi OTP:', err.message);
        });

        req.session.auth_info = `Mã xác thực OTP 6 số đang được gửi tới ${email}. Vui lòng kiểm tra hộp thư (mã có hiệu lực trong 5 phút)!`;
        return req.session.save(() => res.redirect('/verify-otp'));
    } catch (error) {
        console.error('Lỗi khi gửi yêu cầu đăng ký:', error);
        req.session.register_error = 'Đăng ký thất bại. Vui lòng thử lại!';
        req.session.save(() => res.redirect('/registration'));
    }
};

/**
 * Hiển thị trang nhập mã xác thực OTP đăng ký tài khoản
 */
export const getVerifyOtp = (req, res) => {
    if (!req.session.pending_registration) {
        return res.redirect('/registration');
    }

    const pending = req.session.pending_registration;
    const remainingAttempts = Math.max(0, (pending.max_attempts || 5) - (pending.attempts || 0));

    res.render('xacThucOtp', {
        title: 'Xác Thực Tài Khoản — Châu Anh',
        email: pending.email,
        expiresAt: pending.otp_expires,
        remainingAttempts,
        maxAttempts: pending.max_attempts || 5,
        error: req.session.auth_error || null,
        success: req.session.auth_success || null,
        info: req.session.auth_info || null,
        page: 'verify-otp'
    });
    delete req.session.auth_error;
    delete req.session.auth_success;
    delete req.session.auth_info;
};

/**
 * Xử lý kiểm tra mã OTP & Lưu thành viên mới vào hệ thống (database)
 * Áp dụng cơ chế bảo mật chuẩn website lớn: giới hạn 5 lần thử, khóa phiên nếu nhập sai quá mức
 */
export const postVerifyOtp = async (req, res) => {
    try {
        const pending = req.session.pending_registration;
        if (!pending) {
            req.session.register_error = 'Phiên xác thực đã hết hạn hoặc không tồn tại. Vui lòng đăng ký lại!';
            return req.session.save(() => res.redirect('/registration'));
        }

        const otpInput = (req.body.otp || '').toString().trim().replace(/\s+/g, '');

        if (!otpInput) {
            req.session.auth_error = 'Vui lòng nhập đầy đủ mã xác thực OTP 6 số!';
            return res.redirect('/verify-otp');
        }

        // Kiểm tra thời hạn hiệu lực OTP (5 phút)
        if (Date.now() > pending.otp_expires) {
            req.session.auth_error = 'Mã xác thực OTP đã hết hạn (5 phút). Vui lòng nhấn "Gửi lại mã OTP" để nhận mã mới!';
            return res.redirect('/verify-otp');
        }

        // Kiểm tra tính chính xác của OTP & Đếm số lần nhập sai
        if (otpInput !== pending.otp.toString()) {
            pending.attempts = (pending.attempts || 0) + 1;
            const remaining = (pending.max_attempts || 5) - pending.attempts;

            if (remaining <= 0) {
                // Nhập sai quá 5 lần -> Hủy phiên vì lý do an toàn bảo mật
                delete req.session.pending_registration;
                req.session.register_error = 'Bạn đã nhập sai mã OTP quá 5 lần. Phiên xác thực bị hủy vì lý do bảo mật. Vui lòng đăng ký lại!';
                return req.session.save(() => res.redirect('/registration'));
            }

            req.session.auth_error = `Mã xác thực OTP không chính xác. Bạn còn lại ${remaining} lần thử!`;
            return req.session.save(() => res.redirect('/verify-otp'));
        }

        // Kiểm tra lại lần cuối xem email đã bị người khác đăng ký trong lúc chờ không
        const existingUser = await User.findOne({ email: pending.email });
        if (existingUser) {
            delete req.session.pending_registration;
            req.session.register_error = 'Email này vừa được đăng ký trên hệ thống!';
            return req.session.save(() => res.redirect('/registration'));
        }

        // TẠO THÀNH VIÊN MỚI VÀO DATABASE (Hiển thị ngay trong Admin)
        const newUser = await User.create({
            _id: Date.now(),
            email: pending.email,
            password_hash: pending.password_hash,
            ho_ten: pending.ho_ten,
            dien_thoai: pending.dien_thoai,
            role: 'customer',
            trang_thai: 1,
            created_at: new Date()
        });

        // Gửi email chào mừng thành viên mới (chạy nền)
        sendWelcomeEmail(newUser).catch(err => console.error('[Mailer] Lỗi gửi email chào mừng:', err));

        // Tự động đăng nhập cho khách hàng sau khi kích hoạt thành công
        req.session.user = {
            _id: newUser._id,
            id: newUser._id,
            email: newUser.email,
            ho_ten: newUser.ho_ten,
            dien_thoai: newUser.dien_thoai,
            role: newUser.role
        };

        // Dọn sạch dữ liệu tạm đăng ký
        delete req.session.pending_registration;

        req.session.save((err) => {
            res.redirect('/');
        });
    } catch (error) {
        console.error('Lỗi khi xác thực OTP đăng ký:', error);
        req.session.auth_error = 'Có lỗi xảy ra trong quá trình xác thực. Vui lòng thử lại!';
        res.redirect('/verify-otp');
    }
};

/**
 * Gửi lại mã OTP xác thực email (Reset lại thời hạn 5 phút và số lần thử)
 */
export const resendOtp = async (req, res) => {
    try {
        const pending = req.session.pending_registration;
        if (!pending) {
            req.session.register_error = 'Phiên đăng ký đã kết thúc. Vui lòng đăng ký lại!';
            return req.session.save(() => res.redirect('/registration'));
        }

        // Chống spam: tối thiểu 15 giây giữa các lần gọi backend
        if (req.session.last_otp_sent_at && Date.now() - req.session.last_otp_sent_at < 15000) {
            req.session.auth_error = 'Vui lòng chờ ít nhất 60 giây trước khi yêu cầu gửi lại mã mới!';
            return res.redirect('/verify-otp');
        }

        req.session.last_otp_sent_at = Date.now();

        const newOtp = Math.floor(100000 + Math.random() * 900000).toString();
        pending.otp = newOtp;
        pending.otp_expires = Date.now() + 5 * 60 * 1000; // Gia hạn 5 phút mới
        pending.attempts = 0; // Đặt lại số lần thử

        if (!isMailerConfigured()) {
            req.session.auth_error = 'Hệ thống gửi email chưa sẵn sàng. Vui lòng thử lại sau ít phút!';
            return res.redirect('/verify-otp');
        }

        // Gửi lại email OTP chạy nền ưu tiên cao để phản hồi tức thì
        sendRegisterOtpEmail({
            email: pending.email,
            ho_ten: pending.ho_ten,
            otp: newOtp
        }).then(mailResult => {
            if (!mailResult.success) {
                console.error('[ResendOTP] Gửi lại OTP thất bại:', mailResult.error || mailResult.message);
            }
        }).catch(err => {
            console.error('[ResendOTP] Lỗi nền gửi lại OTP:', err.message);
        });

        req.session.auth_info = `Đã gửi lại mã OTP mới tới email ${pending.email}. Mã có hiệu lực trong 5 phút!`;
        req.session.save(() => res.redirect('/verify-otp'));
    } catch (error) {
        console.error('Lỗi gửi lại mã OTP:', error);
        req.session.auth_error = 'Không thể gửi lại mã OTP. Vui lòng thử lại!';
        res.redirect('/verify-otp');
    }
};

/**
 * Đăng xuất tài khoản khách hàng
 * Lưu lại giỏ hàng vào Database cho tài khoản và dọn sạch giỏ trên máy hiện tại
 */
export const logout = async (req, res) => {
    try {
        if (req.session.user && req.session.cart && req.session.cart.length > 0) {
            await syncCartToDb(req.session.user._id, req.session.cart);
        }
    } catch (err) {
        console.error('Lỗi lưu giỏ hàng khi đăng xuất:', err);
    }

    delete req.session.user;
    req.session.cart = [];
    delete req.session.coupon;
    delete req.session.discount;
    delete req.session.returnTo;

    req.session.save((err) => {
        res.redirect('/login');
    });
};

/**
 * Đăng xuất tài khoản Quản trị viên
 */
export const adminLogout = (req, res) => {
    delete req.session.adminUser;
    delete req.session.adminBootId;
    delete req.session.adminReturnTo;
    res.redirect('/admin/login');
};

/**
 * Hiển thị trang yêu cầu Quên mật khẩu
 */
export const getForgotPassword = (req, res) => {
    res.render('quenMatKhau', {
        title: 'Quên Mật Khẩu — Châu Anh',
        error: req.session.auth_error || null,
        success: req.session.auth_success || null,
        page: 'forgetpassword'
    });
    delete req.session.auth_error;
    delete req.session.auth_success;
};

/**
 * Xử lý gửi mã OTP 6 số qua email khi quên mật khẩu
 */
export const postForgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) {
            req.session.auth_error = 'Vui lòng nhập địa chỉ email của bạn!';
            return res.redirect('/forgetpassword');
        }

        const cleanEmail = email.trim().toLowerCase();
        const user = await User.findOne({ email: cleanEmail });

        if (!user) {
            req.session.auth_error = 'Không tìm thấy tài khoản với email này!';
            return res.redirect('/forgetpassword');
        }

        // Tạo mã PIN ngẫu nhiên 6 chữ số (OTP) có hiệu lực trong 15 phút
        const pin = Math.floor(100000 + Math.random() * 900000).toString();
        user.reset_token = pin;
        user.reset_token_expires = new Date(Date.now() + 15 * 60 * 1000);
        await user.save();

        // Gửi email chứa mã PIN 6 số thực tế qua Gmail SMTP
        sendPasswordResetEmail(user.email, pin, user.ho_ten).catch(err => {
            console.error('Lỗi khi gửi mã PIN reset password:', err.message);
        });

        req.session.reset_email = user.email;
        req.session.auth_success = `Mã PIN 6 số đã được gửi tới ${user.email}. Vui lòng kiểm tra hộp thư!`;
        res.redirect(`/resetpassword?email=${encodeURIComponent(user.email)}`);
    } catch (error) {
        console.error('Lỗi khi xử lý quên mật khẩu:', error);
        req.session.auth_error = 'Đã có lỗi xảy ra. Vui lòng thử lại!';
        res.redirect('/forgetpassword');
    }
};

/**
 * Hiển thị màn hình nhập mã PIN và mật khẩu mới
 */
export const getResetPassword = async (req, res) => {
    try {
        const email = req.query.email || req.session.reset_email || '';

        res.render('datLaiMatKhau', {
            title: 'Nhập Mã PIN & Đặt Lại Mật Khẩu — Châu Anh',
            email,
            error: req.session.auth_error || null,
            success: req.session.auth_success || null,
            page: 'resetpassword'
        });
        delete req.session.auth_error;
        delete req.session.auth_success;
    } catch (error) {
        res.redirect('/login');
    }
};

/**
 * Xác thực mã PIN OTP 6 số và lưu mật khẩu mới
 */
export const postResetPassword = async (req, res) => {
    try {
        const { email, pin, password, confirm_password } = req.body;
        const cleanEmail = (email || req.session.reset_email || '').trim().toLowerCase();
        const cleanPin = (pin || '').trim().replace(/\s+/g, '');

        if (!cleanEmail) {
            req.session.auth_error = 'Thiếu thông tin email. Vui lòng thử lại từ đầu!';
            return res.redirect('/forgetpassword');
        }

        if (!cleanPin || cleanPin.length !== 6 || isNaN(cleanPin)) {
            return res.render('datLaiMatKhau', {
                title: 'Nhập Mã PIN & Đặt Lại Mật Khẩu — Châu Anh',
                email: cleanEmail,
                error: 'Vui lòng nhập chính xác Mã PIN gồm 6 chữ số!',
                success: null,
                page: 'resetpassword'
            });
        }

        if (!password || password.length < 6) {
            return res.render('datLaiMatKhau', {
                title: 'Nhập Mã PIN & Đặt Lại Mật Khẩu — Châu Anh',
                email: cleanEmail,
                error: 'Mật khẩu mới phải có ít nhất 6 ký tự!',
                success: null,
                page: 'resetpassword'
            });
        }

        if (password !== confirm_password) {
            return res.render('datLaiMatKhau', {
                title: 'Nhập Mã PIN & Đặt Lại Mật Khẩu — Châu Anh',
                email: cleanEmail,
                error: 'Mật khẩu xác nhận không trùng khớp!',
                success: null,
                page: 'resetpassword'
            });
        }

        // Tìm user theo email, mã PIN và kiểm tra thời hạn (15 phút)
        const user = await User.findOne({
            email: cleanEmail,
            reset_token: cleanPin,
            reset_token_expires: { $gt: new Date() }
        });

        if (!user) {
            return res.render('datLaiMatKhau', {
                title: 'Nhập Mã PIN & Đặt Lại Mật Khẩu — Châu Anh',
                email: cleanEmail,
                error: 'Mã PIN 6 số không chính xác hoặc đã hết hạn (15 phút)!',
                success: null,
                page: 'resetpassword'
            });
        }

        // Cập nhật mật khẩu mới và hủy mã PIN
        user.password_hash = User.hashPassword(password);
        user.reset_token = null;
        user.reset_token_expires = null;
        await user.save();

        // Gửi email thông báo đổi mật khẩu thành công (chạy ngầm)
        sendPasswordChangedSuccessEmail(user).catch(err => console.error('[Mailer] Lỗi gửi thông báo đổi mật khẩu:', err));

        delete req.session.reset_email;
        req.session.auth_success = '🎉 Đổi mật khẩu thành công! Vui lòng đăng nhập với mật khẩu mới.';
        res.redirect('/login');
    } catch (error) {
        console.error('Lỗi khi đặt lại mật khẩu:', error);
        res.redirect('/login');
    }
};
