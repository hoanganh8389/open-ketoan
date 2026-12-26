// [2026-12-17 11:14 AM khanhtd] PHASE-044 — G17 (NT-NS-003): truy lĩnh / truy thu ở bảng kỳ sau, kỳ gốc đã khoá, truy đóng BH lên D02-LT, ghi sổ thật (đóng góp)
// [2026-12-26 04:01 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
// Dữ liệu giả. Chạy trên CSDL test (ketoan_test*), không chạy vào CSDL của bản cài.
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
const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };
const SETTINGS: Record<string, unknown> = { remit_insurance: 'BHXH-G17', remit_union: 'CDCS-G17', remit_tax: 'CQT-G17' };

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; details?: { findings?: Finding[] } } } };

describe.skipIf(!HAS)('PHASE-044 G17 — truy lĩnh / truy thu kỳ sau', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán
  let ktt: TestCtx; // kế toán trưởng
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  let emp = '';
  let feb: Record<string, any>;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g17-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const found = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => `${f.code}@${f.field}`);

  async function user(email: string, viTri: string): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    if (viTri !== 'staff') { const g = await ganViTri(ctx, String(u.body.data.id), viTri); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }
  async function post(s: Record<string, any>) {
    s = ok(await req(kt, 'POST', `${M}/bang-luong/${s.id}/gui-duyet`, { version: s.version }));
    s = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/duyet`, { version: s.version }));
    return ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/ghi-so`, { version: s.version }));
  }
  /** Tính lại bảng tháng 02 với dòng điều chỉnh cho NV701. */
  const tinh = (adjustments: unknown[]) => req(kt, 'POST', `${M}/bang-luong/${feb.id}/tinh`, {
    version: feb.version, standardDays: 26, policy: POLICY, lines: [{ ...feb.lines[0].inputs, adjustments }],
  });

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g17', trx as never); });
    app = await buildApp();
    kt = await user('kt-g17@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-g17@ketoan.local', VI_TRI.keToanTruong);
    for (const code of ['BHXH-G17', 'CDCS-G17', 'CQT-G17']) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [name, value] of Object.entries(SETTINGS)) ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
    expect((await req(ctx, 'PUT', '/api/v1/dimensions/employee/NV701', { name: 'Nhân viên NV701' })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code: 'NV701', fullName: 'Nhân viên NV701', branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [],
      bankAccount: '0000NV701', bankName: 'Ngân hàng thử',
    })).employee;
    emp = e.id;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: emp, contractNo: 'HD-NV701', kind: 'indefinite', startDate: '2026-01-01', baseSalary: 10_000_000 })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    // Kỳ gốc 01/2027 đã ghi sổ; kỳ 02/2027 nháp
    await post(ok(await req(kt, 'POST', `${M}/bang-luong`, { period: '2027-01', branchCode: 'CN01', standardDays: 26, policy: POLICY })));
    feb = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: '2027-02', branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    expect([feb.lines[0].result.gross, feb.lines[0].result.employeeIns.total]).toEqual([10_000_000, 1_050_000]);
  });

  it('kỳ gốc không trước kỳ này / chưa có bảng đã khoá, thiếu lý do, truy thu giảm lương đóng BH → chặn đúng ô', async () => {
    const r = await tinh([
      { originPeriod: '2027-02', amount: 100_000, reason: 'thử' },
      { originPeriod: '2026-12', amount: 100_000, reason: 'thử' },
      { originPeriod: '2027-01', amount: 100_000, reason: '' },
      { originPeriod: '2027-01', amount: -100_000, reason: 'thử', insBase: true },
    ]);
    expect(r.statusCode).toBe(400);
    expect(found(r)).toEqual([
      'NS_TL_ORIGIN_PERIOD@lines[0].adjustments.0.originPeriod', 'NS_TL_ORIGIN_OPEN@lines[0].adjustments.1.originPeriod',
      'NS_TL_REASON@lines[0].adjustments.2.reason', 'NS_TL_INS_NEGATIVE@lines[0].adjustments.3.insBase',
    ]);
  });

  it('truy thu 5.000.000 (vượt 30%): cảnh báo, vẫn lưu; truy thu làm thực lĩnh âm → chặn', async () => {
    feb = ok(await tinh([{ originPeriod: '2027-01', amount: -5_000_000, reason: 'trả thừa' }]));
    expect(feb.lines[0].result.gross).toBe(5_000_000);
    expect(feb.lines[0].warnings.map((w: Finding) => w.code)).toContain('NS_LUONG_TRUY_THU_CAP');
    expect(found(await tinh([{ originPeriod: '2027-01', amount: -9_500_000, reason: 'trả thừa' }]))).toContain('NS_LUONG_NET_NEGATIVE@lines[0].net');
  });

  it('truy lĩnh 1.000.000 thuộc lương đóng BH: thuế kỳ này, truy đóng 105.000 / 235.000 theo bảng gốc; ghi sổ; D02-LT điều chỉnh từ 01/2027', async () => {
    feb = ok(await tinh([{ originPeriod: '2027-01', amount: 1_000_000, reason: 'thiếu 2 công', insBase: true }]));
    const x = feb.lines[0].result;
    expect(x.earnings.find((l: any) => l.code === 'TRUY_LINH')).toEqual({ code: 'TRUY_LINH', label: 'Truy lĩnh kỳ 01/2027: thiếu 2 công', amount: 1_000_000, tax: 'taxable' });
    expect([x.gross, x.employeeIns.total, x.employerIns.total, x.net]).toEqual([11_000_000, 1_155_000, 2_350_000 + 235_000, 9_845_000]);
    expect(x.backIns).toEqual([{ period: '2027-01', oldWage: 10_000_000, newWage: 11_000_000,
      employee: { bhxh: 80_000, bhyt: 15_000, bhtn: 10_000 }, employer: { bhxh: 175_000, bhyt: 30_000, bhtn: 10_000, kpcd: 20_000 } }]);
    // Bảng gốc giữ nguyên số
    const jan = ok(await req(kt, 'GET', `${M}/bang-luong?period=2027-01`)).items[0];
    expect(jan.status).toBe('posted');
    expect((jan.totals as any).employeeIns).toBe(1_050_000);
    const posted = await post(feb);
    expect(posted.status).toBe('posted');
    // D02-LT kỳ 02: cần đơn vị BHXH của CN01
    const unit = ok(await req(ctx, 'POST', `${M}/don-vi-bhxh`, { code: 'BHXH-G17-01', name: 'BHXH tỉnh thử', province: 'Tỉnh thử', partnerCode: 'BHXH-G17', branchCodes: ['CN01'] }));
    const d = ok(await req(kt, 'GET', `${M}/nop-bh/d02?unitId=${unit.id}&period=2027-02`));
    expect(d.items.filter((r: any) => r.employeeId === emp).map((r: any) => [r.kind, r.from, r.oldWage, r.newWage, r.reason])).toEqual([
      ['dieu-chinh', '2027-01-01', 10_000_000, 11_000_000, 'Truy đóng tăng lương đóng BH kỳ 01/2027'],
    ]);
  });

  // [2026-12-21 08:17 PM khanhtd] PHASE-044 — G17 / NT-NS-003: truy đóng theo vùng lương của kỳ gốc, không theo vùng hiện tại (kế toán trả lời 21/12) (đóng góp)
  it('nhân viên chuyển vùng I → IV sau kỳ gốc: truy đóng BHTN vẫn theo trần vùng I của kỳ gốc', async () => {
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng thử CN02' })).status).toBeLessThan(300);
    expect((await req(ctx, 'PUT', '/api/v1/dimensions/employee/NV702', { name: 'Nhân viên NV702' })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, { code: 'NV702', fullName: 'Nhân viên NV702', branchCode: 'CN02', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [] })).employee;
    // Lương 80.000.000: trên trần BHTN vùng IV (20 × 3.700.000 = 74.000.000), dưới trần vùng I (20 × 5.310.000)
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: 'HD-NV702', kind: 'indefinite', startDate: '2026-01-01', baseSalary: 80_000_000 })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    await post(ok(await req(kt, 'POST', `${M}/bang-luong`, { period: '2027-01', branchCode: 'CN02', standardDays: 26, policy: POLICY })));
    const cur = ok(await req(ctx, 'GET', `${M}/nhan-vien/${e.id}`));
    expect(ok(await req(ctx, 'POST', `${M}/nhan-vien`, { ...cur, dependents: [], wageRegion: 4 })).employee.wageRegion).toBe(4);
    const r = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: '2027-02', branchCode: 'CN02', standardDays: 26, policy: POLICY }));
    const t = ok(await req(kt, 'POST', `${M}/bang-luong/${r.id}/tinh`, { version: r.version, standardDays: 26, policy: POLICY,
      lines: [{ ...r.lines[0].inputs, adjustments: [{ originPeriod: '2027-01', amount: 1_000_000, reason: 'thiếu công', insBase: true }] }] }));
    const [back] = t.lines[0].result.backIns;
    expect([back.employee.bhtn, back.employer.bhtn, back.employee.bhxh]).toEqual([10_000, 10_000, 0]); // BHXH đã chạm trần 20 lần mức tham chiếu
  });
});
