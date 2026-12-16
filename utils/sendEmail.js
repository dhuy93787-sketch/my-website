import nodemailer from 'nodemailer';
import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
dotenv.config();

// Kiểm tra xem hệ thống đã cấu hình ít nhất 1 phương thức gửi email (HTTPS API hoặc SMTP) chưa
export const getActiveMailProvider = () => {
    if ((process.env.BREVO_API_KEY || '').trim()) return 'brevo';
    if ((process.env.RESEND_API_KEY || '').trim()) return 'resend';
    if ((process.env.GAS_MAIL_URL || '').trim()) return 'gas';
    const user = (process.env.SMTP_USER || process.env.MAIL_USER || '').trim();
    const pass = (process.env.SMTP_PASS || process.env.MAIL_PASS || '').trim();
    if (user && pass) return 'smtp';
    return null;
};

export const isMailerConfigured = () => Boolean(getActiveMailProvider());

// Tách tên hiển thị và email từ chuỗi dạng '"Châu Anh" <email@gmail.com>'
const parseSender = (fromStr) => {
    const fallbackEmail = (process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || process.env.MAIL_USER || '').trim();
    const fallbackName = (process.env.MAIL_FROM_NAME || 'Châu Anh').trim();
    if (!fromStr) return { name: fallbackName, email: fallbackEmail };
    const match = fromStr.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/);
    if (match) {
        return {
            name: (match[1] || fallbackName).trim(),
            email: (process.env.MAIL_FROM_EMAIL || match[2] || fallbackEmail).trim()
        };
    }
    return { name: fallbackName, email: (process.env.MAIL_FROM_EMAIL || fromStr).trim() };
};

