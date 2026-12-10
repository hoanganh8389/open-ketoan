// @bizcity-layer P apps/api
// [2026-12-10 04:48 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — UIF-KT-2 / U5 (tài liệu 72, docs/uif/10-THIET-KE-KT-2-3-4.md §6.1): nạp loại vật phẩm lúc khởi động
/**
 * Nạp `bizcity.item-lifecycle.json` ở gốc repo vào sổ loại vật phẩm của lõi (R-STD-UIF-17) và khai loại sự kiện bước
 * `ketoan.item.stepped`, để người nhận chung (đối soát, hành trình, Trust) đăng ký được trước sự kiện đầu tiên (AC-6, Q-UIF-10).
 *
 * Loại là DỮ LIỆU: không SQL, không bảng theo loại (UIF-AT01). Gọi lại là vô hại (lõi bỏ qua loại đã nạp cùng nội dung);
 * đổi nội dung một loại mà không tăng `version` ⇒ CONFLICT từ lõi (R-STD-UIF-8) — đó là lỗi khai báo, phải dừng khởi động.
 *
 * `raw_material` chưa được khai (U4: chưa có loại DM20 và module sản xuất) — không khai cho đủ.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadItemTypesFile } from '@bizcity/platform/core/item-types';
import { registerItemStepEvent } from '@bizcity/platform/core/item-events';

/** Tiền tố module của chứng từ open-ketoan: sự kiện bước là `ketoan.item.stepped`, khoá loại `ketoan.*`. */
export const UIF_MODULE = 'ketoan';

/** Gốc repo — src/ và dist/ cùng độ sâu (apps/api/{src,dist}/uif). */
export const KHAI_BAO_LOAI = path.join(fileURLToPath(new URL('../../../../', import.meta.url)), 'bizcity.item-lifecycle.json');

/** Đăng ký mọi loại của tệp khai (cha trước con) + loại sự kiện bước. Trả các khoá loại đã nạp. Thiếu tệp ⇒ lỗi (không im lặng chạy thiếu loại). */
export function napLoaiVatPham(file: string = KHAI_BAO_LOAI): string[] {
  if (!existsSync(file)) throw new Error(`Thiếu khai báo loại vật phẩm ${file} (bizcity_item_lifecycle_app@1, R-STD-UIF-17)`);
  const keys = loadItemTypesFile(file);
  registerItemStepEvent(UIF_MODULE);
  return keys;
}
