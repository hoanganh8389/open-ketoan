// [2026-12-11 06:41 PM Johnny Chu - Chu Hoàng Anh] SEED-ADMIN — (PHASE-045 B5) job db-migrate chạy seed() mỗi lần nâng cấp — không được tạo lại tài khoản quản trị trên đơn vị đã có người dùng.
/**
 * B5 tìm thấy trên bản sao ẩn danh: email quản trị ban đầu đã đổi ⇒ lần nâng cấp tạo LẠI owner SEED_ADMIN_EMAIL với mật khẩu trong .env.
 *   1. đơn vị đã có người dùng, email quản trị ban đầu đã đổi ⇒ seed() không tạo ai, email / mật khẩu cũ không đăng nhập được;
 *   2. đơn vị mới ⇒ seed() tạo quản trị như trước;
 *   3. đơn vị có sẵn nhưng chưa có người dùng nào ⇒ seed() tạo quản trị (không khoá mất đơn vị).
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { seed } from '../src/db/seed.js';
import { setupTenant, testRuntime, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const im = async <T>(fn: () => Promise<T>) => { const log = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = log; } };
const soNguoi = async (code: string, email?: string) => {
  let q = db.selectFrom('users').innerJoin('tenants', 'tenants.id', 'users.tenant_id').select((eb) => eb.fn.countAll<string>().as('n')).where('tenants.code', '=', code);
  if (email) q = q.where('users.email', '=', email);
  return Number((await q.executeTakeFirstOrThrow()).n);
};

beforeAll(async () => { ctx = await setupTenant(); });
afterAll(async () => { await ctx?.app.close(); });

describe(`SEED-ADMIN — seed() không tạo lại quản trị (đường ${testRuntime()})`, () => {
  it('đơn vị đã có người dùng, email quản trị ban đầu đã đổi ⇒ không tạo tài khoản mới, email / mật khẩu cũ không đăng nhập được', async () => {
    const tid = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await db.updateTable('users').set({ email: `chu-${randomUUID().slice(0, 8)}@that.invalid` }).where('tenant_id', '=', tid).where('email', '=', 'tester@ketoan.local').execute();
    const truoc = await soNguoi(ctx.tenantCode);
    await im(() => seed({ tenantCode: ctx.tenantCode, adminEmail: 'tester@ketoan.local', adminPassword: 'Test@123', apiKey: false }));
    expect(await soNguoi(ctx.tenantCode)).toBe(truoc);
    expect(await soNguoi(ctx.tenantCode, 'tester@ketoan.local')).toBe(0);
    const r = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'tester@ketoan.local', password: 'Test@123' } });
    expect(r.statusCode).toBe(401);
  });

  it('đơn vị mới ⇒ tạo quản trị như trước', async () => {
    const code = `sa${randomUUID().slice(0, 8)}`;
    await im(() => seed({ tenantCode: code, tenantName: 'SEED-ADMIN mới', adminEmail: 'moi@ketoan.local', adminPassword: 'Moi@12345', apiKey: false }));
    expect(await soNguoi(code, 'moi@ketoan.local')).toBe(1);
  });

  it('đơn vị có sẵn nhưng chưa có người dùng nào ⇒ tạo quản trị', async () => {
    const code = `sb${randomUUID().slice(0, 8)}`;
    await db.insertInto('tenants').values({ code, name: 'SEED-ADMIN trống', tax_code: null, address: null, phone: null }).execute();
    expect(await soNguoi(code)).toBe(0);
    await im(() => seed({ tenantCode: code, adminEmail: 'trong@ketoan.local', adminPassword: 'Trong@12345', apiKey: false }));
    expect(await soNguoi(code, 'trong@ketoan.local')).toBe(1);
  });
});
