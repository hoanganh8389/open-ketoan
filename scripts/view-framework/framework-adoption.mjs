// [2026-12-23 01:36 PM Võ Hoàng] S047-52 — phép đo Framework Adoption (SUC-08, open-silk PHASE-008 · 20 §6): độ phủ dùng lại, bản trùng, độ lệch bản chép, độ nặng adapter; thuần, không ghi tệp, không mạng (đóng góp)
/**
 * Bốn chỉ số SUC-08, đúng định nghĩa ở open-silk `docs/phases/PHASE-008-SILK-UI-CONSOLIDATION/20-BASELINE.md` §6:
 *
 * 1. **Độ phủ dùng lại** — chỗ dùng (tệp tiêu thụ × ký hiệu chung) được phục vụ bởi lõi đã phát hành hoặc bộ chuyển mỏng,
 *    chia cho chỗ dùng mà lõi đã phát hành năng lực tương đương. Chỗ dùng chỉ tính ở tệp tiêu thụ: không tính tệp hiện thực
 *    ký hiệu, `apps/web/src/components/**`, `apps/web/src/lib/**`, gói facade `packages/ui-kit/src/**`, test.
 * 2. **Bản trùng** — số hiện thực chung riêng của app chồng lên năng lực lõi (không đếm thẻ JSX): ký hiệu trong {@link SO_DO}
 *    tự hiện thực (thân không đi tới lõi, không bọc ký hiệu khác) + bản thứ hai cùng tên ở tệp khác.
 * 3. **Độ lệch bản chép** — số dòng đổi từ 2026-12-08 ở các tệp app mà lõi đã chép ({@link BAN_CHEP}), đọc từ `git diff --numstat`.
 *    Dòng xoá tách riêng dòng thêm: đổi tệp sang bộ chuyển cũng là đổi, nhưng xoá không làm bản chép xa lõi thêm.
 * 4. **Độ nặng adapter** — số dòng mã và số trách nhiệm (ký hiệu `export` tự định nghĩa, không tính re-export) mỗi tệp facade / bộ chuyển.
 *
 * Trạng thái một ký hiệu (đọc thân hàm theo mẫu chữ, KHÔNG phân tích cú pháp — số là chỉ báo có quy tắc, ghi rõ trong bảng điểm):
 *  - `loi-mong`: thân (đi qua import / hàm cùng tệp, tối đa {@link SAU} bước) chạm định danh của phân hệ lõi thuộc nhóm, và thân ≤ {@link NGUONG_MONG} dòng mã;
 *  - `loi-day`: chạm lõi nhưng thân dài hơn ngưỡng — bộ chuyển còn tự làm hành vi, KHÔNG tính vào độ phủ;
 *  - `boc`: không chạm lõi, thân ≤ {@link NGUONG_BOC} dòng và gọi một ký hiệu khác trong sơ đồ (lớp bọc, không phải hiện thực thứ hai);
 *  - sang tệp khác chỉ đi sâu qua ký hiệu trong sơ đồ; ký hiệu ngoài sơ đồ phải tự chạm lõi (bộ chuyển trực tiếp) mới tính;
 *  - `ban-rieng`: hiện thực riêng; `khong-thay`: không tìm thấy định nghĩa (sơ đồ cũ — sửa sơ đồ).
 * Ngưỡng 40 dòng là đề xuất để đo, chưa phải luật: bảng in cả số "kể cả adapter dày".
 */
import path from 'node:path';

