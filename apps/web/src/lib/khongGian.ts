// [2026-12-26 11:54 AM Nguyễn Văn Thủy] HT12-CHUAN — KHÔNG GIAN LÀM VIỆC trên máy: các vai trò đang chọn (đơn vị × người dùng); lib/api.ts gửi header
//   `x-ketoan-khong-gian`, máy chủ chỉ giữ quyền của các vai trò đó (chỉ thu hẹp). Trống = đủ quyền. Đổi tạm để xem / thử, quyền thật không đổi (đóng góp)
import { useSyncExternalStore } from 'react';

const KEY = 'ketoan.khongGian';
let scope = '';
const listeners = new Set<() => void>();
const readMap = (): Record<string, string[]> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string[]>; } catch { return {}; } };
let cache: { scope: string; raw: string | null; val: string[] } = { scope: '', raw: null, val: [] };

export const khongGian = {
  /** Khung lưu: đơn vị + người dùng đang đăng nhập (AppLayout gọi khi vào, như chi nhánh làm việc). */
  setScope(s: string) { if (s !== scope) { scope = s; queueMicrotask(() => listeners.forEach((l) => l())); } },
  /** Mã các vai trò đang chọn ([] = đủ quyền). Trả cùng một mảng khi không đổi (useSyncExternalStore). */
  get(): string[] {
    let raw: string | null = null;
    try { raw = localStorage.getItem(KEY); } catch { raw = null; } // nuot-loi: trình duyệt chặn bộ nhớ — coi như đủ quyền
    if (cache.scope === scope && cache.raw === raw) return cache.val;
    cache = { scope, raw, val: scope ? readMap()[scope] ?? [] : [] };
    return cache.val;
  },
  set(ma: readonly string[]) {
    if (!scope) return;
    const m = readMap();
    if (ma.length) m[scope] = [...ma]; else delete m[scope];
    try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — chỉ mất phần ghi nhớ giao diện */ }
    listeners.forEach((l) => l());
  },
  /** Giá trị header (null = không gửi). */
  header(): string | null { const v = khongGian.get(); return v.length ? v.join(',') : null; },
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};

/** Các vai trò đang chọn làm không gian ([] = đủ quyền). */
export function useKhongGian(): string[] {
  return useSyncExternalStore(khongGian.subscribe, khongGian.get, () => []);
}
