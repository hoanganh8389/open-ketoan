/** POST /api/v1/m/nhan-su/quyet-toan/:id/bo-ghi-so — đảo các phiếu quyết toán, bản về nháp (chặn khi bảng lương kỳ bù trừ đã chi lương / nộp thuế). */
// [2026-12-13 06:00 PM khanhtd] PHASE-044 — B9 (S044-11): bỏ ghi sổ quyết toán (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { boGhiSoQuyetToan } from '../thue-tncn.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.quyet-toan.bo-ghi-so', title: 'Bỏ ghi sổ quyết toán thuế năm', tags: ['Nhân sự'],
  permission: P.tncnDuyet, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), reason: z.string().trim().min(1, 'Nhập lý do').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/quyet-toan/:id/bo-ghi-so' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.pit-settlement', objectId: (i) => i.id },
  handler: async (ctx, i) => boGhiSoQuyetToan(ctx, i),
});
