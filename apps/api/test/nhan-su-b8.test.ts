/**
 * PHASE-044 B8 — module nhan-su: trích trước lương tháng 13 (335), đợt thưởng (lương 13, thưởng miễn thuế), thuế tháng gộp với bảng lương,
 * hoàn nhập 335 khi ghi sổ, chặn căn cứ thuế cũ / bảng phụ thuộc, chi đợt thưởng — trên CSDL test.
 * Dữ liệu giả: chi nhánh CN01, NV801 lương 18.200.000 từ 01/01/2026, không người phụ thuộc. Lý do và tài khoản là cấu hình của đơn vị thử.
 */
// [2026-12-11 03:20 PM khanhtd] PHASE-044 — B8 (S044-10): test tích hợp thưởng, lương tháng 13, trích trước trên CSDL test (đóng góp)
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
const PAYABLE = '33411';
const BANK = '11210005';

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };
const REMIT = { insurance: 'BHXH-B8', union: 'CDCS-B8', tax: 'CQT-B8', staff: 'CBNV-B8' };
const REASONS: [string, Record<string, unknown>][] = [
  ['NS-DOAN-PHI', { name: 'Trừ đoàn phí vào lương', kind: 'journal', debitAccount: PAYABLE, creditAccount: '3382' }],
  ['NS-CHI-LUONG', { name: 'Chi lương chuyển khoản', kind: 'journal', debitAccount: PAYABLE, creditAccount: BANK }],
  ['NS-TRICH-13', { name: 'Trích trước lương tháng 13', kind: 'journal', debitAccount: '64111', creditAccount: '335' }],
  ['NS-HOAN-NHAP-13', { name: 'Hoàn nhập trích trước lương tháng 13', kind: 'journal', debitAccount: '335', creditAccount: '64111' }],
  ['NS-THUONG', { name: 'Ghi nhận thưởng phải trả', kind: 'journal', debitAccount: '64111', creditAccount: PAYABLE }],
  ['NS-THUONG-TNCN', { name: 'Thuế TNCN trên thưởng', kind: 'journal', debitAccount: PAYABLE, creditAccount: '3335' }],
];
const SETTINGS: Record<string, unknown> = {
  remit_insurance: REMIT.insurance, remit_union: REMIT.union, remit_tax: REMIT.tax, reason_union_fee: 'NS-DOAN-PHI', reason_salary_payment: 'NS-CHI-LUONG',
  reason_accrual_13: 'NS-TRICH-13', reason_bonus: 'NS-THUONG', reason_bonus_pit: 'NS-THUONG-TNCN', accrual_partner: 'CBNV-B8',
};
const THIRTEENTH = { period: '2026-12', branchCode: 'CN01', bonusKind: '13th', title: 'Lương tháng 13 năm 2026', basis: 'Quy chế lương thưởng 2026, điều 12', accrualYear: 2026 };

