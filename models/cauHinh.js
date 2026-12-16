import mongoose from 'mongoose';

/**
 * Schema Cấu Hình Cửa Hàng (Store Settings)
 * Lưu trữ bền vững trạng thái bật/tắt nhận đặt hàng trực tuyến & thông báo hiển thị cho khách
 */
const storeSettingSchema = new mongoose.Schema({
    _id: { type: String, default: 'store_ordering' },
    ordering_enabled: { type: Boolean, default: true },
    pause_message_vi: { type: String, default: '' },
    pause_message_en: { type: String, default: '' },
    updated_by: { type: String, default: 'Admin Châu Anh' },
    updated_at: { type: Date, default: Date.now }
}, {
    collection: 'cauhinh',
    timestamps: false
});

const StoreSetting = mongoose.model('StoreSetting', storeSettingSchema);
export default StoreSetting;
