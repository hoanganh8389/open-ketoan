/** POST /api/v1/m/nhan-su/trich-truoc — lập phiếu trích trước một kỳ × chi nhánh × loại và gửi sổ ngay (Nợ chi phí / Có 335 theo lý do). */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B8 (S044-10): lập phiếu trích trước (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { lapTrichTruoc } from '../thuong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.trich-truoc.lap', title: 'Lập phiếu trích trước', tags: ['Nhân sự'],
  permission: P.thLap, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ period: z.string().trim(), branchCode: z.string().trim().min(1).max(32), bonusKind: z.enum(['13th', 'tet']), amount: z.coerce.number().finite().min(0).max(1e13), basis: z.string().trim().max(500).optional(), reasonCode: z.string().trim().max(64).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/trich-truoc' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.bonus-accrual', objectId: (i) => `${i.branchCode}:${i.period}:${i.bonusKind}` },
  branchOf: async (ctx, i) => i.branchCode,
  handler: async (ctx, i) => lapTrichTruoc(ctx, i),
});
