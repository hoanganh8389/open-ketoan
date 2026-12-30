// [2026-12-29 08:30 PM Nguyễn Văn Thủy] BANG-KE-QUYEN — bảng kê quyền vị trí: xuất Excel ma trận chức năng × In / Sửa / Thêm / Tìm / Xoá / Xuất / Duyệt
//   theo từng vai trò, người phụ trách tích 1 / 0 rồi nhập ngược để phân quyền (đóng góp)
/**
 * Một dòng = một nhóm chức năng của tệp quyền (modules/phan-quyen/permissions/<module>.json); mỗi vai trò 7 cột.
 * Một cột gom mọi quyền của nhóm cùng loại việc (theo `action` của quyền): 1 = có hết, 0 = không có, ~ = có một phần.
 * Nhập ngược: ô 1 / 0 khác hiện trạng ⇒ bật / tắt cả các quyền của cột; ~ hoặc trống = giữ nguyên.
 * Vai trò nền (vitri_*) không sửa được: chỉ báo lệch, sửa ở bản Nhân bản.
 */
import type { ExcelO, ExcelSheet } from '@ketoan/ui-kit';
import { cellOf, laVaiTroNen, roleLabel, type MatrixData, type MatrixRole } from './matrix';
import { laRieng } from './luu-quyen';

export const COT = ['In', 'Sửa', 'Thêm', 'Tìm', 'Xoá', 'Xuất', 'Duyệt'] as const;
export type Cot = (typeof COT)[number];

const DUYET = /(^|-)(approve|approve-final|unapprove|submit|confirm|check|invoice-check|verify|decide|accept|reject|post|lock|unlock|complete|recognize|receive|close-day|close-day-reopen)$/;
const XOA = /(^|-)(delete|cancel|revoke|undo|unrecord)$/;
/** Loại việc (cột bảng kê) của một quyền theo `action` khai ở tệp quyền. */
export function cotCua(action: string): Cot {
  if (action === 'print' || action.endsWith('-print')) return 'In';
  if (action === 'export' || action.endsWith('-export')) return 'Xuất';
  if (action === 'read' || action === 'report' || action.endsWith('-read')) return 'Tìm';
  if (action === 'create' || action === 'import' || action.endsWith('-create')) return 'Thêm';
  if (XOA.test(action)) return 'Xoá';
  if (DUYET.test(action)) return 'Duyệt';
  return 'Sửa';
}

export interface QuyenTep { key: string; action: string; label: string }
export interface NhomTep { key: string; label: string; permissions: QuyenTep[] }
export interface TepQuyen { module: string; label: string; groups: NhomTep[] }
export interface DongBangKe { ma: string; phanHe: string; ten: string; theoCot: Partial<Record<Cot, string[]>> }

/** Mỗi nhóm có quyền một dòng; mã dòng = <module>.<nhóm>. */
export function dongBangKe(tep: readonly TepQuyen[]): DongBangKe[] {
  return tep.flatMap((f) => f.groups.filter((g) => g.permissions.length).map((g) => {
    const theoCot: Partial<Record<Cot, string[]>> = {};
    for (const p of g.permissions) (theoCot[cotCua(p.action)] ??= []).push(p.key);
    return { ma: `${f.module}.${g.key}`, phanHe: f.label, ten: g.label, theoCot };
  }));
}

/** Vai trò đưa vào bảng kê: đang dùng, không phải Chủ đơn vị / mặc định, không phải quyền riêng của một tài khoản. */
export const vaiBangKe = (m: MatrixData): MatrixRole[] => m.roles.filter((r) => !r.system && r.isActive && !laRieng(r.code));

/** Giá trị ô: 1 có hết, 0 không có, ~ có một phần, '' chức năng không có việc này. */
export function giaTri(m: MatrixData, roleId: string, quyen: readonly string[] | undefined): 1 | 0 | '~' | '' {
  if (!quyen?.length) return '';
  const co = quyen.filter((k) => cellOf(m, roleId, k) === 'allow').length;
  return co === quyen.length ? 1 : co === 0 ? 0 : '~';
}

const tenCot = (r: MatrixRole) => `${roleLabel(r)} [${r.code}]`;
const HANG_DAU = 5; // dòng tiêu đề cột thứ hai (0-based): dữ liệu bắt đầu ngay sau
export const TIEU_DE = 'BẢNG KÊ QUYỀN VỊ TRÍ';

