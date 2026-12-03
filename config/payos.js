import PayOSPkg from '@payos/node';
import dotenv from 'dotenv';
import dns from 'dns';

// Đảm bảo Node.js ưu tiên kết nối IPv4 để khớp với IP Whitelist trên PayOS
if (dns.setDefaultResultOrder) {
    dns.setDefaultResultOrder('ipv4first');
}

dotenv.config();

// Hỗ trợ cả default export lẫn named export của thư viện PayOS
const PayOSClass = PayOSPkg.PayOS || PayOSPkg;

let payOSInstance = null;

/**
 * Hàm lấy thể hiện (instance) của PayOS SDK
 * Kiểm tra các biến môi trường cần thiết: PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY
 */
export const getPayOS = () => {
    const cId = process.env.PAYOS_CLIENT_ID?.trim();
    const aKey = process.env.PAYOS_API_KEY?.trim();
    const cKey = process.env.PAYOS_CHECKSUM_KEY?.trim();

    if (cId && aKey && cKey) {
        if (!payOSInstance) {
            try {
                try {
                    payOSInstance = new PayOSClass({ clientId: cId, apiKey: aKey, checksumKey: cKey });
                } catch {
                    payOSInstance = new PayOSClass(cId, aKey, cKey);
                }
                console.log('[PayOS] Khởi tạo thành công PayOS SDK (Client ID:', cId.slice(0, 8) + '...)');
            } catch (err) {
                console.error('[PayOS] Lỗi khi khởi tạo PayOS instance:', err.message);
                return null;
            }
        }
        return payOSInstance;
    }
    return null;
};

/**
 * Hàm tạo link thanh toán PayOS (hỗ trợ cả SDK v1 và v2)
 * @param {Object} paymentData Dữ liệu đơn hàng gửi sang cổng PayOS
 */
export const createPayOSLink = async (paymentData) => {
    const instance = getPayOS();
    if (!instance) {
        throw new Error('Chưa cấu hình thông tin kết nối PayOS trong file .env');
    }

    // Trường hợp dùng SDK v2
    if (instance.paymentRequests && typeof instance.paymentRequests.create === 'function') {
        return await instance.paymentRequests.create(paymentData);
    }
    // Trường hợp dùng SDK v1
    if (typeof instance.createPaymentLink === 'function') {
        return await instance.createPaymentLink(paymentData);
    }
    throw new Error('Không thể gọi API tạo link thanh toán PayOS');
};

/**
 * Hàm xác thực dữ liệu Webhook từ PayOS gửi về khi khách hàng thanh toán thành công
 * @param {Object} webhookBody Nội dung request body từ webhook PayOS
 * @returns {Object|null} Trả về webhookData nếu chữ ký hợp lệ, null nếu không hợp lệ
 */
export const verifyPayOSWebhook = (webhookBody) => {
    const instance = getPayOS();
    if (!instance) return null;

    try {
        // SDK v2: instance.webhooks.verify(body)
        if (instance.webhooks && typeof instance.webhooks.verify === 'function') {
            return instance.webhooks.verify(webhookBody);
        }
        // SDK v1: instance.verifyPaymentWebhookData(body)
        if (typeof instance.verifyPaymentWebhookData === 'function') {
            return instance.verifyPaymentWebhookData(webhookBody);
        }
    } catch (err) {
        console.error('[PayOS] Lỗi xác thực chữ ký webhook:', err.message);
    }
    return null;
};

/**
 * Chuẩn hóa tên chủ tài khoản, loại bỏ địa chỉ chi nhánh / trụ sở ngân hàng
 * (Đặc biệt xử lý Vietcombank tự ghép: "DANG GIA HUY 198 Tran Quang Khai, Ha Noi")
 * @param {string} rawName
 * @returns {string}
 */
export const cleanAccountName = (rawName) => {
    if (!rawName || typeof rawName !== 'string') return '';
    let name = rawName.trim();
    // 1. Loại bỏ địa chỉ trụ sở Vietcombank: "198 Tran Quang Khai..." hoặc "198 Trần Quang Khải..."
    name = name.replace(/\s*,?\s*198\s+Tr(?:an|ần|an|ân)\s+Quang\s+Kh(?:ai|ải).*$/i, '');
    // 2. Loại bỏ các hậu tố tỉnh/thành phố gắn kèm nếu có
    name = name.replace(/[\s,\-]+(?:Ha\s+Noi|Hà\s+Nội|Ho\s+Chi\s+Minh|Hồ\s+Chí\s+Minh|TP\.?\s*HCM|TP\.?\s*Hồ\s+Chí\s+Minh|Da\s+Nang|Đà\s+Nẵng|Hai\s+Phong|Hải\s+Phòng)\s*$/i, '');
    return name.trim();
};

/**
 * Làm sạch mô tả nhật ký vận chuyển nếu có chứa địa chỉ Vietcombank
 * @param {string} desc
 * @returns {string}
 */
