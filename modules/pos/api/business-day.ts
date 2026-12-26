// [2026-12-26 05:40 PM Johnny Chu - Chu Hoàng Anh] L2-H9-NOI — nối mốc cắt ngày theo cửa hàng vào POS (BL-30 · L1-C18; chủ 26/12: lane 1 làm luôn)
/**
 * NGÀY KINH DOANH của một cửa hàng lúc này, theo mốc cắt ngày đã cấu hình.
 *   - Mốc chung: `bizcity.pos.day_cutoff` (HH:MM, mặc định 00:00). Mốc riêng: `bizcity.pos.day_cutoff_by_shop` ("<mã>=HH:MM").
 *   - Hai khoá ở bậc đơn vị như các khoá "theo cửa hàng" khác của POS (vd return_days_by_shop): `ctx.settings.get` của lõi
 *     chưa đọc được bậc chi nhánh, và thu ngân chỉ có `pos:sell` nên không gọi được `core.settings.get`. Đổi mốc vẫn ghi phiên bản có lịch sử.
 *   - Công thức ở `domain/day-cutoff.ts` (L2-H9 của Võ Hoàng): giờ Việt Nam cố định +07:00 trừ mốc cắt.
 *   - Mốc sai khuôn ⇒ lỗi rõ cho cửa hàng đó (ngày chứng từ ảnh hưởng ghi sổ), không lặng lẽ về 00:00.
 */
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { businessDateAt, dayCutoffMinutes, DAY_CUTOFF_DEFAULT } from './domain/day-cutoff.js';
import { parseWarehouseMap } from './domain/returns.js';

export const DAY_CUTOFF_KEYS = { company: 'bizcity.pos.day_cutoff', byShop: 'bizcity.pos.day_cutoff_by_shop' } as const;

/** Mốc cắt của cửa hàng: khai riêng thì lấy riêng, không thì mốc chung. Hàm thuần (đọc giá trị cài đặt đã lấy). */
export function cutoffOf(company: unknown, byShop: unknown, branchCode: string): string {
  const own = parseWarehouseMap(byShop).get(branchCode);
  const v = own ?? (typeof company === 'string' && company.trim() ? company.trim() : DAY_CUTOFF_DEFAULT);
  dayCutoffMinutes(v); // sai khuôn ⇒ RangeError
  return v;
}

/** Đọc hai khoá mốc cắt (ngoài giao dịch module, như posSettings). */
export async function dayCutoffSettings(ctx: Pick<ActionContext, 'settings'>): Promise<{ company: unknown; byShop: unknown }> {
  const [company, byShop] = await Promise.all([ctx.settings.get<unknown>(DAY_CUTOFF_KEYS.company), ctx.settings.get<unknown>(DAY_CUTOFF_KEYS.byShop)]);
  return { company, byShop };
}

/** Mốc cắt và ngày kinh doanh của cửa hàng `branchCode` tại thời điểm `at` (mặc định bây giờ). */
export function businessDayOf(s: { company: unknown; byShop: unknown }, branchCode: string, at: Date | number = Date.now()): { cutoff: string; date: string } {
  let cutoff: string;
  try {
    cutoff = cutoffOf(s.company, s.byShop, branchCode);
  } catch (e) {
    throw Errors.validation(`Mốc cắt ngày của cửa hàng ${branchCode}: ${(e as Error).message} — sửa ở Cấu hình hệ thống (${DAY_CUTOFF_KEYS.byShop} / ${DAY_CUTOFF_KEYS.company})`,
      { reason: 'POS_DAY_CUTOFF_INVALID', branchCode });
  }
  return { cutoff, date: businessDateAt(at, cutoff) };
}
