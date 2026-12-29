// [2026-12-27 06:19 PM Johnny Chu - Chu Hoàng Anh] L1-C22 — một lần thu chỉ đếm một lần trong độ đủ nguồn và kết quả kiểm của nghĩa vụ pos.close-day
/**
 * L1-C22 "Một lần thu đến từ phiếu bán và phiếu thu (BL-03) chỉ được đếm một lần trong độ đủ nguồn và trong kết quả kiểm".
 * Ở máy bán, một khoản tiền vào két đi qua hai cửa: phiếu bán (phần trả ngay của đơn) và phiếu thu (thu nợ tại quầy, NT-BH-108).
 * Phiếu thu mang `collectionId` do máy sinh; gửi lại cùng mã không được thành lần thu thứ hai. Kết quả kiểm của ngày đọc tiền két
 * phải có của ca (chênh két = POS-CASH-DIFF, BL-30 U30-04), nguồn chứng từ đọc đơn của ngày — cả hai phải đếm mỗi lần thu một lần.
 *
 *   ca CN01   đơn 330.000: trả ngay 130.000, nợ 200.000
 *             thu nợ 120.000 (lần thu U1) → gửi lại U1 (máy bán trả lại kết quả cũ) → thu nợ 80.000 (lần thu U2, khác U1)
 *             két đếm thật = 1.000.000 đầu ca + 130.000 + 120.000 + 80.000 = 1.330.000 (số đếm tay, không lấy từ máy)
 *   đối chứng U1 đếm hai lần ⇒ két phải có 1.450.000, chênh −120.000 ⇒ POS-CASH-DIFF chặn đóng ngày; U2 là lần trả thật thứ hai,
 *             phải được đếm (như ca đối chứng của bl-03-mot-lan-thu-mot-but-toan.test.ts).
 * Sổ: TK 111 tăng đúng 330.000, 131 về 0. Dữ liệu giả.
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
const PHONE = '0912000022';
const DAU_CA = 1_000_000;
const U1 = '0193a1b2-0000-7000-8000-00000c220001';
const U2 = '0193a1b2-0000-7000-8000-00000c220002';
const DON = '0193a1b2-0000-7000-8000-000001220001';
const KET_DEM_TAY = DAU_CA + 130_000 + 120_000 + 80_000;

type F = { code: string; severity: string; refs: string[]; data: Record<string, unknown> };
type Src = { key: string; state: string; expected?: number; actual?: number };
type Run = { revision: number; check: { result: string; findings: F[]; sources?: Src[] }; sources?: Src[] };
type R = { status: number; body: { data?: unknown; error?: { code?: string; details?: Record<string, unknown> } } };

let C: TestCtx; let tenant = ''; let k = 0; let tok = ''; let bidCn01 = '';
const ok = <T>(r: R): T => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data as T; };
const pos = (method: 'GET' | 'POST', url: string, payload?: unknown) => call(C, method, `${M}${url}`, payload, { 'idempotency-key': `l1-c22-${++k}-${Date.now()}` }) as Promise<R>;
const as = (method: 'GET' | 'POST', url: string, payload?: unknown) => call(C, method, url, payload, { authorization: `Bearer ${tok}` }) as Promise<R>;
const seat = async () => ok<{ seats: { id: string; place: { type: string; id?: string } }[] }>(await as('GET', '/api/v1/workspace'))
  .seats.find((s) => s.place.type === 'branch' && s.place.id === bidCn01)?.id ?? '';
const duty = async () => (await sql<{ id: string }>`SELECT id::text AS id FROM workspace_duties
  WHERE tenant_id = ${tenant} AND duty_type = ${DUTY} AND business_date = ${D} AND place_type = 'branch' AND place_id = ${bidCn01}`.execute(db)).rows[0]?.id ?? '';
/** Số dư Nợ − Có của tài khoản (3 số đầu) trên mọi bút toán của đơn vị. */
const tk = async (prefix: string) => Number((await sql<{ n: string | null }>`
  SELECT sum(l.debit - l.credit) AS n FROM bizcity_read.ledger_lines l WHERE l.tenant_id = ${tenant} AND l.account_code LIKE ${`${prefix}%`}`.execute(db)).rows[0]?.n ?? 0);
