/**
 * TACHZ — phiếu bán BH10 có cột Z (dòng không xuất hoá đơn): Ghi xong tách bill Z (số + "Z", cùng khách, ngày, cửa hàng);
 * cài đặt BH17 "Bill Z nhận" chỉ quà 0đ (mặc định) / cả dòng có tiền; tồn kiểm theo loại (dòng Z = tồn không hoá đơn, thường = có hoá đơn).
 * Luồng chốt ở docs/nghiep-vu/54-ban-hang-bill-z.md.
 */
// [2026-12-12 Nguyễn Văn Thủy] TACHZ — kịch bản luồng thông phiếu bán tách bill Z (đóng góp)
// [2026-12-15 01:11 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột Z thành ô Xuất VAT (`xuatVat: false` = không hoá đơn); BH17 "Bill Z nhận" không còn chặn phiếu bán (đóng góp)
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
import { nhapTon } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const PB = fileURLToPath(new URL('../../../modules/phieu-ban/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json')) && existsSync(path.join(PB, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.stock_on_hand_z', 'bizcity_read.warehouses'];
const SKU = 'SUAZ01';
const SKUZ = `${SKU}Z`; // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — hàng không hoá đơn dùng mã đuôi Z (docs/nghiep-vu/72) (đóng góp)
const M = '/api/v1/m/phieu-ban';
const TODAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

type Line = { lineKey: string; sku: string; qty: number; unitPrice?: number; isGift?: boolean; xuatVat?: boolean };
type Doc = { id: string; docNo: string; status: string; partner?: { code: string }; lines: Line[]; payments: { methodCode: string; amount: number }[]; totals: { total: number }; note?: string };
const sale = (lines: Line[], over: Record<string, unknown> = {}) => ({ docType: 'sale', docDate: TODAY, branchCode: 'CN01', partner: { code: 'KH001' }, lines, payments: [], ...over });

describe.skipIf(!HAS)('Phiếu bán — dòng bỏ tích Xuất VAT tách sang phiếu số + Z (TACHZ, NT-BH-124)', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const req = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `tach-z-ban-${++k}-${Date.now()}` }) },
  });
  const luu = async (b: unknown) => { const r = await req('POST', `${M}/docs`, b); expect(r.statusCode, r.body).toBeLessThan(300); return r.json().data as Doc; };
  const tach = async (id: string) => { const r = await req('POST', `${M}/docs/${id}/split-z`, {}); expect(r.statusCode, r.body).toBe(200); return r.json().data as { main: Doc | null; z: Doc }; };
  const duyet = async (id: string) => { const r = await req('POST', `${M}/docs/${id}/approve`, {}); expect(r.statusCode, r.body).toBe(200); return r.json().data as Doc; };
  const datCaiDat = async (key: string, value: unknown) => { const r = await req('PUT', `/api/v1/settings/values/${key}`, { key, value }); expect(r.statusCode, r.body).toBeLessThan(300); };
  /** Sổ kho của một số phiếu: cờ hoá đơn → tổng số lượng. */
  const soKho = async (docNo: string) => Object.fromEntries((await sql<{ hoa_don: string; qty: string }>`
    SELECT m.hoa_don, sum(m.qty)::text AS qty FROM inventory_movements m JOIN accounting_events e ON e.id = m.event_id
     WHERE m.tenant_id = ${tenantId} AND e.payload->>'docNo' = ${docNo} GROUP BY m.hoa_don`.execute(db)).rows.map((r) => [r.hoa_don, Number(r.qty)]));
  const quote = async () => { // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — tồn theo loại = cộng mã thường + mã Z (đóng góp)
    const rs = (await req('GET', `${M}/quote?branch=CN01&skus=${SKU},${SKUZ}`)).json().data as { stock: number; stockZ: number }[];
    return { stock: rs.reduce((a, x) => a + x.stock, 0), stockZ: rs.reduce((a, x) => a + x.stockZ, 0) };
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await runModuleMigrations('phieu-ban', path.join(PB, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:tach-z-ban', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: SKU, name: 'Sữa thử Z', unit: 'Hộp' }, { sku: SKUZ, name: 'Sữa thử Z không hoá đơn', unit: 'Hộp' }] })).status).toBeLessThan(300);
    for (const m of [SKU, SKUZ]) expect((await call(ctx, 'PUT', `/api/v1/products/${m}`, { taxOutCode: 'R08' })).status).toBe(200);
    expect((await call(ctx, 'POST', '/api/v1/partners', { code: 'KH001', name: 'Đại lý An' })).status).toBeLessThan(300);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    // Tồn: 10 hộp có hoá đơn + 4 hộp không hoá đơn (phiếu nhập số đuôi Z).
    await nhapTon(ctx, 'CN01', [[SKU, 10, 'Hộp']], '2026-10-01', 'NHAP-TZ-CN01');
    await nhapTon(ctx, 'CN01', [[SKUZ, 4, 'Hộp']], '2026-10-01', 'NHAP-TZ-CN01Z');
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('B1 form thấy tồn theo loại: tổng 14, trong đó không hoá đơn (Z) 4', async () => {
    expect(await quote()).toMatchObject({ stock: 14, stockZ: 4 });
  });

  it('B2 NT-BH-124: BH17 "Bill Z nhận = chỉ quà 0đ" không còn chặn phiếu bán — dòng có tiền bỏ tích Xuất VAT vẫn Ghi được', async () => {
    await datCaiDat('bizcity.pos.bill_z_mode', 'gift_only');
    await datCaiDat('bizcity.phieu_ban.block_negative_stock', false);
    // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — dòng bỏ tích Xuất VAT mà mã thường → chặn, nhắc mã đuôi Z (đóng góp)
    // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — Xuất VAT không chỉnh tay: mã thường gửi xuatVat:false bị bỏ qua, dòng vẫn xuất VAT (đóng góp)
    const thuong = await luu(sale([{ lineKey: 'a0', sku: SKU, qty: 1, unitPrice: 100_000, xuatVat: false }]));
    expect(thuong.lines[0]!.xuatVat).not.toBe(false);
    expect((await req('DELETE', `${M}/docs/${thuong.id}`)).statusCode).toBeLessThan(300);
    const d = await luu(sale([{ lineKey: 'a', sku: SKUZ, qty: 1, unitPrice: 100_000, xuatVat: false }]));
    expect(d.lines[0]!.xuatVat).toBe(false);
    expect((await req('DELETE', `${M}/docs/${d.id}`)).statusCode).toBeLessThan(300);
  });

  let main: Doc; let zDoc: Doc;
  it('B3 phiếu 3 hộp bán + 2 hộp quà bỏ tích Xuất VAT: Ghi giữ ô; chưa tách thì không duyệt được', async () => {
    main = await luu(sale([{ lineKey: 'b1', sku: SKU, qty: 3, unitPrice: 100_000 }, { lineKey: 'b2', sku: SKUZ, qty: 2, isGift: true, xuatVat: false }]));
    expect(main.lines.map((l) => l.xuatVat !== false)).toEqual([true, false]);
    const r = await req('POST', `${M}/docs/${main.id}/approve`, {});
    expect(r.statusCode).toBe(400);
    expect(r.json().error.message).toContain('Tách hàng không xuất VAT');
  });

  it('B4 tách: bill Z số = số chính + "Z", cùng khách, chỉ dòng quà; phiếu chính giữ id, còn 3 hộp bán', async () => {
    const r = await tach(main.id);
    expect(r.main!.id).toBe(main.id);
    expect(r.main!.docNo).toBe(main.docNo);
    expect(r.main!.lines).toHaveLength(1);
    expect(r.z.docNo).toBe(`${main.docNo}Z`);
    expect(r.z.partner?.code).toBe('KH001');
    expect(r.z.lines).toMatchObject([{ sku: SKUZ, qty: 2, isGift: true, xuatVat: false }]);
    expect(r.z.note).toContain(main.docNo);
    main = r.main!; zDoc = r.z;
  });

  it('B5 duyệt cả hai: sổ kho phiếu chính có hoá đơn −3, bill Z không hoá đơn −2; tồn Z còn 2', async () => {
    await duyet(main.id);
    await duyet(zDoc.id);
    expect(await soKho(main.docNo)).toEqual({ co_hoa_don: -3 });
    expect(await soKho(zDoc.docNo)).toEqual({ khong_hoa_don: -2 });
    expect(await quote()).toMatchObject({ stock: 9, stockZ: 2 });
  });

  it('B6 dòng có tiền bỏ tích Xuất VAT: tiền thu giữ ở phiếu chính đủ tổng, phần dư sang phiếu Z', async () => {
    await datCaiDat('bizcity.pos.bill_z_mode', 'any');
    // 1 hộp thường 100.000 + 1 hộp Z 50.000 (trước thuế 8 %) = 108.000 + 54.000 — khách trả tiền mặt đủ 162.000.
    const d = await luu(sale([{ lineKey: 'c1', sku: SKU, qty: 1, unitPrice: 100_000 }, { lineKey: 'c2', sku: SKUZ, qty: 1, unitPrice: 50_000, xuatVat: false }],
      { payments: [{ methodCode: 'TM', amount: 162_000 }] }));
    const r = await tach(d.id);
    expect(r.main!.totals.total).toBe(108_000);
    expect(r.main!.payments).toEqual([expect.objectContaining({ methodCode: 'TM', amount: 108_000 })]);
    expect(r.z.totals.total).toBe(54_000);
    expect(r.z.payments).toEqual([expect.objectContaining({ methodCode: 'TM', amount: 54_000 })]);
    await duyet(r.main!.id);
    await duyet(r.z.id);
    expect(await soKho(r.z.docNo)).toEqual({ khong_hoa_don: -1 });
    expect(await quote()).toMatchObject({ stock: 7, stockZ: 1 });
  });

  it('B7 chặn bán quá tồn: bill Z 2 hộp khi tồn Z còn 1 → chặn (dù tổng tồn 7); phiếu thường 7 hộp khi có hoá đơn còn 6 → chặn', async () => {
    await datCaiDat('bizcity.phieu_ban.block_negative_stock', true);
    const z = (await tach((await luu(sale([{ lineKey: 'd1', sku: SKUZ, qty: 2, unitPrice: 50_000, xuatVat: false }]))).id)).z;
    const r1 = await req('POST', `${M}/docs/${z.id}/approve`, {});
    expect(r1.statusCode).toBe(400);
    expect(r1.json().error.message).toContain('không hoá đơn (Z)');
    const thuong = await luu(sale([{ lineKey: 'd2', sku: SKU, qty: 7, unitPrice: 100_000 }]));
    const r2 = await req('POST', `${M}/docs/${thuong.id}/approve`, {});
    expect(r2.statusCode).toBe(400);
    expect(r2.json().error.message).toContain('có hoá đơn');
    // Đúng loại thì được: 6 hộp thường (có hoá đơn còn 6).
    const ok = await luu(sale([{ lineKey: 'd3', sku: SKU, qty: 6, unitPrice: 100_000 }]));
    await duyet(ok.id);
  });

  it('B8 mọi dòng bỏ tích Xuất VAT: tách thì chính phiếu đổi số thành số + "Z", không sinh phiếu thứ hai', async () => {
    const d = await luu(sale([{ lineKey: 'e1', sku: SKUZ, qty: 1, isGift: true, xuatVat: false }]));
    const r = await tach(d.id);
    expect(r.main).toBeNull();
    expect(r.z.id).toBe(d.id);
    expect(r.z.docNo).toBe(`${d.docNo}Z`);
  });

  it('B9 phiếu đã duyệt / đã là phiếu Z / không có dòng bỏ tích Xuất VAT thì không tách', async () => {
    expect((await req('POST', `${M}/docs/${main.id}/split-z`, {})).statusCode).toBe(409);
    expect((await req('POST', `${M}/docs/${zDoc.id}/split-z`, {})).statusCode).toBe(409);
    const d = await luu(sale([{ lineKey: 'f1', sku: SKU, qty: 1, unitPrice: 100_000 }]));
    expect((await req('POST', `${M}/docs/${d.id}/split-z`, {})).statusCode).toBe(400);
  });
});
