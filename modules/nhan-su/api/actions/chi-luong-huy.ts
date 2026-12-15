/** POST /api/v1/m/nhan-su/chi-luong/:id/huy — huỷ phiếu (đảo chứng từ trong sổ), giữ bản ghi. */
// [2026-12-11 11:00 AM khanhtd] PHASE-044 — B5 (S044-7): huỷ phiếu chi (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { huyPhieuChi } from '../chi-luong.js';
import { branchOfPayment } from '../store-chi.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.chi-luong.huy', title: 'Huỷ phiếu chi lương / nộp', tags: ['Nhân sự'],
  permission: P.chiHuy, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), reason: z.string().trim().min(1, 'Nhập lý do').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/chi-luong/:id/huy' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payment', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfPayment(tx, i.id)),
  handler: async (ctx, i) => huyPhieuChi(ctx, i),
});
