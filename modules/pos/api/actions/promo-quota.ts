/**
 * GET /api/v1/m/pos/promo/quota?branch&keys=A,B&exclude= — lượt còn của chương trình có hạn mức ở cửa hàng (chỉ chương trình có hạn mức).
 * Máy bán hỏi trước khi thanh toán; module phieu-ban gọi (ctx.actions.call) lúc duyệt phiếu bán. `exclude`: bỏ lượt của chính đơn / phiếu.
 * NT-BH-088: `lines` (JSON dòng phiếu có chương trình: { key, sku, unit, qty, isGift, discount }) → `limits` = chương trình vượt hạn mức số
 * lượng (quy ĐVT nhỏ nhất theo bảng giá, đếm chung máy bán + phiếu bán; `exclude` bỏ phần của chính phiếu). Không gửi `lines` → `limits` rỗng.
 */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: action chương trình khuyến mại (đóng góp)
import { Errors, defineAction, z } from '@bizcity/module-sdk';
import { quotaState } from '../promo.js';
import { resolveBranch } from '../read.js';
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: GET /promo/limits — hạn mức số lượng còn lại cho máy bán (cùng tệp với lượt còn) (đóng góp)
import { posLimits } from '../promo-limits.js';
// [2026-12-04 03:41 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: phiếu bán BH10 hỏi hạn mức số lượng lúc duyệt — cùng action đọc lượt (quyền catalog:read như cũ) (đóng góp)
import { limitState } from '../promo-limits.js';
import { limitShorts } from '../domain/promo-limits.js';
import { usesOf } from '../domain/promo.js';
import { unitRatios } from '../promo-cost.js';

/** Dòng phiếu bán gửi kèm để kiểm hạn mức số lượng (NT-BH-088). */
const limitLine = z.object({
  key: z.string().trim().min(1).max(64), sku: z.string().trim().min(1).max(64), unit: z.string().trim().max(40).default(''),
  qty: z.number().min(0), isGift: z.boolean().optional(), discount: z.number().min(0).optional(),
});
const parseLines = (s: string | undefined) => {
  if (!s) return [];
  let raw: unknown;
  try { raw = JSON.parse(s); } catch { throw Errors.validation('Ô lines phải là JSON mảng dòng { key, sku, unit, qty, isGift, discount }', { field: 'lines' }); }
  const r = z.array(limitLine).max(500).safeParse(raw);
  if (!r.success) throw Errors.validation('Ô lines sai khuôn { key, sku, unit, qty, isGift, discount }', { field: 'lines' });
  return r.data;
};

export default defineAction({
  id: 'pos.promo.quota', title: 'Lượt còn của chương trình khuyến mại ở cửa hàng', tags: ['Chương trình khuyến mại'],
  permission: 'catalog:read', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({
    branch: z.string().trim().max(32).optional(), keys: z.string().trim().max(4000).default(''), exclude: z.string().trim().max(64).optional(),
    lines: z.string().max(100_000).optional(),
  }),
  output: z.object({
    branch: z.string(), items: z.array(z.object({ key: z.string(), quota: z.number(), used: z.number(), left: z.number() })),
    limits: z.array(z.object({ policyKey: z.string(), kind: z.enum(['gift', 'discountQty']), remaining: z.number(), need: z.number() })),
  }),
  expose: { http: { method: 'GET', path: '/promo/quota' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const b = await resolveBranch(tx, i.branch || undefined);
    const keys = i.keys.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 100);
    const items = await quotaState(tx, b.code, keys, i.exclude || undefined);
    // NT-BH-088: hạn mức số lượng — SL dòng × tỉ lệ ĐVT (bảng giá) theo chương trình của dòng.
    const lines = parseLines(i.lines);
    if (!lines.length) return { branch: b.code, items, limits: [] };
    const ratioOf = await unitRatios(tx, [...new Set(lines.map((l) => l.sku))]);
    const uses = usesOf(lines.map((l) => ({ policyRef: { key: l.key }, isGift: l.isGift, qty: l.qty, discount: l.discount, ratio: ratioOf(l.sku, l.unit) })));
    const need = new Map(uses.map((u) => [u.key, { gift: u.giftBaseQty, discountQty: u.discountQty }]));
    const shorts = limitShorts(await limitState(tx, b.code, [...need.keys()], i.exclude || undefined), need);
    return { branch: b.code, items, limits: shorts.map(({ policyKey, kind, remaining, need: n }) => ({ policyKey, kind, remaining, need: n })) };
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
