import StoreSetting from '../models/cauHinh.js';
import { translateTextToEn } from './translateToEn.js';

export const DEFAULT_PAUSE_MSG_VI = 'Hiện tại Châu Anh đang tạm ngưng nhận đặt hàng trực tuyến trên website. Quý khách vẫn có thể thoải mái tham khảo hình ảnh bộ sưu tập và liên hệ Hotline/Zalo 0354 717 445 để được hỗ trợ trực tiếp.';
export const DEFAULT_PAUSE_MSG_EN = 'Online ordering is temporarily paused on Châu Anh website. Feel free to browse our collection and contact Hotline/Zalo 0354 717 445 for direct assistance.';

let cachedState = {
    enabled: true,
    messageVi: DEFAULT_PAUSE_MSG_VI,
    messageEn: DEFAULT_PAUSE_MSG_EN,
    updatedAt: null,
    expiresAt: 0
};

/**
 * Đọc trạng thái cho phép đặt hàng hiện tại (có RAM cache 10s để không làm chậm tốc độ tải trang)
 */
export async function getOrderingState(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && now < cachedState.expiresAt) {
        return cachedState;
    }

    try {
        const doc = await StoreSetting.findById('store_ordering').lean();
        if (!doc) {
            cachedState = {
                enabled: true,
                messageVi: DEFAULT_PAUSE_MSG_VI,
                messageEn: DEFAULT_PAUSE_MSG_EN,
                updatedAt: null,
                expiresAt: now + 10000
            };
        } else {
            cachedState = {
                enabled: doc.ordering_enabled !== false,
                messageVi: (doc.pause_message_vi && doc.pause_message_vi.trim()) || DEFAULT_PAUSE_MSG_VI,
                messageEn: (doc.pause_message_en && doc.pause_message_en.trim()) || DEFAULT_PAUSE_MSG_EN,
                updatedAt: doc.updated_at || null,
                expiresAt: now + 10000
            };
        }
    } catch (err) {
        console.warn('⚠️ [StoreSetting] Lỗi đọc cấu hình đặt hàng:', err.message);
    }

    return cachedState;
}

/**
 * Cập nhật trạng thái bật / tắt nhận đặt hàng trên toàn cửa hàng (lưu MongoDB & làm mới RAM tức thì)
 */
export async function setOrderingState({ enabled, customMessageVi = '', updatedBy = 'Admin AI' } = {}) {
    const nextEnabled = Boolean(enabled);
    const cleanCustomVi = String(customMessageVi || '').trim();
    const finalMsgVi = nextEnabled
        ? DEFAULT_PAUSE_MSG_VI
        : (cleanCustomVi || DEFAULT_PAUSE_MSG_VI);

    let finalMsgEn = DEFAULT_PAUSE_MSG_EN;
    if (!nextEnabled && cleanCustomVi) {
        const translated = await translateTextToEn(cleanCustomVi).catch(() => '');
        if (translated) finalMsgEn = translated;
    }

    const nowDate = new Date();
    await StoreSetting.findOneAndUpdate(
        { _id: 'store_ordering' },
        {
            $set: {
                ordering_enabled: nextEnabled,
                pause_message_vi: finalMsgVi,
                pause_message_en: finalMsgEn,
                updated_by: updatedBy,
                updated_at: nowDate
            }
        },
        { upsert: true, new: true }
    );

    cachedState = {
        enabled: nextEnabled,
        messageVi: finalMsgVi,
        messageEn: finalMsgEn,
        updatedAt: nowDate,
        expiresAt: Date.now() + 10000
    };

    return cachedState;
}
