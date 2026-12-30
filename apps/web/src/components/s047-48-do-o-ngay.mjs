// [2026-12-29 03:10 PM Johnny Chu - Chu Hoàng Anh] S047-48 — bài đo Edge: ô ngày bản app (input.o-tg) và bản lõi (span.bz-date.o-tg-boc > input) trong 11 vùng của app
// Chạy khi ghim lõi có open-backend #1183, trước khi merge PR nâng lõi:
//   1. cd apps/web && npx vite build --outDir <thư mục dựng>
//   2. node apps/web/src/components/s047-48-do-o-ngay.mjs <thư mục dựng> <thư mục @bizcity/web-shell của lõi mới (có dist/)>
// ĐẠT khi mọi vùng "=": độ rộng / cao ô, nút lịch cách mép phải ô ≤ 4px, chiều cao vùng không đổi. Biến EDGE = đường dẫn trình duyệt (mặc định Edge trên Windows).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const [buildDir, shellDir] = process.argv.slice(2);
if (!buildDir || !shellDir) { console.error('dùng: node s047-48-do-o-ngay.mjs <thư mục dựng app> <thư mục web-shell lõi>'); process.exit(2); }
const appCss = fs.readdirSync(path.join(buildDir, 'assets')).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(buildDir, 'assets', f), 'utf8')).join('\n');
const { FILTER_KIT_CSS } = await import(pathToFileURL(path.join(shellDir, 'dist/filter-kit.js')).href);
const { FORM_KIT_CSS } = await import(pathToFileURL(path.join(shellDir, 'dist/form-kit.js')).href);
if (!FILTER_KIT_CSS.includes(':where(.bz-date input)')) { console.error('lõi ở', shellDir, 'chưa có chỗ cắm ô ngày (open-backend #1183)'); process.exit(2); }

const cu = (cls = 'input', style = '') => `<input class="${cls} o-tg" data-o-tg="date" type="text" value="29/12/2026"${style ? ` style="${style}"` : ''}>`;
const moi = (cls = 'input', style = '') => `<span class="bz-date bz-date-date o-tg-boc"${style ? ` style="${style}"` : ''}><input class="${cls} o-tg${/width/.test(style) ? ' o-tg-rong' : ''}" data-o-tg="date" data-kind="date" type="text" value="29/12/2026"><button type="button" class="bz-date-btn">▦</button></span>`;

const VUNG = {
  'bz-field (Field lõi, phiếu)': (o) => `<div class="form-grid" style="width:600px"><div class="bz-field"><label>Ngày</label>${o()}</div></div>`,
  'field (div.field)': (o) => `<div style="width:600px"><div class="field"><label>Ngày</label>${o()}</div></div>`,
  'rp-filters .field (lọc báo cáo)': (o) => `<div class="rp-filters" style="width:900px"><div class="field"><label>Từ ngày</label>${o()}</div></div>`,
  'rp-field (lọc báo cáo mới)': (o) => `<div style="width:300px"><div class="rp-field"><label>Từ ngày</label>${o()}</div></div>`,
  'mh-head .field (đầu MH11)': (o) => `<div class="mh-head" style="width:600px"><div class="field"><label>Ngày hạch toán</label>${o()}</div></div>`,
  '.input.w-md trong hàng': (o) => `<div class="row" style="display:flex;gap:6px;width:700px"><span>Ngày</span>${o('input w-md')}</div>`,
  'style width:140 trong hàng': (o) => `<div class="row" style="display:flex;gap:6px;width:700px"><span>Ngày</span>${o('input', 'width:140px')}</div>`,
  'ô trong bảng (td)': (o) => `<table class="vf-grid" style="width:400px"><tr><td style="width:200px">${o()}</td></tr></table>`,
  'khối trơn (div)': (o) => `<div style="width:600px">${o()}</div>`,
  'dòng chữ (Từ … đến …)': (o) => `<div style="width:600px">Từ ${o()} đến ${o()}</div>`,
  'sub-field': (o) => `<div style="width:400px"><div class="sub-field">${o()}</div></div>`,
};

let body = '';
for (const [ten, f] of Object.entries(VUNG)) body += `<section data-vung="${ten}"><div class="cu">${f(cu)}</div><div class="moi">${f(moi)}</div></section>\n`;
const script = `
const kq = [];
for (const s of document.querySelectorAll('section')) {
  const a = s.querySelector('.cu input'), b = s.querySelector('.moi input'), w = s.querySelector('.moi .bz-date');
  const r = (e) => { const c = getComputedStyle(e); const q = e.getBoundingClientRect(); return { w: Math.round(q.width), h: Math.round(q.height), pl: c.paddingLeft, pr: c.paddingRight, bd: c.borderTopWidth + ' ' + c.borderTopColor, br: c.borderTopLeftRadius, fs: c.fontSize }; };
  const bt = s.querySelector('.moi .bz-date-btn').getBoundingClientRect(); const bi = b.getBoundingClientRect();
  kq.push({ vung: s.dataset.vung, cu: r(a), moi: r(b), khung: Math.round(w.getBoundingClientRect().width), nutLech: Math.round(bi.right - bt.right), caoCu: s.querySelector('.cu').offsetHeight, caoMoi: s.querySelector('.moi').offsetHeight });
}
document.body.setAttribute('data-kq', JSON.stringify(kq));`;
const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${appCss}</style><style>${FORM_KIT_CSS}</style><style>${FILTER_KIT_CSS}</style></head><body>${body}<script>${script}</script></body></html>`;
const tep = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'do-o-ngay-')), 'trang.html');
fs.writeFileSync(tep, html);
const edge = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const dom = execFileSync(edge, ['--headless=new', '--disable-gpu', '--virtual-time-budget=3000', '--dump-dom', pathToFileURL(tep).href], { encoding: 'utf8', maxBuffer: 64 << 20 });
const m = dom.match(/data-kq="([^"]*)"/);
if (!m) { console.error('không đọc được kết quả đo'); process.exit(2); }
const kq = JSON.parse(m[1].replace(/&quot;/g, '"'));
let lech = 0;
for (const x of kq) {
  const ok = x.cu.w === x.moi.w && x.cu.h === x.moi.h && x.caoCu === x.caoMoi && Math.abs(x.nutLech - 2) <= 2;
  if (!ok) lech++;
  console.log(ok ? '=' : '≠', x.vung.padEnd(30), 'cũ', `${x.cu.w}x${x.cu.h}`, '| mới', `${x.moi.w}x${x.moi.h}`, 'nút cách mép ô', x.nutLech, 'cao vùng', `${x.caoCu}→${x.caoMoi}`);
}
console.log(lech ? `LỆCH ${lech}/${kq.length} vùng` : `ĐẠT ${kq.length}/${kq.length} vùng`);
process.exit(lech ? 1 : 0);
