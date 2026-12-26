/**
 * PHASE-044 B4–B5 — module nhan-su: duyệt (phân tách nhiệm vụ, 1–2 cấp), ghi sổ / bỏ ghi sổ bảng lương, tạm ứng, chi lương, nộp cơ quan,
 * huỷ phiếu, đối chiếu 334 — trên CSDL test. Dữ liệu giả: chi nhánh CN01, NV201 (đoàn viên) lương 10.000.000, NV202 (nhóm lương bảo mật)
 * lương 6.000.000. Lý do và cơ quan nhận khai trong test (module không viết số tài khoản; số tài khoản ở đây là cấu hình của đơn vị thử).
 */
// [2026-12-11 02:10 PM khanhtd] PHASE-044 — B4–B5 (S044-6, S044-7): test tích hợp duyệt, ghi sổ, chi lương, nộp cơ quan trên CSDL test (đóng góp)
// [2026-12-26 04:33 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { sql, type RawBuilder } from 'kysely';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, type TestCtx, VI_TRI } from './helpers.js';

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

  /**
   * Người dùng staff + giao (các) vị trí (vai trò nền) toàn đơn vị; `cam` = quyền bị Cấm thêm (vai trò hạn chế riêng của người đó),
   * vd kế toán lương không được xem nhóm lương bảo mật.
   */
  async function user(email: string, viTri: string | string[], cam: string[] = []): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    for (const v of [viTri].flat()) {
      const g = await ganViTri(ctx, String(u.body.data.id), v);
      expect(g.status, JSON.stringify(g.body)).toBeLessThan(300);
    }
    if (cam.length) {
      const r = await call(ctx, 'POST', '/api/v1/roles', { code: `cam_${String(u.body.data.id)}`, label: `Hạn chế ${email}`, kind: 'restriction', reason: 'Hạn chế thử' });
      expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
      for (const p of cam) expect((await call(ctx, 'POST', `/api/v1/roles/${r.body.data.id}/rules`, { permission: p, effect: 'deny', reason: 'Hạn chế thử' })).status).toBeLessThan(300);
      expect((await call(ctx, 'POST', `/api/v1/users/${u.body.data.id}/roles`, { tenantRoleId: r.body.data.id, reason: 'Hạn chế thử', confirmPassword: 'Test@123' })).status).toBeLessThan(300);
    }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function employee(code: string, over: Record<string, unknown>, contract: Record<string, unknown>) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [],
      bankAccount: `0000${code}`, bankName: 'Ngân hàng thử', ...over, // G03: chi chuyển khoản cần số tài khoản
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
    kt = await user('kt-b45@ketoan.local', VI_TRI.keToanLuong, ['nhan-su:confidential-salary-read']); // không xem nhóm lương bảo mật
    // KTT A kiêm tính lương (tính lại sau trả lại); lệnh chi chỉ duyệt cấp 1 (Cấm duyệt cấp 2 — vị trí KTT nền có cả hai cấp)
    kt2 = await user('ktt-a-b45@ketoan.local', [VI_TRI.keToanTruong, VI_TRI.keToanLuong], ['nhan-su:payment-order-approve-final']);
    kt3 = await user('ktt-b-b45@ketoan.local', VI_TRI.keToanTruong);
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
    // G07: tạm ứng cần bảng công để biết công đã làm; huỷ bảng công sau đó để bảng lương thử tiếp chế độ nhập công tay
    const ts = ok(await req(ctx, 'POST', `${M}/bang-cong`, { period: PERIOD, branchCode: 'CN01' }));
    const adv = ok(await req(kt, 'POST', `${M}/tam-ung`, { employeeId: ids.NV201, period: PERIOD, payDate: '2026-11-15', amount: 2_000_000 }));
    ok(await req(ctx, 'POST', `${M}/bang-cong/${ts.id}/huy`, { version: ts.version, reason: 'Thử nhập công tay' }));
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

  // [2026-12-16 01:56 PM khanhtd] PHASE-044 — G02: chi lương chỉ qua lệnh chi duyệt hai cấp (kế toán lập, KTT duyệt cấp 1, chủ duyệt cấp 2) (đóng góp)
  const lc = (o: Record<string, any>, verb: string, who: TestCtx, extra: Record<string, unknown> = {}) =>
    req(who, 'POST', `${M}/lenh-chi/${o.id}/${verb}`, { version: o.version, ...extra });
  /** Gửi duyệt (kế toán) → KTT duyệt cấp 1 → chủ duyệt cấp 2. */
  async function approve(o: Record<string, any>) {
    o = ok(await lc(o, 'gui-duyet', kt));
    o = ok(await lc(o, 'duyet', kt2));
    o = ok(await lc(o, 'duyet', ctx));
    expect([o.status, o.state]).toEqual(['approved', 'approved']);
    return o;
  }

  it('chi lương một người qua lệnh chi: chặn STK vừa đổi; hai cấp duyệt, tách nhiệm; ghi sổ lúc "đã chuyển"; đối chiếu 334 khớp', async () => {
    const due = ok(await req(kt, 'GET', `${M}/bang-luong/${run.id}/con-phai-chi`));
    const d201 = due.salary.find((s: any) => s.employeeCode === 'NV201');
    expect([d201.recordedAdvance, d201.due]).toEqual([2_000_000, d201.net - 2_000_000]);
    const line = { employeeId: ids.NV201, amount: d201.due };
    const body = { payDate: '2026-12-05', reasonCode: 'NS-CHI-LUONG-CK', lines: [line] };
    // G03: số tài khoản đổi đúng ngày chi 05/12 (giả lập ngày áp) → dòng chuyển khoản bị chặn, không lệnh nào được lập; đổi trước 1 ngày làm việc thì được
    const setBank = (patch: RawBuilder<unknown>) => db.transaction().execute(async (trx) => {
      await sql`SET LOCAL ROLE NONE`.execute(trx);
      await sql`UPDATE mod_nhan_su.employees SET ${patch} WHERE id = ${ids.NV201}::bigint`.execute(trx);
    });
    await setBank(sql`bank_changed_on = '2026-12-05'`);
    const goiY = ok(await req(kt, 'GET', `${M}/bang-luong/${run.id}/lenh-chi-goi-y?payDate=2026-12-05`));
    expect(goiY.lines.find((l: any) => l.employeeId === ids.NV201).bankCheck.code).toBe('NS_CHI_BANK_HOLD');
    const held = await req(kt, 'POST', `${M}/bang-luong/${run.id}/lenh-chi`, body);
    expect([held.statusCode, findings(held)]).toEqual([400, ['NS_CHI_BANK_HOLD']]);
    await setBank(sql`bank_changed_on = '2026-12-04'`);
    // Tiền mặt là ngoại lệ: thiếu lý do ngoại lệ / thiếu lý do định khoản tiền mặt → chặn (NS_LC_CASH_NOTE, NS_LC_CASH_REASON)
    expect(findings(await req(kt, 'POST', `${M}/bang-luong/${run.id}/lenh-chi`, { ...body, cashReasonCode: 'NS-CHI-LUONG', lines: [{ ...line, method: 'cash' }] }))).toEqual(['NS_LC_CASH_NOTE']);
    expect(findings(await req(kt, 'POST', `${M}/bang-luong/${run.id}/lenh-chi`, { ...body, lines: [{ ...line, method: 'cash', cashNote: 'Thử' }] }))).toEqual(['NS_LC_CASH_REASON']);
    expect(findings(await req(kt, 'POST', `${M}/bang-luong/${run.id}/lenh-chi`, { ...body, lines: [line, line] }))).toEqual(['NS_LC_DUP']);
    expect(findings(await req(kt, 'POST', `${M}/bang-luong/${run.id}/lenh-chi`, { ...body, lines: [{ ...line, amount: d201.due + 1 }] }))).toEqual(['NS_CHI_OVERPAID']);
    let o = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/lenh-chi`, body));
    expect([o.status, o.total, o.lines[0].bankAccount]).toEqual(['draft', d201.due, '0000NV201']);
    expect(findings(await req(kt, 'POST', `${M}/bang-luong/${run.id}/lenh-chi`, body))).toEqual(['NS_LC_OPEN']);
    expect(findings(await act(ctx, 'bo-ghi-so', { reason: 'Thử' }))).toEqual(['NS_LC_OPEN']);
    expect((await lc(o, 'da-chuyen', kt)).statusCode).toBe(409); // chưa duyệt
    o = ok(await lc(o, 'gui-duyet', kt));
    expect((await lc(o, 'duyet', kt)).statusCode).toBe(403); // kế toán không có quyền duyệt
    o = ok(await lc(o, 'duyet', ctx));
    expect([o.state, o.approved1By]).toEqual(['approved1', expect.any(String)]);
    const twice = await lc(o, 'duyet', ctx); // cùng người duyệt cả hai cấp
    expect([twice.statusCode, twice.json().error!.message]).toEqual([403, expect.stringContaining('NS_LC_SOD')]);
    expect((await lc(o, 'duyet', kt2)).statusCode).toBe(403); // KTT A bị Cấm duyệt cấp 2
    o = ok(await lc(o, 'tra-lai', kt2, { reason: 'Đổi người duyệt' }));
    expect([o.status, o.approved1By, o.returnedReason]).toEqual(['draft', null, 'Đổi người duyệt']);
    o = await approve(o);
    expect(await balance(PAYABLE, 'NV201')).toBe(-d201.due); // chưa chuyển thì chưa ghi sổ
    // Số tài khoản trên hồ sơ khác số trên lệnh lúc bấm "đã chuyển" → chặn NS_LC_BANK_CHANGED
    await setBank(sql`bank_account = '9999NV201'`);
    expect(findings(await lc(o, 'da-chuyen', kt))).toEqual(['NS_LC_BANK_CHANGED']);
    await setBank(sql`bank_account = '0000NV201'`);
    const done = ok(await lc(o, 'da-chuyen', kt));
    expect([done.status, done.payments.length, done.lines[0].paymentId]).toEqual(['transferred', 1, done.payments[0].id]);
    expect(done.payments[0]).toMatchObject({ kind: 'salary', amount: d201.due, reasonCode: 'NS-CHI-LUONG-CK', method: 'bank' });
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

  it('lệnh chi: người lập không duyệt; sổ từ chối lý do → không phiếu nào; trả lại, sửa (dòng tiền mặt có lý do), chuyển → bảng "đã chi lương"; hết người → NS_CHI_NOTHING', async () => {
    const before = ok(await req(kt, 'GET', `${M}/chi-luong?runId=${run.id}`)).count;
    const goiY = ok(await req(kt, 'GET', `${M}/bang-luong/${run.id}/lenh-chi-goi-y?payDate=2026-12-05`));
    const lines = goiY.lines.filter((l: any) => l.due > 0).map((l: any) => ({ employeeId: l.employeeId, amount: l.due }));
    expect(lines.map((l: any) => l.employeeId)).toEqual([ids.NV202]);
    // Chủ đơn vị lập thì không được duyệt cấp 2 lệnh của mình (lõi: sod người lập) → NS_LC_SOD
    let mine = ok(await req(ctx, 'POST', `${M}/bang-luong/${run.id}/lenh-chi`, { payDate: '2026-12-05', lines }));
    mine = ok(await lc(mine, 'gui-duyet', ctx));
    mine = ok(await lc(mine, 'duyet', kt2));
    const self = await lc(mine, 'duyet', ctx);
    expect([self.statusCode, self.json().error!.message]).toEqual([403, expect.stringContaining('NS_LC_SOD')]);
    mine = ok(await lc(mine, 'tra-lai', kt2, { reason: 'Người lập không duyệt' }));
    expect(ok(await lc(mine, 'huy', ctx, { reason: 'Lập lại' })).status).toBe('cancelled');
    // Lý do không có ở sổ: sổ từ chối lúc "đã chuyển", lệnh vẫn "đã duyệt", không phiếu nào được lưu
    let o = await approve(ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/lenh-chi`, { payDate: '2026-12-05', reasonCode: 'KHONG-CO', lines })));
    expect((await lc(o, 'da-chuyen', kt)).statusCode).toBeGreaterThanOrEqual(400);
    expect(ok(await req(kt, 'GET', `${M}/chi-luong?runId=${run.id}`)).count).toBe(before);
    o = ok(await req(kt, 'GET', `${M}/lenh-chi/${o.id}`));
    expect(o.status).toBe('approved');
    // Trả lại, sửa: NV202 nhận tiền mặt (ngoại lệ có lý do) → ghi Có tiền mặt
    o = ok(await lc(o, 'tra-lai', kt2, { reason: 'Sai lý do' }));
    const cashBefore = await balance(CASH);
    o = ok(await req(kt, 'PUT', `${M}/lenh-chi/${o.id}`, {
      version: o.version, payDate: '2026-12-05', reasonCode: 'NS-CHI-LUONG-CK', cashReasonCode: 'NS-CHI-LUONG',
      lines: [{ ...lines[0], method: 'cash', cashNote: 'Nhân viên chưa mở tài khoản' }],
    }));
    expect([o.lines[0].method, o.lines[0].cashNote, o.lines[0].bankAccount]).toEqual(['cash', 'Nhân viên chưa mở tài khoản', null]);
    const done = ok(await lc(await approve(o), 'da-chuyen', kt));
    expect(done.payments.map((p: any) => [p.employeeId, p.method, p.reasonCode])).toEqual([[ids.NV202, 'cash', 'NS-CHI-LUONG']]);
    expect(await balance(CASH)).toBe(cashBefore - lines[0].amount);
    expect((await reload()).status).toBe('paid');
    expect(await balance(PAYABLE, 'NV202')).toBe(0);
    const none = await req(kt, 'POST', `${M}/bang-luong/${run.id}/lenh-chi`, { payDate: '2026-12-05', lines: [] });
    expect(findings(none)).toEqual(['NS_CHI_NOTHING']);
  });

  // [2026-12-17 02:00 PM khanhtd] PHASE-044 — G13 / NT-NS-004: phiếu chi của lệnh không huỷ lẻ; ngân hàng trả về → huỷ cả lệnh, lương treo, Việc cần làm (đóng góp)
  it('phiếu chi sinh từ lệnh chi không huỷ lẻ; ngân hàng trả về → huỷ cả lệnh, bảng về "đã ghi sổ", số còn phải chi trở lại, lương treo', async () => {
    const list = ok(await req(kt, 'GET', `${M}/chi-luong?runId=${run.id}&kind=salary`));
    const p = list.items.find((x: any) => x.employeeId === ids.NV202);
    expect(p.orderNo).toMatch(/\S/); // phiếu mang số lệnh chi giữ nó — màn NSU05 báo trước, không gửi huỷ lẻ
    expect((await req(kt, 'POST', `${M}/chi-luong/${p.id}/huy`, { reason: 'Chi nhầm' })).statusCode).toBe(403);
    expect(findings(await req(ctx, 'POST', `${M}/chi-luong/${p.id}/huy`, { reason: 'Chi nhầm' }))).toEqual(['NS_LC_USE_BOUNCE']);
    // Lệnh chuyển khoản của NV201 bị ngân hàng trả về
    const orders = ok(await req(kt, 'GET', `${M}/lenh-chi?runId=${run.id}&status=transferred`)).items;
    let o: Record<string, any> | null = null;
    for (const x of orders) { const full = ok(await req(kt, 'GET', `${M}/lenh-chi/${x.id}`)); if (full.lines.some((l: any) => l.employeeId === ids.NV201)) o = full; }
    expect(o).not.toBeNull();
    const amount = o!.lines[0].amount;
    const bankBefore = await balance(BANK);
    expect((await lc(o!, 'tra-ve', kt, { bouncedOn: '2026-12-06', reason: 'Sai số tài khoản' })).statusCode).toBe(403); // kế toán không có quyền huỷ
    expect(findings(await lc(o!, 'tra-ve', ctx, { bouncedOn: '2026-12-04', reason: 'Sai số tài khoản' }))).toEqual(['NS_LC_BOUNCE_DATE']);
    const noReason = await lc(o!, 'tra-ve', ctx, { bouncedOn: '2026-12-06', reason: '' });
    expect([noReason.statusCode, noReason.json().error?.code]).toEqual([400, 'VALIDATION_ERROR']); // thiếu lý do
    const b = ok(await lc(o!, 'tra-ve', ctx, { bouncedOn: '2026-12-06', reason: 'Sai số tài khoản' }));
    expect([b.status, b.stateLabel, b.bouncedOn, b.bouncedReason]).toEqual(['bounced', 'Ngân hàng trả về', '2026-12-06', 'Sai số tài khoản']);
    const pays = ok(await req(kt, 'GET', `${M}/chi-luong?runId=${run.id}&kind=salary&all=true`)).items.filter((x: any) => x.employeeId === ids.NV201 && x.method === 'bank');
    expect(pays.every((x: any) => x.status === 'cancelled')).toBe(true);
    expect(await balance(BANK)).toBe(bankBefore + amount);
    expect(await balance(PAYABLE, 'NV201')).toBe(-amount);
    expect((await reload()).status).toBe('posted');
    expect((await lc(b, 'tra-ve', ctx, { bouncedOn: '2026-12-06', reason: 'Lần hai' })).statusCode).toBe(409); // đã trả về
    // Lương treo: NV201, số còn phải chi = số trên lệnh; Việc cần làm có việc "lương bị trả về" của lệnh
    const treo = ok(await req(kt, 'GET', `${M}/luong-treo`));
    expect(treo.items.map((x: any) => [x.docNo, x.employeeId, x.amount, x.due, x.bouncedOn])).toEqual([[o!.docNo, ids.NV201, amount, amount, '2026-12-06']]);
    const todo = ok(await req(kt, 'GET', `${M}/viec-can-lam?kinds=luong`));
    expect(todo.items.filter((x: any) => x.key === `treo:${o!.id}`).map((x: any) => [x.level, x.title])).toEqual([['qua-han', `Lương bị ngân hàng trả về — lệnh ${o!.docNo}`]]);
    // Chi lại bằng lệnh mới → bảng "đã chi lương", hết lương treo
    const again = await approve(ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/lenh-chi`, { payDate: '2026-12-08', reasonCode: 'NS-CHI-LUONG-CK', lines: [{ employeeId: ids.NV201, amount }] })));
    expect(ok(await lc(again, 'da-chuyen', kt)).status).toBe('transferred');
    expect((await reload()).status).toBe('paid');
    expect(ok(await req(kt, 'GET', `${M}/luong-treo`)).count).toBe(0);
    expect(await balance(PAYABLE, 'NV201')).toBe(0);
  });

  // [2026-12-21 08:17 PM khanhtd] PHASE-044 — G13 / NT-NS-004: trả về một số người thì tách lệnh; lệnh chi lại chỉ gồm người bị trả về (kế toán trả lời 21/12) (đóng góp)
  it('ngân hàng trả về một người trong lệnh hai người: lệnh gốc giữ người chuyển được, lệnh tách gồm người bị trả về; chi lại đúng người đó', async () => {
    const paidOrders = ok(await req(ctx, 'GET', `${M}/lenh-chi?runId=${run.id}&status=transferred`)).items as Record<string, any>[];
    const back: Record<string, any>[] = [];
    for (const x of paidOrders) back.push(ok(await lc(ok(await req(ctx, 'GET', `${M}/lenh-chi/${x.id}`)), 'tra-ve', ctx, { bouncedOn: '2026-12-09', reason: 'Thử lại từ đầu' })));
    await reload();
    const due = Object.fromEntries(ok(await req(ctx, 'GET', `${M}/bang-luong/${run.id}/con-phai-chi`)).salary.map((x: any) => [x.employeeId, x.due])) as Record<string, number>;
    const [a, b] = [ids.NV201!, ids.NV202!];
    expect([due[a]! > 0, due[b]! > 0]).toEqual([true, true]);
    const make = (lines: { employeeId: string; amount: number }[], extra: Record<string, unknown> = {}) =>
      req(kt, 'POST', `${M}/bang-luong/${run.id}/lenh-chi`, { payDate: '2026-12-10', reasonCode: 'NS-CHI-LUONG-CK', lines, ...extra });
    const only201 = back.find((x) => x.lines.length === 1 && x.lines[0].employeeId === a)!;
    expect(findings(await make([{ employeeId: b, amount: due[b]! }], { retryOf: only201.id }))).toEqual(['NS_LC_RETRY_ONLY']);

    const bank0 = await balance(BANK);
    const o = ok(await lc(await approve(ok(await make([{ employeeId: a, amount: due[a]! }, { employeeId: b, amount: due[b]! }]))), 'da-chuyen', kt));
    expect((await reload()).status).toBe('paid');
    expect(findings(await lc(o, 'tra-ve', ctx, { bouncedOn: '2026-12-11', reason: 'Sai tên', employeeIds: ['999999999'] }))).toEqual(['NS_LC_BOUNCE_LINE']);
    const part = ok(await lc(o, 'tra-ve', ctx, { bouncedOn: '2026-12-11', reason: 'Sai tên chủ tài khoản', employeeIds: [b] }));
    expect([part.status, part.splitFrom, part.splitFromNo, part.total, part.lines.map((l: any) => l.employeeId)]).toEqual(['bounced', o.id, o.docNo, due[b], [b]]);
    expect(part.docNo).not.toBe(o.docNo);
    const kept = ok(await req(ctx, 'GET', `${M}/lenh-chi/${o.id}`));
    expect([kept.status, kept.total, kept.lines.map((l: any) => l.employeeId)]).toEqual(['transferred', due[a], [a]]);
    expect([await balance(BANK), await balance(PAYABLE, 'NV201'), await balance(PAYABLE, 'NV202')]).toEqual([bank0 - due[a]!, 0, -due[b]!]);
    expect((await reload()).status).toBe('posted');

    // Lệnh gốc không phải lệnh bị trả về → không chi lại từ nó được
    expect(findings(await make([{ employeeId: b, amount: due[b]! }], { retryOf: o.id }))).toEqual(['NS_LC_RETRY_STATE']);
    const again = ok(await make([{ employeeId: b, amount: due[b]! }], { retryOf: part.id }));
    expect([again.retryOf, again.retryOfNo]).toEqual([part.id, part.docNo]);
    expect(ok(await lc(await approve(again), 'da-chuyen', kt)).status).toBe('transferred');
    expect((await reload()).status).toBe('paid');
    expect(await balance(PAYABLE, 'NV202')).toBe(0);
    expect(ok(await req(ctx, 'GET', `${M}/luong-treo`)).count).toBe(0);
  });
});
