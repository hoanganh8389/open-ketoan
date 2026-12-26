/**
 * PHASE-044 B2 — module nhan-su: bảng lương tính thử (lập, nhập công, tính lại, huỷ) trên CSDL test.
 * Dữ liệu giả: chi nhánh CN01 (vùng I), NV101 dựng theo ví dụ §8 của bản mô tả nghiệp vụ (lương 18.200.000, phụ cấp tính BHXH 1.560.000,
 * đoàn viên, 1 người phụ thuộc), NV102 lương 6.000.000. Tham số đọc từ thư viện vn.tham-so-phap-ly của repo tại 2026-11-30
 * (TNCN_MIEN_LAM_THEM_BAN_DEM = 1: miễn toàn bộ tiền làm thêm). Q044-6 kế toán trưởng chốt 2026-12-16: mặc định chỉ miễn phần trả cao hơn giờ thường
 * (cài đặt bizcity.nhan_su.pit_ot_exempt = 'premium'); 'library' thì theo cờ thư viện.
 */
// [2026-12-16 08:49 AM khanhtd] PHASE-044 — Q044-6: golden theo phần chênh (274.260); thêm ca cài đặt theo thư viện (236.260) (đóng góp)
// [2026-12-09 11:30 AM khanhtd] PHASE-044 — B2 (S044-4): test tích hợp bảng lương tính thử trên CSDL test (đóng góp)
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

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: 730_000, recoveryMaxPct: 30 };
/** Đầu vào kỳ 11/2026 của NV101 theo ví dụ §8. */
const golden = (employeeId: string) => ({
  employeeId, paidDays: 25, unpaidDays: 1, otWeekend: 8,
  items: [
    { code: 'NANG_SUAT', label: 'Lương năng suất', amount: 9_000_000, tax: 'taxable' },
    { code: 'AN_CA', label: 'Tiền ăn giữa ca', amount: 730_000, tax: 'meal' },
    { code: 'DIEN_THOAI', label: 'Hỗ trợ điện thoại', amount: 500_000, tax: 'taxable' },
  ],
  advance: 5_000_000,
});

