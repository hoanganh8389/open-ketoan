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

// [2027-01-02 03:00 PM Nguyễn Văn Thủy] DUYET-THEO-QUYEN — có quyền duyệt xuất là duyệt được, kể cả người lập / người sửa (đóng góp)
describe('Duyệt xuất theo quyền: người lập / người sửa có quyền thì tự duyệt được', () => {
  it('người lập tự duyệt phiếu nháp của mình → đã xuất, sổ kho ghi một lần', async () => {
    const p = await nhap('an');
    expect(ok(await duyet('an', p.id)).status).toBe('shipped');
    expect(await soSo(p.id)).toBe(1);
  });

  it('chủ đơn vị lập nháp rồi tự duyệt được', async () => {
    const p = await nhap('chu');
    expect(ok(await duyet('chu', p.id)).status).toBe('shipped');
  });

  it('người sửa cuối duyệt được', async () => {
    const p = await nhap('an');
    ok(await as('binh', 'PUT', `${URL_CK}/${p.id}`, than(3, 'draft')));
    expect(ok(await duyet('binh', p.id)).status).toBe('shipped');
  });

  it('phiếu không còn trả lý do chặn tự duyệt, không lộ mã người', async () => {
    const p = await nhap('an');
    const x = await doc('an', p.id);
    expect(x.khongDuyetXuat).toBeUndefined();
    expect(JSON.stringify(x)).not.toContain(ma.an!);
    expect(JSON.stringify(x)).not.toContain('_actor');
  });

  it('KT03-C02 hai người duyệt cùng lúc: một người được, người kia bị từ chối, sổ chỉ ghi một lần', async () => {
    const p = await nhap('an');
    const r = await Promise.all([duyet('binh', p.id), duyet('cuong', p.id)]);
    expect(r.map((x) => x.status).sort()).toEqual([200, 409]);
    expect(await soSo(p.id)).toBe(1);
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
