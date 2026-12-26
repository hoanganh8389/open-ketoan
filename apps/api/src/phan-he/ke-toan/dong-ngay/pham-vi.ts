// @bizcity-layer D modules/ke-toan
// [2026-12-24 02:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — phạm vi Store Day theo MỘT cờ (chủ chốt 24/12, STORE-DAY §7 dòng 1): chế độ ghi sổ POS
/**
 * Một cờ: `bizcity.pos.posting_mode` (tenants.settings.pos.posting_mode). Không đặt / 'chot-ngay' ⇒ Store Day áp cho chứng từ `pos:`;
 * 'ngay' ⇒ không áp. Cửa hàng ngoại lệ ghi ngay (`posting_now_shops`) vẫn đóng ngày nhưng không qua lần chuyển (§7 dòng 10).
 * Đọc thẳng cài đặt đơn vị như Kernel đọc chế độ định khoản (core/posting-modes.ts), không qua module POS.
 *
 * ĐĂNG KÝ vào Kernel (`registerStoreDayScope(posStoreDayScope)`) chỉ sau khi Lane 2 đổi `chotNgay` sang lần chuyển (BL-30-CONG-GHI-SO §8 bước 3).
 * Đăng ký sớm thì POS chốt ngày bị cổng giữ mà `chotNgay` cũ lại đánh dấu đã ghi.
 */
import { sql } from 'kysely';
import type { Db } from '../../../db/client.js';
import type { StoreDayScope } from '@ketoan/kernel';

const shopList = (v: unknown): string[] =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\s,;]+/) : []).map((x) => String(x).trim()).filter(Boolean);

export async function posStoreDayScope(trx: Db, tenantId: string): Promise<StoreDayScope | null> {
  const r = (await sql<{ pos: { posting_mode?: unknown; posting_now_shops?: unknown } | null }>`
    SELECT settings->'pos' AS pos FROM tenants WHERE id = ${tenantId}`.execute(trx)).rows[0];
  if (r?.pos?.posting_mode === 'ngay') return null;
  return { prefixes: ['pos:'], exceptBranches: shopList(r?.pos?.posting_now_shops) };
}
