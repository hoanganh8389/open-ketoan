// [2026-12-25 08:27 AM Võ Hoàng] STORE-DAY-RT — bước 3: kế toán ghi sổ ở ACC14 thì hàng chờ POS da-chuyen → da-ghi, biên bản ngày cập nhật; ACC14 lọc được chứng từ POS chờ (đóng góp)
/**
 * BH31 bước 3 (NT-BH-141 D-SDRT-7, SD-RT-09): chứng từ POS đã chuyển kế toán (da-chuyen) được kế toán ghi sổ ở ACC14 →
 * POS đối chiếu lười với Kernel (LEDGER.get) khi đọc bảng / chi tiết ngày và khi chốt lại: dòng hàng chờ thành da-ghi (có ghi_luc),
 * đơn đổi doc_status sang posted, biên bản ngày cập nhật số đã ghi / chờ ghi, ngày hết chờ thì rời cho-ghi-so.
 * Tồn POS trừ đúng một lần qua mọi đường (trước chốt, sau chốt, sau khi ACC14 ghi). Kế toán huỷ ở ACC14: POS không tự đổi
 * (chính sách chưa chốt), chỉ báo trạng thái sổ. Dữ liệu giả.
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
const N1 = '2026-11-16';
const N2 = '2026-11-17';
const N3 = '2026-11-18';
const ID = (n: number) => `0193a1b2-0000-7000-8000-0000000bd3${String(n).padStart(2, '0')}`;

const order = (id: string, qty: number, ngay: string) => ({
  id, branchCode: 'CN01', businessDate: ngay, shiftId: `ngay-${ngay}`, exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', productId: 'SUA400', sku: 'SUA400', unitName: 'Hộp', unitQty: qty, clientUnitPrice: 324_000 }],
  promotionSelections: [], payment: { mode: 'cash', cashGiven: 324_000 * qty }, clientTotal: 324_000 * qty, coreVersion: '0.1.0', promotionsVersion: '',
});

describe.skipIf(!HAS)('BH31 · STORE-DAY-RT bước 3: kế toán ghi sổ ở ACC14 → POS da-ghi, biên bản cập nhật', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `bh31-b3-${++k}-${Date.now()}` } });
  const get = (url: string) => app.inject({ method: 'GET', url: `${M}${url}`, headers: { authorization: `Bearer ${ctx.token}` } });
  const key = (id: string) => `pos:CN01:sale:${id}`;
  const suKien = async (id: string) => (await sql<{ id: string; status: string }>`
    SELECT id::text AS id, status FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${key(id)}`.execute(db)).rows[0];
  const hangCho = async (id: string) => (await sql<{ trang_thai: string; ghi_luc: Date | null }>`
    SELECT trang_thai, ghi_luc FROM mod_pos.cho_ghi_so WHERE tenant_id = ${tenantId} AND doc_key = ${key(id)}`.execute(db)).rows[0];
  const bienBan = async (ngay: string) => (await sql<Record<string, unknown>>`
    SELECT trang_thai, so_chung_tu, so_cho_ghi, so_loi FROM mod_pos.chot_ngay WHERE tenant_id = ${tenantId} AND branch_code = 'CN01' AND business_date = ${ngay}`.execute(db)).rows[0];
  const docStatus = async (id: string) => (await sql<{ s: string }>`SELECT doc_status AS s FROM mod_pos.orders WHERE tenant_id = ${tenantId} AND order_id = ${id}`.execute(db)).rows[0]?.s;
  const tonSua = async () => ((await get('/stock?skus=SUA400')).json().data as { total: number }[])[0]!.total;
  const ngay = async (d: string) => ((await get(`/chot-ngay?from=${d}&to=${d}`)).json().data as Record<string, unknown>[])[0];
  const chiTiet = async (d: string) => ((await get(`/chot-ngay/chi-tiet?branch=CN01&date=${d}`)).json().data as { chungTu: { docKey: string; trangThai: string; soKeToan?: string }[] }).chungTu;
  const ban = async (id: string, qty: number, d: string) => { const r = await post('/orders', order(id, qty, d)); expect(r.statusCode, r.body).toBe(201); };
  const chot = async (d: string) => { const r = await post('/chot-ngay', { branch: 'CN01', date: d }); expect(r.statusCode, r.body).toBe(200); return r.json().data as Record<string, unknown>; };
  const keToanGhi = async (id: string) => {
    const r = await call(ctx, 'POST', '/api/v1/documents/post', { ids: [(await suKien(id))!.id] });
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    expect((await suKien(id))?.status).toBe('posted');
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await sql`UPDATE tenants SET settings = settings #- '{pos,posting_mode}' WHERE id = ${tenantId}`.execute(db);
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:bh31-store-day-rt-b3', trx as never); });
    app = await buildApp();
    const put = await app.inject({ method: 'PUT', url: '/api/v1/products', headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `bh31-b3-sp-${Date.now()}` },
      payload: { products: [{ sku: 'SUA400', name: 'Sữa bột 400g', unit: 'Hộp', taxOutCode: 'R08' }] } });
    expect(put.statusCode, put.body).toBeLessThan(300);
    const tax = await app.inject({ method: 'PUT', url: '/api/v1/products/SUA400', headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `bh31-b3-tax-${Date.now()}` }, payload: { taxOutCode: 'R08' } });
    expect(tax.statusCode, tax.body).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA400', 100, 'Hộp']]);
    await khaiGia(tenantId, [['SUA400', 'Hộp', 324_000]]);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'approve', sale_return: 'approve' })).status).toBe(200);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('BH31-B3-a · kế toán ghi ở ACC14 → bảng ngày đọc lại: da-ghi có ghi_luc, đơn posted, biên bản đã chốt; tồn 90 ở mọi bước', async () => {
    await ban(ID(1), 10, N1);
    expect(await tonSua()).toBe(90);
    expect(await chot(N1)).toMatchObject({ trangThai: 'cho-ghi-so', ghi: 0, choGhi: 1 });
    expect(await tonSua()).toBe(90);

    await keToanGhi(ID(1));
    expect(await tonSua()).toBe(90);

    expect(await ngay(N1)).toMatchObject({ daChuyen: 0, daGhi: 1, trangThai: 'da-chot' });
    const h = await hangCho(ID(1));
    expect(h?.trang_thai).toBe('da-ghi');
    expect(h?.ghi_luc).not.toBeNull();
    expect(await docStatus(ID(1))).toBe('posted');
    expect(await bienBan(N1)).toMatchObject({ trang_thai: 'da-chot', so_chung_tu: 1, so_cho_ghi: 0, so_loi: 0 });
    expect(await tonSua()).toBe(90);
    const viec = (await get('/chot-ngay/viec')).json().data as { so: number };
    expect(viec.so).toBe(0);
  });

  it('BH31-B3-b · ghi một phần ở ACC14 → chi tiết ngày tách da-ghi / da-chuyen, biên bản còn chờ 1', async () => {
    await ban(ID(2), 5, N2);
    await ban(ID(3), 1, N2);
    expect(await chot(N2)).toMatchObject({ trangThai: 'cho-ghi-so', ghi: 0, choGhi: 2 });
    await keToanGhi(ID(2));

    const ct = await chiTiet(N2);
    expect(Object.fromEntries(ct.map((x) => [x.docKey, x.trangThai]))).toEqual({ [key(ID(2))]: 'da-ghi', [key(ID(3))]: 'da-chuyen' });
    expect(await bienBan(N2)).toMatchObject({ trang_thai: 'cho-ghi-so', so_chung_tu: 1, so_cho_ghi: 1 });
    expect(await ngay(N2)).toMatchObject({ daChuyen: 1, daGhi: 1, trangThai: 'cho-ghi-so' });
    expect(await tonSua()).toBe(84);
  });

  it('BH31-B3-c · ghi nốt ở ACC14 rồi chốt lại: đối chiếu trước khi đếm, ngày thành đã chốt, không gửi lại', async () => {
    await keToanGhi(ID(3));
    expect(await chot(N2)).toMatchObject({ trangThai: 'da-chot', ghi: 0, choGhi: 0, loi: 0 });
    expect((await hangCho(ID(3)))?.trang_thai).toBe('da-ghi');
    expect(await bienBan(N2)).toMatchObject({ trang_thai: 'da-chot', so_chung_tu: 2, so_cho_ghi: 0 });
    expect(await tonSua()).toBe(84);
  });

  it('BH31-B3-d · ACC14 lọc được chứng từ POS chờ (status=pending&sourceSystem=pos); kế toán huỷ ở ACC14 → POS không báo đã ghi, chỉ báo trạng thái sổ', async () => {
    await ban(ID(4), 1, N3);
    expect(await chot(N3)).toMatchObject({ trangThai: 'cho-ghi-so', choGhi: 1 });
    const ds = await call(ctx, 'GET', `/api/v1/documents?status=pending&sourceSystem=pos&from=${N1}&to=${N3}`);
    expect(ds.status).toBe(200);
    expect((ds.body.data as { docKey: string }[]).map((x) => x.docKey)).toEqual([key(ID(4))]);

    const h = await call(ctx, 'POST', '/api/v1/documents/cancel', { docKey: key(ID(4)), reason: 'Kế toán huỷ thử' });
    expect(h.status, JSON.stringify(h.body)).toBeLessThan(300);
    expect((await suKien(ID(4)))?.status).toBe('cancelled');

    const ct = await chiTiet(N3);
    expect(ct).toEqual([expect.objectContaining({ docKey: key(ID(4)), trangThai: 'da-chuyen', soKeToan: 'cancelled' })]);
    expect((await hangCho(ID(4)))?.trang_thai).toBe('da-chuyen');
    expect(await ngay(N3)).toMatchObject({ daGhi: 0, trangThai: 'cho-ghi-so' });
  });

  // [2026-12-25 09:19 AM Võ Hoàng] BH31 — D-SDRT-9: kế toán huỷ ở ACC14 chứng từ da-chuyen → mục lệch ở bước kiểm cuối ngày, lưu vào biên bản (đóng góp)
  it('BH31-B3-e · D-SDRT-9: kế toán huỷ ở ACC14 → bước kiểm ngày báo lệch "ke-toan-huy" (cảnh báo), chốt lại ghi vào biên bản; POS giữ bill', async () => {
    const kiem = ((await get(`/chot-ngay/chi-tiet?branch=CN01&date=${N3}`)).json().data as { kiem: { ma: string; muc: string; so: number }[] }).kiem;
    expect(kiem).toContainEqual(expect.objectContaining({ ma: 'ke-toan-huy', muc: 'canh-bao', so: 1 }));
    const r = await chot(N3);
    expect(r).toMatchObject({ trangThai: 'cho-ghi-so', choGhi: 1 });
    expect(r.kiem).toContainEqual(expect.objectContaining({ ma: 'ke-toan-huy', so: 1 }));
    const bb = (await sql<{ kiem: { ma: string }[] }>`SELECT kiem FROM mod_pos.chot_ngay WHERE tenant_id = ${tenantId} AND branch_code = 'CN01' AND business_date = ${N3}`.execute(db)).rows[0];
    expect(bb?.kiem.map((x) => x.ma)).toContain('ke-toan-huy');
    expect(await docStatus(ID(4))).toBe('pending');
  });
});
