// [2026-12-26 10:40 PM Johnny Chu - Chu Hoàng Anh] L1-C20 — tiền QR chưa tới hạn là "chờ", quá hạn chưa có tiền là một phát hiện; nghĩa vụ lõi pos.close-day trên đơn QR thật
/**
 * L1-C20 "Tiền QR chưa tới hạn báo có là 'chờ', không phải phát hiện; quá hạn mà chưa có tiền về thì thành một phát hiện".
 * Đơn QR bán bằng API máy bán thật (đơn ở trạng thái chờ trả tiền), ca chốt bằng API máy bán. Nghĩa vụ là của module POS
 * (modules/pos/api/dong-ngay.ts, L2-H4), giờ chờ là khoá `bizcity.pos.qr_wait_hours` (mặc định 24 giờ, đã chốt 24/12).
 *   CN01  đơn QR vừa lập                         ⇒ POS-QR-WAITING chỉ báo, kiểm "khớp", ký được (chờ không chặn)
 *   CN02  đơn QR lập 30 giờ trước, chưa có tiền   ⇒ POS-QR-OVERDUE chặn, kiểm "lệch", không ký được; ngân hàng báo có ⇒ hết phát hiện
 * Không thể chờ 30 giờ trong test: lùi `created_at` của đơn CN02 trong bảng module (giả lập thời gian trôi), không đổi gì khác. Dữ liệu giả.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds', 'bizcity_read.cash_transfers'];
const M = '/api/v1/m/pos';
const SKU = 'SUA330';
const D = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const DUTY = 'pos.close-day';
const MK = 'CuaHang@12345';

type F = { code: string; severity: string; refs: string[]; data: Record<string, unknown> };
type Run = { revision: number; check: { result: string; findings: F[] } };
type R = { status: number; body: { data?: unknown; error?: { code?: string; details?: Record<string, unknown> } } };

let C: TestCtx; let tenant = ''; let seq = 0; let tok = '';
const bid: Record<string, string> = {};
const don: Record<string, string> = {};
const ok = <T>(r: R): T => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data as T; };
const uuid = () => `0193a1b2-0000-7000-8000-${String(20_000_000 + ++seq).padStart(12, '0')}`;
const as = (method: 'GET' | 'POST', url: string, payload?: unknown) => call(C, method, url, payload, { authorization: `Bearer ${tok}` }) as Promise<R>;
const seatOf = async (branch: string) => ok<{ seats: { id: string; place: { type: string; id?: string } }[] }>(await as('GET', '/api/v1/workspace'))
  .seats.find((s) => s.place.type === 'branch' && s.place.id === bid[branch])?.id ?? '';
const dutyAt = async (branch: string) => (await sql<{ id: string }>`SELECT id::text AS id FROM workspace_duties
  WHERE tenant_id = ${tenant} AND duty_type = ${DUTY} AND business_date = ${D} AND place_type = 'branch' AND place_id = ${bid[branch]!}`.execute(db)).rows[0]?.id ?? '';
const kiem = async (branch: string) => ok<{ run: Run }>(await as('POST', `/api/v1/workspace/duties/${await dutyAt(branch)}/check`, { seat: await seatOf(branch) })).run;
const ky = async (branch: string, revision: number) => as('POST', `/api/v1/workspace/duties/${await dutyAt(branch)}/sign`, { seat: await seatOf(branch), revision });

/** Mở ca → bán một đơn QR 330.000 (chờ trả tiền) → chốt ca (đơn chờ trả tiền là việc tồn, chốt có xác nhận). Trả mã đơn. */
const caQr = async (branch: string): Promise<string> => {
  const mo = await call(C, 'POST', `${M}/shifts/open`, { openingCash: 0, branchCode: branch }) as R;
  expect(mo.status, JSON.stringify(mo.body)).toBe(201);
  const id = uuid();
  const r = await call(C, 'POST', `${M}/orders`, {
    id, branchCode: branch, businessDate: D, shiftId: `ngay-${D}`, exportReasonCode: 'XBA', customer: { retail: true },
    lines: [{ lineId: 'l1', productId: SKU, sku: SKU, unitName: 'Hộp', unitQty: 1, clientUnitPrice: 330_000 }],
    promotionSelections: [], payment: { mode: 'qr' }, clientTotal: 330_000, coreVersion: '0.1.0', promotionsVersion: '',
  }) as R;
  expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBe(201);
  expect((r.body.data as { order: { status: string } }).order.status).toBe('awaiting_payment');
  ok(await call(C, 'POST', `${M}/shifts/close`, { shiftId: (mo.body.data as { id: string }).id, countedCash: 0, force: true, note: 'Đơn QR còn chờ tiền ngân hàng báo có' }) as R);
  return id;
};

