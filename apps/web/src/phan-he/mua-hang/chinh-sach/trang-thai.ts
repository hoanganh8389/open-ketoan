// [2026-12-14 11:17 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: mã trạng thái / cách áp của chính sách mua; chữ hiện ra chỉ ở bảng chữ, điều kiện so bằng mã
import type { Policy } from '@bizcity/mua-hang-domain';

export type TrangThaiCs = 'active' | 'expired' | 'upcoming' | 'off';
export const TEN_TRANG_THAI: Record<TrangThaiCs, string> = { active: 'Đang áp dụng', expired: 'Hết hiệu lực', upcoming: 'Chưa tới hiệu lực', off: 'Tắt' };
/** Thứ tự ở ô lọc trạng thái. */
export const CAC_TRANG_THAI: readonly TrangThaiCs[] = ['active', 'expired', 'upcoming', 'off'];
export const badgeTrangThai = (s: TrangThaiCs) => (s === 'active' ? 'badge-ok' : s === 'expired' ? 'badge-warn' : 'badge-gray');

/** Trạng thái tại ngày `now` (YYYY-MM-DD). Ngày cuối vẫn còn áp dụng. */
export function trangThaiCs(p: Pick<Policy, 'isActive' | 'validFrom' | 'validTo'>, now: string): TrangThaiCs {
  if (!p.isActive) return 'off';
  if (p.validTo && p.validTo < now) return 'expired';
  return p.validFrom && p.validFrom > now ? 'upcoming' : 'active';
}
/** Khối chính sách trong hợp đồng và báo cáo MH33 không tách "chưa tới hiệu lực": coi như đang áp dụng. */
export function trangThaiGon(p: Pick<Policy, 'isActive' | 'validFrom' | 'validTo'>, now: string): TrangThaiCs {
  const s = trangThaiCs(p, now);
  return s === 'upcoming' ? 'active' : s;
}

/** Áp riêng / cộng dồn của cả chính sách: mọi dòng · không dòng nào · một số dòng · '' = loại này không có lựa chọn. */
export type MucCo = 'all' | 'none' | 'mixed' | '';
export const mucCo = (n: number, rows: number): MucCo => (!rows ? '' : n === rows ? 'all' : !n ? 'none' : 'mixed');
export const TEN_AP_RIENG: Record<MucCo, string> = { all: 'Áp riêng', none: 'Áp đồng thời', mixed: 'Theo dòng', '': '' };
export const TEN_CONG_DON: Record<MucCo, string> = { all: 'Cộng dồn', none: 'Một lần', mixed: 'Theo dòng', '': '' };
