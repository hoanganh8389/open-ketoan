/**
 * PHASE-044 G08 — module nhan-su: tờ khai 05/KK-TNCN quý (chỉ tiêu từ bảng lương đã ghi sổ), ghi nhận lần nộp (lần đầu / bổ sung),
 * khoá bỏ ghi sổ bảng trong quý đã nộp, huỷ ghi nhận nộp nhầm — trên CSDL test. Dữ liệu giả: CN01 NV801 lương 40.000.000 (có thuế),
 * NV802 6.000.000 (dưới mức chịu thuế), kỳ 2027-01; sau đó CN02 NV803 40.000.000 kỳ 2027-02 (làm số quý đổi → khai bổ sung).
 */
// [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 (S044-21): test tích hợp tờ khai 05/KK-TNCN (đóng góp)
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
  remit_insurance: 'BHXH-G08', remit_union: 'CDCS-G08', remit_tax: 'CQT-G08', reason_union_fee: 'NS-DOAN-PHI', reason_pay_pit: 'NS-NOP-TNCN',
};

describe.skipIf(!HAS)('PHASE-044 G08 — tờ khai 05/KK-TNCN', () => {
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
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g08-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const view = async (who = kt) => ok(await req(who, 'GET', `${M}/thue-tncn/to-khai?period=${Q}`));
  const nop = (submittedDate: string, who = ktt) => req(who, 'POST', `${M}/thue-tncn/to-khai`, { period: Q, submittedDate, note: 'Thử' });
  const pitOf = (key: string) => Number(runs[key]!.totals.pit);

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
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g08', trx as never); });
    app = await buildApp();
    kt = await user('kt-g08@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-g08@ketoan.local', VI_TRI.keToanTruong);
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng thử CN02' })).status).toBeLessThan(300);
    for (const code of ['BHXH-G08', 'CDCS-G08', 'CQT-G08']) {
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

  it('xem quý: [15] = [16] = 2, một người bị khấu trừ; [42] = thuế của bảng; chưa nộp 3335 → cảnh báo; hạn 30/04', async () => {
    expect(pitOf('jan')).toBeGreaterThan(0);
    const v = await view();
    const f = v.figures;
    expect([f.c15, f.c16, f.c17, f.c18, f.c19]).toEqual([2, 2, 1, 1, 0]);
    expect([f.c35, f.c42, f.c43]).toEqual([pitOf('jan'), pitOf('jan'), pitOf('jan')]);
    expect(f.c42).toBeLessThan(f.c29);
    expect(f.c42).toBeLessThan(f.c32);
    expect([v.deadline, v.next, v.changed, v.history]).toEqual(['2027-04-30', { seq: 0, kind: 'lan-dau' }, [], []]);
    expect(v.findings.map((x: Finding) => [x.code, x.level])).toEqual([['NS_TK_UNPAID', 'warn']]);
  });

  it('ghi nhận nộp: kế toán 403; ngày trong quý → NS_TK_DATE; lần đầu lưu bản chụp; nộp lại cùng số → NS_TK_NO_CHANGE', async () => {
    expect((await nop('2027-04-20', kt)).statusCode).toBe(403);
    expect(findings(await nop('2027-03-31'))).toEqual(['NS_TK_DATE']);
    decl.push(ok(await nop('2027-04-20')));
    expect([decl[0]!.seq, decl[0]!.status, decl[0]!.figures.c42]).toEqual([0, 'submitted', pitOf('jan')]);
    expect(findings(await nop('2027-04-21'))).toEqual(['NS_TK_NO_CHANGE']);
  });

  it('quý đã nộp: bỏ ghi sổ bảng lương trong quý → NS_TK_DA_NOP', async () => {
    expect(findings(await unpost('jan'))).toEqual(['NS_TK_DA_NOP']);
  });

  it('bảng mới trong quý → chỉ tiêu đổi, khai bổ sung lần 1; huỷ phải từ lần mới nhất; huỷ hết thì bỏ ghi sổ lại được', async () => {
    await postRun('feb', '2027-02', 'CN02');
    const v = await view();
    expect(v.next).toEqual({ seq: 1, kind: 'bo-sung' });
    expect(v.changed).toEqual(expect.arrayContaining(['c15', 'c42']));
    expect(v.figures.c42).toBe(pitOf('jan') + pitOf('feb'));
    decl.push(ok(await nop('2027-05-05')));
    expect([decl[1]!.seq, decl[1]!.figures.c15]).toEqual([1, 3]);
    expect(findings(await req(ktt, 'POST', `${M}/thue-tncn/to-khai/${decl[0]!.id}/huy`, { version: decl[0]!.rowVersion, reason: 'Thử' }))).toEqual(['NS_TK_NOT_LAST']);
    const c1 = ok(await req(ktt, 'POST', `${M}/thue-tncn/to-khai/${decl[1]!.id}/huy`, { version: decl[1]!.rowVersion, reason: 'Nộp nhầm' }));
    expect([c1.status, c1.cancelledReason]).toEqual(['cancelled', 'Nộp nhầm']);
    expect((await view()).next).toEqual({ seq: 1, kind: 'bo-sung' });
    ok(await req(ktt, 'POST', `${M}/thue-tncn/to-khai/${decl[0]!.id}/huy`, { version: decl[0]!.rowVersion, reason: 'Nộp nhầm' }));
    const after = await view();
    expect([after.next, after.history.map((d: any) => d.status)]).toEqual([{ seq: 0, kind: 'lan-dau' }, ['cancelled', 'cancelled']]);
    ok(await unpost('feb'));
  });

  // [2026-12-21 08:17 PM khanhtd] PHASE-044 — G08: sổ lệch [42] đã khai thì hiện ở "Việc cần làm" theo tài khoản người dùng khai (kế toán trả lời 21/12) (đóng góp)
  it('quý trước đã nộp: chưa khai tài khoản thuế thì không nhắc; khớp sổ thì không nhắc; phiếu ngoài bảng lương làm lệch → có việc lệch thuế', async () => {
    // Màn so hai quý gần nhất tính từ hôm nay (đồng hồ thật) nên lấy đúng quý trước
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const [y, m] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
    const n = Math.ceil(m / 3);
    const q = n === 1 ? `${y - 1}-Q4` : `${y}-Q${n - 1}`;
    const month = `${q.slice(0, 4)}-${String(Number(q.slice(6)) * 3).padStart(2, '0')}`;
    await postRun('truoc', month, 'CN01');
    ok(await req(ktt, 'POST', `${M}/thue-tncn/to-khai`, { period: q, submittedDate: today, note: 'Thử' }));
    const lech = async () => (ok(await req(kt, 'GET', `${M}/viec-can-lam?kinds=thue`)).items as any[]).filter((x) => x.key.startsWith('lech-thue:'));
    const phieu = (creditAccount: string) => call(ctx, 'POST', '/api/v1/vouchers', {
      docType: 'receipt', branchCode: 'CN01', docDate: `${month}-20`, partnerCode: 'CQT-G08', description: 'Thu thuế ngoài bảng lương (thử)', lines: [{ debitAccount: '1111', creditAccount, amount: 500_000, employee: 'NV801' }],
    });
    expect(await lech()).toEqual([]);
    ok(await req(ctx, 'PUT', '/api/v1/settings/values/bizcity.nhan_su.pit_account', { value: '3335', reason: 'Cài đặt thử' }));
    expect(await lech()).toEqual([]);
    const r = await phieu('3335');
    expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300);
    const got = await lech();
    expect(got.map((x) => [x.key, x.level, x.link])).toEqual([[`lech-thue:${q}`, 'qua-han', '/app/nhan-su/thue-tncn']]);
    expect(`${got[0].title} ${got[0].detail}`).not.toMatch(/500|\d{1,3}(\.\d{3})+/); // không có số tiền
  });
});
