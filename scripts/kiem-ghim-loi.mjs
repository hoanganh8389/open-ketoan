#!/usr/bin/env node
// [2026-12-24 10:20 AM Johnny Chu - Chu Hoàng Anh] G0 — kiểm 7 gói @bizcity app ghim có đúng MỘT bản phát hành, khớp bản kê đã ký và gói thật trong node_modules
/**
 * Cách dùng:
 *   node scripts/kiem-ghim-loi.mjs                         chỉ đọc package.json + package-lock.json + node_modules
 *   node scripts/kiem-ghim-loi.mjs --ban-ke <dir>          thêm: so integrity của lock với release-manifest.json trong <dir>,
 *                                                          và nếu <dir> có tệp .tgz thì băm lại (sha256 + sha512) để so với bản kê
 *   --json                                                 in kết quả dạng JSON
 * Thoát 0 = ĐẠT, 1 = KHÔNG ĐẠT, 2 = dùng sai. Chữ ký của bản kê KHÔNG kiểm ở đây: dùng `node tools/kiem-ban-phat-hanh.mjs <dir>` của open-silk.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// [2026-12-27 10:36 PM Johnny Chu - Chu Hoàng Anh] OBM-G5 — repo lõi đổi tên open-silk → open-backend (chủ 2026-12-27, opensilk-growth docs/OPEN-BACKEND-MIGRATION.md): ghim nhận cả hai tên, cùng luật sha256 / bản kê; repo khác vẫn bị từ chối
/** Tên repo lõi được nhận trong URL phát hành: cùng một repo (`open-silk` là tên cũ, GitHub chuyển hướng). */
export const REPO_LOI = Object.freeze(['open-silk', 'open-backend']);
/** URL tarball phát hành lõi: nhóm 1 = tag, 2 = tên gói ngắn, 3 = bản trong tên tệp. */
export const RE_PHAT_HANH = /^https:\/\/github\.com\/hoanganh8389\/open-(?:silk|backend)\/releases\/download\/v([^/]+)\/bizcity-([a-z-]+)-([^/]+)\.tgz$/;
/** Có trỏ bản phát hành lõi (không neo đầu / cuối) — dùng để lọc ghim trong package.json. */
export const URL_LOI = /github\.com\/hoanganh8389\/open-(?:silk|backend)\/releases\/download\//;

/** Đọc một ghim: { tag, short, ver } khi là tarball phát hành lõi, null khi không. */
export function docGhim(v) {
  const m = RE_PHAT_HANH.exec(String(v ?? ''));
  return m ? { tag: m[1], short: m[2], ver: m[3] } : null;
}

