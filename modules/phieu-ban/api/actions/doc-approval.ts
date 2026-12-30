/** GET /api/v1/m/phieu-ban/docs/:id/approval — Quy trình duyệt của một phiếu bán / trả. */
// [2026-12-30 01:30 PM Nguyễn Văn Thủy] VONG-DOI — phiếu bán / trả nhập tay theo vòng đời chung (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { approvalView } from '../approval.js';

export default defineAction({
  id: 'phieu-ban.doc.approval', title: 'Quy trình trình duyệt của một phiếu bán / trả', tags: ['Phiếu bán nhập tay'],
  permission: 'phieu-ban:read', effect: 'read', idempotency: 'none',
  errors: ['CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().trim().min(1).max(64) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/docs/:id/approval' }, mcp: false, ai: 'deny' },
  handler: async (ctx, { id }) => approvalView(ctx, id),
});
