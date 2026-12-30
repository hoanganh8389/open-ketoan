// [2026-12-16 09:08 AM Võ Hoàng] PHASE-047 MH-12 — máy chủ chặn đúng quyền của MH11: thiếu quyền xem thì 403 cả danh sách lẫn một phiếu; chỉ có quyền lập thì bỏ ghi sổ / xoá 403 (đóng góp)
// [2026-12-26 04:04 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Bổ sung `phan-quyen-mua-hang.test.ts` (chưa có ca thiếu quyền Xem, Bỏ ghi sổ, Xoá):
 * - Kế toán + vai trò hạn chế Cấm "mua-hang:document-read": GET danh sách và GET một phiếu đều 403;
 * - Thành viên (staff) + chỉ Cho Thêm / Sửa: bỏ ghi sổ (boDuyet) và xoá (huy) đều 403, việc cho phép vẫn làm được.
 * Ẩn nút ở MH11 (`quyenDong.ts`) chỉ là lớp hiển thị; test này giữ chốt chặn ở máy chủ.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, ganViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';
import { db } from '../src/db/client.js';

let ctx: TestCtx;
const ids: Record<string, string> = {};
const tokens: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const as = (who: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => call(ctx, method, url, payload, { authorization: `Bearer ${tokens[who]}` });
const G = { sku: 'MH12-SP', name: 'Hàng thử MH-12', unit: 'Hộp', taxCode: 'V08' };
let n = 0;
const order = () => ({ kind: 'order', docDate: '2026-10-10', branchCode: 'CN01', partnerCode: 'NCC-MH12', priceIncludesVat: false, orderDiscount: {},
  lines: [{ lineKey: `l${++n}`, ...G, qty: 5, price: 50000, lineType: 'buy' }] });

async function addUser(key: string, viTri: string) {
  const email = `${key}@mh12.local`;
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: key, role: 'staff', password: 'Mh12@123456' }));
  ids[key] = String(u.id);
  if (viTri !== 'staff') ok(await ganViTri(ctx, ids[key]!, viTri));
  tokens[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Mh12@123456' } })).json().data.token;
}
async function role(code: string, kind: 'job' | 'restriction', rules: [string, 'allow' | 'deny'][], baseRole?: string) {
  const r = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/roles', { code, label: code, kind, ...(baseRole ? { baseRole } : {}), reason: 'Vai trò thử MH-12' }));
  for (const [permission, effect] of rules) ok(await call(ctx, 'POST', `/api/v1/roles/${r.id}/rules`, { permission, effect, reason: 'Luật thử MH-12' }));
  return r.id;
}

beforeAll(async () => {
  ctx = await setupTenant();
  ok(await call(ctx, 'PUT', '/api/v1/partners/NCC-MH12', { name: 'NCC thử MH-12', kind: 'supplier' }));
  const tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  await db.insertInto('products').values({ tenant_id: tid, sku: G.sku, name: G.name, unit: G.unit, tax_in_code: 'V08' }).onConflict((oc) => oc.columns(['tenant_id', 'sku']).doNothing()).execute();
  await addUser('ketoan', VI_TRI.keToanTruong);
  await addUser('khongxem', VI_TRI.keToanTruong);
  await addUser('lapdon', 'staff');
  const cam = await role('mh12_cam_xem', 'restriction', [['mua-hang:document-read', 'deny']]);
  ok(await call(ctx, 'POST', `/api/v1/users/${ids.khongxem}/roles`, { tenantRoleId: cam, reason: 'Gán thử' }));
  const lap = await role('mh12_lap_don', 'job', [['mua-hang:document-create', 'allow'], ['mua-hang:document-update', 'allow']], 'staff');
  ok(await call(ctx, 'POST', `/api/v1/users/${ids.lapdon}/roles`, { tenantRoleId: lap, reason: 'Gán thử' }));
});
afterAll(async () => { await ctx.app.close(); });

describe('MH-12 — máy chủ chặn theo quyền màn MH11', () => {
  it('Cấm "Xem chứng từ mua": danh sách và một phiếu đều 403; kế toán không bị cấm vẫn xem được', async () => {
    const d = ok(await as('ketoan', 'POST', '/api/v1/purchase/documents', order())) as { id: string };
    ok(await as('ketoan', 'GET', '/api/v1/purchase/documents'));
    ok(await as('ketoan', 'GET', `/api/v1/purchase/documents/${d.id}`));
    expect((await as('khongxem', 'GET', '/api/v1/purchase/documents')).status).toBe(403);
    expect((await as('khongxem', 'GET', `/api/v1/purchase/documents/${d.id}`)).status).toBe(403);
  });

  it('Chỉ Cho Thêm / Sửa: lập và sửa được; bỏ ghi sổ, xoá 403', async () => {
    const d = ok(await as('lapdon', 'POST', '/api/v1/purchase/documents', order())) as { id: string };
    expect((await as('lapdon', 'PUT', `/api/v1/purchase/documents/${d.id}`, { ...order(), id: d.id, note: 'Sửa' })).status).not.toBe(403);
    expect((await as('lapdon', 'POST', `/api/v1/purchase/documents/${d.id}/xoa`)).status).toBe(403);
    const duyet = ok(await as('ketoan', 'POST', '/api/v1/purchase/documents', order())) as { id: string };
    ok(await as('ketoan', 'POST', `/api/v1/purchase/documents/${duyet.id}/approve`));
    expect((await as('lapdon', 'POST', `/api/v1/purchase/documents/${duyet.id}/unapprove`, {})).status).toBe(403);
  });
});
