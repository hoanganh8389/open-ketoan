/** POST /api/v1/m/nhan-su/don-tu/:id/duyet — duyệt đơn (đơn làm thêm: otMode pay = tính tiền theo giờ, comp = tính nghỉ bù) và ghi vào ngày công của bảng công đang mở. Người lập không tự duyệt (NS_DT_SOD); kỳ đã chốt công thì chặn. */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): duyệt đơn từ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfRequest, duyetDonTu } from '../cham-cong.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.don-tu.duyet', title: 'Duyệt đơn từ', tags: ['Nhân sự'],
  permission: P.ccDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int(), note: z.string().trim().max(500).optional(), otMode: z.enum(['pay', 'comp']).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/don-tu/:id/duyet' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.leave-request', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRequest(tx, i.id)),
  handler: async (ctx, i) => duyetDonTu(ctx, i),
});
