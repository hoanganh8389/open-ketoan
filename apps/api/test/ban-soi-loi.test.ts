/**
 * [2026-12-09 10:14 PM Johnny Chu - Chu Hoàng Anh] BAN-SOI-OKT — lượt bị từ chối ở bước kiểm dữ liệu (400 VALIDATION_ERROR) phải hiện trong Bàn soi của
 *   đơn vị: nút "Mở Bàn soi" ở khay Mã tra cứu mở đúng traceId của lỗi. Trước sửa, mã đơn vị gắn vào span ở preHandler — lượt dừng ở
 *   preValidation không có đơn vị nên bị lọc ⇒ NOT_FOUND (đo bằng trình duyệt thật 09/12). Test bật Bàn soi bằng enableInspector() (env của test để tắt).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { InMemorySpanExporter } from '@opentelemetry/sdk-trace';
import { disableInspector, enableInspector } from '@bizcity/platform/inspect/collector';
import { disableTracing, initTracing } from '../src/core/tracing.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const T = '/api/v1/system/inspect/traces';
beforeAll(async () => { initTracing({ exporter: new InMemorySpanExporter() }); enableInspector(); ctx = await setupTenant(); });
afterAll(async () => { await ctx.app.close(); disableInspector(); await disableTracing(); });

describe('Bàn soi thấy lượt bị từ chối ở bước kiểm dữ liệu', () => {
  it('Bàn soi đang bật trong test này', async () => {
    const r = await call(ctx, 'GET', `${T}?limit=1`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.enabled).toBe(true);
  });
  it('400 VALIDATION_ERROR có traceId, và traceId đó mở được trong Bàn soi của đơn vị', async () => {
    const bad = await call(ctx, 'POST', '/api/v1/partners', {});
    expect(bad.status).toBe(400);
    const tid = bad.body.error?.traceId as string | undefined;
    expect(tid, JSON.stringify(bad.body)).toMatch(/^[0-9a-f]{32}$/);
    const r = await call(ctx, 'GET', `${T}/${tid}`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.traceId ?? r.body.data.trace?.traceId).toBe(tid);
  });
});
