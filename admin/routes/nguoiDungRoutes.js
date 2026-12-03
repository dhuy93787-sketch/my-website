import express from 'express';
import * as nguoiDungController from '../controllers/nguoiDungController.js';

const router = express.Router();

// Quản lý thành viên & phân quyền
router.get('/users', nguoiDungController.getUsers);
router.post('/users/role', nguoiDungController.postToggleUserRole);
router.get('/users/toggle-status/:id', nguoiDungController.postToggleUserStatus);
router.get('/users/delete/:id', nguoiDungController.postDeleteUser);
router.post('/users/delete/:id', nguoiDungController.postDeleteUser);

export default router;
