/**
 * PHASE-044 G14 (NT-NS-002) trên CSDL test, dữ liệu giả: đợt trả lương (NSU09), nhắc hạn nộp BH / tờ khai 05/KK / trả lương qua đồng hồ
 * ngày của lõi (`bizcity.clock.daily` → chuông theo quyền, mỗi việc × mức một lần), danh mục vùng lương gắn vùng pháp lý.
 * Đồng hồ chạy ở ngày cố định (26/01/2027, 27/01, 31/01), không phụ thuộc ngày chạy test.
 */
// [2026-12-17 12:40 PM khanhtd] PHASE-044 — G14 / NT-NS-002: test tích hợp đợt trả lương, thông báo hằng ngày, danh mục vùng lương (đóng góp)
// [2026-12-26 04:33 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { beforeAll, describe, expect, it } from 'vitest';
import { dispatchOnce, tickClock } from '@bizcity/platform/core/events';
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

type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { details?: { findings?: { code: string }[] } } } };

const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30 };
const ROUNDS = [
  { seq: 1, label: 'Tạm ứng lương cứng', payDay: 30, monthOffset: 0, kind: 'advance' },
  { seq: 2, label: 'Chi lương, thưởng còn lại', payDay: 15, monthOffset: 1, kind: 'salary' },
];

