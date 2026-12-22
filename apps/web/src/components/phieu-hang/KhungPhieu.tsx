// [2026-11-21 Võ Hoàng] NGHIEM-THU — NT-BH-036: khung phiếu bán / trả bán cùng mẫu phiếu mua — một nút Hướng dẫn, cột Trợ lý (đóng góp)
// [2026-11-22 Võ Hoàng] NGHIEM-THU — NT-BH-037: dùng chung cho module qua @bizcity/ui-kit DocSheet — tổng tiền, cột Trợ lý, chế độ xem, helpKey không bắt buộc; thêm KhoiTroLy (DocSheetPanel) (đóng góp)
// [2026-12-15 07:15 AM Võ Hoàng] PHASE-047 — S047-36: khung toàn màn như phiếu mua (lớp `toan-trang`, hộp mang vùng chữ chuẩn `.uxc`) — phiếu bán, trả bán và mọi `DocSheet` của module cùng dáng phiếu mua (đóng góp)
/**
 * Khung cửa sổ của một phiếu hàng (bán hàng, hàng bán trả lại) — dựng theo mẫu "Nhập mua (mới)" của phân hệ Mua hàng:
 *   Tiêu đề: tên phiếu + số + nhãn trạng thái · tổng tiền chữ lớn · MỘT nút "? Hướng dẫn" · thu nhỏ · đóng.
 *   Thân hai cột: trái = đầu phiếu + thẻ (form truyền vào `children`), phải = khung Trợ lý thu gọn được (`side`).
 *   Chân: lý do chưa ghi được bên trái (`footNote`), nút bên phải (`footer`).
 * Thay cho khung hộp thoại chung (Modal) — Modal tự thêm nút Hướng dẫn ở tiêu đề nên phiếu từng có hai nút. Các việc Modal làm
 * cho phiếu được làm lại ở đây:
 *   - Chế độ XEM (`viewing`): nhãn "Đang xem" ở tiêu đề; F2 / Enter / bấm đúp thân phiếu = Sửa (`onEdit`). Form tự khoá ô khi xem.
 *   - Ctrl + S: bấm nút chính (.btn-primary) ở chân khi đang sửa; nút đang khoá thì báo lý do (useKiemLoi). Esc: đóng.
 *   - Thu nhỏ xuống thanh dưới (useDockWindow — ẩn bằng CSS, dữ liệu đang nhập còn nguyên).
 *   - Báo lỗi tại ô (useKiemLoi): bấm Ghi mà ô bắt buộc trống → tô đỏ, báo ở chân.
 * NT-BH-037: cũng là bản thật của `DocSheet` (@ketoan/ui-kit, BIZCITY-EXTENSION §3c) cho form chứng từ của module — không có `total`
 * thì không hiện tổng; không có `side` thì thân một cột; bỏ trống `helpKey` = tự sinh theo màn + tiêu đề như Modal.
 */
// [2026-12-22 07:42 PM Võ Hoàng] S047-49 — KhungPhieu thành lớp chuyển: vẽ bằng KhungChungTu (khung chứng từ chung), chữ ký và DOM giữ nguyên cho DocSheet của module (đóng góp)
import type { ReactNode } from 'react';
import { KhungChungTu } from '@/components/chung-tu/KhungChungTu';

export function KhungPhieu({ title, badges, totalLabel = 'Tổng tiền', total, helpKey, viewing = false, readOnly = false, onEdit, onClose, sideTitle, side, footNote, footer, keys, lyDo, children, giu }: {
  /** Giữ phiếu đang mở qua tải lại trang / mất điện (bản nháp ở máy — xem WindowDock). */
  giu?: { key: string; kind: string; draft: () => unknown };
  /** Tên phiếu + số phiếu (chữ của tiêu đề, cũng là tên ô ở thanh thu nhỏ). */
  title: string;
  /** Nhãn trạng thái cạnh tiêu đề (Nháp / Đã duyệt…). */
  badges?: ReactNode;
  /** Tổng tiền chữ lớn ở tiêu đề — không có `total` thì không hiện (form khuyến mại, voucher). */
  totalLabel?: string;
  total?: number;
  /** Hướng dẫn mở từ nút "? Hướng dẫn" (HelpDrawer); bỏ trống = tự sinh theo màn + tiêu đề (như Modal). */
  helpKey?: string;
  /** Phiếu đã ghi đang ở chế độ xem (bấm Sửa mới sửa). */
  viewing?: boolean;
  /** Phiếu chỉ xem hẳn (đã duyệt): không có Sửa; thân phiếu hiện kiểu "ô giá trị". */
  readOnly?: boolean;
  onEdit?: () => void;
  onClose: () => void;
  sideTitle?: string;
  /** Cột Trợ lý; không có = thân một cột. */
  side?: ReactNode;
  /** Dòng bên trái chân phiếu (vd "Chưa ghi được: …"); báo lỗi tại ô của useKiemLoi hiện đè lên. */
  footNote?: ReactNode;
  footer: ReactNode;
  /** Dòng phím tắt dưới thân phiếu. */
  keys?: string;
  /** Lý do nút Ghi đang khoá (useKiemLoi đọc khi bấm vào nút khoá / Ctrl + S). */
  lyDo?: () => string | null | undefined;
  children: ReactNode;
}) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  return (
    <KhungChungTu giu={giu} title={title} badges={badges} totalLabel={totalLabel} total={total} helpKey={helpKey} viewing={viewing} readOnly={readOnly}
      onEdit={onEdit} onClose={onClose} sideTitle={sideTitle} side={side} footNote={footNote} footer={footer} keys={keys} lyDo={lyDo}>
      {children}
    </KhungChungTu>
  );
}

/** Một khối của cột Trợ lý (Kiểm tra / Tóm tắt / Tổng tiền…) — bản thật của `DocSheetPanel` (@ketoan/ui-kit, NT-BH-037). */
export function KhoiTroLy({ title, badge, children }: { title: ReactNode; badge?: ReactNode; children: ReactNode }) {
  return (
    <div className="mh-panel">
      <h4>{title}{badge}</h4>
      {children}
    </div>
  );
}
