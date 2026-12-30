// [2026-11-18 10:40 AM kiennt] NT-DM-005 — nhập Excel cho các màn danh mục còn thiếu: ACC43, DM18, DM08, DM04, DM09, DM05, DM14, ACC41, ACC41A (đóng góp)
/**
 * NHẬP EXCEL CÁC DANH MỤC NHỎ — mỗi màn một NhapLoai, nhận đúng tệp "Xuất" của màn đó (khứ hồi), ghi qua API sẵn có như bấm Ghi trên form.
 * Luật chung (phiếu NT-DM-005 §2):
 *   - khoá dòng = mã (không phân biệt hoa thường); đã có → cập nhật, chưa có → thêm mới; chế độ Thêm mới / Cập nhật / Cả hai;
 *   - ô chữ trống: mục đã có giữ nguyên; mục mới lấy mặc định như form;
 *   - cột tích (tệp Xuất ghi "x" / trống): cột có ô nào được điền thì ô trống = Không; cả cột trống = giữ nguyên / mặc định;
 *   - tệp Xuất chỉ có cột đang hiện: thiếu cột thì mục đã có giữ nguyên giá trị cũ.
 * ACC41 (tài khoản ngầm định) và ACC41A (tài khoản kết chuyển) là bộ cấu hình, không thêm / xoá dòng — có hàm run riêng.
 */
import { api, newIdempotencyKey } from './api';
import type { NhapCheDo, NhapDong, NhapKetQua, NhapLoai, NhapTruong } from './nhapExcel';
import type { NhapLoaiChan } from './nhapExcelChan';
import { num } from '@/lib/format';

type Dong = Record<string, string>;
const chu = (v: string | undefined) => (v ?? '').trim();
const kd = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
/** Cột có ô nào được điền (tệp có cột đó và dùng nó). */
const coCot = (rows: Dong[], k: string) => rows.some((r) => chu(r[k]));
/** Ô tích: true / false; undefined = trống mà cả cột trống (giữ nguyên / mặc định); null = giá trị lạ. */
function tich(v: string | undefined, cot: boolean): boolean | undefined | null {
  const t = kd(v ?? '');
  if (!t) return cot ? false : undefined;
  if (/^(co|x|1|true|yes|dang dung|dang su dung|hoat dong|dang hoat dong|theo doi)$/.test(t)) return true;
  if (/^(khong|0|false|no|ngung dung|ngung su dung|ngung hoat dong|ngung theo doi)$/.test(t)) return false;
  return null;
}
const ketQua = (out: NhapDong[]): NhapKetQua => {
  out.sort((a, b) => a.row - b.row);
  const n = (a: NhapDong['action']) => out.filter((x) => x.action === a).length;
  return { created: n('create'), updated: n('update'), failed: n('error'), rows: out };
};
const loiCua = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Tài khoản chi tiết (ghi sổ được) — để kiểm ô tài khoản. */
async function taiKhoanChiTiet(): Promise<Set<string>> {
  const ds = await api.get<{ code: string }[]>('/api/v1/accounts', { postingOnly: true });
  return new Set(ds.map((a) => a.code));
}
/** Mã đang nằm trong Thùng rác của danh mục (không có quyền / lỗi thì coi như trống). */
async function thungRac(catalog: string): Promise<Set<string>> {
  try { const r = await api.getQuiet<{ key: string }[]>('/api/v1/catalog-trash', { catalog }); return new Set((r.data ?? []).map((x) => x.key.toLowerCase())); } catch { return new Set(); }
}
async function chiNhanh(): Promise<Set<string>> {
  const ds = await api.get<{ code: string }[]>('/api/v1/branches');
  return new Set(ds.map((b) => b.code.toUpperCase()));
}

/* ------------------------------------------------------------------ khung chung cho danh mục khoá theo mã */
interface KiemDong { errors: string[]; ghi?: () => Promise<unknown> }
interface DanhMuc<T> {
  id: string; title: string; desc: string; listPath: string; invalidate: string[]; fields: NhapTruong[];
  /** Sheet tự chọn khi tệp có nhiều sheet (vd tệp Xuất 4 sheet của DM16). */
  sheet?: string;
  /** Tên mã trong câu báo, vd "Mã thuế". */
  tenMa: string;
  /** Chuẩn hoá mã (in hoa…); trả '' nếu ô trống. */
  chuanMa?: (s: string) => string;
  maSai?: (ma: string) => string;
  tai: () => Promise<T[]>;
  maCua: (t: T) => string;
  rac?: () => Promise<Set<string>>;
  /** Chuẩn bị dữ liệu dùng chung cho mọi dòng (tài khoản, chi nhánh…). */
  chuan?: (rows: Dong[], have: Map<string, T>) => Promise<unknown>;
  xemTruoc?: (t: T) => Record<string, string | undefined>;
  kiem: (r: Dong, ma: string, before: T | undefined, ctx: { rows: Dong[]; have: Map<string, T>; them: unknown }) => KiemDong;
  /** Thứ tự ghi (vd nhóm cha trước nhóm con). */
  thuTu?: (ds: { ma: string; r: Dong }[], have: Map<string, T>) => { ma: string; r: Dong }[];
  // [2026-12-29 09:32 PM Nguyễn Văn Thủy] MAU-CHUYEN-DOI — bước Kiểm tra chặn đúng như máy chủ: dòng ghi vào chi nhánh người nhập không làm việc (BRANCH_OUT_OF_SCOPE) báo lỗi ngay, không đợi lúc Nhập mới hỏng cả tệp (đóng góp)
  /** Chi nhánh dòng ghi vào (máy chủ chỉ cho ghi ở chi nhánh người dùng làm việc). */
  chiNhanh?: (r: Dong, before: T | undefined) => string;
}
function danhMuc<T>(d: DanhMuc<T>): NhapLoai {
  return {
    id: d.id, nhom: 'Danh mục', title: d.title, desc: d.desc, keyField: d.fields[0]!.key, listPath: d.listPath, invalidate: d.invalidate, fields: d.fields, sheet: d.sheet,
    run: async (rows, { dryRun, mode }: { dryRun: boolean; mode: NhapCheDo }) => {
      const [ds, rac] = await Promise.all([d.tai(), d.rac ? d.rac() : Promise.resolve(new Set<string>())]);
      const lam = d.chiNhanh ? (await api.get<{ branches: string[] | null }>('/api/v1/quyen-chi-nhanh').catch(() => null))?.branches ?? null : null; // nuot-loi: không đọc được phạm vi chi nhánh thì không lọc trước — máy chủ vẫn chặn từng dòng ngoài phạm vi
      const have = new Map(ds.map((t) => [d.maCua(t).toLowerCase(), t]));
      const them = d.chuan ? await d.chuan(rows, have) : undefined;
      const k0 = d.fields[0]!.key;
      const seen = new Map<string, number>();
      const pre = rows.map((r) => {
        const row = Number(r._row);
        const ma = (d.chuanMa ?? chu)(r[k0] ?? '');
        const before = have.get(ma.toLowerCase());
        const errors: string[] = [];
        if (!ma) errors.push(`Thiếu ${d.tenMa.toLowerCase()}`);
        else { const s = d.maSai?.(ma); if (s) errors.push(s); }
        if (ma && seen.has(ma.toLowerCase())) errors.push(`Trùng ${d.tenMa.toLowerCase()} với dòng ${seen.get(ma.toLowerCase())} trong tệp`); else if (ma) seen.set(ma.toLowerCase(), row);
        if (mode === 'create' && before) errors.push(`${d.tenMa} ${ma} đã có — chọn "Cập nhật" nếu muốn sửa`);
        if (mode === 'update' && !before) errors.push(`${d.tenMa} ${ma} chưa có`);
        if (ma && !before && rac.has(ma.toLowerCase())) errors.push(`${d.tenMa} ${ma} đang nằm trong Thùng rác — khôi phục hoặc xoá vĩnh viễn ở Thùng rác rồi nhập lại`);
        const k = ma ? d.kiem(r, ma, before, { rows, have, them }) : { errors: [] };
        errors.push(...k.errors);
        const cn = lam && d.chiNhanh ? d.chiNhanh(r, before) : '';
        if (cn && lam && !lam.includes(cn)) errors.push(`Bạn không làm việc ở chi nhánh ${cn} — người làm ở chi nhánh đó (hoặc chi nhánh cha) nhập dòng này`);
        return { row, ma, r, before, errors, ghi: k.ghi, values: { ...r, [k0]: before ? d.maCua(before) : ma } as Record<string, string | undefined> };
      });
      const order = d.thuTu ? d.thuTu(pre.map((p) => ({ ma: p.ma, r: p.r })), have).map((x) => pre.find((p) => p.ma === x.ma && p.r === x.r)!) : pre;
      const out: NhapDong[] = [];
      for (const p of order) {
        const before = p.before && d.xemTruoc ? d.xemTruoc(p.before) : undefined;
        if (p.errors.length || dryRun || !p.ghi) { out.push({ row: p.row, key: p.ma, action: p.errors.length ? 'error' : p.before ? 'update' : 'create', errors: p.errors, values: p.values, before }); continue; }
        try { await p.ghi(); out.push({ row: p.row, key: p.ma, action: p.before ? 'update' : 'create', errors: [], values: p.values, before }); }
        catch (e) { out.push({ row: p.row, key: p.ma, action: 'error', errors: [loiCua(e)], values: p.values, before }); }
      }
      return ketQua(out);
    },
  };
}
const TT_TRUONG = (header: string, note = ''): NhapTruong => ({ key: 'isActive', header, aliases: ['hoat dong', 'trang thai', 'dang dung', 'dang su dung', 'theo doi'], example: 'x', note: `x / Có = đang dùng; Không. Như tệp Xuất: cột có ô nào được điền thì ô trống = Không. Cả cột trống: mới = đang dùng, đã có = giữ nguyên.${note}` });
const loiTich = (ten: string, v: string | undefined) => `${ten} "${v}" ghi x / Có hoặc Không`;

/* ACC43 Biểu thuế: bỏ nhập Excel — loại thuế GTGT cố định theo quy định nhà nước, phần mềm cấu hình sẵn (NT-DM-012, 2026-11-19 kiennt). */

