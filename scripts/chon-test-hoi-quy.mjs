#!/usr/bin/env node
// [2026-12-21 11:44 AM Johnny Chu - Chu Hoàng Anh] HQ-NHANH — bộ chọn test cho bước hồi quy của hook (chữ chốt docs/ops/HOI-QUY-TRUOC-KHI-DAY.md §3.1):
//   đồ thị import tĩnh (dừng ở hub app.ts / test/helpers.ts) + tiền tố route /api/v1/…; thay `vitest related` (dò đồ thị 753 tệp test mất ~4–8 phút mỗi lượt).
/**
 * CHỌN TEST HỒI QUY — từ danh sách tệp nhánh đổi, chọn các tệp test của apps/api cần chạy lại. Không phụ thuộc gói ngoài.
 *
 *   node scripts/chon-test-hoi-quy.mjs <tệp đổi…>        # in tệp test được chọn (tính từ apps/api), lý do, cảnh báo phạm vi rộng
 *   node scripts/chon-test-hoi-quy.mjs --json <tệp đổi…>
 *
 * Là phép suy đoán, không phải bằng chứng đủ: phần thiếu được báo trong `rong`; cả bộ chạy bằng `npm run kiem:hoi-quy`.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Tệp test mà hook chạy (vitest của apps/api, gốc apps/api). */
