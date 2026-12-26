/**
 * PHASE-044 G09 / NT-NS-015 — module nhan-su: chỉ tiêu [14] và phụ lục 05-1/PBT-KK-TNCN của tờ khai 05/KK quý, trên CSDL test.
 * Dữ liệu giả: CN01 thuộc đơn vị BHXH Hà Nội, CN02 (MST 0100000001-002) thuộc đơn vị BHXH Bắc Ninh; NV901 (CN01) và NV902 (CN02) lương
 * 40.000.000 kỳ 2027-04. Thuế của bảng CN02 = dòng phụ lục; phần còn lại thuộc trụ sở.
 */
// [2026-12-18 08:40 PM khanhtd] PHASE-044 — G09: test tích hợp phân bổ thuế chi nhánh khác tỉnh (đóng góp)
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
const Q = '2027-Q2';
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
  remit_insurance: 'BHXH-G09', remit_union: 'CDCS-G09', remit_tax: 'CQT-G09', reason_union_fee: 'NS-DOAN-PHI', reason_pay_pit: 'NS-NOP-TNCN',
};

describe.skipIf(!HAS)('PHASE-044 G09 — phân bổ thuế chi nhánh khác tỉnh (05/KK [14], phụ lục 05-1/PBT)', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán: xem được, không ghi nhận nộp
  let ktt: TestCtx; // kế toán trưởng
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const runs: Record<string, Record<string, any>> = {};
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g09-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const view = async (who = kt) => ok(await req(who, 'GET', `${M}/thue-tncn/to-khai?period=${Q}`));
  const nop = (submittedDate: string, who = ktt) => req(who, 'POST', `${M}/thue-tncn/to-khai`, { period: Q, submittedDate, note: 'Thử' });
  const pitOf = (key: string) => Number(runs[key]!.totals.pit);

  async function user(email: string, ...viTri: string[]): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    for (const v of viTri) { const g = await ganViTri(ctx, String(u.body.data.id), v); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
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

  const setHq = async (value: string) => ok(await req(ctx, 'PUT', '/api/v1/settings/values/bizcity.nhan_su.tax_hq_province', { value, reason: 'Thử G09' }));
  const unit = (code: string, province: string, branchCodes: string[], taxAuthority = '') =>
    req(ctx, 'POST', `${M}/don-vi-bhxh`, { code, name: `Đơn vị ${code}`, province, partnerCode: 'BHXH-G09', taxAuthority, branchCodes });
  const blocks = (v: Record<string, any>) => v.findings.filter((x: Finding) => x.level === 'block').map((x: Finding) => x.code);

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g09', trx as never); });
    app = await buildApp();
    kt = await user('kt-g09@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-g09@ketoan.local', VI_TRI.keToanTruong);
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng thử CN02', taxCode: '0100000001-002' })).status).toBeLessThan(300);
    for (const code of ['BHXH-G09', 'CDCS-G09', 'CQT-G09']) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [code, body] of REASONS) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status, code).toBe(200);
    for (const [name, value] of Object.entries(SETTINGS)) {
      ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
    }
    ok(await unit('HN-G09', 'Hà Nội', ['CN01']));
    await employee('NV901', 'CN01', 40_000_000);
    await employee('NV902', 'CN02', 40_000_000);
    await postRun('cn01', '2027-04', 'CN01');
    await postRun('cn02', '2027-04', 'CN02');
  });

  it('chưa khai tỉnh trụ sở, chỉ biết một tỉnh (CN02 chưa gắn đơn vị) → không phụ lục, [14] không, không chặn', async () => {
    expect(pitOf('cn01')).toBeGreaterThan(0);
    expect(pitOf('cn02')).toBeGreaterThan(0);
    const v = await view();
    expect(v.allocation).toEqual({ rows: [], hqPit: pitOf('cn01') + pitOf('cn02'), c14: false, form: [] });
    expect(blocks(v)).toEqual([]);
  });

  it('khai trụ sở "TP. Hà Nội", CN02 có thuế chưa gắn đơn vị BHXH → NS_TK_PBT_PROVINCE chặn ghi nhận nộp', async () => {
    await setHq('TP. Hà Nội');
    expect(blocks(await view())).toEqual(['NS_TK_PBT_PROVINCE']);
    expect(findings(await nop('2027-07-10'))).toContain('NS_TK_PBT_PROVINCE');
  });

  it('CN02 gắn đơn vị Bắc Ninh: phụ lục một dòng CN02 (MST, cơ quan thuế), trụ sở = thuế CN01, Σ = [42]; [14] có', async () => {
    ok(await unit('BN-G09', 'Bắc Ninh', ['CN02'], 'Thuế tỉnh Bắc Ninh'));
    const v = await view();
    expect(v.hqProvince).toBe('TP. Hà Nội');
    expect(v.allocation.rows).toEqual([{ branchCode: 'CN02', name: 'Cửa hàng thử CN02', taxCode: '0100000001-002', province: 'Bắc Ninh', taxAuthority: 'Thuế tỉnh Bắc Ninh', pit: pitOf('cn02') }]);
    expect(v.allocation.hqPit).toBe(pitOf('cn01'));
    expect(v.allocation.hqPit + v.allocation.rows[0].pit).toBe(v.figures.c42);
    expect(v.allocation.c14).toBe(true);
    // [2026-12-21 10:34 AM khanhtd] PHASE-044 — G09: bảng in đủ cột, dòng 1 là trụ sở chính (đóng góp)
    const form = v.allocation.form as any[];
    expect(form.map((r) => [r.stt, r.hq, r.branchCode, r.c12, r.c13, r.c14])).toEqual([[1, true, '', 1, 1, pitOf('cn01')], [2, false, 'CN02', 1, 1, pitOf('cn02')]]);
    expect([form[0].c10 + form[1].c10, form[0].c11 + form[1].c11]).toEqual([v.figures.c20, v.figures.c29]);
    expect(v.findings.filter((x: Finding) => x.code.startsWith('NS_TK_PBT'))).toEqual([]);
  });

  it('thuế theo chi nhánh của bảng, không theo hồ sơ: NV901 chuyển hồ sơ sang CN02 sau khi ghi sổ → phụ lục không đổi', async () => {
    await db.updateTable('mod_nhan_su.employees' as never).set({ branch_code: 'CN02' } as never).where('code' as never, '=', 'NV901' as never).execute();
    const v = await view();
    expect(v.allocation.rows.map((r: any) => [r.branchCode, r.pit])).toEqual([['CN02', pitOf('cn02')]]);
    expect(v.allocation.hqPit).toBe(pitOf('cn01'));
  });

  it('bỏ tỉnh trụ sở khi thuế ở hai tỉnh → NS_TK_PBT_HQ chặn; khai lại thì nộp được, bản ghi nhận lưu phụ lục', async () => {
    await setHq('');
    expect(findings(await nop('2027-07-10'))).toContain('NS_TK_PBT_HQ');
    await setHq('Hà Nội');
    const d = ok(await nop('2027-07-10'));
    expect(d.allocation).toEqual([{ branchCode: 'CN02', name: 'Cửa hàng thử CN02', taxCode: '0100000001-002', province: 'Bắc Ninh', taxAuthority: 'Thuế tỉnh Bắc Ninh', pit: pitOf('cn02') }]);
    expect((await view()).history[0].allocation).toEqual(d.allocation);
  });

  // [2026-12-21 08:17 PM khanhtd] PHASE-044 — G09 / NT-NS-015: phụ lục phân bổ đổi mà [42] giữ nguyên vẫn khai bổ sung (kế toán trả lời 21/12) (đóng góp)
  it('chi nhánh đổi tỉnh sau khi nộp, [42] giữ nguyên → không đóng được phần mở, khai bổ sung lần 1 lưu phụ lục mới; nộp nữa thì NS_TK_NO_CHANGE', async () => {
    const c42 = (await view()).figures.c42;
    expect(findings(await nop('2027-07-20'))).toEqual(['NS_TK_NO_CHANGE']);
    const u = ok(await req(ctx, 'GET', `${M}/don-vi-bhxh`)).items.find((x: any) => x.code === 'BN-G09');
    ok(await req(ctx, 'POST', `${M}/don-vi-bhxh`, { ...u, province: 'Bắc Giang' }));
    const v = await view();
    expect([v.changed, v.changedAllocation, v.figures.c42]).toEqual([[], ['CN02'], c42]);
    ok(await req(ktt, 'POST', `${M}/thue-tncn/to-khai/mo-bo-sung`, { period: Q, reason: 'Chi nhánh đổi tỉnh' }));
    expect(findings(await req(ktt, 'POST', `${M}/thue-tncn/to-khai/dong-bo-sung`, { period: Q, reason: 'Đóng thử' }))).toEqual(['NS_TK_OPEN_CHANGED']);
    const d = ok(await nop('2027-07-20'));
    expect([d.seq, d.figures.c42, d.allocation[0].province]).toEqual([1, c42, 'Bắc Giang']);
    expect((await view()).changedAllocation).toEqual([]);
    expect(findings(await nop('2027-07-21'))).toEqual(['NS_TK_NO_CHANGE']);
  });
});
