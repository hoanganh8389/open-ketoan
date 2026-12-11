// [2026-12-05 08:39 AM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-094: webhook mặc định về cầu nối, thẻ Kiểm soát đọc chương trình BH12, "Giảm KM" bảng điều hành (đóng góp)
/**
 * NT-BH-094 §3 — qua máy chủ thật.
 *   S1: khai báo app `tgs-wp` — webhook mặc định `…/wp-json/tgs-acc/v1/ketoan-events`; biến môi trường vẫn đè.
 *   S2: chương trình quà CT094 lập ở BH12 (`POST /api/v1/sale-programs`, luật `sale.program.gift@1`, hết hạn sau 2 ngày); đơn o1 CN01 có dòng quà
 *       theo CT094 → thẻ Kiểm soát: CT094 trong "đang chạy" + "sắp hết hạn", không có cảnh báo "Không có bản hiệu lực"; cảnh báo nhầm cũ (lưu trước
 *       bản này) tự Đã xử lý "Hết điều kiện".
 *   S3: đơn o2 CN01 giảm KM 50.000đ (chương trình BH18 KM094) → bảng điều hành máy bán "Giảm KM" = 50.000.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const MOD = (k: string) => fileURLToPath(new URL(`../../../modules/${k}/`, import.meta.url));
const HAS = existsSync(path.join(MOD('pos'), 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const M = '/api/v1/m/pos';
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
const NO_VERSION = `Không có bản hiệu lực của CT094 ngày ${TODAY}`;

describe.skipIf(!HAS)('NT-BH-094 S2 / S3 — thẻ Kiểm soát đọc chương trình BH12; Giảm KM bảng điều hành (máy chủ)', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId: string;
  let staleId: string;
  const get = async (url: string) => {
    const r = await app.inject({ method: 'GET', url: `${M}${url}`, headers: { authorization: `Bearer ${ctx.token}` } });
    expect(r.statusCode, r.body).toBe(200);
    return r.json() as { data: Record<string, any>; meta: Record<string, any> };
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('pos', path.join(MOD('pos'), 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-094', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA094', name: 'Sữa 094', unit: 'Hộp' }, { sku: 'QUA094', name: 'Ly quà 094', unit: 'Cái' }, { sku: 'TA094', name: 'Tã 094', unit: 'Gói' }] })).status).toBeLessThan(300);
    // BH12: mua 2 SUA094 tặng 1 QUA094, hết hạn sau 2 ngày.
    const cp = await call(ctx, 'POST', '/api/v1/sale-programs', { programKind: 'KM-CTY', validFrom: vnDate(-1), validTo: vnDate(2), code: 'CT094', name: 'Mua 2 sữa tặng ly', mode: 'gift',
      sku: 'SUA094', buyQty: 2, giftSku: 'QUA094', giftQty: 1, quotas: [{ branchCode: 'CN01', quotaQty: 100 }] });
    expect(cp.status, JSON.stringify(cp.body)).toBe(200);
    // BH18: giảm 50.000đ / gói TA094.
    const km = await call(ctx, 'POST', '/api/v1/policies', {
      key: 'KM094', ruleContract: 'sale.promo.tiered@1', effectiveFrom: vnDate(-1), scope: { branchCodes: [] }, reason: 'NT-BH-094',
      params: { priority: 0, exclusive: false, validFrom: vnDate(-1), validTo: vnDate(30), skus: ['TA094'], basis: 'qty', tiers: [{ min: 1, pct: 10 }] },
    });
    expect(km.status, JSON.stringify(km.body)).toBe(201);

    const order = async (id: string, total: number, lines: Record<string, unknown>[]) => {
      const snapshot = {
        code: `HD094-${id}`, total, createdAt: new Date().toISOString(), payment: { mode: 'cash' },
        lines: lines.map((l, i) => ({ lineId: `l${i + 1}`, unitQty: 1, amount: 0, taxAmount: 0, ...l })),
      };
      await sql`INSERT INTO mod_pos.orders (tenant_id, order_id, branch_code, code, business_date, status, subtotal, tax_total, total, doc_key, doc_status, snapshot, draft, created_by, cashier_name)
        VALUES (${tenantId}, ${id}, 'CN01', ${`HD094-${id}`}, ${TODAY}, 'completed', ${total}, 0, ${total}, ${`pos:CN01:sale:${id}`}, 'posted',
                ${JSON.stringify(snapshot)}::jsonb, '{}'::jsonb, 'test', 'Thu ngân Lan')`.execute(db);
    };
    await order('o1', 660_000, [
      { sku: 'SUA094', name: 'Sữa 094', unitQty: 2, clientUnitPrice: 330_000, amount: 611_111, taxAmount: 48_889 },
      { sku: 'QUA094', name: 'Ly quà 094', unitQty: 1, clientUnitPrice: 0, isGift: true, policyRef: { key: 'CT094', version: 1, line: 'gift' } },
    ]);
    await order('o2', 450_000, [
      { sku: 'TA094', name: 'Tã 094', unitQty: 1, clientUnitPrice: 500_000, promoDiscount: 50_000, amount: 416_667, taxAmount: 33_333, policyRef: { key: 'KM094', version: 1, line: 'discount' } },
    ]);
    // Cảnh báo nhầm đã lưu trước bản này (lúc thẻ Kiểm soát chưa đọc sale.program.*).
    const detail = { kind: 'date', orderId: 'o1', code: 'HD094-o1', branch: 'CN01', date: TODAY, cashier: 'Thu ngân Lan', key: 'CT094', name: '', message: NO_VERSION };
    staleId = (await sql<{ id: string }>`INSERT INTO mod_pos.promo_alerts (tenant_id, scope, kind, alert_key, branch_code, branches, policy_key, source, ref_id, ref_code, business_date, detail)
      VALUES (${tenantId}, 'order', 'date', 'date|pos:o1|CT094|', 'CN01', ARRAY['CN01']::text[], 'CT094', 'pos', 'o1', 'HD094-o1', ${TODAY}, ${JSON.stringify(detail)}::jsonb)
      RETURNING id::text AS id`.execute(db)).rows[0]!.id;
  }, 120_000);
  afterAll(async () => { await app?.close(); });

  it('§3 bước 2: đơn có quà theo BH12 → CT094 trong "đang chạy" (và sắp hết hạn), không có "Không có bản hiệu lực"', async () => {
    const { data: d } = await get(`/reports/promo-control?from=${TODAY}&to=${TODAY}`);
    expect(d.running.map((p: { key: string }) => p.key)).toEqual(expect.arrayContaining(['CT094', 'KM094']));
    expect(d.running.find((p: { key: string }) => p.key === 'CT094')).toMatchObject({ from: vnDate(-1), to: vnDate(2), branches: [], orders: 1, daysLeft: 2 });
    expect(d.expiring.map((p: { key: string }) => p.key)).toEqual(['CT094']);
    expect(d.findings).toEqual([]);
    expect(JSON.stringify(d)).not.toContain('Không có bản hiệu lực');
    expect(d.summary).toMatchObject({ orders: 2, gifts: 1, discount: 50_000, findings: 0 });
  });

  it('cảnh báo nhầm cũ tự Đã xử lý "Hết điều kiện" (có lịch sử), không đếm vào chưa xử lý; mở lại không đóng lần nữa', async () => {
    const a = (await sql<{ status: string; note: string; closed_reason: string; handled_by: string }>`
      SELECT status, note, closed_reason, handled_by FROM mod_pos.promo_alerts WHERE id = ${staleId}`.execute(db)).rows[0];
    expect(a).toEqual({ status: 'done', note: 'Hết điều kiện', closed_reason: 'auto', handled_by: 'system' });
    const log = (await sql<{ from_status: string; to_status: string; note: string }>`
      SELECT from_status, to_status, note FROM mod_pos.promo_alert_log WHERE alert_id = ${staleId} ORDER BY id`.execute(db)).rows;
    expect(log).toEqual([{ from_status: 'new', to_status: 'done', note: 'Hết điều kiện' }]);
    const again = await get(`/reports/promo-control?from=${TODAY}&to=${TODAY}`);
    expect(again.meta.alertsAutoClosed).toBe(0);
    const open = (await sql<{ n: string }>`SELECT count(*) AS n FROM mod_pos.promo_alerts WHERE tenant_id = ${tenantId} AND scope = 'order' AND status IN ('new', 'seen')`.execute(db)).rows[0]!.n;
    expect(Number(open)).toBe(0);
  });

  it('§3 bước 3: đơn giảm KM 50.000đ → bảng điều hành máy bán "Giảm KM" = 50.000 (quà BH12 không cộng)', async () => {
    const { data: d } = await get(`/reports/dashboard?branch=CN01&from=${TODAY}&to=${TODAY}`);
    expect(d).toMatchObject({ orderCount: 2, total: 1_110_000, promoDiscount: 50_000 });
  });
});

// [2026-12-11 01:23 PM Johnny Chu - Chu Hoàng Anh] TEST-094-UAR (#1186) — S1 gọi vi.resetModules() nên phải chạy SAU khi S2 / S3 dựng app: đường UAR nạp
//   động cả đồ thị app, reset xong mà setupTenant() thì app đăng ký lại vào sổ của lõi (sổ theo tiến trình) ⇒ "tiền tố okti_ trùng". Chỉ đổi thứ tự khối.
describe('NT-BH-094 S1 — webhook mặc định của app tgs-wp', () => {
  it('khai báo tgs-wp: webhook mặc định tgs-acc/v1/ketoan-events; APP_WEBHOOK_URL_TGS_WP vẫn đè', async () => {
    const file = fileURLToPath(new URL('../src/ung-dung/tgs-wp/bizcity.module.json', import.meta.url));
    const m = JSON.parse(readFileSync(file, 'utf8')) as { app: { webhook: { url: string } } };
    expect(m.app.webhook.url).toBe('http://localhost/wp-json/tgs-acc/v1/ketoan-events');
    expect(m.app.webhook.url).not.toContain('tgs-pos/v1');
    const before = process.env['APP_WEBHOOK_URL_TGS_WP'];
    try {
      delete process.env['APP_WEBHOOK_URL_TGS_WP'];
      vi.resetModules();
      let { APP_MANIFESTS } = await import('../src/ung-dung/index.js');
      expect(APP_MANIFESTS.find((x) => x.key === 'tgs-wp')?.app?.webhook?.url).toBe('http://localhost/wp-json/tgs-acc/v1/ketoan-events');
      process.env['APP_WEBHOOK_URL_TGS_WP'] = 'https://shop.example.test/wp-json/tgs-acc/v1/ketoan-events';
      vi.resetModules();
      ({ APP_MANIFESTS } = await import('../src/ung-dung/index.js'));
      expect(APP_MANIFESTS.find((x) => x.key === 'tgs-wp')?.app?.webhook?.url).toBe('https://shop.example.test/wp-json/tgs-acc/v1/ketoan-events');
    } finally {
      if (before === undefined) delete process.env['APP_WEBHOOK_URL_TGS_WP']; else process.env['APP_WEBHOOK_URL_TGS_WP'] = before;
      vi.resetModules();
    }
  });
});
