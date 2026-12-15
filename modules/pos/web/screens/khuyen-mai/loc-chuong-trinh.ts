// [2026-12-07 11:18 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G5: lọc chương trình theo chi nhánh + kỳ hiệu lực chạm kỳ, đếm theo trạng thái (thẻ Khuyến mại / Nháp BH18) (đóng góp)
/**
 * Lọc danh sách chương trình ở BH18 (phiếu NT-BH-097 G5) — hàm thuần, không gọi API.
 *   Kỳ: hiện chương trình có thời gian hiệu lực CHẠM kỳ — Từ ngày ≤ cuối kỳ và (Đến ngày trống hoặc ≥ đầu kỳ). Kỳ trống = không lọc.
 *       Chỉ có một đầu kỳ thì xét một đầu (vd chỉ Đến ngày → chương trình bắt đầu trước hoặc đúng ngày đó).
 *   Chi nhánh: chương trình áp cho một chi nhánh đã chọn, hoặc áp mọi cửa hàng. Không chọn = không lọc.
 *   Trạng thái: bấm số tổng ở cột trái → chỉ trạng thái đó.
 * Ngày so theo chuỗi YYYY-MM-DD (cùng dạng ở sổ chính sách và nội dung chương trình).
 */
import type { Status } from './model';

export type KyLoc = { from?: string; to?: string };
export type LocChuongTrinh = KyLoc & { branches?: string; status?: Status | '' };

const d10 = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : '');

/** Hiệu lực [from, to] (to trống = không hạn) có chạm kỳ [kFrom, kTo] không. */
export function chamKy(from: string | null | undefined, to: string | null | undefined, ky: KyLoc): boolean {
  const a = d10(from);
  const b = d10(to);
  const kFrom = d10(ky.from);
  const kTo = d10(ky.to);
  if (kTo && a && a > kTo) return false;
  if (kFrom && b && b < kFrom) return false;
  return true;
}

/** Mã chi nhánh đã chọn ở bảng lọc (chuỗi cách dấu phẩy) → danh sách; trống = tất cả. */
export const chiNhanhDaChon = (v: string | null | undefined): string[] => (v ?? '').split(',').map((x) => x.trim()).filter(Boolean);

/** Chương trình áp cho `codes` (trống = mọi cửa hàng) có thuộc chi nhánh đã chọn không. */
export function apChiNhanh(codes: readonly string[] | null | undefined, chon: readonly string[]): boolean {
  if (!chon.length) return true;
  if (!codes || !codes.length) return true;
  return codes.some((c) => chon.includes(c));
}

/** Một chương trình để lọc: hiệu lực, cửa hàng áp, trạng thái. */
export type MucLoc = { from: string; to: string; branchCodes: readonly string[]; status: Status };

/** Lọc theo kỳ + chi nhánh (không xét trạng thái) — dùng để đếm số tổng cột trái. */
export function locKyChiNhanh<T extends Pick<MucLoc, 'from' | 'to' | 'branchCodes'>>(rows: readonly T[], loc: LocChuongTrinh): T[] {
  const chon = chiNhanhDaChon(loc.branches);
  return rows.filter((r) => chamKy(r.from, r.to, loc) && apChiNhanh(r.branchCodes, chon));
}

/** Lọc đủ: kỳ + chi nhánh + trạng thái (nếu chọn). */
export function locChuongTrinh<T extends MucLoc>(rows: readonly T[], loc: LocChuongTrinh): T[] {
  return locKyChiNhanh(rows, loc).filter((r) => !loc.status || r.status === loc.status);
}

export const THU_TU_TRANG_THAI: readonly Status[] = ['running', 'upcoming', 'stopped', 'ended'];

/** Đếm theo trạng thái (Đang chạy / Sắp chạy / Đã ngừng / Hết hạn). */
export function demTrangThai(rows: readonly Pick<MucLoc, 'status'>[]): Record<Status, number> {
  const out: Record<Status, number> = { running: 0, upcoming: 0, stopped: 0, ended: 0 };
  for (const r of rows) out[r.status] += 1;
  return out;
}

// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099 B3 / B4: thẻ CTKM đếm bản nháp / chờ duyệt / bị từ chối và lọc chương trình có hạn mức cửa hàng cũ theo kỳ + chi nhánh (đóng góp)
/** Đếm bản chưa phát hành theo trạng thái (Nháp / Chờ duyệt / Bị từ chối) — bản khác (đã duyệt chưa phát hành, đã phát hành) không đếm. */
export function demNhap(rows: readonly { status: string }[]): { draft: number; pending: number; rejected: number } {
  const out = { draft: 0, pending: 0, rejected: 0 };
  for (const r of rows) if (r.status === 'draft' || r.status === 'pending' || r.status === 'rejected') out[r.status] += 1;
  return out;
}

/** Chương trình có hạn mức cửa hàng (loại BH12 cũ) chạm kỳ + thuộc chi nhánh đã chọn (cửa hàng = các cửa hàng có hạn mức). */
export function locHanMucCu<T extends { validFrom: string; validTo: string; quotas: readonly { branchCode: string }[] }>(rows: readonly T[], loc: LocChuongTrinh): T[] {
  const chon = chiNhanhDaChon(loc.branches);
  return rows.filter((r) => chamKy(r.validFrom, r.validTo, loc) && apChiNhanh(r.quotas.map((q) => q.branchCode), chon));
}