const thuNo = (collectionId: string, amount: number) => pos('POST', `/customers/${PHONE}/debt/collect`, { collectionId, branchCode: 'CN01', name: 'Khách C22', amount, method: 'TM' });

let run: Run; let ketPhaiCo = 0; let caId = '';

beforeAll(async () => {
  C = await setupTenant();
  tenant = (await sql<{ id: string }>`SELECT id::text AS id FROM tenants WHERE code = ${C.tenantCode}`.execute(db)).rows[0]!.id;
  await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
  await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:l1-c22', trx as never); });
  bidCn01 = String(ok<{ id: string; code: string }[]>(await call(C, 'GET', '/api/v1/branches') as R).find((b) => b.code === 'CN01')!.id);
  const w = await call(C, 'POST', '/api/v1/warehouses', { code: 'CN01-K1', branchCode: 'CN01', name: 'Kho CN01', isDefault: true });
  expect([200, 201, 409]).toContain(w.status);
  expect((await call(C, 'PUT', '/api/v1/products', { products: [{ sku: SKU, name: 'Sữa 330', unit: 'Hộp' }] })).status).toBeLessThan(300);
  expect((await call(C, 'PUT', `/api/v1/products/${SKU}`, { taxOutCode: 'R08' })).status).toBe(200);
  await nhapTon(C, 'CN01', [[SKU, 100, 'Hộp']]);
  await khaiGia(tenant, [[SKU, 'Hộp', 330_000]]);
  for (const [key, value] of [['bizcity.pos.feature_sell_on_credit', true], ['bizcity.pos.close_day_enabled', true]] as const) {
    expect((await call(C, 'PUT', `/api/v1/settings/values/${key}`, { value, reason: 'L1-C22 (thử)' })).status).toBeLessThan(300);
  }

  // một ca: bán nợ một phần, thu nợ U1, gửi lại U1, thu nợ U2, chốt ca bằng số đếm tay
  const mo = await pos('POST', '/shifts/open', { openingCash: DAU_CA, branchCode: 'CN01' });
  expect(mo.status, JSON.stringify(mo.body)).toBe(201);
  caId = (mo.body.data as { id: string }).id;
  const don = await pos('POST', '/orders', {
    id: DON, branchCode: 'CN01', businessDate: D, shiftId: `ngay-${D}`, exportReasonCode: 'XBA', customer: { phone: PHONE, name: 'Khách C22' },
    lines: [{ lineId: 'l1', productId: SKU, sku: SKU, unitName: 'Hộp', unitQty: 1, clientUnitPrice: 330_000 }],
    promotionSelections: [], payment: { mode: 'cash', cashGiven: 130_000, debt: 200_000 }, clientTotal: 330_000, coreVersion: '0.1.0', promotionsVersion: '',
  });
  expect(don.status, JSON.stringify(don.body).slice(0, 600)).toBe(201);
  expect(ok<Record<string, unknown>>(await thuNo(U1, 120_000))).toMatchObject({ amount: 120_000, balance: 80_000 });
  expect(ok<Record<string, unknown>>(await thuNo(U1, 120_000))).toMatchObject({ replayed: true, amount: 120_000 });
  expect(ok<Record<string, unknown>>(await thuNo(U2, 80_000))).toMatchObject({ amount: 80_000, balance: 0 });
  ketPhaiCo = ok<{ expectedCash: number }>(await pos('GET', '/shifts/current?branch=CN01')).expectedCash;
  ok(await pos('POST', '/shifts/close', { shiftId: caId, countedCash: KET_DEM_TAY }));

  // cửa hàng trưởng CN01 (cùng đường với l1-c20 / bl-08-nguon-that): thêm mục đích `approve` để ký được
  const role = ok<{ id: string }>(await call(C, 'POST', '/api/v1/roles', { code: 'cua-hang-truong', label: 'Cửa hàng trưởng', kind: 'job', baseRole: 'staff', reason: 'L1-C22 (thử)' }) as R);
  for (const permission of ['pos:close-day', 'pos:report']) expect((await call(C, 'POST', `/api/v1/roles/${role.id}/rules`, { permission, effect: 'allow', reason: 'L1-C22 (thử)' })).status).toBe(201);
  const u = ok<{ id: string }>(await call(C, 'POST', '/api/v1/users', { email: 'cht@l1-c22.local', fullName: 'cht', role: 'staff', password: MK }) as R);
  expect((await call(C, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role.id, scopeType: 'branch', scopeId: bidCn01, reason: 'L1-C22 (thử)' })).status).toBe(201);
  await db.transaction().execute(async (trx) => {
    await sql`SET LOCAL ROLE NONE`.execute(trx);
    await sql`INSERT INTO user_role_assignments (tenant_id, user_id, tenant_role_id, scope_type, scope_id, purpose, valid_from, reason, granted_by)
      SELECT tenant_id, user_id, tenant_role_id, scope_type, scope_id, 'approve', valid_from, 'L1-C22 (thử): mục đích ký', granted_by
        FROM user_role_assignments WHERE tenant_id = ${tenant} AND user_id = ${u.id} AND purpose = 'operate' AND revoked_at IS NULL`.execute(trx);
  });
  tok = (await C.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: C.tenantCode, email: 'cht@l1-c22.local', password: MK } })).json().data.token;
  expect(tok).toBeTruthy();
  ok(await call(C, 'POST', '/api/v1/workspace/duties/sync', { businessDate: D }) as R);
  run = ok<{ run: Run }>(await as('POST', `/api/v1/workspace/duties/${await duty()}/check`, { seat: await seat() })).run;
}, 300_000);
afterAll(async () => { await C?.app.close(); });

