#!/usr/bin/env node
// [2026-12-14 11:15 AM Võ Hoàng] PHASE-047 — P0: công cụ đo chỉ báo View Framework — đếm bản trùng giao diện (hộp thoại tự dựng, bảng thô, import nội bộ apps/web, màu cứng) theo khu; không chặn, không nối selfcheck (đóng góp)
/**
 * Đo mức dùng chung giao diện của open-ketoan cho bảng điểm PHASE-047 (docs/phases/PHASE-047-VIEW-FRAMEWORK/30-BANG-DIEM.md).
 * CHỈ ĐỌC: không ghi tệp, không gọi mạng, không cần `npm install`. Danh sách tệp lấy từ `git ls-files` (cùng cách PHASE-046).
 *
 *   node scripts/view-framework/do-view-framework.mjs              bảng khu × chỉ số
 *   node scripts/view-framework/do-view-framework.mjs --json       cùng số, dạng JSON (ghi nhật ký / so hai lần đo)
 *   node scripts/view-framework/do-view-framework.mjs --chi-tiet modal   liệt kê tệp của một chỉ số, nhiều trước
 *
 * Đây là phép đo PROXY bằng mẫu chữ, không phải phân tích cú pháp: một tệp "có hộp thoại tự dựng" nghĩa là có chuỗi khớp mẫu
 * (lớp `modal`, `modal-mask`, `overlay` đứng riêng, hoặc `role="dialog"`; chỗ có `vf-ngoai-le:` không tính — cùng luật SC-UI-4), không phải đã được người kiểm là bản trùng. Dùng để thấy hướng và so giữa hai lần đo;
 * số trong bảng điểm phải ghi rõ là proxy. Tệp canon (bản dùng chung) không bị tính là bản trùng — danh sách ở `CANON` dưới đây,
 * lấy từ kiểm toán P0 (10-KIEM-TOAN-NGUON.md); đổi canon thì sửa cả hai chỗ.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// [2026-12-14 12:00 PM Võ Hoàng] PHASE-047 — S047-5: modal / table đếm bằng đúng biểu thức và luật ngoại lệ `vf-ngoai-le:` của SC-UI-4 (một nguồn — số đo không lệch phép kiểm); đếm theo dòng (đóng góp)
import { MODAL_RE, TABLE_RE, violations } from '../../tests/conformance/checks/ui/view-framework.check.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Tệp hiện thực bản dùng chung — không tính là bản trùng của chính nó. */
export const CANON = new Set([
  'apps/web/src/components/ui.tsx',
  'apps/web/src/components/DataGrid.tsx',
  'apps/web/src/components/NganTruot.tsx',
  'apps/web/src/components/HelpDrawer.tsx',
  'apps/web/src/components/BangXemNhanh.tsx',
  'apps/web/src/components/ReportPanel.tsx',
  'apps/web/src/components/print/index.tsx',
]);

