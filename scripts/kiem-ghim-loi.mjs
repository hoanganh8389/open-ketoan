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

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const root = resolve(arg('--goc') ?? '.');
const dir = arg('--ban-ke');
if (args.includes('--ban-ke') && !dir) { console.error('--ban-ke cần thư mục chứa release-manifest.json'); process.exit(2); }

const doc = (p) => JSON.parse(readFileSync(p, 'utf8'));
const pkg = doc(join(root, 'package.json'));
const lock = doc(join(root, 'package-lock.json'));
const rows = [];
const add = (muc, ok, chiTiet) => rows.push({ muc, kq: ok === null ? 'BỎ QUA' : ok ? 'ĐẠT' : 'KHÔNG ĐẠT', chiTiet });

// 1. Ghim: mọi @bizcity/* trỏ tarball phát hành, cùng một bản
const pins = Object.entries({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.overrides }).filter(([n, v]) => n.startsWith('@bizcity/') && typeof v === 'string');
const RE = /^https:\/\/github\.com\/hoanganh8389\/open-silk\/releases\/download\/v([^/]+)\/bizcity-([a-z-]+)-([^/]+)\.tgz$/;
const vers = new Set();
for (const [n, v] of pins) {
  const m = RE.exec(v);
  if (!m) { add(`ghim ${n}`, false, `không phải tarball phát hành: ${v}`); continue; }
  const [, tag, short, ver] = m;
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
process.exit(fail ? 1 : 0);
