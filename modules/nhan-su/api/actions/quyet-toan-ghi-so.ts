/** POST /api/v1/m/nhan-su/quyet-toan/:id/ghi-so — gửi sổ mỗi người thiếu / thừa thuế một phiếu kế toán (thiếu: Nợ 33411 / Có 3335; thừa: Nợ 3335 / Có 33411 theo lý do cài đặt). */
// [2026-12-13 06:00 PM khanhtd] PHASE-044 — B9 (S044-11): ghi sổ quyết toán (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { ghiSoQuyetToan } from '../thue-tncn.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.quyet-toan.ghi-so', title: 'Ghi sổ quyết toán thuế năm', tags: ['Nhân sự'],
  permission: P.tncnDuyet, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/quyet-toan/:id/ghi-so' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.pit-settlement', objectId: (i) => i.id },
  handler: async (ctx, i) => ghiSoQuyetToan(ctx, i),
});
