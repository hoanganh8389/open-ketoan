// [2026-12-24 10:45 AM kiennt] NT-HT-007 — GĐ1: 5 ô trang chủ /m lấy quyền từ sổ màn (src/screens), chữ vùng didong, đăng ký service worker (đóng góp)
/**
 * ============================================================================================================================
 * KHUNG APP CỬA HÀNG TRÊN ĐIỆN THOẠI (/m)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Sáu ô trang chủ, mỗi ô trỏ về màn máy tính gốc trong sổ màn (src/screens) và nút cần có của màn đó. Ô hiện khi người dùng
 * có quyền của nút đó tại chi nhánh đang làm (cùng `can()` với bản máy tính) — không viết cứng mã quyền ở đây.
 * Ẩn ô chỉ để gọn: máy chủ vẫn kiểm quyền và chi nhánh từng lệnh.
 * ============================================================================================================================
 */
import { useMemo } from 'react';
import { makeT, useT, type ShellT } from '@bizcity/web-shell/i18n';
import { screenById } from '../../screens';
import { CHU_DI_DONG } from './messages';
import { CHU_KIEM_KE } from './kiemKeChu';

/** Gốc đường dẫn của app điện thoại. */
export const GOC_DI_DONG = '/m';

export type MaO = 'xem-ton' | 'nhap-mua' | 'dieu-chuyen' | 'gia-ban' | 'ctkm' | 'kiem-ke';

export interface ODiDong {
  ma: MaO;
  /** Khoá chữ vùng didong của tên ô. */
  ten: string;
  /** Màn máy tính gốc (id trong src/screens) và tên nút phải được bấm; nhiều cặp = có một là đủ. */
  can: { man: string; nut: string }[];
  /** Giai đoạn của phiếu NT-HT-007 làm màn này cho điện thoại. */
  giaiDoan: number;
}

// [2026-12-24 05:02 PM kiennt] NT-HT-007 — thứ tự ô theo thiết kế mới (Nhập mua đầu); người chỉ duyệt phiếu nhập cũng thấy ô Nhập mua để ghi sổ (đóng góp)
export const O_TRANG_CHU: readonly ODiDong[] = [
  { ma: 'nhap-mua', ten: 'o.nhap_mua', can: [{ man: 'mua-hang.chung-tu', nut: 'create' }, { man: 'mua-hang.chung-tu', nut: 'approve' }], giaiDoan: 3 },
  { ma: 'xem-ton', ten: 'o.xem_ton', can: [{ man: 'ke-toan.cn-bao-cao-nhap-xuat-ton', nut: 'read' }, { man: 'ke-toan.cn-bao-cao-ton-nhieu-kho', nut: 'read' }], giaiDoan: 2 },
  { ma: 'dieu-chuyen', ten: 'o.dieu_chuyen', can: [{ man: 'kho.chuyen-kho', nut: 'receive' }], giaiDoan: 4 },
  { ma: 'gia-ban', ten: 'o.gia_ban', can: [{ man: 'he-thong.bang-gia', nut: 'update' }], giaiDoan: 5 },
  { ma: 'ctkm', ten: 'o.ctkm', can: [{ man: 'pos.khuyen-mai', nut: 'read' }], giaiDoan: 6 },
  // [2026-12-31 11:25 AM kiennt] NT-HT-007 — ô Kiểm kê (KK03), hiện cho người có quyền đếm (đóng góp)
  { ma: 'kiem-ke', ten: 'o.kiem_ke', can: [{ man: 'kiem-ke-ksnb.dem', nut: 'create' }], giaiDoan: 8 },
];

/** Mã màn máy tính gốc của ô (MH11, ACC83…), theo sổ màn. */
export const maManGoc = (o: ODiDong): string => screenById(o.can[0]?.man ?? '')?.code ?? '';

/** Mã quyền của một cặp màn × nút theo sổ màn; màn / nút chưa khai ⇒ undefined (không cho hiện ô: thiếu khai là lỗi sổ màn). */
export function quyenCua(man: string, nut: string): string | undefined {
  return screenById(man)?.actions[nut]?.permission;
}

/** Ô người dùng được thấy, theo `can` của phiên (đã tính chi nhánh đang làm). */
export function oDuocThay(can: (p: string) => boolean, ds: readonly ODiDong[] = O_TRANG_CHU): ODiDong[] {
  return ds.filter((o) => o.can.some(({ man, nut }) => { const q = quyenCua(man, nut); return !!q && can(q); }));
}

/** Đường dẫn màn máy tính gốc của ô (màn đầu tiên người dùng được mở). */
export function duongDanMayTinh(o: ODiDong, can: (p: string) => boolean): string | undefined {
  const c = o.can.find(({ man, nut }) => { const q = quyenCua(man, nut); return !!q && can(q); }) ?? o.can[0];
  return c ? screenById(c.man)?.path : undefined;
}

/** Chữ vùng didong: bộ chung và bộ của màn Kiểm kê. */
export const CHU = { vi: { ...CHU_DI_DONG.vi, ...CHU_KIEM_KE.vi }, en: { ...CHU_DI_DONG.en, ...CHU_KIEM_KE.en } };

/** `t` của vùng didong theo ngôn ngữ đang chọn (bộ chữ để cạnh màn, không đăng ký ở i18n/chu.ts). */
export function useChuDiDong(): ShellT {
  const { locale } = useT();
  return useMemo(() => makeT(locale, { vi: { didong: CHU.vi }, en: { didong: CHU.en } }), [locale]);
}

/** Đường dẫn manifest và service worker của app (đặt trong public/m, phạm vi /m/). */
export const MANIFEST_DI_DONG = '/m/manifest.webmanifest';
export const SW_DI_DONG = '/m/sw.js';

/** Gắn manifest + màu thanh trên + biểu tượng iPhone vào trang (chỉ khi đang ở /m) và đăng ký service worker phạm vi /m/. */
export function ganApp(doc: Document = document, nav: Navigator = navigator): () => void {
  const them: HTMLElement[] = [];
  const gan = (tag: string, attrs: Record<string, string>) => {
    const el = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    el.setAttribute('data-di-dong', '1');
    doc.head.appendChild(el);
    them.push(el);
  };
  gan('link', { rel: 'manifest', href: MANIFEST_DI_DONG });
  gan('meta', { name: 'theme-color', content: '#1d4fa8' });
  gan('link', { rel: 'apple-touch-icon', href: '/m/icon-192.png' });
  gan('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
  if ('serviceWorker' in nav && window.isSecureContext) {
    // nuot-loi: không đăng ký được service worker thì app vẫn chạy như trang web thường (chỉ mất phần cài ra màn hình chính)
    nav.serviceWorker.register(SW_DI_DONG, { scope: `${GOC_DI_DONG}/` }).catch(() => undefined);
  }
  return () => { for (const el of them) el.remove(); };
}
