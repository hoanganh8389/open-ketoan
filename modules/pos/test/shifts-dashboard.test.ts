// [2026-12-05 08:39 AM Võ Hoàng] NGHIEM-THU — NT-BH-094 S3: "Giảm KM" của bảng điều hành = tổng tiền giảm khuyến mại của đơn trong kỳ (đóng góp)
import { describe, expect, it } from 'vitest';
import { promoDiscountOf } from '../api/shifts.js';

describe('NT-BH-094 S3 — Giảm KM ở bảng điều hành', () => {
  it('đơn giảm KM 50.000đ → 50.000', () => {
    expect(promoDiscountOf([{ status: 'completed', lines: [{ policyRef: { key: 'KM-TA' }, promoDiscount: 50_000 }] }])).toBe(50_000);
  });
  it('cộng mọi dòng có chương trình, gồm bill Z; bỏ dòng quà, dòng không chương trình, đơn chưa hoàn tất / huỷ', () => {
    expect(promoDiscountOf([
      { status: 'completed', lines: [
        { policyRef: { key: 'KM-TA' }, promoDiscount: 22_000 },
        { policyRef: { key: 'CT-SUA' }, isGift: true, promoDiscount: 330_000 },
        { promoDiscount: 9_000 },
        {},
      ], zBill: { lines: [{ policyRef: { key: 'KM-TA' }, promoDiscount: '11000' }] } },
      { status: 'completed', lines: [{ policyRef: { key: 'KM-TA' }, promoDiscount: 33_000 }] },
      { status: 'cancelled', lines: [{ policyRef: { key: 'KM-TA' }, promoDiscount: 44_000 }] },
      { status: 'awaiting_payment', lines: [{ policyRef: { key: 'KM-TA' }, promoDiscount: 55_000 }] },
    ])).toBe(66_000);
  });
  it('làm tròn đồng (roundMoney), không đơn → 0', () => {
    expect(promoDiscountOf([{ status: 'completed', lines: [{ policyRef: { key: 'A' }, promoDiscount: 0.1 }, { policyRef: { key: 'A' }, promoDiscount: 0.2 }] }])).toBe(0);
    expect(promoDiscountOf([{ status: 'completed', lines: [{ policyRef: { key: 'A' }, promoDiscount: 1000.4 }, { policyRef: { key: 'A' }, promoDiscount: 0.2 }] }])).toBe(1001);
    expect(promoDiscountOf([])).toBe(0);
  });
});
