// [2026-12-21 07:51 PM Johnny Chu - Chu Hoàng Anh] L1-17 — phiếu làm dở của lõi (ADR-0023) chạy trên open-ketoan: của ai người đó thấy, không vào sổ, bàn giao có nhận
// [2026-12-26 04:33 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, type TestCtx, VI_TRI } from './helpers.js';

let ctx: TestCtx, kt: TestCtx, other: TestCtx, ktId: string, id: string;
const D = '/api/v1/me/drafts';

beforeAll(async () => {
  ctx = await setupTenant();
  other = await setupTenant();
  const email = 'kt-phieu-do@ketoan.local';
  const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: 'kt', role: 'staff', password: 'Pass@12345' });
  expect(u.status).toBe(201);
  ktId = String(u.body.data.id);
  expect((await ganViTri(ctx, ktId, VI_TRI.keToanTongHop)).status).toBeLessThan(300);
  const r = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Pass@12345' } });
  kt = { ...ctx, token: r.json().data.token };
});
afterAll(async () => { await ctx.app.close(); await other.app.close(); });

// [2026-12-22 08:24 PM Johnny Chu - Chu Hoàng Anh] L1-NT — hai ca đầu mang mã L1-C13 để bảng điểm lane 1 đếm được
describe('L1-17 — phiếu làm dở trên máy chủ open-ketoan', () => {
  it('L1-C13 L1-17 lưu rồi mở lại đúng nội dung; không sinh sự kiện kế toán', async () => {
    const n = async () => Number((await sql<{ n: string }>`SELECT count(*) AS n FROM accounting_events`.execute(db)).rows[0]!.n);
    const before = await n();
    const s = await call(ctx, 'PUT', D, { docType: 'mua-hang.phieu-mua', title: 'Phiếu mua dở', payload: { lines: [{ item: 'A', qty: 2 }] } });
    expect(s.status, JSON.stringify(s.body)).toBe(200);
    id = s.body.data.id;
    const g = await call(ctx, 'GET', `${D}/${id}`);
    expect(g.body.data.draft.payload).toEqual({ lines: [{ item: 'A', qty: 2 }] });
    expect(await n()).toBe(before);
  });
  it('L1-C13 L1-17 người khác cùng đơn vị và đơn vị khác: 404, danh sách rỗng', async () => {
    for (const c of [kt, other]) {
      expect((await call(c, 'GET', `${D}/${id}`)).status).toBe(404);
      expect((await call(c, 'GET', D)).body.data.drafts).toEqual([]);
    }
  });
  it('L1-17 bàn giao cho người làm được bước đó; người nhận bấm nhận thì phiếu mới đổi chủ', async () => {
    const h = await call(ctx, 'POST', `${D}/${id}/handover`, { to: ktId, permission: 'documents:write' });
    expect(h.status, JSON.stringify(h.body)).toBe(200);
    expect((await call(kt, 'GET', D)).body.data.incoming.map((x: { id: string }) => x.id)).toEqual([id]);
    expect((await call(kt, 'POST', `${D}/${id}/accept`)).status).toBe(200);
    expect((await call(ctx, 'GET', `${D}/${id}`)).status).toBe(404);
  });
  it('L1-17 người không làm được bước đó thì không nhận bàn giao được', async () => {
    const s = await call(ctx, 'PUT', D, { docType: 'mua-hang.phieu-mua', title: 'Phiếu 2', payload: {} });
    const h = await call(ctx, 'POST', `${D}/${s.body.data.id}/handover`, { to: ktId, permission: 'periods:lock' });
    expect(h.status, JSON.stringify(h.body)).toBe(400);
  });
});
