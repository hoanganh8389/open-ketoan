// @bizcity-layer D modules/mua-hang
// [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027: giá bán cố định tính từ giá mua NCC cao nhất ⇒ thêm / sửa / xoá dòng giá mua thì bảng giá tự động
// của các mã đó phải ghi lại. Mua hàng không import danh mục: app.ts gắn việc ghi lại vào đây (cùng kiểu registerAfterCostingHook) (đóng góp)
import type { Db } from '../../db/client.js';

/** Việc chạy sau khi giá mua NCC của các mã đổi (cùng giao dịch). */
export type SauGiaMuaHook = (trx: Db, tenantId: string, actor: string, skus: string[]) => Promise<unknown>;
let hook: SauGiaMuaHook | undefined;
export function registerAfterSupplierPriceHook(fn: SauGiaMuaHook | undefined): void { hook = fn; }

/** Gọi sau khi lưu / xoá giá mua; không có mã thì thôi. */
export async function sauGiaMua(trx: Db, tenantId: string, actor: string, skus: string[]): Promise<void> {
  const ma = [...new Set(skus.filter(Boolean))];
  if (hook && ma.length) await hook(trx, tenantId, actor, ma);
}