beforeAll(async () => {
  C = await setupTenant();
  tenant = (await sql<{ id: string }>`SELECT id::text AS id FROM tenants WHERE code = ${C.tenantCode}`.execute(db)).rows[0]!.id;
  await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
  await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:l1-c20', trx as never); });
  ok(await call(C, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng CN02' }) as R);
  for (const b of ok<{ id: string; code: string }[]>(await call(C, 'GET', '/api/v1/branches') as R)) bid[b.code] = String(b.id);
  for (const code of ['CN01', 'CN02']) {
    const w = await call(C, 'POST', '/api/v1/warehouses', { code: `${code}-K1`, branchCode: code, name: `Kho ${code}`, isDefault: true });
    expect([200, 201, 409]).toContain(w.status);
  }
  expect((await call(C, 'PUT', '/api/v1/products', { products: [{ sku: SKU, name: 'Sữa 330', unit: 'Hộp' }] })).status).toBeLessThan(300);
  expect((await call(C, 'PUT', `/api/v1/products/${SKU}`, { taxOutCode: 'R08' })).status).toBe(200);
  for (const code of ['CN01', 'CN02']) await nhapTon(C, code, [[SKU, 100, 'Hộp']]);
  await khaiGia(tenant, [[SKU, 'Hộp', 330_000]]);
  don.CN01 = await caQr('CN01');
  don.CN02 = await caQr('CN02');
  // giả lập thời gian trôi: đơn QR của CN02 lập từ 30 giờ trước (vẫn thuộc ngày kinh doanh D), chưa có tiền về
  await db.transaction().execute(async (trx) => {
    await sql`SET LOCAL ROLE NONE`.execute(trx);
    await sql`UPDATE mod_pos.orders SET created_at = now() - interval '30 hours' WHERE tenant_id = ${tenant} AND order_id = ${don.CN02!}`.execute(trx);
  });
  // cửa hàng trưởng hai cửa hàng; cùng chỗ hở HT12 như ba-g3-1-dong-ngay.test.ts: thêm mục đích `approve` để ký được
  expect((await call(C, 'PUT', '/api/v1/settings/values/bizcity.pos.close_day_enabled', { value: true, reason: 'L1-C20 (thử)' })).status).toBeLessThan(300);
  const role = ok<{ id: string }>(await call(C, 'POST', '/api/v1/roles', { code: 'cua-hang-truong', label: 'Cửa hàng trưởng', kind: 'job', baseRole: 'staff', reason: 'L1-C20 (thử)' }) as R);
  for (const permission of ['pos:close-day', 'pos:report']) expect((await call(C, 'POST', `/api/v1/roles/${role.id}/rules`, { permission, effect: 'allow', reason: 'L1-C20 (thử)' })).status).toBe(201);
  const u = ok<{ id: string }>(await call(C, 'POST', '/api/v1/users', { email: 'cht@l1-c20.local', fullName: 'cht', role: 'staff', password: MK }) as R);
  for (const b of ['CN01', 'CN02']) expect((await call(C, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role.id, scopeType: 'branch', scopeId: bid[b], reason: 'L1-C20 (thử)' })).status).toBe(201);
  await db.transaction().execute(async (trx) => {
    await sql`SET LOCAL ROLE NONE`.execute(trx);
    await sql`INSERT INTO user_role_assignments (tenant_id, user_id, tenant_role_id, scope_type, scope_id, purpose, valid_from, reason, granted_by)
      SELECT tenant_id, user_id, tenant_role_id, scope_type, scope_id, 'approve', valid_from, 'L1-C20 (thử): mục đích ký', granted_by
        FROM user_role_assignments WHERE tenant_id = ${tenant} AND user_id = ${u.id} AND purpose = 'operate' AND revoked_at IS NULL`.execute(trx);
  });
  tok = (await C.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: C.tenantCode, email: 'cht@l1-c20.local', password: MK } })).json().data.token;
  expect(tok).toBeTruthy();
  ok(await call(C, 'POST', '/api/v1/workspace/duties/sync', { businessDate: D }) as R);
}, 300_000);
afterAll(async () => { await C?.app.close(); });

describe('L1-C20 tiền QR chờ và quá hạn trên nghĩa vụ đóng ngày', () => {
  it('L1-C20 QR chưa tới hạn (lập vừa xong, giờ chờ 24) là "chờ": chỉ báo, không chặn, kiểm "khớp", cửa hàng trưởng ký được', async () => {
    const run = await kiem('CN01');
    expect(run.check.findings).toEqual([expect.objectContaining({ code: 'POS-QR-WAITING', severity: 'info', refs: [`pos.order:${don.CN01}`] })]);
    expect(run.check.findings.some((f) => f.severity === 'block')).toBe(false);
    expect(run.check.result).toBe('match');
    expect(Date.parse(String(run.check.findings[0]!.data.waitingUntil)) - Date.parse(String(run.check.findings[0]!.data.pendingSince))).toBe(24 * 3_600_000);
    const r = await ky('CN01', run.revision);
    expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300);
  });

  it('L1-C20 QR quá hạn (30 giờ > 24) mà chưa có tiền về là MỘT phát hiện chặn, kiểm "lệch", không ký được; ngân hàng báo có thì hết phát hiện và ký được', async () => {
    const run = await kiem('CN02');
    expect(run.check.findings).toEqual([expect.objectContaining({ code: 'POS-QR-OVERDUE', severity: 'block', refs: [`pos.order:${don.CN02}`] })]);
    expect(run.check.result).toBe('mismatch');
    const tu = await ky('CN02', run.revision);
    expect(tu.status, JSON.stringify(tu.body).slice(0, 600)).toBe(409);
    expect(tu.body.error?.details?.findings).toEqual(['POS-QR-OVERDUE']);
    ok(await call(C, 'POST', `${M}/orders/${don.CN02}/qr/confirm`, { source: 'bank', amount: 330_000, paymentRef: 'TTCK-C20' }) as R);
    const sau = await kiem('CN02');
    expect(sau.check.findings).toEqual([]);
    expect(sau.check.result).toBe('match');
    expect((await ky('CN02', sau.revision)).status).toBeLessThan(300);
  });
});