/* ------------------------------------------------------------------ DM18 Loại kho */
interface LoaiKho { code: string; name: string; purpose: string; canSell: boolean; owned: boolean; trackExpiry: boolean; accountPrefix: string; isActive: boolean; activeWarehouses?: number }
const LOAI_KHO = danhMuc<LoaiKho>({
  id: 'loai-kho', title: 'Loại kho', desc: 'Mã, tên loại kho, công dụng, tài khoản hạch toán', listPath: '/danh-muc/loai-kho', invalidate: ['warehouse-types', 'warehouses'],
  tenMa: 'Mã loại kho', chuanMa: (s) => chu(s).toUpperCase(), maSai: (m) => (/^[A-Z][A-Z0-9_]{1,11}$/.test(m) ? '' : 'Mã loại kho: chữ in hoa / số, 2–12 ký tự, bắt đầu bằng chữ'),
  fields: [
    { key: 'code', header: 'Mã', required: true, aliases: ['ma loai kho'], example: 'KM', note: 'Chữ in hoa / số, 2–12 ký tự. Đã có → cập nhật; chưa có → thêm mới.' },
    { key: 'name', header: 'Tên loại kho', required: 'moi', aliases: ['ten', 'ten loai'], example: 'Kho khuyến mại' },
    { key: 'purpose', header: 'Công dụng', aliases: ['cong dung', 'mo ta'], example: 'Hàng tặng kèm' },
    { key: 'accountPrefix', header: 'Tài khoản hạch toán', aliases: ['tai khoan', 'tk kho'], example: '1567', note: 'Tài khoản chi tiết đã có. Trống: mới = dùng TK kho ngầm định; đã có = giữ nguyên. Loại không thuộc sở hữu: để trống.' },
    // [2026-11-20 kiennt] NT-DM-014 L3 — nhận cột Số kho của tệp Xuất DM18 (chỉ xem, bỏ qua) (đóng góp)
    { key: 'activeWarehouses', header: 'Số kho', aliases: ['so kho'], note: 'Chỉ xem (số kho đang dùng loại này) — không nhập, cột này bỏ qua.' },
  ],
  tai: async () => (await api.get<{ types: LoaiKho[] }>('/api/v1/warehouse-types')).types, maCua: (t) => t.code,
  rac: async () => { try { return new Set((await api.get<{ code: string }[]>('/api/v1/warehouse-types/trash')).map((x) => x.code.toLowerCase())); } catch { return new Set(); } },
  chuan: async () => ({ tk: await taiKhoanChiTiet() }),
  xemTruoc: (t) => ({ name: t.name, purpose: t.purpose, accountPrefix: t.accountPrefix, activeWarehouses: t.activeWarehouses === undefined ? '' : String(t.activeWarehouses) }),
  kiem: (r, ma, before, { them }) => {
    const { tk } = them as { tk: Set<string> };
    const errors: string[] = [];
    const name = chu(r.name) || before?.name || '';
    if (!name) errors.push('Loại kho mới phải có tên');
    if (name.length > 80) errors.push('Tên loại kho tối đa 80 ký tự');
    const acc = chu(r.accountPrefix) || before?.accountPrefix || '';
    if (chu(r.accountPrefix) && !tk.has(acc)) errors.push(`Tài khoản ${acc} không có hoặc là tài khoản tổng hợp`);
    // [2026-11-20 kiennt] NT-DM-014 L2 — loại không thuộc sở hữu (giữ hộ) không có TK kho: báo ngay ở bước kiểm (đóng góp)
    if (before && before.owned === false && acc) errors.push(`Loại ${ma} là hàng nhận giữ hộ (không thuộc sở hữu) — không ghi sổ kho, để trống Tài khoản hạch toán${chu(r.accountPrefix) ? '' : ` (loại đang có TK ${acc}: sửa ở form → Bỏ TK)`}`);
    if (errors.length) return { errors };
    return {
      errors, ghi: () => api.put(`/api/v1/warehouse-types/${encodeURIComponent(ma)}`, {
        name, purpose: chu(r.purpose) || before?.purpose || '', canSell: before ? before.canSell : true, owned: before ? before.owned : true,
        trackExpiry: before ? before.trackExpiry : true, accountPrefix: acc, isActive: true,
      }),
    };
  },
});

/* ------------------------------------------------------------------ DM08 Nhóm khách hàng, nhà cung cấp */
interface NhomDT { code: string; name: string; parentCode: string | null; kind: string; note: string; isActive: boolean }
const DUNG_CHO: Record<string, string> = { 'moi loai': 'any', any: 'any', 'khach hang': 'customer', customer: 'customer', 'nha cung cap': 'supplier', supplier: 'supplier', 'nhan vien': 'employee', employee: 'employee', 'noi bo': 'internal', internal: 'internal', khac: 'other', other: 'other' };
const DUNG_CHO_TEN: Record<string, string> = { any: 'Mọi loại', customer: 'Khách hàng', supplier: 'Nhà cung cấp', employee: 'Nhân viên', internal: 'Nội bộ', other: 'Khác' };
const chaTrongTep = (rows: Dong[], have: Map<string, NhomDT>) => {
  const cha = new Map<string, string>([...have.values()].map((g) => [g.code.toLowerCase(), (g.parentCode ?? '').toLowerCase()]));
  for (const r of rows) { const m = chu(r.code).toLowerCase(); const p = chu(r.parentCode).toLowerCase(); if (m && p) cha.set(m, p); }
  return cha;
};
const NHOM_DOI_TUONG = danhMuc<NhomDT>({
  id: 'nhom-doi-tuong', title: 'Nhóm khách hàng, nhà cung cấp', desc: 'Mã nhóm, tên, ghi chú, nhóm cha, dùng cho, hoạt động', listPath: '/danh-muc/nhom-doi-tuong', invalidate: ['partner-groups'],
  tenMa: 'Mã nhóm',
  fields: [
    { key: 'code', header: 'Mã nhóm KH', required: true, aliases: ['ma nhom', 'ma nhom ncc', 'ma nhom doi tuong'], example: 'KH-LE', note: 'Đã có → cập nhật; chưa có → thêm mới.' },
    { key: 'name', header: 'Tên nhóm KH', required: 'moi', aliases: ['ten nhom', 'ten nhom ncc', 'ten'], example: 'Khách lẻ' },
    { key: 'note', header: 'Ghi chú', aliases: ['mo ta', 'dien giai'] },
    { key: 'parentCode', header: 'Nhóm cha', aliases: ['ma nhom cha', 'thuoc nhom'], example: '', note: 'Mã nhóm cha đã có hoặc có trong tệp (nhóm cha được ghi trước). Trống: mới = nhóm gốc; đã có = giữ nguyên.' },
    { key: 'kind', header: 'Dùng cho', aliases: ['loai', 'loai doi tuong'], example: 'Khách hàng', note: 'Mọi loại / Khách hàng / Nhà cung cấp / Nhân viên / Nội bộ / Khác. Trống: mới = Mọi loại.' },
    TT_TRUONG('Hoạt động'),
  ],
  tai: () => api.get<NhomDT[]>('/api/v1/partner-groups'), maCua: (g) => g.code, rac: () => thungRac('partner-groups'),
  chuan: async (rows, have) => ({ cha: chaTrongTep(rows, have), trongTep: new Set(rows.map((r) => chu(r.code).toLowerCase()).filter(Boolean)), cotTT: coCot(rows, 'isActive') }),
  xemTruoc: (g) => ({ name: g.name, note: g.note, parentCode: g.parentCode ?? '', kind: DUNG_CHO_TEN[g.kind] ?? g.kind, isActive: g.isActive ? 'x' : '' }),
  kiem: (r, ma, before, { have, them }) => {
    const { cha, trongTep, cotTT } = them as { cha: Map<string, string>; trongTep: Set<string>; cotTT: boolean };
    const errors: string[] = [];
    const name = chu(r.name) || before?.name || '';
    if (!name) errors.push('Nhóm mới phải có tên');
    const p = chu(r.parentCode) || before?.parentCode || '';
    if (p) {
      if (p.toLowerCase() === ma.toLowerCase()) errors.push('Nhóm cha không được là chính nó');
      else if (!have.has(p.toLowerCase()) && !trongTep.has(p.toLowerCase())) errors.push(`Nhóm cha ${p} chưa có`);
      else { // vòng cha: đi lên từ nhóm cha, gặp lại chính nó là vòng
        let x = p.toLowerCase(); const qua = new Set<string>();
        while (x && !qua.has(x)) { if (x === ma.toLowerCase()) { errors.push(`Nhóm cha ${p} đang là nhóm con (hoặc cháu) của ${ma} — vòng nhóm cha`); break; } qua.add(x); x = cha.get(x) ?? ''; }
      }
    }
    const k = kd(chu(r.kind));
    const kind = !k ? before?.kind ?? 'any' : DUNG_CHO[k];
    if (!kind) errors.push(`Dùng cho "${r.kind}" ghi Mọi loại / Khách hàng / Nhà cung cấp / Nhân viên / Nội bộ / Khác`);
    const tt = tich(r.isActive, cotTT);
    if (tt === null) errors.push(loiTich('Hoạt động', r.isActive));
    if (errors.length) return { errors };
    return { errors, ghi: () => api.put(`/api/v1/partner-groups/${encodeURIComponent(ma)}`, { name, parentCode: p || undefined, kind, note: chu(r.note) || before?.note || '', isActive: tt ?? before?.isActive ?? true }) };
  },
  thuTu: (ds, have) => {
    const cha = new Map<string, string>([...have.values()].map((g) => [g.code.toLowerCase(), (g.parentCode ?? '').toLowerCase()]));
    for (const x of ds) if (chu(x.r.parentCode)) cha.set(x.ma.toLowerCase(), chu(x.r.parentCode).toLowerCase());
    const sau = (m: string) => { let n = 0; let x = cha.get(m.toLowerCase()) ?? ''; const qua = new Set<string>(); while (x && !qua.has(x) && n < 50) { qua.add(x); n++; x = cha.get(x) ?? ''; } return n; };
    return [...ds].sort((a, b) => sau(a.ma) - sau(b.ma));
  },
});

/* ------------------------------------------------------------------ DM04 Nhân viên */
interface NhanVien { code: string; name: string; parentCode: string | null; note: string; isActive: boolean; extra: Record<string, unknown> }
const NV_EXTRA = ['position', 'email', 'branchCode', 'mobile', 'address', 'group', 'departmentCode'] as const;
const NHAN_VIEN = danhMuc<NhanVien>({
  id: 'nhan-vien', title: 'Nhân viên', desc: 'Mã, tên, chức vụ, email, chi nhánh làm việc, di động, địa chỉ, nhóm, phòng ban, theo dõi', listPath: '/danh-muc/nhan-vien', invalidate: ['dimensions'],
  tenMa: 'Mã NV', maSai: (m) => (m.length > 64 ? 'Mã NV tối đa 64 ký tự' : ''),
  fields: [
    { key: 'code', header: 'Mã NV', required: true, aliases: ['ma nhan vien', 'ma'], example: 'NV001', note: 'Đã có → cập nhật; chưa có → thêm mới.' },
    { key: 'name', header: 'Tên NV', required: 'moi', aliases: ['ten nhan vien', 'ho ten', 'ten'], example: 'Nguyễn Văn A' },
    { key: 'position', header: 'Chức vụ', aliases: ['chuc danh'] },
    { key: 'email', header: 'Email', aliases: ['thu dien tu'] },
    { key: 'branchCode', header: 'Chi nhánh làm việc', aliases: ['chi nhanh', 'ma chi nhanh'], example: 'OC01', note: 'Mã chi nhánh đã có (Cơ cấu tổ chức).' },
    { key: 'mobile', header: 'Di động', aliases: ['dien thoai', 'so dien thoai'] },
    { key: 'address', header: 'Địa chỉ', aliases: ['dia chi'] },
    TT_TRUONG('Theo dõi'),
    { key: 'group', header: 'Nhóm NV', aliases: ['nhom nhan vien', 'nhom'] },
    { key: 'note', header: 'Ghi chú', aliases: ['mo ta'] },
    { key: 'departmentCode', header: 'Mã phòng ban', aliases: ['phong ban', 'ma bo phan'], note: 'Mã phòng ban đã có.' },
  ],
  tai: () => api.get<NhanVien[]>('/api/v1/dimensions/employee'), maCua: (n) => n.code, rac: () => thungRac('dimensions.employee'),
  chuan: async (rows) => {
    const [cn, pb] = await Promise.all([chiNhanh(), api.get<{ code: string }[]>('/api/v1/dimensions/department')]);
    return { cn, pb: new Set(pb.map((x) => x.code.toLowerCase())), cotTT: coCot(rows, 'isActive') };
  },
  xemTruoc: (n) => ({ name: n.name, note: n.note, isActive: n.isActive ? 'x' : '', ...Object.fromEntries(NV_EXTRA.map((k) => [k, String(n.extra?.[k] ?? '')])) }),
  kiem: (r, ma, before, { them }) => {
    const { cn, pb, cotTT } = them as { cn: Set<string>; pb: Set<string>; cotTT: boolean };
    const errors: string[] = [];
    const name = chu(r.name) || before?.name || '';
    if (!name) errors.push('Nhân viên mới phải có tên');
    const br = chu(r.branchCode).toUpperCase();
    if (br && !cn.has(br)) errors.push(`Chi nhánh ${br} chưa có`);
    const dep = chu(r.departmentCode);
    if (dep && !pb.has(dep.toLowerCase())) errors.push(`Phòng ban ${dep} chưa có`);
    const em = chu(r.email);
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) errors.push(`Email "${em}" không đúng dạng`);
    const tt = tich(r.isActive, cotTT);
    if (tt === null) errors.push(loiTich('Theo dõi', r.isActive));
    if (errors.length) return { errors };
    const extra: Record<string, unknown> = { ...(before?.extra ?? {}) };
    for (const k of NV_EXTRA) { const v = k === 'branchCode' ? br : chu(r[k]); if (v) extra[k] = v; }
    return { errors, ghi: () => api.put(`/api/v1/dimensions/employee/${encodeURIComponent(ma)}`, { name, parentCode: before?.parentCode || undefined, note: chu(r.note) || before?.note || '', isActive: tt ?? before?.isActive ?? true, extra }) };
  },
});

