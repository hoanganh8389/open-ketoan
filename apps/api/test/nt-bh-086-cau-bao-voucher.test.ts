/**
 * NT-BH-086 — Câu báo voucher rõ nghĩa (phiếu docs/nghiem-thu/ban-hang/NT-BH-086-cau-bao-voucher-ro-nghia.md §5):
 *   bước 1  — đợt giảm % quá 100: chặn, câu tiếng Việt "Phần trăm giảm tối đa 100", không hiện tên trường `discountPercent`;
 *   bước 1b — thiếu % giữ câu cũ;
 *   bước 2  — hai mã cùng đợt "mỗi khách tối đa 1" trong MỘT đơn của khách chưa dùng mã nào: chặn, câu "Đơn này đã có 1 mã …";
 *   bước 3  — khách đã dùng mã ở đơn trước: chặn, giữ câu "Khách đã dùng 1 voucher …".
 * Luật chặn và mã lỗi giữ nguyên (VOUCHER_USED).
 */
// [2026-12-04 11:30 AM khanhtd] NGHIEM-THU — test tái hiện phiếu NT-BH-086 (đóng góp)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { dispatchOnce } from '@bizcity/platform/core/events';
import { sql } from 'kysely';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const MOD = (k: string) => fileURLToPath(new URL(`../../../modules/${k}/`, import.meta.url));
const HAS = ['pos', 'phieu-ban', 'voucher'].every((k) => existsSync(path.join(MOD(k), 'bizcity.module.json')));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const P = '/api/v1/m/pos';
const V = '/api/v1/m/voucher';
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const A = '0913333333';
const B = '0914444444';
let seq = 0;
const uuid = () => `0193a1b2-0000-7000-8000-${String(86_000_000 + ++seq).padStart(12, '0')}`;

describe.skipIf(!HAS)('NT-BH-086 — câu báo voucher rõ nghĩa', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let k = 0;
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-086-${++k}-${Date.now()}` }) },
  });
  const deliver = () => dispatchOnce({ consumers: ['voucher.pos-order', 'voucher.pos-return', 'voucher.phieu-ban-doc'], limit: 200 });
  const order = (qty: number, phone: string, vouchers: string[], total: number) => ({
    id: uuid(), branchCode: 'CN01', businessDate: TODAY, shiftId: `ngay-${TODAY}`, exportReasonCode: 'XBA', customer: { phone, name: 'Khách' },
    lines: [{ lineId: 'l1', sku: 'SP100', unitName: 'Hộp', unitQty: qty, clientUnitPrice: 100_000 }],
    promotionSelections: [], payment: { mode: 'cash', cashGiven: total }, clientTotal: total, coreVersion: '0.1.0', promotionsVersion: '', vouchers,
  });
  let batch: string[] = [];

  beforeAll(async () => {
    ctx = await setupTenant();
    const tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(MOD('pos'), 'migrations'), { reads: READS });
    await runModuleMigrations('phieu-ban', path.join(MOD('phieu-ban'), 'migrations'), { reads: READS });
    await runModuleMigrations('voucher', path.join(MOD('voucher'), 'migrations'), { reads: ['bizcity_read.partners', 'bizcity_read.products', 'bizcity_read.payment_methods'] });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-086', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SP100', name: 'Sữa 100K', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SP100', { taxOutCode: 'R08' })).status).toBe(200);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['SP100', 500, 'Hộp']]);
    await khaiGia(tenantId, [['SP100', 'Hộp', 100_000]]);
    const c = await req('POST', `${V}/campaigns`, { code: 'HE086', name: 'Hè 50K', kind: 'cash', issuer: 'tgs', faceValue: 50_000, perCustomer: 1, validFrom: TODAY });
    expect(c.statusCode, c.body).toBe(200);
    const b = await req('POST', `${V}/campaigns/${c.json().data.id}/batch`, { prefix: 'HE', qty: 5 });
    expect(b.statusCode, b.body).toBe(200);
    batch = b.json().data.created.map((x: { code: string }) => x.code);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('§5 bước 1: đợt giảm 150 % → chặn, câu "Phần trăm giảm tối đa 100", không hiện tên trường discountPercent', async () => {
    const r = await req('POST', `${V}/campaigns`, { code: 'PCT150', name: 'Giảm 150%', kind: 'cash', issuer: 'tgs', discountType: 'percent', discountPercent: 150, maxDiscount: 20_000, validFrom: TODAY });
    expect(r.statusCode, r.body).toBe(400);
    const e = r.json().error;
    expect(e.code).toBe('VALIDATION_ERROR');
    expect(e.message).toContain('Phần trăm giảm tối đa 100');
    expect(JSON.stringify(e)).not.toContain('discountPercent');
  });

  it('§5 bước 1b: thiếu % hoặc nhập 0 % → giữ câu cũ "phải nhập phần trăm giảm", không hiện tên trường', async () => {
    for (const extra of [{}, { discountPercent: 0 }]) {
      const r = await req('POST', `${V}/campaigns`, { code: 'PCT0', name: 'Thiếu %', kind: 'cash', issuer: 'tgs', discountType: 'percent', validFrom: TODAY, ...extra });
      expect(r.statusCode, r.body).toBe(400);
      expect(r.json().error.message).toContain('Voucher giảm % phải nhập phần trăm giảm');
      expect(JSON.stringify(r.json().error)).not.toContain('discountPercent');
    }
  });

  it('§5 bước 1 (biên): đúng 100 % vẫn lưu được', async () => {
    const r = await req('POST', `${V}/campaigns`, { code: 'PCT100', name: 'Giảm 100%', kind: 'cash', issuer: 'tgs', discountType: 'percent', discountPercent: 100, maxDiscount: 20_000, validFrom: TODAY });
    expect(r.statusCode, r.body).toBe(200);
  });

  it('§5 bước 2: khách B (chưa dùng mã nào) nhập hai mã cùng đợt trong một đơn → chặn mã thứ hai, câu "Đơn này đã có 1 mã của đợt"', async () => {
    const r = await req('POST', `${P}/orders`, order(2, B, [batch[0]!, batch[1]!], 100_000));
    expect(r.statusCode, r.body).toBe(400);
    const e = r.json().error;
    expect(e.details.reason).toBe('VOUCHER_USED');
    expect(e.message).toContain('Đơn này đã có 1 mã của đợt Hè 50K');
    expect(e.message).toContain(batch[1]!);
    expect(e.message).not.toContain('Khách đã dùng');
  });

  it('§5 bước 3: khách A đã dùng một mã ở đơn trước → mã thứ hai ở đơn mới bị chặn, giữ câu "Khách đã dùng 1 voucher"', async () => {
    const one = await req('POST', `${P}/orders`, order(1, A, [batch[2]!], 50_000));
    expect(one.statusCode, one.body).toBe(201);
    await deliver();
    const two = await req('POST', `${P}/orders`, order(1, A, [batch[3]!], 50_000));
    expect(two.statusCode, two.body).toBe(400);
    const e = two.json().error;
    expect(e.details.reason).toBe('VOUCHER_USED');
    expect(e.message).toContain('Khách đã dùng 1 voucher của đợt Hè 50K');
    expect(e.message).not.toContain('Đơn này đã có');
  });
});
