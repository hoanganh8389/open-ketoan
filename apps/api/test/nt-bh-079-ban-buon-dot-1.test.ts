// [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: test tích hợp bán buôn đợt 1 — Loại bán BH10 / BH20, loại đơn khi tính khuyến mại,
// máy chủ kiểm Loại đơn của khuyến mại, lý do xuất bán buôn khi nộp sổ, quyền Lập phiếu bán buôn, ký hiệu hoá đơn bán buôn THUE03 (đóng góp)
/**
 * Phiếu docs/nghiem-thu/ban-hang/NT-BH-079-ban-buon-dot-1.md §5.
 *   CN01, SUA79 Hộp R08 giá cửa hàng 100.000; khách KH079. KM79-SI: chỉ đơn bán sỉ, giảm 10 % SUA79; KM79-SO: chỉ đơn đặt hàng, giảm 5 %.
 *   Lý do XBBUON "Xuất bán buôn": doanh thu 51112, đối ứng 1311 (kế toán khai ở DM18 — test khai bằng API).
 */
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { useSecretsMasterKey } from '@bizcity/platform/core/secrets';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const PB = fileURLToPath(new URL('../../../modules/phieu-ban/', import.meta.url));
const HD = fileURLToPath(new URL('../../../modules/hoa-don-dien-tu/', import.meta.url));
const HAS = [POS, PB, HD].every((d) => existsSync(path.join(d, 'bizcity.module.json')));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const M = '/api/v1/m/phieu-ban';
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
type Ref = { key: string; version: number; hash: string };
type OrderOut = { id: string; saleType?: string; policyRefs?: Ref[]; lines: { lineKey: string; sku: string; discount?: number; isGift?: boolean; policyRef?: { key: string } }[] };

