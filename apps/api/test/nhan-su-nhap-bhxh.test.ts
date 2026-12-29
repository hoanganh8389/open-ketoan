// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * PHASE-044 — nhập Excel số C12-TS (G11) và trợ cấp C70a-HD (G12) theo tệp mẫu của phần mềm; bảng kê người phụ thuộc mẫu 20-ĐKT-TH (G22).
 * Trên CSDL test, dữ liệu giả: chi nhánh CN01, đơn vị BHXH-T-01, NV701 (có MST, hai người phụ thuộc), NV702 (chưa có MST), kỳ 2027-02.
 * Kiểm: chạy thử không ghi; dòng sai không chặn dòng đúng; trùng trong tệp; cùng luật với form (số âm, trùng quyết định, mã không có);
 * nhập lại C12 cùng kỳ = cập nhật; quyền (người chỉ xem bị chặn); bảng kê chia mục 3.1 / 3.2, có số định danh, nêu ô còn thiếu.
 */
// [2026-12-22 09:20 AM khanhtd] PHASE-044 — G11 / G12 / G22: test nhập Excel C12-TS, trợ cấp C70a-HD, bảng kê 20-ĐKT-TH (đóng góp)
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
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/nhan-su/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.dimensions', 'bizcity_read.partners'];
const M = '/api/v1/m/nhan-su';
const PERIOD = '2027-02';

type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown> } };
type Dong = { row: number; key: string; action: 'create' | 'update' | 'error'; errors: string[] };
type KetQua = { created: number; updated: number; failed: number; rows: Dong[] };

