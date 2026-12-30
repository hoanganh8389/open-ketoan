// [2026-11-29 03:40 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-070 công tắc trả / đổi hàng khác shop (đóng góp)
// [2026-12-26 04:52 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * NT-BH-070 — công tắc trả / đổi hàng khác shop (chốt 29/11/2026): công tắc chung ở BH17 + danh sách shop không nhận (T1), một luật cho
 * trả và đổi (T2), chặn hẳn với câu nêu shop bán gốc (T3), BH11 không bị chặn; BH14 / BH13 thêm shop bán gốc (T4).
 * Gọi HTTP như máy bán / màn kế toán vào module pos, phieu-ban. Số theo docs/nghiem-thu/ban-hang/NT-BH-070-cong-tac-tra-doi-khac-shop.md §5.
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
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const M = '/api/v1/m/pos';
const ON_KEY = 'bizcity.pos.return_cross_shop';
const OFF_SHOPS = 'bizcity.pos.return_cross_shop_off_shops';
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
const YESTERDAY = vnDate(-1);
/** MST giả (đúng khuôn 10 số) — repo công khai. CN01, CN02, CN03 cùng MST; CN04 khác MST. */
const MST = '0100000070';
const MST_KHAC = '0100000071';
// NT-BH-070 H2 / H3: câu nêu shop bán gốc (mã + tên danh mục chi nhánh) và hướng dẫn gửi yêu cầu trả / đổi khác shop.
let MSG = '';

let n = 0;
const uuid = (p = '0') => `0193a1b2-0000-7000-8000-${p}${String(70_000 + ++n).padStart(11, '0')}`;
// Đơn mẫu (như NT-BH-030): SUA400 2 × 324.000 (R08) + TA01 215.000 (R10) = 863.000, tiền mặt, bán ở CN01.
const order = (id: string, over: Record<string, unknown> = {}) => ({
  id, branchCode: 'CN01', businessDate: YESTERDAY, shiftId: `ngay-${YESTERDAY}`, exportReasonCode: 'XBA', customer: { retail: true },
  lines: [
    { lineId: 'l1', sku: 'SUA400', unitName: 'Hộp', unitQty: 2, clientUnitPrice: 324_000 },
    { lineId: 'l2', sku: 'TA01', unitName: 'Gói', unitQty: 1, clientUnitPrice: 215_000 },
  ],
  promotionSelections: [], payment: { mode: 'cash', cashGiven: 900_000 }, clientTotal: 863_000, coreVersion: '0.1.0', promotionsVersion: '', ...over,
});

