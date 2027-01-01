// [2026-12-29 08:30 PM Nguyễn Văn Thủy] BANG-KE-QUYEN — bảng phân quyền vai trò ra Excel để tích, nhập ngược để phân quyền (đóng góp)
// [2026-12-30 02:43 PM Nguyễn Văn Thủy] APPROVAL-FLOW — cùng khuôn phẳng với màn Vai trò: mỗi dòng một chức năng (dòng con = việc riêng, vd Duyệt cấp 1),
//   7 cột Xem · Thêm · Sửa · Xoá · Duyệt · In · Xuất cho mỗi vai trò; ô "✓" = được làm, để trống = không, "·" = chức năng không có việc đó (đóng góp)
/**
 * Dòng: lấy từ tuDanhMuc (lib/permission-rows.tsx) — dòng chính mã `<module>.<nhóm>`, dòng con mã = mã quyền (vd mua-hang:receipt-confirm).
 * Mỗi ô ứng đúng MỘT mã quyền (action của quyền = cột), nên nhập ngược đổi đúng quyền đó.
 * Vai trò nền (vitri_*) không sửa được: chỉ báo lệch, sửa ở bản Nhân bản.
 */
import type { ExcelO, ExcelSheet } from '@ketoan/ui-kit';
import { cellOf, laVaiTroNen, roleLabel, type MatrixData, type MatrixRole } from './matrix';
import { laRieng } from './luu-quyen';
import { tuDanhMuc } from './permission-rows';

export const COT = ['Xem', 'Thêm', 'Sửa', 'Xoá', 'Duyệt', 'In', 'Xuất'] as const;
export type Cot = (typeof COT)[number];
const ACTION: Record<string, Cot> = { read: 'Xem', create: 'Thêm', update: 'Sửa', delete: 'Xoá', approve: 'Duyệt', print: 'In', export: 'Xuất' };
/** Cột của một action (7 action chuẩn của tệp quyền). */
export const cotCua = (action: string): Cot => ACTION[action] ?? 'Sửa';

export interface QuyenTep { key: string; action: string; label: string; risk?: string }
export interface NhomTep { key: string; label: string; permissions: QuyenTep[] }
export interface TepQuyen { module: string; label: string; groups: NhomTep[] }
export interface DongBangKe { ma: string; phanHe: string; ten: string; con: boolean; theoCot: Partial<Record<Cot, string>> }

const CO = '✓';
const KHONG_CO = '·';

/** Dòng bảng kê theo đúng thứ tự màn Vai trò. */
export function dongBangKe(tep: readonly TepQuyen[]): DongBangKe[] {
  const { dong } = tuDanhMuc(tep.map((f) => ({ ...f, groups: f.groups.map((g) => ({ ...g, permissions: g.permissions.map((p) => ({ risk: 'low', ...p })) })) })));
  return dong.map((d) => {
    const theoCot: Partial<Record<Cot, string>> = {};
    for (const [a, t] of Object.entries(d.thaoTac)) theoCot[cotCua(a)] = t.quyen;
    const k = Object.values(d.thaoTac)[0];
    return { ma: d.con && k ? k.quyen : d.key.replace('/', '.'), phanHe: d.nhom, ten: d.con ? `– ${d.nhan}` : d.nhan, con: !!d.con, theoCot };
  });
}

/** Vai trò đưa vào bảng kê: đang dùng, không phải Chủ đơn vị / mặc định, không phải quyền riêng của một tài khoản. */
// [2026-12-30 03:41 PM Nguyễn Văn Thủy] HT12 — vai trò nền (vitri_*) xuất trước, biến thể đang dùng sau, cùng thứ tự màn Vai trò (đóng góp)
export const vaiBangKe = (m: MatrixData): MatrixRole[] => {
  const vai = m.roles.filter((r) => !r.system && r.isActive && !laRieng(r.code));
  return [...vai.filter((r) => laVaiTroNen(r.code)), ...vai.filter((r) => !laVaiTroNen(r.code))];
};

/** Giá trị ô: ✓ có, '' không, · chức năng không có việc này. */
export const giaTri = (m: MatrixData, roleId: string, quyen: string | undefined): string =>
  (!quyen ? KHONG_CO : cellOf(m, roleId, quyen) === 'allow' ? CO : '');

const tenCot = (r: MatrixRole) => `${roleLabel(r)} [${r.code}]`;
const HANG_DAU = 4; // dòng tiêu đề cột thứ hai (0-based): dữ liệu bắt đầu ngay sau
export const TIEU_DE = 'BẢNG PHÂN QUYỀN VAI TRÒ';

/** Trang tính bảng kê (khuôn chuẩn của khung: kẻ ô, tiêu đề xám, ô gộp hai tầng). */
export function taoBangKe(tep: readonly TepQuyen[], m: MatrixData, ngay: string): ExcelSheet {
  const vai = vaiBangKe(m);
  const dong = dongBangKe(tep);
  const rows: ExcelO[][] = [
    [TIEU_DE],
    [`Ngày xuất ${ngay}. Tích ${CO} vào ô được làm, để trống là không. Ô ${KHONG_CO}: chức năng không có việc đó.`],
    [],
    ['STT', 'Mã chức năng', 'Phân hệ', 'Chức năng', ...vai.flatMap((r) => [tenCot(r), ...Array<ExcelO>(COT.length - 1).fill('')])],
    ['', '', '', '', ...vai.flatMap(() => [...COT])],
    ...dong.map((d, i) => [i + 1, d.ma, d.phanHe, d.ten, ...vai.flatMap((r) => COT.map((c) => giaTri(m, r.id, d.theoCot[c])))]),
  ];
  const merges: [number, number, number, number][] = [
    ...[0, 1, 2, 3].map((c) => [HANG_DAU - 1, c, HANG_DAU, c] as [number, number, number, number]),
    ...vai.map((_, i) => [HANG_DAU - 1, 4 + i * COT.length, HANG_DAU - 1, 4 + (i + 1) * COT.length - 1] as [number, number, number, number]),
  ];
  return { name: 'Phân quyền', rows, merges, headerRows: [HANG_DAU - 1, HANG_DAU], widths: [5, 30, 14, 40, ...vai.flatMap(() => COT.map(() => 6))], plainBody: true };
}

