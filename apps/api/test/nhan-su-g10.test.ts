// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * PHASE-044 G10 (NT-NS-007) — module nhan-su: mở khai bổ sung tờ khai 05/KK-TNCN quý đã nộp (bỏ ghi sổ được tới khi nộp bổ sung), đóng
 * không khai khi số không đổi, bảng 01/KHBS, đối chiếu 3335 — trên CSDL test. Dữ liệu giả: CN01 NV801 lương 40.000.000 (có thuế),
 * NV802 6.000.000, kỳ 2027-01; sau đó CN02 NV803 40.000.000 kỳ 2027-02 (làm số quý đổi).
 */
// [2026-12-18 08:24 AM khanhtd] PHASE-044 — G10 / NT-NS-007: test mở / đóng khai bổ sung, 01/KHBS, đối chiếu 3335 (đóng góp)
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
const Q = '2027-Q1';
const PAYABLE = '33411';
const BANK = '11210005';

type Finding = { code: string; field: string; level: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };
const REASONS: [string, Record<string, unknown>][] = [
  ['NS-DOAN-PHI', { name: 'Trừ đoàn phí vào lương', kind: 'journal', debitAccount: PAYABLE, creditAccount: '3382' }],
  ['NS-NOP-TNCN', { name: 'Nộp thuế TNCN', kind: 'journal', debitAccount: '3335', creditAccount: BANK }],
];
const SETTINGS: Record<string, unknown> = {
  remit_insurance: 'BHXH-G10', remit_union: 'CDCS-G10', remit_tax: 'CQT-G10', reason_union_fee: 'NS-DOAN-PHI', reason_pay_pit: 'NS-NOP-TNCN',
};

