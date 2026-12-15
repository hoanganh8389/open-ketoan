#!/usr/bin/env node
// [2026-12-14 11:10 PM Võ Hoàng] PHASE-047 — S047-9: ma trận tuân thủ theo khuôn 60 cho một phân hệ — menu → route → tệp màn → thành phần đang dùng → trạng thái (đóng góp)
/**
 * CHỈ ĐỌC. Từ mục menu của phân hệ, tìm `<Route path=… element={<Màn …/>}>` ở `apps/web/src/pages.tsx` và `apps/web/src/phan-he/* /routes.tsx`,
 * lần theo import tới tệp màn, rồi đo tệp đó:
 *   - bảng `<table>` thô và hộp thoại tự dựng: đúng biểu thức + luật `vf-ngoai-le:` của SC-UI-4 (một nguồn với bộ kiểm);
 *   - thành phần dùng chung đang import, xếp theo đích ở 60 / 20 (lượt 9b–9e, VFER-001…008);
 *   - chữ i18n (I18N-TEXT-JSX, I18N-LOGIC, I18N-FORMAT) lấy từ tệp kết quả `i18n-check measure --out` nếu truyền `--i18n`.
 * Trạng thái (luật 60): Replace nếu còn bảng thô / hộp thoại tự dựng · Extend nếu còn thành phần chờ VFER · Configure nếu chỉ còn bản chung
 * của app chờ đổi nguồn cung · Reuse nếu chỉ dùng thứ đã trỏ lõi. Đo tệp màn và tệp con MỘT tầng (import tương đối tới tệp .tsx cùng thư mục
 * tính năng, vd form / hộp thoại của màn); không lần vào `components/`, `lib/`.
 *
 *   node docs/phases/PHASE-047-VIEW-FRAMEWORK/cong-cu/ma-tran-phan-he.mjs kho|tai-san|quy|bao-cao [--i18n <measure.json>] [--json]
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const { MODAL_RE, TABLE_RE, violations } = await import(new URL('../../../../tests/conformance/checks/ui/view-framework.check.mjs', import.meta.url));
const rd = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const args = process.argv.slice(2);
const KEY = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--i18n');
if (!KEY) { console.error('dùng: ma-tran-phan-he.mjs <kho|tai-san|quy|bao-cao> [--i18n measure.json] [--json]'); process.exit(2); }

/** Đích của từng thành phần dùng chung (20 §1, 60). `reuse` = đã trỏ lõi; `9x` = chờ đổi nguồn cung; `VFER-n` = chờ mảnh lõi (đã có ở 0.8.2). */
const DICH = {
  Loading: 'reuse', ErrorBox: 'reuse', Empty: 'reuse', Money: 'reuse', BangNho: 'reuse', BangO: 'reuse', DongO: 'reuse',
  PageHeader: '9b', KpiCards: '9b', KpiTien: '9b', KpiDanhMuc: '9b', DataGrid: '9c', VoucherListPage: '9c', VoucherModal: '9f', NutNhapExcel: 'import-sheet', Modal: '9d', Field: '9d', NumInput: '9d', Drawer: '9d', NganTruot: '9d', VoucherFrame: '9d', Pager: '9d',
  FilterLayout: '9e', DateRange: '9e', SideKy: '9e', ReportPanel: '9e', useBoLoc: '9e',
  BranchSelect: 'VFER-002', BranchCheckList: 'VFER-002', CayChiNhanhLoc: 'VFER-002', ChonKho: 'VFER-002', ChonNhieuKho: 'VFER-002', ChonNhieuChiNhanh: 'VFER-002', ChonDonViCay: 'VFER-002', CayDonVi: 'VFER-002',
  ThanhDanhSach: 'VFER-003', TheDanhSach: 'VFER-003', CatalogToolbar: 'VFER-003', NutMenu: 'VFER-003', ChucNangDong: 'VFER-003', useNutBang: 'VFER-003',
  KhungXemNhanh: 'VFER-004', useCaoBangKeo: 'VFER-004',
  BangDong: 'VFER-005',
  hoiXacNhan: 'VFER-007', thongBao: 'VFER-007',
  NhomThongTin: 'VFER-008', DauPhieu: 'VFER-008', useKiemLoi: 'VFER-008',
};

