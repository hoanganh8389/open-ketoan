/**
 * [2026-12-05 05:40 PM Nguyễn Văn Thủy] AN-TOAN — khoá kết nối HT20 (đóng góp)
 *   - Khoá sai → 401.
 *   - Khai "IP được dùng khoá" ở HT13 → chỉ IP đó gọi được; IP lấy mục CUỐI của X-Forwarded-For (mục đầu người gọi tự ghi, giả được).
 *   - Trống danh sách IP → mọi IP dùng được (không tự khoá mình khi IP nhà mạng đổi).
 */
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const KHOA = `kn_${randomBytes(24).toString('hex')}`; // mỗi lần chạy một khoá: khoá tìm trên mọi đơn vị, đơn vị thử lần trước còn giữ khoá cũ
beforeAll(async () => { ctx = await setupTenant(); });
afterAll(async () => { await ctx.app.close(); });

const goi = (headers: Record<string, string>) => ctx.app.inject({ method: 'GET', url: '/api/v1/ket-noi/loi?status=__', headers: { 'x-ket-noi-may': 'may-thu', ...headers } });
const luu = async (ketNoiIps?: string) => {
  const cu = (await call(ctx, 'GET', '/api/v1/system/cong-cu')).body.data as Record<string, unknown>;
  const r = await call(ctx, 'PUT', '/api/v1/system/cong-cu', { ...cu, ketNoiKey: KHOA, ketNoiIps: ketNoiIps ?? '' });
  expect(r.status).toBe(200);
};

describe('Khoá kết nối — chặn người ngoài', () => {
  it('khoá sai bị từ chối; khoá đúng, chưa khai IP thì mọi IP dùng được', async () => {
    await luu();
    expect((await goi({ 'x-ket-noi-key': `kn_${'ff'.repeat(24)}` })).statusCode).toBe(401);
    expect((await goi({ 'x-ket-noi-key': KHOA, 'x-forwarded-for': '7.7.7.7' })).statusCode).toBe(200);
  });

  it('khai IP: chỉ IP đó gọi được; ghi giả IP ở đầu X-Forwarded-For không qua được', async () => {
    await luu('9.9.9.9, 8.8.8.8');
    expect((await goi({ 'x-ket-noi-key': KHOA, 'x-forwarded-for': '9.9.9.9' })).statusCode).toBe(200);
    expect((await goi({ 'x-ket-noi-key': KHOA, 'x-forwarded-for': '1.1.1.1, 8.8.8.8' })).statusCode).toBe(200);
    // Kẻ gian tự ghi IP được phép ở đầu, nginx nối IP thật vào cuối → vẫn bị chặn
    expect((await goi({ 'x-ket-noi-key': KHOA, 'x-forwarded-for': '9.9.9.9, 5.5.5.5' })).statusCode).toBe(401);
    expect((await goi({ 'x-ket-noi-key': KHOA })).statusCode).toBe(401);
    // 2 lớp nginx: lớp trong nối IP nội bộ Docker vào cuối → vẫn nhận ra IP thật; giả ở đầu vẫn bị chặn
    expect((await goi({ 'x-ket-noi-key': KHOA, 'x-forwarded-for': '9.9.9.9, 172.23.0.1' })).statusCode).toBe(200);
    expect((await goi({ 'x-ket-noi-key': KHOA, 'x-forwarded-for': '9.9.9.9, 5.5.5.5, 172.23.0.1' })).statusCode).toBe(401);
    await luu();
  });

  it('ô IP chỉ nhận địa chỉ IP', async () => {
    const cu = (await call(ctx, 'GET', '/api/v1/system/cong-cu')).body.data as Record<string, unknown>;
    expect((await call(ctx, 'PUT', '/api/v1/system/cong-cu', { ...cu, ketNoiIps: '1.2.3.4; rm -rf' })).status).toBe(400);
  });
});