// [2026-12-30 03:50 PM Nguyễn Văn Thủy] HT12 — nhập Excel chỉ ở trang Thêm / Sửa vai trò biến thể: đọc MỘT cột vai trò ra tick trên màn (chưa ghi), không sửa lõi qua Excel (đóng góp)
export interface KetQuaNhap { cot: string; tick: [string, boolean][]; loi: string[] }

/** Ô đã tích: ✓ (hoặc x, v) = có; trống = không; · = không có việc; còn lại = không hiểu. */
const docO = (v: ExcelO): boolean | null | 'na' => {
  const s = String(v ?? '').trim().toLowerCase();
  if (s === '') return false;
  if (s === KHONG_CO) return 'na';
  if (s === CO || s === 'x' || s === 'v') return true;
  return null;
};

// [2026-12-30 10:51 PM Johnny Chu - Chu Hoàng Anh] HT12-NHAP-COT — tệp nhiều vai trò: không tự lấy cột đầu (bảng tổng 17 vai trò ⇒ vai nào cũng ra quyền Thu ngân); màn hỏi lấy cột nào
export interface CotVai { ma: string; ten: string; batDau: number }
const dongTieuDe = (rows: readonly ExcelO[][]): number => rows.findIndex((r) => String(r?.[1] ?? '').trim() === 'Mã chức năng');
/** Các cột vai trò trong tệp (tiêu đề "Tên [mã]"), theo thứ tự trái sang phải. */
export function cotVaiTro(rows: readonly ExcelO[][]): CotVai[] {
  return (rows[dongTieuDe(rows)] ?? []).flatMap((v, c) => { const k = /\[([^\]]+)\]\s*$/.exec(String(v ?? ''))?.[1]; return k ? [{ ma: k, ten: String(v), batDau: c }] : []; });
}
/** Cột phải lấy khi không cần hỏi: đúng mã `ma`, hoặc tệp chỉ có một cột. `undefined` = người dùng phải chọn. */
export const cotTuChon = (cot: readonly CotVai[], ma?: string): CotVai | undefined => cot.find((x) => x.ma === ma) ?? (cot.length === 1 ? cot[0] : undefined);

/** Quyền của hệ thống mà tệp không nói tới (quyền chung của lõi, dòng bị xoá, ô không đọc được): tick trên màn giữ nguyên, người nhập phải tự xem. */
export function ngoaiTep<T extends { key: string }>(quyen: readonly T[], kq: KetQuaNhap): T[] {
  const co = new Set(kq.tick.map(([k]) => k));
  return quyen.filter((p) => !co.has(p.key));
}

/** Đọc một cột vai trò của bảng kê (cột có mã `ma`; tệp một cột thì cột đó): trả tick từng mã quyền để điền lên màn. */
export function docCotVai(rows: readonly ExcelO[][], tep: readonly TepQuyen[], ma?: string): KetQuaNhap {
  const loi: string[] = [];
  const h = dongTieuDe(rows);
  if (h < 0 || !rows[h + 1]) return { cot: '', tick: [], loi: ['Không thấy dòng tiêu đề \'Mã chức năng\' — dùng đúng tệp Xuất Excel ở Danh sách vai trò'] };
  const cotVai = cotVaiTro(rows);
  const chon = cotTuChon(cotVai, ma);
  if (!chon) return { cot: '', tick: [], loi: [cotVai.length ? 'Tệp có nhiều vai trò — chọn cột cần lấy' : 'Tệp không có cột vai trò nào'] };
  const theoMa = new Map(dongBangKe(tep).map((d) => [d.ma, d]));
  const tick = new Map<string, boolean>();
  for (let i = h + 2; i < rows.length; i++) {
    const r = rows[i] ?? [];
    const maDong = String(r[1] ?? '').trim();
    if (!maDong) continue;
    const d = theoMa.get(maDong);
    if (!d) { loi.push(`Dòng ${i + 1}: chức năng ${maDong} không còn trong hệ thống — bỏ qua`); continue; }
    COT.forEach((cot, j) => {
      const v = docO(r[chon.batDau + j]);
      if (v === null) { loi.push(`Dòng ${i + 1} · ${d.ten} · ${cot}: '${String(r[chon.batDau + j])}' — chỉ tích ${CO} hoặc để trống`); return; }
      const quyen = d.theoCot[cot];
      if (v === 'na' || !quyen) { if (v === true) loi.push(`Dòng ${i + 1} · ${d.ten} · ${cot}: chức năng không có việc này — bỏ qua`); return; }
      tick.set(quyen, v);
    });
  }
  return { cot: chon.ten, tick: [...tick], loi };
}