describe('L1-C22 một lần thu đếm một lần khi đóng ngày', () => {
  it('L1-C22 tiền két phải có đếm mỗi lần thu một lần: gửi lại U1 không cộng thêm, lần thu thật U2 vẫn được cộng', () => {
    expect(ketPhaiCo).toBe(KET_DEM_TAY);
  });

  it('L1-C22 kết quả kiểm "khớp": không có POS-CASH-DIFF, cửa hàng trưởng ký đóng ngày được', async () => {
    expect(run.check.findings.filter((f) => f.code === 'POS-CASH-DIFF')).toEqual([]);
    expect(run.check.findings.some((f) => f.severity === 'block')).toBe(false);
    expect(run.check.result).toBe('match');
    const r = await as('POST', `/api/v1/workspace/duties/${await duty()}/sign`, { seat: await seat(), revision: run.revision });
    expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300);
  });

  it('L1-C22 độ đủ nguồn đếm chứng từ của ngày một lần: một đơn, một ca đã chốt — lần thu gửi lại không thành chứng từ thứ hai', async () => {
    const sources = run.check.sources ?? run.sources ?? [];
    expect(sources.find((s) => s.key === 'pos.shifts')).toMatchObject({ state: 'complete', expected: 1, actual: 1 });
    expect(sources.find((s) => s.key === 'pos.documents')).toMatchObject({ state: 'complete', expected: 1, actual: 1 });
    const thu = (await sql<{ n: string }>`SELECT count(*)::text AS n FROM mod_pos.debt_collections WHERE tenant_id = ${tenant} AND branch_code = 'CN01'`.execute(db)).rows[0]!.n;
    expect(Number(thu)).toBe(2);
  });

  it('L1-C22 sổ ghi tiền mỗi lần thu một lần: TK 111 tăng đúng 330.000, công nợ 131 về 0', async () => {
    expect(await tk('111')).toBe(330_000);
    expect(await tk('131')).toBe(0);
  });
});
