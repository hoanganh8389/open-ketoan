// [2026-12-22 10:50 AM kiennt] BL-11 — phần thuần của khối "Đơn vị nào khoá được kỳ" trên ACC2 (UAT56) (đóng góp)
/**
 * Khuôn dữ liệu GET /api/v1/reports/period-readiness và các phép thuần của khối: lọc theo trạng thái, câu tóm tắt,
 * lý do nút Khoá bị tắt (SC-UI-1: nút tắt phải nói vì sao).
 */
export type TrangThaiKhoa = 'khoa_duoc' | 'bi_chan' | 'da_khoa';
export interface Viec { key: string; label: string; detail: string; link: string }
export interface DonViSanSang { code: string; name: string; unit: string | null; status: TrangThaiKhoa; blockers: Viec[]; warnings: Viec[]; unknown: Viec[] }
export interface SanSangKy { year: number; month: number; units: DonViSanSang[]; totals: { blocked: number; ready: number; locked: number } }
export type LocTrangThai = 'tat_ca' | TrangThaiKhoa;

export const NHAN_TRANG_THAI: Record<TrangThaiKhoa, string> = { khoa_duoc: 'Khoá được', bi_chan: 'Bị chặn', da_khoa: 'Đã khoá' };
export const MAU_TRANG_THAI: Record<TrangThaiKhoa, string> = { khoa_duoc: 'badge-ok', bi_chan: 'badge-bad', da_khoa: 'badge-warn' };

export function locTrangThai(rows: DonViSanSang[], loc: LocTrangThai, tim = ''): DonViSanSang[] {
  const s = tim.trim().toLowerCase();
  return rows.filter((r) => (loc === 'tat_ca' || r.status === loc) && (!s || r.code.toLowerCase().includes(s) || r.name.toLowerCase().includes(s)));
}

/** "3 đơn vị khoá được · 2 bị chặn · 1 đã khoá". */
export function tomTat(t: SanSangKy['totals']): string {
  return `${t.ready} đơn vị khoá được · ${t.blocked} bị chặn · ${t.locked} đã khoá`;
}

/** Vì sao không bấm Khoá được; null = bấm được. */
export function lyDoKhongKhoa(u: DonViSanSang, coQuyen: boolean, gateReady: boolean): string | null {
  if (u.status === 'da_khoa') return 'Đơn vị đã khoá kỳ này';
  if (!coQuyen) return 'Chỉ kế toán trưởng (quyền khoá kỳ) được khoá';
  if (u.status === 'bi_chan') return `Còn việc chặn: ${u.blockers.map((b) => b.label).join(', ')}`;
  if (!gateReady) return 'Còn cảnh báo kiểm chuẩn: ghi lý do ở khối cảnh báo';
  return null;
}
