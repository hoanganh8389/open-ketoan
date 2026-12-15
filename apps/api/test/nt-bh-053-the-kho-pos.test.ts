/**
 * NT-BH-053 — Thẻ kho chi tiết máy POS đọc sổ kho kế toán, chỉ số lượng (action pos.report.stock-card + khung nhìn đọc 0239).
 * Dữ liệu: TK01 nhập mua 50 ở CN01 tháng trước; bán 3 (TODAY), trả 1 (TODAY); CN02 nhập 20 (không lẫn sang CN01).
 * Tồn đầu kỳ hôm nay = 50, tồn cuối = 48 — khớp MH24 cùng chi nhánh / kỳ. Không trả cột tiền nào.
 */
// [2026-11-28 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-053: test tích hợp thẻ kho máy POS (đóng góp)
import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { loginWithWpTicket } from '../src/modules/auth/wp-sso.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/pos';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds',
  'bizcity_read.item_groups', 'bizcity_read.document_lots', 'bizcity_read.monthly_unit_costs', 'bizcity_read.stock_moves'];
const vnDay = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
const TODAY = vnDay(new Date());
const PREV = (() => { const y = Number(TODAY.slice(0, 4)); const m = Number(TODAY.slice(5, 7)); return new Date(Date.UTC(y, m - 2, 5)).toISOString().slice(0, 10); })();
const SECRET = 'kiem-thu-nt-bh-053';
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');
const ticket = (claims: Record<string, unknown>) => {
  const now = Math.floor(Date.now() / 1000);
  const body = b64(JSON.stringify({ iat: now, exp: now + 60, ...claims }));
  return `${body}.${b64(createHmac('sha256', SECRET).update(body).digest())}`;
};
const ID = (n: number) => `0193a1b2-0000-7000-8000-00000005${String(3000 + n).padStart(4, '0')}`;
const order = (id: string, branchCode: string, qty: number) => ({
  id, branchCode, businessDate: TODAY, shiftId: 'x', exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', sku: 'TK01', unitName: 'Hộp', unitQty: qty, clientUnitPrice: 10_000 }], promotionSelections: [],
  payment: { mode: 'cash', cashGiven: qty * 10_000 }, clientTotal: qty * 10_000, coreVersion: '0.1.0', promotionsVersion: '',
});

