// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * PHASE-044 G20 (NT-NS-014) — hợp đồng lương net: lưu kiểu lương + lương đóng BH, bảng lương quy đổi net → gross (DN chịu thay BH người lao động
 * và thuế), đợt thưởng của người lương net cũng quy đổi, sổ ghi theo gross — trên CSDL test.
 * Dữ liệu giả: chi nhánh CN01; NV201 lương net 20.000.000, lương đóng BH 10.000.000; NV202 lương gross 18.200.000 (hồi quy).
 */
// [2026-12-18 03:22 PM khanhtd] PHASE-044 — G20: test tích hợp hợp đồng lương net trên CSDL test (đóng góp)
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
const PAYABLE = '33411';

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };
const REMIT = { insurance: 'BHXH-G20', union: 'CDCS-G20', tax: 'CQT-G20' };

describe.skipIf(!HAS)('PHASE-044 G20 — hợp đồng lương net', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán
  let ktt: TestCtx; // kế toán trưởng
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const ids: Record<string, string> = {};
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g20-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const lineOf = (r: Record<string, any>, code: string) => r.lines.find((l: any) => l.employeeCode === code);
  let empNet = '';

  async function user(email: string, role: string): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    if (role !== 'staff') { const g = await ganViTri(ctx, String(u.body.data.id), role); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }
  async function employee(code: string) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    return ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [], bankAccount: `0000${code}`, bankName: 'Ngân hàng thử', costGroup: 'selling',
    })).employee.id as string;
  }
  const contract = (employeeId: string, no: string, extra: Record<string, unknown>) =>
    req(ctx, 'POST', `${M}/hop-dong`, { employeeId, contractNo: no, kind: 'indefinite', startDate: '2026-01-01', ...extra });
  async function balance(account: string, employee?: string) {
    const rows = await db.selectFrom('ledger_lines').select(['debit', 'credit', 'dims']).where('tenant_id', '=', tenantId).where('account_code', '=', account).execute();
    return rows.filter((r) => !employee || (r.dims as Record<string, string> | null)?.employee === employee)
      .reduce((a, r) => a + Math.round(Number(r.debit) * 100) - Math.round(Number(r.credit) * 100), 0) / 100;
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g20', trx as never); });
    app = await buildApp();
    kt = await user('kt-g20@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-g20@ketoan.local', VI_TRI.keToanTruong);
    for (const code of Object.values(REMIT)) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [name, value] of Object.entries({ remit_insurance: REMIT.insurance, remit_union: REMIT.union, remit_tax: REMIT.tax })) {
      ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
    }
    empNet = await employee('NV201');
    ids.NV202 = await employee('NV202');
    const g = ok(await contract(ids.NV202, 'HD-NV202', { baseSalary: 18_200_000 })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${g.id}/duyet`, { version: g.version }));
  });

  it('NS_HD_INS_SALARY: hợp đồng lương net có đóng BH mà thiếu lương đóng BH bị chặn ở ô insSalary', async () => {
    const r = await contract(empNet, 'HD-NV201-X', { baseSalary: 20_000_000, salaryType: 'net' });
    expect(r.statusCode).toBe(400);
    expect(r.json().error?.details?.findings).toEqual([expect.objectContaining({ code: 'NS_HD_INS_SALARY', field: 'insSalary' })]);
  });

  it('NS_HD_NET_ALLOWANCE: hợp đồng lương net không nhận phụ cấp tính đóng BHXH riêng', async () => {
    const r = await contract(empNet, 'HD-NV201-Y', { baseSalary: 20_000_000, salaryType: 'net', insSalary: 10_000_000, insAllowance: 500_000 });
    expect(r.statusCode).toBe(400);
    expect(findings(r)).toEqual(['NS_HD_NET_ALLOWANCE']);
  });

  it('NS_HD_BELOW_MIN_WAGE: hợp đồng net so lương đóng BH với lương tối thiểu vùng', async () => {
    const r = await contract(empNet, 'HD-NV201-Z', { baseSalary: 20_000_000, salaryType: 'net', insSalary: 1_000_000 });
    expect(r.statusCode).toBe(400);
    expect(r.json().error?.details?.findings).toEqual([expect.objectContaining({ code: 'NS_HD_BELOW_MIN_WAGE', field: 'insSalary' })]);
  });

  it('lưu, duyệt hợp đồng net: trả về kiểu lương và lương đóng BH', async () => {
    const c = ok(await contract(empNet, 'HD-NV201', { baseSalary: 20_000_000, salaryType: 'net', insSalary: 10_000_000 })).contract;
    expect([c.salaryType, c.insSalary, c.insAllowance]).toEqual(['net', 10_000_000, 0]);
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
  });

  it('bảng lương 11/2026: NV201 quy đổi gross 21.286.842 (BH 1.050.000, thuế 236.842), thực lĩnh 20.000.000; NV202 gross không đổi; sổ theo gross', async () => {
    let r = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: '2026-11', branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    const n = lineOf(r, 'NV201').result;
    expect([n.gross, n.employeeIns.total, n.pit, n.net, n.netContract]).toEqual([21_286_842, 1_050_000, 236_842, 20_000_000, { target: 20_000_000, grossUp: 1_286_842 }]);
    expect(n.employerIns.bhxh).toBe(1_750_000);
    const g = lineOf(r, 'NV202').result;
    expect([g.gross, g.netContract]).toEqual([18_200_000, undefined]);
    r = ok(await req(kt, 'POST', `${M}/bang-luong/${r.id}/gui-duyet`, { version: r.version }));
    r = ok(await req(ktt, 'POST', `${M}/bang-luong/${r.id}/duyet`, { version: r.version }));
    r = ok(await req(ktt, 'POST', `${M}/bang-luong/${r.id}/ghi-so`, { version: r.version }));
    expect(r.status).toBe('posted');
    expect(await balance(PAYABLE, 'NV201')).toBe(-20_000_000);
    expect(await balance('3335')).toBe(-(236_842 + g.pit));
  });

  it('đợt thưởng 11/2026 của người lương net: thưởng 2.000.000 là số net, thuế tháng do DN chịu → thực nhận đúng 2.000.000', async () => {
    let b = ok(await req(kt, 'POST', `${M}/thuong`, { period: '2026-11', branchCode: 'CN01', bonusKind: 'other', title: 'Thưởng doanh số', basis: 'Quyết định khen thưởng số 1/QĐ' }));
    b = ok(await req(kt, 'POST', `${M}/thuong/${b.id}/tinh`, { version: b.version, title: b.title, basis: b.basis, lines: [{ employeeId: empNet, amount: 2_000_000 }] }));
    const l = b.lines[0].result;
    expect(l.net).toBe(2_000_000);
    expect(l.pit).toBeGreaterThan(0);
    expect(l.gross).toBe(2_000_000 + l.pit);
    expect(l.netContract.target).toBe(2_000_000);
  });

  // [2026-12-21 08:17 PM khanhtd] PHASE-044 — G20 / NT-NS-014: trợ cấp thôi việc, tiền phép của hợp đồng net tính trên lương đóng BH (kế toán trả lời 21/12) (đóng góp)
  it('nghỉ việc của người lương net: trợ cấp thôi việc và tiền phép tính trên lương đóng BH 10.000.000, không phải lương net 20.000.000', async () => {
    let t = ok(await req(kt, 'POST', `${M}/nghi-viec`, { employeeId: empNet, reason: 'mutual', requestDate: '2027-01-04', lastDay: '2027-01-31', basis: 'Biên bản thoả thuận chấm dứt HĐLĐ (thử)' }));
    t = ok(await req(ktt, 'POST', `${M}/nghi-viec/${t.id}/duyet`, { version: t.version }));
    t = ok(await req(kt, 'POST', `${M}/nghi-viec/${t.id}/quyet-toan`, { insuredMonths: 0, leaveDays: 2 }));
    const x = t.run.lines[0].result.termination;
    // 13 tháng → 1,5 năm × 1/2 × 10.000.000; phép 2 ngày × 10.000.000 / 26
    expect([x.severance.avgSalary, x.severance.years, x.severance.legal, x.leaveAmount]).toEqual([10_000_000, 1.5, 7_500_000, 769_231]);
  });
});
