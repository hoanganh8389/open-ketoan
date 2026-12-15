/** POST /api/v1/m/nhan-su/phieu-phep/:id/huy — huỷ phiếu điều chỉnh phép (lý do bắt buộc). Phiếu đã duyệt cần quyền duyệt phép; không huỷ khi làm số dư âm. */
// [2026-12-12 05:45 PM khanhtd] PHASE-044 — B7: huỷ phiếu điều chỉnh phép (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfEntry, huyPhieuPhep } from '../phep-nam.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.phieu-phep.huy', title: 'Huỷ phiếu điều chỉnh phép', tags: ['Nhân sự'],
  permission: P.pnLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), note: z.string().trim().min(3, 'Ghi lý do huỷ').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/phieu-phep/:id/huy' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.leave-adjust', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEntry(tx, i.id)),
  handler: async (ctx, i) => huyPhieuPhep(ctx, i),
});
