// [2026-12-25 08:48 AM Võ Hoàng] NGHIEM-THU — NT-BH-144 chốt 25/12 B2: hạn mức "SL hàng được giảm" của combo giá cố định đếm theo phần hàng thuộc bộ đã áp
// (Core trả discounts[].qty = SL thuộc bộ; máy bán gửi promoQty = số đó), không đếm cả dòng (đóng góp)
import { describe, expect, it } from 'vitest';
import { limitShorts, promoQtyOf, qtyUsesOf, stateOf, type LimitRow } from '../api/domain/promo-limits.js';

const ref = { key: 'COMBO-KM' };

describe('NT-BH-144 B2 — hạn mức SL hàng được giảm theo bộ', () => {
  it('3 khoai + 3 miến chỉ thành 1 bộ: Core trả SL được giảm 1 + 1; module pos đếm 2 (không phải 6)', () => {
    // Core (vector "NT-BH-144 B2" của khuôn combo@2, apps/api) trả discounts: khoai qty 1 / 9.000, miến qty 1 / 9.000; máy bán gửi promoQty = discounts[].qty.
    const core = [{ lineKey: 'k', qty: 1, amount: 9_000 }, { lineKey: 'm', qty: 1, amount: 9_000 }];
    const lines = core.map((d) => ({ policyRef: ref, unitQty: 3, unitRatio: 1, promoDiscount: d.amount, promoQty: d.qty }));
    expect(qtyUsesOf(lines).get('COMBO-KM')).toEqual({ gift: 0, discountQty: 2 });
    // Máy cũ không gửi promoQty → đếm cả dòng (6): phía an toàn, không đếm thiếu.
    expect(qtyUsesOf(lines.map(({ promoQty: _q, ...l }) => l)).get('COMBO-KM')).toEqual({ gift: 0, discountQty: 6 });
  });

  it('còn 3 đơn vị, đơn 1 bộ (2 đơn vị) → nhận; đơn 2 bộ (4 đơn vị) → vượt, báo còn 3', () => {
    const rows: LimitRow[] = [{ branch: '@tong', giftMax: null, discountQtyMax: 10, budget: null }];
    const st = stateOf('COMBO-KM', rows, 'CN01', { total: { gift: 0, discountQty: 7 }, shop: { gift: 0, discountQty: 7 } });
    expect(st.discountQty.remaining).toBe(3);
    expect(limitShorts([st], new Map([['COMBO-KM', { gift: 0, discountQty: 2 }]]))).toEqual([]);
    expect(limitShorts([st], new Map([['COMBO-KM', { gift: 0, discountQty: 4 }]]))[0]).toMatchObject({ policyKey: 'COMBO-KM', kind: 'discountQty', remaining: 3, need: 4 });
  });

  it('dòng mang combo (bill combo) mà thiếu promoQty → máy chủ đếm Σ SL thuộc bộ của chính chương trình; có promoQty thì theo promoQty', () => {
    const combo = [{ key: 'COMBO-KM', code: 'KM', name: 'Khoai + miến', times: 1, qty: 1 }, { key: 'KHAC', code: 'X', name: 'X', times: 1, qty: 2 }];
    expect(promoQtyOf({ policyRef: ref, combo })).toBe(1);
    expect(promoQtyOf({ policyRef: ref, combo, promoQty: 0.5 })).toBe(0.5);
    expect(promoQtyOf({ policyRef: ref })).toBeUndefined();
    const lines = [{ policyRef: ref, unitQty: 3, promoDiscount: 9_000, combo }, { policyRef: ref, unitQty: 3, promoDiscount: 9_000, combo }]
      .map((l) => ({ ...l, promoQty: promoQtyOf(l) }));
    expect(qtyUsesOf(lines).get('COMBO-KM')).toEqual({ gift: 0, discountQty: 2 });
  });
});
