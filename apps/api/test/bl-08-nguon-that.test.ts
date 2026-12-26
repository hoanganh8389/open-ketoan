// [2026-12-26 09:10 PM Johnny Chu - Chu Hoàng Anh] BL-08-C19 — L1-C19 theo ca (chủ chốt Q-BL08-1 (a): quầy = ca)
// [2026-12-26 08:05 PM Johnny Chu - Chu Hoàng Anh] BL-08-NOI — UAT21 qua API + CSDL thật, chi tiết ca × hình thức; L1-C21 trên nghĩa vụ lõi pos.close-day (làm thay lane 4 theo lệnh chủ 26/12)
/**
 * BL-08 (FR21 / UAT21) chạy đúng đường thật: mở ca → bán (tiền mặt, chia tiền mặt + chuyển khoản) → chốt ca bằng API máy bán; tiền theo hình
 * thức là `report.byPayment` do chốt ca tính, không đặt tay. Bảng độ đủ đọc ở `GET /api/v1/m/pos/data-completeness`. Dữ liệu giả.
 *   CN01  hai đơn: 330.000 tiền mặt; 330.000 chia 100.000 tiền mặt + 230.000 chuyển khoản      ⇒ đã gửi, TM 430.000 · CK 230.000
 *   CN02  một đơn 330.000 tiền mặt                                                            ⇒ đã gửi, TM 330.000
 *   CN03  ca cuối 40 ngày trước (đặt thẳng vào bảng: API không mở ca lùi ngày), hôm nay im lặng ⇒ chưa gửi, "Chưa nhận" (null), không 0
 *   CN04  hai ca không bán: đếm két thừa 200.000, rồi thiếu 200.000                            ⇒ đã gửi; L1-C21 hai phát hiện riêng
 *   CN05  100 ca trong ngày: 99 ca đã chốt khớp két, ca thứ 100 còn mở                         ⇒ L1-C19 ba kết quả tách nhau
 * L1-C19 / L1-C21: quầy = ca. POS chỉ cho một ca mở mỗi chi nhánh (NT-BH-007 Q3); chủ chốt Q-BL08-1 (a) ngày 26/12: giữ như vậy
 * (docs/dac-ta-nghiep-vu/chia-viec/lane-4-trongkien125.md). Nghĩa vụ là của module POS (modules/pos/api/dong-ngay.ts), không khai mẫu.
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
/** Ngày kinh doanh hôm nay (mốc cắt mặc định 00:00, giờ Việt Nam): ca mở bằng API mang giờ thật. */
const D = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const DUTY = 'pos.close-day';
const MK = 'CuaHang@12345';

type Amt = { method: string; name: string; amount: number };
type Shop = { code: string; status: string; revenue: number | null; closedShifts: number; shifts: { shiftId: string; status: string; byPayment: Amt[] }[]; byPayment: Amt[] };
type Bang = { expected: number; sent: number; missingCount: number; missing: { code: string }[]; revenue: number; byPayment: Amt[]; stores: Shop[] };
type R = { status: number; body: { data?: unknown; error?: { code?: string; details?: Record<string, unknown> } } };

let C: TestCtx; let tenant = ''; let seq = 0; let roleCht = ''; let userCht = '';
const bid: Record<string, string> = {};
const tok: Record<string, string> = {};
const ok = <T>(r: R): T => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data as T; };
const uuid = () => `0193a1b2-0000-7000-8000-${String(8_000_000 + ++seq).padStart(12, '0')}`;
const tien = (m: Amt[]) => m.map((x) => `${x.method}=${x.amount}`).join(',');
const bang = async (q = ''): Promise<Bang> => ok<Bang>(await call(C, 'GET', `${M}/data-completeness?date=${D}${q}`) as R);

const ban = async (branch: string, payment: Record<string, unknown>) => {
  const r = await call(C, 'POST', `${M}/orders`, {
    id: uuid(), branchCode: branch, businessDate: D, shiftId: `ngay-${D}`, exportReasonCode: 'XBA', customer: { retail: true },
    lines: [{ lineId: 'l1', productId: SKU, sku: SKU, unitName: 'Hộp', unitQty: 1, clientUnitPrice: 330_000 }],
    promotionSelections: [], payment, clientTotal: 330_000, coreVersion: '0.1.0', promotionsVersion: '',
  });
  expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBe(201);
};
/** Mở ca → (bán) → chốt ca bằng API máy bán. `lech` = tiền đếm két trừ tiền két phải có. */
const caThat = async (branch: string, ban2: () => Promise<void> = async () => {}, lech = 0): Promise<string> => {
  const mo = await call(C, 'POST', `${M}/shifts/open`, { openingCash: 1_000_000, branchCode: branch }) as R;
  expect(mo.status, JSON.stringify(mo.body)).toBe(201);
  const id = (mo.body.data as { id: string }).id;
  await ban2();
  const hien = ok<{ expectedCash: number }>(await call(C, 'GET', `${M}/shifts/current?branch=${branch}`) as R);
  ok(await call(C, 'POST', `${M}/shifts/close`, { shiftId: id, countedCash: hien.expectedCash + lech }) as R);
  return id;
};

