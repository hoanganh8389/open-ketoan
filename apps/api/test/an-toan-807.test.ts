// [2026-12-02 07:09 PM Johnny Chu - Chu Hoàng Anh] AN-TOAN-807 — ca kiểm nhóm an toàn của #807: quay về dữ liệu gốc không còn mật khẩu mặc định trong mã (SC-SEC-5);
//   ghi / xoá BCTC và xoá / chấp nhận tờ khai GTGT là action (SC-ACT-1): bắt buộc Idempotency-Key. Dữ liệu trong test là giả lập.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const ENVS = ['RESTORE_DEFAULT_PASSWORD', 'CATALOG_WIPE_PASSWORD'] as const;

beforeAll(async () => { ctx = await setupTenant(); });
afterAll(async () => { await ctx.app.close(); });

async function runRestore(password?: string) {
  const p = await call(ctx, 'POST', '/api/v1/default-data/cost_item/restore?dryRun=1', { confirm: true });
  expect(p.status, JSON.stringify(p.body)).toBe(200);
  return call(ctx, 'POST', '/api/v1/default-data/cost_item/restore', { confirm: true, previewToken: p.body.meta.previewToken, ...(password !== undefined ? { password } : {}) });
}

describe('AN-TOAN-807 — quay về dữ liệu gốc: không có mật khẩu mặc định', () => {
  it('chưa khai mật khẩu (HT13 trống, không biến môi trường) → tính năng tắt, kể cả gửi mật khẩu cũ trong mã', async () => {
    const saved = ENVS.map((k) => [k, process.env[k]] as const);
    for (const k of ENVS) delete process.env[k];
    try {
      const r = await runRestore('Thuy!@#');
      expect(r.status).toBe(403);
      expect(JSON.stringify(r.body)).toContain('đang tắt');
    } finally {
      for (const [k, v] of saved) if (v !== undefined) process.env[k] = v;
    }
  });

  it('có mật khẩu (biến môi trường của bộ thử): sai → 403, đúng → chạy; xem trước không cần mật khẩu', async () => {
    const wrong = await runRestore('sai-mat-khau');
    expect(wrong.status).toBe(403);
    expect(JSON.stringify(wrong.body)).toContain('Sai mật khẩu');
    const good = await runRestore(process.env.RESTORE_DEFAULT_PASSWORD || process.env.CATALOG_WIPE_PASSWORD);
    expect(good.status, JSON.stringify(good.body)).toBe(200);
  });
});

describe('AN-TOAN-807 — ghi BCTC / tờ khai GTGT là action', () => {
  const noKey = (method: 'PUT' | 'DELETE' | 'POST', url: string, payload?: unknown) =>
    ctx.app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${ctx.token}` } });

  it('thiếu Idempotency-Key → 400, không ghi', async () => {
    for (const [m, u, b] of [
      ['PUT', '/api/v1/financial-statements', { from: '2026-01-01', to: '2026-12-31', reports: ['B01-DN'] }],
      ['DELETE', '/api/v1/financial-statements/1', undefined],
      ['DELETE', '/api/v1/vat-returns?periodKind=month&year=2026&period=1', undefined],
      ['POST', '/api/v1/vat-returns/accept', { periodKind: 'month', year: 2026, period: 1 }],
    ] as const) {
      const r = await noKey(m, u, b);
      expect(r.statusCode, `${m} ${u}: ${r.body}`).toBe(400);
    }
  });
});
