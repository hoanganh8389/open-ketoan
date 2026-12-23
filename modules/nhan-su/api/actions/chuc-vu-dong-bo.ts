/**
 * POST /api/v1/m/nhan-su/chuc-vu/dong-bo — đồng bộ chức vụ từ danh sách vai trò của lõi (màn đọc GET /api/v1/roles bằng phiên người có users:write rồi gửi).
 * Vai loại job → chức vụ (thêm / đổi tên / trạng thái vai); chức vụ có vai không còn → vai ngừng dùng. Cần thêm users:write (kiểm trong handler).
 */
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: chức vụ, chức vụ / nơi làm việc / tài khoản của hồ sơ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dongBoChucVu } from '../chuc-vu.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.chuc-vu.dong-bo', title: 'Đồng bộ chức vụ từ vai trò', tags: ['Nhân sự'],
  permission: P.cdSua, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({
    roles: z.array(z.object({
      key: z.string().regex(/^[a-z][a-z0-9_-]{1,59}$/), label: z.string().trim().min(1).max(200), kind: z.string().max(32), isActive: z.boolean(),
    })).max(500),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/chuc-vu/dong-bo' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.position', objectId: () => 'dong-bo' },
  handler: async (ctx, i) => dongBoChucVu(ctx, i),
});
