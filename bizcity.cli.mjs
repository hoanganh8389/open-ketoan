// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-13 01:17 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-7: lệnh kế toán cắm vào CLI lõi `bizcity` (ADR-0014 D3)
/**
 * CLI lõi chỉ đưa cho lệnh app tham số vị trí và tự in kết quả; các lệnh kế toán tự đọc cờ, tự in và tự đặt mã thoát.
 * Vì vậy mỗi lệnh chuyển NGUYÊN tham số cho packages/cli/bin/bizcity.mjs — hành vi không đổi.
 * Lệnh trùng tên lệnh lõi (module new / check / list, migrate, doctor) đứng trong nhóm `ketoan`.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./packages/cli/bin/bizcity.mjs', import.meta.url));

function run() {
  const r = spawnSync(process.execPath, [SCRIPT, ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

export const commands = Object.fromEntries([
  ['ketoan help', 'lệnh kế toán của open-ketoan (danh sách)'],
  ['ketoan module new', 'tạo phân hệ mới theo khung open-ketoan'],
  ['ketoan module check', 'kiểm một phân hệ: luật module + kế toán + kiểu + test'],
  ['ketoan module list', 'phân hệ SDK trong modules/'],
  ['ketoan migrate', 'migration Core + phân hệ của open-ketoan'],
  ['ketoan doctor', 'kiểm môi trường open-ketoan'],
  ['module accounting-check', 'kiểm kế toán tĩnh của một phân hệ'],
  ['site create', 'site: create'],
  ['site list', 'site: list'],
  ['site key-create', 'site: key-create'],
  ['site migrate', 'site: migrate'],
  ['site backup', 'site: backup'],
  ['site backups', 'site: backups'],
  ['site backup-import', 'site: backup-import'],
  ['site restore', 'site: restore'],
  ['ledger verify', 'kiểm sổ cái'],
  ['evidence verify', 'kiểm chuỗi bằng chứng'],
  ['event check', 'kiểm một tệp chứng từ'],
  ['flow check', 'kiểm luồng một mặt hàng theo kỳ'],
  ['explain', 'giải thích mã lỗi kế toán'],
  ['library list', 'thư viện dùng chung: list'],
  ['library search', 'thư viện dùng chung: search'],
  ['library check', 'thư viện dùng chung: check'],
  ['library new', 'thư viện dùng chung: new'],
  ['library diff', 'thư viện dùng chung: diff'],
  ['skills install', 'chép skill kế toán sang app khác'],
].map(([name, describe]) => [name, { describe, run }]));
