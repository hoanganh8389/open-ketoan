// [2026-12-18 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-133: khuôn pool_combo@2 chỉ áp một cách tính (`only`); requireCustomer ở tham số chung (đóng góp)
import { describe, expect, it } from 'vitest';
import { evaluatePoolCombo, poolComboParams, salePoolCombo } from '../src/modules/system/rule-contracts/sale-promo-v2.js';
import { orderDiscountParams } from '../src/modules/system/rule-contracts/sale-promo.js';

const L = (lineKey: string, sku: string, qty: number, price: number) => ({ lineKey, sku, qty, price });
const P = { skus: ['A', 'B', 'C'], qtyTiers: [{ min: 2, pct: 10 }], combo: { minDistinct: 2, pct: 20 } };

describe('NT-BH-133 — pool_combo@2 `only`', () => {
  const lines = [L('a', 'A', 3, 100_000), L('b', 'B', 1, 50_000)];
  it('3 A + 1 B: vắng only = combo 20 % cả hai; qty = chỉ A 10 %; combo = 20 %', () => {
    expect(evaluatePoolCombo(poolComboParams.parse(P), { lines }).total).toBe(70_000);
    expect(evaluatePoolCombo(poolComboParams.parse({ ...P, only: 'qty' }), { lines }).discounts).toEqual([{ lineKey: 'a', sku: 'A', qty: 3, amount: 30_000 }]);
    expect(evaluatePoolCombo(poolComboParams.parse({ ...P, only: 'combo' }), { lines }).total).toBe(70_000);
  });
  it('chỉ combo, chưa đủ mã khác nhau → không giảm dù đạt bậc số lượng', () => {
    const r = evaluatePoolCombo(poolComboParams.parse({ ...P, only: 'combo' }), { lines: [L('a', 'A', 3, 100_000)] });
    expect([r.total, r.blocked]).toEqual([0, 'mới 1 mã khác nhau, cần 2']);
  });
  it('phát hành: only = qty thiếu bậc / only = combo thiếu combo → lỗi', () => {
    const msgs = (p: unknown) => salePoolCombo.publishChecks!(poolComboParams.parse(p)).map((x) => x.message).join(' ');
    expect(msgs({ skus: ['A', 'B'], combo: { minDistinct: 2, pct: 20 }, only: 'qty' })).toContain('chỉ theo số lượng');
    expect(msgs({ skus: ['A', 'B'], qtyTiers: [{ min: 2, pct: 10 }], only: 'combo' })).toContain('chỉ theo combo');
  });
});

describe('NT-BH-133 — requireCustomer', () => {
  it('khuôn @2 và voucher @1 nhận đúng các trường, từ chối trường lạ / rỗng', () => {
    expect(poolComboParams.safeParse({ ...P, requireCustomer: ['phone', 'email'] }).success).toBe(true);
    expect(poolComboParams.safeParse({ ...P, requireCustomer: ['cccd'] }).success).toBe(false);
    expect(poolComboParams.safeParse({ ...P, requireCustomer: [] }).success).toBe(false);
    expect(orderDiscountParams.safeParse({ tiers: [{ minOrder: 0, pct: 10 }], requireCustomer: ['phone', 'taxCode'] }).success).toBe(true);
  });
});
