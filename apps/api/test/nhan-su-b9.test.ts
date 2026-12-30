/**
 * PHASE-044 B9 — module nhan-su: thuế TNCN người không cư trú (20%), vãng lai HĐLĐ dưới 3 tháng (10%, cam kết), bảng kê quý,
 * quyết toán năm thay người uỷ quyền, ghi sổ thiếu / thừa và bù trừ vào bảng lương kỳ sau — trên CSDL test.
 * Dữ liệu giả: chi nhánh CN01; NV901 cư trú 18.200.000; NV902 không cư trú 30.000.000; NV903 HĐ 01/12/2026–31/01/2027 6.000.000.
 * Lý do và tài khoản là cấu hình của đơn vị thử.
 */
// [2026-12-13 06:20 PM khanhtd] PHASE-044 — B9 (S044-11): test tích hợp thuế TNCN, bảng kê, quyết toán năm trên CSDL test (đóng góp)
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
const PAYABLE = '33411';
const BANK = '11210005';

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };
const REMIT = { insurance: 'BHXH-B9', union: 'CDCS-B9', tax: 'CQT-B9' };
const REASONS: [string, Record<string, unknown>][] = [
  ['NS-DOAN-PHI', { name: 'Trừ đoàn phí vào lương', kind: 'journal', debitAccount: PAYABLE, creditAccount: '3382' }],
  ['NS-CHI-LUONG', { name: 'Chi lương chuyển khoản', kind: 'journal', debitAccount: PAYABLE, creditAccount: BANK }],
  ['NS-QT-THIEU', { name: 'Thu thuế TNCN thiếu khi quyết toán', kind: 'journal', debitAccount: PAYABLE, creditAccount: '3335' }],
  ['NS-QT-HOAN', { name: 'Hoàn thuế TNCN thừa khi quyết toán', kind: 'journal', debitAccount: '3335', creditAccount: PAYABLE }],
];
const SETTINGS: Record<string, unknown> = {
  remit_insurance: REMIT.insurance, remit_union: REMIT.union, remit_tax: REMIT.tax, reason_union_fee: 'NS-DOAN-PHI', reason_salary_payment: 'NS-CHI-LUONG',
  reason_pit_settle_due: 'NS-QT-THIEU',
};

