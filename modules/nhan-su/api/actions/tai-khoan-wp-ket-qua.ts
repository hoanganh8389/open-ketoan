/** POST /api/v1/m/nhan-su/tai-khoan-wp/ket-qua — cầu nối POS báo kết quả yêu cầu tài khoản (wp:<ID> hoặc mã lỗi). Chỉ khoá API; gửi lặp bỏ qua. */
// [2026-12-24 01:45 PM khanhtd] PHASE-044 — B12 (S044-38): cầu nối báo kết quả tài khoản POS (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { coGhe } from '../service.js';
import { baoKetQuaWp } from '../tai-khoan-wp.js';

export default defineAction({
  id: 'nhan-su.tai-khoan-wp.ket-qua', title: 'Cầu nối báo kết quả tài khoản POS', tags: ['Nhân sự'],
  permission: 'documents:write', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({ results: z.array(z.object({
    id: z.string().regex(/^\d{1,18}$/), ok: z.boolean(), wpSub: z.string().regex(/^wp:[0-9]{1,18}$/).nullable().optional(),
    existed: z.boolean().optional(), error: z.string().regex(/^[A-Z0-9_]{1,40}$/).nullable().optional(),
  })).min(1).max(200) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/tai-khoan-wp/ket-qua' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => { await coGhe(ctx, 'documents:write'); return baoKetQuaWp(ctx, i); },
});