export const cleanShippingLogDesc = (desc) => {
    if (!desc || typeof desc !== 'string') return '';
    return desc.replace(/\s*,?\s*198\s+Tr(?:an|ần|an|ân)\s+Quang\s+Kh(?:ai|ải)[^)]*/gi, '');
};

/**
 * Lấy thông tin thanh toán chi tiết từ PayOS theo orderCode (Mã số nguyên đơn hàng PayOS)
 * @param {number|string} orderCode 
 * @returns {Promise<Object|null>}
 */
export const getPayOSPaymentInfo = async (orderCode) => {
    const instance = getPayOS();
    if (!instance || !orderCode) return null;
    try {
        const numCode = Number(orderCode);
        if (isNaN(numCode)) return null;

        let result = null;
        if (instance.paymentRequests && typeof instance.paymentRequests.get === 'function') {
            result = await instance.paymentRequests.get(numCode);
        } else if (typeof instance.getPaymentLinkInformation === 'function') {
            result = await instance.getPaymentLinkInformation(numCode);
        }

        // Tự động làm sạch tên người gửi trong danh sách giao dịch trả về
        if (result && Array.isArray(result.transactions)) {
            result.transactions.forEach(tx => {
                if (tx && tx.counterAccountName) {
                    tx.counterAccountName = cleanAccountName(tx.counterAccountName);
                }
            });
        }
        return result;
    } catch (err) {
        // Mã đơn không tồn tại trên PayOS hoặc lỗi mạng
        return null;
    }
};

/**
 * Tự động kiểm tra và đồng bộ trạng thái đơn hàng từ PayOS vào Database
 * @param {Object} order Mongoose Document hoặc Object đơn hàng
 * @param {Object} [OrderModel] Optional Model nếu order là plain object (lean)
 * @returns {Promise<{updated: boolean, status: string, info: Object|null}>}
 */
export const syncOrderWithPayOS = async (order, OrderModel = null) => {
    if (!order || !order.payos_order_code || order.phuong_thuc_tt !== 'payos') {
        return { updated: false, status: order?.trang_thai_tt || 'unknown', info: null };
    }

    try {
        const info = await getPayOSPaymentInfo(order.payos_order_code);
        if (!info) return { updated: false, status: order.trang_thai_tt, info: null };

        let changed = false;

        // Nếu PayOS xác nhận đã thanh toán thành công (PAID)
        if (info.status === 'PAID') {
            const tx = (info.transactions && info.transactions[0]) || {};
            const cleanedPayerName = cleanAccountName(tx.counterAccountName);

            if (tx.counterAccountNumber) {
                order.payer_bank_account = tx.counterAccountNumber;
                order.payer_bank_code = tx.counterAccountBankId || tx.counterAccountBankName || '';
                order.payer_bank_name = tx.counterAccountBankName || '';
                order.payer_account_name = cleanedPayerName;
                changed = true;
            }

            if (order.trang_thai_tt !== 'da_thanh_toan') {
                order.trang_thai_tt = 'da_thanh_toan';
                if (order.trang_thai_donhang === 'cho_xu_ly') {
                    order.trang_thai_donhang = 'da_xac_nhan';
                }
                order.updated_at = new Date();

                if (!order.shipping_logs) order.shipping_logs = [];
                const bankDesc = tx.counterAccountBankName || tx.counterAccountBankId || 'VietQR';
                const payer = cleanedPayerName ? ` (${cleanedPayerName})` : '';
                order.shipping_logs.push({
                    trang_thai_vc: 'cho_lay_hang',
                    mo_ta: `Xác nhận thanh toán PayOS thành công: ${(info.amountPaid || order.tong_thanh_toan || 0).toLocaleString('vi-VN')} ₫ qua ${bankDesc}${payer}.`,
                    dia_diem: 'Cổng Thanh Toán PayOS (VietQR)',
                    nguoi_cap_nhat: 'PayOS Auto Sync',
                    created_at: new Date()
                });
                changed = true;
            }
        } 
        // Nếu PayOS xác nhận giao dịch đã bị hủy (CANCELLED)
        else if (info.status === 'CANCELLED') {
            if (order.trang_thai_donhang !== 'da_huy' && order.trang_thai_tt !== 'da_thanh_toan') {
                order.trang_thai_donhang = 'da_huy';
                order.trang_thai_tt = 'chua_thanh_toan';
                order.updated_at = new Date();
                if (!order.shipping_logs) order.shipping_logs = [];
                order.shipping_logs.push({
                    trang_thai_vc: 'that_bai',
                    mo_ta: 'Giao dịch thanh toán đã bị hủy trên cổng PayOS.',
                    dia_diem: 'Cổng Thanh Toán PayOS',
                    nguoi_cap_nhat: 'PayOS Auto Sync',
                    created_at: new Date()
                });
                changed = true;
            }
        }

        // Tự động làm sạch tên tài khoản và mô tả log cũ nếu đang dính địa chỉ Vietcombank
        if (order.payer_account_name && /198\s+Tr/i.test(order.payer_account_name)) {
            order.payer_account_name = cleanAccountName(order.payer_account_name);
            changed = true;
        }
        if (order.shipping_logs && order.shipping_logs.length > 0) {
            order.shipping_logs.forEach(log => {
                if (log.mo_ta && /198\s+Tr/i.test(log.mo_ta)) {
                    log.mo_ta = cleanShippingLogDesc(log.mo_ta);
                    changed = true;
                }
            });
        }

        if (changed) {
            if (typeof order.save === 'function') {
                await order.save();
            } else if (OrderModel) {
                await OrderModel.updateOne({ _id: order._id }, {
                    $set: {
                        trang_thai_tt: order.trang_thai_tt,
                        trang_thai_donhang: order.trang_thai_donhang,
                        updated_at: order.updated_at,
                        shipping_logs: order.shipping_logs,
                        payer_bank_account: order.payer_bank_account,
                        payer_bank_code: order.payer_bank_code,
                        payer_bank_name: order.payer_bank_name,
                        payer_account_name: order.payer_account_name
                    }
                });
            }
            console.log(`[PayOS Sync] ✅ Đơn hàng #${order.ma_donhang} đã tự động cập nhật trạng thái: ${order.trang_thai_tt}`);
        }

        return { updated: changed, status: info.status, info };
    } catch (err) {
        console.error(`[PayOS Sync] Lỗi khi đồng bộ đơn #${order?.ma_donhang}:`, err.message);
        return { updated: false, status: order?.trang_thai_tt || 'unknown', info: null };
    }
};

