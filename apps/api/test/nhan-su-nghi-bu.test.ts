/**
 * PHASE-044 — nghỉ bù: người duyệt đơn làm thêm chọn tính tiền theo giờ hoặc tính nghỉ bù; đơn Nghỉ bù (NB) trừ quỹ — trên CSDL test.
 * Dữ liệu giả: NV401 chi nhánh CN01 từ đầu năm; kỳ 2026-12 (Chủ nhật nghỉ); tỷ lệ đổi 1,5 (NSU09).
 */
// [2026-12-29 04:27 PM khanhtd] PHASE-044 — test nghỉ bù (đóng góp)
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
const PERIOD = '2026-12';

type Finding = { code: string; field: string };
type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown>; error?: { code: string; message: string; details?: { findings?: Finding[] } } } };

describe.skipIf(!HAS)('PHASE-044 — nghỉ bù', () => {
  let ctx: TestCtx; let kt: TestCtx; let ktt: TestCtx;
  let app: FastifyInstance;
  let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-nb-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const codes = (r: Res) => [r.json().error?.code, ...(r.json().error?.details?.findings ?? []).map((f) => f.code)];
  const donTu = (who: TestCtx, body: Record<string, unknown>) => req(who, 'POST', `${M}/don-tu`, { halfDay: false, hours: 0, nightHours: 0, reason: '', employeeId: id, ...body });
  const donAct = (who: TestCtx, d: Record<string, any>, verb: string, extra: Record<string, unknown> = {}) => req(who, 'POST', `${M}/don-tu/${d.id}/${verb}`, { version: d.version, ...extra });
  const quy = async () => ok(await req(ctx, 'GET', `${M}/nghi-bu/${id}`));
  let id = '';
  let tsId = '';
  const day = async (date: string) => { const t = ok(await req(ctx, 'GET', `${M}/bang-cong/${tsId}`)); return { t, d: t.employees[0].days.find((x: any) => x.date === date) }; };

  async function user(email: string, ...viTri: string[]): Promise<TestCtx> {
    const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Pass@12345' });
    expect(u.status, JSON.stringify(u.body)).toBe(201);
    for (const v of viTri) { const g = await ganViTri(ctx, String(u.body.data.id), v); expect(g.status, JSON.stringify(g.body)).toBeLessThan(300); }
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: 'Pass@12345', tenantCode: ctx.tenantCode } });
    expect(login.statusCode, login.body.slice(0, 300)).toBe(200);
    return { ...ctx, token: login.json().data.accessToken ?? login.json().data.token };
  }

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-nb', trx as never); });
    app = await buildApp();
    kt = await user('kt-nb@ketoan.local', VI_TRI.keToanLuong);
    ktt = await user('ktt-nb@ketoan.local', VI_TRI.keToanTruong);
    ok(await req(ctx, 'PUT', '/api/v1/dimensions/employee/NV401', { name: 'Nhân viên NV401' }));
    id = ok(await req(ctx, 'POST', `${M}/nhan-vien`, { code: 'NV401', fullName: 'Nhân viên NV401', branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [] })).employee.id;
    const c = ok(await req(ctx, 'POST', `${M}/hop-dong`, { employeeId: id, contractNo: 'HD-NV401', kind: 'indefinite', startDate: '2026-01-01', baseSalary: 8_000_000 })).contract;
    ok(await req(ctx, 'POST', `${M}/hop-dong/${c.id}/duyet`, { version: c.version }));
    tsId = ok(await req(kt, 'POST', `${M}/bang-cong`, { period: '2026-12', branchCode: 'CN01' })).id;
    ok(await req(ctx, 'PUT', '/api/v1/settings/values/bizcity.nhan_su.comp_ratio', { value: 150, reason: 'Thử nghỉ bù' }));
  });

  it('duyệt làm thêm "Tính nghỉ bù": không vào bảng công, quỹ cộng giờ × 1,5; "Tính tiền" (mặc định) cộng vào bảng công', async () => {
    const ot1 = ok(await donTu(kt, { kind: 'ot', fromDate: '2026-12-05', toDate: '2026-12-05', hours: 4 }));
    const a1 = ok(await donAct(ktt, ot1, 'duyet', { otMode: 'comp' }));
    expect([a1.status, a1.otMode, a1.compHours]).toEqual(['approved', 'comp', 6]);
    let r = await day('2026-12-05');
    expect(r.d.otHours).toBe(0);
    expect([r.t.employees[0].otHours, r.t.employees[0].compOtHours]).toEqual([4, 4]); // vẫn cộng vào cảnh báo giờ làm thêm tháng
    const ot2 = ok(await donTu(kt, { kind: 'ot', fromDate: '2026-12-07', toDate: '2026-12-07', hours: 2 }));
    const a2 = ok(await donAct(ktt, ot2, 'duyet'));
    expect([a2.otMode, a2.compHours]).toEqual(['pay', 0]);
    r = await day('2026-12-07');
    expect(r.d.otHours).toBe(2);
    expect(await quy()).toMatchObject({ earned: 6, used: 0, pending: 0, available: 6 });
  });

  it('đơn Nghỉ bù: vượt quỹ bị chặn; nửa ngày trừ 4 giờ, duyệt ghi NB (hưởng lương); không có ngày đi làm thì chặn', async () => {
    expect(codes(await donTu(kt, { kind: 'comp', fromDate: '2026-12-08', toDate: '2026-12-08' }))).toContain('NS_NB_OVER_BALANCE');
    expect(codes(await donTu(kt, { kind: 'comp', fromDate: '2026-12-13', toDate: '2026-12-13' }))).toContain('NS_NB_NO_WORKDAY');
    const nb = ok(await donTu(kt, { kind: 'comp', fromDate: '2026-12-08', toDate: '2026-12-08', halfDay: true }));
    expect(nb.compHours).toBe(4);
    expect(await quy()).toMatchObject({ earned: 6, pending: 4, available: 2 });
    expect(codes(await donTu(kt, { kind: 'comp', fromDate: '2026-12-09', toDate: '2026-12-09', halfDay: true }))).toContain('NS_NB_OVER_BALANCE');
    ok(await donAct(ktt, nb, 'duyet'));
    const r = await day('2026-12-08');
    expect([r.d.code, r.d.halfCode]).toEqual(['X', 'NB']);
    expect(await quy()).toMatchObject({ used: 4, pending: 0, available: 2 });
  });

  it('huỷ đơn làm thêm đã đổi nghỉ bù: chặn khi giờ đã dùng; huỷ đơn Nghỉ bù trước thì huỷ được', async () => {
    const list = ok(await req(ctx, 'GET', `${M}/don-tu?employeeId=${id}`)).items as any[];
    const ot = list.find((x) => x.kind === 'ot' && x.otMode === 'comp');
    const nb = list.find((x) => x.kind === 'comp' && x.status === 'approved');
    expect(codes(await donAct(kt, ot, 'huy', { note: 'Nhập nhầm' }))).toContain('NS_NB_CANCEL_USED');
    ok(await donAct(kt, nb, 'huy', { note: 'Đi làm lại' }));
    expect((await day('2026-12-08')).d.halfCode).toBeNull();
    ok(await donAct(kt, ot, 'huy', { note: 'Nhập nhầm' }));
    expect(await quy()).toMatchObject({ earned: 0, used: 0, available: 0 });
  });
});
