// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * PHASE-044 B7 — module nhan-su: phép năm (§9 bản mô tả nghiệp vụ) — phiếu điều chỉnh có duyệt, đơn phép chặn vượt số dư, cộng dồn và trừ phép khi
 * chốt công, mở lại công, chốt năm chuyển phép tồn có hạn — trên CSDL test. Dữ liệu giả: chi nhánh CN01, kỳ 2026-11 và 2026-12 (Chủ nhật nghỉ),
 * NV401 vào làm 01/03/2020 (thâm niên 6 năm → 13 ngày), NV402 vào làm 16/11/2026 (12 ngày).
 */
// [2026-12-12 06:15 PM khanhtd] PHASE-044 — B7: test tích hợp phép năm (đóng góp)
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

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

describe.skipIf(!HAS)('PHASE-044 B7 — phép năm', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán / nhân sự: lập phiếu, lập đơn, lập bảng công
  let ktt: TestCtx; // kế toán trưởng: duyệt phiếu, đơn; chốt công, chốt năm
  let app: FastifyInstance;
  let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-b7-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const ids: Record<string, string> = {};
  const ts: Record<string, Record<string, any>> = {};
  const phieu = (who: TestCtx, body: Record<string, unknown>) => req(who, 'POST', `${M}/phieu-phep`, { year: 2026, reason: 'Số dư đầu khi bắt đầu dùng phần mềm', ...body });
  const phieuAct = (who: TestCtx, p: Record<string, any>, verb: string, extra: Record<string, unknown> = {}) => req(who, 'POST', `${M}/phieu-phep/${p.id}/${verb}`, { version: p.version, ...extra });
  const donTu = (who: TestCtx, body: Record<string, unknown>) => req(who, 'POST', `${M}/don-tu`, { kind: 'annual', halfDay: false, hours: 0, nightHours: 0, reason: 'Nghỉ phép', ...body });
  const tsAct = (who: TestCtx, p: string, verb: string, extra: Record<string, unknown> = {}) => req(who, 'POST', `${M}/bang-cong/${ts[p]!.id}/${verb}`, { version: ts[p]!.version, ...extra });
  const book = async (year: number, asOf: string) => {
    const r = ok(await req(ctx, 'GET', `${M}/phep-nam?year=${year}&asOf=${asOf}`));
    return Object.fromEntries(r.items.map((x: any) => [x.employeeCode, x]));
  };

  async function user(email: string, role: string): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    if (role !== 'staff') { const g = await ganViTri(ctx, String(u.body.data.id), role); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function employee(code: string, hireDate: string, startDate: string, baseSalary: number) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate, wageRegion: 1, status: 'official', dependents: [],
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate, baseSalary })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    ids[code] = e.id;
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-b7', trx as never); });
    app = await buildApp();
    kt = await user('kt-b7@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-b7@ketoan.local', VI_TRI.keToanTruong);
    await employee('NV401', '2020-03-01', '2026-01-01', 10_000_000); // hợp đồng hiện hành từ 2026, thâm niên tính từ ngày vào làm
    await employee('NV402', '2026-11-16', '2026-11-16', 6_000_000);
  });

  it('phiếu điều chỉnh: kiểm đầu vào, kế toán không duyệt, người lập không tự duyệt, phiếu trừ không làm số dư âm', async () => {
    expect(findings(await phieu(kt, { employeeId: ids.NV401, days: 0 }))).toEqual(['NS_PN_ADJUST']);
    const p = ok(await phieu(kt, { employeeId: ids.NV401, days: 3 }));
    expect([p.status, p.kind, p.days]).toEqual(['submitted', 'adjust', 3]);
    expect((await phieuAct(kt, p, 'duyet')).statusCode).toBe(403);
    expect(ok(await phieuAct(ktt, p, 'duyet')).status).toBe('approved');
    const own = ok(await phieu(ctx, { employeeId: ids.NV402, days: -1, reason: 'Trừ phép đã nghỉ trước khi dùng phần mềm' }));
    const self = await phieuAct(ctx, own, 'duyet');
    expect([self.statusCode, self.json().error?.message.includes('[NS_PN_SOD]')]).toEqual([403, true]);
    expect(findings(await phieuAct(ktt, own, 'duyet'))).toEqual(['NS_PN_OVER_BALANCE']);
    expect(ok(await phieuAct(ctx, own, 'huy', { note: 'Không còn cần' })).status).toBe('cancelled');
  });

  it('đơn phép năm: chặn vượt số dư, tính cả đơn khác chưa chốt công; nửa ngày 0,5', async () => {
    expect(findings(await donTu(kt, { employeeId: ids.NV402, fromDate: '2026-11-17', toDate: '2026-11-17' }))).toEqual(['NS_PN_OVER_BALANCE']);
    const a = ok(await donTu(kt, { employeeId: ids.NV401, fromDate: '2026-11-09', toDate: '2026-11-10' })); // 2 ngày, còn 3
    const over = await donTu(kt, { employeeId: ids.NV401, fromDate: '2026-11-11', toDate: '2026-11-12' }); // còn 1
    expect(over.json().error?.details?.findings?.[0]).toMatchObject({ code: 'NS_PN_OVER_BALANCE', field: 'toDate' });
    const half = ok(await donTu(kt, { employeeId: ids.NV401, fromDate: '2026-11-11', toDate: '2026-11-11', halfDay: true }));
    ok(await req(ktt, 'POST', `${M}/don-tu/${a.id}/duyet`, { version: a.version }));
    ok(await req(ktt, 'POST', `${M}/don-tu/${half.id}/duyet`, { version: half.version }));
    const b = await book(2026, '2026-11-30');
    expect([b.NV401.entitlement, b.NV401.seniorityDays, b.NV401.remaining, b.NV401.pending, b.NV401.available]).toEqual([13, 1, 3, 2.5, 0.5]);
  });

  it('chốt công: trừ số công P, cộng phép tháng đủ điều kiện; số dư âm thì không chốt', async () => {
    ts['2026-11'] = ok(await req(kt, 'POST', `${M}/bang-cong`, { period: '2026-11', branchCode: 'CN01' }));
    // Chấm tay hai ngày P cho NV402 (vượt quỹ 1 ngày của tháng đầu)
    const p = (date: string, code: string) => ({ employeeId: ids.NV402, date, code });
    ts['2026-11'] = ok(await tsAct(kt, '2026-11', 'ngay', { days: [p('2026-11-17', 'P'), p('2026-11-18', 'P')] }));
    const bad = await tsAct(ktt, '2026-11', 'chot');
    expect(bad.json().error?.details?.findings?.map((f) => f.code)).toEqual(['NS_PN_OVER_BALANCE']);
    ts['2026-11'] = ok(await tsAct(kt, '2026-11', 'ngay', { days: [p('2026-11-18', 'X')] }));
    ts['2026-11'] = ok(await tsAct(ktt, '2026-11', 'chot'));
    const b = await book(2026, '2026-11-30');
    // NV401: 13/12 = 1,08 + 3 (phiếu) − 2,5 (P); NV402: 12/12 = 1 − 1
    expect([b.NV401.accrued, b.NV401.used, b.NV401.remaining, b.NV401.pending]).toEqual([1.08, 2.5, 1.58, 0]);
    expect([b.NV402.accrued, b.NV402.used, b.NV402.remaining]).toEqual([1, 1, 0]);
    const one = ok(await req(ctx, 'GET', `${M}/phep-nam/${ids.NV401}?year=2026`));
    expect(one.entries.filter((e: any) => e.status === 'approved').map((e: any) => [e.kind, e.period, e.days])).toEqual([
      ['adjust', null, 3], ['accrual', '2026-11', 1.08], ['used', '2026-11', 2.5],
    ]);
  });

  it('mở lại công huỷ dòng sổ phép; chốt lại sinh dòng mới', async () => {
    ts['2026-11'] = ok(await tsAct(ktt, '2026-11', 'mo-lai', { reason: 'Rà lại công' }));
    expect((await book(2026, '2026-11-30')).NV401.remaining).toBe(3);
    ts['2026-11'] = ok(await tsAct(ktt, '2026-11', 'chot'));
    expect((await book(2026, '2026-11-30')).NV401.remaining).toBe(1.58);
  });

  it('chốt năm: cần tháng 12 đã chốt; kỳ trước không mở lại được khi kỳ sau đã chốt', async () => {
    expect(findings(await req(ktt, 'POST', `${M}/phep-nam/chot-nam`, { year: 2026, branchCode: 'CN01' }))).toEqual(['NS_PN_YEAR_OPEN']);
    ts['2026-12'] = ok(await req(kt, 'POST', `${M}/bang-cong`, { period: '2026-12', branchCode: 'CN01' }));
    ts['2026-12'] = ok(await tsAct(ktt, '2026-12', 'chot'));
    expect(findings(await tsAct(ktt, '2026-11', 'mo-lai', { reason: 'Sửa' }))).toEqual(['NS_CC_LATER_CLOSED']);
    const b = await book(2026, '2026-12-31');
    // NV401: luỹ kế 13 × 2/12 = 2,17 → tháng 12 cộng 1,09; NV402: 2 − 1
    expect([b.NV401.accrued, b.NV401.remaining, b.NV402.accrued, b.NV402.remaining]).toEqual([2.17, 2.67, 2, 1]);
    expect((await req(kt, 'POST', `${M}/phep-nam/chot-nam`, { year: 2026, branchCode: 'CN01' })).statusCode).toBe(403);
    const y = ok(await req(ktt, 'POST', `${M}/phep-nam/chot-nam`, { year: 2026, branchCode: 'CN01' }));
    expect(y.items.map((x: any) => [x.employeeCode, x.carried, x.expiresOn])).toEqual([['NV401', 2.67, '2027-03-31'], ['NV402', 1, '2027-03-31']]);
    expect(findings(await req(ktt, 'POST', `${M}/phep-nam/chot-nam`, { year: 2026, branchCode: 'CN01' }))).toEqual(['NS_PN_YEAR_CLOSED']);
  });

  it('năm đã chốt: không điều chỉnh, không mở lại công; phép tồn hết hạn sau quý I; mở lại chốt năm', async () => {
    expect(findings(await phieu(kt, { employeeId: ids.NV401, days: 1 }))).toEqual(['NS_PN_YEAR_CLOSED']);
    expect(findings(await tsAct(ktt, '2026-12', 'mo-lai', { reason: 'Sửa' }))).toEqual(['NS_PN_YEAR_CLOSED']);
    const q1 = await book(2027, '2027-01-15');
    expect([q1.NV401.carryIn, q1.NV401.carryExpiresOn, q1.NV401.remaining, q1.NV401.carryExpiringSoon]).toEqual([2.67, '2027-03-31', 2.67, false]);
    expect((await book(2027, '2027-02-15')).NV401.carryExpiringSoon).toBe(true);
    const q2 = await book(2027, '2027-04-01');
    expect([q2.NV401.carryExpired, q2.NV401.remaining]).toEqual([2.67, 0]);
    const r = ok(await req(ktt, 'POST', `${M}/phep-nam/mo-lai-nam`, { year: 2026, branchCode: 'CN01', reason: 'Bổ sung phiếu điều chỉnh' }));
    expect(r.cancelled).toBe(2);
    expect((await book(2027, '2027-01-15')).NV401.carryIn).toBe(0);
    expect(findings(await req(ktt, 'POST', `${M}/phep-nam/mo-lai-nam`, { year: 2026, branchCode: 'CN01', reason: 'Lần hai' }))).toEqual(['NS_PN_YEAR_NOT_CLOSED']);
  });
});
