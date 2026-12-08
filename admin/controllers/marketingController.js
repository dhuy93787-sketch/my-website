import Product from '../../models/sanPham.js';
import Order from '../../models/donHang.js';


// ==========================================
// BỘ ĐIỀU KHIỂN TIẾP THỊ & XU HƯỚNG QUẢNG CÁO (MARKETING & ADS)
// ==========================================
export const getMarketing = async (req, res) => {
    try {
        const monthFilter = req.query.month || new Date().toISOString().slice(0, 7);
        const period = Math.min(24, Math.max(3, parseInt(req.query.period) || 6));
        const chartMode = req.query.mode || 'monthly';

        const startMonthDate = new Date(`${monthFilter}-01T00:00:00.000Z`);
        const nextMonthDate = new Date(startMonthDate);
        nextMonthDate.setMonth(nextMonthDate.getMonth() + 1);

        const prevMonthDate = new Date(startMonthDate);
        prevMonthDate.setMonth(prevMonthDate.getMonth() - 1);

        const [currentMonthOrders, prevMonthOrders, allProducts] = await Promise.all([
            Order.find({
                created_at: { $gte: startMonthDate, $lt: nextMonthDate },
                trang_thai_donhang: { $nin: ['da_huy', 'hoan_tra'] }
            }).lean(),
            Order.find({
                created_at: { $gte: prevMonthDate, $lt: startMonthDate },
                trang_thai_donhang: { $nin: ['da_huy', 'hoan_tra'] }
            }).lean(),
            Product.find({}).lean()
        ]);

        const productStats = {};
        allProducts.forEach(p => {
            productStats[p._id.toString()] = {
                id: p._id,
                ten_sanpham: p.ten_sanpham,
                slug: p.slug,
                gia: Number(p.gia) || 0,
                gia_nhap: Number(p.gia_nhap) || 0,
                hinh_anh: p.hinh_anh,
                ton_kho: Number(p.so_luong_tong) || 0,
                chat_lieu: p.chat_lieu || 'Vải cao cấp',
                mau_sac: p.mau_sac || 'Đen',
                da_ban: 0,
                da_ban_thang_truoc: 0,
                doanh_thu: 0,
                loi_nhuan: 0
            };
        });

        let totalRevenue = 0;
        let totalProfit = 0;
        let totalItemsSold = 0;

        currentMonthOrders.forEach(ord => {
            if (Array.isArray(ord.san_pham)) {
                ord.san_pham.forEach(item => {
                    const pid = item.sanpham_id?.toString();
                    const qty = Number(item.so_luong) || 0;
                    const price = Number(item.don_gia) || 0;
                    const lineTotal = Number(item.thanh_tien) || (price * qty);

                    if (productStats[pid]) {
                        const cost = productStats[pid].gia_nhap;
                        productStats[pid].da_ban += qty;
                        productStats[pid].doanh_thu += lineTotal;
                        productStats[pid].loi_nhuan += (price - cost) * qty;
                    }

                    totalRevenue += lineTotal;
                    totalItemsSold += qty;
                });
            }
        });

        prevMonthOrders.forEach(ord => {
            if (Array.isArray(ord.san_pham)) {
                ord.san_pham.forEach(item => {
                    const pid = item.sanpham_id?.toString();
                    const qty = Number(item.so_luong) || 0;
                    if (productStats[pid]) {
                        productStats[pid].da_ban_thang_truoc += qty;
                    }
                });
            }
        });

        const topProductsList = Object.values(productStats).map(p => {
            const growth = p.da_ban_thang_truoc > 0
                ? Math.round(((p.da_ban - p.da_ban_thang_truoc) / p.da_ban_thang_truoc) * 1000) / 10
                : (p.da_ban > 0 ? 100 : 0);

            const margin = p.gia > 0
                ? Math.round(((p.gia - p.gia_nhap) / p.gia) * 1000) / 10
                : 0;

            let adTag = 'COLD_START';
            let adTagLabel = 'Flash Sale / Khuyến mãi 🏷️';
            let adTagClass = 'bg-slate-500/10 text-slate-700 border-slate-300/40';
            let adScore = 60;
            let adAdvice = 'Sản phẩm có tồn kho, nên chạy combo hoặc giảm giá nhẹ 10-15% để kích cầu bán kèm.';

            if (p.da_ban >= 5 && p.ton_kho >= 10 && margin >= 30) {
                adTag = 'SCALE_ADS';
                adTagLabel = 'Khuyên chạy Ads mạnh 🚀';
                adTagClass = 'bg-emerald-500/10 text-emerald-600 border-emerald-300/40';
                adScore = 95;
                adAdvice = 'Mẫu bán chạy, kho còn đủ và biên lợi nhuận cao. Hãy tăng 30-50% ngân sách quảng cáo TikTok & Facebook.';
            } else if (p.da_ban >= 5 && p.ton_kho < 10) {
                adTag = 'LOW_STOCK';
                adTagLabel = 'Sắp hết kho - Cần nhập hàng ⚠️';
                adTagClass = 'bg-amber-500/10 text-amber-600 border-amber-300/40';
                adScore = 75;
                adAdvice = `Mẫu này đang Hot nhưng tồn kho chỉ còn ${p.ton_kho} cái. Nên nhập thêm kho ngay trước khi vít ngân sách!`;
            } else if (margin >= 45 && p.ton_kho >= 15) {
                adTag = 'HIGH_MARGIN';
                adTagLabel = 'Biên lãi cao - Chạy Chuyển đổi 💎';
                adTagClass = 'bg-indigo-500/10 text-indigo-600 border-indigo-300/40';
                adScore = 88;
                adAdvice = `Biên lãi lên tới ${margin}%. Thích hợp chạy Google Ads Shopping hoặc Facebook Ads Conversion.`;
            } else if (growth > 0 || p.da_ban > 0) {
                adTag = 'POTENTIAL';
                adTagLabel = 'Mẫu tiềm năng mới ✨';
                adTagClass = 'bg-purple-500/10 text-purple-600 border-purple-300/40';
                adScore = 82;
                adAdvice = 'Có xu hướng tăng trưởng tốt. Chạy thử nghiệm A/B Testing 100k-200k/ngày để kiểm tra tệp khách hàng.';
            }

            return {
                ...p,
                ty_le_tang_truong: growth,
                bien_loi_nhuan: margin,
                ad_tag: adTag,
                ad_tag_label: adTagLabel,
                ad_tag_class: adTagClass,
                ad_score: adScore,
                ad_advice: adAdvice
            };
        }).sort((a, b) => b.da_ban - a.da_ban || b.doanh_thu - a.doanh_thu);

        const VIETNAMESE_PROVINCES = [
            'TP. Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Bình Dương', 'Đồng Nai', 'Cần Thơ', 'Hải Phòng',
            'An Giang', 'Bà Rịa - Vũng Tàu', 'Bắc Giang', 'Bắc Kạn', 'Bạc Liêu', 'Bắc Ninh',
            'Bến Tre', 'Bình Định', 'Bình Phước', 'Bình Thuận', 'Cà Mau', 'Cao Bằng',
            'Đắk Lắk', 'Đắk Nông', 'Điện Biên', 'Đồng Tháp', 'Gia Lai', 'Hà Giang',
            'Hà Nam', 'Hà Tĩnh', 'Hải Dương', 'Hậu Giang', 'Hòa Bình', 'Hưng Yên',
            'Khánh Hòa', 'Kiên Giang', 'Kon Tum', 'Lai Châu', 'Lâm Đồng', 'Lạng Sơn',
            'Lào Cai', 'Long An', 'Nam Định', 'Nghệ An', 'Ninh Bình', 'Ninh Thuận',
            'Phú Thọ', 'Phú Yên', 'Quảng Bình', 'Quảng Nam', 'Quảng Ngãi', 'Quảng Ninh',
            'Quảng Trị', 'Sóc Trăng', 'Sơn La', 'Tây Ninh', 'Thái Bình', 'Thái Nguyên',
            'Thanh Hóa', 'Thừa Thiên Huế', 'Tiền Giang', 'Trà Vinh', 'Tuyên Quang',
            'Vĩnh Long', 'Vĩnh Phúc', 'Yên Bái'
        ];

        // Hàm chuẩn hóa và chỉ nhận diện đúng 63 tỉnh thành Việt Nam
        function resolveVietnameseProvince(rawProv, rawAddress) {
            const cleanStr = (s) => (s || '').toString().trim();
            const provInput = cleanStr(rawProv);
            const addrInput = cleanStr(rawAddress);

            // Bỏ qua các giá trị không hợp lệ hoặc 'Khác'
            if (/^(khác|tỉnh khác|other|khac|tinh khac)$/i.test(provInput)) return null;

            // 1. Ưu tiên lấy từ trường tinh_thanh do người mua chọn/nhập
            if (provInput) {
                // Khớp chính xác tên tỉnh
                const directMatch = VIETNAMESE_PROVINCES.find(p => p.toLowerCase() === provInput.toLowerCase());
                if (directMatch) return directMatch;

                // Chuẩn hóa các đô thị trực thuộc TW và tỉnh phổ biến
                if (/Hồ Chí Minh|TP\.?HCM|Sài Gòn|Saigon/i.test(provInput)) return 'TP. Hồ Chí Minh';
                if (/Hà Nội|Ha Noi/i.test(provInput)) return 'Hà Nội';
                if (/Đà Nẵng|Da Nang/i.test(provInput)) return 'Đà Nẵng';
                if (/Hải Phòng|Hai Phong/i.test(provInput)) return 'Hải Phòng';
                if (/Cần Thơ|Can Tho/i.test(provInput)) return 'Cần Thơ';
                if (/Bình Dương|Binh Duong/i.test(provInput)) return 'Bình Dương';
                if (/Đồng Nai|Dong Nai/i.test(provInput)) return 'Đồng Nai';
                if (/Bà Rịa\s*[-–]?\s*Vũng Tàu/i.test(provInput)) return 'Bà Rịa - Vũng Tàu';
                if (/Thừa Thiên\s*[-–]?\s*Huế/i.test(provInput)) return 'Thừa Thiên Huế';

                // Bỏ tiền tố "Tỉnh", "Thành phố", "TP." và đối chiếu
                const stripped = provInput.replace(/^(Tỉnh|Thành phố|TP\.?)\s+/i, '').trim().toLowerCase();
                const matched = VIETNAMESE_PROVINCES.find(p => {
                    const pClean = p.replace(/^(Tỉnh|Thành phố|TP\.?)\s+/i, '').trim().toLowerCase();
                    return pClean === stripped || pClean.includes(stripped) || stripped.includes(pClean);
                });
                if (matched) return matched;
            }

            // 2. Fallback tìm tỉnh thành trong chuỗi địa chỉ (cho đơn hàng cũ)
            if (addrInput) {
                if (/Hồ Chí Minh|TP\.?HCM|Sài Gòn|Saigon/i.test(addrInput)) return 'TP. Hồ Chí Minh';
                if (/Hà Nội|Ha Noi/i.test(addrInput)) return 'Hà Nội';
                if (/Đà Nẵng|Da Nang/i.test(addrInput)) return 'Đà Nẵng';
                if (/Hải Phòng|Hai Phong/i.test(addrInput)) return 'Hải Phòng';
                if (/Cần Thơ|Can Tho/i.test(addrInput)) return 'Cần Thơ';
                if (/Bình Dương|Binh Duong/i.test(addrInput)) return 'Bình Dương';
                if (/Đồng Nai|Dong Nai/i.test(addrInput)) return 'Đồng Nai';
                if (/Bà Rịa\s*[-–]?\s*Vũng Tàu/i.test(addrInput)) return 'Bà Rịa - Vũng Tàu';
                if (/Thừa Thiên\s*[-–]?\s*Huế/i.test(addrInput)) return 'Thừa Thiên Huế';

                const matchedInAddr = VIETNAMESE_PROVINCES.find(p => {
                    const pClean = p.replace(/^(Tỉnh|Thành phố|TP\.?)\s+/i, '').trim().toLowerCase();
                    return addrInput.toLowerCase().includes(pClean);
                });
                if (matchedInAddr) return matchedInAddr;
            }

            // Không tìm thấy tỉnh thành Việt Nam hợp lệ -> LOẠI BỎ (trả về null, KHÔNG tạo 'Khác')
            return null;
        }

        const regionalMap = {};
        currentMonthOrders.forEach(ord => {
            const province = resolveVietnameseProvince(ord.tinh_thanh, ord.dia_chi);
            // LOẠI BỎ hoàn toàn: Chỉ lấy đúng tỉnh thành Việt Nam hợp lệ
            if (!province) return;

            if (!regionalMap[province]) {
                regionalMap[province] = { province, order_count: 0, revenue: 0 };
            }
            regionalMap[province].order_count++;
            regionalMap[province].revenue += Number(ord.tong_thanh_toan) || 0;
        });

        // Tính tổng doanh thu của các tỉnh thành Việt Nam hợp lệ
        const totalRegionalRevenue = Object.values(regionalMap).reduce((sum, r) => sum + r.revenue, 0);

        // Tính tỷ trọng đóng góp và gợi ý phân bổ ngân sách Ads
        const baseRev = totalRegionalRevenue > 0 ? totalRegionalRevenue : totalRevenue;
        const regionalStats = Object.values(regionalMap)
            .map(reg => {
                const pct = baseRev > 0 ? ((reg.revenue / baseRev) * 100).toFixed(1) : 0;
                let adTargetAdvice = 'Mở rộng tiếp cận';
                let adBadgeClass = 'bg-slate-100 text-slate-700';

                if (pct >= 30) {
                    adTargetAdvice = '🎯 Thị trường trọng điểm (Tăng ngân sách Ads)';
                    adBadgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-300';
                } else if (pct >= 15) {
                    adTargetAdvice = '🚀 Tiềm năng cao (Đẩy mạnh Retargeting)';
                    adBadgeClass = 'bg-blue-100 text-blue-800 border-blue-300';
                } else if (reg.order_count >= 2) {
                    adTargetAdvice = '📈 Đang phát triển (Chạy Ads thử nghiệm)';
                    adBadgeClass = 'bg-amber-100 text-amber-800 border-amber-300';
                }

                return {
                    ...reg,
                    percentage: pct,
                    ad_advice: adTargetAdvice,
                    ad_badge: adBadgeClass
                };
            })
            .sort((a, b) => b.revenue - a.revenue);

        const chartData = await generateChartData(period, monthFilter, chartMode, topProductsList.slice(0, 5));

        // Dữ liệu Top 5 sản phẩm đề xuất chạy Ads cho biểu đồ cột ngang
        const top5AdsData = topProductsList.slice(0, 5).map((p, idx) => {
            let clean = (p.ten_sanpham || '').replace(/^(Nón kết|Nón|Mũ lưỡi trai|Mũ),?\s*/i, '').trim();
            if (clean.length > 22) clean = clean.slice(0, 22) + '...';
            const shortName = `[#${idx + 1}] ${clean}`;

            return {
                name: p.ten_sanpham,
                shortName,
                sold: p.da_ban || 0,
                stock: p.so_luong_tong || p.ton_kho || 0,
                revenue: p.doanh_thu || 0,
                score: p.ad_score || 0,
                tag: p.ad_tag_label || 'Khuyên chạy Ads',
                advice: p.ad_advice || '',
                color: ['#6E1423', '#6366f1', '#f59e0b', '#06b6d4', '#a855f7'][idx % 5]
            };
        });

        res.render('tiepThi', {
            title: 'Châu Anh Admin — Marketing & Ads Trends Studio',
            activeTab: 'marketing',
            monthFilter,
            period,
            chartMode,
            summary: {
                totalRevenue,
                totalProfit: topProductsList.reduce((s, p) => s + p.loi_nhuan, 0),
                totalItemsSold,
                totalOrders: currentMonthOrders.length,
                avgOrderValue: currentMonthOrders.length > 0 ? Math.round(totalRevenue / currentMonthOrders.length) : 0
            },
            topProducts: topProductsList.slice(0, 15),
            regionalStats,
            trendChartData: chartData,
            top5AdsData
        });
    } catch (error) {
        console.error('Error loading marketing studio:', error);
        res.status(500).send('Lỗi tải dữ liệu Marketing & Ads: ' + error.message);
    }
};

