// [2026-11-16 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-021: hàm thuần chặn bán quá tồn (đóng góp)
import { describe, expect, it } from 'vitest';
import { stockNeeds, stockShortMessage, stockShortages, typedShortages, typedStock } from '../api/domain/stock.js';

describe('NT-BH-021 — kiểm tồn máy bán (hàm thuần)', () => {
  it('cộng theo mã (4 + 3 = 7 > 5) → thiếu; đủ thì rỗng', () => {
    const need = stockNeeds([{ sku: 'A', qty: 4 }, { sku: 'A', qty: 3 }, { sku: 'B', qty: 2 }]);
    expect(need).toEqual(new Map([['A', 7], ['B', 2]]));
    expect(stockShortages(need, new Map([['A', 5], ['B', 2]]))).toEqual([{ sku: 'A', need: 7, have: 5 }]);
    expect(stockShortages(need, new Map([['A', 7], ['B', 9]]))).toEqual([]);
  });
  it('quy ĐVT: 1 thùng × 6 = 6 > 5; mã không có dòng sổ → tồn 0; dòng SL 0 bỏ qua', () => {
    expect(stockShortages(stockNeeds([{ sku: 'A', qty: 1 * 6 }]), new Map([['A', 5]]))).toEqual([{ sku: 'A', need: 6, have: 5 }]);
    expect(stockShortages(stockNeeds([{ sku: 'X', qty: 1 }, { sku: 'Y', qty: 0 }]), new Map())).toEqual([{ sku: 'X', need: 1, have: 0 }]);
  });
  it('số lẻ không sai vì dấu phẩy động; câu báo', () => {
    expect(stockShortages(stockNeeds([{ sku: 'A', qty: 0.1 }, { sku: 'A', qty: 0.2 }]), new Map([['A', 0.3]]))).toEqual([]);
    expect(stockShortMessage([{ sku: '11005100103', need: 7, have: 5 }], 'CN01')).toBe('Bán quá tồn: 11005100103 cần 7, tồn 5 ở CN01');
  });
});

// [2026-12-13 Võ Hoàng] NGHIEM-THU — NT-BH-122: tồn theo loại hoá đơn (đóng góp)
describe('NT-BH-122 — hàng bán trừ tồn có hoá đơn, quà Z trừ tồn tổng', () => {
  const have = (x: Record<string, [number, number]>) => new Map(Object.entries(x).map(([k, [t, z]]) => [k, typedStock(t, z)] as const));

  it('tồn 10 (Z 6): bán 6 hộp thường → thiếu tồn có HĐ, kèm phần Z', () => {
    expect(typedShortages([{ sku: 'A', qty: 6 }], have({ A: [10, 6] }))).toEqual([{ sku: 'A', need: 6, have: 4, invoiced: true, z: 6 }]);
  });
  it('tồn 10 (Z 6): bán 4 hộp thường → đủ', () => {
    expect(typedShortages([{ sku: 'A', qty: 4 }], have({ A: [10, 6] }))).toEqual([]);
  });
  it('tồn 3 (Z 0): quà Z 1 + bán 2 → đủ; quà Z 1 + bán 3 → thiếu tồn tổng', () => {
    expect(typedShortages([{ sku: 'B', qty: 2 }, { sku: 'B', qty: 1, z: true }], have({ B: [3, 0] }))).toEqual([]);
    expect(typedShortages([{ sku: 'B', qty: 3 }, { sku: 'B', qty: 1, z: true }], have({ B: [3, 0] }))).toEqual([{ sku: 'B', need: 4, have: 3 }]);
  });
  it('quà Z trừ tồn tổng kể cả khi tồn Z = 0', () => {
    expect(typedShortages([{ sku: 'B', qty: 1, z: true }], have({ B: [3, 0] }))).toEqual([]);
  });
  it('phần Z âm (quà Z lấy từ hàng có HĐ) tính 0 — tồn có HĐ không vượt tồn tổng', () => {
    expect(typedStock(2, -1)).toEqual({ total: 2, z: 0, invoiced: 2 });
    expect(typedShortages([{ sku: 'B', qty: 3 }], have({ B: [2, -1] }))).toEqual([{ sku: 'B', need: 3, have: 2 }]);
  });
  it('mã không có dòng sổ → tồn 0', () => {
    expect(typedShortages([{ sku: 'C', qty: 1 }], new Map())).toEqual([{ sku: 'C', need: 1, have: 0 }]);
  });
  it('câu báo thiếu tồn có HĐ nói rõ phần không hoá đơn', () => {
    expect(stockShortMessage([{ sku: 'A', need: 6, have: 4, invoiced: true, z: 6 }], 'CN01'))
      .toBe('Bán quá tồn: A cần 6, tồn có hoá đơn 4 (còn 6 không hoá đơn — hàng bán phải có hoá đơn đầu vào) ở CN01');
  });
});
