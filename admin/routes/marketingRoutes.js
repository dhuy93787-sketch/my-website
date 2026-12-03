import express from 'express';
import * as marketingController from '../controllers/marketingController.js';

const router = express.Router();

// Marketing & Xu hướng quảng cáo
router.get('/marketing', marketingController.getMarketing);
router.get('/marketing/chart-data', marketingController.getMarketingChartAjax);

export default router;
