// [2026-12-24 11:05 AM kiennt] NT-HT-007 — GĐ1: nút "Cài app ra màn hình chính" (Android: lời mời của trình duyệt; iPhone: hướng dẫn thêm bằng tay) (đóng góp)
import { useEffect, useState, useSyncExternalStore } from 'react';

/** Lời mời cài của trình duyệt (Chrome Android) — chưa có trong kiểu DOM chuẩn. */
interface LoiMoiCai extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let loiMoi: LoiMoiCai | null = null;
const nghe = new Set<() => void>();
const bao = () => nghe.forEach((f) => f());
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); loiMoi = e as LoiMoiCai; bao(); });
  window.addEventListener('appinstalled', () => { loiMoi = null; bao(); });
}

const KHOA_DONG = 'ketoan.m.an-cai-app';

/** Đang chạy như app đã cài (mở từ màn hình chính). */
export function daCai(w: Pick<Window, 'matchMedia' | 'navigator'> = window): boolean {
  return w.matchMedia?.('(display-mode: standalone)').matches === true || (w.navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Máy iPhone / iPad (Safari không có lời mời cài — chỉ hướng dẫn thêm vào màn hình chính). */
export function laIos(ua: string): boolean {
  return /iphone|ipad|ipod/i.test(ua);
}

/** Máy Android. */
export function laAndroid(ua: string): boolean {
  return /android/i.test(ua);
}

/** Đang mở trong trình duyệt nhúng của ứng dụng chat / mạng xã hội (không cài được app) — trả tên ứng dụng, null nếu không. */
export function trinhDuyetTrongApp(ua: string): string | null {
  if (/zalo/i.test(ua)) return 'Zalo';
  if (/messenger|FB_IAB\/MESSENGER/i.test(ua)) return 'Messenger';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook';
  if (/instagram/i.test(ua)) return 'Instagram';
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return 'TikTok';
  if (/\bLine\//i.test(ua)) return 'LINE';
  return null;
}

/** iPhone mà không phải Safari (Chrome / Firefox / Edge trên iOS): hướng dẫn mở bằng Safari. */
export function iosKhongSafari(ua: string): boolean {
  return laIos(ua) && /CriOS|FxiOS|EdgiOS/i.test(ua);
}

// [2026-12-24 03:39 PM kiennt] NT-HT-007 — hướng dẫn iPhone theo bản Safari và tên nút hai thứ tiếng (đóng góp)
/** Cách tới nút Chia sẻ trên iPhone: 'moi' = Safari 26 trở lên (nằm trong nút ⋯), 'cu' = Safari trước đó (có sẵn ở thanh dưới),
 *  'ca-hai' = không chắc (iPad, trình duyệt không ghi phiên bản). Đọc số Version/ của Safari: từ bản 26 chuỗi "iPhone OS" đứng yên ở 18. */
export function kieuSafari(ua: string): 'moi' | 'cu' | 'ca-hai' {
  const ban = /iphone|ipod/i.test(ua) && !iosKhongSafari(ua) ? /Version\/(\d+)/.exec(ua) : null;
  if (!ban) return 'ca-hai';
  return Number(ban[1]) >= 26 ? 'moi' : 'cu';
}

/** Tách câu hướng dẫn có tên nút viết **tên** hoặc **tên|tên tiếng Anh** thành từng đoạn. */
export function tachTenNut(cau: string): { chu: string; nut: boolean; anh?: string }[] {
  return cau.split(/\*\*(.+?)\*\*/).map((x, i) => {
    if (i % 2 === 0) return { chu: x, nut: false };
    const [chu = '', anh] = x.split('|');
    return anh ? { chu, nut: true, anh } : { chu, nut: true };
  }).filter((d) => d.chu !== '');
}

/** Đường dẫn trang cài app, kèm mã đơn vị để điện thoại điền sẵn khi đăng nhập. */
export function duongDanCaiApp(origin: string, maDonVi?: string): string {
  return `${origin}/m/cai-dat${maDonVi ? `?dv=${encodeURIComponent(maDonVi)}` : ''}`;
}

export function useCaiApp(): { hien: boolean; ios: boolean; coNut: boolean; cai: () => void; dong: () => void } {
  const coLoiMoi = useSyncExternalStore((f) => { nghe.add(f); return () => { nghe.delete(f); }; }, () => loiMoi !== null, () => false);
  const [daDong, setDaDong] = useState(() => { try { return localStorage.getItem(KHOA_DONG) === '1'; } catch { return false; } });
  const [ios, setIos] = useState(false);
  useEffect(() => { setIos(laIos(navigator.userAgent)); }, []);
  const dong = () => {
    setDaDong(true);
    try { localStorage.setItem(KHOA_DONG, '1'); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — lần sau thẻ hiện lại */ }
  };
  const cai = () => {
    const e = loiMoi;
    if (!e) return;
    void e.prompt().then(() => e.userChoice).then(() => { loiMoi = null; bao(); });
  };
  const hien = !daDong && !daCai() && (coLoiMoi || ios);
  return { hien, ios, coNut: coLoiMoi, cai, dong };
}
