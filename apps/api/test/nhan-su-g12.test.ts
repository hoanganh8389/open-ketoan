/**
 * PHASE-044 G12 (NT-NS-006) — module nhan-su: trợ cấp ốm đau / thai sản BHXH trả thay lương, trên CSDL test.
 * Dữ liệu giả: chi nhánh CN01, NV301 lương 10.000.000 (thai sản 18.000.000), NV302 lương 6.000.000, NV309 vào làm sau khi tính bảng.
 * Lý do và cơ quan nhận khai trong test (module không viết số tài khoản; số tài khoản ở đây là cấu hình của đơn vị thử).
 */
// [2026-12-17 03:07 PM khanhtd] PHASE-044 — G12 / NT-NS-006: test trợ cấp BHXH trả thay — nhập, chặn, ghi sổ cùng bảng lương, bỏ ghi sổ (đóng góp)
// [2026-12-26 04:01 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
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
const READS = ['bizcity_read.branches', 'bizcity_read.dimensions', 'bizcity_read.partners', 'bizcity_read.ledger_entries', 'bizcity_read.ledger_lines'];
const M = '/api/v1/m/nhan-su';
const PERIOD = '2026-11';
const PAYABLE = '33411';
const BHXH = '33831';

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: 730_000, recoveryMaxPct: 30 };
const REMIT = { insurance: 'BHXH-G12', union: 'CDCS-G12', tax: 'CQT-G12' };
const REASONS: [string, Record<string, unknown>][] = [
  ['NS-DOAN-PHI', { name: 'Trừ đoàn phí vào lương', kind: 'journal', debitAccount: PAYABLE, creditAccount: '3382' }],
  ['NS-TRO-CAP-BHXH', { name: 'Trợ cấp BHXH trả thay lương', kind: 'journal', debitAccount: BHXH, creditAccount: PAYABLE }],
];
const SETTINGS: Record<string, unknown> = {
  remit_insurance: REMIT.insurance, remit_union: REMIT.union, remit_tax: REMIT.tax, reason_union_fee: 'NS-DOAN-PHI', approval_levels: 1,
};

