// [2026-12-23 10:48 PM Võ Hoàng] H2 — ví dụ nội dung gắn vào chỗ vungViec của khung chứng từ (S047-49 lát 3, H4): việc theo ghế của chứng từ, cùng hook phiên (đóng góp)
/**
 * Nội dung cho chỗ gắn `vungViec` của `KhungChungTuVo` / `KhungChungTu` (nhánh S047-49 lát 3, chưa có trên dev):
 *
 *   <KhungChungTu … vungViec={<ViecChungTu blockKey="purchase.alerts" />} />
 *
 * Không truyền `vungViec` thì khung không vẽ gì (như cũ). Khối dùng `usePhienLamViec()` nên đổi ghế là tự huỷ và tải lại như khối ở bàn làm việc.
 * `mau` (fixture) dùng khi máy chủ chưa gắn bàn làm việc: vẽ đúng các trạng thái mà không gọi máy chủ.
 */
import { useChuViDu } from './messages';
import { KhoiViDuPhien, KhoiViDuView } from './KhoiViDuPhien';
import type { KetQuaKhoi, TrangThaiKhoi } from './trang-thai-khoi';

export function ViecChungTu({ blockKey, mau }: { blockKey?: string; mau?: { tt: TrangThaiKhoi; ketQua?: KetQuaKhoi } }) {
  const t = useChuViDu();
  if (mau) return <KhoiViDuView tieuDe={t('viduphien:viec_chung_tu')} tt={mau.tt} ketQua={mau.ketQua} />;
  if (!blockKey) return null;
  return <KhoiViDuPhien blockKey={blockKey} tieuDe={t('viduphien:viec_chung_tu')} />;
}
