// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-068 / NT-BH-069: dữ liệu mẫu chung cho test chi phí khuyến mại + quyết toán quà (đóng góp)
/**
 * Một đơn vị test: module pos / phieu-ban / voucher / loyalty, cửa hàng CN01, giá vốn tháng trước của quà QUA068 = 20.000 (tháng này chưa
 * tính), giá bán lẻ QUA068 25.000. Đơn máy bán gửi qua API thật; dòng quà theo chương trình / đổi điểm, lượt dùng, phiếu trả quà đặt thẳng
 * vào bảng của module (máy chủ chỉ nhận quà có chính sách Core phát hành — ngoài phạm vi báo cáo này, như test NT-BH-043).
 *   O1 (tháng trước): SUA068 × 1 = 300.000, khách K068; KM-068 tặng QUA068 × 2; KM-068-CK giảm 30.000.
 *   O2 (tháng trước): SUA068 × 1 = 300.000, khách K068; quà đổi điểm QUA068 × 1 (lp:1); voucher đổi điểm 20.000.
 *   R1 (tháng trước, ngày 25): trả 1 QUA068 của O1.
 *   O3 (hôm nay): SUA068 × 1 = 300.000, khách lẻ; KM-068 tặng QUA068 × 1 (tháng này chưa tính giá vốn → tạm tính).
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { expect } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const MOD = (k: string) => fileURLToPath(new URL(`../../../modules/${k}/`, import.meta.url));
export const HAS = ['pos', 'phieu-ban', 'voucher', 'loyalty'].every((k) => existsSync(path.join(MOD(k), 'bizcity.module.json')));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds',
  'bizcity_read.item_groups', 'bizcity_read.document_lots', 'bizcity_read.monthly_unit_costs'];
export const M = '/api/v1/m/pos';
const vnDay = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
export const TODAY = vnDay(new Date());
const Y = Number(TODAY.slice(0, 4));
const MO = Number(TODAY.slice(5, 7));
const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
/** Tháng trước: ngày 20 (bán), ngày 25 (trả), đầu / cuối tháng. */
export const PREV = day(Y, MO - 1, 20);
export const PREV_RET = day(Y, MO - 1, 25);
export const PREV_FROM = day(Y, MO - 1, 1);
export const PREV_TO = day(Y, MO, 0);
export const THIS_FROM = day(Y, MO, 1);
export const PHONE = '0909068068';
const SUA = 'SUA068';
export const QUA = 'QUA068';
let n = 0;
const uuid = () => `0193a1b2-0000-7000-8000-${String(68_000 + ++n).padStart(12, '0')}`;

export type Seed = { ctx: TestCtx; staff: TestCtx; app: FastifyInstance; tenantId: string; o1: string; o2: string; o3: string; codes: Record<string, string> };

