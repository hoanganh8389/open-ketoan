/**
 * PHASE-044 G19 (NT-NS-013) — nhân viên luân chuyển: ngày HT ghi cửa hàng được hỗ trợ, ghi sổ bảng lương tháng gửi kèm cặp phiếu chuyển chi phí
 * (tại nhà Nợ 13681 / Có 64111, tại cửa hàng nhận Nợ 64111 / Có 33681) theo giờ công; bỏ ghi sổ huỷ theo — trên CSDL test.
 * Dữ liệu giả: CN01 (nhà), CN02 (được hỗ trợ); NV401 bán hàng 20 ngày X + 5 ngày HT ở CN02 (ca 8 giờ) ⇒ 40 / 200 giờ;
 * NV402 quản lý có 1 ngày HT ⇒ không chia (chỉ chia nhóm bán hàng).
 */
// [2026-12-18 03:49 PM khanhtd] PHASE-044 — G19: test tích hợp chia chi phí lương nhân viên luân chuyển trên CSDL test (đóng góp)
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
const PERIOD = '2026-11';

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };
const REMIT = { insurance: 'BHXH-G19', union: 'CDCS-G19', tax: 'CQT-G19' };
const REASONS: [string, Record<string, unknown>][] = [
  ['NS-CHIA-DI', { name: 'Chuyển chi phí lương sang cửa hàng khác', kind: 'journal', debitAccount: '13681', creditAccount: '64111' }],
  ['NS-CHIA-VE', { name: 'Nhận chi phí lương từ cửa hàng khác', kind: 'journal', debitAccount: '64111', creditAccount: '33681' }],
  ['NS-CHIA-BH-DI', { name: 'Chuyển chi phí BH sang cửa hàng khác', kind: 'journal', debitAccount: '13681', creditAccount: '64112' }],
  ['NS-CHIA-BH-VE', { name: 'Nhận chi phí BH từ cửa hàng khác', kind: 'journal', debitAccount: '64112', creditAccount: '33681' }],
];
const HT_DAYS = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'];

