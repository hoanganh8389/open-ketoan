/**
 * PHASE-044 G18 / NT-NS-012 — module nhan-su: tờ khai quyết toán thuế TNCN năm 05/QTT-TNCN (tờ khai chính) trên CSDL test.
 * Dữ liệu giả: CN01 NV181 lương 40.000.000 (có thuế), NV182 6.000.000; bảng kỳ 2027-01 (quý 1 đã nộp 05/KK) và 2027-04 (quý 2 chưa nộp).
 */
// [2026-12-18 09:05 PM khanhtd] PHASE-044 — G18: test tích hợp tờ khai 05/QTT-TNCN, khoá năm, mở khai bổ sung năm (đóng góp)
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
const Y = 2027;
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
  remit_insurance: 'BHXH-G18', remit_union: 'CDCS-G18', remit_tax: 'CQT-G18', reason_union_fee: 'NS-DOAN-PHI', reason_pay_pit: 'NS-NOP-TNCN',
};

describe.skipIf(!HAS)('PHASE-044 G18 — tờ khai quyết toán năm 05/QTT-TNCN', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán: xem được, không ghi nhận nộp
  let ktt: TestCtx; // kế toán trưởng
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const runs: Record<string, Record<string, any>> = {};
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g18-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const pitOf = (key: string) => Number(runs[key]!.totals.pit);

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
  const qtt = async (who = kt) => ok(await req(who, 'GET', `${M}/thue-tncn/quyet-toan-qtt?year=${Y}`));
  const nopQtt = (submittedDate: string, who = ktt) => req(who, 'POST', `${M}/thue-tncn/quyet-toan-qtt`, { year: Y, submittedDate, note: 'Thử' });
  const moDong = (kind: 'mo-bo-sung' | 'dong-bo-sung') => req(ktt, 'POST', `${M}/thue-tncn/to-khai/${kind}`, { period: String(Y), reason: 'Thử G18' });

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g18', trx as never); });
    app = await buildApp();
    kt = await user('kt-g18@ketoan.local', VI_TRI.keToanLuong, ['nhan-su:confidential-salary-read']); // không xem nhóm lương bảo mật
    ktt = await user('ktt-g18@ketoan.local', VI_TRI.keToanTruong);
    for (const code of ['BHXH-G18', 'CDCS-G18', 'CQT-G18']) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [code, body] of REASONS) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status, code).toBe(200);
    for (const [name, value] of Object.entries(SETTINGS)) {
      ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
    }
    await employee('NV181', 'CN01', 40_000_000);
    await employee('NV182', 'CN01', 6_000_000);
    await postRun('jan', '2027-01', 'CN01');
    await postRun('apr', '2027-04', 'CN01');
    ok(await req(ktt, 'POST', `${M}/thue-tncn/to-khai`, { period: Q, submittedDate: '2027-04-20' }));
  });

  it('xem năm: [15] = 2, [17] = 1, [33] = thuế hai bảng; quý 1 khớp, quý 2 chưa nộp → cảnh báo; hạn 31/03/2028', async () => {
    const v = await qtt();
    const f = v.figures;
    expect([f.c15, f.c16, f.c17, f.c18, f.c19, f.c21]).toEqual([2, 2, 1, 1, 0, 2]);
    expect(f.c33).toBe(pitOf('jan') + pitOf('apr'));
    expect([f.c37, f.c38, f.c40, f.c44, f.c45]).toEqual([0, 0, 0, 0, 0]);
    expect(v.quarters.map((q: any) => [q.period, q.declared, q.now])).toEqual([
      ['2027-Q1', pitOf('jan'), pitOf('jan')], ['2027-Q2', null, pitOf('apr')], ['2027-Q3', null, 0], ['2027-Q4', null, 0],
    ]);
    expect(v.findings.map((x: Finding) => [x.code, x.level])).toEqual([['NS_QTT_QUARTER_MISSING', 'warn']]);
    expect([v.deadline, v.next, v.history]).toEqual(['2028-03-31', { seq: 0, kind: 'lan-dau' }, []]);
  });

  // [2026-12-21 10:34 AM khanhtd] PHASE-044 — G18: phụ lục 05-1 / 05-2 / 05-3, che lương bảo mật (đóng góp)
  it('phụ lục năm: hai người ở 05-1, người phụ thuộc ở 05-3 cắt tháng trong năm, đối chiếu khớp; lương bảo mật che số khi thiếu quyền, đối chiếu không đổi', async () => {
    const annex = async (who = kt) => ok(await req(who, 'GET', `${M}/thue-tncn/quyet-toan-qtt/phu-luc?year=${Y}`));
    const e = ok(await req(ctx, 'GET', `${M}/nhan-vien?q=NV181`)).items[0];
    const cur = ok(await req(ctx, 'GET', `${M}/nhan-vien/${e.id}`));
    const saved = ok(await req(ctx, 'POST', `${M}/nhan-vien`, { ...cur, confidential: true, birthDate: '1995-08-15', jobTitle: 'Trưởng cửa hàng',
      dependents: [{ fullName: 'Con thử', relation: 'Con', fromMonth: '2026-06', birthDate: '2018-05-20' }] })).employee;
    expect([saved.birthDate, saved.jobTitle, saved.dependents[0].birthDate]).toEqual(['1995-08-15', 'Trưởng cửa hàng', '2018-05-20']);
    // Không gửi hai ô mới → giữ giá trị; danh sách không trả ngày sinh
    const { birthDate: _b, jobTitle: _j, ...old } = saved;
    const again = ok(await req(ctx, 'POST', `${M}/nhan-vien`, old)).employee;
    expect([again.birthDate, again.jobTitle]).toEqual(['1995-08-15', 'Trưởng cửa hàng']);
    expect(ok(await req(ctx, 'GET', `${M}/nhan-vien?q=NV181`)).items[0].birthDate).toBeNull();

    const v = await annex(ctx);
    expect(v.a1.map((r: any) => [r.code, r.c10, r.c15, r.c21])).toEqual([['NV181', false, 1, pitOf('jan') + pitOf('apr')], ['NV182', false, 0, 0]]);
    expect([v.a2, v.a3.map((r: any) => [r.c09, r.c10, r.c15, r.c16])]).toEqual([[], [['Con thử', '2018-05-20', '01/2027', '12/2027']]]);
    expect(v.checks.map((c: any) => c.ok)).toEqual([true, true, true, true]);
    const hidden = await annex(kt);
    expect(hidden.a1.map((r: any) => [r.code, r.masked ?? false, r.c12 === null, r.c21 === null])).toEqual([['NV181', true, true, true], ['NV182', false, false, false]]);
    expect(hidden.checks).toEqual(v.checks);
  });

  it('ghi nhận nộp năm: kế toán 403; ngày trong năm → NS_TK_DATE; lần đầu lưu bản chụp; bảng của năm bị khoá (NS_TK_DA_NOP)', async () => {
    expect((await nopQtt('2028-02-10', kt)).statusCode).toBe(403);
    expect(findings(await nopQtt('2027-12-31'))).toEqual(['NS_TK_DATE']);
    const d = ok(await nopQtt('2028-02-10'));
    expect([d.period, d.seq, d.status, d.figures.c33]).toEqual(['2027', 0, 'submitted', pitOf('jan') + pitOf('apr')]);
    expect(d.hasAnnexes).toBe(true);
    expect(d.annexes).toBeUndefined(); // nội dung phụ lục không đi kèm danh sách lần nộp

    // [2026-12-21 11:09 AM khanhtd] PHASE-044 — G18 / NT-NS-012: phụ lục lưu lúc nộp không đổi theo hồ sơ sửa sau (đóng góp)
    const annex = (who: TestCtx, more = '') => req(who, 'GET', `${M}/thue-tncn/quyet-toan-qtt/phu-luc?year=${Y}${more}`);
    const before = ok(await annex(ctx));
    for (const [code, change] of [['NV181', { dependents: [{ fullName: 'Con đổi tên', relation: 'Con', fromMonth: '2026-06' }] }], ['NV182', { confidential: true }]] as const) {
      const cur = ok(await req(ctx, 'GET', `${M}/nhan-vien/${ok(await req(ctx, 'GET', `${M}/nhan-vien?q=${code}`)).items[0].id}`));
      ok(await req(ctx, 'POST', `${M}/nhan-vien`, { ...cur, ...change }));
    }
    const filed = ok(await annex(ctx, `&declarationId=${d.id}`));
    expect(ok(await annex(ctx)).a3.map((x: any) => x.c09)).toEqual(['Con đổi tên']);
    expect([filed.a3, filed.a1, filed.checks]).toEqual([before.a3, before.a1, before.checks]);
    expect(filed.filed).toEqual({ id: d.id, seq: 0, submittedDate: '2028-02-10', status: 'submitted' });
    // NV182 mới vào nhóm bảo mật sau khi nộp: bản đã lưu cũng che
    expect(ok(await annex(kt, `&declarationId=${d.id}`)).a1.map((x: any) => [x.code, x.masked ?? false, x.c12])).toEqual([['NV181', true, null], ['NV182', true, null]]);
    expect((await annex(ctx, '&declarationId=999999999')).statusCode).toBe(404);
    const quarter = ok(await req(ctx, 'GET', `${M}/thue-tncn/to-khai?period=${Q}`)).history[0];
    expect([quarter.hasAnnexes, (await annex(ctx, `&declarationId=${quarter.id}`)).statusCode]).toEqual([false, 404]);

    const r = await unpost('apr');
    expect(findings(r)).toEqual(['NS_TK_DA_NOP']);
    expect(r.json().error?.message ?? '').not.toBe('');
    expect(findings(await nopQtt('2028-02-11'))).toEqual(['NS_TK_NO_CHANGE']);
  });

  it('mở khai bổ sung năm → bỏ ghi sổ được; đóng không khai khi số đã đổi → NS_TK_OPEN_CHANGED; nộp bổ sung lần 1 thì năm khoá lại', async () => {
    expect(findings(await moDong('dong-bo-sung'))).toEqual(['NS_TK_NOT_OPEN']);
    const opened = ok(await moDong('mo-bo-sung'));
    expect(opened.opening?.status).toBe('open');
    expect(findings(await moDong('mo-bo-sung'))).toEqual(['NS_TK_OPEN_EXISTS']);
    ok(await unpost('apr'));
    expect(findings(await moDong('dong-bo-sung'))).toEqual(['NS_TK_OPEN_CHANGED']);
    const v = await qtt();
    expect(v.changed).toEqual(expect.arrayContaining(['c33']));
    const d1 = ok(await nopQtt('2028-03-01'));
    expect([d1.seq, d1.figures.c33]).toEqual([1, pitOf('jan')]);
    const after = await qtt();
    expect([after.opening, after.next]).toEqual([null, { seq: 2, kind: 'bo-sung' }]);
  });

  it('huỷ ghi nhận: chỉ lần mới nhất (NS_TK_NOT_LAST), có lý do', async () => {
    const v = await qtt();
    const [last, first] = v.history as any[];
    expect(findings(await req(ktt, 'POST', `${M}/thue-tncn/to-khai/${first.id}/huy`, { version: first.rowVersion, reason: 'Thử' }))).toEqual(['NS_TK_NOT_LAST']);
    const c = ok(await req(ktt, 'POST', `${M}/thue-tncn/to-khai/${last.id}/huy`, { version: last.rowVersion, reason: 'Nộp nhầm' }));
    expect([c.status, c.cancelledReason]).toEqual(['cancelled', 'Nộp nhầm']);
  });
});
