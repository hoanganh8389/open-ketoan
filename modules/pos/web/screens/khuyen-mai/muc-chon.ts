// [2026-12-07 01:37 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B7: mục của ô chọn cột trái BH18 (thay các ô thẻ số) — nhãn kèm số, danh sách trạng thái CTKM (đóng góp)
import { THU_TU_TRANG_THAI } from './loc-chuong-trinh';
import { DRAFT_STATUS_LABEL, STATUS_LABEL, type Status } from './model';

/** Một mục của ô chọn cột trái: nhãn, số (hiện trong ngoặc), màu cảnh báo của chữ. */
export type MucChon = { key: string; label: string; count?: number | null; tone?: 'ok' | 'warn' | 'bad' | 'info'; hint?: string };

/** Nhãn một mục trong ô chọn: "Cảnh báo chưa xử lý (3)"; không có số → chỉ nhãn. */
export const nhanMucChon = (m: MucChon): string =>
  (m.count === undefined || m.count === null ? m.label : `${m.label} (${new Intl.NumberFormat('vi-VN').format(m.count)})`);

/**
 * Mục ô chọn "Trạng thái" của thẻ CTKM: Tất cả, Đang chạy, Sắp chạy, Đã ngừng, Đã hết, Nháp, Chờ duyệt, Bị từ chối,
 * Có hạn mức cửa hàng (cũ) (chỉ khi còn chương trình loại cũ). Số theo kỳ / chi nhánh đang lọc; "Tất cả" = tổng chương trình đã phát hành.
 */
export function mucTrangThaiCtkm(dem: Partial<Record<Status, number>>, nhap: { draft: number; pending: number; rejected: number }, hanMucCu: number | null): MucChon[] {
  const tong = THU_TU_TRANG_THAI.reduce((t, k) => t + (dem[k] ?? 0), 0);
  return [
    { key: '', label: 'Tất cả', count: tong, hint: 'Mọi chương trình đã phát hành theo kỳ / chi nhánh đang lọc' },
    ...THU_TU_TRANG_THAI.map((k): MucChon => ({
      key: k, label: STATUS_LABEL[k].label, count: dem[k] ?? 0, tone: k === 'stopped' ? 'warn' : undefined,
      hint: `Số chương trình ${STATUS_LABEL[k].label.toLowerCase()} theo kỳ / chi nhánh đang lọc`,
    })),
    ...(['draft', 'pending', 'rejected'] as const).map((k): MucChon => ({
      key: k, label: k === 'rejected' ? 'Bị từ chối' : DRAFT_STATUS_LABEL[k].label, count: nhap[k],
      tone: k === 'pending' ? 'warn' : k === 'rejected' ? 'bad' : undefined,
      hint: `Bản ${DRAFT_STATUS_LABEL[k].label.toLowerCase()} chưa phát hành (máy bán chưa áp) — gửi duyệt / duyệt / từ chối`,
    })),
    ...(hanMucCu === null ? [] : [{ key: 'han-muc-cu', label: 'Có hạn mức cửa hàng (cũ)', count: hanMucCu,
      hint: 'Chương trình tặng hàng / giảm giá có hạn mức từng cửa hàng khai ở màn cũ (BH12) — xem, sửa hạn mức, ngừng; không tạo mới' }]),
  ];
}
