/**
 * GET /api/v1/m/pos/reports/gift-settlement — quyết toán quà theo khách / từng lần nhận (phiếu NT-BH-069, BH25). Nguồn: dòng quà trên đơn
 * máy bán hoàn tất + phiếu bán BH10 đã duyệt, trừ phiếu trả (dòng âm). `view`:
 *   detail (mặc định) — mỗi dòng một mã quà trên một chứng từ: ngày, cửa hàng, khách, SĐT, số chứng từ, chương trình, mã quà, SL, giá bán lẻ,
 *     giá vốn tháng / tạm tính;
 *   summary — gộp theo `groupBy` = customer | program | sku | shop: số lần nhận, SL nhận / trả lại / thực nhận, trị giá bán lẻ, giá vốn.
 * Lọc chương trình / khách / mã quà (gõ một phần), nguồn quà (promo / loyalty). Giá vốn chỉ ở open-ketoan (quyền pos:report).
 */
// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-069: báo cáo quyết toán quà (đóng góp)
import { Errors, defineAction, roundMoney, z } from '@bizcity/module-sdk';
import { customerFilter } from '../customer-report.js';
import { RETAIL_CUSTOMER, filterGifts, settlementSummary } from '../domain/promo-cost.js';
import { giftSettlementData, nameFrom } from '../promo-cost.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export default defineAction({
  id: 'pos.report.gift-settlement', title: 'Quyết toán quà theo khách / từng lần nhận', tags: ['Báo cáo bán lẻ'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({
    from: day.optional(), to: day.optional(), branchCodes: z.string().max(4000).optional(),
    view: z.enum(['detail', 'summary']).optional(), groupBy: z.enum(['customer', 'program', 'sku', 'shop']).optional(),
    program: z.string().trim().max(100).optional(), customer: z.string().trim().max(100).optional(), sku: z.string().trim().max(64).optional(),
    source: z.enum(['promo', 'loyalty']).optional(),
  }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/reports/gift-settlement' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => {
    const f = customerFilter(ctx, { from: i.from, to: i.to, branchCodes: i.branchCodes });
    if (f.from > f.to) throw Errors.validation('Từ ngày phải trước đến ngày', { field: 'from' });
    const { gifts, names, meta } = await giftSettlementData(ctx, f);
    const nameOf = nameFrom(names);
    const list = filterGifts(gifts, { ...(i.program ? { program: i.program } : {}), ...(i.customer ? { customer: i.customer } : {}), ...(i.sku ? { sku: i.sku } : {}), ...(i.source ? { source: i.source } : {}) }, nameOf);
    const totals = {
      lines: list.length, times: new Set(list.filter((g) => g.kind === 'sale').map((g) => `${g.source}:${g.refId}`)).size,
      customers: new Set(list.map((g) => g.customerCode)).size,
      qtyNet: Math.round(list.reduce((s, g) => s + g.baseQty, 0) * 10_000) / 10_000,
      retailValue: list.reduce((s, g) => roundMoney(s + (g.retailValue ?? 0)), 0), cost: list.reduce((s, g) => roundMoney(s + g.cost), 0),
      provisional: list.filter((g) => g.unitCost !== null && g.provisional).length, uncosted: list.filter((g) => g.unitCost === null).length,
    };
    ctx.meta('from', f.from);
    ctx.meta('to', f.to);
    ctx.meta('phieuBan', meta.phieuBan);
    ctx.meta('totals', totals);
    if (i.view === 'summary') return settlementSummary(list, i.groupBy ?? 'customer', nameOf);
    return list.map((g) => ({
      ...g, customerName: g.customerCode ? g.customerName : RETAIL_CUSTOMER, programName: nameOf(g.programKey),
    }));
  },
});