describe.skipIf(!HAS)('PHASE-044 G14 — nhắc hạn, đợt trả lương, danh mục vùng lương', () => {
  let ctx: TestCtx;
  let kt: TestCtx;
  let ktt: TestCtx;
  let app: FastifyInstance;
  let tenantId: string;
  let k = 0;
  const emp: Record<string, Record<string, any>> = {};
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-g14-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const findings = (r: Res) => (r.json().error?.details?.findings ?? []).map((f) => f.code);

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

  async function employee(code: string, extra: Record<string, unknown> = {}) {
    expect((await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, {
      code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [],
      bankAccount: `0000${code}`, bankName: 'Ngân hàng thử', ...extra,
    })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: `HD-${code}`, kind: 'indefinite', startDate: '2026-01-01', baseSalary: 10_000_000 })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    return e;
  }

  async function postRun(period: string) {
    let s = ok(await req(kt, 'POST', `${M}/bang-luong`, { period, branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    s = ok(await req(kt, 'POST', `${M}/bang-luong/${s.id}/gui-duyet`, { version: s.version }));
    s = ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/duyet`, { version: s.version }));
    ok(await req(ktt, 'POST', `${M}/bang-luong/${s.id}/ghi-so`, { version: s.version }));
  }

  /** Chạy đồng hồ ngày của lõi ở ngày `date` (giờ VN) rồi giao cho subscriber nhắc hạn; trả các thông báo của module. */
  async function daily(date: string) {
    await tickClock(new Date(`${date}T03:00:00Z`), { tenantIds: [tenantId] });
    await dispatchOnce({ tenantId, consumers: ['nhan-su.nhac-han-daily'] });
    return (await sql<{ dedupe_key: string; audience_permission: string; title: string; body: string; link: string }>`
      SELECT dedupe_key, audience_permission, title, body, link FROM notifications WHERE tenant_id = ${tenantId} AND source = 'nhan-su' ORDER BY id`.execute(db)).rows;
  }
  const keys = (rows: { dedupe_key: string }[]) => rows.map((r) => r.dedupe_key.replace('nhan-su:nhac-han:', ''));

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-g14', trx as never); });
    app = await buildApp();
    kt = await user('kt-g14@ketoan.local', VI_TRI.keToanLuong, ['nhan-su:setting-update']); // kế toán không khai cài đặt nhân sự (vị trí nền có quyền này)
    ktt = await user('ktt-g14@ketoan.local', VI_TRI.keToanTruong);
    for (const code of ['BHXH-G14', 'CDCS-G14', 'CQT-G14']) {
      await db.insertInto('partners').values({ tenant_id: tenantId, code, name: `Cơ quan thử ${code}`, kind: 'other' } as never).execute();
    }
    expect((await call(ctx, 'PUT', '/api/v1/posting/reasons/NS-DOAN-PHI', { name: 'Trừ đoàn phí vào lương', kind: 'journal', debitAccount: '33411', creditAccount: '3382' })).status).toBe(200);
    for (const [name, value] of Object.entries({ remit_insurance: 'BHXH-G14', remit_union: 'CDCS-G14', remit_tax: 'CQT-G14', reason_union_fee: 'NS-DOAN-PHI' })) {
      ok(await req(ctx, 'PUT', `/api/v1/settings/values/bizcity.nhan_su.${name}`, { value, reason: 'Cài đặt thử' }));
    }
    emp.NV701 = await employee('NV701');
    emp.NV702 = await employee('NV702');
    ok(await req(ctx, 'POST', `${M}/don-vi-bhxh`, { code: 'U-G14', name: 'BHXH thử', province: 'Tỉnh thử', partnerCode: 'BHXH-G14', branchCodes: ['CN01'] }));
    await postRun('2026-12');
    await postRun('2027-01');
  });

  it('đợt trả lương: lưu cả danh sách, đọc lại; đợt trùng / ngày sai bị chặn; kế toán không có quyền khai', async () => {
    expect(ok(await req(ctx, 'POST', `${M}/dot-tra-luong`, { rounds: ROUNDS })).items).toEqual(ROUNDS);
    const r = ok(await req(kt, 'GET', `${M}/dot-tra-luong`));
    expect([r.items, r.remindDays]).toEqual([ROUNDS, 5]);
    expect(findings(await req(ctx, 'POST', `${M}/dot-tra-luong`, { rounds: [ROUNDS[0], { ...ROUNDS[1], seq: 1 }] }))).toEqual(['NS_DT_SEQ_DUP']);
    expect(findings(await req(ctx, 'POST', `${M}/dot-tra-luong`, { rounds: [{ ...ROUNDS[0], payDay: 0 }] }))).toEqual(['NS_DT_DAY']);
    expect((await req(kt, 'POST', `${M}/dot-tra-luong`, { rounds: [] })).statusCode).toBe(403);
  });

  it('nhắc hằng ngày 26/01/2027 (nhắc trước 5 ngày): đợt 1 kỳ 01 sắp hạn, đợt 2 kỳ 12 quá hạn, kỳ 11 phải trả lãi, BH, tờ khai quý 4', async () => {
    const rows = await daily('2027-01-26');
    const got = keys(rows);
    expect(got).toEqual(expect.arrayContaining([
      'luong:1:2027-01:sap-han', 'luong:2:2026-12:qua-han', 'luong:2:2026-11:tra-lai',
      'bh:U-G14:2027-01:sap-han', 'bh:U-G14:2026-12:qua-han', 'thue:2026-Q4:sap-han',
    ]));
    expect(got.some((x) => x.startsWith('luong:2:2027-01'))).toBe(false); // ngày trả 15/02/2027 còn xa
    const tax = rows.find((r) => r.dedupe_key.endsWith('thue:2026-Q4:sap-han'))!;
    expect([tax.audience_permission, tax.link]).toEqual(['nhan-su:personal-income-tax-read', '/app/nhan-su/thue-tncn']);
    const r1 = rows.find((r) => r.dedupe_key.endsWith('luong:1:2027-01:sap-han'))!;
    expect([r1.audience_permission, r1.link, r1.body]).toEqual(['nhan-su:salary-payment-read', '/app/nhan-su/tam-ung', 'Ngày trả 30/01/2027, còn 4 ngày; 2 người chưa tạm ứng (CN01)']);
    const r2 = rows.find((r) => r.dedupe_key.endsWith('luong:2:2026-12:qua-han'))!;
    expect(r2.body).toBe('Ngày trả 15/01/2027, quá hạn 11 ngày; 1 chi nhánh chưa chi xong: CN01 (đã ghi sổ, còn phải chi)');
    expect(rows.every((r) => !/\d{1,3}(\.\d{3})+/.test(`${r.title} ${r.body}`))).toBe(true); // không số tiền
  });

  it('ngày sau cùng mức không gửi thêm; 31/01 đợt 1 sang quá hạn, đợt 2 kỳ 12 chậm 16 ngày sang phải trả lãi', async () => {
    const before = keys(await daily('2027-01-26'));
    expect(keys(await daily('2027-01-27'))).toEqual(before);
    const after = keys(await daily('2027-01-31'));
    expect(after.filter((x) => !before.includes(x))).toEqual(expect.arrayContaining(['luong:1:2027-01:qua-han', 'luong:2:2026-12:tra-lai']));
    expect(after.length).toBe(new Set(after).size);
  });

  it('khối việc cần làm: trả 200 không cần tham số, không lộ quyền nhận; kế toán xem được', async () => {
    const r = ok(await req(kt, 'GET', `${M}/viec-can-lam`));
    expect([typeof r.today, r.remindDays]).toEqual(['string', 5]);
    expect(r.items.every((x: any) => !('permission' in x) && ['sap-han', 'qua-han', 'tra-lai'].includes(x.level))).toBe(true);
  });

  it('danh mục vùng lương: hồ sơ chọn mục → vùng theo mục; sửa vùng pháp lý → hồ sơ đổi theo; mã trùng / đổi mã / ngừng dùng / không có bị chặn', async () => {
    const z = ok(await req(ctx, 'POST', `${M}/vung-luong`, { code: 'HN-NT', name: 'Nội thành thử', legalRegion: 1 }));
    expect([z.code, z.legalRegion, z.employees, z.synced]).toEqual(['HN-NT', 1, 0, 0]);
    expect(findings(await req(ctx, 'POST', `${M}/vung-luong`, { code: 'hn-nt', name: 'Trùng', legalRegion: 2 }))).toEqual(['NS_VUNG_DUP']);
    expect((await req(kt, 'POST', `${M}/vung-luong`, { code: 'KT', name: 'Kế toán thử', legalRegion: 2 })).statusCode).toBe(403);

    const cur = ok(await req(ctx, 'GET', `${M}/nhan-vien/${emp.NV701!.id}`));
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, { ...cur, wageRegion: 3, wageZoneCode: 'HN-NT', dependents: [] })).employee;
    expect([e.wageZoneCode, e.wageRegion]).toEqual(['HN-NT', 1]);

    const z2 = ok(await req(ctx, 'POST', `${M}/vung-luong`, { id: z.id, rowVersion: z.rowVersion, code: 'HN-NT', name: 'Nội thành thử', legalRegion: 2 }));
    expect([z2.legalRegion, z2.employees, z2.synced]).toEqual([2, 1, 1]);
    const e2 = ok(await req(ctx, 'GET', `${M}/nhan-vien/${emp.NV701!.id}`));
    expect([e2.wageZoneCode, e2.wageRegion]).toEqual(['HN-NT', 2]);
    // Không gửi ô vùng → giữ mục đang gắn (vùng theo mục, không theo wageRegion gửi lên).
    const noZone: Record<string, any> = { ...e2 };
    delete noZone.wageZoneCode;
    const e3 = ok(await req(ctx, 'POST', `${M}/nhan-vien`, { ...noZone, wageRegion: 4, dependents: [] })).employee;
    expect([e3.wageZoneCode, e3.wageRegion]).toEqual(['HN-NT', 2]);

    expect(findings(await req(ctx, 'POST', `${M}/vung-luong`, { id: z.id, rowVersion: z2.rowVersion, code: 'HN-KHAC', name: 'Đổi mã', legalRegion: 2 }))).toEqual(['NS_VUNG_CODE_FIXED']);
    ok(await req(ctx, 'POST', `${M}/vung-luong`, { id: z.id, rowVersion: z2.rowVersion, code: 'HN-NT', name: 'Nội thành thử', legalRegion: 2, isActive: false }));
    const base = { ...(ok(await req(ctx, 'GET', `${M}/nhan-vien/${emp.NV702!.id}`))), dependents: [] };
    expect(findings(await req(ctx, 'POST', `${M}/nhan-vien`, { ...base, wageZoneCode: 'HN-NT' }))).toEqual(['NS_NV_ZONE_INACTIVE']);
    expect(findings(await req(ctx, 'POST', `${M}/nhan-vien`, { ...base, wageZoneCode: 'KHONG-CO' }))).toEqual(['NS_NV_ZONE_UNKNOWN']);
    // Hồ sơ đã gắn mục ngừng dùng vẫn lưu được (giữ mục).
    const e4 = ok(await req(ctx, 'GET', `${M}/nhan-vien/${emp.NV701!.id}`));
    expect(ok(await req(ctx, 'POST', `${M}/nhan-vien`, { ...e4, dependents: [] })).employee.wageZoneCode).toBe('HN-NT');
  });

  // [2026-12-21 08:17 PM khanhtd] PHASE-044 — G14 / NT-NS-002: chặn đổi vùng khi hợp đồng thấp hơn lương tối thiểu vùng mới (kế toán trả lời 21/12) (đóng góp)
  it('đổi vùng khi còn hợp đồng thấp hơn lương tối thiểu vùng mới → NS_VUNG_BELOW_MIN ở hồ sơ và ở mục vùng; hợp đồng đủ mức thì đổi được', async () => {
    expect((await req(ctx, 'PUT', '/api/v1/dimensions/employee/NV703', { name: 'Nhân viên NV703' })).statusCode).toBeLessThan(300);
    const z = ok(await req(ctx, 'POST', `${M}/vung-luong`, { code: 'V4', name: 'Vùng IV thử', legalRegion: 4 }));
    const e = ok(await req(ctx, 'POST', `${M}/nhan-vien`, { code: 'NV703', fullName: 'Nhân viên NV703', branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 4, wageZoneCode: 'V4', status: 'official', dependents: [] })).employee;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: e.id, contractNo: 'HD-NV703', kind: 'indefinite', startDate: '2026-01-01', baseSalary: 4_200_000 })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    const block = (r: Res) => ((r.json() as any).error?.details?.findings ?? []).map((f: any) => [f.code, f.field]);
    const up = await req(ctx, 'POST', `${M}/vung-luong`, { id: z.id, rowVersion: z.rowVersion, code: 'V4', name: 'Vùng IV thử', legalRegion: 1 });
    expect([block(up), (up.json() as any).error?.message]).toEqual([[['NS_VUNG_BELOW_MIN', 'legalRegion']], expect.stringContaining('NV703 (HD-NV703')]);
    expect(ok(await req(ctx, 'GET', `${M}/vung-luong`)).items.find((x: any) => x.code === 'V4').legalRegion).toBe(4); // không lưu nửa chừng
    const cur = { ...ok(await req(ctx, 'GET', `${M}/nhan-vien/${e.id}`)), dependents: [] };
    expect(block(await req(ctx, 'POST', `${M}/nhan-vien`, { ...cur, wageZoneCode: '', wageRegion: 1 }))).toEqual([['NS_VUNG_BELOW_MIN', 'wageRegion']]);
    // NV702 lương 10.000.000: đổi vùng được
    const rich = { ...ok(await req(ctx, 'GET', `${M}/nhan-vien/${emp.NV702!.id}`)), dependents: [] };
    const to4 = ok(await req(ctx, 'POST', `${M}/nhan-vien`, { ...rich, wageZoneCode: '', wageRegion: 4 })).employee;
    expect(ok(await req(ctx, 'POST', `${M}/nhan-vien`, { ...ok(await req(ctx, 'GET', `${M}/nhan-vien/${to4.id}`)), dependents: [], wageZoneCode: '', wageRegion: 1 })).employee.wageRegion).toBe(1);
  });
});
