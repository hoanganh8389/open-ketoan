/**
 * PHASE-044 B10 — module nhan-su: hồ sơ nghỉ việc (thời hạn báo trước, phân tách nhiệm vụ, chấm dứt hợp đồng), bảng quyết toán nghỉ việc
 * (tiền phép chưa nghỉ, trợ cấp thôi việc, bồi thường), ghi sổ mỗi người một phiếu, chi, đóng hồ sơ — trên CSDL test.
 * Dữ liệu giả: chi nhánh CN01; NV951 HĐ 24 tháng 7.000.000 nghỉ 15/12/2026 (ví dụ §11.3); NV952 HĐ không thời hạn 10.000.000 từ 2020, không đóng BHTN.
 * Lý do và tài khoản là cấu hình của đơn vị thử.
 */
// [2026-12-14 02:10 PM khanhtd] PHASE-044 — B10 (S044-12): test tích hợp nghỉ việc, quyết toán nghỉ việc trên CSDL test (đóng góp)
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
const PAYABLE = '33411';
const BANK = '11210005';

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };
const REMIT = { insurance: 'BHXH-B10', union: 'CDCS-B10', tax: 'CQT-B10' };
const REASONS: [string, Record<string, unknown>][] = [
  ['NS-DOAN-PHI', { name: 'Trừ đoàn phí vào lương', kind: 'journal', debitAccount: PAYABLE, creditAccount: '3382' }],
  ['NS-CHI-LUONG', { name: 'Chi lương chuyển khoản', kind: 'journal', debitAccount: PAYABLE, creditAccount: BANK }],
  ['NS-NV-PHEP', { name: 'Tiền phép chưa nghỉ khi nghỉ việc', kind: 'journal', debitAccount: '64111', creditAccount: PAYABLE }],
  ['NS-NV-TCTV', { name: 'Trợ cấp thôi việc', kind: 'journal', debitAccount: '64111', creditAccount: PAYABLE }],
  ['NS-NV-TNCN', { name: 'Thuế TNCN ngoài bảng lương', kind: 'journal', debitAccount: PAYABLE, creditAccount: '3335' }],
];
const SETTINGS: Record<string, unknown> = {
  remit_insurance: REMIT.insurance, remit_union: REMIT.union, remit_tax: REMIT.tax, reason_union_fee: 'NS-DOAN-PHI', reason_salary_payment: 'NS-CHI-LUONG',
  reason_severance: 'NS-NV-TCTV', reason_bonus_pit: 'NS-NV-TNCN',
};

