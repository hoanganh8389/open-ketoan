// [2026-12-24 10:20 PM Nguyễn Văn Thủy] BAN-BUON — test chứng từ Bán buôn (BH32): một phiếu kiêm xuất kho, lý do thường / nội bộ, số dải BB, điều chỉnh, quyền (đóng góp)
// [2026-12-26 04:25 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Chứng từ Bán buôn (BH32, docs/nghiep-vu/71-ban-buon.md) = phiếu bán module phieu-ban, Loại bán = Bán buôn, Lý do chọn trên phiếu.
 *   - Đơn vị mới có sẵn lý do XBBUON / XCN / XCN3 (gói nền 1.3.0); XCN, XCN3 có cờ giá vốn theo giá bán (bán nội bộ).
 *   - XBBUON: số BB…, ghi sổ → Nợ 1311 / Có 51111 + 33311, bút toán mang lý do XBBUON, kho trừ đúng số lượng (không phiếu xuất con).
 *   - XCN: đơn giá = giá vốn tạm tính (người dùng / màn điền) → Nợ 13681 / Có 51116 + thuế, giá vốn ghi ngay Nợ 6326 / Có 1561 = tiền hàng.
 *   - Lập điều chỉnh phiếu đã ghi sổ: phiếu cũ đảo (bút toán + kho), phiếu mới số BB kế tiếp — sổ và tồn theo phiếu mới.
 *   - Thiếu quyền Ghi sổ phiếu bán buôn (vai trò hạn chế Cấm phieu-ban:wholesale-approve) → 403; Huỷ thiếu wholesale-adjust → 403.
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
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const PB = fileURLToPath(new URL('../../../modules/phieu-ban/', import.meta.url));
const HAS = [POS, PB].every((d) => existsSync(path.join(d, 'bizcity.module.json')));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.stock_on_hand_z', 'bizcity_read.warehouses', 'bizcity_read.item_kinds'];
const M = '/api/v1/m/phieu-ban';
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
const SKU = 'SUA32';