/** Số dòng mã tối đa của thân một bộ chuyển "mỏng" (dịch kiểu / prop, ánh xạ lệnh) — đề xuất đo, chưa chốt. */
export const NGUONG_MONG = 40;
/** Thân ≤ chừng này dòng mã và chỉ gọi một ký hiệu khác trong sơ đồ = lớp bọc (vd `BangNho` → `DataGrid`), không phải hiện thực thứ hai. */
export const NGUONG_BOC = 10;
/** Số bước đi theo import / hàm cùng tệp khi tìm chỗ chạm lõi. */
export const SAU = 6;
/** Mốc chép của lõi (CHUAN-HOA-GIAO-DIEN-OPEN-KETOAN, Q-UI-1…5): độ lệch tính từ đây. */
export const MOC_CHEP = '2026-12-08';
/** Tệp app mà lõi đã chép (20-BASELINE §6, dòng "Copy drift"); `/` cuối = cả thư mục. */
export const BAN_CHEP = [
  'apps/web/src/components/DataGrid.tsx',
  'apps/web/src/components/ui.tsx',
  'apps/web/src/components/NgayInput.tsx',
  'apps/web/src/lib/format.ts',
  'apps/web/src/components/filters.tsx',
  'apps/web/src/layout/',
];

const C = 'apps/web/src/components';
/**
 * Sơ đồ năng lực → phân hệ lõi `@bizcity/web-shell/<loi>` → ký hiệu app có bản tương đương (open-silk PHASE-008 · 10 §1–§8,
 * quyết định REUSE / ADAPT đã duyệt 15/12 — Q008-1…7). Đổi sơ đồ thì ghi vào bảng điểm; ký hiệu "C" (nghiệp vụ) không vào đây.
 */
export const SO_DO = [
  { nhom: 'GRID', loi: ['data-grid', 'grid-model', 'grid-view'], kyHieu: [
    { ten: 'DataGrid', tep: `${C}/DataGrid.tsx` }, { ten: 'BangNho', tep: `${C}/khung/BangNho.tsx` }] },
  { nhom: 'LIST', loi: ['list-actions', 'list-actions-model'], kyHieu: [
    { ten: 'ThanhDanhSach', tep: `${C}/khung/ThanhDanhSach.tsx` }, { ten: 'useChonDong', tep: `${C}/khung/ChonDong.tsx` },
    { ten: 'useNutBang', tep: `${C}/khung/HopThoaiChung.tsx` }, { ten: 'ChucNangDong', tep: `${C}/khung/NutMenu.tsx` },
    { ten: 'NutThemChungTu', tep: `${C}/khung/NutMenu.tsx` }] },
  { nhom: 'FILTER', loi: ['filter-kit', 'scope-selector', 'scope-model', 'saved-views-model', 'filter-pin-model', 'picker-kit'], kyHieu: [
    { ten: 'FilterLayout', tep: `${C}/ReportPanel.tsx` }, { ten: 'useBoLoc', tep: `${C}/khung/LocGon.tsx` },
    { ten: 'BranchSelect', tep: `${C}/filters.tsx` }, { ten: 'BranchPicker', tep: `${C}/filters.tsx` },
    { ten: 'ItemPicker', tep: `${C}/pickers.tsx` }] },
  { nhom: 'DIALOG', loi: ['dialog-host', 'dialog-model', 'form-kit'], kyHieu: [
    { ten: 'Modal', tep: `${C}/ui.tsx` }, { ten: 'NganTruot', tep: `${C}/NganTruot.tsx` },
    { ten: 'hoiXacNhan', tep: `${C}/khung/HopXacNhan.tsx` }, { ten: 'thongBao', tep: `${C}/khung/HopXacNhan.tsx` },
    { ten: 'hoiNhap', tep: `${C}/khung/HopXacNhan.tsx` }] },
  { nhom: 'LOCALE', loi: ['form-kit', 'format', 'date-model', 'filter-kit'], kyHieu: [
    { ten: 'Field', tep: `${C}/ui.tsx` }, { ten: 'NumInput', tep: `${C}/ui.tsx` }, { ten: 'Money', tep: `${C}/ui.tsx` },
    { ten: 'NgayInput', tep: `${C}/NgayInput.tsx` },
    { ten: 'money', tep: 'apps/web/src/lib/format.ts' }, { ten: 'price', tep: 'apps/web/src/lib/format.ts' },
    { ten: 'num', tep: 'apps/web/src/lib/format.ts' }, { ten: 'parseNum', tep: 'apps/web/src/lib/format.ts' },
    { ten: 'date', tep: 'apps/web/src/lib/format.ts' }, { ten: 'dateTime', tep: 'apps/web/src/lib/format.ts' }] },
  { nhom: 'DOCUMENT', loi: ['document-kit', 'line-grid', 'line-grid-model'], kyHieu: [
    { ten: 'KhungPhieu', tep: `${C}/phieu-hang/KhungPhieu.tsx` }, { ten: 'BangDong', tep: `${C}/khung/BangDong.tsx` }] },
  { nhom: 'SHELL', loi: ['nav-kit', 'dock-kit', 'slots', 'page-header-bar', 'workspace-model'], kyHieu: [
    { ten: 'PageHeader', tep: `${C}/PageHeader.tsx` }, { ten: 'SideNav', tep: 'apps/web/src/layout/SideNav.tsx' },
    { ten: 'MenuSearch', tep: 'apps/web/src/layout/MenuSearch.tsx' }, { ten: 'TabWorkspace', tep: 'apps/web/src/layout/TabWorkspace.tsx' },
    { ten: 'WindowDock', tep: 'apps/web/src/layout/WindowDock.tsx' }] },
  { nhom: 'REPORT', loi: ['kpi-strip'], kyHieu: [{ ten: 'KpiCards', tep: `${C}/KpiCards.tsx` }] },
];

