/** POST /api/v1/m/pos/return-approvals/:id/approve — duyệt yêu cầu trả quá hạn (quyền pos:return-approve; người gửi không tự duyệt). */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-030: action yêu cầu trả quá hạn (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { decideApproval } from '../return-approval.js';
import { recordBranchOf } from '../read.js';

export default defineAction({
  id: 'pos.return.approval.approve', title: 'Duyệt yêu cầu trả hàng quá hạn', tags: ['Quản trị bán lẻ'],
  permission: 'pos:return-approve', effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().trim().min(1).max(64), note: z.string().trim().max(500).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/return-approvals/:id/approve' }, mcp: false, ai: 'deny' },
  // [2026-12-23 10:00 AM Võ Hoàng] SEC-08 — bản ghi của chi nhánh ngoài phạm vi phiên → 403 BRANCH_OUT_OF_SCOPE (lõi kiểm trước handler) (đóng góp)
  branchOf: async (ctx, i) => recordBranchOf(ctx, 'returnApproval', i.id),
  evidence: { objectType: 'pos.return-approval', objectId: (input) => input.id },
  handler: async (ctx, { id, note }) => decideApproval(ctx, id, 'approve', note),
});
