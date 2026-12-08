import Feedback from '../../models/gopY.js';
import Comment from '../../models/binhLuan.js';

/**
 * Hiển thị danh sách đánh giá sản phẩm, góp ý liên hệ và bình luận từ khách hàng
 */
export const getAdminFeedback = async (req, res) => {
    try {
        const [feedbacks, comments] = await Promise.all([
            Feedback.find({}).sort({ created_at: -1 }).lean(),
            Comment.find({}).sort({ created_at: -1 }).limit(50).lean()
        ]);

        // Đánh dấu tất cả là đã đọc khi quản trị viên vào trang
        // (dùng driver native để chắc chắn ghi được is_read, bất kể schema strict)
        await Promise.all([
            Feedback.collection.updateMany({ is_read: { $ne: true } }, { $set: { is_read: true } }),
            Comment.collection.updateMany({ is_read: { $ne: true } }, { $set: { is_read: true } })
        ]);

        res.locals.unreadFeedbackCount = 0;

        res.render('quanLyGopY', {
            title: 'Châu Anh Admin — Quản Lý Góp Ý & Đánh Giá Khách Hàng',
            feedbacks,
            comments,
            unreadFeedbackCount: 0,
            activeTab: 'feedback'
        });
    } catch (error) {
        console.error('Error in getAdminFeedback:', error);
        res.redirect('/admin');
    }
};

/**
 * Xóa một ý kiến đóng góp / liên hệ
 */
export const deleteFeedback = async (req, res) => {
    try {
        const id = req.params.id;
        await Feedback.deleteOne({ $or: [{ _id: isNaN(id) ? id : Number(id) }, { _id: id }] });
        res.redirect('/admin/feedback');
    } catch (error) {
        console.error('Lỗi khi xóa góp ý:', error);
        res.redirect('/admin/feedback');
    }
};

/**
 * Xóa một bình luận / đánh giá sản phẩm
 */
export const deleteComment = async (req, res) => {
    try {
        const id = req.params.id;
        await Comment.deleteOne({ $or: [{ _id: isNaN(id) ? id : Number(id) }, { _id: id }] });
        res.redirect('/admin/feedback');
    } catch (error) {
        console.error('Lỗi khi xóa bình luận:', error);
        res.redirect('/admin/feedback');
    }
};
