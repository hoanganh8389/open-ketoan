#!/usr/bin/env node
// [2026-12-08 08:32 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-18 (NT-UAR-5): kiểm một bộ phát hành Open-Kế Toán — tệp đủ và khớp SHA256SUMS, manifest khớp tệp,
//   bộ cài đủ tệp (compose không còn build:), image ID trong bản lưu khớp manifest, SBOM đọc được (trong repo: đủ mọi gói chạy thật của package-lock.json).
//   node scripts/phat-hanh/kiem-goi.mjs <thư mục> [--json] [--khong-lock] [--bo-anh]   ⇒ thoát 0 đạt · 1 có lỗi (liệt kê) · 2 dùng sai
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkRelease } from './lib.mjs';

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--'));
if (!dir || !existsSync(dir)) { console.error('Dùng: node scripts/phat-hanh/kiem-goi.mjs <thư mục bộ phát hành> [--json] [--khong-lock] [--bo-anh]'); process.exit(2); }
const lockFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../package-lock.json');
const lock = !args.includes('--khong-lock') && existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, 'utf8')) : undefined;
const r = await checkRelease(path.resolve(dir), { lock, skipImages: args.includes('--bo-anh') });
if (args.includes('--json')) console.log(JSON.stringify({ ok: r.ok, version: r.manifest?.version ?? null, problems: r.problems }, null, 2));
else {
  for (const p of r.problems) console.log(`  ✗ ${p}`);
  console.log(`kiem-goi: ${r.manifest?.version ?? '?'} — ${r.ok ? 'ĐẠT' : `KHÔNG ĐẠT (${r.problems.length} lỗi)`}`);
}
process.exit(r.ok ? 0 : 1);
