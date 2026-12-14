// [2026-12-14 08:55 AM khanhtd] NGHIEM-THU — BH21: test ô chọn nhiều mã hàng (ItemPicker từng dòng) — giá trị gửi giữ khuôn chuỗi mã cách dấu phẩy như ô gõ tay cũ (đóng góp)
import { describe, expect, it } from 'vitest';
import { chuoiMa, ganMaVaoDong, tachMa } from '../web/screens/ChonNhieuMaHang';

describe('BH21 — ô chọn nhiều mã hàng', () => {
  it('đọc chuỗi mã cũ (phẩy, chấm phẩy, dấu cách) thành từng dòng', () => {
    expect(tachMa('900001, 900002;900003  900004')).toEqual(['900001', '900002', '900003', '900004']);
    expect(tachMa('')).toEqual([]);
  });

  it('giá trị gửi: bỏ dòng trống, bỏ mã trùng, giữ thứ tự — toBody vẫn tách được như trước', () => {
    const v = chuoiMa(['900001', '', '900002', '900001']);
    expect(v).toBe('900001, 900002');
    expect(tachMa(v)).toEqual(['900001', '900002']);
    expect(chuoiMa([''])).toBe('');
  });

  it('chọn một mã ở dòng giữa: chỉ thay dòng đó', () => {
    expect(ganMaVaoDong(['900001', '', '900003'], 1, '900002')).toEqual(['900001', '900002', '900003']);
  });

  it('dán nhiều mã vào một dòng: dòng đó giữ mã đầu, các mã sau chèn ngay dưới', () => {
    expect(ganMaVaoDong(['900001', '', '900005'], 1, '900002, 900003;900004')).toEqual(['900001', '900002', '900003', '900004', '900005']);
  });

  it('xoá chữ trong ô: dòng còn lại là dòng trống, không mất dòng', () => {
    expect(ganMaVaoDong(['900001', '900002'], 0, '')).toEqual(['', '900002']);
  });
});
