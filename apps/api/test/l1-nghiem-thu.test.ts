/**
 * Ca nghiệm thu lane 1 chạy qua API của app (bảng điểm docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs).
 * [2026-12-22 08:24 PM Johnny Chu - Chu Hoàng Anh] L1-NT — L1-C11: mục đích chuyển tiền nội bộ (lõi 0.9.9) không làm hỏng chứng từ cũ.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;

beforeAll(async () => {
  ctx = await setupTenant();
  expect((await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' })).status).toBeLessThan(300);
});
afterAll(async () => {
  await ctx.app.close();
});

const transfer = (key: string, over: Record<string, unknown> = {}) => ({
  docType: 'cash_transfer', docKey: key, branchCode: 'CN01', toBranchCode: 'CN02', docNo: key, docDate: '2026-11-02',
  fromMethodCode: 'TM', toMethodCode: 'CK', status: 'sent', totals: { total: 1000000 }, ...over,
});

describe('L1-C11 — mục đích chuyển tiền nội bộ', () => {
  it('L1-C11 chứng từ cũ không có mục đích vẫn nộp và ghi sổ được', async () => {
    const r = await call(ctx, 'POST', '/api/v1/documents', transfer('NT-C11-1'));
    expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
  });

  it('L1-C11 mục đích hợp lệ (funding) được nhận', async () => {
    const r = await call(ctx, 'POST', '/api/v1/documents', transfer('NT-C11-2', { internalPurpose: 'funding' }));
    expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
  });

  it('L1-C11 giá trị lạ bị từ chối, lỗi chỉ đúng trường internalPurpose', async () => {
    const r = await call(ctx, 'POST', '/api/v1/documents', transfer('NT-C11-3', { internalPurpose: 'xyz' }));
    expect(r.status, JSON.stringify(r.body)).toBe(400);
    expect(JSON.stringify(r.body)).toContain('internalPurpose');
  });
});