/* ------------------------------------------------------------------ ACC24 Khoản mục chi phí */
// [2026-12-29 02:16 PM Nguyễn Văn Thủy] NHAP-DAU-KY — nhập khoản mục (mã, tên, ghi chú, khoản mục cha, TK chi phí, phân bổ); cha ghi trước con (đóng góp)
interface KhoanMuc { code: string; name: string; parentCode: string | null; note: string; isActive: boolean; extra: Record<string, unknown> }
const PHAN_BO: Record<string, string> = { 'truc tiep': 'direct', 'truc tiep shop': 'direct', direct: 'direct', 'chi phi chung': 'shared', chung: 'shared', shared: 'shared' };
const KHOAN_MUC = danhMuc<KhoanMuc>({
  id: 'khoan-muc', title: 'Khoản mục chi phí', desc: 'Mã, tên, khoản mục cha (cây nhiều cấp), tài khoản chi phí 641 / 642, loại phân bổ, ghi chú, theo dõi', listPath: '/danh-muc/khoan-muc', invalidate: ['dimensions'],
  tenMa: 'Mã khoản mục', maSai: (m) => (m.length > 64 ? 'Mã khoản mục tối đa 64 ký tự' : ''),
  fields: [
    { key: 'code', header: 'Mã khoản mục', required: true, aliases: ['ma', 'ma km'], example: 'CPBH01', note: 'Đã có → cập nhật; chưa có → thêm mới.' },
    { key: 'name', header: 'Tên khoản mục', required: 'moi', aliases: ['ten', 'ten km'], example: 'Chi phí thuê cửa hàng' },
    { key: 'parentCode', header: 'Khoản mục cha', aliases: ['ma cha', 'thuoc khoan muc', 'khoan muc me'], example: 'CPBH', note: 'Mã khoản mục cha (đã có hoặc nằm trong tệp). Trống = cấp trên cùng.' },
    { key: 'account', header: 'Tài khoản chi phí', aliases: ['tai khoan', 'tk chi phi', 'tk'], example: '6417', note: 'Không bắt buộc. Tài khoản chi tiết 641 / 642.' },
    { key: 'allocation', header: 'Loại phân bổ', aliases: ['phan bo'], example: 'Trực tiếp shop', note: 'Trực tiếp shop / Chi phí chung — chỉ khi có tài khoản chi phí.' },
    { key: 'note', header: 'Ghi chú', aliases: ['mo ta', 'dien giai'] },
    TT_TRUONG('Theo dõi'),
  ],
  tai: () => api.get<KhoanMuc[]>('/api/v1/dimensions/cost_item'), maCua: (k) => k.code, rac: () => thungRac('dimensions.cost_item'),
  chuan: async (rows) => ({ trongTep: new Set(rows.map((r) => chu(r.code).toLowerCase()).filter(Boolean)), cotTT: coCot(rows, 'isActive'), cotCha: coCot(rows, 'parentCode') }),
  xemTruoc: (k) => ({ name: k.name, parentCode: k.parentCode ?? '', note: k.note, account: String(k.extra?.account ?? ''), isActive: k.isActive ? 'x' : '' }),
  kiem: (r, ma, before, { have, them }) => {
    const { trongTep, cotTT, cotCha } = them as { trongTep: Set<string>; cotTT: boolean; cotCha: boolean };
    const errors: string[] = [];
    const name = chu(r.name) || before?.name || '';
    if (!name) errors.push('Khoản mục mới phải có tên');
    const cha = cotCha ? chu(r.parentCode) : before?.parentCode ?? '';
    if (cha && cha.toLowerCase() === ma.toLowerCase()) errors.push('Khoản mục không thể là cha của chính nó');
    else if (cha && !have.has(cha.toLowerCase()) && !trongTep.has(cha.toLowerCase())) errors.push(`Khoản mục cha ${cha} chưa có`);
    const tk = chu(r.account);
    const pb = chu(r.allocation) ? PHAN_BO[kd(r.allocation ?? '')] : undefined;
    if (chu(r.allocation) && !pb) errors.push(`Loại phân bổ "${r.allocation}" ghi Trực tiếp shop hoặc Chi phí chung`);
    if (tk && !/^64[12]/.test(tk)) errors.push('Tài khoản chi phí phải là 641 / 642');
    const tt = tich(r.isActive, cotTT); if (tt === null) errors.push(loiTich('Theo dõi', r.isActive));
    if (errors.length) return { errors };
    const extra: Record<string, unknown> = { ...(before?.extra ?? {}), ...(tk ? { account: tk } : {}), ...(pb ? { allocation: pb } : {}) };
    return { errors, ghi: () => api.put(`/api/v1/dimensions/cost_item/${encodeURIComponent(ma)}`, { name, parentCode: cha || undefined, note: chu(r.note) || before?.note || '', isActive: tt ?? before?.isActive ?? true, extra }) };
  },
  thuTu: (ds) => {
    const cha = new Map<string, string>();
    for (const x of ds) if (chu(x.r.parentCode)) cha.set(x.ma.toLowerCase(), chu(x.r.parentCode).toLowerCase());
    const sau = (m: string) => { let n = 0; let x = cha.get(m.toLowerCase()) ?? ''; const qua = new Set<string>(); while (x && !qua.has(x) && n < 50) { qua.add(x); n++; x = cha.get(x) ?? ''; } return n; };
    return [...ds].sort((a, b) => sau(a.ma) - sau(b.ma));
  },
});

/* ------------------------------------------------------------------ DM09 Tài khoản ngân hàng */
interface NganHang { code: string; bankName: string; bankBranch: string; accountNo: string; holder: string; accountCode: string; branchCode: string | null; currency: string; note: string; isActive: boolean; bankAddress: string; bankPhone: string; contact: string }
const NH_CHU = ['bankName', 'bankBranch', 'accountNo', 'holder', 'note', 'bankAddress', 'bankPhone', 'contact'] as const;
const TK_NGAN_HANG = danhMuc<NganHang>({
  id: 'tk-ngan-hang', title: 'Tài khoản ngân hàng', desc: 'Mã, tên ngân hàng, số TK, tài khoản hạch toán, chủ TK, chi nhánh, tiền tệ, hoạt động', listPath: '/danh-muc/ngan-hang', invalidate: ['bank-accounts'],
  tenMa: 'Mã ngân hàng',
  fields: [
    { key: 'code', header: 'Mã ngân hàng', required: true, aliases: ['ma', 'ma tk ngan hang'], example: 'TCB01', note: 'Đã có → cập nhật; chưa có → thêm mới.' },
    { key: 'bankName', header: 'Tên ngân hàng', required: 'moi', aliases: ['ngan hang', 'ten'], example: 'Techcombank' },
    { key: 'accountNo', header: 'Số TK', required: 'moi', aliases: ['so tai khoan'], example: '19031234567890' },
    { key: 'accountCode', header: 'Tài khoản hạch toán', required: 'moi', aliases: ['tai khoan', 'tk hach toan'], example: '1121', note: 'Tài khoản chi tiết đã có (112…).' },
    { key: 'note', header: 'Ghi chú', aliases: ['mo ta'] },
    TT_TRUONG('Hoạt động'),
    { key: 'bankAddress', header: 'Địa chỉ', aliases: ['dia chi ngan hang'] },
    { key: 'bankPhone', header: 'Điện thoại', aliases: ['dien thoai ngan hang'] },
    { key: 'holder', header: 'Chủ TK', aliases: ['chu tai khoan'] },
    { key: 'contact', header: 'Người liên lạc', aliases: ['lien he'] },
    { key: 'bankBranch', header: 'Chi nhánh ngân hàng', aliases: ['chi nhanh nh'] },
    { key: 'branchCode', header: 'Chi nhánh dùng', aliases: ['ma chi nhanh'], note: 'Mã chi nhánh đã có (Cơ cấu tổ chức).' },
    { key: 'currency', header: 'Tiền tệ', aliases: ['loai tien'], example: 'VND', note: '3 chữ. Trống: mới = VND.' },
  ],
  tai: () => api.get<NganHang[]>('/api/v1/bank-accounts'), maCua: (b) => b.code, rac: () => thungRac('bank-accounts'),
  chuan: async (rows, have) => {
    const [tk, cn] = await Promise.all([taiKhoanChiTiet(), chiNhanh()]);
    // Mỗi tài khoản kế toán chỉ gắn một tài khoản ngân hàng (như máy chủ): gom theo tài khoản sau khi áp tệp.
    const tkCua = new Map<string, string>([...have.values()].map((b) => [b.code.toLowerCase(), b.accountCode]));
    for (const r of rows) { const m = chu(r.code).toLowerCase(); if (m && chu(r.accountCode)) tkCua.set(m, chu(r.accountCode)); }
    return { tk, cn, tkCua, cotTT: coCot(rows, 'isActive') };
  },
  xemTruoc: (b) => ({ ...Object.fromEntries(NH_CHU.map((k) => [k, b[k]])), accountCode: b.accountCode, branchCode: b.branchCode ?? '', currency: b.currency, isActive: b.isActive ? 'x' : '' }),
  kiem: (r, ma, before, { them }) => {
    const { tk, cn, tkCua, cotTT } = them as { tk: Set<string>; cn: Set<string>; tkCua: Map<string, string>; cotTT: boolean };
    const errors: string[] = [];
    const v = Object.fromEntries(NH_CHU.map((k) => [k, chu(r[k]) || (before?.[k] ?? '')])) as Record<(typeof NH_CHU)[number], string>;
    if (!v.bankName) errors.push('Thiếu tên ngân hàng');
    if (!v.accountNo) errors.push('Thiếu số tài khoản');
    const acc = chu(r.accountCode) || before?.accountCode || '';
    if (!acc) errors.push('Thiếu tài khoản hạch toán'); else if (chu(r.accountCode) && !tk.has(acc)) errors.push(`Tài khoản ${acc} không có hoặc là tài khoản tổng hợp`);
    const trung = acc ? [...tkCua].find(([m, a]) => a === acc && m !== ma.toLowerCase())?.[0] : undefined;
    if (trung) errors.push(`Tài khoản ${acc} đã gắn với tài khoản ngân hàng ${trung.toUpperCase()} — mỗi tài khoản kế toán chỉ gắn một tài khoản ngân hàng`);
    const br = chu(r.branchCode).toUpperCase() || before?.branchCode || '';
    if (chu(r.branchCode) && !cn.has(br)) errors.push(`Chi nhánh ${br} chưa có`);
    const cur = (chu(r.currency) || before?.currency || 'VND').toUpperCase();
    if (!/^[A-Z]{3}$/.test(cur)) errors.push(`Tiền tệ "${r.currency}" phải 3 chữ (VND, USD…)`);
    const tt = tich(r.isActive, cotTT);
    if (tt === null) errors.push(loiTich('Hoạt động', r.isActive));
    if (errors.length) return { errors };
    return { errors, ghi: () => api.put(`/api/v1/bank-accounts/${encodeURIComponent(ma)}`, { ...v, accountCode: acc, branchCode: br || undefined, currency: cur, isActive: tt ?? before?.isActive ?? true }) };
  },
});

