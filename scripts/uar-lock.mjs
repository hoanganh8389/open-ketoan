#!/usr/bin/env node
// [2026-12-07 11:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-11 phần 3: sinh / kiểm bizcity.lock.json (bizcity_app_lock@1) bằng computeLock / verifyLock của lõi.
/**
 * Lock khoá ĐÚNG mã sẽ chạy: phiên bản lõi đã cài, băm thư mục từng module SDK (hashModuleDir của lõi — gồm cả dist/ đã build), checksum
 * migration lõi + app, bản Node. Tham số lấy từ ketoanUarInputs() — cùng hàm createKetoanServer() dùng — nên lock không lệch tham số chạy.
 *
 * Lock là SẢN PHẨM CỦA BƯỚC BUILD / PHÁT HÀNH, không commit (B3-UAR-ENTRY §8, sửa theo số đo): băm module đổi khi build module
 * (dist/ nằm trong thư mục module), nên lock tính trên mã nguồn sạch không khớp bản chạy, và ngược lại.
 *
 *   node scripts/uar-lock.mjs                 # ghi bizcity.lock.json ở gốc repo (giữ nguyên tệp nếu nội dung không đổi)
 *   node scripts/uar-lock.mjs --check         # tính lại, so với tệp đã có (verifyLock); lệch ⇒ in từng mục + thoát 1
 *   node scripts/uar-lock.mjs --out <tệp>     # đường dẫn khác
 *
 * Cần đã build: apps/api (`npm run build`) và MỌI module (`npm run build -w ./modules/<key>`, như docker/api.Dockerfile). Thiếu ⇒ thoát 2, nêu lệnh.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const check = args.includes('--check');
const oi = args.indexOf('--out');
const out = path.resolve(oi >= 0 && args[oi + 1] ? args[oi + 1] : path.join(ROOT, 'bizcity.lock.json'));
const fail = (code, msg) => { console.error(`uar-lock: ${msg}`); process.exit(code); };

const mainUar = path.join(ROOT, 'apps/api/dist/main-uar.js');
if (!existsSync(mainUar)) fail(2, 'chưa build apps/api (thiếu apps/api/dist/main-uar.js) — chạy: npm run build');
const { ketoanUarInputs } = await import(pathToFileURL(mainUar).href);
const { computeLock, verifyLock } = await import('@bizcity/server');

const inputs = await ketoanUarInputs();
const unbuilt = inputs.modules.filter((m) => !existsSync(path.join(m.dir, 'dist', 'api', 'index.js'))).map((m) => m.manifest.key);
if (unbuilt.length) {
  fail(2, `${unbuilt.length} module chưa build (${unbuilt.join(', ')}) — lock phải khoá đúng mã sẽ chạy. Chạy: ${unbuilt.map((k) => `npm run build -w ./modules/${k}`).join(' && ')}`);
}
const lock = await computeLock(inputs);

if (check) {
  if (!existsSync(out)) fail(1, `không có ${path.relative(ROOT, out)} — chạy: node scripts/uar-lock.mjs`);
  let locked;
  try { locked = JSON.parse(readFileSync(out, 'utf8')); } catch (e) { fail(1, `${path.relative(ROOT, out)} không phải JSON: ${e.message}`); }
  const drift = verifyLock(locked, lock);
  if (drift.length) {
    for (const d of drift) console.error(`  ✗ ${d}`);
    fail(1, `${drift.length} mục lệch giữa ${path.relative(ROOT, out)} và mã đang có — KHÔNG ĐẠT. Mã đã duyệt thì sinh lại: node scripts/uar-lock.mjs`);
  }
  console.log(`uar-lock --check: khớp — lõi ${lock.core.version}, ${lock.modules.length} module, ${lock.migrations.length} migration, ${lock.digest.slice(0, 19)} — ĐẠT`);
  process.exit(0);
}

if (existsSync(out)) {
  try {
    const old = JSON.parse(readFileSync(out, 'utf8'));
    if (old.digest === lock.digest && verifyLock(old, lock).length === 0) {
      console.log(`uar-lock: ${path.relative(ROOT, out)} không đổi (${lock.digest.slice(0, 19)})`);
      process.exit(0);
    }
  } catch { /* tệp hỏng ⇒ ghi lại */ }
}
writeFileSync(out, `${JSON.stringify(lock, null, 2)}\n`);
console.log(`uar-lock: đã ghi ${path.relative(ROOT, out)} — lõi ${lock.core.version}, ${lock.modules.length} module, ${lock.migrations.length} migration, ${lock.digest.slice(0, 19)}`);
