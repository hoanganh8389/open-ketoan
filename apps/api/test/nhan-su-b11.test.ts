// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * PHASE-044 B11 — module nhan-su: quỹ lương năng suất cửa hàng (ngưỡng / trần, chia theo hệ số × công, nhân viên hỗ trợ theo giờ), phân tách
 * nhiệm vụ khi duyệt, số chia vào bảng lương tháng (khoản NANG_SUAT_CH), chặn gửi duyệt bảng lương khi quỹ nháp / lệch số — trên CSDL test.
 * Dữ liệu giả: CN01 (NV961 cửa hàng trưởng, NV962 bán hàng), CN02 (NV963 hỗ trợ CN01 192 giờ); doanh thu 900 triệu = chỉ tiêu, tỷ lệ 3%.
 */
// [2026-12-14 06:00 PM khanhtd] PHASE-044 — B11 (S044-13): test tích hợp quỹ năng suất và bảng lương trên CSDL test (đóng góp)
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
const PERIOD = '2026-11';

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };
const HEAD = { period: PERIOD, branchCode: 'CN01', revenue: 1_350_000_000, target: 900_000_000, ratePct: 6, source: 'Báo cáo doanh thu POS CN01 tháng 11/2026' };

describe.skipIf(!HAS)('PHASE-044 B11 — lương năng suất cửa hàng', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán
  let ktt: TestCtx; // kế toán trưởng
  // Kế toán trưởng kiêm kế toán lương: vừa lập / sửa (nhan-su:*-create) vừa duyệt — để thử luật người sửa cuối không tự duyệt
  const KTT_KIEM_LUONG = [VI_TRI.keToanTruong, VI_TRI.keToanLuong];
  let app: FastifyInstance;
  let k = 0;
  const ids: Record<string, string> = {};
  let fund: Record<string, any>;
  let run: Record<string, any>;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-b11-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const fundAct = (who: TestCtx, verb: string, extra: Record<string, unknown> = {}) => req(who, 'POST', `${M}/nang-suat/${fund.id}/${verb}`, { version: fund.version, ...extra });
  const runAct = (who: TestCtx, verb: string, extra: Record<string, unknown> = {}) => req(who, 'POST', `${M}/bang-luong/${run.id}/${verb}`, { version: run.version, ...extra });
  const lines = () => [
    { employeeId: ids.NV961, role: 'manager', workDays: 24, supportHours: 0 },
    { employeeId: ids.NV962, role: 'staff', workDays: 24, supportHours: 0 },
    { employeeId: ids.NV963, role: 'staff', workDays: 0, supportHours: 192 },
  ];
  const prodOf = (line: Record<string, any>) => (line.inputs.items as { code: string; amount: number; label: string }[]).filter((it) => it.code === 'NANG_SUAT_CH');

  /** role: 'staff' (chưa giao vị trí) hoặc một / nhiều vị trí (vai trò nền) giao toàn đơn vị. */
  async function user(email: string, role: string | string[]): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    for (const v of [role].flat().filter((x) => x !== 'staff')) { const g = await ganViTri(ctx, String(u.body.data.id), v); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function employee(code: string, branchCode: string, baseSalary: number) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode, hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [], costGroup: 'selling',
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate: '2026-01-01', baseSalary })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    ids[code] = e.id;
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-b11', trx as never); });
    app = await buildApp();
    kt = await user('kt-b11@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-b11@ketoan.local', KTT_KIEM_LUONG);
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng thử 02' })).status).toBeLessThan(300);
    await employee('NV961', 'CN01', 18_200_000);
    await employee('NV962', 'CN01', 8_000_000);
    await employee('NV963', 'CN02', 8_000_000);
  });

  it('lập quỹ: thiếu nguồn → NS_NSU_SOURCE; người cửa hàng khác nhập công → NS_NSU_SUPPORT_DAYS; chưa có bảng công → dòng gợi ý công 0, duyệt chặn NS_NSU_NO_WEIGHT', async () => {
    expect(findings(await req(kt, 'POST', `${M}/nang-suat`, { ...HEAD, source: ' ', lines: lines() }))).toEqual(['NS_NSU_SOURCE']);
    const bad = lines(); bad[2]!.workDays = 3;
    expect(findings(await req(kt, 'POST', `${M}/nang-suat`, { ...HEAD, lines: bad }))).toEqual(['NS_NSU_SUPPORT_DAYS']);
    fund = ok(await req(kt, 'POST', `${M}/nang-suat`, HEAD));
    expect(fund.lines.map((l: any) => [l.employeeCode, l.role, l.workDays, l.amount])).toEqual([['NV961', 'staff', 0, 0], ['NV962', 'staff', 0, 0]]);
    expect([fund.fund, fund.totalWeight]).toEqual([27_000_000, 0]);
    expect(findings(await fundAct(ctx, 'duyet'))).toEqual(['NS_NSU_NO_WEIGHT']);
  });

  it('sửa quỹ 27.000.000: chia 48 / 24 / 24 (hỗ trợ 192 giờ = 24 công); trùng kỳ × cửa hàng → NS_NSU_EXISTS', async () => {
    fund = ok(await req(kt, 'POST', `${M}/nang-suat/${fund.id}`, { version: fund.version, ...HEAD, lines: lines() }));
    expect([fund.status, fund.attainmentPct, fund.fund, fund.totalWeight]).toEqual(['draft', 150, 27_000_000, 96]); // F9: 6% × (1,35 tỷ − 0,9 tỷ)
    expect(fund.lines.map((l: any) => [l.employeeCode, l.weight, l.amount, l.support])).toEqual([
      ['NV961', 48, 13_500_000, false], ['NV962', 24, 6_750_000, false], ['NV963', 24, 6_750_000, true],
    ]);
    const dup = await req(kt, 'POST', `${M}/nang-suat`, { ...HEAD, lines: lines() });
    expect([dup.statusCode, findings(dup)]).toEqual([409, ['NS_NSU_EXISTS']]);
  });

  it('bảng lương tháng: quỹ còn nháp → gửi duyệt chặn NS_BL_PROD_DRAFT', async () => {
    run = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: PERIOD, branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    expect(run.lines.every((l: any) => prodOf(l).length === 0)).toBe(true);
    expect(findings(await runAct(kt, 'gui-duyet'))).toEqual(['NS_BL_PROD_DRAFT']);
  });

  it('duyệt quỹ: kế toán không có quyền; người sửa cuối không tự duyệt (NS_NSU_SOD); chủ đơn vị duyệt', async () => {
    expect((await fundAct(kt, 'duyet')).statusCode).toBe(403);
    fund = ok(await req(ktt, 'POST', `${M}/nang-suat/${fund.id}`, { version: fund.version, ...HEAD, mysteryAdjPct: 100, lines: lines(), note: 'Đã đối chiếu báo cáo POS' }));
    const sod = await fundAct(ktt, 'duyet');
    expect([sod.statusCode, sod.json().error?.message]).toEqual([403, expect.stringContaining('NS_NSU_SOD')]);
    fund = ok(await fundAct(ctx, 'duyet'));
    expect([fund.status, fund.approvedBy]).toEqual(['approved', expect.any(String)]);
    expect((await fundAct(kt, 'huy', { reason: 'Thử' })).statusCode).toBe(409);
  });

  it('quỹ vừa duyệt sau lần tính → NS_BL_PROD_STALE; tính lại thì dòng có khoản NANG_SUAT_CH chịu thuế, gửi duyệt được', async () => {
    expect(findings(await runAct(kt, 'gui-duyet'))).toEqual(['NS_BL_PROD_STALE']);
    run = ok(await runAct(kt, 'tinh', { standardDays: 26, policy: POLICY, lines: [] }));
    const nv961 = run.lines.find((l: any) => l.employeeCode === 'NV961');
    expect(prodOf(nv961)).toEqual([expect.objectContaining({ amount: 13_500_000, tax: 'taxable', label: 'Lương năng suất (quỹ CN01)' })]);
    expect(nv961.result.gross).toBe(18_200_000 + 13_500_000);
    run = ok(await runAct(kt, 'gui-duyet'));
    expect(run.status).toBe('submitted');
  });

  it('bảng lương đã gửi duyệt → bỏ duyệt quỹ chặn NS_NSU_RUN_LOCKED', async () => {
    const r = await fundAct(ktt, 'bo-duyet', { reason: 'Sửa doanh thu' });
    expect([r.statusCode, findings(r)]).toEqual([409, ['NS_NSU_RUN_LOCKED']]);
  });

  it('nhân viên hỗ trợ nhận phần năng suất ở bảng lương của cửa hàng mình', async () => {
    const r2 = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: PERIOD, branchCode: 'CN02', standardDays: 26, policy: POLICY }));
    const nv963 = r2.lines.find((l: any) => l.employeeCode === 'NV963');
    expect(prodOf(nv963)).toEqual([expect.objectContaining({ amount: 6_750_000, label: 'Lương năng suất (quỹ CN01)' })]);
    const list = ok(await req(kt, 'GET', `${M}/nang-suat?period=${PERIOD}`));
    expect(list.items.map((f: any) => [f.branchCode, f.status, f.fund])).toEqual([['CN01', 'approved', 27_000_000]]);
  });
});