/* ------------------------------------------------------------------ DM05 Hình thức thanh toán */
interface Httt { code: string; name: string; accountCode: string; bankAccountCode: string | null; isReceivable: boolean; isActive: boolean; note: string; sortOrder: number | null; discountRate: number | null; partnerCode: string | null }
const HINH_THUC_TT = danhMuc<Httt>({
  id: 'hinh-thuc-thanh-toan', title: 'Hình thức thanh toán', desc: 'Mã, tên, tài khoản hạch toán, tài khoản ngân hàng, đối tượng nhận hộ, ghi công nợ, hoạt động', listPath: '/cau-hinh/hinh-thuc-thanh-toan', invalidate: ['payment-methods'],
  tenMa: 'Mã hình thức',
  fields: [
    { key: 'code', header: 'Mã', required: true, aliases: ['ma httt', 'ma hinh thuc'], example: 'CK', note: 'Đã có → cập nhật; chưa có → thêm mới.' },
    { key: 'name', header: 'Tên', required: 'moi', aliases: ['ten httt', 'ten hinh thuc'], example: 'Chuyển khoản' },
    { key: 'accountCode', header: 'Tài khoản hạch toán', required: 'moi', aliases: ['tai khoan', 'tk'], example: '1121', note: 'Tài khoản chi tiết đã có.' },
    { key: 'bankAccountCode', header: 'Tài khoản ngân hàng', aliases: ['ma ngan hang', 'tk ngan hang'], example: 'TCB01', note: 'Mã ở danh mục Tài khoản ngân hàng.' },
    { key: 'partnerCode', header: 'Đối tượng nhận hộ', aliases: ['doi tuong', 'ma doi tuong'], note: 'Mã đối tượng đã có.' },
    { key: 'isReceivable', header: 'Ghi công nợ', aliases: ['cong no'], example: '', note: 'x / Có = ghi công nợ. Như tệp Xuất: cột có ô nào được điền thì ô trống = Không.' },
    TT_TRUONG('Hoạt động'),
    { key: 'sortOrder', header: 'Thứ tự', aliases: ['stt hien thi'], note: 'Số nguyên. Cột ẩn trên lưới.' },
  ],
  tai: () => api.get<Httt[]>('/api/v1/posting/payment-methods'), maCua: (m) => m.code, rac: () => thungRac('payment-methods'),
  chuan: async (rows) => {
    const [tk, nh] = await Promise.all([taiKhoanChiTiet(), api.get<{ code: string }[]>('/api/v1/bank-accounts')]);
    const maDT = [...new Set(rows.map((r) => chu(r.partnerCode)).filter(Boolean))];
    const co = new Set<string>();
    for (const m of maDT) { const ds = await api.get<{ code: string }[]>('/api/v1/partners', { search: m, status: 'all', pageSize: 20 }); if (ds.some((p) => p.code.toLowerCase() === m.toLowerCase())) co.add(m.toLowerCase()); }
    return { tk, nh: new Set(nh.map((b) => b.code.toLowerCase())), dt: co, cotTT: coCot(rows, 'isActive'), cotCN: coCot(rows, 'isReceivable') };
  },
  xemTruoc: (m) => ({ name: m.name, accountCode: m.accountCode, bankAccountCode: m.bankAccountCode ?? '', partnerCode: m.partnerCode ?? '', isReceivable: m.isReceivable ? 'x' : '', isActive: m.isActive ? 'x' : '', sortOrder: m.sortOrder == null ? '' : String(m.sortOrder) }),
  kiem: (r, ma, before, { them }) => {
    const { tk, nh, dt, cotTT, cotCN } = them as { tk: Set<string>; nh: Set<string>; dt: Set<string>; cotTT: boolean; cotCN: boolean };
    const errors: string[] = [];
    const name = chu(r.name) || before?.name || '';
    if (!name) errors.push('Thiếu tên hình thức');
    const acc = chu(r.accountCode) || before?.accountCode || '';
    if (!acc) errors.push('Thiếu tài khoản hạch toán'); else if (chu(r.accountCode) && !tk.has(acc)) errors.push(`Tài khoản ${acc} không có hoặc là tài khoản tổng hợp`);
    const bank = chu(r.bankAccountCode) || before?.bankAccountCode || '';
    if (chu(r.bankAccountCode) && !nh.has(bank.toLowerCase())) errors.push(`Tài khoản ngân hàng ${bank} chưa có`);
    const p = chu(r.partnerCode) || before?.partnerCode || '';
    if (chu(r.partnerCode) && !dt.has(p.toLowerCase())) errors.push(`Đối tượng ${p} chưa có`);
    const so = chu(r.sortOrder);
    const sortOrder = so ? Number(so) : before?.sortOrder ?? null;
    if (so && !Number.isInteger(sortOrder)) errors.push(`Thứ tự "${so}" phải là số nguyên`);
    const cn = tich(r.isReceivable, cotCN); if (cn === null) errors.push(loiTich('Ghi công nợ', r.isReceivable));
    const tt = tich(r.isActive, cotTT); if (tt === null) errors.push(loiTich('Hoạt động', r.isActive));
    if (errors.length) return { errors };
    return {
      errors, ghi: () => api.put(`/api/v1/posting/payment-methods/${encodeURIComponent(ma)}`, {
        name, accountCode: acc, bankAccountCode: bank || null, isReceivable: cn ?? before?.isReceivable ?? false, isActive: tt ?? before?.isActive ?? true,
        note: before?.note ?? '', sortOrder, discountRate: before?.discountRate ?? null, partnerCode: p || null,
      }),
    };
  },
});

/* ------------------------------------------------------------------ DM14 Bảng giá (danh sách bảng giá) */
interface BangGia { code: string; name: string; isCompany: boolean; isActive: boolean; note: string; branchCodes: string[] }
/** "OC02 Ớt Chuông Cầu Giấy, CN01 (chưa gán)" → ["OC02"]; mục "(chưa gán)" là chi nhánh tự theo bảng giá công ty, bỏ qua. */
const maChiNhanhCua = (s: string) => s.split(/[,;\n]/).map((x) => x.trim()).filter((x) => x && !/\(chưa gán\)\s*$/i.test(x)).map((x) => (x.split(/\s+/)[0] ?? '').toUpperCase());
const BANG_GIA = danhMuc<BangGia>({
  id: 'bang-gia', title: 'Bảng giá (danh sách)', desc: 'Mã, tên bảng giá, bảng giá công ty, chi nhánh áp dụng, ghi chú, đang dùng — giá từng mặt hàng nhập ở lưới giá', listPath: '/danh-muc/bang-gia', invalidate: ['price-lists'],
  tenMa: 'Mã bảng giá',
  fields: [
    { key: 'code', header: 'Mã bảng giá', required: true, aliases: ['ma'], example: 'BGCG', note: 'Đã có → cập nhật; chưa có → thêm mới.' },
    { key: 'name', header: 'Tên bảng giá', required: 'moi', aliases: ['ten'], example: 'Bảng giá Cầu Giấy' },
    { key: 'isCompany', header: 'Bảng giá công ty', aliases: ['cong ty'], note: 'x = bảng giá công ty. Như tệp Xuất: cột có ô nào được điền thì ô trống = Không.' },
    { key: 'branches', header: 'Chi nhánh áp dụng', aliases: ['chi nhanh', 'ma chi nhanh'], example: 'OC02', note: 'Mã chi nhánh cách nhau dấu phẩy (chữ sau mã bỏ qua; mục "(chưa gán)" bỏ qua). Cột có ô nào được điền thì ô trống = không gán chi nhánh. Chi nhánh đang ở bảng giá khác thì chuyển sang.' },
    { key: 'note', header: 'Ghi chú', aliases: ['mo ta'] },
    TT_TRUONG('Đang dùng'),
  ],
  tai: () => api.get<BangGia[]>('/api/v1/catalog/price-lists'), maCua: (l) => l.code, rac: () => thungRac('price-lists'),
  chuan: async (rows) => {
    const dem = new Map<string, number[]>();
    for (const r of rows) for (const c of maChiNhanhCua(chu(r.branches))) dem.set(c, [...(dem.get(c) ?? []), Number(r._row)]);
    return { cn: await chiNhanh(), dem, cotCN: coCot(rows, 'branches'), cotCT: coCot(rows, 'isCompany'), cotTT: coCot(rows, 'isActive') };
  },
  xemTruoc: (l) => ({ name: l.name, isCompany: l.isCompany ? 'x' : '', branches: l.branchCodes.join(', '), note: l.note, isActive: l.isActive ? 'x' : '' }),
  kiem: (r, ma, before, { them }) => {
    const { cn, dem, cotCN, cotCT, cotTT } = them as { cn: Set<string>; dem: Map<string, number[]>; cotCN: boolean; cotCT: boolean; cotTT: boolean };
    const errors: string[] = [];
    const name = chu(r.name) || before?.name || '';
    if (!name) errors.push('Bảng giá mới phải có tên');
    const ds = maChiNhanhCua(chu(r.branches));
    for (const c of ds) {
      if (!cn.has(c)) errors.push(`Chi nhánh ${c} chưa có`);
      const o = dem.get(c) ?? []; if (o.length > 1) errors.push(`Chi nhánh ${c} ghi ở nhiều bảng giá trong tệp (dòng ${o.join(', ')})`);
    }
    const ct = tich(r.isCompany, cotCT); if (ct === null) errors.push(loiTich('Bảng giá công ty', r.isCompany));
    const tt = tich(r.isActive, cotTT); if (tt === null) errors.push(loiTich('Đang dùng', r.isActive));
    if (errors.length) return { errors };
    return {
      errors, ghi: async () => {
        await api.put(`/api/v1/catalog/price-lists/${encodeURIComponent(ma)}`, { name, isCompany: ct ?? before?.isCompany ?? false, isActive: tt ?? before?.isActive ?? true, note: chu(r.note) || before?.note || '' });
        if (cotCN) await api.put(`/api/v1/catalog/price-lists/${encodeURIComponent(ma)}/branches`, { branchCodes: [...new Set(ds)] });
      },
    };
  },
});

