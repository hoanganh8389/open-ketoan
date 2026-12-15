/**
 * PHASE-044 B4–B5 — module nhan-su: duyệt (phân tách nhiệm vụ, 1–2 cấp), ghi sổ / bỏ ghi sổ bảng lương, tạm ứng, chi lương, nộp cơ quan,
 * huỷ phiếu, đối chiếu 334 — trên CSDL test. Dữ liệu giả: chi nhánh CN01, NV201 (đoàn viên) lương 10.000.000, NV202 (nhóm lương bảo mật)
 * lương 6.000.000. Lý do và cơ quan nhận khai trong test (module không viết số tài khoản; số tài khoản ở đây là cấu hình của đơn vị thử).
 */
// [2026-12-11 02:10 PM khanhtd] PHASE-044 — B4–B5 (S044-6, S044-7): test tích hợp duyệt, ghi sổ, chi lương, nộp cơ quan trên CSDL test (đóng góp)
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
import { call, setupTenant, type TestCtx } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/nhan-su/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.dimensions', 'bizcity_read.partners'];
const M = '/api/v1/m/nhan-su';
const PERIOD = '2026-11';
const PAYABLE = '33411';
const CASH = '1111';
const BANK = '11210005';

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: 730_000, recoveryMaxPct: 30 };
const REMIT = { insurance: 'BHXH-THU', union: 'CDCS-THU', tax: 'CQT-THU' };
/** Lý do của đơn vị thử: [mã, khai báo]. */
const REASONS: [string, Record<string, unknown>][] = [
  ['NS-DOAN-PHI', { name: 'Trừ đoàn phí vào lương', kind: 'journal', debitAccount: PAYABLE, creditAccount: '3382' }],
  ['NS-CHI-LUONG', { name: 'Chi lương, tạm ứng lương bằng tiền mặt', kind: 'journal', debitAccount: PAYABLE, creditAccount: CASH }],
  ['NS-CHI-LUONG-CK', { name: 'Chi lương chuyển khoản', kind: 'journal', debitAccount: PAYABLE, creditAccount: BANK }],
  ['NS-NOP-BHXH', { name: 'Nộp BHXH', kind: 'journal', debitAccount: '33831', creditAccount: BANK }],
  ['NS-NOP-BHYT', { name: 'Nộp BHYT', kind: 'journal', debitAccount: '3384', creditAccount: BANK }],
  ['NS-NOP-BHTN', { name: 'Nộp BHTN', kind: 'journal', debitAccount: '3386', creditAccount: BANK }],
  ['NS-NOP-KPCD', { name: 'Nộp KPCĐ', kind: 'journal', debitAccount: '3382', creditAccount: BANK }],
  ['NS-NOP-TNCN', { name: 'Nộp thuế TNCN', kind: 'journal', debitAccount: '3335', creditAccount: BANK }],
];
const SETTINGS: Record<string, unknown> = {
  remit_insurance: REMIT.insurance, remit_union: REMIT.union, remit_tax: REMIT.tax, reason_union_fee: 'NS-DOAN-PHI', reason_salary_payment: 'NS-CHI-LUONG',
  reason_pay_bhxh: 'NS-NOP-BHXH', reason_pay_bhyt: 'NS-NOP-BHYT', reason_pay_bhtn: 'NS-NOP-BHTN', reason_pay_kpcd: 'NS-NOP-KPCD', reason_pay_pit: 'NS-NOP-TNCN',
};

