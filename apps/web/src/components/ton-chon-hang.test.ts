// [2026-12-07 09:00 PM Võ Hoàng] Sửa BH10 — test ô chọn mã hàng: tồn theo chi nhánh của phiếu, bề rộng danh sách chừa thanh cuộn (đóng góp)
import { describe, expect, it } from 'vitest';
import { cotTon, rongBangChon } from './ton-chon-hang';

describe('cotTon — chi nhánh lấy tồn của ô chọn mã hàng', () => {
  it('ô gắn phiếu: theo chi nhánh đang chọn trên phiếu, không theo chi nhánh làm việc', () => {
    expect(cotTon('CN02', 'CN01')).toEqual({ branch: 'CN02', label: 'Tồn (CN02)', show: true });
  });
  it('đổi chi nhánh trên phiếu → đổi theo', () => {
    expect(cotTon('CN01', 'CN01').branch).toBe('CN01');
    expect(cotTon('CN03', 'CN01').branch).toBe('CN03');
  });
  it('phiếu chưa chọn chi nhánh: không hiện tồn của chi nhánh khác', () => {
    expect(cotTon('', 'CN01')).toEqual({ branch: undefined, label: 'Tồn (chưa chọn CN)', show: false });
    expect(cotTon('  ', 'CN01').show).toBe(false);
  });
  it('ô không gắn phiếu: chi nhánh làm việc, không có thì cộng mọi chi nhánh', () => {
    expect(cotTon(undefined, 'CN01')).toEqual({ branch: 'CN01', label: 'Tồn (CN01)', show: true });
    expect(cotTon(undefined, '')).toEqual({ branch: undefined, label: 'Tồn', show: true });
  });
});

describe('rongBangChon — bề rộng danh sách xổ', () => {
  it('Mã 110 + Tên 300 + ĐVT 70 + Tồn 90 + 3 khe + lề + viền + thanh cuộn', () => {
    expect(rongBangChon([{ width: 70 }, { width: 90 }], 300)).toBe(110 + 300 + 70 + 90 + 3 * 8 + 16 + 2 + 18);
  });
  it('rộng hơn tổng cột + lề dòng ít nhất bằng thanh cuộn (cột cuối không bị che)', () => {
    const noiDung = 110 + 300 + 160 + 3 * 8 + 16;
    expect(rongBangChon([{ width: 70 }, { width: 90 }], 300) - noiDung).toBeGreaterThanOrEqual(17);
  });
});
