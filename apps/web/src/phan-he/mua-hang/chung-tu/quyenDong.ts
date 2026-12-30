// [2026-12-16 09:05 AM Võ Hoàng] PHASE-047 MH-12 — thao tác dòng / hàng loạt của MH11 theo đúng quyền máy chủ đang chặn (đóng góp)
/**
 * Nút nào của một dòng chứng từ mua được hiện, theo trạng thái phiếu và quyền người dùng.
 * Quyền lấy từ `useScreenActions('mua-hang.chung-tu')` (màn MH11, `man-hinh-mua-hang.ts`) và màn Quỹ (trả tiền):
 * them → Lập phiếu nhập, Nhân bản; sua → Sửa, Lập điều chỉnh; duyet → Ghi sổ / Duyệt đơn; huy → Huỷ;
 * [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — không còn Bỏ ghi sổ / Xoá: phiếu đã ghi sổ chỉ Lập điều chỉnh hoặc Huỷ (đảo bút toán) (đóng góp)
 * traTien → Trả tiền (phiếu chi hoặc báo nợ, `quy.phieu-chi` / `quy.bao-no` thao tác them).
 * Ẩn nút chỉ để người dùng không bấm vào lệnh sẽ bị 403; máy chủ vẫn chặn (`routes.ts` requirePermission).
 */
export interface QuyenMH11 { them: boolean; sua: boolean; duyet: boolean; boDuyet: boolean; huy: boolean; traTien: boolean }

/** Nút chính của dòng. Thiếu quyền làm việc chính thì lùi về Xem, không hiện nút sẽ bị từ chối. */
export type NutChinh = 'lap-nhap' | 'tra-tien' | 'sua' | 'xem';

export interface DongMH11 { kind: string; status: string; adjustedBy?: { posted: boolean } }

export function nutChinh(r: DongMH11 & { lapNhap: boolean; traDuoc: boolean }, q: QuyenMH11): NutChinh {
  if (r.lapNhap && q.them) return 'lap-nhap';
  if (r.traDuoc && q.traTien) return 'tra-tien';
  if (r.status === 'approved' || r.status === 'cancelled') return 'xem';
  return q.sua ? 'sua' : 'xem';
}

/** Các nút phụ (mũi tên Chức năng) và nút hàng loạt được hiện cho một dòng. */
export function nutPhu(r: DongMH11, q: QuyenMH11): { nhanBan: boolean; ghiSo: boolean; dieuChinh: boolean; huy: boolean } {
  return {
    nhanBan: q.them && r.kind !== 'payment' && r.kind !== 'prepayment',
    ghiSo: q.duyet && (r.status === 'draft' || r.status === 'pending_approval'),
    // Phiếu đã ghi sổ (không phải đơn đặt), chưa có phiếu điều chỉnh nào.
    dieuChinh: q.sua && r.status === 'approved' && r.kind !== 'order' && !r.adjustedBy,
    // Phiếu đang có phiếu điều chỉnh nháp: huỷ / ghi sổ phiếu điều chỉnh trước.
    // [2026-12-30 10:52 AM Nguyễn Văn Thủy] VFER-D1 — không còn Huỷ: chỉ Xoá khi chưa duyệt cuối (đã duyệt / ghi sổ thì không xoá) (đóng góp)
    huy: q.huy && r.status !== 'cancelled' && r.status !== 'approved' && !(r.adjustedBy && !r.adjustedBy.posted),
  };
}
