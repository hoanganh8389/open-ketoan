/** GET /api/v1/m/nhan-su/nghi-bu/:employeeId — quỹ nghỉ bù của nhân viên: giờ được cộng, đã dùng, đang chờ duyệt, còn xin được. */
// [2026-12-29 04:27 PM khanhtd] PHASE-044 — quỹ nghỉ bù (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { quyNghiBu } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.nghi-bu.quy', title: 'Quỹ nghỉ bù của nhân viên', tags: ['Nhân sự'],
  permission: P.ccXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ employeeId: z.string().regex(/^\d{1,18}$/) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/nghi-bu/:employeeId' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => quyNghiBu(ctx, i.employeeId),
});
