// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-11 11:24 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-3: bộ test mặc định chạy UAR; buildApp() gọi trực tiếp trong tệp test cũng chạy UAR.
/**
 * Như ca canh b4-duong-chay: route health của LÕI có `data.state`, route đường cũ không có. Ca này nhập buildApp từ '../src/app.js'
 * giống ~99 tệp test cũ — lượt mặc định (vitest.config.ts) phải ra app UAR; lượt vitest.cu.config.ts phải ra đường cũ.
 * Hỏng plugin ketoan-test-uar ⇒ các tệp đó lặng lẽ chạy đường cũ — ca này đỏ.
 */
import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { testRuntime } from './helpers.js';

const coState = async (app: Awaited<ReturnType<typeof buildApp>>): Promise<boolean> => {
  const body = ((await app.inject({ method: 'GET', url: '/api/v1/system/health' })).json() as { data?: Record<string, unknown> }).data ?? {};
  return 'state' in body;
};

describe('B6-3 · bộ test mặc định chạy UAR', () => {
  it('buildApp() nhập thẳng trong tệp test đi đúng đường chạy của lượt (UAR ⇔ health của lõi)', async () => {
    const app = await buildApp();
    try {
      expect(await coState(app)).toBe(testRuntime() === 'uar');
    } finally {
      await app.close();
    }
  });
});
