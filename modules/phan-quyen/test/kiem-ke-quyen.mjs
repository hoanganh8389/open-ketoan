#!/usr/bin/env node
// [2026-12-21 10:05 PM Nguyễn Văn Thủy] HT12-CHUAN — P0-4: kiểm kê chức năng × khai báo quyền tái tạo được bằng lệnh (BAT-DAU 02) (đóng góp)
// [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — thay bằng cổng quyền scripts/cong-quyen.mjs (tệp quyền là nơi khai duy nhất); giữ tên lệnh cũ (đóng góp)
/** Lệnh cũ, chuyển sang cổng quyền: node scripts/cong-quyen.mjs (--kiem bỏ qua: cổng luôn thoát mã 1 khi có lỗi). */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/cong-quyen.mjs'), ...process.argv.slice(2).filter((a) => a !== '--kiem')], { cwd: ROOT, stdio: 'inherit' });
process.exit(r.status ?? 1);
