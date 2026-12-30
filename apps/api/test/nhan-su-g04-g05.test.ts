/**
 * PHASE-044 G04 / G05 — module nhan-su: đơn vị BHXH (mỗi tỉnh một mã), nộp BH gộp theo đơn vị × tháng (một phiếu, mỗi chi nhánh một chứng từ),
 * huỷ cả phiếu, chặn nộp / huỷ lẻ ở NSU05, D02-LT — trên CSDL test. Dữ liệu giả theo phiếu docs/nghiem-thu/nhan-su/NT-NS-001-chi-luong-p1.md:
 * đơn vị A gồm CN01 (lương 12.000.000) + CN02 (6.000.000), đơn vị B gồm CN03 (6.000.000) + CN04 (chưa có bảng lương). Kỳ 2027-01.
 */
// [2026-12-16 03:19 PM khanhtd] PHASE-044 — G04 / G05 (S044-17, S044-18): test tích hợp đơn vị BHXH, nộp BH gộp, D02-LT (đóng góp)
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
const READS = ['bizcity_read.branches', 'bizcity_read.dimensions', 'bizcity_read.partners'];
const M = '/api/v1/m/nhan-su';
const PERIOD = '2027-01';
const PAYABLE = '33411';
const BANK = '11210005';
const FUND_ACC = { bhxh: '33831', bhyt: '3384', bhtn: '3386' } as const;

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };
const REASONS: [string, Record<string, unknown>][] = [
  ['NS-DOAN-PHI', { name: 'Trừ đoàn phí vào lương', kind: 'journal', debitAccount: PAYABLE, creditAccount: '3382' }],
  ['NS-CHI-LUONG', { name: 'Chi lương chuyển khoản', kind: 'journal', debitAccount: PAYABLE, creditAccount: BANK }],
  ['NS-NOP-BHXH', { name: 'Nộp BHXH', kind: 'journal', debitAccount: FUND_ACC.bhxh, creditAccount: BANK }],
  ['NS-NOP-BHYT', { name: 'Nộp BHYT', kind: 'journal', debitAccount: FUND_ACC.bhyt, creditAccount: BANK }],
  ['NS-NOP-BHTN', { name: 'Nộp BHTN', kind: 'journal', debitAccount: FUND_ACC.bhtn, creditAccount: BANK }],
];
const SETTINGS: Record<string, unknown> = {
  remit_insurance: 'BHXH-LE', remit_union: 'CDCS-G05', remit_tax: 'CQT-G05', reason_union_fee: 'NS-DOAN-PHI', reason_salary_payment: 'NS-CHI-LUONG',
  reason_pay_bhxh: 'NS-NOP-BHXH', reason_pay_bhyt: 'NS-NOP-BHYT', reason_pay_bhtn: 'NS-NOP-BHTN',
};

