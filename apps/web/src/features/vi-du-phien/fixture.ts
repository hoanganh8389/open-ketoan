// [2026-12-23 10:50 PM Võ Hoàng] H2 — dữ liệu mẫu của ví dụ phiên: một khối cho mỗi trạng thái, dùng khi máy chủ chưa gắn bàn làm việc và trong test (đóng góp)
/** Dữ liệu giả (không phải số thật của đơn vị nào). Mỗi mục một trạng thái hiển thị của `trangThaiKhoi`. */
import type { KetQuaKhoi, TrangThaiKhoi } from './trang-thai-khoi';

export const KHOI_MAU: readonly { key: string; tt: TrangThaiKhoi; ketQua?: KetQuaKhoi }[] = [
  { key: 'mau.ok', tt: { loai: 'ok', lyDo: null }, ketQua: { state: 'ok', reason: null, sourceState: 'complete', rows: [{ label: 'Phiếu chờ duyệt', count: 3, level: 'warning', openAt: '/app/vi-du' }] } },
  { key: 'mau.dang-tai', tt: { loai: 'dang-tai', lyDo: null } },
  { key: 'mau.loi', tt: { loai: 'loi', lyDo: 'WS-SOURCE-FAILED' } },
  { key: 'mau.forbidden', tt: { loai: 'forbidden', lyDo: 'WS-NOT-ALLOWED' } },
  { key: 'mau.scope-rong', tt: { loai: 'scope-rong', lyDo: 'WS-SEAT-SCOPE-MISSING' } },
  { key: 'mau.unknown', tt: { loai: 'unknown', lyDo: 'WS-SCOPE-SOURCE-UNAVAILABLE' } },
];
