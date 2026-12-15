// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100: test tích hợp chặn tặng thừa (máy bán), cảnh báo BH10 / dòng giá 0, nhật ký thay đổi CTKM (đóng góp)
/** NT-BH-100 — máy chủ tính lại quà: đơn có mạng tặng thừa → không nhận; mất mạng → nhận + chờ duyệt + cảnh báo; BH10 chỉ cảnh báo; nhật ký thay đổi CTKM. */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { dispatchOnce } from '@bizcity/platform/core/events';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const PB = fileURLToPath(new URL('../../../modules/phieu-ban/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json')) && existsSync(path.join(PB, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
let seq = 0;
const uuid = () => `0193a1b2-0000-7000-8000-${String(100_000_000 + ++seq).padStart(12, '0')}`;
type Ref = { key: string; version: number; hash: string };

describe.skipIf(!HAS)('NT-BH-100 — tặng thừa, dòng giá 0, nhật ký thay đổi CTKM', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const refs: Record<string, Ref> = {};
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-100-${++k}-${Date.now()}` }) },
  });
  const publish = async (key: string, ruleContract: string, params: unknown, effectiveFrom = vnDate(-1)) => {
    const r = await call(ctx, 'POST', '/api/v1/policies', { key, ruleContract, effectiveFrom, reason: `NT-BH-100 ${key}`, params });
    expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
  };
  const refOf = async (key: string, lines: { lineKey: string; sku: string; qty: number; price: number }[], giftChoice?: Record<string, string[]>) => {
    const ev = await call<{ data: { policyRefs: Ref[] } }>(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: TODAY, branchCode: 'CN01', lines, policies: [{ key }], ...(giftChoice ? { giftChoice } : {}) });
    expect(ev.status, JSON.stringify(ev.body)).toBe(200);
    const r = ev.body.data.policyRefs.find((x) => x.key === key)!;
    refs[key] = { key: r.key, version: r.version, hash: r.hash };
    return refs[key]!;
  };
  const order = (key: string, buy: { sku: string; qty: number; price: number }, gifts: { sku: string; qty: number }[], extra: Record<string, unknown> = {}) => {
    const total = buy.qty * buy.price;
    return {
      id: uuid(), branchCode: 'CN01', businessDate: TODAY, shiftId: `ngay-${TODAY}`, exportReasonCode: 'XBA', customer: { retail: true },
      lines: [
        { lineId: 'l1', sku: buy.sku, unitName: 'Hộp', unitQty: buy.qty, clientUnitPrice: buy.price },
        ...gifts.map((g, i) => ({ lineId: `g${i + 1}`, sku: g.sku, unitName: 'Hộp', unitQty: g.qty, clientUnitPrice: 0, isGift: true, policyRef: { key, version: refs[key]!.version, line: 'gift' } })),
      ],
      promotionSelections: [], payment: { mode: 'cash', cashGiven: total }, clientTotal: total, coreVersion: '0.1.0', promotionsVersion: '', policyRefs: [refs[key]!], ...extra,
    };
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await runModuleMigrations('phieu-ban', path.join(PB, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-100', trx as never); });
    app = await buildApp();
    const products = [['SUA100', 'Sữa 100'], ['QUA100', 'Quà 100'], ['SUA101', 'Sữa chọn quà'], ['Q1', 'Quà 1'], ['Q2', 'Quà 2'], ['SUA102', 'Sữa tổng đơn'], ['QUA102', 'Quà tổng đơn'], ['HANG0', 'Hàng 0đ']];
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: products.map(([sku, name]) => ({ sku, name, unit: 'Hộp' })) })).status).toBeLessThan(300);
    for (const [sku] of products) expect((await call(ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: 'R08' })).status).toBe(200);
    expect((await call(ctx, 'POST', '/api/v1/partners', { code: 'KH100', name: 'Khách 100' })).status).toBeLessThan(300);
    await nhapTon(ctx, 'CN01', products.map(([sku]) => [sku!, 1000, 'Hộp'] as [string, number, string]));
    await khaiGia(tenantId, [['SUA100', 'Hộp', 100_000], ['SUA101', 'Hộp', 100_000], ['SUA102', 'Hộp', 100_000], ['HANG0', 'Hộp', 0]]);
    await publish('KM100', 'sale.promo.buy_x_get_y@2', { buy: { items: [{ sku: 'SUA100', qty: 2 }], mode: 'each' }, get: { options: [{ sku: 'QUA100', qty: 1 }], choose: 1 }, repeat: true });
    await publish('KM100C', 'sale.promo.buy_x_get_y@2', { buy: { items: [{ sku: 'SUA101', qty: 1 }], mode: 'each' }, get: { options: [{ sku: 'Q1', qty: 1 }, { sku: 'Q2', qty: 1 }], choose: 1 }, repeat: false });
    await publish('KM100T', 'sale.promo.order_gift@2', { tiers: [{ minOrder: 200_000, gifts: [{ sku: 'QUA102', qty: 1 }] }], multiply: false });
    await refOf('KM100', [{ lineKey: 'l1', sku: 'SUA100', qty: 2, price: 100_000 }]);
    await refOf('KM100C', [{ lineKey: 'l1', sku: 'SUA101', qty: 1, price: 100_000 }], { KM100C: ['Q2'] });
    await refOf('KM100T', [{ lineKey: 'l1', sku: 'SUA102', qty: 2, price: 100_000 }]);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('D1 mua 2 tặng 1: gửi 2 quà → không nhận (field giftQty); gửi 1 → nhận', async () => {
    const bad = await req('POST', '/api/v1/m/pos/orders', order('KM100', { sku: 'SUA100', qty: 2, price: 100_000 }, [{ sku: 'QUA100', qty: 2 }]));
    expect(bad.statusCode, bad.body).toBe(400);
    expect(bad.json().error.details).toMatchObject({ field: 'giftQty', items: [{ key: 'KM100', sku: 'QUA100', sent: 2, entitled: 1 }] });
    expect(bad.json().error.message).toContain('Quà vượt chương trình');
    const good = await req('POST', '/api/v1/m/pos/orders', order('KM100', { sku: 'SUA100', qty: 2, price: 100_000 }, [{ sku: 'QUA100', qty: 1 }]));
    expect(good.statusCode, good.body).toBe(201);
  });

  it('D1 khách chọn 1: hai món → không nhận; một món, máy bán cũ không gửi lựa chọn → nhận', async () => {
    const bad = await req('POST', '/api/v1/m/pos/orders', order('KM100C', { sku: 'SUA101', qty: 1, price: 100_000 }, [{ sku: 'Q1', qty: 1 }, { sku: 'Q2', qty: 1 }]));
    expect(bad.statusCode, bad.body).toBe(400);
    expect(bad.json().error.details.field).toBe('giftQty');
    const good = await req('POST', '/api/v1/m/pos/orders', order('KM100C', { sku: 'SUA101', qty: 1, price: 100_000 }, [{ sku: 'Q2', qty: 1 }]));
    expect(good.statusCode, good.body).toBe(201);
  });

  it('D1 quà theo tổng đơn ≥ 200.000: 2 quà → không nhận; 1 quà → nhận', async () => {
    const bad = await req('POST', '/api/v1/m/pos/orders', order('KM100T', { sku: 'SUA102', qty: 2, price: 100_000 }, [{ sku: 'QUA102', qty: 2 }]));
    expect(bad.statusCode, bad.body).toBe(400);
    expect(bad.json().error.details).toMatchObject({ field: 'giftQty', items: [{ key: 'KM100T', sku: 'QUA102', sent: 2, entitled: 1 }] });
    const good = await req('POST', '/api/v1/m/pos/orders', order('KM100T', { sku: 'SUA102', qty: 2, price: 100_000 }, [{ sku: 'QUA102', qty: 1 }]));
    expect(good.statusCode, good.body).toBe(201);
  });

  it('D1 đơn mất mạng tặng thừa: nhận như cũ, chờ duyệt PROMO_MISMATCH, có cảnh báo Tặng thừa ở Tổng quan', async () => {
    const o = order('KM100', { sku: 'SUA100', qty: 2, price: 100_000 }, [{ sku: 'QUA100', qty: 2 }], { offlineCreatedAt: `${TODAY}T03:00:00.000Z` });
    const r = await req('POST', '/api/v1/m/pos/orders', o);
    expect(r.statusCode, r.body).toBe(201);
    const review = r.json().data.order.offlineReview as { outcome: string; reasons: { reason: string }[] };
    expect(review.outcome).toBe('pending_approval');
    expect(review.reasons.map((x) => x.reason)).toContain('PROMO_MISMATCH');
    const alerts = (await sql<{ kind: string; source: string; detail: { sent: number; entitled: number } }>`
      SELECT kind, source, detail FROM mod_pos.promo_alerts WHERE tenant_id = ${tenantId} AND ref_id = ${o.id}`.execute(db)).rows;
    expect(alerts.find((a) => a.kind === 'gift-over')).toMatchObject({ source: 'pos', detail: { sent: 2, entitled: 1 } });
    const ctl = await req('GET', `/api/v1/m/pos/reports/promo-control?from=${TODAY}&to=${TODAY}`);
    expect(ctl.statusCode, ctl.body).toBe(200);
    expect(ctl.json().data.summary.giftOver).toBeGreaterThanOrEqual(1);
    expect(ctl.json().data.giftIssues.some((x: { kind: string; code: string }) => x.kind === 'gift-over')).toBe(true);
  });

  it('D2 / D3 BH10: tặng thừa + dòng giá 0 → chỉ cảnh báo (form), ghi và duyệt được; duyệt → cảnh báo Tổng quan nguồn BH10', async () => {
    const lines = [
      { lineKey: 'L1', sku: 'SUA100', qty: 2, unitPrice: 100_000 },
      { lineKey: 'G1', sku: 'QUA100', qty: 3, unitPrice: 0, isGift: true, policyRef: { key: 'KM100', version: refs.KM100!.version, line: 'gift' } },
      { lineKey: 'Z1', sku: 'HANG0', qty: 1, unitPrice: 0 },
    ];
    const chk = await req('GET', `/api/v1/m/pos/promo/gift-check?date=${TODAY}&branch=CN01&lines=${encodeURIComponent(JSON.stringify(lines.map((l) => ({ lineKey: l.lineKey, sku: l.sku, unit: 'Hộp', qty: l.qty, price: l.unitPrice, ...(l.isGift ? { isGift: true, key: 'KM100' } : {}) }))))}`);
    expect(chk.statusCode, chk.body).toBe(200);
    expect(chk.json().data.giftOver).toEqual([expect.objectContaining({ key: 'KM100', sku: 'QUA100', sent: 3, entitled: 1 })]);
    expect(chk.json().data.zeroPrice).toEqual([expect.objectContaining({ sku: 'HANG0', why: 'zero-price' })]);
    expect(chk.json().data.warnings).toHaveLength(2);
    const saved = await req('POST', '/api/v1/m/phieu-ban/docs', { docType: 'sale', docDate: TODAY, branchCode: 'CN01', partner: { code: 'KH100' }, payments: [], policyRefs: [refs.KM100], lines });
    expect(saved.statusCode, saved.body).toBe(200);
    const id = saved.json().data.id as string;
    const appr = await req('POST', `/api/v1/m/phieu-ban/docs/${id}/approve`, {});
    expect(appr.statusCode, appr.body).toBe(200);
    await dispatchOnce({ tenantId, consumers: ['pos.promo-use-phieu-ban'], limit: 100 });
    const alerts = (await sql<{ kind: string }>`SELECT kind FROM mod_pos.promo_alerts WHERE tenant_id = ${tenantId} AND source = 'phieu-ban' AND ref_id = ${id}`.execute(db)).rows.map((x) => x.kind).sort();
    expect(alerts).toEqual(['gift-over', 'zero-price']);
  });

  it('D4 nhật ký thay đổi CTKM: phát hành bản mới khi đang chạy → dòng bản 1 → 2, trường đổi, số chứng từ chạy bản cũ; sửa hạn mức → dòng hạn mức', async () => {
    await publish('KM100', 'sale.promo.buy_x_get_y@2', { buy: { items: [{ sku: 'SUA100', qty: 3 }], mode: 'each' }, get: { options: [{ sku: 'QUA100', qty: 1 }], choose: 1 }, repeat: true }, TODAY);
    const lim = await req('POST', '/api/v1/m/pos/promo/limits/save', { key: 'KM100', limits: { budget: 5_000_000 } });
    const rep = await req('GET', `/api/v1/m/pos/reports/promo-changes?from=${TODAY}&to=${TODAY}`);
    expect(rep.statusCode, rep.body).toBe(200);
    const items = rep.json().data.items as { key: string; type: string; fromVersion: number | null; toVersion: number | null; oldApplied: number | null; changes: { field: string; from: string; to: string }[] }[];
    const v = items.find((x) => x.key === 'KM100' && x.type === 'version')!;
    expect(v).toMatchObject({ fromVersion: 1, toVersion: 2 });
    expect(v.oldApplied).toBeGreaterThanOrEqual(1);
    expect(v.changes.find((c) => c.field.endsWith('qty') && c.field.startsWith('buy'))).toMatchObject({ from: '2', to: '3' });
    expect(lim.statusCode, lim.body).toBe(200);
    expect(items.find((x) => x.key === 'KM100' && x.type === 'limit')?.changes.some((c) => c.to === '5.000.000')).toBe(true);
  });
});
