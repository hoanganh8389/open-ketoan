/**
 * PHASE-044 B1 — module nhan-su: hồ sơ nhân viên (mã theo DM04), người phụ thuộc, hợp đồng lao động.
 * Dữ liệu giả: chi nhánh CN01 (vùng I), nhân viên NV001 / NV002 thêm vào DM04 bằng route Core như màn làm. Tham số pháp lý đọc từ
 * thư viện vn.tham-so-phap-ly của repo (lương tối thiểu vùng I từ 2026-01-01, thử việc cao đẳng 60 ngày, xác định thời hạn 36 tháng).
 */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): test tích hợp module nhan-su trên CSDL test (đóng góp)
// [2026-12-26 04:33 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { sql } from 'kysely';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, type TestCtx, VI_TRI } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/nhan-su/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.dimensions', 'bizcity_read.partners'];
const M = '/api/v1/m/nhan-su';

type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: { code: string; field: string }[] } } } };

describe.skipIf(!HAS)('PHASE-044 B1 — nhân sự: hồ sơ, hợp đồng lao động', () => {
  let ctx: TestCtx;
  let kt: TestCtx;
  let app: FastifyInstance;
  let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-b1-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 600)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const codes = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const nv = (over: Record<string, unknown> = {}) => ({
    code: 'NV001', fullName: 'Nhân viên Một', branchCode: 'CN01', hireDate: '2026-02-01', wageRegion: 1, status: 'probation',
    idNumber: '001200000001', personalTaxCode: '001200000001', dependents: [{ fullName: 'Con Một', relation: 'Con', fromMonth: '2026-03' }], ...over,
  });
  const dm04 = async (code: string, name: string) => expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name })).statusCode).toBeLessThan(300);
  let e1 = '';

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-b1', trx as never); });
    app = await buildApp();
    // Kế toán lương: có quyền lập hợp đồng, KHÔNG có quyền duyệt (duyệt = chủ đơn vị, kế toán trưởng).
    const u = await call(ctx, 'POST', '/api/v1/users', { email: 'kt-ns@ketoan.local', fullName: 'Kế toán NS', role: 'staff', password: 'Pass@12345' });
    expect(u.status).toBe(201);
    expect((await ganViTri(ctx, String(u.body.data.id), VI_TRI.keToanLuong)).status).toBeLessThan(300);
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'kt-ns@ketoan.local', password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    kt = { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  });

  it('NS_NV_DM04_MISSING: mã chưa có ở Danh mục nhân viên DM04 thì không lưu hồ sơ', async () => {
    const r = await req(ctx, 'POST', `${M}/nhan-vien`, nv());
    expect(r.statusCode).toBe(400);
    expect(codes(r)).toEqual(['NS_NV_DM04_MISSING']);
  });

  it('thêm hồ sơ sau khi có mã ở DM04; danh sách không lộ CCCD / MST', async () => {
    await dm04('NV001', 'Nhân viên Một');
    const d = ok(await req(ctx, 'POST', `${M}/nhan-vien`, nv()));
    e1 = d.employee.id;
    expect(d.employee.dependents).toHaveLength(1);
    expect(d.warnings).toEqual([]);
    const list = ok(await req(ctx, 'GET', `${M}/nhan-vien`));
    expect(list.items.map((x: any) => [x.code, x.idNumber, x.personalTaxCode])).toEqual([['NV001', null, null]]);
    const one = ok(await req(ctx, 'GET', `${M}/nhan-vien/${e1}`));
    expect(one.idNumber).toBe('001200000001');
  });

  it('NS_NV_CODE_TAKEN / NS_NV_ID_TAKEN: trùng mã, trùng CCCD → CONFLICT', async () => {
    const r1 = await req(ctx, 'POST', `${M}/nhan-vien`, nv());
    expect(r1.statusCode).toBe(409);
    expect(codes(r1)).toEqual(['NS_NV_CODE_TAKEN']);
    await dm04('NV002', 'Nhân viên Hai');
    const r2 = await req(ctx, 'POST', `${M}/nhan-vien`, nv({ code: 'NV002', fullName: 'Nhân viên Hai', personalTaxCode: '0101010101', dependents: [] }));
    expect(r2.statusCode).toBe(409);
    expect(codes(r2)).toEqual(['NS_NV_ID_TAKEN']);
  });

  it('VERSION: sửa với phiên bản cũ → CONFLICT; không đổi được mã', async () => {
    const cur = ok(await req(ctx, 'GET', `${M}/nhan-vien/${e1}`));
    ok(await req(ctx, 'POST', `${M}/nhan-vien`, nv({ id: e1, version: cur.version, note: 'sửa lần 1' })));
    const stale = await req(ctx, 'POST', `${M}/nhan-vien`, nv({ id: e1, version: cur.version, note: 'sửa lần 2' }));
    expect(stale.statusCode).toBe(409);
    const recode = await req(ctx, 'POST', `${M}/nhan-vien`, nv({ id: e1, version: cur.version + 1, code: 'NV009' }));
    expect(codes(recode)).toEqual(['NS_NV_CODE_IMMUTABLE']);
  });

  it('NS_HD_BELOW_MIN_WAGE: lương dưới lương tối thiểu vùng I theo thư viện', async () => {
    const r = await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e1, contractNo: 'HD-TV-01', kind: 'probation', probationLevel: 'cao_dang', startDate: '2026-02-01', endDate: '2026-03-31', baseSalary: 3_000_000 });
    expect(r.statusCode, r.body.slice(0, 400)).toBe(400);
    expect(codes(r)).toEqual(['NS_HD_BELOW_MIN_WAGE']);
  });

  // [2026-12-24 04:10 PM khanhtd] PHASE-044 — F1 (R35): hợp đồng thử việc riêng không đóng BH (đóng góp)
  it('NS_HD_PROBATION_INSURED: hợp đồng thử việc riêng tích đóng BH → chặn; bỏ trống ô thì mặc định không đóng', async () => {
    const r = await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e1, contractNo: 'HD-TV-BH', kind: 'probation', probationLevel: 'cao_dang', startDate: '2026-02-01', endDate: '2026-03-31', baseSalary: 8_000_000, insured: true });
    expect(r.statusCode, r.body.slice(0, 400)).toBe(400);
    expect(codes(r)).toEqual(['NS_HD_PROBATION_INSURED']);
  });

  it('NS_HD_PROBATION_TOO_LONG: thử việc cao đẳng quá 60 ngày', async () => {
    const r = await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e1, contractNo: 'HD-TV-01', kind: 'probation', probationLevel: 'cao_dang', startDate: '2026-02-01', endDate: '2026-04-30', baseSalary: 8_000_000 });
    expect(r.statusCode).toBe(400);
    expect(codes(r)).toEqual(['NS_HD_PROBATION_TOO_LONG']);
  });

  it('lập → duyệt (kế toán không duyệt được: FORBIDDEN) → đã duyệt thì không sửa', async () => {
    const tv = ok(await req(kt, 'POST', `${M}/hop-dong`, { employeeId: e1, contractNo: 'HD-TV-01', kind: 'probation', probationLevel: 'cao_dang', startDate: '2026-02-01', endDate: '2026-03-31', baseSalary: 8_000_000 })).contract;
    expect(tv.status).toBe('draft');
    expect(tv.checks.params).toHaveProperty('LUONG_TOI_THIEU_VUNG_I');
    expect((await req(kt, 'POST', `${M}/hop-dong/${tv.id}/duyet`, { version: tv.version })).statusCode).toBe(403);
    const run = ok(await req(ctx, 'POST', `${M}/hop-dong/${tv.id}/duyet`, { version: tv.version }));
    expect(run.status).toBe('running');
    const edit = await req(ctx, 'POST', `${M}/hop-dong`, { id: tv.id, version: run.version, employeeId: e1, contractNo: 'HD-TV-01', kind: 'probation', probationLevel: 'cao_dang', startDate: '2026-02-01', endDate: '2026-03-15', baseSalary: 9_000_000 });
    expect(edit.statusCode).toBe(409);
  });

  it('NS_HD_OVERLAP: hợp đồng mới trùng thời gian hợp đồng đang hiệu lực', async () => {
    const r = await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e1, contractNo: 'HD-01', kind: 'fixed_term', startDate: '2026-03-15', endDate: '2027-03-14', baseSalary: 9_000_000 });
    expect(codes(r)).toEqual(['NS_HD_OVERLAP']);
  });

  it('NS_HD_FIXED_THIRD: hai hợp đồng xác định thời hạn đã ký → hợp đồng thứ ba phải không xác định thời hạn', async () => {
    for (const [no, s, e] of [['HD-01', '2026-04-01', '2026-12-31'], ['HD-02', '2027-01-01', '2027-12-31']] as const) {
      const d = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e1, contractNo: no, kind: 'fixed_term', startDate: s, endDate: e, baseSalary: 9_000_000 })).contract;
      ok(await req(ctx, 'POST', `${M}/hop-dong/${d.id}/duyet`, { version: d.version }));
    }
    const third = await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e1, contractNo: 'HD-03', kind: 'fixed_term', startDate: '2028-01-01', endDate: '2028-12-31', baseSalary: 9_000_000 });
    expect(codes(third)).toEqual(['NS_HD_FIXED_THIRD']);
    ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e1, contractNo: 'HD-03', kind: 'indefinite', startDate: '2028-01-01', baseSalary: 9_000_000 }));
  });

  it('NS_HD_ENDED_ON_REQUIRED: chấm dứt hợp đồng đang hiệu lực cần ngày; có ngày thì chấm dứt', async () => {
    const list = ok(await req(ctx, 'GET', `${M}/hop-dong?employeeId=${e1}&status=running`));
    const hd2 = list.items.find((x: any) => x.contractNo === 'HD-02');
    const r = await req(ctx, 'POST', `${M}/hop-dong/${hd2.id}/huy`, { version: hd2.version, reason: 'Nghỉ việc' });
    expect(codes(r)).toEqual(['NS_HD_ENDED_ON_REQUIRED']);
    const done = ok(await req(ctx, 'POST', `${M}/hop-dong/${hd2.id}/huy`, { version: hd2.version, reason: 'Nghỉ việc', endedOn: '2027-06-30' }));
    expect([done.status, done.endedOn]).toEqual(['terminated', '2027-06-30']);
  });

  it('ngừng dùng hồ sơ thay cho xoá; hồ sơ ngừng dùng không lập hợp đồng mới', async () => {
    const cur = ok(await req(ctx, 'GET', `${M}/nhan-vien/${e1}`));
    ok(await req(ctx, 'POST', `${M}/nhan-vien/${e1}/ngung`, { version: cur.version, active: false }));
    const r = await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e1, contractNo: 'HD-04', kind: 'indefinite', startDate: '2029-01-01', baseSalary: 9_000_000 });
    expect(codes(r)).toEqual(['NS_HD_EMPLOYEE_INACTIVE']);
  });
});
