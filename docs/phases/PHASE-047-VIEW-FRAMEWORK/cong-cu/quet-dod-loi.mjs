#!/usr/bin/env node
// [2026-12-14 10:40 PM Võ Hoàng] PHASE-047 — S047-3: quét bằng chứng DoD v0.9 §16.2 cho từng thành phần của @bizcity/web-shell ở một thẻ lõi (đóng góp)
/**
 * Quét thô, chỉ để chỉ chỗ đọc tay — không chấm điểm. Mỗi thành phần: số dòng thân hàm, số thuộc tính a11y (aria-*, role),
 * số chỗ xử lý phím / con trỏ, màu viết thẳng, chữ tiếng Việt ngoài chú thích, lời gọi i18n, tên trạng thái gặp trong thân hàm,
 * tệp test gọi tới (trừ test/chup), kịch bản chụp ảnh (test/chup), tài liệu, ví dụ, số lần CHANGELOG nhắc tên.
 *
 *   git -C <open-silk> worktree add --detach <thư mục> v0.8.0
 *   node docs/phases/PHASE-047-VIEW-FRAMEWORK/cong-cu/quet-dod-loi.mjs <thư mục> [--bo 080|082] [--json]
 */
import fs from 'node:fs';
import path from 'node:path';

const BO = {
  '080': { Btn: 'ui-kit.tsx', DataGrid: 'data-grid.tsx', ColumnFilterPop: 'components.tsx', Pager: 'ui-kit.tsx', Search: 'ui-kit.tsx', DateRange: 'filter-kit.tsx',
    FilterLayout: 'filter-kit.tsx', SavedViews: 'components.tsx', Modal: 'form-kit.tsx', Confirm: 'ui-kit.tsx', Sheet: 'ui-kit.tsx', Field: 'form-kit.tsx',
    ListScreen: 'components.tsx', DashboardScreen: 'dashboard.tsx', Loading: 'ui-kit.tsx', Empty: 'ui-kit.tsx', ErrorBox: 'ui-kit.tsx', State: 'ui-kit.tsx',
    Toast: 'ui-kit.tsx', KpiStrip: 'kpi-strip.tsx' },
  '082': { DialogHost: 'dialog-host.tsx', confirmDialog: 'dialog-host.tsx', DocumentHeader: 'document-kit.tsx', DocumentTabs: 'document-kit.tsx',
    DocumentSummary: 'document-kit.tsx', AttachmentPanel: 'document-kit.tsx', ValidationSummary: 'document-kit.tsx', DocumentActionBar: 'document-kit.tsx',
    GridFooter: 'grid-footer.tsx', LineGrid: 'line-grid.tsx', ListToolbar: 'list-actions.tsx', RowActionMenu: 'list-actions.tsx', BulkActionBar: 'list-actions.tsx',
    SplitPane: 'quick-view.tsx', QuickView: 'quick-view.tsx', ScopeSelector: 'scope-selector.tsx', ScopePanel: 'scope-selector.tsx' },
};
const args = process.argv.slice(2);
const R = args.find((a) => !a.startsWith('--') && !/^\d{3}$/.test(a));
if (!R) { console.error('Cần thư mục open-silk đã checkout đúng thẻ'); process.exit(2); }
const comps = BO[args[args.indexOf('--bo') + 1] ?? '080'] ?? BO['080'];
const W = path.join(R, 'packages/web-shell');
const walk = (d, ext, out = []) => {
  if (!fs.existsSync(d)) return out;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, ext, out); else if (ext.test(e.name)) out.push(p);
  }
  return out;
};
const read = (fs2) => fs2.map((f) => [f, fs.readFileSync(f, 'utf8')]);
const tests = read(walk(path.join(W, 'test'), /\.m?[jt]sx?$/));
const docs = read(walk(path.join(R, 'docs'), /\.md$/).concat(walk(W, /README\.md$/)));
const ex = read(walk(path.join(R, 'examples'), /\.(tsx?|mjs|jsx?)$/).concat(walk(path.join(R, 'templates'), /\.(tsx?|mjs|jsx?)$/)));
const changelog = fs.readFileSync(path.join(R, 'CHANGELOG.md'), 'utf8');
const VI = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
const body = (src, n) => {
  const m = new RegExp(`^export (function|const) ${n}\\b`, 'm').exec(src);
  if (!m) return '';
  const rest = src.slice(m.index + 10); const k = rest.search(/^export /m);
  return src.slice(m.index, k < 0 ? undefined : m.index + 10 + k);
};
const noComments = (s) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const cnt = (s, re) => (s.match(re) || []).length;
const rows = Object.entries(comps).map(([n, f]) => {
  const b = noComments(body(fs.readFileSync(path.join(W, 'src', f), 'utf8'), n));
  const use = new RegExp(`(<${n}[\\s/>]|\\b${n}\\(|\\.${n}\\b|\\b${n}\\b[,}])`);
  const isChup = (p) => p.includes(`${path.sep}chup${path.sep}`);
  return {
    ten: n, tep: f, dong: b.split('\n').length,
    a11y: cnt(b, /aria-[a-z]+|role[=:]/g), phim: cnt(b, /onKeyDown|tabIndex|autoFocus|\.focus\(|Escape|ArrowDown|ArrowUp|'Tab'/g),
    mauCung: cnt(b, /#[0-9a-fA-F]{3,8}\b|rgba?\(/g),
    chuViet: b.split('\n').filter((l) => VI.test(l)).length, i18n: cnt(b, /\bt\(|useT\(|useText\(/g),
    trangThai: [...new Set(b.match(/\b(loading|busy|empty|error|disabled|invalid|selected|readOnly|denied)\b/g) || [])].join(','),
    test: tests.filter(([p, s]) => !isChup(p) && use.test(s)).map(([p]) => path.basename(p)),
    chup: tests.filter(([p, s]) => isChup(p) && use.test(s)).map(([p]) => path.basename(p)),
    taiLieu: docs.filter(([, s]) => new RegExp(`\\b${n}\\b`).test(s)).length,
    viDu: ex.filter(([, s]) => use.test(s)).length,
    changelog: cnt(changelog, new RegExp(`\\b${n}\\b`, 'g')),
  };
});
if (args.includes('--json')) { console.log(JSON.stringify(rows, null, 1)); process.exit(0); }
console.log('| Thành phần | Tệp | Dòng | a11y | Phím | Màu cứng | Chữ VI | i18n | Trạng thái | Test | Chụp | Tài liệu | Ví dụ | CHANGELOG |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.ten} | ${r.tep} | ${r.dong} | ${r.a11y} | ${r.phim} | ${r.mauCung} | ${r.chuViet} | ${r.i18n} | ${r.trangThai || '—'} | ${r.test.length} | ${r.chup.length} | ${r.taiLieu} | ${r.viDu} | ${r.changelog} |`);