describe.skipIf(!HAS)('PHASE-044 G10 — mở khai bổ sung, đối chiếu 3335', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán: xem được, không ghi nhận nộp
  let ktt: TestCtx; // kế toán trưởng
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const runs: Record<string, Record<string, any>> = {};
  const decl: Record<string, any>[] = [];
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g10-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const view = async (who = kt) => ok(await req(who, 'GET', `${M}/thue-tncn/to-khai?period=${Q}`));
  const nop = (submittedDate: string, who = ktt) => req(who, 'POST', `${M}/thue-tncn/to-khai`, { period: Q, submittedDate, note: 'Thử' });
  const pitOf = (key: string) => Number(runs[key]!.totals.pit);

  async function user(email: string, role: string): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    if (role !== 'staff') { const g = await ganViTri(ctx, String(u.body.data.id), role); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function employee(code: string, branchCode: string, baseSalary: number) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode, hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [],
      bankAccount: `0000${code}`, bankName: 'Ngân hàng thử',
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate: '2026-01-01', baseSalary })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
  }

  async function postRun(key: string, period: string, branchCode: string) {
    let s = ok(await req(kt, 'POST', `${M}/bang-luong`, { period, branchCode, standardDays: 26, policy: POLICY }));
    s = ok(await req(kt, 'POST', `${M}/bang-luong/${s.id}/gui-duyet`, { version: s.version }));
    s = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/duyet`, { version: s.version }));
    runs[key] = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/ghi-so`, { version: s.version }));
  }
  const unpost = (key: string) => req(ctx, 'POST', `${M}/bang-luong/${runs[key]!.id}/bo-ghi-so`, { version: runs[key]!.version, reason: 'Sửa công' });

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g10', trx as never); });
    app = await buildApp();
    kt = await user('kt-g10@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-g10@ketoan.local', VI_TRI.keToanTruong);
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng thử CN02' })).status).toBeLessThan(300);
    for (const code of ['BHXH-G10', 'CDCS-G10', 'CQT-G10']) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [code, body] of REASONS) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status, code).toBe(200);
    for (const [name, value] of Object.entries(SETTINGS)) {
      ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
    }
    await employee('NV801', 'CN01', 40_000_000);
    await employee('NV802', 'CN01', 6_000_000);
    await employee('NV803', 'CN02', 40_000_000);
    await postRun('jan', '2027-01', 'CN01');
  });

  const mo = (period: string, reason: string, who = ktt) => req(who, 'POST', `${M}/thue-tncn/to-khai/mo-bo-sung`, { period, reason });
  const dong = (reason: string, who = ktt) => req(who, 'POST', `${M}/thue-tncn/to-khai/dong-bo-sung`, { period: Q, reason });
  async function repost(key: string) {
    let s = ok(await req(ctx, 'GET', `${M}/bang-luong/${runs[key]!.id}`));
    s = ok(await req(kt, 'POST', `${M}/bang-luong/${s.id}/gui-duyet`, { version: s.version }));
    s = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/duyet`, { version: s.version }));
    runs[key] = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/ghi-so`, { version: s.version }));
  }

  it('mở khai bổ sung: chỉ quyền duyệt thuế, bắt buộc lý do, chỉ quý đã nộp, mỗi quý một lần mở; đang mở thì không huỷ lần nộp', async () => {
    decl.push(ok(await nop('2027-04-20')));
    expect(findings(await unpost('jan'))).toEqual(['NS_TK_DA_NOP']);
    expect((await mo(Q, 'Sai lương tháng 1', kt)).statusCode).toBe(403);
    const blank = await mo(Q, ' ');
    expect([blank.statusCode, blank.json().error?.code]).toEqual([400, 'VALIDATION_ERROR']);
    expect(findings(await mo('2027-Q2', 'Thử'))).toEqual(['NS_TK_NOT_DECLARED']);
    const v = ok(await mo(Q, 'Sai lương tháng 1'));
    expect([v.opening?.status, v.opening?.reason, v.khbs]).toEqual(['open', 'Sai lương tháng 1', []]);
    expect(findings(await mo(Q, 'Lần hai'))).toEqual(['NS_TK_OPEN_EXISTS']);
    expect(findings(await req(ktt, 'POST', `${M}/thue-tncn/to-khai/${decl[0]!.id}/huy`, { version: decl[0]!.rowVersion, reason: 'Thử' }))).toEqual(['NS_TK_OPEN_EXISTS']);
  });

  it('số không đổi thì đóng không khai được, quý khoá lại; mở lại để sửa', async () => {
    const closed = ok(await dong('Kiểm lại thấy đúng'));
    expect([closed.opening, closed.openings[0].status]).toEqual([null, 'closed']);
    expect(findings(await unpost('jan'))).toEqual(['NS_TK_DA_NOP']);
    expect(findings(await dong('Thử'))).toEqual(['NS_TK_NOT_OPEN']);
    ok(await mo(Q, 'Thiếu bảng tháng 2'));
  });

  it('đang mở: bỏ ghi sổ được; số đổi thì không đóng được (NS_TK_OPEN_CHANGED), 01/KHBS có chênh; nộp bổ sung thì tự đóng, quý khoá lại', async () => {
    ok(await unpost('jan'));
    await repost('jan');
    await postRun('feb', '2027-02', 'CN02');
    const v = await view();
    const c42 = v.khbs.find((r: any) => r.key === 'c42');
    expect([c42.declared, c42.now, c42.diff]).toEqual([pitOf('jan'), pitOf('jan') + pitOf('feb'), pitOf('feb')]);
    expect(findings(await dong('Thử'))).toEqual(['NS_TK_OPEN_CHANGED']);
    decl.push(ok(await nop('2027-05-05')));
    const after = await view();
    expect([decl[1]!.seq, after.opening, after.openings[0].status, after.openings[0].filedDeclarationId]).toEqual([1, null, 'filed', decl[1]!.id]);
    expect(findings(await unpost('feb'))).toEqual(['NS_TK_DA_NOP']);
  });

  it('đối chiếu 3335: thuế trên bảng = [42] đã khai = phát sinh Có sổ; chưa nộp thì lệch với số đã nộp', async () => {
    expect((await req(kt, 'GET', `${M}/thue-tncn/to-khai/doi-chieu-3335`)).statusCode).toBe(200);
    const bad = await req(kt, 'GET', `${M}/thue-tncn/to-khai/doi-chieu-3335?period=${Q}&account=33x`);
    expect(bad.json().error?.code).toBe('VALIDATION_ERROR');
    const r = ok(await req(kt, 'GET', `${M}/thue-tncn/to-khai/doi-chieu-3335?period=${Q}&account=3335`));
    const total = pitOf('jan') + pitOf('feb');
    expect([r.withheld, r.declared, r.declaredSeq, r.paid, r.ledger.credit, r.ledger.debit, r.ledger.closing]).toEqual([total, total, 1, 0, total, 0, total]);
    expect(Object.fromEntries(r.checks.map((x: any) => [x.key, x.state]))).toEqual({ declared: 'match', paid: 'mismatch', ledgerCredit: 'match', ledgerDebit: 'match' });
    expect(r.matched).toBe(false);
  });
});
