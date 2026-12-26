// [2026-12-24 02:20 PM kiennt] NT-HT-007 — GĐ1: khoá bộ tạo mã QR (số mẫu của chuẩn) và nhận diện máy / trình duyệt ở trang cài app (đóng góp)
import { describe, expect, it } from 'vitest';
import { bitDinhDang, suaLoi, taoMaQr } from './maQr';
import { duongDanCaiApp, iosKhongSafari, kieuSafari, laAndroid, laIos, tachTenNut, trinhDuyetTrongApp } from './caiApp';

describe('NT-HT-007 — mã QR của đường dẫn cài app', () => {
  it('Reed–Solomon khớp ví dụ "HELLO WORLD" 1-M của chuẩn', () => {
    const duLieu = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(suaLoi(duLieu, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });

  it('thông tin định dạng mức M khớp bảng của chuẩn', () => {
    expect(bitDinhDang(0)).toBe(0b101010000010010);
    expect(bitDinhDang(1)).toBe(0b101000100100101);
    expect(bitDinhDang(2)).toBe(0b101111001111100);
    expect(bitDinhDang(5)).toBe(0b100000011001110);
    expect(bitDinhDang(7)).toBe(0b100101010100000);
  });

  it('chọn phiên bản theo độ dài; quá phiên bản 6 thì trả null', () => {
    expect(taoMaQr('A')!.length).toBe(21);
    expect(taoMaQr('https://ketoan.otchuong.com/m/cai-dat?dv=otchuong')!.length).toBe(33);
    expect(taoMaQr('x'.repeat(106))!.length).toBe(41);
    expect(taoMaQr('x'.repeat(107))).toBeNull();
  });

  it('có đủ ba mẫu định vị 7×7', () => {
    const m = taoMaQr('https://ketoan.otchuong.com/m/cai-dat?dv=otchuong')!;
    const n = m.length;
    for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]] as const) {
      expect(m[r0]!.slice(c0, c0 + 7).every(Boolean)).toBe(true);
      expect(m[r0 + 3]![c0 + 3]).toBe(true);
      expect(m[r0 + 1]![c0 + 1]).toBe(false);
    }
  });
});

describe('NT-HT-007 — trang cài app nhận ra máy', () => {
  const ZALO = 'Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 Zalo android/12100';
  const FB = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/445.0]';
  const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
  const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1';
  const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A156E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';

  it('mở trong Zalo / Facebook ⇒ báo tên ứng dụng để hướng dẫn mở bằng trình duyệt', () => {
    expect(trinhDuyetTrongApp(ZALO)).toBe('Zalo');
    expect(trinhDuyetTrongApp(FB)).toBe('Facebook');
    expect(trinhDuyetTrongApp(SAFARI)).toBeNull();
    expect(trinhDuyetTrongApp(CHROME_ANDROID)).toBeNull();
  });

  it('iPhone Safari / iPhone Chrome / Android', () => {
    expect([laIos(SAFARI), iosKhongSafari(SAFARI)]).toEqual([true, false]);
    expect([laIos(CHROME_IOS), iosKhongSafari(CHROME_IOS)]).toEqual([true, true]);
    expect([laAndroid(CHROME_ANDROID), laIos(CHROME_ANDROID)]).toEqual([true, false]);
  });

  // [2026-12-24 03:39 PM kiennt] NT-HT-007 — hướng dẫn iPhone theo bản Safari, tên nút hai thứ tiếng (đóng góp)
  it('Safari 26 nằm trong nút ⋯, bản trước có sẵn ở thanh dưới, không chắc thì chỉ cả hai', () => {
    const SAFARI_26 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
    expect(kieuSafari(SAFARI_26)).toBe('moi');
    expect(kieuSafari(SAFARI)).toBe('cu');
    expect(kieuSafari(SAFARI_26.replace('iPhone;', 'iPad;').replace('iPhone OS', 'OS'))).toBe('ca-hai');
    expect(kieuSafari(SAFARI.replace('Version/17.2 ', ''))).toBe('ca-hai');
    expect(kieuSafari(CHROME_IOS)).toBe('ca-hai');
  });

  it('tách tên nút và tên tiếng Anh trong câu', () => {
    expect(tachTenNut('Bấm **⋯**, chọn **Chia sẻ|Share**.')).toEqual([
      { chu: 'Bấm ', nut: false }, { chu: '⋯', nut: true }, { chu: ', chọn ', nut: false }, { chu: 'Chia sẻ', nut: true, anh: 'Share' }, { chu: '.', nut: false },
    ]);
  });

  it('đường dẫn cài app kèm mã đơn vị', () => {
    expect(duongDanCaiApp('https://ketoan.otchuong.com', 'otchuong')).toBe('https://ketoan.otchuong.com/m/cai-dat?dv=otchuong');
    expect(duongDanCaiApp('https://ketoan.otchuong.com')).toBe('https://ketoan.otchuong.com/m/cai-dat');
  });
});
