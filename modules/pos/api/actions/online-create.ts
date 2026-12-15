/**
 * POST /api/v1/m/pos/online-orders — nhân viên lập tay một đơn online chờ (nguồn `tay`; dùng thử khi bot chưa nối, phiếu NT-BH-109).
 * Không giữ tồn, không ghi sổ. Gọi lại cùng `id` → trả đơn đã có.
 */
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109: lập tay đơn online chờ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { MANUAL_SOURCE, createOnline, onlineCreateSchema } from '../online-orders.js';
import { allowedBranch } from '../sales-report.js';

export default defineAction({
  id: 'pos.online.create', title: 'Lập tay đơn online chờ', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: onlineCreateSchema,
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/online-orders' }, mcp: false, ai: 'deny' },
  branchOf: async (_ctx, i) => i.branch || null,
  evidence: { objectType: 'pos.online-order', objectId: (input) => input.id ?? input.phone },
  handler: async (ctx, input) => ctx.data.module(async (tx) => {
    const branch = await allowedBranch(ctx, tx, input.branch);
    return createOnline(tx, ctx, { ...input, branch }, MANUAL_SOURCE);
  }),
});