/* ------------------------------------------------------------------ ACC41 Tài khoản ngầm định (tệp Xuất chế độ Gọn: Loại · TK Nợ · TK Có) */
type Nguon = 'rule' | 'payment' | 'warehouse' | 'tax' | 'purpose';
interface SLine { side: 'debit' | 'credit'; source: Nguon; key?: string }
interface Khoa { key: string; label: string; range: string[]; accountCode: string | null }
interface SoDo { businesses: { name: string; groups: { name: string; lines: SLine[] }[] }[]; keys: Khoa[] }
/** Như màn ACC41 (chế độ Gọn): ô TK của dòng sổ lấy từ nguồn khác hiện chữ "theo …". */
const NGUON_NGAN: Record<Nguon, string> = { rule: '', payment: 'theo HTTT', warehouse: 'theo loại kho', tax: 'theo loại thuế', purpose: 'theo mục đích' };
const tachTk = (s: string) => [...new Set(s.split(/[;,]/).map((x) => x.trim()).filter(Boolean))];
const TK_NGAM_DINH: NhapLoai = {
  id: 'tai-khoan-ngam-dinh', nhom: 'Danh mục', title: 'Tài khoản ngầm định', desc: 'Loại (nghiệp vụ – bút toán), TK Nợ, TK Có — đặt tài khoản ngầm định sửa được; không thêm / xoá loại', keyField: 'loai',
  listPath: '/cau-hinh/quy-tac-hach-toan', invalidate: ['posting-scheme'], modes: false,
  fields: [
    { key: 'loai', header: 'Loại', required: true, aliases: ['nghiep vu', 'loai chung tu'], example: 'Bán hàng – Doanh thu', note: 'Đúng tên ở cột Loại trên màn (tệp Xuất chế độ Gọn).' },
    { key: 'no', header: 'TK Nợ', aliases: ['tai khoan no', 'no'], example: '131', note: 'Nhiều tài khoản cách nhau dấu chấm phẩy, theo thứ tự như tệp Xuất (dòng có nhiều ô ngầm định); một tài khoản thì đặt cho mọi ô của bên đó. Chữ "theo HTTT / loại kho / loại thuế / mục đích" là tài khoản lấy từ màn khác — giữ nguyên, sửa ở màn đó. Trống = giữ nguyên.' },
    { key: 'co', header: 'TK Có', aliases: ['tai khoan co', 'co'], example: '5111', note: 'Như TK Nợ.' },
  ],
  run: async (rows, { dryRun }) => {
    const [sd, tk] = await Promise.all([api.get<SoDo>('/api/v1/posting/scheme'), taiKhoanChiTiet()]);
    const keys = new Map(sd.keys.map((k) => [k.key, k]));
    const dongMan = new Map<string, SLine[][]>();
    for (const b of sd.businesses) for (const g of b.groups) {
      const t = kd(`${b.name} – ${g.name.replace(/\s*\(.*\)$/, '')}`);
      dongMan.set(t, [...(dongMan.get(t) ?? []), g.lines]);
    }
    const datKhoa = new Map<string, { tk: string; row: number }>();
    const pre = rows.map((r) => {
      const row = Number(r._row);
      const loai = chu(r.loai);
      const errors: string[] = [];
      const doi: [string, string][] = [];
      const nhom = dongMan.get(kd(loai));
      if (!loai) errors.push('Thiếu cột Loại');
      else if (!nhom) errors.push(`Loại "${loai}" không có trên màn Tài khoản ngầm định`);
      else for (const lines of nhom) for (const [side, cot, ten] of [['debit', 'no', 'TK Nợ'], ['credit', 'co', 'TK Có']] as const) {
        if (!chu(r[cot])) continue;
        const ben = lines.filter((l) => l.side === side);
        const sua = [...new Set(ben.filter((l) => l.source === 'rule' && l.key).map((l) => l.key!))];
        const coDinh = new Set(ben.filter((l) => !(l.source === 'rule' && l.key)).map((l) => (l.key ? keys.get(l.key)?.accountCode ?? '' : NGUON_NGAN[l.source])).filter(Boolean));
        const hienTai = [...new Set(sua.map((k) => keys.get(k)?.accountCode ?? '').filter(Boolean))];
        const moi = tachTk(chu(r[cot])).filter((x) => !coDinh.has(x));
        if (!moi.length || (moi.length === hienTai.length && moi.every((x) => hienTai.includes(x)))) continue; // không đổi
        if (!sua.length) { errors.push(`${ten}: tài khoản dòng này lấy từ màn khác (hình thức thanh toán, loại kho, thuế…), không sửa ở đây`); continue; }
        // Ghép như tệp Xuất: các ô ngầm định theo thứ tự xuất hiện; một tài khoản thì đặt cho mọi ô của bên đó.
        if (moi.length !== sua.length && moi.length !== 1) { errors.push(`${ten}: dòng có ${sua.length} ô ngầm định mà tệp ghi ${moi.length} tài khoản (${moi.join('; ')}) — ghi ${sua.length} tài khoản theo thứ tự như tệp Xuất, hoặc sửa trên màn`); continue; }
        sua.forEach((kk, i) => {
          const k = keys.get(kk)!; const a = moi.length === 1 ? moi[0]! : moi[i]!;
          if (!tk.has(a)) errors.push(`${ten}: tài khoản ${a} không có hoặc là tài khoản tổng hợp`);
          else if (k.range.length && !k.range.some((p) => a.startsWith(p))) errors.push(`${ten}: tài khoản ${a} ngoài khoảng cho phép của ô "${k.label}" (${k.range.join('; ')})`);
          else doi.push([k.key, a]);
        });
      }
      return { row, loai, errors, doi, values: { ...r } as Record<string, string | undefined> };
    });
    // Một ô ngầm định dùng ở nhiều loại: các dòng phải ghi cùng tài khoản.
    for (const p of pre) for (const [k, a] of p.doi) { const o = datKhoa.get(k); if (!o) datKhoa.set(k, { tk: a, row: p.row }); else if (o.tk !== a) p.errors.push(`Ô ngầm định "${keys.get(k)?.label ?? k}" đã đặt ${o.tk} ở dòng ${o.row} — dòng này ghi ${a}`); }
    const out: NhapDong[] = [];
    const daGhi = new Set<string>();
    for (const p of pre) {
      if (p.errors.length || dryRun) { out.push({ row: p.row, key: p.loai, action: p.errors.length ? 'error' : 'update', errors: p.errors, values: p.values }); continue; }
      try {
        for (const [k, a] of p.doi) if (!daGhi.has(k)) { await api.put(`/api/v1/posting/scheme/accounts/${encodeURIComponent(k)}`, { accountCode: a }); daGhi.add(k); }
        out.push({ row: p.row, key: p.loai, action: 'update', errors: [], values: p.values });
      } catch (e) { out.push({ row: p.row, key: p.loai, action: 'error', errors: [loiCua(e)], values: p.values }); }
    }
    return ketQua(out);
  },
};

/* ------------------------------------------------------------------ ACC41A Tài khoản kết chuyển (cả bộ ghi một lần) */
interface BuocKC { seq: number; fromAccount: string; toAccount: string; mode: 'debit' | 'credit' | 'balance'; description: string; isActive: boolean; includeOpening: boolean }
const BEN_KC: Record<string, BuocKC['mode']> = { no: 'debit', debit: 'debit', co: 'credit', credit: 'credit', 'hai ben': 'balance', balance: 'balance' };
const BEN_TEN: Record<BuocKC['mode'], string> = { debit: 'Nợ', credit: 'Có', balance: 'Hai bên' };
const TK_KET_CHUYEN: NhapLoai = {
  id: 'tai-khoan-ket-chuyen', nhom: 'Danh mục', title: 'Tài khoản kết chuyển', desc: 'Thứ tự, kết chuyển từ, kết chuyển đến, bên kết chuyển, diễn giải, trạng thái — khoá dòng là cặp từ → đến; cả bộ ghi một lần (phiên bản mới)', keyField: 'fromAccount',
  listPath: '/cau-hinh/tai-khoan-ket-chuyen', invalidate: ['closing-rules', 'closing-rule-versions'],
  fields: [
    { key: 'fromAccount', header: 'Kết chuyển từ', required: true, aliases: ['tk di', 'tu tai khoan'], example: '511', note: 'Đầu số tài khoản nguồn (gồm mọi tài khoản con).' },
    { key: 'toAccount', header: 'Kết chuyển đến', required: true, aliases: ['tk den', 'den tai khoan'], example: '911', note: 'Tài khoản chi tiết.' },
    { key: 'seq', header: 'Thứ tự kết chuyển', required: 'moi', aliases: ['thu tu', 'stt'], example: '10', note: 'Số 0–9999, chạy từ nhỏ đến lớn.' },
    { key: 'mode', header: 'Bên kết chuyển', required: 'moi', aliases: ['ben'], example: 'Có', note: 'Nợ / Có / Hai bên.' },
    { key: 'description', header: 'Diễn giải', aliases: ['dien giai', 'mo ta'] },
    { key: 'includeOpening', header: 'Kết chuyển số dư cuối', aliases: ['so du cuoi'], note: 'x = cộng cả số dư đầu kỳ (bước 911 → 421). Cột ẩn. Cột có ô nào được điền thì ô trống = Không.' },
    { key: 'isActive', header: 'Trạng thái', aliases: ['hoat dong', 'ap dung'], example: 'Đang sử dụng', note: 'Đang sử dụng / Ngừng sử dụng (hoặc x / Không). Trống: mới = đang sử dụng, đã có = giữ nguyên.' },
  ],
  run: async (rows, { dryRun, mode }) => {
    const [kc, tkCt, tatCa] = await Promise.all([
      api.get<{ rules: BuocKC[] }>('/api/v1/closing/rules'), taiKhoanChiTiet(),
      api.get<{ code: string }[]>('/api/v1/accounts', { includeInactive: true }),
    ]);
    const maKC = (b: { fromAccount: string; toAccount: string }) => `${b.fromAccount}-${b.toAccount}`;
    const bo = new Map(kc.rules.map((b) => [maKC(b), { ...b }]));
    const cotSD = coCot(rows, 'includeOpening');
    const seen = new Map<string, number>();
    const pre = rows.map((r) => {
      const row = Number(r._row);
      const from = chu(r.fromAccount); const to = chu(r.toAccount);
      const ma = `${from}-${to}`;
      const before = bo.get(ma);
      const errors: string[] = [];
      if (!/^[0-9A-Za-z]{3,20}$/.test(from)) errors.push('Kết chuyển từ: đầu số 3–20 chữ / số');
      if (!/^[0-9A-Za-z]{3,20}$/.test(to)) errors.push('Kết chuyển đến: số tài khoản 3–20 chữ / số');
      if (seen.has(ma)) errors.push(`Trùng bước ${from} → ${to} với dòng ${seen.get(ma)}`); else seen.set(ma, row);
      if (mode === 'create' && before) errors.push(`Bước ${from} → ${to} đã có — chọn "Cập nhật" nếu muốn sửa`);
      if (mode === 'update' && !before) errors.push(`Bước ${from} → ${to} chưa có`);
      const s = chu(r.seq); const seq = s ? Number(s) : before?.seq;
      if (seq === undefined) errors.push('Bước mới phải có thứ tự'); else if (!Number.isInteger(seq) || seq < 0 || seq > 9999) errors.push(`Thứ tự "${s}" phải là số nguyên 0–9999`);
      const b = kd(chu(r.mode)); const md = b ? BEN_KC[b] : before?.mode;
      if (b && !md) errors.push(`Bên kết chuyển "${r.mode}" ghi Nợ / Có / Hai bên`); else if (!md) errors.push('Bước mới phải có bên kết chuyển');
      const t = kd(chu(r.isActive));
      const act = !t ? before?.isActive ?? true : /^(dang su dung|co|x|1|true|ap dung)$/.test(t) ? true : /^(ngung su dung|khong|0|false)$/.test(t) ? false : null;
      if (act === null) errors.push(`Trạng thái "${r.isActive}" ghi Đang sử dụng / Ngừng sử dụng`);
      const so = tich(r.includeOpening, cotSD); if (so === null) errors.push(loiTich('Kết chuyển số dư cuối', r.includeOpening));
      const desc = chu(r.description) || before?.description || '';
      if (desc.length > 255) errors.push('Diễn giải tối đa 255 ký tự');
      const moi: BuocKC | null = errors.length ? null : { seq: seq!, fromAccount: from, toAccount: to, mode: md!, description: desc, isActive: act as boolean, includeOpening: so ?? before?.includeOpening ?? false };
      return { row, ma, before, errors, moi, values: { ...r } as Record<string, string | undefined> };
    });
    for (const p of pre) if (p.moi) bo.set(p.ma, p.moi);
    // Kiểm cả bộ như máy chủ (mọi bước, kể cả bước ngừng — lỗi L04 chưa sửa): đầu số đi phải có tài khoản, tài khoản đến phải là TK chi tiết.
    const loiBo: string[] = [];
    for (const b of bo.values()) {
      if (!tatCa.some((a) => a.code.startsWith(b.fromAccount))) loiBo.push(`${b.fromAccount} → ${b.toAccount}: không có tài khoản nào bắt đầu bằng ${b.fromAccount}`);
      if (!tkCt.has(b.toAccount)) loiBo.push(`${b.fromAccount} → ${b.toAccount}: tài khoản đến ${b.toAccount} không có hoặc là tài khoản tổng hợp`);
    }
    const ok = pre.filter((p) => !p.errors.length);
    if (loiBo.length) for (const p of ok) p.errors.push(`Bộ kết chuyển còn bước lỗi nên không lưu được (L04 — khai đủ tài khoản ở Hệ thống tài khoản trước): ${loiBo.slice(0, 4).join('; ')}${loiBo.length > 4 ? `; … (${loiBo.length} lỗi)` : ''}`);
    const view = (b?: BuocKC) => (b ? { seq: String(b.seq), mode: BEN_TEN[b.mode], description: b.description, isActive: b.isActive ? 'Đang sử dụng' : 'Ngừng sử dụng', includeOpening: b.includeOpening ? 'x' : '' } : undefined);
    if (!dryRun && ok.length && !loiBo.length) {
      try { await api.put('/api/v1/closing/rules', { rules: [...bo.values()].sort((a, b) => a.seq - b.seq), note: 'Nhập Excel' }); }
      catch (e) { for (const p of ok) p.errors.push(loiCua(e)); }
    }
    return ketQua(pre.map((p) => ({ row: p.row, key: p.ma, action: p.errors.length ? 'error' : p.before ? 'update' : 'create', errors: p.errors, values: p.values, before: view(p.before) })));
  },
};

