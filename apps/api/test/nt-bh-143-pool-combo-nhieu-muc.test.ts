// [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-143: khuôn sale.promo.pool_combo@3 — nhiều mức combo / số lượng, giảm % hoặc tiền mỗi sản phẩm; @2 giữ nguyên (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { poolComboV3Vectors, poolComboVectors, salePoolCombo, salePoolComboV3 } from '../src/modules/system/rule-contracts/sale-promo-v2.js';
import { getRuleContract, RULE_CONTRACTS, type AnyRuleContract } from '../src/modules/system/rule-contracts/index.js';
import { skusOf } from '../../../modules/pos/api/domain/promo.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

type Vec = { name: string; params: unknown; input: { lines: object[]; context?: Record<string, unknown> }; output: Record<string, unknown> };
const vs = (x: unknown) => x as Vec[];
const run = (c: AnyRuleContract, v: Vec) => c.evaluate(c.params.parse(v.params), v.input);
const paths = (p: unknown) => salePoolComboV3.publishChecks(salePoolComboV3.params.parse(p)).map((x) => x.path);

describe('NT-BH-143 — hàm thuần', () => {
  it('T1: đăng ký khuôn @3 miền sale; vector V1–V6, V8, V9, T8 ra đúng số ở §4; kiểm phát hành sạch', () => {
    expect(RULE_CONTRACTS).toContain(salePoolComboV3);
    expect(getRuleContract('sale.promo.pool_combo@3')).toBe(salePoolComboV3);
    expect(salePoolComboV3.domain).toBe('sale');
    expect(salePoolComboV3.describe().vectors).toBe(poolComboV3Vectors);
    for (const v of vs(poolComboV3Vectors)) {
      expect(run(salePoolComboV3, v), v.name).toEqual(v.output);
      expect(salePoolComboV3.publishChecks(salePoolComboV3.params.parse(v.params)), v.name).toEqual([]);
    }
    const total = (start: string) => (run(salePoolComboV3, vs(poolComboV3Vectors).find((v) => v.name.startsWith(start))!) as { total: number }).total;
    expect(['NT-BH-143 V1', 'NT-BH-143 V2', 'NT-BH-143 V3', 'NT-BH-143 V4', 'NT-BH-143 V5', 'NT-BH-143 V6', 'NT-BH-143 V8', 'NT-BH-143 V9'].map(total))
      .toEqual([7_500, 24_000, 30_000, 48_000, 40_000, 30_000, 120_000, 0]);
  });

  it('T8: hàng cân phải đủ đúng mức tối thiểu — 1,6 kg áp, 1,49 kg không (không dung sai)', () => {
    const t8 = vs(poolComboV3Vectors).filter((v) => v.name.startsWith('NT-BH-143 T8'));
    expect(t8.map((v) => (run(salePoolComboV3, v) as { total: number }).total)).toEqual([16_000, 0]);
  });

  it('T2: kiểm phát hành — dòng vừa % vừa đ, mức không tăng dần, minDistinct > số mã, không mức nào', () => {
    expect(paths({ skus: ['A', 'B'], qtyTiers: [{ min: 2, pct: 10, amountPerUnit: 5_000 }] })).toEqual(['qtyTiers.0']);
    expect(paths({ skus: ['A', 'B'], qtyTiers: [{ min: 2 }] })).toEqual(['qtyTiers.0']);
    expect(paths({ skus: ['A', 'B', 'C'], comboTiers: [{ minDistinct: 3, pct: 10 }, { minDistinct: 2, pct: 5 }] })).toEqual(['comboTiers.1']);
    expect(paths({ skus: ['A', 'B'], comboTiers: [{ minDistinct: 3, pct: 10 }] })).toEqual(['comboTiers.0']);
    expect(paths({ skus: ['A', 'B'] })).toEqual(['comboTiers']);
    expect(paths({ skus: ['A', 'B'], comboTiers: [{ minDistinct: 2, pct: 10 }], only: 'qty' })).toEqual(['qtyTiers']);
    expect(salePoolComboV3.params.safeParse({ skus: ['A'], qtyTiers: [{ min: 1, pct: 101 }] }).success).toBe(false);
  });

  it('T3: khuôn @2 (V7) chạy như trước — combo 2 mã 20 %, bậc 2 cái 10 %, 1 A + 1 B → 30.000', () => {
    expect(getRuleContract('sale.promo.pool_combo@2')).toBe(salePoolCombo);
    for (const v of vs(poolComboVectors)) expect(run(salePoolCombo, v), v.name).toEqual(v.output);
    expect((run(salePoolCombo, vs(poolComboVectors)[0]!) as { total: number }).total).toBe(30_000);
  });

  it('explain: combo → "Combo N mã"; theo số lượng → nêu mức', () => {
    const v2 = vs(poolComboV3Vectors)[1]!;
    expect(salePoolComboV3.explain(salePoolComboV3.params.parse(v2.params), run(salePoolComboV3, v2) as never)).toContain('Combo 3 mã');
    const v3 = vs(poolComboV3Vectors)[2]!;
    expect(salePoolComboV3.explain(salePoolComboV3.params.parse(v3.params), run(salePoolComboV3, v3) as never)).toContain('theo số lượng');
  });

  it('T6: BH18 kiểm trùng — skusOf thấy mã của pool @3', () => {
    expect(skusOf('sale.promo.pool_combo@3', { skus: ['A', 'B'], qtyTiers: [], comboTiers: [] })).toEqual(['A', 'B']);
  });
});

