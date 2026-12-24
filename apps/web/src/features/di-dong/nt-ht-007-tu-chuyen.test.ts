// [2026-12-24 11:38 AM kiennt] NT-HT-007 — GĐ3: tự chuyển điện thoại sang /m — chỉ trang chủ / đăng nhập, không iPad, nhớ Bản máy tính (đóng góp)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { KHOA_MAY_TINH, dichChuyen, laDienThoai, nhoBanMayTinh, type ThietBi } from './tuChuyen';

const IPHONE: ThietBi = { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', canhNgan: 390, camUng: true };
const ANDROID: ThietBi = { ua: 'Mozilla/5.0 (Linux; Android 15; SM-A556E) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', canhNgan: 412, camUng: true };
const IPAD: ThietBi = { ua: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15', canhNgan: 820, camUng: true };
const TAB_ANDROID: ThietBi = { ua: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', canhNgan: 800, camUng: true };
const MAY_TINH: ThietBi = { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', canhNgan: 900, camUng: false };

describe('NT-HT-007 GĐ3 — tự chuyển điện thoại sang /m', () => {
  it('nhận điện thoại theo trình duyệt hoặc cảm ứng màn nhỏ; iPad, máy tính bảng, máy tính thì không', () => {
    expect(laDienThoai(IPHONE)).toBe(true);
    expect(laDienThoai(ANDROID)).toBe(true);
    expect(laDienThoai({ ua: 'X', canhNgan: 360, camUng: true })).toBe(true);
    expect(laDienThoai(IPAD)).toBe(false);
    expect(laDienThoai(TAB_ANDROID)).toBe(false);
    expect(laDienThoai(MAY_TINH)).toBe(false);
    expect(laDienThoai({ ...MAY_TINH, canhNgan: 500 })).toBe(false);
  });
  it('chỉ trang chủ / đăng nhập; đường dẫn sâu giữ nguyên; đã chọn Bản máy tính thì thôi', () => {
    expect(dichChuyen('/', IPHONE, false)).toBe('/m');
    expect(dichChuyen('/dang-nhap', ANDROID, false)).toBe('/m/dang-nhap');
    expect(dichChuyen('/app/kho/chuyen-kho', IPHONE, false)).toBeNull();
    expect(dichChuyen('/', IPHONE, true)).toBeNull();
    expect(dichChuyen('/', IPAD, false)).toBeNull();
    expect(dichChuyen('/', MAY_TINH, false)).toBeNull();
  });
  // môi trường test không có localStorage: kho giả trong bộ nhớ
  const kho = new Map<string, string>();
  beforeAll(() => vi.stubGlobal('localStorage', { getItem: (k: string) => kho.get(k) ?? null, setItem: (k: string, v: string) => void kho.set(k, v), removeItem: (k: string) => void kho.delete(k) }));
  afterAll(() => vi.unstubAllGlobals());
  it('nhớ / bỏ nhớ Bản máy tính trên máy', () => {
    nhoBanMayTinh(true);
    expect(localStorage.getItem(KHOA_MAY_TINH)).toBe('1');
    nhoBanMayTinh(false);
    expect(localStorage.getItem(KHOA_MAY_TINH)).toBeNull();
  });
});
