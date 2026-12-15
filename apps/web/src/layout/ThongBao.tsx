// [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W4 (G4): chuông thông báo trên thanh trên cùng (notify.inapp)
// [2026-11-06 01:30 AM Nguyễn Văn Thủy] MENU — chuyển thông báo sang bảng ở thanh mép phải
// [2026-12-10 06:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 S046-5e-1 — Q046-16 = a: chuông thông báo của lõi (NotificationBell, @bizcity/web-shell) trên thanh trên cùng;
//   bỏ bảng Thông báo ở thanh mép phải. Trước: useThongBao + ThongBaoPanel của app (đọc 120 giây / lần, bảng ở thanh phải).
/**
 * THÔNG BÁO: chuông + số chưa đọc trên thanh trên cùng; mở là danh sách (mới trước), bấm một dòng → đánh dấu đã đọc + mở màn của thông báo.
 * Lõi đọc lại khi mở bảng và mỗi 60 giây; "Đánh dấu đã đọc" tối đa 100 mã một lần (Q046-11). Máy chủ chưa gắn ⇒ không vẽ.
 * Máy chủ: GET /api/v1/notifications (core.notify.mine), POST /api/v1/notifications/read (core.notify.read) — S046-5b.
 */
import { useNavigate } from 'react-router-dom';
import { NotificationBell } from '@bizcity/web-shell/notify-bell';
import { api } from '@/lib/api';

/** Bộ chuyển `call(actionId, input)` của chuông lõi sang đường REST của app (cùng token phiên, cùng khay Mã tra cứu). */
export const thongBaoCall = (id: string, input: Record<string, unknown>): Promise<unknown> => {
  switch (id) {
    // getQuiet: khoá API / thiếu quyền thì chuông báo lỗi trong bảng, không bật khay Mã tra cứu mỗi 60 giây
    case 'core.notify.mine': return api.getQuiet('/api/v1/notifications').then((r) => r.data);
    case 'core.notify.read': return api.post('/api/v1/notifications/read', { ids: input.ids });
    default: return Promise.reject({ code: 'NOT_FOUND', message: `Chuông thông báo không gọi ${id}` });
  }
};

/** Đường dẫn của thông báo: trong app thì chuyển màn, ngoài app (http…) thì mở tab mới. */
export function moDuongDan(link: string, nav: (to: string) => void): void {
  if (/^https?:\/\//i.test(link)) window.open(link, '_blank', 'noopener');
  else nav(link);
}

export function ChuongThongBao() {
  const nav = useNavigate();
  return <NotificationBell call={thongBaoCall} onOpenLink={(link) => moDuongDan(link, nav)} />;
}
