// [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-144: khuôn sale.promo.combo@2 — Combo giá cố định nhiều bộ, phân bổ xuống dòng thật; combo@1 giữ nguyên (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comboV2Vectors, saleComboV2 } from '../src/modules/system/rule-contracts/sale-promo-v2.js';
import { comboVectors, saleCombo } from '../src/modules/system/rule-contracts/sale-promo.js';
import { getRuleContract, RULE_CONTRACTS, type AnyRuleContract } from '../src/modules/system/rule-contracts/index.js';
import { skusOf } from '../../../modules/pos/api/domain/promo.js';
import { db } from '../src/db/client.js';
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
    expect((run(saleComboV2, byName('NT-BH-144 V3')) as { blocked: string }).blocked).toBe('Thiếu 0,02 kg THIT để thành bộ Bí đỏ + thịt 500 g');
    expect((run(saleComboV2, byName('NT-BH-144 V7')) as { blocked: string }).blocked).toContain('không thấp hơn giá lẻ 240.000');
  });

  it('explain: bảng khuyến mại / bill in "<tên bộ như khai> × <số bộ>: −<giảm>" (chốt 26/12: không thêm chữ Combo)', () => {
    const v = byName('NT-BH-144 V1');
    expect(saleComboV2.explain(saleComboV2.params.parse(v.params), run(saleComboV2, v) as never)).toBe('Bí đỏ + thịt 500 g × 1: −40.000');
  });

  // [2026-12-25 08:48 AM Võ Hoàng] NGHIEM-THU — NT-BH-144 chốt 25/12 B2–B5 (đóng góp)
  it('B2: 3 khoai + 3 miến, tối đa 1 bộ → SL được giảm (discounts[].qty) = 1 + 1 = 2, không phải 6; 0,52 kg → 500 g', () => {
    const o = run(saleComboV2, byName('NT-BH-144 B2')) as { discounts: { qty: number }[] };
    expect(o.discounts.reduce((s, d) => s + d.qty, 0)).toBe(2);
    expect((run(saleComboV2, byName('NT-BH-144 V2')) as { discounts: { lineKey: string; qty: number }[] }).discounts.find((d) => d.lineKey === 'thit')!.qty).toBe(500);
  });

  it('B3: lý do theo tên + ĐVT ("Thiếu 0,02 kg Thịt ba chỉ"); hàng đã vào bộ trước → "(đã vào bộ …)", không báo thiếu trơn', () => {
    expect((run(saleComboV2, byName('NT-BH-144 B3: lý do')) as { blocked: string }).blocked).toBe('Thiếu 0,02 kg Thịt ba chỉ để thành bộ Bí đỏ + thịt 500 g');
    const o = run(saleComboV2, byName('NT-BH-144 B3/B4')) as { detail: { reasons: string[] } };
    expect(o.detail.reasons).toEqual(['Thiếu 1 quả Bí đỏ (đã vào bộ Bí đỏ + thịt 500 g) để thành bộ Bí đỏ + hành 200 g']);
  });

  it('B4: đã có bộ áp, explain vẫn nối lý do bộ chưa thành (máy bán hiện "thiếu X để thành bộ")', () => {
    const v = byName('NT-BH-144 B3/B4');
    expect(saleComboV2.explain(saleComboV2.params.parse(v.params), run(saleComboV2, v) as never))
      .toBe('Bí đỏ + thịt 500 g × 1: −40.000 · Thiếu 1 quả Bí đỏ (đã vào bộ Bí đỏ + thịt 500 g) để thành bộ Bí đỏ + hành 200 g');
    const w = byName('NT-BH-144: bộ 1 thiếu');
    expect(saleComboV2.explain(saleComboV2.params.parse(w.params), run(saleComboV2, w) as never))
      .toBe('Bí đỏ + hành 200 g × 1: −5.000 · Thiếu 0,5 kg THIT để thành bộ Bí đỏ + thịt 500 g');
  });

  it('B5: mặc định áp riêng; trần NĐ81 theo cả bộ — 300.000 bán 160.000 → trả 160.000; bán 120.000 → kẹp còn trả 150.000 kèm lý do; Miễn trần → 120.000', () => {
    expect(saleComboV2.params.parse({ bundles: [BO] }).exclusive).toBe(true);
    expect(saleComboV2.params.parse({ bundles: [BO], exclusive: false }).exclusive).toBe(false);
    expect(saleComboV2.params.parse({ bundles: [BO] }).legalCapPct).toBe(50);
    const tra = (start: string) => { const v = byName(start); return 300_000 - (run(saleComboV2, v) as { total: number }).total; };
    expect(tra('NT-BH-144 B5: bộ giá lẻ 300.000 bán 160.000')).toBe(160_000);
    expect(tra('NT-BH-144 B5: bộ giá lẻ 300.000 bán 120.000')).toBe(150_000);
    expect(tra('NT-BH-144 B5: như trên, chương trình Miễn trần')).toBe(120_000);
    const v = byName('NT-BH-144 B5: bộ giá lẻ 300.000 bán 120.000');
    expect(saleComboV2.explain(saleComboV2.params.parse(v.params), run(saleComboV2, v) as never))
      .toBe('Bộ A + B × 1: −150.000 (trần khuyến mại 50 % giá lẻ 300.000: khách trả 150.000, chưa được giá bộ 120.000)');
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
    expect(ev.body.data.applied[0].explain).toBe('Bí đỏ + thịt 500 g × 1: −40.000; Bí đỏ + hành 200 g × 1: −5.000');
  });

  it('B3 qua evaluate: bộ tính tra tên + ĐVT gốc ở danh mục → "Thiếu 0,02 kg Thịt ba chỉ để thành bộ …"', async () => {
    const tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await db.insertInto('products').values([{ tenant_id: tenantId, sku: 'B3-BI', name: 'Bí đỏ', unit: 'Quả' }, { tenant_id: tenantId, sku: 'B3-THIT', name: 'Thịt ba chỉ', unit: 'Gam' }]).execute();
    const pub = await call(ctx, 'POST', '/api/v1/policies', { key: 'COMBO-144-B3', ruleContract: 'sale.promo.combo@2', effectiveFrom: '2026-01-01', reason: 'NT-BH-144 B3',
      params: { bundles: [{ code: 'BT', name: 'Bí + thịt', price: 200_000, items: [{ sku: 'B3-BI', qty: 1 }, { sku: 'B3-THIT', qty: 0.5, unit: { name: 'Kg', ratio: 1000 } }] }] } });
    expect(pub.status, JSON.stringify(pub.body)).toBe(201);
    const ev = await call(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: '2026-06-15', policies: [{ key: 'COMBO-144-B3' }],
      lines: [{ lineKey: 'bi', sku: 'B3-BI', qty: 1, price: 60_000 }, { lineKey: 'thit', sku: 'B3-THIT', qty: 480, price: 360 }] });
    expect(ev.status, JSON.stringify(ev.body)).toBe(200);
    expect(ev.body.data.skipped[0].reason).toBe('Combo giá cố định: Thiếu 0,02 kg Thịt ba chỉ để thành bộ Bí + thịt');
  });

  it('B5 qua evaluate: combo áp riêng (mặc định) — chương trình giảm 10 % cùng mã tính sau không chồng; bộ 300.000 → 160.000 khách trả đúng 160.000, không bị Core kẹp theo dòng', async () => {
    const pub = await call(ctx, 'POST', '/api/v1/policies', { key: 'COMBO-144-B5', ruleContract: 'sale.promo.combo@2', effectiveFrom: '2026-01-01', reason: 'NT-BH-144 B5',
      params: { priority: 10, bundles: [{ code: 'AB', name: 'Bộ A + B', price: 160_000, items: [{ sku: 'B5-A', qty: 1 }, { sku: 'B5-B', qty: 1 }] }] } });
    expect(pub.status, JSON.stringify(pub.body)).toBe(201);
    const pct = await call(ctx, 'POST', '/api/v1/policies', { key: 'GIAM-144-B5', ruleContract: 'sale.promo.price_lines@2', effectiveFrom: '2026-01-01', reason: 'NT-BH-144 B5',
      params: { lines: [{ sku: 'B5-A', pct: 10 }, { sku: 'B5-B', pct: 10 }] } });
    expect(pct.status, JSON.stringify(pct.body)).toBe(201);
    const lines = [{ lineKey: 'a', sku: 'B5-A', qty: 1, price: 200_000 }, { lineKey: 'b', sku: 'B5-B', qty: 1, price: 100_000 }];
    const ev = await call(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: '2026-06-15', lines, policies: [{ key: 'COMBO-144-B5' }, { key: 'GIAM-144-B5' }] });
    expect(ev.status, JSON.stringify(ev.body)).toBe(200);
    const d = ev.body.data as { discounts: { lineKey: string; amount: number; policyRef: { key: string } }[]; capped?: unknown; skipped: { key: string; reason: string }[] };
    expect(d.discounts.map((x) => [x.policyRef.key, x.lineKey, x.amount])).toEqual([['COMBO-144-B5', 'a', 93_334], ['COMBO-144-B5', 'b', 46_666]]);
    expect(300_000 - d.discounts.reduce((s, x) => s + x.amount, 0)).toBe(160_000);
    expect(d.capped).toBeUndefined();
    expect(d.skipped.find((x) => x.key === 'GIAM-144-B5')?.reason).toContain('áp riêng COMBO-144-B5');
  });

  it('phát hành sai (trùng mã bộ) → VALIDATION_ERROR', async () => {
    const r = await call(ctx, 'POST', '/api/v1/policies', { key: 'COMBO-144-SAI', ruleContract: 'sale.promo.combo@2', effectiveFrom: '2026-01-01', reason: 'thử',
      params: { bundles: [BO, { ...BO }] } });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(r.body.error)).toContain('bundles.1.code');
  });
});
