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
