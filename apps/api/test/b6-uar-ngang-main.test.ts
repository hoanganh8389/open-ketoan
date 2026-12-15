// [2026-12-11 12:06 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-1: đường UAR ngang main.ts trước khi đổi runtime mặc định — migration lúc khởi động, giới hạn thân 20 MiB
/**
 * B6-1 (B3-UAR-ENTRY §12). Ba chỗ main.ts / app.ts làm mà đường UAR còn thiếu:
 *   1. thân yêu cầu > 1 MiB (tệp nhập, ảnh chứng từ): đường cũ nhận tới 20 MiB; lõi tạo Fastify mặc định 1 MiB ⇒ UAR trả 413;
 *   2. thiếu migration mà không bật AUTO_MIGRATE ⇒ DỪNG, báo rõ (đường UAR trước đây vẫn khởi động, chỉ readiness đỏ);
 *   3. AUTO_MIGRATE=1 trên CSDL đã đủ ⇒ không áp gì, chạy lại được.
 * Ca 1 chạy trên đường của lượt test (cũ / UAR) qua setupTenant() › appForTest(); ca 2, 3 gọi thẳng hàm của main-uar.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { KETOAN_BODY_LIMIT, prepareKetoanSchema } from '../src/main-uar.js';
import { saleDoc, setupTenant, testRuntime, type TestCtx } from './helpers.js';

let ctx: TestCtx;
beforeAll(async () => { ctx = await setupTenant(); });
afterAll(async () => { await ctx?.app.close(); });

describe(`B6-1 — đường UAR ngang main.ts (đường ${testRuntime()})`, () => {
  it('thân yêu cầu 2 MiB tới route của app không bị 413 (giới hạn 20 MiB như đường cũ)', async () => {
    expect(KETOAN_BODY_LIMIT).toBe(20 * 1024 * 1024);
    const doc = saleDoc({ docKey: `b61:${randomUUID()}`, docNo: 'B61-1', invoice: undefined, note: 'x'.repeat(2 * 1024 * 1024) });
    const r = await ctx.app.inject({ method: 'POST', url: '/api/v1/documents', payload: doc as never, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `b61-${randomUUID()}` } });
    expect(r.statusCode, r.body.slice(0, 300)).not.toBe(413);
    expect(r.body).not.toContain('FST_ERR_CTP_BODY_TOO_LARGE');
  });

  it('thân vượt 20 MiB vẫn bị từ chối 413', async () => {
    const r = await ctx.app.inject({ method: 'POST', url: '/api/v1/documents', payload: JSON.stringify({ note: 'x'.repeat(KETOAN_BODY_LIMIT + 1024) }), headers: { 'content-type': 'application/json', authorization: `Bearer ${ctx.token}`, 'idempotency-key': `b61-${randomUUID()}` } });
    expect(r.statusCode, r.body.slice(0, 300)).toBe(413);
  });

  it('CSDL đã đủ migration: không bật AUTO_MIGRATE ⇒ qua; bật ⇒ không áp gì (chạy lại được)', async () => {
    expect(await prepareKetoanSchema({ autoMigrate: false })).toEqual({ applied: 0 });
    expect(await prepareKetoanSchema({ autoMigrate: true })).toEqual({ applied: 0 });
  });

  it('thiếu migration mà không bật AUTO_MIGRATE ⇒ dừng, nêu tên tệp và cách xử lý', async () => {
    // [2026-12-11 08:27 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13: trước đây xoá tạm dòng schema_migrations "mới nhất" — B4a beta.19 chọn nhầm migration module (xếp chữ sau số) và
    //   đụng CSDL dùng chung với tệp test chạy song song ⇒ nay thay danh sách chưa áp qua tham số `pending`, không sửa CSDL.
    const thieu = async () => ['0998_thu_a.sql', '0999_thu_b.sql'];
    const loi = await prepareKetoanSchema({ autoMigrate: false, pending: thieu }).then(() => null, (e: Error) => e.message);
    expect(loi).toContain('chưa nâng cấp (2 migration chưa áp, mới nhất 0999_thu_b.sql)');
    expect(loi).toContain('db-migrate');
    expect(await prepareKetoanSchema({ autoMigrate: false, pending: async () => [] })).toEqual({ applied: 0 });
    expect(await prepareKetoanSchema({ autoMigrate: false })).toEqual({ applied: 0 }); // CSDL thật: đủ migration
  });
});
