// [2026-12-22 09:00 AM kiennt] BL-12 — kiểu dữ liệu và phần thuần của tab Bộ tổng hợp (ACC99) (đóng góp)
export type MauBao = 'B01' | 'B02' | 'B03';
export type TrangThai = 'nhap' | 'cho_duyet' | 'tra_lai' | 'da_duyet';

export interface DongTongHop { code: string; name: string; units: Record<string, number>; cong: number; loaiTru: number; tongHop: number }
export interface DongLoaiTru {
  code: string; label: string; amount: number; unit?: string; counter?: string; docNo?: string;
  debit: { report: MauBao; code: string }; credit: { report: MauBao; code: string };
}
export interface PhepKiem { key: string; label: string; ok: boolean; detail?: string }
export interface BoTongHop {
  units: { code: string; name: string }[];
  eliminations: DongLoaiTru[];
  totalElimination: number;
  reports: Record<MauBao, DongTongHop[]>;
  checks: PhepKiem[];
  unexplained: { unit: string; counter: string; amount: number }[];
  ok: boolean;
}
export interface BanTongHop {
  id: number; lan: number; status: TrangThai; ok: boolean; totalElimination: number; sourceChanged: boolean;
  preparer: string; preparerActor: string; approver: string | null; at: string | null;
}
export interface XemTongHop { period: { from: string; to: string; label: string }; live: BoTongHop; versions: BanTongHop[] }
export interface ChiTietBan extends BanTongHop {
  period: { from: string; to: string; label: string };
  bo: BoTongHop;
  history: { action: 'lap' | 'gui' | 'tra_lai' | 'duyet'; name: string; at: string; reason?: string }[];
}

export const NHAN_TRANG_THAI: Record<TrangThai, string> = { nhap: 'Nháp', cho_duyet: 'Chờ duyệt', tra_lai: 'Trả lại', da_duyet: 'Đã duyệt' };
export const NHAN_LICH_SU: Record<ChiTietBan['history'][number]['action'], string> = { lap: 'Lập', gui: 'Gửi duyệt', tra_lai: 'Trả lại', duyet: 'Duyệt' };
export const TEN_MAU: Record<MauBao, string> = { B01: 'B01 — Bảng cân đối kế toán', B02: 'B02 — Kết quả kinh doanh', B03: 'B03 — Lưu chuyển tiền tệ' };
/** Dấu ở cột Mẫu của các lần lập bộ tổng hợp (cùng bảng với bộ đơn lẻ). */
export const MAU_TONG_HOP = 'TONG-HOP';

/**
 * Nút được bấm trên một lần lập. Gửi: người lập, bộ đạt mọi phép kiểm, sổ chưa đổi. Duyệt: người có quyền khoá kỳ, KHÔNG phải
 * người lập, sổ chưa đổi. Trả lại: người có quyền khoá kỳ khi bộ đang chờ duyệt. Máy chủ kiểm lại đúng các điều này.
 */
export function thaoTacDuoc(v: BanTongHop, ai: { actor: string; lap: boolean; duyet: boolean }) {
  const laNguoiLap = v.preparerActor === ai.actor;
  return {
    gui: ai.lap && laNguoiLap && (v.status === 'nhap' || v.status === 'tra_lai') && v.ok && !v.sourceChanged,
    duyet: ai.duyet && !laNguoiLap && v.status === 'cho_duyet' && !v.sourceChanged,
    traLai: ai.duyet && v.status === 'cho_duyet',
  };
}

/** Ẩn dòng không có số ở mọi cột (từng đơn vị, cộng, loại trừ, tổng hợp). */
export function dongHien(rows: DongTongHop[], anDong0: boolean) {
  if (!anDong0) return rows;
  return rows.filter((r) => r.cong || r.loaiTru || r.tongHop || Object.values(r.units).some(Boolean));
}

/** Danh sách bộ đơn lẻ của ACC99 bỏ các lần lập bộ tổng hợp. */
export function boDonLe<T extends { reports: string[] }>(rows: T[]) {
  return rows.filter((r) => !r.reports.includes(MAU_TONG_HOP));
}
