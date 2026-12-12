/** POST /api/v1/m/phieu-ban/docs/:id/split-z — tách dòng tích Z (không xuất hoá đơn) sang bill Z số + "Z", cùng khách. */
// [2026-12-12 Nguyễn Văn Thủy] TACHZ — tách bill Z phiếu bán nhập tay (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { splitZ } from '../service.js';

export default defineAction({
  id: 'phieu-ban.doc.split-z', title: 'Tách bill Z phiếu bán (dòng không xuất hoá đơn)', tags: ['Phiếu bán nhập tay'],
  permission: 'phieu-ban:write', effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND'],
  input: z.object({ id: z.string().trim().min(1).max(64) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/docs/:id/split-z' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'phieu-ban.doc', objectId: (input) => input.id },
  handler: async (ctx, { id }) => splitZ(ctx, id),
});
