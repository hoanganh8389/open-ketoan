// @bizcity-layer D modules/mua-hang
// [2026-12-31 10:20 PM Johnny Chu - Chu Hoàng Anh] NGUOI-LAP-KHONG-DUYET — chủ dự án chốt 31/12/2026 (câu 7 bảng BA Kế toán công nợ, phương án C)
/**
 * Người lập và người sửa cuối không tự duyệt chứng từ mua (mọi khâu, kể cả Duyệt cuối; không miễn cho chủ đơn vị). Đơn vị nhỏ cho phép theo
 * từng loại ở HT12 › Quy trình duyệt. So mã người, không so tên. Loại không qua trình duyệt (trả tiền, ứng trước) không áp.
 */
import { Errors } from '../../core/errors.js';
import type { CauHinhDuyet } from './duyet-nhieu-cap.js';

/** Người sửa phiếu gần nhất, lưu ở `data.nguoiSua` mỗi lần lưu lại phiếu. */
export interface NguoiSua { actor: string; at: string }
export interface PhieuNguoiLap { docNo: string; createdBy?: string | null; nguoiSua?: string | null }

/** Đọc mã người sửa cuối; phiếu cũ chưa ghi thì lấy lần "sửa" gần nhất trong vết duyệt. */
export function nguoiSuaCuoi(data: Record<string, unknown>): string | null {
  const s = (data.nguoiSua as NguoiSua | undefined)?.actor;
  if (s) return s;
  const vet = Array.isArray(data.duyet) ? (data.duyet as { buoc?: string; actor?: string }[]) : [];
  return vet.filter((v) => v.buoc === 'sua').at(-1)?.actor ?? null;
}

/** Vì sao `actor` không duyệt được phiếu này (câu cho người dùng); undefined = duyệt được. */
export function lyDoKhongTuDuyet(d: PhieuNguoiLap, c: CauHinhDuyet, actor: string): string | undefined {
  if (c.flow?.selfApprove !== false) return undefined;
  const la = d.createdBy === actor ? 'người lập' : d.nguoiSua === actor ? 'người sửa cuối của' : null;
  return la ? `Bạn là ${la} phiếu ${d.docNo} nên không tự duyệt được: nhờ người khác duyệt. Đơn vị một người làm có thể cho phép ở HT12 › Quy trình duyệt` : undefined;
}

export function chanTuDuyet(d: PhieuNguoiLap, c: CauHinhDuyet, actor: string): void {
  const lyDo = lyDoKhongTuDuyet(d, c, actor);
  if (lyDo) throw Errors.forbidden(lyDo);
}
