// [2026-12-08 06:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4a (B4-PARITY §1): test canh — app của setupTenant() đi đúng đường chạy của lượt test.
/**
 * Bộ so B4a (scripts/b4-parity.mjs) chạy cả bộ test hai lượt: vitest.config.ts (đường cũ, buildApp) và vitest.uar.config.ts (đường UAR,
 * createKetoanServer). Nếu công tắc trong helpers.ts hỏng, lượt "UAR" lặng lẽ chạy đường cũ và bộ so báo 0 hồi quy sai. Ca này chặn điều đó:
 * route health của LÕI trả { ok, data: { status, state, … } } (có `data.state`; trước beta.13 là { ok, state, core }), route của đường cũ trả { ok, data: { status } } — nên `data.state` có
 * khi và chỉ khi lượt chạy là UAR. Bộ so đòi ca này đạt ở CẢ HAI lượt.
 */
import { describe, expect, it } from 'vitest';
import { setupTenant, testRuntime } from './helpers.js';

describe('B4a · đường chạy của lượt test', () => {
  it('app của setupTenant() đi đúng đường chạy (UAR ⇔ health của lõi)', async () => {
    const ctx = await setupTenant();
    const body = ((await ctx.app.inject({ method: 'GET', url: '/api/v1/system/health' })).json() as { data?: Record<string, unknown> }).data ?? {};
    expect('state' in body, JSON.stringify(body).slice(0, 120)).toBe(testRuntime() === 'uar');
  });
});