/** Trang tính bảng kê (khuôn chuẩn của khung: kẻ ô, tiêu đề xám, ô gộp hai tầng). */
export function taoBangKe(tep: readonly TepQuyen[], m: MatrixData, ngay: string): ExcelSheet {
  const vai = vaiBangKe(m);
  const dong = dongBangKe(tep);
  const rows: ExcelO[][] = [
    [TIEU_DE],
    [`Ngày xuất ${ngay}. Ô 1 = cho phép, 0 = không cho phép, ~ = đang có một phần (để nguyên là giữ như cũ), ô trống = chức năng không có việc này.`],
    ['Vai trò nền (mã vitri_…) không sửa qua bảng kê: Nhân bản thành vai trò biến thể rồi tích ở cột của bản đó.'],
    [],
    ['TT', 'Mã chức năng', 'Phân hệ', 'Tên chức năng', ...vai.flatMap((r) => [tenCot(r), ...Array<ExcelO>(COT.length - 1).fill('')])],
    ['', '', '', '', ...vai.flatMap(() => [...COT])],
    ...dong.map((d, i) => [i + 1, d.ma, d.phanHe, d.ten, ...vai.flatMap((r) => COT.map((c) => giaTri(m, r.id, d.theoCot[c])))]),
  ];
  const merges: [number, number, number, number][] = [
    ...[0, 1, 2, 3].map((c) => [HANG_DAU - 1, c, HANG_DAU, c] as [number, number, number, number]),
    ...vai.map((_, i) => [HANG_DAU - 1, 4 + i * COT.length, HANG_DAU - 1, 4 + (i + 1) * COT.length - 1] as [number, number, number, number]),
  ];
  return { name: 'Bảng kê quyền', rows, merges, headerRows: [HANG_DAU - 1, HANG_DAU], widths: [5, 26, 16, 40, ...vai.flatMap(() => COT.map(() => 6))], plainBody: true };
}

export interface ThayDoi { ma: string; ten: string; cot: Cot; cu: 1 | 0 | '~'; moi: 1 | 0 }
export interface KetQuaVai { role: MatrixRole; nen: boolean; want: Map<string, boolean>; doi: ThayDoi[] }
export interface KetQuaNhap { vai: KetQuaVai[]; loi: string[] }

const chuSo = (v: ExcelO): 1 | 0 | '~' | '' | null => {
  const s = String(v ?? '').trim().toLowerCase();
  if (s === '') return '';
  if (s === '~') return '~';
  if (s === '1' || s === 'x' || s === 'true') return 1;
  if (s === '0' || s === 'false') return 0;
  return null;
};

/** Đọc bảng kê đã tích: so với hiện trạng, ra danh sách thay đổi theo vai trò (chưa ghi gì). */
export function docBangKe(rows: readonly ExcelO[][], tep: readonly TepQuyen[], m: MatrixData): KetQuaNhap {
  const loi: string[] = [];
  const h = rows.findIndex((r) => String(r?.[1] ?? '').trim() === 'Mã chức năng');
  if (h < 0 || !rows[h + 1]) return { vai: [], loi: ['Không thấy dòng tiêu đề "Mã chức năng" — dùng đúng tệp xuất từ nút Xuất bảng kê quyền'] };
  const theoMa = new Map(dongBangKe(tep).map((d) => [d.ma, d]));
  const vaiTheoMa = new Map(m.roles.map((r) => [r.code, r]));
  const cotVai: { role: MatrixRole; batDau: number }[] = [];
  rows[h]!.forEach((v, c) => {
    const ma = /\[([^\]]+)\]\s*$/.exec(String(v ?? ''))?.[1];
    if (!ma) return;
    const role = vaiTheoMa.get(ma);
    if (!role) { loi.push(`Cột ${c + 1}: vai trò mã ${ma} không có ở đơn vị này — bỏ qua`); return; }
    cotVai.push({ role, batDau: c });
  });
  const ketQua: KetQuaVai[] = cotVai.map(({ role }) => ({ role, nen: laVaiTroNen(role.code), want: new Map(), doi: [] }));
  for (let i = h + 2; i < rows.length; i++) {
    const r = rows[i] ?? [];
    const ma = String(r[1] ?? '').trim();
    if (!ma) continue;
    const d = theoMa.get(ma);
    if (!d) { loi.push(`Dòng ${i + 1}: mã chức năng ${ma} không còn trong hệ thống — bỏ qua`); continue; }
    cotVai.forEach(({ role, batDau }, k) => {
      COT.forEach((cot, j) => {
        const v = chuSo(r[batDau + j]);
        if (v === null) { loi.push(`Dòng ${i + 1} · ${roleLabel(role)} · ${cot}: "${String(r[batDau + j])}" không hiểu — chỉ dùng 1, 0, ~ hoặc để trống`); return; }
        if (v === '' || v === '~') return;
        const quyen = d.theoCot[cot];
        if (!quyen?.length) { if (v === 1) loi.push(`Dòng ${i + 1} · ${d.ten} · ${cot}: chức năng không có việc này — bỏ qua`); return; }
        const cu = giaTri(m, role.id, quyen);
        if (cu === v || cu === '') return;
        ketQua[k]!.doi.push({ ma, ten: d.ten, cot, cu, moi: v });
        for (const q of quyen) ketQua[k]!.want.set(q, v === 1);
      });
    });
  }
  return { vai: ketQua.filter((x) => x.doi.length), loi };
}