const API_TEST = /^apps\/api\/.*\.(test|spec)\.[cm]?[jt]sx?$/;
const MA = /\.(ts|tsx|mts|cts|js|mjs|cjs)$/;
const BO_QUA_THU_MUC = new Set(['node_modules', 'dist', 'coverage', '.bizcity', '.bizcity-tmp', '.git', 'web']);
/** Điểm hub: gần như mọi test đi qua; đồ thị dừng ở đây, phần ảnh hưởng qua hub do tiền tố route bắt. */
export const HUB = ['apps/api/src/app.ts', 'apps/api/test/helpers.ts'];
/** Tệp nguồn import từ chừng này tệp trở lên cũng là hub (tệp gom: phan-he/loi.ts, index của gói / module). */
export const HUB_FANOUT = 30;
/** Tệp đổi có ảnh hưởng rộng hơn phần chọn được. */
const RONG = [/^apps\/api\/src\/app\.ts$/, /^apps\/api\/test\/(helpers|setup|global-setup)\.ts$/, /^apps\/api\/vitest\.config\.ts$/, /^packages\/kernel\//];
/** Số tệp test tối đa hook chạy (tuần tự ~20–30 giây / tệp); đặt HOI_QUY_MAX_TEP_TEST để đổi. */
export const CHON_MAX = Number(process.env.HOI_QUY_MAX_TEP_TEST) > 0 ? Number(process.env.HOI_QUY_MAX_TEP_TEST) : 20;

const posix = (p) => p.replace(/\\/g, '/');

function liet(root) {
  const out = [];
  const di = (rel) => {
    let ds; try { ds = readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return; } // nuot-loi: thư mục không đọc được ⇒ bỏ qua nhánh đó
    for (const d of ds) {
      const r = rel ? `${rel}/${d.name}` : d.name;
      if (d.isDirectory()) { if (!BO_QUA_THU_MUC.has(d.name)) di(r); }
      else if (MA.test(d.name) && !d.name.endsWith('.d.ts')) out.push(r);
    }
  };
  for (const g of ['apps/api', 'packages', 'modules']) di(g);
  return out;
}

/** Tên gói workspace ⇒ thư mục (đường dẫn repo). */
function goi(root) {
  const m = new Map();
  for (const g of ['packages', 'modules']) {
    let ds; try { ds = readdirSync(path.join(root, g)); } catch { continue; } // nuot-loi: repo không có thư mục này
    for (const d of ds) for (const sub of ['', '/domain', '/api']) {
      const pj = path.join(root, g, d + sub, 'package.json');
      if (!existsSync(pj)) continue;
      try { const n = JSON.parse(readFileSync(pj, 'utf8')).name; if (n) m.set(n, `${g}/${d}${sub}`); } catch { /* nuot-loi: package.json hỏng ⇒ không giải được tên gói đó */ }
    }
  }
  return m;
}

const IMPORT = /(?:^|[^\w.$])(?:import|export)\s[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]|(?:^|[^\w.$])import\s*\(\s*['"]([^'"]+)['"]\s*\)|(?:^|[^\w.$])import\s+['"]([^'"]+)['"]/g;

/** Đồ thị ngược: tệp ⇒ các tệp import nó. Cùng nội dung tệp: trả kèm để tìm tiền tố route. */
export function dungDoThi(root) {
  const files = liet(root);
  const co = new Set(files);
  const pk = goi(root);
  const tim = (p) => [p, p.replace(/\.[cm]?js$/, '.ts'), p.replace(/\.js$/, '.tsx'), p.replace(/\.mjs$/, '.mts'), `${p}.ts`, `${p}.tsx`, `${p}.js`, `${p}.mjs`, `${p}/index.ts`, `${p}/index.js`].find((c) => co.has(c));
  const giai = (tu, spec) => {
    if (spec.startsWith('.')) return tim(path.posix.normalize(path.posix.join(path.posix.dirname(tu), spec)));
    const m = /^(@[^/]+\/[^/]+|[^@./][^/]*)(?:\/(.*))?$/.exec(spec);
    const dir = m && pk.get(m[1]);
    if (!dir) return undefined;
    return m[2] ? tim(`${dir}/src/${m[2]}`) ?? tim(`${dir}/${m[2]}`) : tim(`${dir}/src/index`) ?? tim(`${dir}/index`);
  };
  const nguoc = new Map();
  const noiDung = new Map();
  for (const f of files) {
    const s = readFileSync(path.join(root, f), 'utf8');
    noiDung.set(f, s);
    for (const m of s.matchAll(IMPORT)) {
      const t = giai(f, m[1] ?? m[2] ?? m[3]);
      if (!t || t === f) continue;
      if (!nguoc.has(t)) nguoc.set(t, new Set());
      nguoc.get(t).add(f);
    }
  }
  const fan = new Map();
  for (const ps of nguoc.values()) for (const p of ps) fan.set(p, (fan.get(p) ?? 0) + 1);
  const hubTuDong = new Set([...fan].filter(([p, n]) => n >= HUB_FANOUT && !API_TEST.test(p)).map(([p]) => p));
  return { files, nguoc, noiDung, hubTuDong };
}

const ROUTE = /['"`]\/api\/v1\/([a-z0-9][a-z0-9-]*)(?:\/([a-z0-9][a-z0-9-]*))?/g;
/** Tiền tố route trong một đoạn mã: /api/v1/<nhóm>; riêng m/<key> và addins/<id> giữ hai đoạn. */
export function tienToRoute(src) {
  const out = new Set();
  for (const m of String(src).matchAll(ROUTE)) {
    if (m[1] === 'm' || m[1] === 'addins') { if (m[2]) out.add(`/api/v1/${m[1]}/${m[2]}`); }
    else out.add(`/api/v1/${m[1]}`);
  }
  return out;
}
const goiTien = (s, t) => new RegExp(`${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[/'"\`?])`).test(s);

function khoaModule(root, f) {
  const m = /^modules\/([^/]+)\//.exec(f);
  if (!m) return null;
  try { return JSON.parse(readFileSync(path.join(root, 'modules', m[1], 'bizcity.module.json'), 'utf8')).key ?? m[1]; } catch { return m[1]; } // nuot-loi: thiếu manifest ⇒ dùng tên thư mục
}

/**
 * names: tệp nhánh đổi (đường dẫn repo). Trả
 *   { tests: tệp test sẽ chạy (tính từ apps/api, đã sắp, tối đa max), tong: số tệp test liên quan, motPhan: tong > max,
 *     rong: [{ file, why }], lyDo: Map<test, tệp đổi[]> }.
 * Xếp hạng khi phải cắt: khoảng cách import (gần trước), rồi số tiền tố route tệp test dùng (ít = tập trung vào phần này), rồi tên.
 * doThi: truyền vào để dùng lại (test); mặc định dựng mới.
 */
export function chonTestHoiQuy(root, names, { max = CHON_MAX, doThi } = {}) {
  const g = doThi ?? dungDoThi(root);
  const hub = new Set([...HUB, ...(g.hubTuDong ?? [])]);
  const hubCoDinh = new Set(HUB);
  const testApi = g.files.filter((f) => API_TEST.test(f));
  const lyDo = new Map();
  const hang = new Map(); // test ⇒ khoảng cách nhỏ nhất
  const them = (t, vi, d) => {
    if (!lyDo.has(t)) lyDo.set(t, new Set());
    lyDo.get(t).add(vi);
    hang.set(t, Math.min(hang.get(t) ?? Infinity, d));
  };
  const rong = [];
  for (const raw of [...new Set(names.map((n) => posix(n.trim())).filter(Boolean))].sort()) {
    if (RONG.some((re) => re.test(raw))) rong.push({ file: raw, why: raw.startsWith('packages/kernel/') ? 'Kernel: ảnh hưởng mọi luồng ghi sổ' : 'hạ tầng test / app dùng chung' });
    if (!g.noiDung.has(raw)) continue;
    if (API_TEST.test(raw)) { them(raw, raw, 0); continue; }
    // đi ngược theo import (theo bề rộng, có khoảng cách), dừng ở hub
    const kc = new Map([[raw, 0]]);
    const q = [raw];
    while (q.length) {
      const f = q.shift();
      if (API_TEST.test(f)) { them(f, raw, kc.get(f)); continue; }
      if (hub.has(f) && f !== raw) continue;
      for (const p of g.nguoc.get(f) ?? []) if (!kc.has(p)) { kc.set(p, kc.get(f) + 1); q.push(p); }
    }
    // tiền tố route của tệp đổi và tệp import nó trực tiếp (vd routes.ts gọi service); module: /api/v1/m/<key>
    const tien = new Set();
    for (const [f, d] of kc) if (d <= 1 && !API_TEST.test(f) && !hubCoDinh.has(f)) for (const t of tienToRoute(g.noiDung.get(f))) tien.add(t);
    const k = khoaModule(root, raw);
    if (k) tien.add(`/api/v1/m/${k}`);
    if (tien.size) for (const t of testApi) if ([...tien].some((x) => goiTien(g.noiDung.get(t), x))) them(t, raw, 1);
  }
  const rongTest = (t) => tienToRoute(g.noiDung.get(t)).size;
  const xep = [...lyDo.keys()].sort((x, y) => hang.get(x) - hang.get(y) || rongTest(x) - rongTest(y) || (x < y ? -1 : x > y ? 1 : 0));
  const rel = (t) => path.posix.relative('apps/api', t);
  return {
    tests: xep.slice(0, max).map(rel).sort(), tong: xep.length, motPhan: xep.length > max, rong,
    lyDo: new Map(xep.map((t) => [rel(t), [...lyDo.get(t)].sort()])),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const names = args.filter((a) => a !== '--json');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const t0 = Date.now();
  const r = chonTestHoiQuy(root, names);
  if (json) console.log(JSON.stringify({ ...r, lyDo: Object.fromEntries(r.lyDo), ms: Date.now() - t0 }, null, 2));
  else {
    console.log(`${r.tests.length}/${r.tong} tệp test${r.motPhan ? ` (một phần, tối đa ${CHON_MAX} — chạy đủ: npm run kiem:hoi-quy)` : ''} · ${Date.now() - t0} ms`);
    for (const t of r.tests) console.log(`  ${t}  ← ${r.lyDo.get(t).join(', ')}`);
    for (const x of r.rong) console.log(`  ! rộng: ${x.file} — ${x.why}`);
  }
}
