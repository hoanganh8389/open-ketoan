#!/usr/bin/env node
// [2026-12-14 11:15 AM Võ Hoàng] PHASE-047 — P0: công cụ đo chỉ báo View Framework — đếm bản trùng giao diện (hộp thoại tự dựng, bảng thô, import nội bộ apps/web, màu cứng) theo khu; không chặn, không nối selfcheck (đóng góp)
/**
 * Đo mức dùng chung giao diện của open-ketoan cho bảng điểm PHASE-047 (docs/phases/PHASE-047-VIEW-FRAMEWORK/30-BANG-DIEM.md).
 * CHỈ ĐỌC: không ghi tệp, không gọi mạng, không cần `npm install`. Danh sách tệp lấy từ `git ls-files` (cùng cách PHASE-046).
 *
 *   node scripts/view-framework/do-view-framework.mjs              bảng khu × chỉ số
 *   node scripts/view-framework/do-view-framework.mjs --json       cùng số, dạng JSON (ghi nhật ký / so hai lần đo)
 *   node scripts/view-framework/do-view-framework.mjs --chi-tiet modal   liệt kê tệp của một chỉ số, nhiều trước
 *   node scripts/view-framework/do-view-framework.mjs --adoption [--json]  bốn chỉ số Framework Adoption (S047-52 / SUC-08)
 *   npx bizcity-evidence run --kind acceptance --name s047-52-adoption --report off -- node scripts/view-framework/do-view-framework.mjs --adoption --json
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
// [2026-12-23 01:36 PM Võ Hoàng] S047-52 — thêm `--adoption`: bốn chỉ số Framework Adoption (SUC-08) từ framework-adoption.mjs; lượt đo ghi bằng Evidence Ledger của lõi (bizcity-evidence run), công cụ không tự ghi lượt (đóng góp)
import { existsSync, readdirSync } from 'node:fs';
import { BAN_CHEP, MOC_CHEP, NGUONG_MONG, doAdoption, docNumstat } from './framework-adoption.mjs';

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

/** Phân hệ lõi có trong bản `@bizcity/web-shell` đang ghim (đã phát hành). Không có node_modules ⇒ `null` (độ phủ UNKNOWN). */
function loiDaGhim() {
  const d = path.join(ROOT, 'node_modules/@bizcity/web-shell');
  for (const sub of ['src', 'dist']) {
    const p = path.join(d, sub);
    if (existsSync(p)) return { ban: JSON.parse(readFileSync(path.join(d, 'package.json'), 'utf8')).version, loi: new Set(readdirSync(p).filter((f) => /\.(tsx?|js)$/.test(f) && !f.endsWith('.d.ts')).map((f) => f.replace(/\.(tsx?|js)$/, ''))) };
  }
  return { ban: null, loi: null };
}