// 1. Mục menu
const menuItems = (file) => [...rd(file).matchAll(/\{[^{}]*?label: '([^']+)'[^{}]*?path: '([^']+)'[^{}]*?\}/g)]
  .map((m) => ({ label: m[1], path: m[2].split('?')[0], code: /code: '([^']+)'/.exec(m[0])?.[1] ?? '' }));
const MENU_FILES = readdirSync(path.join(ROOT, 'apps/web/src/phan-he'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(path.join(ROOT, 'apps/web/src/phan-he', d.name, 'menu.ts'))).map((d) => `apps/web/src/phan-he/${d.name}/menu.ts`);
let items;
if (KEY === 'bao-cao') {
  const seen = new Map();
  for (const f of MENU_FILES) for (const it of menuItems(f)) if (it.path.startsWith('/bao-cao/') && !seen.has(it.path)) seen.set(it.path, it);
  items = [...seen.values()];
} else items = menuItems(`apps/web/src/phan-he/${KEY}/menu.ts`);

// 2. Route → màn → tệp
const ROUTE_FILES = ['apps/web/src/pages.tsx', ...readdirSync(path.join(ROOT, 'apps/web/src/phan-he'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(path.join(ROOT, 'apps/web/src/phan-he', d.name, 'routes.tsx'))).map((d) => `apps/web/src/phan-he/${d.name}/routes.tsx`)];
const resolveFile = (from, spec) => {
  const base = spec.startsWith('@/') ? path.join('apps/web/src', spec.slice(2)) : path.join(path.dirname(from), spec);
  for (const ext of ['.tsx', '.ts', '/index.tsx', '/index.ts']) if (existsSync(path.join(ROOT, base + ext))) return (base + ext).split(path.sep).join('/');
  return null;
};
const routes = new Map();
for (const rf of ROUTE_FILES) {
  const src = rd(rf);
  const imports = new Map();
  for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*'([^']+)'/g)) for (const n of m[1].split(',')) imports.set(n.trim().split(/\s+as\s+/).pop(), m[2]);
  for (const m of src.matchAll(/<Route\s+path="([^"]+)"\s+element=\{([\s\S]*?)\}\s*\/>/g)) {
    const comps = [...m[2].matchAll(/<([A-Z]\w+)/g)].map((x) => x[1]).filter((c) => c !== 'Navigate');
    const files = comps.map((c) => (imports.has(c) ? resolveFile(rf, imports.get(c)) : null)).filter(Boolean);
    if (files.length) routes.set(`/${m[1]}`, { comps, files });
  }
}

