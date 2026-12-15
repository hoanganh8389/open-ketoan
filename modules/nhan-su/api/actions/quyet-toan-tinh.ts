/** POST /api/v1/m/nhan-su/quyet-toan/:id/tinh — tính lại bản nháp (đọc lại bảng đã ghi sổ, uỷ quyền, tham số tại 31/12); đổi kỳ bù trừ / ngày / ghi chú nếu gửi. */
// [2026-12-13 06:00 PM khanhtd] PHASE-044 — B9 (S044-11): tính lại quyết toán (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { tinhQuyetToan } from '../thue-tncn.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.quyet-toan.tinh', title: 'Tính lại quyết toán thuế năm', tags: ['Nhân sự'],
  permission: P.tncnLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), applyPeriod: z.string().trim().max(7).optional(), settleDate: z.string().trim().max(10).optional(), note: z.string().trim().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/quyet-toan/:id/tinh' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.pit-settlement', objectId: (i) => i.id },
  handler: async (ctx, i) => tinhQuyetToan(ctx, i),
});
