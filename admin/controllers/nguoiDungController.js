import mongoose from 'mongoose';
import User from '../../models/nguoiDung.js';
import Cart from '../../models/gioHang.js';
import Order from '../../models/donHang.js';

/**
 * Hiển thị danh sách người dùng, khách hàng và nhân viên trong hệ thống quản trị
 */
export const getUsers = async (req, res) => {
    try {
        const search = req.query.search?.trim();
        const currentAdmin = req.session.adminUser || req.session.user || {};
        const isSuperAdmin = currentAdmin.role === 'admin';
        const query = {};
        if (search) {
            query.$or = [
                { ho_ten: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
                { so_dien_thoai: { $regex: search, $options: 'i' } },
                { dien_thoai: { $regex: search, $options: 'i' } }
            ];
        }

        const users = await User.find(query).sort({ created_at: -1 }).lean();
        res.render('nguoiDung', {
            title: 'Châu Anh Admin — Quản Lý Người Dùng & Phân Quyền',
            users,
            activeTab: 'users',
            searchQuery: search || '',
            isSuperAdmin,
            adminUser: currentAdmin
        });
    } catch (error) {
        console.error('Lỗi khi tải danh sách người dùng:', error);
        res.redirect('/admin');
    }
};

/**
 * Thay đổi vai trò (Role) của người dùng: Admin, Nhân viên (Staff) hoặc Khách hàng (Customer)
 * Chỉ tài khoản Admin cao nhất mới có quyền thực hiện
 */
export const postToggleUserRole = async (req, res) => {
    try {
        const currentAdmin = req.session.adminUser || req.session.user;
        if (!currentAdmin || currentAdmin.role !== 'admin') {
            return res.status(403).send(`
                <script>
                    alert('Bạn không có quyền thay đổi vai trò hoặc cấp quyền truy cập! Chỉ Quản trị viên (Admin) mới có quyền này.');
                    window.location.href = '/admin/users';
                </script>
            `);
        }

        const { id, role } = req.body;
        const normalizedRole = role === 'admin' ? 'admin' : (role === 'staff' ? 'staff' : 'customer');
        await User.updateOne(
            { $or: [{ _id: isNaN(id) ? id : Number(id) }, { _id: id }] },
            { $set: { role: normalizedRole } }
        );
        res.redirect('/admin/users');
    } catch (error) {
        console.error('Lỗi khi đổi quyền người dùng:', error);
        res.redirect('/admin/users');
    }
};

/**
 * Khóa hoặc Mở khóa tài khoản người dùng
 */
export const postToggleUserStatus = async (req, res) => {
    try {
        const currentAdmin = req.session.adminUser || req.session.user;
        if (!currentAdmin || currentAdmin.role !== 'admin') {
            return res.status(403).send(`
                <script>
                    alert('Bạn không có quyền khóa hoặc mở khóa tài khoản người dùng! Chỉ Quản trị viên (Admin) mới có quyền này.');
                    window.location.href = '/admin/users';
                </script>
            `);
        }

        const id = req.params.id;
        const user = await User.findOne({
            $or: [{ _id: isNaN(id) ? id : Number(id) }, { _id: id }]
        });
        if (user) {
            user.trang_thai = user.trang_thai === 1 ? 0 : 1;
            await user.save();
        }
        res.redirect('/admin/users');
    } catch (error) {
        console.error('Lỗi khi thay đổi trạng thái tài khoản:', error);
        res.redirect('/admin/users');
    }
};

/**
 * Xóa vĩnh viễn tài khoản người dùng
 * Chỉ tài khoản Quản trị viên chính (Admin) mới có quyền thực hiện
 */
export const postDeleteUser = async (req, res) => {
    const isAjax = req.xhr || req.headers.accept?.includes('application/json') || req.query.ajax === '1' || req.headers['x-requested-with'] === 'XMLHttpRequest';

    try {
        const currentAdmin = req.session.adminUser || req.session.user;
        if (!currentAdmin || currentAdmin.role !== 'admin') {
            if (isAjax) {
                return res.status(403).json({ success: false, message: 'Bạn không có quyền xóa tài khoản! Chỉ Quản trị viên (Admin) mới có quyền này.' });
            }
            return res.status(403).send(`
                <script>
                    alert('Bạn không có quyền xóa tài khoản! Chỉ Quản trị viên (Admin) mới có quyền này.');
                    window.location.href = '/admin/users';
                </script>
            `);
        }

        const id = req.params.id || req.body?.id;
        if (!id) {
            if (isAjax) return res.status(400).json({ success: false, message: 'Thiếu mã định danh tài khoản cần xóa!' });
            return res.redirect('/admin/users');
        }

        const currentAdminId = currentAdmin._id || currentAdmin.id;

        // 1. Không cho phép admin tự xóa chính tài khoản mình đang đăng nhập
        if (String(currentAdminId) === String(id)) {
            if (isAjax) {
                return res.status(400).json({ success: false, message: 'Không thể xóa tài khoản Quản trị viên bạn đang sử dụng!' });
            }
            return res.status(400).send(`
                <script>
                    alert('Không thể xóa tài khoản Quản trị viên bạn đang sử dụng!');
                    window.location.href = '/admin/users';
                </script>
            `);
        }

        const userToDelete = await User.findOne({
            $or: [{ _id: isNaN(id) ? id : Number(id) }, { _id: id }]
        });

        if (!userToDelete) {
            if (isAjax) {
                return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản người dùng cần xóa!' });
            }
            return res.status(404).send(`
                <script>
                    alert('Không tìm thấy tài khoản người dùng cần xóa!');
                    window.location.href = '/admin/users';
                </script>
            `);
        }

        // 2. Bảo vệ tài khoản admin mặc định của hệ thống
        const lowerEmail = (userToDelete.email || '').toLowerCase();
        if (lowerEmail === 'admin' || lowerEmail === 'admin@Châu Anh.vn') {
            if (isAjax) {
                return res.status(403).json({ success: false, message: 'Không thể xóa tài khoản Quản trị viên gốc của hệ thống!' });
            }
            return res.status(403).send(`
                <script>
                    alert('Không thể xóa tài khoản Quản trị viên gốc của hệ thống!');
                    window.location.href = '/admin/users';
                </script>
            `);
        }

        // 3. Xóa tài khoản khỏi Database
        await User.deleteOne({
            $or: [{ _id: isNaN(id) ? id : Number(id) }, { _id: id }]
        });

        // 4. Xóa giỏ hàng liên quan đến tài khoản này
        await Cart.deleteMany({
            $or: [
                { user_id: id },
                { user_id: isNaN(id) ? null : Number(id) }
            ]
        }).catch(err => console.error('Lỗi khi dọn giỏ hàng của user bị xóa:', err));

        // 4.1. Xóa toàn bộ lịch sử đơn hàng của tài khoản bị xóa
        // Đảm bảo khi đăng ký hoặc đăng nhập lại với Gmail này sẽ được set lại từ đầu (không có đơn hàng cũ)
        await Order.deleteMany({
            $or: [
                { user_id: id },
                { user_id: isNaN(id) ? null : Number(id) },
                { email: userToDelete.email }
            ]
        }).catch(err => console.error('Lỗi khi dọn đơn hàng của user bị xóa:', err));

        // 5. Hủy tất cả phiên đăng nhập (Sessions) của tài khoản này trên mọi thiết bị
        try {
            const sessionCollection = mongoose.connection.collection('sessions');
            if (sessionCollection) {
                const escapedEmail = (userToDelete.email || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                await sessionCollection.deleteMany({
                    $or: [
                        { session: { $regex: `"${id}"` } },
                        { session: { $regex: `"${escapedEmail}"` } }
                    ]
                });
            }
        } catch (sessErr) {
            console.error('Lỗi khi hủy session của tài khoản:', sessErr);
        }

        // 6. Nếu chính trình duyệt hiện tại đang mang session khách của tài khoản bị xóa, lập tức hủy luôn
        if (req.session.user && (String(req.session.user._id) === String(id) || req.session.user.email === userToDelete.email)) {
            delete req.session.user;
        }

        req.session.save(() => {
            if (isAjax) {
                return res.json({ 
                    success: true, 
                    message: `Đã xóa vĩnh viễn tài khoản ${userToDelete.email} khỏi hệ thống!`,
                    deletedId: id
                });
            }
            res.redirect('/admin/users');
        });
    } catch (error) {
        console.error('Lỗi khi xóa tài khoản người dùng:', error);
        if (isAjax) {
            return res.status(500).json({ success: false, message: 'Có lỗi xảy ra khi xóa tài khoản. Vui lòng thử lại!' });
        }
        res.redirect('/admin/users');
    }
};