describe.skipIf(!HAS)('PHASE-044 B10 — nghỉ việc, quyết toán nghỉ việc', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán
  let ktt: TestCtx; // kế toán trưởng
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const ids: Record<string, string> = {};
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-b10-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  // [2026-12-16 01:56 PM khanhtd] PHASE-044 — G02: chi lương chỉ qua lệnh chi — kế toán lập, KTT duyệt cấp 1, chủ duyệt cấp 2, kế toán ghi đã chuyển (đóng góp)
  /** Chi lương còn phải chi của bảng qua lệnh chi đủ luồng (chỉ những người trong `only` nếu có); trả lệnh đã chuyển kèm phiếu. */
  async function chiQuaLenh(runId: string, payDate: string, only?: string[]) {
    const g = ok(await req(kt, 'GET', `${M}/bang-luong/${runId}/lenh-chi-goi-y?payDate=${payDate}`));
    const lines = g.lines.filter((l: any) => l.due > 0 && (!only || only.includes(l.employeeId))).map((l: any) => ({ employeeId: l.employeeId, amount: l.due }));
    let o = ok(await req(kt, 'POST', `${M}/bang-luong/${runId}/lenh-chi`, { payDate, lines }));
    for (const [verb, who] of [['gui-duyet', kt], ['duyet', ktt], ['duyet', ctx], ['da-chuyen', kt]] as const) {
      o = ok(await req(who, 'POST', `${M}/lenh-chi/${o.id}/${verb}`, { version: o.version }));
    }
    return o;
  }
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const setting = async (name: string, value: unknown) => ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
  const term = (who: TestCtx, t: Record<string, any>, verb: string, extra: Record<string, unknown> = {}) => req(who, 'POST', `${M}/nghi-viec/${t.id}/${verb}`, { version: t.version, ...extra });
  const settle = (who: TestCtx, t: Record<string, any>, verb: string, extra: Record<string, unknown> = {}) =>
    req(who, 'POST', `${M}/nghi-viec/quyet-toan/${t.run.id}/${verb}`, { version: t.run.version, ...extra });
  const terms: Record<string, Record<string, any>> = {};

  async function balance(account: string, employee?: string) {
    const rows = await db.selectFrom('ledger_lines').select(['debit', 'credit', 'dims']).where('tenant_id', '=', tenantId).where('account_code', '=', account).execute();
    return rows.filter((r) => !employee || (r.dims as Record<string, string> | null)?.employee === employee)
      .reduce((a, r) => a + Math.round(Number(r.debit) * 100) - Math.round(Number(r.credit) * 100), 0) / 100;
  }

  async function user(email: string, ...viTri: string[]): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    for (const v of viTri) { const g = await ganViTri(ctx, String(u.body.data.id), v); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function employee(code: string, hireDate: string, contract: Record<string, unknown>) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate, wageRegion: 1, status: 'official', dependents: [], bankAccount: `0000${code}`, bankName: 'Ngân hàng thử', costGroup: 'selling',
    })).employee;
    // Thư viện tham số của CSDL test có từ 2026: hợp đồng trong phần mềm bắt đầu 2026, ngày vào làm sớm hơn
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate: hireDate < '2026-01-01' ? '2026-01-01' : hireDate, ...contract })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    ids[code] = e.id;
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-b10', trx as never); });
    app = await buildApp();
    kt = await user('kt-b10@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-b10@ketoan.local', VI_TRI.keToanTruong, VI_TRI.keToanLuong); // duyệt + tự lập một hồ sơ (thử người lập không tự duyệt)
    for (const code of Object.values(REMIT)) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [code, body] of REASONS) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status, code).toBe(200);
    for (const [name, value] of Object.entries(SETTINGS)) await setting(name, value);
    await employee('NV951', '2025-01-01', { kind: 'fixed_term', endDate: '2026-12-31', baseSalary: 7_000_000 });
    await employee('NV952', '2020-01-01', { baseSalary: 10_000_000, insured: false });
    await employee('NV953', '2026-07-01', { kind: 'fixed_term', endDate: '2026-12-31', baseSalary: 6_000_000 });
    // NV951 còn 3 ngày phép (số dư đầu năm 2026)
    const p = ok(await req(kt, 'POST', `${M}/phieu-phep`, { year: 2026, employeeId: ids.NV951, days: 3, reason: 'Số dư phép đầu kỳ' }));
    ok(await req(ktt, 'POST', `${M}/phieu-phep/${p.id}/duyet`, { version: p.version }));
  });

  it('lập hồ sơ: báo trước đủ 30 ngày (HĐ 24 tháng) → hạn thanh toán 14 ngày làm việc; trùng hồ sơ → NS_NV_EXISTS', async () => {
    const t = ok(await req(kt, 'POST', `${M}/nghi-viec`, { employeeId: ids.NV951, reason: 'resign', requestDate: '2026-11-15', lastDay: '2026-12-15', basis: 'Đơn xin nghỉ ngày 15/11/2026' }));
    expect([t.status, t.payDeadline, t.earliestLastDay, t.findings]).toEqual(['draft', '2026-12-31', '2026-12-15', []]);
    expect(t.checklist.length).toBeGreaterThan(5);
    expect(t.suggest.leaveDays).toBe(3);
    terms.NV951 = t;
    const dup = await req(kt, 'POST', `${M}/nghi-viec`, { employeeId: ids.NV951, reason: 'mutual', requestDate: '2026-11-15', lastDay: '2026-12-15', basis: 'Thoả thuận' });
    expect([dup.statusCode, findings(dup)]).toEqual([409, ['NS_NV_EXISTS']]);
  });

  it('báo trước thiếu → cảnh báo NS_NV_NOTICE_SHORT; sửa thành thoả thuận thì hết cảnh báo', async () => {
    let t = ok(await req(kt, 'POST', `${M}/nghi-viec`, { employeeId: ids.NV952, reason: 'resign', requestDate: '2026-12-01', lastDay: '2026-12-05', basis: 'Đơn xin nghỉ' }));
    expect(t.findings.map((f: Finding) => f.code)).toEqual(['NS_NV_NOTICE_SHORT']);
    t = ok(await req(kt, 'POST', `${M}/nghi-viec/${t.id}`, { version: t.version, reason: 'mutual', requestDate: '2026-12-01', lastDay: '2026-12-05', basis: 'Biên bản thoả thuận chấm dứt HĐLĐ số 01' }));
    expect(t.findings).toEqual([]);
    terms.NV952 = t;
  });

  it('duyệt: kế toán không có quyền, người lập không tự duyệt; KTT duyệt → hợp đồng chấm dứt tại ngày làm việc cuối', async () => {
    expect((await term(kt, terms.NV951!, 'duyet')).statusCode).toBe(403);
    const own = ok(await req(ktt, 'POST', `${M}/nghi-viec`, { employeeId: ids.NV953, reason: 'contract_end', requestDate: '2026-12-01', lastDay: '2026-12-31', basis: 'Hết hạn HĐ' }));
    const sod = await term(ktt, own, 'duyet');
    expect([sod.statusCode, sod.json().error?.message]).toEqual([403, expect.stringContaining('NS_NV_SOD')]);
    expect(ok(await term(ktt, own, 'huy', { reason: 'Lập nhầm' })).status).toBe('cancelled');
    for (const c of ['NV951', 'NV952']) {
      terms[c] = ok(await term(ktt, terms[c]!, 'duyet'));
      expect(terms[c]!.status).toBe('approved');
    }
    const hd = ok(await req(ctx, 'GET', `${M}/hop-dong?employeeId=${ids.NV951}`));
    expect([hd.items[0].status, hd.items[0].endedOn]).toEqual(['terminated', '2026-12-15']);
  });

  it('quyết toán NV951 (ví dụ §11.3): tiền phép 807.692, không trợ cấp (đã đóng BHTN), thuế 0', async () => {
    // Sổ BHXH: đóng BHTN đủ 23 tháng (2025-01 → 2026-11) — người lập nhập theo sổ, gợi ý chỉ thấy hợp đồng trong phần mềm (11 tháng)
    expect(terms.NV951!.suggest.insuredMonths).toBe(11);
    let t = ok(await req(kt, 'POST', `${M}/nghi-viec/${terms.NV951!.id}/quyet-toan`, { insuredMonths: 23 }));
    const r = t.run.lines[0].result;
    expect([r.gross, r.pit, r.net, r.termination.leaveAmount, r.termination.severance.legal]).toEqual([807_692, 0, 807_692, 807_692, 0]);
    expect(r.termination.severance.reasons.join(' ')).toContain('BHTN');
    t = ok(await settle(kt, t, 'gui-duyet'));
    expect((await settle(kt, t, 'duyet')).statusCode).toBe(403);
    t = ok(await settle(ktt, t, 'duyet'));
    const miss = await settle(ktt, t, 'ghi-so');
    expect(findings(miss)).toEqual(['NS_NV_REASON_MISSING']);
    await setting('reason_term_leave', 'NS-NV-PHEP');
    t = ok(await settle(ktt, t, 'ghi-so'));
    expect(t.run.status).toBe('posted');
    expect(await balance(PAYABLE, 'NV951')).toBe(-807_692);
    terms.NV951 = t;
  });

  it('quyết toán NV952: thoả thuận, vào làm 2020, 83 tháng không đóng BHTN → 7 năm × 1/2 × 10.000.000 = 35.000.000 không tính thuế', async () => {
    const t = ok(await req(kt, 'POST', `${M}/nghi-viec/${terms.NV952!.id}/quyet-toan`, { leaveDays: 0 }));
    const r = t.run.lines[0].result;
    expect(r.termination.severance).toMatchObject({ eligible: true, serviceMonths: 83, countedMonths: 83, years: 7, avgSalary: 10_000_000, legal: 35_000_000 });
    expect([r.gross, r.taxableIncome, r.pit]).toEqual([35_000_000, 0, 0]);
    // Trả cao hơn luật 5.000.000 → phần vượt chịu thuế; khấu trừ lớn hơn số quyết toán → chặn
    const more = ok(await settle(kt, t, 'tinh', { severancePaid: 40_000_000 }));
    expect(more.run.lines[0].result.taxableIncome).toBe(5_000_000);
    const neg = await settle(kt, more, 'tinh', { severancePaid: 0, shortage: 100_000, note: 'Biên bản kiểm quỹ số 7' });
    expect(findings(neg)).toEqual(['NS_NV_NET_NEGATIVE']);
    terms.NV952 = more;
  });

  it('đóng hồ sơ: còn bàn giao, lương tháng chưa ghi sổ, quyết toán chưa chi → chặn; đủ thì đóng và ngừng dùng hồ sơ nhân viên', async () => {
    let t = ok(await req(kt, 'GET', `${M}/nghi-viec/${terms.NV951!.id}`));
    expect(findings(await term(ktt, t, 'dong')).sort()).toEqual(['NS_NV_CHECKLIST_OPEN', 'NS_NV_SALARY_OPEN', 'NS_NV_SETTLE_OPEN']);
    t = ok(await term(kt, t, 'ban-giao', { items: t.checklist.map((c: any) => ({ key: c.key, done: true, note: c.key === 'cash' ? 'Biên bản kiểm quỹ ca cuối số 12' : '' })) }));
    expect(t.checklistOpen).toBe(0);
    // Lương đến ngày nghỉ: bảng lương tháng 12 (NV951 không đủ 14 ngày công → không đóng BH)
    let s = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: '2026-12', branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    s = ok(await req(kt, 'POST', `${M}/bang-luong/${s.id}/gui-duyet`, { version: s.version }));
    s = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/duyet`, { version: s.version }));
    ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/ghi-so`, { version: s.version }));
    await chiQuaLenh(t.run.id, '2026-12-20');
    t = ok(await req(kt, 'GET', `${M}/nghi-viec/${t.id}`));
    expect(t.run.status).toBe('paid');
    expect(t.totalNet).toBe(t.salary.net + 807_692);
    t = ok(await term(ktt, t, 'dong'));
    expect(t.status).toBe('closed');
    const nv = ok(await req(ctx, 'GET', `${M}/nhan-vien/${ids.NV951}`));
    expect(nv.isActive).toBe(false);
  });
});
