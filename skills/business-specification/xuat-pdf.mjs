#!/usr/bin/env node
// [2026-12-14 06:30 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — Markdown + hình .svg → PDF (một nguồn, hai bản luôn cùng nội dung)
// node skills/business-specification/xuat-pdf.mjs <tài-liệu>.md [--out <tệp>.pdf]   xuất PDF, rồi báo phần còn thiếu so với KHUON.md
// node skills/business-specification/xuat-pdf.mjs <tài-liệu>.md --kiem               chỉ kiểm, không cần Chrome
// Mã thoát: 0 đủ · 1 không chạy được · 2 tài liệu còn thiếu (PDF nháp vẫn có)
// Dùng `marked` có sẵn của repo và Chrome / Edge / Chromium trên máy (CHROME_PATH nếu để chỗ khác).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const doc = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const loi = (s) => { console.error(s); process.exit(1); };
const [tep, ...con] = process.argv.slice(2);
if (!tep || !existsSync(tep)) loi('Cách dùng: node skills/business-specification/xuat-pdf.mjs <tài-liệu>.md [--out <tệp>.pdf]');
const thuMuc = path.dirname(fileURLToPath(import.meta.url));

// [2026-12-14 11:20 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — đo phiên mới: chỉ 1/4 viết đủ khuôn, nên công cụ tự báo phần thiếu. Chỉ kiểm cấu trúc, không chấm nghiệp vụ đúng hay sai.
function conThieu(md) {
  const thieu = [];
  const muc = new Map([...md.matchAll(/^##\s+(\d+)\.?\s+(.+)\n([\s\S]*?)(?=^##\s|(?![\s\S]))/gm)].map((m) => [m[1], { ten: m[2].trim(), than: m[3] }]));
  const khuon = [...doc(path.join(thuMuc, 'KHUON.md')).matchAll(/^\| (\d+) \| ([^|]+?) \|/gm)];
  for (const [, so, ten] of khuon) {
    const m = muc.get(so);
    if (!m) thieu.push(`Mục ${so}. ${ten}: chưa có`);
    else if (m.ten !== ten) thieu.push(`Mục ${so}: tên phải là "${ten}", đang là "${m.ten}"`);
    else if (!m.than.trim()) thieu.push(`Mục ${so}. ${ten}: trống`);
  }
  const than = (so) => muc.get(so)?.than ?? '';
  for (const so of ['6', '8']) if (muc.has(so) && !/!\[[^\]]*\]\([^)]+\)/.test(than(so)) && !/không áp dụng/i.test(than(so))) thieu.push(`Mục ${so}: chưa có hình vẽ`);
  const fr = [...than('11').matchAll(/^\|\s*(FR\d+)\s*\|/gm)].map((m) => m[1]);
  const uat = than('16').split('\n').filter((d) => /^\|\s*UAT\d+\s*\|/.test(d));
  if (muc.has('11') && !fr.length) thieu.push('Mục 11: chưa có yêu cầu nào mang mã FR01…');
  for (const f of fr) if (!uat.some((d) => new RegExp(`\\b${f}\\b`).test(d))) thieu.push(`${f}: chưa có UAT nào ở mục 16 nối tới`);

  const giao = /^silk_handoff:\n([\s\S]*?)(?=^```|(?![\s\S]))/m.exec(md)?.[1];
  if (!giao) return [...thieu, 'Mục 20: chưa có khối silk_handoff'];
  const khoa = [.../silk_handoff:\n([\s\S]*?)```/.exec(doc(path.join(thuMuc, 'KHUON.md')))[1].matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]);
  for (const k of khoa) if (!new RegExp(`^ {2}${k}:`, 'm').test(giao)) thieu.push(`silk_handoff: thiếu ${k}`);
  // ID Silk của chính repo này phải có thật trong danh mục.
  const danhMuc = doc(path.join(thuMuc, '../../docs/silk/index.json'));
  for (const [, id, con] of giao.matchAll(/\{\s*id:\s*([\w.-]+)([^}]*)\}/g)) if (/open-ketoan/.test(con) && !danhMuc.includes(`"${id}"`)) thieu.push(`silk_handoff: Silk "${id}" không có trong docs/silk/index.json`);
  if (/^ {2}blocking:\s*\[\s*[^\]\s]/m.test(giao) && !/chưa sẵn sàng triển khai/i.test(than('17'))) thieu.push('Mục 17: còn câu hỏi chặn thì phải kết luận "Chưa sẵn sàng triển khai"');
  return thieu;
}
function baoThieu() {
  const thieu = conThieu(doc(tep));
  if (!thieu.length) return console.log('Đủ khuôn hai mươi mục. Đây là kiểm cấu trúc; nội dung đúng hay sai do người phụ trách nghiệp vụ duyệt.');
  console.error(`Tài liệu còn thiếu ${thieu.length} chỗ (bản nháp):\n${thieu.map((t) => `  - ${t}`).join('\n')}`);
  process.exitCode = 2;
}
if (con.includes('--kiem')) { baoThieu(); process.exit(); }

const iOut = con.indexOf('--out');
const ra = path.resolve(iOut >= 0 && con[iOut + 1] ? con[iOut + 1] : tep.replace(/\.md$/i, '') + '.pdf');

const { marked } = await import('marked').catch(() => loi('Thiếu gói marked: chạy npm ci ở gốc repo.'));
const trinhDuyet = [process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => p && existsSync(p));
if (!trinhDuyet) loi('Không thấy Chrome / Edge / Chromium. Đặt CHROME_PATH rồi chạy lại. Bản Markdown vẫn dùng được.');

const goc = path.dirname(path.resolve(tep));
const md = doc(tep).replace(/<!--[\s\S]*?-->/g, '');
const tieuDe = (/^#\s+(.+)$/m.exec(md)?.[1] ?? path.basename(tep)).replace(/[<>&]/g, '');
// Hình .svg đưa thẳng vào trang để chữ trong hình chọn và chép được.
const than = marked.parse(md, { gfm: true }).replace(/<p>\s*<img src="([^"]+\.svg)"[^>]*>\s*<\/p>/g, (_, src) => {
  const p = path.join(goc, decodeURIComponent(src));
  if (!existsSync(p)) loi(`Thiếu hình ${src}`);
  return `<figure>${readFileSync(p, 'utf8').replace(/<\?xml[^>]*>|<!--[\s\S]*?-->/g, '')}</figure>`;
});
const css = readFileSync(path.join(thuMuc, 'mau-pdf.css'), 'utf8');

const tam = mkdtempSync(path.join(os.tmpdir(), 'tai-lieu-nv-'));
try {
  const html = path.join(tam, 'trang.html');
  writeFileSync(html, `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${tieuDe}</title><base href="${pathToFileURL(goc)}/"><style>${css}</style></head><body>${than}</body></html>`);
  if (existsSync(ra)) rmSync(ra);
  execFileSync(trinhDuyet, ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--user-data-dir=${path.join(tam, 'ho-so')}`, `--print-to-pdf=${ra}`, pathToFileURL(html).href], { stdio: 'ignore', timeout: 90_000 });
} finally { try { rmSync(tam, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Chrome còn giữ tệp: hệ điều hành tự dọn */ } }
if (!existsSync(ra) || statSync(ra).size < 1000) loi('Chrome không tạo được PDF.');
console.log(`Đã tạo ${ra} (${Math.round(statSync(ra).size / 1024)} KB). Mở xem từng trang trước khi gửi.`);
baoThieu();
