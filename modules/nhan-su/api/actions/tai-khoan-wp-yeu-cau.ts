/** GET /api/v1/m/nhan-su/tai-khoan-wp/yeu-cau — cầu nối POS kéo yêu cầu tài khoản đang chờ (kèm bản băm mật khẩu tạm). Chỉ khoá API. */
// [2026-12-24 01:45 PM khanhtd] PHASE-044 — B12 (S044-38): cầu nối kéo yêu cầu tài khoản POS (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { keoYeuCauWp } from '../tai-khoan-wp.js';

export default defineAction({
  id: 'nhan-su.tai-khoan-wp.yeu-cau', title: 'Cầu nối kéo yêu cầu tài khoản POS', tags: ['Nhân sự'],
  permission: 'documents:write', effect: 'read', idempotency: 'none',
  errors: ['FORBIDDEN'],
  input: z.object({ limit: z.coerce.number().int().min(1).max(200).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/tai-khoan-wp/yeu-cau' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => keoYeuCauWp(ctx, i),
});
