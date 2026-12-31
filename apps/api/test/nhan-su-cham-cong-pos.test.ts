/**
 * PHASE-044 — B12 / NT-NS-018: lượt chấm công nhận từ POS (cầu nối gửi bằng khoá API), ghép hồ sơ theo danh tính WordPress, xem gần như ngay.
 * Trên CSDL test, dữ liệu giả: hồ sơ NVP1 (email nvp1@ketoan.local), NVP2 (không email), tài khoản WordPress wp:101, wp:102, wp:103.
 * Kiểm: chỉ khoá API gửi được (phiên đăng nhập bị chặn); gửi lặp không ghi hai lần; bản cũ đến sau không đè bản mới; email trùng → tự ghép;
 * không trùng → Chưa ghép, ghép tay một lần thì lượt cũ và lượt sau đều gắn hồ sơ; chi nhánh lạ → cả lô bị từ chối; đơn vị khác không thấy lượt;
 * nhận lượt không đụng bảng công.
 */
// [2026-12-24 10:30 AM khanhtd] PHASE-044 — B12 / NT-NS-018: test nhận lượt chấm POS, ghép hồ sơ (đóng góp)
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
import { setupTenant, type TestCtx } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/nhan-su/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.dimensions', 'bizcity_read.partners'];
const M = '/api/v1/m/nhan-su';

type Res = { statusCode: number; body: string; json: () => { data: any; error?: any } };

const punch = (o: Record<string, unknown> = {}) => ({
  site: 'blog-1', recordId: 1, wpSub: 'wp:101', email: 'NVP1@ketoan.local', name: 'NV một', branchCode: 'CN01', workDate: '2026-12-02',
  shiftCode: 'S', shiftName: 'Ca sáng', checkInAt: '2026-12-02T01:05:00Z', checkOutAt: '2026-12-02T09:00:00Z', status: 'di_muon',
  lateMinutes: 5, workedMinutes: 475, workValue: 1, updatedAt: '2026-12-02T09:00:05Z', ...o,
});

