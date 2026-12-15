// [2026-12-07 05:30 PM Võ Hoàng] NGHIEM-THU — phiếu bán kế toán lập (BH10 Bán lẻ, đã duyệt) hiện ở Đơn hàng máy bán của shop (đóng góp)
/**
 * Phiếu BH10 kế toán lập hiện ở màn Đơn hàng của máy bán (chốt 07/12/2026), phía open-ketoan.
 *
 * Đường dữ liệu dùng lại, không thêm API: module phieu-ban phát `phieu-ban.doc.recorded` (duyệt / duyệt lại sau sửa) và
 * `phieu-ban.doc.cancelled` (bỏ duyệt) → app tgs-wp giao webhook → cầu nối ghi bản sao local_ledger ở website shop (khớp chi nhánh)
 * → tgs_pos đọc bản sao (GET tgs-pos/v1/ketoan-orders) gộp vào màn Đơn hàng, nguồn "Kế toán", không cộng vào chân bảng.
 * Bản dự phòng để đối chiếu / kéo bù: `GET /api/v1/m/phieu-ban/docs?docType=sale&status=approved&saleType=retail&branchCodes=`.
 *
 *   - sự kiện mang đủ thứ website cần để lọc: kind sale, branchCode, doc.saleType (chỉ Bán buôn mới có), doc.status approved;
 *   - nháp không phát; bỏ duyệt phát cancelled; sửa + duyệt lại phát recorded phiên bản mới;
 *   - danh sách lọc Bán lẻ + Đã duyệt + chi nhánh chỉ trả đúng phiếu Bán lẻ đã duyệt của chi nhánh đó;
 *   - cột Nguồn (hàm thuần): BH10 "Kế toán" / tên kênh online; BH13 "POS · <tên shop>" / tên kênh online.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const PB = root('modules/phieu-ban/');
const HAS = existsSync(path.join(PB, 'bizcity.module.json'));
const M = '/api/v1/m/phieu-ban';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners', 'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

type Kenh = { code: string; name: string; kind?: 'online' | 'offline' };
const KENH: Kenh[] = [
  { code: 'GAN_SHOP', name: 'Gần shop', kind: 'offline' },
  { code: 'HOTLINE', name: 'Hotline', kind: 'offline' },
  { code: 'WEBSITE', name: 'Website', kind: 'online' },
  { code: 'TMDT_SHOPEE', name: 'TMĐT-Shopee', kind: 'online' },
];

describe('Cột Nguồn — nguồn thật của chứng từ (hàm thuần)', () => {
  let web: { nguonPhieuBan: (d: { saleChannel?: string; saleChannelName?: string }, k?: Kenh[]) => string };
  let pos: { nguonDonPos: (o: { saleSource?: string; saleSourceName?: string; branchCode: string }, k?: Kenh[], ten?: string) => string };
  beforeAll(async () => {
    web = await import(pathToFileURL(root('apps/web/src/lib/nguonChungTu.ts')).href);
    pos = await import(pathToFileURL(root('modules/pos/web/nguon.ts')).href);
  });

  it('BH10: lập ở kế toán (không kênh / Gần shop / kênh offline) → "Kế toán"; kênh online → tên kênh', () => {
    expect(web.nguonPhieuBan({}, KENH)).toBe('Kế toán');
    expect(web.nguonPhieuBan({ saleChannel: 'GAN_SHOP', saleChannelName: 'Gần shop' }, KENH)).toBe('Kế toán');
    expect(web.nguonPhieuBan({ saleChannel: 'HOTLINE', saleChannelName: 'Hotline' }, KENH)).toBe('Kế toán');
    expect(web.nguonPhieuBan({ saleChannel: 'WEBSITE', saleChannelName: 'Website' }, KENH)).toBe('Website');
    expect(web.nguonPhieuBan({ saleChannel: 'tmdt_shopee', saleChannelName: 'TMĐT-Shopee' }, KENH)).toBe('TMĐT-Shopee');
  });
  it('BH10: chưa tải được danh mục kênh / kênh đã xoá → tên kênh lưu trên phiếu (không mặc định là kế toán)', () => {
    expect(web.nguonPhieuBan({ saleChannel: 'LAZADA_CU', saleChannelName: 'Lazada cũ' }, KENH)).toBe('Lazada cũ');
    expect(web.nguonPhieuBan({ saleChannel: 'WEBSITE' })).toBe('WEBSITE');
    expect(web.nguonPhieuBan({ saleChannel: 'GAN_SHOP' })).toBe('Kế toán');
  });
  it('BH13: đơn máy bán (Gần shop / offline / đơn cũ) → "POS · <tên shop>"; kênh online → tên kênh; chưa có tên shop → mã chi nhánh', () => {
    expect(pos.nguonDonPos({ branchCode: 'CN02' }, KENH, 'Shop 2')).toBe('POS · Shop 2');
    expect(pos.nguonDonPos({ saleSource: 'GAN_SHOP', saleSourceName: 'Gần shop', branchCode: 'CN02' }, KENH, 'Shop 2')).toBe('POS · Shop 2');
    expect(pos.nguonDonPos({ saleSource: 'tai_quay', branchCode: 'CN02' }, KENH, 'Shop 2')).toBe('POS · Shop 2');
    expect(pos.nguonDonPos({ saleSource: 'HOTLINE', saleSourceName: 'Hotline', branchCode: 'CN02' }, KENH, 'Shop 2')).toBe('POS · Shop 2');
    expect(pos.nguonDonPos({ saleSource: 'WEBSITE', saleSourceName: 'Website', branchCode: 'CN02' }, KENH, 'Shop 2')).toBe('Website');
    expect(pos.nguonDonPos({ saleSource: 'GAN_SHOP', branchCode: 'CN02' }, KENH)).toBe('POS · CN02');
  });
});

describe.skipIf(!HAS)('Phiếu BH10 Bán lẻ đã duyệt → sự kiện cho bản sao website + danh sách lọc (đường dữ liệu dùng lại)', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url: `${M}${url}`, ...(payload ? { payload: payload as never } : {}), headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `don-kt-pos-${++k}-${Date.now()}` },
  });
  const events = async (id: string) => (await sql<{ type: string; data: Record<string, any> }>`
    SELECT type, data FROM event_outbox WHERE tenant_id = ${tenantId} AND subject = ${`phieu-ban.doc:${id}`} ORDER BY id`.execute(db)).rows;
  const doc = (branchCode: string, qty: number, saleType?: 'wholesale') => ({
    docType: 'sale', docDate: TODAY, branchCode, lines: [{ lineKey: 'L1', sku: 'SUAKT', qty, unitPrice: 100_000 }],
    payments: [{ methodCode: 'TM', amount: qty * 108_000 }], ...(saleType ? { saleType } : {}),
  });
  const create = async (body: unknown) => {
    const r = await req('POST', '/docs', body);
    expect(r.statusCode, r.body).toBe(200);
    return r.json().data as { id: string; docNo: string };
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('phieu-ban', path.join(PB, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:don-ke-toan-tren-pos', trx as never); });
    app = await buildApp();
    await sql`INSERT INTO branches (tenant_id, code, name) VALUES (${tenantId}, 'CN02', 'Shop 2') ON CONFLICT DO NOTHING`.execute(db);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUAKT', name: 'Sữa kế toán', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUAKT', { taxOutCode: 'R08' })).status).toBe(200);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('nháp không phát; duyệt Bán lẻ → recorded (sale, chi nhánh, không saleType); bỏ duyệt → cancelled; sửa + duyệt lại → recorded bản 2', async () => {
    const d = await create(doc('CN02', 2));
    expect(await events(d.id)).toEqual([]);

    expect((await req('POST', `/docs/${d.id}/approve`)).statusCode).toBe(200);
    const e1 = await events(d.id);
    expect(e1.map((e) => e.type)).toEqual(['phieu-ban.doc.recorded']);
    expect(e1[0]!.data).toMatchObject({ docId: d.id, version: 1, kind: 'sale', branchCode: 'CN02', doc: { docNo: d.docNo, status: 'approved', totals: { total: 216_000 } } });
    expect(e1[0]!.data.doc.saleType).toBeUndefined();

    expect((await req('POST', `/docs/${d.id}/unapprove`, {})).statusCode).toBe(200);
    expect((await req('PUT', `/docs/${d.id}`, doc('CN02', 3))).statusCode).toBe(200);
    expect((await req('POST', `/docs/${d.id}/approve`)).statusCode).toBe(200);
    const e2 = await events(d.id);
    expect(e2.map((e) => [e.type, e.data.version, e.data.branchCode])).toEqual([
      ['phieu-ban.doc.recorded', 1, 'CN02'], ['phieu-ban.doc.cancelled', 1, 'CN02'], ['phieu-ban.doc.recorded', 2, 'CN02'],
    ]);
    expect(e2[2]!.data.doc.totals.total).toBe(324_000);
  });

  it('Bán buôn: sự kiện mang doc.saleType = wholesale (website không đưa lên máy bán)', async () => {
    const d = await create(doc('CN02', 1, 'wholesale'));
    const r = await req('POST', `/docs/${d.id}/approve`);
    expect(r.statusCode, r.body).toBe(200);
    const e = await events(d.id);
    expect(e[0]!.data).toMatchObject({ kind: 'sale', branchCode: 'CN02', doc: { saleType: 'wholesale' } });
  });

  it('danh sách lọc Bán lẻ + Đã duyệt + chi nhánh: chỉ phiếu Bán lẻ đã duyệt của CN02 (không nháp, không Bán buôn, không chi nhánh khác)', async () => {
    const le = await create(doc('CN02', 1));
    await req('POST', `/docs/${le.id}/approve`);
    const nhap = await create(doc('CN02', 1));
    const buon = await create(doc('CN02', 1, 'wholesale'));
    await req('POST', `/docs/${buon.id}/approve`);
    const khac = await create(doc('CN01', 1));
    await req('POST', `/docs/${khac.id}/approve`);

    const r = await req('GET', `/docs?docType=sale&status=approved&saleType=retail&branchCodes=CN02&from=${TODAY}&to=${TODAY}&pageSize=500`);
    expect(r.statusCode, r.body).toBe(200);
    const rows = r.json().data as { id: string; branchCode: string; status: string; saleType?: string }[];
    const ids = rows.map((x) => x.id);
    expect(ids).toContain(le.id);
    expect(ids).not.toContain(nhap.id);
    expect(ids).not.toContain(buon.id);
    expect(ids).not.toContain(khac.id);
    expect(rows.every((x) => x.branchCode === 'CN02' && x.status === 'approved' && x.saleType !== 'wholesale')).toBe(true);
  });
});
