// [2026-12-24 05:13 PM kiennt] NT-HT-007 — hồ sơ và "Lưu đăng nhập": nhớ email, đăng nhập tạm hết khi đóng app (đóng góp)
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { VAI_TRO, docEmail, docVaiTro, hetDangNhapTam, luuVaiTro, sauDangNhap, truocDangNhap } from './vaiTro';
import { CHU_DI_DONG } from './messages';

const kho = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() };
};
beforeEach(() => { vi.stubGlobal('localStorage', kho()); vi.stubGlobal('sessionStorage', kho()); });
afterAll(() => vi.unstubAllGlobals());

describe('NT-HT-007 — hồ sơ và lưu đăng nhập', () => {
  it('chưa chọn hồ sơ ⇒ không có; chọn rồi thì nhớ; giá trị lạ bỏ qua', () => {
    expect(docVaiTro()).toBeUndefined();
    luuVaiTro('ksnb');
    expect(docVaiTro()?.ma).toBe('ksnb');
    localStorage.setItem('dd-ho-so', 'la');
    expect(docVaiTro()).toBeUndefined();
    for (const v of VAI_TRO) { expect(CHU_DI_DONG.vi).toHaveProperty([v.ten]); expect(CHU_DI_DONG.vi).toHaveProperty([v.moTa]); }
  });
  it('tích Lưu đăng nhập ⇒ nhớ email, đóng app mở lại vẫn đăng nhập', () => {
    sauDangNhap('a@b.vn', true);
    sessionStorage.clear();
    expect([docEmail(), hetDangNhapTam()]).toEqual(['a@b.vn', false]);
  });
  it('bỏ tích ⇒ quên email; tải lại trang vẫn dùng tiếp, đóng app mở lại thì hết', () => {
    sauDangNhap('a@b.vn', true);
    sauDangNhap('a@b.vn', false);
    expect([docEmail(), hetDangNhapTam()]).toEqual(['', false]);
    sessionStorage.clear();
    expect(hetDangNhapTam()).toBe(true);
    truocDangNhap();
    expect(hetDangNhapTam()).toBe(false);
  });
});
