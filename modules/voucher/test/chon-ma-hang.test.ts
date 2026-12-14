// [2026-12-14 08:55 AM khanhtd] NGHIEM-THU — BH21: test ô chọn nhiều mã hàng (ItemPicker từng dòng) — giá trị gửi giữ khuôn chuỗi mã cách dấu phẩy như ô gõ tay cũ (đóng góp)
import { describe, expect, it } from 'vitest';
// [2026-12-14 10:05 AM khanhtd] NGHIEM-THU — BH21: thêm test Import Excel, dòng trùng như BH18 (đóng góp)
import { chuoiMa, docDanExcel, ganMaVaoDong, tachMa, themTuExcel, trungDong } from '../web/screens/ChonNhieuMaHang';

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


describe('BH21 — Import Excel và dòng trùng (như BH18)', () => {
  it('lấy cột đầu mỗi dòng, bỏ dòng tiêu đề, bỏ dòng trống', () => {
    expect(docDanExcel('Mã SKU\tTên\n900001\tSữa\n\n900002;x\r\n')).toEqual(['900001', '900002']);
    expect(docDanExcel('SKU\n900003')).toEqual(['900003']);
    expect(docDanExcel('')).toEqual([]);
  });
  it('thêm sau các dòng đã có mã, bỏ dòng trống', () => {
    expect(themTuExcel(['900001', ''], ['900002', '900003'])).toEqual(['900001', '900002', '900003']);
  });
  it('đánh dấu trùng từ lần xuất hiện thứ hai', () => {
    const r = ['900001', '900002', '900001', ''];
    expect([0, 1, 2, 3].map((i) => trungDong(r, i))).toEqual([false, false, true, false]);
  });
});
