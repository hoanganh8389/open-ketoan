// [2026-12-23 02:23 PM kiennt] NT-KHO-020 — Lấy số tồn không đè dòng từ nhiệm vụ kiểm kê (đóng góp)
import { describe, expect, it } from 'vitest';
import { ghepSoTon, type KkLine } from './api';

const l = (lineKey: string, sku: string, lotNo: string, bookQty: number, countedQty: number, more: Partial<KkLine> = {}): KkLine =>
  ({ lineKey, sku, name: sku, unit: 'Hộp', lotNo, bookQty, countedQty, poorQty: 0, lostQty: 0, ...more });

describe('ghepSoTon', () => {
  it('dòng từ nhiệm vụ kiểm kê giữ tồn chụp + số đếm, không thêm dòng lô của mã đó', () => {
    const out = ghepSoTon([l('SP01', 'SP01', '', 13, 12)], [l('L1', 'SP01', 'A', 6, 0), l('L2', 'SP01', '', 5, 0), l('L3', 'SP02', 'B', 4, 0)]);
    expect(out.map((x) => [x.sku, x.lotNo, x.bookQty, x.countedQty])).toEqual([['SP01', '', 13, 12], ['SP02', 'B', 4, 4]]);
  });
  it('dòng theo lô: thay tồn mới, giữ số đếm; dòng thêm tay giữ lại', () => {
    const out = ghepSoTon([l('L1', 'SP01', 'A', 10, 9, { note: 'x' }), l('T1', 'SP09', 'Z', 0, 2, { newLot: true })], [l('L1', 'SP01', 'A', 8, 0)]);
    expect(out.map((x) => [x.sku, x.lotNo, x.bookQty, x.countedQty, x.note])).toEqual([['SP01', 'A', 8, 9, 'x'], ['SP09', 'Z', 0, 2, undefined]]);
  });
});