describe.skipIf(!HAS)('PHASE-044 B9 — thuế TNCN, bảng kê, quyết toán năm', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán
  let ktt: TestCtx; // kế toán trưởng
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const ids: Record<string, string> = {};
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-b9-${++k}-${Date.now()}` }) },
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
  const lineOf = (r: Record<string, any>, code: string) => r.lines.find((l: any) => l.employeeCode === code);
  const taxYear = (code: string, year: number, commitment: boolean, authorized: boolean, version?: number | null) =>
    req(kt, 'POST', `${M}/thue-nam`, { employeeId: ids[code], year, commitment, authorized, version: version ?? null });
  let runs: Record<string, any> = {};
  let qt: Record<string, any>;

  async function balance(account: string, employee?: string) {
    const rows = await db.selectFrom('ledger_lines').select(['debit', 'credit', 'dims']).where('tenant_id', '=', tenantId).where('account_code', '=', account).execute();
    return rows.filter((r) => !employee || (r.dims as Record<string, string> | null)?.employee === employee)
      .reduce((a, r) => a + Math.round(Number(r.debit) * 100) - Math.round(Number(r.credit) * 100), 0) / 100;
  }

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

  async function employee(code: string, over: Record<string, unknown>, contract: Record<string, unknown>) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [], bankAccount: `0000${code}`, bankName: 'Ngân hàng thử', costGroup: 'selling', ...over,
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate: '2026-01-01', ...contract })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    ids[code] = e.id;
  }

  async function postSalary(period: string) {
    let r = ok(await req(kt, 'POST', `${M}/bang-luong`, { period, branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    r = ok(await req(kt, 'POST', `${M}/bang-luong/${r.id}/gui-duyet`, { version: r.version }));
    r = ok(await req(ktt, 'POST', `${M}/bang-luong/${r.id}/duyet`, { version: r.version }));
    r = ok(await req(ktt, 'POST', `${M}/bang-luong/${r.id}/ghi-so`, { version: r.version }));
    expect(r.status).toBe('posted');
    runs[period] = r;
    return r;
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-b9', trx as never); });
    app = await buildApp();
    kt = await user('kt-b9@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-b9@ketoan.local', VI_TRI.keToanTruong);
    for (const code of Object.values(REMIT)) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [code, body] of REASONS) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status, code).toBe(200);
    for (const [name, value] of Object.entries(SETTINGS)) await setting(name, value);
    await employee('NV901', {}, { baseSalary: 18_200_000 });
    await employee('NV902', { taxResident: false }, { baseSalary: 30_000_000 });
    await employee('NV903', { hireDate: '2026-12-01' }, { kind: 'fixed_term', startDate: '2026-12-01', endDate: '2027-01-31', baseSalary: 6_000_000 });
  });

  it('tháng 11: không cư trú 20% trên thu nhập chịu thuế, không giảm trừ', async () => {
    const r = await postSalary('2026-11');
    const nr = lineOf(r, 'NV902').result;
    expect([nr.taxMethod, nr.deductions, nr.pit]).toEqual(['non_resident', { self: 0, dependents: 0, insurance: 0 }, Math.round(nr.taxableIncome * 0.2)]);
    expect(lineOf(r, 'NV901').result.taxMethod).toBe('progressive');
    expect(lineOf(r, 'NV903')).toBeUndefined();
  });

  it('tháng 12: HĐLĐ dưới 3 tháng khấu trừ vãng lai 10%; cam kết của năm → không khấu trừ', async () => {
    let r = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: '2026-12', branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    const cs = lineOf(r, 'NV903').result;
    expect([cs.taxMethod, cs.gross, cs.pit]).toEqual(['casual', 6_000_000, 600_000]);
    ok(await taxYear('NV903', 2026, true, false));
    r = ok(await req(kt, 'POST', `${M}/bang-luong/${r.id}/tinh`, { version: r.version, standardDays: 26, policy: POLICY, lines: [] }));
    expect(lineOf(r, 'NV903').result.pit).toBe(0);
    const list = ok(await req(kt, 'GET', `${M}/thue-nam?year=2026`));
    const row = list.items.find((x: any) => x.employeeCode === 'NV903');
    ok(await taxYear('NV903', 2026, false, false, row.version));
    r = ok(await req(kt, 'POST', `${M}/bang-luong/${r.id}/tinh`, { version: r.version, standardDays: 26, policy: POLICY, lines: [] }));
    expect(lineOf(r, 'NV903').result.pit).toBe(600_000);
    r = ok(await req(kt, 'POST', `${M}/bang-luong/${r.id}/gui-duyet`, { version: r.version }));
    r = ok(await req(ktt, 'POST', `${M}/bang-luong/${r.id}/duyet`, { version: r.version }));
    runs['2026-12'] = ok(await req(ktt, 'POST', `${M}/bang-luong/${r.id}/ghi-so`, { version: r.version }));
  });

  it('NS_QT_AUTH_NON_RESIDENT: người không cư trú không uỷ quyền quyết toán được; NV901 uỷ quyền', async () => {
    const r = await taxYear('NV902', 2026, false, true);
    expect(r.statusCode).toBe(400);
    expect(findings(r)).toEqual(['NS_QT_AUTH_NON_RESIDENT']);
    ok(await taxYear('NV901', 2026, false, true));
  });

  it('bảng kê quý 4: tổng thuế = Σ thuế đã khấu trừ các bảng đã ghi sổ, tách theo cách khấu trừ', async () => {
    const b = ok(await req(kt, 'GET', `${M}/thue-tncn/bang-ke?period=2026-Q4`));
    const pit = ['2026-11', '2026-12'].flatMap((p) => runs[p].lines.map((l: any) => l.result.pit)).reduce((a: number, x: number) => a + x, 0);
    expect(b.summary.pit).toBe(pit);
    expect([b.summary.people, b.summary.byMethod.casual.pit, b.summary.byMethod.non_resident.people]).toEqual([3, 600_000, 1]);
    expect((await req(kt, 'GET', `${M}/thue-tncn/bang-ke?period=2026-Q5`)).statusCode).toBe(400);
  });

  it('quyết toán 2026: chỉ NV901 quyết toán thay; thuế năm 0 → hoàn toàn bộ số đã khấu trừ; lập trùng năm → NS_QT_EXISTS', async () => {
    qt = ok(await req(kt, 'POST', `${M}/quyet-toan`, { year: 2026, applyPeriod: '2027-01', settleDate: '2027-01-20' }));
    const a = lineOf(qt, 'NV901');
    const withheld = lineOf(runs['2026-11'], 'NV901').result.pit + lineOf(runs['2026-12'], 'NV901').result.pit;
    expect([a.eligible, a.selfDeduction, a.annualTax, a.withheld, a.diff]).toEqual([true, 12 * 15_500_000, 0, withheld, -withheld]);
    expect(lineOf(qt, 'NV902').eligible).toBe(false);
    expect(lineOf(qt, 'NV903').reasons.length).toBeGreaterThan(0);
    expect(qt.totals).toMatchObject({ people: 3, eligible: 1, refund: withheld, due: 0 });
    const dup = await req(kt, 'POST', `${M}/quyet-toan`, { year: 2026, applyPeriod: '2027-02', settleDate: '2027-02-20' });
    expect(findings(dup)).toEqual(['NS_QT_EXISTS']);
    expect(findings(await req(kt, 'POST', `${M}/quyet-toan`, { year: 2025, applyPeriod: '2025-12', settleDate: '2025-12-31' }))).toEqual(['NS_QT_APPLY_PERIOD', 'NS_QT_DATE']);
  });

  it('ghi sổ: kế toán không có quyền; thiếu lý do hoàn → NS_QT_REASON_MISSING; uỷ quyền đổi sau lần tính → NS_QT_STALE', async () => {
    expect((await req(kt, 'POST', `${M}/quyet-toan/${qt.id}/ghi-so`, { version: qt.version })).statusCode).toBe(403);
    const r = await req(ktt, 'POST', `${M}/quyet-toan/${qt.id}/ghi-so`, { version: qt.version });
    expect(findings(r)).toEqual(['NS_QT_REASON_MISSING']);
    await setting('reason_pit_settle_refund', 'NS-QT-HOAN');
    const list = ok(await req(kt, 'GET', `${M}/thue-nam?year=2026`));
    const row = list.items.find((x: any) => x.employeeCode === 'NV901');
    ok(await taxYear('NV901', 2026, false, false, row.version));
    expect(findings(await req(ktt, 'POST', `${M}/quyet-toan/${qt.id}/ghi-so`, { version: qt.version }))).toEqual(['NS_QT_STALE']);
    ok(await taxYear('NV901', 2026, false, true, row.version + 1));
  });

  it('ghi sổ: Nợ 3335 / Có 33411 của NV901 đúng số hoàn; bảng lương 01/2027 phải chi thêm, thuế phải nộp bớt đi', async () => {
    const p3335 = await balance('3335');
    const p334 = await balance(PAYABLE, 'NV901');
    qt = ok(await req(ktt, 'POST', `${M}/quyet-toan/${qt.id}/ghi-so`, { version: qt.version }));
    const refund = -lineOf(qt, 'NV901').diff;
    expect(qt.status).toBe('posted');
    expect(await balance('3335')).toBe(p3335 + refund);
    expect(await balance(PAYABLE, 'NV901')).toBe(p334 - refund);
    const jan = await postSalary('2027-01');
    const due = ok(await req(ktt, 'GET', `${M}/bang-luong/${jan.id}/con-phai-chi`));
    const s = due.salary.find((x: any) => x.employeeId === ids.NV901);
    expect([s.settlement, s.due]).toEqual([-refund, lineOf(jan, 'NV901').result.net + refund]);
    const pit = due.remit.find((x: any) => x.kind === 'pit');
    expect(pit.total).toBe(jan.lines.reduce((a: number, l: any) => a + l.result.pit, 0) - refund);
  });

  it('bỏ ghi sổ sau khi đã chi lương kỳ bù trừ → NS_QT_APPLIED; huỷ phiếu chi rồi bỏ ghi sổ được, 3335 trở lại', async () => {
    const paid = await chiQuaLenh(runs['2027-01'].id, '2027-01-31', [ids.NV901!]);
    const r = await req(ktt, 'POST', `${M}/quyet-toan/${qt.id}/bo-ghi-so`, { version: qt.version, reason: 'Tính sai' });
    expect(r.statusCode).toBe(409);
    expect(findings(r)).toEqual(['NS_QT_APPLIED']);
    // G13: phiếu của lệnh chi không huỷ lẻ — ghi ngân hàng trả về (huỷ cả lệnh)
    ok(await req(ktt, 'POST', `${M}/lenh-chi/${paid.id}/tra-ve`, { version: paid.version, bouncedOn: '2027-01-31', reason: 'Chi nhầm' }));
    const before = await balance('3335');
    qt = ok(await req(ktt, 'POST', `${M}/quyet-toan/${qt.id}/bo-ghi-so`, { version: qt.version, reason: 'Tính sai' }));
    expect(qt.status).toBe('draft');
    expect(await balance('3335')).toBe(before + lineOf(qt, 'NV901').diff);
    const due = ok(await req(ktt, 'GET', `${M}/bang-luong/${runs['2027-01'].id}/con-phai-chi`));
    expect(due.salary.find((x: any) => x.employeeId === ids.NV901).settlement).toBe(0);
    qt = ok(await req(kt, 'POST', `${M}/quyet-toan/${qt.id}/huy`, { version: qt.version, reason: 'Lập lại' }));
    expect(qt.status).toBe('cancelled');
  });
});