describe.skipIf(!HAS)('NT-BH-079 — bán buôn đợt 1: Loại bán, khuyến mại theo loại đơn, lý do xuất bán buôn, quyền, ký hiệu HĐĐT bán buôn', () => {
  let ctx: TestCtx;
  let kt: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  let refsSi: Ref[] = [];
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-079-${++k}-${Date.now()}` }) },
  });
  /** Nợ − Có theo tài khoản của mọi bút toán của một chứng từ. */
  const net = async (docKey: string) => {
    const rows = (await sql<{ account: string; n: string }>`
      SELECT l.account_code AS account, SUM(l.debit - l.credit) AS n
        FROM accounting_events a JOIN ledger_entries e ON e.event_id = a.id JOIN ledger_lines l ON l.entry_id = e.id
       WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${docKey}
       GROUP BY l.account_code ORDER BY l.account_code`.execute(db)).rows;
    return Object.fromEntries(rows.map((r) => [r.account, Number(r.n)] as const).filter(([, n]) => n !== 0)) as Record<string, number>;
  };
  const payloadOf = async (docKey: string) => (await sql<{ p: { reasonCode?: string } }>`
    SELECT payload AS p FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${docKey}`.execute(db)).rows[0]?.p;
  const order = async (who: TestCtx, saleType?: string) => req(who, 'POST', `${M}/orders`, {
    orderDate: TODAY, branchCode: 'CN01', validUntil: vnDate(3), partner: { code: 'KH079' }, lines: [{ lineKey: 'L1', sku: 'SUA79', qty: 2 }], ...(saleType ? { saleType } : {}),
  });
  const promoLine = (o: OrderOut) => o.lines.find((l) => l.sku === 'SUA79' && !l.isGift)!;
  const doc = (saleType: string | undefined, withPromo: boolean) => ({
    docType: 'sale', docDate: TODAY, branchCode: 'CN01', partner: { code: 'KH079' }, payments: [], ...(saleType ? { saleType } : {}),
    ...(withPromo ? { policyRefs: refsSi } : {}),
    lines: [{ lineKey: 'L1', sku: 'SUA79', qty: 2, unitPrice: 100_000, ...(withPromo ? { discount: 20_000, policyRef: { key: 'KM79-SI', version: 1, line: 'discount' } } : {}) }],
  });

  beforeAll(async () => {
    useSecretsMasterKey(randomBytes(32).toString('base64'));
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await runModuleMigrations('phieu-ban', path.join(PB, 'migrations'), { reads: READS });
    await runModuleMigrations('hoa-don-dien-tu', path.join(HD, 'migrations'), { reads: ['bizcity_read.branches'] });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-079', trx as never); });
    app = await buildApp();
    await sql`INSERT INTO branches (tenant_id, code, name) VALUES (${tenantId}, 'CN05', 'Cửa hàng 05') ON CONFLICT DO NOTHING`.execute(db);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA79', name: 'Sữa 79', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', '/api/v1/products/SUA79', { taxOutCode: 'R08' })).status).toBe(200);
    expect((await call(ctx, 'POST', '/api/v1/partners', { code: 'KH079', name: 'Đại lý 79' })).status).toBeLessThan(300);
    expect((await call(ctx, 'POST', '/api/v1/warehouses', { code: 'CN01-K79', branchCode: 'CN01', name: 'Kho bán CN01', isDefault: true })).status).toBe(201);
    await khaiGia(tenantId, [['SUA79', 'Hộp', 100_000]]);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    for (const [key, orderTypes, pct] of [['KM79-SI', ['wholesale'], 10], ['KM79-SO', ['so'], 5]] as const) {
      const r = await call(ctx, 'POST', '/api/v1/policies', {
        key, ruleContract: 'sale.promo.price_lines@2', effectiveFrom: vnDate(-1), reason: `NT-BH-079 ${key}`,
        params: { basis: 'qty', conditions: { orderTypes }, lines: [{ sku: 'SUA79', pct }] },
      });
      expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
    }
    const r = await call(ctx, 'PUT', '/api/v1/posting/reasons/XBBUON', { name: 'Xuất bán buôn', kind: 'out', counterAccount: '1311', revenueAccount: '51112' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    // Người dùng vai trò Kế toán: có phieu-ban:write và phieu-ban:wholesale (Hoàng chốt 02/12: mặc định chủ đơn vị + kế toán trưởng + kế toán).
    expect((await call(ctx, 'POST', '/api/v1/users', { email: 'kt079@test.vn', fullName: 'kt079', role: 'accountant', password: 'Pass@12345' })).status).toBe(201);
    const login = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'kt079@test.vn', password: 'Pass@12345' } });
    kt = { ...ctx, token: login.json().data.token };
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('Core đã nhận loại đơn: KM79-SI chỉ áp khi orderType = wholesale; KM79-SO chỉ khi so; không gửi (= bán lẻ) → không chương trình nào', async () => {
    const ev = async (orderType?: string) => (await call<{ data: { discounts: { amount: number }[]; applied: { policyRef: Ref }[]; policyRefs: Ref[] } }>(ctx, 'POST', '/api/v1/policies/evaluate', {
      docDate: TODAY, branchCode: 'CN01', lines: [{ lineKey: 'L1', sku: 'SUA79', qty: 2, price: 108_000 }], ...(orderType ? { orderType } : {}),
    })).body.data;
    const si = await ev('wholesale');
    expect(si.applied.map((a) => a.policyRef.key)).toEqual(['KM79-SI']);
    expect(si.discounts.map((d) => d.amount)).toEqual([21_600]);
    refsSi = si.policyRefs.map(({ key, version, hash }) => ({ key, version, hash }));
    expect((await ev('so')).applied.map((a) => a.policyRef.key)).toEqual(['KM79-SO']);
    expect((await ev()).applied).toEqual([]);
  });

  let wholesaleOrder: OrderOut;
  it('§5 BH20 đơn Bán buôn → lưu saleType, áp KM79-SI (giảm 20.000 trước thuế), không áp KM79-SO', async () => {
    const r = await order(ctx, 'wholesale');
    expect(r.statusCode, r.body).toBe(200);
    wholesaleOrder = r.json().data.order as OrderOut;
    expect(wholesaleOrder.saleType).toBe('wholesale');
    expect(promoLine(wholesaleOrder)).toMatchObject({ discount: 20_000, policyRef: { key: 'KM79-SI' } });
    expect(wholesaleOrder.policyRefs?.map((p) => p.key)).toEqual(['KM79-SI']);
  });

  it('§5 BH20 đơn Bán lẻ → loại đơn "đặt hàng": áp KM79-SO (giảm 10.000), không áp KM79-SI; lọc danh sách theo Loại bán', async () => {
    const r = await order(ctx);
    expect(r.statusCode, r.body).toBe(200);
    const o = r.json().data.order as OrderOut;
    expect(o.saleType).toBeUndefined();
    expect(promoLine(o)).toMatchObject({ discount: 10_000, policyRef: { key: 'KM79-SO' } });
    const list = async (saleType: string) => ((await req(ctx, 'GET', `${M}/orders?saleType=${saleType}&pageSize=50`)).json().data as OrderOut[]).map((x) => x.id);
    const ws = await list('wholesale');
    expect(ws).toContain(wholesaleOrder.id);
    expect(ws).not.toContain(o.id);
    const rs = await list('retail');
    expect(rs).toContain(o.id);
    expect(rs).not.toContain(wholesaleOrder.id);
  });

  it('§5 Copy đơn Bán buôn → đơn mới Bán buôn, khuyến mại tính lại theo loại đơn bán sỉ', async () => {
    const r = await req(ctx, 'POST', `${M}/orders/copy`, { from: 'order', id: wholesaleOrder.id });
    expect(r.statusCode, r.body).toBe(200);
    const o = r.json().data as OrderOut;
    expect(o.saleType).toBe('wholesale');
    expect(promoLine(o)).toMatchObject({ discount: 20_000, policyRef: { key: 'KM79-SI' } });
  });

  it('§5 BH10 phiếu Bán buôn mang KM79-SI → ghi được; phiếu Bán lẻ mang KM79-SI → 400 ở ô Loại bán', async () => {
    const good = await req(ctx, 'POST', `${M}/docs`, doc('wholesale', true));
    expect(good.statusCode, good.body).toBe(200);
    expect(good.json().data).toMatchObject({ saleType: 'wholesale', totals: { beforeTax: 180_000, tax: 14_400, total: 194_400 } });
    const bad = await req(ctx, 'POST', `${M}/docs`, doc(undefined, true));
    expect(bad.statusCode, bad.body).toBe(400);
    expect(bad.json().error.details).toMatchObject({ field: 'saleType', items: [{ key: 'KM79-SI', orderType: 'retail', why: 'chỉ áp đơn bán sỉ' }] });
    expect(bad.json().error.message).toContain('đổi Loại bán');
    const listed = (await req(ctx, 'GET', `${M}/docs?docType=sale&saleType=wholesale&pageSize=50`)).json().data as { id: string }[];
    expect(listed.map((x) => x.id)).toContain(good.json().data.id);
  });

  it('§5 duyệt phiếu Bán buôn khi CHƯA khai lý do → lý do mặc định (Có 51111, không reasonCode); phiếu Bán lẻ → Có 51111', async () => {
    for (const st of ['wholesale', undefined]) {
      const d = await req(ctx, 'POST', `${M}/docs`, doc(st, false));
      expect(d.statusCode, d.body).toBe(200);
      const id = d.json().data.id as string;
      const a = await req(ctx, 'POST', `${M}/docs/${id}/approve`, {});
      expect(a.statusCode, a.body).toBe(200);
      expect((await payloadOf(`phieu-ban:${id}`))?.reasonCode).toBeUndefined();
      const n = await net(`phieu-ban:${id}`);
      expect(n['51111']).toBe(-200_000);
      expect(n['51112']).toBeUndefined();
    }
  });

  const entryReasons = async (docKey: string) => (await sql<{ r: string | null }>`
    SELECT DISTINCT e.reason_code AS r FROM accounting_events a JOIN ledger_entries e ON e.event_id = a.id
     WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${docKey}`.execute(db)).rows.map((x) => x.r);
  // §2.3 đã kiểm: phiếu mang được lý do khác XBA (bút toán hàng ghi lý do XBBUON), NHƯNG bộ định khoản của lõi chọn tài khoản doanh thu theo
  // Quy tắc hạch toán (ACC41), không theo lý do → doanh thu vẫn 51111. Doanh thu riêng 51112 theo lý do: CHỜ CHỦ REPO mở (phiếu §7).
  // Khi lõi mở, đổi hai dòng 51111 / 51112 dưới đây.
  it('§5 khai Lý do xuất bán buôn XBBUON → phiếu Bán buôn nộp sổ mang lý do XBBUON (bút toán hàng ghi lý do); doanh thu theo ACC41 (51111) — 51112 chờ lõi', async () => {
    const s = await req(ctx, 'PUT', '/api/v1/settings/values/bizcity.phieu_ban.wholesale_reason', { key: 'bizcity.phieu_ban.wholesale_reason', value: 'XBBUON' });
    expect(s.statusCode, s.body).toBe(200);
    expect((await req(ctx, 'GET', `${M}/order-settings`)).json().data.wholesale).toMatchObject({ key: 'bizcity.phieu_ban.wholesale_reason', reason: 'XBBUON' });
    const approve = async (st?: string) => {
      const d = await req(ctx, 'POST', `${M}/docs`, doc(st, false));
      const id = d.json().data.id as string;
      const a = await req(ctx, 'POST', `${M}/docs/${id}/approve`, {});
      expect(a.statusCode, a.body).toBe(200);
      return id;
    };
    const w = await approve('wholesale');
    expect((await payloadOf(`phieu-ban:${w}`))?.reasonCode).toBe('XBBUON');
    expect(await entryReasons(`phieu-ban:${w}`)).toEqual(['XBBUON']);
    const nw = await net(`phieu-ban:${w}`);
    expect(nw['51111']).toBe(-200_000);
    expect(nw['51112']).toBeUndefined();
    expect(Object.values(nw).reduce((a, b) => a + b, 0)).toBe(0);
    const r = await approve();
    expect((await payloadOf(`phieu-ban:${r}`))?.reasonCode).toBeUndefined();
    expect(await entryReasons(`phieu-ban:${r}`)).toEqual(['XBA']);
    expect((await net(`phieu-ban:${r}`))['51111']).toBe(-200_000);
  });

  // [2026-12-02 01:54 PM Võ Hoàng] NGHIEM-THU — NT-BH-079: Hoàng chốt 02/12 — quyền Lập phiếu bán buôn mặc định thêm vai trò Kế toán; ca 403 khi thiếu quyền khoá ở test module (checkWholesale) (đóng góp)
  it('§2.5 vai trò Kế toán mặc định có phieu-ban:wholesale: ghi phiếu / đơn Bán buôn → được; Bán lẻ → được', async () => {
    const me = await ctx.app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { authorization: `Bearer ${kt.token}` } });
    expect(JSON.stringify(me.json())).toContain('phieu-ban:wholesale');
    const d = await req(kt, 'POST', `${M}/docs`, doc('wholesale', false));
    expect(d.statusCode, d.body).toBe(200);
    expect(d.json().data.saleType).toBe('wholesale');
    expect((await order(kt, 'wholesale')).statusCode).toBe(200);
    expect((await req(kt, 'POST', `${M}/docs`, doc(undefined, false))).statusCode).toBe(200);
    expect((await order(kt)).statusCode).toBe(200);
  });

  it('§5 THUE03: sổ ký hiệu bán buôn C26TBB, CN05 riêng C26TBN → xuất cho cầu nối đúng ký hiệu bán buôn từng chi nhánh', async () => {
    const H = '/api/v1/m/hoa-don-dien-tu';
    const so = await req(ctx, 'PUT', `${H}/cai-dat/so`, { version: 0, trangThai: 'nhap', templateCode: '1/001', invoiceSeries: 'C26TLE', invoiceSeriesWholesale: 'C26TBB' });
    expect(so.statusCode, so.body).toBe(200);
    expect(so.json().data.oDaDoi).toContain('invoiceSeriesWholesale');
    const cn = await req(ctx, 'PUT', `${H}/cai-dat/chi-nhanh/CN05`, { branchCode: 'CN05', version: 0, invoiceSeriesWholesale: 'C26TBN' });
    expect(cn.statusCode, cn.body).toBe(200);
    const ex = (await req(ctx, 'GET', `${H}/cai-dat/export`)).json().data as { chiNhanh: { branchCode: string; invoiceSeries: string; invoiceSeriesWholesale: string; wholesaleSeriesFrom: string }[] };
    const by = Object.fromEntries(ex.chiNhanh.map((c) => [c.branchCode, c]));
    expect(by.CN01).toMatchObject({ invoiceSeries: 'C26TLE', invoiceSeriesWholesale: 'C26TBB', wholesaleSeriesFrom: 'so' });
    expect(by.CN05).toMatchObject({ invoiceSeries: 'C26TLE', invoiceSeriesWholesale: 'C26TBN', wholesaleSeriesFrom: 'chi-nhanh' });
    const read = (await req(ctx, 'GET', `${H}/cai-dat`)).json().data as { so: { invoiceSeriesWholesale: string }; chiNhanh: { branchCode: string; effectiveSeriesWholesale: string }[] };
    expect(read.so.invoiceSeriesWholesale).toBe('C26TBB');
    expect(read.chiNhanh.find((c) => c.branchCode === 'CN05')?.effectiveSeriesWholesale).toBe('C26TBN');
  });
});
