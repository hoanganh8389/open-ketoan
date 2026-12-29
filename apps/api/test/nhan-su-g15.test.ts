/**
 * PHASE-044 G15 — báo cáo nhân sự – lương (NSU18) trên CSDL test, dữ liệu giả: bảng trích bảo hiểm lấy bảng lương tháng đã ghi sổ
 * (bảng nháp không vào), che số nhóm lương bảo mật với người không có quyền (tổng vẫn đủ), tổng khớp tổng của bảng lương lúc tính;
 * danh sách người phụ thuộc: đang giảm trừ / sắp hết hạn / đã hết / chưa tới tháng, chưa có MST, MST trùng. Kỳ 2027-01.
 */
// [2026-12-17 09:30 AM khanhtd] PHASE-044 — G15: test tích hợp bảng trích bảo hiểm, danh sách người phụ thuộc (đóng góp)
// [2026-12-18 11:00 PM khanhtd] PHASE-044 — G15 / NT-NS-016: test tích hợp quỹ lương, biến động lương (đóng góp)
// [2026-12-26 04:03 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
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
const PERIOD = '2027-01';

type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown> } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };

describe.skipIf(!HAS)('PHASE-044 G15 — báo cáo nhân sự – lương', () => {
  let ctx: TestCtx; // chủ đơn vị (có quyền xem lương bảo mật)
  let kt: TestCtx; // kế toán (không có quyền xem lương bảo mật)
  let ktt: TestCtx;
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  let run: Record<string, any>;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g15-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };

  const uid: Record<string, string> = {};
  async function user(email: string, ...viTri: string[]): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    uid[email] = String(u.body.data.id);
    for (const v of viTri) { const g = await ganViTri(ctx, String(u.body.data.id), v); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function employee(code: string, branchCode: string, baseSalary: number, extra: Record<string, unknown> = {}) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode, hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [],
      bankAccount: `0000${code}`, bankName: 'Ngân hàng thử', ...extra,
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate: '2026-01-01', baseSalary })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    return e;
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g15', trx as never); });
    app = await buildApp();
    kt = await user('kt-g15@ketoan.local', VI_TRI.keToanLuong);
    { // vị trí kế toán lương mặc định được xem lương bảo mật ⇒ cấm riêng quyền đó để thử che số
      const cam = (await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/roles', { code: 'g15_cam_bao_mat', label: 'Cấm xem lương bảo mật', kind: 'restriction', reason: 'Vai trò thử G15' })).body.data.id;
      expect((await call(ctx, 'POST', `/api/v1/roles/${cam}/rules`, { permission: 'nhan-su:confidential-salary-read', effect: 'deny', reason: 'Luật thử G15' })).status).toBeLessThan(300);
      expect((await call(ctx, 'POST', `/api/v1/users/${uid['kt-g15@ketoan.local']}/roles`, { tenantRoleId: cam, reason: 'Gán thử' })).status).toBeLessThan(300);
    }
    ktt = await user('ktt-g15@ketoan.local', VI_TRI.keToanTruong);
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng thử CN02' })).status).toBeLessThan(300);
    for (const code of ['BHXH-G15', 'CDCS-G15', 'CQT-G15']) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    expect((await call(ctx, 'PUT', '/api/v1/posting/reasons/NS-DOAN-PHI', { name: 'Trừ đoàn phí vào lương', kind: 'journal', debitAccount: '33411', creditAccount: '3382' })).status).toBe(200);
    for (const [name, value] of Object.entries({ remit_insurance: 'BHXH-G15', remit_union: 'CDCS-G15', remit_tax: 'CQT-G15', reason_union_fee: 'NS-DOAN-PHI' })) {
      ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
    }
    await employee('NV601', 'CN01', 10_000_000, {
      dependents: [
        { fullName: 'Con thứ nhất', relation: 'Con', taxCode: '8000006011', fromMonth: '2026-01' },
        { fullName: 'Con thứ hai', relation: 'Con', fromMonth: '2026-06', toMonth: '2027-02' },
        { fullName: 'Mẹ', relation: 'Mẹ', taxCode: '8000006012', fromMonth: '2026-01', toMonth: '2026-12' },
      ],
    });
    await employee('NV602', 'CN01', 20_000_000, { confidential: true });
    await employee('NV603', 'CN02', 8_000_000, { dependents: [{ fullName: 'Con thứ nhất', relation: 'Con', taxCode: '8000006011', fromMonth: '2027-01' }] });
    let s = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: PERIOD, branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    s = ok(await req(kt, 'POST', `${M}/bang-luong/${s.id}/gui-duyet`, { version: s.version }));
    s = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/duyet`, { version: s.version }));
    run = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/ghi-so`, { version: s.version }));
    ok(await req(kt, 'POST', `${M}/bang-luong`, { period: PERIOD, branchCode: 'CN02', standardDays: 26, policy: POLICY })); // nháp: không vào báo cáo
  });

  it('bảng trích bảo hiểm: chỉ bảng đã ghi sổ; số NLĐ tính tay; tổng khớp tổng của bảng lương', async () => {
    const r = ok(await req(ctx, 'GET', `${M}/bao-cao/trich-bh?period=${PERIOD}`));
    expect(r.lines.map((l: any) => [l.branchCode, l.employeeCode, l.masked])).toEqual([['CN01', 'NV601', false], ['CN01', 'NV602', false]]);
    const a = r.lines[0];
    // Lương đóng 10.000.000 (dưới trần): NLĐ BHXH 8%, BHYT 1,5%, BHTN 1%.
    expect([a.insSalary, a.employee.bhxh, a.employee.bhyt, a.employee.bhtn, a.contributes]).toEqual([10_000_000, 800_000, 150_000, 100_000, true]);
    expect(a.employer.total).toBe(a.employer.bhxh + a.employer.bhyt + a.employer.bhtn + a.employer.kpcd);
    expect([r.totals.people, r.totals.employee.total, r.totals.employer.total, r.totals.unionFee])
      .toEqual([2, run.totals.employeeIns, run.totals.employerIns, run.totals.unionFee]);
  });

  it('nhóm lương bảo mật: kế toán thấy tên, không thấy số; tổng vẫn gồm người đó', async () => {
    const all = ok(await req(ctx, 'GET', `${M}/bao-cao/trich-bh?period=${PERIOD}`));
    const r = ok(await req(kt, 'GET', `${M}/bao-cao/trich-bh?period=${PERIOD}`));
    const hidden = r.lines.find((l: any) => l.employeeCode === 'NV602');
    expect([hidden.masked, hidden.employee, hidden.insSalary, hidden.socialInsuranceNo]).toEqual([true, undefined, undefined, null]);
    expect(r.totals).toEqual(all.totals);
  });

  it('bảng trích bảo hiểm: kỳ sai dạng → 400; lọc chi nhánh không có bảng → rỗng', async () => {
    expect((await req(kt, 'GET', `${M}/bao-cao/trich-bh?period=2027-13`)).statusCode).toBe(400);
    const r = ok(await req(kt, 'GET', `${M}/bao-cao/trich-bh?period=${PERIOD}&branchCodes=CN02`));
    expect([r.lines.length, r.totals.people]).toEqual([0, 0]);
  });

  it('người phụ thuộc tại 2027-01: trạng thái, chưa có MST, MST trùng giữa NV601 và NV603', async () => {
    const r = ok(await req(kt, 'GET', `${M}/bao-cao/nguoi-phu-thuoc?month=${PERIOD}&within=3`));
    const view = r.rows.map((x: any) => [x.employeeCode, x.name, x.state, x.missingTaxCode, x.duplicateTaxCode]);
    expect(view).toEqual([
      ['NV601', 'Con thứ nhất', 'active', false, true],
      ['NV601', 'Mẹ', 'ended', false, false],
      ['NV601', 'Con thứ hai', 'expiring', true, false],
      ['NV603', 'Con thứ nhất', 'active', false, true],
    ]);
    expect(r.rows.some((x: any) => 'idNumber' in x)).toBe(false);
    const later = ok(await req(kt, 'GET', `${M}/bao-cao/nguoi-phu-thuoc?month=2027-03&within=0`));
    expect(later.totals).toMatchObject({ active: 2, expiring: 0, ended: 2, missingTaxCode: 0, duplicateTaxCode: 2 });
  });

  describe('quỹ lương, biến động lương (NT-NS-016)', () => {
    beforeAll(async () => {
      // Tháng trước 2026-12: CN01 (NV601, NV602) và CN02 (NV603) đều ghi sổ; 2027-01 CN02 chỉ có bảng nháp.
      for (const branchCode of ['CN01', 'CN02']) {
        let s = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: '2026-12', branchCode, standardDays: 26, policy: POLICY }));
        s = ok(await req(kt, 'POST', `${M}/bang-luong/${s.id}/gui-duyet`, { version: s.version }));
        s = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/duyet`, { version: s.version }));
        ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/ghi-so`, { version: s.version }));
      }
    });

    it('quỹ lương: chỉ bảng đã ghi sổ; cố định = lương cơ bản + phụ cấp BH; cố định + biến động = thu nhập; tổng chi phí khớp thẻ Chi phí nhân sự', async () => {
      const r = ok(await req(kt, 'GET', `${M}/bao-cao/quy-luong?period=${PERIOD}`));
      expect(r.rows.map((x: any) => [x.branchCode, x.orgUnit, x.employees])).toEqual([['CN01', null, 2]]);
      const full = ok(await req(ctx, 'GET', `${M}/bang-luong/${run.id}`)); // chủ đơn vị xem được dòng lương bảo mật
      const fixed = full.lines.reduce((t: number, l: any) => t + l.result.earnings
        .filter((e: any) => e.code === 'LUONG_CB' || e.code === 'PHU_CAP_BH').reduce((u: number, e: any) => u + e.amount, 0), 0);
      const gross = full.lines.reduce((t: number, l: any) => t + l.result.gross, 0);
      expect(r.totals).toMatchObject({ employees: 2, fixed, gross, variable: gross - fixed });
      expect(r.totals.cost).toBe(r.totals.gross + r.totals.employerIns);
      const cost = ok(await req(kt, 'GET', `${M}/bao-cao/chi-phi-nhan-su?period=${PERIOD}`));
      expect(r.totals.cost).toBe(cost.totals.staffCost); // kế toán không xem được lương bảo mật nhưng tổng vẫn gồm NV602
    });

    it('biến động lương: cùng lương → không đánh dấu; CN02 không ghi sổ tháng này → không còn thu nhập; bảo mật che số với kế toán', async () => {
      const r = ok(await req(kt, 'GET', `${M}/bao-cao/bien-dong-luong?period=${PERIOD}`));
      expect([r.previousPeriod, r.threshold]).toEqual(['2026-12', 10]);
      expect(r.rows.map((x: any) => [x.employeeCode, x.masked, x.state])).toEqual([['NV601', false, 'ok'], ['NV602', true, undefined], ['NV603', false, 'gone']]);
      expect(r.rows[1].current).toBeUndefined();
      expect(r.totals).toMatchObject({ people: 3, flag: 0, gone: 1, masked: 1 });
      const own = ok(await req(ctx, 'GET', `${M}/bao-cao/bien-dong-luong?period=${PERIOD}&threshold=5`));
      expect(own.rows.find((x: any) => x.employeeCode === 'NV602')).toMatchObject({ masked: false, diff: 0, pct: 0, state: 'ok' });
    });

    it('biến động lương: tháng đầu có bảng → mới có thu nhập; ngưỡng ngoài 1–100 → 400; lọc chi nhánh', async () => {
      const first = ok(await req(ctx, 'GET', `${M}/bao-cao/bien-dong-luong?period=2026-12`));
      expect(first.rows.map((x: any) => x.state)).toEqual(['new', 'new', 'new']);
      expect((await req(kt, 'GET', `${M}/bao-cao/bien-dong-luong?period=${PERIOD}&threshold=0`)).statusCode).toBe(400);
      const cn02 = ok(await req(kt, 'GET', `${M}/bao-cao/bien-dong-luong?period=${PERIOD}&branchCodes=CN02`));
      expect(cn02.rows.map((x: any) => [x.employeeCode, x.state])).toEqual([['NV603', 'gone']]);
    });
  });
});
