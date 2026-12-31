// [2026-12-15 01:12 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: test tích hợp phân hệ Bán của ô "Xuất VAT" trên dòng mặt hàng — đơn đặt hàng BH20, phiếu bán
// [2026-12-26 04:58 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
// BH10, chính sách bán BH18 (đặc tả kế toán 11/12: US-HANG0-01, 03, 04) (đóng góp)
/**
 * Dữ liệu: CN01 kho bán mặc định; mặt hàng A124 / B124 / C124 (R08, khai thuế), D124 bỏ tích Khai thuế; quà Q124; khách KH124.
 * Chính sách KM124-CK (price_lines@2, giảm 10 % A124 và B124, A124 bỏ tích Xuất VAT); KM124-QUA (buy_x_get_y@2, mua C124 tặng Q124, quà bỏ tích).
 * Người dùng: chủ đơn vị (có quyền thue:vat-flag-clear); kế toán kt124 bị vai trò Cấm "Bỏ tích Xuất VAT" (thu hồi lần gán = cấp lại quyền).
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
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const PB = fileURLToPath(new URL('../../../modules/phieu-ban/', import.meta.url));
const HAS = existsSync(path.join(POS, 'bizcity.module.json')) && existsSync(path.join(PB, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.stock_on_hand_z', 'bizcity_read.warehouses'];
const M = '/api/v1/m/phieu-ban';
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
const MSG_KHONG_QUYEN = 'Bạn không có quyền thay đổi Xuất VAT. Vui lòng liên hệ quản trị hệ thống.';
const MSG_DA_KHOA = 'Không thể thay đổi Xuất VAT do chứng từ đã xuất hóa đơn/kê khai thuế.';
const MSG_KHONG_HD = 'Đơn hàng không có mặt hàng cần xuất hóa đơn.';

type Ref = { key: string; version: number; hash: string };
type Line = { lineKey: string; sku: string; qty: number; unitPrice?: number; discount?: number; isGift?: boolean; xuatVat?: boolean | null; policyRef?: { key: string; version: number; line?: string } };
type Doc = { id: string; docNo: string; status: string; xuatVatKhoa?: boolean; invoice?: { no: string }; lines: Line[]; totals: { beforeTax: number; tax: number; total: number } };
type Order = { id: string; lines: Line[]; policyRefs?: Ref[] };
// [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — hàng không hoá đơn = mã đuôi Z: A124Z (giảm giá bỏ tích), D124Z (không khai thuế), Q124Z (quà bỏ tích) — docs/nghiep-vu/72 (đóng góp)
const vat = (ls: readonly Line[]) => Object.fromEntries(ls.map((l) => [`${l.sku}${l.isGift ? '+' : ''}`, l.xuatVat !== false]));

describe.skipIf(!HAS)('NT-BH-124 — Xuất VAT trên dòng: đơn đặt hàng, phiếu bán, chính sách bán (phân hệ Bán)', () => {
  let ctx: TestCtx;
  let kt: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let ktId = '';
  let camId = '';
  let ganCam = '';
  let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-124-${++k}-${Date.now()}` }) },
  });
  const ok = async <T>(p: Promise<{ statusCode: number; body: string; json: () => { data: T } }>) => { const r = await p; expect(r.statusCode, r.body).toBeLessThan(300); return r.json().data; };
  const sale = (lines: Line[], over: Record<string, unknown> = {}) => ({ docType: 'sale', docDate: TODAY, branchCode: 'CN01', partner: { code: 'KH124' }, payments: [], lines, ...over });
  const order = (lines: Line[]) => ({ orderDate: TODAY, validUntil: vnDate(3), branchCode: 'CN01', partner: { code: 'KH124' }, lines });
  const pub = async (key: string, ruleContract: string, params: unknown) => {
    const r = await call(ctx, 'POST', '/api/v1/policies', { key, ruleContract, effectiveFrom: vnDate(-1), reason: `NT-BH-124 ${key}`, params });
    expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
  };
  const ckParams = (noVatItems: string[]) => ({ basis: 'qty', lines: [{ sku: 'A124Z', pct: 10 }, { sku: 'B124', pct: 10 }], ...(noVatItems.length ? { noVatItems } : {}) });
  const evaluate = async (lines: { lineKey: string; sku: string; qty: number; price: number }[]) => (await call<{ data: {
    gifts: { sku: string; z?: boolean; xuatVat?: boolean; policyRef: { key: string } }[]; discounts: { lineKey: string; sku: string; xuatVat?: boolean; policyRef: { key: string; version: number } }[]; policyRefs: Ref[];
  } }>(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: TODAY, branchCode: 'CN01', lines })).body.data;
  /** Nợ − Có theo tài khoản của chứng từ (để xem doanh thu ghi nhận). */
  const net = async (docKey: string) => Object.fromEntries((await sql<{ account: string; n: string }>`
    SELECT l.account_code AS account, SUM(l.debit - l.credit) AS n
      FROM accounting_events a JOIN ledger_entries e ON e.event_id = a.id JOIN ledger_lines l ON l.entry_id = e.id
     WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${docKey} GROUP BY l.account_code`.execute(db)).rows.map((r) => [r.account, Number(r.n)]));
  /** Sổ kho của một số phiếu: cờ hoá đơn → tổng số lượng. */
  const soKho = async (docNo: string) => Object.fromEntries((await sql<{ hoa_don: string; qty: string }>`
    SELECT m.hoa_don, sum(m.qty)::text AS qty FROM inventory_movements m JOIN accounting_events e ON e.id = m.event_id
     WHERE m.tenant_id = ${tenantId} AND e.payload->>'docNo' = ${docNo} GROUP BY m.hoa_don`.execute(db)).rows.map((r) => [r.hoa_don, Number(r.qty)]));
  /** Hoá đơn đầu ra (bảng kê thuế GTGT đầu ra) của một số phiếu: dòng mã + tiền. */
  const hoaDonRa = async (docNo: string) => (await sql<{ invoice_no: string; sku: string; amount: string; tax: string }>`
    SELECT i.invoice_no, l.sku, l.amount_before_tax::text AS amount, l.tax_amount::text AS tax FROM tax_invoices i JOIN tax_invoice_lines l ON l.tax_invoice_id = i.id
     WHERE i.tenant_id = ${tenantId} AND i.direction = 'output' AND i.doc_no = ${docNo} AND i.status <> 'cancelled' ORDER BY l.line_no`.execute(db)).rows
    .map((r) => ({ invoiceNo: r.invoice_no, sku: r.sku, amount: Number(r.amount), tax: Number(r.tax) }));

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await runModuleMigrations('phieu-ban', path.join(PB, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-124', trx as never); });
    app = await buildApp();
    for (const sku of ['A124', 'A124Z', 'B124', 'C124', 'D124Z', 'Q124Z']) {
      expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku, name: `Hàng ${sku}`, unit: 'Hộp' }] })).status).toBeLessThan(300);
      expect((await call(ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: 'R08' })).status).toBe(200);
    }
    expect((await call(ctx, 'PUT', '/api/v1/catalog/products/D124Z', { declareTax: false })).status).toBe(200);
    expect((await call(ctx, 'POST', '/api/v1/partners', { code: 'KH124', name: 'Khách 124' })).status).toBeLessThan(300);
    expect((await call(ctx, 'POST', '/api/v1/warehouses', { code: 'CN01-K124', branchCode: 'CN01', name: 'Kho bán CN01', isDefault: true })).status).toBe(201);
    // Giá cửa hàng (gồm thuế) — đơn đặt hàng tính khuyến mại theo bảng giá.
    await khaiGia(tenantId, [['A124', 'Hộp', 108_000], ['B124', 'Hộp', 108_000], ['C124', 'Hộp', 54_000], ['D124Z', 'Hộp', 10_800], ['Q124Z', 'Hộp', 10_800], ['A124Z', 'Hộp', 108_000]]);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['A124', 50, 'Hộp'], ['B124', 50, 'Hộp'], ['C124', 50, 'Hộp']], '2026-10-01', 'NHAP-124', 'CN01-K124');
    await nhapTon(ctx, 'CN01', [['A124Z', 20, 'Hộp'], ['Q124Z', 50, 'Hộp']], '2026-10-01', 'NHAP-124Z', 'CN01-K124');
    await pub('KM124-CK', 'sale.promo.price_lines@2', ckParams(['A124Z']));
    await pub('KM124-QUA', 'sale.promo.buy_x_get_y@2', { buy: { items: [{ sku: 'C124', qty: 1 }], mode: 'each' }, get: { options: [{ sku: 'Q124Z', qty: 1 }], choose: 1 }, noVatGifts: ['Q124Z'] });
    // Kế toán kt124: vị trí Kế toán trưởng + lần gán vai trò Cấm "Bỏ tích Xuất VAT".
    const u = await call(ctx, 'POST', '/api/v1/users', { email: 'kt124@test.vn', fullName: 'kt124', role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    ktId = String(u.body.data.id);
    // Vị trí nền KTT: lập đơn / phiếu bán (phieu-ban:write) và có sẵn thue:vat-flag-clear — để AC1/AC2 thu hồi lần gán Cấm là đổi được.
    expect((await ganViTri(ctx, ktId, VI_TRI.keToanTruong)).status).toBeLessThan(300);
    const login = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'kt124@test.vn', password: 'Pass@12345' } });
    kt = { ...ctx, token: login.json().data.token };
    camId = String((await call(ctx, 'POST', '/api/v1/roles', { code: 'cam_xuat_vat', label: 'Cấm bỏ tích Xuất VAT', kind: 'restriction', reason: 'NT-BH-124' })).body.data.id);
    expect((await call(ctx, 'POST', `/api/v1/roles/${camId}/rules`, { permission: 'thue:vat-flag-clear', effect: 'deny', reason: 'NT-BH-124' })).status).toBe(201);
    ganCam = String((await call(ctx, 'POST', `/api/v1/users/${ktId}/roles`, { tenantRoleId: camId, reason: 'NT-BH-124' })).body.data.id);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  describe('US-HANG0-01 — đánh dấu dòng không xuất VAT', () => {
    it('AC1 dòng mới không áp chính sách: mặc định có tích Xuất VAT (máy chủ không lưu cờ); mặt hàng bỏ tích Khai thuế → mặc định bỏ tích', async () => {
      const d = await ok<Doc>(req(ctx, 'POST', `${M}/docs`, sale([{ lineKey: 'a', sku: 'B124', qty: 1, unitPrice: 10_000 }, { lineKey: 'b', sku: 'D124Z', qty: 1, unitPrice: 10_000 }])));
      expect(d.lines[0]).not.toHaveProperty('xuatVat');
      expect(vat(d.lines)).toEqual({ B124: true, D124Z: false });
      const o = await ok<{ order: Order }>(req(ctx, 'POST', `${M}/orders`, order([{ lineKey: 'L1', sku: 'D124Z', qty: 1, unitPrice: 10_000 }, { lineKey: 'L2', sku: 'C124', qty: 1, unitPrice: 50_000 }])));
      expect(o.order.lines.find((l) => l.sku === 'C124')!.xuatVat).toBeUndefined();
      expect(vat(o.order.lines)).toEqual({ D124Z: false, C124: true, 'Q124Z+': false });
      await ok(req(ctx, 'DELETE', `${M}/docs/${d.id}`));
    });

    let chinh: Doc; let phieuZ: Doc;
    it('AC4 phiếu 3 dòng, 1 dòng bỏ tích, có số hoá đơn: tách → phiếu chính 2 dòng giữ hoá đơn, phiếu số + Z 1 dòng không hoá đơn', async () => {
      const d = await ok<Doc>(req(ctx, 'POST', `${M}/docs`, sale([
        { lineKey: 'a', sku: 'B124', qty: 2, unitPrice: 100_000 }, { lineKey: 'b', sku: 'C124', qty: 1, unitPrice: 50_000 },
        { lineKey: 'c', sku: 'A124Z', qty: 10, unitPrice: 20_000, xuatVat: false },
      ], { invoice: { no: 'HD124001', serial: 'C26TAA', date: TODAY } })));
      expect(vat(d.lines)).toEqual({ B124: true, C124: true, A124Z: false });
      const r = await ok<{ main: Doc; z: Doc }>(req(ctx, 'POST', `${M}/docs/${d.id}/split-z`, {}));
      chinh = r.main; phieuZ = r.z;
      expect(chinh.lines.map((l) => l.sku)).toEqual(['B124', 'C124']);
      expect(chinh.invoice?.no).toBe('HD124001');
      expect(chinh.totals).toEqual({ beforeTax: 250_000, tax: 20_000, total: 270_000 });
      expect(phieuZ.docNo).toBe(`${chinh.docNo}Z`);
      expect(phieuZ.invoice).toBeUndefined();
      expect(phieuZ.lines).toMatchObject([{ sku: 'A124Z', qty: 10, xuatVat: false }]);
    });

    it('AC2 / AC4 duyệt: hoá đơn đầu ra chỉ có 2 dòng có Xuất VAT, tiền + thuế tính trên 2 dòng; phiếu Z không có trên bảng kê đầu ra', async () => {
      await ok(req(ctx, 'POST', `${M}/docs/${chinh.id}/approve`, {}));
      await ok(req(ctx, 'POST', `${M}/docs/${phieuZ.id}/approve`, {}));
      const hd = await hoaDonRa(chinh.docNo);
      expect(hd.map((x) => [x.invoiceNo, x.sku, x.amount, x.tax])).toEqual([['HD124001', 'B124', 200_000, 16_000], ['HD124001', 'C124', 50_000, 4_000]]);
      expect(await hoaDonRa(phieuZ.docNo)).toEqual([]);
    });

    // [2026-12-15 12:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-125 (Hoàng chốt 15/12): phiếu Z không ghi 33311, cả tiền gồm thuế vào doanh thu (đóng góp)
    it('AC7 dòng không xuất VAT vẫn ghi doanh thu — cả 216.000 gồm thuế, không có 33311 (NT-BH-125) — và trừ tồn 10 hộp (sổ kho cờ không hoá đơn)', async () => {
      const n = await net(`phieu-ban:${phieuZ.id}`);
      const revenue = Object.entries(n).filter(([a]) => a.startsWith('511')).reduce((s, [, v]) => s + v, 0);
      expect(revenue).toBe(-216_000);
      expect(Object.entries(n).filter(([a, v]) => a.startsWith('3331') && v !== 0), JSON.stringify(n)).toEqual([]);
      expect(await soKho(phieuZ.docNo)).toEqual({ khong_hoa_don: -10 });
    });

    it('AC5 mọi dòng bỏ tích mà nhập số hoá đơn → không lưu, báo đúng câu', async () => {
      const r = await req(ctx, 'POST', `${M}/docs`, sale([{ lineKey: 'a', sku: 'A124Z', qty: 1, unitPrice: 10_000, xuatVat: false }], { invoice: { no: 'HD124002', date: TODAY } }));
      expect(r.statusCode).toBe(400);
      expect(r.json().error.message).toBe(MSG_KHONG_HD);
      // Phiếu số đuôi Z (phiếu không hoá đơn) cũng không nhận số hoá đơn.
      const z = await req(ctx, 'PUT', `${M}/docs/${phieuZ.id}`, { ...sale(phieuZ.lines), docNo: phieuZ.docNo, invoice: { no: 'HD124003', date: TODAY } });
      expect(z.statusCode).toBe(400);
      expect(z.json().error.message).toBe(MSG_KHONG_HD);
    });

    // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — BỎ (31/12): Xuất VAT không chỉnh tay nữa, theo mã hàng (mã đuôi Z = không xuất VAT); không còn quyền / khoá / kế thừa chính sách cho ô này (đóng góp)
    it.skip('AC6 chứng từ đã xuất hoá đơn: không đổi Xuất VAT (đã duyệt, hoặc phiếu điều chỉnh giữ số hoá đơn) — báo đúng câu; màn được cờ khoá', async () => {
      const lines = chinh.lines.map((l) => (l.sku === 'C124' ? { ...l, xuatVat: false } : l));
      const r1 = await req(ctx, 'PUT', `${M}/docs/${chinh.id}`, { ...sale(lines), docNo: chinh.docNo, invoice: { no: 'HD124001', date: TODAY } });
      expect(r1.statusCode).toBe(409);
      expect(r1.json().error.message).toBe(MSG_DA_KHOA);
      // [2026-12-17 Nguyễn Văn Thủy] DIEUCHINH — luật 16/12: không bỏ duyệt; phiếu điều chỉnh giữ số hoá đơn đã xuất vẫn khoá Xuất VAT; đổi hoá đơn (thay thế) thì được đổi (đóng góp)
      expect((await req(ctx, 'POST', `${M}/docs/${chinh.id}/unapprove`, { reason: 'Thử NT-BH-124' })).statusCode).toBe(409);
      const dcBody = (ls: typeof lines, inv: string, note?: string) => ({ ...sale(ls), invoice: { no: inv, date: TODAY }, adjustOf: { id: chinh.id, reason: 'Thử NT-BH-124' }, ...(note ? { note } : {}) });
      const r2 = await req(ctx, 'POST', `${M}/docs`, dcBody(lines, 'HD124001'));
      expect(r2.statusCode).toBe(409);
      expect(r2.json().error.message).toBe(MSG_DA_KHOA);
      // Không đổi ô thì điều chỉnh khác vẫn được (ghi chú); nháp điều chỉnh mang cờ khoá, sửa nháp đổi ô vẫn chặn.
      const hienTai = await ok<Doc>(req(ctx, 'GET', `${M}/docs/${chinh.id}`));
      const dc = await ok<Doc>(req(ctx, 'POST', `${M}/docs`, dcBody(hienTai.lines, 'HD124001', 'Sửa ghi chú')));
      expect(dc.status).toBe('draft');
      expect(dc.xuatVatKhoa).toBe(true);
      const r3 = await req(ctx, 'PUT', `${M}/docs/${dc.id}`, { ...sale(lines), docNo: dc.docNo, invoice: { no: 'HD124001', date: TODAY } });
      expect(r3.statusCode).toBe(409);
      expect(r3.json().error.message).toBe(MSG_DA_KHOA);
      // Hoá đơn thay thế (số mới) hết khoá — nhưng mã thường bỏ tích Xuất VAT bị chặn: hàng không hoá đơn phải dùng mã đuôi Z.
      // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — bỏ tích Xuất VAT trên mã thường không còn hợp lệ (đóng góp)
      const dc2 = await req(ctx, 'PUT', `${M}/docs/${dc.id}`, { ...sale(lines), docNo: dc.docNo, invoice: { no: 'HD124009', date: TODAY } });
      expect(dc2.statusCode).toBe(400);
      expect(dc2.json().error.message).toMatch(/chỉ được chứa mã hàng đuôi Z/);
      await ok(req(ctx, 'POST', `${M}/docs/${dc.id}/cancel`, { reason: 'Thử xong' }));
    });
  });

  describe('US-HANG0-03 — kế thừa Xuất VAT từ chính sách bán (BH18)', () => {
    it('Core tính chính sách: dòng giảm A124 mang xuatVat false, B124 không; quà Q124 bỏ tích mang xuatVat false (và z cho máy bán)', async () => {
      const ev = await evaluate([{ lineKey: 'a', sku: 'A124Z', qty: 1, price: 108_000 }, { lineKey: 'b', sku: 'B124', qty: 1, price: 108_000 }, { lineKey: 'c', sku: 'C124', qty: 1, price: 54_000 }]);
      expect(ev.discounts.map((d) => [d.sku, d.xuatVat ?? true])).toEqual([['A124Z', false], ['B124', true]]);
      expect(ev.gifts.map((g) => [g.sku, g.xuatVat, g.z])).toEqual([['Q124Z', false, true]]);
    });

    let db001: Order; let db002: Order;
    it('AC1 / AC2 đơn đặt hàng áp KM124-CK: A124 mặc định bỏ tích, B124 có tích; quà Q124 của KM124-QUA bỏ tích', async () => {
      db001 = (await ok<{ order: Order }>(req(ctx, 'POST', `${M}/orders`, order([
        { lineKey: 'L1', sku: 'A124Z', qty: 2, unitPrice: 100_000 }, { lineKey: 'L2', sku: 'B124', qty: 2, unitPrice: 100_000 }, { lineKey: 'L3', sku: 'C124', qty: 1, unitPrice: 50_000 },
      ])))).order;
      expect(db001.lines.find((l) => l.sku === 'A124Z')!.policyRef?.key).toBe('KM124-CK');
      expect(vat(db001.lines)).toEqual({ A124Z: false, B124: true, C124: true, 'Q124Z+': false });
      db002 = (await ok<{ order: Order }>(req(ctx, 'POST', `${M}/orders`, order([{ lineKey: 'L1', sku: 'B124', qty: 1, unitPrice: 100_000 }])))).order;
      expect(vat(db002.lines)).toEqual({ B124: true });
    });

    it('AC1 phiếu bán BH10 áp KM124-CK (dòng mang chương trình, không gửi ô): A124 bỏ tích theo chính sách', async () => {
      const ev = await evaluate([{ lineKey: 'a', sku: 'A124Z', qty: 1, price: 108_000 }]);
      const ref = ev.discounts[0]!.policyRef;
      const d = await ok<Doc>(req(ctx, 'POST', `${M}/docs`, sale([{ lineKey: 'a', sku: 'A124Z', qty: 1, unitPrice: 100_000, discount: 10_000, policyRef: { key: ref.key, version: ref.version, line: 'discount' } }],
        { policyRefs: ev.policyRefs.map(({ key, version, hash }) => ({ key, version, hash })) })));
      expect(vat(d.lines)).toEqual({ A124Z: false });
      await ok(req(ctx, 'DELETE', `${M}/docs/${d.id}`));
    });

    // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — BỎ (31/12): Xuất VAT không chỉnh tay nữa, theo mã hàng (mã đuôi Z = không xuất VAT); không còn quyền / khoá / kế thừa chính sách cho ô này (đóng góp)
    it.skip('AC3 người có quyền tích lại A124 trên DB001 → lưu có tích; chính sách vẫn bỏ tích A124', async () => {
      const lines = db001.lines.map((l) => (l.sku === 'A124Z' ? { ...l, xuatVat: true } : l));
      db001 = (await ok<Order>(req(ctx, 'PUT', `${M}/orders/${db001.id}`, order(lines))));
      expect(vat(db001.lines)).toMatchObject({ A124Z: true, B124: true });
      const ev = await evaluate([{ lineKey: 'a', sku: 'A124Z', qty: 1, price: 108_000 }]);
      expect(ev.discounts[0]!.xuatVat).toBe(false);
    });

    // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — BỎ (31/12): Xuất VAT không chỉnh tay nữa, theo mã hàng (mã đuôi Z = không xuất VAT); không còn quyền / khoá / kế thừa chính sách cho ô này (đóng góp)
    it.skip('AC4 người có quyền bỏ tích B124 trên DB002 → lưu bỏ tích; chính sách vẫn có tích B124', async () => {
      db002 = await ok<Order>(req(ctx, 'PUT', `${M}/orders/${db002.id}`, order(db002.lines.map((l) => ({ ...l, xuatVat: false })))));
      expect(vat(db002.lines)).toEqual({ B124: false });
      const ev = await evaluate([{ lineKey: 'b', sku: 'B124', qty: 1, price: 108_000 }]);
      expect(ev.discounts[0]!.xuatVat).toBeUndefined();
    });

    it('AC6 sửa chính sách (tích lại A124): đơn đã lưu giữ nguyên; đơn lập sau đó A124 có tích', async () => {
      const truoc = (await ok<{ order: Order }>(req(ctx, 'POST', `${M}/orders`, order([{ lineKey: 'L1', sku: 'A124Z', qty: 1, unitPrice: 100_000 }])))).order;
      expect(vat(truoc.lines)).toEqual({ A124Z: false });
      await pub('KM124-CK', 'sale.promo.price_lines@2', ckParams([]));
      const lai = await ok<{ lines: Line[] }>(req(ctx, 'GET', `${M}/orders/${truoc.id}`));
      expect(vat(lai.lines)).toEqual({ A124Z: false });
      const sau = (await ok<{ order: Order }>(req(ctx, 'POST', `${M}/orders`, order([{ lineKey: 'L1', sku: 'A124Z', qty: 1, unitPrice: 100_000 }])))).order;
      expect(sau.lines[0]!.policyRef?.version).toBe(2);
      expect(vat(sau.lines)).toEqual({ A124Z: false }); // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — mã đuôi Z luôn không hoá đơn (không khai thuế), chính sách bỏ đánh dấu không làm mã Z có tích (đóng góp)
      await pub('KM124-CK', 'sale.promo.price_lines@2', ckParams(['A124Z']));
    });
  });

  describe('US-HANG0-04 — quyền "Bỏ tích Xuất VAT" (thue:vat-flag-clear)', () => {
    let db005: Order;
    // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — BỎ (31/12): Xuất VAT không chỉnh tay nữa, theo mã hàng (mã đuôi Z = không xuất VAT); không còn quyền / khoá / kế thừa chính sách cho ô này (đóng góp)
    it.skip('AC3 người không có quyền bỏ tích dòng → không lưu, báo đúng câu; dòng vẫn có tích', async () => {
      const r = await req(kt, 'POST', `${M}/docs`, sale([{ lineKey: 'a', sku: 'B124', qty: 1, unitPrice: 10_000, xuatVat: false }]));
      expect(r.statusCode).toBe(403);
      expect(r.json().error.message).toBe(MSG_KHONG_QUYEN);
      const o = await req(kt, 'POST', `${M}/orders`, order([{ lineKey: 'L1', sku: 'B124', qty: 1, unitPrice: 10_000, xuatVat: false }]));
      expect(o.statusCode).toBe(403);
      expect(o.json().error.message).toBe(MSG_KHONG_QUYEN);
    });

    it('AC4 người không có quyền vẫn nhận kế thừa: đơn áp KM124-CK có A124 bỏ tích (gửi đúng giá trị kế thừa cũng được)', async () => {
      db005 = (await ok<{ order: Order }>(req(kt, 'POST', `${M}/orders`, order([{ lineKey: 'L1', sku: 'A124Z', qty: 1, unitPrice: 100_000 }])))).order;
      expect(vat(db005.lines)).toEqual({ A124Z: false });
      db005 = await ok<Order>(req(kt, 'PUT', `${M}/orders/${db005.id}`, order(db005.lines.map((l) => ({ ...l, xuatVat: false })))));
      expect(vat(db005.lines)).toEqual({ A124Z: false });
      // Mặt hàng bỏ tích Khai thuế: dòng mới mặc định bỏ tích — người không có quyền vẫn lập được.
      const d = await ok<Doc>(req(kt, 'POST', `${M}/docs`, sale([{ lineKey: 'a', sku: 'D124Z', qty: 1, unitPrice: 10_000 }])));
      expect(vat(d.lines)).toEqual({ D124Z: false });
    });

    // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — BỎ (31/12): Xuất VAT không chỉnh tay nữa, theo mã hàng (mã đuôi Z = không xuất VAT); không còn quyền / khoá / kế thừa chính sách cho ô này (đóng góp)
    it.skip('AC5 người không có quyền tích lại dòng kế thừa bỏ tích → không lưu, báo đúng câu; dòng giữ bỏ tích', async () => {
      const r = await req(kt, 'PUT', `${M}/orders/${db005.id}`, order(db005.lines.map((l) => ({ ...l, xuatVat: true }))));
      expect(r.statusCode).toBe(403);
      expect(r.json().error.message).toBe(MSG_KHONG_QUYEN);
      expect(vat((await ok<{ lines: Line[] }>(req(kt, 'GET', `${M}/orders/${db005.id}`))).lines)).toEqual({ A124Z: false });
    });

    // [2026-12-31 09:21 AM Nguyễn Văn Thủy] MA-Z — BỎ (31/12): Xuất VAT không chỉnh tay nữa, theo mã hàng (mã đuôi Z = không xuất VAT); không còn quyền / khoá / kế thừa chính sách cho ô này (đóng góp)
    it.skip('AC1 / AC2 quản trị cấp lại quyền (thu hồi lần gán Cấm) → lần thao tác tiếp theo đổi được ở phân hệ Bán', async () => {
      expect((await call(ctx, 'POST', `/api/v1/users/${ktId}/roles/${ganCam}/revoke`, { reason: 'Cấp quyền Bỏ tích Xuất VAT' })).status).toBe(200);
      const o = await ok<Order>(req(kt, 'PUT', `${M}/orders/${db005.id}`, order(db005.lines.map((l) => ({ ...l, xuatVat: true })))));
      expect(vat(o.lines)).toEqual({ A124Z: true });
      // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — có quyền rồi vẫn không bỏ tích được mã thường — hàng không hoá đơn phải dùng mã đuôi Z (400, không còn 403) (đóng góp)
      const d = await req(kt, 'POST', `${M}/docs`, sale([{ lineKey: 'a', sku: 'B124', qty: 1, unitPrice: 10_000, xuatVat: false }]));
      expect(d.statusCode).toBe(400);
      expect(d.json().error.message).toMatch(/chỉ được chứa mã hàng đuôi Z/);
    });
  });
});