/**
 * Tự động hoàn tiền đơn hàng về tài khoản ngân hàng của khách qua PayOS Payout API
 * @param {Object} order Đơn hàng cần hoàn tiền
 * @param {string} [reason] Lý do hoàn tiền
 * @returns {Promise<{success: boolean, referenceId?: string, message?: string, result?: Object}>}
 */
export const autoRefundPayOS = async (order, reason = 'Khách hàng hủy đơn') => {
    const instance = getPayOS();
    if (!instance) {
        throw new Error('Chưa cấu hình hoặc không thể kết nối PayOS SDK.');
    }

    // Nếu đơn hàng chưa lưu thông tin tài khoản người thanh toán, tự động truy vấn PayOS lấy lại
    let bankAccount = order.payer_bank_account;
    let bankCode = order.payer_bank_code;
    let accountName = cleanAccountName(order.payer_account_name);

    if ((!bankAccount || !bankCode) && order.payos_order_code) {
        try {
            const payInfo = await getPayOSPaymentInfo(order.payos_order_code);
            const tx = (payInfo && payInfo.transactions && payInfo.transactions[0]) || {};
            if (tx.counterAccountNumber) {
                bankAccount = tx.counterAccountNumber;
                bankCode = tx.counterAccountBankId || tx.counterAccountBankName;
                accountName = cleanAccountName(tx.counterAccountName) || cleanAccountName(order.payer_account_name) || 'KHACH HANG';

                order.payer_bank_account = bankAccount;
                order.payer_bank_code = bankCode;
                order.payer_bank_name = tx.counterAccountBankName || '';
                order.payer_account_name = accountName;
                if (typeof order.save === 'function') await order.save();
            }
        } catch (e) {
            console.warn('[PayOS Refund] Không truy vấn lại được giao dịch PayOS:', e.message);
        }
    }

    if (!bankAccount || !bankCode) {
        throw new Error(`Đơn hàng #${order.ma_donhang} chưa có thông tin số tài khoản của người gửi tiền (cần thông tin counterAccountNumber từ ngân hàng) để hoàn tiền tự động.`);
    }

    const refundAmount = Math.round(Number(order.tong_thanh_toan) || 0);
    if (refundAmount <= 0) {
        throw new Error('Số tiền hoàn trả không hợp lệ (nhỏ hơn hoặc bằng 0).');
    }

    const referenceId = `RF_${order.ma_donhang}_${Date.now().toString().slice(-6)}`;
    const payoutDescription = `Hoan tien #${order.ma_donhang}`.slice(0, 50);

    // Kiểm tra và gọi API Chi hộ Payouts của PayOS
    if (instance.payouts && instance.payouts.batch && typeof instance.payouts.batch.create === 'function') {
        const payoutResult = await instance.payouts.batch.create({
            referenceId,
            items: [
                {
                    amount: refundAmount,
                    accountNumber: bankAccount,
                    bankCode: bankCode,
                    beneficiaryName: accountName || 'KHACH HANG',
                    description: payoutDescription
                }
            ]
        });

        return {
            success: true,
            referenceId,
            message: `Tạo lệnh hoàn tiền PayOS Payout thành công: ${refundAmount.toLocaleString('vi-VN')} ₫ về STK ${bankAccount} (${bankCode})`,
            result: payoutResult
        };
    } else {
        throw new Error('Thư viện PayOS SDK chưa hỗ trợ phương thức payouts.batch.create.');
    }
};

export default getPayOS();