/** Cùng tên với ký hiệu trong sơ đồ nhưng khác nghĩa (không phải bản thứ hai). `tệp#tên` → lý do. */
export const KHAC_NGHIA = new Map([
  ['apps/web/src/components/bieu-do/api.ts#useBoLoc', 'hook tải danh mục bộ lọc của biểu đồ (useQuery), không phải trạng thái bộ lọc chung'],
]);

const FACADE = ['apps/web/src/lib/uiKitHost.ts'];
const laFacade = (f) => f.startsWith('packages/ui-kit/src/') || FACADE.includes(f);
const laTest = (f) => /\.(test|spec)\.tsx?$/.test(f) || /\.d\.ts$/.test(f) || /\/test\//.test(f);
const laMa = (f) => /\.(tsx?|mjs|js)$/.test(f) && !laTest(f);

/** Đọc các câu `import … from '…'` (bỏ `import './x.css'`). Trả `{ tu, ten: [{ goc, ten }] }`. */
export function docImport(s) {
  const out = [];
  for (const m of s.matchAll(/(?:^|\n)\s*import\s+(?:type\s+)?([^;'"]*?)\s+from\s*['"]([^'"]+)['"]/g)) {
    const ten = [];
    let cl = m[1].trim();
    const ngoac = cl.match(/\{([\s\S]*)\}/);
    if (ngoac) {
      for (const x of ngoac[1].split(',')) {
        const t = x.replace(/^\s*type\s+/, '').trim();
        if (!t) continue;
        const [goc, bd] = t.split(/\s+as\s+/);
        ten.push({ goc: goc.trim(), ten: (bd || goc).trim() });
      }
      cl = cl.replace(ngoac[0], '');
    }
    const sao = cl.match(/\*\s*as\s+(\w+)/);
    if (sao) ten.push({ goc: '*', ten: sao[1] });
    const md = cl.replace(/\*\s*as\s+\w+/, '').replace(/,/g, ' ').trim();
    if (md && /^\w+$/.test(md)) ten.unshift({ goc: 'default', ten: md });
    out.push({ tu: m[2], ten });
  }
  return out;
}

/** Số dòng mã: bỏ dòng trống và dòng chỉ có chú thích. */
export function dongMa(s) {
  return s.split('\n').filter((l) => { const t = l.trim(); return t && !/^(\/\/|\/\*|\*|\*\/|\{\/\*)/.test(t); }).length;
}

const DINH_NGHIA = (ten) => new RegExp(`^(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?(?:function\\*?|const|let|class)\\s+${ten}\\b`);
const DAU_KHOI = /^(?:export\s|function\s|async\s|const\s|let\s|class\s|interface\s|type\s|enum\s)/;

/** Thân định nghĩa top-level của `ten` trong nội dung `s` (tới định nghĩa top-level kế). `null` khi không có. */
export function than(s, ten) {
  const dong = s.split('\n');
  const re = DINH_NGHIA(ten);
  const i = dong.findIndex((l) => re.test(l));
  if (i < 0) return null;
  let j = i + 1;
  while (j < dong.length && !DAU_KHOI.test(dong[j])) j++;
  return dong.slice(i, j).join('\n');
}

/** Tên top-level định nghĩa trong tệp (để đi theo hàm phụ cùng tệp). */
function tenTopLevel(s) {
  const out = new Set();
  for (const m of s.matchAll(/^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|class)\s+(\w+)/gm)) out.add(m[1]);
  return out;
}

const LOI = /^@bizcity\/web-shell\/([\w-]+)$/;

/** Tạo bộ phân giải đường import trên một tập tệp. */
function taoGiai(tepSet) {
  return function giai(tu, tuTep) {
    const ml = tu.match(LOI);
    if (ml) return { loi: ml[1] };
    let p;
    if (tu === '@ketoan/ui-kit' || tu === '@bizcity/ui-kit') p = 'packages/ui-kit/src/index';
    else if (tu.startsWith('@/')) p = `apps/web/src/${tu.slice(2)}`;
    else if (tu.startsWith('.')) p = path.posix.normalize(path.posix.join(path.posix.dirname(tuTep), tu));
    else return null;
    p = p.replace(/\.(tsx?|jsx?)$/, '');
    for (const c of [`${p}.tsx`, `${p}.ts`, `${p}/index.ts`, `${p}/index.tsx`, p]) if (tepSet.has(c)) return { tep: c };
    return null;
  };
}

/**
 * Bộ đo trên một kho tệp. `tep`: danh sách đường (git ls-files), `doc(f)`: nội dung, `soDo`: sơ đồ năng lực,
 * `loiCo`: tên phân hệ lõi có trong bản đã ghim (đã phát hành).
 */
function taoBoDo({ tep, doc, soDo }) {
  const tepSet = new Set(tep);
  const giai = taoGiai(tepSet);
  const cache = new Map();
  const noiDung = (f) => { if (!cache.has(f)) cache.set(f, tepSet.has(f) ? doc(f) ?? '' : ''); return cache.get(f); };
  const importCache = new Map();
  const imports = (f) => { if (!importCache.has(f)) importCache.set(f, docImport(noiDung(f))); return importCache.get(f); };
  const dangKy = new Map(); // `tệp#tên` → nhóm
  for (const n of soDo) for (const k of n.kyHieu) dangKy.set(`${k.tep}#${k.ten}`, n.nhom);

  /** Tìm nơi định nghĩa `ten` khi import từ tệp `f`: theo re-export / export * / facade. */
  function timExport(f, ten, sau = SAU) {
    if (sau < 0 || !f) return null;
    const s = noiDung(f);
    if (DINH_NGHIA(ten).test(s.split('\n').find((l) => DINH_NGHIA(ten).test(l)) ?? '')) return { tep: f, ten };
    for (const m of s.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
      for (const x of m[1].split(',')) {
        const [goc, bd] = x.replace(/^\s*type\s+/, '').trim().split(/\s+as\s+/);
        if ((bd || goc)?.trim() === ten) {
          const g = giai(m[2], f);
          if (g?.loi) return { loi: g.loi, ten: goc.trim() };
          return g ? timExport(g.tep, goc.trim(), sau - 1) : null;
        }
      }
    }
    for (const m of s.matchAll(/export\s+\*\s+from\s*['"]([^'"]+)['"]/g)) {
      const g = giai(m[1], f);
      const r = g?.tep ? timExport(g.tep, ten, sau - 1) : null;
      if (r) return r;
    }
    return null;
  }

  const memo = new Map();
  /** Thân `ten` ở tệp `f` có chạm phân hệ lõi trong `loi` (Set) không — đi qua import và hàm cùng tệp. */
  function chamLoi(f, ten, loi, sau = SAU, dangDi = new Set(), chiTrucTiep = false) {
    const khoa = `${f}#${ten}#${[...loi].join(',')}#${chiTrucTiep ? 1 : 0}`;
    if (memo.has(khoa)) return memo.get(khoa);
    if (sau < 0 || dangDi.has(khoa)) return false;
    dangDi.add(khoa);
    const s = noiDung(f);
    const t = than(s, ten);
    let kq = false;
    if (t) {
      const tenCo = (x) => new RegExp(`\\b${x.replace(/\$/g, '\\$')}\\b`).test(t.split('\n').slice(0).join('\n').replace(DINH_NGHIA(ten), ''));
      for (const im of imports(f)) {
        for (const { goc, ten: cucBo } of im.ten) {
          if (kq || !tenCo(cucBo)) continue;
          const g = giai(im.tu, f);
          if (!g) continue;
          if (g.loi) { if (loi.has(g.loi)) kq = true; continue; }
          const d = goc === '*' || goc === 'default' ? null : timExport(g.tep, goc);
          if (d?.loi) { if (loi.has(d.loi)) kq = true; continue; }
          // sang tệp khác: đi tiếp đủ sâu chỉ qua ký hiệu đã đăng ký; ký hiệu khác phải tự chạm lõi (bộ chuyển trực tiếp như LuoiLoi),
          // để một hook dữ liệu tình cờ dùng lõi ở xa (vd useAppMenu → i18n) không biến màn thành "lõi phục vụ"
          if (d?.tep && !chiTrucTiep && chamLoi(d.tep, d.ten, loi, sau - 1, dangDi, !dangKy.has(`${d.tep}#${d.ten}`))) kq = true;
        }
      }
      if (!kq) for (const x of tenTopLevel(s)) if (x !== ten && tenCo(x) && chamLoi(f, x, loi, sau - 1, dangDi, chiTrucTiep)) { kq = true; break; }
    }
    dangDi.delete(khoa);
    memo.set(khoa, kq);
    return kq;
  }

  /** Thân `ten` ở `f` có nhắc tới ký hiệu khác đã đăng ký (bọc) không. */
  function bocKyHieu(f, ten) {
    const t = than(noiDung(f), ten);
    if (!t) return false;
    const body = t.replace(DINH_NGHIA(ten), '');
    for (const im of imports(f)) for (const { goc, ten: cucBo } of im.ten) {
      if (!new RegExp(`\\b${cucBo}\\b`).test(body)) continue;
      const g = giai(im.tu, f);
      const d = g?.tep && goc !== '*' && goc !== 'default' ? timExport(g.tep, goc) : null;
      if (d?.tep && dangKy.has(`${d.tep}#${d.ten}`) && !(d.tep === f && d.ten === ten)) return true;
    }
    return false;
  }

  return { tepSet, giai, noiDung, imports, timExport, chamLoi, bocKyHieu, dangKy };
}

/** Trạng thái một ký hiệu của sơ đồ: `{ trangThai, dong }` (xem đầu tệp). */
export function trangThaiKyHieu(kh, nhom, kho, bo = taoBoDo({ ...kho, soDo: SO_DO })) {
  const t = than(bo.noiDung(kh.tep), kh.ten);
  if (!t) return { trangThai: 'khong-thay', dong: 0 };
  const dong = dongMa(t);
  if (bo.chamLoi(kh.tep, kh.ten, new Set(nhom.loi))) return { trangThai: dong <= NGUONG_MONG ? 'loi-mong' : 'loi-day', dong };
  return { trangThai: dong <= NGUONG_BOC && bo.bocKyHieu(kh.tep, kh.ten) ? 'boc' : 'ban-rieng', dong };
}

const tyLe = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);

/** Đo ba chỉ số đọc từ mã (phủ, trùng, adapter). Độ lệch bản chép cần git — xem {@link docNumstat}. */
export function doAdoption({ tep, doc, soDo = SO_DO, loiCo }) {
  const bo = taoBoDo({ tep, doc, soDo });
  const kyHieu = [];
  for (const n of soDo) for (const k of n.kyHieu) kyHieu.push({ ...k, nhom: n.nhom, ...trangThaiKyHieu(k, n, { tep, doc }, bo) });
  const theoKhoa = new Map(kyHieu.map((k) => [`${k.tep}#${k.ten}`, k]));
  const tepHienThuc = new Set(kyHieu.map((k) => k.tep));
  const nhomCuaLoi = new Map();
  for (const n of soDo) for (const l of n.loi) if (!nhomCuaLoi.has(l)) nhomCuaLoi.set(l, n.nhom);

  // 1. Độ phủ dùng lại
  const laTieuThu = (f) => laMa(f) && /\.(tsx?)$/.test(f) && !tepHienThuc.has(f) && !laFacade(f)
    && !f.startsWith('apps/web/src/components/') && !f.startsWith('apps/web/src/lib/')
    && (f.startsWith('apps/web/src/') || /^modules\/[^/]+\/web\//.test(f));
  const cho = new Map();
  for (const f of tep) {
    if (!laTieuThu(f)) continue;
    for (const im of bo.imports(f)) {
      const g = bo.giai(im.tu, f);
      if (!g) continue;
      if (g.loi) {
        const nh = nhomCuaLoi.get(g.loi);
        if (nh) cho.set(`${f}|loi:${g.loi}`, { f, nhom: nh, kyHieu: `@bizcity/web-shell/${g.loi}`, trangThai: 'loi-truc-tiep' });
        continue;
      }
      for (const { goc } of im.ten) {
        if (goc === '*' || goc === 'default') continue;
        let d = bo.timExport(g.tep, goc);
        if (d?.tep && laFacade(d.tep) && !theoKhoa.has(`${d.tep}#${d.ten}`)) {
          const cung = kyHieu.filter((k) => k.ten === d.ten);
          if (cung.length === 1) d = { tep: cung[0].tep, ten: cung[0].ten };
        }
        const k = d?.tep && theoKhoa.get(`${d.tep}#${d.ten}`);
        if (k) cho.set(`${f}|${k.tep}#${k.ten}`, { f, nhom: k.nhom, kyHieu: k.ten, trangThai: k.trangThai });
      }
    }
  }
  const nhomPhu = {};
  const tong = { cho: 0, loi: 0, trucTiep: 0, day: 0, rieng: 0 };
  for (const n of soDo) {
    const phatHanh = loiCo ? n.loi.some((l) => loiCo.has(l)) : false;
    const r = { phatHanh, cho: 0, loi: 0, trucTiep: 0, day: 0, rieng: 0 };
    for (const c of cho.values()) {
      if (c.nhom !== n.nhom) continue;
      r.cho++;
      if (c.trangThai === 'loi-truc-tiep') { r.trucTiep++; r.loi++; } else if (c.trangThai === 'loi-mong') r.loi++;
      else if (c.trangThai === 'loi-day') r.day++;
      else r.rieng++;
    }
    r.tyLe = phatHanh ? tyLe(r.loi, r.cho) : 'UNKNOWN';
    r.tyLeKeCaDay = phatHanh ? tyLe(r.loi + r.day, r.cho) : 'UNKNOWN';
    nhomPhu[n.nhom] = r;
    if (phatHanh) for (const x of Object.keys(tong)) tong[x] += r[x];
  }
  tong.tyLe = tyLe(tong.loi, tong.cho);
  tong.tyLeKeCaDay = tyLe(tong.loi + tong.day, tong.cho);

  // 2. Bản trùng
  const banRieng = kyHieu.filter((k) => k.trangThai === 'ban-rieng').map(({ nhom, ten, tep: f, dong }) => ({ nhom, ten, f, dong }));
  const banThuHai = [];
  for (const f of tep) {
    if (!laMa(f) || !/\.(tsx?)$/.test(f) || !(f.startsWith('apps/web/src/') || f.startsWith('packages/ui-kit/src/') || /^modules\/[^/]+\/web\//.test(f))) continue;
    const s = bo.noiDung(f);
    for (const k of kyHieu) {
      if (k.tep === f || KHAC_NGHIA.has(`${f}#${k.ten}`)) continue;
      const re = new RegExp(`^export\\s+(?:default\\s+)?(?:async\\s+)?(?:function|const|let|class)\\s+${k.ten}\\b`, 'm');
      if (!re.test(s)) continue;
      const t = than(s, k.ten) ?? '';
      if (/\bkit\(\)|hookCuaKhung\(/.test(t)) continue; // facade uỷ quyền cho bản cài của host
      const nh = soDo.find((n) => n.nhom === k.nhom);
      if (bo.chamLoi(f, k.ten, new Set(nh.loi)) || bo.bocKyHieu(f, k.ten)) continue;
      banThuHai.push({ nhom: k.nhom, ten: k.ten, f, dong: dongMa(t) });
    }
  }
  const trung = {
    banRieng, banThuHai, tong: banRieng.length + banThuHai.length,
    nhomCoBanRieng: [...new Set([...banRieng, ...banThuHai].map((x) => x.nhom))].sort(),
    khongThay: kyHieu.filter((k) => k.trangThai === 'khong-thay').map((k) => `${k.tep}#${k.ten}`),
  };

  // 4. Độ nặng adapter
  const tatCaLoi = new Set(soDo.flatMap((n) => n.loi));
  const tepAdapter = new Set();
  for (const f of tep) {
    if (!laMa(f) || !/\.(tsx?)$/.test(f)) continue;
    if (laFacade(f)) { tepAdapter.add(f); continue; }
    if (/^apps\/web\/src\/(components|lib|layout)\//.test(f) && bo.imports(f).some((im) => { const g = bo.giai(im.tu, f); return g?.loi && tatCaLoi.has(g.loi); })) tepAdapter.add(f);
  }
  for (const k of kyHieu) if (k.trangThai === 'loi-mong' || k.trangThai === 'loi-day') tepAdapter.add(k.tep);
  const ad = [...tepAdapter].filter((f) => bo.tepSet.has(f)).sort().map((f) => {
    const s = bo.noiDung(f);
    return {
      f,
      dong: dongMa(s),
      trachNhiem: (s.match(/^export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|class)\s+\w+/gm) || []).length,
      importLoi: bo.imports(f).filter((im) => bo.giai(im.tu, f)?.loi).length,
      kyHieu: kyHieu.filter((k) => k.tep === f).map((k) => `${k.ten}:${k.trangThai}`),
    };
  });
  const adapter = { tep: ad, tong: { tep: ad.length, dong: ad.reduce((a, x) => a + x.dong, 0), trachNhiem: ad.reduce((a, x) => a + x.trachNhiem, 0) } };

  return {
    kyHieu: kyHieu.map(({ nhom, ten, tep: f, trangThai, dong }) => ({ nhom, ten, f, trangThai, dong })),
    phu: { nhom: nhomPhu, tong, chiTiet: [...cho.values()] },
    trung,
    adapter,
  };
}

/** Đọc `git diff --numstat` thành số dòng thêm / xoá từng tệp; dòng nhị phân (`-`) và tệp test bỏ (test không phải bản chép). */
export function docNumstat(s) {
  const tep = [];
  for (const l of s.split('\n')) {
    const m = l.match(/^(\d+)\t(\d+)\t(.+)$/);
    if (m && !laTest(m[3])) tep.push({ f: m[3], them: Number(m[1]), xoa: Number(m[2]) });
  }
  const them = tep.reduce((a, x) => a + x.them, 0);
  const xoa = tep.reduce((a, x) => a + x.xoa, 0);
  return { tep, them, xoa, tong: them + xoa };
}
