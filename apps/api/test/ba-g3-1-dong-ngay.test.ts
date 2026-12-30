// [2026-12-25 04:57 PM Võ Hoàng] BA-G3-1 — L2-H3 + L2-H4: ca nghĩa vụ lõi pos.close-day (tắt mặc định), chênh két, ca mở, QR theo giờ chờ (đóng góp)
/**
 * Ca BA-G3-1 §3 (chữ chốt `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BA-G3-1-DONG-NGAY-BAN-LAM-VIEC.md`) + ca QR của BL-30-HOI-TU-LANE-2 §4 bước 3.
 * Chạy API + PostgreSQL thật, đi đúng đường của lõi: `/api/v1/workspace/duties/sync|:id/check|:id/sign|:id/reopen`. Nghĩa vụ là của
 * module POS (`modules/pos/api/dong-ngay.ts`), không khai mẫu trong test. Cửa hàng trưởng là vai trò đơn vị `cua-hang-truong` gán tại chi
 * nhánh (STORE-DAY §7 dòng 14). Dữ liệu giả.
 *   BA-G3-1-01 tắt: không nghĩa vụ, lõi báo "chưa đo"            BA-G3-1-05 ký / mở lại tách quyền
 *   BA-G3-1-02 bật: mỗi cửa hàng phải gửi một nghĩa vụ, lặp không thêm  BA-G3-1-06 ghế chi nhánh khác không ký được
 *   BA-G3-1-03 AC01 / U30-04: +200.000 và −200.000 là hai phát hiện       BA-G3-1-07 QR: quá giờ chờ chặn, đặt 48 giờ thì chờ (U30-03)
 *   BA-G3-1-04 ca còn mở: POS-SHIFT-OPEN, không ký được                    BA-G3-1-08 chưa có ca nào: nguồn thiếu, không ký được (U30-01)
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

// [2026-12-26 04:20 PM Võ Hoàng] BA-G3-1 — beforeAll tự cài bảng module POS (runModuleMigrations, theo mẫu bh31-store-day-rt-b1): CSDL mới không còn 8 ca bỏ qua vì thiếu mod_pos.shifts
const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
// [2026-12-29 12:11 PM Johnny Chu - Chu Hoàng Anh] L2-02 — Cửa hàng trưởng lập đúng STORE-DAY §7 dòng 14 (pos:close-day, không pos:report) khi lõi có
//   DutyDef.alsoSeeWith (open-backend #1176); lõi đang ghim chưa có thì giữ pos:report như trước để các ca BA-G3-1 vẫn chạy.
const LOI_XEM_THEM = readFileSync(fileURLToPath(new URL('../../../node_modules/@bizcity/platform/dist/entity/workspace-duty.js', import.meta.url)), 'utf8').includes('alsoSeeWith');
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.stock_on_hand', 'bizcity_read.stock_on_hand_z', 'bizcity_read.stock_moves', 'bizcity_read.warehouses'];
const D = '2026-11-20';
const DUTY = 'pos.close-day';
const MK = 'CuaHang@12345';
let C: TestCtx; let tenant = '';
const bid: Record<string, string> = {};
const tok: Record<string, string> = {};

type Check = { result: string; findings: { code: string; severity: string; data: Record<string, unknown> }[]; sources: { key: string; state: string; version: string | null }[] };
type R = { status: number; body: { data?: unknown; error?: { code?: string; details?: Record<string, unknown> } } };

const ok = <T>(r: R): T => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data as T; };
const as = (who: string, method: 'GET' | 'POST', url: string, payload?: unknown) => call(C, method, url, payload, { authorization: `Bearer ${tok[who]}` }) as Promise<R>;
const seatOf = async (who: string, branch: string): Promise<string> => {
  const w = ok<{ seats: { id: string; place: { type: string; id?: string } }[] }>(await as(who, 'GET', '/api/v1/workspace'));
  return w.seats.find((s) => s.place.type === 'branch' && s.place.id === bid[branch])?.id ?? '';
};
const dutyAt = async (branch: string): Promise<string> => (await sql<{ id: string }>`SELECT id::text AS id FROM workspace_duties
  WHERE tenant_id = ${tenant} AND duty_type = ${DUTY} AND business_date = ${D} AND place_type = 'branch' AND place_id = ${bid[branch]!}`.execute(db)).rows[0]?.id ?? '';
const kiem = async (who: string, branch: string) => {
  const r = ok<{ run: { revision: number; check: Check } }>(await as(who, 'POST', `/api/v1/workspace/duties/${await dutyAt(branch)}/check`, { seat: await seatOf(who, branch) }));
  return r.run;
};
const ky = async (who: string, branch: string, revision: number) => as(who, 'POST', `/api/v1/workspace/duties/${await dutyAt(branch)}/sign`, { seat: await seatOf(who, branch), revision });
const dat = (key: string, value: unknown) => call(C, 'PUT', `/api/v1/settings/values/${key}`, { value, reason: 'BA-G3-1 (thử)' });
const ca = async (branch: string, id: string, o: { open?: boolean; diff?: number; at?: string } = {}) => {
  const at = o.at ?? `${D}T01:00:00Z`;
  await db.transaction().execute(async (trx) => {
    await sql`SET LOCAL ROLE NONE`.execute(trx);
    await sql`INSERT INTO mod_pos.shifts (tenant_id, shift_id, branch_code, status, opened_at, opened_by, opened_by_name, opening_cash, closed_at, closed_by, counted_cash, expected_cash, difference)
      VALUES (${tenant}, ${id}, ${branch}, ${o.open ? 'open' : 'closed'}, ${at}, 'test', 'Thu ngân', 0,
              ${o.open ? null : sql`${at}::timestamptz + interval '8 hours'`}, ${o.open ? null : 'test'},
              ${o.open ? null : 1_000_000 + (o.diff ?? 0)}, ${o.open ? null : 1_000_000}, ${o.open ? null : (o.diff ?? 0)})`.execute(trx);
  });
};
const donQr = async (branch: string, id: string, hoursAgo: number) => {
  await db.transaction().execute(async (trx) => {
    await sql`SET LOCAL ROLE NONE`.execute(trx);
    await sql`INSERT INTO mod_pos.orders (tenant_id, order_id, branch_code, code, business_date, status, subtotal, tax_total, total, doc_key, doc_status, snapshot, draft, created_by, created_at)
      VALUES (${tenant}, ${id}, ${branch}, ${`HD-${id}`}, ${D}, 'awaiting_payment', 300000, 0, 300000, ${`pos:${branch}:sale:${id}`}, 'pending', '{}'::jsonb, '{}'::jsonb, 'test',
              now() - make_interval(hours => ${hoursAgo}))`.execute(trx);
  });
};
const vaiTro = async (code: string, label: string, perms: string[]) => {
  const role = ok<{ id: string }>(await call(C, 'POST', '/api/v1/roles', { code, label, kind: 'job', baseRole: 'staff', reason: 'BA-G3-1 (thử)' }) as R);
  for (const permission of perms) expect((await call(C, 'POST', `/api/v1/roles/${role.id}/rules`, { permission, effect: 'allow', reason: 'BA-G3-1 (thử)' })).status).toBe(201);
  return role.id;
};
const nguoi = async (who: string, role: string, branches: string[]) => {
  const email = `${who}@ba-g3-1.local`;
  const u = ok<{ id: string }>(await call(C, 'POST', '/api/v1/users', { email, fullName: who, role: 'staff', password: MK }) as R);
  for (const b of branches) expect((await call(C, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role, scopeType: 'branch', scopeId: bid[b], reason: 'BA-G3-1 (thử)' })).status).toBe(201);
  // [2026-12-28 07:45 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1-KY — hết chỗ hở: chủ dự án chốt 28/12 phương án (a), HT12 gán lần gán ký duyệt (mục đích approve) cùng vai, cùng chi nhánh
  //   qua đúng đường màn Tài khoản gọi (core.roles.assign có purpose), không chèn thẳng CSDL.
  const ma = (await sql<{ code: string }>`SELECT code FROM tenant_roles WHERE tenant_id = ${tenant} AND id = ${role}`.execute(db)).rows[0]!.code;
  for (const b of branches) { const r = await call(C, 'POST', `/api/v1/users/${u.id}/roles`, { role: ma, scope: { type: 'branch', id: bid[b] }, purpose: 'approve', reason: 'BA-G3-1 (thử): được ký duyệt', confirmPassword: 'Test@123' }); expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(201); }
  tok[who] = (await C.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: C.tenantCode, email, password: MK } })).json().data.token;
  expect(tok[who]).toBeTruthy();
};

beforeAll(async () => {
  C = await setupTenant();
  await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
  tenant = (await sql<{ id: string }>`SELECT id::text AS id FROM tenants WHERE code = ${C.tenantCode}`.execute(db)).rows[0]!.id;
  for (const code of ['CN02', 'CN03', 'CN04', 'CN05', 'CN06']) await call(C, 'POST', '/api/v1/branches', { code, name: `Cửa hàng ${code}` });
  for (const b of ok<{ id: string; code: string }[]>(await call(C, 'GET', '/api/v1/branches') as R)) bid[b.code] = String(b.id);
  // CN01: AC01 (+200.000, −200.000). CN02: ca còn mở. CN03: chưa từng mở ca (không phải gửi). CN04: đủ, không chênh.
  // CN05: đủ, không chênh, một đơn QR chờ tiền 30 giờ. CN06: đã từng mở ca (tháng trước) nhưng ngày D không có ca.
  await ca('CN01', 'A1', { diff: 200_000 });
  await ca('CN01', 'A2', { diff: -200_000, at: `${D}T09:00:00Z` });
  await ca('CN02', 'B1', { open: true });
  await ca('CN04', 'D1');
  await ca('CN05', 'E1');
  await donQr('CN05', 'qr-e1', 30);
  await ca('CN06', 'F1', { at: '2026-10-20T01:00:00Z' });
  const cht = await vaiTro('cua-hang-truong', 'Cửa hàng trưởng', LOI_XEM_THEM ? ['pos:close-day'] : ['pos:close-day', 'pos:report']);
  const ktt = await vaiTro('ktt-mo-lai', 'Kế toán trưởng mở lại ngày', ['pos:close-day-reopen', 'pos:report']);
  await nguoi('cht', cht, ['CN01', 'CN02', 'CN04', 'CN05', 'CN06']);
  await nguoi('cht-cn01', cht, ['CN01']);
  await nguoi('ktt', ktt, ['CN04']);
}, 180_000);
afterAll(async () => { await C?.app.close(); });

describe('BA-G3-1 — nghĩa vụ lõi pos.close-day của module POS (tắt mặc định)', () => {
  it('BA-G3-1-01 · tắt (mặc định): đồng bộ ngày không tạo nghĩa vụ nào, lõi báo loại nghĩa vụ "chưa đo"', async () => {
    const s = ok<{ created: number; unknownTypes: string[] }>(await call(C, 'POST', '/api/v1/workspace/duties/sync', { businessDate: D }) as R);
    expect(s.unknownTypes).toContain(DUTY);
    expect(await dutyAt('CN01')).toBe('');
  });

  it('BA-G3-1-02 · bật: mỗi cửa hàng đã từng mở ca có đúng một nghĩa vụ (kể cả nơi im lặng); đồng bộ lần hai không tạo thêm', async () => {
    expect((await dat('bizcity.pos.close_day_enabled', true)).status).toBeLessThan(300);
    const s1 = ok<{ created: number; unknownTypes: string[] }>(await call(C, 'POST', '/api/v1/workspace/duties/sync', { businessDate: D }) as R);
    expect(s1.unknownTypes).not.toContain(DUTY);
    for (const b of ['CN01', 'CN02', 'CN04', 'CN05', 'CN06']) expect(await dutyAt(b), b).not.toBe('');
    expect(await dutyAt('CN03')).toBe('');
    const n = (await sql<{ n: number }>`SELECT count(*)::int AS n FROM workspace_duties WHERE tenant_id = ${tenant} AND duty_type = ${DUTY} AND business_date = ${D}`.execute(db)).rows[0]!.n;
    expect(n).toBe(5);
    const s2 = ok<{ created: number }>(await call(C, 'POST', '/api/v1/workspace/duties/sync', { businessDate: D }) as R);
    expect(s2.created).toBe(0);
  });

  it('BA-G3-1-03 · AC01 / U30-04: chênh +200.000 và −200.000 là HAI phát hiện POS-CASH-DIFF, kiểm ra mismatch, không ký được', async () => {
    const run = await kiem('cht', 'CN01');
    expect(run.check.result).toBe('mismatch');
    const cash = run.check.findings.filter((f) => f.code === 'POS-CASH-DIFF');
    expect(cash.map((f) => Number(f.data.difference)).sort((a, b) => a - b)).toEqual([-200_000, 200_000]);
    expect(cash.every((f) => f.severity === 'block')).toBe(true);
    expect((await ky('cht', 'CN01', run.revision)).status).toBeGreaterThanOrEqual(400);
  });

  it('BA-G3-1-04 · ca còn mở: kiểm ra pending, có POS-SHIFT-OPEN chặn, không ký được', async () => {
    const run = await kiem('cht', 'CN02');
    expect(run.check.result).toBe('pending');
    expect(run.check.findings).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'POS-SHIFT-OPEN', severity: 'block' })]));
    expect((await ky('cht', 'CN02', run.revision)).status).toBeGreaterThanOrEqual(400);
  });

  it('BA-G3-1-08 · U30-01: cửa hàng phải gửi mà ngày D chưa có ca nào ⇒ nguồn ca thiếu, không ký được', async () => {
    const run = await kiem('cht', 'CN06');
    expect(run.check.sources.find((s) => s.key === 'pos.shifts')?.state).toBe('missing');
    expect((await ky('cht', 'CN06', run.revision)).status).toBeGreaterThanOrEqual(400);
  });

  it('BA-G3-1-05 · đủ ca, không chênh: người chỉ có quyền mở lại không ký được; cửa hàng trưởng ký được; cửa hàng trưởng không mở lại được; kế toán trưởng mở lại được', async () => {
    const run = await kiem('cht', 'CN04');
    expect(run.check.result).toBe('match');
    expect(run.check.findings).toEqual([]);
    expect(run.check.sources.find((s) => s.key === 'pos.documents')?.version).toMatch(/^[0-9a-f]{16}$/);
    const khongKy = await ky('ktt', 'CN04', run.revision);
    expect(khongKy.status).toBeGreaterThanOrEqual(400);
    const kyDuoc = await ky('cht', 'CN04', run.revision);
    expect(kyDuoc.status, JSON.stringify(kyDuoc.body).slice(0, 800)).toBeLessThan(300);
    const id = await dutyAt('CN04');
    const khongMo = await as('cht', 'POST', `/api/v1/workspace/duties/${id}/reopen`, { seat: await seatOf('cht', 'CN04'), reason: 'Thử mở lại' });
    expect(khongMo.status).toBeGreaterThanOrEqual(400);
    expect((await as('ktt', 'POST', `/api/v1/workspace/duties/${id}/reopen`, { seat: await seatOf('ktt', 'CN04'), reason: 'Kiểm lại két cuối ngày' })).status).toBeLessThan(300);
  });

  it('BA-G3-1-06 · ghế của chi nhánh khác: cửa hàng trưởng CN01 không kiểm, không ký được nghĩa vụ CN04', async () => {
    expect(await seatOf('cht-cn01', 'CN04')).toBe('');
    const seat = await seatOf('cht-cn01', 'CN01');
    const id = await dutyAt('CN04');
    expect((await as('cht-cn01', 'POST', `/api/v1/workspace/duties/${id}/check`, { seat })).status).toBeGreaterThanOrEqual(400);
    expect((await as('cht-cn01', 'POST', `/api/v1/workspace/duties/${id}/sign`, { seat, revision: 1 })).status).toBeGreaterThanOrEqual(400);
  });

  it('BA-G3-1-07 · QR chờ 30 giờ: mặc định 24 giờ ⇒ POS-QR-OVERDUE chặn; đặt 48 giờ ⇒ POS-QR-WAITING chỉ báo, ký được (U30-03)', async () => {
    const r1 = await kiem('cht', 'CN05');
    expect(r1.check.result).toBe('mismatch');
    expect(r1.check.findings).toEqual([expect.objectContaining({ code: 'POS-QR-OVERDUE', severity: 'block' })]);
    expect((await ky('cht', 'CN05', r1.revision)).status).toBeGreaterThanOrEqual(400);
    expect((await dat('bizcity.pos.qr_wait_hours', 48)).status).toBeLessThan(300);
    const r2 = await kiem('cht', 'CN05');
    expect(r2.check.result).toBe('match');
    expect(r2.check.findings).toEqual([expect.objectContaining({ code: 'POS-QR-WAITING', severity: 'info' })]);
    const pendingSince = Date.parse(String(r2.check.findings[0]!.data.pendingSince));
    expect(Date.parse(String(r2.check.findings[0]!.data.waitingUntil)) - pendingSince).toBe(48 * 3_600_000);
    expect((await ky('cht', 'CN05', r2.revision)).status).toBeLessThan(300);
  });
});