export const getMarketingChartAjax = async (req, res) => {
    try {
        const monthFilter = req.query.month || new Date().toISOString().slice(0, 7);
        const period = Math.min(24, Math.max(3, parseInt(req.query.period) || 6));
        const chartMode = req.query.mode || 'monthly';

        const topProducts = await Product.find({}).limit(5).lean();
        const chartData = await generateChartData(period, monthFilter, chartMode, topProducts);

        res.json({ status: 'success', chart_data: chartData });
    } catch (error) {
        res.status(500).json({ status: 'error', message: error.message });
    }
};

/**
 * Sinh dữ liệu Biểu Đồ Kết Hợp (Combo Chart: Cột Doanh Thu + Đường Sản Lượng)
/**
 * Sinh cấu trúc dữ liệu Biểu Đồ Cột Sản Lượng Theo Từng Thiết Kế Đã Bán
 * - CHỈ NHỮNG SẢN PHẨM ĐÃ CÓ ĐƠN BÁN (> 0 chiếc) MỚI XUẤT HIỆN CỘT
 * - Sản phẩm chưa bán sẽ không xuất hiện cho đến khi có đơn hàng thực tế
 */
async function generateChartData(period, endMonth, mode) {
    const productPalette = [
        { bg: 'rgba(110, 20, 35, 0.88)', border: '#540C18' },  // Emerald (#1)
        { bg: 'rgba(99, 102, 241, 0.88)', border: '#4f46e5' },  // Indigo (#2)
        { bg: 'rgba(245, 158, 11, 0.88)', border: '#d97706' },  // Amber (#3)
        { bg: 'rgba(6, 182, 212, 0.88)', border: '#0891b2' },   // Cyan (#4)
        { bg: 'rgba(168, 85, 247, 0.88)', border: '#9333ea' },  // Purple (#5)
        { bg: 'rgba(239, 68, 68, 0.88)', border: '#dc2626' },   // Rose (#6)
        { bg: 'rgba(59, 130, 246, 0.88)', border: '#2563eb' },  // Blue (#7)
        { bg: 'rgba(234, 88, 12, 0.88)', border: '#c2410c' }   // Orange (#8)
    ];

    function formatShortName(fullName) {
        let clean = (fullName || '').replace(/^(Nón kết|Nón|Mũ lưỡi trai|Mũ),?\s*/i, '').trim();
        if (clean.length > 20) clean = clean.slice(0, 20) + '...';
        return clean;
    }

    if (mode === 'daily') {
        const [year, month] = endMonth.split('-').map(Number);
        const daysInMonth = new Date(year, month, 0).getDate();
        const labels = [];
        const dateList = [];

        for (let d = 1; d <= daysInMonth; d++) {
            const dayStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            labels.push(`${d}/${month}`);
            dateList.push(dayStr);
        }

        const startDate = new Date(`${dateList[0]}T00:00:00.000Z`);
        const endDate = new Date(`${dateList[dateList.length - 1]}T23:59:59.999Z`);

        const orders = await Order.find({
            created_at: { $gte: startDate, $lte: endDate },
            trang_thai_donhang: { $nin: ['da_huy', 'hoan_tra'] }
        }).lean();

        // 1. Quét đơn để tìm CHÍNH XÁC những sản phẩm ĐÃ TỪNG BÁN trong kỳ
        const productSalesMap = {};
        orders.forEach(o => {
            (o.san_pham || []).forEach(item => {
                const pid = (item.sanpham_id || item.ten_sanpham).toString();
                const qty = Number(item.so_luong) || 0;
                if (qty > 0) {
                    if (!productSalesMap[pid]) {
                        productSalesMap[pid] = {
                            id: pid,
                            fullName: item.ten_sanpham,
                            totalSold: 0
                        };
                    }
                    productSalesMap[pid].totalSold += qty;
                }
            });
        });

        // Chỉ lấy sản phẩm có bán (> 0)
        const activeProducts = Object.values(productSalesMap).sort((a, b) => b.totalSold - a.totalSold);

        // Tạo dataset riêng cho từng sản phẩm đã bán
        const datasets = activeProducts.map((p, idx) => {
            const color = productPalette[idx % productPalette.length];
            const data = dateList.map(dateStr => {
                let count = 0;
                orders.forEach(o => {
                    const orderDate = new Date(o.created_at).toISOString().slice(0, 10);
                    if (orderDate === dateStr && Array.isArray(o.san_pham)) {
                        o.san_pham.forEach(item => {
                            const pid = (item.sanpham_id || item.ten_sanpham).toString();
                            if (pid === p.id) {
                                count += Number(item.so_luong) || 0;
                            }
                        });
                    }
                });
                return count;
            });

            return {
                type: 'bar',
                label: formatShortName(p.fullName),
                fullName: p.fullName,
                data,
                backgroundColor: color.bg,
                borderColor: color.border,
                borderWidth: 1.5,
                borderRadius: 4,
                borderSkipped: false,
                maxBarThickness: 16
            };
        });

        const totals = dateList.map(dateStr => {
            let total = 0;
            orders.forEach(o => {
                const orderDate = new Date(o.created_at).toISOString().slice(0, 10);
                if (orderDate === dateStr && Array.isArray(o.san_pham)) {
                    o.san_pham.forEach(item => { total += Number(item.so_luong) || 0; });
                }
            });
            return total;
        });

        return { labels, datasets, totals, activeCount: activeProducts.length };
    } else {
        const monthList = [];
        for (let i = period - 1; i >= 0; i--) {
            const d = new Date(`${endMonth}-01T00:00:00.000Z`);
            d.setMonth(d.getMonth() - i);
            monthList.push(d.toISOString().slice(0, 7));
        }

        const startDate = new Date(`${monthList[0]}-01T00:00:00.000Z`);
        const endMonthLastDay = new Date(`${monthList[monthList.length - 1]}-01T00:00:00.000Z`);
        endMonthLastDay.setMonth(endMonthLastDay.getMonth() + 1);

        const orders = await Order.find({
            created_at: { $gte: startDate, $lt: endMonthLastDay },
            trang_thai_donhang: { $nin: ['da_huy', 'hoan_tra'] }
        }).lean();

        const labels = monthList.map(m => {
            const [y, mon] = m.split('-');
            return `Tháng ${mon}/${y}`;
        });

        // 1. Quét đơn để tìm CHÍNH XÁC những sản phẩm ĐÃ TỪNG BÁN trong kỳ
        const productSalesMap = {};
        orders.forEach(o => {
            (o.san_pham || []).forEach(item => {
                const pid = (item.sanpham_id || item.ten_sanpham).toString();
                const qty = Number(item.so_luong) || 0;
                if (qty > 0) {
                    if (!productSalesMap[pid]) {
                        productSalesMap[pid] = {
                            id: pid,
                            fullName: item.ten_sanpham,
                            totalSold: 0
                        };
                    }
                    productSalesMap[pid].totalSold += qty;
                }
            });
        });

        // Chỉ lấy sản phẩm có bán (> 0 chiếc)
        const activeProducts = Object.values(productSalesMap).sort((a, b) => b.totalSold - a.totalSold);

        // Tạo dataset cột nhỏ cho từng sản phẩm đã bán
        const datasets = activeProducts.map((p, idx) => {
            const color = productPalette[idx % productPalette.length];
            const data = monthList.map(monthStr => {
                let count = 0;
                orders.forEach(o => {
                    const orderMonth = new Date(o.created_at).toISOString().slice(0, 7);
                    if (orderMonth === monthStr && Array.isArray(o.san_pham)) {
                        o.san_pham.forEach(item => {
                            const pid = (item.sanpham_id || item.ten_sanpham).toString();
                            if (pid === p.id) {
                                count += Number(item.so_luong) || 0;
                            }
                        });
                    }
                });
                return count;
            });

            return {
                type: 'bar',
                label: formatShortName(p.fullName),
                fullName: p.fullName,
                data,
                backgroundColor: color.bg,
                borderColor: color.border,
                borderWidth: 1.5,
                borderRadius: 5,
                borderSkipped: false,
                maxBarThickness: 22
            };
        });

        const totals = monthList.map(monthStr => {
            let total = 0;
            orders.forEach(o => {
                const orderMonth = new Date(o.created_at).toISOString().slice(0, 7);
                if (orderMonth === monthStr && Array.isArray(o.san_pham)) {
                    o.san_pham.forEach(item => { total += Number(item.so_luong) || 0; });
                }
            });
            return total;
        });

        return { labels, datasets, totals, activeCount: activeProducts.length };
    }
}
