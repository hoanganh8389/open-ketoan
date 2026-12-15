/** POST /api/v1/m/nhan-su/quyet-toan — lập bản quyết toán thuế TNCN năm (nháp) cho cả đơn vị và tính ngay từ bảng lương / đợt thưởng đã ghi sổ trong năm. */
// [2026-12-13 06:00 PM khanhtd] PHASE-044 — B9 (S044-11): lập quyết toán (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { lapQuyetToan } from '../thue-tncn.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.quyet-toan.lap', title: 'Lập quyết toán thuế năm', tags: ['Nhân sự'],
  permission: P.tncnLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ year: z.coerce.number().int().min(2000).max(2100), applyPeriod: z.string().trim().max(7), settleDate: z.string().trim().max(10), note: z.string().trim().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/quyet-toan' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.pit-settlement', objectId: (i) => String(i.year) },
  handler: async (ctx, i) => lapQuyetToan(ctx, i),
});