describe.skipIf(!HAS)('PHASE-044 B4–B5 — duyệt, ghi sổ, chi lương', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán lương (tính, gửi)
  let kt2: TestCtx; // kế toán trưởng A
  let kt3: TestCtx; // kế toán trưởng B
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-b45-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const ids: Record<string, string> = {};
  let run: Record<string, any>;
  const lineOf = (r: Record<string, any>, code: string) => r.lines.find((l: any) => l.employeeCode === code);
  const setting = async (name: string, value: unknown) => ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
  const reload = async (who: TestCtx = ctx) => { run = ok(await req(who, 'GET', `${M}/bang-luong/${run.id}`)); return run; };
  const act = async (who: TestCtx, verb: string, extra: Record<string, unknown> = {}) => req(who, 'POST', `${M}/bang-luong/${run.id}/${verb}`, { version: run.version, ...extra });

  /** Số dư (Nợ − Có) tài khoản trên sổ của đơn vị, lọc theo chiều nhân viên. */
  async function balance(account: string, employee?: string) {
    const rows = await db.selectFrom('ledger_lines').select(['debit', 'credit', 'dims']).where('tenant_id', '=', tenantId).where('account_code', '=', account).execute();
    return rows.filter((r) => !employee || (r.dims as Record<string, string> | null)?.employee === employee)
      .reduce((a, r) => a + Math.round(Number(r.debit) * 100) - Math.round(Number(r.credit) * 100), 0) / 100;
  }

  async function user(email: string, role: string): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role, password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function employee(code: string, over: Record<string, unknown>, contract: Record<string, unknown>) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [], ...over,
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate: '2026-01-01', ...contract })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    ids[code] = e.id;
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-b45', trx as never); });
    app = await buildApp();
    kt = await user('kt-b45@ketoan.local', 'accountant');
    kt2 = await user('ktt-a-b45@ketoan.local', 'chief_accountant');
    kt3 = await user('ktt-b-b45@ketoan.local', 'chief_accountant');
    for (const code of Object.values(REMIT)) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [code, body] of REASONS) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status, code).toBe(200);
    // Cài đặt NSU09 trừ lý do đoàn phí (để thử NS_SO_REASON_MISSING lúc ghi sổ).
    for (const [name, value] of Object.entries(SETTINGS)) if (name !== 'reason_union_fee') await setting(name, value);
    await employee('NV201', { unionMember: true, costGroup: 'selling' }, { baseSalary: 10_000_000 });
    await employee('NV202', { confidential: true }, { baseSalary: 6_000_000 });
  });

  it('lập + tạm ứng lúc bảng còn nháp: tạm ứng ghi sổ Nợ 334 theo nhân viên, tính lại thì trừ vào số chuyển khoản', async () => {
    run = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: PERIOD, branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    const adv = ok(await req(kt, 'POST', `${M}/tam-ung`, { employeeId: ids.NV201, period: PERIOD, payDate: '2026-11-15', amount: 2_000_000 }));
    expect([adv.kind, adv.amount, adv.status]).toEqual(['advance', 2_000_000, 'active']);
    expect(await balance(PAYABLE, 'NV201')).toBe(2_000_000);
    run = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: 26, policy: POLICY, lines: [] }));
    const r = lineOf(run, 'NV201').result;
    expect(r.transfer).toBe(r.net - 2_000_000);
  });

  it('nhóm lương bảo mật: kế toán thấy tên, không thấy số; chủ đơn vị thấy đủ', async () => {
    expect(lineOf(run, 'NV202')).toMatchObject({ masked: true, inputs: null, result: null });
    expect(lineOf(await reload(), 'NV202').masked).toBe(false);
    expect(lineOf(run, 'NV202').result.gross).toBe(6_000_000);
  });

  it('chưa duyệt thì không ghi sổ; kế toán không có quyền duyệt; gửi duyệt khoá bảng (không tính lại, không tạm ứng thêm)', async () => {
    await setting('approval_levels', 2);
    expect((await act(ctx, 'ghi-so')).statusCode).toBe(409);
    run = ok(await act(kt, 'gui-duyet'));
    expect([run.status, run.approvalLevels, run.submittedBy !== null]).toEqual(['submitted', 2, true]);
    expect((await act(kt, 'duyet')).statusCode).toBe(403);
    expect((await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: 26, policy: POLICY, lines: [] })).statusCode).toBe(409);
    const adv = await req(kt, 'POST', `${M}/tam-ung`, { employeeId: ids.NV202, period: PERIOD, payDate: '2026-11-20', amount: 500_000 });
    expect(adv.statusCode).toBe(400);
    expect(findings(adv)).toEqual(['NS_CHI_RUN_LOCKED']);
  });

  it('trả lại về nháp; người tính lại không được duyệt; hai cấp phải là hai người khác nhau (NS_BL_SOD)', async () => {
    run = ok(await act(kt2, 'tra-lai', { reason: 'Kiểm lại công' }));
    expect([run.status, run.returnedReason]).toEqual(['draft', 'Kiểm lại công']);
    run = ok(await req(kt2, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: 26, policy: POLICY, lines: [] }));
    run = ok(await act(kt, 'gui-duyet'));
    const own = await act(kt2, 'duyet');
    expect(own.statusCode).toBe(403);
    expect(own.body).toContain('NS_BL_SOD');
    run = ok(await act(ctx, 'duyet'));
    expect([run.status, run.approved1By !== null]).toEqual(['submitted', true]);
    const twice = await act(ctx, 'duyet');
    expect(twice.statusCode).toBe(403);
    expect(twice.body).toContain('NS_BL_SOD');
    run = ok(await act(kt3, 'duyet'));
    expect(run.status).toBe('approved');
  });

  it('ghi sổ thiếu cài đặt → NS_SO_REASON_MISSING (không gì vào sổ); đủ cài đặt → một chứng từ payroll, 334 từng người = thực lĩnh', async () => {
    const miss = await act(kt2, 'ghi-so');
    expect(miss.statusCode).toBe(400);
    expect(findings(miss)).toContain('NS_SO_REASON_MISSING');
    await setting('reason_union_fee', SETTINGS.reason_union_fee);
    await reload();
    run = ok(await act(kt2, 'ghi-so'));
    expect([run.status, run.docNo, run.ledgerVersion, run.ledgerStatus]).toEqual(['posted', `BL-${PERIOD}-CN01`, 1, 'posted']);
    const n201 = lineOf(run, 'NV201').result.net;
    expect(await balance(PAYABLE, 'NV201')).toBe(2_000_000 - n201);
    expect(await balance(PAYABLE, 'NV202')).toBe(-lineOf(await reload(), 'NV202').result.net);
    const kpcdPartner = await db.selectFrom('ledger_lines as l').innerJoin('partners as p', 'p.id', 'l.partner_id').select('p.code')
      .where('l.tenant_id', '=', tenantId).where('l.account_code', '=', '3382').distinct().execute();
    expect(kpcdPartner.map((x) => x.code)).toEqual([REMIT.union]);
  });

  it('bỏ ghi sổ khi chưa chi: đảo bút toán, bảng về nháp; duyệt lại rồi ghi sổ lại là phiên bản 2', async () => {
    expect((await act(kt, 'bo-ghi-so', { reason: 'Sửa công' })).statusCode).toBe(403);
    run = ok(await act(ctx, 'bo-ghi-so', { reason: 'Sửa công' }));
    expect([run.status, run.ledgerStatus]).toEqual(['draft', 'cancelled']);
    expect(await balance(PAYABLE, 'NV202')).toBe(0);
    expect(await balance(PAYABLE, 'NV201')).toBe(2_000_000);
    run = ok(await act(kt, 'gui-duyet'));
    run = ok(await act(ctx, 'duyet'));
    run = ok(await act(kt3, 'duyet'));
    run = ok(await act(kt2, 'ghi-so'));
    expect([run.status, run.ledgerVersion]).toEqual(['posted', 2]);
    expect(await balance(PAYABLE, 'NV202')).toBe(-lineOf(await reload(), 'NV202').result.net);
  });

  it('chi lương một người: phiếu đúng số còn phải chi (thực lĩnh − tạm ứng); đối chiếu 334 khớp; còn người chưa chi thì bảng vẫn "đã ghi sổ"', async () => {
    const due = ok(await req(kt, 'GET', `${M}/bang-luong/${run.id}/con-phai-chi`));
    const d201 = due.salary.find((s: any) => s.employeeCode === 'NV201');
    expect([d201.recordedAdvance, d201.due]).toEqual([2_000_000, d201.net - 2_000_000]);
    const paid = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/chi-luong`, { payDate: '2026-12-05', reasonCode: 'NS-CHI-LUONG-CK', employeeIds: [ids.NV201] }));
    expect(paid.count).toBe(1);
    expect(paid.payments[0]).toMatchObject({ kind: 'salary', amount: d201.due, reasonCode: 'NS-CHI-LUONG-CK' });
    expect(await balance(BANK)).toBe(-d201.due);
    expect(await balance(PAYABLE, 'NV201')).toBe(0);
    const dc = ok(await req(kt, 'GET', `${M}/bang-luong/${run.id}/doi-chieu?account=${PAYABLE}`));
    expect(dc.matched).toBe(true);
    expect(dc.ledger.NV201).toBe(0);
    expect((await reload()).status).toBe('posted');
  });

  it('bảng đã có phiếu chi thì không bỏ ghi sổ (NS_BL_HAS_PAYMENTS)', async () => {
    const r = await act(ctx, 'bo-ghi-so', { reason: 'Thử' });
    expect(r.statusCode).toBe(409);
    expect(findings(r)).toEqual(['NS_BL_HAS_PAYMENTS']);
  });

  it('nộp BHXH một phần, nộp vượt bị chặn; nộp thuế TNCN đủ; phiếu nộp mang đối tượng cơ quan', async () => {
    const due = ok(await req(kt, 'GET', `${M}/bang-luong/${run.id}/con-phai-chi`));
    const bhxh = due.remit.find((x: any) => x.kind === 'bhxh');
    expect(bhxh.due).toBeGreaterThan(1_000_000);
    ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/nop`, { kind: 'bhxh', payDate: '2026-12-10', amount: 1_000_000 }));
    const over = await req(kt, 'POST', `${M}/bang-luong/${run.id}/nop`, { kind: 'bhxh', payDate: '2026-12-10', amount: bhxh.due });
    expect(over.statusCode).toBe(400);
    expect(findings(over)).toEqual(['NS_CHI_OVERPAID']);
    const pit = due.remit.find((x: any) => x.kind === 'pit');
    if (pit.due > 0) {
      const p = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/nop`, { kind: 'pit', payDate: '2026-12-10' }));
      expect([p.amount, p.partnerCode]).toEqual([pit.due, REMIT.tax]);
    }
    const after = ok(await req(kt, 'GET', `${M}/bang-luong/${run.id}/con-phai-chi`));
    expect(after.remit.find((x: any) => x.kind === 'bhxh').due).toBe((Math.round(bhxh.due * 100) - 1_000_000_00) / 100);
    expect(await balance('33831')).toBe(-(Math.round(bhxh.total * 100) - 1_000_000_00) / 100);
  });

  it('lý do sổ không có → sổ từ chối, không phiếu nào được lưu; chi hết người còn lại → bảng "đã chi lương"; hết người để chi → NS_CHI_NOTHING', async () => {
    const before = ok(await req(kt, 'GET', `${M}/chi-luong?runId=${run.id}`)).count;
    const bad = await req(kt, 'POST', `${M}/bang-luong/${run.id}/chi-luong`, { payDate: '2026-12-05', reasonCode: 'KHONG-CO' });
    expect(bad.statusCode).toBeGreaterThanOrEqual(400);
    expect(ok(await req(kt, 'GET', `${M}/chi-luong?runId=${run.id}`)).count).toBe(before);
    const all = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/chi-luong`, { payDate: '2026-12-05' }));
    expect(all.payments.map((p: any) => p.employeeId)).toEqual([ids.NV202]);
    expect((await reload()).status).toBe('paid');
    expect(await balance(PAYABLE, 'NV202')).toBe(0);
    const none = await req(kt, 'POST', `${M}/bang-luong/${run.id}/chi-luong`, { payDate: '2026-12-05' });
    expect(findings(none)).toEqual(['NS_CHI_NOTHING']);
  });

  it('huỷ phiếu chi lương: kế toán không có quyền; chủ huỷ → đảo bút toán, bảng về "đã ghi sổ", số còn phải chi trở lại', async () => {
    const list = ok(await req(kt, 'GET', `${M}/chi-luong?runId=${run.id}&kind=salary`));
    const p = list.items.find((x: any) => x.employeeId === ids.NV202);
    expect((await req(kt, 'POST', `${M}/chi-luong/${p.id}/huy`, { reason: 'Chi nhầm' })).statusCode).toBe(403);
    const c = ok(await req(ctx, 'POST', `${M}/chi-luong/${p.id}/huy`, { reason: 'Chi nhầm' }));
    expect([c.status, c.ledgerStatus]).toEqual(['cancelled', 'cancelled']);
    expect((await reload()).status).toBe('posted');
    expect(await balance(PAYABLE, 'NV202')).toBe(-lineOf(run, 'NV202').result.net);
    const due = ok(await req(kt, 'GET', `${M}/bang-luong/${run.id}/con-phai-chi`));
    expect(due.salary.find((s: any) => s.employeeCode === 'NV202').due).toBe(lineOf(run, 'NV202').result.net);
  });
});