export async function seedChiPhiKm(tag: string): Promise<Seed> {
  const ctx = await setupTenant();
  const tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  await runModuleMigrations('pos', path.join(MOD('pos'), 'migrations'), { reads: READS });
  await runModuleMigrations('phieu-ban', path.join(MOD('phieu-ban'), 'migrations'), { reads: READS });
  await runModuleMigrations('voucher', path.join(MOD('voucher'), 'migrations'), { reads: ['bizcity_read.partners', 'bizcity_read.products', 'bizcity_read.payment_methods'] });
  await runModuleMigrations('loyalty', path.join(MOD('loyalty'), 'migrations'), { reads: ['bizcity_read.partners', 'bizcity_read.branches'] });
  await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled(`test:${tag}`, trx as never); });
  const app = await buildApp();
  const email = `staff-${tag}@ketoan.local`;
  expect((await call(ctx, 'POST', '/api/v1/users', { email, fullName: 'Nhân viên', role: 'staff', password: 'Pass@12345' })).status).toBe(201);
  const staff = { ...ctx, token: (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Pass@12345' } })).json().data.token };
  expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: SUA, name: 'Sữa 068', unit: 'Hộp' }, { sku: QUA, name: 'Quà 068', unit: 'Hộp' }] })).status).toBeLessThan(300);
  for (const sku of [SUA, QUA]) expect((await call(ctx, 'PUT', `/api/v1/products/${sku}`, { taxOutCode: 'R08' })).status).toBe(200);
  expect((await call(ctx, 'POST', '/api/v1/partners', { code: PHONE, name: 'Chị Lan', phone: PHONE })).status).toBeLessThan(300);
  await nhapTon(ctx, 'CN01', [[SUA, 100, 'Hộp'], [QUA, 100, 'Hộp']], day(Y, MO - 1, 1), `NHAP-068-${tag}`);
  await khaiGia(tenantId, [[SUA, 'Hộp', 300_000], [QUA, 'Hộp', 25_000]]);
  // Giá vốn tháng trước đã tính (chi nhánh chưa gắn cơ cấu = điểm tính giá ''): QUA068 20.000.
  const run = (await sql<{ id: string }>`INSERT INTO costing_runs (tenant_id, center_code, year, month, date_from, date_to, run_at)
    VALUES (${tenantId}, '', ${Number(PREV.slice(0, 4))}, ${Number(PREV.slice(5, 7))}, ${PREV_FROM}, ${PREV_TO}, now()) RETURNING id`.execute(db)).rows[0]!.id;
  await sql`INSERT INTO costing_run_lines (tenant_id, run_id, sku, item_id, unit_cost)
    SELECT ${tenantId}, ${run}, sku, item_id, 20000 FROM products WHERE tenant_id = ${tenantId} AND sku = ${QUA}`.execute(db);

  const codes: Record<string, string> = {};
  const sell = async (date: string, customer: unknown) => {
    const id = uuid();
    const r = await app.inject({
      method: 'POST', url: `${M}/orders`, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `${tag}-${id}` },
      payload: {
        id, branchCode: 'CN01', businessDate: date, shiftId: `ngay-${date}`, exportReasonCode: 'XBA', customer,
        lines: [{ lineId: 'l1', sku: SUA, unitName: 'Hộp', unitQty: 1, clientUnitPrice: 300_000 }], promotionSelections: [],
        payment: { mode: 'cash', cashGiven: 300_000 }, clientTotal: 300_000, coreVersion: '0.1.0', promotionsVersion: '',
      } as never,
    });
    expect(r.statusCode, r.body).toBe(201);
    codes[id] = r.json().data.order.code;
    return id;
  };
  const gift = async (orderId: string, line: Record<string, unknown>) => {
    const l = JSON.stringify([{ lineId: 'g1', sku: QUA, name: 'Quà 068', unitName: 'Hộp', unitQty: 1, unitRatio: 1, unitPrice: 0, amount: 0, taxAmount: 0, isGift: true, ...line }]);
    await sql`UPDATE mod_pos.orders SET snapshot = jsonb_set(snapshot, '{lines}', (snapshot->'lines') || ${l}::jsonb) WHERE tenant_id = ${tenantId} AND order_id = ${orderId}`.execute(db);
  };
  const use = async (orderId: string, date: string, key: string, discount: number, gifts: number) => {
    await sql`INSERT INTO mod_pos.promo_uses (tenant_id, policy_key, branch_code, source, ref_id, ref_code, business_date, discount, gift_qty)
      VALUES (${tenantId}, ${key}, 'CN01', 'pos', ${orderId}, ${codes[orderId]}, ${date}, ${discount}, ${gifts})`.execute(db);
  };
  const o1 = await sell(PREV, { partnerId: PHONE });
  await gift(o1, { unitQty: 2, policyRef: { key: 'KM-068', version: 1, line: 'gift' } });
  await use(o1, PREV, 'KM-068', 0, 2);
  await use(o1, PREV, 'KM-068-CK', 30_000, 0);
  const o2 = await sell(PREV, { partnerId: PHONE });
  await gift(o2, { giftKey: 'lp:1' });
  await sql`UPDATE mod_pos.orders SET snapshot = jsonb_set(snapshot || '{"usedVouchers":["LP068"]}'::jsonb, '{lines,0,voucherDiscount}', '20000'::jsonb)
    WHERE tenant_id = ${tenantId} AND order_id = ${o2}`.execute(db);
  const o3 = await sell(TODAY, { retail: true });
  await gift(o3, { policyRef: { key: 'KM-068', version: 1, line: 'gift' } });
  await use(o3, TODAY, 'KM-068', 0, 1);
  // R1: trả 1 quà của O1.
  await sql`INSERT INTO mod_pos.returns (tenant_id, return_id, order_id, branch_code, code, business_date, refund_method, refund_total, refund_net, refund_tax, reason, doc_key, doc_status, snapshot, draft, created_by)
    VALUES (${tenantId}, 'R068', ${o1}, 'CN01', 'TR068', ${PREV_RET}, 'TM', 0, 0, 0, 'Khách trả quà', 'pos:return:R068', 'posted', '{}'::jsonb, '{}'::jsonb, 'test')`.execute(db);
  await sql`INSERT INTO mod_pos.return_lines (tenant_id, return_id, order_id, line_key, sku, unit_qty, refund, refund_net, refund_tax)
    VALUES (${tenantId}, 'R068', ${o1}, 'g1', ${QUA}, 1, 0, 0, 0)`.execute(db);
  return { ctx, staff, app, tenantId, o1, o2, o3, codes };
}