describe.skipIf(!HAS)('PHASE-044 G12 — trợ cấp BHXH trả thay lương', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán lương
  let ktt: TestCtx; // kế toán trưởng
  let xem: TestCtx; // chỉ xem
  let xemLuong: TestCtx; // xem bảng lương, không có quyền xem lương nhóm bảo mật
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g12-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const ids: Record<string, string> = {};
  let run: Record<string, any>;
  const setting = async (name: string, value: unknown) => ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
  const act = async (who: TestCtx, verb: string, extra: Record<string, unknown> = {}) => req(who, 'POST', `${M}/bang-luong/${run.id}/${verb}`, { version: run.version, ...extra });
  const reload = async () => { run = ok(await req(ctx, 'GET', `${M}/bang-luong/${run.id}`)); return run; };
  const netOf = (code: string) => Number(run.lines.find((l: any) => l.employeeCode === code).result.net);
  const benefit = (over: Record<string, unknown>) => ({ kind: 'maternity', decisionNo: 'QĐ-THU-01', decisionDate: '2026-11-05', days: 180, amount: 18_000_000, payPeriod: PERIOD, ...over });
  const list = async () => ok(await req(kt, 'GET', `${M}/tra-thay?period=${PERIOD}`)) as { items: any[]; total: number };
  const listOf = async () => (ok(await req(kt, 'GET', `${M}/tra-thay?period=${PERIOD}&all=true`)) as { items: any[] }).items;

  async function balance(account: string, employee?: string) {
    const rows = await db.selectFrom('ledger_lines').select(['debit', 'credit', 'dims']).where('tenant_id', '=', tenantId).where('account_code', '=', account).execute();
    return rows.filter((r) => !employee || (r.dims as Record<string, string> | null)?.employee === employee)
      .reduce((a, r) => a + Math.round(Number(r.debit) * 100) - Math.round(Number(r.credit) * 100), 0) / 100;
  }

  async function user(email: string, viTri: string): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    if (viTri !== 'staff') { const g = await ganViTri(ctx, String(u.body.data.id), viTri); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function employee(code: string, baseSalary: number) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [],
      bankAccount: `0000${code}`, bankName: 'Ngân hàng thử',
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate: '2026-01-01', baseSalary }));
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.contract.id}/duyet`, { version: c.contract.version }));
    ids[code] = e.id;
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g12', trx as never); });
    app = await buildApp();
    kt = await user('kt-g12@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-g12@ketoan.local', VI_TRI.keToanTruong);
    xem = await user('xem-g12@ketoan.local', 'staff');
    // Vị trí nền nào xem bảng lương cũng có quyền xem lương bảo mật → vai trò tự tạo chỉ Cho xem bảng lương
    const xl = await call(ctx, 'POST', '/api/v1/users', { email: 'xl-g12@ketoan.local', fullName: 'Xem bảng lương', role: 'staff', password: 'Pass@12345' });
    const vt = await call({ ...ctx, app }, 'POST', '/api/v1/roles', { code: 'xem_bang_luong', label: 'Xem bảng lương', kind: 'job', baseRole: 'staff', reason: 'Thử ẩn lương bảo mật' });
    expect(vt.status, JSON.stringify(vt.body)).toBeLessThan(300);
    expect((await call({ ...ctx, app }, 'POST', `/api/v1/roles/${vt.body.data.id}/rules`, { permission: 'nhan-su:payroll-read', effect: 'allow', reason: 'Thử ẩn lương bảo mật', confirmPassword: 'Test@123' })).status).toBeLessThan(300);
    expect((await call({ ...ctx, app }, 'POST', `/api/v1/users/${xl.body.data.id}/roles`, { tenantRoleId: vt.body.data.id, reason: 'Thử ẩn lương bảo mật', confirmPassword: 'Test@123' })).status).toBeLessThan(300);
    const lg = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'xl-g12@ketoan.local', password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    xemLuong = { ...ctx, token: lg.json().data.token };
    for (const code of Object.values(REMIT)) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [code, body] of REASONS) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status, code).toBe(200);
    for (const [name, value] of Object.entries(SETTINGS)) await setting(name, value);
    await employee('NV301', 10_000_000);
    await employee('NV302', 6_000_000);
  });

  it('nhập trợ cấp: chặn ô sai, không quyền, trùng số quyết định; danh sách theo kỳ trả', async () => {
    expect((await req(kt, 'GET', `${M}/tra-thay`)).statusCode).toBe(200);
    expect((await req(xem, 'POST', `${M}/tra-thay`, { employeeId: ids.NV301, ...benefit({}) })).statusCode).toBe(403);
    for (const bad of [{ amount: 0 }, { payPeriod: '2026-13' }, { decisionNo: ' ' }]) {
      const r = await req(kt, 'POST', `${M}/tra-thay`, { employeeId: ids.NV301, ...benefit(bad) });
      expect(r.statusCode, JSON.stringify(bad)).toBe(400);
      expect(r.json().error?.code).toBe('VALIDATION_ERROR');
    }
    const b = ok(await req(kt, 'POST', `${M}/tra-thay`, { employeeId: ids.NV301, ...benefit({}) }));
    expect([b.employeeCode, b.kind, b.amount, b.payPeriod, b.posted]).toEqual(['NV301', 'maternity', 18_000_000, PERIOD, false]);
    const dup = await req(kt, 'POST', `${M}/tra-thay`, { employeeId: ids.NV301, ...benefit({ amount: 1_000_000 }) });
    expect(dup.statusCode).toBe(400);
    expect(findings(dup)).toEqual(['NS_BHXH_TT_DUP']);
    const l = await list();
    expect([l.items.length, l.total]).toEqual([1, 18_000_000]);
  });

  it('ghi sổ bảng lương: chưa khai lý do → NS_BHXH_TT_REASON; người không có trong bảng → NS_BHXH_TT_NOT_IN_RUN', async () => {
    run = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: PERIOD, branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    run = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: 26, policy: POLICY, lines: [] }));
    run = ok(await act(kt, 'gui-duyet'));
    run = ok(await act(ktt, 'duyet'));
    expect(run.status).toBe('approved');
    expect(run.benefits.map((b: any) => b.amount)).toEqual([18_000_000]); // chưa ghi sổ: dòng còn hiệu lực của kỳ trả
    const noReason = await act(ktt, 'ghi-so');
    expect(noReason.statusCode).toBe(400);
    expect(findings(noReason)).toEqual(['NS_BHXH_TT_REASON']);
    await setting('reason_bhxh_benefit', 'NS-TRO-CAP-BHXH');
    await employee('NV309', 7_000_000); // vào sau khi tính bảng: không có dòng lương kỳ này
    const late = ok(await req(kt, 'POST', `${M}/tra-thay`, { employeeId: ids.NV309, ...benefit({ kind: 'sickness', decisionNo: 'QĐ-THU-02', amount: 1_000_000 }) }));
    const out = await act(ktt, 'ghi-so');
    expect(out.statusCode).toBe(400);
    expect(findings(out)).toEqual(['NS_BHXH_TT_NOT_IN_RUN']);
    expect((await req(kt, 'POST', `${M}/tra-thay/${late.id}/huy`, { rowVersion: late.rowVersion, reason: '' })).json().error?.code).toBe('VALIDATION_ERROR');
    const gone = ok(await req(kt, 'POST', `${M}/tra-thay/${late.id}/huy`, { rowVersion: late.rowVersion, reason: 'Đổi sang kỳ sau' }));
    expect(gone.status).toBe('cancelled');
  });

  it('ghi sổ: thêm phiếu Nợ 3383 / Có 334 theo người, đối tượng cơ quan BHXH; số còn phải chi = thực lĩnh + trợ cấp', async () => {
    run = ok(await act(ktt, 'ghi-so'));
    expect(run.status).toBe('posted');
    const net = netOf('NV301');
    expect(await balance(PAYABLE, 'NV301')).toBe(-(net + 18_000_000));
    const benefitLines = await db.selectFrom('ledger_lines as l').innerJoin('partners as p', 'p.id', 'l.partner_id').select(['p.code', 'l.debit'])
      .where('l.tenant_id', '=', tenantId).where('l.account_code', '=', BHXH).where('l.debit', '>', '0' as never).execute();
    expect(benefitLines.map((x) => [x.code, Number(x.debit)])).toEqual([[REMIT.insurance, 18_000_000]]);
    const due = ok(await req(kt, 'GET', `${M}/bang-luong/${run.id}/con-phai-chi`));
    const d301 = due.salary.find((s: any) => s.employeeCode === 'NV301');
    expect([d301.benefit, d301.due]).toEqual([18_000_000, net + 18_000_000]);
    expect((await listOf()).find((b) => b.employeeCode === 'NV301').posted).toBe(true);
    // [2026-12-21 11:09 AM khanhtd] PHASE-044 — G12: bảng lương trả kèm trợ cấp để in phiếu lương; người bảo mật thì ẩn khi thiếu quyền (đóng góp)
    const slip = { employeeId: ids.NV301, kind: 'maternity', decisionNo: 'QĐ-THU-01', amount: 18_000_000 };
    expect((await reload()).benefits).toEqual([slip]);
    const cur = ok(await req(ctx, 'GET', `${M}/nhan-vien/${ids.NV301}`));
    const secret = ok(await req(ctx, 'POST', `${M}/nhan-vien`, { ...cur, confidential: true })).employee;
    expect(ok(await req(xemLuong, 'GET', `${M}/bang-luong/${run.id}`)).benefits).toEqual([]);
    expect((await reload()).benefits).toEqual([slip]);
    ok(await req(ctx, 'POST', `${M}/nhan-vien`, { ...secret, confidential: false }));
  });

  it('bảng đã ghi sổ: không thêm / sửa / huỷ trợ cấp của kỳ (NS_BHXH_TT_RUN_POSTED)', async () => {
    const b = (await listOf()).find((x) => x.employeeCode === 'NV301');
    const edit = await req(kt, 'POST', `${M}/tra-thay`, { id: b.id, rowVersion: b.rowVersion, employeeId: ids.NV301, ...benefit({ amount: 20_000_000 }) });
    expect(findings(edit)).toEqual(['NS_BHXH_TT_RUN_POSTED']);
    expect(findings(await req(kt, 'POST', `${M}/tra-thay/${b.id}/huy`, { rowVersion: b.rowVersion, reason: 'Thử' }))).toEqual(['NS_BHXH_TT_RUN_POSTED']);
    expect(findings(await req(kt, 'POST', `${M}/tra-thay`, { employeeId: ids.NV302, ...benefit({ decisionNo: 'QĐ-THU-03' }) }))).toEqual(['NS_BHXH_TT_RUN_POSTED']);
  });

  it('bỏ ghi sổ: huỷ luôn phiếu trợ cấp, sửa được; ghi sổ lại gửi phiên bản 2 với số mới', async () => {
    run = ok(await act(ctx, 'bo-ghi-so', { reason: 'Sửa trợ cấp' }));
    expect(run.status).toBe('draft');
    expect(await balance(PAYABLE, 'NV301')).toBe(0);
    let b = (await listOf()).find((x) => x.employeeCode === 'NV301' && x.status === 'active');
    expect([b.posted, b.ledgerVersion]).toEqual([false, 1]);
    b = ok(await req(kt, 'POST', `${M}/tra-thay`, { id: b.id, rowVersion: b.rowVersion, employeeId: ids.NV301, ...benefit({ amount: 20_000_000 }) }));
    expect(b.amount).toBe(20_000_000);
    const stale = await req(kt, 'POST', `${M}/tra-thay`, { id: b.id, rowVersion: b.rowVersion - 1, employeeId: ids.NV301, ...benefit({ amount: 21_000_000 }) });
    expect(stale.statusCode).toBe(409);
    run = ok(await act(kt, 'gui-duyet'));
    run = ok(await act(ktt, 'duyet'));
    run = ok(await act(ktt, 'ghi-so'));
    await reload();
    expect(await balance(PAYABLE, 'NV301')).toBe(-(netOf('NV301') + 20_000_000));
    b = (await listOf()).find((x) => x.id === b.id);
    expect([b.posted, b.ledgerVersion]).toEqual([true, 2]);
  });

  // [2026-12-21 01:47 PM khanhtd] PHASE-044 — G12 / NT-NS-006 quy tắc 10: đối chiếu tiền BHXH chuyển về (đóng góp)
  it('đối chiếu tiền BHXH chuyển về: chỉ tính phiếu thu, không lẫn phần trích của bảng lương; cộng dồn theo tháng; phiếu huỷ thì bỏ', async () => {
    const url = (q: string) => `${M}/tra-thay/doi-chieu?${q}`;
    const view = async () => ok(await req(kt, 'GET', url(`from=2026-10&to=2026-12&account=${BHXH}`)));
    const none = await view();
    expect([none.received, none.paid, none.diff, none.receipts]).toEqual([0, 20_000_000, -20_000_000, []]); // bảng lương đã ghi Có 3383 phần trích
    expect(await balance(BHXH)).not.toBe(20_000_000); // đúng là có phần trích bên Có
    const thu = async (docDate: string, amount: number, creditAccount = BHXH) => {
      const r = await call(ctx, 'POST', '/api/v1/vouchers', {
        docType: 'receipt', branchCode: 'CN01', docDate, partnerCode: REMIT.insurance, description: 'BHXH chuyển tiền trợ cấp', lines: [{ debitAccount: '1111', creditAccount, amount }],
      });
      expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300);
      return r.body.data as Record<string, any>;
    };
    await thu('2026-11-20', 15_000_000);
    const dec = await thu('2026-12-05', 6_000_000);
    await thu('2026-12-06', 1_000_000, '5158'); // tài khoản khác: không tính
    const v = await view();
    expect(v.months).toEqual([
      { month: '2026-10', received: 0, paid: 0, diff: 0, running: 0 },
      { month: '2026-11', received: 15_000_000, paid: 20_000_000, diff: -5_000_000, running: -5_000_000 },
      { month: '2026-12', received: 6_000_000, paid: 0, diff: 6_000_000, running: 1_000_000 },
    ]);
    expect([v.received, v.paid, v.pending, v.diff]).toEqual([21_000_000, 20_000_000, 0, 1_000_000]);
    expect(v.receipts.map((x: any) => [x.postingDate, x.amount, x.account, x.partnerName])).toEqual([
      ['2026-11-20', 15_000_000, BHXH, `Cơ quan thử ${REMIT.insurance}`], ['2026-12-05', 6_000_000, BHXH, `Cơ quan thử ${REMIT.insurance}`],
    ]);
    expect(ok(await req(kt, 'GET', url('from=2026-11&to=2026-12&account=3383'))).received).toBe(21_000_000); // tài khoản cha gồm tài khoản con
    expect((await call(ctx, 'POST', `/api/v1/vouchers/${dec.id}/cancel`, { reason: 'Thu nhầm' })).status).toBe(200);
    expect((await view()).received).toBe(15_000_000);
    for (const bad of ['from=2026-12&to=2026-11&account=3383', 'from=2020-01&to=2026-11&account=3383', 'from=2026-11&to=2026-11&account=33a']) {
      expect((await req(kt, 'GET', url(bad))).statusCode, bad).toBe(400);
    }
    const noAccount = ok(await req(kt, 'GET', url('to=2026-11'))); // chưa nhập tài khoản: không suy ra số chuyển về
    expect([noAccount.from, noAccount.paid, noAccount.received, noAccount.diff]).toEqual(['2026-01', 20_000_000, null, null]);
    expect((await req(xem, 'GET', url('from=2026-11&to=2026-12&account=3383'))).statusCode).toBe(403);
  });
});
