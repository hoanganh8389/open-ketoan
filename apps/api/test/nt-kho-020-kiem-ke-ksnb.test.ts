/**
 * NT-KHO-020 — Kiểm kê bằng điện thoại + Dashboard KSNB (module kiem-ke-ksnb).
 * Dữ liệu: cửa hàng CH02 (kho CH02-K1), tồn SP01 = 100, SP02 = 10, SP03 = 5. Chủ đơn vị lập / giao / đếm lần một / chốt / biên bản / xử lý cảnh báo;
 * nhân viên NV2 (vị trí Thu ngân / Nhân viên bán hàng tại CH02: chỉ có quyền đếm) đếm lần hai. Biên bản = KHO02 nháp như màn (POST /api/v1/kho/kiem-ke, phiên người lập).
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — test tích hợp phiếu NT-KHO-020 (đóng góp)
// [2026-12-22 04:30 PM kiennt] NT-KHO-020 — ca 37 KSNB06 (đóng góp)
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
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.item_codes', 'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand',
  'bizcity_read.lot_on_hand', 'bizcity_read.monthly_unit_costs', 'bizcity_read.stock_moves'];
const POS_READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const M = '/api/v1/m/kiem-ke-ksnb';
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

type Task = { code: string; status: string; version: number; counters: { id: string }[]; proposal: { id: string; docNo: string } | null };
type Full = { task: Task; lines: { sku: string; book: number | null; c1: number | null; c2: number | null; over: boolean; result: number | null; diff: number }[];
  logs: { action: string; sku: string | null; value: string }[]; summary: { counted: number; diff: number; over: number }; kho02?: Record<string, unknown> | null };

describe.skipIf(!HAS)('NT-KHO-020 — Kiểm kê bằng điện thoại + Dashboard KSNB', () => {
  let ctx: TestCtx;
  let nv: TestCtx;
  let xem: TestCtx; // Kế toán tổng hợp tại CH02: xem nhiệm vụ, không lập, không kiểm soát (RS-01)
  let soat: TestCtx; // Kiểm soát nội bộ: xem số khi nhiệm vụ chưa chốt, không tham gia đếm
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  let ownerId = '';
  let nvId = '';
  const req = (who: TestCtx, method: 'GET' | 'POST', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    // Màn web gửi chi nhánh đang làm việc (X-Chi-Nhanh) — quyền gán tại chi nhánh của nhân viên chỉ có hiệu lực ở đó.
    headers: { authorization: `Bearer ${who.token}`, ...(who !== ctx ? { 'x-chi-nhanh': 'CH02' } : {}), ...(method === 'GET' ? {} : { 'idempotency-key': `nt-kho-020-${++k}-${Date.now()}` }) },
  });
  const ok = <T>(r: { statusCode: number; body: string; json: () => { data: T } }) => { expect(r.statusCode, r.body.slice(0, 600)).toBeLessThan(300); return r.json().data; };
  const codes = (r: { json: () => { error?: { details?: { findings?: { code: string }[] } } } }) => (r.json().error?.details?.findings ?? []).map((f) => f.code);
  const base = (over: Record<string, unknown> = {}) => ({
    branchCode: 'CH02', warehouseCode: 'CH02-K1', kind: 'luan-phien', countDate: TODAY, dueAt: `${TODAY}T23:59:00+07:00`, note: 'Kệ sữa',
    counters: [{ id: ownerId, name: 'Chủ' }], skus: [{ sku: 'SP01' }, { sku: 'SP02' }, { sku: 'SP03' }], assign: true, ...over,
  });

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('kiem-ke-ksnb', path.join(DIR, 'migrations'), { reads: READS });
    await runModuleMigrations('pos', path.join(DIR, '../pos/migrations'), { reads: POS_READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-kho-020', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CH02', name: 'Cửa hàng 02' })).status).toBe(201);
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SP01', name: 'Sữa 01', unit: 'Hộp' }, { sku: 'SP02', name: 'Sữa 02', unit: 'Hộp' }, { sku: 'SP03', name: 'Sữa 03', unit: 'Hộp' }, { sku: 'SP04', name: 'Sữa 04', unit: 'Hộp' }] })).status).toBeLessThan(300);
    for (const s of ['SP01', 'SP02', 'SP03', 'SP04']) expect((await call(ctx, 'PUT', `/api/v1/products/${s}`, { taxOutCode: 'KCT' })).status).toBe(200);
    expect((await call(ctx, 'POST', '/api/v1/warehouses', { code: 'CH02-K1', branchCode: 'CH02', name: 'Kho bán CH02', isDefault: true })).status).toBe(201);
    await nhapTon(ctx, 'CH02', [['SP01', 100, 'Hộp'], ['SP02', 10, 'Hộp'], ['SP03', 5, 'Hộp']], '2026-10-01', 'NHAP-020-CH02', 'CH02-K1');
    // Nhân viên đếm lần hai: vị trí Thu ngân gán tại CH02.
    const ch02 = (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = 'CH02'`.execute(db)).rows[0]!.id;
    nv = await nguoiViTri(ctx, VI_TRI.thuNgan, 'nv020@ketoan.local', { type: 'branch', id: ch02 });
    xem = await nguoiViTri(ctx, VI_TRI.keToanTongHop, 'xem020@ketoan.local', { type: 'branch', id: ch02 });
    soat = await nguoiViTri(ctx, VI_TRI.kiemSoat, 'soat020@ketoan.local');
    ownerId = ok<{ me: { id: string } }>(await req(ctx, 'GET', `${M}/dem`)).me.id;
    nvId = ok<{ me: { id: string } }>(await req(nv, 'GET', `${M}/dem?branchCodes=CH02`)).me.id;
  });

  // [2027-01-02 09:25 AM kiennt] NT-KHO-020 — ca 53–55: người đếm theo quyền HT12 (đóng góp)
  it('ca 53: người đếm = người có quyền đếm tại chi nhánh, kể cả chưa mở màn Đếm; không quyền, khác chi nhánh, đã khoá thì không có', async () => {
    const list = async (b: string) => ok<{ items: { id: string; name: string; role: string }[] }>(await req(ctx, 'GET', `${M}/nguoi-dem?branchCode=${b}`)).items;
    const uid = async (email: string) => `user:${(await sql<{ id: string }>`SELECT id::text FROM users WHERE tenant_id = ${tenantId} AND email = ${email}`.execute(db)).rows[0]!.id}`;
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CH53', name: 'Cửa hàng 53' })).status).toBe(201);
    const ch53 = (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = 'CH53'`.execute(db)).rows[0]!.id;
    await nguoiViTri(ctx, VI_TRI.thuNgan, 'nv053@ketoan.local', { type: 'branch', id: ch53 });
    const nv53 = await uid('nv053@ketoan.local'); // chưa mở màn Đếm lần nào
    const o2 = await list('CH02');
    expect(o2.map((x) => x.id).sort()).toEqual([ownerId, nvId].sort());
    expect(o2.every((x) => !!x.name && !!x.role && !('email' in x))).toBe(true);
    expect((await list('CH53')).map((x) => x.id).sort()).toEqual([ownerId, nv53].sort());
    // Ca 54: giao đích danh cho người không có quyền đếm ở chi nhánh → báo ở ô Người đếm; lưu nháp thì được.
    const r = await req(ctx, 'POST', `${M}/nhiem-vu`, base({ counters: [{ id: nv53, name: 'NV 53' }] }));
    expect(r.statusCode).toBe(400);
    expect(codes(r)).toEqual(['KK_COUNTER_RIGHT']);
    const nhap = ok<Full>(await req(ctx, 'POST', `${M}/nhiem-vu`, base({ counters: [{ id: nv53, name: 'NV 53' }], assign: false, countDate: '2026-12-01' })));
    expect(nhap.task.status).toBe('nhap');
    ok(await req(ctx, 'POST', `${M}/nhiem-vu/${nhap.task.code}/cancel`, { reason: 'Xong ca 54' }));
    await sql`UPDATE users SET is_active = false WHERE tenant_id = ${tenantId} AND email = 'nv053@ketoan.local'`.execute(db);
    expect((await list('CH53')).map((x) => x.id)).toEqual([ownerId]);
    // Người chỉ đếm không đọc được danh sách.
    expect((await req(nv, 'GET', `${M}/nguoi-dem?branchCode=CH02`)).statusCode).toBe(403);
  });

  let code = '';
  it('ca 3: giao khi chưa chọn người đếm → KK_NO_COUNTER; ca 1: giao → KK-CH02-<yyMMdd>-01, Đã giao, nhật ký "Giao nhiệm vụ"', async () => {
    const r = await req(ctx, 'POST', `${M}/nhiem-vu`, base({ counters: [] }));
    expect(r.statusCode).toBe(400);
    expect(codes(r)).toEqual(['KK_NO_COUNTER']);
    const f = ok<Full>(await req(ctx, 'POST', `${M}/nhiem-vu`, base()));
    code = f.task.code;
    expect(code).toBe(`KK-CH02-${TODAY.slice(2, 4)}${TODAY.slice(5, 7)}${TODAY.slice(8, 10)}-01`);
    expect(f.task.status).toBe('da-giao');
    expect(f.lines.map((l) => l.sku)).toEqual(['SP01', 'SP02', 'SP03']);
    expect(f.logs.map((l) => l.action)).toEqual(expect.arrayContaining(['Tạo nhiệm vụ', 'Giao nhiệm vụ']));
  });

  it('ca 2: SKU đang ở nhiệm vụ mở khác → KK_SKU_BUSY; đề xuất theo rủi ro bỏ mã đang bận', async () => {
    const r = await req(ctx, 'POST', `${M}/nhiem-vu`, base({ skus: [{ sku: 'SP02' }], assign: false }));
    expect(r.statusCode).toBe(400);
    expect(codes(r)).toEqual(['KK_SKU_BUSY']);
    expect(r.json().error.message).toContain(`SKU SP02 đang nằm trong nhiệm vụ ${code}`);
    const s = ok<{ items: { sku: string }[]; busy: number; groups: { A: number; B: number; C: number } }>(await req(ctx, 'GET', `${M}/de-xuat?branchCode=CH02&warehouseCode=CH02-K1`));
    expect(s.groups.A + s.groups.B + s.groups.C).toBe(s.items.length); // số nhóm chỉ đếm mã được đề xuất, không tính mã đang bận
    expect(s.items.map((x) => x.sku)).not.toContain('SP01');
    expect(s.busy).toBe(3);
  });

  it('ca 10 (BR-01): màn Đếm không trả tồn sổ / giá trị; người không được giao → FORBIDDEN', async () => {
    const d = ok<{ mode: number; lines: Record<string, unknown>[] }>(await req(ctx, 'GET', `${M}/dem/${code}`));
    expect(d.mode).toBe(1);
    for (const l of d.lines) { expect(l).not.toHaveProperty('book'); expect(l).not.toHaveProperty('cost'); expect(l).not.toHaveProperty('c1'); }
    expect((await req(nv, 'GET', `${M}/dem/${code}?branchCode=CH02`)).statusCode).toBe(403);
    for (const u of ['nhiem-vu', `nhiem-vu/${code}`]) expect((await app.inject({ method: 'GET', url: `${M}/${u}`, headers: { authorization: `Bearer ${nv.token}`, 'x-chi-nhanh': 'CH02' } })).statusCode).toBe(403); // người đếm không gọi được API đối chiếu
  });

  it('ca 4–6: đếm → Đang đếm, tồn sổ chụp ở lần quét đầu; cộng thêm; gửi lặp cùng mã máy không ghi hai lần', async () => {
    const a = ok<{ results: { ok: boolean }[] }>(await req(ctx, 'POST', `${M}/dem/${code}/ghi`, { items: [
      { clientId: 'c-020-0001', sku: 'SP01', how: 'dem', loose: 60 },
      { clientId: 'c-020-0002', sku: 'SP01', how: 'cong', loose: 40 },
      { clientId: 'c-020-0003', sku: 'SP02', how: 'dem', loose: 7 },
    ] }));
    expect(a.results.every((x) => x.ok)).toBe(true);
    const again = ok<{ results: { duplicate?: boolean }[] }>(await req(ctx, 'POST', `${M}/dem/${code}/ghi`, { items: [{ clientId: 'c-020-0003', sku: 'SP02', how: 'dem', loose: 7 }] }));
    expect(again.results[0]!.duplicate).toBe(true);
    const f = ok<Full>(await req(soat, 'GET', `${M}/nhiem-vu/${code}`));
    expect(f.task.status).toBe('dang-dem');
    expect(f.lines.find((l) => l.sku === 'SP01')).toMatchObject({ book: 100, c1: 100 });
    expect(f.lines.find((l) => l.sku === 'SP02')).toMatchObject({ book: 10, c1: 7 });
    expect(f.logs.filter((l) => l.sku === 'SP02').length).toBe(1);
    expect(f.logs.find((l) => l.action === 'Cộng thêm')?.value).toBe('60 → 100');
  });

  // [2026-12-22 03:37 PM kiennt] NT-KHO-020 — RS-01: kiểm kê mù không lộ qua màn / API xem nhiệm vụ (đóng góp)
  const SO_AN = ['book', 'cost', 'c1', 'c2', 'over', 'diff', 'diffValue', 'bookValue', 'result', 'kind', 'note', 'notFound'];
  it('RS-01 (BR-01): nhân viên chỉ có count-task-read, count-entry-create xem nhiệm vụ chưa chốt → chỉ tiến độ; người lập thấy đủ', async () => {
    const f = ok<{ blind: boolean; lines: Record<string, unknown>[]; logs: { value: string }[]; summary: Record<string, unknown> }>(await req(xem, 'GET', `${M}/nhiem-vu/${code}?branchCode=CH02`));
    expect(f.blind).toBe(true);
    for (const l of f.lines) for (const k of SO_AN) expect(l).not.toHaveProperty(k);
    expect(f.lines.map((l) => l.done)).toEqual([true, true, false]);
    expect(f.summary).toEqual({ total: 3, counted: 2 });
    expect(f.logs.length).toBeGreaterThan(0);
    expect(f.logs.every((l) => l.value === '')).toBe(true);
    const list = ok<{ items: Record<string, unknown>[] }>(await req(xem, 'GET', `${M}/nhiem-vu`));
    expect(list.items.find((x) => x.code === code)).toMatchObject({ blind: true, over: null, diff: null, diffValue: null, counted: 2 });
    const a = ok<{ items: unknown[]; logs: { value: string }[] }>(await req(xem, 'GET', `${M}/nhiem-vu/${code}/anh?sku=SP02&branchCode=CH02`));
    expect(a.items).toEqual([]);
    expect(a.logs.every((l) => l.value === '')).toBe(true);
    expect(ok<Full & { blind: boolean }>(await req(soat, 'GET', `${M}/nhiem-vu/${code}`))).toMatchObject({ blind: false, lines: [{ book: 100 }, { book: 10 }, {}] });
  });

  it('ca 7: nộp khi còn mã chưa đếm → KK_LEFT; "Không tìm thấy hàng" = đếm 0; ca 8: nộp → Chờ đếm lần hai', async () => {
    const r = await req(ctx, 'POST', `${M}/dem/${code}/nop`, {});
    expect(r.statusCode).toBe(400);
    expect(codes(r)).toEqual(['KK_LEFT']);
    ok(await req(ctx, 'POST', `${M}/dem/${code}/ghi`, { items: [{ clientId: 'c-020-0004', sku: 'SP03', how: 'khong-thay', photos: [PHOTO] }] }));
    const n = ok<{ status: string; over: number }>(await req(ctx, 'POST', `${M}/dem/${code}/nop`, {}));
    expect(n).toEqual({ status: 'cho-dem-2', over: 2 });
  });

  it('ca 8: người đếm lần hai phải khác người đếm lần một → KK_SAME_COUNTER; ca 9: lần hai không ảnh bị chặn; ca 10: lần hai không thấy số lần một', async () => {
    const same = await req(ctx, 'POST', `${M}/nhiem-vu/${code}/dem2`, { counter: { id: ownerId, name: 'Chủ' } });
    expect(codes(same)).toEqual(['KK_SAME_COUNTER']);
    // Ca 55: kế toán tổng hợp ở CH02 chỉ xem, không có quyền đếm.
    const xemId = `user:${(await sql<{ id: string }>`SELECT id::text FROM users WHERE tenant_id = ${tenantId} AND email = 'xem020@ketoan.local'`.execute(db)).rows[0]!.id}`;
    const khongQuyen = await req(ctx, 'POST', `${M}/nhiem-vu/${code}/dem2`, { counter: { id: xemId, name: 'Kế toán xem' } });
    expect(khongQuyen.statusCode).toBe(400);
    expect(codes(khongQuyen)).toEqual(['KK_COUNTER_RIGHT']);
    ok(await req(ctx, 'POST', `${M}/nhiem-vu/${code}/dem2`, { counter: { id: nvId, name: 'Nhân viên 020' } }));
    const d = ok<{ mode: number; lines: { sku: string; counted: number | null }[] }>(await req(nv, 'GET', `${M}/dem/${code}?branchCode=CH02`));
    expect(d.mode).toBe(2);
    expect(d.lines.map((l) => [l.sku, l.counted])).toEqual([['SP02', null], ['SP03', null]]);
    const noPhoto = ok<{ results: { ok: boolean; error?: string }[] }>(await req(nv, 'POST', `${M}/dem/${code}/ghi`, { items: [{ clientId: 'c-020-0005', sku: 'SP02', loose: 10 }] }));
    expect(noPhoto.results[0]).toMatchObject({ ok: false, error: 'Vui lòng chụp ảnh vị trí hàng trên kệ trước khi lưu.' });
    // Ảnh chụp ở lần một (SP03) không thay được ảnh của lần hai.
    const oldPhoto = ok<{ results: { ok: boolean }[] }>(await req(nv, 'POST', `${M}/dem/${code}/ghi`, { items: [{ clientId: 'c-020-0005b', sku: 'SP03', loose: 0 }] }));
    expect(oldPhoto.results[0]!.ok).toBe(false);
    // RS-02: SVG và tệp đội lốt JPEG bị chặn, không ghi số đếm.
    const svg = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64')}`;
    const fake = `data:image/jpeg;base64,${Buffer.from('<script>1</script>').toString('base64')}`;
    const bad = ok<{ results: { ok: boolean; error?: string }[] }>(await req(nv, 'POST', `${M}/dem/${code}/ghi`, { items: [svg, fake].map((p, i) => ({ clientId: `c-020-bad${i}`, sku: 'SP02', loose: 8, photos: [p] })) }));
    expect(bad.results.map((x) => [x.ok, x.error])).toEqual(Array(2).fill([false, 'Ảnh phải là JPEG hoặc PNG và không quá 450 KB.']));
    const w = ok<{ results: { ok: boolean }[] }>(await req(nv, 'POST', `${M}/dem/${code}/ghi`, { items: [
      { clientId: 'c-020-0006', sku: 'SP02', loose: 8, photos: [PHOTO] }, { clientId: 'c-020-0007', sku: 'SP03', loose: 0, photos: [PHOTO] },
    ] }));
    expect(w.results.every((x) => x.ok)).toBe(true);
    expect(ok<{ status: string }>(await req(nv, 'POST', `${M}/dem/${code}/nop`, {})).status).toBe('cho-chot');
  });

  it('ca 11 (FR-06): trả lại thiếu lý do → KK_REASON; ca 12: chốt → Đã chốt (có lệch), khoá', async () => {
    const r = await req(ctx, 'POST', `${M}/nhiem-vu/${code}/tra-lai`, { skus: ['SP02'], reason: '' });
    expect(codes(r)).toEqual(['KK_REASON']);
    // Trả lại rồi đếm lại: vòng đếm lần hai mới phải có ảnh mới, ảnh vòng trước không tính.
    ok(await req(ctx, 'POST', `${M}/nhiem-vu/${code}/tra-lai`, { skus: ['SP02'], reason: 'Đếm lại' }));
    // [2026-12-23 09:26 AM kiennt] NT-KHO-020 — người đếm thấy dòng bị trả lại + lý do (không thấy số cũ), cờ trễ hạn; hàng ngoài danh sách bắt buộc số lượng (đóng góp)
    type Mine = { code: string; dueAt: string; late: boolean; returned: { sku: string; reason: string }[] };
    const mine = async () => ok<{ items: Mine[] }>(await req(ctx, 'GET', `${M}/dem`)).items.find((x) => x.code === code);
    const m1 = (await mine())!;
    expect(m1.returned.map((x) => [x.sku, x.reason])).toEqual([['SP02', 'Đếm lại']]);
    expect(m1.late).toBe(new Date(m1.dueAt).getTime() < Date.now());
    const ngoai = (qty: number | null, id: string) => req(ctx, 'POST', `${M}/dem/${code}/ngoai`, { clientId: id, barcode: '8930000000999', qty, device: 'Trình duyệt' });
    expect(codes(await ngoai(null, 'c-020-ng01'))).toEqual(['KK_OUTSIDE_QTY']);
    expect(codes(await ngoai(0, 'c-020-ng02'))).toEqual(['KK_OUTSIDE_QTY']);
    ok(await ngoai(3, 'c-020-ng03'));
    const d1 = ok<{ outside: { code: string; qty: number }[]; returned: { sku: string }[] }>(await req(ctx, 'GET', `${M}/dem/${code}`));
    expect(d1.outside).toMatchObject([{ code: '8930000000999', qty: 3 }]);
    expect(d1.returned).toHaveLength(1);
    const lg = ok<{ logs: { action: string; device: string }[] }>(await req(ctx, 'GET', `${M}/nhiem-vu/${code}`)).logs.find((x) => x.action === 'Hàng ngoài danh sách');
    expect(lg?.device).toBe('Trình duyệt');
    ok(await req(ctx, 'POST', `${M}/dem/${code}/ghi`, { items: [{ clientId: 'c-020-0008', sku: 'SP02', loose: 7 }] }));
    expect(ok<{ status: string }>(await req(ctx, 'POST', `${M}/dem/${code}/nop`, {})).status).toBe('cho-dem-2');
    ok(await req(ctx, 'POST', `${M}/nhiem-vu/${code}/dem2`, { counter: { id: nvId, name: 'Nhân viên 020' } }));
    const ghi2 = async (clientId: string, photos: string[]) => ok<{ results: { ok: boolean }[] }>(await req(nv, 'POST', `${M}/dem/${code}/ghi`, { items: [{ clientId, sku: 'SP02', loose: 8, photos }] })).results[0]!.ok;
    expect(await ghi2('c-020-0009', [])).toBe(false);
    expect(await ghi2('c-020-0010', [PHOTO])).toBe(true);
    expect(await ghi2('c-020-0011', [])).toBe(true); // sửa số trong cùng vòng: đã có ảnh
    ok(await req(nv, 'POST', `${M}/dem/${code}/nop`, {}));
    const f = ok<Full>(await req(ctx, 'POST', `${M}/nhiem-vu/${code}/chot`, {}));
    expect(f.task.status).toBe('da-chot');
    expect(f.lines.find((l) => l.sku === 'SP02')).toMatchObject({ c1: 7, c2: 8, result: 8, diff: -2 });
    expect((await req(ctx, 'POST', `${M}/nhiem-vu/${code}/chot`, {})).statusCode).toBe(409);
    // Đã chốt: số đã khoá, người xem thấy kết quả đối chiếu.
    expect(ok<Full & { blind: boolean }>(await req(xem, 'GET', `${M}/nhiem-vu/${code}?branchCode=CH02`))).toMatchObject({ blind: false, summary: { diff: 2 } });
  });

  it('ca 13: biên bản thiếu nguyên nhân → MSG-KK-11, "Nghi thất thoát" không giải trình → KK_AC2; ca 14: gửi đủ → KHO02 nháp, Hoàn thành, cảnh báo Cao', async () => {
    let f = ok<Full>(await req(ctx, 'POST', `${M}/nhiem-vu/${code}/bien-ban`, { rows: { SP02: { cause: 'Nghi thất thoát', handle: 'Điều chỉnh giảm' } } }));
    expect(f.task.status).toBe('da-lap-bb');
    expect(f.kho02).toBeNull();
    expect(codes(await req(ctx, 'POST', `${M}/nhiem-vu/${code}/bien-ban/gui`, { proposal: { id: '1', docNo: 'X' } }))).toEqual(['MSG-KK-11']);
    ok(await req(ctx, 'POST', `${M}/nhiem-vu/${code}/bien-ban`, { rows: { SP03: { cause: 'Hàng ở vị trí khác chưa đếm', handle: 'Chờ bổ sung chứng từ' } } }));
    expect(codes(await req(ctx, 'POST', `${M}/nhiem-vu/${code}/bien-ban/gui`, { proposal: { id: '1', docNo: 'X' } }))).toEqual(['KK_AC2']);
    f = ok<Full>(await req(ctx, 'POST', `${M}/nhiem-vu/${code}/bien-ban`, { rows: { SP02: { cause: 'Nghi thất thoát', handle: 'Điều chỉnh giảm', expl: 'Camera ca tối' } } }));
    expect(f.kho02).toBeTruthy();
    const doc = ok<{ id: string; docNo: string; status: string; lines: { sku: string; bookQty: number; countedQty: number }[] }>(await req(ctx, 'POST', '/api/v1/kho/kiem-ke', f.kho02));
    expect(doc.status).toBe('draft');
    expect(doc.lines.find((l) => l.sku === 'SP02')).toMatchObject({ bookQty: 10, countedQty: 8 });
    const g = ok<Full>(await req(ctx, 'POST', `${M}/nhiem-vu/${code}/bien-ban/gui`, { proposal: { id: String(doc.id), docNo: doc.docNo } }));
    expect(g.task).toMatchObject({ status: 'hoan-thanh', proposal: { docNo: doc.docNo } });
    const a = ok<{ items: { code: string; kind: string; level: string; sku: string | null; status: string }[] }>(await req(ctx, 'GET', `${M}/canh-bao`));
    expect(a.items.filter((x) => x.kind === 'nghi-that-thoat').map((x) => [x.sku, x.level, x.status])).toEqual([['SP02', 'cao', 'moi']]);
  });

  it('ca 15: kết luận khi chưa nhận → 409; nhận → yêu cầu giải trình → giải trình → kết luận thiếu lý do MSG-DB-01 → Đã kết luận, lịch sử đủ bước', async () => {
    const list = ok<{ items: { code: string; kind: string }[] }>(await req(ctx, 'GET', `${M}/canh-bao?kind=nghi-that-thoat`));
    const c = list.items[0]!.code;
    expect((await req(ctx, 'POST', `${M}/canh-bao/${c}/ket-luan`, { conclusion: 'vi-pham', reason: 'x' })).statusCode).toBe(409);
    ok(await req(ctx, 'POST', `${M}/canh-bao/${c}/nhan`, {}));
    ok(await req(ctx, 'POST', `${M}/canh-bao/${c}/yeu-cau`, { note: 'Giải trình ca tối 18/12' }));
    expect(ok<{ items: { code: string }[] }>(await req(ctx, 'GET', `${M}/canh-bao-cua-toi`)).items.map((x) => x.code)).toContain(c);
    // RS-03: nhân viên chỉ có count-task-read, count-entry-create không đọc được cảnh báo; bản cho cửa hàng không có ghi chú / kết luận.
    for (const u of ['canh-bao', 'canh-bao-cua-toi']) expect((await req(nv, 'GET', `${M}/${u}/${c}`)).statusCode).toBe(403);
    ok(await req(ctx, 'POST', `${M}/canh-bao/${c}/giai-trinh`, { note: 'Thiếu 2 hộp, đã trích camera' }));
    expect(codes(await req(ctx, 'POST', `${M}/canh-bao/${c}/ket-luan`, { conclusion: 'vi-pham', reason: '' }))).toEqual(['MSG-DB-01']);
    const d = ok<{ alert: { status: string; conclusion: string }; history: { action: string }[] }>(await req(ctx, 'POST', `${M}/canh-bao/${c}/ket-luan`, { conclusion: 'vi-pham', reason: 'Nhân viên ca tối làm thất thoát' }));
    expect(d.alert).toMatchObject({ status: 'da-ket-luan', conclusion: 'vi-pham' });
    expect(d.history.map((h) => h.action.split(':')[0]!.split(' — ')[0])).toEqual(['Hệ thống phát sinh cảnh báo', 'Nhận xử lý', 'Yêu cầu giải trình', 'Gửi giải trình', 'Kết luận']);
    const sv = ok<{ alert: { notes: string; conclusion: string | null; reason: string | null; explanation: string }; history: { action: string }[] }>(await req(ctx, 'GET', `${M}/canh-bao-cua-toi/${c}`));
    expect(sv.alert).toMatchObject({ notes: '', conclusion: null, reason: null, explanation: 'Thiếu 2 hộp, đã trích camera' });
    expect(sv.history.map((h) => h.action.split(':')[0])).toEqual(['Yêu cầu giải trình', 'Gửi giải trình']);
  });

  it('ca 37: KSNB06 — Quản lý shop tại CH02 thấy đúng cảnh báo phải giải trình của CH02, gửi được; không vào được KSNB01 / KSNB05', async () => {
    const ch02 = (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = 'CH02'`.execute(db)).rows[0]!.id;
    expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CH03', name: 'Cửa hàng 03' })).status).toBe(201);
    const { token } = await nguoiViTri(ctx, VI_TRI.quanLyShop, 'cht020@ketoan.local', { type: 'branch', id: ch02 });
    const cht = (method: 'GET' | 'POST', url: string, payload?: unknown, branch = 'CH02') => app.inject({ method, url, ...(payload ? { payload: payload as never } : {}),
      headers: { authorization: `Bearer ${token}`, 'x-chi-nhanh': branch, ...(method === 'GET' ? {} : { 'idempotency-key': `nt-kho-020-cht-${++k}-${Date.now()}` }) } });
    // Mỗi cửa hàng một cảnh báo chờ giải trình, CH02 thêm một cảnh báo còn mới và một cảnh báo để ngỏ.
    const mk = async (branchCode: string, object: string, ask: boolean) => {
      const c = ok<{ alert: { code: string } }>(await req(ctx, 'POST', `${M}/canh-bao`, { branchCode, object, level: 'trung-binh', note: 'Nghi vấn nội bộ' })).alert.code;
      if (ask) { await req(ctx, 'POST', `${M}/canh-bao/${c}/nhan`, {}); ok(await req(ctx, 'POST', `${M}/canh-bao/${c}/yeu-cau`, { note: `Giải trình: ${object}` })); }
      return c;
    };
    const mine = await mk('CH02', 'Huỷ 5 hoá đơn ca chiều', true);
    const open = await mk('CH02', 'Két lệch ca sáng', true);
    const fresh = await mk('CH02', 'Chưa yêu cầu giải trình', false);
    const other = await mk('CH03', 'Việc của cửa hàng khác', true);
    type Item = { code: string; status: string; notes: string };
    const list = ok<{ items: Item[] }>(await cht('GET', `${M}/canh-bao-cua-toi`)).items;
    const seen = list.map((x) => x.code);
    expect(seen).toEqual(expect.arrayContaining([mine, open]));
    expect(seen).not.toContain(fresh);
    expect(seen).not.toContain(other);
    expect(list.every((x) => x.notes === '')).toBe(true);
    for (const c of [fresh, other]) expect((await cht('GET', `${M}/canh-bao-cua-toi/${c}?branchCode=CH02`)).statusCode).toBe(403);
    expect((await cht('POST', `${M}/canh-bao/${other}/giai-trinh`, { note: 'x' })).statusCode).toBe(403);
    for (const url of [`${M}/canh-bao`, `${M}/canh-bao/${mine}`, `${M}/ksnb/tong-quan?from=${TODAY}&to=${TODAY}`]) expect((await cht('GET', url)).statusCode).toBe(403);
    ok(await cht('POST', `${M}/canh-bao/${mine}/giai-trinh`, { note: 'Khách đổi hàng, có phiếu kèm theo' }));
    // Đã gửi: vẫn trong danh sách để xem lại, xếp sau cảnh báo đang chờ; KSNB05 thấy Đang xác minh.
    const after = ok<{ items: Item[] }>(await cht('GET', `${M}/canh-bao-cua-toi`)).items;
    expect(after[0]).toMatchObject({ code: open, status: 'cho-giai-trinh' });
    expect(after.map((x) => x.code)).toContain(mine);
    expect(ok<{ alert: { status: string; explanation: string } }>(await req(ctx, 'GET', `${M}/canh-bao/${mine}`)).alert).toMatchObject({ status: 'dang-xac-minh', explanation: 'Khách đổi hàng, có phiếu kèm theo' });
  });

  it('ca 16: KSNB01 → cửa hàng → mặt hàng → chứng từ; chỉ số tính từ nhiệm vụ đã chốt; NV không có quyền KSNB', async () => {
    const from = `${TODAY.slice(0, 8)}01`;
    const t = ok<{ kpis: Record<string, number | null>; stores: { code: string }[]; topDiff: { sku: string }[] }>(await req(ctx, 'GET', `${M}/ksnb/tong-quan?from=${from}&to=${TODAY}`));
    expect(t.kpis).toMatchObject({ k2: expect.closeTo(33.333, 2), k4: null, k7: null, k6: 1 });
    expect(t.stores.map((s) => s.code)).toContain('CH02');
    const ch = ok<{ diffs: { sku: string }[]; tasks: { code: string }[] }>(await req(ctx, 'GET', `${M}/ksnb/cua-hang/CH02?from=${from}&to=${TODAY}`));
    expect(ch.diffs.map((x) => x.sku).sort()).toEqual(['SP02', 'SP03']);
    // RS-03: danh sách cảnh báo ở KSNB02 không kèm kết luận điều tra (lệnh này mở cho trợ lý).
    const al = (ch as unknown as { alerts: { status: string; conclusion: string | null; reason: string | null; notes: string }[] }).alerts;
    expect(al.some((x) => x.status === 'da-ket-luan')).toBe(true);
    expect(al.every((x) => x.conclusion === null && x.reason === null && x.notes === '')).toBe(true);
    const g = ok<{ opening: number; closing: number; moves: { docKey: string; qty: number }[] }>(await req(ctx, 'GET', `${M}/ksnb/giao-dich?branchCode=CH02&sku=SP02&from=2026-10-01&to=${TODAY}`));
    expect(g).toMatchObject({ opening: 0, closing: 10 });
    const doc = ok<{ type: string; lines: unknown[] }>(await req(ctx, 'GET', `${M}/ksnb/chung-tu/${encodeURIComponent(g.moves[0]!.docKey)}`));
    expect(doc.type).toBe('so-kho');
    const kk = ok<{ type: string; logs: { action: string }[] }>(await req(ctx, 'GET', `${M}/ksnb/chung-tu/${encodeURIComponent(`KK:${code}`)}`));
    expect(kk.logs.map((l) => l.action)).toEqual(expect.arrayContaining(['Chốt kết quả', 'Gửi đề xuất điều chỉnh']));
    expect((await req(nv, 'GET', `${M}/ksnb/tong-quan?from=${from}&to=${TODAY}`)).statusCode).toBe(403);
  });

  // [2026-12-30 08:50 AM kiennt] NT-KHO-020 — lệnh đọc một bản ghi cho người được gán theo chi nhánh (đóng góp)
  it('ca 41: Giám đốc chi nhánh CH02 kiêm Thu ngân CH03 → đọc hết chuỗi KSNB của CH02; bản ghi CH03 bị chặn, kể cả khi gửi branchCode=CH02', async () => {
    const id = async (c: string) => (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = ${c}`.execute(db)).rows[0]!.id;
    const gd = await nguoiViTri(ctx, VI_TRI.gdcn, 'gd020@ketoan.local', { type: 'branch', id: await id('CH02') });
    expect((await ganViTri(ctx, gd.userId, VI_TRI.thuNgan, { type: 'branch', id: await id('CH03') })).status).toBeLessThan(300);
    const doc = (url: string) => app.inject({ method: 'GET', url: `${M}/${url}`, headers: { authorization: `Bearer ${gd.token}` } });
    const items = ok<{ items: { code: string; branchCode: string }[] }>(await req(ctx, 'GET', `${M}/canh-bao`)).items;
    const [cb2, cb3] = ['CH02', 'CH03'].map((b) => items.find((x) => x.branchCode === b)!.code);
    const ky = `from=${TODAY.slice(0, 8)}01&to=${TODAY}`;
    const kk = `ksnb/chung-tu/${encodeURIComponent(`KK:${code}`)}`;
    for (const u of [`nhiem-vu/${code}?`, `nhiem-vu/${code}/anh?sku=SP02&`, `canh-bao/${cb2}?`, `ksnb/cua-hang/CH02?${ky}&`, `${kk}?`]) ok(await doc(`${u}branchCode=CH02`));
    for (const u of [`canh-bao/${cb3}?branchCode=CH03`, `canh-bao/${cb3}?branchCode=CH02`, `ksnb/cua-hang/CH03?${ky}&branchCode=CH03`, `ksnb/cua-hang/CH03?${ky}&branchCode=CH02`,
      `canh-bao/${cb3}`, `${kk}?branchCode=CH03`]) expect((await doc(u)).statusCode, u).toBe(403);
  });

  it('ca 17: quét cảnh báo không có lô cận hạn → không sinh; cảnh báo thủ công', async () => {
    expect(ok<{ created: string[] }>(await req(ctx, 'POST', `${M}/canh-bao/quet`, {})).created).toEqual([]);
    const a = ok<{ alert: { kind: string; level: string; status: string } }>(await req(ctx, 'POST', `${M}/canh-bao`, { branchCode: 'CH02', object: 'Thu ngân ca chiều huỷ 5 hoá đơn', level: 'ra-soat' }));
    expect(a.alert).toMatchObject({ kind: 'thu-cong', level: 'ra-soat', status: 'moi' });
    expect(codes(await req(ctx, 'POST', `${M}/canh-bao`, { branchCode: 'CH02', object: '' }))).toEqual(['KK_OBJECT']);
  });

  // [2026-12-23 09:38 AM kiennt] NT-KHO-020 — ca 38: giao cho cửa hàng (đếm ở máy bán) (đóng góp)
  it('ca 38: giao cho cửa hàng → người có quyền đếm của cửa hàng thấy và cùng đếm; không đè số người khác; lần hai người khác nhận', async () => {
    type Row = { code: string; mode: number; forShop: boolean };
    type List = { items: Row[]; waiting: { code: string; why: string }[] };
    const f = ok<Full>(await req(ctx, 'POST', `${M}/nhiem-vu`, base({ counters: [], toShop: true, skus: [{ sku: 'SP01' }, { sku: 'SP03' }] })));
    const c = f.task.code;
    expect(f.task).toMatchObject({ status: 'da-giao', counters: [], forShop: true });
    const list = async (who: TestCtx, b?: string) => ok<List>(await req(who, 'GET', `${M}/dem${b ? `?branchCodes=${b}` : ''}`));
    // Nhân viên gán tại CH02 thấy ngay; chủ đơn vị (mọi chi nhánh) chỉ thấy khi đứng ở CH02.
    expect((await list(nv, 'CH02')).items.find((x) => x.code === c)).toMatchObject({ mode: 1, forShop: true });
    expect((await list(ctx)).items.some((x) => x.code === c)).toBe(false);
    expect((await list(ctx, 'CH02')).items.some((x) => x.code === c)).toBe(true);
    expect((await list(ctx, 'CH03')).items.some((x) => x.code === c)).toBe(false);
    expect((await req(nv, 'GET', `${M}/dem?branchCodes=CH03`)).statusCode).toBe(403);
    const ghi = async (who: TestCtx, item: Record<string, unknown>) => req(who, 'POST', `${M}/dem/${c}/ghi`, { items: [item] });
    const kq = async (who: TestCtx, item: Record<string, unknown>) => ok<{ results: { ok: boolean; error?: string }[] }>(await ghi(who, item)).results[0]!;
    expect(await kq(ctx, { clientId: 'c-020-shop1', sku: 'SP01', how: 'dem', loose: 50 })).toMatchObject({ ok: true });
    const de = await kq(nv, { clientId: 'c-020-shop2', sku: 'SP01', how: 'dem', loose: 10 });
    expect(de.ok).toBe(false);
    expect(de.error).toContain('Người khác vừa đếm mã này (50)');
    expect(await kq(nv, { clientId: 'c-020-shop3', sku: 'SP03', how: 'dem', loose: 5 })).toMatchObject({ ok: true });
    ok(await req(ctx, 'POST', `${M}/dem/${c}/nop`, {}));
    // Chủ đã đếm dòng vượt ngưỡng: chỉ thấy đang chờ; nhân viên nhận lần hai khi ghi số đầu tiên.
    const own = await list(ctx, 'CH02');
    expect(own.items.some((x) => x.code === c)).toBe(false);
    expect(own.waiting.find((x) => x.code === c)?.why).toBe('Chờ người khác đếm lần hai');
    expect((await ghi(ctx, { clientId: 'c-020-shop4', sku: 'SP01', how: 'dem', loose: 50, photos: [PHOTO] })).statusCode).toBe(403);
    expect((await list(nv, 'CH02')).items.find((x) => x.code === c)).toMatchObject({ mode: 2 });
    // Lần ghi bị từ chối (thiếu ảnh) chưa tính là đã nhận.
    expect((await kq(nv, { clientId: 'c-020-shop6', sku: 'SP01', how: 'dem', loose: 50 })).ok).toBe(false);
    expect(ok<{ task: { counter2: unknown } }>(await req(ctx, 'GET', `${M}/nhiem-vu/${c}`)).task.counter2).toBeNull();
    expect(await kq(nv, { clientId: 'c-020-shop5', sku: 'SP01', how: 'dem', loose: 50, photos: [PHOTO] })).toMatchObject({ ok: true });
    const t = ok<Full & { task: { counter2: { id: string } | null } }>(await req(ctx, 'GET', `${M}/nhiem-vu/${c}`));
    expect(t.task.counter2?.id).toBe(nvId);
    ok(await req(nv, 'POST', `${M}/dem/${c}/nop`, {}));
    expect((await list(nv, 'CH02')).waiting.find((x) => x.code === c)?.why).toContain('chờ cửa hàng trưởng');
    // Biên bản ghi tên những người đã đếm thật (nhiệm vụ không chọn tên người đếm).
    ok(await req(ctx, 'POST', `${M}/nhiem-vu/${c}/chot`, {}));
    const b = ok<Full>(await req(ctx, 'POST', `${M}/nhiem-vu/${c}/bien-ban`, { rows: { SP01: { cause: 'Hàng ở vị trí khác chưa đếm', handle: 'Chờ bổ sung chứng từ', expl: 'Đang kiểm lại' } } }));
    const members = (b.kho02 as unknown as { members: { name: string }[] }).members.map((x) => x.name);
    expect(members.length).toBeGreaterThanOrEqual(2);
    expect(members.every((x) => !!x)).toBe(true);
  });

  // [2026-12-23 01:44 PM kiennt] NT-KHO-020 — ca 39: tồn sổ chụp khi đếm trừ đơn máy bán chờ chốt ngày (đóng góp)
  it('ca 39: đơn máy bán chờ chốt ngày đã trừ vào tồn sổ lúc đếm; đơn huỷ / kho khác / cửa hàng khác không tính; người đếm không thấy tồn', async () => {
    let n = 0;
    const cho = async (docType: string, qty: number, o: { wh?: string; tt?: string; branch?: string } = {}) => {
      const doc = { docType, lines: [{ lineKey: 'l1', sku: 'SP02', qty, ...(o.wh ? { warehouseCode: o.wh } : {}) }] };
      await sql`INSERT INTO mod_pos.cho_ghi_so (tenant_id, doc_key, branch_code, business_date, doc_type, doc_no, version, doc, nguoi_lap, trang_thai)
        VALUES (${tenantId}, ${`pos:ca39:${++n}`}, ${o.branch ?? 'CH02'}, ${TODAY}, ${docType}, ${`CA39-${n}`}, 1, ${JSON.stringify(doc)}::jsonb, 'test', ${o.tt ?? 'cho'})`.execute(db);
    };
    await cho('sale', 3, { wh: 'CH02-K1' });
    await cho('sale', 1); // dòng không ghi kho = kho bán của cửa hàng
    await cho('sale', 1, { wh: 'CH02-K1', tt: 'loi' }); // nộp sổ lỗi: hàng vẫn đã ra khỏi kệ
    await cho('sale_return', 1, { wh: 'CH02-K1' });
    await cho('sale', 5, { wh: 'CH02-K1', tt: 'huy' });
    await cho('sale', 5, { wh: 'CH02-K1', tt: 'da-ghi' });
    await cho('sale', 5, { wh: 'KHO-KHAC' });
    await cho('sale', 5, { wh: 'CH02-K1', branch: 'CN01' });
    const c = ok<Full>(await req(ctx, 'POST', `${M}/nhiem-vu`, base({ counters: [], toShop: true, skus: [{ sku: 'SP02' }, { sku: 'SP04' }] }))).task.code;
    // Nhân viên chỉ có quyền đếm, không có quyền máy bán: vẫn đếm được và phản hồi không mang tồn sổ.
    const r = await req(nv, 'POST', `${M}/dem/${c}/ghi`, { items: [{ clientId: 'c-020-cho01', sku: 'SP02', how: 'dem', loose: 6 }, { clientId: 'c-020-cho02', sku: 'SP04', how: 'dem', loose: 0 }] });
    expect(ok<{ results: { ok: boolean }[] }>(r).results.map((x) => x.ok)).toEqual([true, true]);
    for (const x of ['book', 'pending', 'cost']) expect(r.body).not.toContain(`"${x}"`);
    // Đơn bán sau lần quét đầu không đổi tồn đã chụp (GĐ-02).
    await cho('sale', 2, { wh: 'CH02-K1' });
    ok(await req(nv, 'POST', `${M}/dem/${c}/ghi`, { items: [{ clientId: 'c-020-cho03', sku: 'SP02', how: 'lai', loose: 6 }] }));
    const f = ok<Full>(await req(soat, 'GET', `${M}/nhiem-vu/${c}`));
    expect(f.lines.find((l) => l.sku === 'SP02')).toMatchObject({ book: 6, c1: 6, diff: 0 });
    expect(f.lines.find((l) => l.sku === 'SP04')).toMatchObject({ book: 0, c1: 0 });
  });

  // [2026-12-23 02:23 PM kiennt] NT-KHO-020 — ca 40: nút Lấy số tồn của KHO02 trừ đơn máy bán chờ chốt ngày, đúng lô như lúc ghi sổ (đóng góp)
  it('ca 40: KHO02 lấy số tồn đã trừ đơn chờ chốt ngày theo lô; nộp sổ xong số tồn không đổi', async () => {
    const mua = [['L-A', '2030-01-31', 4], ['L-B', '2030-06-30', 10], ['L-CU', '2026-01-31', 7]] as const;
    expect((await call(ctx, 'POST', '/api/v1/documents', { docType: 'purchase', docKey: 'NK-018-LO', branchCode: 'CH02', docNo: 'NK-018-LO', docDate: '2026-10-02', partner: { code: 'NCC-018', name: 'NCC 018' },
      lines: mua.map(([lotNo, expDate, qty], i) => ({ lineKey: `l${i}`, sku: 'SP04', name: 'Sữa 04', unit: 'Hộp', qty, warehouseCode: 'CH02-K1', lotNo, expDate, amountBeforeTax: qty * 1000, taxCode: 'KCT', taxAmount: 0 })),
      totals: { beforeTax: 21_000, tax: 0, total: 21_000 } })).status).toBeLessThan(300);
    const dong = (qty: number, o: Record<string, unknown> = {}) => ({ lineKey: 'l1', sku: 'SP04', name: 'Sữa 04', unit: 'Hộp', qty, amountBeforeTax: qty * 2000, taxCode: 'KCT', taxAmount: 0, ...o });
    const docs = [
      { docType: 'sale', docKey: 'pos:ca40:1', lines: [dong(6)] }, // hạn sớm trước: L-A 4, L-B 2; bỏ L-CU quá hạn
      { docType: 'sale', docKey: 'pos:ca40:2', lines: [dong(1, { lotNo: 'L-B', expDate: '2030-06-30', warehouseCode: 'CH02-K1' })] },
      { docType: 'sale_return', docKey: 'pos:ca40:3', originalDocKey: 'pos:ca40:1', lines: [dong(5)] }, // về L-A 4, L-B 1
      { docType: 'sale', docKey: 'pos:ca40:4', lines: [dong(2)] }, // L-A
    ].map((d) => ({ ...d, version: 1, branchCode: 'CH02', docNo: d.docKey, docDate: TODAY, partner: { code: 'KL-018', name: 'Khách lẻ' }, totals: { beforeTax: d.lines[0]!.qty * 2000, tax: 0, total: d.lines[0]!.qty * 2000 } }));
    const cho = (key: string, doc: unknown, type: string, ngay: string, tt = 'cho') => sql`INSERT INTO mod_pos.cho_ghi_so (tenant_id, doc_key, branch_code, business_date, doc_type, doc_no, version, doc, trang_thai)
      VALUES (${tenantId}, ${key}, 'CH02', ${ngay}, ${type}, ${key}, 1, ${JSON.stringify(doc)}::jsonb, ${tt})`.execute(db);
    type Ton = { pendingDocs: number | null; lines: { sku: string; lotNo: string; bookQty: number }[] };
    const lay = async (date = TODAY) => {
      const r = ok<Ton>(await req(ctx, 'GET', `/api/v1/kho/kiem-ke/so-ton?branchCode=CH02&warehouse=CH02-K1&date=${date}`));
      return { n: r.pendingDocs, lo: Object.fromEntries(r.lines.filter((l) => l.sku === 'SP04').map((l) => [l.lotNo, l.bookQty])) };
    };
    await sql`DELETE FROM mod_pos.cho_ghi_so WHERE tenant_id = ${tenantId}`.execute(db);
    expect(await lay()).toEqual({ n: 0, lo: { 'L-A': 4, 'L-B': 10, 'L-CU': 7 } });
    for (const d of docs) await cho(d.docKey, d, d.docType, TODAY);
    await cho('pos:ca40:huy', { lines: [dong(3)] }, 'sale', TODAY, 'huy');
    await cho('pos:ca40:kho', { lines: [dong(3, { warehouseCode: 'KHO-KHAC' })] }, 'sale', TODAY);
    const truoc = await lay();
    expect(truoc).toEqual({ n: 4, lo: { 'L-A': 2, 'L-B': 8, 'L-CU': 7 } });
    // Kiểm lùi ngày: đơn sau ngày kiểm không trừ.
    expect(await lay('2026-10-31')).toEqual({ n: 0, lo: { 'L-A': 4, 'L-B': 10, 'L-CU': 7 } });
    // Nộp sổ thật nhưng hàng chờ chưa kịp đổi trạng thái (chốt ngày đang chạy): không trừ hai lần.
    for (const d of docs) { const r = await call(ctx, 'POST', '/api/v1/documents', d); expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300); }
    expect(await lay()).toEqual(truoc);
    // Chốt xong: số trên sổ khớp từng lô với số đã báo trước.
    await sql`UPDATE mod_pos.cho_ghi_so SET trang_thai = 'da-ghi' WHERE tenant_id = ${tenantId}`.execute(db);
    expect(await lay()).toEqual({ n: 0, lo: truoc.lo });
    // Khoá API không đọc được hàng chờ: vẫn trả số theo sổ, báo rõ bằng null.
    const key = await app.inject({ method: 'GET', url: `/api/v1/kho/kiem-ke/so-ton?branchCode=CH02&date=${TODAY}`, headers: { authorization: `Bearer ${ctx.apiKey}` } });
    if (key.statusCode === 200) expect(key.json().data.pendingDocs).toBeNull();
  });
});
