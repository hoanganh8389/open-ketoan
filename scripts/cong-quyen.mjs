#!/usr/bin/env node
// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — cổng gác quyền: Sổ chức năng là nơi khai duy nhất, mọi lần đẩy đều quét (đóng góp)
/**
 * CỔNG QUYỀN — quét Sổ chức năng (modules/phan-quyen/so-chuc-nang/*.json) trước mỗi lần đẩy. Đỏ = chặn.
 *
 *   node scripts/cong-quyen.mjs            quét, in vết thay đổi so với origin/main
 *   node scripts/cong-quyen.mjs --base X   so với ref X (mặc định origin/main)
 *   node scripts/cong-quyen.mjs --json     in kết quả JSON (máy đọc)
 *
 * Luật (hướng dẫn: docs/standard/phan-quyen/DANG-KY-CHUC-NANG.md):
 *   Q1 tệp đúng khuôn: phân hệ, chức năng có đủ trường, loại / trạng thái / loại thao tác hợp lệ;
 *   Q2 id, mã chức năng, đường dẫn không trùng;
 *   Q3 mọi khoá quyền của thao tác có trong danh mục quyền (_danh-muc-quyen.json);
 *   Q4 mọi khoá trong danh mục thuộc ít nhất một thao tác hoặc ở _quyen-nen.json (có lý do) — không có quyền "mồ côi";
 *   Q5 hienO / thẻ / việc trỏ tới phân hệ, đường dẫn, chức năng:thao tác có thật;
 *   Q6 không khai ở chỗ khác: cấm dangKyManHinh( ngoài man-hinh.ts, cấm extensions.screens trong manifest;
 *   Q7 menu của module SDK (modules/<key>/web/index.tsx) phải khớp sổ: đường dẫn có trong sổ, mã trùng mã sổ;
 *   Q8 chức năng thêm / sửa so với base phải ghi người phụ trách kỹ thuật (phuTrach.kyThuat);
 *   Q9 bật ký duyệt (_cau-hinh.json "kyDuyet": true) → chức năng thêm / sửa phải có duyet { nguoi, ngay };
 *   Q10 vòng đời (*.workflow.yaml): đọc được, type không trùng, có chức năng trỏ tới ("vongDoi"); mỗi bước gác bằng khoá của một thao tác
 *       của chức năng đó (quyền nền dùng chung chỉ nhắc: HT12 không tách riêng được bước đó).
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SO = 'modules/phan-quyen/so-chuc-nang';
const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : 'origin/main';
const JSON_OUT = argv.includes('--json');

const LOAI_CN = new Set(['chung-tu', 'bao-cao', 'danh-muc', 'tien-ich', 'thiet-lap', 'bieu-do']);
const LOAI_TT = new Set(['xem', 'ghi', 'huy', 'xuat']);
const TRANG_THAI = new Set(['dang-dung', 'khong-tren-menu', 'ngoai-le', 'chua-khai-quyen', 'ngung']);
const docJson = (p) => JSON.parse(readFileSync(path.join(ROOT, p), 'utf8'));
const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });

const loi = [];
const canh = [];
const do_ = (luat, chu, noi = '') => loi.push({ luat, chu, noi });

// ---- nạp sổ
const tepSo = readdirSync(path.join(ROOT, SO)).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort();
const so = tepSo.map((f) => ({ f, j: docJson(`${SO}/${f}`) }));
const danhMuc = new Map(docJson(`${SO}/_danh-muc-quyen.json`).quyen.map((q) => [q.key, q]));
const nen = existsSync(path.join(ROOT, SO, '_quyen-nen.json')) ? docJson(`${SO}/_quyen-nen.json`).quyen : [];
const cauHinh = existsSync(path.join(ROOT, SO, '_cau-hinh.json')) ? docJson(`${SO}/_cau-hinh.json`) : {};
const phanHe = new Set(so.map((x) => x.j.phanHe?.key));
const cn = so.flatMap(({ f, j }) => (j.chucNang ?? []).map((c) => ({ ...c, _f: f })));
const theoId = new Map(cn.map((c) => [c.id, c]));

// ---- Q1 khuôn
for (const { f, j } of so) {
  const p = j.phanHe;
  if (!p?.key || !p.ten || typeof p.thuTu !== 'number') do_('Q1', 'phân hệ thiếu key / ten / thuTu', f);
  if (p?.key && f !== `${p.key}.json`) do_('Q1', `tên tệp phải là ${p.key}.json`, f);
  if (!Array.isArray(j.chucNang)) do_('Q1', 'thiếu mảng chucNang', f);
}
for (const c of cn) {
  const noi = `${c._f} · ${c.id ?? '?'}`;
  for (const k of ['id', 'ma', 'ten', 'module', 'duongDan', 'nhom']) if (typeof c[k] !== 'string' || (k !== 'nhom' && !c[k])) do_('Q1', `thiếu ${k}`, noi);
  if (c.id && !/^[a-z0-9-]+\.[a-z0-9-]+$/.test(c.id)) do_('Q1', 'id phải dạng <module>.<ten-ngan> (chữ thường, gạch nối)', noi);
  if (!LOAI_CN.has(c.loai)) do_('Q1', `loai "${c.loai}" không hợp lệ`, noi);
  if (!TRANG_THAI.has(c.trangThai)) do_('Q1', `trangThai "${c.trangThai}" không hợp lệ`, noi);
  if (c.phanHe !== c._f.replace(/\.json$/, '')) do_('Q1', `phanHe "${c.phanHe}" khác tệp`, noi);
  if (typeof c.thuTu !== 'number') do_('Q1', 'thiếu thuTu', noi);
  if (c.duongDan && !c.duongDan.startsWith('/')) do_('Q1', 'duongDan phải bắt đầu bằng /', noi);
  if (!c.thaoTac || typeof c.thaoTac !== 'object') { do_('Q1', 'thiếu thaoTac', noi); continue; }
  for (const [op, t] of Object.entries(c.thaoTac)) {
    if (!t?.quyen || !t.nhan || !LOAI_TT.has(t.loai)) do_('Q1', `thao tác ${op}: cần quyen, nhan, loai (xem|ghi|huy|xuat)`, noi);
  }
  if (c.trangThai === 'dang-dung' && !c.thaoTac.xem && !c.moiNguoiXem && c.loai !== 'danh-muc') do_('Q1', 'chưa khai thao tác xem (ai đăng nhập cũng thấy) — khai xem, hoặc "moiNguoiXem": true nếu cố ý', noi);
}

// ---- Q2 trùng
const trung = (ten, lay) => {
  const m = new Map();
  for (const c of cn.filter((x) => x.trangThai !== 'ngung')) for (const v of [lay(c)].flat().filter(Boolean)) m.set(v, [...(m.get(v) ?? []), c.id]);
  for (const [v, ids] of m) if (ids.length > 1) do_('Q2', `${ten} "${v}" trùng`, ids.join(', '));
};
trung('id', (c) => c.id);
trung('mã', (c) => c.ma);
trung('đường dẫn', (c) => c.duongDan);

// ---- Q3, Q4 quyền
const dung = new Map();
for (const c of cn) for (const [op, t] of Object.entries(c.thaoTac ?? {})) if (t?.quyen) dung.set(t.quyen, [...(dung.get(t.quyen) ?? []), `${c.id}:${op}`]);
for (const [q, ai] of dung) if (!danhMuc.has(q)) do_('Q3', `khoá "${q}" không có trong danh mục quyền (khai ở permissions[] của manifest / lõi, rồi sinh lại danh mục)`, ai[0]);
const nenKey = new Set();
for (const x of nen) {
  if (!x.lyDo) do_('Q4', 'quyền nền thiếu lyDo', x.key);
  if (!danhMuc.has(x.key)) do_('Q4', 'quyền nền không có trong danh mục', x.key);
  if (dung.has(x.key)) canh.push({ luat: 'Q4', chu: 'đã gắn vào thao tác, bỏ khỏi _quyen-nen.json', noi: x.key });
  nenKey.add(x.key);
}
for (const [k, q] of danhMuc) if (!dung.has(k) && !nenKey.has(k)) do_('Q4', `quyền mồ côi "${k}" (${q.label}) — gắn vào thao tác của chức năng, hoặc ghi vào _quyen-nen.json kèm lý do`, q.module ?? '');

// ---- Q5 tham chiếu
const duong = new Set(cn.flatMap((c) => [c.duongDan, c.duongDanMenu, ...(c.hienO ?? []).map((h) => h.duongDan)]).filter(Boolean));
for (const c of cn) for (const h of c.hienO ?? []) if (!phanHe.has(h.phanHe)) do_('Q5', `hienO trỏ phân hệ "${h.phanHe}" không có`, c.id);
for (const { f, j } of so) {
  for (const t of j.phanHe?.the ?? []) if (!duong.has(t)) do_('Q5', `thẻ "${t}" không có trong sổ`, f);
  for (const v of j.viec ?? []) {
    const [id, op] = String(v.can ?? '').split(':');
    if (!theoId.get(id)?.thaoTac?.[op]) do_('Q5', `việc ${v.key}: can "${v.can}" không trỏ tới chức năng:thao tác có thật`, f);
    if (v.moTai && !duong.has(v.moTai.split('?')[0]) && !duong.has(v.moTai)) do_('Q5', `việc ${v.key}: moTai "${v.moTai}" không có trong sổ`, f);
  }
}

// ---- Q6 không khai ở chỗ khác
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    if (f === 'node_modules' || f === 'dist' || f.startsWith('.')) continue;
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');
for (const p of [...walk(path.join(ROOT, 'apps/api/src')), ...walk(path.join(ROOT, 'modules'))].filter((p) => /\.(ts|tsx|mts)$/.test(p) && !/\.test\./.test(p))) {
  if (p.endsWith(path.join('access', 'man-hinh.ts'))) continue;
  if (/\bdangKyManHinh(Module)?\(/.test(readFileSync(p, 'utf8'))) do_('Q6', 'khai màn trong mã (dangKyManHinh) — khai ở Sổ chức năng', rel(p));
}
const manifests = [
  ...readdirSync(path.join(ROOT, 'apps/api/src/phan-he')).map((d) => `apps/api/src/phan-he/${d}/bizcity.module.json`),
  ...readdirSync(path.join(ROOT, 'modules')).map((d) => `modules/${d}/bizcity.module.json`),
].filter((p) => existsSync(path.join(ROOT, p)));
for (const p of manifests) if (docJson(p).extensions?.screens) do_('Q6', 'extensions.screens trong manifest — khai ở Sổ chức năng', p);

// ---- Q7 menu module SDK khớp sổ
const theoDuong = new Map();
for (const c of cn) for (const d of [c.duongDan, c.duongDanMenu, ...(c.hienO ?? []).map((h) => h.duongDan)]) if (d && !theoDuong.has(d)) theoDuong.set(d, c);
for (const d of readdirSync(path.join(ROOT, 'modules'))) {
  const f = `modules/${d}/web/index.tsx`;
  if (!existsSync(path.join(ROOT, f))) continue;
  const s = readFileSync(path.join(ROOT, f), 'utf8');
  const khoi = s.slice(s.indexOf('menu:'), s.indexOf(']', s.indexOf('menu:')) + 1);
  for (const m of khoi.matchAll(/\{[^{}]*\bpath: '([^']+)'[^{}]*\}/g)) {
    const c = theoDuong.get(m[1]);
    const ma = /\bcode: '([^']+)'/.exec(m[0])?.[1];
    if (!c) do_('Q7', `menu module có "${m[1]}" mà sổ không có`, f);
    else if (ma && ma !== c.ma) do_('Q7', `mã "${ma}" khác mã sổ "${c.ma}" (${m[1]})`, f);
  }
}

// ---- Q10 vòng đời chứng từ (workflow của lõi)
const { parseWorkflow } = await import(new URL('../node_modules/@bizcity/platform/dist/core/workflow.js', import.meta.url).href);
const tepVongDoi = [...walk(path.join(ROOT, 'apps/api/src/phan-he')), ...walk(path.join(ROOT, 'modules'))].filter((p) => p.endsWith('.workflow.yaml'));
const vongDoi = new Map();
for (const p of tepVongDoi) {
  try {
    const w = parseWorkflow(readFileSync(p, 'utf8'), rel(p));
    if (vongDoi.has(w.type)) do_('Q10', `vòng đời "${w.type}" khai ở hai tệp`, `${vongDoi.get(w.type).tep}, ${rel(p)}`);
    vongDoi.set(w.type, { w, tep: rel(p) });
  } catch (e) { do_('Q10', `vòng đời đọc lỗi: ${String(e.message ?? e).split('\n')[0]}`, rel(p)); }
}
const dungVongDoi = new Set();
for (const c of cn.filter((x) => x.vongDoi)) {
  const v = vongDoi.get(c.vongDoi);
  if (!v) { do_('Q10', `vongDoi "${c.vongDoi}" không có tệp *.workflow.yaml nào`, c.id); continue; }
  dungVongDoi.add(c.vongDoi);
  const cua = new Set(Object.values(c.thaoTac ?? {}).map((t) => t.quyen));
  for (const [verb, t] of Object.entries(v.w.spec.transitions)) {
    const ds = [t.permission, ...(t.levels ?? []).map((l) => l.permission)].flatMap((x) => (x && typeof x === 'object' ? Object.values(x) : x ? [x] : []));
    for (const q of new Set(ds)) {
      if (!danhMuc.has(q)) do_('Q10', `bước "${verb}" gác bằng "${q}" không có trong danh mục quyền`, `${c.id} · ${v.tep}`);
      else if (cua.has(q)) continue;
      else if (nenKey.has(q)) canh.push({ luat: 'Q10', chu: `bước "${verb}" gác bằng quyền chung "${q}" — nên gắn khoá của thao tác để HT12 tách riêng được`, noi: c.id });
      else do_('Q10', `bước "${verb}" gác bằng "${q}" không thuộc thao tác nào của chức năng — thêm thao tác cho bước này`, `${c.id} · ${v.tep}`);
    }
  }
}
for (const [type, v] of vongDoi) if (!dungVongDoi.has(type)) do_('Q10', `vòng đời "${type}" chưa có chức năng nào trỏ tới (thêm "vongDoi": "${type}" vào chức năng)`, v.tep);

// ---- Q8, Q9 vết thay đổi so với base
const vet = { base: BASE, them: [], sua: [], bo: [] };
const coBase = git('rev-parse', '--verify', '--quiet', BASE).status === 0;
const cuTheoId = new Map();
let baseCoSo = false;
if (coBase) {
  const ls = git('ls-tree', '--name-only', `${BASE}:${SO}`);
  baseCoSo = ls.status === 0;
  for (const f of baseCoSo ? ls.stdout.split('\n').filter((x) => x.endsWith('.json') && !x.startsWith('_')) : []) {
    const r = git('show', `${BASE}:${SO}/${f}`);
    if (r.status === 0) for (const c of JSON.parse(r.stdout).chucNang ?? []) cuTheoId.set(c.id, c);
  }
}
const goc = (c) => { const { _f, ...x } = c; return JSON.stringify(x); };
if (baseCoSo) {
  for (const c of cn) {
    const cu = cuTheoId.get(c.id);
    if (!cu) vet.them.push(c); else if (goc(cu) !== goc({ ...c, _f: undefined })) vet.sua.push(c);
  }
  for (const id of cuTheoId.keys()) if (!theoId.has(id)) vet.bo.push(cuTheoId.get(id));
  for (const c of [...vet.them, ...vet.sua]) {
    if (!c.phuTrach?.kyThuat) do_('Q8', 'chức năng thêm / sửa phải ghi phuTrach.kyThuat (người chịu trách nhiệm)', c.id);
    if (cauHinh.kyDuyet && !(c.duyet?.nguoi && c.duyet?.ngay)) do_('Q9', 'đang bật ký duyệt: cần duyet { nguoi, ngay }', c.id);
  }
} else canh.push({ luat: 'Q8', chu: coBase ? `${BASE} chưa có Sổ chức năng — lần đầu, bỏ qua vết` : `không có ref ${BASE} — bỏ qua vết (git fetch)`, noi: '' });

// ---- in
const nguoiSua = (f) => git('log', '-1', '--format=%an', '--', `${SO}/${f}`).stdout.trim() || '(chưa commit)';
if (JSON_OUT) {
  console.log(JSON.stringify({ dat: !loi.length, loi, canh, vet: { base: BASE, them: vet.them.map((c) => c.id), sua: vet.sua.map((c) => c.id), bo: vet.bo.map((c) => c.id) }, tongSo: { phanHe: phanHe.size, chucNang: cn.length, quyen: danhMuc.size, nen: nen.length, vongDoi: vongDoi.size } }, null, 2));
} else {
  console.log(`== Cổng quyền == ${phanHe.size} phân hệ · ${cn.length} chức năng · ${danhMuc.size} khoá quyền (${nen.length} quyền nền) · ${vongDoi.size} vòng đời chứng từ`);
  if (baseCoSo) {
    console.log(`vết so với ${BASE}: thêm ${vet.them.length} · sửa ${vet.sua.length} · bỏ ${vet.bo.length}`);
    for (const [dau, ds] of [['+', vet.them], ['~', vet.sua], ['-', vet.bo]]) for (const c of ds.slice(0, 30)) console.log(`  ${dau} ${c.id} ${c.ma} ${c.ten} · ${c.phuTrach?.kyThuat || nguoiSua(`${c.phanHe}.json`)}`);
  }
  for (const x of canh) console.log(`  ! ${x.luat} ${x.chu}${x.noi ? ` — ${x.noi}` : ''}`);
  for (const x of loi.slice(0, 80)) console.log(`  ✘ ${x.luat} ${x.chu}${x.noi ? ` — ${x.noi}` : ''}`);
  if (loi.length > 80) console.log(`  … còn ${loi.length - 80}`);
  console.log(loi.length ? `✘ cổng quyền: ${loi.length} lỗi — sửa ở ${SO}/ (hướng dẫn docs/standard/phan-quyen/DANG-KY-CHUC-NANG.md)` : '✔ cổng quyền: đạt');
}
process.exit(loi.length ? 1 : 0);
