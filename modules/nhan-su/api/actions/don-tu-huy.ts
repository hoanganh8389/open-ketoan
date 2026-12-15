/** POST /api/v1/m/nhan-su/don-tu/:id/huy — huỷ đơn chờ duyệt / đã duyệt kèm lý do; đơn đã ghi vào bảng công đang mở thì gỡ khỏi ngày công. Kỳ đã chốt công thì chặn. */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): huỷ đơn từ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfRequest, huyDonTu } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.don-tu.huy', title: 'Huỷ đơn từ', tags: ['Nhân sự'],
  permission: P.ccLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), note: z.string().trim().min(1, 'Nhập lý do').max(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/don-tu/:id/huy' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.leave-request', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRequest(tx, i.id)),
  handler: async (ctx, i) => huyDonTu(ctx, i),
});
