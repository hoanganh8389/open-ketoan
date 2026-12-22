// [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — máy bán ghi sổ sau khi chốt ngày (docs/nghiep-vu/68) (đóng góp)
/**
 * Chế độ "sau khi chốt ngày": đơn máy bán vào hàng chờ (chưa vào sổ), tồn bán hàng trừ ngay; chốt ngày nộp sổ từng chứng từ đúng bút toán;
 * ngày đã chốt thì chứng từ đến muộn ghi sổ ngay; đơn ghi nợ luôn ghi ngay.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/pos';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const NGAY = '2026-11-09';
const ID = (n: number) => `0193a1b2-0000-7000-8000-00000000c0${String(n).padStart(2, '0')}`;

const order = (id: string, qty: number, ngay = NGAY) => ({
  id, branchCode: 'CN01', businessDate: ngay, shiftId: `ngay-${ngay}`, exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', productId: 'SUA400', sku: 'SUA400', unitName: 'Hộp', unitQty: qty, clientUnitPrice: 324_000 }],
  promotionSelections: [], payment: { mode: 'cash', cashGiven: 324_000 * qty }, clientTotal: 324_000 * qty, coreVersion: '0.1.0', promotionsVersion: '',
});

describe.skipIf(!HAS)('POS ghi sổ sau khi chốt ngày', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `chot-ngay-${++k}-${Date.now()}` } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: { authorization: `Bearer ${ctx.token}` } });
  const suKien = async (docKey: string) => (await sql<{ status: string }>`
    SELECT status FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${docKey}`.execute(db)).rows.map((r) => r.status);
  const docStatus = async (id: string) => (await sql<{ s: string }>`SELECT doc_status AS s FROM mod_pos.orders WHERE tenant_id = ${tenantId} AND order_id = ${id}`.execute(db)).rows[0]?.s;
  const tonSua = async () => ((await get('/stock?skus=SUA400')).json().data as { total: number }[])[0]!.total;

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    // Đơn vị này chạy đúng mặc định: ghi sổ sau khi chốt ngày (helper đặt "ngay" cho phép thử cũ).
    await sql`UPDATE tenants SET settings = settings #- '{pos,posting_mode}' WHERE id = ${tenantId}`.execute(db);
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:pos-chot-ngay', trx as never); });
    app = await buildApp();
    const put = await app.inject({ method: 'PUT', url: '/api/v1/products', headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `chot-ngay-sp-${Date.now()}` },
      payload: { products: [{ sku: 'SUA400', name: 'Sữa bột 400g', unit: 'Hộp', taxOutCode: 'R08' }] } });
    expect(put.statusCode, put.body).toBeLessThan(300);
    const tax = await app.inject({ method: 'PUT', url: '/api/v1/products/SUA400', headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `chot-ngay-tax-${Date.now()}` }, payload: { taxOutCode: 'R08' } });
    expect(tax.statusCode, tax.body).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA400', 5, 'Hộp']]);
    await khaiGia(tenantId, [['SUA400', 'Hộp', 324_000]]);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('bán: đơn vào hàng chờ, chưa vào sổ; tồn bán hàng đã trừ', async () => {
    expect(await tonSua()).toBe(5);
    const r = await post('/orders', order(ID(1), 2));
    expect(r.statusCode, r.body).toBe(201);
    expect(await docStatus(ID(1))).toBe('cho-chot');
    expect(await suKien(`pos:CN01:sale:${ID(1)}`)).toEqual([]);
    expect(await tonSua()).toBe(3);
  });

  it('bán quá tồn (tính cả đơn đang chờ) bị chặn', async () => {
    const r = await post('/orders', order(ID(2), 4));
    expect(r.statusCode, r.body).toBe(400);
    expect(r.json().error.details).toMatchObject({ reason: 'POS_STOCK_SHORT', items: [{ sku: 'SUA400', need: 4, have: 3 }] });
  });

  it('bảng chốt ngày + chi tiết: một chứng từ chờ, không có lỗi chặn', async () => {
    const list = (await get(`/chot-ngay?from=${NGAY}&to=${NGAY}`)).json().data as { branch: string; cho: number; trangThai: string }[];
    expect(list).toEqual([expect.objectContaining({ branch: 'CN01', cho: 1, trangThai: 'chua-chot' })]);
    const ct = (await get(`/chot-ngay/chi-tiet?branch=CN01&date=${NGAY}`)).json().data as { kiem: { muc: string }[]; chungTu: unknown[] };
    expect(ct.kiem.filter((x) => x.muc === 'chan')).toEqual([]);
    expect(ct.chungTu).toHaveLength(1);
  });

  it('chốt ngày: nộp sổ đúng bút toán, đơn thành Đã ghi sổ, tồn không trừ hai lần', async () => {
    const r = await post('/chot-ngay', { branch: 'CN01', date: NGAY, ghiChu: 'chốt thử' });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toMatchObject({ trangThai: 'da-chot', ghi: 1, loi: 0, doanhThu: 648_000 });
    expect(await suKien(`pos:CN01:sale:${ID(1)}`)).toEqual(['posted']);
    expect(await docStatus(ID(1))).toBe('posted');
    expect(await tonSua()).toBe(3);
  });

  it('ngày đã chốt: đơn đến muộn ghi sổ ngay', async () => {
    const r = await post('/orders', order(ID(3), 1));
    expect(r.statusCode, r.body).toBe(201);
    expect(await docStatus(ID(3))).toBe('posted');
    expect(await suKien(`pos:CN01:sale:${ID(3)}`)).toEqual(['posted']);
  });

  it('cửa hàng ghi ngay (ngoại lệ) không qua hàng chờ', async () => {
    await sql`UPDATE tenants SET settings = jsonb_set(settings, '{pos,posting_now_shops}', '["CN01"]'::jsonb) WHERE id = ${tenantId}`.execute(db);
    const r = await post('/orders', order(ID(4), 1, '2026-11-10'));
    expect(r.statusCode, r.body).toBe(201);
    expect(await docStatus(ID(4))).toBe('posted');
  });
});
