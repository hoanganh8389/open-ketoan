// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * PHASE-044 G03 / G07 — module nhan-su: đổi số tài khoản phải được người khác duyệt, chặn chi chuyển khoản khi thiếu / vừa đổi số tài khoản;
 * tạm ứng nhiều người, chặn vượt công đã làm × lương ngày, chặn người có hồ sơ nghỉ việc đã duyệt — trên CSDL test.
 * Số theo phiếu docs/nghiem-thu/nhan-su/NT-NS-001-chi-luong-p1.md (dữ liệu giả): lương HĐ 26.000.000, công chuẩn 26, tạm ứng ngày 12/11/2026
 * (1/11 và 8/11 là Chủ nhật nghỉ tuần → 10 công đã làm) → trần 10.000.000.
 */
// [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03 / G07 (S044-16, S044-20): test tích hợp đổi số tài khoản, tạm ứng nhiều người (đóng góp)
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
const PAY_DAY = '2026-11-12';
const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };
const PAYABLE = '33411';

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

describe.skipIf(!HAS)('PHASE-044 G03 / G07 — số tài khoản, tạm ứng', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán (không có quyền duyệt đổi số tài khoản)
  let ktt: TestCtx; // kế toán trưởng A
  // Kế toán trưởng kiêm kế toán lương: vừa lập / sửa (nhan-su:*-create) vừa duyệt — để thử luật người sửa cuối không tự duyệt
  const KTT_KIEM_LUONG = [VI_TRI.keToanTruong, VI_TRI.keToanLuong];
  let ktt2: TestCtx; // kế toán trưởng B
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g0307-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const ids: Record<string, string> = {};
  const setting = async (name: string, value: unknown) => ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
  const advances = async (code: string) =>
    (ok(await req(ctx, 'GET', `${M}/chi-luong?period=${PERIOD}&kind=advance&employeeId=${ids[code]}`)).items as { amount: number }[]);

  async function balance(account: string, employee: string) {
    const rows = await db.selectFrom('ledger_lines').select(['debit', 'credit', 'dims']).where('tenant_id', '=', tenantId).where('account_code', '=', account).execute();
    return rows.filter((r) => (r.dims as Record<string, string> | null)?.employee === employee)
      .reduce((a, r) => a + Math.round(Number(r.debit) * 100) - Math.round(Number(r.credit) * 100), 0) / 100;
  }

  /** role: 'staff' (chưa giao vị trí) hoặc một / nhiều vị trí (vai trò nền) giao toàn đơn vị. */
  async function user(email: string, role: string | string[]): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    for (const v of [role].flat().filter((x) => x !== 'staff')) { const g = await ganViTri(ctx, String(u.body.data.id), v); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function employee(code: string, over: Record<string, unknown>, baseSalary: number) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [],
      bankAccount: `0000${code}`, bankName: 'Ngân hàng thử', ...over,
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate: '2026-01-01', baseSalary })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    ids[code] = e.id;
    return { employee: e, contractId: c.id as string };
  }
  const profile = async (code: string) => ok(await req(ctx, 'GET', `${M}/nhan-vien/${ids[code]}`));
  /** Sửa số tài khoản ở hồ sơ (gửi cả hồ sơ như màn NSU02). */
  async function editBank(who: TestCtx, code: string, bankAccount: string | null) {
    const p = await profile(code);
    return req(who, 'POST', `${M}/nhan-vien`, {
      id: p.id, version: p.version, code: p.code, fullName: p.fullName, branchCode: p.branchCode, hireDate: p.hireDate, wageRegion: p.wageRegion,
      status: p.status, dependents: [], bankAccount, bankName: p.bankName,
    });
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g0307', trx as never); });
    app = await buildApp();
    kt = await user('kt-g0307@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-a-g0307@ketoan.local', KTT_KIEM_LUONG);
    ktt2 = await user('ktt-b-g0307@ketoan.local', KTT_KIEM_LUONG);
    expect((await call(ctx, 'PUT', '/api/v1/posting/reasons/NS-CHI-LUONG', { name: 'Chi lương, tạm ứng lương', kind: 'journal', debitAccount: PAYABLE, creditAccount: '1111' })).status).toBe(200);
    await setting('reason_salary_payment', 'NS-CHI-LUONG');
    await employee('NV301', {}, 26_000_000);
    await employee('NV302', {}, 26_000_000);
    const left = await employee('NV303', {}, 13_000_000);
    await employee('NV304', { bankAccount: null, bankName: null }, 26_000_000);
    // NV303 có hồ sơ nghỉ việc đã duyệt (dữ liệu giả, ghi thẳng bảng module trên CSDL test)
    await db.transaction().execute(async (trx) => {
      await sql`SET LOCAL ROLE NONE`.execute(trx);
      await sql`INSERT INTO mod_nhan_su.terminations (tenant_id, employee_id, contract_id, branch_code, reason, request_date, last_day, basis, pay_deadline,
                 status, approved_by, approved_at, created_by, updated_by)
                VALUES (${tenantId}, ${left.employee.id}::bigint, ${left.contractId}::bigint, 'CN01', 'resign', '2026-11-01', '2026-11-30', 'Đơn xin nghỉ (thử)',
                 '2026-12-20', 'approved', 'test', now(), 'test', 'test')`.execute(trx);
    });
    ok(await req(ctx, 'POST', `${M}/bang-cong`, { period: PERIOD, branchCode: 'CN01', standardDays: 26 }));
  });

  it('G07: trần tạm ứng = 10 công đã làm × 1.000.000 — 8.000.000 được, thêm 3.000.000 bị chặn; ghi sổ Nợ 334 theo nhân viên', async () => {
    // [2026-12-21 08:17 PM khanhtd] PHASE-044 — G07 / NT-NS-001: trần mặc định 5.000.000 mỗi người mỗi kỳ, sửa được ở cài đặt (kế toán trả lời 21/12) (đóng góp)
    const cap = await req(kt, 'POST', `${M}/tam-ung`, { employeeId: ids.NV301, period: PERIOD, payDate: PAY_DAY, amount: 8_000_000 });
    expect([cap.statusCode, findings(cap)]).toEqual([400, ['NS_CHI_ADV_OVER_MAX']]);
    expect(cap.json().error!.message).toContain('còn tạm ứng được 5000000');
    await setting('advance_max', 10_000_000);
    const a = ok(await req(kt, 'POST', `${M}/tam-ung`, { employeeId: ids.NV301, period: PERIOD, payDate: PAY_DAY, amount: 8_000_000 }));
    expect([a.kind, a.amount, a.method]).toEqual(['advance', 8_000_000, 'bank']);
    expect(await balance(PAYABLE, 'NV301')).toBe(8_000_000);
    const over = await req(kt, 'POST', `${M}/tam-ung`, { employeeId: ids.NV301, period: PERIOD, payDate: PAY_DAY, amount: 3_000_000 });
    expect(over.statusCode).toBe(400);
    expect(findings(over)).toEqual(['NS_CHI_ADV_OVER_WORKED']);
    expect(over.json().error!.message).toContain('còn tạm ứng được 2000000');
    expect(ok(await req(kt, 'POST', `${M}/tam-ung`, { employeeId: ids.NV301, period: PERIOD, payDate: PAY_DAY, amount: 2_000_000 })).amount).toBe(2_000_000);
  });

  it('G07: tạm ứng nhiều người — một dòng sai (nghỉ việc đã duyệt, thiếu số tài khoản) thì không lập phiếu nào; sửa xong lập đủ', async () => {
    const body = { branchCode: 'CN01', period: PERIOD, payDate: PAY_DAY, items: [
      { employeeId: ids.NV302, amount: 5_000_000 }, { employeeId: ids.NV303, amount: 1_000_000 }, { employeeId: ids.NV304, amount: 1_000_000 },
    ] };
    const bad = await req(kt, 'POST', `${M}/tam-ung-nhieu`, body);
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error!.details!.findings!.map((f) => [f.field, f.code])).toEqual([
      ['items[1].employeeId', 'NS_CHI_TERMINATED'], ['items[2].employeeId', 'NS_CHI_BANK_MISSING'],
    ]);
    expect(await advances('NV302')).toEqual([]);
    // Bỏ người nghỉ việc; người chưa có số tài khoản chi tiền mặt (ngoại lệ) → lập hai phiếu
    const cash = await req(kt, 'POST', `${M}/tam-ung`, { employeeId: ids.NV304, period: PERIOD, payDate: PAY_DAY, amount: 1_000_000, method: 'cash' });
    expect(ok(cash).method).toBe('cash');
    const many = ok(await req(kt, 'POST', `${M}/tam-ung-nhieu`, { ...body, items: [body.items[0]] }));
    expect([many.count, many.total]).toEqual([1, 5_000_000]);
    expect(await balance(PAYABLE, 'NV302')).toBe(5_000_000);
  });

  it('G07: người không thuộc chi nhánh của bảng tạm ứng, hai dòng cùng người → chặn', async () => {
    const other = await req(kt, 'POST', `${M}/tam-ung-nhieu`, { branchCode: 'CN02', period: PERIOD, payDate: PAY_DAY, items: [{ employeeId: ids.NV302, amount: 1 }] });
    expect(findings(other)).toContain('NS_CHI_ADV_BRANCH');
    const dup = await req(kt, 'POST', `${M}/tam-ung-nhieu`, { branchCode: 'CN01', period: PERIOD, payDate: PAY_DAY,
      items: [{ employeeId: ids.NV302, amount: 1 }, { employeeId: ids.NV302, amount: 1 }] });
    expect(findings(dup)).toEqual(['NS_CHI_ADV_DUP']);
  });

  it('G07: kỳ chưa có bảng công → NS_CHI_ADV_NO_TIMESHEET', async () => {
    const r = await req(kt, 'POST', `${M}/tam-ung`, { employeeId: ids.NV301, period: '2026-10', payDate: '2026-10-15', amount: 1_000 });
    expect(findings(r)).toEqual(['NS_CHI_ADV_NO_TIMESHEET']);
  });

  // [2026-12-21 08:17 PM khanhtd] PHASE-044 — G07 / NT-NS-001: chưa có bảng công thì trần theo công nhập tay ở bảng lương nháp (đóng góp)
  it('G07: kỳ chưa có bảng công, bảng lương nháp nhập tay 5 công → trần 5 × 1.000.000; người chưa nhập công vẫn bị chặn', async () => {
    const run = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: '2026-10', branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    const adv = (code: string, amount: number) => req(kt, 'POST', `${M}/tam-ung`, { employeeId: ids[code], period: '2026-10', payDate: '2026-10-15', amount });
    expect(findings(await adv('NV301', 1_000))).toEqual(['NS_CHI_ADV_NO_TIMESHEET']); // bảng mới lập, chưa ai nhập công
    ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: 26, policy: POLICY, lines: [{ employeeId: ids.NV301, paidDays: 5 }, { employeeId: ids.NV302, paidDays: 26 }] }));
    expect(findings(await adv('NV301', 5_000_001))).toEqual(['NS_CHI_ADV_OVER_WORKED']);
    expect(ok(await adv('NV301', 5_000_000)).amount).toBe(5_000_000);
    await setting('advance_max', 20_000_000);
    // Công nhập là cả tháng (26): ngày 15/10 chỉ tính 13 ngày làm việc đã qua (trừ Chủ nhật 04, 11)
    expect(findings(await adv('NV302', 13_000_001))).toEqual(['NS_CHI_ADV_OVER_WORKED']);
    expect(ok(await adv('NV302', 13_000_000)).amount).toBe(13_000_000);
    await setting('advance_max', 10_000_000);
  });

  it('G03: sửa số tài khoản → yêu cầu chờ duyệt, hồ sơ giữ số cũ; gửi lần hai khi còn chờ → NS_STK_PENDING; kế toán không duyệt được', async () => {
    const r = ok(await editBank(kt, 'NV301', '9999NV301'));
    expect(r.bankChange).toMatchObject({ status: 'submitted', oldAccount: '0000NV301', newAccount: '9999NV301' });
    expect(r.warnings.map((w: Finding) => w.code)).toContain('NS_STK_SUBMITTED');
    expect((await profile('NV301')).bankAccount).toBe('0000NV301');
    const again = await editBank(kt, 'NV301', '8888NV301');
    expect(findings(again)).toEqual(['NS_STK_PENDING']);
    const ch = r.bankChange;
    expect((await req(kt, 'POST', `${M}/so-tai-khoan/${ch.id}/duyet`, { version: ch.version })).statusCode).toBe(403);
  });

  it('G03: người gửi không tự duyệt (NS_STK_SOD); người khác duyệt → hồ sơ đổi số, ngày đổi = hôm nay; chi chuyển khoản cùng ngày bị chặn', async () => {
    const r = ok(await editBank(ktt, 'NV302', '7777NV302'));
    const ch = r.bankChange;
    const self = await req(ktt, 'POST', `${M}/so-tai-khoan/${ch.id}/duyet`, { version: ch.version });
    expect(self.statusCode).toBe(403);
    expect(self.json().error!.message).toContain('NS_STK_SOD');
    const done = ok(await req(ktt2, 'POST', `${M}/so-tai-khoan/${ch.id}/duyet`, { version: ch.version }));
    expect(done.status).toBe('approved');
    const p = await profile('NV302');
    expect([p.bankAccount, p.bankChangedOn]).toEqual(['7777NV302', vnToday()]);
    // Chi chuyển khoản hôm nay vào số vừa đổi → chặn; tiền mặt được; hạ số ngày chặn về 0 → chuyển khoản được
    const today = vnToday();
    const held = await req(kt, 'POST', `${M}/tam-ung`, { employeeId: ids.NV302, period: PERIOD, payDate: today, amount: 1_000 });
    expect(findings(held)).toEqual(['NS_CHI_BANK_HOLD']);
    expect(ok(await req(kt, 'POST', `${M}/tam-ung`, { employeeId: ids.NV302, period: PERIOD, payDate: today, amount: 1_000, method: 'cash' })).method).toBe('cash');
    await setting('bank_change_hold_days', 0);
    expect(ok(await req(kt, 'POST', `${M}/tam-ung`, { employeeId: ids.NV302, period: PERIOD, payDate: today, amount: 1_000 })).method).toBe('bank');
    await setting('bank_change_hold_days', 1);
  });

  it('G03: từ chối cần lý do, hồ sơ giữ số cũ; huỷ yêu cầu của chính mình; lịch sử đổi còn đủ', async () => {
    const ch = ok(await editBank(kt, 'NV304', '5555NV304')).bankChange; // thêm số tài khoản sau khi tạo hồ sơ cũng là đổi
    expect((await req(ktt, 'POST', `${M}/so-tai-khoan/${ch.id}/tu-choi`, { version: ch.version })).statusCode).toBe(400);
    expect(ok(await req(ktt, 'POST', `${M}/so-tai-khoan/${ch.id}/tu-choi`, { version: ch.version, reason: 'Sai tên chủ tài khoản' })).status).toBe('rejected');
    expect((await profile('NV304')).bankAccount).toBeNull();
    const ch2 = ok(await editBank(kt, 'NV304', '6666NV304')).bankChange;
    expect(ok(await req(kt, 'POST', `${M}/so-tai-khoan/${ch2.id}/huy`, { version: ch2.version, reason: 'Gửi nhầm' })).status).toBe('cancelled');
    const hist = ok(await req(ctx, 'GET', `${M}/so-tai-khoan?employeeId=${ids.NV304}`));
    expect(hist.items.map((x: { status: string }) => x.status)).toEqual(['cancelled', 'rejected']);
    const pending = ok(await req(ctx, 'GET', `${M}/so-tai-khoan?status=submitted`));
    expect(pending.items.map((x: { employeeCode: string }) => x.employeeCode)).toEqual(['NV301']);
  });

});