// [2026-12-27 10:36 PM Johnny Chu - Chu Hoàng Anh] OBM-G5 — trả lại ba hàm thuần NT-UAR-4 (S045-17) mà scripts/kiem-ghim-loi.test.mjs import (G0 ghi đè tệp nên test gãy lúc nạp)
const NHOM_PHU_THUOC = ['dependencies', 'devDependencies', 'optionalDependencies'];
const MIEN = [/^templates\//];
/** Tệp nghiệp vụ theo NT-UAR-4 (B3-UAR-ENTRY, checklist S045-17). */
export const TEP_NGHIEP_VU = [/^modules\//, /(^|\/)phan-he\//, /^packages\/kernel\//];

/** Bản ghim lõi của một package.json: { '@bizcity/x': url } */
export function ghimLoi(pkg) {
  const out = {};
  for (const g of NHOM_PHU_THUOC) for (const [ten, v] of Object.entries(pkg?.[g] ?? {})) if (typeof v === 'string' && URL_LOI.test(v)) out[ten] = v;
  return out;
}

/** Kiểm tĩnh NT-UAR-4. `goi` = [{ tep, pkg }] gồm cả gốc (`package.json`). Trả danh sách lỗi (chuỗi); rỗng là đạt. */
export function kiemTinh(goi) {
  const loi = [];
  const goc = goi.find((g) => g.tep === 'package.json');
  if (!goc) return ['không thấy package.json gốc'];
  const ghimGoc = ghimLoi(goc.pkg);
  for (const { tep, pkg } of goi) {
    if (tep === 'package.json' || MIEN.some((r) => r.test(tep))) continue;
    for (const ten of Object.keys(ghimLoi(pkg))) loi.push(`${tep}: ${ten} ghim URL lõi — chuyển sang peerDependencies "*", ghim ở package.json gốc`);
    for (const ten of Object.keys(pkg.peerDependencies ?? {})) {
      if (ten.startsWith('@bizcity/') && !ghimGoc[ten] && !goi.some((g) => g.pkg.name === ten)) loi.push(`${tep}: peer ${ten} không có ghim ở package.json gốc`);
    }
  }
  return loi;
}

/** Cổng PR: ghim gốc đổi ⇒ tệp nghiệp vụ bị chạm. Trả danh sách tệp nghiệp vụ vi phạm (rỗng nếu không phải PR nâng lõi). */
export function kiemPrNangLoi(ghimTruoc, ghimSau, tepDoi) {
  if (JSON.stringify(ghimTruoc) === JSON.stringify(ghimSau)) return [];
  return tepDoi.filter((t) => TEP_NGHIEP_VU.some((r) => r.test(t)));
}

function main(args) {
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const root = resolve(arg('--goc') ?? '.');
const dir = arg('--ban-ke');
if (args.includes('--ban-ke') && !dir) { console.error('--ban-ke cần thư mục chứa release-manifest.json'); return 2; }

const doc = (p) => JSON.parse(readFileSync(p, 'utf8'));
const pkg = doc(join(root, 'package.json'));
const lock = doc(join(root, 'package-lock.json'));
const rows = [];
const add = (muc, ok, chiTiet) => rows.push({ muc, kq: ok === null ? 'BỎ QUA' : ok ? 'ĐẠT' : 'KHÔNG ĐẠT', chiTiet });

// 1. Ghim: mọi @bizcity/* trỏ tarball phát hành, cùng một bản
const pins = Object.entries({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.overrides }).filter(([n, v]) => n.startsWith('@bizcity/') && typeof v === 'string');
const vers = new Set();
for (const [n, v] of pins) {
  const g = docGhim(v);
  if (!g) { add(`ghim ${n}`, false, `không phải tarball phát hành: ${v}`); continue; }
  const { tag, short, ver } = g;
  vers.add(tag);
  add(`ghim ${n}`, tag === ver && `@bizcity/${short}` === n, `v${tag} · ${short}-${ver}`);
}
add('một bản cho mọi gói', vers.size === 1, [...vers].map((v) => 'v' + v).join(', ') || '(không có ghim)');
const version = vers.size === 1 ? [...vers][0] : null;

// 2. Lock và node_modules đúng bản ghim
for (const [n, url] of pins) {
  const l = lock.packages?.[`node_modules/${n}`];
  add(`lock ${n}`, !!l && l.version === version && l.resolved === url, l ? `${l.version}${l.resolved === url ? '' : ' (resolved khác ghim)'}` : 'thiếu trong lock');
  const inst = join(root, 'node_modules', n, 'package.json');
  add(`cài ${n}`, existsSync(inst) ? doc(inst).version === version : null, existsSync(inst) ? doc(inst).version : 'chưa cài (npm install)');
}

// 3. Bản kê phát hành: integrity của lock = bản kê; tệp tgz (nếu có) băm lại khớp bản kê
if (dir) {
  const mf = doc(join(dir, 'release-manifest.json'));
  add('bản kê đúng bản ghim', mf.version === version, `bản kê ${mf.version}`);
  for (const [n] of pins) {
    const e = (mf.packages ?? []).find((p) => p.name === n);
    const l = lock.packages?.[`node_modules/${n}`];
    add(`integrity ${n}`, !!e && !!l && e.integrity === l.integrity, e ? (e.integrity === l?.integrity ? 'lock = bản kê' : 'lock khác bản kê') : 'không có trong bản kê');
    const f = e && join(dir, e.file);
    if (f && existsSync(f)) {
      const b = readFileSync(f);
      const s256 = createHash('sha256').update(b).digest('hex');
      const s512 = 'sha512-' + createHash('sha512').update(b).digest('base64');
      add(`tệp ${e.file}`, s256 === e.sha256 && s512 === e.integrity && b.length === e.bytes, `sha256 ${s256.slice(0, 12)}…`);
    }
  }
}

const fail = rows.filter((r) => r.kq === 'KHÔNG ĐẠT').length;
if (args.includes('--json')) console.log(JSON.stringify({ version, root, banKe: dir ?? null, fail, rows }, null, 2));
else {
  for (const r of rows) console.log(`${r.kq === 'ĐẠT' ? '✔' : r.kq === 'BỎ QUA' ? '·' : '✘'} ${r.muc} — ${r.chiTiet}`);
  console.log(fail ? `KHÔNG ĐẠT — ${fail} mục` : `ĐẠT — lõi v${version}, ${pins.length} gói`);
}
return fail ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
