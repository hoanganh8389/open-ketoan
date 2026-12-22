#!/usr/bin/env node
// [2026-12-21 10:05 PM Nguyễn Văn Thủy] HT12-CHUAN — P0-4: kiểm kê chức năng × khai báo quyền tái tạo được bằng lệnh (BAT-DAU 02) (đóng góp)
/**
 * KIỂM KÊ KHAI BÁO CHỨC NĂNG — đối chiếu menu thật với Sổ chức năng (nơi khai gốc) và khai báo quyền.
 * [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — Sổ chức năng (apps/api/src/modules/access/so-chuc-nang/*.json) thay kiem-ke.json: bỏ --ghi,
 *   mọi đường dẫn menu phải có trong sổ (đóng góp)
 *
 *   node modules/phan-quyen/test/kiem-ke-quyen.mjs            in bảng tóm tắt + danh sách chưa khai
 *   node modules/phan-quyen/test/kiem-ke-quyen.mjs --kiem     thoát mã 1 nếu còn đường dẫn menu chưa khai quyền hoặc chưa có trong Sổ chức năng
 *
 * Nguồn:
 *   - menu: apps/web/src/layout/menu.ts (nạp bằng vite, đúng như bản dựng xuất erp-menu.json);
 *   - khai báo JSON: extensions.screens[] của mọi bizcity.module.json (phân hệ cũ + module mới);
 *   - khai báo TS (phân hệ cũ, giữ tương thích): lời gọi dangKyManHinh trong apps/api/src (đọc tĩnh key / ma / duongDan / thao tác).
 *   - ngoại lệ có chủ đích: docs/standard/phan-quyen/ngoai-le.json ({ "path": "...", "ly_do": "..." }).
 */
