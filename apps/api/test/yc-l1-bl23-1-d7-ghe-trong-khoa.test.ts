// [2026-12-24 07:10 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1 D7 — ca G5 của docs/dac-ta-nghiep-vu/khong-gian-lam-viec/YC-L1-BL23-1-MOT-GHE-MOI-LAN-GHI.md:
// cùng Idempotency-Key, khác ghế là yêu cầu khác — ở route riêng của app (runCoreAction, nạp gói mẫu), như mountActions của lõi.
import { randomUUID } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khoaKemGhe } from '../src/modules/auth/core-auth.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tok = '';
const ghe: string[] = [];
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const taoNguoi = (khoa: string, email: string, seat?: string) =>
  call<{ data: { id: string }; error?: { code: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: 'Thử D7', role: 'viewer', confirmPassword: 'Ghe@123456' }, { authorization: `Bearer ${tok}`, 'idempotency-key': khoa, ...(seat ? { 'x-bizcity-seat': seat } : {}) });
const yc = (seat?: string) => ({ headers: seat ? { 'x-bizcity-seat': seat } : {} }) as unknown as FastifyRequest;

beforeAll(async () => {
  ctx = await setupTenant();
  // người thứ hai có vai trò chính Chủ đơn vị + một lần gán Chủ đơn vị tại một chi nhánh ⇒ hai ghế đều tạo được người dùng
  const email = 'chu2@d7.local', toi = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: 'Chủ hai', role: 'owner', password: 'Ghe@123456' })) as { id: string };
  tok = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Ghe@123456' } })).json().data.token;
  const cn = (ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/branches')) as { id: string; code: string }[])[0]!;
  ok(await call(ctx, 'POST', `/api/v1/users/${toi.id}/roles`, { role: 'owner', scopeType: 'branch', scopeId: String(cn.id), reason: 'Ghế thứ hai (thử D7)' }));
  type G = { ghe?: string | null; trangThai: string; vaiTro: string | null };
  const ds = (ok(await call<{ data: { ghe: G[] } }>(ctx, 'GET', '/api/v1/quyen-chi-nhanh/ghe-cua-toi', undefined, { authorization: `Bearer ${tok}` })) as { ghe: G[] }).ghe;
  for (const g of ds) if (g.ghe && !ghe.includes(g.ghe)) ghe.push(g.ghe);
});

afterAll(() => undefined);

describe('YC-L1-BL23-1 D7 — ghế vào khoá chống ghi trùng ở route riêng của app', () => {
  it('G5 UAT66 cùng khoá, cùng ghế ⇒ trả lại kết quả cũ; cùng khoá, khác ghế ⇒ IDEMPOTENCY_CONFLICT, không trả kết quả của ghế kia', async () => {
    expect(ghe.length).toBeGreaterThanOrEqual(2);
    const khoa = `d7-${randomUUID()}`, email = `d7-${Date.now()}@motghe.local`;
    const dau = ok(await taoNguoi(khoa, email, ghe[0]));
    const lai = ok(await taoNguoi(khoa, email, ghe[0]));
    expect(lai.id).toBe(dau.id);
    const khac = await taoNguoi(khoa, email, ghe[1]);
    expect(khac.status).toBe(409);
    expect(JSON.stringify(khac.body)).toContain('IDEMPOTENCY_CONFLICT');
  });

  it('G5 không gửi ghế: hành vi cũ giữ nguyên (cùng khoá trả lại kết quả cũ)', async () => {
    const khoa = `d7-${randomUUID()}`, email = `d7b-${Date.now()}@motghe.local`;
    const dau = ok(await taoNguoi(khoa, email));
    expect(ok(await taoNguoi(khoa, email)).id).toBe(dau.id);
  });

  it('G5 khoá của route tự giữ khoá (nạp gói mẫu): có ghế thì gắn dấu ghế, khác ghế khác khoá, không quá 200 ký tự', () => {
    expect(khoaKemGhe('k1', yc())).toBe('k1');
    const a = khoaKemGhe('k1', yc('owner@tenant')), b = khoaKemGhe('k1', yc('admin@branch:7'));
    expect(a).not.toBe('k1');
    expect(a).not.toBe(b);
    expect(a).toBe(khoaKemGhe('k1', yc('owner@tenant')));
    expect(a).not.toContain('owner@tenant');
    expect(khoaKemGhe('x'.repeat(500), yc('owner@tenant'))).toHaveLength(200);
  });
});