describe.skipIf(!HAS)('PHASE-044 B2 — bảng lương tính thử', () => {
  let ctx: TestCtx;
  let kt: TestCtx;
  let app: FastifyInstance;
  let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-b2-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => [f.code, f.field]);
  const ids: Record<string, string> = {};
  let run: Record<string, any>;

  async function employee(code: string, over: Record<string, unknown>, contract: Record<string, unknown>) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [], ...over,
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate: '2026-01-01', ...contract })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    ids[code] = e.id;
    return e;
  }
  const lineOf = (r: Record<string, any>, code: string) => r.lines.find((l: any) => l.employeeCode === code);

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-b2', trx as never); });
    app = await buildApp();
    const u = await call(ctx, 'POST', '/api/v1/users', { email: 'kt-bl@ketoan.local', fullName: 'Kế toán lương', role: 'staff', password: 'Pass@12345' });
    expect(u.status).toBe(201);
    expect((await ganViTri(ctx, String(u.body.data.id), VI_TRI.keToanLuong)).status).toBeLessThan(300);
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'kt-bl@ketoan.local', password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    kt = { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
    await employee('NV101', { unionMember: true, dependents: [{ fullName: 'Con Một', relation: 'Con', fromMonth: '2026-01' }] },
      { baseSalary: 18_200_000, insAllowance: 1_560_000 });
    await employee('NV102', {}, { baseSalary: 6_000_000 });
  });

  it('NS_BL_NO_EMPLOYEE: kỳ không ai có hợp đồng đã duyệt thì không lập bảng', async () => {
    const r = await req(kt, 'POST', `${M}/bang-luong`, { period: '2025-06', branchCode: 'CN01', standardDays: 26, policy: POLICY });
    expect(r.statusCode).toBe(400);
    expect(findings(r)).toEqual([['NS_BL_NO_EMPLOYEE', 'branchCode']]);
  });

  it('NS_BL_POLICY / NS_LUONG_STANDARD_DAYS: chính sách và công chuẩn sai bị chặn trước khi đọc thư viện', async () => {
    const r = await req(kt, 'POST', `${M}/bang-luong`, { period: '2026-11', branchCode: 'CN01', standardDays: 0, policy: { ...POLICY, unionFeePct: 120 } });
    expect(r.statusCode).toBe(400);
    expect(findings(r)).toEqual([['NS_LUONG_STANDARD_DAYS', 'standardDays'], ['NS_BL_POLICY', 'policy.unionFeePct']]);
  });

  it('lập bảng kỳ 11/2026: mặc định đủ công, tham số thư viện + chính sách đơn vị lưu làm căn cứ', async () => {
    run = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: '2026-11', branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    expect([run.status, run.period, run.branchCode, run.standardDays]).toEqual(['draft', '2026-11', 'CN01', 26]);
    expect(run.params).toMatchObject({ library: 'vn.tham-so-phap-ly', at: '2026-11-30' });
    expect(run.params.params).toHaveProperty('LUONG_CO_SO');
    expect(run.policy).toEqual(POLICY);
    expect(run.lines.map((l: any) => l.employeeCode)).toEqual(['NV101', 'NV102']);
    const nv102 = lineOf(run, 'NV102').result;
    expect([nv102.gross, nv102.employeeIns.total, nv102.unionFee]).toEqual([6_000_000, 630_000, 0]);
    expect(run.totals.count).toBe(2);
  });

  it('NS_BL_EXISTS: kỳ × chi nhánh đã có bảng chưa huỷ → CONFLICT', async () => {
    const r = await req(kt, 'POST', `${M}/bang-luong`, { period: '2026-11', branchCode: 'CN01', standardDays: 26, policy: POLICY });
    expect(r.statusCode).toBe(409);
    expect(findings(r)).toEqual([['NS_BL_EXISTS', 'period']]);
  });

  it('tính lại với đầu vào ví dụ §8: khớp golden (Q044-6 mặc định: chỉ miễn phần làm thêm trả cao hơn giờ thường)', async () => {
    run = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: 26, policy: POLICY, lines: [golden(ids.NV101!)] }));
    const x = lineOf(run, 'NV101').result;
    expect(x.gross).toBe(30_750_000);
    expect(x.employeeIns.total).toBe(2_074_800);
    expect(x.employerIns.total).toBe(4_643_600);
    expect(x.unionFee).toBe(197_600);
    expect(x.deductions.dependents).toBeGreaterThan(0);
    expect(x.pit).toBe(274_260);
    expect(x.net).toBe(28_203_340);
    expect(x.transfer).toBe(23_203_340);
    expect(x.employerCost).toBe(35_393_600);
    expect(run.params.otExempt).toBe('premium');
    // Dòng không gửi lên giữ đầu vào cũ; tổng bảng cộng đúng.
    expect(lineOf(run, 'NV102').inputs.paidDays).toBe(26);
    expect(run.totals.net).toBe(28_203_340 + lineOf(run, 'NV102').result.net);
  });

  it('Q044-6: cài đặt pit_ot_exempt = library → miễn toàn bộ theo thư viện (236.260); đổi lại premium → 274.260', async () => {
    const setting = async (value: string) => ok(await req(ctx, 'PUT', '/api/v1/settings/values/bizcity.nhan_su.pit_ot_exempt', { value, reason: 'Cài đặt thử' }));
    await setting('library');
    run = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: 26, policy: POLICY, lines: [golden(ids.NV101!)] }));
    expect([lineOf(run, 'NV101').result.pit, lineOf(run, 'NV101').result.net, run.params.otExempt]).toEqual([236_260, 28_241_340, 'library']);
    await setting('premium');
    run = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: 26, policy: POLICY, lines: [golden(ids.NV101!)] }));
    expect([lineOf(run, 'NV101').result.pit, run.params.otExempt]).toEqual([274_260, 'premium']);
  });

  it('NS_LUONG_PAID_DAYS: lỗi chặn trỏ đúng dòng, không ghi gì (làm thêm quá 40 giờ chỉ nhắc)', async () => {
    const r = await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, {
      version: run.version, standardDays: 26, policy: POLICY,
      lines: [{ ...golden(ids.NV101!), paidDays: 27 }, { employeeId: ids.NV102, paidDays: 26, otWeekday: 41 }],
    });
    expect(r.statusCode).toBe(400);
    expect(findings(r)).toEqual([['NS_LUONG_PAID_DAYS', 'lines[0].paidDays']]);
    const same = ok(await req(kt, 'GET', `${M}/bang-luong/${run.id}`));
    expect(same.version).toBe(run.version);
    expect(lineOf(same, 'NV101').inputs.paidDays).toBe(25);
  });

  it('VERSION: tính lại với phiên bản cũ → CONFLICT', async () => {
    const r = await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version - 1, standardDays: 26, policy: POLICY, lines: [] });
    expect(r.statusCode).toBe(409);
  });

  // [2026-12-13 05:20 PM khanhtd] PHASE-044 — B9: người không cư trú tính thuế 20% trên thu nhập chịu thuế, không còn chặn (đóng góp)
  it('không cư trú (B9): thuế 20% trên thu nhập chịu thuế, không giảm trừ; ngừng dùng hồ sơ thì ra khỏi bảng', async () => {
    const e = await employee('NV103', { taxResident: false }, { baseSalary: 7_000_000 });
    run = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: 26, policy: POLICY, lines: [] }));
    const nr = run.lines.find((l: any) => l.employeeCode === 'NV103').result;
    expect([nr.taxMethod, nr.deductions, nr.assessable, nr.pit]).toEqual(['non_resident', { self: 0, dependents: 0, insurance: 0 }, nr.taxableIncome, Math.round(nr.taxableIncome * 0.2)]);
    const cur = ok(await req(ctx, 'GET', `${M}/nhan-vien/${e.id}`));
    ok(await req(ctx, 'POST', `${M}/nhan-vien/${e.id}/ngung`, { version: cur.version, active: false }));
    run = ok(await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: 26, policy: POLICY, lines: [] }));
    expect(run.lines.map((l: any) => l.employeeCode)).toEqual(['NV101', 'NV102']);
  });

  it('NS_BL_LINE_UNKNOWN: gửi dòng của nhân viên không thuộc bảng', async () => {
    const r = await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: 26, policy: POLICY, lines: [{ employeeId: '999999', paidDays: 1 }] });
    expect(r.statusCode).toBe(400);
    expect(findings(r)).toEqual([['NS_BL_LINE_UNKNOWN', 'lines[0].employeeId']]);
  });

  it('huỷ: kế toán không có quyền (FORBIDDEN); chủ đơn vị huỷ được; bảng đã huỷ không tính lại; lập lại được kỳ đó', async () => {
    expect((await req(kt, 'POST', `${M}/bang-luong/${run.id}/huy`, { version: run.version, reason: 'Lập lại' })).statusCode).toBe(403);
    const c = ok(await req(ctx, 'POST', `${M}/bang-luong/${run.id}/huy`, { version: run.version, reason: 'Lập lại' }));
    expect([c.status, c.cancelledReason]).toEqual(['cancelled', 'Lập lại']);
    expect((await req(kt, 'POST', `${M}/bang-luong/${run.id}/tinh`, { version: c.version, standardDays: 26, policy: POLICY, lines: [] })).statusCode).toBe(409);
    const again = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: '2026-11', branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    expect(again.id).not.toBe(run.id);
    const list = ok(await req(kt, 'GET', `${M}/bang-luong?period=2026-11`));
    expect(list.items.map((x: any) => x.status).sort()).toEqual(['cancelled', 'draft']);
  });
});
