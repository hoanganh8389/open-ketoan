// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * PHASE-044 G16 (NT-NS-008) — module nhan-su: chứng từ khấu trừ thuế TNCN — lập từ bảng lương đã ghi sổ (người × năm × khoảng tháng), cấp số
 * liên tục theo ký hiệu, chặn trùng tháng, huỷ có lý do, lập thay thế, đánh dấu lệch khi bảng bị bỏ ghi sổ — trên CSDL test. Dữ liệu giả: CN01
 * NV801 lương 40.000.000 (có thuế), NV802 6.000.000, kỳ 2027-01 và 2027-02; tổ chức trả thu nhập giả.
 */
// [2026-12-18 08:49 AM khanhtd] PHASE-044 — G16 / NT-NS-008: test chứng từ khấu trừ thuế TNCN (đóng góp)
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
  remit_insurance: 'BHXH-G16', remit_union: 'CDCS-G16', remit_tax: 'CQT-G16', reason_union_fee: 'NS-DOAN-PHI', reason_pay_pit: 'NS-NOP-TNCN',
};

describe.skipIf(!HAS)('PHASE-044 G16 — chứng từ khấu trừ thuế TNCN', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán: xem được, không ghi nhận nộp
  let ktt: TestCtx; // kế toán trưởng
  let xem: TestCtx; // chỉ xem: không lập chứng từ
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const runs: Record<string, Record<string, any>> = {};
  const ids: Record<string, string> = {};
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g16-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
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
    ids[code] = String(e.id);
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
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g16', trx as never); });
    app = await buildApp();
    kt = await user('kt-g16@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-g16@ketoan.local', VI_TRI.keToanTruong);
    xem = await user('xem-g16@ketoan.local', 'staff');
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng thử CN02' })).status).toBeLessThan(300);
    for (const code of ['BHXH-G16', 'CDCS-G16', 'CQT-G16']) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [code, body] of REASONS) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status, code).toBe(200);
    for (const [name, value] of Object.entries(SETTINGS)) {
      ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
    }
    await employee('NV801', 'CN01', 40_000_000);
    await employee('NV802', 'CN01', 6_000_000);
    await postRun('jan', '2027-01', 'CN01');
    await postRun('feb', '2027-02', 'CN01');
  });

  const CT = `${M}/thue-tncn/chung-tu`;
  const emp = async (code: string) => ids[code]!;
  const lap = (body: Record<string, unknown>, who = kt) => req(who, 'POST', CT, body);
  const ds = async () => ok(await req(kt, 'GET', `${CT}?year=2027`));
  const certs: Record<string, any> = {};

  it('chưa khai ký hiệu / tổ chức → NS_CT_SETUP; người chỉ xem 403; GET không tham số 200', async () => {
    const nv = await emp('NV801');
    expect((await lap({ employeeId: nv, year: 2027, fromMonth: 1, toMonth: 1 }, xem)).statusCode).toBe(403);
    expect(findings(await lap({ employeeId: nv, year: 2027, fromMonth: 1, toMonth: 1 }))).toEqual(['NS_CT_SETUP']);
    expect((await req(kt, 'GET', CT)).statusCode).toBe(200);
    for (const [name, value] of Object.entries({ pit_cert_symbol: 'CT/27E', payer_name: 'Công ty thử', payer_tax_code: '0100000000', payer_address: 'Địa chỉ thử' })) {
      ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
    }
  });

  it('lập từ bảng đã ghi sổ: số 0000001, ảnh chụp số thuế; trùng tháng NS_CT_OVERLAP; tháng không có bảng NS_CT_NO_INCOME; toMonth trước fromMonth chặn', async () => {
    const nv = await emp('NV801');
    certs.jan = ok(await lap({ employeeId: nv, year: 2027, fromMonth: 1, toMonth: 1 }));
    expect([certs.jan.symbol, certs.jan.no, certs.jan.snapshot.figures.pit, certs.jan.snapshot.payer.name, certs.jan.snapshot.employee.code])
      .toEqual(['CT/27E', '0000001', pitOf('jan'), 'Công ty thử', 'NV801']);
    expect(certs.jan.snapshot.figures.pit).toBeGreaterThan(0);
    expect(findings(await lap({ employeeId: nv, year: 2027, fromMonth: 1, toMonth: 2 }))).toEqual(['NS_CT_OVERLAP']);
    expect(findings(await lap({ employeeId: nv, year: 2027, fromMonth: 3, toMonth: 4 }))).toEqual(['NS_CT_NO_INCOME']);
    const rev = await lap({ employeeId: nv, year: 2027, fromMonth: 2, toMonth: 1 });
    expect([rev.statusCode, rev.json().error?.code, rev.json().error?.details?.findings?.[0]?.field]).toEqual([400, 'VALIDATION_ERROR', 'toMonth']);
    certs.feb = ok(await lap({ employeeId: nv, year: 2027, fromMonth: 2, toMonth: 2 }));
    expect([certs.feb.no, certs.feb.snapshot.figures.pit]).toEqual(['0000002', pitOf('feb')]);
    const l = await ds();
    expect([l.items.length, l.stale]).toEqual([2, 0]);
  });

  it('huỷ: lý do bắt buộc, phiên bản cũ 409, đã huỷ NS_CT_CANCELLED; lập thay thế số mới, mỗi chứng từ huỷ thay một lần (NS_CT_REPLACE)', async () => {
    const nv = await emp('NV801');
    expect(findings(await lap({ employeeId: nv, year: 2027, fromMonth: 1, toMonth: 1, replacesId: certs.jan.id }))).toEqual(['NS_CT_REPLACE']);
    const blank = await req(kt, 'POST', `${CT}/${certs.jan.id}/huy`, { version: certs.jan.version, reason: ' ' });
    expect([blank.statusCode, blank.json().error?.code]).toEqual([400, 'VALIDATION_ERROR']);
    const cancelled = ok(await req(kt, 'POST', `${CT}/${certs.jan.id}/huy`, { version: certs.jan.version, reason: 'Sai tháng' }));
    expect([cancelled.status, cancelled.no]).toEqual(['cancelled', '0000001']);
    expect(findings(await req(kt, 'POST', `${CT}/${certs.jan.id}/huy`, { version: cancelled.version, reason: 'Lần hai' }))).toEqual(['NS_CT_CANCELLED']);
    expect((await req(kt, 'POST', `${CT}/${certs.feb.id}/huy`, { version: certs.feb.version + 5, reason: 'Thử' })).statusCode).toBe(409);
    const rep = ok(await lap({ employeeId: nv, year: 2027, fromMonth: 1, toMonth: 1, replacesId: certs.jan.id }));
    expect([rep.no, rep.replacesNo, rep.snapshot.figures.pit]).toEqual(['0000003', '0000001', pitOf('jan')]);
    expect(findings(await lap({ employeeId: nv, year: 2027, fromMonth: 1, toMonth: 1, replacesId: certs.jan.id }))).toEqual(['NS_CT_REPLACE']);
  });

  it('bảng đã cấp chứng từ bị bỏ ghi sổ: không chặn, chứng từ đánh dấu lệch', async () => {
    ok(await unpost('feb'));
    const l = await ds();
    const feb = l.items.find((c: any) => c.id === certs.feb.id);
    expect([l.stale, feb.stale, feb.changed.includes('pit'), feb.snapshot.figures.pit]).toEqual([1, true, true, pitOf('feb')]);
  });
});
