/**
 * GET /api/v1/m/pos/promo/quota?branch&keys=A,B&exclude= — lượt còn của chương trình có hạn mức ở cửa hàng (chỉ chương trình có hạn mức).
 * Máy bán hỏi trước khi thanh toán; module phieu-ban gọi (ctx.actions.call) lúc duyệt phiếu bán. `exclude`: bỏ lượt của chính đơn / phiếu.
 */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: action chương trình khuyến mại (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { quotaState } from '../promo.js';
import { resolveBranch } from '../read.js';
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: GET /promo/limits — hạn mức số lượng còn lại cho máy bán (cùng tệp với lượt còn) (đóng góp)
import { posLimits } from '../promo-limits.js';

export default defineAction({
  id: 'pos.promo.quota', title: 'Lượt còn của chương trình khuyến mại ở cửa hàng', tags: ['Chương trình khuyến mại'],
  permission: 'catalog:read', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ branch: z.string().trim().max(32).optional(), keys: z.string().trim().max(4000).default(''), exclude: z.string().trim().max(64).optional() }),
  output: z.object({ branch: z.string(), items: z.array(z.object({ key: z.string(), quota: z.number(), used: z.number(), left: z.number() })) }),
  expose: { http: { method: 'GET', path: '/promo/quota' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const b = await resolveBranch(tx, i.branch || undefined);
    const keys = i.keys.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 100);
    return { branch: b.code, items: await quotaState(tx, b.code, keys, i.exclude || undefined) };
  }),
});

/**
 * GET /api/v1/m/pos/promo/limits?branch=CODE — máy bán hỏi hạn mức số lượng còn lại (NT-BH-088): chỉ chương trình có hạn mức số lượng;
 * `remaining` = min(tổng còn, cửa hàng còn), không âm; null = không giới hạn. Máy bán tặng / giảm tới phần còn lại (D6). Không có ngân sách
 * (giá vốn) — máy bán không nhận số ngân sách.
 */
export const promoLimits = defineAction({
  id: 'pos.promo.limits', title: 'Hạn mức số lượng còn lại của chương trình khuyến mại ở cửa hàng', tags: ['Chương trình khuyến mại'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ branch: z.string().trim().max(32).optional() }),
  output: z.object({
    items: z.array(z.object({
      policyKey: z.string(), gift: z.object({ remaining: z.number().nullable() }), discountQty: z.object({ remaining: z.number().nullable() }),
    })),
  }),
  expose: { http: { method: 'GET', path: '/promo/limits' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const b = await resolveBranch(tx, i.branch || undefined);
    return { items: await posLimits(tx, b.code) };
  }),
});
