/**
 * NT-HT-007 — đếm kiểm kê theo khu vực (app /m, module kiem-ke-ksnb).
 * Dữ liệu: CH02 (kho CH02-K1), tồn SP01 = 100, SP02 = 50, SP03 = 30. Chủ đơn vị và nhân viên bán hàng của CH02 cùng đếm một nhiệm vụ giao cho cửa hàng.
 */
// [2026-12-31 11:15 AM kiennt] NT-HT-007 — ca đếm theo khu vực (đóng góp)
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
type DemLine = { sku: string; counted: number | null; notFound: boolean; barcodes: string[]; areas: { area: string; qty: number; mine: boolean }[] };
type Dem = { mode: number; lines: DemLine[]; areas: { name: string; items: number; by: string[] }[] };
type Kq = { ok: boolean; error?: string; counted?: number | null; duplicate?: boolean };

describe.skipIf(!existsSync(path.join(DIR, 'bizcity.module.json')))('NT-HT-007 — đếm kiểm kê theo khu vực', () => {
  let ctx: TestCtx; let nv: TestCtx; let app: FastifyInstance; let k = 0; let code = '';
  const req = (who: TestCtx, method: 'GET' | 'POST', url: string, payload?: unknown) => app.inject({
    method, url: `${M}/${url}`, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, 'x-chi-nhanh': 'CH02', ...(method === 'GET' ? {} : { 'idempotency-key': `kv-007-${++k}-${Date.now()}` }) },
  });
  const ok = <T>(r: { statusCode: number; body: string; json: () => { data: T } }) => { expect(r.statusCode, r.body.slice(0, 600)).toBeLessThan(300); return r.json().data; };
  const ghi = async (who: TestCtx, sku: string, area: string, loose: number, how = 'dem', o: Record<string, unknown> = {}) =>
    ok<{ results: Kq[] }>(await req(who, 'POST', `dem/${code}/ghi`, { items: [{ clientId: `kv-007-may-${++k}`, sku, how, loose, ...(area ? { area } : {}), ...o }] })).results[0]!;
  const mo = async (who: TestCtx) => ok<Dem>(await req(who, 'GET', `dem/${code}?branchCode=CH02`));
  const dong = async (sku: string, who = ctx) => (await mo(who)).lines.find((l) => l.sku === sku)!;

  beforeAll(async () => {
    ctx = await setupTenant();
    const tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    for (const [m, dir] of [['kiem-ke-ksnb', DIR], ['pos', path.join(DIR, '../pos')]] as const) await runModuleMigrations(m, path.join(dir, 'migrations'), { reads: (await manifest(dir)).default.data.reads });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-ht-007-kv', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CH02', name: 'Cửa hàng 02' })).status).toBe(201);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: ['SP01', 'SP02', 'SP03'].map((sku) => ({ sku, name: `Sữa ${sku}`, unit: 'Hộp' })) })).status).toBeLessThan(300);
    expect((await call(ctx, 'POST', '/api/v1/warehouses', { code: 'CH02-K1', branchCode: 'CH02', name: 'Kho CH02', isDefault: true })).status).toBe(201);
    await sql`UPDATE products SET barcode = '893000000' || right(sku, 1) || '123' WHERE tenant_id = ${tenantId}`.execute(db);
    await nhapTon(ctx, 'CH02', [['SP01', 100, 'Hộp'], ['SP02', 50, 'Hộp'], ['SP03', 30, 'Hộp']], '2026-10-01', 'NHAP-KV-CH02', 'CH02-K1');
    const id = (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = 'CH02'`.execute(db)).rows[0]!.id;
    nv = await nguoiViTri(ctx, VI_TRI.thuNgan, 'nv007kv@ketoan.local', { type: 'branch', id });
    code = ok<{ task: { code: string } }>(await req(ctx, 'POST', 'nhiem-vu', { branchCode: 'CH02', warehouseCode: 'CH02-K1', kind: 'luan-phien', countDate: TODAY, dueAt: `${TODAY}T23:59:00+07:00`,
      note: '', counters: [], toShop: true, skus: ['SP01', 'SP02', 'SP03'].map((sku) => ({ sku })), assign: true })).task.code;
  });

  it('một mặt hàng ở hai khu vực, hai người đếm → cộng lại; màn đếm có mã vạch', async () => {
    expect(await ghi(ctx, 'SP01', 'Quầy sữa', 40)).toMatchObject({ ok: true, counted: 40 });
    expect(await ghi(nv, 'SP01', 'Kho sau', 25)).toMatchObject({ ok: true, counted: 65 });
    const l = await dong('SP01');
    expect(l.counted).toBe(65);
    expect(l.barcodes).toContain('8930000001123');
    expect(l.areas).toMatchObject([{ area: 'Quầy sữa', qty: 40, mine: true }, { area: 'Kho sau', qty: 25, mine: false }]);
  });

  it('đếm lại chỉ thay số của khu vực đó; cộng thêm chỉ cộng vào khu vực đó; tên khác hoa thường là một khu vực', async () => {
    expect(await ghi(ctx, 'SP01', 'quầy  sữa', 30, 'lai')).toMatchObject({ counted: 55 });
    expect(await ghi(ctx, 'SP01', 'Quầy sữa', 5, 'cong')).toMatchObject({ counted: 60 });
    expect((await mo(ctx)).areas.map((a) => [a.name, a.items])).toEqual([['Quầy sữa', 1], ['Kho sau', 1]]);
  });

  it('không đè số người khác ở cùng khu vực; gửi lặp không cộng hai lần', async () => {
    const r = await ghi(nv, 'SP01', 'Quầy sữa', 9);
    expect(r.ok).toBe(false);
    expect(r.error).toContain('ở Quầy sữa (35)');
    const it = { clientId: 'kv-007-gui-lap', sku: 'SP02', how: 'dem', loose: 20, area: 'Quầy sữa' };
    for (const duplicate of [undefined, true]) expect(ok<{ results: Kq[] }>(await req(ctx, 'POST', `dem/${code}/ghi`, { items: [it] })).results[0]!.duplicate).toBe(duplicate);
    expect((await dong('SP02')).counted).toBe(20);
  });

  it('phần đếm không chia khu vực được giữ khi đếm thêm theo khu vực; đếm lại không khu vực thì thay toàn bộ', async () => {
    expect(await ghi(ctx, 'SP02', '', 3, 'cong')).toMatchObject({ counted: 23 });
    expect(await ghi(ctx, 'SP02', 'Quầy sữa', 10, 'lai')).toMatchObject({ counted: 13 });
    expect(await ghi(ctx, 'SP02', '', 50, 'lai')).toMatchObject({ counted: 50 });
    expect((await dong('SP02')).areas).toEqual([]);
  });

  it('Không tìm thấy hàng: bị từ chối khi khu vực khác đã đếm được; đã ghi 0 mà sau đó thấy hàng thì đếm tiếp', async () => {
    expect((await ghi(nv, 'SP01', 'Kệ đồ uống', 0, 'khong-thay')).error).toContain('đã đếm được 60');
    expect(await ghi(nv, 'SP03', 'Kệ đồ uống', 0, 'khong-thay')).toMatchObject({ ok: true, counted: 0 });
    expect(await dong('SP03')).toMatchObject({ counted: 0, notFound: true });
    expect(await ghi(nv, 'SP03', 'Kho sau', 30)).toMatchObject({ counted: 30 });
    expect(await dong('SP03')).toMatchObject({ counted: 30, notFound: false });
  });

  it('nộp: so tổng các khu vực với tồn; ai đã góp số lần một thì không được đếm lần hai', async () => {
    // Chủ ghi sau cùng ở SP01, nhưng nhân viên cũng đã đếm mã này ở Kho sau.
    await ghi(ctx, 'SP01', 'Quầy sữa', 35, 'lai');
    expect(ok<{ status: string; over: number }>(await req(ctx, 'POST', `dem/${code}/nop`, {}))).toMatchObject({ status: 'cho-dem-2', over: 1 });
    for (const who of [ctx, nv]) expect((await req(who, 'GET', `dem/${code}?branchCode=CH02`)).statusCode).toBe(403);
  });

  it('trả lại để đếm bổ sung: xoá cả số theo khu vực', async () => {
    ok(await req(ctx, 'POST', `nhiem-vu/${code}/tra-lai`, { skus: ['SP01'], reason: 'Chưa đếm kệ trong' }));
    expect(await dong('SP01')).toMatchObject({ counted: null, areas: [] });
    expect(await ghi(nv, 'SP01', 'Quầy sữa', 90)).toMatchObject({ counted: 90 });
  });

  it('đếm lần hai: không thấy khu vực hay số lần một', async () => {
    const third = await nguoiViTri(ctx, VI_TRI.thuNgan, 'nv007kv3@ketoan.local', { type: 'branch', id: (await sql<{ id: string }>`SELECT id::text FROM branches WHERE code = 'CH02' AND tenant_id = (SELECT id FROM tenants WHERE code = ${ctx.tenantCode})`.execute(db)).rows[0]!.id });
    expect(ok<{ status: string }>(await req(nv, 'POST', `dem/${code}/nop`, {})).status).toBe('cho-dem-2');
    const d = await mo(third);
    expect(d).toMatchObject({ mode: 2, areas: [], lines: [{ sku: 'SP01', counted: null, areas: [] }] });
    expect(await ghi(third, 'SP01', '', 100, 'dem', { photos: [PHOTO] })).toMatchObject({ ok: true, counted: 100 });
  });
});
