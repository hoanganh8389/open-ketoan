// [2026-12-21 11:56 PM Võ Hoàng] BL-22 — mục ghim lưu trên máy chủ (`ketoan.ui.pins`), đi theo tài khoản; bản ở máy khoá theo đơn vị × người, chỉ làm bộ đệm;
//   ghim cũ trên máy (trước BL-22) đẩy lên một lần (L2-C02) (đóng góp)
/**
 * Chức năng ghim lên thanh trên cùng (màn hay dùng như Sổ nhật ký chung, Sổ cái…).
 * Lưu trên máy chủ theo người dùng (đăng nhập máy khác vẫn thấy); bộ nhớ trình duyệt giữ bản đệm để vẽ ngay khi mở trang.
 * Menu trái và thanh trên dùng chung một danh sách.
 */
import { useCallback, useEffect, useState } from 'react';
import { chuCua, useAuth } from '@/lib/auth';
import { chonNguon, docMotLan, KHOA_GHIM, mayChu, nhoDaGhi, vuaTran } from '@/lib/tuy-chon-may-chu';

const EVENT = 'ketoan-pins';
/** Khoá bộ đệm trên máy: `ketoan.pins:<id đơn vị>:<id người dùng>`. */
const khoaMay = (chu: string | null) => (chu ? `ketoan.pins:${chu}` : null);
/** Khoá cũ (trước BL-22): theo người, chưa theo đơn vị. */
const khoaCu = (userId: string | undefined) => `ketoan.pins.${userId ?? 'guest'}`;

const laDs = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined);
const read = (key: string | null): string[] | undefined => {
  if (!key) return undefined;
  try { const raw = localStorage.getItem(key); return raw === null ? undefined : laDs(JSON.parse(raw)); } catch { return undefined; }
};
const ghiMay = (key: string | null, ds: string[]) => {
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify(ds)); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — máy chủ vẫn giữ ghim */ }
};
const boKhoaCu = (userId: string | undefined) => { try { localStorage.removeItem(khoaCu(userId)); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — không có gì để dọn */ } };
const guiMayChu = (ds: string[]) => {
  if (!vuaTran(ds)) return;
  void mayChu.ghi(KHOA_GHIM, ds).then(() => nhoDaGhi(KHOA_GHIM, ds), () => undefined); // nuot-loi: lỗi ghi đã vào khay Mã tra cứu (lib/api); bản ở máy còn, lần ghim sau ghi lại
};

export function usePins() {
  const { user } = useAuth();
  const key = khoaMay(user ? chuCua(user) : null);
  const docMay = useCallback(() => read(key) ?? read(khoaCu(user?.id)), [key, user?.id]);
  const [pins, setPins] = useState<string[]>(() => docMay() ?? []);

  useEffect(() => {
    setPins(docMay() ?? []);
    const sync = () => setPins(docMay() ?? []);
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    let live = true;
    // Máy chủ là nguồn chính; chưa có thì đẩy ghim cũ của máy lên một lần.
    if (key) void docMotLan(KHOA_GHIM).then((v) => {
      if (!live) return;
      const { gia, dayLen } = chonNguon(laDs(v), docMay(), (x) => x.length === 0);
      if (gia === undefined) return;
      ghiMay(key, gia);
      boKhoaCu(user?.id);
      setPins(gia);
      window.dispatchEvent(new Event(EVENT));
      if (dayLen) guiMayChu(gia);
    }, () => undefined); // nuot-loi: không đọc được máy chủ thì giữ bản ở máy, lỗi đã vào khay Mã tra cứu (lib/api)
    return () => { live = false; window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync); };
  }, [key, docMay]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useCallback((next: string[]) => {
    ghiMay(key, next);
    setPins(next);
    window.dispatchEvent(new Event(EVENT));
    if (key) guiMayChu(next);
  }, [key]);

  // Luôn đọc danh sách mới nhất trong máy (ghim liên tiếp nhiều mục, hoặc ghim ở thẻ trình duyệt khác).
  const toggle = useCallback((menuKey: string) => {
    const cur = docMay() ?? [];
    save(cur.includes(menuKey) ? cur.filter((k) => k !== menuKey) : [...cur, menuKey]);
  }, [docMay, save]);

  return { pins, toggle, isPinned: (k: string) => pins.includes(k) };
}