// [2026-11-18 02:00 PM kiennt] NT-DM-007 — DM16 Cơ cấu tổ chức: nhập theo đúng sheet của nút Xuất (đóng góp)
// [2026-11-20 Nguyễn Văn Thủy] cơ cấu một bảng (0173): 3 loại Đơn vị · Phân kho · Bộ phận theo /api/v1/co-cau (đóng góp)
/* ------------------------------------------------------------------ DM16 Cơ cấu tổ chức (3 sheet: Đơn vị · Phân kho · Bộ phận) */
interface DonViNhap { code: string; name: string; parentCode: string | null; levelLabel: string; taxCode: string; companyName: string; address: string; phone: string; note: string; isActive: boolean; path: string }
interface BoPhanNhap { code: string; name: string; branchCode: string | null; parentCode?: string | null; note: string; isActive: boolean }
interface PhongBan { code: string; name: string; parentCode: string | null; note: string; isActive: boolean; extra?: Record<string, unknown> }
interface CuaHang { code: string; name: string; orgUnitCode: string | null; departmentCode: string | null; taxCode: string; companyName: string; address: string | null; phone: string; note: string; isActive: boolean }
interface KhoDM16 { code: string; branchCode: string; name: string; address: string; note: string; isActive: boolean; isDefault: boolean; typeCode: string | null }
const MST_DUNG = /^[0-9]{10}(-[0-9]{3})?$/;
const coCauAll = () => api.get<{ units: DonViNhap[]; warehouses: { code: string }[]; departments: BoPhanNhap[] }>('/api/v1/co-cau');
const cayCoCau = async () => (await api.get<{ nodes: { code: string }[] }>('/api/v1/org-units/tree')).nodes;
const THU_TU_DM16 = ' — DM16 nhập theo thứ tự Đơn vị → Phân kho → Bộ phận.';
/** Mã đã dùng ở loại khác (đơn vị, phân kho, bộ phận không trùng mã nhau). */
const maLoaiKhac = async (bo: 'dv' | 'kho' | 'bp') => {
  const c = await coCauAll();
  const m = new Map<string, string>();
  if (bo !== 'dv') for (const u of c.units) m.set(u.code.toLowerCase(), `đơn vị ${u.name}`);
  if (bo !== 'kho') for (const w of c.warehouses) m.set(w.code.toLowerCase(), 'phân kho');
  if (bo !== 'bp') for (const d of c.departments) m.set(d.code.toLowerCase(), `bộ phận ${d.name}`);
  return { m, donVi: new Set(c.units.map((u) => u.code.toLowerCase())) };
};

const CO_CAU = danhMuc<DonViNhap>({
  id: 'co-cau', title: 'Cơ cấu tổ chức — Đơn vị', desc: 'Đơn vị (mọi cấp: công ty, miền, chi nhánh, tỉnh, cửa hàng…): mã, tên, thuộc (mã), tên gọi cấp, MST, tên in chứng từ, địa chỉ, điện thoại' + THU_TU_DM16,
  listPath: '/danh-muc/so-do-to-chuc', invalidate: ['co-cau', 'org-tree', 'org-units', 'purchase-units', 'branches'],
  sheet: 'Đơn vị', tenMa: 'Mã đơn vị',
  fields: [
    { key: 'code', header: 'Mã', required: true, aliases: ['ma don vi', 'ma co cau', 'ma chi nhanh', 'ma cua hang'], example: 'PT', note: 'Đã có → cập nhật; chưa có → thêm mới. Không trùng mã phân kho, bộ phận.' },
    { key: 'name', header: 'Tên', required: 'moi', aliases: ['ten don vi', 'ten co cau', 'ten chi nhanh'], example: 'Chi nhánh Phú Thọ' },
    { key: 'parentCode', header: 'Thuộc (mã)', aliases: ['thuoc', 'ma cap tren', 'thuoc co cau', 'thuoc co cau (ma)', 'don vi cha'], example: 'BAC', note: 'Mã đơn vị cha đã có hoặc có trong tệp (cha ghi trước con). Trống: mới = cấp cao nhất; đã có = giữ nguyên.' },
    { key: 'levelLabel', header: 'Tên gọi cấp', aliases: ['loai', 'ten goi', 'cap'], example: 'Chi nhánh', note: 'Chỉ là tên gọi: Công ty, Miền, Chi nhánh, Tỉnh, Cửa hàng…' },
    { key: 'taxCode', header: 'MST', aliases: ['ma so thue', 'mst tren chung tu'], note: '10 số hoặc 10 số-3 số. Trống = theo cấp gần nhất có khai.' },
    { key: 'companyName', header: 'Tên in chứng từ', aliases: ['ten cong ty in', 'ten cong ty'] },
    { key: 'address', header: 'Địa chỉ', aliases: ['dia chi'] },
    { key: 'phone', header: 'Điện thoại', aliases: ['so dien thoai'] },
    { key: 'note', header: 'Ghi chú', aliases: ['mo ta', 'dien giai'] },
    TT_TRUONG('Đang hoạt động'),
  ],
  tai: async () => (await coCauAll()).units, maCua: (u) => u.code,
  chuan: async (rows, have) => {
    const k = await maLoaiKhac('dv');
    const cha = new Map<string, string>([...have.values()].map((u) => [u.code.toLowerCase(), (u.parentCode ?? '').toLowerCase()] as [string, string]));
    for (const r of rows) if (chu(r.code) && chu(r.parentCode)) cha.set(chu(r.code).toLowerCase(), chu(r.parentCode).toLowerCase());
    return { cha, khac: k.m, trongTep: new Set(rows.map((r) => chu(r.code).toLowerCase()).filter(Boolean)), cotTT: coCot(rows, 'isActive') };
  },
  xemTruoc: (u) => ({ name: u.name, parentCode: u.parentCode ?? '', levelLabel: u.levelLabel, taxCode: u.taxCode, companyName: u.companyName, address: u.address, phone: u.phone, note: u.note, isActive: u.isActive ? 'x' : '' }),
  kiem: (r, ma, before, { have, them }) => {
    const { cha, khac, trongTep, cotTT } = them as { cha: Map<string, string>; khac: Map<string, string>; trongTep: Set<string>; cotTT: boolean };
    const errors: string[] = [];
    if (!before && khac.has(ma.toLowerCase())) errors.push(`Mã ${ma} đã dùng cho ${khac.get(ma.toLowerCase())}`);
    const name = chu(r.name) || before?.name || '';
    if (!name) errors.push('Đơn vị mới phải có tên');
    const p = chu(r.parentCode) || before?.parentCode || '';
    if (p) {
      if (p.toLowerCase() === ma.toLowerCase()) errors.push('Đơn vị không thuộc chính nó');
      else if (!have.has(p.toLowerCase()) && !trongTep.has(p.toLowerCase())) errors.push(`Đơn vị cha ${p} chưa có`);
      else { let x = p.toLowerCase(); const qua = new Set<string>(); while (x && !qua.has(x)) { if (x === ma.toLowerCase()) { errors.push(`${p} đang là cấp dưới của ${ma} — vòng cha con`); break; } qua.add(x); x = cha.get(x) ?? ''; } }
    }
    const taxCode = chu(r.taxCode) || before?.taxCode || '';
    if (chu(r.taxCode) && !MST_DUNG.test(taxCode) && taxCode !== (before?.taxCode ?? '').trim()) errors.push('MST gồm 10 số hoặc 10 số-3 số');
    const tt = tich(r.isActive, cotTT); if (tt === null) errors.push(loiTich('Đang hoạt động', r.isActive));
    if (errors.length) return { errors };
    const body = { name, levelLabel: chu(r.levelLabel) || before?.levelLabel || '', taxCode, companyName: chu(r.companyName) || before?.companyName || '', address: chu(r.address) || before?.address || '', phone: chu(r.phone) || before?.phone || '', note: chu(r.note) || before?.note || '' };
    return {
      errors, ghi: async () => {
        if (before) return api.patch(`/api/v1/co-cau/units/${encodeURIComponent(before.code)}`, { ...body, isActive: tt ?? before.isActive, ...((before.parentCode ?? '') !== p ? { parentCode: p || null } : {}) });
        await api.post('/api/v1/co-cau/units', { ...body, code: ma, parentCode: p || null });
        if (tt === false) await api.patch(`/api/v1/co-cau/units/${encodeURIComponent(ma)}`, { isActive: false });
      },
    };
  },
  thuTu: (ds, have) => {
    const cha = new Map<string, string>([...have.values()].map((u) => [u.code.toLowerCase(), (u.parentCode ?? '').toLowerCase()]));
    for (const x of ds) if (chu(x.r.parentCode)) cha.set(x.ma.toLowerCase(), chu(x.r.parentCode).toLowerCase());
    const sau = (m: string) => { let n = 0; let x = cha.get(m.toLowerCase()) ?? ''; const qua = new Set<string>(); while (x && !qua.has(x) && n < 50) { qua.add(x); n++; x = cha.get(x) ?? ''; } return n; };
    return [...ds].sort((a, b) => sau(a.ma) - sau(b.ma));
  },
});

const coCauCo = async () => new Set((await cayCoCau()).map((n) => n.code.toLowerCase()));