describe.skipIf(!HAS)('NT-BH-053 — thẻ kho máy POS đọc sổ kho kế toán, chỉ số lượng', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  let oldSecret = '';
  const auth = (t = ctx.token) => ({ authorization: `Bearer ${t}` });
  const get = (url: string, t?: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: auth(t) });
  const post = (url: string, payload: unknown, t?: string) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { ...auth(t), 'idempotency-key': `nt-bh-053-${++k}-${Date.now()}` } });
  const ok = async (p: Promise<{ statusCode: number; body: string }>, status = 201) => { const r = await p; expect(r.statusCode, r.body).toBe(status); return r; };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-053', trx as never); });
    oldSecret = env.WP_SSO_SECRET;
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = SECRET;
    app = await buildApp();
    await sql`INSERT INTO branches (tenant_id, code, name) VALUES (${tenantId}, 'CN02', 'Cửa hàng 02') ON CONFLICT DO NOTHING`.execute(db);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'TK01', name: 'Thẻ kho 01', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/TK01', { taxOutCode: 'R08' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['TK01', 50, 'Hộp']], PREV, 'NHAP-053-CN01');
    await nhapTon(ctx, 'CN02', [['TK01', 20, 'Hộp']], PREV, 'NHAP-053-CN02');
    await khaiGia(tenantId, [['TK01', 'Hộp', 10_000]]);
    await ok(post('/orders', order(ID(1), 'CN01', 3)));
    await ok(post('/returns', { id: ID(2), orderId: ID(1), branchCode: 'CN01', lines: [{ lineId: 'l1', qty: 1 }], refundMethod: 'TM', reason: 'Khách đổi ý' }));
  });
  afterAll(async () => {
    (env as { WP_SSO_SECRET: string }).WP_SSO_SECRET = oldSecret;
    await app?.close();
    await ctx?.app.close();
  });

  it('ca 1: kỳ hôm nay — tồn đầu 50, xuất bán 3, khách trả 1, tồn cuối 48, tồn lũy kế từng dòng', async () => {
    const r = await get(`/reports/stock-card?sku=TK01&from=${TODAY}&to=${TODAY}&branch=CN01`);
    expect(r.statusCode, r.body).toBe(200);
    const d = r.json().data;
    expect(d).toMatchObject({ branch: 'CN01', ton_dau: 50, ton_cuoi: 48, product: { sku: 'TK01', ten: 'Thẻ kho 01' } });
    expect(d.rows.map((x: Record<string, unknown>) => [x.loai, x.nhap, x.xuat, x.ton_luy_ke])).toEqual([['Xuất bán', 0, 3, 47], ['Khách trả hàng', 1, 0, 48]]);
  });

  it('ca 2: kỳ gồm ngày nhập — tồn đầu 0, dòng Nhập mua 50 kèm tên nhà cung cấp', async () => {
    const d = (await get(`/reports/stock-card?sku=TK01&from=${PREV}&to=${TODAY}&branch=CN01`)).json().data;
    expect(d.ton_dau).toBe(0);
    expect(d.rows[0]).toMatchObject({ ngay: PREV, loai: 'Nhập mua', nhap: 50, xuat: 0, ton_luy_ke: 50 });
    expect(String(d.rows[0].dien_giai)).toContain('Nhà cung cấp nhập tồn');
    expect(d.ton_cuoi).toBe(48);
  });

  it('ca 3: không có cột tiền nào (giá vốn, đơn giá, thành tiền)', async () => {
    const d = (await get(`/reports/stock-card?sku=TK01&from=${PREV}&to=${TODAY}&branch=CN01`)).json().data;
    const keys = new Set<string>(d.rows.flatMap((x: Record<string, unknown>) => Object.keys(x)));
    for (const k of ['amount', 'don_gia', 'unitCost', 'price', 'cost', 'costAmount']) expect(keys.has(k)).toBe(false);
    const cols = (await sql<{ column_name: string }>`SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'bizcity_read' AND table_name = 'stock_moves'`.execute(db)).rows.map((x) => x.column_name);
    for (const c of ['amount', 'tax_amount', 'discount_amount']) expect(cols).not.toContain(c);
  });

  it('ca 4: tồn cuối khớp MH24 cùng chi nhánh, cùng kỳ', async () => {
    const card = (await get(`/reports/stock-card?sku=TK01&from=${PREV}&to=${TODAY}&branch=CN01`)).json().data;
    const mh24 = await call(ctx, 'GET', `/api/v1/purchase/stock-ledger?from=${PREV}&to=${TODAY}&branchCodes=CN01`);
    const row = (mh24.body.data.rows as { sku: string; openQty: number; closeQty: number }[]).find((x) => x.sku === 'TK01')!;
    expect(card.ton_dau).toBe(row.openQty);
    expect(card.ton_cuoi).toBe(row.closeQty);
  });

  it('ca 5: thu ngân chỉ pos:sell xem chi nhánh của máy; chi nhánh khác 403; kỳ quá 366 ngày báo lỗi ở ô ngày', async () => {
    const s = await loginWithWpTicket(ticket({ email: 'thu-ngan-053@example.test', name: 'Thu ngân Kho', tenant: ctx.tenantCode, perms: ['pos:sell'] }));
    await ok(post('/shifts/open', { openingCash: 0, branchCode: 'CN01' }, s.token));
    const mine = await get(`/reports/stock-card?sku=TK01&from=${TODAY}&branch=CN01`, s.token);
    expect(mine.statusCode, mine.body).toBe(200);
    expect(mine.json().data.ton_cuoi).toBe(48);
    expect((await get(`/reports/stock-card?sku=TK01&from=${TODAY}&branch=CN02`, s.token)).statusCode).toBe(403);
    const bad = await get(`/reports/stock-card?sku=TK01&from=2024-01-01&to=${TODAY}&branch=CN01`);
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.details.field).toBe('from');
  });

  it('ca 6: khung nhìn chặn ghi', async () => {
    await expect(sql`INSERT INTO bizcity_read.stock_moves (tenant_id) VALUES (${tenantId})`.execute(db)).rejects.toThrow();
  });
});
