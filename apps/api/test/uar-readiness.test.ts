// [2026-12-06 10:07 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — B3b phần 1: cờ coreHealth bỏ đúng hai route health / ready của app; kiểm L1 dùng chung cho hai đường
// [2026-12-13 01:19 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-4: health / ready chỉ còn của lõi; kiểm L1 kế toán đi vào readinessChecks.
import type { FastifyInstance } from 'fastify';
import { afterAll, describe, expect, it } from 'vitest';
import { ketoanReadinessL1 } from '../src/modules/system/system.routes.js';
import { appForTest } from './helpers.js';

let app: FastifyInstance | undefined;
afterAll(async () => { await app?.close(); });

describe('PHASE-045 — sẵn sàng của lõi mang kiểm L1 kế toán', () => {
  it('route ready của lõi và ketoanReadinessL1() cho cùng kết luận', async () => {
    app = await appForTest();
    const res = await app.inject({ method: 'GET', url: '/api/v1/system/health/ready' });
    const l1 = await ketoanReadinessL1();
    expect(res.statusCode === 200, res.body).toBe(l1.ok);
    if (!l1.ok) expect(l1.detail).toBeTruthy();
    expect(l1.checks.length).toBeGreaterThan(0);
  });
});
