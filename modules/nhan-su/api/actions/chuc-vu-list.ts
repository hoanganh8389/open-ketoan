/** GET /api/v1/m/nhan-su/chuc-vu — chức vụ (vai trò vị trí công việc của lõi đã đồng bộ), cấp cơ cấu được chọn, cách chọn, số hồ sơ đang gắn. */
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: chức vụ, chức vụ / nơi làm việc / tài khoản của hồ sơ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsChucVu } from '../chuc-vu.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.chuc-vu.list', title: 'Danh sách chức vụ', tags: ['Nhân sự'],
  permission: P.nvXem, effect: 'read', idempotency: 'none',
  errors: ['FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({}),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/chuc-vu' }, mcp: false, ai: 'deny' },
  handler: async (ctx) => dsChucVu(ctx),
});
