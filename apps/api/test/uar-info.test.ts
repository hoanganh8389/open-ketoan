// [2026-12-08 06:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-21: thông tin bản cài trên cả hai đường (B3-UAR-ENTRY §10).
/**
 * Health của lõi trả { ok, state, core } không có vỏ data (trước beta.13; nay khuôn BIZCITY-API-v1 + healthInfo), nên giao diện (dải nhãn môi trường, nhãn sổ thuế, nút báo lỗi, "Open Silk phiên bản x")
 * đọc GET /api/v1/system/info. Route này phải:
 *   - có trên đường cũ (buildApp) VÀ đường UAR (createKetoanServer), cùng thân;
 *   - công khai: chưa đăng nhập vẫn 200 (xác thực của lõi không gác);
 *   - mang bookMode / envLabel / bugReportUrl theo cấu hình bản cài và số phiên bản bản dựng (kernel).
 */
import type { FastifyInstance } from 'fastify';
import type { ServerHandle } from '@bizcity/server';
import { env } from '@bizcity/platform/config/env';
import { BUILD_VERSION } from '@bizcity/platform/core/version';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { runMigrations } from '../src/db/migrate.js';
import { createKetoanServer } from '../src/main-uar.js';

let legacy: FastifyInstance;
let uar: ServerHandle;

beforeAll(async () => {
  await runMigrations(() => {});
  legacy = await buildApp();
  await legacy.ready();
  uar = await createKetoanServer({ logger: false, profile: 'dev' });
  await uar.app.ready();
}, 120_000);
afterAll(async () => {
  await legacy?.close();
  await uar?.close();
});

const info = async (app: FastifyInstance) => {
  const r = await app.inject({ method: 'GET', url: '/api/v1/system/info' });
  return { status: r.statusCode, body: r.json() as { ok?: boolean; data?: Record<string, unknown> } };
};

describe('S045-21 · /api/v1/system/info', () => {
  it('đường UAR: chưa đăng nhập vẫn 200, đủ trường theo cấu hình bản cài', async () => {
    const r = await info(uar.app);
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
    expect(r.body.data).toMatchObject({ bookMode: env.BOOK_MODE, envLabel: env.ENV_LABEL, bugReportUrl: env.BUG_REPORT_URL || null, kernel: BUILD_VERSION.kernel });
  });

  it('đường cũ trả cùng thân (web đọc một route cho cả hai đường)', async () => {
    const [a, b] = [await info(legacy), await info(uar.app)];
    expect(a.status).toBe(200);
    expect(a.body.data).toEqual(b.body.data);
  });

  it('health của lõi theo khuôn BIZCITY-API-v1 (beta.13): vỏ data, mang các trường bản cài qua healthInfo như đường cũ', async () => { // [2026-12-09 08:22 PM Johnny Chu - Chu Hoàng Anh] S045-13 H
    const h = await uar.app.inject({ method: 'GET', url: '/api/v1/system/health' });
    expect(h.statusCode).toBe(200);
    expect((h.json() as { data?: unknown }).data).toMatchObject({ status: 'up', bookMode: env.BOOK_MODE, envLabel: env.ENV_LABEL, bugReportUrl: env.BUG_REPORT_URL || null, kernel: BUILD_VERSION.kernel });
  });
});
