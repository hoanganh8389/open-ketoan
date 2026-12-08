#!/usr/bin/env node
// [2026-12-08 12:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-11: cổng đo app mỏng — đếm dòng theo nhóm N/L/L?/C/T/G từ bảng phân loại máy đọc
/**
 * Đếm dòng mã còn nằm trong open-ketoan theo nhóm của PHASE-046 (bảng docs/phases/PHASE-046-APP-MONG/phan-loai.json).
 * CHỈ ĐỌC: không ghi tệp, không gọi mạng, không cần `npm install`. Dòng = số ký tự xuống dòng (+1 nếu dòng cuối không có);
 * tệp nhị phân (có byte 0) không đếm. Danh sách tệp lấy từ `git ls-files` (giống cách đo W0).
 *
 *   node scripts/do-app-mong.mjs                 bảng khu × nhóm, so với số W0
 *   node scripts/do-app-mong.mjs --json          cùng số, dạng JSON (để ghi nhật ký / so giữa hai lần)
 *   node scripts/do-app-mong.mjs --chi-tiet ?    liệt kê tệp của một nhóm (vd `?` = chưa phân loại, `L`, `C`…), lớn trước
 *
 * Quy tắc khớp ĐẦU TIÊN thắng. Tệp trong phạm vi khu mà không khớp quy tắc nào là `?`: thêm quy tắc vào phan-loai.json, không đoán.
 * Chạy lại sau mỗi đợt; ghi số vào nhật ký checklist PHASE-046 (S046-11).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BANG = 'docs/phases/PHASE-046-APP-MONG/phan-loai.json';
export const NHOM = ['N', 'L', 'L?', 'C', 'T', 'G', '?'];

/** Mẫu đường dẫn → RegExp. `**` = nhiều thư mục (kể cả không), `*` = trong một tên, `{a,b}` = một trong (lồng `*` được). */
export function mauRegex(mau) {
  let re = '';
  for (let i = 0; i < mau.length; i++) {
    const c = mau[i];
    if (c === '*' && mau[i + 1] === '*') {
      i++;
      if (mau[i + 1] === '/') { i++; re += '(?:.*/)?'; } else re += '.*';
    } else if (c === '*') re += '[^/]*';
    else if (c === '{') re += '(?:';
    else if (c === '}') re += ')';
    else if (c === ',') re += '|';
    else re += c.replace(/[.+?^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

/** Chuẩn bị bảng: biên dịch mẫu một lần. */
export function napBang(bang) {
  const khu = bang.khu.map((k) => ({ ...k, goc: k.goc.map(mauRegex), bo: (k.bo ?? []).map(mauRegex) }));
  const quyTac = bang.quy_tac.map((q, i) => {
    if (!NHOM.includes(q.nhom) || q.nhom === '?') throw new Error(`quy_tac[${i}] (${q.mau}): nhóm "${q.nhom}" không có trong ${NHOM.slice(0, -1).join(' ')}`);
    return { ...q, re: mauRegex(q.mau) };
  });
  return { khu, quyTac, w0: bang.w0 ?? {} };
}

/** Một tệp → { khu, nhom, quyTac } hoặc null (ngoài mọi khu). */
export function phanLoai(tep, b) {
  const k = b.khu.find((x) => x.goc.some((r) => r.test(tep)) && !x.bo.some((r) => r.test(tep)));
  if (!k) return null;
  const q = b.quyTac.find((x) => x.re.test(tep));
  return { khu: k.id, nhom: q ? q.nhom : '?', quyTac: q ?? null };
}

export function demDong(buf) {
  if (buf.includes(0)) return 0;
  if (!buf.length) return 0;
  let n = 0;
  for (const c of buf) if (c === 10) n++;
  return buf[buf.length - 1] === 10 ? n : n + 1;
}

/** Đo: { khu: { id: { N, L, …, '?' , tong } }, tep: [{ tep, khu, nhom, dong, chac }] } */
export function do_(teps, b, doc) {
  const khu = Object.fromEntries(b.khu.map((k) => [k.id, Object.fromEntries([...NHOM, 'tong'].map((g) => [g, 0]))]));
  const tep = [];
  for (const t of teps) {
    const p = phanLoai(t, b);
    if (!p) continue;
    const dong = demDong(doc(t));
    khu[p.khu][p.nhom] += dong;
    khu[p.khu].tong += dong;
    tep.push({ tep: t, khu: p.khu, nhom: p.nhom, dong, chac: p.quyTac ? p.quyTac.chac !== false : false });
  }
  return { khu, tep };
}

const so = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

function inBang(kq, b) {
  const cot = NHOM;
  const dongTieuDe = `| Khu | ${cot.join(' | ')} | Cộng |`;
  const out = [dongTieuDe, `|---|${cot.map(() => '---:').join('|')}|---:|`];
  const cong = Object.fromEntries([...cot, 'tong'].map((g) => [g, 0]));
  for (const k of b.khu) {
    const r = kq.khu[k.id];
    const w = b.w0[k.id] ?? {};
    out.push(`| ${k.id} | ${cot.map((g) => (w[g] != null ? `${so(r[g])} (W0 ${so(w[g])})` : so(r[g]))).join(' | ')} | ${so(r.tong)} |`);
    for (const g of [...cot, 'tong']) cong[g] += r[g];
  }
  out.push(`| **Cộng** | ${cot.map((g) => `**${so(cong[g])}**`).join(' | ')} | **${so(cong.tong)}** |`);
  const khongPhaiN = cong.tong - cong.N - cong['?'];
  const chuaChac = kq.tep.filter((t) => !t.chac && t.nhom !== '?').reduce((s, t) => s + t.dong, 0);
  out.push('', `Không phải nghiệp vụ (L + L? + C + T + G): ${so(khongPhaiN)} dòng · chưa phân loại (?): ${so(cong['?'])} dòng · phân loại "chưa chắc": ${so(chuaChac)} dòng.`);
  return out.join('\n');
}

function main(argv) {
  const bang = napBang(JSON.parse(readFileSync(path.join(ROOT, BANG), 'utf8')));
  const teps = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0').filter(Boolean);
  const kq = do_(teps, bang, (t) => { try { return readFileSync(path.join(ROOT, t)); } catch { return Buffer.alloc(0); } });
  const head = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (argv.includes('--json')) {
    console.log(JSON.stringify({ commit: head, bang: BANG, khu: kq.khu }, null, 2));
    return 0;
  }
  const i = argv.indexOf('--chi-tiet');
  if (i >= 0) {
    const g = argv[i + 1] ?? '?';
    const ds = kq.tep.filter((t) => t.nhom === g).sort((a, b) => b.dong - a.dong);
    for (const t of ds) console.log(`${String(t.dong).padStart(6)}  ${t.khu.padEnd(4)} ${t.chac ? ' ' : '~'} ${t.tep}`);
    console.log(`${ds.length} tệp · ${so(ds.reduce((s, t) => s + t.dong, 0))} dòng nhóm ${g}${g === '?' ? ' — thêm quy tắc vào ' + BANG : ''}`);
    return 0;
  }
  console.log(`Đo app mỏng (PHASE-046 · S046-11) — commit ${head}, bảng ${BANG}\n`);
  console.log(inBang(kq, bang));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
