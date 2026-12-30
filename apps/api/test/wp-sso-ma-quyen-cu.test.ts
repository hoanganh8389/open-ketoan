// [2026-12-23 02:41 PM Võ Hoàng] BL-25 / 0264 — vé SSO (website tgs_pos) còn ký mã quyền cũ (tiếng Việt): kế toán đổi sang mã mới theo _renames.json,
//   máy bán không mất quyền chuyển kho / xuất điều chỉnh; mã mới giữ nguyên; mã lạ vẫn bị bỏ (đóng góp)
import { createHmac } from 'node:crypto';
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../src/config/env.js';
import { db } from '../src/db/client.js';
import { setupTenant, type TestCtx } from './helpers.js';

const SECRET = 'kiem-thu-wp-sso-ma-cu-0123456789';
const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');
const e = env as { WP_SSO_SECRET: string; WP_SSO_REQUIRE_SUB: string; WP_SSO_AUD: string };

function ticket(claims: Record<string, unknown>, secret = SECRET): string {
  const now = Math.floor(Date.now() / 1000);
  const body = b64(JSON.stringify({ iat: now, exp: now + 60, ...claims }));
  return `${body}.${b64(createHmac('sha256', secret).update(body).digest())}`;
}
const payload = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString('utf8'));

let ctx: TestCtx;
let old = { secret: '', require: '', aud: '' };
beforeAll(async () => {
  ctx = await setupTenant();
  old = { secret: e.WP_SSO_SECRET, require: e.WP_SSO_REQUIRE_SUB, aud: e.WP_SSO_AUD };
  e.WP_SSO_SECRET = SECRET;
  e.WP_SSO_REQUIRE_SUB = '0';
  e.WP_SSO_AUD = 'open-ketoan';
});
afterAll(async () => {
  e.WP_SSO_SECRET = old.secret;
  e.WP_SSO_REQUIRE_SUB = old.require;
  e.WP_SSO_AUD = old.aud;
  await ctx?.app.close();
});

const ve = (perms: string[]) => ticket({ sub: `wp:${Math.floor(Math.random() * 1e9)}`, email: `sso-ma-cu-${Math.floor(Math.random() * 1e9)}@example.test`, name: 'Thu ngân', tenant: ctx.tenantCode, aud: 'open-ketoan', perms });

// Bảng đổi mã chỉ có từ 0264 (dev); bản chưa có thì vé giữ mã như gửi — không có gì để kiểm.
const coBangDoiMa = existsSync(new URL('../../../modules/phan-quyen/permissions/_renames.json', import.meta.url));

describe.skipIf(!coBangDoiMa)('0264 — vé SSO mang mã quyền cũ', () => {
  it('mã cũ đổi sang mã mới, mã mới giữ, trùng gộp, mã lạ bỏ', async () => {
    const res = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/wp-sso', payload: { refreshTransport: 'body', ticket: ve([
      'kho:chuyen-kho-xem', 'kho:transfer-read', 'xuat-dieu-chinh:phieu-xem', 'de-nghi-dieu-chuyen:duyet-nhan', 'mua-hang:so-kho-xem', 'pos:sell', 'khong:co-that',
    ]) } });
    expect(res.statusCode, res.body).toBe(200);
    const perms = payload(res.json().data.accessToken).perms as string[];
    expect(perms).toEqual(expect.arrayContaining(['kho:transfer-read', 'xuat-dieu-chinh:voucher-read', 'de-nghi-dieu-chuyen:request-receiver-approve', 'mua-hang:stock-ledger-read', 'pos:sell']));
    expect(perms.filter((x) => x === 'kho:transfer-read')).toHaveLength(1);
    expect(perms).not.toContain('kho:chuyen-kho-xem');
    expect(perms).not.toContain('khong:co-that');
    const ds = await ctx.app.inject({ method: 'GET', url: '/api/v1/kho/transfers', headers: { authorization: `Bearer ${res.json().data.accessToken}` } });
    expect(ds.statusCode, ds.body).toBe(200);
  });
});
