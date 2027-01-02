// [2026-12-20 09:28 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-30 (82 §3 Δ5): phiếu chuyển kho giữ mã người lập, người sửa nội dung, người duyệt xuất
// [2026-12-26 04:14 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * *_actor là mã người (user:<id>), không phải tên: hai người trùng tên vẫn phân biệt được. Luật đọc ba cột này: bl-04-khong-tu-duyet-chuyen-kho.test.ts.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const tok: Record<string, string> = {}, ma: Record<string, string> = {};
const ok = <R>(r: { status: number; body: { data: R } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300); return r.body.data; };
const as = <R = { id: string }>(u: string, method: 'POST' | 'PUT', url: string, payload?: unknown) => call<{ data: R }>(ctx, method, url, payload, { authorization: `Bearer ${tok[u]}` });
const than = (qty: number, mode?: string, them: Record<string, unknown> = {}) =>
  ({ docDate: '2026-10-05', fromBranchCode: 'PT', toBranchCode: 'SD', ...(mode ? { mode } : {}), lines: [{ lineKey: 'a', sku: 'MN-SUA', name: 'Sữa thử mã người', unit: 'hộp', qty, ...them }] });
const nguoi = async (id: string) => (await sql<{ created_actor: string | null; edited_actor: string | null; shipped_actor: string | null; created_by: string }>`
  SELECT created_actor, edited_actor, shipped_actor, created_by FROM stock_transfer_docs WHERE id = ${id}::bigint`.execute(db)).rows[0]!;

async function nhanVien(key: string, email: string, ...viTri: string[]) {
  // Cùng họ tên: tên không đủ để phân biệt người lập và người duyệt.
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: 'Nguyễn Trùng Tên', role: 'staff', password: 'MaNguoi@12345' }));
  ma[key] = `user:${u.id}`;
  for (const v of viTri) ok(await ganViTri(ctx, String(u.id), v));
  tok[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'MaNguoi@12345' } })).json().data.token;
}

beforeAll(async () => {
  ctx = await setupTenant();
  for (const [code, name] of [['PT', 'Kho tổng'], ['SD', 'Cửa hàng']]) ok(await call(ctx, 'POST', '/api/v1/branches', { code, name }));
  await nhanVien('an', 'an.manguoi@example.test', VI_TRI.thuKho);                         // lập / sửa phiếu chuyển kho
  await nhanVien('binh', 'binh.manguoi@example.test', VI_TRI.thuKho, VI_TRI.keToanTruong); // lập, sửa và duyệt xuất
  await nhanVien('cuong', 'cuong.manguoi@example.test', VI_TRI.keToanTruong);             // duyệt xuất // [2026-12-24 04:56 PM kiennt] BL-04 — người duyệt phải khác người lập, người sửa (đóng góp)
});
afterAll(async () => { await ctx?.app.close(); });

describe('S028-30 — mã người trên phiếu chuyển kho', () => {
  it('người lập, người sửa, người duyệt xuất là ba mã riêng dù trùng tên', async () => {
    const p = ok(await as('an', 'POST', '/api/v1/kho/transfers', than(2, 'draft')));
    expect(await nguoi(p.id)).toMatchObject({ created_actor: ma.an, edited_actor: ma.an, shipped_actor: null, created_by: 'Nguyễn Trùng Tên' });
    ok(await as('binh', 'PUT', `/api/v1/kho/transfers/${p.id}`, than(3, 'draft')));
    expect(await nguoi(p.id)).toMatchObject({ created_actor: ma.an, edited_actor: ma.binh, shipped_actor: null });
    ok(await as('cuong', 'POST', `/api/v1/kho/transfers/${p.id}/ship`, {}));
    expect(await nguoi(p.id)).toMatchObject({ created_actor: ma.an, edited_actor: ma.binh, shipped_actor: ma.cuong });
  });

  it('lập rồi xuất luôn: cùng một mã ở cả ba cột; người khác sửa kèm duyệt được, ghi mã người sửa (DUYET-THEO-QUYEN)', async () => {
    const a = ok(await as('binh', 'POST', '/api/v1/kho/transfers', than(1)));
    expect(await nguoi(a.id)).toMatchObject({ created_actor: ma.binh, edited_actor: ma.binh, shipped_actor: ma.binh });
    const b = ok(await as('an', 'POST', '/api/v1/kho/transfers', than(1, 'draft')));
    expect((await as('binh', 'PUT', `/api/v1/kho/transfers/${b.id}`, than(2, 'ship'))).status).toBeLessThan(300);
    expect(await nguoi(b.id)).toMatchObject({ created_actor: ma.an, edited_actor: ma.binh });
  });

  it('tách hàng không xuất VAT: phiếu tách mang mã người tách, phiếu chính giữ người lập', async () => {
    const t = than(2, 'draft'); t.lines.push({ ...t.lines[0]!, lineKey: 'b', sku: 'MN-SUAZ', xuatVat: false } as never); // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — dòng không xuất VAT dùng mã đuôi Z (đóng góp)
    const p = ok(await as('an', 'POST', '/api/v1/kho/transfers', t));
    const r = ok(await as<{ z: { id: string } }>('binh', 'POST', `/api/v1/kho/transfers/${p.id}/split-z`, {}));
    expect(await nguoi(p.id)).toMatchObject({ created_actor: ma.an, edited_actor: ma.binh });
    expect(await nguoi(r.z.id)).toMatchObject({ created_actor: ma.binh, edited_actor: ma.binh });
  });

  it('API không trả mã người ra ngoài', async () => {
    const p = await as('an', 'POST', '/api/v1/kho/transfers', than(1, 'draft'));
    expect(JSON.stringify(p.body)).not.toContain('_actor');
    expect(JSON.stringify(p.body)).not.toContain(ma.an!);
  });
});
