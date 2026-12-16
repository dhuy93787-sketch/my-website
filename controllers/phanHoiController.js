import Feedback from '../models/gopY.js';
import { sendFeedbackThankYouEmail } from '../utils/sendEmail.js';

/**
 * Hiển thị trang lấy danh sách ý kiến đóng góp / phản hồi từ khách hàng
 */
export const getFeedback = async (req, res) => {
    try {
        // Lấy 20 ý kiến mới nhất đã được duyệt hiển thị (trang_thai: 1)
        const feedbacks = await Feedback.find({ trang_thai: 1 }).sort({ created_at: -1 }).limit(20).lean();

        // Chỉ hiển thị thành công khi vừa submit thành công (?success=true)
        let success = null;
        let error = null;

        const isEn = req.session?.lang === 'en';

        if (req.query.success === 'true' || req.query.success === '1') {
            success = isEn ? 'Thank you for your feedback!' : 'Cảm ơn bạn đã gửi ý kiến đóng góp cho Châu Anh!';
        } else if (req.query.error === 'missing_fields') {
            error = isEn ? 'Please fill in both full name and feedback content!' : 'Vui lòng điền họ tên và nội dung góp ý!';
        } else if (req.query.error) {
            error = isEn ? 'Failed to submit feedback. Please try again!' : 'Không thể gửi phản hồi. Vui lòng thử lại!';
        }

        // Xóa triệt để biến cũ trong session nếu còn sót
        if (req.session) {
            delete req.session.fb_success;
            delete req.session.fb_error;
        }

        res.render('gopY', {
            title: isEn ? 'Customer Feedback & Reviews — Châu Anh' : 'Góp Ý & Đánh Giá — Châu Anh',
            feedbacks,
            error,
            success,
            page: 'feedback'
        });
    } catch (error) {
        console.error('Error fetching feedbacks:', error);
        const isEn = req.session?.lang === 'en';
        res.render('gopY', {
            title: isEn ? 'Customer Feedback & Reviews — H-CAP' : 'Góp Ý & Đánh Giá',
            feedbacks: [],
            error: isEn ? 'Error loading feedbacks.' : 'Lỗi tải danh sách góp ý.',
            success: null,
            page: 'feedback'
        });
    }
};

/**
 * Xử lý gửi góp ý / đánh giá mới từ phía khách hàng
 */
export const postFeedback = async (req, res) => {
    try {
        const { ho_ten, email, rating, noi_dung } = req.body;

        if (!ho_ten || !noi_dung) {
            return res.redirect('/feedback?error=missing_fields');
        }

        // Bộ lọc chặn Bot Spam quảng cáo SEO tiếng Anh tự động (searchindexer.pro, domains@search-..., link rác)
        const combinedSpamCheck = `${ho_ten} ${email || ''} ${noi_dung}`;
        const isSpamBot =
            /google'?s?\s+search\s+index|searchindexer|searchregister|indexlive|submit\s+[a-z0-9.\-]+\.(?:store|com|vn)|https?:\/\/|[a-z0-9\-]+\.(?:pro|live|xyz|top|click)\b/i.test(combinedSpamCheck) ||
            /domains@|search-chauanh/i.test(email || '');

        if (isSpamBot) {
            console.warn(`🛡️ [Anti-Spam] Đã chặn góp ý rác tự động từ bot: ${ho_ten} (${email || 'no-email'})`);
            if (req.xhr || (req.headers.accept && req.headers.accept.includes('application/json'))) {
                return res.json({ success: true, message: 'Thank you!' });
            }
            return res.redirect('/feedback?success=true');
        }

        const hinh_anh = req.file ? req.file.filename : null;

        // Lưu thông tin góp ý vào database
        const newFeedback = await Feedback.create({
            ho_ten,
            email: email || '',
            so_sao: Number(rating) || 5,
            noi_dung,
            hinh_anh,
            trang_thai: 1,
            is_read: false,
            created_at: new Date()
        });

        // Gửi email cảm ơn tự động nếu khách có để lại email (chạy ngầm)
        if (email && email.includes('@')) {
            sendFeedbackThankYouEmail({ feedback: newFeedback }).catch(err => {
                console.error('[Mailer] Lỗi gửi mail cảm ơn feedback:', err.message);
            });
        }

        if (req.xhr || (req.headers.accept && req.headers.accept.includes('application/json'))) {
            return res.json({ success: true, message: 'Cảm ơn bạn đã gửi ý kiến đóng góp cho Châu Anh!' });
        }

        // Chỉ khi gửi thành công mới redirect sang ?success=true
        res.redirect('/feedback?success=true');
    } catch (error) {
        console.error('Error submitting feedback:', error);
        if (req.xhr || (req.headers.accept && req.headers.accept.includes('application/json'))) {
            return res.status(500).json({ success: false, message: 'Không thể gửi phản hồi. Vui lòng thử lại!' });
        }
        res.redirect('/feedback?error=failed');
    }
};
