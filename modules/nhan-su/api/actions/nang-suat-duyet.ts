/** POST /api/v1/m/nhan-su/nang-suat/:id/duyet — duyệt quỹ năng suất (người khác người lập / sửa): số chia vào bảng lương tháng khi tính lại. */
// [2026-12-14 05:40 PM khanhtd] PHASE-044 — B11 (S044-13): duyệt quỹ năng suất (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { duyetNangSuat } from '../nang-suat.js';
import { P } from '../service.js';
import { branchOfFund } from '../store-ns.js';

export default defineAction({
  id: 'nhan-su.nang-suat.duyet', title: 'Duyệt quỹ năng suất', tags: ['Nhân sự'],
  permission: P.nsDuyet, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), version: z.coerce.number().int() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nang-suat/:id/duyet' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.productivity-fund', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfFund(tx, i.id)),
  handler: async (ctx, i) => duyetNangSuat(ctx, i),
});
