// [2026-11-30 03:35 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-076 cảnh báo cửa hàng bất thường (đóng góp)
/**
 * NT-BH-076 — BH26 qua máy chủ thật (`GET /api/v1/m/pos/reports/store-alerts`). Số theo docs/nghiem-thu/ban-hang/NT-BH-076-canh-bao-cua-hang.md §4.
 * Đơn / phiếu trả / ca máy bán đặt thẳng vào bảng của module (như test NT-BH-068); tồn qua phiếu mua / phiếu bán của Core; chi phí qua phiếu chi.
 *   CN01: kỳ so 1.000.000; kỳ này bán 600.000, trả 60.000; AM076 tồn −2; chi 64211 90.000 (kỳ so 50.000); một ca lệch −300.000; 2 đơn QR chờ.
 *   CN02: kỳ so 1.000.000 (gồm CHAM076, ngày D − 45); kỳ này 900.000 (CAO076 × 30); tồn CHAM076 10, CAO076 100. Ngưỡng riêng CN02 giảm 5 % vàng.
 *   CN03: không phát sinh.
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
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';
import { nhapTon } from './pos-nhap-ton.js';

const MOD = (k: string) => fileURLToPath(new URL(`../../../modules/${k}/`, import.meta.url));
const HAS = existsSync(path.join(MOD('pos'), 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds',
  'bizcity_read.item_groups', 'bizcity_read.document_lots', 'bizcity_read.monthly_unit_costs'];
const M = '/api/v1/m/pos';
const vnDay = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
const TODAY = vnDay(new Date());
const addDays = (d: string, n: number) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)) + n)).toISOString().slice(0, 10);
const FROM = addDays(TODAY, -29);
/** Ngày đầu kỳ so (cùng kỳ tháng trước của FROM) — chắc chắn nằm trong kỳ so, ngoài kỳ này. */
function backMonth(date: string): string {
  const [y, m, d] = [Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10))];
  const len = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const ty = m === 1 ? y - 1 : y;
  const tm = m === 1 ? 12 : m - 1;
  const day = d === len(y, m) ? len(ty, tm) : Math.min(d, len(ty, tm));
  return `${ty}-${String(tm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
const PREV = backMonth(FROM);
const D45 = addDays(TODAY, -45);

describe.skipIf(!HAS)('NT-BH-076 — cảnh báo cửa hàng bất thường (máy chủ)', () => {
  let ctx: TestCtx;
  let staff: TestCtx;
  let app: FastifyInstance;
  let tenantId: string;
  const get = async (q: string, who = () => ctx) => app.inject({ method: 'GET', url: `${M}/reports/store-alerts?${q}`, headers: { authorization: `Bearer ${who().token}` } });
  const data = async (q: string) => { const r = await get(q); expect(r.statusCode, r.body).toBe(200); return r.json() as { data: Record<string, any>[]; meta: Record<string, any> }; };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('pos', path.join(MOD('pos'), 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-076', trx as never); });
    app = await buildApp();
    await sql`INSERT INTO branches (tenant_id, code, name) VALUES (${tenantId}, 'CN02', 'Cửa hàng 02'), (${tenantId}, 'CN03', 'Cửa hàng 03') ON CONFLICT DO NOTHING`.execute(db);
    const email = 'staff-nt-bh-076@ketoan.local';
    expect((await call(ctx, 'POST', '/api/v1/users', { email, fullName: 'Nhân viên', role: 'staff', password: 'Pass@12345' })).status).toBe(201);
    staff = { ...ctx, token: (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Pass@12345' } })).json().data.token };
    const products = [['AM076', 'Mã âm 076'], ['CHAM076', 'Hàng chậm 076'], ['CAO076', 'Hàng tồn cao 076'], ['BAN076', 'Hàng bán 076']];
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: products.map(([sku, name]) => ({ sku, name, unit: 'Hộp' })) })).status).toBeLessThan(300);
    // Tồn CN02: CHAM076 10, CAO076 100 (đơn máy bán đặt thẳng vào bảng không trừ kho).
    await nhapTon(ctx, 'CN02', [['CHAM076', 10, 'Hộp'], ['CAO076', 100, 'Hộp']], addDays(TODAY, -80), 'NHAP-076-CN02');
    // CN01: bán AM076 × 2 khi chưa có tồn → tồn −2.
    const am = await call(ctx, 'POST', '/api/v1/documents', saleDoc({
      docKey: 'test:CN01:AM076', docNo: 'AM076', docDate: TODAY, invoice: undefined,
      lines: [{ lineKey: 'l1', sku: 'AM076', name: 'Mã âm 076', unit: 'Hộp', qty: 2, amountBeforeTax: 18_519, taxCode: 'R08', taxAmount: 1_481 }],
      payments: [{ methodCode: 'TM', amount: 20_000 }], totals: { beforeTax: 18_519, tax: 1_481, total: 20_000 },
    }));
    expect(am.status, JSON.stringify(am.body)).toBeLessThan(300);
    // Chi phí có ghi chi nhánh CN01: kỳ này 90.000, kỳ so 50.000.
    for (const [d, amount] of [[TODAY, 90_000], [PREV, 50_000]] as const) {
      const v = await call(ctx, 'POST', '/api/v1/vouchers', { docType: 'payment', branchCode: 'CN01', docDate: d, description: 'Chi sửa điều hoà', lines: [{ debitAccount: '64211', creditAccount: '1111', amount }] });
      expect(v.status, JSON.stringify(v.body)).toBeLessThan(300);
    }
    let n = 0;
    const order = async (branch: string, date: string, total: number, status = 'completed', lines: [string, number][] = [['BAN076', 1]]) => {
      const id = `076-${++n}`;
      await sql`INSERT INTO mod_pos.orders (tenant_id, order_id, branch_code, code, business_date, status, subtotal, tax_total, total, doc_key, doc_status, snapshot, draft, created_by)
        VALUES (${tenantId}, ${id}, ${branch}, ${`HD076${n}`}, ${date}, ${status}, ${total}, 0, ${total}, ${`pos:${branch}:sale:${id}`}, 'posted', '{}'::jsonb, '{}'::jsonb, 'test')`.execute(db);
      for (const [i, [sku, qty]] of lines.entries()) {
        const amount = i === 0 ? total : 0;
        await sql`INSERT INTO mod_pos.order_lines (tenant_id, order_id, line_key, sku, unit_qty, amount, amount_before_tax, tax_amount, tax_code)
          VALUES (${tenantId}, ${id}, ${`l${i + 1}`}, ${sku}, ${qty}, ${amount}, ${amount}, 0, 'R08')`.execute(db);
      }
      return id;
    };
    await order('CN01', PREV, 1_000_000);
    const o = await order('CN01', TODAY, 600_000);
    await sql`INSERT INTO mod_pos.returns (tenant_id, return_id, order_id, branch_code, code, business_date, refund_method, refund_total, refund_net, refund_tax, reason, doc_key, doc_status, snapshot, draft, created_by)
      VALUES (${tenantId}, 'R076', ${o}, 'CN01', 'TR076', ${TODAY}, 'TM', 60000, 60000, 0, 'Hàng móp', 'pos:return:R076', 'posted', '{}'::jsonb, '{}'::jsonb, 'test')`.execute(db);
    await sql`INSERT INTO mod_pos.return_lines (tenant_id, return_id, order_id, line_key, sku, unit_qty, refund, refund_net, refund_tax)
      VALUES (${tenantId}, 'R076', ${o}, 'l1', 'BAN076', 1, 60000, 60000, 0)`.execute(db);
    await order('CN01', TODAY, 150_000, 'awaiting_payment');
    await order('CN01', addDays(TODAY, -2), 80_000, 'awaiting_payment');
    await sql`INSERT INTO mod_pos.shifts (tenant_id, shift_id, branch_code, status, opened_at, opened_by, opened_by_name, opening_cash, closed_at, closed_by, counted_cash, expected_cash, difference)
      VALUES (${tenantId}, 'CA076', 'CN01', 'closed', now() - interval '2 hours', 'test', 'Thu ngân 076', 1000000, now(), 'test', 1700000, 2000000, -300000)`.execute(db);
    await order('CN02', D45, 1_000_000, 'completed', [['BAN076', 1], ['CHAM076', 1]]);
    await order('CN02', TODAY, 900_000, 'completed', [['BAN076', 1], ['CAO076', 30]]);
    const put = await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.pos.alert_thresholds', { key: 'bizcity.pos.alert_thresholds', value: ['CN02:revenue_drop_yellow=5'] });
    expect(put.status, JSON.stringify(put.body)).toBeLessThan(300);
  });
  afterAll(async () => { await app?.close(); await ctx?.app.close(); });

  it('bảng tổng: CN01 trên CN02, CN03 không phát sinh không hiện; kỳ mặc định 30 ngày', async () => {
    const r = await data('');
    expect(r.meta).toMatchObject({ from: FROM, to: TODAY, costAccounts: ['641', '642'], ledger: 'ok' });
    expect(r.data.map((x) => x.branchCode)).toEqual(['CN01', 'CN02']);
  });

  it('CN01: doanh thu −46 % đỏ, trả 10 % đỏ, tồn âm 1 mã đỏ, chi phí 16,7 % đỏ, lệch két 300.000 vàng, QR 2 đơn vàng; điểm rủi ro 10', async () => {
    const c = (await data('')).data.find((x) => x.branchCode === 'CN01')!;
    expect(c).toMatchObject({ net: 540_000, prevNet: 1_000_000, cost: 90_000, prevCost: 50_000, red: 4, yellow: 2, risk: 10 });
    expect(c.cells.revenue).toMatchObject({ level: 'red', value: -46 });
    expect(c.cells.returns).toMatchObject({ level: 'red', value: 10 });
    expect(c.cells.negative).toMatchObject({ level: 'red', value: 1 });
    expect(c.cells.cost).toMatchObject({ level: 'red', value: 16.7 });
    expect(c.cells.cash).toMatchObject({ level: 'yellow', value: 300_000, count: 1 });
    expect(c.cells.qr).toMatchObject({ level: 'yellow', value: 2 });
    expect(c.cells.shift.level).toBe('green');
  });

  it('CN02: −10 % vàng theo ngưỡng riêng; CHAM076 chậm bán 45 ngày vàng; CAO076 đủ bán 100 ngày vàng', async () => {
    const c = (await data('')).data.find((x) => x.branchCode === 'CN02')!;
    expect(c.thresholds).toMatchObject({ revenue_drop_yellow: 5, revenue_drop_red: 30 });
    expect(c.cells.revenue).toMatchObject({ level: 'yellow', value: -10 });
    expect(c.cells.slow).toMatchObject({ level: 'yellow', value: 1 });
    expect(c.cells.high).toMatchObject({ level: 'yellow', value: 1 });
    expect(c).toMatchObject({ red: 0, yellow: 3, risk: 3 });
    expect(c.highItems).toEqual([{ sku: 'CAO076', level: 'yellow' }]);
  });

  it('chi tiết: tồn âm, tồn cao, chậm bán, chi phí theo TK, trả hàng, lệch két, QR, doanh thu theo kênh / nhóm', async () => {
    const d = (kind: string, branch = 'CN01') => data(`view=detail&kind=${kind}&branch=${branch}`);
    expect((await d('negative')).data).toEqual([expect.objectContaining({ sku: 'AM076', name: 'Mã âm 076', qty: -2 })]);
    const high = await d('high', 'CN02');
    expect(high.data).toEqual([expect.objectContaining({ sku: 'CAO076', qty: 100, soldQty: 30, perDay: 1, coverDays: 100, level: 'yellow', max: null })]);
    expect(high.meta.maxSource).toBe('pending');
    expect((await d('slow', 'CN02')).data).toEqual([expect.objectContaining({ sku: 'CHAM076', qty: 10, lastSale: D45, idleDays: 45, level: 'yellow' })]);
    const cost = await d('cost');
    expect(cost.data.find((x) => x.by === 'account')).toMatchObject({ key: '64211', current: 90_000, previous: 50_000, diff: 40_000 });
    expect((await d('returns')).data).toEqual([expect.objectContaining({ code: 'TR076', amount: 60_000, reason: 'Hàng móp' })]);
    expect((await d('cash')).data).toEqual([expect.objectContaining({ shiftId: 'CA076', difference: -300_000 })]);
    expect((await d('qr')).data.map((x) => x.total).sort()).toEqual([150_000, 80_000].sort());
    const rev = await d('revenue');
    expect(rev.data.find((x) => x.by === 'channel')).toMatchObject({ current: 540_000, previous: 1_000_000, diff: -460_000, change: -46 });
  });

  it('lọc cửa hàng; kỳ 93 ngày → 400; chi tiết thiếu cửa hàng → 400; thiếu pos:report → 403', async () => {
    expect((await data('branchCodes=CN02')).data.map((x) => x.branchCode)).toEqual(['CN02']);
    const long = await get(`from=${addDays(TODAY, -92)}&to=${TODAY}`);
    expect(long.statusCode).toBe(400);
    expect(long.body).toContain('92');
    expect((await get('view=detail&kind=cost')).statusCode).toBe(400);
    expect((await get('', () => staff)).statusCode).toBe(403);
  });
});
