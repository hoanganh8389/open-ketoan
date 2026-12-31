// [2026-12-24 04:56 PM kiennt] BL-04 — người lập / người sửa cuối không tự duyệt xuất phiếu chuyển kho nháp (R04, L4-C01) (đóng góp)
// [2026-12-26 04:08 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * So bằng mã người (created_actor, edited_actor), không so tên: hai nhân viên dưới đây cố ý trùng họ tên.
 * "Lập và xuất luôn" một mình vẫn được (Q-P3-3), kể cả phiếu có hàng không xuất VAT phải tách sang phiếu số + "Z".
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

interface Phieu { id: string; docNo: string; status: string; reasonCode?: string; khongDuyetXuat?: string; lines: { qty: number; xuatVat?: boolean }[] }
type Tra = { status: number; body: { data: Phieu; error?: { message: string } } };
let ctx: TestCtx;
const tok: Record<string, string> = {}, ma: Record<string, string> = {};
const URL_CK = '/api/v1/kho/transfers';
const ok = (r: Tra) => { expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300); return r.body.data; };
const as = (u: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => call(ctx, method, url, payload, { authorization: `Bearer ${tok[u]}` }) as Promise<Tra>;
const SUAZ = 'BL04-SUAZ'; // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — dòng không xuất VAT dùng mã đuôi Z (docs/nghiep-vu/72) (đóng góp)
const dong = (lineKey: string, qty: number, them: Record<string, unknown> = {}) => ({ lineKey, sku: 'BL04-SUA', name: 'Sữa thử BL-04', unit: 'hộp', qty, ...them });
const than = (qty: number, mode?: 'draft' | 'ship', them: Record<string, unknown> = {}) => ({ docDate: '2026-10-05', fromBranchCode: 'PT', toBranchCode: 'SD', ...(mode ? { mode } : {}), lines: [dong('a', qty)], ...them });
const nhap = async (u: string, qty = 1) => ok(await as(u, 'POST', URL_CK, than(qty, 'draft')));
const duyet = (u: string, id: string) => as(u, 'POST', `${URL_CK}/${id}/ship`, {});
const doc = async (u: string, id: string) => ok(await as(u, 'GET', `${URL_CK}/${id}`));
/** Số chứng từ sổ kho của phiếu (đầu xuất, đầu nhận). */
const soSo = async (id: string) => Number((await sql<{ n: string }>`SELECT count(*)::text AS n FROM accounting_events WHERE doc_key LIKE ${`erp:ck:${id}:%`}`.execute(db)).rows[0]!.n);

async function nhanVien(key: string) {
  const email = `${key}.bl04@example.test`;
  const u = (await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: 'Nguyễn Trùng Tên', role: 'staff', password: 'KhongTuDuyet@12345' })).body.data;
  ma[key] = `user:${u.id}`;
  // Kế toán trưởng: lập (documents:write) và duyệt xuất chuyển kho — phép thử chỉ khác nhau ở người lập / người duyệt
  expect((await ganViTri(ctx, String(u.id), VI_TRI.keToanTruong)).status).toBeLessThan(300);
  tok[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'KhongTuDuyet@12345' } })).json().data.token;
}

beforeAll(async () => {
  ctx = await setupTenant();
  tok.chu = ctx.token;
  for (const [code, name] of [['PT', 'Kho tổng'], ['SD', 'Cửa hàng']]) await call(ctx, 'POST', '/api/v1/branches', { code, name });
  for (const k of ['an', 'binh', 'cuong']) await nhanVien(k);
});
afterAll(async () => { await ctx?.app.close(); });

describe('BL-04 — duyệt xuất phiếu nháp phải do người khác', () => {
  it('L4-C01 người lập tự duyệt → 403, phiếu vẫn nháp, sổ kho chưa ghi; người khác duyệt được', async () => {
    const p = await nhap('an');
    const r = await duyet('an', p.id);
    expect(r.status).toBe(403);
    expect(r.body.error!.message).toMatch(/người lập/);
    expect((await doc('an', p.id)).status).toBe('draft');
    expect(await soSo(p.id)).toBe(0);
    expect(ok(await duyet('binh', p.id)).status).toBe('shipped');
    expect(await soSo(p.id)).toBe(1);
  });

  it('không miễn cho chủ đơn vị: chủ lập nháp thì chủ cũng không tự duyệt', async () => {
    const p = await nhap('chu');
    expect((await duyet('chu', p.id)).status).toBe(403);
    ok(await duyet('an', p.id));
  });

  it('người sửa cuối không duyệt được; người lập vẫn không duyệt được dù người khác đã sửa; người thứ ba duyệt được', async () => {
    const p = await nhap('an');
    ok(await as('binh', 'PUT', `${URL_CK}/${p.id}`, than(3, 'draft')));
    const r = await duyet('binh', p.id);
    expect(r.status).toBe(403);
    expect(r.body.error!.message).toMatch(/người sửa/);
    expect((await duyet('an', p.id)).status).toBe(403);
    ok(await duyet('cuong', p.id));
  });

  it('sửa kèm duyệt trong một lần ghi → 403, nội dung nháp không đổi', async () => {
    const p = await nhap('an', 2);
    for (const u of ['an', 'binh']) expect((await as(u, 'PUT', `${URL_CK}/${p.id}`, than(9, 'ship'))).status).toBe(403);
    expect(await doc('an', p.id)).toMatchObject({ status: 'draft', lines: [{ qty: 2 }] });
    ok(await duyet('binh', p.id)); // lần sửa bị chặn không biến Bình thành người sửa cuối
  });

  it('người tách hàng không xuất VAT không duyệt được phiếu chính lẫn phiếu tách', async () => {
    const p = ok(await as('an', 'POST', URL_CK, than(2, 'draft', { lines: [dong('a', 2), dong('b', 1, { xuatVat: false, sku: SUAZ })] })));
    const r = (await as('binh', 'POST', `${URL_CK}/${p.id}/split-z`, {})) as unknown as { body: { data: { main: Phieu; z: Phieu } } };
    for (const x of [r.body.data.main, r.body.data.z]) {
      expect((await duyet('binh', x.id)).status).toBe(403);
      ok(await duyet('cuong', x.id));
    }
  });

  it('phiếu nháp cũ thiếu mã người lập → không ai duyệt được, báo lập lại', async () => {
    const p = await nhap('an');
    await sql`UPDATE stock_transfer_docs SET created_actor = NULL, edited_actor = NULL WHERE id = ${p.id}::bigint`.execute(db);
    const r = await duyet('binh', p.id);
    expect(r.status).toBe(403);
    expect(r.body.error!.message).toMatch(/lập lại/);
    expect((await doc('binh', p.id)).status).toBe('draft');
  });

  it('KT03-C02 hai người duyệt cùng lúc: một người được, người kia bị từ chối, sổ chỉ ghi một lần', async () => {
    const p = await nhap('an');
    const r = await Promise.all([duyet('binh', p.id), duyet('cuong', p.id)]);
    expect(r.map((x) => x.status).sort()).toEqual([200, 409]);
    expect(await soSo(p.id)).toBe(1);
  });
});

