// [2026-12-24 08:05 PM Johnny Chu - Chu Hoàng Anh] BL-30-CHT — cửa hàng trưởng đóng ngày cửa hàng mình, không mở lại (STORE-DAY §7 dòng 10, 14; chủ chốt 24/12)
/**
 * Chủ dự án chốt 24/12: không thêm vai trò hệ thống; đơn vị tạo vai trò "Cửa hàng trưởng" ở HT12 (vai trò đơn vị, nền `staff`, Cho
 * `pos:close-day` + `documents:read`) và gán TẠI chi nhánh, bật giới hạn theo chi nhánh (`bizcity.authz.branch_scope`). Test chạy API +
 * PostgreSQL thật: người được gán tại CN01 xem / đóng được ngày CN01; không xem, không đóng được CN02 (kể cả khai header chi nhánh đang làm
 * là CN01 mà thân lệnh là CN02); không mở lại; không chuyển sổ. Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { registerStoreDayScope } from '@ketoan/kernel';
import { db } from '../src/db/client.js';
import { posStoreDayScope } from '../src/phan-he/ke-toan/dong-ngay/pham-vi.js';
import { registerStoreDaySource } from '../src/phan-he/ke-toan/dong-ngay/nguon.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { bill, chuanBi, expected, k, SD, tenantIdOf } from './bl-30-khung.js';

const NGAY_CHT = '2026-10-12';
const MK = 'CuaHang@12345';
let C: TestCtx; let tenant = '';
let tok = '';
const bid: Record<string, string> = {};

const as = (cn: string, method: 'GET' | 'POST', url: string, payload?: unknown) =>
  call(C, method, url, payload, { authorization: `Bearer ${tok}`, 'x-chi-nhanh': cn });
const ngay = async (cn: string) => (await call(C, 'GET', `${SD}?branchCode=${cn}&date=${NGAY_CHT}`)).body.data as { state: string; rev: number };
const ok = <R>(r: { status: number; body: { data: R } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300); return r.body.data; };

beforeAll(async () => {
  registerStoreDayScope(posStoreDayScope);
  C = await setupTenant(); tenant = await tenantIdOf(C); await chuanBi(C, tenant);
  for (const b of ok(await call<{ data: { id: string; code: string }[] }>(C, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  // Mỗi cửa hàng một quầy × ca × hình thức, đã gửi đủ ⇒ đóng được về nguồn
  for (const cn of ['CN01', 'CN02']) expected.set(k(tenant, cn, NGAY_CHT), [{ counter: 'Q01', shift: 'CA1', method: 'TM' }]);
  ok(await call(C, 'POST', '/api/v1/documents', bill(701, { branch: 'CN01', date: NGAY_CHT })));
  ok(await call(C, 'POST', '/api/v1/documents', bill(702, { branch: 'CN02', date: NGAY_CHT })));

  // Vai trò đơn vị "Cửa hàng trưởng" (HT12): nền staff, Cho đóng ngày + đọc chứng từ; KHÔNG Cho mở lại, KHÔNG Cho ghi sổ
  const role = ok(await call<{ data: { id: string } }>(C, 'POST', '/api/v1/roles', { code: 'cua-hang-truong', label: 'Cửa hàng trưởng', kind: 'job', baseRole: 'staff', reason: 'STORE-DAY §7 dòng 14' })).id;
  for (const permission of ['pos:close-day', 'documents:read']) {
    expect((await call(C, 'POST', `/api/v1/roles/${role}/rules`, { permission, effect: 'allow', reason: 'Cửa hàng trưởng đóng ngày' })).status).toBe(201);
  }
  const email = 'cht-cn01@cua-hang.local';
  const u = ok(await call<{ data: { id: string } }>(C, 'POST', '/api/v1/users', { email, fullName: 'Cửa hàng trưởng CN01', role: 'staff', password: MK }));
  expect((await call(C, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role, scopeType: 'branch', scopeId: bid.CN01, reason: 'Cửa hàng trưởng CN01 (thử)' })).status).toBe(201);
  ok(await call(C, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn theo chi nhánh (thử)' }));
  tok = (await C.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: C.tenantCode, email, password: MK } })).json().data.token;
  expect(tok).toBeTruthy();
});
afterAll(async () => {
  for (const cn of ['CN01', 'CN02']) expected.delete(k(tenant, cn, NGAY_CHT));
  registerStoreDayScope(undefined);
  registerStoreDaySource(undefined);
  await C?.app.close();
});

describe('BL-30 cửa hàng trưởng — vai trò đơn vị gán tại chi nhánh (STORE-DAY §7 dòng 14)', () => {
  it('xem được ngày của cửa hàng mình; xem cửa hàng khác bị từ chối BRANCH_OUT_OF_SCOPE', async () => {
    const minh = await as('CN01', 'GET', `${SD}?branchCode=CN01&date=${NGAY_CHT}`);
    expect(minh.status, JSON.stringify(minh.body).slice(0, 400)).toBe(200);
    expect(minh.body.data).toMatchObject({ branch: 'CN01', state: 'chua-dong', canClose: true });
    const khac = await as('CN01', 'GET', `${SD}?branchCode=CN02&date=${NGAY_CHT}`);
    expect(khac.status).toBe(403);
    expect(JSON.stringify(khac.body)).toContain('BRANCH_OUT_OF_SCOPE');
  });

  it('không đóng được ngày cửa hàng khác — kể cả khai header chi nhánh đang làm là cửa hàng mình', async () => {
    for (const header of ['CN01', 'CN02']) {
      const r = await as(header, 'POST', `${SD}/close`, { branchCode: 'CN02', date: NGAY_CHT, expectedRev: 0 });
      expect(r.status, `header ${header}`).toBe(403);
    }
    expect(await ngay('CN02')).toMatchObject({ state: 'chua-dong', rev: 0 });
  });

  it('đóng được ngày cửa hàng mình', async () => {
    const r = await as('CN01', 'POST', `${SD}/close`, { branchCode: 'CN01', date: NGAY_CHT, expectedRev: 0 });
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
    expect(await ngay('CN01')).toMatchObject({ state: 'da-dong', rev: 1 });
  });

  it('không mở lại được (quyền mở lại giữ cho kế toán trưởng), ngày không đổi', async () => {
    const r = await as('CN01', 'POST', `${SD}/reopen`, { branchCode: 'CN01', date: NGAY_CHT, expectedRev: 1, reason: 'Thử mở lại' });
    expect(r.status).toBe(403);
    expect(await ngay('CN01')).toMatchObject({ state: 'da-dong', rev: 1 });
  });

  it('không chuyển sổ (ghi sổ là việc của kế toán, Q-G3): bị từ chối, không có lần chuyển', async () => {
    const r = await as('CN01', 'POST', `${SD}/transfer`, { branchCode: 'CN01', date: NGAY_CHT });
    expect(r.status).toBe(403);
    const n = await sql<{ n: string }>`SELECT count(*) AS n FROM store_day_transfers WHERE tenant_id = ${tenant}`.execute(db);
    expect(Number(n.rows[0]!.n)).toBe(0);
  });

  it('đối chứng: chủ đơn vị đóng được ngày CN02', async () => {
    const r = await call(C, 'POST', `${SD}/close`, { branchCode: 'CN02', date: NGAY_CHT, expectedRev: 0 });
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
    expect(await ngay('CN02')).toMatchObject({ state: 'da-dong', rev: 1 });
  });
});
