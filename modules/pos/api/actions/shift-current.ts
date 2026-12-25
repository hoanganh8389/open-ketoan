/**
 * GET /api/v1/m/pos/shifts/current?branch= — ca đang mở của chi nhánh + số liệu tới lúc này (màn Chốt ca, phiếu NT-BH-007).
 * Không có ca mở → data null (không 404: đường GET không tham số phải trả 200 — hợp đồng module C-4).
 */
import { defineAction, z } from '@bizcity/module-sdk';
import { resolveBranch } from '../read.js';
import { crossWarnings, currentShift, openShiftOf } from '../shifts.js';

export default defineAction({
  id: 'pos.shift.current', title: 'Ca bán đang mở của chi nhánh', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ branch: z.string().trim().max(32).optional() }),
  output: z.record(z.string(), z.unknown()).nullable(),
  expose: { http: { method: 'GET', path: '/shifts/current' }, mcp: false, ai: 'read' },
  // [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 6c-A: kèm cảnh báo phiếu tồn đọng của phân hệ khác (đọc ngoài giao dịch module, chỉ khi có ca mở) (đóng góp)
  handler: async (ctx, { branch }) => {
    const code = await ctx.data.module(async (tx) => {
      const b = (await resolveBranch(tx, branch || undefined)).code;
      return (await openShiftOf(tx, b)) ? b : null;
    });
    if (!code) return null;
    const extra = await crossWarnings(ctx, code);
    return ctx.data.module(async (tx) => currentShift(tx, code, extra));
  },
});