describe.skipIf(!HAS)('BH32 — chứng từ Bán buôn kiêm xuất kho', () => {
  let ctx: TestCtx;
  let han: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `bh32-${++k}-${Date.now()}` }) },
  });
  /** Nợ − Có theo tài khoản của mọi bút toán (kể cả bút toán đảo) của một chứng từ. */
  const net = async (docKey: string) => {
    const rows = (await sql<{ account: string; n: string }>`
      SELECT l.account_code AS account, SUM(l.debit - l.credit) AS n
        FROM accounting_events a JOIN ledger_entries e ON e.event_id = a.id JOIN ledger_lines l ON l.entry_id = e.id
       WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${docKey}
       GROUP BY l.account_code ORDER BY l.account_code`.execute(db)).rows;
    return Object.fromEntries(rows.map((r) => [r.account, Number(r.n)] as const).filter(([, n]) => n !== 0)) as Record<string, number>;
  };
  const reasonsOf = async (docKey: string) => (await sql<{ r: string | null }>`
    SELECT DISTINCT e.reason_code AS r FROM accounting_events a JOIN ledger_entries e ON e.event_id = a.id
     WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${docKey}`.execute(db)).rows.map((x) => x.r);
  const ton = async () => Number((await sql<{ q: string }>`SELECT COALESCE(SUM(qty), 0)::text AS q FROM inventory_movements WHERE tenant_id = ${tenantId} AND sku = ${SKU}`.execute(db)).rows[0]!.q);
  const doc = (reasonCode: string, qty: number, unitPrice: number, partner = 'KH032', extra: Record<string, unknown> = {}) => ({
    docType: 'sale', docDate: TODAY, branchCode: 'CN01', partner: { code: partner }, payments: [], saleType: 'wholesale', reasonCode,
    lines: [{ lineKey: 'L1', sku: SKU, qty, unitPrice }], ...extra,
  });
  const lap = async (who: TestCtx, body: unknown) => {
    const r = await req(who, 'POST', `${M}/docs`, body);
    expect(r.statusCode, r.body).toBe(200);
    return r.json().data as { id: string; docNo: string; reasonCode?: string; saleType?: string };
  };
  const ghiSo = async (who: TestCtx, id: string) => req(who, 'POST', `${M}/docs/${id}/approve`, {});

  beforeAll(async () => {
    useSecretsMasterKey(randomBytes(32).toString('base64'));
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await runModuleMigrations('phieu-ban', path.join(PB, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:bh32', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: SKU, name: 'Sữa 32', unit: 'Hộp' }] })).status).toBeLessThan(300);
    expect((await call(ctx, 'PUT', `/api/v1/products/${SKU}`, { taxOutCode: 'R08' })).status).toBe(200);
    for (const [code, name] of [['KH032', 'Đại lý 32'], ['CN05-NB', 'Chi nhánh 05 (khách đại diện chi nhánh)']]) {
      expect((await call(ctx, 'POST', '/api/v1/partners', { code, name })).status).toBeLessThan(300);
    }
    await khaiGia(tenantId, [[SKU, 'Hộp', 100_000]]);
    await nhapTon(ctx, 'CN01', [[SKU, 100, 'Hộp']], vnDate(-2), 'NHAP-TON-BH32');
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    // Kế toán + vai trò hạn chế: Cấm Ghi sổ phiếu bán buôn, Cấm Điều chỉnh / huỷ phiếu bán buôn (vẫn lập được).
    expect((await call(ctx, 'POST', '/api/v1/users', { email: 'han32@test.vn', fullName: 'han32', role: 'staff', password: 'Pass@12345' })).status).toBe(201);
    const u = (await call<{ data: { id: string }[] }>(ctx, 'GET', '/api/v1/users')).body.data.find((x) => (x as { email?: string }).email === 'han32@test.vn')!;
    expect((await ganViTri(ctx, String(u.id), VI_TRI.keToanTruong)).status).toBeLessThan(300); // kế toán (lập / ghi sổ / điều chỉnh bán buôn)
    const role = (await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/roles', { code: 'han_che_ban_buon', label: 'Hạn chế bán buôn', kind: 'restriction', reason: 'Thử BH32' })).body.data;
    for (const permission of ['phieu-ban:wholesale-approve', 'phieu-ban:wholesale-adjust']) {
      expect((await call(ctx, 'POST', `/api/v1/roles/${role.id}/rules`, { permission, effect: 'deny', reason: 'Thử BH32' })).status).toBeLessThan(300);
    }
    expect((await call(ctx, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role.id, reason: 'Gán thử' })).status).toBeLessThan(300);
    const login = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'han32@test.vn', password: 'Pass@12345' } });
    han = { ...ctx, token: login.json().data.token };
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('đơn vị mới có sẵn ba lý do bán buôn của gói nền; XCN, XCN3 là bán nội bộ (giá vốn theo giá bán)', async () => {
    const rs = (await call<{ data: { code: string; kind: string; flags: Record<string, unknown> }[] }>(ctx, 'GET', '/api/v1/posting/reasons')).body.data;
    const by = new Map(rs.map((r) => [r.code, r]));
    expect(by.get('XBBUON')).toMatchObject({ kind: 'out' });
    expect(by.get('XBBUON')!.flags?.costAtSalePrice).toBeFalsy();
    expect(by.get('XCN')).toMatchObject({ kind: 'out', flags: { costAtSalePrice: true } });
    expect(by.get('XCN3')).toMatchObject({ kind: 'out', flags: { costAtSalePrice: true } });
  });

  let thuong: { id: string; docNo: string };
  it('XBBUON bán buôn cho khách: số dải BB, ghi sổ Nợ 1311 / Có 51111 + 33311, lý do XBBUON, kho trừ 2 trong cùng chứng từ', async () => {
    const t0 = await ton();
    thuong = await lap(ctx, doc('XBBUON', 2, 100_000));
    expect(thuong.docNo).toMatch(/^BB\d{4}\d{6}$/);
    const a = await ghiSo(ctx, thuong.id);
    expect(a.statusCode, a.body).toBe(200);
    const n = await net(`phieu-ban:${thuong.id}`);
    expect(n['1311']).toBe(216_000);
    expect(n['51111']).toBe(-200_000);
    expect(n['33311']).toBe(-16_000);
    expect(n['13681']).toBeUndefined();
    expect(await reasonsOf(`phieu-ban:${thuong.id}`)).toContain('XBBUON');
    expect(await ton()).toBe(t0 - 2);
    const list = ((await req(ctx, 'GET', `${M}/docs?docType=sale&saleType=wholesale&pageSize=50`)).json().data as { id: string; reasonCode?: string }[]).filter((x) => x.reasonCode === 'XBBUON');
    expect(list.map((x) => x.id)).toContain(thuong.id);
    expect(list.every((x) => x.reasonCode === 'XBBUON')).toBe(true);
  });

  it('phiếu Bán lẻ (BH10) giữ dải số BH và không mang lý do bán buôn dù gửi reasonCode', async () => {
    const d = await lap(ctx, { ...doc('XBBUON', 1, 100_000), saleType: undefined });
    expect(d.docNo).toMatch(/^BH/);
    expect(d.reasonCode).toBeUndefined();
  });

  it('XCN xuất bán chi nhánh khác MST: đơn giá = giá vốn tạm tính → Nợ 13681 / Có 51116, giá vốn ghi ngay Nợ 6326 / Có 1561 = tiền hàng', async () => {
    const t0 = await ton();
    const d = await lap(ctx, doc('XCN', 3, 1_000, 'CN05-NB'));
    const a = await ghiSo(ctx, d.id);
    expect(a.statusCode, a.body).toBe(200);
    const n = await net(`phieu-ban:${d.id}`);
    expect(n['13681']).toBe(3_240);
    expect(n['51116']).toBe(-3_000);
    expect(n['6326']).toBe(3_000);
    expect(n['1561']).toBe(-3_000);
    expect(n['51111']).toBeUndefined();
    expect(n['1311']).toBeUndefined();
    expect(await reasonsOf(`phieu-ban:${d.id}`)).toContain('XCN');
    expect(await ton()).toBe(t0 - 3);
    const mv = (await sql<{ p: boolean }>`SELECT bool_and(priced_at_sale) AS p FROM inventory_movements m JOIN accounting_events a ON a.id = m.event_id
      WHERE m.tenant_id = ${tenantId} AND a.doc_key = ${`phieu-ban:${d.id}`}`.execute(db)).rows[0];
    expect(mv?.p).toBe(true);
  });

  it('Lập điều chỉnh phiếu đã ghi sổ: phiếu cũ đảo cả bút toán và kho, phiếu mới số BB kế tiếp — sổ và tồn theo số lượng mới', async () => {
    const t0 = await ton();
    const dc = await lap(ctx, doc('XBBUON', 5, 100_000, 'KH032', { adjustOf: { id: thuong.id, reason: 'Sai số lượng' } }));
    expect(dc.docNo).toMatch(/^BB/);
    expect(dc.docNo).not.toBe(thuong.docNo);
    const a = await ghiSo(ctx, dc.id);
    expect(a.statusCode, a.body).toBe(200);
    expect(await net(`phieu-ban:${thuong.id}`)).toEqual({});
    const n = await net(`phieu-ban:${dc.id}`);
    expect(n['51111']).toBe(-500_000);
    expect(n['1311']).toBe(540_000);
    expect(await ton()).toBe(t0 + 2 - 5);
  });

  // [2026-12-24 11:00 PM Nguyễn Văn Thủy] BAN-BUON — TK theo từng lý do (ACC41 › Hoá đơn bán buôn) và TK sửa trên dòng phiếu (đóng góp)
  it('XCN3 trả hàng nội bộ: TK ngầm định của lý do → Nợ 33681 / Có 51116, giá vốn ghi ngay Nợ 6326 / Có 1561', async () => {
    const d = await lap(ctx, doc('XCN3', 2, 1_000, 'CN05-NB'));
    const a = await ghiSo(ctx, d.id);
    expect(a.statusCode, a.body).toBe(200);
    const n = await net(`phieu-ban:${d.id}`);
    expect(n['33681']).toBe(2_160);
    expect(n['13681']).toBeUndefined();
    expect(n['51116']).toBe(-2_000);
    expect(n['6326']).toBe(2_000);
    expect(n['1561']).toBe(-2_000);
  });

  it('đổi TK của lý do XCN ở ACC41 → phiếu XCN mới theo TK mới; XBBUON, XCN3 không đổi', async () => {
    const rs = (await call<{ data: { code: string; name: string; flags: Record<string, unknown> }[] }>(ctx, 'GET', '/api/v1/posting/reasons')).body.data;
    const xcn = rs.find((r) => r.code === 'XCN')!;
    const p = await call(ctx, 'PUT', '/api/v1/posting/reasons/XCN', { name: xcn.name, kind: 'out', counterAccount: '1311', revenueAccount: '51112', expenseAccount: '6321', flags: xcn.flags, isActive: true });
    expect(p.status, JSON.stringify(p.body)).toBe(200);
    const d = await lap(ctx, doc('XCN', 1, 1_000, 'CN05-NB'));
    const a = await ghiSo(ctx, d.id);
    expect(a.statusCode, a.body).toBe(200);
    const n = await net(`phieu-ban:${d.id}`);
    expect(n['1311']).toBe(1_080);
    expect(n['51112']).toBe(-1_000);
    expect(n['6321']).toBe(1_000);
    expect(n['13681']).toBeUndefined();
    expect(n['51116']).toBeUndefined();
    const d3 = await lap(ctx, doc('XCN3', 1, 1_000, 'CN05-NB'));
    expect((await ghiSo(ctx, d3.id)).statusCode).toBe(200);
    expect(await net(`phieu-ban:${d3.id}`)).toMatchObject({ '33681': 1_080, '51116': -1_000, '6326': 1_000 });
    const db1 = await lap(ctx, doc('XBBUON', 1, 100_000));
    expect((await ghiSo(ctx, db1.id)).statusCode).toBe(200);
    expect(await net(`phieu-ban:${db1.id}`)).toMatchObject({ '1311': 108_000, '51111': -100_000 });
  });

  it('TK sửa trên dòng phiếu đè TK ngầm định của lý do: dòng sửa doanh thu ghi 51112, dòng không sửa giữ 51111', async () => {
    const d = await lap(ctx, { ...doc('XBBUON', 1, 100_000), lines: [
      { lineKey: 'L1', sku: SKU, qty: 1, unitPrice: 100_000, accounts: { revenue: '51112' } },
      { lineKey: 'L2', sku: SKU, qty: 1, unitPrice: 50_000 },
    ] });
    const a = await ghiSo(ctx, d.id);
    expect(a.statusCode, a.body).toBe(200);
    const n = await net(`phieu-ban:${d.id}`);
    expect(n['51112']).toBe(-100_000);
    expect(n['51111']).toBe(-50_000);
    expect(n['1311']).toBe(162_000);
  });

  it('thiếu quyền Ghi sổ phiếu bán buôn → 403 (vẫn lập được); thiếu quyền Điều chỉnh / huỷ → huỷ 403', async () => {
    const d = await lap(han, doc('XBBUON', 1, 100_000));
    const a = await ghiSo(han, d.id);
    expect(a.statusCode, a.body).toBe(403);
    expect(a.json().error.message).toContain('phieu-ban:wholesale-approve');
    const h = await req(han, 'POST', `${M}/docs/${d.id}/cancel`, { reason: 'thử' });
    expect(h.statusCode, h.body).toBe(403);
    expect(h.json().error.message).toContain('phieu-ban:wholesale-adjust');
    // Người đủ quyền ghi sổ được chính phiếu đó.
    expect((await ghiSo(ctx, d.id)).statusCode).toBe(200);
  });
});