import { readFileSync, readdirSync, existsSync, writeFileSync, statSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const args = new Set(process.argv.slice(2));

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    if (f === 'node_modules' || f === 'dist' || f.startsWith('.')) continue;
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

/** Khai báo JSON: mọi manifest. */
function manifestScreens() {
  const files = [
    ...readdirSync(path.join(ROOT, 'apps/api/src/phan-he')).map((d) => path.join(ROOT, 'apps/api/src/phan-he', d, 'bizcity.module.json')),
    ...readdirSync(path.join(ROOT, 'modules')).map((d) => path.join(ROOT, 'modules', d, 'bizcity.module.json')),
  ].filter(existsSync);
  const out = [];
  for (const f of files) {
    const j = JSON.parse(readFileSync(f, 'utf8'));
    for (const s of j.extensions?.screens ?? []) {
      out.push({ nguon: 'json', module: j.key, key: s.key, ma: s.code ?? s.key, nhan: s.label, duongDan: s.path ?? `/app/${j.key}`, loai: s.kind ?? null,
        thaoTac: Object.fromEntries(Object.entries(s.operations).map(([k, o]) => [k, o.permission])), tep: path.relative(ROOT, f).replaceAll('\\', '/') });
    }
  }
  return out;
}

/**
 * Khai báo TS (phân hệ cũ): nạp THẬT các tệp có lời gọi dangKyManHinh bằng tsx rồi đọc sổ màn — không đoán bằng regex
 * (nhiều phân hệ khai bằng hằng / vòng lặp).
 */
function tsScreens() {
  const api = path.join(ROOT, 'apps/api');
  const files = walk(path.join(api, 'src')).filter((p) => p.endsWith('.ts') && !p.endsWith(path.join('access', 'man-hinh.ts')) && /\bdangKyManHinh\(/.test(readFileSync(p, 'utf8')))
    .filter((p) => !p.endsWith('man-hinh-module.ts'));
  const tmp = path.join(api, '.kiem-ke-quyen.tmp.ts');
  const rel = (p) => './' + path.relative(api, p).replaceAll('\\', '/').replace(/\.ts$/, '.js');
  writeFileSync(tmp, [`import { danhSachManHinh } from './src/modules/access/man-hinh.js';`, ...files.map((p) => `import '${rel(p)}';`),
    `const tep = ${JSON.stringify(Object.fromEntries(files.map((p) => [rel(p), path.relative(ROOT, p).replaceAll('\\', '/')])))};`,
    `console.log('@@' + JSON.stringify(danhSachManHinh().map((m) => ({ key: m.key, ma: m.ma, nhan: m.nhan, duongDan: m.duongDan, thaoTac: Object.fromEntries(Object.entries(m.thaoTac).map(([k, t]) => [k, t.quyen])) }))));`,
    'process.exit(0);'].join('\n'));
  try {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/tsx/dist/cli.mjs'), tmp], { cwd: api, encoding: 'utf8', maxBuffer: 64 << 20 });
    const line = (r.stdout ?? '').split('\n').find((l) => l.startsWith('@@'));
    if (!line) throw new Error(`Không nạp được sổ màn TS: ${r.stderr?.slice(-2000)}`);
    const nhom = (k) => k.split('.')[0];
    return JSON.parse(line.slice(2)).map((m) => ({ nguon: 'ts', module: nhom(m.key), ...m, loai: null, tep: 'apps/api/src/phan-he/' + nhom(m.key) }));
  } finally { rmSync(tmp, { force: true }); }
}

async function menuItems() {
  const { createServer } = await import(path.join(ROOT, 'node_modules/vite/dist/node/index.js').replaceAll('\\', '/').replace(/^([A-Za-z]):/, 'file:///$1:'));
  const web = path.join(ROOT, 'apps/web');
  const s = await createServer({ root: web, configFile: path.join(web, 'vite.config.ts'), server: { middlewareMode: true, hmr: false }, logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  try {
    const m = await s.ssrLoadModule('/src/layout/menu.ts');
    const out = [];
    const rec = (items, nhom) => { for (const x of items) { if (x.path) out.push({ nhom, ma: x.code ?? null, nhan: x.label, duongDan: x.path.split('?')[0], quyenMenu: x.permission ?? null }); if (x.children) rec(x.children, nhom); } };
    for (const g of m.CORE_MENU) rec(g.children ?? [], g.label);
    return out;
  } finally { await s.close(); }
}

const ngoaiLeFile = path.join(ROOT, 'docs/standard/phan-quyen/ngoai-le.json');
const ngoaiLe = existsSync(ngoaiLeFile) ? JSON.parse(readFileSync(ngoaiLeFile, 'utf8')) : [];
const screens = [...tsScreens(), ...manifestScreens()];
const byPath = new Map();
for (const s of screens) if (!byPath.has(s.duongDan)) byPath.set(s.duongDan, s);
const menu = await menuItems();
const seen = new Set();
const rows = [];
for (const x of menu) {
  if (seen.has(x.duongDan)) continue;
  seen.add(x.duongDan);
  const s = byPath.get(x.duongDan);
  const nl = ngoaiLe.find((n) => n.path === x.duongDan);
  rows.push({ ...x, khaiBao: s ? `${s.nguon}:${s.key}` : null, module: s?.module ?? null, thaoTac: s ? Object.keys(s.thaoTac) : [], trangThai: s ? 'da-khai' : x.quyenMenu ? 'quyen-menu' : nl ? 'ngoai-le' : 'thieu', lyDo: nl?.ly_do ?? null });
}
const soDir = path.join(ROOT, 'apps/api/src/modules/access/so-chuc-nang');
const trongSo = new Set(readdirSync(soDir).filter((f) => f.endsWith('.json')).flatMap((f) => JSON.parse(readFileSync(path.join(soDir, f), 'utf8')).chucNang.map((c) => c.duongDan.split('?')[0])));
const thieu = rows.filter((r) => r.trangThai === 'thieu');
const thieuSo = rows.filter((r) => !trongSo.has(r.duongDan));
const tong = {
  menuDuongDan: rows.length,
  daKhai: rows.filter((r) => r.trangThai === 'da-khai').length,
  quyenMenu: rows.filter((r) => r.trangThai === 'quyen-menu').length,
  ngoaiLe: rows.filter((r) => r.trangThai === 'ngoai-le').length,
  thieu: thieu.length,
  thieuSo: thieuSo.length,
  khaiBaoTs: screens.filter((s) => s.nguon === 'ts').length,
  khaiBaoJson: screens.filter((s) => s.nguon === 'json').length,
  thaoTac: screens.reduce((a, s) => a + Object.keys(s.thaoTac).length, 0),
  khongTrenMenu: screens.filter((s) => !seen.has(s.duongDan)).length,
};
const theoModule = {};
for (const s of screens) { const t = (theoModule[s.module] ??= { chucNang: 0, thaoTac: 0 }); t.chucNang++; t.thaoTac += Object.keys(s.thaoTac).length; }

console.log('KIỂM KÊ KHAI BÁO CHỨC NĂNG');
console.table(tong);
console.table(theoModule);
if (thieu.length) { console.log(`Chưa khai quyền (${thieu.length}):`); for (const r of thieu) console.log(`  ${r.ma ?? '-'}  ${r.nhan}  ${r.duongDan}  [${r.nhom}]`); }
if (thieuSo.length) { console.log(`Chưa có trong Sổ chức năng (${thieuSo.length}):`); for (const r of thieuSo) console.log(`  ${r.ma ?? '-'}  ${r.nhan}  ${r.duongDan}  [${r.nhom}]`); }
if (args.has('--kiem') && (thieu.length || thieuSo.length)) process.exit(1);