/** Độ lệch bản chép: `git diff --numstat <mốc>..HEAD` trên BAN_CHEP; mốc = commit cuối trước MOC_CHEP theo nhánh chính (first-parent). */
function doLech() {
  const git = (a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
  const moc = git(['rev-list', '-1', '--first-parent', `--before=${MOC_CHEP}T00:00:00+07:00`, 'HEAD']);
  if (!moc) return { moc: null, ...docNumstat('') };
  return { moc: moc.slice(0, 9), ...docNumstat(git(['diff', '--numstat', moc, 'HEAD', '--', ...BAN_CHEP])) };
}

function inAdoption(sha, json) {
  const tep = execFileSync('git', ['ls-files', 'apps/web/src', 'modules', 'packages/ui-kit/src'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  const ghim = loiDaGhim();
  const r = doAdoption({ tep, doc: (f) => readFileSync(path.join(ROOT, f), 'utf8'), loiCo: ghim.loi });
  const lech = doLech();
  const tom = {
    sha, webShell: ghim.ban, nguongMong: NGUONG_MONG,
    phuDungLai: { tyLe: r.phu.tong.tyLe, tyLeKeCaDay: r.phu.tong.tyLeKeCaDay, cho: r.phu.tong.cho, loi: r.phu.tong.loi, trucTiep: r.phu.tong.trucTiep, day: r.phu.tong.day },
    banTrung: { tong: r.trung.tong, kyHieuRieng: r.trung.banRieng.length, banThuHai: r.trung.banThuHai.length, nhom: r.trung.nhomCoBanRieng },
    lechBanChep: { moc: lech.moc, tuNgay: MOC_CHEP, them: lech.them, xoa: lech.xoa, tong: lech.tong, tep: lech.tep.length },
    nangAdapter: r.adapter.tong,
  };
  if (json) {
    console.log(JSON.stringify({ tom, phuTheoNhom: r.phu.nhom, kyHieu: r.kyHieu, banTrung: r.trung, lechBanChep: lech, adapter: r.adapter.tep }, null, 2));
    return;
  }
  console.log(`Framework Adoption (S047-52 / SUC-08) tại ${sha} · @bizcity/web-shell ${ghim.ban ?? 'KHÔNG THẤY (độ phủ UNKNOWN)'} · chỉ báo, không chặn\n`);
  console.log('1. Độ phủ dùng lại (chỗ dùng = tệp tiêu thụ × ký hiệu; lõi = trực tiếp + bộ chuyển mỏng)');
  console.log(['nhóm'.padEnd(10), ...['chỗ', 'lõi', 'trựcTiếp', 'dày', 'riêng', '%phủ', '%kểDày'].map((c) => c.padStart(9))].join(''));
  for (const [k, t] of Object.entries(r.phu.nhom)) console.log([k.padEnd(10), ...[t.cho, t.loi, t.trucTiep, t.day, t.rieng, t.tyLe, t.tyLeKeCaDay].map((c) => String(c).padStart(9))].join(''));
  const t = r.phu.tong;
  console.log([`TỔNG`.padEnd(10), ...[t.cho, t.loi, t.trucTiep, t.day, t.rieng, t.tyLe, t.tyLeKeCaDay].map((c) => String(c).padStart(9))].join(''));
  console.log(`\n2. Bản trùng: ${r.trung.tong} (ký hiệu tự hiện thực ${r.trung.banRieng.length} + bản thứ hai ${r.trung.banThuHai.length}); nhóm còn bản riêng: ${r.trung.nhomCoBanRieng.length} (${r.trung.nhomCoBanRieng.join(', ')})`);
  for (const x of r.trung.banRieng) console.log(`   riêng   ${x.nhom.padEnd(9)} ${x.ten.padEnd(16)} ${x.f}`);
  for (const x of r.trung.banThuHai) console.log(`   bản 2   ${x.nhom.padEnd(9)} ${x.ten.padEnd(16)} ${x.f}`);
  if (r.trung.khongThay.length) console.log(`   KHÔNG THẤY định nghĩa (sửa sơ đồ): ${r.trung.khongThay.join(', ')}`);
  console.log(`\n3. Độ lệch bản chép từ ${MOC_CHEP} (mốc ${lech.moc ?? '?'}): +${lech.them} / −${lech.xoa} = ${lech.tong} dòng trên ${lech.tep.length} tệp`);
  for (const x of [...lech.tep].sort((a, b) => b.them + b.xoa - a.them - a.xoa).slice(0, 10)) console.log(`   +${String(x.them).padStart(5)} −${String(x.xoa).padStart(5)}  ${x.f}`);
  console.log(`\n4. Độ nặng adapter: ${r.adapter.tong.tep} tệp, ${r.adapter.tong.dong} dòng mã, ${r.adapter.tong.trachNhiem} trách nhiệm (export tự định nghĩa)`);
  for (const x of [...r.adapter.tep].sort((a, b) => b.dong - a.dong).slice(0, 12)) console.log(`   ${String(x.dong).padStart(5)} dòng ${String(x.trachNhiem).padStart(3)} tn  ${x.f}${x.kyHieu.length ? `  [${x.kyHieu.join(' ')}]` : ''}`);
  console.log(`\nNgưỡng bộ chuyển mỏng ${NGUONG_MONG} dòng mã là đề xuất đo, chưa phải luật. Đọc mẫu chữ, không phân tích cú pháp.`);
}

function main() {
  const args = process.argv.slice(2);
  const tep = execFileSync('git', ['ls-files', 'apps/web/src', 'modules', 'packages/ui-kit/src'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n').filter(Boolean);
  const kq = doTatCa(tep, (f) => readFileSync(path.join(ROOT, f), 'utf8'));
  const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (args.includes('--adoption')) { inAdoption(sha, args.includes('--json')); return; }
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
