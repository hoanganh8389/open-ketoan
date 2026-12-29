/**
 * PHASE-044 G24 (NT-NS-010) — module nhan-su: phiếu nộp đoàn phí tách khỏi phiếu nộp KPCĐ; báo cáo chi phí nhân sự / doanh thu (doanh thu đọc
 * từ sổ qua cổng ledger.query) — trên CSDL test. Dữ liệu giả: CN01 NV951 (đoàn viên) lương 10.000.000, NV952 6.000.000, kỳ 2027-01; một chứng từ
 * bán hàng mẫu của CN01 trong tháng.
 */
// [2026-12-18 10:00 AM khanhtd] PHASE-044 — G24 / NT-NS-010: test tách phiếu đoàn phí, chi phí nhân sự / doanh thu (đóng góp)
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
import { call, ganViTri, saleDoc, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/nhan-su/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.dimensions', 'bizcity_read.partners'];
const M = '/api/v1/m/nhan-su';
const PAYABLE = '33411';
const BANK = '11210005';

type Finding = { code: string; field: string; level: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };
const REASONS: [string, Record<string, unknown>][] = [
  ['NS-DOAN-PHI', { name: 'Trừ đoàn phí vào lương', kind: 'journal', debitAccount: PAYABLE, creditAccount: '3382' }],
  ['NS-NOP-KPCD', { name: 'Nộp KPCĐ', kind: 'journal', debitAccount: '3382', creditAccount: BANK }],
  ['NS-NOP-DP', { name: 'Nộp đoàn phí', kind: 'journal', debitAccount: '3382', creditAccount: BANK }],
];
const SETTINGS: Record<string, unknown> = {
  remit_insurance: 'BHXH-G24', remit_union: 'CDCS-G24', remit_tax: 'CQT-G24', reason_union_fee: 'NS-DOAN-PHI', reason_pay_kpcd: 'NS-NOP-KPCD',
};

describe.skipIf(!HAS)('PHASE-044 G24 — phiếu nộp đoàn phí, chi phí nhân sự / doanh thu', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán
  let ktt: TestCtx; // kế toán trưởng
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  let run: Record<string, any>;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g24-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);

  async function user(email: string, ...viTri: string[]): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    for (const v of viTri) { const g = await ganViTri(ctx, String(u.body.data.id), v); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function employee(code: string, baseSalary: number, unionMember: boolean) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [], unionMember,
      bankAccount: `0000${code}`, bankName: 'Ngân hàng thử',
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate: '2026-01-01', baseSalary })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g24', trx as never); });
    app = await buildApp();
    kt = await user('kt-g24@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-g24@ketoan.local', VI_TRI.keToanTruong);
    for (const code of ['BHXH-G24', 'CDCS-G24', 'CDDP-G24', 'CQT-G24']) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [code, body] of REASONS) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status, code).toBe(200);
    for (const [name, value] of Object.entries(SETTINGS)) {
      ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
    }
    await employee('NV951', 10_000_000, true);
    await employee('NV952', 6_000_000, false);
    let s = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: '2027-01', branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    s = ok(await req(kt, 'POST', `${M}/bang-luong/${s.id}/gui-duyet`, { version: s.version }));
    s = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/duyet`, { version: s.version }));
    run = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/ghi-so`, { version: s.version }));
  });

  const due = async () => ok(await req(kt, 'GET', `${M}/bang-luong/${run.id}/con-phai-chi`));
  const row = (d: Record<string, any>, kind: string) => d.remit.find((x: any) => x.kind === kind);

  it('số phải nộp tách hai dòng: KPCĐ = phần doanh nghiệp, đoàn phí = đoàn phí đã trừ lương (NT-NS-010 #1)', async () => {
    const d = await due();
    expect(d.remit.map((x: any) => x.kind)).toEqual(['bhxh', 'bhyt', 'bhtn', 'kpcd', 'union_fee', 'pit']);
    expect(row(d, 'union_fee')).toMatchObject({ label: 'Nộp đoàn phí', total: Number(run.totals.unionFee), paid: 0 });
    expect(Number(run.totals.unionFee)).toBe(100_000); // 1% × 10.000.000 của đoàn viên NV951
    const employerKpcd = Math.round(run.lines.reduce((t: number, l: any) => t + Math.round(l.result.employerIns.kpcd * 100), 0)) / 100;
    expect(employerKpcd).toBeGreaterThan(0);
    expect(row(d, 'kpcd').total).toBe(employerKpcd); // không còn gộp đoàn phí
  });

  it('nộp đoàn phí: chưa khai lý do riêng thì chặn; khai rồi thì phiếu NOP-DP riêng, nơi nhận riêng, Nợ 3382 / Có tiền; KPCĐ không đổi; vượt → NS_CHI_OVERPAID (#2, #3, #5)', async () => {
    const before = row(await due(), 'kpcd');
    // [2026-12-21 08:17 PM khanhtd] PHASE-044 — G24 / NT-NS-010: đoàn phí có lý do và phiếu riêng, nơi nhận khai riêng được (kế toán trả lời 21/12) (đóng góp)
    const set = async (name: string, value: string) => ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
    expect(findings(await req(kt, 'POST', `${M}/bang-luong/${run.id}/nop`, { kind: 'union_fee', payDate: '2027-02-05' }))).toEqual(['NS_CHI_REASON_MISSING']);
    await set('reason_pay_union_fee', 'NS-NOP-DP');
    const first = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/nop`, { kind: 'union_fee', payDate: '2027-02-05', amount: 40_000 }));
    expect([first.partnerCode, first.reasonCode]).toEqual(['CDCS-G24', 'NS-NOP-DP']); // chưa khai nơi nhận riêng: như KPCĐ
    await set('remit_union_fee', 'CDDP-G24');
    const over = await req(kt, 'POST', `${M}/bang-luong/${run.id}/nop`, { kind: 'union_fee', payDate: '2027-02-05', amount: 150_000 });
    expect(findings(over)).toEqual(['NS_CHI_OVERPAID']);
    const p = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/nop`, { kind: 'union_fee', payDate: '2027-02-05' }));
    expect(p).toMatchObject({ kind: 'union_fee', amount: 60_000, reasonCode: 'NS-NOP-DP', partnerCode: 'CDDP-G24' });
    expect(String(p.docNo)).toMatch(/^NOP-DP-2027-01/);
    // Trong đơn vị thử chỉ hai phiếu nộp đoàn phí chạm tài khoản ngân hàng và bên Nợ 3382.
    const sum = async (account: string, side: 'debit' | 'credit') => (await db.selectFrom('ledger_lines').select([side]).where('tenant_id', '=', tenantId as never)
      .where('account_code', '=', account).execute()).reduce((a, r) => a + Number((r as Record<string, unknown>)[side]), 0);
    expect([await sum(BANK, 'credit'), await sum('3382', 'debit')]).toEqual([100_000, 100_000]);
    const after = await due();
    expect(row(after, 'union_fee')).toMatchObject({ paid: 100_000, due: 0 });
    expect(row(after, 'kpcd')).toMatchObject({ paid: before.paid, due: before.due });
  });

  it('chi phí nhân sự / doanh thu: chưa khai tài khoản → doanh thu trống; khai 511 → doanh thu Có theo chi nhánh, tỉ lệ (#6, #7, #9)', async () => {
    const url = `${M}/bao-cao/chi-phi-nhan-su?period=2027-01`;
    const a = ok(await req(kt, 'GET', url));
    const cn = a.rows.find((r: any) => r.branchCode === 'CN01');
    expect(cn).toMatchObject({ employees: 2, revenue: null, netRevenue: null, ratio: null });
    expect(cn.staffCost).toBe(Math.round((Number(run.totals.gross) + Number(run.totals.employerIns)) * 100) / 100);
    expect(a.totals.netRevenue).toBeNull();

    const sale = await call(ctx, 'POST', '/api/v1/documents', saleDoc({ docKey: 'pos:CN01:G24-1', docNo: 'G24-1', docDate: '2027-01-10', invoice: { no: '0002401', serial: 'C27TAA', form: '1', date: '2027-01-10' } }));
    expect(sale.body.data?.status, JSON.stringify(sale.body).slice(0, 400)).toBe('posted');
    ok(await req(ctx, 'PUT', '/api/v1/settings/values/bizcity.nhan_su.revenue_accounts', { value: '511, x9', reason: 'Cài đặt thử' }));
    const b = ok(await req(kt, 'GET', url));
    expect(b).toMatchObject({ revenueAccounts: ['511'], invalidAccounts: ['x9'] });
    const cn2 = b.rows.find((r: any) => r.branchCode === 'CN01');
    expect(cn2).toMatchObject({ revenue: 185_185, deductions: 0, netRevenue: 185_185 });
    expect(cn2.ratio).toBe(Math.round((cn2.staffCost / 185_185) * 10000) / 100);
    // tháng khác: không có bảng đã ghi sổ, không có doanh thu
    expect(ok(await req(kt, 'GET', `${M}/bao-cao/chi-phi-nhan-su?period=2027-03`)).rows).toEqual([]);
  });
});
