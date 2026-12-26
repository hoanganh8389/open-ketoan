/**
 * PHASE-044 G21 (NT-NS-011) — module nhan-su: chi cộng tác viên, thuê ngoài không HĐLĐ — hồ sơ loại cộng tác viên, bảng chi riêng (NSU19),
 * khấu trừ thuế theo ngưỡng vãng lai của thư viện tham số (5.000.000 đ/lần từ 01/07/2026), ghi sổ mỗi người một phiếu, vào bảng kê / 05/KK /
 * chứng từ khấu trừ — trên CSDL test. Dữ liệu giả: CN01, NV961 có HĐLĐ; CT01–CT04 cộng tác viên (CT03 có cam kết, CT04 không cư trú), kỳ 2027-01.
 */
// [2026-12-18 12:16 PM khanhtd] PHASE-044 — G21 / NT-NS-011: test bảng chi cộng tác viên (đóng góp)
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
const COST = '64278';

type Finding = { code: string; field: string; level: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

const REASONS: [string, Record<string, unknown>][] = [
  ['NS-CTV', { name: 'Chi phí cộng tác viên, thuê ngoài', kind: 'journal', debitAccount: COST, creditAccount: PAYABLE }],
  ['NS-CTV-TNCN', { name: 'Thuế TNCN khấu trừ cộng tác viên', kind: 'journal', debitAccount: PAYABLE, creditAccount: '3335' }],
  ['NS-CTV-BV', { name: 'Chi phí bảo vệ, tạp vụ thuê ngoài', kind: 'journal', debitAccount: '64277', creditAccount: PAYABLE }],
];

describe.skipIf(!HAS)('PHASE-044 G21 — chi cộng tác viên, thuê ngoài', () => {
  let ctx: TestCtx; // chủ đơn vị
  let kt: TestCtx; // kế toán
  let ktt: TestCtx; // kế toán trưởng
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const ids: Record<string, string> = {};
  let staff: Record<string, any>;
  let run: Record<string, any>;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g21-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const step = (who: TestCtx, r: Record<string, any>, verb: string, extra: Record<string, unknown> = {}) =>
    req(who, 'POST', `${M}/chi-ctv/${r.id}/${verb}`, { version: r.version, ...extra });
  const line = (r: Record<string, any>, code: string) => r.lines.find((l: any) => l.employeeCode === code);
  const sum = async (account: string, side: 'debit' | 'credit') => (await db.selectFrom('ledger_lines').select([side]).where('tenant_id', '=', tenantId as never)
    .where('account_code', '=', account).execute()).reduce((a, r) => a + Number((r as Record<string, unknown>)[side]), 0);

  async function user(email: string, viTri: string | string[]): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    for (const v of [viTri].flat()) if (v !== 'staff') { const g = await ganViTri(ctx, String(u.body.data.id), v); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  async function person(code: string, kind: 'staff' | 'contractor', taxResident = true) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Người thử ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Người thử ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [], kind, taxResident,
    })).employee;
    ids[code] = e.id;
    return e;
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g21', trx as never); });
    app = await buildApp();
    kt = await user('kt-g21@ketoan.local', VI_TRI.keToanLuong);
    // KTT kiêm kế toán lương: vừa lập vừa duyệt được bảng chi — để thử người gửi tự duyệt (NS_BL_SOD); không vị trí nền nào giữ cả hai quyền
    ktt = await user('ktt-g21@ketoan.local', [VI_TRI.keToanTruong, VI_TRI.keToanLuong]);
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng thử CN02' })).status).toBeLessThan(300);
    await db.insertInto('partners').values({ tenant_id: tenantId, code: 'CQT-G21', name: 'Cơ quan thuế thử', kind: 'other' } as never).execute();
    for (const [code, body] of REASONS) expect((await call(ctx, 'PUT', `/api/v1/posting/reasons/${code}`, body)).status, code).toBe(200);
    ok(await req(ctx, 'PUT', '/api/v1/settings/values/bizcity.nhan_su.remit_tax', { value: 'CQT-G21', reason: 'Cài đặt thử' }));
    staff = await person('NV961', 'staff');
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: staff.id, contractNo: 'HD-NV961', kind: 'indefinite', startDate: '2026-01-01', baseSalary: 8_000_000 })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    staff = ok(await req(ctx, 'GET', `${M}/nhan-vien/${staff.id}`));
    await person('CT01', 'contractor');
    await person('CT02', 'contractor');
    await person('CT03', 'contractor');
    await person('CT04', 'contractor', false);
  });

  it('hồ sơ: lập HĐLĐ cho cộng tác viên → NS_CTV_CONTRACT; đổi hồ sơ có HĐLĐ sang cộng tác viên → NS_CTV_HAS_CONTRACT (#6, quy tắc 2)', async () => {
    const r = await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: ids.CT01, contractNo: 'HD-CT01', kind: 'indefinite', startDate: '2026-01-01', baseSalary: 8_000_000 });
    expect(findings(r)).toEqual(['NS_CTV_CONTRACT']);
    const s = await req(ctx, 'POST', `${M}/nhan-vien`, {
      id: staff.id, version: staff.version, code: 'NV961', fullName: staff.fullName, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official',
      dependents: [], kind: 'contractor',
    });
    expect([findings(s), s.json().error?.details?.findings?.[0]?.field]).toEqual([['NS_CTV_HAS_CONTRACT'], 'kind']);
  });

  it('lập bảng: thiếu căn cứ NS_CTV_BASIS; chi nhánh không có cộng tác viên NS_CTV_NO_CONTRACTOR; danh sách chỉ gồm cộng tác viên', async () => {
    const base = { period: '2027-01', branchCode: 'CN01', title: 'Chi cộng tác viên tháng 01/2027' };
    const nb = await req(kt, 'POST', `${M}/chi-ctv`, { ...base, basis: ' ' });
    expect([findings(nb), nb.json().error?.details?.findings?.[0]?.field]).toEqual([['NS_CTV_BASIS'], 'basis']);
    expect(findings(await req(kt, 'POST', `${M}/chi-ctv`, { ...base, branchCode: 'CN02', basis: 'HĐDV 01' }))).toEqual(['NS_CTV_NO_CONTRACTOR']);
    run = ok(await req(kt, 'POST', `${M}/chi-ctv`, { ...base, basis: 'HĐDV 01/2027, biên bản nghiệm thu 01' }));
    expect([run.kind, run.status, run.lines.length]).toEqual(['contractor', 'draft', 0]);
    expect(run.candidates.map((c: any) => c.employeeCode)).toEqual(['CT01', 'CT02', 'CT03', 'CT04']);
  });

  it('cam kết năm: cộng tác viên hiện ở danh sách thuế năm (NSU11) để khai cam kết 08/CK-TNCN', async () => {
    const l = ok(await req(kt, 'GET', `${M}/thue-nam?year=2027`));
    const codes = l.items.map((x: any) => x.employeeCode);
    expect(codes).toEqual(expect.arrayContaining(['CT01', 'CT02', 'CT03', 'CT04', 'NV961']));
    ok(await req(kt, 'POST', `${M}/thue-nam`, { employeeId: ids.CT03, year: 2027, commitment: true, authorized: false }));
  });

  it('tính: người có HĐLĐ vào bảng chi → NS_CTV_LINE_UNKNOWN (#5)', async () => {
    const r = await step(kt, run, 'tinh', { title: run.title, basis: run.basis, lines: [{ employeeId: ids.NV961, amount: 3_000_000 }] });
    expect([findings(r), r.json().error?.details?.findings?.[0]?.field]).toEqual([['NS_CTV_LINE_UNKNOWN'], 'lines[0].employeeId']);
  });

  it('tính khấu trừ: 5.000.000 → 500.000; 4.999.999 → 0; có cam kết → 0; không cư trú 3.000.000 → 600.000 (#1–#4)', async () => {
    run = ok(await step(kt, run, 'tinh', { title: run.title, basis: run.basis, lines: [
      { employeeId: ids.CT01, amount: 5_000_000 }, { employeeId: ids.CT02, amount: 4_999_999 },
      { employeeId: ids.CT03, amount: 5_000_000 }, { employeeId: ids.CT04, amount: 3_000_000 },
    ] }));
    const got = ['CT01', 'CT02', 'CT03', 'CT04'].map((c) => [c, line(run, c).result.taxMethod, line(run, c).result.pit, line(run, c).result.net]);
    expect(got).toEqual([
      ['CT01', 'casual', 500_000, 4_500_000], ['CT02', 'casual', 0, 4_999_999], ['CT03', 'casual', 0, 5_000_000], ['CT04', 'non_resident', 600_000, 2_400_000],
    ]);
    expect(line(run, 'CT01').contractNo).toBeNull();
    expect([run.totals.count, run.totals.gross, run.totals.pit, run.totals.employerIns]).toEqual([4, 17_999_999, 1_100_000, 0]);
  });

  it('duyệt: kế toán không duyệt được (403); người gửi tự duyệt → NS_BL_SOD (#8)', async () => {
    const other = ok(await req(ktt, 'POST', `${M}/chi-ctv`, { period: '2027-02', branchCode: 'CN01', title: 'Chi tháng 02', basis: 'HĐDV 02' }));
    const t2 = ok(await step(ktt, other, 'tinh', { title: other.title, basis: other.basis, lines: [{ employeeId: ids.CT02, amount: 1_000_000 }] }));
    const s2 = ok(await step(ktt, t2, 'gui-duyet'));
    const sod = await step(ktt, s2, 'duyet');
    expect([sod.statusCode, sod.json().error?.message]).toEqual([403, expect.stringContaining('NS_BL_SOD')]);
    run = ok(await step(kt, run, 'gui-duyet'));
    expect((await step(kt, run, 'duyet')).statusCode).toBe(403);
    run = ok(await step(ktt, run, 'duyet'));
    expect(run.status).toBe('approved');
  });

  it('ghi sổ: chưa khai lý do chi phí → NS_CTV_REASON_MISSING; khai rồi: Nợ 64278 = số chi, Có 3335 = thuế (#1, quy tắc 6)', async () => {
    const r = await step(ktt, run, 'ghi-so');
    expect(findings(r)).toContain('NS_CTV_REASON_MISSING');
    expect(await sum(COST, 'debit')).toBe(0);
    for (const [name, value] of Object.entries({ reason_contractor: 'NS-CTV', reason_contractor_pit: 'NS-CTV-TNCN' })) {
      ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
    }
    run = ok(await step(ktt, run, 'ghi-so'));
    expect([run.status, String(run.docNo)]).toEqual(['posted', `CTV-2027-01-CN01-${run.id}`]);
    expect([await sum(COST, 'debit'), await sum('3335', 'credit')]).toEqual([17_999_999, 1_100_000]);
  });

  it('báo cáo: bảng kê TNCN, tờ khai 05/KK quý I, chứng từ khấu trừ của cộng tác viên (#7, quy tắc 9)', async () => {
    const b = ok(await req(kt, 'GET', `${M}/thue-tncn/bang-ke?period=2027-01`));
    expect([b.summary.byMethod.casual.pit, b.summary.byMethod.non_resident.pit, b.summary.pit]).toEqual([500_000, 600_000, 1_100_000]);
    const f = ok(await req(kt, 'GET', `${M}/thue-tncn/to-khai?period=2027-Q1`)).figures;
    expect([f.c18, f.c19, f.c43, f.c44]).toEqual([1, 1, 500_000, 600_000]);
    // [2026-12-18 03:13 PM khanhtd] PHASE-044 — Q-QTT-1: bốn cộng tác viên ở [15], không ở [16] (chốt 18/12) (đóng góp)
    expect(f.c15 - f.c16).toBe(4);
    for (const [name, value] of Object.entries({ pit_cert_symbol: 'CT/27E', payer_name: 'Công ty thử', payer_tax_code: '0100000000', payer_address: 'Địa chỉ thử' })) {
      ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
    }
    const ct = ok(await req(kt, 'POST', `${M}/thue-tncn/chung-tu`, { employeeId: ids.CT01, year: 2027, fromMonth: 1, toMonth: 1 }));
    expect([ct.snapshot.employee.code, ct.snapshot.figures.pit]).toEqual(['CT01', 500_000]);
  });

  // [2026-12-21 08:17 PM khanhtd] PHASE-044 — G21 / NT-NS-011: người lập chọn lý do chi phí từng bảng, để trống thì theo cài đặt (kế toán trả lời 21/12) (đóng góp)
  it('lý do chi phí chọn ở bảng: ghi sổ theo lý do đó, không theo cài đặt; bỏ trống khi tính lại thì về cài đặt', async () => {
    const line2 = { lines: [{ employeeId: ids.CT02, amount: 1_000_000 }] };
    let r = ok(await req(kt, 'POST', `${M}/chi-ctv`, { period: '2027-04', branchCode: 'CN01', title: 'Bảo vệ tháng 04', basis: 'HĐDV 04', reasonCode: 'NS-CTV-BV' }));
    expect(r.reasonCode).toBe('NS-CTV-BV');
    r = ok(await step(kt, r, 'tinh', { title: r.title, basis: r.basis, reasonCode: 'NS-CTV-BV', ...line2 }));
    const cost0 = await sum(COST, 'debit');
    r = ok(await step(ktt, ok(await step(ktt, ok(await step(kt, r, 'gui-duyet')), 'duyet')), 'ghi-so'));
    expect([r.status, await sum('64277', 'debit'), await sum(COST, 'debit') - cost0]).toEqual(['posted', 1_000_000, 0]);
    r = ok(await step(ktt, r, 'bo-ghi-so', { reason: 'Đổi lý do' }));
    r = ok(await step(kt, r, 'tinh', { title: r.title, basis: r.basis, reasonCode: '', ...line2 }));
    expect(r.reasonCode).toBeNull();
    r = ok(await step(ktt, ok(await step(ktt, ok(await step(kt, r, 'gui-duyet')), 'duyet')), 'ghi-so'));
    expect([await sum('64277', 'debit') - await sum('64277', 'credit'), await sum(COST, 'debit') - cost0]).toEqual([0, 1_000_000]);
    ok(await step(ktt, r, 'bo-ghi-so', { reason: 'Dọn bảng thử' }));
  });

  it('huỷ bảng nháp: thiếu lý do → chặn ô reason; có lý do → đã huỷ, không còn trong bảng chờ', async () => {
    const r = ok(await req(kt, 'POST', `${M}/chi-ctv`, { period: '2027-03', branchCode: 'CN01', title: 'Chi tháng 03', basis: 'HĐDV 03' }));
    const bad = await step(kt, r, 'huy', { reason: ' ' });
    expect([bad.statusCode, bad.json().error?.code]).toEqual([400, 'VALIDATION_ERROR']);
    expect(bad.body).toContain('reason');
    expect(ok(await req(kt, 'GET', `${M}/chi-ctv/${r.id}`)).status).toBe('draft');
    expect((await step(ctx, r, 'huy', { reason: 'Lập nhầm' })).statusCode).toBeLessThan(300);
    expect(ok(await req(kt, 'GET', `${M}/chi-ctv/${r.id}`)).status).toBe('cancelled');
  });

  it('bỏ ghi sổ: đảo phiếu, bảng về nháp; ghi lại được', async () => {
    run = ok(await step(ktt, run, 'bo-ghi-so', { reason: 'Sửa số chi' }));
    expect(run.status).toBe('draft');
    expect([await sum(COST, 'debit') - await sum(COST, 'credit'), await sum('3335', 'credit') - await sum('3335', 'debit')]).toEqual([0, 0]);
  });
});
