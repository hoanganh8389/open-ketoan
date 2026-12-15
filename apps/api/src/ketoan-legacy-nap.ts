// @bizcity-layer P apps/api
// [2026-12-01 09:45 PM Johnny Chu - Chu Hoàng Anh] DOI-NGUON-0.7.7 — tệp nạp khu cách ly kế toán của lõi open-silk (sinh bằng codemod tools/doi-nguon/ketoan-0.7.mjs)
// Đổi nguồn lõi 0.7 (open-core tools/doi-nguon/ketoan-0.7.mjs, S004-W2-2): nạp kiểu bảng kế toán vào Database (khu cách ly ketoan-legacy).
import '@ketoan/legacy/db-types';
import '@ketoan/contracts'; // S004-W2-8: gói kế toán (= @bizcity/accounting-contracts) đăng ký luật nhắc / mã đầu vào / căn cứ VN vào lõi TRƯỚC mọi mã khác
import { installKetoanLegacy } from '@ketoan/legacy/index';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadItemTypesFile } from '@bizcity/platform/core/item-types';
import { registerItemStepEvent } from '@bizcity/platform/core/item-events';

installKetoanLegacy(); // vai / quyền, khoá open-pos okti_, cổng MASTERDATA, BOOK_MODE, bậc accounting_unit…

// [2026-12-10 05:04 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — UIF-KT-2 / U5 (tài liệu 72, docs/uif/10-THIET-KE-KT-2-3-4.md §6.1): nạp loại vật phẩm lúc khởi động — mọi đường khởi động (main, main-uar, cli, migrate, test) đi qua tệp này
/**
 * Nạp `bizcity.item-lifecycle.json` ở gốc repo vào sổ loại vật phẩm của lõi (R-STD-UIF-17) và khai loại sự kiện bước
 * `ketoan.item.stepped`, để người nhận chung (đối soát, hành trình, Trust) đăng ký được trước sự kiện đầu tiên (AC-6, Q-UIF-10).
 *
 * Loại là DỮ LIỆU: không SQL, không bảng theo loại (UIF-AT01). Gọi lại là vô hại (lõi bỏ qua loại đã nạp cùng nội dung);
 * đổi nội dung một loại mà không tăng `version` ⇒ CONFLICT từ lõi (R-STD-UIF-8) — đó là lỗi khai báo, phải dừng khởi động.
 *
 * `raw_material` chưa được khai (U4: chưa có loại DM20 và module sản xuất) — không khai cho đủ.
 */

/** Tiền tố module của chứng từ open-ketoan: sự kiện bước là `ketoan.item.stepped`, khoá loại `ketoan.*`. */
export const UIF_MODULE = 'ketoan';

/** Gốc repo — src/ và dist/ cùng độ sâu (apps/api/{src,dist}). */
export const KHAI_BAO_LOAI = path.join(fileURLToPath(new URL('../../../', import.meta.url)), 'bizcity.item-lifecycle.json');

/**
 * Đăng ký mọi loại của tệp khai (cha trước con) + loại sự kiện bước. Trả các khoá loại đã nạp.
 * Thiếu tệp ⇒ CẢNH BÁO (stderr, một dòng) và không nạp gì — không im lặng, không dừng khởi động: ảnh Docker `docker/api.Dockerfile`
 * chưa chép tệp này (tệp thuộc S046-17, đã ghi bàn giao) và mã nghiệp vụ chưa ghi qua `recordItemSteps` (U3). Khi U3 đưa đường ghi thật
 * qua cổng, thiếu tệp phải thành lỗi dừng khởi động. [2026-12-10 05:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — UIF-KT-2: thiếu tệp ⇒ cảnh báo thay vì dừng
 */
export function napLoaiVatPham(file: string = KHAI_BAO_LOAI): string[] {
  if (!existsSync(file)) {
    process.stderr.write(`[uif] CẢNH BÁO: thiếu ${path.basename(file)} — chưa nạp loại vật phẩm, chưa khai ${UIF_MODULE}.item.stepped (AC-6). Chép tệp khai vào gốc ứng dụng.\n`);
    return [];
  }
  const keys = loadItemTypesFile(file);
  registerItemStepEvent(UIF_MODULE);
  return keys;
}

napLoaiVatPham();