describe.skipIf(!HAS)('PHASE-044 — chấm công POS: nhận lượt, ghép hồ sơ', () => {
  let ctx: TestCtx;
  let other: TestCtx;
  let app: FastifyInstance;
  let k = 0;
  const idem = () => ({ 'idempotency-key': `nhan-su-ccpos-${++k}-${Date.now()}` });
  const byKey = (who: TestCtx, payload: unknown, key = idem()) =>
    app.inject({ method: 'POST', url: `${M}/cham-cong-pos/luot`, payload: payload as never, headers: { 'x-api-key': who.apiKey, ...key } }) as Promise<Res>;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : idem()) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data; };
  const list = async (who: TestCtx, q = '') => ok(await req(who, 'GET', `${M}/cham-cong-pos?from=2026-12-01&to=2026-12-31${q}`));
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-ccpos', trx as never); });
    app = await buildApp();
    for (const code of ['NVP1', 'NVP2']) {
      ok(await req(ctx, 'PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` }));
      ok(await req(ctx, 'POST', `${M}/nhan-vien`, { code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [] })).id;
    }
    for (const e of ok(await req(ctx, 'GET', `${M}/nhan-vien`)).items as any[]) ids[e.code] = e.id;
    const e = ok(await req(ctx, 'GET', `${M}/nhan-vien/${ids.NVP1}`));
    ok(await req(ctx, 'POST', `${M}/nhan-vien/${ids.NVP1}/quyen`, { id: ids.NVP1, version: e.version, positionId: null, scopeCodes: [], loginEmail: 'nvp1@ketoan.local' }));
    other = await setupTenant();
  });

  it('phiên đăng nhập không gửi được lượt chấm, dù là chủ đơn vị', async () => {
    const r = await req(ctx, 'POST', `${M}/cham-cong-pos/luot`, { punches: [punch()] });
    expect(r.statusCode).toBe(403);
  });

  it('khoá API gửi lượt: email trùng hồ sơ → tự ghép; gửi lặp cùng bản không ghi thêm', async () => {
    const a = ok(await byKey(ctx, { punches: [punch(), punch({ recordId: 2, wpSub: 'wp:102', email: 'la@ketoan.local', name: 'NV hai' })] }));
    expect([a.created, a.updated, a.autoLinked, a.unmatchedPeople]).toEqual([2, 0, 1, 1]);
    const again = ok(await byKey(ctx, { punches: [punch()] }));
    expect([again.created, again.updated, again.skippedOlder]).toEqual([0, 0, 1]);
    const l = await list(ctx);
    expect(l.count).toBe(2);
    const p1 = l.items.find((x: any) => x.recordId === '1');
    expect([p1.employeeCode, p1.lateMinutes, p1.workValue, p1.status]).toEqual(['NVP1', 5, 1, 'di_muon']);
    expect(l.unmatched).toBe(1);
    expect(ok(await req(ctx, 'GET', `${M}/nhan-vien/${ids.NVP1}`)).wpSub).toBe('wp:101');
  });

  it('bản sửa mới hơn đè bản cũ; bản cũ đến sau bị bỏ qua', async () => {
    const newer = ok(await byKey(ctx, { punches: [punch({ lateMinutes: 0, status: 'dung_gio', updatedAt: '2026-12-02T10:00:00Z' })] }));
    expect(newer.updated).toBe(1);
    const older = ok(await byKey(ctx, { punches: [punch({ lateMinutes: 30, status: 'di_muon', updatedAt: '2026-12-02T09:30:00Z' })] }));
    expect(older.skippedOlder).toBe(1);
    const p1 = (await list(ctx)).items.find((x: any) => x.recordId === '1');
    expect([p1.lateMinutes, p1.status]).toEqual([0, 'dung_gio']);
  });

  it('ghép tay một lần: lượt cũ và lượt sau của tài khoản đó gắn hồ sơ', async () => {
    const g = ok(await req(ctx, 'POST', `${M}/cham-cong-pos/ghep`, { wpSub: 'wp:102', employeeId: ids.NVP2 }));
    expect([g.employeeCode, g.linked]).toEqual(['NVP2', 1]);
    ok(await byKey(ctx, { punches: [punch({ recordId: 3, wpSub: 'wp:102', email: 'la@ketoan.local', workDate: '2026-12-03', updatedAt: '2026-12-03T09:00:00Z' })] }));
    const mine = await list(ctx, `&employeeId=${ids.NVP2}`);
    expect(mine.items.map((x: any) => x.recordId).sort()).toEqual(['2', '3']);
    expect((await list(ctx, '&unmatched=true')).count).toBe(0);
    // Hồ sơ đã ghép wp:102 không ghép thêm tài khoản khác
    ok(await byKey(ctx, { punches: [punch({ recordId: 4, wpSub: 'wp:103', email: '', updatedAt: '2026-12-03T09:00:00Z' })] }));
    const dup = await req(ctx, 'POST', `${M}/cham-cong-pos/ghep`, { wpSub: 'wp:103', employeeId: ids.NVP2 });
    expect(dup.statusCode).toBe(400);
    expect(dup.body).toContain('NS_CCPOS_LINKED');
  });

  it('chi nhánh lạ → cả lô bị từ chối, không lượt nào được ghi', async () => {
    const before = (await list(ctx)).count;
    const r = await byKey(ctx, { punches: [punch({ recordId: 9, updatedAt: '2026-12-09T09:00:00Z' }), punch({ recordId: 10, branchCode: 'KHONG-CO' })] });
    expect(r.statusCode).toBe(400);
    expect(r.body).toContain('NS_CCPOS_BRANCH');
    expect((await list(ctx)).count).toBe(before);
  });

  it('đơn vị khác không thấy lượt; nhận lượt không tạo bảng công', async () => {
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    expect((await list(other)).count).toBe(0);
    const tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
    const n = await db.transaction().execute(async (trx) => {
      await sql`SET LOCAL ROLE NONE`.execute(trx);
      return (await sql<{ n: number }>`SELECT count(*)::int AS n FROM mod_nhan_su.timesheet_days WHERE tenant_id = ${tenantId}`.execute(trx)).rows[0]!.n;
    });
    expect(n).toBe(0);
  });

  // [2026-12-24 12:10 PM khanhtd] PHASE-044 — B12: Lấy công từ POS vào bảng công đang mở; ngày sửa tay giữ nguyên (đóng góp)
  it('Lấy công từ POS: điền ngày chưa ai sửa, giữ ngày sửa tay, ngày cần xem không điền, lượt xoá trả ngày về lịch', async () => {
    for (const code of ['NVP1', 'NVP2']) {
      const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: ids[code], contractNo: `HD-${code}`, kind: 'indefinite', startDate: '2026-01-01', baseSalary: 8000000 })).contract;
      ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    }
    const ts0 = ok(await req(ctx, 'POST', `${M}/bang-cong`, { period: '2026-12', branchCode: 'CN01' }));
    // NVP2 ngày 03: người chấm sửa tay thành R → lần lấy từ POS không được đè
    const ts1 = ok(await req(ctx, 'POST', `${M}/bang-cong/${ts0.id}/ngay`, { version: ts0.version, days: [{ employeeId: ids.NVP2, date: '2026-12-03', code: 'R' }] }));
    ok(await byKey(ctx, { punches: [
      punch({ recordId: 21, workDate: '2026-12-05', checkOutAt: null, status: 'thieu', workValue: 0, updatedAt: '2026-12-05T09:00:00Z' }),
      punch({ recordId: 22, workDate: '2026-12-06', workedMinutes: 300, status: 'dung_gio', updatedAt: '2026-12-06T09:00:00Z' }),
      punch({ recordId: 23, workDate: '2026-12-07', checkInAt: null, checkOutAt: null, leaveType: 'co_phep', status: 'nghi_co_phep', workValue: 0, workedMinutes: 0, updatedAt: '2026-12-07T09:00:00Z' }),
    ] }));
    const r = ok(await req(ctx, 'POST', `${M}/bang-cong/${ts1.id}/lay-pos`, { version: ts1.version }));
    const day = (t: any, code: string, date: string) => t.employees.find((e: any) => e.employeeCode === code).days.find((d: any) => d.date === date);
    expect([r.result.filled, r.result.skippedEdited, r.result.unmatched]).toEqual([4, 1, 1]);
    expect(r.result.review).toEqual([{ employeeId: ids.NVP1, date: '2026-12-05', reason: 'missing_out' }]);
    expect([day(r.timesheet, 'NVP1', '2026-12-02').code, day(r.timesheet, 'NVP1', '2026-12-02').source]).toEqual(['X', 'pos']);
    expect([day(r.timesheet, 'NVP1', '2026-12-06').code, day(r.timesheet, 'NVP1', '2026-12-06').otHours]).toEqual(['N', 5]);
    expect(day(r.timesheet, 'NVP1', '2026-12-07').code).toBe('P');
    expect([day(r.timesheet, 'NVP2', '2026-12-03').code, day(r.timesheet, 'NVP2', '2026-12-03').source]).toEqual(['R', 'manual']);
    // Lấy lại khi không có gì đổi: không ghi thêm
    const again = ok(await req(ctx, 'POST', `${M}/bang-cong/${ts1.id}/lay-pos`, { version: r.timesheet.version }));
    expect([again.result.filled, again.result.unchanged]).toEqual([0, 4]);
    // Xoá lượt 07 ở POS → ngày về mã mặc định của lịch
    ok(await byKey(ctx, { punches: [punch({ recordId: 23, workDate: '2026-12-07', checkInAt: null, checkOutAt: null, leaveType: 'co_phep', status: 'nghi_co_phep', workValue: 0, workedMinutes: 0, deleted: true, updatedAt: '2026-12-07T10:00:00Z' })] }));
    const back = ok(await req(ctx, 'POST', `${M}/bang-cong/${ts1.id}/lay-pos`, { version: again.timesheet.version }));
    expect(back.result.reset).toBe(1);
    expect([day(back.timesheet, 'NVP1', '2026-12-07').code, day(back.timesheet, 'NVP1', '2026-12-07').source]).toEqual(['X', 'auto']);
    // Bảng đã chốt thì không lấy được nữa
    const closed = ok(await req(ctx, 'POST', `${M}/bang-cong/${ts1.id}/chot`, { version: back.timesheet.version }));
    const late = await req(ctx, 'POST', `${M}/bang-cong/${ts1.id}/lay-pos`, { version: closed.version });
    expect(late.statusCode).toBe(409);
  });

  // [2026-12-29 02:10 PM khanhtd] PHASE-044 — cảnh báo đỏ giờ làm thêm / tháng ở bảng công và thẻ POS (đóng góp)
  it('cảnh báo giờ làm thêm tháng: vượt mốc NSU09 thì đỏ ở bảng công và thẻ POS; đúng bằng mốc hoặc mốc 0 thì không', async () => {
    const dat = async (v: number) => ok(await req(ctx, 'PUT', '/api/v1/settings/values/bizcity.nhan_su.ot_warn_hours', { value: v, reason: 'Thử cảnh báo làm thêm' }));
    const ts = (ok(await req(ctx, 'GET', `${M}/bang-cong?period=2026-12`)).items as any[]).find((t) => t.branchCode === 'CN01');
    const detail = async () => ok(await req(ctx, 'GET', `${M}/bang-cong/${ts.id}`));
    const emp = (d: any, code: string) => d.employees.find((e: any) => e.employeeCode === code);
    // Chưa khai: mốc 35; NVP1 có 5 giờ làm thêm (ngày nghỉ tuần 06) → không đỏ
    let d = await detail();
    expect([d.otWarnHours, emp(d, 'NVP1').otHours, emp(d, 'NVP1').otOver, d.otOverCount]).toEqual([35, 5, false, 0]);
    await dat(4);
    d = await detail();
    expect([emp(d, 'NVP1').otOver, emp(d, 'NVP2').otOver, d.otOverCount]).toEqual([true, false, 1]);
    await dat(5);
    expect((await detail()).otOverCount).toBe(0);
    // Thẻ POS: cộng phút làm thêm cả tháng của người chấm, bỏ lượt đã xoá
    ok(await byKey(ctx, { punches: [
      punch({ recordId: 31, workDate: '2026-12-08', overtimeMinutes: 240, updatedAt: '2026-12-08T09:00:00Z' }),
      punch({ recordId: 32, workDate: '2026-12-09', overtimeMinutes: 90, updatedAt: '2026-12-09T09:00:00Z' }),
      punch({ recordId: 33, workDate: '2026-12-10', overtimeMinutes: 600, deleted: true, updatedAt: '2026-12-10T09:00:00Z' }),
    ] }));
    await dat(5);
    let l = await list(ctx);
    const p1 = (l.items as any[]).find((p) => p.recordId === '31');
    expect([l.otWarnHours, p1.monthOtHours, p1.otOver]).toEqual([5, 5.5, true]);
    await dat(0);
    l = await list(ctx);
    expect((l.items as any[]).some((p) => p.otOver)).toBe(false);
  });

  // [2026-12-30 09:19 AM khanhtd] PHASE-044 — mã công G làm theo giờ: nhập tay và lấy từ POS (đóng góp)
  it('ngày làm theo giờ (G): 3 giờ = 0,375 công; thiếu giờ bị chặn; POS dưới nửa công điền G với giờ thật', async () => {
    const ts = (ok(await req(ctx, 'GET', `${M}/bang-cong?period=2026-12`)).items as any[]).find((t) => t.branchCode === 'CN01');
    let d = ok(await req(ctx, 'GET', `${M}/bang-cong/${ts.id}`));
    if (d.status === 'closed') d = ok(await req(ctx, 'POST', `${M}/bang-cong/${ts.id}/mo-lai`, { version: d.version, reason: 'Thử mã G' }));
    const emp = (t: any, code: string) => t.employees.find((e: any) => e.employeeCode === code);
    const before = emp(d, 'NVP2').summary.paidDays;
    // Thiếu giờ → chặn
    const bad = await req(ctx, 'POST', `${M}/bang-cong/${ts.id}/ngay`, { version: d.version, days: [{ employeeId: ids.NVP2, date: '2026-12-14', code: 'G' }] });
    expect(bad.statusCode).toBeGreaterThanOrEqual(400);
    expect(bad.body).toContain('NS_CC_G_HOURS');
    const t1 = ok(await req(ctx, 'POST', `${M}/bang-cong/${ts.id}/ngay`, { version: d.version, days: [{ employeeId: ids.NVP2, date: '2026-12-14', code: 'G', workHours: 3 }] }));
    const g = emp(t1, 'NVP2').days.find((x: any) => x.date === '2026-12-14');
    expect([g.code, g.workHours]).toEqual(['G', 3]);
    expect(emp(t1, 'NVP2').summary.paidDays).toBeCloseTo(before - 1 + 0.375, 4);
    // Đổi lại X thì bỏ giờ làm
    const t2 = ok(await req(ctx, 'POST', `${M}/bang-cong/${ts.id}/ngay`, { version: t1.version, days: [{ employeeId: ids.NVP2, date: '2026-12-14', code: 'X' }] }));
    expect(emp(t2, 'NVP2').days.find((x: any) => x.date === '2026-12-14').workHours ?? 0).toBe(0);
    // POS: lượt 3 giờ (0,375 công) của NVP1 ngày 15 → G3
    ok(await byKey(ctx, { punches: [punch({ recordId: 41, workDate: '2026-12-15', checkInAt: '2026-12-15T01:00:00Z', checkOutAt: '2026-12-15T04:00:00Z', status: 've_som', workedMinutes: 180, workValue: 0.375, updatedAt: '2026-12-15T04:00:05Z' })] }));
    const r = ok(await req(ctx, 'POST', `${M}/bang-cong/${ts.id}/lay-pos`, { version: t2.version }));
    const p15 = emp(r.timesheet, 'NVP1').days.find((x: any) => x.date === '2026-12-15');
    expect([p15.code, p15.workHours, p15.source]).toEqual(['G', 3, 'pos']);
    expect(r.result.review.some((x: any) => x.date === '2026-12-15')).toBe(false);
  });
});
