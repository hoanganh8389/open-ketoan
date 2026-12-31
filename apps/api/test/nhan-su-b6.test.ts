/**
 * PHASE-044 B6 — module nhan-su: ca làm việc, đơn từ có duyệt, bảng công (lập, sửa ngày, chốt, mở lại), bảng lương lấy công từ bảng đã chốt
 * — trên CSDL test. Dữ liệu giả: chi nhánh CN01, kỳ 2026-12 (Chủ nhật nghỉ, ngày 24 khai là ngày lễ của đơn vị thử),
 * NV301 vào từ đầu năm lương 10.000.000, NV302 hợp đồng từ 14/12 lương 6.000.000.
 */
// [2026-12-12 11:40 AM khanhtd] PHASE-044 — B6 (S044-8): test tích hợp chấm công, đơn từ, chốt công, bảng lương lấy công đã chốt (đóng góp)
// [2026-12-12 06:10 PM khanhtd] PHASE-044 — B7: số dư phép đầu cho NV301 trước khi xin phép năm (đóng góp)
// [2026-12-26 04:03 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
// [2026-12-30 01:50 AM Nguyễn Văn Thủy] TRINH-DUYET — gửi duyệt lấy số cấp từ khung trình duyệt chung (đóng góp)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { sql } from 'kysely';
import { settingsToday } from '@bizcity/platform/core/settings';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/nhan-su/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.dimensions', 'bizcity_read.partners'];
const M = '/api/v1/m/nhan-su';
const PERIOD = '2026-12';
const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: 730_000, recoveryMaxPct: 30 };

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

