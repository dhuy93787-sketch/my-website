import axios from 'axios';
import dotenv from 'dotenv';
dotenv.config();

const GHN_BASE_URL = (process.env.GHN_API_URL || 'https://online-gateway.ghn.vn/shiip/public-api').replace(/\/+$/, '');

export const getGHNCredentials = () => ({
    token: (process.env.GHN_TOKEN || '').trim(),
    shopId: Number((process.env.GHN_SHOP_ID || '').trim()) || 0
});

export const isGHNConfigured = () => {
    const { token, shopId } = getGHNCredentials();
    return Boolean(token && shopId > 0);
};

const ghnHeaders = (includeShop = true) => {
    const { token, shopId } = getGHNCredentials();
    const h = {
        Token: token,
        'Content-Type': 'application/json'
    };
    if (includeShop && shopId > 0) h.ShopId = String(shopId);
    return h;
};

// Bộ nhớ đệm địa giới hành chính GHN (tỉnh / quận / phường)
let cachedProvinces = null;
const cachedDistricts = new Map();
const cachedWards = new Map();

/**
 * Chuẩn hóa tên địa danh tiếng Việt (bỏ dấu, bỏ tiền tố Tỉnh/TP/Quận/Huyện/Phường/Xã)
 */
const normalizeGeoName = (str) => {
    if (!str || typeof str !== 'string') return '';
    return str
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toLowerCase()
        .replace(/\b(thanh pho|tinh|tp\.?|quan|huyen|thi xa|tx\.?|phuong|xa|thi tran|tt\.?)\b/g, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
};

const matchGeoItem = (list, targetName, primaryField, extField = 'NameExtension') => {
    if (!Array.isArray(list) || !targetName) return null;
    const normTarget = normalizeGeoName(targetName);
    if (!normTarget) return null;

    // 1. Khớp chính xác tên chính hoặc NameExtension
    for (const item of list) {
        if (normalizeGeoName(item[primaryField]) === normTarget) return item;
        if (Array.isArray(item[extField])) {
            for (const ext of item[extField]) {
                if (normalizeGeoName(ext) === normTarget) return item;
            }
        }
    }

    // 2. Khớp chứa chuỗi (tương đối)
    for (const item of list) {
        const normMain = normalizeGeoName(item[primaryField]);
        if (normMain && (normMain.includes(normTarget) || normTarget.includes(normMain))) return item;
        if (Array.isArray(item[extField])) {
            for (const ext of item[extField]) {
                const nExt = normalizeGeoName(ext);
                if (nExt && (nExt.includes(normTarget) || normTarget.includes(nExt))) return item;
            }
        }
    }
    return null;
};

export const getGHNProvinces = async () => {
    if (cachedProvinces) return cachedProvinces;
    const res = await axios.get(`${GHN_BASE_URL}/master-data/province`, {
        headers: ghnHeaders(false),
        timeout: 10000
    });
    cachedProvinces = res.data?.data || [];
    return cachedProvinces;
};

export const getGHNDistricts = async (provinceId) => {
    if (cachedDistricts.has(provinceId)) return cachedDistricts.get(provinceId);
    const res = await axios.post(`${GHN_BASE_URL}/master-data/district`, { province_id: Number(provinceId) }, {
        headers: ghnHeaders(false),
        timeout: 10000
    });
    const list = res.data?.data || [];
    cachedDistricts.set(provinceId, list);
    return list;
};

export const getGHNWards = async (districtId) => {
    if (cachedWards.has(districtId)) return cachedWards.get(districtId);
    const res = await axios.post(`${GHN_BASE_URL}/master-data/ward`, { district_id: Number(districtId) }, {
        headers: ghnHeaders(false),
        timeout: 10000
    });
    const list = res.data?.data || [];
    cachedWards.set(districtId, list);
    return list;
};

/**
 * Tự động ánh xạ địa chỉ tiếng Việt (Tỉnh / Quận / Phường) sang mã DistrictID & WardCode của GHN
 */
export const resolveGHNAddress = async (provinceName, districtName, wardName, fullAddress = '') => {
    let pName = (provinceName || '').trim();
    let dName = (districtName || '').trim();
    let wName = (wardName || '').trim();

    // Dự phòng tách từ chuỗi địa chỉ đầy đủ nếu thiếu trường rời
    if ((!pName || !dName || !wName) && fullAddress) {
        const parts = fullAddress.split(',').map(s => s.trim()).filter(Boolean);
        if (parts.length >= 3) {
            if (!pName) pName = parts[parts.length - 1];
            if (!dName) dName = parts[parts.length - 2];
            if (!wName) wName = parts[parts.length - 3];
        }
    }

    const provinces = await getGHNProvinces();
    const matchedProvince = matchGeoItem(provinces, pName, 'ProvinceName');
    if (!matchedProvince) {
        throw new Error(`Không khớp được Tỉnh/Thành "${pName || fullAddress}" trên hệ thống GHN.`);
    }

    const districts = await getGHNDistricts(matchedProvince.ProvinceID);
    const matchedDistrict = matchGeoItem(districts, dName, 'DistrictName');
    if (!matchedDistrict) {
        throw new Error(`Không khớp được Quận/Huyện "${dName}" thuộc ${matchedProvince.ProvinceName} trên GHN.`);
    }

    const wards = await getGHNWards(matchedDistrict.DistrictID);
    const matchedWard = matchGeoItem(wards, wName, 'WardName') || wards[0];
    if (!matchedWard) {
        throw new Error(`Không tìm thấy Phường/Xã "${wName}" thuộc ${matchedDistrict.DistrictName} trên GHN.`);
    }

    return {
        province_id: matchedProvince.ProvinceID,
        province_name: matchedProvince.ProvinceName,
        district_id: matchedDistrict.DistrictID,
        district_name: matchedDistrict.DistrictName,
        ward_code: String(matchedWard.WardCode),
        ward_name: matchedWard.WardName
    };
};

/**
 * Tạo vận đơn Giao Hàng Nhanh (GHN) chính thức từ đơn hàng Châu Anh
 */
export const createGHNOrder = async (order) => {
    if (!isGHNConfigured()) {
        throw new Error('Chưa cấu hình GHN_TOKEN hoặc GHN_SHOP_ID trong biến môi trường.');
    }

    const geo = await resolveGHNAddress(order.tinh_thanh, order.quan_huyen, order.phuong_xa, order.dia_chi);

    const items = (Array.isArray(order.san_pham) ? order.san_pham : []).map(it => ({
        name: String(it.ten_sanpham || 'Thời trang Châu Anh').slice(0, 120),
        code: String(it.sanpham_id || ''),
        quantity: Math.max(1, parseInt(it.so_luong, 10) || 1),
        price: Math.max(0, Math.round(Number(it.don_gia) || 0)),
        weight: 350
    }));

    const totalQty = items.reduce((s, i) => s + i.quantity, 0) || 1;
    const totalWeight = Math.min(20000, Math.max(300, totalQty * 350));

    // Nếu khách đã thanh toán trước (PayOS / chuyển khoản đã xác nhận) thì COD = 0đ
    const isAlreadyPaid = order.trang_thai_tt === 'da_thanh_toan';
    const codAmount = isAlreadyPaid ? 0 : Math.max(0, Math.round(Number(order.tong_thanh_toan) || 0));
    const insuranceValue = Math.min(5000000, Math.max(0, Math.round(Number(order.tong_tien_hang || order.tong_thanh_toan) || 0)));

    const payload = {
        payment_type_id: 1, // 1 = Shop trả phí ship cho GHN (khách đã tính ship chung vào đơn)
        note: (order.ghi_chu || 'Hàng thời trang cao cấp Châu Anh — xin gọi khách trước khi giao').slice(0, 500),
        required_note: 'CHOXEMHANGKHONGTHU', // Cho xem hàng, không cho thử
        client_order_code: String(order.ma_donhang || ''),
        to_name: String(order.nguoi_nhan || 'Khách hàng').slice(0, 100),
        to_phone: String(order.dien_thoai || '').replace(/\s+/g, ''),
        to_address: String(order.dia_chi || `${geo.ward_name}, ${geo.district_name}, ${geo.province_name}`).slice(0, 250),
        to_ward_code: geo.ward_code,
        to_district_id: geo.district_id,
        cod_amount: codAmount,
        content: `Đơn hàng thời trang Châu Anh #${order.ma_donhang}`,
        weight: totalWeight,
        length: 30,
        width: 25,
        height: Math.min(40, Math.max(8, totalQty * 5)),
        insurance_value: insuranceValue,
        service_type_id: 2, // Hàng nhẹ (Chuẩn — áp dụng cả nội thành & liên tỉnh)
        items
    };

    try {
        const res = await axios.post(`${GHN_BASE_URL}/v2/shipping-order/create`, payload, {
            headers: ghnHeaders(true),
            timeout: 15000
        });
        const data = res.data?.data;
        if (!data || !data.order_code) {
            throw new Error(res.data?.message || 'GHN không trả về mã vận đơn.');
        }
        return {
            order_code: data.order_code,
            expected_delivery_time: data.expected_delivery_time || null,
            total_fee: data.total_fee || 0,
            sort_code: data.sort_code || '',
            geo
        };
    } catch (err) {
        const ghnMsg = err.response?.data?.code_message_value || err.response?.data?.message || err.message;
        throw new Error(`GHN từ chối tạo đơn: ${ghnMsg}`);
    }
};

/**
 * Lấy thông tin chi tiết & trạng thái thực tế của vận đơn trên GHN
 */
export const getGHNOrderDetail = async (orderCode) => {
    if (!isGHNConfigured() || !orderCode) return null;
    const res = await axios.post(`${GHN_BASE_URL}/v2/shipping-order/detail`, { order_code: String(orderCode).trim() }, {
        headers: ghnHeaders(true),
        timeout: 10000
    });
    return res.data?.data || null;
};

/**
 * Tạo link in phiếu giao hàng A5 chính thức từ GHN
 */
export const getGHNPrintUrl = async (orderCode) => {
    if (!isGHNConfigured() || !orderCode) {
        throw new Error('Chưa cấu hình GHN hoặc thiếu mã vận đơn.');
    }
    const res = await axios.post(`${GHN_BASE_URL}/v2/a5/gen-token`, {
        order_codes: [String(orderCode).trim()]
    }, {
        headers: ghnHeaders(false),
        timeout: 10000
    });
    const printToken = res.data?.data?.token;
    if (!printToken) {
        throw new Error(res.data?.message || 'Không tạo được mã in phiếu GHN.');
    }
    return `https://online-gateway.ghn.vn/a5/public-api/printA5?token=${encodeURIComponent(printToken)}`;
};

/**
 * Hủy vận đơn trên GHN (khi chưa bàn giao shipper)
 */
export const cancelGHNOrder = async (orderCode) => {
    if (!isGHNConfigured() || !orderCode) return null;
    const res = await axios.post(`${GHN_BASE_URL}/v2/switch-status/cancel`, {
        order_codes: [String(orderCode).trim()]
    }, {
        headers: ghnHeaders(true),
        timeout: 10000
    });
    return res.data?.data || null;
};

/**
 * Quy đổi trạng thái GHN sang trạng thái nội bộ của Châu Anh
 */
export const mapGHNStatus = (ghnStatus) => {
    const s = String(ghnStatus || '').toLowerCase().trim();
    const map = {
        ready_to_pick:           { vc: 'cho_lay_hang',    dh: 'da_xac_nhan', label: 'GHN đã tiếp nhận đơn — chờ shipper qua lấy hàng' },
        picking:                 { vc: 'cho_lay_hang',    dh: 'da_xac_nhan', label: 'Shipper GHN đang trên đường qua shop lấy hàng' },
        money_collect_picking:   { vc: 'cho_lay_hang',    dh: 'da_xac_nhan', label: 'Shipper GHN đang tương tác với shop để lấy hàng' },
        picked:                  { vc: 'da_lay_hang',     dh: 'dang_giao',   label: 'Shipper GHN đã lấy hàng thành công' },
        storing:                 { vc: 'dang_van_chuyen', dh: 'dang_giao',   label: 'Đơn hàng đang được nhập kho phân loại GHN' },
        transporting:            { vc: 'dang_van_chuyen', dh: 'dang_giao',   label: 'Đơn hàng đang luân chuyển liên kho GHN' },
        sorting:                 { vc: 'dang_phan_cong',  dh: 'dang_giao',   label: 'Đơn hàng đang phân loại tại bưu cục giao' },
        delivering:              { vc: 'dang_giao',       dh: 'dang_giao',   label: 'Shipper GHN đang đi giao hàng tới khách' },
        money_collect_delivering:{ vc: 'dang_giao',       dh: 'dang_giao',   label: 'Shipper GHN đang giao hàng và thu hộ COD' },
        delivered:               { vc: 'da_giao',         dh: 'hoan_thanh',  label: 'GHN đã giao hàng thành công tới khách!' },
        delivery_fail:           { vc: 'that_bai',        dh: 'dang_giao',   label: 'GHN giao hàng chưa thành công (sẽ hẹn giao lại)' },
        waiting_to_return:       { vc: 'hoan_hang',       dh: 'dang_giao',   label: 'Đơn hàng đang chờ xác nhận hoàn về shop' },
        return:                  { vc: 'hoan_hang',       dh: 'dang_giao',   label: 'GHN đang hoàn hàng về shop Châu Anh' },
        return_transporting:     { vc: 'hoan_hang',       dh: 'dang_giao',   label: 'Đơn hoàn đang luân chuyển về kho shop' },
        return_sorting:          { vc: 'hoan_hang',       dh: 'dang_giao',   label: 'Đơn hoàn đang phân loại trả shop' },
        returning:               { vc: 'hoan_hang',       dh: 'dang_giao',   label: 'Shipper GHN đang mang hàng hoàn trả shop' },
        returned:                { vc: 'hoan_hang',       dh: 'da_huy',      label: 'GHN đã hoàn trả hàng về shop thành công' },
        cancel:                  { vc: 'that_bai',        dh: 'da_huy',      label: 'Vận đơn đã được hủy trên hệ thống GHN' },
        exception:               { vc: 'that_bai',        dh: 'dang_giao',   label: 'Đơn hàng gặp ngoại lệ vận chuyển trên GHN' },
        damage:                  { vc: 'that_bai',        dh: 'da_huy',      label: 'Kiện hàng gặp sự cố hư hỏng trong quá trình vận chuyển' },
        lost:                    { vc: 'that_bai',        dh: 'da_huy',      label: 'Kiện hàng thất lạc trên hệ thống GHN' }
    };
    return map[s] || null;
};

export default {
    getGHNCredentials,
    isGHNConfigured,
    resolveGHNAddress,
    createGHNOrder,
    getGHNOrderDetail,
    getGHNPrintUrl,
    cancelGHNOrder,
    mapGHNStatus
};
