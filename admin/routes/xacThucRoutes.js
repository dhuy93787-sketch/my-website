import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import * as authController from '../../controllers/xacThucController.js';
import { SERVER_BOOT_ID } from '../../middlewares/authMiddleware.js';
import { authLimiter } from '../../middlewares/securityMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const adminView = (viewName) => path.join(__dirname, '../views', `${viewName}.ejs`);

const router = express.Router();

// Đăng nhập Admin Portal
router.get('/login', (req, res) => {
    if (req.session.adminUser && (req.session.adminUser.role === 'admin' || req.session.adminUser.role === 'staff') && req.session.adminBootId === SERVER_BOOT_ID) {
        return res.redirect('/admin');
    }
    res.render(adminView('dangNhapAdmin'), {
        title: 'Châu Anh Admin Portal — Đăng Nhập Quản Trị Hệ Thống',
        error: req.session.admin_auth_error || null,
        success: req.session.admin_auth_success || null,
        page: 'admin-login'
    });
    delete req.session.admin_auth_error;
    delete req.session.admin_auth_success;
});

router.post('/login', authLimiter, authController.postAdminLogin);
router.get('/verify-2fa', authController.getAdminVerify2FA);
router.post('/verify-2fa', authLimiter, authController.postAdminVerify2FA);
router.get('/logout', authController.adminLogout);

export default router;
