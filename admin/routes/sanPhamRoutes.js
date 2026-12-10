import express from 'express';
import * as sanPhamController from '../controllers/sanPhamController.js';
import { uploadProductMedia } from '../../middlewares/upload.js';

const router = express.Router();

// Quản lý sản phẩm & Studio ảnh
router.get('/products', sanPhamController.getProducts);
router.get('/products/search', sanPhamController.searchProductsJson);
router.get('/products/add', sanPhamController.getAddProduct);
router.post('/products/add', uploadProductMedia, sanPhamController.postAddProduct);
router.get('/products/edit/:id', sanPhamController.getEditProduct);
router.post('/products/edit/:id', uploadProductMedia, sanPhamController.postEditProduct);
router.get('/products/delete-image', sanPhamController.deleteProductGalleryImage);
router.post('/products/toggle-status/:id', sanPhamController.toggleProductStatus);
router.get('/products/delete/:id', sanPhamController.deleteProduct);

export default router;
