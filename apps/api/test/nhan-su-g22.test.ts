/**
 * PHASE-044 G22 (NT-NS-009) — module nhan-su: trạng thái đăng ký người phụ thuộc với cơ quan thuế (kế toán đăng ký thay nhân viên), danh sách
 * cần đăng ký, nhân viên chưa có MST — trên CSDL test. Dữ liệu giả: CN01, NV901 / NV902 cùng lương 20.000.000, mỗi người một NPT (NV901 chưa
 * đăng ký, NV902 đã đăng ký), NV903 chưa có MST cá nhân.
 */
// [2026-12-18 09:42 AM khanhtd] PHASE-044 — G22 / NT-NS-009: test trạng thái đăng ký NPT (đóng góp)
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
const MONTH = '2027-01';
const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };

type Finding = { code: string; field: string; level: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; details?: { findings?: Finding[] } } } };

describe.skipIf(!HAS)('PHASE-044 G22 — đăng ký MST, người phụ thuộc', () => {
  let ctx: TestCtx;
  let kt: TestCtx;
  let app: FastifyInstance;
  let k = 0;
  const emps: Record<string, Record<string, any>> = {};
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g22-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const blocks = (r: Res) => (r.json().error?.details?.findings ?? []).filter((f) => f.level === 'block').map((f) => [f.code, f.field]);

  /** Người dùng staff + giao vị trí (vai trò nền) toàn đơn vị. */
  async function user(email: string, viTri: string): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    const g = await ganViTri(ctx, String(u.body.data.id), viTri);
    expect(g.status, JSON.stringify(g.body)).toBeLessThan(300);
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  const base = (code: string, extra: Record<string, unknown> = {}) => ({
    code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official',
    bankAccount: `0000${code}`, bankName: 'Ngân hàng thử', dependents: [], ...extra,
  });
  async function employee(code: string, extra: Record<string, unknown> = {}) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(kt, 'POST', `${M}/nhan-vien`, base(code, extra))).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate: '2026-01-01', baseSalary: 20_000_000 })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    emps[code] = ok(await req(kt, 'GET', `${M}/nhan-vien/${e.id}`));
  }
  const save = (code: string, dependents: unknown[]) => req(kt, 'POST', `${M}/nhan-vien`, base(code, {
    id: emps[code]!.id, version: emps[code]!.version, personalTaxCode: emps[code]!.personalTaxCode, dependents,
  }));
  const report = async () => ok(await req(kt, 'GET', `${M}/bao-cao/nguoi-phu-thuoc?month=${MONTH}&within=3`));

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g22', trx as never); });
    app = await buildApp();
    kt = await user('kt-g22@ketoan.local', VI_TRI.keToanLuong);
    await employee('NV901', { personalTaxCode: '8000009011', dependents: [{ fullName: 'Con NV901', relation: 'Con', fromMonth: '2026-01' }] });
    await employee('NV902', { personalTaxCode: '8000009021', dependents: [{ fullName: 'Con NV902', relation: 'Con', taxCode: '8000009022', fromMonth: '2026-01', regStatus: 'registered', regSubmittedOn: '2026-01-05' }] });
    await employee('NV903');
  });

  it('NS_NPT_REG_DATE: đã nộp thiếu ngày nộp, ngày nộp sau hôm nay → chặn; NS_NPT_REG_ID: đã đăng ký không MST lẫn CCCD → chặn', async () => {
    const dep = { fullName: 'Con NV901', relation: 'Con', fromMonth: '2026-01' };
    expect(blocks(await save('NV901', [{ ...dep, regStatus: 'submitted' }]))).toEqual([['NS_NPT_REG_DATE', 'dependents[0].regSubmittedOn']]);
    expect(blocks(await save('NV901', [{ ...dep, regStatus: 'submitted', regSubmittedOn: '2099-01-01' }]))).toEqual([['NS_NPT_REG_DATE', 'dependents[0].regSubmittedOn']]);
    expect(blocks(await save('NV901', [{ ...dep, regStatus: 'registered', regSubmittedOn: '2026-12-01' }]))).toEqual([['NS_NPT_REG_ID', 'dependents[0].taxCode']]);
  });

  it('danh sách cần đăng ký: NPT chưa đăng ký có trong danh sách, đã đăng ký thì không; đổi sang Đã nộp → lưu, vẫn cần đăng ký; nhân viên chưa có MST', async () => {
    let r = await report();
    const byEmp = (code: string) => r.rows.find((x: any) => x.employeeCode === code);
    expect([byEmp('NV901').regStatus, byEmp('NV901').needsRegistration, byEmp('NV902').regStatus, byEmp('NV902').needsRegistration]).toEqual(['none', true, 'registered', false]);
    expect([r.totals.notRegistered, r.totals.submitted]).toEqual([1, 0]);
    expect(r.employeesNoTaxCode.map((e: any) => [e.code, e.hasIdNumber])).toEqual([['NV903', false]]);

    emps.NV901 = ok(await save('NV901', [{ fullName: 'Con NV901', relation: 'Con', fromMonth: '2026-01', regStatus: 'submitted', regSubmittedOn: '2026-12-01' }])).employee;
    expect(emps.NV901!.dependents.map((d: any) => [d.regStatus, d.regSubmittedOn])).toEqual([['submitted', '2026-12-01']]);
    r = await report();
    expect([byEmp('NV901').regStatus, byEmp('NV901').needsRegistration, r.totals.notRegistered, r.totals.submitted]).toEqual(['submitted', true, 0, 1]);
  });

  it('trạng thái đăng ký không đổi giảm trừ: NV901 (đã nộp) và NV902 (đã đăng ký) cùng lương, cùng một NPT → giảm trừ, thuế như nhau', async () => {
    const run = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: MONTH, branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    const res = (code: string) => run.lines.find((l: any) => l.employeeCode === code).result;
    expect(res('NV901').deductions.dependents).toBeGreaterThan(0);
    expect([res('NV901').deductions, res('NV901').pit]).toEqual([res('NV902').deductions, res('NV902').pit]);
  });
});