describe.skipIf(!HAS)('NT-BH-070 — công tắc trả / đổi hàng khác shop', () => {
  let ctx: TestCtx;
  let ktt: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-bh-070-${++k}-${Date.now()}` }) },
  });
  const post = (url: string, payload: unknown) => req('POST', `${M}${url}`, payload);
  const req2 = (who: TestCtx, url: string, payload: unknown) => app.inject({
    method: 'POST', url, payload: payload as never, headers: { authorization: `Bearer ${who.token}`, 'idempotency-key': `nt-bh-070-k-${++k}-${Date.now()}` },
  });
  const get = (url: string) => req('GET', `${M}${url}`);
  const setting = async (key: string, value: unknown) => {
    const r = await req('PUT', `/api/v1/settings/values/${key}`, { key, value });
    expect(r.statusCode, r.body).toBeLessThan(300);
  };
  const sell = async (id: string) => {
    const r = await post('/orders', order(id));
    expect(r.statusCode, r.body).toBe(201);
    return r.json().data.order as { code: string };
  };
  const ret = (orderId: string, branchCode: string, over: Record<string, unknown> = {}) =>
    post('/returns', { id: uuid('r'), orderId, branchCode, lines: [{ lineId: 'l2', qty: 1 }], refundMethod: 'TM', reason: 'Khách trả hàng', ...over });
  const exchange = (orderId: string, branchCode: string) => {
    const id = uuid('x');
    return post('/exchanges', {
      id, return: { id, orderId, branchCode, lines: [{ lineId: 'l2', qty: 1 }], refundMethod: 'doi_tru', reason: 'Đổi hàng' },
      order: order(uuid('n'), {
        branchCode, businessDate: TODAY, shiftId: `ngay-${TODAY}`, lines: [{ lineId: 'n1', sku: 'TA01', unitName: 'Gói', unitQty: 1, clientUnitPrice: 215_000 }],
        payment: { mode: 'split', parts: [{ method: 'doi_tru', amount: 215_000 }] }, clientTotal: 215_000,
      }),
    });
  };
  const crossOf = async (branch: string) => (await get(`/bootstrap?branch=${branch}`)).json().data.returnPolicy.crossShop as string;
  const docCount = async (like: string) => Number((await sql<{ n: string }>`
    SELECT count(*) AS n FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key LIKE ${like}`.execute(db)).rows[0]!.n);
  const blocked = (r: Awaited<ReturnType<typeof ret>>, scope: 'shop' | 'all', branch: string) => {
    expect(r.statusCode, r.body).toBe(409);
    expect(r.json().error.details).toMatchObject({ reason: 'POS_RETURN_OTHER_SHOP', orderBranch: 'CN01', cause: 'CROSS_SHOP_OFF', branch, scope, approvable: true });
    expect(r.json().error.message).toBe(MSG);
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
    await runModuleMigrations('phieu-ban', path.join(PB, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-070', trx as never); });
    app = await buildApp();
    // Kế toán trưởng (quyền pos:return-approve) duyệt yêu cầu trả / đổi khác shop do thu ngân (chủ đơn vị ở test) gửi.
    // pos:return-approve thuộc vị trí nền GĐ chi nhánh / Quản lý shop ⇒ giao GĐ chi nhánh.
    const u = await call(ctx, 'POST', '/api/v1/users', { email: 'ktt070@ketoan.local', fullName: 'Kế toán trưởng', role: 'staff', password: 'Pass@12345' });
    expect(u.status).toBe(201);
    expect((await ganViTri(ctx, String(u.body.data.id), VI_TRI.gdcn)).status).toBeLessThan(300);
    const lg = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'ktt070@ketoan.local', password: 'Pass@12345' } });
    ktt = { ...ctx, token: lg.json().data.token };
    const cn01 = await call(ctx, 'PATCH', '/api/v1/branches/CN01', { taxCode: MST });
    expect(cn01.status).toBe(200);
    MSG = `Đơn mua ở CN01 (${cn01.body.data.name}) — cửa hàng này không nhận trả / đổi hàng của cửa hàng khác, mời khách ra CN01 hoặc bấm "Gửi yêu cầu trả / đổi khác shop" chờ kế toán trưởng duyệt`;
    for (const [code, taxCode] of [['CN02', MST], ['CN03', MST], ['CN04', MST_KHAC]] as const) {
      expect((await call(ctx, 'POST', '/api/v1/branches', { code, name: `Cửa hàng ${code}`, taxCode })).status).toBe(201);
    }
    for (const b of ['CN01', 'CN02', 'CN03', 'CN04']) {
      expect((await call(ctx, 'POST', '/api/v1/warehouses', { code: `${b}-K1`, branchCode: b, name: `Kho bán ${b}`, isDefault: true })).status).toBe(201);
    }
    const products = [['SUA400', 'Sữa bột 400g', 'R08'], ['TA01', 'Tã quần L', 'R10']] as const;
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: products.map(([sku, name]) => ({ sku, name, unit: sku === 'TA01' ? 'Gói' : 'Hộp' })) })).status).toBeLessThan(300);
    for (const [sku, , tax] of products) expect((await call(ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: tax })).status).toBe(200);
    expect((await call(ctx, 'POST', '/api/v1/partners', { code: 'KH070', name: 'Khách 070' })).status).toBeLessThan(300);
    const modes = (await call(ctx, 'GET', '/api/v1/settings/posting-modes')).body.data;
    expect((await call(ctx, 'PUT', '/api/v1/settings/posting-modes', { ...modes, sale: 'auto', sale_return: 'auto' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA400', 1000, 'Hộp'], ['TA01', 1000, 'Gói']]);
    await nhapTon(ctx, 'CN02', [['TA01', 100, 'Gói']]);
    await khaiGia(tenantId, [['SUA400', 'Hộp', 324_000], ['TA01', 'Gói', 215_000]]);
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('§5 dòng 1: mặc định (chưa khai) — CN02 trả TA01 của đơn CN01 được 215.000; bootstrap same_tax_code; BH14 / BH13 có shop bán gốc', async () => {
    const A = uuid();
    const sold = await sell(A);
    expect(await crossOf('CN02')).toBe('same_tax_code');
    const r = await ret(A, 'CN02');
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data).toMatchObject({ orderBranchCode: 'CN01', branch: { code: 'CN02' }, refundTotal: 215_000 });
    // BH14: lọc theo shop bán gốc + chỉ trả khác shop; gom theo shop bán gốc × shop nhận.
    const list = await get(`/admin/returns?from=${TODAY}&to=${TODAY}&orderBranches=CN01&crossOnly=1&q=${sold.code}`);
    expect(list.statusCode, list.body).toBe(200);
    expect(list.json().data).toEqual([expect.objectContaining({ orderCode: sold.code, branchCode: 'CN02', orderBranchCode: 'CN01', refundTotal: 215_000 })]);
    expect(list.json().meta.sums).toMatchObject({ returns: 1, refundTotal: 215_000, crossShop: 215_000, crossShopReturns: 1 });
    expect(list.json().meta.byOrigin).toEqual([{ orderBranchCode: 'CN01', branchCode: 'CN02', crossShop: true, returns: 1, refundTotal: 215_000, refundTax: 19_545 }]);
    expect((await get(`/admin/returns?from=${TODAY}&to=${TODAY}&orderBranches=CN02&q=${sold.code}`)).json().data).toEqual([]);
    // BH13: đơn CN01 — đã hoàn 215.000, trả ở CN02.
    const orders = await get(`/admin/orders?from=${YESTERDAY}&to=${YESTERDAY}&branches=CN01&q=${sold.code}`);
    expect(orders.json().data).toEqual([expect.objectContaining({ code: sold.code, returned: 215_000, returnedAt: ['CN02'] })]);
    expect(orders.json().meta.sums).toMatchObject({ returned: 215_000, returnedOtherShop: 215_000 });
    // Báo cáo máy bán CN02 (Tổng hợp bán hàng, Báo cáo bán hàng): dòng trả mang shop bán gốc CN01.
    const code = r.json().data.code as string;
    const sum = (await get(`/reports/sales-summary?from=${TODAY}&to=${TODAY}&branch=CN02&kind=return&q=${code}`)).json().data;
    expect(sum).toEqual([expect.objectContaining({ doc: code, isReturn: true, orderBranchCode: 'CN01', total: -215_000 })]);
    const lines = (await get(`/reports/sales-lines?from=${TODAY}&to=${TODAY}&branch=CN02&kind=return&q=${code}`)).json().data;
    expect(lines).toEqual([expect.objectContaining({ doc: code, sku: 'TA01', orderBranchCode: 'CN01' })]);
  });

  it('§5 dòng 2: Bật + danh sách [CN03] — CN02 nhận được; CN03 bị chặn CROSS_SHOP_OFF đúng câu, blockers OTHER_SHOP, bootstrap same_shop; không chứng từ', async () => {
    await setting(OFF_SHOPS, ['CN03']);
    const A = uuid();
    const sold = await sell(A);
    expect([await crossOf('CN02'), await crossOf('CN03'), await crossOf('CN01')]).toEqual(['same_tax_code', 'same_shop', 'same_tax_code']);
    // Máy bán CN03 vẫn tra thấy đơn CN01 (chọn tạm H1) để hiện câu nêu shop bán gốc.
    expect((await get(`/orders/lookup?code=${sold.code}&branch=CN03`)).json().data).toMatchObject({ id: A });
    const able = (await get(`/orders/${A}/returnable?branch=CN03`)).json().data;
    expect(able.blockers).toEqual([{ code: 'OTHER_SHOP', message: MSG }]);
    expect(able.crossShop).toMatchObject({ needApproval: true, orderBranchCode: 'CN01' });
    expect((await get(`/orders/${A}/returnable?branch=CN02`)).json().data.crossShop).toBeNull();
    expect((await get(`/orders/${A}/returnable?branch=CN02`)).json().data.blockers).toEqual([]);
    const before = await docCount('pos:%:sale_return:%');
    blocked(await ret(A, 'CN03'), 'shop', 'CN03');
    expect(await docCount('pos:%:sale_return:%')).toBe(before);
    expect((await ret(A, 'CN02')).statusCode).toBe(201);
  });

  it('§5 dòng 3: Tắt — CN02 trả / đổi bị chặn (không kèm yêu cầu đã duyệt), không ghi phiếu trả lẫn đơn mới; CN01 trả đơn của chính mình được', async () => {
    await setting(ON_KEY, false);
    const A = uuid();
    await sell(A);
    expect([await crossOf('CN01'), await crossOf('CN02')]).toEqual(['same_shop', 'same_shop']);
    expect((await get(`/orders/${A}/returnable?branch=CN02`)).json().data.blockers).toEqual([{ code: 'OTHER_SHOP', message: MSG }]);
    const before = [await docCount('pos:%:sale_return:%'), await docCount('pos:%:sale:%')];
    blocked(await ret(A, 'CN02'), 'all', 'CN02');
    blocked(await exchange(A, 'CN02'), 'all', 'CN02');
    expect([await docCount('pos:%:sale_return:%'), await docCount('pos:%:sale:%')]).toEqual(before);
    // Shop khác MST (CN04) khi tắt: báo theo công tắc (xét trước MST).
    expect((await ret(A, 'CN04')).json().error.details).toMatchObject({ cause: 'CROSS_SHOP_OFF' });
    const own = await ret(A, 'CN01');
    expect(own.statusCode, own.body).toBe(201);
    expect(own.json().data).toMatchObject({ branch: { code: 'CN01' }, refundTotal: 215_000 });
    expect(own.json().data).not.toHaveProperty('orderBranchCode');
  });

  // [2026-11-29 05:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 H2: gửi yêu cầu trả / đổi khác shop → kế toán trưởng duyệt → trả / đổi được đúng đơn, một lần (đóng góp)
  it('§5 H2: Tắt — CN02 gửi yêu cầu trả khác shop (còn hạn) → chờ duyệt vẫn chặn → KTT duyệt → trả đúng nội dung được, một lần; đổi hàng cũng qua yêu cầu', async () => {
    const A = uuid();
    await sell(A);
    const reqBody = (id: string, refundMethod = 'TM') => ({ id, orderId: A, branchCode: 'CN02', lines: [{ lineId: 'l2', qty: 1 }], refundMethod, reason: 'Khách ở gần CN02' });
    const R1 = uuid('a');
    const sent = await post('/return-approvals', reqBody(R1));
    expect(sent.statusCode, sent.body).toBe(201);
    expect(sent.json().data).toMatchObject({ id: R1, status: 'pending', kind: 'cross_shop', crossShop: true, late: false, refundTotal: 215_000, orderBranchCode: 'CN01' });
    // Chờ duyệt: lập phiếu kèm approvalId → bị chặn "chưa được duyệt".
    const wait = await ret(A, 'CN02', { approvalId: R1 });
    expect(wait.statusCode).toBe(409);
    expect(wait.json().error.details).toMatchObject({ reason: 'POS_RETURN_APPROVAL_STATE', status: 'pending' });
    expect(wait.json().error.message).toContain('Yêu cầu trả / đổi khác shop');
    // Gửi lần hai khi đang chờ → báo đã có yêu cầu.
    expect((await post('/return-approvals', reqBody(uuid('a')))).json().error.details).toMatchObject({ reason: 'POS_RETURN_APPROVAL_STATE', status: 'pending' });
    // Người gửi không tự duyệt; kế toán trưởng duyệt.
    expect((await post(`/return-approvals/${R1}/approve`, {})).statusCode).toBe(403);
    const ok = await req2(ktt, `${M}/return-approvals/${R1}/approve`, { note: 'Cho trả ở CN02' });
    expect(ok.statusCode, ok.body).toBe(200);
    // Còn trả được: vẫn giữ blocker cho máy bán cũ, kèm yêu cầu đã duyệt để máy bán mới gửi approvalId.
    const able = (await get(`/orders/${A}/returnable?branch=CN02`)).json().data;
    expect(able.crossShop).toMatchObject({ needApproval: true });
    expect(able.approvals[0]).toMatchObject({ id: R1, status: 'approved', kind: 'cross_shop' });
    // Không kèm approvalId → vẫn chặn; khác dòng → khác nội dung đã duyệt.
    blocked(await ret(A, 'CN02'), 'all', 'CN02');
    expect((await ret(A, 'CN02', { approvalId: R1, lines: [{ lineId: 'l1', qty: 1 }] })).json().error.details).toMatchObject({ reason: 'POS_RETURN_APPROVAL_MISMATCH' });
    const r = await ret(A, 'CN02', { approvalId: R1 });
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data).toMatchObject({ orderBranchCode: 'CN01', branch: { code: 'CN02' }, refundTotal: 215_000, approval: { id: R1, note: 'Cho trả ở CN02' } });
    // Một lần: dùng lại yêu cầu → "đã dùng".
    expect((await ret(A, 'CN02', { approvalId: R1, lines: [{ lineId: 'l1', qty: 1 }] })).json().error.details).toMatchObject({ reason: 'POS_RETURN_APPROVAL_STATE' });
    // Đổi hàng: yêu cầu với hình thức đối trừ, duyệt rồi đổi được (1 hộp SUA400 324.000 → 2 gói tã 430.000).
    const R2 = uuid('a');
    const s2 = await post('/return-approvals', { ...reqBody(R2, 'doi_tru'), lines: [{ lineId: 'l1', qty: 1 }] });
    expect(s2.statusCode, s2.body).toBe(201);
    expect((await req2(ktt, `${M}/return-approvals/${R2}/approve`, {})).statusCode).toBe(200);
    const id = uuid('x');
    const ex = await post('/exchanges', {
      id, return: { id, orderId: A, branchCode: 'CN02', lines: [{ lineId: 'l1', qty: 1 }], refundMethod: 'doi_tru', reason: 'Khách ở gần CN02', approvalId: R2 },
      order: order(uuid('n'), {
        branchCode: 'CN02', businessDate: TODAY, shiftId: `ngay-${TODAY}`, lines: [{ lineId: 'n1', sku: 'TA01', unitName: 'Gói', unitQty: 2, clientUnitPrice: 215_000 }],
        payment: { mode: 'split', parts: [{ method: 'doi_tru', amount: 324_000 }, { method: 'TM', amount: 106_000 }] }, clientTotal: 430_000,
      }),
    });
    expect(ex.statusCode, ex.body).toBe(201);
    expect(ex.json().data.return).toMatchObject({ refundTotal: 324_000, orderBranchCode: 'CN01', approval: { id: R2 } });
    // Yêu cầu trả quá hạn (không phải khác shop) không dùng được để vượt công tắc.
    const B2 = uuid();
    await sell(B2);
    await sql`UPDATE mod_pos.orders SET business_date = ${vnDate(-10)}::date WHERE order_id = ${B2}`.execute(db);
    await setting(ON_KEY, true);
    const L = uuid('a');
    const lr = await post('/return-approvals', { id: L, orderId: B2, branchCode: 'CN02', lines: [{ lineId: 'l2', qty: 1 }], refundMethod: 'TM', reason: 'Quá hạn' });
    expect(lr.json().data).toMatchObject({ kind: 'late', crossShop: false });
    expect((await req2(ktt, `${M}/return-approvals/${L}/approve`, {})).statusCode).toBe(200);
    await setting(ON_KEY, false);
    expect((await ret(B2, 'CN02', { approvalId: L })).json().error.details).toMatchObject({ reason: 'POS_RETURN_APPROVAL_MISMATCH' });
  });

  it('§5 dòng 6: BH11 (phiếu trả lập tay) khi công tắc Tắt — lập + duyệt phiếu trả theo phiếu bán gốc được', async () => {
    const PB_M = '/api/v1/m/phieu-ban';
    const sale = await req('POST', `${PB_M}/docs`, {
      docType: 'sale', docDate: TODAY, branchCode: 'CN01', partner: { code: 'KH070' }, payments: [],
      lines: [{ lineKey: 'L1', sku: 'TA01', qty: 1, unitPrice: 215_000 }],
    });
    expect(sale.statusCode, sale.body).toBe(200);
    const ok = await req('POST', `${PB_M}/docs/${sale.json().data.id}/approve`, {});
    expect(ok.statusCode, ok.body).toBe(200);
    const r = await req('POST', `${PB_M}/docs`, {
      docType: 'sale_return', docDate: TODAY, branchCode: 'CN01', partner: { code: 'KH070' }, originalDocNo: ok.json().data.docNo, payments: [],
      lines: [{ lineKey: 'R1', sku: 'TA01', qty: 1, originalLineKey: 'L1' }],
    });
    expect(r.statusCode, r.body).toBe(200);
    const ap = await req('POST', `${PB_M}/docs/${r.json().data.id}/approve`, {});
    expect(ap.statusCode, ap.body).toBe(200);
  });

  it('§5 dòng 5: Bật lại, danh sách trống — CN02 trả được như cũ', async () => {
    await setting(ON_KEY, true);
    await setting(OFF_SHOPS, []);
    const A = uuid();
    await sell(A);
    expect(await crossOf('CN03')).toBe('same_tax_code');
    const r = await ret(A, 'CN03');
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data).toMatchObject({ orderBranchCode: 'CN01', refundTotal: 215_000 });
  });
});
