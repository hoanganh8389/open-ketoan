// [2026-12-29 11:33 AM Johnny Chu - Chu Hoàng Anh] L2-02 — vai trò đơn vị "Cửa hàng trưởng" lập ĐÚNG cách chủ chốt (STORE-DAY §7 dòng 14: nền staff,
//   Cho pos:close-day + documents:read, KHÔNG pos:report, gán tại chi nhánh, có ô Ký duyệt) xem được BH31 và nghĩa vụ đóng ngày của cửa hàng mình (chủ chốt (b) 29/12).
// [2026-12-29 12:07 PM Johnny Chu - Chu Hoàng Anh] L2-02 — từ đo sang kiểm. Phần nghĩa vụ cần lõi có DutyDef.alsoSeeWith (open-backend #1176, chưa phát hành):
//   dò trên dist lõi đang ghim, chưa có thì bỏ qua (KHÔNG tính đạt). Phần BH31 là của app, chạy ngay.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.stock_on_hand', 'bizcity_read.stock_on_hand_z', 'bizcity_read.stock_moves', 'bizcity_read.warehouses'];
const D = '2026-11-20';
const D_BH31 = '2026-11-19'; // ngày đã chốt sẵn cho bảng BH31, khác ngày của nghĩa vụ
/** Lõi đang ghim có `alsoSeeWith` (open-backend #1176) chưa. */
const LOI_XEM_THEM = readFileSync(fileURLToPath(new URL('../../../node_modules/@bizcity/platform/dist/entity/workspace-duty.js', import.meta.url)), 'utf8').includes('alsoSeeWith');
const MK = 'CuaHang@12345';
let C: TestCtx; let tenant = ''; let tok = '';
const bid: Record<string, string> = {};
type R = { status: number; body: { data?: unknown; error?: { code?: string } } };
const ok = <T>(r: R): T => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data as T; };
/** `cn`: chi nhánh đang làm việc (header x-chi-nhanh như màn gửi) — quyền gán tại chi nhánh cộng theo chi nhánh của yêu cầu. */
const as = (method: 'GET' | 'POST', url: string, payload?: unknown, cn?: string) => call(C, method, url, payload, { authorization: `Bearer ${tok}`, ...(cn ? { 'x-chi-nhanh': cn } : {}) }) as Promise<R>;

beforeAll(async () => {
  C = await setupTenant();
  await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
  tenant = (await sql<{ id: string }>`SELECT id::text AS id FROM tenants WHERE code = ${C.tenantCode}`.execute(db)).rows[0]!.id;
  await call(C, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng CN02' });
  for (const b of ok<{ id: string; code: string }[]>(await call(C, 'GET', '/api/v1/branches') as R)) bid[b.code] = String(b.id);
  for (const [cn, id] of [['CN01', 'A1'], ['CN02', 'B1']]) {
    await db.transaction().execute(async (trx) => {
      await sql`SET LOCAL ROLE NONE`.execute(trx);
      await sql`INSERT INTO mod_pos.shifts (tenant_id, shift_id, branch_code, status, opened_at, opened_by, opened_by_name, opening_cash, closed_at, closed_by, counted_cash, expected_cash, difference)
        VALUES (${tenant}, ${id}, ${cn}, 'closed', ${`${D}T01:00:00Z`}, 'test', 'Thu ngân', 0, ${`${D}T09:00:00Z`}, 'test', 1000000, 1000000, 0)`.execute(trx);
      await sql`INSERT INTO mod_pos.chot_ngay (tenant_id, branch_code, business_date, trang_thai, chot_boi, chot_boi_ten) VALUES (${tenant}, ${cn}, ${D_BH31}, 'da-chot', 'test', 'Thử')`.execute(trx);
    });
  }
  const role = ok<{ id: string }>(await call(C, 'POST', '/api/v1/roles', { code: 'cua-hang-truong', label: 'Cửa hàng trưởng', kind: 'job', baseRole: 'staff', reason: 'STORE-DAY §7 dòng 14' }) as R).id;
  for (const permission of ['pos:close-day', 'documents:read']) expect((await call(C, 'POST', `/api/v1/roles/${role}/rules`, { permission, effect: 'allow', reason: 'L2-02 (thử)' })).status).toBe(201);
  const email = 'cht@l2-02.local';
  const u = ok<{ id: string }>(await call(C, 'POST', '/api/v1/users', { email, fullName: 'Cửa hàng trưởng CN01', role: 'staff', password: MK }) as R);
  expect((await call(C, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role, scopeType: 'branch', scopeId: bid.CN01, reason: 'L2-02 (thử)' })).status).toBe(201);
  const ky = await call(C, 'POST', `/api/v1/users/${u.id}/roles`, { role: 'cua-hang-truong', scope: { type: 'branch', id: bid.CN01 }, purpose: 'approve', reason: 'L2-02 (thử): ký duyệt', confirmPassword: 'Test@123' });
  expect(ky.status, JSON.stringify(ky.body).slice(0, 300)).toBe(201);
  await call(C, 'PUT', '/api/v1/settings/values/bizcity.pos.close_day_enabled', { value: true, reason: 'L2-02 (thử)' });
  ok(await call(C, 'POST', '/api/v1/workspace/duties/sync', { businessDate: D }) as R);
  tok = (await C.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: C.tenantCode, email, password: MK } })).json().data.token;
}, 180_000);
afterAll(async () => { await C?.app.close(); });