// 3. Đo tệp màn
const i18nFile = args.includes('--i18n') ? args[args.indexOf('--i18n') + 1] : null;
const i18n = new Map();
if (i18nFile) {
  const d = JSON.parse(readFileSync(i18nFile, 'utf8'));
  for (const f of Array.isArray(d.findings) ? d.findings : Object.values(d.findings).flat()) {
    const k = i18n.get(f.path) ?? { jsx: 0, logic: 0, format: 0 };
    if (f.rule === 'I18N-TEXT-JSX') k.jsx++; else if (f.rule === 'I18N-LOGIC') k.logic++; else if (f.rule === 'I18N-FORMAT') k.format++;
    i18n.set(f.path, k);
  }
}
const children = (file, src) => [...src.matchAll(/import\s*\{([^}]+)\}\s*from\s*'(\.\.?\/[^']+)'/g)]
  .filter((m) => /\b[A-Z]\w+/.test(m[1].replace(/type\s+\w+/g, '')) && !/components|lib\//.test(m[2]))
  .map((m) => resolveFile(file, m[2])).filter((f) => f && f.endsWith('.tsx'));
const measureOne = (file) => {
  const src = rd(file);
  const names = new Set();
  for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*'(@\/components[^']*|@ketoan\/ui-kit|\.\.?\/[^']*components[^']*)'/g))
    for (const n of m[1].split(',')) names.add(n.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]);
  const used = [...names].filter((n) => DICH[n]);
  const dich = new Set(used.map((n) => DICH[n]));
  const table = violations(src, TABLE_RE).length; const modal = violations(src, MODAL_RE).length;
  const ngoaiLe = (src.match(/vf-ngoai-le:/g) || []).length;
  const vfer = [...dich].filter((d) => d.startsWith('VFER')).sort();
  const luot = [...dich].filter((d) => d !== 'reuse' && !d.startsWith('VFER')).sort();
  const trangThai = table || modal ? 'Replace' : vfer.length ? 'Extend' : luot.length ? 'Configure' : 'Reuse';
  return { file, dong: src.split('\n').length, used, table, modal, ngoaiLe, vfer, luot, trangThai, ...(i18n.get(file) ?? { jsx: 0, logic: 0, format: 0 }) };
};
/** Màn = tệp màn + tệp con một tầng; số đo cộng gộp, trạng thái tính lại trên phần gộp. */
const measure = (file) => {
  const me = measureOne(file);
  const kids = children(file, rd(file)).filter((k) => k !== file).map(measureOne);
  const all = [me, ...kids];
  const u = (k) => [...new Set(all.flatMap((r) => r[k]))].sort();
  const s2 = (k) => all.reduce((t, r) => t + r[k], 0);
  const used = u('used'); const vfer = u('vfer'); const luot = u('luot');
  const table = s2('table'); const modal = s2('modal');
  const trangThai = table || modal ? 'Replace' : vfer.length ? 'Extend' : luot.length ? 'Configure' : 'Reuse';
  return { ...me, kids: kids.map((k) => k.file), used, vfer, luot, table, modal, ngoaiLe: s2('ngoaiLe'), jsx: s2('jsx'), logic: s2('logic'), format: s2('format'),
    dong: s2('dong'), trangThai, tableTai: all.filter((r) => r.table).map((r) => `${path.basename(r.file)} ${r.table}`), modalTai: all.filter((r) => r.modal).map((r) => path.basename(r.file)) };
};
const byFile = new Map(); const khongRa = [];
for (const it of items) {
  const r = routes.get(it.path);
  if (!r) { khongRa.push(it); continue; }
  for (const f of r.files) {
    const row = byFile.get(f) ?? { ...measure(f), man: [] };
    if (!row.man.includes(it.code || it.label)) row.man.push(it.code || it.label);
    byFile.set(f, row);
  }
}
const rows = [...byFile.values()].sort((a, b) => b.dong - a.dong);
/** Tổng theo TỆP (mỗi tệp một lần, kể cả khi vừa là màn vừa là tệp con của màn khác). */
const uniq = new Map();
for (const r of rows) for (const f of [r.file, ...r.kids]) if (!uniq.has(f)) uniq.set(f, measureOne(f));
const sum = (k) => [...uniq.values()].reduce((s, r) => s + r[k], 0);
const dem = (t) => rows.filter((r) => r.trangThai === t).length;
const tong = { muc: items.length, tep: rows.length, tepDo: uniq.size, khongRa: khongRa.length, Replace: dem('Replace'), Extend: dem('Extend'), Configure: dem('Configure'), Reuse: dem('Reuse'),
  table: sum('table'), modal: sum('modal'), ngoaiLe: sum('ngoaiLe'), jsx: sum('jsx'), logic: sum('logic'), format: sum('format') };
if (args.includes('--json')) { console.log(JSON.stringify({ key: KEY, tong, rows, khongRa }, null, 1)); process.exit(0); }
console.log(`| Màn (mã) | Tệp (dòng) | Đang dùng (đích) | Bảng thô / ngoại lệ | Hộp thoại tự dựng | Chữ JSX | Trạng thái |`);
console.log('|---|---|---|---|---|---:|---|');
for (const r of rows) console.log(`| ${r.man.join(', ')} | \`${r.file.replace('apps/web/src/', '')}\`${r.kids.length ? ` + ${r.kids.length} tệp con` : ''} (${r.dong}) | ${r.used.map((n) => `\`${n}\``).join(', ') || '—'}${r.luot.length || r.vfer.length ? ` → ${[...r.luot, ...r.vfer].join(', ')}` : ''} | ${r.table}${r.tableTai.length && r.kids.length ? ` (${r.tableTai.join(', ')})` : ''} / ${r.ngoaiLe} | ${r.modal}${r.modalTai.length && r.kids.length ? ` (${r.modalTai.join(', ')})` : ''} | ${r.jsx} | ${r.trangThai} |`);
console.log(`\nTổng: ${tong.muc} mục menu → ${tong.tep} tệp màn, ${tong.tepDo} tệp đo kể cả tệp con (${tong.khongRa} mục không lần ra tệp: ${khongRa.map((k) => `${k.code || k.label} ${k.path}`).join('; ') || '—'})`);
console.log(`Replace ${tong.Replace} · Extend ${tong.Extend} · Configure ${tong.Configure} · Reuse ${tong.Reuse} · bảng thô ${tong.table} · ngoại lệ ${tong.ngoaiLe} · hộp thoại tự dựng ${tong.modal} · chữ JSX ${tong.jsx} · so bằng chữ ${tong.logic} · định dạng riêng ${tong.format}`);