// ---- nghĩa vụ lõi (cùng đường với ba-g3-1-dong-ngay.test.ts) ----
const as = (who: string, method: 'GET' | 'POST', url: string, payload?: unknown) => call(C, method, url, payload, { authorization: `Bearer ${tok[who]}` }) as Promise<R>;
const seatOf = async (who: string, branch: string): Promise<string> => {
  const w = ok<{ seats: { id: string; place: { type: string; id?: string } }[] }>(await as(who, 'GET', '/api/v1/workspace'));
  return w.seats.find((s) => s.place.type === 'branch' && s.place.id === bid[branch])?.id ?? '';
};
const dutyAt = async (branch: string): Promise<string> => (await sql<{ id: string }>`SELECT id::text AS id FROM workspace_duties
  WHERE tenant_id = ${tenant} AND duty_type = ${DUTY} AND business_date = ${D} AND place_type = 'branch' AND place_id = ${bid[branch]!}`.execute(db)).rows[0]?.id ?? '';

beforeAll(async () => {
  C = await setupTenant();
  tenant = (await sql<{ id: string }>`SELECT id::text AS id FROM tenants WHERE code = ${C.tenantCode}`.execute(db)).rows[0]!.id;
  await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
  await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:bl-08-nguon-that', trx as never); });
  for (const code of ['CN02', 'CN03', 'CN04', 'CN05']) ok(await call(C, 'POST', '/api/v1/branches', { code, name: `Cửa hàng ${code}` }) as R);
  for (const b of ok<{ id: string; code: string }[]>(await call(C, 'GET', '/api/v1/branches') as R)) bid[b.code] = String(b.id);
  for (const code of ['CN01', 'CN02', 'CN03', 'CN04', 'CN05']) {
    const w = await call(C, 'POST', '/api/v1/warehouses', { code: `${code}-K1`, branchCode: code, name: `Kho ${code}`, isDefault: true });
    expect([201, 200, 409]).toContain(w.status);
  }
  expect((await call(C, 'PUT', '/api/v1/products', { products: [{ sku: SKU, name: 'Sữa 330', unit: 'Hộp' }] })).status).toBeLessThan(300);
  expect((await call(C, 'PUT', `/api/v1/products/${SKU}`, { taxOutCode: 'R08' })).status).toBe(200);
  for (const code of ['CN01', 'CN02', 'CN03']) await nhapTon(C, code, [[SKU, 100, 'Hộp']]);
  await khaiGia(tenant, [[SKU, 'Hộp', 330_000]]);

  await caThat('CN01', async () => {
    await ban('CN01', { mode: 'cash', cashGiven: 330_000 });
    await ban('CN01', { mode: 'split', parts: [{ method: 'TM', amount: 100_000 }, { method: 'CK', amount: 230_000 }] });
  });
  await caThat('CN02', () => ban('CN02', { mode: 'cash', cashGiven: 330_000 }));
  await caThat('CN04', undefined, 200_000);
  await caThat('CN04', undefined, -200_000);
  // CN03 đã từng bán (40 ngày trước, ca đã chốt): API máy bán không mở ca lùi ngày nên đặt thẳng một dòng ca cũ vào bảng của module.
  await db.transaction().execute(async (trx) => {
    await sql`SET LOCAL ROLE NONE`.execute(trx);
    await sql`INSERT INTO mod_pos.shifts (tenant_id, shift_id, branch_code, status, opened_at, opened_by, opened_by_name, opening_cash, closed_at, closed_by, counted_cash, expected_cash, difference, report)
      VALUES (${tenant}, 'CN03-cu', 'CN03', 'closed', now() - interval '40 days', 'test', 'Thu ngân', 0, now() - interval '40 days' + interval '8 hours', 'test', 0, 0, 0, '{"total": 500000}')`.execute(trx);
  });
}, 300_000);
afterAll(async () => { await C?.app.close(); });

