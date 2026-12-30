// [2026-12-23 11:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-139: lệnh đọc hẹp cài đặt bán hàng cho cầu nối website (đóng góp)
/**
 * GET /api/v1/m/pos/sale-settings — cầu nối website (khoá cài đặt website, phạm vi `documents:write`) đọc cài đặt bán hàng BH17 mà website
 * cần (hạn trả, trả khác shop, công tắc máy bán) mà không phải mang quyền quản trị `pos:report` (NT-BH-139).
 *
 * Chỉ trả 11 khoá an toàn `SAFE_SALE_SETTING_KEYS`, cùng khuôn `{ values, keys }` với `pos.admin.settings` (cầu nối băm hai đường như nhau).
 * Không trả kho, lý do két, chế độ ghi sổ, logo / website hoá đơn… Đọc: giá trị đang áp của đơn vị (theo khoá API), chưa đặt = mặc định.
 * Lỗi: chỉ lỗi quyền của lõi (403 khi khoá / phiên thiếu `pos:settings-read`). Không ghi, không sự kiện.
 */
import { defineAction, z } from '@bizcity/module-sdk';
import { POS_SETTING_KEYS, posSettings, type PosSettings } from '../settings.js';

/** Khoá cài đặt bán hàng website được đọc (khớp SAFE_VALUES + FEATURES của cầu nối, class-tgs-acc-masterdata-sync.php). */
export const SAFE_SALE_SETTING_KEYS = [
  'returnDays', 'returnDaysByShop', 'returnCrossShop', 'returnCrossShopOffShops',
  'featureCustomerEdit', 'featureStockOthers', 'featureManualPromoAll', 'featureSellOnCredit', 'featureOnlineOrders', 'featureInvoiceHold', 'featureShipCollect',
] as const satisfies readonly (keyof PosSettings & keyof typeof POS_SETTING_KEYS)[];

export default defineAction({
  id: 'pos.settings.read', title: 'Cài đặt bán hàng cho website (đọc hẹp)', tags: ['Quản trị bán lẻ'],
  permission: 'pos:settings-read', effect: 'read', idempotency: 'none',
  errors: [],
  input: z.object({}),
  output: z.object({ values: z.record(z.string(), z.unknown()), keys: z.record(z.string(), z.string()) }),
  expose: { http: { method: 'GET', path: '/sale-settings' }, mcp: false, ai: 'deny' },
  handler: async (ctx) => {
    const all = await posSettings(ctx);
    const values: Record<string, unknown> = {};
    const keys: Record<string, string> = {};
    for (const k of SAFE_SALE_SETTING_KEYS) {
      values[k] = all[k];
      keys[k] = POS_SETTING_KEYS[k];
    }
    return { values, keys };
  },
});
