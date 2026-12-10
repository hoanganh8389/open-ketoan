/**
 * GET /api/v1/m/pos/online/bot/catalog?branch=&channel=&skus= — bot bán hàng online (khoá API phạm vi `pos:online`, phiếu NT-BH-109) đọc
 * hàng của cửa hàng: mã, tên, ĐVT + giá bảng giá cửa hàng, tồn bán được (kho bán, ĐVT nhỏ nhất); kèm chương trình khuyến mại đang hiệu lực
 * hôm nay cho cửa hàng (+ kênh nếu gửi) như máy bán tải (core.policy.list). `skus` trống → cả danh mục bán.
 * Định dạng sẽ chỉnh theo bên làm bot (chốt 09/12 đợt 2 mục 3).
 */
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109: bot đọc tồn / giá / CTKM (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { catalogSnapshot, stockOf } from '../catalog.js';
import { resolveBranch, todayVn } from '../read.js';

export default defineAction({
  id: 'pos.online.bot.catalog', title: 'Bot online: hàng, giá, tồn, khuyến mại của cửa hàng', tags: ['Bot bán online'],
  permission: 'pos:online', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ branch: z.string().trim().min(1).max(32), channel: z.string().trim().max(32).optional(), skus: z.string().max(4000).default('') }),
  output: z.object({
    branch: z.string(), date: z.string(),
    items: z.array(z.object({ sku: z.string(), name: z.string(), unitName: z.string(), price: z.number(), available: z.number(),
      units: z.array(z.object({ unitName: z.string(), ratio: z.number(), price: z.number().nullable() })) })),
    promotions: z.array(z.record(z.string(), z.unknown())),
  }),
  expose: { http: { method: 'GET', path: '/online/bot/catalog' }, mcp: false, ai: 'deny' },
  branchOf: async (_ctx, i) => i.branch,
  handler: async (ctx, { branch, channel, skus }) => {
    const date = todayVn();
    let promotions: Record<string, unknown>[] = [];
    try {
      promotions = (await ctx.actions.call<{ items: Record<string, unknown>[] }>('core.policy.list', { domain: 'sale', at: date, branch, ...(channel ? { channel } : {}) })).items ?? [];
    } catch { promotions = []; } // nuot-loi: Core chính sách không trả lời → bot vẫn có hàng / giá / tồn; khuyến mại tính lại ở máy bán lúc Ra đơn
    return ctx.data.module(async (tx) => {
      const code = (await resolveBranch(tx, branch)).code;
      const want = new Set(skus.split(',').map((s) => s.trim()).filter(Boolean));
      const all = (await catalogSnapshot(tx, code)).items.filter((p) => !want.size || want.has(p.sku));
      const stock = new Map((await stockOf(tx, code, all.map((p) => p.sku))).map((s) => [s.sku, s.available]));
      const items = all.map((p) => ({
        sku: p.sku, name: p.name, unitName: p.unitName, price: p.price, available: stock.get(p.sku) ?? 0,
        units: p.units.map((u) => ({ unitName: u.unit, ratio: u.ratio, price: u.price })),
      }));
      return { branch: code, date, items, promotions };
    });
  },
});
