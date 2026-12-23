// [2026-12-21 06:52 PM Johnny Chu - Chu Hoàng Anh] L1-12 — gắn core.me.meta và core.views.shared của lõi vào open-ketoan: mọi vai đọc / ghi tuỳ chọn của chính mình,
//   không đọc được của người khác, bộ lọc dùng chung chỉ người có settings:write ghi.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_PERSONAL_ACTIONS } from '../src/modules/system/tuy-chon-ca-nhan.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx, staff: TestCtx, other: TestCtx;
const KEY = 'bizcity.list.saved_views';
const VIEWS = { 'ketoan.khach-hang': { views: [{ name: 'Nợ quá hạn', search: 'f.no.gt=0' }] } };

async function login(base: TestCtx, email: string, role: string): Promise<TestCtx> {
  expect((await call(base, 'POST', '/api/v1/users', { email, fullName: email, role, password: 'Pass@12345' })).status).toBe(201);
  const r = await base.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: base.tenantCode, email, password: 'Pass@12345' } });
  return { ...base, token: r.json().data.token };
}

beforeAll(async () => {
  ctx = await setupTenant();
  staff = await login(ctx, 'nv-tuy-chon@ketoan.local', 'staff');
  other = await setupTenant();
});
afterAll(async () => { await ctx.app.close(); await other.app.close(); });

describe('L1-12 — tuỳ chọn cá nhân và bộ lọc dùng chung của lõi trên máy chủ open-ketoan', () => {
  it('L1-12 action tuỳ chọn và bộ lọc: đọc / ghi tuỳ chọn của chính mình gác catalog:read (vai staff có); bộ lọc dùng chung: đọc catalog:read, ghi settings:write', () => {
    expect(APP_PERSONAL_ACTIONS.filter((a) => !a.id.startsWith('core.draft.')).map((a) => [a.id, a.permission])).toEqual([
      ['core.me.meta.list', 'catalog:read'],
      ['core.me.meta.set', 'catalog:read'],
      ['core.me.meta.delete', 'catalog:read'],
      ['core.views.shared.list', 'catalog:read'],
      ['core.views.shared.save', 'settings:write'],
      ['core.views.shared.delete', 'settings:write'],
    ]);
  });

  it('L1-12 vai staff lưu "Bộ lọc của tôi" trên máy chủ và đọc lại đúng giá trị', async () => {
    const put = await call(staff, 'PUT', `/api/v1/me/meta/${KEY}`, { value: VIEWS });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    const r = await call(staff, 'GET', '/api/v1/me/meta?prefix=bizcity.list.');
    expect(r.status).toBe(200);
    expect(r.body.data.values[KEY]).toEqual(VIEWS);
  });

  it('L1-12 người khác cùng đơn vị và người ở đơn vị khác không thấy tuỳ chọn của staff', async () => {
    const mine = await call(ctx, 'GET', '/api/v1/me/meta?prefix=bizcity.list.');
    expect(mine.status).toBe(200);
    expect(mine.body.data.values[KEY]).toBeUndefined();
    const far = await call(other, 'GET', '/api/v1/me/meta?prefix=bizcity.list.');
    expect(far.status).toBe(200);
    expect(far.body.data.values[KEY]).toBeUndefined();
  });

  it('L1-12 khoá chưa đăng ký bị từ chối, không ghi', async () => {
    expect((await call(staff, 'PUT', '/api/v1/me/meta/ketoan.khoa_la', { value: 1 })).status).toBe(400);
  });

  it('L1-12 bộ lọc dùng chung: quản trị lưu, staff đọc được nhưng không lưu được; đơn vị khác không thấy', async () => {
    const save = await call(ctx, 'POST', '/api/v1/views/shared/ketoan.khach-hang', { name: 'Khách nợ', search: 'f.no.gt=0' }, { 'idempotency-key': 'l1-12-shared-1' });
    expect(save.status, JSON.stringify(save.body)).toBe(200);
    const seen = await call(staff, 'GET', '/api/v1/views/shared/ketoan.khach-hang');
    expect(seen.status).toBe(200);
    expect(seen.body.data.items.map((v: { name: string }) => v.name)).toEqual(['Khách nợ']);
    expect(seen.body.data.canWrite).toBe(false);
    expect((await call(staff, 'POST', '/api/v1/views/shared/ketoan.khach-hang', { name: 'Của staff', search: 'q=a' }, { 'idempotency-key': 'l1-12-shared-2' })).status).toBe(403);
    const far = await call(other, 'GET', '/api/v1/views/shared/ketoan.khach-hang');
    expect(far.status).toBe(200);
    expect(far.body.data.items).toEqual([]);
  });
});
