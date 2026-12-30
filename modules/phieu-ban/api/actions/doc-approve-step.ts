/** POST /api/v1/m/phieu-ban/docs/:id/approve-step — Duyệt cấp đang chờ của phiếu bán / trả (quyền + vai trò của cấp). */
// [2026-12-30 01:30 PM Nguyễn Văn Thủy] VONG-DOI — phiếu bán / trả nhập tay theo vòng đời chung (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { approvePendingStep } from '../approval.js';

export default defineAction({
  id: 'phieu-ban.doc.approve-step', title: 'Duyệt cấp đang chờ của phiếu bán / trả (quyền + vai trò của cấp)', tags: ['Phiếu bán nhập tay'],
  permission: 'phieu-ban:read', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'natural',
  errors: ['CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().trim().min(1).max(64) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/docs/:id/approve-step' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'phieu-ban.doc', objectId: (input) => input.id },
  handler: async (ctx, { id }) => approvePendingStep(ctx, id),
});
