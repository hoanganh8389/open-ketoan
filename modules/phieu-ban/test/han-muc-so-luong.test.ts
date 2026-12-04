// [2026-12-04 03:41 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: phiếu bán BH10 chặn hết hạn mức số lượng quà / hàng được giảm lúc duyệt (đóng góp)
import { describe, expect, it } from 'vitest';
import { limitLinesOf, limitShortMessage } from '../api/service.js';

describe('NT-BH-088 — phiếu bán BH10: hạn mức số lượng quà / hàng được giảm', () => {
  it('chỉ gửi dòng quà và dòng được giảm có chương trình (SL + ĐVT để module pos quy ĐVT nhỏ nhất)', () => {
    expect(limitLinesOf([
      { policyRef: { key: 'KM-Q' }, sku: 'QUA', unit: 'Cái', qty: 2, isGift: true },
      { policyRef: { key: 'KM-D' }, sku: 'SUA', unit: 'Thùng', qty: 1, discount: 50_000 },
      { policyRef: { key: 'KM-D' }, sku: 'SUA', unit: 'Hộp', qty: 3, discount: 0 },
      { sku: 'SUA', unit: 'Hộp', qty: 1, discount: 10_000 },
      { policyRef: { key: 'KM-Q' }, sku: 'QUA', qty: 0, isGift: true },
    ])).toEqual([
      { key: 'KM-Q', sku: 'QUA', unit: 'Cái', qty: 2, isGift: true },
      { key: 'KM-D', sku: 'SUA', unit: 'Thùng', qty: 1, discount: 50_000 },
    ]);
  });
  it('câu báo hết hạn mức số lượng', () => {
    expect(limitShortMessage([{ policyKey: 'KM-Q', kind: 'gift', remaining: 1, need: 2 }, { policyKey: 'KM-D', kind: 'discountQty', remaining: 0, need: 24 }], 'CN01'))
      .toBe('Chương trình khuyến mại hết hạn mức số lượng ở CN01: KM-Q — SL quà tặng còn 1, phiếu 2; KM-D — SL hàng được giảm còn 0, phiếu 24 — giảm số quà / số hàng được giảm tới phần còn lại hoặc bỏ khuyến mại đó rồi duyệt lại');
  });
});
