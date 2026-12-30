/**
 * NT-KHO-020 — ca 42–50: các lỗi tìm thấy khi rà soát lô-gic kiểm soát nội bộ của module kiem-ke-ksnb.
 * Dữ liệu: CH02, CH03, mỗi nơi SP01 = 100, SP02 = 50, SP03 = 30, sổ kho nhận từ hai giờ trước.
 */
// [2026-12-30 09:38 AM kiennt] NT-KHO-020 — ca 42–50 (đóng góp)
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
import { call, ganViTri, nguoiViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';
import { nhapTon } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/kiem-ke-ksnb/', import.meta.url));
const manifest = (dir: string) => import(path.join(dir, 'bizcity.module.json'), { with: { type: 'json' } }) as Promise<{ default: { data: { reads: string[] } } }>;
const M = '/api/v1/m/kiem-ke-ksnb';
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const PHOTO = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3]).toString('base64')}`;
type Line = { sku: string; book: number; c1: number; c2: number | null; diff: number };
type Full = { blind: boolean; task: { code: string; status: string }; lines: Line[]; logs: { action: string; value: string }[]; kho02?: Record<string, unknown> & { lines: { countedQty: number }[] } };
type Alert = { code: string; kind: string; level: string; branchCode: string; docRef: string; sku: string | null; status: string };

describe.skipIf(!existsSync(path.join(DIR, 'bizcity.module.json')))('NT-KHO-020 — rà soát lô-gic kiểm soát nội bộ', () => {
  let ctx: TestCtx; let nv: TestCtx; let soat: TestCtx; let app: FastifyInstance;
  let tenantId = ''; let ownerId = ''; let nvId = ''; let k = 0;
  const req = (who: TestCtx, method: 'GET' | 'POST', url: string, payload?: unknown, branch = 'CH02') => app.inject({
    method, url: url.startsWith('/') ? url : `${M}/${url}`, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${who.token}`, ...(who === nv ? { 'x-chi-nhanh': branch } : {}), ...(method === 'GET' ? {} : { 'idempotency-key': `rs-020-${++k}-${Date.now()}` }) },
  });
  const ok = <T>(r: { statusCode: number; body: string; json: () => { data: T } }) => { expect(r.statusCode, r.body.slice(0, 600)).toBeLessThan(300); return r.json().data; };
  const codes = (r: { json: () => { error?: { details?: { findings?: { code: string }[] } } } }) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const giao = async (skus: string[], over: Record<string, unknown> = {}) => ok<Full>(await req(ctx, 'POST', 'nhiem-vu', {
    branchCode: 'CH02', warehouseCode: 'CH02-K1', kind: 'luan-phien', countDate: TODAY, dueAt: `${TODAY}T23:59:00+07:00`, note: '', counters: [{ id: ownerId, name: 'Chủ' }],
    skus: skus.map((sku) => ({ sku })), assign: true, ...over })).task.code;
  const dem = async (who: TestCtx, code: string, sku: string, loose: number, o: Record<string, unknown> = {}) => {
    const r = ok<{ results: { ok: boolean; error?: string }[] }>(await req(who, 'POST', `dem/${code}/ghi`, { items: [{ clientId: `rs-020-may-${++k}`, sku, how: 'dem', loose, ...o }] }));
    expect(r.results[0]).toMatchObject({ ok: true });
  };
  const nop = async (who: TestCtx, code: string) => ok<{ status: string }>(await req(who, 'POST', `dem/${code}/nop`, {})).status;
  const xem = async (who: TestCtx, code: string) => ok<Full>(await req(who, 'GET', `nhiem-vu/${code}`));
  const canhBao = async (kind: string) => ok<{ items: Alert[] }>(await req(soat, 'GET', `canh-bao?kind=${kind}`)).items;
  /** Giao, đếm lần một, nộp, chốt. */
  const xong = async (sku: string, qty: number, over: Record<string, unknown> = {}) => {
    const code = await giao([sku], over);
    await dem(ctx, code, sku, qty);
    // Đơn vị thử chưa chạy tính giá vốn tháng: gán thẳng giá vốn đã chụp của dòng đếm.
    await sql`UPDATE mod_kiem_ke_ksnb.count_lines SET unit_cost = 1000 WHERE task_id = (SELECT id FROM mod_kiem_ke_ksnb.count_tasks WHERE tenant_id = ${tenantId} AND code = ${code})`.execute(db);
    expect(await nop(ctx, code)).toBe('cho-chot');
    ok(await req(ctx, 'POST', `nhiem-vu/${code}/chot`, {}));
    return code;
  };
  const don = (sku: string, qty: number, truoc: string) => sql`INSERT INTO mod_pos.cho_ghi_so (tenant_id, doc_key, branch_code, business_date, doc_type, doc_no, version, doc, nguoi_lap, trang_thai, created_at)
    VALUES (${tenantId}, ${`pos:rs020:${++k}`}, 'CH02', ${TODAY}, 'sale', ${`RS-${k}`}, 1, ${JSON.stringify({ docType: 'sale', lines: [{ lineKey: 'l1', sku, qty, warehouseCode: 'CH02-K1' }] })}::jsonb, 'test', 'cho', now() - ${truoc}::interval)`.execute(db);

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    for (const [m, dir] of [['kiem-ke-ksnb', DIR], ['pos', path.join(DIR, '../pos')]] as const) await runModuleMigrations(m, path.join(dir, 'migrations'), { reads: (await manifest(dir)).default.data.reads });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-kho-020-rs', trx as never); });
    app = await buildApp();
    const skus = ['SP01', 'SP02', 'SP03'];
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: skus.map((sku) => ({ sku, name: `Sữa ${sku}`, unit: 'Hộp' })) })).status).toBeLessThan(300);
    for (const c of ['CH02', 'CH03']) {
      expect((await call(ctx, 'POST', '/api/v1/branches', { code: c, name: `Cửa hàng ${c}` })).status).toBe(201);
      expect((await call(ctx, 'POST', '/api/v1/warehouses', { code: `${c}-K1`, branchCode: c, name: `Kho ${c}`, isDefault: true })).status).toBe(201);
      await nhapTon(ctx, c, [['SP01', 100, 'Hộp'], ['SP02', 50, 'Hộp'], ['SP03', 30, 'Hộp']], '2026-10-01', `NHAP-RS-${c}`, `${c}-K1`);
    }
    await sql`UPDATE accounting_events SET received_at = now() - interval '2 hours' WHERE tenant_id = ${tenantId}`.execute(db);
    nv = await nguoiViTri(ctx, VI_TRI.thuNgan, 'nv020rs@ketoan.local', { type: 'branch', id: await chiNhanh('CH02') });
    soat = await nguoiViTri(ctx, VI_TRI.kiemSoat, 'soat020rs@ketoan.local');
    ownerId = ok<{ me: { id: string } }>(await req(ctx, 'GET', 'dem')).me.id;
    nvId = ok<{ me: { id: string } }>(await req(nv, 'GET', 'dem?branchCodes=CH02')).me.id;
  });
  const chiNhanh = async (c: string) => (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = ${c}`.execute(db)).rows[0]!.id;

  it('ca 42: người vừa lập vừa đếm không thấy tồn sổ ở mọi lối xem; nộp xong thì thấy; kiểm soát nội bộ vẫn thấy', async () => {
    const code = await giao(['SP01']);
    await dem(ctx, code, 'SP01', 98);
    const f = await xem(ctx, code);
    expect(f.blind).toBe(true);
    expect(f.lines[0]).not.toHaveProperty('book');
    expect(ok<{ items: { code: string; blind: boolean; diff: number | null }[] }>(await req(ctx, 'GET', 'nhiem-vu')).items.find((x) => x.code === code)).toMatchObject({ blind: true, diff: null });
    expect(ok<{ blind: boolean }>(await req(ctx, 'GET', `nhiem-vu/${code}/anh?sku=SP01`)).blind).toBe(true);
    expect((await req(ctx, 'GET', `ksnb/chung-tu/${encodeURIComponent(`KK:${code}`)}`)).statusCode).toBe(403);
    expect(ok<{ tasks: { code: string; diff: number | null }[] }>(await req(ctx, 'GET', `ksnb/cua-hang/CH02?from=${TODAY}&to=${TODAY}`)).tasks.find((x) => x.code === code)?.diff).toBeNull();
    expect((await xem(soat, code)).lines[0]).toMatchObject({ book: 100, c1: 98 });
    expect(await nop(ctx, code)).toBe('cho-chot');
    expect((await xem(ctx, code)).lines[0]).toMatchObject({ book: 100, c1: 98 });
    ok(await req(ctx, 'POST', `nhiem-vu/${code}/cancel`, { reason: 'Dọn bài kiểm' }));
  });

  it('ca 43: huỷ nhiệm vụ đã đếm thiếu → cảnh báo kèm lý do; huỷ khi chưa đếm hoặc đếm khớp → không báo', async () => {
    const cua = async (code: string) => (await canhBao('huy-kiem-ke')).filter((x) => x.docRef === `KK:${code}`);
    const chua = await giao(['SP02']);
    ok(await req(ctx, 'POST', `nhiem-vu/${chua}/cancel`, { reason: 'Giao nhầm' }));
    expect(await cua(chua)).toEqual([]);
    const khop = await giao(['SP02']);
    await dem(ctx, khop, 'SP02', 50);
    ok(await req(ctx, 'POST', `nhiem-vu/${khop}/cancel`, { reason: 'Giao nhầm' }));
    expect(await cua(khop)).toEqual([]);
    const thieu = await giao(['SP02']);
    await dem(ctx, thieu, 'SP02', 20);
    ok(await req(ctx, 'POST', `nhiem-vu/${thieu}/cancel`, { reason: 'Đếm lộn kệ' }));
    expect(await cua(thieu)).toMatchObject([{ level: 'cao', branchCode: 'CH02', status: 'moi', object: expect.stringContaining('Đếm lộn kệ') }]);
  });

  let thang = '';
  it('ca 44: biên bản bịa, sai số đếm, sai số chứng từ → KK_PROPOSAL, nhiệm vụ chưa Hoàn thành; biên bản đúng → Hoàn thành', async () => {
    const code = await xong('SP01', 98);
    const bb = ok<Full>(await req(ctx, 'POST', `nhiem-vu/${code}/bien-ban`, { rows: { SP01: { cause: 'Hàng ở vị trí khác chưa đếm', handle: 'Điều chỉnh giảm' } } }));
    const lap = async (body: unknown) => { const d = ok<{ id: string; docNo: string }>(await req(ctx, 'POST', '/api/v1/kho/kiem-ke', body)); return { id: String(d.id), docNo: d.docNo }; };
    const gui = (proposal: { id: string; docNo: string }) => req(ctx, 'POST', `nhiem-vu/${code}/bien-ban/gui`, { proposal });
    for (const p of [{ id: '999999999', docNo: 'KK-BIA' }, { id: 'abc', docNo: 'KK-BIA' }]) expect(codes(await gui(p))).toEqual(['KK_PROPOSAL']);
    const sai = await lap({ ...bb.kho02!, lines: bb.kho02!.lines.map((l) => ({ ...l, countedQty: 100 })) });
    expect(codes(await gui(sai))).toEqual(['KK_PROPOSAL']);
    const dung = await lap(bb.kho02!);
    expect(codes(await gui({ ...dung, docNo: 'KK-KHAC' }))).toEqual(['KK_PROPOSAL']);
    expect((await xem(ctx, code)).task.status).toBe('da-lap-bb');
    expect(ok<Full>(await gui(dung)).task.status).toBe('hoan-thanh');
    thang = code;
  });

  it('ca 45: cảnh báo tháng đã kết luận không dựng lại khi chốt nhiệm vụ khớp; nhiệm vụ lệch sau đó thì báo lại', async () => {
    const list = () => canhBao('kk-vuot-nguong');
    const a = (await list()).find((x) => x.docRef === `KK:${thang}`)!;
    expect(a.level).toBe('cao');
    ok(await req(ctx, 'POST', `canh-bao/${a.code}/nhan`, {}));
    ok(await req(ctx, 'POST', `canh-bao/${a.code}/ket-luan`, { conclusion: 'khong-vi-pham', reason: 'Hàng để ở kho sau' }));
    const n = (await list()).length;
    await xong('SP03', 30);
    expect((await list()).length).toBe(n);
    await xong('SP01', 97);
    expect((await list()).length).toBe(n + 1);
  });

  it('ca 46: dòng thừa không chọn được "Nghi thất thoát"', async () => {
    const code = await xong('SP01', 102, { branchCode: 'CH03', warehouseCode: 'CH03-K1' });
    const r = await req(ctx, 'POST', `nhiem-vu/${code}/bien-ban`, { rows: { SP01: { cause: 'Nghi thất thoát', handle: 'Điều chỉnh tăng', expl: 'x' } } });
    expect(codes(r)).toEqual(['KK_CAUSE_SURPLUS']);
    expect((await canhBao('nghi-that-thoat'))).toEqual([]);
  });

  it('ca 47: KPI-08 không tính nhiệm vụ nháp và nhiệm vụ chưa tới hạn; quá hạn chưa chốt thì tính', async () => {
    const k8 = async () => ok<{ kpis: { k8: number | null } }>(await req(soat, 'GET', `ksnb/tong-quan?from=${TODAY}&to=${TODAY}`)).kpis.k8;
    expect(await k8()).toBe(100);
    const nhap = await giao(['SP02'], { assign: false });
    const cho = await giao(['SP03']);
    expect(await k8()).toBe(100);
    await sql`UPDATE mod_kiem_ke_ksnb.count_tasks SET due_at = now() - interval '1 second' WHERE tenant_id = ${tenantId} AND code = ${cho}`.execute(db);
    expect(await k8()).toBeLessThan(100);
    for (const c of [nhap, cho]) ok(await req(ctx, 'POST', `nhiem-vu/${c}/cancel`, { reason: 'Dọn bài kiểm' }));
  });

  it('ca 48: người được gán hai chi nhánh thấy nhiệm vụ và cảnh báo của cả hai; chi nhánh ngoài phạm vi → 403', async () => {
    const gd = await nguoiViTri(ctx, VI_TRI.gdcn, 'gd020rs@ketoan.local', { type: 'branch', id: await chiNhanh('CH02') });
    expect((await ganViTri(ctx, gd.userId, VI_TRI.gdcn, { type: 'branch', id: await chiNhanh('CH03') })).status).toBeLessThan(300);
    const c3 = await giao(['SP03'], { branchCode: 'CH03', warehouseCode: 'CH03-K1' });
    ok(await req(ctx, 'POST', 'canh-bao', { branchCode: 'CH03', object: 'Két lệch', level: 'ra-soat' }));
    const nhanh = async (url: string) => [...new Set(ok<{ items: { branchCode: string }[] }>(await req(gd, 'GET', url)).items.map((x) => x.branchCode))].sort();
    for (const u of ['nhiem-vu', 'canh-bao']) {
      expect(await nhanh(`${u}?branchCodes=CH02,CH03`)).toEqual(['CH02', 'CH03']);
      expect(await nhanh(`${u}?branchCodes=CH03`)).toEqual(['CH03']);
      expect((await req(gd, 'GET', `${u}?branchCodes=CH02,CN01`)).statusCode).toBe(403);
    }
    expect(ok<{ stores: { code: string }[] }>(await req(gd, 'GET', `ksnb/tong-quan?from=${TODAY}&to=${TODAY}&branchCodes=CH02,CH03`)).stores.map((x) => x.code).sort()).toEqual(['CH02', 'CH03']);
    ok(await req(ctx, 'POST', `nhiem-vu/${c3}/cancel`, { reason: 'Dọn bài kiểm' }));
  });

  it('ca 49: cửa hàng bán giữa hai lần đếm → lần hai so với tồn lúc đếm lần hai, không báo thiếu giả', async () => {
    const code = await giao(['SP02']);
    await dem(ctx, code, 'SP02', 40); // sổ 50, thiếu 10
    expect(await nop(ctx, code)).toBe('cho-dem-2');
    ok(await req(ctx, 'POST', `nhiem-vu/${code}/dem2`, { counter: { id: nvId, name: 'Nhân viên' } }));
    await don('SP02', 5, '0 seconds');
    await dem(nv, code, 'SP02', 45, { photos: [PHOTO] });
    await don('SP02', 1, '0 seconds');
    await dem(nv, code, 'SP02', 45, { how: 'lai' }); // sửa số trong cùng lượt: không chụp lại
    expect(await nop(nv, code)).toBe('cho-chot');
    const f = await xem(ctx, code);
    expect(f.lines[0]).toMatchObject({ book: 45, c1: 40, c2: 45, diff: 0 });
    expect(f.logs.filter((l) => l.action === 'Chụp tồn sổ lúc đếm lần hai').map((l) => l.value)).toEqual(['50 → 45']);
    ok(await req(ctx, 'POST', `nhiem-vu/${code}/chot`, {}));
  });

  it('ca 50: số đếm lúc mất mạng, gửi muộn → so với tồn ở lúc đếm', async () => {
    const code = await giao(['SP03']);
    await sql`UPDATE mod_kiem_ke_ksnb.count_tasks SET created_at = now() - interval '1 hour' WHERE tenant_id = ${tenantId} AND code = ${code}`.execute(db);
    await don('SP03', 2, '30 minutes'); // bán trước lúc đếm: hàng đã ra khỏi kệ
    await don('SP03', 4, '5 minutes'); // bán sau lúc đếm, trước lúc gửi
    await dem(ctx, code, 'SP03', 28, { at: new Date(Date.now() - 15 * 60_000).toISOString() });
    expect(await nop(ctx, code)).toBe('cho-chot');
    expect((await xem(ctx, code)).lines[0]).toMatchObject({ book: 28, c1: 28, diff: 0 });
  });

  // [2026-12-30 02:37 PM kiennt] NT-KHO-020 — ca 51: tab Phiếu kiểm kê (đóng góp)
  it('ca 51: kiểm soát nội bộ xem lại mọi phiếu và số đếm; phiếu mình đang đếm không có số; ngoài quyền, ngoài phạm vi → 403', async () => {
    type L = { taskCode: string; branchCode: string; sku: string; outside: boolean; book: number | null; c1: number | null; c1By: string; c1Device: string; c2: number | null; c2By: string; c2Device: string; diff: number | null; photos: number };
    type P = { tasks: { code: string; blind: boolean }[]; lines: L[]; truncated: boolean; hidden: number };
    const url = `ksnb/phieu-dem?from=${TODAY}&to=${TODAY}`;
    const lay = async (who: TestCtx, them = '') => ok<P>(await req(who, 'GET', url + them));
    const code = await giao(['SP02', 'SP03'], { branchCode: 'CH03', warehouseCode: 'CH03-K1' });
    await dem(ctx, code, 'SP02', 20, { device: 'iPhone' });
    ok(await req(ctx, 'POST', `dem/${code}/ngoai`, { clientId: `rs-020-ngoai-${++k}`, barcode: 'LA-01', name: 'Hàng lạ', qty: 3, note: '', photos: [] }));
    const cua = (p: P) => p.lines.filter((l) => l.taskCode === code);
    // Người đang đếm: thấy phiếu, không thấy số — kể cả hàng ngoài danh sách.
    const minh = await lay(ctx);
    expect(minh.tasks.find((t) => t.code === code)?.blind).toBe(true);
    expect(cua(minh)).toEqual([]);
    expect(minh.hidden).toBeGreaterThan(0);
    // Kiểm soát nội bộ: chỉ dòng đã đếm (SP03 chưa đếm) và hàng ngoài danh sách.
    expect(cua(await lay(soat))).toMatchObject([
      { sku: 'SP02', outside: false, book: 50, c1: 20, c1Device: 'iPhone', c2: null, c2By: '', diff: -30 }, { sku: 'LA-01', outside: true, book: null, c1: 3, diff: null }]);
    // Đếm lần hai: đủ hai lượt, đúng người và thiết bị từng lượt.
    await dem(ctx, code, 'SP03', 30);
    expect(await nop(ctx, code)).toBe('cho-dem-2');
    const nv3 = await nguoiViTri(ctx, VI_TRI.thuNgan, 'nv020rs3@ketoan.local', { type: 'branch', id: await chiNhanh('CH03') });
    const nv3Id = ok<{ me: { id: string } }>(await req(nv3, 'GET', 'dem?branchCodes=CH03')).me.id;
    ok(await req(ctx, 'POST', `nhiem-vu/${code}/dem2`, { counter: { id: nv3Id, name: 'Nhân viên CH03' } }));
    const r2 = await app.inject({ method: 'POST', url: `${M}/dem/${code}/ghi`, headers: { authorization: `Bearer ${nv3.token}`, 'x-chi-nhanh': 'CH03', 'idempotency-key': `rs-020-${++k}-${Date.now()}` },
      payload: { items: [{ clientId: `rs-020-may-${++k}`, sku: 'SP02', how: 'dem', loose: 49, photos: [PHOTO], device: 'Android' }] } });
    expect(ok<{ results: { ok: boolean }[] }>(r2).results[0]).toMatchObject({ ok: true });
    const sau = cua(await lay(soat, '&branchCodes=CH03')).find((l) => l.sku === 'SP02')!;
    expect(sau).toMatchObject({ c1: 20, c1Device: 'iPhone', c2: 49, c2Device: 'Android', diff: -1, photos: 1 });
    expect(sau.c1By).not.toBe('');
    expect(sau.c2By).not.toBe('');
    expect(sau.c2By).not.toBe(sau.c1By);
    expect((await lay(soat, '&branchCodes=CH02')).lines.every((l) => l.branchCode === 'CH02')).toBe(true);
    // Người chỉ đếm, và giám đốc chi nhánh khác.
    expect((await req(nv3, 'GET', `${url}&branchCodes=CH03`)).statusCode).toBe(403);
    const gd2 = await nguoiViTri(ctx, VI_TRI.gdcn, 'gd2020rs@ketoan.local', { type: 'branch', id: await chiNhanh('CH02') });
    expect((await req(gd2, 'GET', `${url}&branchCodes=CH03`)).statusCode).toBe(403);
    expect(cua(await lay(gd2, '&branchCodes=CH02'))).toEqual([]);
  });

  // [2026-12-30 03:44 PM kiennt] NT-KHO-020 — ca 52: lọc khu vực, nhóm hàng ở KSNB01 (đóng góp)
  it('ca 52: KSNB01 lọc khu vực, nhóm hàng; chỉ số không tách được theo nhóm thì để trống; cảnh báo xếp theo mức', async () => {
    type S = { code: string; area: string; agg: { counted: number }; kpis: Record<string, number | null> };
    type TQ = { kpis: Record<string, number | null>; stores: S[]; topDiff: { sku: string; branchCode: string }[]; alerts: { level: string; branchCode: string }[]; openAlerts: number; areas: { code: string; name: string }[]; groups: { code: string }[] };
    const lay = async (them = '') => ok<TQ>(await req(soat, 'GET', `ksnb/tong-quan?from=${TODAY}&to=${TODAY}${them}`));
    await sql`UPDATE branches SET unit_parent_id = (SELECT id FROM branches WHERE tenant_id = ${tenantId} AND code = 'CN01') WHERE tenant_id = ${tenantId} AND code = 'CH03'`.execute(db);
    await sql`UPDATE mod_kiem_ke_ksnb.count_lines SET group_code = CASE sku WHEN 'SP01' THEN 'NH-A' ELSE 'NH-B' END WHERE tenant_id = ${tenantId}`.execute(db);
    const all = await lay();
    expect(all.areas.map((x) => x.code)).toContain('CN01');
    expect(all.groups.map((x) => x.code)).toEqual(['NH-A', 'NH-B']);
    expect(all.openAlerts).toBeGreaterThan(1);
    const muc = all.alerts.map((a) => ['cao', 'trung-binh', 'ra-soat'].indexOf(a.level));
    expect(muc).toEqual([...muc].sort());
    const kv = await lay('&area=CN01');
    expect(kv.stores.map((x) => x.code)).toEqual(['CH03']);
    expect(kv.alerts.every((a) => a.branchCode === 'CH03')).toBe(true);
    expect((await lay('&area=KHONG-CO')).stores).toEqual([]);
    const dem = (x: TQ) => x.stores.reduce((a, b) => a + b.agg.counted, 0);
    const [a, b] = [await lay('&group=NH-A'), await lay('&group=NH-B')];
    expect(dem(a)).toBeGreaterThan(0);
    expect(dem(b)).toBeGreaterThan(0);
    expect(dem(a) + dem(b)).toBe(dem(all));
    expect(a.topDiff.every((x) => x.sku === 'SP01')).toBe(true);
    expect(a.kpis).toMatchObject({ k6: null, k8: null, k10: null });
    expect(a.stores.every((x) => x.kpis.k8 === null)).toBe(true);
    expect(a.kpis.k2).not.toBeNull();
  });
});