describe('NT-BH-143 — qua endpoint', () => {
  let ctx: TestCtx;
  beforeAll(async () => { ctx = await setupTenant(); });
  afterAll(async () => { await ctx.app.close(); });

  it('T4 (máy chủ): mã đã phát hành @2, bản 2 cùng mã ghi @3 — Core nhận; tính theo khuôn của bản', async () => {
    const lines = [{ lineKey: 'a', sku: 'A', qty: 1, price: 100_000 }, { lineKey: 'b', sku: 'B', qty: 1, price: 50_000 }];
    const p2 = { skus: ['A', 'B'], qtyTiers: [{ min: 2, pct: 10 }], combo: { minDistinct: 2, pct: 20 } };
    const r1 = await call(ctx, 'POST', '/api/v1/policies', { key: 'POOL-143', ruleContract: 'sale.promo.pool_combo@2', params: p2, effectiveFrom: '2026-01-01', reason: 'NT-BH-143 bản @2' });
    expect(r1.status, JSON.stringify(r1.body)).toBe(201);
    const e1 = await call(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: '2026-03-01', lines, policies: [{ key: 'POOL-143' }] });
    expect(e1.body.data.discounts.map((x: { amount: number }) => x.amount)).toEqual([20_000, 10_000]);
    const p3 = { skus: ['A', 'B'], qtyTiers: [{ min: 2, pct: 10 }], comboTiers: [{ minDistinct: 2, amountPerUnit: 6_000 }] };
    const r2 = await call(ctx, 'POST', '/api/v1/policies', { key: 'POOL-143', ruleContract: 'sale.promo.pool_combo@3', params: p3, effectiveFrom: '2026-06-01', reason: 'NT-BH-143 bản @3' });
    expect(r2.status, JSON.stringify(r2.body)).toBe(201);
    const e2 = await call(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: '2026-06-15', lines, policies: [{ key: 'POOL-143' }] });
    expect(e2.status, JSON.stringify(e2.body)).toBe(200);
    expect(e2.body.data.discounts.map((x: { amount: number }) => x.amount)).toEqual([6_000, 6_000]);
    expect(e2.body.data.applied[0].explain).toContain('Combo 2 mã');
    // Ngày trước bản 2 vẫn tính theo @2.
    const e3 = await call(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: '2026-03-01', lines, policies: [{ key: 'POOL-143' }] });
    expect(e3.body.data.discounts.map((x: { amount: number }) => x.amount)).toEqual([20_000, 10_000]);
    // Đọc nội dung theo ngày trả khuôn của BẢN (form BH18 mở / dừng theo khuôn này).
    const g = await call(ctx, 'GET', '/api/v1/policies?domain=sale&key=POOL-143&at=2026-06-15');
    expect(g.body.data.items.find((x: { policyKey: string }) => x.policyKey === 'POOL-143').ruleContract).toBe('sale.promo.pool_combo@3');
  });

  it('T2 (máy chủ): phát hành @3 sai (mức có cả % và đ) → VALIDATION_ERROR, chỉ rõ trường', async () => {
    const r = await call(ctx, 'POST', '/api/v1/policies', { key: 'POOL-143-SAI', ruleContract: 'sale.promo.pool_combo@3', effectiveFrom: '2026-01-01', reason: 'thử',
      params: { skus: ['A', 'B'], comboTiers: [{ minDistinct: 2, pct: 5, amountPerUnit: 5_000 }] } });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(r.body.error)).toContain('comboTiers.0');
  });
});