describe('BL-08 nguồn thật — độ đủ dữ liệu ca × hình thức (UAT21) và L1-C21', () => {
  it('UAT21 · một cửa hàng im lặng ⇒ nêu đúng cửa hàng đó, ghi Chưa nhận (null); số tổng chỉ gồm phần đã gửi; mỗi ca đã chốt có tiền theo hình thức do chốt ca tính', async () => {
    const r = await bang();
    expect(r).toMatchObject({ expected: 4, sent: 3, missingCount: 1, revenue: 990_000 });
    expect(r.missing.map((m) => m.code)).toEqual(['CN03']);
    const s = Object.fromEntries(r.stores.map((x) => [x.code, x]));
    expect(s.CN03).toMatchObject({ status: 'missing', revenue: null, closedShifts: 0, shifts: [], byPayment: [] });
    expect(s.CN01!.shifts).toHaveLength(1);
    expect(tien(s.CN01!.shifts[0]!.byPayment)).toBe('TM=430000,CK=230000');
    expect(tien(s.CN01!.byPayment)).toBe('TM=430000,CK=230000');
    expect(tien(s.CN02!.byPayment)).toBe('TM=330000');
    expect(s.CN04).toMatchObject({ status: 'sent', closedShifts: 2, revenue: 0, byPayment: [] });
    expect(tien(r.byPayment)).toBe('TM=760000,CK=230000');
    expect(s.CN05).toBeUndefined(); // chưa từng mở ca ⇒ chưa phải gửi
    expect(r.byPayment.reduce((a, m) => a + m.amount, 0)).toBe(r.revenue);
  });

  it('UAT21 · nhận bù: CN03 mở và chốt ca có một đơn 330.000 ⇒ số đã gửi tăng đúng 1, doanh thu tăng đúng 330.000, không còn cửa hàng chưa gửi', async () => {
    const truoc = await bang();
    await caThat('CN03', () => ban('CN03', { mode: 'cash', cashGiven: 330_000 }));
    const sau = await bang();
    expect(sau.sent - truoc.sent).toBe(1);
    expect(sau.revenue - truoc.revenue).toBe(330_000);
    expect(sau.missingCount).toBe(0);
    expect(tien(sau.stores.find((x) => x.code === 'CN03')!.byPayment)).toBe('TM=330000');
    // lọc chi nhánh vẫn đúng phạm vi
    expect((await bang('&branches=CN01')).stores.map((x) => x.code)).toEqual(['CN01']);
  });

  it('L1-C21 · CN04 két thừa 200.000 ở ca này, thiếu 200.000 ở ca kia ⇒ nghĩa vụ đóng ngày có HAI phát hiện chênh két riêng (không bù thành 0), kiểm ra lệch', async () => {
    expect((await call(C, 'PUT', '/api/v1/settings/values/bizcity.pos.close_day_enabled', { value: true, reason: 'BL-08-NOI (thử)' })).status).toBeLessThan(300);
    const role = ok<{ id: string }>(await call(C, 'POST', '/api/v1/roles', { code: 'cua-hang-truong', label: 'Cửa hàng trưởng', kind: 'job', baseRole: 'staff', reason: 'BL-08-NOI (thử)' }) as R);
    for (const permission of ['pos:close-day', 'pos:report']) expect((await call(C, 'POST', `/api/v1/roles/${role.id}/rules`, { permission, effect: 'allow', reason: 'BL-08-NOI (thử)' })).status).toBe(201);
    const u = ok<{ id: string }>(await call(C, 'POST', '/api/v1/users', { email: 'cht@bl-08.local', fullName: 'cht', role: 'staff', password: MK }) as R);
    expect((await call(C, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role.id, scopeType: 'branch', scopeId: bid.CN04, reason: 'BL-08-NOI (thử)' })).status).toBe(201);
    roleCht = role.id; userCht = u.id;
    tok.cht = (await C.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: C.tenantCode, email: 'cht@bl-08.local', password: MK } })).json().data.token;
    ok(await call(C, 'POST', '/api/v1/workspace/duties/sync', { businessDate: D }) as R);
    const id = await dutyAt('CN04');
    expect(id).not.toBe('');
    const run = ok<{ run: { check: { result: string; findings: { code: string; severity: string; data: { difference?: number } }[] } } }>(
      await as('cht', 'POST', `/api/v1/workspace/duties/${id}/check`, { seat: await seatOf('cht', 'CN04') })).run;
    const cash = run.check.findings.filter((f) => f.code === 'POS-CASH-DIFF');
    expect(cash.map((f) => Number(f.data.difference)).sort((a, b) => a - b)).toEqual([-200_000, 200_000]);
    expect(cash.every((f) => f.severity === 'block')).toBe(true);
    expect(run.check.result).toBe('mismatch');
    // cùng ngày, mức cửa hàng ở bảng độ đủ vẫn là "đã gửi" — độ đủ nguồn và kết quả kiểm là hai con số riêng
    expect((await bang('&branches=CN04')).stores[0]).toMatchObject({ status: 'sent', closedShifts: 2 });
  });
  it('L1-C19 · ba kết quả tách nhau: CN05 có 99 ca khớp, ca thứ 100 chưa gửi ⇒ nguồn ca "chưa đủ" (99/100), phần đã nhận không có chênh, đóng ngày bị chặn và nêu đúng ca còn thiếu', async () => {
    for (let i = 0; i < 99; i++) await caThat('CN05');
    const mo = await call(C, 'POST', `${M}/shifts/open`, { openingCash: 1_000_000, branchCode: 'CN05' }) as R;
    expect(mo.status, JSON.stringify(mo.body)).toBe(201);
    const thieu = (mo.body.data as { id: string }).id;
    // bảng độ đủ: CN05 đã có ca chốt trong ngày, còn một ca mở
    expect((await bang('&branches=CN05')).stores[0]).toMatchObject({ code: 'CN05', closedShifts: 99, openShifts: 1 });
    // cửa hàng trưởng CN04 (ca L1-C21) nhận thêm ghế CN05; cùng chỗ hở HT12 như ba-g3-1: thêm mục đích `approve` để thấy đúng lý do từ chối ký
    expect((await call(C, 'POST', `/api/v1/users/${userCht}/roles`, { tenantRoleId: roleCht, scopeType: 'branch', scopeId: bid.CN05, reason: 'BL-08-C19 (thử)' })).status).toBe(201);
    await db.transaction().execute(async (trx) => {
      await sql`SET LOCAL ROLE NONE`.execute(trx);
      await sql`INSERT INTO user_role_assignments (tenant_id, user_id, tenant_role_id, scope_type, scope_id, purpose, valid_from, reason, granted_by)
        SELECT tenant_id, user_id, tenant_role_id, scope_type, scope_id, 'approve', valid_from, 'BL-08-C19 (thử): mục đích ký', granted_by
          FROM user_role_assignments WHERE tenant_id = ${tenant} AND user_id = ${userCht} AND purpose = 'operate' AND scope_id = ${bid.CN05!} AND revoked_at IS NULL`.execute(trx);
    });
    ok(await call(C, 'POST', '/api/v1/workspace/duties/sync', { businessDate: D }) as R);
    const id = await dutyAt('CN05');
    expect(id).not.toBe('');
    const seat = await seatOf('cht', 'CN05');
    const run = ok<{ run: { revision: number; check: { result: string; findings: { code: string; refs: string[]; data: { shiftId?: string } }[]; sources: { key: string; state: string; expected: number; actual: number }[] } } }>(
      await as('cht', 'POST', `/api/v1/workspace/duties/${id}/check`, { seat })).run;
    // 1) độ đủ nguồn: chưa đủ, nêu số
    expect(run.check.sources.find((x) => x.key === 'pos.shifts')).toMatchObject({ state: 'missing', expected: 100, actual: 99 });
    // 2) kết quả kiểm phần đã nhận: không có chênh két nào; kết quả là "chờ", không phải "lệch"
    expect(run.check.findings.filter((f) => f.code === 'POS-CASH-DIFF')).toEqual([]);
    expect(run.check.result).toBe('pending');
    // 3) quyết định: không ký được, lý do nêu đúng ca còn thiếu
    const open = run.check.findings.filter((f) => f.code === 'POS-SHIFT-OPEN');
    expect(open).toHaveLength(1);
    expect(open[0]!.data.shiftId).toBe(thieu);
    expect(open[0]!.refs).toEqual([`pos.shift:${thieu}`]);
    const ky = await as('cht', 'POST', `/api/v1/workspace/duties/${id}/sign`, { seat, revision: run.revision });
    expect(ky.status, JSON.stringify(ky.body).slice(0, 600)).toBe(409);
    expect(ky.body.error?.details?.findings).toEqual(expect.arrayContaining(['POS-SHIFT-OPEN']));
  }, 180_000);
});
