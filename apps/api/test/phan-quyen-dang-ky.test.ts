// [2026-11-17 02:25 PM khanhtd] NT-HT-003 — bộ kiểm đăng ký quyền (docs/standard/DANG-KY-QUYEN.md §6) (đóng góp)
// [2026-12-22 08:35 PM Nguyễn Văn Thủy] KHUNG-ERP — màn không còn ở máy chủ: kiểm bảng gác lệnh dùng chung (route-guards.ts) trỏ route có thật (đóng góp)
/**
 * Khuôn tệp quyền, mã chưa khai, quyền mồ côi: cổng quyền (scripts/cong-quyen.mjs, test/cong-quyen.test.ts).
 * Ở đây giữ phần cần app chạy: mỗi dòng của bảng gác lệnh dùng chung là route có thật (method + đường dẫn mẫu của Fastify).
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { ROUTE_GUARDS } from '../src/modules/access/route-guards.js';

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app?.close(); });

describe('Bảng gác lệnh dùng chung', () => {
  it('mỗi dòng gác là route có thật', () => {
    expect(ROUTE_GUARDS.length).toBeGreaterThan(100);
    expect(ROUTE_GUARDS.filter((g) => !app.hasRoute({ method: g.method, url: g.path })).map((g) => `${g.method} ${g.path}`)).toEqual([]);
  });
});