describe.skipIf(!HAS)('PHASE-044 B8 — thưởng, lương tháng 13, trích trước', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán: lập, tính, gửi
  let ktt: TestCtx; // kế toán trưởng: duyệt, ghi sổ
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-b8-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const setting = async (name: string, value: unknown) => ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
  let empId = '';
  let salary: Record<string, any>;
  let b13: Record<string, any>;
  let bx: Record<string, any>;
  const flow = (who: TestCtx, r: Record<string, any>, verb: string, extra: Record<string, unknown> = {}) =>
    req(who, 'POST', `${M}/thuong/${r.id}/${verb}`, { version: r.version, ...extra });

  async function balance(account: string, employee?: string) {
    const rows = await db.selectFrom('ledger_lines').select(['debit', 'credit', 'dims']).where('tenant_id', '=', tenantId).where('account_code', '=', account).execute();
    return rows.filter((r) => !employee || (r.dims as Record<string, string> | null)?.employee === employee)
      .reduce((a, r) => a + Math.round(Number(r.debit) * 100) - Math.round(Number(r.credit) * 100), 0) / 100;
  }

  async function user(email: string, viTri: string): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    if (viTri !== 'staff') { const g = await ganViTri(ctx, String(u.body.data.id), viTri); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-b8', trx as never); });
    app = await buildApp();
    kt = await user('kt-b8@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-b8@ketoan.local', VI_TRI.keToanTruong);
    for (const code of Object.values(REMIT)) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    for (const [code, body] of REASONS) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status, code).toBe(200);
    for (const [name, value] of Object.entries(SETTINGS)) await setting(name, value);
    expect((await req(ctx, 'PUT', '/api/v1/dimensions/employee/NV801', { name: 'Nhân viên NV801' })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code: 'NV801', fullName: 'Nhân viên NV801', branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [], costGroup: 'selling',
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: 'HD-NV801', kind: 'indefinite', startDate: '2026-01-01', baseSalary: 18_200_000 })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    empId = e.id;
  });

  it('trích trước: gợi ý Σ lương / 12, ghi sổ Có 335; trùng kỳ → NS_TH_ACCRUAL_EXISTS', async () => {
    const g = ok(await req(kt, 'GET', `${M}/trich-truoc/goi-y?period=2026-11&branchCode=CN01`));
    expect(g.suggested13th).toBe(1_516_667);
    for (const period of ['2026-11', '2026-12']) {
      const a = ok(await req(kt, 'POST', `${M}/trich-truoc`, { period, branchCode: 'CN01', bonusKind: '13th', amount: 1_516_667, basis: '18.200.000 / 12' }));
      expect([a.status, a.amount, a.reasonCode]).toEqual(['active', 1_516_667, 'NS-TRICH-13']);
    }
    expect(await balance('335')).toBe(-3_033_334);
    const dup = await req(kt, 'POST', `${M}/trich-truoc`, { period: '2026-12', branchCode: 'CN01', bonusKind: '13th', amount: 1 });
    expect(dup.statusCode).toBe(409);
    expect(findings(dup)).toEqual(['NS_TH_ACCRUAL_EXISTS']);
  });

  it('bảng lương tháng 12 ghi sổ trước (danh sách bảng lương không lẫn đợt thưởng)', async () => {
    salary = ok(await req(kt, 'POST', `${M}/bang-luong`, { period: '2026-12', branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    salary = ok(await req(kt, 'POST', `${M}/bang-luong/${salary.id}/gui-duyet`, { version: salary.version }));
    salary = ok(await req(ktt, 'POST', `${M}/bang-luong/${salary.id}/duyet`, { version: salary.version }));
    salary = ok(await req(ktt, 'POST', `${M}/bang-luong/${salary.id}/ghi-so`, { version: salary.version }));
    expect(salary.status).toBe('posted');
  });

  it('NS_TH_BASIS / NS_TH_ACCRUAL_YEAR: thiếu căn cứ, thiếu năm hưởng bị chặn', async () => {
    const r = await req(kt, 'POST', `${M}/thuong`, { ...THIRTEENTH, basis: '', accrualYear: null });
    expect(r.statusCode).toBe(400);
    expect(findings(r)).toEqual(['NS_TH_BASIS', 'NS_TH_ACCRUAL_YEAR']);
  });

  it('lương tháng 13: gợi ý 18.200.000, thuế tính trên tổng tháng (lương + thưởng) trừ thuế đã khấu trừ ở bảng lương', async () => {
    b13 = ok(await req(kt, 'POST', `${M}/thuong`, THIRTEENTH));
    expect([b13.kind, b13.bonusKind, b13.status, b13.accrualYear]).toEqual(['bonus', '13th', 'draft', 2026]);
    const s = salary.lines[0].result;
    const l = b13.lines[0].result;
    expect(l.gross).toBe(18_200_000);
    expect([l.employeeIns.total, l.employerIns.total, l.unionFee]).toEqual([0, 0, 0]);
    expect(l.monthTax.runs).toEqual([salary.id]);
    expect(l.monthTax.assessable).toBe(s.assessable + 18_200_000);
    expect(l.pit).toBe(l.monthTax.pit - s.pit);
    expect(l.pit).toBeGreaterThan(0);
    expect(l.net).toBe(18_200_000 - l.pit);
    expect(b13.accrual).toEqual({ year: 2026, accrued: 3_033_334, releasedByOthers: 0, due: 3_033_334 });
    const list = ok(await req(kt, 'GET', `${M}/bang-luong?period=2026-12`));
    expect(list.items.map((x: any) => x.id)).toEqual([salary.id]);
  });

  it('NS_BL_TAX_STALE: đợt khác tính trước khi lương 13 gửi duyệt phải tính lại; thưởng sáng chế được công nhận không tính thuế', async () => {
    bx = ok(await req(kt, 'POST', `${M}/thuong`, {
      period: '2026-12', branchCode: 'CN01', bonusKind: 'other', title: 'Thưởng sáng kiến', basis: 'Quyết định khen thưởng số 15/QĐ', exemptCategory: 'invention',
    }));
    bx = ok(await flow(kt, bx, 'tinh', { title: bx.title, basis: bx.basis, exemptCategory: 'invention', lines: [{ employeeId: empId, amount: 5_000_000 }] }));
    expect(bx.lines[0].result.pit).toBe(0);
    expect(bx.lines[0].result.net).toBe(5_000_000);
    b13 = ok(await flow(kt, b13, 'gui-duyet'));
    const stale = await flow(kt, bx, 'gui-duyet');
    expect(stale.statusCode).toBe(400);
    expect(findings(stale)).toEqual(['NS_BL_TAX_STALE']);
    bx = ok(await flow(kt, bx, 'tinh', { title: bx.title, basis: bx.basis, exemptCategory: 'invention', lines: [] }));
    expect(bx.lines[0].result.monthTax.runs).toEqual([salary.id, b13.id].sort());
    expect(bx.lines[0].result.pit).toBe(0);
    bx = ok(await flow(kt, bx, 'gui-duyet'));
  });

  it('phân tách nhiệm vụ và quyền: kế toán không duyệt đợt thưởng (403)', async () => {
    expect((await flow(kt, b13, 'duyet')).statusCode).toBe(403);
  });

  it('NS_TH_RELEASE_REASON → ghi sổ lương 13: phiếu kế toán từng người (thưởng, thuế) + hoàn nhập toàn bộ 335; huỷ trích trước bị chặn', async () => {
    const pit0 = await balance('3335');
    b13 = ok(await flow(ktt, b13, 'duyet'));
    const miss = await flow(ktt, b13, 'ghi-so');
    expect(miss.statusCode).toBe(400);
    expect(findings(miss)).toEqual(['NS_TH_RELEASE_REASON']);
    await setting('reason_release_13', 'NS-HOAN-NHAP-13');
    b13 = ok(await flow(ktt, b13, 'ghi-so'));
    expect(await balance(PAYABLE, 'NV801')).toBe(-(salary.lines[0].result.net + b13.lines[0].result.net)); // 33411 từng người = thực lĩnh lương + thưởng
    expect([b13.status, b13.releaseAmount, b13.docNo]).toEqual(['posted', 3_033_334, `TH-2026-12-CN01-${b13.id}`]);
    expect(await balance('335')).toBe(0);
    expect(await balance('3335') - pit0).toBe(-b13.lines[0].result.pit);
    const list = ok(await req(kt, 'GET', `${M}/trich-truoc?year=2026`));
    const huy = await req(ktt, 'POST', `${M}/trich-truoc/${list.items[0].id}/huy`, { reason: 'Thử huỷ' });
    expect(huy.statusCode).toBe(400);
    expect(findings(huy)).toEqual(['NS_TH_ACCRUAL_RELEASED']);
  });

  it('NS_BL_TAX_DEPENDENT: bảng lương / lương 13 không bỏ ghi sổ được khi đợt sau đã tính thuế cộng chúng', async () => {
    const s = await req(ktt, 'POST', `${M}/bang-luong/${salary.id}/bo-ghi-so`, { version: salary.version, reason: 'Thử' });
    expect(s.statusCode).toBe(409);
    expect(findings(s)).toEqual(['NS_BL_TAX_DEPENDENT']);
    const t = await flow(ktt, b13, 'bo-ghi-so', { reason: 'Thử' });
    expect(t.statusCode).toBe(409);
    expect(findings(t)).toEqual(['NS_BL_TAX_DEPENDENT']);
  });

  it('bỏ ghi sổ lương 13 sau khi trả lại đợt phụ thuộc: đảo cả hoàn nhập, 335 về số đã trích', async () => {
    bx = ok(await flow(ktt, bx, 'tra-lai', { reason: 'Chờ lương 13' }));
    b13 = ok(await flow(ktt, b13, 'bo-ghi-so', { reason: 'Sửa số' }));
    expect([b13.status, b13.releaseAmount]).toEqual(['draft', 0]);
    expect(await balance('335')).toBe(-3_033_334);
  });

  it('ghi sổ lại rồi chi đợt thưởng ở NSU05: số còn phải chi = thực lĩnh (không trừ tạm ứng)', async () => {
    b13 = ok(await flow(kt, b13, 'tinh', { title: b13.title, basis: b13.basis, accrualYear: 2026, lines: [] }));
    b13 = ok(await flow(kt, b13, 'gui-duyet'));
    b13 = ok(await flow(ktt, b13, 'duyet'));
    b13 = ok(await flow(ktt, b13, 'ghi-so'));
    expect(await balance('335')).toBe(0);
    const due = ok(await req(ktt, 'GET', `${M}/bang-luong/${b13.id}/con-phai-chi`));
    expect(due.salary[0]).toMatchObject({ net: b13.lines[0].result.net, recordedAdvance: 0, manualAdvance: 0, due: b13.lines[0].result.net });
    const all = ok(await req(kt, 'GET', `${M}/bang-luong?period=2026-12&kind=all`));
    expect(all.items.map((x: any) => x.id).sort()).toEqual([salary.id, b13.id, bx.id].sort());
  });
});
