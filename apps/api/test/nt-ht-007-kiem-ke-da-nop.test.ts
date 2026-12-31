/**
 * NT-HT-007 — phiếu kiểm kê đã nộp ở app /m (module kiem-ke-ksnb): xem lại số đã đếm, giữ kiểm kê mù cho đếm lần hai.
 * Dữ liệu: CH02 (kho CH02-K1), tồn SP01 = 100, SP02 = 50, SP03 = 30. Chủ đơn vị và hai nhân viên bán hàng của CH02 cùng đếm một nhiệm vụ giao cho cửa hàng.
 */
// [2026-12-31 02:30 PM kiennt] NT-HT-007 — ca phiếu đã nộp, người cộng thêm không được đếm lần hai (đóng góp)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, nguoiViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';
import { nhapTon } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/kiem-ke-ksnb/', import.meta.url));
const manifest = (dir: string) => import(path.join(dir, 'bizcity.module.json'), { with: { type: 'json' } }) as Promise<{ default: { data: { reads: string[] } } }>;
const M = '/api/v1/m/kiem-ke-ksnb';
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const PHOTO = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3]).toString('base64')}`;
type Kiem = { status: string; submittedBy: string; first: string[]; second: string[]; lines: { sku: string; counted: number | null; notFound: boolean }[] };
type Kq = { ok: boolean; error?: string; counted?: number | null; duplicate?: boolean };

describe.skipIf(!existsSync(path.join(DIR, 'bizcity.module.json')))('NT-HT-007 — phiếu kiểm kê đã nộp', () => {
  let ctx: TestCtx; let nv: TestCtx; let nv3: TestCtx; let app: FastifyInstance; let k = 0; let code = '';
  const req = (who: TestCtx, method: 'GET' | 'POST', url: string, payload?: unknown) => app.inject({
    method, url: `${M}/${url}`, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, 'x-chi-nhanh': 'CH02', ...(method === 'GET' ? {} : { 'idempotency-key': `dn-007-${++k}-${Date.now()}` }) },
  });
  const ok = <T>(r: { statusCode: number; body: string; json: () => { data: T } }) => { expect(r.statusCode, r.body.slice(0, 600)).toBeLessThan(300); return r.json().data; };
  const ghi = async (who: TestCtx, sku: string, loose: number, how = 'dem', o: Record<string, unknown> = {}) =>
    ok<{ results: Kq[] }>(await req(who, 'POST', `dem/${code}/ghi`, { items: [{ clientId: `dn-007-may-${++k}`, sku, how, loose, ...o }] })).results[0]!;
  const nop = async (who: TestCtx) => ok<{ status: string; over: number }>(await req(who, 'POST', `dem/${code}/nop`, {}));
  const ds = async (who: TestCtx) => ok<{ items: { code: string; status: string; total: number; counted: number }[] }>(await req(who, 'GET', 'dem-da-nop?branchCodes=CH02')).items;
  const xem = (who: TestCtx) => req(who, 'GET', `dem-da-nop/${code}?branchCode=CH02`);
  const viec = async (who: TestCtx) => ok<{ items: { code: string; mode: number }[] }>(await req(who, 'GET', 'dem?branchCodes=CH02')).items;

  beforeAll(async () => {
    ctx = await setupTenant();
    const tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    for (const [m, dir] of [['kiem-ke-ksnb', DIR], ['pos', path.join(DIR, '../pos')]] as const) await runModuleMigrations(m, path.join(dir, 'migrations'), { reads: (await manifest(dir)).default.data.reads });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-ht-007-dn', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CH02', name: 'Cửa hàng 02' })).status).toBe(201);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: ['SP01', 'SP02', 'SP03'].map((sku) => ({ sku, name: `Sữa ${sku}`, unit: 'Hộp' })) })).status).toBeLessThan(300);
    expect((await call(ctx, 'POST', '/api/v1/warehouses', { code: 'CH02-K1', branchCode: 'CH02', name: 'Kho CH02', isDefault: true })).status).toBe(201);
    await sql`UPDATE products SET barcode = '893000000' || right(sku, 1) || '123' WHERE tenant_id = ${tenantId}`.execute(db);
    await nhapTon(ctx, 'CH02', [['SP01', 100, 'Hộp'], ['SP02', 50, 'Hộp'], ['SP03', 30, 'Hộp']], '2026-10-01', 'NHAP-DN-CH02', 'CH02-K1');
    const id = (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = 'CH02'`.execute(db)).rows[0]!.id;
    nv = await nguoiViTri(ctx, VI_TRI.thuNgan, 'nv007dn@ketoan.local', { type: 'branch', id });
    nv3 = await nguoiViTri(ctx, VI_TRI.thuNgan, 'nv007dn3@ketoan.local', { type: 'branch', id });
    code = ok<{ task: { code: string } }>(await req(ctx, 'POST', 'nhiem-vu', { branchCode: 'CH02', warehouseCode: 'CH02-K1', kind: 'luan-phien', countDate: TODAY, dueAt: `${TODAY}T23:59:00+07:00`,
      note: '', counters: [], toShop: true, skus: ['SP01', 'SP02', 'SP03'].map((sku) => ({ sku })), assign: true })).task.code;
  });

  it('chưa nộp thì chưa có ở Đã kiểm, mở thẳng bị từ chối', async () => {
    expect(await ds(ctx)).toEqual([]);
    expect((await xem(ctx)).statusCode).toBe(403);
  });

  it('hai người cùng góp số của một mặt hàng: không ai trong hai người được đếm lần hai', async () => {
    expect(await ghi(ctx, 'SP01', 40)).toMatchObject({ ok: true, counted: 40 });
    expect((await ghi(nv, 'SP01', 9)).error).toContain('Người khác vừa đếm mã này (40)');
    expect(await ghi(nv, 'SP01', 25, 'cong')).toMatchObject({ ok: true, counted: 65 });
    expect(await ghi(ctx, 'SP02', 50)).toMatchObject({ counted: 50 });
    expect(await ghi(ctx, 'SP03', 30)).toMatchObject({ counted: 30 });
    expect(await nop(nv)).toMatchObject({ status: 'cho-dem-2', over: 1 });
    for (const who of [ctx, nv]) expect((await req(who, 'GET', `dem/${code}?branchCode=CH02`)).statusCode).toBe(403);
    expect(await viec(ctx)).toEqual([]);
    expect(await viec(nv3)).toMatchObject([{ code, mode: 2 }]);
  });

  it('chờ đếm lần hai: người đếm lần một xem được số, người còn đếm lần hai được thì không', async () => {
    expect(await ds(ctx)).toMatchObject([{ code, status: 'cho-dem-2', total: 3, counted: 3 }]);
    const r = await xem(nv);
    const d = ok<Kiem>(r);
    expect(d.lines).toEqual([{ sku: 'SP01', name: 'Sữa SP01', baseUnit: 'Hộp', counted: 65, notFound: false }, expect.objectContaining({ sku: 'SP02', counted: 50 }), expect.objectContaining({ sku: 'SP03', counted: 30 })]);
    expect(d.first).toHaveLength(2);
    expect(r.body).not.toMatch(/"(book|cost|diff|over|value)/);
    expect(await ds(nv3)).toEqual([]);
    expect((await xem(nv3)).statusCode).toBe(403);
  });

  it('đếm lần hai xong: hiện số lần hai, mọi người đếm của cửa hàng xem được', async () => {
    expect(await ghi(nv3, 'SP01', 98, 'dem', { photos: [PHOTO] })).toMatchObject({ ok: true, counted: 98 });
    expect(ok<Kiem>(await xem(ctx))).toMatchObject({ second: [], lines: [{ sku: 'SP01', counted: 65 }, {}, {}] });
    expect((await nop(nv3)).status).toBe('cho-chot');
    for (const who of [ctx, nv, nv3]) {
      expect(await ds(who)).toMatchObject([{ code, status: 'cho-chot' }]);
      expect(ok<Kiem>(await xem(who))).toMatchObject({ status: 'cho-chot', lines: [{ sku: 'SP01', counted: 98 }, { counted: 50 }, { counted: 30 }] });
    }
    expect(ok<Kiem>(await xem(ctx)).second).toHaveLength(1);
  });

  it('trả lại: rời thẻ Đã kiểm; người bị thay số được đếm lần hai, Không tìm thấy hiện đúng', async () => {
    ok(await req(ctx, 'POST', `nhiem-vu/${code}/tra-lai`, { skus: ['SP01'], reason: 'Chưa đếm kệ trong' }));
    expect(await ds(ctx)).toEqual([]);
    await ghi(ctx, 'SP01', 10);
    expect(await ghi(nv, 'SP01', 0, 'lai')).toMatchObject({ counted: 0 });
    expect(await ghi(nv, 'SP01', 0, 'khong-thay')).toMatchObject({ ok: true, counted: 0 });
    expect(await nop(nv)).toMatchObject({ status: 'cho-dem-2', over: 1 });
    expect(await viec(ctx)).toMatchObject([{ code, mode: 2 }]);
    expect((await xem(ctx)).statusCode).toBe(403);
    expect(ok<Kiem>(await xem(nv)).lines[0]).toMatchObject({ sku: 'SP01', counted: 0, notFound: true });
  });

  it('chi nhánh ngoài phạm vi bị từ chối', async () => {
    expect((await req(nv, 'GET', 'dem-da-nop?branchCodes=CN01')).statusCode).toBe(403);
  });
});