describe.skipIf(!HAS)('PHASE-044 B6 — chấm công, đơn từ, chốt công', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán / nhân sự: lập bảng công, lập đơn — không chốt, không duyệt đơn
  let ktt: TestCtx; // kế toán trưởng: duyệt đơn, chốt / mở lại công
  let app: FastifyInstance;
  let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-b6-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const ids: Record<string, string> = {};
  let ts: Record<string, any>;
  let run: Record<string, any>;
  const emp = (code: string) => ts.employees.find((e: any) => e.employeeCode === code);
  const dayOf = (code: string, date: string) => emp(code).days.find((d: any) => d.date === date);
  const reloadTs = async () => { ts = ok(await req(ctx, 'GET', `${M}/bang-cong/${ts.id}`)); return ts; };
  const tsAct = (who: TestCtx, verb: string, extra: Record<string, unknown> = {}) => req(who, 'POST', `${M}/bang-cong/${ts.id}/${verb}`, { version: ts.version, ...extra });
  const donTu = (who: TestCtx, body: Record<string, unknown>) => req(who, 'POST', `${M}/don-tu`, { halfDay: false, hours: 0, nightHours: 0, reason: 'Việc gia đình', ...body });
  const donAct = (who: TestCtx, d: Record<string, any>, verb: string, extra: Record<string, unknown> = {}) => req(who, 'POST', `${M}/don-tu/${d.id}/${verb}`, { version: d.version, ...extra });

  async function user(email: string, ...viTri: string[]): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    for (const v of viTri) { const g = await ganViTri(ctx, String(u.body.data.id), v); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function employee(code: string, startDate: string, baseSalary: number) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: startDate, wageRegion: 1, status: 'official', dependents: [],
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate, baseSalary })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    ids[code] = e.id;
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-b6', trx as never); });
    app = await buildApp();
    kt = await user('kt-b6@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-b6@ketoan.local', VI_TRI.keToanTruong);
    await employee('NV301', '2026-01-01', 10_000_000);
    await employee('NV302', '2026-12-14', 6_000_000);
    // B7: phép năm chặn vượt số dư — số dư đầu của NV301 vào bằng phiếu điều chỉnh có người duyệt khác người lập
    const adj = ok(await req(kt, 'POST', `${M}/phieu-phep`, { employeeId: ids.NV301, year: 2026, days: 5, reason: 'Số dư đầu khi bắt đầu dùng phần mềm' }));
    ok(await req(ktt, 'POST', `${M}/phieu-phep/${adj.id}/duyet`, { version: adj.version }));
  });

  it('ca làm việc: giờ làm tự tính (ca qua đêm), mã ca không trùng', async () => {
    const s = ok(await req(kt, 'POST', `${M}/ca`, { code: 'CA-DEM', name: 'Ca đêm', startTime: '22:00', endTime: '06:00', breakMinutes: 30, nightHours: 7 }));
    expect([s.workHours, s.nightHours, s.isActive]).toEqual([7.5, 7, true]);
    const dup = await req(kt, 'POST', `${M}/ca`, { code: 'CA-DEM', name: 'Trùng', startTime: '08:00', endTime: '17:00', breakMinutes: 60 });
    expect(findings(dup)).toEqual(['NS_CC_SHIFT_CODE']);
    expect(ok(await req(kt, 'GET', `${M}/ca`)).count).toBe(1);
  });

  it('đơn nghỉ phép trước khi có bảng công: trùng ngày bị chặn, kế toán không duyệt, người lập không tự duyệt', async () => {
    const d = ok(await donTu(kt, { employeeId: ids.NV301, kind: 'annual', fromDate: '2026-12-07', toDate: '2026-12-08' }));
    expect(d.status).toBe('submitted');
    expect(findings(await donTu(kt, { employeeId: ids.NV301, kind: 'paid', fromDate: '2026-12-08', toDate: '2026-12-09' }))).toEqual(['NS_DT_OVERLAP']);
    expect((await donAct(kt, d, 'duyet')).statusCode).toBe(403);
    const own = ok(await donTu(ctx, { employeeId: ids.NV301, kind: 'ot', fromDate: '2026-12-10', toDate: '2026-12-10', hours: 1 }));
    const self = await donAct(ctx, own, 'duyet');
    expect([self.statusCode, self.json().error?.message.includes('[NS_DT_SOD]')]).toEqual([403, true]);
    ok(await donAct(ctx, own, 'huy', { note: 'Lập nhầm' }));
    expect(ok(await donAct(ktt, d, 'duyet')).status).toBe('approved');
  });

  it('lập bảng công: công chuẩn mặc định, ngày theo lịch và hợp đồng, đơn đã duyệt ghi vào ngày; mỗi kỳ một bảng', async () => {
    ts = ok(await req(kt, 'POST', `${M}/bang-cong`, { period: PERIOD, branchCode: 'CN01', holidays: ['2026-12-24'] }));
    expect([ts.status, ts.standardDays, ts.weeklyOff, ts.holidays]).toEqual(['open', 27, [0], ['2026-12-24']]);
    expect(emp('NV301').days).toHaveLength(31);
    expect(emp('NV302').days).toHaveLength(18); // 14 → 31/12
    expect([dayOf('NV301', '2026-12-06').code, dayOf('NV301', '2026-12-24').code, dayOf('NV301', '2026-12-01').code]).toEqual(['N', 'L', 'X']);
    expect([dayOf('NV301', '2026-12-07').code, dayOf('NV301', '2026-12-07').source]).toEqual(['P', 'request']);
    const dup = await req(kt, 'POST', `${M}/bang-cong`, { period: PERIOD, branchCode: 'CN01' });
    expect([dup.statusCode, findings(dup)]).toEqual([409, ['NS_CC_EXISTS']]);
  });

  it('sửa ngày công: lỗi trỏ đúng ô; ngày ngoài hợp đồng bị chặn; làm thêm ngày nghỉ tuần', async () => {
    const bad = await tsAct(kt, 'ngay', { days: [{ employeeId: ids.NV301, date: '2026-12-01', code: 'RO', otHours: 2 }] });
    expect(bad.json().error?.details?.findings?.[0]).toMatchObject({ code: 'NS_CC_OT_NO_WORK', field: 'days[0].otHours' });
    expect(findings(await tsAct(kt, 'ngay', { days: [{ employeeId: ids.NV302, date: '2026-12-12', code: 'X' }] }))).toEqual(['NS_CC_DAY_OUT']);
    ts = ok(await tsAct(kt, 'ngay', { days: [
      { employeeId: ids.NV301, date: '2026-12-02', code: 'V' },
      { employeeId: ids.NV301, date: '2026-12-06', code: 'N', otHours: 4 },
    ] }));
    expect([dayOf('NV301', '2026-12-02').source, emp('NV301').summary.otWeekend]).toEqual(['manual', 4]);
  });

  it('đơn làm thêm duyệt thì cộng giờ vào ngày công, huỷ thì gỡ ra', async () => {
    const d = ok(await donTu(kt, { employeeId: ids.NV302, kind: 'ot', fromDate: '2026-12-15', toDate: '2026-12-15', hours: 2 }));
    ok(await donAct(ktt, d, 'duyet'));
    await reloadTs();
    expect([dayOf('NV302', '2026-12-15').otHours, dayOf('NV302', '2026-12-15').source]).toEqual([2, 'request']);
    const cur = ok(await req(kt, 'GET', `${M}/don-tu?employeeId=${ids.NV302}&status=approved`)).items[0];
    ok(await donAct(kt, cur, 'huy', { note: 'Không làm thêm nữa' }));
    await reloadTs();
    expect(dayOf('NV302', '2026-12-15').otHours).toBe(0);
  });

  it('chốt công: kế toán không chốt được; còn đơn chờ duyệt thì chặn; chốt xong tổng hợp công đúng', async () => {
    const pend = ok(await donTu(kt, { employeeId: ids.NV302, kind: 'sick', fromDate: '2026-12-16', toDate: '2026-12-16' }));
    expect((await tsAct(kt, 'chot')).statusCode).toBe(403);
    expect(findings(await tsAct(ktt, 'chot'))).toEqual(['NS_CC_REQUEST_PENDING']);
    ok(await donAct(ktt, pend, 'tu-choi', { note: 'Thiếu giấy ra viện' }));
    ts = ok(await tsAct(ktt, 'chot'));
    expect(ts.status).toBe('closed');
    // NV301: 27 ngày phải đi làm (gồm lễ 24) = 23 X + 2 P + 1 L + 1 V → hưởng lương 26, không lương 1, làm thêm nghỉ tuần 4
    expect(emp('NV301').summary).toMatchObject({ paidDays: 26, unpaidDays: 1, annualDays: 2, otWeekend: 4, otWeekday: 0 });
    // NV302: 14 → 31/12 = 18 ngày, 2 Chủ nhật → 15 X + 1 L
    expect(emp('NV302').summary).toMatchObject({ paidDays: 16, unpaidDays: 0 });
    expect((await tsAct(kt, 'ngay', { days: [{ employeeId: ids.NV301, date: '2026-12-03', code: 'X' }] })).statusCode).toBe(409);
  });

  it('bảng lương lấy công chuẩn, công, làm thêm từ bảng công đã chốt (bỏ qua số nhập tay)', async () => {
    run = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: PERIOD, branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    expect([run.standardDays, run.timesheetId]).toEqual([27, ts.id]);
    const l1 = run.lines.find((l: any) => l.employeeCode === 'NV301');
    expect(l1.inputs).toMatchObject({ paidDays: 26, unpaidDays: 1, otWeekend: 4 });
    expect(l1.result.earnings.find((e: any) => e.code === 'LUONG_CB').amount).toBe(Math.round((10_000_000 * 26) / 27));
    run = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, {
      version: run.version, standardDays: 20, policy: POLICY, lines: [{ employeeId: ids.NV302, paidDays: 1 }],
    }));
    expect([run.standardDays, run.lines.find((l: any) => l.employeeCode === 'NV302').inputs.paidDays]).toEqual([27, 16]);
  });

  it('mở lại công: gửi duyệt bị chặn khi công chưa chốt / đã chốt lại; bảng lương đã gửi duyệt thì không mở lại được công', async () => {
    ts = ok(await tsAct(ktt, 'mo-lai', { reason: 'Bổ sung giờ làm thêm' }));
    const g1 = await req(kt, 'POST', `${M}/bang-luong/${run.id}/gui-duyet`, { version: run.version });
    expect(findings(g1)).toEqual(['NS_BL_TIMESHEET_OPEN']);
    ts = ok(await tsAct(ktt, 'chot'));
    const g2 = await req(kt, 'POST', `${M}/bang-luong/${run.id}/gui-duyet`, { version: run.version });
    expect(findings(g2)).toEqual(['NS_BL_TIMESHEET_STALE']);
    run = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: 27, policy: POLICY, lines: [] }));
    // [2026-12-30 01:50 AM Nguyễn Văn Thủy] TRINH-DUYET — số cấp theo chính sách chung DUYET.NHAN-SU.BANG-LUONG (HT12), không theo cài đặt riêng (đóng góp)
    const lv = { permission: 'nhan-su:payroll-approve' };
    const cs = await call(ctx, 'POST', '/api/v1/policies', { key: 'DUYET.NHAN-SU.BANG-LUONG', ruleContract: 'approval.levels@1', params: { bands: [{ from: 0, levels: [lv, lv] }] }, effectiveFrom: settingsToday() });
    expect(cs.status, JSON.stringify(cs.body)).toBeLessThan(300);
    run = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/gui-duyet`, { version: run.version }));
    expect(run.status).toBe('submitted');
    expect(run.approvalLevels).toBe(2);
    const locked = await tsAct(ktt, 'mo-lai', { reason: 'Sửa nữa' });
    expect([locked.statusCode, findings(locked)]).toEqual([409, ['NS_CC_RUN_LOCKED']]);
    // Đơn chạm kỳ đã chốt công: không duyệt được
    const late = ok(await donTu(kt, { employeeId: ids.NV301, kind: 'paid', fromDate: '2026-12-29', toDate: '2026-12-29' }));
    const r = await donAct(ktt, late, 'duyet');
    expect([r.statusCode, findings(r)]).toEqual([409, ['NS_DT_TIMESHEET_CLOSED']]);
  });
});
