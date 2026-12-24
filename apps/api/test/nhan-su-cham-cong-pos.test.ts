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
});