describe.skipIf(!HAS)('PHASE-044 G19 — chia chi phí lương nhân viên luân chuyển', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán
  let ktt: TestCtx; // kế toán trưởng
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const ids: Record<string, string> = {};
  let ts: Record<string, any>;
  let run: Record<string, any>;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g19-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const fields = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.field);
  const setting = async (name: string, value: unknown) => ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
  const tsAct = (who: TestCtx, verb: string, extra: Record<string, unknown> = {}) => req(who, 'POST', `${M}/bang-cong/${ts.id}/${verb}`, { version: ts.version, ...extra });
  const act = (who: TestCtx, verb: string, extra: Record<string, unknown> = {}) => req(who, 'POST', `${M}/bang-luong/${run.id}/${verb}`, { version: run.version, ...extra });
  const reload = async () => { run = ok(await req(ctx, 'GET', `${M}/bang-luong/${run.id}`)); return run; };

  async function user(email: string, ...viTri: string[]): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    for (const v of viTri) { const g = await ganViTri(ctx, String(u.body.data.id), v); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }
  async function employee(code: string, costGroup: string, baseSalary: number) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    ids[code] = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [], bankAccount: `0000${code}`, bankName: 'Ngân hàng thử', costGroup,
    })).employee.id as string;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: ids[code], contractNo: `HD-${code}`, kind: 'indefinite', startDate: '2026-01-01', baseSalary })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
  }
  async function balance(account: string) {
    const rows = await db.selectFrom('ledger_lines').select(['debit', 'credit']).where('tenant_id', '=', tenantId).where('account_code', '=', account).execute();
    return rows.reduce((a, r) => a + Math.round(Number(r.debit) * 100) - Math.round(Number(r.credit) * 100), 0) / 100;
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await db.insertInto('branches').values({ tenant_id: tenantId, code: 'CN02', name: 'Cửa hàng thử 2' } as never).execute();
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g19', trx as never); });
    app = await buildApp();
    kt = await user('kt-g19@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-g19@ketoan.local', VI_TRI.keToanTruong);
    for (const code of Object.values(REMIT)) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [name, value] of Object.entries({ remit_insurance: REMIT.insurance, remit_union: REMIT.union, remit_tax: REMIT.tax })) await setting(name, value);
    for (const [code, body] of REASONS) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status, code).toBe(200);
    await employee('NV401', 'selling', 10_000_000);
    await employee('NV402', 'admin', 8_000_000);
    ts = ok(await req(kt, 'POST', `${M}/bang-cong`, { period: PERIOD, branchCode: 'CN01' }));
  });

  it('ngày công: chỉ ngày HT ghi cửa hàng được hỗ trợ; phải khác chi nhánh nhà và là chi nhánh đang dùng', async () => {
    let r = await tsAct(kt, 'ngay', { days: [{ employeeId: ids.NV401, date: '2026-11-02', code: 'X', supportBranch: 'CN02' }] });
    expect([findings(r), fields(r)]).toEqual([['NS_CC_SUPPORT_NOT_HT'], ['days[0].supportBranch']]);
    r = await tsAct(kt, 'ngay', { days: [{ employeeId: ids.NV401, date: '2026-11-02', code: 'HT', supportBranch: 'CN01' }] });
    expect(findings(r)).toEqual(['NS_CC_SUPPORT_SAME']);
    r = await tsAct(kt, 'ngay', { days: [{ employeeId: ids.NV401, date: '2026-11-02', code: 'HT', supportBranch: 'CN99' }] });
    expect(findings(r)).toEqual(['NS_CC_SUPPORT_BRANCH']);
  });

  it('đơn từ: chỉ đơn hỗ trợ ghi cửa hàng được hỗ trợ, khác chi nhánh nhà, là chi nhánh đang dùng', async () => {
    const r = await req(kt, 'POST', `${M}/don-tu`, { employeeId: ids.NV401, kind: 'annual', fromDate: '2026-11-20', toDate: '2026-11-20', supportBranch: 'CN02' });
    expect([findings(r), fields(r)]).toEqual([['NS_DT_SUPPORT_NOT_HT'], ['supportBranch']]);
    const support = (supportBranch: string) => req(kt, 'POST', `${M}/don-tu`, { employeeId: ids.NV401, kind: 'support', fromDate: '2026-11-20', toDate: '2026-11-20', supportBranch });
    expect(findings(await support('CN01'))).toEqual(['NS_DT_SUPPORT_SAME']);
    expect(findings(await support('CN99'))).toEqual(['NS_DT_SUPPORT_BRANCH']);
  });

  it('ghi 5 ngày HT ở CN02 cho NV401, 1 ngày cho NV402; bảng công trả lại cửa hàng được hỗ trợ; chốt công', async () => {
    ts = ok(await tsAct(kt, 'ngay', { days: [
      ...HT_DAYS.map((date) => ({ employeeId: ids.NV401, date, code: 'HT', supportBranch: 'CN02' })),
      { employeeId: ids.NV402, date: '2026-11-02', code: 'HT', supportBranch: 'CN02' },
    ] }));
    const d = ts.employees.find((e: any) => e.employeeCode === 'NV401').days.filter((x: any) => x.code === 'HT');
    expect(d.map((x: any) => x.supportBranch)).toEqual(Array(5).fill('CN02'));
    // nhập lại không có ô cửa hàng được hỗ trợ (như nhập Excel): ngày HT giữ cửa hàng đang có
    ts = ok(await tsAct(kt, 'ngay', { days: [{ employeeId: ids.NV401, date: HT_DAYS[0], code: 'HT', note: 'nhập lại' }] }));
    expect(ts.employees.find((e: any) => e.employeeCode === 'NV401').days.find((x: any) => x.date === HT_DAYS[0]).supportBranch).toBe('CN02');
    ts = ok(await tsAct(ktt, 'chot'));
  });

  it('ghi sổ chặn khi chưa khai lý do chuyển / nhận chi phí và chưa có đối tượng nội bộ CN-CN01, CN-CN02', async () => {
    run = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: PERIOD, branchCode: 'CN01', standardDays: 25, policy: POLICY }));
    run = ok(await act(kt, 'gui-duyet'));
    run = ok(await act(ktt, 'duyet'));
    const r = await act(ktt, 'ghi-so');
    expect(r.statusCode).toBe(400);
    expect(findings(r).sort()).toEqual(['NS_CHIA_BRANCH_PARTNER', 'NS_CHIA_BRANCH_PARTNER', ...Array(4).fill('NS_CHIA_REASON_MISSING')]);
    expect(await balance('33681')).toBe(0);
  });

  it('ghi sổ: NV401 chuyển 40 / 200 giờ chi phí (thu nhập + BH DN đóng) sang CN02 — 13681 = −33681; NV402 nhóm quản lý không chia', async () => {
    await setting('reason_cost_split_out', 'NS-CHIA-DI');
    await setting('reason_cost_split_in', 'NS-CHIA-VE');
    // [2026-12-21 08:17 PM khanhtd] PHASE-044 — G19 / NT-NS-013: phần BH doanh nghiệp đóng chuyển bằng lý do riêng, tài khoản 64112 (kế toán trả lời 21/12) (đóng góp)
    await setting('reason_cost_split_ins_out', 'NS-CHIA-BH-DI');
    await setting('reason_cost_split_ins_in', 'NS-CHIA-BH-VE');
    for (const b of ['CN01', 'CN02']) await db.insertInto('partners').values({ tenant_id: tenantId, code: `CN-${b}`, name: `Chi nhánh ${b}`, kind: 'internal' } as never).execute();
    run = ok(await act(ktt, 'ghi-so'));
    expect(run.status).toBe('posted');
    const l = run.lines.find((x: any) => x.employeeCode === 'NV401').result;
    const ins = l.employerIns.bhxh + l.employerIns.bhyt + l.employerIns.bhtn + l.employerIns.kpcd;
    const cost = l.gross + ins;
    const insAmount = Math.round((ins * 40) / 200);
    const amount = Math.round((cost * 40) / 200);
    expect(run.costSplits).toEqual([{ employeeCode: 'NV401', employeeName: 'Nhân viên NV401', toBranch: 'CN02', hours: 40, totalHours: 200, cost, amount, insAmount }]);
    expect([await balance('13681'), await balance('33681')]).toEqual([amount, -amount]);
    // Nhìn theo cửa hàng nhận: Nợ 64111 phần lương, Nợ 64112 phần BH; tổng 64111 + 64112 toàn đơn vị không đổi
    const at = async (branch: string, account: string) => (await db.selectFrom('ledger_lines').innerJoin('branches', 'branches.id', 'ledger_lines.branch_id').select(['debit', 'credit'])
      .where('ledger_lines.tenant_id', '=', tenantId).where('branches.code', '=', branch).where('account_code', '=', account).execute()).reduce((t, r) => t + Number(r.debit) - Number(r.credit), 0);
    expect([await at('CN02', '64111'), await at('CN02', '64112')]).toEqual([amount - insAmount, insAmount]);
    // NV402 có giờ HT mà không chia: chi tiết bảng lương báo, không chặn
    expect(run.costSplitWarnings).toEqual([expect.stringContaining('NV402 có giờ hỗ trợ cửa hàng khác')]);
  });

  it('bỏ ghi sổ: huỷ cặp phiếu chuyển chi phí (13681, 33681 về 0), chi tiết bảng không còn dòng chia', async () => {
    run = ok(await act(ktt, 'bo-ghi-so', { reason: 'Sửa giờ hỗ trợ' }));
    expect(run.costSplits).toEqual([]);
    expect([await balance('13681'), await balance('33681')]).toEqual([0, 0]);
    await reload();
    expect(run.status).toBe('draft');
  });

  it('ghi sổ lại: cặp phiếu gửi phiên bản 2, số chuyển như lần đầu', async () => {
    run = ok(await act(kt, 'gui-duyet'));
    run = ok(await act(ktt, 'duyet'));
    run = ok(await act(ktt, 'ghi-so'));
    const amount = run.costSplits[0].amount;
    expect([await balance('13681'), await balance('33681')]).toEqual([amount, -amount]);
    const v = await db.selectFrom('mod_nhan_su.payroll_cost_splits' as never).select(['ledger_version', 'status'] as never).where('run_id' as never, '=', run.id as never).orderBy('id' as never).execute();
    expect(v).toEqual([{ ledger_version: 1, status: 'cancelled' }, { ledger_version: 2, status: 'posted' }]);
  });
});