const seatAt = async (code: string) => {
  const w = ok<{ seats?: { id: string; place: { type: string; id?: string } }[] }>(await as('GET', '/api/v1/workspace'));
  return (w.seats ?? []).find((s) => s.place.type === 'branch' && s.place.id === bid[code])?.id ?? '';
};
const dutyAt = async (code: string) => (await sql<{ id: string }>`SELECT id::text AS id FROM workspace_duties
  WHERE tenant_id = ${tenant} AND duty_type = 'pos.close-day' AND business_date = ${D} AND place_id = ${bid[code]!}`.execute(db)).rows[0]?.id ?? '';

describe('L2-02: Cửa hàng trưởng (pos:close-day, không pos:report) — BH31', () => {
  it('đường riêng của người đóng ngày: bảng chỉ có cửa hàng mình; chi tiết cửa hàng khác bị cấm', async () => {
    const tatCa = ok<{ branch: string }[]>(await call(C, 'GET', `/api/v1/m/pos/chot-ngay?from=${D_BH31}&to=${D_BH31}`) as R);
    expect(tatCa.map((x) => x.branch).sort()).toEqual(['CN01', 'CN02']); // chủ đơn vị (pos:report) thấy cả hai — dữ liệu thử đủ
    const cua = ok<{ branch: string }[]>(await as('GET', `/api/v1/m/pos/chot-ngay/cua-hang?from=${D_BH31}&to=${D_BH31}`));
    expect(cua.map((x) => x.branch)).toEqual(['CN01']);
    ok(await as('GET', `/api/v1/m/pos/chot-ngay/cua-hang/chi-tiet?branchCode=CN01&date=${D_BH31}`, undefined, 'CN01'));
    expect((await as('GET', `/api/v1/m/pos/chot-ngay/cua-hang/chi-tiet?branchCode=CN02&date=${D_BH31}`, undefined, 'CN01')).status).toBe(403);
    expect((await as('GET', `/api/v1/m/pos/chot-ngay/cua-hang/chi-tiet?branchCode=CN02&date=${D_BH31}`, undefined, 'CN02')).status).toBe(403);
    ok(await as('GET', '/api/v1/m/pos/chot-ngay/cua-hang/viec'));
  });
  it('đường cũ vẫn gác pos:report (cách lập không đổi)', async () => {
    expect((await as('GET', `/api/v1/m/pos/chot-ngay?from=${D_BH31}&to=${D_BH31}`)).status).toBe(403);
  });
});

describe('L2-02: Cửa hàng trưởng — nghĩa vụ đóng ngày (cần lõi có alsoSeeWith)', () => {
  it.skipIf(!LOI_XEM_THEM)('xem, kiểm, ký nghĩa vụ của cửa hàng mình; ngày chỉ đếm cửa hàng mình; cửa hàng khác bị cấm', async () => {
    const seat = await seatAt('CN01');
    expect(seat).not.toBe('');
    const id = await dutyAt('CN01');
    ok(await as('GET', `/api/v1/workspace/duties/${id}?seat=${encodeURIComponent(seat)}`));
    const day = ok<{ measured: boolean; points: { place: { type: string; id: string } }[] }>(await as('GET', `/api/v1/workspace/day?type=pos.close-day&seat=${encodeURIComponent(seat)}&businessDate=${D}`));
    expect(day.measured).toBe(true);
    expect(day.points.map((p) => p.place.id)).toEqual([bid.CN01]);
    const run = ok<{ run: { revision: number } }>(await as('POST', `/api/v1/workspace/duties/${id}/check`, { seat }));
    const ky = await as('POST', `/api/v1/workspace/duties/${id}/sign`, { seat, revision: run.run.revision });
    expect(ky.status, JSON.stringify(ky.body).slice(0, 400)).toBeLessThan(300);
    const khac = await as('GET', `/api/v1/workspace/duties/${await dutyAt('CN02')}?seat=${encodeURIComponent(seat)}`);
    expect(khac.status).toBe(403);
  });
});
