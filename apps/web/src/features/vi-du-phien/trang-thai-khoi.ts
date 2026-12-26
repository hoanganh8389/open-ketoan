// [2026-12-23 10:42 PM Võ Hoàng] H2 — trạng thái hiển thị của một khối bàn làm việc: ok / đang tải / lỗi / forbidden / scope rỗng / unknown, không gộp (WS-HK-12) (đóng góp)
/**
 * Một khối bàn làm việc có sáu trạng thái hiển thị KHÁC NHAU. Hợp đồng lõi (`WorkspaceBlockResult`, opensilk_workspace@1): "Data exists only in state `ok`;
 * every other state says why, so a screen never shows 0 or an empty list for a failure." Hàm dưới là chỗ duy nhất đổi câu trả lời sang trạng thái vẽ.
 */
import { ApiError } from '@/lib/api';
import type { PhamViPhien, TrangThaiPhienDung } from '@/lib/dung-phien-lam-viec';

export type LoaiKhoi = 'ok' | 'dang-tai' | 'loi' | 'forbidden' | 'scope-rong' | 'unknown';

/** Câu trả lời đọc một khối (`GET /api/v1/workspace/blocks/:khối`), phần ví dụ dùng. */
export interface KetQuaKhoi {
  block?: string;
  state: 'ok' | 'forbidden' | 'scope_empty' | 'scope_unknown' | 'source_missing' | 'source_failed' | string;
  reason: string | null;
  figures?: { key: string; labelKey: string; value: string | null; unit: string; tone?: string; refs?: string[] }[];
  rows?: { label?: string; count?: number; level?: string; openAt?: string }[];
  sourceState?: 'complete' | 'missing' | 'unknown';
  context?: { contextId?: string; permissionVersion?: number; seatId?: string | null };
}

export interface TrangThaiKhoi { loai: LoaiKhoi; lyDo: string | null }

/**
 * Trạng thái vẽ của khối. Thứ tự: phiên chưa sẵn sàng → phạm vi của ghế → yêu cầu (đang tải / lỗi) → câu trả lời của máy chủ.
 * Không bao giờ trả `ok` khi không có câu trả lời `state = 'ok'`.
 */
export function trangThaiKhoi(o: { phien: TrangThaiPhienDung; phamVi: PhamViPhien; dangTai: boolean; loi: unknown; ketQua: KetQuaKhoi | undefined }): TrangThaiKhoi {
  if (o.phien === 'dang-tai') return { loai: 'dang-tai', lyDo: null };
  if (o.phien === 'loi') return { loai: 'loi', lyDo: 'WS-SEAT-UNKNOWN' };
  if (o.phien === 'chua-dang-nhap' || o.phien === 'khong-ghe') return { loai: 'scope-rong', lyDo: 'WS-NO-SEAT' };
  if (o.phamVi.kind === 'empty') return { loai: 'scope-rong', lyDo: o.phamVi.lyDo };
  if (o.phamVi.kind === 'unknown') return { loai: 'unknown', lyDo: o.phamVi.lyDo };
  if (o.loi) {
    if (o.loi instanceof ApiError && o.loi.status === 403) return { loai: 'forbidden', lyDo: o.loi.code };
    return { loai: 'loi', lyDo: o.loi instanceof ApiError ? o.loi.code : 'WS-SOURCE-FAILED' };
  }
  if (o.dangTai || !o.ketQua) return { loai: 'dang-tai', lyDo: null };
  const r = o.ketQua;
  switch (r.state) {
    case 'ok': return { loai: 'ok', lyDo: null };
    case 'forbidden': return { loai: 'forbidden', lyDo: r.reason ?? 'WS-NOT-ALLOWED' };
    case 'scope_empty': return { loai: 'scope-rong', lyDo: r.reason ?? 'WS-SEAT-SCOPE-MISSING' };
    case 'scope_unknown': return { loai: 'unknown', lyDo: r.reason ?? 'WS-SCOPE-SOURCE-UNAVAILABLE' };
    case 'source_missing': return { loai: 'loi', lyDo: r.reason ?? 'WS-SOURCE-NOT-REGISTERED' };
    case 'source_failed': return { loai: 'loi', lyDo: r.reason ?? 'WS-SOURCE-FAILED' };
    default: return { loai: 'unknown', lyDo: r.reason ?? 'WS-BLOCK-UNKNOWN' };
  }
}
