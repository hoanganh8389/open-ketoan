// [2026-12-24 11:19 AM kiennt] NT-HT-007 — GĐ3: Giá bán trên điện thoại — chọn bảng của shop, dòng theo đơn vị chính, đọc giá gõ tay, thân lệnh có expected (đóng góp)
import { describe, expect, it } from 'vitest';
import { bangCuaShop, docGia, dongTheoMa, donViCuaMa, locDongGia, thanGhiGia, type BangGia, type DongGia } from './giaBan';

const bang = (code: string, x: Partial<BangGia> = {}): BangGia => ({ code, name: code, isCompany: false, isAuto: false, isActive: true, branchCodes: [], ...x });
const dong = (sku: string, unit: string, price: number | null, x: Partial<DongGia> = {}): DongGia => ({ sku, name: `Sữa ${sku}`, unit, ratio: 1, isDefault: false, price, ...x });

describe('NT-HT-007 GĐ3 — Giá bán: chọn bảng giá', () => {
  it('bảng gắn chi nhánh đang làm (bảng tay trước bảng tự động); không có thì bảng công ty', () => {
    const ds = [bang('CTY', { isCompany: true }), bang('AUTO', { isAuto: true, branchCodes: ['07001'] }), bang('BG', { branchCodes: ['07001', '07002'] }), bang('NGUNG', { isActive: false, branchCodes: ['07001'] })];
    expect(bangCuaShop(ds, '07001')?.code).toBe('BG');
    expect(bangCuaShop(ds, 'HN')?.code).toBe('CTY');
    expect(bangCuaShop([bang('X')], 'HN')).toBeNull();
  });
});

describe('NT-HT-007 GĐ3 — Giá bán: dòng hàng', () => {
  const rows = [dong('A', 'Thùng', 1_000_000, { ratio: 24 }), dong('A', 'Lon', 45_000, { isDefault: true }), dong('B', 'Hộp', null), dong('C', 'Lon', 1, { isActive: false })];

  it('mỗi mã một dòng theo đơn vị chính; bỏ mã ngừng dùng', () => {
    expect(dongTheoMa(rows).map((r) => `${r.sku}:${r.unit}`)).toEqual(['A:Lon', 'B:Hộp']);
  });

  it('đơn vị của một mã: đơn vị chính trước', () => {
    expect(donViCuaMa(rows, 'A').map((r) => r.unit)).toEqual(['Lon', 'Thùng']);
  });

  it('lọc theo đầu mã hoặc tên không dấu', () => {
    expect(locDongGia(dongTheoMa(rows), 'b').map((r) => r.sku)).toEqual(['B']);
    expect(locDongGia(dongTheoMa(rows), 'sua a').map((r) => r.sku)).toEqual(['A']);
  });
});

describe('NT-HT-007 GĐ3 — Giá bán: ghi giá như DM14', () => {
  it('đọc giá gõ có dấu phân nghìn; âm / chữ / rỗng ⇒ null (lệch chuẩn #8)', () => {
    expect(docGia('900.000')).toBe(900000);
    expect(docGia('1 250 000')).toBe(1250000);
    expect(docGia('-5')).toBeNull();
    expect(docGia('abc')).toBeNull();
    expect(docGia('')).toBeNull();
  });

  it('thân lệnh: một ô, kèm giá lúc mở (chưa có giá ⇒ null), nguồn sua-gia', () => {
    expect(thanGhiGia(dong('A', 'Lon', 45_000), 47_000)).toEqual({ rows: [{ sku: 'A', unit: 'Lon', price: 47_000, expected: 45_000 }], source: 'sua-gia' });
    expect(thanGhiGia(dong('B', 'Hộp', null), 10_000).rows[0]!.expected).toBeNull();
  });
});
