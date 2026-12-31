// [2026-12-24 02:37 PM kiennt] NT-HT-007 — hình nét của app điện thoại gom một chỗ, đúng nét bản vẽ (đóng góp)
import type { ReactNode } from 'react';

const NET = {
  ve: <path d="M15 18l-6-6 6-6" />,
  toi: <path d="M9 6l6 6-6 6" />,
  xuong: <path d="M6 9l6 6 6-6" />,
  'mui-ten': <path d="M5 12h14M13 6l6 6-6 6" />,
  tich: <path d="M5 12l5 5 9-10" />,
  tim: <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></>,
  quet: <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M11 8v8M15 8v8M18 8v8" />,
  mat: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  'cua-hang': <><path d="M3 9l1.5-5h15L21 9" /><path d="M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z" /><path d="M5 13v8h14v-8" /><path d="M10 21v-5h4v5" /></>,
  den: <path d="M9 2h6v5l-2 3v11h-2V10L9 7z" />,
  'trang-chu': <path d="M3 11l9-8 9 8v10H3z" />,
  phieu: <><path d="M7 3h10v18H7z" /><path d="M10 8h4M10 12h4M10 16h2" /></>,
  nguoi: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  'xem-ton': <><path d="M21 8l-9-5-9 5 9 5 9-5z" /><path d="M3 8v8l9 5 9-5V8" /><path d="M12 13v8" /></>,
  'nhap-mua': <><path d="M12 3v12M7 10l5 5 5-5" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></>,
  'dieu-chuyen': <path d="M7 7h13l-4-4M17 17H4l4 4" />,
  'gia-ban': <><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" /><circle cx="7.5" cy="7.5" r="1.5" /></>,
  ctkm: <path d="M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7z" />,
  // [2026-12-31 11:25 AM kiennt] NT-HT-007 — hình của màn Kiểm kê (đóng góp)
  'kiem-ke': <><path d="M9 4H6a1 1 0 0 0-1 1v15h14V5a1 1 0 0 0-1-1h-3" /><path d="M9 3h6v4H9zM9 14l2 2 4-4" /></>,
  'may-anh': <><path d="M4 8h3l2-3h6l2 3h3v12H4z" /><circle cx="12" cy="13.5" r="3.5" /></>,
  'danh-sach': <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  bot: <path d="M5 12h14" />,
  them: <path d="M12 5v14M5 12h14" />,
  // [2026-12-24 03:39 PM kiennt] NT-HT-007 — hình nút của Safari ở trang cài app (đóng góp)
  'chia-se': <><path d="M12 15V3M8 7l4-4 4 4" /><path d="M8 10H5v11h14V10h-3" /></>,
  'ba-cham': <path d="M5.5 12h.01M12 12h.01M18.5 12h.01" strokeWidth={3.5} strokeLinecap="round" />,
  'them-mh': <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" /></>,
  // [2026-12-24 05:02 PM kiennt] NT-HT-007 — hình hồ sơ ở màn chọn trước đăng nhập (đóng góp)
  so: <><path d="M5 3h14v18H5z" /><path d="M9 3v18M12 8h4M12 12h4" /></>,
  'may-tinh': <><path d="M5 3h14v18H5z" /><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2" /></>,
  'quay-hang': <><path d="M4 10v11h16V10" /><path d="M3 10l2-6h14l2 6z" /><path d="M9 21v-6h6v6" /></>,
  khien: <><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></>,
  'mui-xuong': <path d="M12 4v16M5 13l7 7 7-7" />,
} satisfies Record<string, ReactNode>;

export type TenHinh = keyof typeof NET;

export function HinhVe({ k, co = 22, net = 2 }: { k: TenHinh; co?: number; net?: number }) {
  return (
    <svg width={co} height={co} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={net} aria-hidden="true">{NET[k]}</svg>
  );
}