// Gửi email qua HTTPS API (Port 443 — không bao giờ bị Render Free chặn như cổng SMTP 25/465/587)
const sendViaHttpsApi = async (provider, mailOptions) => {
    const sender = parseSender(mailOptions.from);

    if (provider === 'brevo') {
        const apiKey = process.env.BREVO_API_KEY.trim();
        const payload = {
            sender: { name: sender.name, email: sender.email },
            to: [{ email: mailOptions.to }],
            subject: mailOptions.subject,
            htmlContent: mailOptions.html || undefined,
            textContent: mailOptions.text || undefined
        };
        const res = await axios.post('https://api.brevo.com/v3/smtp/email', payload, {
            headers: {
                'api-key': apiKey,
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            timeout: 10000
        });
        return { messageId: res.data?.messageId || `brevo_${Date.now()}` };
    }

    if (provider === 'resend') {
        const apiKey = process.env.RESEND_API_KEY.trim();
        const fromHeader = (process.env.RESEND_FROM || '').trim() || `${sender.name} <${sender.email}>`;
        const payload = {
            from: fromHeader,
            to: [mailOptions.to],
            subject: mailOptions.subject,
            html: mailOptions.html || undefined,
            text: mailOptions.text || undefined
        };
        const res = await axios.post('https://api.resend.com/emails', payload, {
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            timeout: 10000
        });
        return { messageId: res.data?.id || `resend_${Date.now()}` };
    }

    if (provider === 'gas') {
        const gasUrl = process.env.GAS_MAIL_URL.trim();
        const payload = {
            token: (process.env.GAS_MAIL_TOKEN || '').trim(),
            to: mailOptions.to,
            subject: mailOptions.subject,
            html: mailOptions.html || '',
            text: mailOptions.text || '',
            name: sender.name
        };
        const res = await axios.post(gasUrl, payload, {
            headers: { 'Content-Type': 'application/json' },
            timeout: 12000,
            maxRedirects: 5
        });
        if (res.data && res.data.success === false) {
            throw new Error(res.data.error || 'Google Apps Script trả về lỗi');
        }
        return { messageId: res.data?.messageId || `gas_${Date.now()}` };
    }

    throw new Error(`Provider HTTPS không hợp lệ: ${provider}`);
};

// Biến lưu trữ transporter dạng Singleton để tái sử dụng kết nối (Connection Pooling)
let cachedTransporter = null;
let cachedTransporterKey = '';

// Lấy URL gốc công khai của website (ưu tiên biến môi trường Render khi deploy)
const getPublicBaseUrl = () => {
    const raw = (process.env.BASE_URL || '').trim();
    const renderUrl = (process.env.RENDER_EXTERNAL_URL || '').trim();
    if (raw && !raw.includes('localhost') && !raw.includes('127.0.0.1')) {
        return raw.replace(/\/+$/, '');
    }
    if (renderUrl) {
        return renderUrl.replace(/\/+$/, '');
    }
    return (raw || 'http://localhost:3000').replace(/\/+$/, '');
};

// Reset transporter khi kết nối pool gặp lỗi mạng để lần thử sau tạo socket mới sạch sẽ
const resetTransporter = () => {
    if (cachedTransporter && typeof cachedTransporter.close === 'function') {
        try { cachedTransporter.close(); } catch (_) {}
    }
    cachedTransporter = null;
    cachedTransporterKey = '';
};

// Khởi tạo dịch vụ gửi email (Nodemailer Transporter) tối ưu tốc độ với Direct TLS 465, IPv4 & Timeout chặt
export const createTransporter = () => {
    const user = process.env.SMTP_USER || process.env.MAIL_USER;
    const pass = process.env.SMTP_PASS || process.env.MAIL_PASS;

    if (!user || !pass) {
        return null;
    }

    const cleanUser = user.trim();
    const cleanPass = pass.trim().replace(/\s+/g, ''); // Tự động xóa khoảng trắng trong mật khẩu ứng dụng 16 ký tự
    const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
    const currentKey = `${cleanUser}_${cleanPass}_${smtpHost}`;

    if (cachedTransporter && cachedTransporterKey === currentKey) {
        return cachedTransporter;
    }

    const isGmail = smtpHost.includes('gmail') || cleanUser.includes('@gmail.com');

    // Cấu hình Connection Pool + Timeout chặt + IPv4 để tránh treo kết nối trên Render/Cloud
    const commonConfig = {
        pool: true,              // Tái sử dụng kết nối socket TLS, không mất thời gian handshake lại
        maxConnections: 3,       // Cho phép tối đa 3 kết nối đồng thời xử lý song song
        maxMessages: 100,        // Tối đa 100 email trên 1 kết nối trước khi làm mới socket
        rateLimit: 5,            // Tối đa 5 email/giây để gửi nhanh nhưng vẫn an toàn với Gmail
        rateDelta: 1000,
        family: 4,               // Ép dùng IPv4 tránh treo DNS/IPv6 trên server cloud
        connectionTimeout: 8000, // Tối đa 8 giây cho kết nối TCP (tránh treo 2 phút mặc định)
        greetingTimeout: 8000,   // Tối đa 8 giây chờ phản hồi greeting SMTP
        socketTimeout: 12000,    // Tối đa 12 giây cho mỗi thao tác socket
        dnsTimeout: 5000         // Tối đa 5 giây phân giải DNS
    };

    if (isGmail) {
        // Dùng trực tiếp Port 465 (Direct TLS) nhanh gần gấp đôi Port 587 STARTTLS và ổn định hơn trên Render
        cachedTransporter = nodemailer.createTransport({
            host: 'smtp.gmail.com',
            port: 465,
            secure: true,
            ...commonConfig,
            auth: {
                user: cleanUser,
                pass: cleanPass
            }
        });
    } else {
        const port = parseInt(process.env.SMTP_PORT, 10) || 465;
        cachedTransporter = nodemailer.createTransport({
            host: smtpHost,
            port,
            secure: port === 465,
            ...commonConfig,
            auth: {
                user: cleanUser,
                pass: cleanPass
            }
        });
    }

    cachedTransporterKey = currentKey;
    return cachedTransporter;
};

/**
 * =========================================================================
 * IN-MEMORY EMAIL QUEUE & CONCURRENT WORKER POOL (TỐI ƯU TỐC ĐỘ GỬI MAIL)
 * =========================================================================
 * - Xử lý song song tối đa 3 worker (khớp với maxConnections: 3) -> không bị tắc nghẽn nối đuôi
 * - Ưu tiên cao: Mã OTP đăng ký, mã PIN quên mật khẩu luôn chạy trước
 * - Tự động thử lại nhanh 1 lần nếu đứt kết nối tạm thời và tự reset socket lỗi
 */
const emailQueue = [];
let activeWorkers = 0;
const MAX_CONCURRENT_WORKERS = 3;
const queueStats = {
    totalQueued: 0,
    totalSent: 0,
    totalFailed: 0,
    totalRetried: 0
};

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Lấy tình trạng hàng đợi email hiện thời
 */
export const getEmailQueueStatus = () => ({
    waitingCount: emailQueue.length,
    isProcessing: activeWorkers > 0,
    activeWorkers,
    ...queueStats
});

/**
 * Đẩy email vào hàng đợi và xử lý theo độ ưu tiên
 */
export const sendMailWithQueue = ({ mailOptions, taskName = 'Gửi email', priority = 'normal', maxRetries = 1 }) => {
    return new Promise((resolve) => {
        const provider = getActiveMailProvider();
        if (!provider) {
            console.warn(`[EmailQueue] Bỏ qua [${taskName}]: Chưa cấu hình BREVO_API_KEY / RESEND_API_KEY / GAS_MAIL_URL hoặc SMTP_USER + SMTP_PASS.`);
            return resolve({ success: false, message: 'Chưa cấu hình tài khoản gửi email' });
        }

        queueStats.totalQueued++;
        const item = {
            id: `email_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            mailOptions,
            taskName,
            priority,
            retries: 0,
            maxRetries,
            resolve,
            createdAt: new Date()
        };

        if (priority === 'high') {
            // Chèn OTP/Khẩn cấp lên đầu hàng đợi (sau các email 'high' khác nếu có)
            const firstNormalIdx = emailQueue.findIndex(q => q.priority !== 'high');
            if (firstNormalIdx === -1) {
                emailQueue.push(item);
            } else {
                emailQueue.splice(firstNormalIdx, 0, item);
            }
            console.log(`[EmailQueue] ⚡ [ƯU TIÊN CAO] Đã đưa [${taskName}] tới ${mailOptions.to} lên đầu hàng đợi.`);
        } else {
            emailQueue.push(item);
            console.log(`[EmailQueue] 📥 Đã thêm [${taskName}] tới ${mailOptions.to} vào hàng đợi (Đang chờ: ${emailQueue.length}).`);
        }

        // Kích hoạt worker xử lý song song (tối đa MAX_CONCURRENT_WORKERS)
        processEmailQueue();
    });
};

/**
 * Worker xử lý hàng đợi song song, có timeout & tự phục hồi kết nối
 */
const processEmailQueue = () => {
    while (activeWorkers < MAX_CONCURRENT_WORKERS && emailQueue.length > 0) {
        const item = emailQueue.shift();
        activeWorkers++;
        runEmailJob(item).finally(() => {
            activeWorkers--;
            if (emailQueue.length > 0) {
                processEmailQueue();
            }
        });
    }
};

const runEmailJob = async (item) => {
    const provider = getActiveMailProvider();

    if (!provider) {
        queueStats.totalFailed++;
        item.resolve({ success: false, message: 'Chưa cấu hình tài khoản gửi email' });
        return;
    }

    const startTime = Date.now();
    try {
        console.log(`[EmailQueue] 🚀 Đang gửi [${item.taskName}] qua [${provider.toUpperCase()}] tới ${item.mailOptions.to}... (Đang chạy: ${activeWorkers}, Chờ: ${emailQueue.length})`);
        let info;
        if (provider === 'smtp') {
            const transporter = createTransporter();
            info = await transporter.sendMail(item.mailOptions);
        } else {
            info = await sendViaHttpsApi(provider, item.mailOptions);
        }
        queueStats.totalSent++;
        console.log(`[EmailQueue] ✅ GỬI THÀNH CÔNG [${item.taskName}] qua [${provider.toUpperCase()}] tới ${item.mailOptions.to} trong ${Date.now() - startTime}ms (MessageId: ${info.messageId})`);
        item.resolve({ success: true, messageId: info.messageId, recipient: item.mailOptions.to, provider });
    } catch (error) {
        const errDetail = error.response?.data?.message || error.response?.data?.error || error.message;
        console.error(`[EmailQueue] ⚠️ Thất bại khi gửi [${item.taskName}] qua [${provider.toUpperCase()}] tới ${item.mailOptions.to} sau ${Date.now() - startTime}ms:`, errDetail);

        // Nếu lỗi kết nối socket/timeout -> reset pool để lần thử sau tạo kết nối mới
        if (provider === 'smtp' && /timeout|ECONN|ETIMEDOUT|ESOCKET|socket/i.test(errDetail || '')) {
            resetTransporter();
        }

        if (item.retries < item.maxRetries) {
            item.retries++;
            queueStats.totalRetried++;
            const backoffDelay = 800;
            console.warn(`[EmailQueue] 🔄 Sẽ thử lại lần ${item.retries}/${item.maxRetries} cho [${item.taskName}] sau ${backoffDelay}ms...`);
            await delay(backoffDelay);
            if (item.priority === 'high') {
                emailQueue.unshift(item);
            } else {
                emailQueue.push(item);
            }
        } else {
            queueStats.totalFailed++;
            console.error(`[EmailQueue] ❌ Đã hết ${item.maxRetries} lần thử lại cho [${item.taskName}]. Hủy gửi email này.`);
            item.resolve({ success: false, error: errDetail, recipient: item.mailOptions.to, provider });
        }
    }
};


/**
 * Hàm định dạng tiền tệ sang chuẩn Việt Nam Đồng (VNĐ)
 */
const formatVND = (amount) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount || 0);
};

/**
 * Từ điển ánh xạ ảnh sản phẩm online chuẩn HTTPS (phục vụ hiển thị email không bao giờ bị vỡ ảnh)
 */
const ONLINE_PRODUCT_FALLBACKS = {
    'chauanh_p1_1.jpg': 'https://images.unsplash.com/photo-1512436991641-6745cdb1723f?auto=format&fit=crop&w=400&q=80',
    'camo_street.jpg': 'https://images.unsplash.com/photo-1512436991641-6745cdb1723f?auto=format&fit=crop&w=400&q=80',
    'sport_white.jpg': 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=80',
    'leather_gray.jpg': 'https://images.unsplash.com/photo-1495121605193-b116b5b9c5d0?auto=format&fit=crop&w=400&q=80',
    'logo_blue.jpg': 'https://images.unsplash.com/photo-1528701800489-20b453e0e84a?auto=format&fit=crop&w=400&q=80',
    'sport_redblack.jpg': 'https://images.unsplash.com/photo-1512436991641-6745cdb1723f?auto=format&fit=crop&w=400&q=80',
    'mesh_gray.jpg': 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=80',
    'default': 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=400&q=80'
};

/**
 * Hàm lấy đường dẫn URL ảnh tuyệt đối hiển thị trong email
 */
const getImageUrl = (imgPath, baseUrl) => {
    if (!imgPath) return ONLINE_PRODUCT_FALLBACKS.default;
    if (imgPath.startsWith('http://') || imgPath.startsWith('https://')) return imgPath;
    const cleanName = imgPath.replace(/^(\/content\/|\/)/, '');
    if (ONLINE_PRODUCT_FALLBACKS[cleanName]) return ONLINE_PRODUCT_FALLBACKS[cleanName];
    return `${baseUrl}/content/${cleanName}`;
};

/**
 * Mẫu khung chuẩn (Email Layout Wrapper) cho tất cả email thương hiệu Châu Anh
 * Thiết kế tối giản cao cấp: Trắng tinh khiết (#FFFFFF) & Đỏ Đô (#540C18 / #6E1423) ánh vàng champagne
 */
const renderEmailShell = ({ title, preheader = '', bannerTitle = 'CHÂU ANH', bannerSub = 'Thời Trang Thiết Kế Cao Cấp', contentHtml, baseUrl = 'http://localhost:3000' }) => {
    const senderUser = process.env.SMTP_USER || process.env.MAIL_USER || 'dhuy93788@gmail.com';
    const cleanBannerTitle = String(bannerTitle || 'CHÂU ANH').replace(/\s*LUXURY\s*/gi, ' ').trim() || 'CHÂU ANH';
    const cleanBannerSub = String(bannerSub || 'Thời Trang Thiết Kế Cao Cấp').replace(/Thời Trang Thiết Kế Cao Cấp/gi, 'Thời Trang Thiết Kế Cao Cấp').trim();
    return `
    <!DOCTYPE html>
    <html lang="vi">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${title}</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #F7F7F7; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #171717; -webkit-font-smoothing: antialiased;">
        ${preheader ? `<div style="display: none; max-height: 0px; overflow: hidden; opacity: 0; font-size: 1px; line-height: 1px; color: #F7F7F7;">${preheader}</div>` : ''}
        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #F7F7F7; padding: 32px 12px;">
            <tr>
                <td align="center">
                    <table cellpadding="0" cellspacing="0" border="0" width="600" style="max-width: 600px; width: 100%; background-color: #FFFFFF; border-radius: 18px; overflow: hidden; box-shadow: 0 12px 32px -8px rgba(84, 12, 24, 0.12); border: 1px solid #EAEAEA;">

                        <!-- Header Đỏ Đô & Monogram chữ A Châu Anh -->
                        <tr>
                            <td style="background: linear-gradient(135deg, #3B0811 0%, #540C18 52%, #6E1423 100%); padding: 36px 32px 32px; text-align: center; border-bottom: 2px solid #F3D9A4;">
                                <div style="display: inline-block; width: 46px; height: 46px; line-height: 46px; border-radius: 14px; background-color: #FFFFFF; color: #6E1423; font-family: Georgia, 'Times New Roman', serif; font-size: 26px; font-style: italic; font-weight: 700; margin-bottom: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.2);">
                                    A
                                </div>
                                <div style="font-family: Georgia, 'Times New Roman', serif; font-size: 12px; font-weight: 700; letter-spacing: 5px; color: #F3D9A4; text-transform: uppercase; margin-bottom: 10px;">
                                    CHÂU ANH
                                </div>
                                <h1 style="margin: 0; color: #FFFFFF; font-family: Georgia, 'Times New Roman', serif; font-size: 23px; font-weight: 600; letter-spacing: 0.4px; line-height: 1.35;">
                                    ${cleanBannerTitle}
                                </h1>
                                <div style="width: 44px; height: 1.5px; background-color: #F3D9A4; margin: 12px auto 10px; opacity: 0.75;"></div>
                                <p style="margin: 0; color: rgba(255,255,255,0.85); font-size: 13px; letter-spacing: 0.3px;">
                                    ${cleanBannerSub}
                                </p>
                            </td>
                        </tr>

                        <!-- Nội dung chính nền trắng tinh khiết -->
                        <tr>
                            <td style="padding: 32px 32px 26px; background-color: #FFFFFF;">
                                ${contentHtml}
                            </td>
                        </tr>

                        <!-- Chân trang thương hiệu Châu Anh -->
                        <tr>
                            <td style="background-color: #3B0811; padding: 26px 30px; text-align: center; color: rgba(255,255,255,0.78); font-size: 12px; line-height: 1.7;">
                                <div style="font-family: Georgia, 'Times New Roman', serif; font-weight: 700; color: #FFFFFF; font-size: 14px; letter-spacing: 3px; text-transform: uppercase; margin-bottom: 6px;">
                                    CHÂU ANH
                                </div>
                                <div style="color: rgba(255,255,255,0.8);">Tân Bình, Thành phố Hồ Chí Minh</div>
                                <div style="margin-top: 2px;">
                                    Hotline: <a href="tel:0354717445" style="color: #F3D9A4; font-weight: 700; text-decoration: none;">0354 717 445</a>
                                    &nbsp;•&nbsp;
                                    Email: <a href="mailto:${senderUser}" style="color: #FFFFFF; font-weight: 600; text-decoration: none;">${senderUser}</a>
                                </div>
                                <div style="margin-top: 12px; border-top: 1px solid rgba(243, 217, 164, 0.2); padding-top: 12px; color: rgba(255,255,255,0.55); font-size: 11px;">
                                    Website chính thức: <a href="${baseUrl}" style="color: #F3D9A4; text-decoration: none;">${baseUrl}</a><br>
                                    © ${new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric' }).format(new Date())} Châu Anh. All rights reserved.
                                </div>
                            </td>
                        </tr>

                    </table>
                </td>
            </tr>
        </table>
    </body>
    </html>
    `;
};

/**
 * 1. Gửi email xác thực mã OTP đăng ký tài khoản (chỉ hiển thị mã xác thực gọn gàng, rõ ràng)
 */
export const sendRegisterOtpEmail = async ({ email, ho_ten, otp }) => {
    try {
        const recipientEmail = email ? email.trim() : '';
        if (!recipientEmail || !recipientEmail.includes('@')) {
            return { success: false, message: 'Email không hợp lệ' };
        }

        if (!isMailerConfigured()) {
            console.warn(`[Mailer] Chưa cấu hình dịch vụ gửi email (BREVO_API_KEY / RESEND_API_KEY / GAS_MAIL_URL / SMTP).`);
            return { success: false, message: 'Chưa cấu hình tài khoản gửi email' };
        }

        const senderUser = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || process.env.MAIL_USER;
        const code = otp ? otp.toString().trim() : '';

        const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
        const htmlContent = renderEmailShell({
            title: 'Mã xác thực OTP — Châu Anh',
            preheader: `Mã xác thực OTP của bạn là ${code} (hiệu lực 5 phút)`,
            bannerTitle: 'Xác Thực Tài Khoản',
            bannerSub: 'Bảo mật đăng ký thành viên Châu Anh',
            baseUrl,
            contentHtml: `
                <div style="text-align: center;">
                    <p style="font-size: 15px; color: #262626; margin: 0 0 10px; line-height: 1.6;">
                        Xin chào <b style="color: #540C18;">${ho_ten || 'Quý khách'}</b>,
                    </p>
                    <p style="font-size: 14px; color: #525252; margin: 0 0 22px; line-height: 1.6;">
                        Cảm ơn bạn đã đăng ký tài khoản tại <b>Châu Anh</b>. Vui lòng nhập mã xác thực OTP bên dưới để hoàn tất:
                    </p>
                    <div style="display: inline-block; background-color: #FDF4F5; border: 1.5px dashed #6E1423; border-radius: 14px; padding: 16px 34px; margin: 6px 0 22px;">
                        <span style="font-family: 'Courier New', Courier, monospace; font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #540C18; display: inline-block;">
                            ${code}
                        </span>
                    </div>
                    <p style="font-size: 12.5px; color: #737373; margin: 0; line-height: 1.7;">
                        Mã có hiệu lực trong vòng <b style="color: #6E1423;">5 phút</b>.<br>
                        Vui lòng tuyệt đối không chia sẻ mã này cho bất kỳ ai.
                    </p>
                </div>
            `
        });

        const mailOptions = {
            from: `"Châu Anh" <${senderUser}>`,
            to: recipientEmail,
            subject: `[Châu Anh] Mã xác thực của bạn: ${code}`,
            text: `Mã xác thực OTP của bạn là: ${code}\n\nMã có hiệu lực trong vòng 5 phút. Vui lòng không chia sẻ mã này cho bất kỳ ai.`,
            html: htmlContent
        };

        return await sendMailWithQueue({
            mailOptions,
            taskName: 'Mã xác thực OTP Đăng Ký',
            priority: 'high'
        });
    } catch (error) {
        console.error('[Mailer] Lỗi khi gửi mã OTP đăng ký:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * 2. Gửi email chào mừng khi đăng ký tài khoản thành công kèm voucher
 */
export const sendWelcomeEmail = async (user) => {
    try {
        const recipientEmail = user.email ? user.email.trim() : '';
        if (!recipientEmail || !recipientEmail.includes('@')) {
            return { success: false, message: 'Email không hợp lệ' };
        }

        if (!isMailerConfigured()) {
            console.warn(`[Mailer] Chưa cấu hình dịch vụ gửi email.`);
            return { success: false, message: 'Chưa cấu hình email gửi' };
        }

        const senderUser = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || process.env.MAIL_USER;
        const baseUrl = getPublicBaseUrl();
        const userName = user.ho_ten || user.email || 'Quý khách';

        const contentHtml = `
            <p style="margin: 0 0 14px; font-size: 16px; color: #0f172a; font-weight: 700;">
                Xin chào ${userName},
            </p>
            <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
                Chúc mừng bạn đã tạo thành công tài khoản thành viên tại <b>Châu Anh</b>! Từ nay, bạn có thể dễ dàng theo dõi đơn hàng, lưu lại giỏ hàng và tham gia các chương trình ưu đãi độc quyền.
            </p>

            <div style="background: linear-gradient(135deg, #FDF4F5 0%, #FFFFFF 100%); border: 2px dashed #6E1423; border-radius: 16px; padding: 20px; text-align: center; margin: 24px 0;">
                <div style="font-size: 12px; font-weight: 800; color: #6E1423; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px;">
                    🎁 MÃ QUÀ TẶNG THÀNH VIÊN MỚI
                </div>
                <div style="font-size: 26px; font-weight: 900; color: #540C18; letter-spacing: 3px; font-family: monospace; padding: 6px 0;">
                    CHAUANH10
                </div>
                <div style="font-size: 13px; color: #6E1423; margin-top: 4px; font-weight: 600;">
                    Giảm ngay 10.000đ cho đơn hàng đầu tiên của bạn
                </div>
            </div>

            <div style="background-color: #f8fafc; border-radius: 14px; padding: 18px 20px; margin-bottom: 24px; border: 1px solid #e2e8f0;">
                <div style="font-size: 13px; font-weight: 800; color: #0f172a; margin-bottom: 10px;">
                    Quyền lợi đặc quyền dành riêng cho bạn:
                </div>
                <ul style="margin: 0; padding-left: 20px; font-size: 13px; color: #475569; line-height: 1.8;">
                    <li>Tích lũy lịch sử đơn hàng và theo dõi tiến trình giao hàng trực tuyến nhanh chóng.</li>
                    <li>Trải nghiệm <b>Trợ lý AI Châu Anh</b> tư vấn size số theo chiều cao, cân nặng và tìm thiết kế qua hình ảnh.</li>
                    <li>Ưu tiên nhận thông báo bộ sưu tập thời trang thiết kế mới nhất và ưu đãi dành riêng cho thành viên.</li>
                </ul>
            </div>

            <div style="text-align: center; margin: 28px 0 10px;">
                <a href="${baseUrl}/sanpham" style="display: inline-block; background-color: #540C18; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 800; padding: 14px 32px; border-radius: 12px; box-shadow: 0 4px 12px rgba(84, 12, 24, 0.25);">
                    ✨ Khám Phá Bộ Sưu Tập Ngay
                </a>
            </div>
        `;

        const htmlContent = renderEmailShell({
            title: `Chào mừng ${userName} gia nhập đại gia đình Châu Anh!`,
            preheader: `Chào mừng bạn đến với Châu Anh! Tặng bạn mã ưu đãi thành viên mới`,
            bannerTitle: 'CHÀO MỪNG THÀNH VIÊN MỚI',
            bannerSub: 'Thời Trang Thiết Kế Cao Cấp & Độc Bản',
            contentHtml,
            baseUrl
        });

        const mailOptions = {
            from: `"Châu Anh Fashion" <${senderUser}>`,
            to: recipientEmail,
            subject: `🎉 [Châu Anh] Chào mừng ${userName} gia nhập đại gia đình Châu Anh! Tặng mã giảm giá`,
            html: htmlContent
        };

        return await sendMailWithQueue({
            mailOptions,
            taskName: 'Email Chào Mừng Thành Viên',
            priority: 'normal'
        });
    } catch (error) {
        console.error('[Mailer] Lỗi khi gửi email chào mừng:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * 3. Gửi email chứa mã PIN xác thực 6 số (OTP) để đặt lại mật khẩu (chỉ hiển thị mã gọn gàng)
 */
export const sendPasswordResetEmail = async (email, pin, userName = 'Quý khách') => {
    try {
        const recipientEmail = email ? email.trim() : '';
        if (!recipientEmail || !recipientEmail.includes('@')) {
            return { success: false, message: 'Email không hợp lệ' };
        }

        if (!isMailerConfigured()) {
            console.warn(`[Mailer] Chưa cấu hình dịch vụ gửi email.`);
            return { success: false, message: 'Chưa cấu hình email gửi' };
        }

        const senderUser = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || process.env.MAIL_USER;
        const code = pin ? pin.toString().trim() : '';

        const htmlContent = `
        <!DOCTYPE html>
        <html lang="vi">
        <head>
            <meta charset="UTF-8">
            <title>Mã đặt lại mật khẩu</title>
        </head>
        <body style="margin: 0; padding: 25px 15px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;">
            <div style="max-width: 460px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 32px 24px; text-align: center; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);">
                <div style="font-size: 22px; font-weight: 900; color: #540C18; letter-spacing: 2px; margin-bottom: 20px;">
                    Châu Anh
                </div>

                <p style="font-size: 15px; color: #334155; margin: 0 0 16px; font-weight: 600;">
                    Mã xác thực đặt lại mật khẩu của bạn là:
                </p>

                <!-- MÃ PIN HIỂN THỊ RÕ RÀNG -->
                <div style="display: inline-block; background-color: #FDF4F5; border: 2px dashed #6E1423; border-radius: 12px; padding: 14px 28px; margin: 10px 0 20px;">
                    <span style="font-family: 'Courier New', Courier, monospace; font-size: 38px; font-weight: 900; letter-spacing: 8px; color: #540C18; display: inline-block;">
                        ${code}
                    </span>
                </div>

                <p style="font-size: 13px; color: #64748b; margin: 0; line-height: 1.6;">
                    Mã có hiệu lực trong vòng <b>15 phút</b>.<br>
                    Vui lòng không cung cấp mã này cho bất kỳ ai.
                </p>
            </div>
        </body>
        </html>
        `;

        const mailOptions = {
            from: `"Châu Anh" <${senderUser}>`,
            to: recipientEmail,
            subject: `[Châu Anh] Mã xác thực đặt lại mật khẩu của bạn: ${code}`,
            text: `Mã xác thực đặt lại mật khẩu của bạn là: ${code}\n\nMã có hiệu lực trong vòng 15 phút. Vui lòng không chia sẻ mã này cho bất kỳ ai.`,
            html: htmlContent
        };

        return await sendMailWithQueue({
            mailOptions,
            taskName: 'Mã PIN Đặt Lại Mật Khẩu',
            priority: 'high'
        });
    } catch (error) {
        console.error('[Mailer] Lỗi khi gửi mã PIN reset password:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * 4. Gửi email thông báo đổi mật khẩu thành công
 */
export const sendPasswordChangedSuccessEmail = async (user) => {
    try {
        const recipientEmail = (user && user.email) ? user.email.trim() : '';
        if (!recipientEmail || !recipientEmail.includes('@')) {
            return { success: false, message: 'Email không hợp lệ' };
        }

        if (!isMailerConfigured()) return { success: false, message: 'Chưa cấu hình mailer' };

        const senderUser = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || process.env.MAIL_USER;
        const baseUrl = getPublicBaseUrl();
        const userName = user.ho_ten || user.email || 'Quý khách';
        const changeTime = new Date().toLocaleString('vi-VN');

        const contentHtml = `
            <div style="text-align: center; margin-bottom: 20px;">
                <div style="display: inline-block; width: 56px; height: 56px; line-height: 56px; border-radius: 50%; background-color: #FDF4F5; color: #6E1423; font-size: 28px;">
                    ✓
                </div>
            </div>
            <p style="margin: 0 0 14px; font-size: 15px; color: #0f172a;">Xin chào <b>${userName}</b>,</p>
            <p style="margin: 0 0 18px; font-size: 13px; line-height: 1.6; color: #475569;">
                Mật khẩu tài khoản Châu Anh của bạn vừa được cập nhật thành công vào lúc <b>${changeTime}</b>.
            </p>
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 20px 0; font-size: 13px; color: #334155;">
                <div>Tài khoản email: <b>${recipientEmail}</b></div>
                <div style="margin-top: 6px;">Trạng thái: <span style="color: #6E1423; font-weight: 700;">Đã đổi mật khẩu mới</span></div>
            </div>
            <div style="background-color: #fef2f2; border: 1px solid #fee2e2; border-radius: 10px; padding: 12px 16px; margin-top: 20px; font-size: 12px; color: #991b1b;">
                ⚠️ <b>Cảnh báo bảo mật:</b> Nếu bạn KHÔNG thực hiện thao tác này, vui lòng truy cập website đặt lại mật khẩu ngay hoặc liên hệ Hotline: <b>0354 717 445</b> để khóa tài khoản khẩn cấp!
            </div>
            <div style="text-align: center; margin-top: 25px;">
                <a href="${baseUrl}/login" style="display: inline-block; background-color: #540C18; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 700; padding: 12px 28px; border-radius: 10px;">
                    Đăng Nhập Ngay
                </a>
            </div>
        `;

        const htmlContent = renderEmailShell({
            title: `Thông Báo Đổi Mật Khẩu Thành Công — Châu Anh`,
            preheader: `Mật khẩu tài khoản Châu Anh của bạn đã được thay đổi thành công`,
            bannerTitle: 'BẢO MẬT TÀI KHOẢN',
            bannerSub: 'Thông Báo Cập Nhật Mật Khẩu',
            contentHtml,
            baseUrl
        });

        const mailOptions = {
            from: `"Châu Anh Security" <${senderUser}>`,
            to: recipientEmail,
            subject: `🛡️ [Châu Anh] Thông báo: Mật khẩu tài khoản của bạn đã được thay đổi`,
            html: htmlContent
        };

        return await sendMailWithQueue({
            mailOptions,
            taskName: 'Thông Báo Đổi Mật Khẩu Thành Công',
            priority: 'normal'
        });
    } catch (error) {
        console.error('[Mailer] Lỗi khi gửi thông báo đổi mật khẩu:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * 5. Gửi email hóa đơn xác nhận đặt hàng thành công đến khách hàng
 */
export const sendOrderConfirmationEmail = async (order) => {
    try {
        const recipientEmail = order ? order.email : null;
        if (!recipientEmail || !recipientEmail.includes('@')) {
            console.log(`[Mailer] Bỏ qua gửi mail vì không có email hợp lệ cho đơn ${order ? order.ma_donhang : 'N/A'}`);
            return { success: false, message: 'Email người nhận không hợp lệ' };
        }

        if (!isMailerConfigured()) {
            console.warn(`[Mailer] Chưa cấu hình dịch vụ gửi email.`);
            return { success: false, message: 'Chưa cấu hình tài khoản email gửi' };
        }

        const senderUser = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || process.env.MAIL_USER;
        const baseUrl = getPublicBaseUrl();
        const formattedDate = new Date(order.created_at || Date.now()).toLocaleString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });

        // Nhãn hiển thị phương thức thanh toán
        let paymentLabel = 'Thanh toán khi nhận hàng (COD)';
        if (order.phuong_thuc_tt === 'bank_transfer' || order.phuong_thuc_tt === 'vietqr' || order.phuong_thuc_tt === 'payos') {
            paymentLabel = 'Chuyển khoản Ngân hàng / VietQR';
        }

        // Tối ưu tốc độ gửi mail: trên domain HTTPS công khai (Render) dùng link ảnh trực tiếp,
        // tránh đính kèm file ảnh dung lượng lớn gây chậm SMTP! Chỉ đính kèm CID khi chạy localhost với ảnh nhỏ.
        const isPublicHttps = baseUrl.startsWith('https://') && !baseUrl.includes('localhost') && !baseUrl.includes('127.0.0.1');
        const emailAttachments = [];

        const productRowsHtml = (order.san_pham || []).map((item, idx) => {
            let imgUrl = '';
            const rawImg = (item.hinh_anh || 'chauanh_p1_1.jpg').toString().trim();

            if (rawImg.startsWith('http://') || rawImg.startsWith('https://')) {
                imgUrl = rawImg;
            } else {
                const fileName = rawImg.replace(/^(\/content\/|\/)/, '');
                const localFilePath = path.join(process.cwd(), 'content', fileName);

                if (isPublicHttps && fs.existsSync(localFilePath)) {
                    imgUrl = `${baseUrl}/content/${encodeURIComponent(fileName)}`;
                } else if (!isPublicHttps && fs.existsSync(localFilePath) && fs.statSync(localFilePath).size <= 150 * 1024) {
                    const cidName = `prod_thumb_${idx}_${Date.now()}@chauanh.vn`;
                    emailAttachments.push({
                        filename: fileName,
                        path: localFilePath,
                        cid: cidName
                    });
                    imgUrl = `cid:${cidName}`;
                } else if (ONLINE_PRODUCT_FALLBACKS[fileName]) {
                    imgUrl = ONLINE_PRODUCT_FALLBACKS[fileName];
                } else {
                    imgUrl = ONLINE_PRODUCT_FALLBACKS.default;
                }
            }

            const variantText = [item.mau_sac ? `Màu: ${item.mau_sac}` : '', item.kich_thuoc ? `Size: ${item.kich_thuoc}` : ''].filter(Boolean).join(' | ');

            return `
            <tr>
                <td style="padding: 16px 12px; border-bottom: 1px solid #e5e7eb; vertical-align: middle;">
                    <table cellpadding="0" cellspacing="0" border="0" style="width: 100%;">
                        <tr>
                            <td style="width: 64px; vertical-align: top; padding-right: 12px;">
                                <img src="${imgUrl}" alt="${item.ten_sanpham}" style="width: 64px; height: 64px; object-fit: cover; border-radius: 8px; border: 1px solid #e2e8f0; display: block;" />
                            </td>
                            <td style="vertical-align: middle;">
                                <div style="font-weight: 700; color: #0f172a; font-size: 14px; line-height: 1.3;">${item.ten_sanpham}</div>
                                ${variantText ? `<div style="color: #64748b; font-size: 12px; margin-top: 4px;">${variantText}</div>` : ''}
                                <div style="color: #94a3b8; font-size: 12px; margin-top: 2px;">SL: <b style="color: #0f172a;">${item.so_luong}</b> × ${formatVND(item.don_gia)}</div>
                            </td>
                        </tr>
                    </table>
                </td>
                <td style="padding: 16px 12px; border-bottom: 1px solid #e5e7eb; text-align: right; vertical-align: middle; font-weight: 700; color: #0f172a; font-size: 14px; white-space: nowrap;">
                    ${formatVND(item.thanh_tien || (item.don_gia * item.so_luong))}
                </td>
            </tr>
            `;
        }).join('');

        const contentHtml = `
            <!-- Huy hiệu trạng thái đơn hàng -->
            <div style="background-color: #FDF4F5; border: 1px dashed #6E1423; border-radius: 12px; padding: 16px 20px; text-align: center; margin-bottom: 24px;">
                <div style="color: #6E1423; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">🎉 ĐẶT HÀNG THÀNH CÔNG</div>
                <div style="color: #0f172a; font-size: 20px; font-weight: 800; margin: 4px 0;">Mã Đơn: #${order.ma_donhang}</div>
                <div style="color: #64748b; font-size: 12px;">Thời gian: ${formattedDate}</div>
            </div>

            <!-- Thông tin khách hàng & Địa chỉ nhận hàng -->
            <table cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0; padding: 18px 20px; margin-bottom: 24px;">
                <tr>
                    <td>
                        <h3 style="margin: 0 0 12px; color: #0f172a; font-size: 15px; font-weight: 700; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px;">
                            📍 Thông Tin Giao Hàng & Nhận Hàng
                        </h3>
                        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="font-size: 13px; line-height: 1.6; color: #334155;">
                            <tr>
                                <td style="width: 130px; color: #64748b; padding-bottom: 4px;">Người nhận:</td>
                                <td style="font-weight: 700; color: #0f172a; padding-bottom: 4px;">${order.nguoi_nhan}</td>
                            </tr>
                            <tr>
                                <td style="color: #64748b; padding-bottom: 4px;">Số điện thoại:</td>
                                <td style="font-weight: 700; color: #0f172a; padding-bottom: 4px;">${order.dien_thoai}</td>
                            </tr>
                            <tr>
                                <td style="color: #64748b; padding-bottom: 4px; vertical-align: top;">Địa chỉ nhận:</td>
                                <td style="font-weight: 600; color: #0f172a; padding-bottom: 4px;">${order.dia_chi}</td>
                            </tr>
                            <tr>
                                <td style="color: #64748b; padding-bottom: 4px;">Thanh toán:</td>
                                <td style="font-weight: 700; color: #6E1423; padding-bottom: 4px;">${paymentLabel}</td>
                            </tr>
                            ${order.ghi_chu ? `
                            <tr>
                                <td style="color: #64748b; padding-bottom: 4px;">Ghi chú:</td>
                                <td style="font-style: italic; color: #475569; padding-bottom: 4px;">"${order.ghi_chu}"</td>
                            </tr>
                            ` : ''}
                        </table>
                    </td>
                </tr>
            </table>

            <!-- Bảng danh sách sản phẩm trong đơn -->
            <h3 style="margin: 0 0 12px; color: #0f172a; font-size: 15px; font-weight: 700;">
                ✨ Danh Sách Sản Phẩm (${(order.san_pham || []).length})
            </h3>
            <table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse: collapse; margin-bottom: 20px;">
                <thead>
                    <tr style="background-color: #f1f5f9; color: #475569; font-size: 12px; text-transform: uppercase; font-weight: 700;">
                        <th align="left" style="padding: 10px 12px; border-radius: 8px 0 0 8px;">Sản phẩm</th>
                        <th align="right" style="padding: 10px 12px; border-radius: 0 8px 8px 0;">Thành tiền</th>
                    </tr>
                </thead>
                <tbody>
                    ${productRowsHtml}
                </tbody>
            </table>

            <!-- Bảng tổng kết chi phí thanh toán -->
            <table cellpadding="0" cellspacing="0" border="0" width="100%" style="font-size: 13px; line-height: 1.8; color: #475569; margin-bottom: 24px;">
                <tr>
                    <td style="padding: 4px 0;">Tổng tiền hàng:</td>
                    <td align="right" style="font-weight: 600; color: #0f172a;">${formatVND(order.tong_tien_hang)}</td>
                </tr>
                ${order.giam_gia > 0 ? `
                <tr>
                    <td style="padding: 4px 0; color: #dc2626;">Giảm giá voucher (${order.ma_giam_gia || 'Khuyến mãi'}):</td>
                    <td align="right" style="font-weight: 700; color: #dc2626;">-${formatVND(order.giam_gia)}</td>
                </tr>
                ` : ''}
                <tr>
                    <td style="padding: 4px 0;">Phí vận chuyển:</td>
                    <td align="right" style="font-weight: 600; color: #0f172a;">
                        ${order.phi_van_chuyen === 0 ? '<span style="color: #6E1423; font-weight: 700;">Miễn phí (Freeship)</span>' : formatVND(order.phi_van_chuyen)}
                    </td>
                </tr>
                <tr style="border-top: 2px solid #e2e8f0;">
                    <td style="padding: 12px 0 4px; font-size: 16px; font-weight: 800; color: #0f172a;">TỔNG THANH TOÁN:</td>
                    <td align="right" style="padding: 12px 0 4px; font-size: 20px; font-weight: 900; color: #6E1423;">
                        ${formatVND(order.tong_thanh_toan)}
                    </td>
                </tr>
            </table>

            <!-- Nút liên kết tra cứu đơn hàng -->
            <div style="text-align: center; margin: 10px 0 15px;">
                <a href="${baseUrl}/my-orders" target="_blank" style="display: inline-block; background: linear-gradient(135deg, #6E1423 0%, #6E1423 100%); color: #ffffff; font-size: 14px; font-weight: 700; text-decoration: none; padding: 14px 32px; border-radius: 9999px; box-shadow: 0 4px 14px rgba(5, 150, 105, 0.4); text-transform: uppercase; letter-spacing: 0.5px;">
                    🔍 Tra Cứu & Theo Dõi Đơn Hàng
                </a>
            </div>
        `;

        const htmlContent = renderEmailShell({
            title: `Xác Nhận Đơn Hàng #${order.ma_donhang} — Châu Anh`,
            preheader: `Cảm ơn bạn đã đặt đơn hàng #${order.ma_donhang} tại Châu Anh Studio`,
            bannerTitle: 'Châu Anh STUDIO',
            bannerSub: 'Cảm ơn bạn đã tin chọn thời trang thiết kế',
            contentHtml,
            baseUrl
        });

        const mailOptions = {
            from: `"Châu Anh" <${senderUser}>`,
            to: recipientEmail,
            subject: `✨ [Châu Anh] Xác nhận đơn hàng thành công #${order.ma_donhang} - Cảm ơn quý khách!`,
            html: htmlContent,
            attachments: emailAttachments
        };

        return await sendMailWithQueue({
            mailOptions,
            taskName: `Xác Nhận Đơn Hàng #${order.ma_donhang}`,
            priority: 'normal'
        });
    } catch (error) {
        console.error(`[Mailer] Lỗi khi gửi mail đơn hàng #${order ? order.ma_donhang : 'N/A'}:`, error.message);
        return { success: false, error: error.message };
    }
};

/**
 * 6. Gửi email cập nhật trạng thái đơn hàng (Đang xử lý, Đang giao hàng, Hoàn thành,...)
 */
export const sendOrderStatusUpdateEmail = async ({ order, newStatus, trackingNumber, carrier, note }) => {
    try {
        const recipientEmail = order ? order.email : null;
        if (!recipientEmail || !recipientEmail.includes('@')) {
            return { success: false, message: 'Email người nhận không hợp lệ' };
        }

        if (!isMailerConfigured()) return { success: false, message: 'Chưa cấu hình mailer' };

        const senderUser = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || process.env.MAIL_USER;
        const baseUrl = getPublicBaseUrl();

        // Ánh xạ thông tin nhãn và màu sắc trạng thái
        const statusMap = {
            'cho_xu_ly': { label: 'Chờ Xử Lý', color: '#d97706', bg: '#fef3c7', icon: '⏳', desc: 'Đơn hàng của bạn đang được nhân viên chuẩn bị và đóng gói cẩn thận.' },
            'dang_xu_ly': { label: 'Đang Xử Lý & Đóng Gói', color: '#2563eb', bg: '#dbeafe', icon: '📦', desc: 'Sản phẩm đã được chọn lọc và đang được đóng hộp cao cấp.' },
            'dang_giao': { label: 'Đang Giao Hàng', color: '#0284c7', bg: '#e0f2fe', icon: '🚚', desc: 'Kiện hàng đã được giao cho đơn vị vận chuyển và đang trên đường tới bạn.' },
            'hoan_thanh': { label: 'Giao Hàng Thành Công', color: '#6E1423', bg: '#FDF4F5', icon: '🎉', desc: 'Đơn hàng đã được giao thành công. Chúc bạn có trải nghiệm tuyệt vời cùng Châu Anh!' },
            'da_giao': { label: 'Giao Hàng Thành Công', color: '#6E1423', bg: '#FDF4F5', icon: '✅', desc: 'Đơn hàng đã được giao thành công.' },
            'da_huy': { label: 'Đơn Hàng Đã Hủy', color: '#dc2626', bg: '#fee2e2', icon: '❌', desc: 'Đơn hàng đã được hủy trên hệ thống.' }
        };

        const currentStatus = statusMap[newStatus] || { label: newStatus, color: '#6E1423', bg: '#FDF4F5', icon: '📦', desc: 'Đơn hàng của bạn đã được cập nhật trạng thái mới.' };
        const tracking = trackingNumber || order.ma_van_don || '';
        const shippingCarrier = carrier || order.don_vi_vc || 'Đơn vị chuyển phát tiêu chuẩn';

        const contentHtml = `
            <div style="background-color: ${currentStatus.bg}; border: 1px solid ${currentStatus.color}; border-radius: 14px; padding: 20px; text-align: center; margin-bottom: 24px;">
                <div style="font-size: 32px; margin-bottom: 6px;">${currentStatus.icon}</div>
                <div style="font-size: 13px; font-weight: 800; color: ${currentStatus.color}; text-transform: uppercase; letter-spacing: 1px;">
                    CẬP NHẬT TRẠNG THÁI ĐƠN HÀNG
                </div>
                <div style="font-size: 22px; font-weight: 900; color: #0f172a; margin: 6px 0;">
                    ${currentStatus.label}
                </div>
                <div style="font-size: 13px; color: #475569; margin-top: 6px;">
                    ${currentStatus.desc}
                </div>
            </div>

            <!-- Bảng thông tin chi tiết đơn hàng -->
            <table cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0; padding: 18px 20px; margin-bottom: 24px; font-size: 13px; line-height: 1.7; color: #334155;">
                <tr>
                    <td style="width: 140px; color: #64748b;">Mã đơn hàng:</td>
                    <td style="font-weight: 800; color: #0f172a;">#${order.ma_donhang}</td>
                </tr>
                <tr>
                    <td style="color: #64748b;">Người nhận:</td>
                    <td style="font-weight: 700; color: #0f172a;">${order.nguoi_nhan} - ${order.dien_thoai}</td>
                </tr>
                <tr>
                    <td style="color: #64748b;">Địa chỉ giao:</td>
                    <td style="font-weight: 600; color: #0f172a;">${order.dia_chi}</td>
                </tr>
                ${tracking ? `
                <tr>
                    <td style="color: #64748b;">Mã vận đơn:</td>
                    <td style="font-family: monospace; font-size: 14px; font-weight: 800; color: #0284c7;">${tracking} (${shippingCarrier})</td>
                </tr>
                ` : ''}
                <tr>
                    <td style="color: #64748b;">Tổng thanh toán:</td>
                    <td style="font-weight: 800; color: #6E1423;">${formatVND(order.tong_thanh_toan)}</td>
                </tr>
                ${note ? `
                <tr>
                    <td style="color: #64748b; vertical-align: top;">Ghi chú cập nhật:</td>
                    <td style="font-style: italic; color: #475569;">"${note}"</td>
                </tr>
                ` : ''}
            </table>

            <div style="text-align: center; margin: 20px 0 10px;">
                <a href="${baseUrl}/my-orders" style="display: inline-block; background-color: #540C18; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 800; padding: 13px 30px; border-radius: 9999px; box-shadow: 0 4px 12px rgba(6, 78, 59, 0.25);">
                    🔍 Xem Chi Tiết Hành Trình Đơn Hàng
                </a>
            </div>
        `;

        const htmlContent = renderEmailShell({
            title: `Cập Nhật Đơn Hàng #${order.ma_donhang}: ${currentStatus.label}`,
            preheader: `Đơn hàng #${order.ma_donhang} của bạn đã chuyển sang trạng thái: ${currentStatus.label}`,
            bannerTitle: 'THEO DÕI ĐƠN HÀNG',
            bannerSub: `Cập nhật trạng thái mới nhất cho đơn #${order.ma_donhang}`,
            contentHtml,
            baseUrl
        });

        const mailOptions = {
            from: `"Châu Anh Logistics" <${senderUser}>`,
            to: recipientEmail,
            subject: `📦 [Châu Anh] Đơn hàng #${order.ma_donhang} đã chuyển sang: ${currentStatus.label}`,
            html: htmlContent
        };

        return await sendMailWithQueue({
            mailOptions,
            taskName: `Cập Nhật Đơn Hàng #${order.ma_donhang}`,
            priority: 'normal'
        });
    } catch (error) {
        console.error('[Mailer] Lỗi khi gửi cập nhật trạng thái đơn:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * 7. Gửi email thông báo hủy đơn hàng
 */
export const sendOrderCancelledEmail = async ({ order, reason = 'Theo yêu cầu của khách hàng hoặc hết hàng', cancelledBy = 'Hệ thống' }) => {
    try {
        const recipientEmail = order ? order.email : null;
        if (!recipientEmail || !recipientEmail.includes('@')) {
            return { success: false, message: 'Email không hợp lệ' };
        }

        if (!isMailerConfigured()) return { success: false, message: 'Chưa cấu hình mailer' };

        const senderUser = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || process.env.MAIL_USER;
        const baseUrl = getPublicBaseUrl();

        const contentHtml = `
            <div style="background-color: #fef2f2; border: 1px dashed #ef4444; border-radius: 14px; padding: 20px; text-align: center; margin-bottom: 24px;">
                <div style="font-size: 13px; font-weight: 800; color: #dc2626; text-transform: uppercase; letter-spacing: 1px;">
                    THÔNG BÁO HỦY ĐƠN HÀNG
                </div>
                <div style="font-size: 20px; font-weight: 900; color: #0f172a; margin: 6px 0;">
                    Đơn hàng #${order.ma_donhang} đã được hủy
                </div>
                <div style="font-size: 12px; color: #64748b;">
                    Người thực hiện: <b>${cancelledBy}</b>
                </div>
            </div>

            <div style="background-color: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0; padding: 18px 20px; margin-bottom: 24px; font-size: 13px; line-height: 1.7; color: #334155;">
                <div><b>Lý do hủy đơn:</b> <span style="color: #b91c1c;">${reason}</span></div>
                <div style="margin-top: 8px;"><b>Tổng giá trị đơn:</b> ${formatVND(order.tong_thanh_toan)}</div>
                <div style="margin-top: 8px; font-size: 12px; color: #64748b;">
                    Nếu bạn đã thanh toán trực tuyến qua PayOS hoặc chuyển khoản ngân hàng, bộ phận kế toán Châu Anh sẽ liên hệ xác minh và tiến hành hoàn tiền cho bạn trong vòng 24 - 48 giờ làm việc.
                </div>
            </div>

            <p style="font-size: 13px; color: #475569; line-height: 1.6;">
                Rất tiếc vì sự bất tiện này. Bạn luôn có thể ghé thăm lại cửa hàng trực tuyến Châu Anh để khám phá những thiết kế thời trang mới nhất!
            </p>

            <div style="text-align: center; margin: 25px 0 10px;">
                <a href="${baseUrl}/sanpham" style="display: inline-block; background-color: #540C18; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 800; padding: 13px 30px; border-radius: 9999px;">
                    🛒 Xem Thêm Sản Phẩm Khác
                </a>
            </div>
        `;

        const htmlContent = renderEmailShell({
            title: `Thông Báo Hủy Đơn Hàng #${order.ma_donhang}`,
            preheader: `Đơn hàng #${order.ma_donhang} của bạn đã được hủy trên hệ thống Châu Anh`,
            bannerTitle: 'THÔNG BÁO HỦY ĐƠN HÀNG',
            bannerSub: `Chi tiết hủy đơn #${order.ma_donhang}`,
            contentHtml,
            baseUrl
        });

        const mailOptions = {
            from: `"Châu Anh Support" <${senderUser}>`,
            to: recipientEmail,
            subject: `❌ [Châu Anh] Thông báo hủy đơn hàng #${order.ma_donhang}`,
            html: htmlContent
        };

        return await sendMailWithQueue({
            mailOptions,
            taskName: `Hủy Đơn Hàng #${order.ma_donhang}`,
            priority: 'normal'
        });
    } catch (error) {
        console.error('[Mailer] Lỗi gửi thông báo hủy đơn:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * 8. Gửi email cảm ơn tự động khi khách hàng gửi góp ý / liên hệ
 */
export const sendFeedbackThankYouEmail = async ({ feedback }) => {
    try {
        const recipientEmail = feedback ? (feedback.email || '').trim() : '';
        if (!recipientEmail || !recipientEmail.includes('@')) {
            return { success: false, message: 'Email không hợp lệ' };
        }

        if (!isMailerConfigured()) return { success: false, message: 'Chưa cấu hình mailer' };

        const senderUser = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || process.env.MAIL_USER;
        const baseUrl = getPublicBaseUrl();
        const userName = feedback.ho_ten || 'Quý khách';

        const contentHtml = `
            <p style="margin: 0 0 14px; font-size: 15px; color: #0f172a;">Xin chào <b>${userName}</b>,</p>
            <p style="margin: 0 0 16px; font-size: 13px; line-height: 1.6; color: #475569;">
                Châu Anh Studio đã nhận được ý kiến đóng góp của bạn. Chúng tôi chân thành cảm ơn bạn đã dành thời gian chia sẻ trải nghiệm để giúp Châu Anh hoàn thiện chất lượng dịch vụ mỗi ngày!
            </p>

            <div style="background-color: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0; padding: 18px 20px; margin: 20px 0;">
                <div style="font-size: 12px; font-weight: 700; color: #64748b; text-transform: uppercase;">Nội dung bạn đã gửi:</div>
                <div style="font-size: 13px; color: #1e293b; font-style: italic; margin-top: 6px; line-height: 1.6;">
                    "${feedback.noi_dung}"
                </div>
                <div style="margin-top: 10px; font-size: 12px; color: #d97706; font-weight: 700;">
                    Đánh giá: ${'★'.repeat(Number(feedback.so_sao) || 5)} (${feedback.so_sao || 5}/5 sao)
                </div>
            </div>

            <p style="font-size: 13px; color: #475569; line-height: 1.6;">
                Bộ phận chăm sóc khách hàng của Châu Anh sẽ đọc kỹ và phản hồi sớm nhất nếu bạn cần giải đáp thắc mắc hoặc hỗ trợ xử lý đơn hàng.
            </p>
        `;

        const htmlContent = renderEmailShell({
            title: `Châu Anh Cảm Ơn Đóng Góp Ý Kiến Của Bạn`,
            preheader: `Cảm ơn bạn đã gửi phản hồi tới Châu Anh`,
            bannerTitle: 'TIẾP NHẬN PHẢN HỒI',
            bannerSub: 'Chân thành cảm ơn ý kiến đóng góp của bạn',
            contentHtml,
            baseUrl
        });

        const mailOptions = {
            from: `"Châu Anh Care" <${senderUser}>`,
            to: recipientEmail,
            subject: `💌 [Châu Anh] Cảm ơn bạn đã gửi ý kiến đóng góp cho chúng tôi!`,
            html: htmlContent
        };

        return await sendMailWithQueue({
            mailOptions,
            taskName: 'Cảm Ơn Đóng Góp Ý Kiến',
            priority: 'normal'
        });
    } catch (error) {
        console.error('[Mailer] Lỗi gửi cảm ơn feedback:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * 9. Gửi email phản hồi trực tiếp từ Quản trị viên tới ý kiến khách hàng
 */
export const sendFeedbackReplyEmail = async ({ feedback, replyContent, adminName = 'Châu Anh Customer Care' }) => {
    try {
        const recipientEmail = feedback ? (feedback.email || '').trim() : '';
        if (!recipientEmail || !recipientEmail.includes('@')) {
            return { success: false, message: 'Khách hàng không để lại email hợp lệ để phản hồi' };
        }

        if (!isMailerConfigured()) return { success: false, message: 'Chưa cấu hình mailer' };

        const senderUser = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || process.env.MAIL_USER;
        const baseUrl = getPublicBaseUrl();
        const userName = feedback.ho_ten || 'Quý khách';

        const contentHtml = `
            <p style="margin: 0 0 14px; font-size: 15px; color: #0f172a;">Xin chào <b>${userName}</b>,</p>
            <p style="margin: 0 0 16px; font-size: 13px; line-height: 1.6; color: #475569;">
                Liên quan đến ý kiến đóng góp của bạn gửi cho Châu Anh vào ngày <b>${new Date(feedback.created_at || Date.now()).toLocaleDateString('vi-VN')}</b>, đại diện bộ phận Quản trị & CSKH Châu Anh xin phép phản hồi như sau:
            </p>

            <!-- Hộp nội dung phản hồi từ ban quản trị -->
            <div style="background: linear-gradient(135deg, #FDF4F5 0%, #f0fdf4 100%); border-left: 4px solid #6E1423; border-radius: 12px; padding: 20px; margin: 20px 0;">
                <div style="font-size: 12px; font-weight: 800; color: #6E1423; text-transform: uppercase; margin-bottom: 8px;">
                    💬 PHẢN HỒI TỪ BAN QUẢN TRỊ Châu Anh:
                </div>
                <div style="font-size: 14px; color: #0f172a; line-height: 1.7; white-space: pre-line;">
${replyContent}
                </div>
                <div style="margin-top: 14px; font-size: 12px; color: #64748b; font-weight: 600;">
                    — Phụ trách: <b>${adminName}</b>
                </div>
            </div>

            <!-- Trích dẫn ý kiến ban đầu của khách hàng -->
            <div style="background-color: #f8fafc; border-radius: 10px; border: 1px solid #e2e8f0; padding: 14px 16px; margin: 18px 0; font-size: 12px; color: #64748b;">
                <b>Ý kiến ban đầu của bạn:</b> <i>"${feedback.noi_dung}"</i>
            </div>

            <p style="font-size: 13px; color: #475569; line-height: 1.6;">
                Nếu có thêm bất kỳ câu hỏi hoặc cần hỗ trợ thêm, bạn có thể trả lời trực tiếp email này hoặc gọi đến số hotline: <b style="color: #6E1423;">0354 717 445</b>.
            </p>
        `;

        const htmlContent = renderEmailShell({
            title: `Phản Hồi Từ Châu Anh Tới ${userName}`,
            preheader: `Châu Anh xin gửi phản hồi về ý kiến đóng góp của bạn`,
            bannerTitle: 'PHẢN HỒI Ý KIẾN KHÁCH HÀNG',
            bannerSub: 'Chăm sóc & Lắng nghe khách hàng',
            contentHtml,
            baseUrl
        });

        const mailOptions = {
            from: `"Châu Anh Customer Care" <${senderUser}>`,
            to: recipientEmail,
            subject: `💬 [Châu Anh] Phản hồi ý kiến đóng góp của bạn từ Ban Quản Trị`,
            html: htmlContent
        };

        return await sendMailWithQueue({
            mailOptions,
            taskName: 'Phản Hồi Ý Kiến Khách Hàng',
            priority: 'normal'
        });
    } catch (error) {
        console.error('[Mailer] Lỗi khi gửi phản hồi góp ý:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * 10. Gửi email kiểm tra hệ thống (Test Email Tool trong Admin Portal)
 */
export const sendSystemTestEmail = async (targetEmail) => {
    try {
        const recipientEmail = (targetEmail || process.env.SMTP_USER || '').trim();
        if (!recipientEmail || !recipientEmail.includes('@')) {
            return { success: false, message: 'Vui lòng cung cấp địa chỉ email hợp lệ để nhận mail thử nghiệm' };
        }

        if (!isMailerConfigured()) {
            return { success: false, message: 'Chưa cấu hình dịch vụ gửi email (BREVO_API_KEY / RESEND_API_KEY / GAS_MAIL_URL / SMTP)' };
        }

        const senderUser = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || process.env.MAIL_USER;
        const baseUrl = getPublicBaseUrl();
        const currentTime = new Date().toLocaleString('vi-VN');

        const contentHtml = `
            <div style="background-color: #FDF4F5; border: 2px solid #6E1423; border-radius: 16px; padding: 24px; text-align: center; margin-bottom: 24px;">
                <div style="font-size: 36px; margin-bottom: 8px;">🚀</div>
                <div style="font-size: 13px; font-weight: 800; color: #6E1423; text-transform: uppercase; letter-spacing: 1.5px;">
                    KIỂM TRA HỆ THỐNG EMAIL THÀNH CÔNG
                </div>
                <div style="font-size: 22px; font-weight: 900; color: #0f172a; margin: 8px 0;">
                    Kết Nối SMTP Hoạt Động Hoàn Hảo!
                </div>
                <div style="font-size: 13px; color: #475569; max-width: 440px; margin: 0 auto;">
                    Hệ thống gửi email tự động của <b>Châu Anh</b> đã được kiểm tra và hoạt động chuẩn xác 100%.
                </div>
            </div>

            <!-- Bảng thông tin chẩn đoán hệ thống -->
            <table cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0; padding: 18px 20px; margin-bottom: 24px; font-size: 13px; line-height: 1.8; color: #334155;">
                <tr>
                    <td style="width: 160px; color: #64748b;">Thời gian gửi test:</td>
                    <td style="font-weight: 700; color: #0f172a;">${currentTime}</td>
                </tr>
                <tr>
                    <td style="color: #64748b;">Tài khoản gửi (Sender):</td>
                    <td style="font-weight: 700; color: #6E1423; font-family: monospace;">${senderUser}</td>
                </tr>
                <tr>
                    <td style="color: #64748b;">Máy chủ SMTP Host:</td>
                    <td style="font-family: monospace; color: #0f172a;">${process.env.SMTP_HOST || 'smtp.gmail.com'} (Port: ${process.env.SMTP_PORT || 587})</td>
                </tr>
                <tr>
                    <td style="color: #64748b;">Trạng thái Template:</td>
                    <td style="font-weight: 700; color: #6E1423;">HTML Responsive Brand ${new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric' }).format(new Date())} Ready ✓</td>
                </tr>
                <tr>
                    <td style="color: #64748b;">Địa chỉ web gốc:</td>
                    <td><a href="${baseUrl}" style="color: #0284c7; text-decoration: none;">${baseUrl}</a></td>
                </tr>
            </table>

            <div style="font-size: 13px; color: #475569; line-height: 1.6;">
                Hệ thống sẵn sàng gửi tự động cho tất cả các kịch bản:
                <ul style="margin: 8px 0 0; padding-left: 20px;">
                    <li>Mã OTP đăng ký tài khoản & Đặt lại mật khẩu</li>
                    <li>Chào mừng thành viên mới & Tặng mã giảm giá</li>
                    <li>Hóa đơn xác nhận đặt hàng thành công</li>
                    <li>Cập nhật tiến trình đơn hàng & Vận chuyển</li>
                    <li>Phản hồi ý kiến và góp ý khách hàng</li>
                </ul>
            </div>
        `;

        const htmlContent = renderEmailShell({
            title: `[Châu Anh TEST] Kiểm Tra Kết Nối Email Hệ Thống Hoàn Hảo`,
            preheader: `Email thử nghiệm hệ thống Châu Anh gửi thành công lúc ${currentTime}`,
            bannerTitle: 'KIỂM TRA HỆ THỐNG GỬI MAIL',
            bannerSub: 'Châu Anh Mailer Diagnostic Tool',
            contentHtml,
            baseUrl
        });

        const mailOptions = {
            from: `"Châu Anh System Test" <${senderUser}>`,
            to: recipientEmail,
            subject: `✨ [Châu Anh TEST] Kiểm tra hệ thống email hoàn chỉnh — ${currentTime}`,
            html: htmlContent
        };

        return await sendMailWithQueue({
            mailOptions,
            taskName: 'Kiểm Tra Hệ Thống Email',
            priority: 'high'
        });
    } catch (error) {
        console.error('[Mailer] Lỗi khi gửi test email:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * 11. Gửi mã OTP Xác Thực 2 Lớp (2FA) khi đăng nhập Cổng Quản Trị Admin
 */
export const sendAdmin2FAOtpEmail = async ({ to, adminEmail, otp, ip = 'Không rõ' }) => {
    try {
        if (!to || !otp) return { success: false, message: 'Thiếu email hoặc mã OTP.' };
        const baseUrl = getPublicBaseUrl();
        const senderUser = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || process.env.MAIL_USER || 'security@chauanh.vn';
        const nowStr = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

        const contentHtml = `
            <p style="font-size: 14px; color: #334155; line-height: 1.7; margin: 0 0 18px;">
                Hệ thống vừa ghi nhận yêu cầu đăng nhập vào <strong>Cổng Quản Trị Châu Anh</strong> cho tài khoản
                <strong style="color: #6E1423;">${adminEmail}</strong>.
            </p>
            <div style="text-align: center; padding: 24px 16px; background: #FDF4F5; border: 1px dashed #6E1423; border-radius: 14px; margin: 20px 0;">
                <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 2px; color: #6E1423; font-weight: 700; margin-bottom: 8px;">MÃ XÁC THỰC 2 LỚP (2FA)</div>
                <div style="font-size: 34px; font-weight: 800; letter-spacing: 10px; color: #540C18; font-family: monospace;">${otp}</div>
                <div style="font-size: 12px; color: #64748b; margin-top: 10px;">Mã có hiệu lực trong <strong>5 phút</strong>. Tuyệt đối không chia sẻ cho bất kỳ ai.</div>
            </div>
            <table cellpadding="0" cellspacing="0" border="0" width="100%" style="background: #f8fafc; border-radius: 10px; border: 1px solid #e2e8f0; padding: 14px 16px; font-size: 12px; color: #475569; line-height: 1.8;">
                <tr><td style="width: 120px; color: #64748b;">Thời gian:</td><td style="font-weight: 600;">${nowStr}</td></tr>
                <tr><td style="color: #64748b;">Địa chỉ IP:</td><td style="font-family: monospace; font-weight: 600;">${ip}</td></tr>
            </table>
            <p style="font-size: 12px; color: #dc2626; margin-top: 16px; line-height: 1.6;">
                Nếu KHÔNG phải bạn đang đăng nhập, ai đó đã biết mật khẩu Admin của bạn — hãy đổi mật khẩu ngay lập tức!
            </p>
        `;

        const htmlContent = renderEmailShell({
            title: `Mã xác thực 2FA Admin — Châu Anh`,
            preheader: `Mã OTP đăng nhập Admin Châu Anh: ${otp} (hiệu lực 5 phút)`,
            bannerTitle: 'XÁC THỰC 2 LỚP ADMIN',
            bannerSub: 'Châu Anh Security Shield',
            contentHtml,
            baseUrl
        });

        return await sendMailWithQueue({
            mailOptions: {
                from: `"Châu Anh Security" <${senderUser}>`,
                to,
                subject: `🔐 [Châu Anh] Mã OTP 2FA đăng nhập Admin: ${otp}`,
                html: htmlContent
            },
            taskName: 'Admin 2FA OTP',
            priority: 'high'
        });
    } catch (error) {
        console.error('[Mailer] Lỗi gửi OTP 2FA Admin:', error.message);
        return { success: false, error: error.message };
    }
};

/**
 * 12. Gửi Email Cảnh Báo Đăng Nhập Thành Công vào Cổng Quản Trị Admin
 */
export const sendAdminLoginAlertEmail = async ({ to, adminEmail, ip = 'Không rõ', userAgent = 'Không rõ' }) => {
    try {
        if (!to) return { success: false, message: 'Chưa có email nhận cảnh báo.' };
        const baseUrl = getPublicBaseUrl();
        const senderUser = process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || process.env.MAIL_USER || 'security@chauanh.vn';
        const nowStr = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

        const contentHtml = `
            <p style="font-size: 14px; color: #334155; line-height: 1.7; margin: 0 0 18px;">
                Tài khoản quản trị <strong style="color: #6E1423;">${adminEmail}</strong> vừa đăng nhập thành công vào <strong>Châu Anh Admin Portal</strong>.
            </p>
            <table cellpadding="0" cellspacing="0" border="0" width="100%" style="background: #FDF4F5; border-radius: 12px; border: 1px solid #f0ccd2; padding: 16px 18px; font-size: 13px; color: #334155; line-height: 1.8;">
                <tr><td style="width: 130px; color: #6E1423; font-weight: 600;">Thời gian:</td><td>${nowStr}</td></tr>
                <tr><td style="color: #6E1423; font-weight: 600;">Địa chỉ IP:</td><td style="font-family: monospace;">${ip}</td></tr>
                <tr><td style="color: #6E1423; font-weight: 600;">Thiết bị:</td><td style="font-size: 12px; word-break: break-word;">${String(userAgent).slice(0, 180)}</td></tr>
            </table>
            <p style="font-size: 12px; color: #64748b; margin-top: 18px; line-height: 1.6;">
                Nếu đây là bạn, bạn có thể bỏ qua email này. Nếu phát hiện truy cập lạ, hãy vào ngay
                <a href="${baseUrl}/admin/change-password" style="color: #6E1423; font-weight: 700;">Đổi mật khẩu Admin</a> để khóa ngay lập tức.
            </p>
        `;

        const htmlContent = renderEmailShell({
            title: `Cảnh báo đăng nhập Admin — Châu Anh`,
            preheader: `Tài khoản ${adminEmail} vừa đăng nhập Admin từ IP ${ip}`,
            bannerTitle: 'CẢNH BÁO BẢO MẬT ADMIN',
            bannerSub: 'Thông báo đăng nhập hệ thống tự động',
            contentHtml,
            baseUrl
        });

        return await sendMailWithQueue({
            mailOptions: {
                from: `"Châu Anh Security" <${senderUser}>`,
                to,
                subject: `🛡️ [Châu Anh] Cảnh báo đăng nhập Admin (${nowStr})`,
                html: htmlContent
            },
            taskName: 'Cảnh Báo Đăng Nhập Admin',
            priority: 'normal'
        });
    } catch (error) {
        console.error('[Mailer] Lỗi gửi cảnh báo đăng nhập Admin:', error.message);
        return { success: false, error: error.message };
    }
};

export default {
    createTransporter,
    getActiveMailProvider,
    isMailerConfigured,
    sendMailWithQueue,
    getEmailQueueStatus,
    sendRegisterOtpEmail,
    sendWelcomeEmail,
    sendPasswordResetEmail,
    sendPasswordChangedSuccessEmail,
    sendOrderConfirmationEmail,
    sendOrderStatusUpdateEmail,
    sendOrderCancelledEmail,
    sendFeedbackThankYouEmail,
    sendFeedbackReplyEmail,
    sendSystemTestEmail,
    sendAdmin2FAOtpEmail,
    sendAdminLoginAlertEmail
};
