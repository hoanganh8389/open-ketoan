// [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-144: khuôn sale.promo.combo@2 — Combo giá cố định nhiều bộ, phân bổ xuống dòng thật; combo@1 giữ nguyên (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comboV2Vectors, saleComboV2 } from '../src/modules/system/rule-contracts/sale-promo-v2.js';
import { comboVectors, saleCombo } from '../src/modules/system/rule-contracts/sale-promo.js';
import { getRuleContract, RULE_CONTRACTS, type AnyRuleContract } from '../src/modules/system/rule-contracts/index.js';
import { skusOf } from '../../../modules/pos/api/domain/promo.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

type Vec = { name: string; params: unknown; input: { lines: object[]; context?: Record<string, unknown> }; output: Record<string, unknown> };
const vs = (x: unknown) => x as Vec[];
const run = (c: AnyRuleContract, v: Vec) => c.evaluate(c.params.parse(v.params), v.input);
const byName = (start: string) => vs(comboV2Vectors).find((v) => v.name.startsWith(start))!;
const paths = (p: unknown) => saleComboV2.publishChecks(saleComboV2.params.parse(p)).map((x) => x.path);
const BO = { code: 'BO1', name: 'Bộ 1', price: 100_000, items: [{ sku: 'A', qty: 1 }, { sku: 'B', qty: 1 }] };

describe('NT-BH-144 — hàm thuần', () => {
  it('T1: đăng ký khuôn combo@2 miền sale; vector V1–V7 đúng số §4; tổng giảm = Σ dòng', () => {
    expect(RULE_CONTRACTS).toContain(saleComboV2);
    expect(getRuleContract('sale.promo.combo@2')).toBe(saleComboV2);
    expect(saleComboV2.domain).toBe('sale');
    expect(saleComboV2.describe().vectors).toBe(comboV2Vectors);
    for (const v of vs(comboV2Vectors)) {
      const o = run(saleComboV2, v) as { total: number; discounts: { amount: number }[] };
      expect(o, v.name).toEqual(v.output);
      expect(o.total, v.name).toBe(o.discounts.reduce((s, d) => s + d.amount, 0));
      expect(saleComboV2.publishChecks(saleComboV2.params.parse(v.params)), v.name).toEqual([]);
    }
    // Khách trả = tiền giỏ − giảm.
    const tra = (start: string) => { const v = byName(start); const o = run(saleComboV2, v) as { total: number };
      return (v.input.lines as { qty: number; price: number }[]).reduce((s, l) => s + Math.round(l.qty * l.price), 0) - o.total; };
    expect(['NT-BH-144 V1', 'NT-BH-144 V2', 'NT-BH-144 V3', 'NT-BH-144 V4', 'NT-BH-144 V5', 'NT-BH-144 V6', 'NT-BH-144 V7'].map(tra))
      .toEqual([200_000, 207_200, 232_800, 436_000, 476_000, 265_000, 240_000]);
  });

  it('V3 / V7: không thành bộ → lý do rõ (thiếu 20 g; giá bộ cao hơn giá lẻ)', () => {
    expect((run(saleComboV2, byName('NT-BH-144 V3')) as { blocked: string }).blocked).toContain('thiếu 0,02 Kg THIT');
    expect((run(saleComboV2, byName('NT-BH-144 V7')) as { blocked: string }).blocked).toContain('không thấp hơn giá lẻ 240.000');
  });

  it('explain: bảng khuyến mại / bill in "Combo <tên bộ> × <số bộ>: −<giảm>"', () => {
    const v = byName('NT-BH-144 V1');
    expect(saleComboV2.explain(saleComboV2.params.parse(v.params), run(saleComboV2, v) as never)).toBe('Combo Bí đỏ + thịt 500 g × 1: −40.000');
  });

  it('T2: kiểm phát hành — trùng mã bộ, một mã hai lần trong bộ, giá bộ 0', () => {
    expect(paths({ bundles: [BO, { ...BO, code: 'bo1' }] })).toEqual(['bundles.1.code']);
    expect(paths({ bundles: [{ ...BO, items: [{ sku: 'A', qty: 1 }, { sku: 'A', qty: 2 }] }] })).toEqual(['bundles.0.items']);
    expect(paths({ bundles: [{ ...BO, price: 0 }] })).toEqual(['bundles.0.price']);
    expect(saleComboV2.params.safeParse({ bundles: [] }).success).toBe(false);
  });

  it('T8: BH18 kiểm trùng — skusOf thấy mọi mã của các bộ', () => {
    expect(skusOf('sale.promo.combo@2', { bundles: [BO, { ...BO, code: 'BO2', items: [{ sku: 'B', qty: 1 }, { sku: 'C', qty: 0.5 }] }] })?.sort()).toEqual(['A', 'B', 'C']);
  });

  it('T9: combo@1 cũ tính như trước', () => {
    expect(getRuleContract('sale.promo.combo@1')).toBe(saleCombo);
    for (const v of vs(comboVectors)) expect(run(saleCombo, v), v.name).toEqual(v.output);
  });
});

describe('NT-BH-144 — qua endpoint', () => {
  let ctx: TestCtx;
  beforeAll(async () => { ctx = await setupTenant(); });
  afterAll(async () => { await ctx.app.close(); });

  it('phát hành combo@2 hai bộ; evaluate giỏ V6 ra đúng như hàm thuần, explain nêu cả hai bộ', async () => {
    const v = byName('NT-BH-144 V6');
    const pub = await call(ctx, 'POST', '/api/v1/policies', { key: 'COMBO-144', ruleContract: 'sale.promo.combo@2', params: v.params, effectiveFrom: '2026-01-01', reason: 'NT-BH-144' });
    expect(pub.status, JSON.stringify(pub.body)).toBe(201);
    const ev = await call(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: '2026-06-15', lines: v.input.lines, policies: [{ key: 'COMBO-144' }] });
    expect(ev.status, JSON.stringify(ev.body)).toBe(200);
    expect(ev.body.data.discounts.map((x: { lineKey: string; amount: number }) => [x.lineKey, x.amount])).toEqual([['bi', 14_286], ['thit', 30_000], ['hanh', 714]]);
    expect(ev.body.data.applied[0].explain).toBe('Combo Bí đỏ + thịt 500 g × 1: −40.000; Bí đỏ + hành 200 g × 1: −5.000');
  });

  it('phát hành sai (trùng mã bộ) → VALIDATION_ERROR', async () => {
    const r = await call(ctx, 'POST', '/api/v1/policies', { key: 'COMBO-144-SAI', ruleContract: 'sale.promo.combo@2', effectiveFrom: '2026-01-01', reason: 'thử',
      params: { bundles: [BO, { ...BO }] } });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(r.body.error)).toContain('bundles.1.code');
  });
});
