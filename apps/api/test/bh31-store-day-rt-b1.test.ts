// [2026-12-24 04:20 PM Võ Hoàng] STORE-DAY-RT — bước 1 (D-SDRT-6, chữ chốt D-SDRT-7): chốt ngày POS không coi "chờ" là "đã ghi" (đóng góp)
/**
 * BH31 chốt ngày khi Kernel để chứng từ chờ duyệt (mặc định): POS báo "Đã chuyển kế toán, chờ ghi sổ" (da-chuyen), không báo đã ghi;
 * biên bản tách số đã ghi / chờ ghi; chốt lại không gửi trùng; ngày sau không bị chặn; `unchanged` hỏi lại Kernel;
 * tồn POS không đổi khi chuyển và khi kế toán ghi sổ sau đó (SD-RT-03 phía POS: 100 nhập − 10 bán = 90 trước và sau).
 * Dữ liệu giả.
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
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/pos';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.stock_on_hand', 'bizcity_read.stock_on_hand_z', 'bizcity_read.stock_moves', 'bizcity_read.warehouses'];
const N1 = '2026-11-09';
const N2 = '2026-11-10';
const N3 = '2026-11-11';
const N4 = '2026-11-12';
const ID = (n: number) => `0193a1b2-0000-7000-8000-0000000bd1${String(n).padStart(2, '0')}`;

const order = (id: string, qty: number, ngay: string) => ({
  id, branchCode: 'CN01', businessDate: ngay, shiftId: `ngay-${ngay}`, exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', productId: 'SUA400', sku: 'SUA400', unitName: 'Hộp', unitQty: qty, clientUnitPrice: 324_000 }],
  promotionSelections: [], payment: { mode: 'cash', cashGiven: 324_000 * qty }, clientTotal: 324_000 * qty, coreVersion: '0.1.0', promotionsVersion: '',
});

describe.skipIf(!HAS)('BH31 · STORE-DAY-RT bước 1: chốt ngày không coi "chờ" là "đã ghi"', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `bh31-b1-${++k}-${Date.now()}` } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: { authorization: `Bearer ${ctx.token}` } });
  const key = (id: string) => `pos:CN01:sale:${id}`;
  const suKien = async (id: string) => (await sql<{ id: string; status: string; version: number }>`
    SELECT id::text AS id, status, version FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${key(id)}`.execute(db)).rows;
  const butToan = async (id: string) => Number((await sql<{ n: string }>`
    SELECT count(*) AS n FROM ledger_entries e JOIN accounting_events a ON a.id = e.event_id WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${key(id)}`.execute(db)).rows[0]?.n ?? 0);
  const lanNhan = async (id: string) => Number((await sql<{ n: string }>`
    SELECT count(*) AS n FROM posting_log p JOIN accounting_events a ON a.id = p.event_id WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${key(id)}`.execute(db)).rows[0]?.n ?? 0);
  const hangCho = async (id: string) => (await sql<{ trang_thai: string; ghi_luc: Date | null }>`
    SELECT trang_thai, ghi_luc FROM mod_pos.cho_ghi_so WHERE tenant_id = ${tenantId} AND doc_key = ${key(id)}`.execute(db)).rows[0];
  const bienBan = async (ngay: string) => (await sql<Record<string, unknown>>`
    SELECT * FROM mod_pos.chot_ngay WHERE tenant_id = ${tenantId} AND branch_code = 'CN01' AND business_date = ${ngay}`.execute(db)).rows[0];
  const docStatus = async (id: string) => (await sql<{ s: string }>`SELECT doc_status AS s FROM mod_pos.orders WHERE tenant_id = ${tenantId} AND order_id = ${id}`.execute(db)).rows[0]?.s;
  const tonSua = async () => ((await get('/stock?skus=SUA400')).json().data as { total: number }[])[0]!.total;
  const cheDo = async (mode: 'approve' | 'auto') => {
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: mode, sale_return: mode })).status).toBe(200);
  };
  const keToanGhi = async (id: string) => {
    const ev = (await suKien(id))[0]!;
    const r = await call(ctx, 'POST', '/api/v1/documents/post', { ids: [ev.id] });
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    // Máy bán chạy mặc định: ghi sổ sau khi chốt ngày (helper đặt "ngay" cho phép thử cũ).
    await sql`UPDATE tenants SET settings = settings #- '{pos,posting_mode}' WHERE id = ${tenantId}`.execute(db);
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:bh31-store-day-rt-b1', trx as never); });
    app = await buildApp();
    const put = await app.inject({ method: 'PUT', url: '/api/v1/products', headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `bh31-b1-sp-${Date.now()}` },
      payload: { products: [{ sku: 'SUA400', name: 'Sữa bột 400g', unit: 'Hộp', taxOutCode: 'R08' }] } });
    expect(put.statusCode, put.body).toBeLessThan(300);
    const tax = await app.inject({ method: 'PUT', url: '/api/v1/products/SUA400', headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `bh31-b1-tax-${Date.now()}` }, payload: { taxOutCode: 'R08' } });
    expect(tax.statusCode, tax.body).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA400', 100, 'Hộp']]);
    await khaiGia(tenantId, [['SUA400', 'Hộp', 324_000]]);
    // Kernel để chứng từ bán chờ duyệt ở ACC14 (mặc định của đơn vị mới).
    await cheDo('approve');
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('BH31-B1-a · chờ duyệt: chốt ngày → da-chuyen, không da-ghi, biên bản tách số, không có bút toán; tồn 90 trước và sau (SD-RT-03)', async () => {
    const r0 = await post('/orders', order(ID(1), 10, N1));
    expect(r0.statusCode, r0.body).toBe(201);
    expect(await tonSua()).toBe(90);

    const r = await post('/chot-ngay', { branch: 'CN01', date: N1 });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toMatchObject({ trangThai: 'cho-ghi-so', ghi: 0, choGhi: 1, loi: 0 });

    expect(await hangCho(ID(1))).toMatchObject({ trang_thai: 'da-chuyen', ghi_luc: null });
    expect((await suKien(ID(1))).map((x) => x.status)).toEqual(['pending']);
    expect(await butToan(ID(1))).toBe(0);
    expect(await docStatus(ID(1))).toBe('pending');
    expect(await bienBan(N1)).toMatchObject({ trang_thai: 'cho-ghi-so', so_chung_tu: 0, so_cho_ghi: 1, so_loi: 0 });
    expect(await tonSua()).toBe(90);

    const list = (await get(`/chot-ngay?from=${N1}&to=${N1}`)).json().data as Record<string, unknown>[];
    expect(list).toEqual([expect.objectContaining({ branch: 'CN01', cho: 0, daChuyen: 1, daGhi: 0, trangThai: 'cho-ghi-so' })]);
    const ct = (await get(`/chot-ngay/chi-tiet?branch=CN01&date=${N1}`)).json().data as { chungTu: { trangThai: string }[] };
    expect(ct.chungTu.map((x) => x.trangThai)).toEqual(['da-chuyen']);
    const viec = (await get('/chot-ngay/viec')).json().data as { so: number };
    expect(viec.so).toBe(0);
  });

  it('BH31-B1-c · chốt lại không gửi trùng; chứng từ da-chuyen không chặn ngày sau', async () => {
    const truoc = await lanNhan(ID(1));
    const lai = await post('/chot-ngay', { branch: 'CN01', date: N1 });
    expect(lai.statusCode, lai.body).toBe(200);
    expect(lai.json().data).toMatchObject({ ghi: 0, choGhi: 1, loi: 0 });
    expect(await lanNhan(ID(1))).toBe(truoc);
    expect((await suKien(ID(1))).map((x) => x.version)).toEqual([1]);

    const r0 = await post('/orders', order(ID(2), 5, N2));
    expect(r0.statusCode, r0.body).toBe(201);
    const ct = (await get(`/chot-ngay/chi-tiet?branch=CN01&date=${N2}`)).json().data as { kiem: { ma: string }[] };
    expect(ct.kiem.map((x) => x.ma)).not.toContain('ngay-truoc');
    const r = await post('/chot-ngay', { branch: 'CN01', date: N2 });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toMatchObject({ trangThai: 'cho-ghi-so', ghi: 0, choGhi: 1 });
    expect(await tonSua()).toBe(85);
  });

  it('BH31-B1-e · kế toán ghi sổ chứng từ da-chuyen ở ACC14: tồn POS không trừ thêm (không trừ hai lần)', async () => {
    await keToanGhi(ID(1));
    expect((await suKien(ID(1))).map((x) => x.status)).toEqual(['posted']);
    expect(await butToan(ID(1))).toBeGreaterThan(0);
    expect(await tonSua()).toBe(85);
  });

  it('BH31-B1-d · unchanged: hỏi lại Kernel — đã ghi → da-ghi; còn chờ → da-chuyen', async () => {
    // Giả lập lần chốt trước đã nộp sang Kernel nhưng chưa kịp ghi trạng thái ở hàng chờ: Kernel trả "unchanged" khi nộp lại.
    await sql`UPDATE mod_pos.cho_ghi_so SET trang_thai = 'cho' WHERE tenant_id = ${tenantId} AND doc_key IN (${key(ID(1))}, ${key(ID(2))})`.execute(db);
    const r1 = await post('/chot-ngay', { branch: 'CN01', date: N1 });
    expect(r1.statusCode, r1.body).toBe(200);
    expect(r1.json().data).toMatchObject({ trangThai: 'da-chot', ghi: 1, choGhi: 0 });
    expect((await hangCho(ID(1)))?.trang_thai).toBe('da-ghi');
    const r2 = await post('/chot-ngay', { branch: 'CN01', date: N2 });
    expect(r2.statusCode, r2.body).toBe(200);
    expect(r2.json().data).toMatchObject({ trangThai: 'cho-ghi-so', ghi: 0, choGhi: 1 });
    expect(await hangCho(ID(2))).toMatchObject({ trang_thai: 'da-chuyen', ghi_luc: null });
    expect(await tonSua()).toBe(85);
  });

  it('BH31-B1-f · huỷ khi chứng từ đang chờ ở kế toán (da-chuyen): dòng hàng chờ thành huy, tồn POS trở về đúng', async () => {
    const r0 = await post('/orders', { ...order(ID(4), 2, N4), payment: { mode: 'qr' } });
    expect(r0.statusCode, r0.body).toBe(201);
    expect(r0.json().data.order.status).toBe('awaiting_payment');
    expect(await tonSua()).toBe(83);
    const r = await post('/chot-ngay', { branch: 'CN01', date: N4 });
    expect(r.statusCode, r.body).toBe(200);
    expect(await hangCho(ID(4))).toMatchObject({ trang_thai: 'da-chuyen' });
    expect(await tonSua()).toBe(83);

    const c = await post(`/orders/${ID(4)}/cancel`, { reason: 'Khách không chuyển khoản' });
    expect(c.statusCode, c.body).toBe(200);
    expect(await hangCho(ID(4))).toMatchObject({ trang_thai: 'huy' });
    expect(await butToan(ID(4))).toBe(0);
    expect(await tonSua()).toBe(85);
  });

  it('BH31-B1-b · Kernel ghi ngay (posted) → da-ghi, đã chốt đủ', async () => {
    await cheDo('auto');
    const r0 = await post('/orders', order(ID(3), 1, N3));
    expect(r0.statusCode, r0.body).toBe(201);
    const r = await post('/chot-ngay', { branch: 'CN01', date: N3 });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().data).toMatchObject({ trangThai: 'da-chot', ghi: 1, choGhi: 0, loi: 0 });
    expect((await hangCho(ID(3)))?.trang_thai).toBe('da-ghi');
    expect((await hangCho(ID(3)))?.ghi_luc).not.toBeNull();
    expect(await bienBan(N3)).toMatchObject({ trang_thai: 'da-chot', so_chung_tu: 1, so_cho_ghi: 0 });
    expect(await tonSua()).toBe(84);
  });
});
