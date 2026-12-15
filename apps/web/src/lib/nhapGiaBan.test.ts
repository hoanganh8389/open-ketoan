// [2026-12-14 09:30 PM Võ Hoàng] NGHIEM-THU — NT-DM-025: dòng tổng hợp mã chưa khai của trình nhập đơn giá DM14 (đóng góp)
import { describe, expect, it } from 'vitest';
import { nhapGiaBan } from './nhapExcelDanhMuc';
import type { NhapDong } from './nhapExcel';

const dong = (row: number, sku: string, unit: string, errors: string[]): NhapDong => ({ row, key: `${sku} / ${unit}`, action: errors.length ? 'error' : 'update', errors, values: { sku, unit } });

describe('NT-DM-025 — tổng hợp mã chưa khai khi nhập Excel đơn giá', () => {
  it('gom mã chưa có ở DM10 và mã thiếu ĐVT, không lặp, bỏ dòng hợp lệ / lỗi khác', () => {
    const tong = nhapGiaBan('BGCTY', 'Bảng giá công ty').tongHopLoi!([
      dong(2, 'MOI-01', 'Hộp', ['Chưa có mã hàng MOI-01 trong DM10 — khai mã ở DM10 rồi tải lại tệp']),
      dong(3, 'MOI-01', 'Thùng', ['Chưa có mã hàng MOI-01 trong DM10 — khai mã ở DM10 rồi tải lại tệp']),
      dong(4, 'MOI-02', 'Hộp', ['Chưa có mã hàng MOI-02 trong DM10 — khai mã ở DM10 rồi tải lại tệp']),
      dong(5, 'A01', 'Thùng', ['ĐVT Thùng chưa khai cho mã A01 — mở mặt hàng ở DM10 bổ sung ĐVT rồi kiểm tra lại']),
      dong(6, 'A02', 'Hộp', ['Đơn giá "abc" không hợp lệ (số ≥ 0)']),
      dong(7, 'A03', 'Hộp', []),
    ]);
    expect(tong.map((n) => n.ma)).toEqual([['MOI-01', 'MOI-02'], ['A01 / Thùng']]);
  });
});
