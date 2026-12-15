/** POST /api/v1/m/de-nghi-dieu-chuyen/phieu/:id/tu-choi-nhan — shop NHẬN từ chối đề nghị chuyển về mình (lý do bắt buộc ≥ 5 ký tự). */
// [2026-12-09 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-107: shop nhận từ chối đề nghị điều chuyển trên máy bán (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { P_DUYET_NHAN, reject } from '../service.js';
import { toBranchOfClaim } from '../store.js';

export default defineAction({
  id: 'de-nghi-dieu-chuyen.phieu.reject-nhan', title: 'Shop nhận từ chối đề nghị điều chuyển', tags: ['Đề nghị điều chuyển'],
  permission: P_DUYET_NHAN, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().trim().min(1).max(32), branchCode: z.string().trim().max(32).optional(), reason: z.string().trim().max(500).default('') }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/phieu/:id/tu-choi-nhan' }, mcp: false, ai: 'deny', destructive: true },
  evidence: { objectType: 'de-nghi-dieu-chuyen.phieu', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => toBranchOfClaim(tx, i.id, i.branchCode)),
  handler: async (ctx, { id, reason }) => reject(ctx, id, reason),
});