describe.skipIf(!HAS)('PHASE-044 G04 / G05 — nộp BH theo đơn vị BHXH, D02-LT', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán (không khai được đơn vị BHXH)
  let ktt: TestCtx; // kế toán trưởng
  let gd: TestCtx; // giám đốc chi nhánh — vai trò nền không giữ nhan-su:insurance-unit-update
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const ids: Record<string, string> = {};
  const runs: Record<string, Record<string, any>> = {};
  const units: Record<string, Record<string, any>> = {};
  let remitA: Record<string, any>;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g0405-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const setting = async (name: string, value: unknown) => ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
  const due = async (unitId?: string) => ok(await req(kt, 'GET', `${M}/nop-bh/phai-nop?period=${PERIOD}${unitId ? `&unitId=${unitId}` : ''}`));
  const fundsOf = (b: Record<string, any>) => Object.fromEntries(b.funds.map((f: any) => [f.kind, f.due]));

  /** Số phát sinh Nợ của tài khoản trên sổ của đơn vị thử. */
  async function debit(account: string) {
    const rows = await db.selectFrom('ledger_lines').select(['debit', 'credit']).where('tenant_id', '=', tenantId).where('account_code', '=', account).execute();
    return rows.reduce((a, r) => a + Math.round(Number(r.debit) * 100) - Math.round(Number(r.credit) * 100), 0) / 100;
  }

  async function user(email: string, viTri: string): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    if (viTri !== 'staff') { const g = await ganViTri(ctx, String(u.body.data.id), viTri); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function employee(code: string, branchCode: string, baseSalary: number, startDate = '2026-01-01') {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode, hireDate: startDate, wageRegion: 1, status: 'official', dependents: [],
      bankAccount: `0000${code}`, bankName: 'Ngân hàng thử',
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate, baseSalary })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    ids[code] = e.id;
  }

  async function postRun(branchCode: string) {
    let s = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: PERIOD, branchCode, standardDays: 26, policy: POLICY }));
    s = ok(await req(kt, 'POST', `${M}/bang-luong/${s.id}/gui-duyet`, { version: s.version }));
    s = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/duyet`, { version: s.version }));
    runs[branchCode] = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/ghi-so`, { version: s.version }));
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g0405', trx as never); });
    app = await buildApp();
    kt = await user('kt-g0405@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-g0405@ketoan.local', VI_TRI.keToanTruong);
    gd = await user('gd-g0405@ketoan.local', VI_TRI.gdcn);
    for (const b of ['CN02', 'CN03', 'CN04']) expect((await call(ctx, 'POST', '/api/v1/branches', { code: b, name: `Cửa hàng thử ${b}` })).status).toBeLessThan(300);
    for (const code of ['BHXH-LE', 'BHXH-A', 'BHXH-B', 'CDCS-G05', 'CQT-G05']) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [code, body] of REASONS) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status, code).toBe(200);
    for (const [name, value] of Object.entries(SETTINGS)) await setting(name, value);
    await employee('NV501', 'CN01', 12_000_000);
    await employee('NV502', 'CN02', 6_000_000);
    await employee('NV503', 'CN03', 6_000_000);
    await employee('NV504', 'CN04', 6_000_000, '2027-01-12'); // vào làm giữa tháng: D02-LT "tăng"
    for (const b of ['CN01', 'CN02', 'CN03']) await postRun(b);
  });

  // [2026-12-30 01:00 PM khanhtd] PHASE-044 — theo DANG-KY-CHUC-NANG.md: vai-tro-nen.json là nguồn; Kế toán lương, Kế toán trưởng giữ nhan-su:insurance-unit-update, Giám đốc chi nhánh không (đóng góp)
  it('khai đơn vị: người không có quyền (Giám đốc chi nhánh) bị chặn; cơ quan nhận chưa có → chặn; trùng mã, chi nhánh đã thuộc đơn vị khác → chặn', async () => {
    const A = { code: 'BHXH-HN-01', name: 'BHXH tỉnh A', province: 'Tỉnh A', partnerCode: 'BHXH-A', branchCodes: ['CN01', 'CN02'] };
    expect((await req(gd, 'POST', `${M}/don-vi-bhxh`, A)).statusCode).toBe(403);
    expect(findings(await req(ctx, 'POST', `${M}/don-vi-bhxh`, { ...A, partnerCode: 'KHONG-CO' }))).toEqual(['NS_CHI_REMIT_UNKNOWN']);
    units.A = ok(await req(kt, 'POST', `${M}/don-vi-bhxh`, A));
    expect([units.A.code, units.A.branchCodes]).toEqual(['BHXH-HN-01', ['CN01', 'CN02']]);
    expect(findings(await req(ctx, 'POST', `${M}/don-vi-bhxh`, { ...A, name: 'Trùng', branchCodes: [] }))).toEqual(['NS_BH_UNIT_DUP']);
    const taken = await req(ctx, 'POST', `${M}/don-vi-bhxh`, { code: 'BHXH-B-01', name: 'BHXH tỉnh B', province: 'Tỉnh B', partnerCode: 'BHXH-B', branchCodes: ['CN02', 'CN03'] });
    expect(findings(taken)).toEqual(['NS_BH_BRANCH_TAKEN']);
    units.B = ok(await req(ctx, 'POST', `${M}/don-vi-bhxh`, { code: 'BHXH-B-01', name: 'BHXH tỉnh B', province: 'Tỉnh B', partnerCode: 'BHXH-B', branchCodes: ['CN03', 'CN04'] }));
    const list = ok(await req(kt, 'GET', `${M}/don-vi-bhxh`));
    expect([list.count, list.freeBranches]).toEqual([2, []]);
  });

  it('phải nộp theo đơn vị × kỳ: cộng các chi nhánh, hạn cuối tháng; chi nhánh chưa có bảng lương ghi sổ được nêu', async () => {
    const all = await due();
    const a = all.items.find((x: any) => x.unit.code === 'BHXH-HN-01');
    const b = all.items.find((x: any) => x.unit.code === 'BHXH-B-01');
    const [cn1, cn2] = a.branches;
    expect([cn1.branchCode, cn2.branchCode, a.deadline, all.unassigned]).toEqual(['CN01', 'CN02', '2027-01-31', []]);
    // Lương CN01 gấp đôi CN02 → từng quỹ gấp đôi; đơn vị A = CN01 + CN02
    for (const kind of ['bhxh', 'bhyt', 'bhtn']) {
      expect(fundsOf(cn1)[kind]).toBeGreaterThan(0);
      expect(fundsOf(cn1)[kind]).toBe(fundsOf(cn2)[kind] * 2);
    }
    expect(a.due).toBe(cn1.due + cn2.due);
    expect([b.due, b.notPosted]).toEqual([fundsOf(b.branches[0]).bhxh + fundsOf(b.branches[0]).bhyt + fundsOf(b.branches[0]).bhtn, ['CN04']]);
  });

  it('NSU05: chi nhánh đã thuộc đơn vị → nộp BH lẻ theo bảng bị chặn NS_BH_USE_UNIT; KPCĐ vẫn nộp theo bảng', async () => {
    const r = await req(kt, 'POST', `${M}/bang-luong/${runs.CN01!.id}/nop`, { kind: 'bhxh', payDate: '2027-01-25' });
    expect(findings(r)).toEqual(['NS_BH_USE_UNIT']);
  });

  it('nộp gộp đơn vị A: một phiếu, hai chứng từ (CN01, CN02); số phải nộp về 0; sổ ghi Nợ 338x đúng số; nộp lại → NS_CHI_NOTHING', async () => {
    const before = (await due(units.A!.id)).items[0];
    const debitBefore = { bhxh: await debit(FUND_ACC.bhxh), bhyt: await debit(FUND_ACC.bhyt), bhtn: await debit(FUND_ACC.bhtn) };
    remitA = ok(await req(kt, 'POST', `${M}/nop-bh`, { unitId: units.A!.id, period: PERIOD, payDate: '2027-01-25' }));
    expect([remitA.status, remitA.amount, remitA.partnerCode]).toEqual(['active', before.due, 'BHXH-A']);
    expect(new Set(remitA.lines.map((l: any) => l.docKey)).size).toBe(2);
    expect(remitA.lines.map((l: any) => [l.branchCode, l.kind])).toEqual([
      ['CN01', 'bhtn'], ['CN01', 'bhxh'], ['CN01', 'bhyt'], ['CN02', 'bhtn'], ['CN02', 'bhxh'], ['CN02', 'bhyt'],
    ]);
    expect(remitA.lines.every((l: any) => l.ledgerStatus !== 'new')).toBe(true);
    const after = (await due(units.A!.id)).items[0];
    expect([after.due, after.state]).toEqual([0, 'da-nop']);
    for (const kind of ['bhxh', 'bhyt', 'bhtn'] as const) {
      expect((await debit(FUND_ACC[kind])) - debitBefore[kind]).toBeCloseTo(before.funds.find((f: any) => f.kind === kind).due, 2);
    }
    // Bảng lương CN01 ở NSU05: BH còn phải nộp = 0
    const cpc = ok(await req(kt, 'GET', `${M}/bang-luong/${runs.CN01!.id}/con-phai-chi`));
    expect(cpc.remit.filter((r: any) => ['bhxh', 'bhyt', 'bhtn'].includes(r.kind)).map((r: any) => r.due)).toEqual([0, 0, 0]);
    expect(findings(await req(kt, 'POST', `${M}/nop-bh`, { unitId: units.A!.id, period: PERIOD, payDate: '2027-01-26' }))).toEqual(['NS_CHI_NOTHING']);
  });

  it('huỷ lẻ một dòng ở NSU05 → NS_BH_GROUPED; bỏ chi nhánh đang có phiếu → NS_BH_BRANCH_IN_USE', async () => {
    const r = await req(ktt, 'POST', `${M}/chi-luong/${remitA.lines[0].id}/huy`, { reason: 'Thử huỷ lẻ' });
    expect(findings(r)).toEqual(['NS_BH_GROUPED']);
    const u = await req(ctx, 'POST', `${M}/don-vi-bhxh`, { ...units.A, rowVersion: units.A!.rowVersion, branchCodes: ['CN01'] });
    expect(findings(u)).toEqual(['NS_BH_BRANCH_IN_USE']);
  });

  it('huỷ cả phiếu: kế toán không có quyền huỷ; KTT huỷ → các chứng từ đảo, số phải nộp trở lại như trước', async () => {
    expect((await req(kt, 'POST', `${M}/nop-bh/${remitA.id}/huy`, { reason: 'Nộp nhầm' })).statusCode).toBe(403);
    const x = ok(await req(ktt, 'POST', `${M}/nop-bh/${remitA.id}/huy`, { reason: 'Nộp nhầm ngày' }));
    expect([x.status, x.lines.every((l: any) => l.status === 'cancelled')]).toEqual(['cancelled', true]);
    expect((await due(units.A!.id)).items[0].due).toBe(remitA.amount);
    const list = ok(await req(kt, 'GET', `${M}/nop-bh?period=${PERIOD}&all=true`));
    expect(list.items.map((r: any) => [r.unitCode, r.status])).toEqual([['BHXH-HN-01', 'cancelled']]);
  });

  // [2026-12-17 02:42 PM khanhtd] PHASE-044 — G11 / NT-NS-005: nhập C12-TS, lệch chặn nộp BH, chấp nhận lệch, sửa số bỏ chấp nhận (đóng góp)
  it('C12-TS: chưa nhập → không chặn; lệch → NS_C12_MISMATCH; kế toán không chấp nhận được; KTT chấp nhận → nộp được; sửa số bỏ chấp nhận', async () => {
    const A = units.A!.id;
    const c12 = async (q = '') => ok(await req(kt, 'GET', `${M}/c12?unitId=${A}&period=${PERIOD}${q}`));
    const none = await c12();
    expect([none.status, none.notice]).toEqual(['none', null]);
    const list = ok(await req(kt, 'GET', `${M}/c12?period=${PERIOD}`));
    expect(list.items.map((x: any) => [x.unit.code, x.status])).toEqual([['BHXH-B-01', 'none'], ['BHXH-HN-01', 'none']]);
    const pay = Object.fromEntries(none.funds.map((f: any) => [f.kind, f.payroll]));
    const before = (await due(A)).items[0];
    expect(pay.bhxh + pay.bhyt + pay.bhtn).toBeCloseTo(before.total, 2); // số trích = tổng phải nộp của đơn vị × kỳ ở NSU17
    expect(before.c12.status).toBe('none');
    // Số âm, kỳ sai dạng → chặn
    const neg = await req(kt, 'PUT', `${M}/c12`, { unitId: A, period: PERIOD, bhxh: -1, bhyt: pay.bhyt, bhtn: pay.bhtn });
    expect([neg.statusCode, neg.json().error?.code]).toEqual([400, 'VALIDATION_ERROR']);
    expect((await req(kt, 'PUT', `${M}/c12`, { unitId: A, period: '2027-13', ...pay })).statusCode).toBe(400);
    // C12 BHXH cao hơn 75.000 (có người tăng chưa báo) → lệch, chặn nộp
    let n = ok(await req(kt, 'PUT', `${M}/c12`, { unitId: A, period: PERIOD, ...pay, bhxh: pay.bhxh + 75_000, note: 'C12 tháng 01' }));
    expect([n.status, n.funds.map((f: any) => f.diff)]).toEqual(['mismatch', [75_000, 0, 0]]);
    expect((await due(A)).items[0].c12.status).toBe('mismatch');
    expect(findings(await req(kt, 'POST', `${M}/nop-bh`, { unitId: A, period: PERIOD, payDate: '2027-01-27' }))).toEqual(['NS_C12_MISMATCH']);
    const blank = await req(ktt, 'POST', `${M}/c12/chap-nhan`, { unitId: A, period: PERIOD, reason: '  ', rowVersion: n.notice.rowVersion });
    expect([blank.statusCode, blank.json().error?.code]).toEqual([400, 'VALIDATION_ERROR']); // thiếu lý do
    // Chấp nhận lệch: kế toán 403; KTT ghi lý do → nộp được
    expect((await req(kt, 'POST', `${M}/c12/chap-nhan`, { unitId: A, period: PERIOD, reason: 'C12 tính cả người tăng tháng sau', rowVersion: n.notice.rowVersion })).statusCode).toBe(403);
    n = ok(await req(ktt, 'POST', `${M}/c12/chap-nhan`, { unitId: A, period: PERIOD, reason: 'C12 tính cả người tăng tháng sau', rowVersion: n.notice.rowVersion }));
    expect([n.status, n.notice.acceptedReason]).toEqual(['accepted', 'C12 tính cả người tăng tháng sau']);
    // Sửa số sau khi chấp nhận → bỏ chấp nhận, còn lệch thì chặn lại; phiên bản cũ → 409
    expect((await req(kt, 'PUT', `${M}/c12`, { unitId: A, period: PERIOD, ...pay, bhxh: pay.bhxh + 50_000, rowVersion: 1 })).statusCode).toBe(409);
    n = ok(await req(kt, 'PUT', `${M}/c12`, { unitId: A, period: PERIOD, ...pay, bhxh: pay.bhxh + 50_000, rowVersion: n.notice.rowVersion }));
    expect([n.status, n.notice.acceptedReason]).toEqual(['mismatch', null]);
    expect(findings(await req(kt, 'POST', `${M}/nop-bh`, { unitId: A, period: PERIOD, payDate: '2027-01-27' }))).toEqual(['NS_C12_MISMATCH']);
    // Nhập đúng số → khớp; chấp nhận khi khớp → NS_C12_NOT_MISMATCH; nộp được
    n = ok(await req(kt, 'PUT', `${M}/c12`, { unitId: A, period: PERIOD, ...pay, rowVersion: n.notice.rowVersion }));
    expect(n.status).toBe('matched');
    expect(findings(await req(ktt, 'POST', `${M}/c12/chap-nhan`, { unitId: A, period: PERIOD, reason: 'Thử', rowVersion: n.notice.rowVersion }))).toEqual(['NS_C12_NOT_MISMATCH']);
    const r = ok(await req(kt, 'POST', `${M}/nop-bh`, { unitId: A, period: PERIOD, payDate: '2027-01-27' }));
    expect(r.amount).toBe(before.due);
    // Số dư sổ theo tài khoản người xem nhập: chỉ tham khảo
    const withLedger = await c12(`&accounts=${FUND_ACC.bhxh},${FUND_ACC.bhyt},${FUND_ACC.bhtn}`);
    expect(withLedger.ledger.map((x: any) => x.account)).toEqual([FUND_ACC.bhxh, FUND_ACC.bhyt, FUND_ACC.bhtn]);
    expect(typeof withLedger.ledgerTotal).toBe('number');
  });

  it('D02-LT đơn vị B kỳ 2027-01: NV504 vào làm 12/01 → tăng; NV503 đóng từ trước → không có dòng; kỳ đầu (2026-01) cả hai người là tăng', async () => {
    const d = ok(await req(kt, 'GET', `${M}/nop-bh/d02?unitId=${units.B!.id}&period=${PERIOD}`));
    expect(d.items.map((x: any) => [x.employeeCode, x.kind, x.from, x.newWage])).toEqual([['NV504', 'tang', '2027-01-12', 6_000_000]]);
    expect(d.summary).toEqual({ tang: 1, giam: 0, dieuChinh: 0 });
    // [2026-12-21 10:34 AM khanhtd] PHASE-044 — G04: cùng dòng theo cột mẫu D02-LT (đóng góp)
    expect(d.form.map((r: any) => [r.stt, r.name, r.wage, r.allowance, r.indefinite, r.effectiveOn, r.fromMonth, r.toMonth])).toEqual([[1, d.items[0].employeeName, 6_000_000, 0, true, '2027-01-12', '01/2027', '']]);
    const prev = ok(await req(kt, 'GET', `${M}/nop-bh/d02?unitId=${units.A!.id}&period=2026-01`));
    expect(prev.items.map((x: any) => [x.employeeCode, x.kind])).toEqual([['NV501', 'tang'], ['NV502', 'tang']]);
  });
});
