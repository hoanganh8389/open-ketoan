// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
/**
 * Chỉ mục tệp của một gốc (repo hoặc thư mục module) + trợ giúp đọc / grep. Mỗi worker tự dựng một bản, có cache.
 * Đường dẫn trả ra luôn là tương đối, dấu '/'.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const IGNORE_DIRS = new Set(['node_modules', 'dist', '.git', 'coverage', 'backups', '.bizcity', '.vite', '.turbo']);
/** Không bao giờ quét: kết quả chạy và bộ dữ liệu cố ý sai của chính bộ kiểm. */
const DEFAULT_EXCLUDE = ['tests/conformance/output', 'tests/conformance/fixtures', 'apps/api/data', 'data'];

export function createRepo(root, { exclude = DEFAULT_EXCLUDE } = {}) {
  root = path.resolve(root);
  const text = new Map();
  let index = null;

  const toRel = (abs) => path.relative(root, abs).split(path.sep).join('/');
  const plain = (rel) => path.join(root, ...rel.split('/'));
  // [2026-12-01 09:20 PM Johnny Chu - Chu Hoàng Anh] DOI-NGUON-0.7.7 — §8: nền riêng packages/{platform, contracts, module-sdk} đã bỏ: lõi open-silk cài từ tgz Release (có src/).
  //   Đường cũ không còn ⇒ đọc đúng tệp đó trong gói đã cài. contracts: phần chung ở @bizcity/contracts, phần kế toán dời sang @ketoan/contracts.
  const CORE_PKG = [['packages/platform/', ['node_modules/@bizcity/platform/']], ['packages/server/', ['node_modules/@bizcity/server/']], ['packages/module-sdk/', ['node_modules/@bizcity/module-sdk/']],
    ['packages/contracts/', ['node_modules/@bizcity/contracts/', 'node_modules/@ketoan/contracts/']]];
  // [2026-12-07 01:20 AM Nguyễn Văn Thủy] FLOW — SO-CHUAN: thư mục thật của gói lõi. Bản main / dev tạm của hook trước khi đẩy không có node_modules ⇒ đọc
  //   gói đã cài ở repo chính (BIZCITY_CORE_NODE_MODULES, hook đặt); @ketoan/contracts là gói workspace ⇒ đọc của CHÍNH bản đang kiểm
  //   (packages/accounting-contracts), không mượn bản của nhánh khác qua liên kết node_modules. Trước đây bản tạm thiếu hơn chục tệp lõi ⇒ mốc so sánh
  //   đỏ giả, che mất đỏ thật của nhánh (đóng góp)
  const NM = fs.existsSync(path.join(root, 'node_modules')) ? path.join(root, 'node_modules') : (process.env.BIZCITY_CORE_NODE_MODULES || path.join(root, 'node_modules'));
  const OWN_KETOAN = path.join(root, 'packages', 'accounting-contracts');
  const pkgDir = (to) => {
    const name = to.replace(/^node_modules\//, '').replace(/\/$/, '');
    if (name === '@ketoan/contracts' && fs.existsSync(path.join(OWN_KETOAN, 'package.json'))) return OWN_KETOAN;
    return path.join(NM, ...name.split('/'));
  };
  const toAbs = (rel) => {
    const abs = plain(rel);
    const hit = CORE_PKG.find(([p]) => rel.startsWith(p) || rel === p.slice(0, -1));
    if (!hit || fs.existsSync(abs)) return abs;
    const tail = rel.slice(hit[0].length);
    // gói contracts / module-sdk chỉ phát hành dist/ (không src/): src/X.ts ⇒ dist/X.js (cùng khai báo, vd ERROR_CODES = { … })
    const tails = [tail, ...(/^src\/.+\.ts$/.test(tail) ? [tail.replace(/^src\//, 'dist/').replace(/\.ts$/, '.js')] : [])];
    for (const to of hit[1]) for (const t of tails) { const alt = path.join(pkgDir(to), ...t.split('/').filter(Boolean)); if (fs.existsSync(alt)) return alt; }
    return abs;
  };
  /**
   * Văn bản nguồn của một gói lõi (platform | contracts | module-sdk) để kiểm tra cứu DỮ LIỆU (mã lỗi, mã phát hiện…), không để soi mã lõi:
   * còn nền riêng ⇒ các .ts trong packages/<gói>/src; đã đổi nguồn ⇒ src/*.ts của gói đã cài, không có src thì dist/*.js.
   */
  function coreText(pkg) {
    const own = files({ under: [`packages/${pkg}/src`], ext: ['.ts'] });
    if (own.length) return own.map((f) => read(f) ?? '').join('\n');
    const hit = CORE_PKG.find(([p]) => p === `packages/${pkg}/`);
    const out = [];
    const sub = (dir, ext) => { let es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of es) { const abs = path.join(dir, e.name); if (e.isDirectory()) sub(abs, ext); else if (e.name.endsWith(ext) && !e.name.endsWith('.d.ts')) out.push(fs.readFileSync(abs, 'utf8')); } };
    for (const to of hit?.[1] ?? []) { const base = pkgDir(to); if (fs.existsSync(path.join(base, 'src'))) sub(path.join(base, 'src'), '.ts'); else sub(path.join(base, 'dist'), '.js'); }
    return out.join('\n');
  }
  const excluded = (rel) => exclude.some((x) => rel === x || rel.startsWith(x + '/'));

  function walk(dir, out) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
    for (const e of entries) {
      if (IGNORE_DIRS.has(e.name)) continue;
      const abs = path.join(dir, e.name);
      const rel = toRel(abs);
      if (excluded(rel)) continue;
      if (e.isDirectory()) walk(abs, out);
      else if (e.isFile()) out.push(rel);
    }
    return out;
  }

  // Không liệt kê mã lõi: kiểm của open-ketoan không soi mã open-silk (thử rồi: kéo thêm phát hiện SC-LAYER / SC-SIG / SC-SEC của mã lõi).
  //   Kiểm nào cần DỮ LIỆU của lõi (mã lỗi, quyền, tín hiệu diag) thì đọc theo đường — read / exists / list đã ánh xạ sang gói.
  const all = () => (index ??= walk(root, []).sort());

  /** files({ under: ['apps/api/src'], ext: ['.ts'], match: /regex/, not: /regex/ }) */
  function files({ under, ext, match, not } = {}) {
    return all().filter((f) =>
      (!under || under.some((u) => u === '.' || f === u || f.startsWith(u.replace(/\/$/, '') + '/'))) &&
      (!ext || ext.some((x) => f.endsWith(x))) &&
      (!match || match.test(f)) &&
      (!not || !not.test(f)));
  }

  function read(rel) {
    if (!text.has(rel)) {
      try { text.set(rel, fs.readFileSync(toAbs(rel), 'utf8').replace(/^﻿/, '')); } catch { text.set(rel, null); }
    }
    return text.get(rel);
  }

  const lines = (rel) => (read(rel) ?? '').split(/\r?\n/);
  const exists = (rel) => fs.existsSync(toAbs(rel));
  const isDir = (rel) => { try { return fs.statSync(toAbs(rel)).isDirectory(); } catch { return false; } };
  const json = (rel) => { const t = read(rel); return t == null ? undefined : JSON.parse(t); };
  const list = (rel) => { try { return fs.readdirSync(toAbs(rel)).sort(); } catch { return []; } };
  /** Băm nội dung đã chuẩn hoá xuống dòng (CRLF trên Windows không làm đổi băm). */
  const hash = (rel) => 'sha256:' + createHash('sha256').update((read(rel) ?? '').replace(/\r\n/g, '\n')).digest('hex');

  /**
   * Grep từng dòng. `re` không cần cờ g. Trả { file, line, text }.
   * `skipComments`: bỏ dòng chỉ là chú thích (//, *, --).
   */
  function grep(re, opts = {}) {
    const out = [];
    for (const f of files(opts)) {
      const ls = lines(f);
      for (let i = 0; i < ls.length; i++) {
        const t = ls[i];
        if (opts.skipComments && /^\s*(\/\/|\*|\/\*|--)/.test(t)) continue;
        if (re.test(t)) out.push({ file: f, line: i + 1, text: t.trim().slice(0, 200) });
      }
    }
    return out;
  }

  // đã đổi nguồn = không còn thư mục nền riêng packages/platform (exists() đã ánh xạ sang gói đã cài nên không dùng được để hỏi điều này)
  const switched = !fs.existsSync(plain('packages/platform'));
  return { root, files, read, lines, exists, isDir, json, list, hash, grep, toAbs, coreText, switched };
}

/** Khoá phân hệ / add-in / module mà một tệp thuộc về (dùng cho bảng điểm theo module). */
export function moduleOf(file) {
  if (!file) return null;
  let m = /^apps\/(?:api|web)\/src\/phan-he\/([^/]+)\//.exec(file);
  if (m) return `phan-he:${m[1]}`;
  m = /^apps\/(?:api|web)\/src\/addins\/([^/]+)\//.exec(file);
  if (m) return `addin:${m[1]}`;
  m = /^modules\/([^/]+)\//.exec(file); // cây đích Phase 3
  if (m) return `module:${m[1]}`;
  return null;
}
