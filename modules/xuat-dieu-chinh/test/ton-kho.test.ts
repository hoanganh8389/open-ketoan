// [2026-12-04 05:17 PM Võ Hoàng] NGHIEM-THU — NT-BH-093: test thuần quy tắc tồn xuất điều chỉnh như màn bán (đóng góp)
import { describe, expect, it } from 'vitest';
import { includesUnassigned, overStock, saleWarehouse, type Line } from '../api/domain/phieu.js';

const wh = (code: string, isDefault = false, isPromo = false) => ({ code, name: code, isDefault, isPromo });
const line = (sku: string, qty: number): Line => ({
  lineKey: 'L1', sku, name: sku, baseUnit: 'Hộp', unit: 'Hộp', unitRatio: 1, unitQty: qty, qty, unitPrice: 0, taxCode: null, taxRate: 0,
  amountBeforeTax: 0, taxAmount: 0, amount: 0,
});

describe('NT-BH-093 — tồn xuất điều chỉnh như màn bán', () => {
  it('T2 kho bán theo quy tắc pos: kho mặc định; không có thì kho đang dùng duy nhất; nhiều kho không mặc định → không chọn (kể cả kho quà đứng đầu)', () => {
    expect(saleWarehouse([wh('CN02-KKM', false, true), wh('CN02-K1', true)])).toBe('CN02-K1');
    expect(saleWarehouse([wh('CN02-K1')])).toBe('CN02-K1');
    expect(saleWarehouse([wh('CN02-KKM', false, true), wh('CN02-K1')])).toBe('');
    expect(saleWarehouse([])).toBe('');
  });

  it('T1 dòng sổ không mã kho chỉ cộng vào kho bán; kho quà / kho khác chỉ đúng mã kho; chưa xác định kho bán → không cộng', () => {
    expect(includesUnassigned('CN02-K1', 'CN02-K1')).toBe(true);
    expect(includesUnassigned('CN02-KKM', 'CN02-K1')).toBe(false);
    expect(includesUnassigned('CN02-K1', '')).toBe(false);
    expect(includesUnassigned('', '')).toBe(false);
  });

  it('kiểm vượt tồn theo tồn đã cộng: 164 + 6 không mã kho = 170 → xuất 170 được, 171 báo vượt tồn; kho quà 47 → xuất 48 báo vượt tồn', () => {
    const sale = new Map([['100021001', 164 + 6]]);
    expect(overStock([line('100021001', 170)], sale, 'CN02-K1')).toEqual([]);
    const over = overStock([line('100021001', 171)], sale, 'CN02-K1');
    expect(over.map((f) => [f.code, f.field, f.title])).toEqual([['XDC_OVER_STOCK', 'lines[0].qty', 'CN02-K1 chỉ còn 170 Hộp 100021001, phiếu cần 171']]);
    expect(overStock([line('QUA01', 48)], new Map([['QUA01', 47]]), 'CN02-KKM').map((f) => f.code)).toEqual(['XDC_OVER_STOCK']);
  });
});