// [2026-12-29 08:33 PM Nguyễn Văn Thủy] MAU-CHUYEN-DOI — nhận tên cột của danh mục bộ phận xuất từ hệ thống cũ (Mã PB, Tên PB, Bộ phận trực thuộc) (đóng góp)
const PHONG_BAN = danhMuc<BoPhanNhap>({
  id: 'phong-ban', title: 'Cơ cấu tổ chức — Bộ phận', desc: 'Bộ phận của đơn vị: mã, tên, thuộc (mã đơn vị), bộ phận cha (cùng đơn vị), đang hoạt động' + THU_TU_DM16,
  listPath: '/danh-muc/so-do-to-chuc', invalidate: ['co-cau', 'dimensions'],
  sheet: 'Bộ phận', tenMa: 'Mã bộ phận',
  fields: [
    { key: 'code', header: 'Mã bộ phận', required: true, aliases: ['ma', 'ma phong ban', 'ma bo phan', 'ma pb'], example: 'KT-PT', note: 'Đã có → cập nhật; chưa có → thêm mới. Không trùng mã đơn vị, phân kho.' },
    { key: 'name', header: 'Tên bộ phận', required: 'moi', aliases: ['ten', 'ten phong ban', 'ten pb'], example: 'Kế toán' },
    { key: 'branchCode', header: 'Thuộc (mã)', required: 'moi', aliases: ['thuoc', 'thuoc co cau (ma)', 'thuoc co cau', 'don vi'], example: 'PT', note: 'Mã đơn vị đã có (nhập sheet Đơn vị trước).' },
    { key: 'parentCode', header: 'Bộ phận cha (mã)', aliases: ['bo phan cha', 'ma bo phan cha', 'thuoc bo phan', 'bo phan truc thuoc'], note: 'Không bắt buộc. Mã bộ phận cha CÙNG đơn vị (đã có hoặc nằm dòng trên trong tệp). Để trống = cấp cao nhất của đơn vị.' },
    { key: 'note', header: 'Ghi chú', aliases: ['mo ta'] },
    TT_TRUONG('Đang hoạt động'),
  ],
  tai: async () => (await coCauAll()).departments, maCua: (d) => d.code,
  chiNhanh: (r, d) => chu(r.branchCode) || d?.branchCode || '',
  chuan: async (rows) => {
    const k = await maLoaiKhac('bp');
    // Đơn vị của từng bộ phận: trong tệp ưu tiên, không có thì theo dữ liệu đang có.
    const bpDv = new Map((await coCauAll()).departments.map((d) => [d.code.toLowerCase(), (d.branchCode ?? '').toLowerCase()]));
    for (const r of rows) { const m = chu(r.code); const dv = chu(r.branchCode); if (m && dv) bpDv.set(m.toLowerCase(), dv.toLowerCase()); }
    return { khac: k.m, donVi: k.donVi, bpDv, cotCha: coCot(rows, 'parentCode'), cotTT: coCot(rows, 'isActive') };
  },
  xemTruoc: (d) => ({ name: d.name, branchCode: d.branchCode ?? '', parentCode: d.parentCode ?? '', note: d.note, isActive: d.isActive ? 'x' : '' }),
  kiem: (r, ma, before, { them }) => {
    const { khac, donVi, bpDv, cotCha, cotTT } = them as { khac: Map<string, string>; donVi: Set<string>; bpDv: Map<string, string>; cotCha: boolean; cotTT: boolean };
    const errors: string[] = [];
    if (!before && khac.has(ma.toLowerCase())) errors.push(`Mã ${ma} đã dùng cho ${khac.get(ma.toLowerCase())}`);
    const name = chu(r.name) || before?.name || '';
    if (!name) errors.push('Bộ phận mới phải có tên');
    const dv = chu(r.branchCode) || before?.branchCode || '';
    if (!dv) errors.push('Thiếu Thuộc (mã đơn vị)'); else if (!donVi.has(dv.toLowerCase())) errors.push(`Đơn vị ${dv} chưa có — nhập sheet Đơn vị trước`);
    // Bộ phận cha: cột có trong tệp thì theo tệp (ô trống = bỏ cha), không có cột thì giữ nguyên.
    const cha = cotCha ? chu(r.parentCode) : undefined;
    if (cha) {
      if (cha.toLowerCase() === ma.toLowerCase()) errors.push('Bộ phận không thể là cha của chính nó');
      else if (!bpDv.has(cha.toLowerCase())) errors.push(`Bộ phận cha ${cha} chưa có`);
      else if (bpDv.get(cha.toLowerCase()) !== dv.toLowerCase()) errors.push(`Bộ phận cha ${cha} phải cùng đơn vị ${dv}`);
    }
    const tt = tich(r.isActive, cotTT); if (tt === null) errors.push(loiTich('Đang hoạt động', r.isActive));
    if (errors.length) return { errors };
    return { errors, ghi: () => api.put(`/api/v1/co-cau/departments/${encodeURIComponent(ma)}`, { name, branchCode: dv, ...(cha === undefined ? {} : { parentCode: cha }), note: chu(r.note) || before?.note || '', isActive: tt ?? before?.isActive ?? true }) };
  },
});
void (null as unknown as PhongBan);

const CUA_HANG = danhMuc<CuaHang>({
  id: 'cua-hang', title: 'Cơ cấu tổ chức — Cửa hàng', desc: 'Cửa hàng / chi nhánh: mã, tên, thuộc cơ cấu, MST, phòng ban, tên công ty in, địa chỉ, điện thoại, ghi chú, theo dõi' + THU_TU_DM16, listPath: '/danh-muc/so-do-to-chuc', invalidate: ['branches', 'org-tree', 'dimensions'],
  sheet: 'Cửa hàng', tenMa: 'Mã cửa hàng',
  fields: [
    { key: 'code', header: 'Mã', required: true, aliases: ['ma cua hang', 'ma chi nhanh'], example: 'OC01', note: 'Đã có → cập nhật; chưa có → thêm mới.' },
    { key: 'name', header: 'Tên', required: 'moi', aliases: ['ten cua hang', 'ten chi nhanh'], example: 'Ớt Chuông Láng' },
    { key: 'orgUnitCode', header: 'Thuộc cơ cấu (mã)', aliases: ['thuoc co cau', 'co cau'], note: 'Mã cơ cấu đã có (nhập sheet Cơ cấu trước).' },
    { key: 'taxCode', header: 'MST', aliases: ['ma so thue'] },
    { key: 'departmentCode', header: 'Phòng ban', aliases: ['ma phong ban', 'bo phan'], note: 'Mã phòng ban. Chưa có thì tự tạo phòng ban đó (tên "Phòng ban " + tên cửa hàng, cùng cơ cấu).' },
    { key: 'companyName', header: 'Tên công ty in', aliases: ['ten cong ty'] },
    { key: 'address', header: 'Địa chỉ', aliases: ['dia chi'] },
    { key: 'phone', header: 'Điện thoại', aliases: ['so dien thoai'] },
    { key: 'note', header: 'Ghi chú', aliases: ['mo ta'] },
    TT_TRUONG('Theo dõi'),
  ],
  tai: () => api.get<CuaHang[]>('/api/v1/branches'), maCua: (b) => b.code,
  chuan: async (rows) => {
    const [cc, pb] = await Promise.all([coCauCo(), api.get<{ code: string }[]>('/api/v1/dimensions/department')]);
    return { cc, pb: new Set(pb.map((d) => d.code.toLowerCase())), taoPB: new Set<string>(), cotTT: coCot(rows, 'isActive') };
  },
  xemTruoc: (b) => ({ name: b.name, orgUnitCode: b.orgUnitCode ?? '', taxCode: b.taxCode, departmentCode: b.departmentCode ?? '', companyName: b.companyName, address: b.address ?? '', phone: b.phone, note: b.note, isActive: b.isActive ? 'x' : '' }),
  kiem: (r, ma, before, { them }) => {
    const { cc, pb, taoPB, cotTT } = them as { cc: Set<string>; pb: Set<string>; taoPB: Set<string>; cotTT: boolean };
    const errors: string[] = [];
    const name = chu(r.name) || before?.name || '';
    if (!name) errors.push('Cửa hàng mới phải có tên');
    const o = chu(r.orgUnitCode) || before?.orgUnitCode || '';
    if (chu(r.orgUnitCode) && !cc.has(o.toLowerCase())) errors.push(`Cơ cấu ${o} chưa có — nhập sheet Cơ cấu trước`);
    const dep = chu(r.departmentCode) || before?.departmentCode || '';
    const tt = tich(r.isActive, cotTT); if (tt === null) errors.push(loiTich('Theo dõi', r.isActive));
    if (errors.length) return { errors };
    const v = { name, note: chu(r.note) || before?.note || '', taxCode: chu(r.taxCode) || before?.taxCode || '', address: chu(r.address) || before?.address || '', phone: chu(r.phone) || before?.phone || '', companyName: chu(r.companyName) || before?.companyName || '' };
    return {
      errors, ghi: async () => {
        // Phòng ban riêng của cửa hàng chưa có (tệp xuất từ máy cũ không kèm): tạo trước rồi gắn (người dùng chốt NT-DM-007).
        if (dep && !pb.has(dep.toLowerCase()) && !taoPB.has(dep.toLowerCase())) {
          await api.put(`/api/v1/dimensions/department/${encodeURIComponent(dep)}`, { name: `Phòng ban ${name}`, note: '', isActive: true, extra: { orgUnitCode: o } });
          taoPB.add(dep.toLowerCase());
        }
        if (before) return api.patch(`/api/v1/branches/${encodeURIComponent(before.code)}`, { ...v, isActive: tt ?? before.isActive, departmentCode: dep || null, ...(o !== (before.orgUnitCode ?? '') ? { orgUnitCode: o || null, validFrom: null } : {}) });
        await api.post('/api/v1/branches', { ...v, code: ma });
        const them2 = { ...(o ? { orgUnitCode: o } : {}), ...(dep ? { departmentCode: dep } : {}), ...(tt === false ? { isActive: false } : {}) };
        if (Object.keys(them2).length) await api.patch(`/api/v1/branches/${encodeURIComponent(ma)}`, them2);
      },
    };
  },
});

const KHO_CO_CAU = danhMuc<KhoDM16>({
  id: 'kho-co-cau', title: 'Cơ cấu tổ chức — Phân kho', desc: 'Phân kho của đơn vị: mã, tên, thuộc (mã đơn vị), loại kho, mặc định, đang hoạt động' + THU_TU_DM16,
  listPath: '/danh-muc/so-do-to-chuc', invalidate: ['co-cau', 'warehouses', 'warehouse-types', 'org-tree'],
  sheet: 'Phân kho', tenMa: 'Mã phân kho', maSai: (m) => (m.length > 12 ? 'Mã phân kho tối đa 12 ký tự' : ''),
  fields: [
    { key: 'code', header: 'Mã phân kho', required: true, aliases: ['ma kho', 'ma'], example: 'PT-HH', note: 'Tối đa 12 ký tự. Đã có → cập nhật; chưa có → thêm mới. Không trùng mã đơn vị, bộ phận.' },
    { key: 'name', header: 'Tên phân kho', required: 'moi', aliases: ['ten kho', 'ten'], example: 'Kho hàng Phú Thọ' },
    { key: 'branchCode', header: 'Thuộc (mã)', required: 'moi', aliases: ['cua hang (ma)', 'cua hang', 'ma cua hang', 'chi nhanh', 'ma chi nhanh', 'thuoc', 'don vi'], example: 'PT', note: 'Mã đơn vị đã có (nhập sheet Đơn vị trước).' },
    { key: 'typeCode', header: 'Loại kho', aliases: ['ma loai kho'], example: 'KHH', note: 'Mã loại kho đã có (DM18). Trống: mới = KHH.' },
    { key: 'isDefault', header: 'Mặc định', aliases: ['kho mac dinh', 'mac dinh'], note: 'x = phân kho mặc định của đơn vị.' },
    { key: 'address', header: 'Địa chỉ', aliases: ['dia chi'] },
    { key: 'note', header: 'Ghi chú', aliases: ['mo ta'] },
    TT_TRUONG('Đang hoạt động'),
  ],
  tai: () => api.get<KhoDM16[]>('/api/v1/warehouses'), maCua: (w) => w.code,
  chiNhanh: (r, w) => chu(r.branchCode) || w?.branchCode || '',
  chuan: async (rows) => {
    const [k, lk] = await Promise.all([maLoaiKhac('kho'), api.get<{ types: { code: string }[] }>('/api/v1/warehouse-types')]);
    return { khac: k.m, donVi: k.donVi, lk: new Set(lk.types.map((t) => t.code.toUpperCase())), cotTT: coCot(rows, 'isActive'), cotMD: coCot(rows, 'isDefault') };
  },
  xemTruoc: (w) => ({ name: w.name, branchCode: w.branchCode, typeCode: w.typeCode ?? '', isDefault: w.isDefault ? 'x' : '', address: w.address, note: w.note, isActive: w.isActive ? 'x' : '' }),
  kiem: (r, ma, before, { them }) => {
    const { khac, donVi, lk, cotTT, cotMD } = them as { khac: Map<string, string>; donVi: Set<string>; lk: Set<string>; cotTT: boolean; cotMD: boolean };
    const errors: string[] = [];
    if (!before && khac.has(ma.toLowerCase())) errors.push(`Mã ${ma} đã dùng cho ${khac.get(ma.toLowerCase())}`);
    const name = chu(r.name) || before?.name || '';
    if (!name) errors.push('Phân kho mới phải có tên');
    const br = chu(r.branchCode) || before?.branchCode || '';
    if (!br) errors.push('Thiếu Thuộc (mã đơn vị)'); else if (chu(r.branchCode) && !donVi.has(br.toLowerCase())) errors.push(`Đơn vị ${br} chưa có — nhập sheet Đơn vị trước`);
    const type = (chu(r.typeCode) || before?.typeCode || 'KHH').toUpperCase();
    if (!lk.has(type)) errors.push(`Loại kho ${type} chưa có (DM18)`);
    const md = tich(r.isDefault, cotMD); if (md === null) errors.push(loiTich('Mặc định', r.isDefault));
    const tt = tich(r.isActive, cotTT); if (tt === null) errors.push(loiTich('Đang hoạt động', r.isActive));
    if (errors.length) return { errors };
    const body = { branchCode: br, name, note: chu(r.note) || before?.note || '', address: chu(r.address) || before?.address || '', isActive: tt ?? before?.isActive ?? true, isDefault: md ?? before?.isDefault ?? false, typeCode: type };
    return { errors, ghi: () => (before ? api.patch(`/api/v1/warehouses/${encodeURIComponent(before.code)}`, body) : api.post('/api/v1/warehouses', { ...body, code: ma })) };
  },
});