describe('BL-04 — phiếu báo trước vì sao không duyệt được', () => {
  it('khongDuyetXuat có với người lập / người sửa, không có với người khác và phiếu đã xuất; không lộ mã người', async () => {
    const p = await nhap('an');
    expect(p.khongDuyetXuat).toMatch(/người lập/);
    expect((await doc('an', p.id)).khongDuyetXuat).toMatch(/người lập/);
    expect((await doc('binh', p.id)).khongDuyetXuat).toBeUndefined();
    expect(ok(await as('binh', 'PUT', `${URL_CK}/${p.id}`, than(2, 'draft'))).khongDuyetXuat).toMatch(/người sửa/);
    const x = await doc('an', p.id);
    expect(JSON.stringify(x)).not.toContain(ma.an!);
    expect(JSON.stringify(x)).not.toContain('_actor');
    expect(ok(await duyet('cuong', p.id)).khongDuyetXuat).toBeUndefined();
    expect((await doc('an', p.id)).khongDuyetXuat).toBeUndefined();
  });
});

describe('BL-04 — lập và xuất luôn giữ như cũ (Q-P3-3)', () => {
  it('một người lập và xuất luôn vẫn được', async () => {
    expect(ok(await as('an', 'POST', URL_CK, than(1))).status).toBe('shipped');
  });

  it('có hàng không xuất VAT: chưa đồng ý tách → 400; đồng ý tách → xuất cả phiếu chính và phiếu số + "Z" trong một lần', async () => {
    const lines = [dong('a', 2), dong('b', 1, { xuatVat: false, sku: SUAZ })];
    expect((await as('an', 'POST', URL_CK, than(0, 'ship', { lines }))).status).toBe(400);
    const p = ok(await as('an', 'POST', URL_CK, than(0, 'ship', { lines, tachKhongXuatVat: true })));
    expect(p).toMatchObject({ status: 'shipped', lines: [{ qty: 2 }] });
    const z = (await sql<{ id: string; status: string; reason_code: string }>`SELECT id::text, status, reason_code FROM stock_transfer_docs WHERE doc_no = ${`${p.docNo}Z`} AND created_actor = ${ma.an!}`.execute(db)).rows;
    expect(z).toMatchObject([{ status: 'shipped', reason_code: 'KHONG-HD' }]);
    expect([await soSo(p.id), await soSo(z[0]!.id)]).toEqual([1, 1]);
  });

  it('mọi dòng đều không xuất VAT: chính phiếu thành phiếu Z và đã xuất', async () => {
    const p = ok(await as('an', 'POST', URL_CK, than(0, 'ship', { lines: [dong('a', 1, { xuatVat: false, sku: SUAZ })], tachKhongXuatVat: true })));
    expect(p).toMatchObject({ status: 'shipped', reasonCode: 'KHONG-HD' });
    expect(p.docNo).toMatch(/Z$/);
  });

  it('phiếu tách vượt tồn khi đang chặn xuất âm → không ghi phiếu nào', async () => {
    const dem = async () => Number((await sql<{ n: string }>`SELECT count(*)::text AS n FROM stock_transfer_docs d JOIN tenants t ON t.id = d.tenant_id WHERE t.code = ${ctx.tenantCode}`.execute(db)).rows[0]!.n);
    const congTac = (value: string) => call(ctx, 'PUT', '/api/v1/settings/values/bizcity.kho.negative_stock', { key: 'bizcity.kho.negative_stock', value, validFrom: '2026-01-01', reason: 'Phép thử BL-04' });
    expect((await congTac('block')).status).toBeLessThan(300);
    const truoc = await dem();
    expect((await as('an', 'POST', URL_CK, than(0, 'ship', { lines: [dong('a', 2), dong('b', 1, { xuatVat: false, sku: SUAZ })], tachKhongXuatVat: true }))).status).toBe(400);
    expect(await dem()).toBe(truoc);
    await congTac('allow_warn');
  });
});