describe.skipIf(!HAS)('PHASE-044 — nhập C12-TS, trợ cấp C70a-HD, bảng kê 20-ĐKT-TH', () => {
  let ctx: TestCtx;
  let kt: TestCtx;
  let xem: TestCtx;
  let app: FastifyInstance;
  let tenantId: string;
  let unitId: string;
  let k = 0;
  const ids: Record<string, string> = {};
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-nhap-bhxh-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const nhap = async (url: string, body: Record<string, unknown>) => ok(await req(kt, 'POST', `${M}${url}`, body)) as KetQua;
  const tomTat = (o: KetQua) => o.rows.map((r) => [r.row, r.action]);

  async function user(email: string, role: string): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    if (role !== 'staff') { const g = await ganViTri(ctx, String(u.body.data.id), role); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function employee(code: string, extra: Record<string, unknown> = {}) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [],
      bankAccount: `0000${code}`, bankName: 'Ngân hàng thử', ...extra,
    })).employee;
    ids[code] = e.id;
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-nhap-bhxh', trx as never); });
    app = await buildApp();
    kt = await user('kt-nhap-bhxh@ketoan.local', VI_TRI.keToanLuong);
    xem = await user('xem-nhap-bhxh@ketoan.local', 'staff');
    await db.insertInto('partners').values({ tenant_id: tenantId, code: 'BHXH-T', name: 'Cơ quan BHXH thử', kind: 'other' } as never).execute();
    unitId = ok(await req(ctx, 'POST', `${M}/don-vi-bhxh`, { code: 'BHXH-T-01', name: 'BHXH tỉnh thử', province: 'Tỉnh T', partnerCode: 'BHXH-T', branchCodes: ['CN01'] })).id;
    await employee('NV701', {
      personalTaxCode: '8000007011',
      dependents: [
        { fullName: 'Con NV701', relation: 'Con', idNumber: '001226000701', birthDate: '2018-05-20', fromMonth: '2026-01' },
        { fullName: 'Mẹ NV701', relation: 'Mẹ', taxCode: '8000007012', fromMonth: '2026-03', toMonth: '2027-12' },
      ],
    });
    await employee('NV702', { dependents: [{ fullName: 'Con NV702', relation: 'Con', fromMonth: '2027-01' }] });
  });

  const c12 = (row: number, over: Record<string, string> = {}) =>
    ({ row, unitCode: 'BHXH-T-01', period: '02/2027', bhxh: '2.600.000', bhyt: '450.000', bhtn: '200.000', ...over });

  it('C12-TS — chạy thử không ghi; mã đơn vị không có, số âm, thiếu số, trùng trong tệp → dòng sai; người chỉ xem → 403', async () => {
    expect((await req(xem, 'POST', `${M}/nhap/c12`, { dryRun: true, rows: [c12(2)] })).statusCode).toBe(403);
    const o = await nhap('/nhap/c12', { dryRun: true, rows: [
      c12(2), c12(3, { unitCode: 'KHONG-CO', period: '01/2027' }), c12(4, { period: '03/2027', bhxh: '-5' }), c12(5, { period: '04/2027', bhyt: '' }), c12(6),
    ] });
    expect(tomTat(o)).toEqual([[2, 'create'], [3, 'error'], [4, 'error'], [5, 'error'], [6, 'error']]);
    expect(o.rows[1]!.errors[0]).toContain('Chưa có đơn vị BHXH mã KHONG-CO');
    expect(o.rows[2]!.errors[0]).toContain('không âm');
    expect(o.rows[3]!.errors).toEqual(['Thiếu số BHYT']);
    expect(o.rows[4]!.errors).toEqual(['Trùng với dòng 2 trong tệp']);
    const v = ok(await req(kt, 'GET', `${M}/c12?unitId=${unitId}&period=${PERIOD}`));
    expect(v.notice).toBeNull(); // chạy thử không ghi
  });

  it('C12-TS — ghi thật: tạo số của kỳ; nhập lại cùng kỳ = cập nhật đè số cũ, đọc lại đúng số đã nhập', async () => {
    let o = await nhap('/nhap/c12', { dryRun: false, rows: [c12(2, { note: 'C12 tháng 02' })] });
    expect([o.created, o.updated, o.failed]).toEqual([1, 0, 0]);
    let v = ok(await req(kt, 'GET', `${M}/c12?unitId=${unitId}&period=${PERIOD}`));
    expect([v.notice.bhxh, v.notice.bhyt, v.notice.bhtn, v.notice.note]).toEqual([2_600_000, 450_000, 200_000, 'C12 tháng 02']);
    o = await nhap('/nhap/c12', { dryRun: false, rows: [c12(2, { bhxh: '2.650.000' })] });
    expect([o.created, o.updated, o.failed]).toEqual([0, 1, 0]);
    v = ok(await req(kt, 'GET', `${M}/c12?unitId=${unitId}&period=${PERIOD}`));
    expect([v.notice.bhxh, v.notice.rowVersion]).toEqual([2_650_000, 2]);
  });

  const tt = (row: number, over: Record<string, string> = {}) =>
    ({ row, employeeCode: 'NV701', kind: 'Ốm đau', decisionNo: 'C70A-01', decisionDate: '05/02/2027', days: '3', amount: '1.200.000', payPeriod: '02/2027', ...over });

  it('trợ cấp C70a-HD — dòng sai không chặn dòng đúng; trùng trong tệp; trùng quyết định đã nhập → NS_BHXH_TT_DUP; người chỉ xem → 403', async () => {
    expect((await req(xem, 'POST', `${M}/nhap/tra-thay`, { dryRun: true, rows: [tt(2)] })).statusCode).toBe(403);
    const o = await nhap('/nhap/tra-thay', { dryRun: false, rows: [
      tt(2), tt(3, { employeeCode: 'NV999' }), tt(4, { kind: 'Nghỉ mát' }), tt(5, { amount: '0' }), tt(6), tt(7, { employeeCode: 'NV702', kind: 'thai san', decisionNo: 'C70A-02', amount: '18000000', days: '' }),
    ] });
    expect(tomTat(o)).toEqual([[2, 'create'], [3, 'error'], [4, 'error'], [5, 'error'], [6, 'error'], [7, 'create']]);
    expect(o.rows[1]!.errors[0]).toContain('Chưa có hồ sơ nhân viên mã NV999');
    expect(o.rows[2]!.errors[0]).toContain('Loại trợ cấp');
    expect(o.rows[4]!.errors).toEqual(['Trùng với dòng 2 trong tệp']);
    const list = ok(await req(kt, 'GET', `${M}/tra-thay?period=${PERIOD}`));
    expect(list.items.map((x: any) => [x.employeeCode, x.kind, x.amount, x.days]).sort()).toEqual([['NV701', 'sickness', 1_200_000, 3], ['NV702', 'maternity', 18_000_000, null]]);
    // Nhập lại cùng quyết định → luật của form chặn trùng
    const again = await nhap('/nhap/tra-thay', { dryRun: true, rows: [tt(2, { amount: '900.000' })] });
    expect(again.rows[0]!.action).toBe('error');
    expect(again.rows[0]!.errors[0]).toContain('C70A-01');
  });

  it('bảng kê 20-ĐKT-TH: người phụ thuộc Chưa đăng ký chia mục 3.1 (chưa MST) / 3.2 (có MST); có số định danh, ngày sinh; nêu ô còn thiếu; quyền lập thuế', async () => {
    expect((await req(xem, 'GET', `${M}/bao-cao/bang-ke-20?month=${PERIOD}`)).statusCode).toBe(403);
    const r = ok(await req(kt, 'GET', `${M}/bao-cao/bang-ke-20?month=${PERIOD}`));
    const rows = (r.rows as any[]).map((x) => [x.part, x.employeeCode, x.name, x.idNumber, x.birthDate, x.taxCode, x.employeeTaxCode, x.fromMonth, x.toMonth, x.missing]);
    expect(rows).toEqual([
      ['3.1', 'NV701', 'Con NV701', '001226000701', '2018-05-20', null, '8000007011', '2026-01', null, []],
      ['3.2', 'NV701', 'Mẹ NV701', null, null, '8000007012', '8000007011', '2026-03', '2027-12', ['Chưa có số định danh', 'Chưa có ngày sinh']], // F12: mục 3.2 ghi đủ
      ['3.1', 'NV702', 'Con NV702', null, null, null, null, '2027-01', null, ['Chưa có số định danh', 'Chưa có ngày sinh', 'Nhân viên chưa có MST']],
    ]);
    // Tháng trước khi bắt đầu giảm trừ → không kê; đã nộp → rời bảng kê
    const truoc = ok(await req(kt, 'GET', `${M}/bao-cao/bang-ke-20?month=2026-02`));
    expect((truoc.rows as any[]).map((x) => x.name)).toEqual(['Con NV701']);
    const e = ok(await req(kt, 'GET', `${M}/nhan-vien/${ids.NV702}`));
    ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      id: e.id, version: e.version, code: 'NV702', fullName: e.fullName, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official',
      bankAccount: e.bankAccount, bankName: e.bankName,
      dependents: [{ fullName: 'Con NV702', relation: 'Con', fromMonth: '2027-01', regStatus: 'submitted', regSubmittedOn: '2026-12-20' }],
    }));
    const sau = ok(await req(kt, 'GET', `${M}/bao-cao/bang-ke-20?month=${PERIOD}`));
    expect((sau.rows as any[]).map((x) => x.name)).toEqual(['Con NV701', 'Mẹ NV701']);
  });
});