// [2026-11-18 03:30 PM kiennt] NT-DM-008 — DM14 nhập giá bán ở lưới giá bằng trình nhập chung (trước: hộp xem trước tự viết) (đóng góp)
/* ------------------------------------------------------------------ DM14 giá bán theo một bảng giá (lưới giá) */
interface DongGia { sku: string; name: string; unit: string; price: number | null; groupCode?: string | null; ratio?: number; isActive?: boolean; isDefault?: boolean; companyPrice?: number | null }
/** Ô đơn giá: "580000", "580.000", "580,000", "1.250.000" (nhóm 3 số = phân cách hàng nghìn, NT-DM-003); trống = undefined (giữ nguyên); sai = null. */
function docDonGia(v: string | undefined): number | null | undefined {
  const s = (v ?? '').replace(/\s/g, '').replace(/đ$/i, '');
  if (!s) return undefined;
  const n = /^\d{1,3}([.,]\d{3})+$/.test(s) ? Number(s.replace(/[.,]/g, '')) : Number(s.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}
const tienVN = (n: number | null | undefined) => (n === null || n === undefined ? '' : num(n));
/** Loại nhập giá cho MỘT bảng giá — mở từ nút Nhập Excel của lưới giá (không có ở trang Nhập Excel chung vì cần chọn bảng giá). */
// [2026-12-14 07:30 PM Võ Hoàng] NGHIEM-THU — NT-DM-025 (luồng khai giá DM14 14/12): nhập đơn giá NGUYÊN TỬ theo tệp — còn một dòng lỗi (mã chưa có ở DM10,
// ĐVT chưa khai, trùng, giá sai) thì khoá nút ghi và ghi 0 dòng; tệp hợp lệ thì gửi trọn các ô đổi trong MỘT lệnh (máy chủ ghi một giao dịch), kèm giá lúc
// kiểm tra (expected — ô bị sửa đồng thời thì máy chủ báo lệch, không ghi) và khoá chống gửi lặp của lần kiểm tra; trình nhập ghi rõ bảng đích (đóng góp)
// [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 — dongSeGhi: các ô đổi giá của lần kiểm tra gần nhất (mã, ĐVT, giá mới) để màn DM14 cảnh báo giá thấp hơn giá nhập trước khi ghi (đóng góp)
export function nhapGiaBan(code: string, ten: string): NhapLoaiChan & { dongSeGhi: () => { sku: string; unit: string; price: number | null }[] } {
  let khoa = newIdempotencyKey();
  let seGhi: { sku: string; unit: string; price: number | null }[] = [];
  return {
    dongSeGhi: () => seGhi,
    id: `gia-ban-${code}`, nhom: 'Danh mục', title: `Đơn giá — ${ten}`, desc: 'Mã hàng, ĐVT, đơn giá của bảng giá này — tệp Xuất Excel của lưới giá dùng thẳng', keyField: 'sku',
    listPath: '/danh-muc/bang-gia', invalidate: ['price-rows', 'price-lists', 'catalog-product'], modes: false,
    chanKhiLoi: true, nutGhi: 'Ghi giá từ Excel', dich: `Bảng đích: ${ten} (${code}) — chỉ cập nhật đơn giá của bảng giá này`,
    ghiChuNhap: 'Ô đơn giá trống: giữ giá cũ. Còn dòng lỗi thì không ghi dòng nào — sửa tệp rồi kiểm tra lại cả tệp.',
    tongHopLoi: (rows) => {
      const chuaCoMa = new Set<string>(); const chuaCoDvt = new Set<string>();
      for (const r of rows) for (const e of r.errors) {
        if (e.startsWith('Chưa có mã hàng ')) chuaCoMa.add(r.values.sku ?? '');
        else if (e.startsWith('ĐVT ') && e.includes(' chưa khai cho mã ')) chuaCoDvt.add(`${r.values.sku ?? ''} / ${r.values.unit ?? ''}`);
      }
      return [{ nhan: 'Mã chưa có trong DM10 — khai ở DM10 rồi tải lại tệp', ma: [...chuaCoMa] }, { nhan: 'Mã đã có nhưng chưa khai ĐVT — bổ sung ĐVT ở DM10', ma: [...chuaCoDvt] }];
    },
    fields: [
      { key: 'sku', header: 'Mã hàng', required: true, aliases: ['ma', 'ma vthh', 'ma san pham', 'sku'], example: '110011001', note: 'Mã hàng + ĐVT phải có trong lưới giá (mặt hàng đã khai ĐVT đó).' },
      { key: 'name', header: 'Tên hàng', aliases: ['ten', 'ten vthh'], note: 'Chỉ để đối chiếu, không ghi.' },
      { key: 'unit', header: 'ĐVT', required: true, aliases: ['don vi tinh', 'don vi'], example: 'Lon' },
      { key: 'price', header: 'Đơn giá', aliases: ['gia', 'gia ban', 'don gia ban'], example: '25000', note: 'Giá đã gồm thuế. "580000", "580.000", "580,000" đều được. Ô trống: giữ nguyên giá đang có.' },
      // [2026-11-25 Nguyễn Văn Thủy] #40 tab Test: tệp mẫu / xem trước hiện đủ thông tin mã hàng theo danh mục Mặt hàng — chỉ để đối chiếu, không ghi (đóng góp)
      { key: 'group', header: 'Nhóm hàng', aliases: ['nhom', 'ma nhom hang'], note: 'Theo danh mục Mặt hàng — chỉ để đối chiếu, không ghi.' },
      { key: 'ratio', header: 'Tỉ lệ quy đổi', aliases: ['ti le', 'ty le', 'ty le quy doi'], note: 'Số ĐVT nhỏ nhất trong một ĐVT này — chỉ để đối chiếu.' },
      { key: 'defaultUnit', header: 'ĐVT chính', aliases: ['dvt chinh'], note: '"x" = ĐVT chính của mặt hàng — chỉ để đối chiếu.' },
      { key: 'companyPrice', header: 'Giá bảng giá công ty', aliases: ['gia cong ty'], note: 'Giá đang có ở bảng giá công ty để so — chỉ để đối chiếu, không ghi.' },
      { key: 'status', header: 'Trạng thái', aliases: ['trang thai'], note: 'Đang dùng / Ngừng — chỉ để đối chiếu.' },
    ],
    // [2026-11-20 kiennt] NT-DM-017 — tệp mẫu liệt kê sẵn mọi mặt hàng / ĐVT của bảng giá (giá đang có điền sẵn, chưa có để trống) để điền luôn (đóng góp)
    // Tệp mẫu: mặt hàng đang dùng (bỏ mã ngừng hoạt động) × ĐVT, đủ thông tin theo danh mục Mặt hàng.
    mau: async () => (await api.get<{ rows: DongGia[] }>(`/api/v1/catalog/price-lists/${encodeURIComponent(code)}/rows`)).rows
      .filter((r) => r.isActive !== false)
      .map((r) => [r.sku, r.name, r.unit, r.price === null || r.price === undefined ? '' : String(r.price), r.groupCode ?? '', r.ratio === undefined ? '' : String(r.ratio), r.isDefault ? 'x' : '', r.companyPrice === null || r.companyPrice === undefined ? '' : String(r.companyPrice), r.isActive === false ? 'Ngừng' : 'Đang dùng']),
    run: async (rows, { dryRun }) => {
      const ds = (await api.get<{ rows: DongGia[] }>(`/api/v1/catalog/price-lists/${encodeURIComponent(code)}/rows`)).rows;
      const have = new Map(ds.map((r) => [`${r.sku}|${r.unit}`.toLowerCase(), r]));
      const coMa = new Set(ds.map((r) => r.sku.toLowerCase()));
      const seen = new Map<string, number>();
      const pre = rows.map((r) => {
        const row = Number(r._row);
        const sku = chu(r.sku); const unit = chu(r.unit); const k = `${sku}|${unit}`.toLowerCase();
        const before = have.get(k);
        const errors: string[] = [];
        if (!sku) errors.push('Thiếu mã hàng'); if (!unit) errors.push('Thiếu ĐVT');
        if (sku && unit && !before) errors.push(coMa.has(sku.toLowerCase()) ? `ĐVT ${unit} chưa khai cho mã ${sku} — mở mặt hàng ở DM10 bổ sung ĐVT rồi kiểm tra lại` : `Chưa có mã hàng ${sku} trong DM10 — khai mã ở DM10 rồi tải lại tệp`);
        if (sku && unit && seen.has(k)) errors.push(`Trùng ${sku} / ${unit} với dòng ${seen.get(k)} trong tệp`); else if (sku && unit) seen.set(k, row);
        const gia = docDonGia(r.price);
        if (gia === null) errors.push(`Đơn giá "${r.price}" không hợp lệ (số ≥ 0)`);
        const doi = !errors.length && gia !== undefined && gia !== before!.price;
        return { row, k: `${sku} / ${unit}`, before, errors, gia, doi, values: { ...r, sku: before?.sku ?? sku, unit: before?.unit ?? unit, name: before?.name ?? r.name,
          group: before?.groupCode ?? r.group, ratio: before?.ratio !== undefined ? String(before.ratio) : r.ratio, defaultUnit: before ? (before.isDefault ? 'x' : '') : r.defaultUnit,
          companyPrice: before ? tienVN(before.companyPrice) : r.companyPrice, status: before ? (before.isActive === false ? 'Ngừng' : 'Đang dùng') : r.status } as Record<string, string | undefined> };
      });
      const ghi = pre.filter((p) => p.doi);
      const loiGhi = new Map<number, string>();
      if (dryRun) { khoa = newIdempotencyKey(); seGhi = pre.filter((p) => p.doi && !p.errors.length).map((p) => ({ sku: p.before!.sku, unit: p.before!.unit, price: p.gia ?? null })); }
      else {
        const soLoi = pre.filter((p) => p.errors.length).length;
        if (soLoi) throw new Error(`Không thể nhập tệp: còn ${soLoi} dòng lỗi — đã ghi 0 dòng.`);
        if (!ghi.length) throw new Error('Không có giá thay đổi.');
        try {
          await api.put(`/api/v1/catalog/price-lists/${encodeURIComponent(code)}/prices`, { source: 'excel',
            rows: ghi.map((p) => ({ sku: p.before!.sku, unit: p.before!.unit, price: p.gia, expected: p.before!.price ?? null })) }, { idempotencyKey: khoa });
        } catch (e) { for (const p of ghi) loiGhi.set(p.row, loiCua(e)); }
      }
      return ketQua(pre.map((p) => {
        const errors = loiGhi.has(p.row) ? [loiGhi.get(p.row)!] : p.errors;
        return { row: p.row, key: p.k, action: errors.length ? 'error' : p.before?.price === null && p.doi ? 'create' : 'update', errors, values: p.values, before: p.before ? { price: tienVN(p.before.price) } : undefined };
      }));
    },
  };
}

export const NHAP_DANH_MUC: NhapLoai[] = [LOAI_KHO, NHOM_DOI_TUONG, NHAN_VIEN, KHOAN_MUC, TK_NGAN_HANG, HINH_THUC_TT, BANG_GIA, TK_NGAM_DINH, TK_KET_CHUYEN, CO_CAU, PHONG_BAN, CUA_HANG, KHO_CO_CAU];
