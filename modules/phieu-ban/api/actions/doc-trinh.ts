/** POST /api/v1/m/phieu-ban/docs/:id/trinh — Trình duyệt phiếu bán / trả nhập tay. */
// [2026-12-30 01:30 PM Nguyễn Văn Thủy] VONG-DOI — phiếu bán / trả nhập tay theo vòng đời chung (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { trinhPhieu } from '../vong-doi.js';

export default defineAction({
  id: 'phieu-ban.doc.trinh', title: 'Trình duyệt phiếu bán / trả nhập tay', tags: ['Phiếu bán nhập tay'],
  permission: 'phieu-ban:write', effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
  errors: ['CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().trim().min(1).max(64) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/docs/:id/trinh' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'phieu-ban.doc', objectId: (input) => input.id },
  handler: async (ctx, { id }) => trinhPhieu(ctx, id),
});
