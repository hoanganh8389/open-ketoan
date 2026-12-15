/** GET /api/v1/m/nhan-su/quyet-toan/:id — bản quyết toán kèm dòng từng nhân viên (thuế năm, đã khấu trừ, thiếu / thừa, lý do không quyết toán thay). */
// [2026-12-13 06:00 PM khanhtd] PHASE-044 — B9 (S044-11): xem quyết toán (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { chiTietQuyetToan } from '../thue-tncn.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.quyet-toan.get', title: 'Xem quyết toán thuế năm', tags: ['Nhân sự'],
  permission: P.tncnXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/quyet-toan/:id' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => chiTietQuyetToan(ctx, i.id),
});
