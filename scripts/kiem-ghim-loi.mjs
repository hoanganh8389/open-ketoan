#!/usr/bin/env node
// [2026-12-08 06:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-17: cổng NT-UAR-4 — chỉ package.json gốc ghim bản lõi open-silk
/**
 * NT-UAR-4: nâng lõi open-silk chạm 0 tệp nghiệp vụ. Muốn vậy chỉ `package.json` GỐC được ghim bản lõi (URL phát hành
 * `open-silk/releases/download/...`); app / module / `packages/*` khai `@bizcity/*` là `peerDependencies` ("*").
 * CHỈ ĐỌC, không cần `npm install`.
 *
 *   node scripts/kiem-ghim-loi.mjs                  kiểm tĩnh: không URL lõi ngoài gốc; mỗi peer `@bizcity/*` có ghim ở gốc
 *   node scripts/kiem-ghim-loi.mjs --so-voi <ref>   thêm cổng PR: nếu ghim lõi ở gốc đổi so với <ref> (PR nâng lõi)
 *                                                   thì số tệp nghiệp vụ bị chạm (modules/, phan-he/, packages/kernel/) phải = 0
 *
 * `templates/**` được miễn: mẫu chép ra repo khác nên phải tự ghim.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const URL_LOI = /open-silk\/releases\/download\//;
const MIEN = [/^templates\//];
const NHOM_PHU_THUOC = ['dependencies', 'devDependencies', 'optionalDependencies'];
/** Tệp nghiệp vụ theo NT-UAR-4 (B3-UAR-ENTRY, checklist S045-17). */
export const TEP_NGHIEP_VU = [/^modules\//, /(^|\/)phan-he\//, /^packages\/kernel\//];

/** Bản ghim lõi của một package.json: { '@bizcity/x': url } */
export function ghimLoi(pkg) {
  const out = {};
  for (const g of NHOM_PHU_THUOC) for (const [ten, v] of Object.entries(pkg[g] ?? {})) if (typeof v === 'string' && URL_LOI.test(v)) out[ten] = v;
  return out;
}

/**
 * Kiểm tĩnh. `goi` = [{ tep, pkg }] gồm cả gốc (`package.json`). Trả danh sách lỗi (chuỗi); rỗng là đạt.
 */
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

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });

function main(argv) {
  const teps = git('ls-files', '-z', '--', 'package.json', '**/package.json').split('\0').filter((t) => t && !t.includes('node_modules/'));
  const goi = teps.map((tep) => ({ tep, pkg: JSON.parse(readFileSync(path.join(ROOT, tep), 'utf8')) }));
  const loi = kiemTinh(goi);
  const i = argv.indexOf('--so-voi');
  if (i >= 0) {
    const ref = argv[i + 1];
    if (!ref) { console.error('thiếu <ref> sau --so-voi'); return 2; }
    const truoc = ghimLoi(JSON.parse(git('show', `${ref}:package.json`)));
    const sau = ghimLoi(goi.find((g) => g.tep === 'package.json').pkg);
    const tepDoi = git('diff', '--name-only', `${ref}...HEAD`).split('\n').filter(Boolean);
    const vp = kiemPrNangLoi(truoc, sau, tepDoi);
    for (const t of vp) loi.push(`${t}: PR nâng lõi chạm tệp nghiệp vụ (NT-UAR-4 đòi 0)`);
    if (JSON.stringify(truoc) !== JSON.stringify(sau)) console.log(`PR nâng lõi: ${vp.length} tệp nghiệp vụ bị chạm`);
  }
  for (const l of loi) console.log(`✘ ${l}`);
  console.log(loi.length ? `✘ ${loi.length} lỗi (NT-UAR-4)` : `✔ chỉ package.json gốc ghim lõi (${teps.length} package.json)`);
  return loi.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
