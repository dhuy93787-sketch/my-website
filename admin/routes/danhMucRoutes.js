import express from 'express';
import * as danhMucController from '../controllers/danhMucController.js';

const router = express.Router();

// Quản lý danh mục
router.get('/categories', danhMucController.getCategories);
router.post('/categories/add', danhMucController.postAddCategory);
router.get('/categories/delete/:id', danhMucController.deleteCategory);

export default router;