/** Chỉ số đo trên từng tệp. `dem` trả số lần khớp trong nội dung. */
export const CHI_SO = {
  modal: { nhan: 'hộp thoại tự dựng (dòng)', dem: (s) => violations(s, MODAL_RE).length },
  table: { nhan: 'bảng <table> thô (dòng)', dem: (s) => violations(s, TABLE_RE).length },
  datagrid: { nhan: 'dùng DataGrid', dem: (s) => khop(s, /import\s[^;]*\bDataGrid\b[^;]*from/g) },
  uikit: { nhan: 'import ui-kit', dem: (s) => khop(s, /from\s+["']@(?:ketoan|bizcity)\/ui-kit["']/g) },
  noibo: { nhan: 'import nội bộ apps/web', dem: (s) => khop(s, /from\s+["'][^"']*apps\/web\/src[^"']*["']/g) },
  hex: { nhan: 'màu hex cứng', dem: (s) => khop(s, /["'`(:\s]#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?\b/g) },
  style: { nhan: 'style={{…}} nội tuyến', dem: (s) => khop(s, /style=\{\{/g) },
};

function khop(s, re) {
  return (s.match(re) || []).length;
}

/** Khu của một tệp: components, layout, features/<x>, phan-he/<x>, modules/<x>, ui-kit. `null` = ngoài phạm vi. */
export function khuCua(f) {
  if (!/\.(tsx|ts)$/.test(f) || /\.(test|spec)\.tsx?$/.test(f) || /\.d\.ts$/.test(f)) return null;
  let m;
  if (f.startsWith('packages/ui-kit/src/')) return 'packages/ui-kit';
  if ((m = f.match(/^modules\/([^/]+)\/web\//))) return `modules/${m[1]}/web`;
  if ((m = f.match(/^apps\/web\/src\/(phan-he|features)\/([^/]+)\//))) return `apps/web/${m[1]}/${m[2]}`;
  if ((m = f.match(/^apps\/web\/src\/(components|layout|lib)\//))) return `apps/web/${m[1]}`;
  if (f.startsWith('apps/web/src/')) return 'apps/web/(khác)';
  return null;
}

/** Màn nghiệp vụ = tệp .tsx trong phan-he / features / modules có trả JSX. Mẫu số của tỷ lệ "màn không có bản trùng". */
export function laMan(f, s) {
  return /\.tsx$/.test(f) && /^(apps\/web\/src\/(phan-he|features)\/|modules\/[^/]+\/web\/)/.test(f) && /return\s*\(?\s*</.test(s);
}

/** Đo một tệp: số khớp từng chỉ số; tệp canon không tính modal / table. */
export function doTep(f, s) {
  const r = {};
  for (const [k, c] of Object.entries(CHI_SO)) r[k] = c.dem(s);
  if (CANON.has(f)) { r.modal = 0; r.table = 0; }
  if (!f.startsWith('modules/')) r.noibo = 0;
  r.man = laMan(f, s) ? 1 : 0;
  r.manSach = r.man && !r.modal && !r.table && !r.noibo ? 1 : 0;
  return r;
}

export function doTatCa(tep, doc) {
  const khu = new Map();
  const chiTiet = [];
  for (const f of tep) {
    const k = khuCua(f);
    if (!k) continue;
    const r = doTep(f, doc(f));
    chiTiet.push({ f, khu: k, ...r });
    const t = khu.get(k) || { tep: 0, man: 0, manSach: 0, ...Object.fromEntries(Object.keys(CHI_SO).map((x) => [x, 0])), tepModal: 0, tepTable: 0 };
    t.tep++;
    for (const x of Object.keys(CHI_SO)) t[x] += r[x];
    t.man += r.man; t.manSach += r.manSach;
    if (r.modal) t.tepModal++;
    if (r.table) t.tepTable++;
    khu.set(k, t);
  }
  const tong = { tep: 0, man: 0, manSach: 0, tepModal: 0, tepTable: 0, ...Object.fromEntries(Object.keys(CHI_SO).map((x) => [x, 0])) };
  for (const t of khu.values()) for (const x of Object.keys(tong)) tong[x] += t[x];
  return { khu: Object.fromEntries([...khu].sort(([a], [b]) => a.localeCompare(b))), tong, chiTiet };
}

function main() {
  const args = process.argv.slice(2);
  const tep = execFileSync('git', ['ls-files', 'apps/web/src', 'modules', 'packages/ui-kit/src'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n').filter(Boolean);
  const kq = doTatCa(tep, (f) => readFileSync(path.join(ROOT, f), 'utf8'));
  const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const i = args.indexOf('--chi-tiet');
  if (i >= 0) {
    const cs = args[i + 1];
    if (!CHI_SO[cs] && !['man', 'manSach'].includes(cs)) { console.error(`chỉ số không có: ${cs} (có: ${Object.keys(CHI_SO).join(', ')})`); process.exit(2); }
    for (const r of kq.chiTiet.filter((r) => r[cs]).sort((a, b) => b[cs] - a[cs])) console.log(`${String(r[cs]).padStart(4)}  ${r.f}`);
    return;
  }
  if (args.includes('--json')) {
    console.log(JSON.stringify({ sha, khu: kq.khu, tong: kq.tong }, null, 2));
    return;
  }
  const cot = ['tep', 'man', 'manSach', 'tepModal', 'modal', 'tepTable', 'table', 'datagrid', 'uikit', 'noibo', 'hex', 'style'];
  console.log(`View Framework — đo proxy tại ${sha} (chỉ báo, không chặn)\n`);
  console.log(['khu'.padEnd(34), ...cot.map((c) => c.padStart(8))].join(''));
  for (const [k, t] of Object.entries(kq.khu)) console.log([k.padEnd(34), ...cot.map((c) => String(t[c]).padStart(8))].join(''));
  console.log(['TỔNG'.padEnd(34), ...cot.map((c) => String(kq.tong[c]).padStart(8))].join(''));
  const tl = kq.tong.man ? ((kq.tong.manSach / kq.tong.man) * 100).toFixed(1) : '—';
  console.log(`\nMàn không có bản trùng (proxy): ${kq.tong.manSach} / ${kq.tong.man} = ${tl}%`);
  console.log('manSach = màn không tự dựng hộp thoại, không <table> thô, không import nội bộ apps/web. Không phải tỷ lệ tuân thủ đầy đủ.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
