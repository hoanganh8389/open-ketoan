/**
 * POST /api/v1/m/pos/promo/limits/save — sửa hạn mức số lượng quà / hàng được giảm và ngân sách của một chương trình khuyến mại (phiếu NT-BH-088 D7):
 * áp ngay (kể cả chương trình đang chạy), không duyệt lại; mỗi lần đổi ghi nhật ký (ai, giờ, cũ → mới). Quyền như sửa khuyến mại (settings:write —
 * cùng quyền lập / sửa nháp có hạn mức lượt). Ngân sách là số liệu chi phí: người không có pos:report không thấy / không đổi được ngân sách
 * (ô ngân sách gửi lên bị bỏ, ngân sách đang có giữ nguyên).
 */
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: action sửa hạn mức số lượng / ngân sách chương trình khuyến mại (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { limitsSchema } from '../domain/promo-limits.js';
import { saveLimits } from '../promo-limits.js';

export default defineAction({
  id: 'pos.promo.limits.save', title: 'Sửa hạn mức số lượng / ngân sách chương trình khuyến mại', tags: ['Chương trình khuyến mại'],
  permission: 'settings:write', effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR'],
  input: z.object({
    key: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/, 'Mã khuyến mại: 2–64 ký tự chữ, số, dấu chấm, gạch'),
    limits: limitsSchema,
  }),
  output: z.object({ key: z.string(), limits: z.record(z.string(), z.unknown()), changes: z.array(z.string()) }),
  expose: { http: { method: 'POST', path: '/promo/limits/save' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.promo-limits', objectId: (input) => input.key },
  handler: async (ctx, { key, limits }) => {
    const canCost = ctx.can('pos:report');
    ctx.meta('cost', canCost);
    const { budget, ...qty } = limits;
    const r = await ctx.data.module((tx) => saveLimits(tx, ctx, key, canCost ? limits : qty, { source: 'edit', keepBudget: !canCost }));
    if (canCost) return r;
    const { budget: _b, ...shown } = r.limits;
    return { ...r, limits: shown, changes: r.changes.filter((c) => !c.startsWith('Ngân sách')) };
  },
});
