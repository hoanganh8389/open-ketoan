/**
 * GET /api/v1/m/pos/reports/customer-items?from&to&branchCodes&channels&skus&itemGroups&itemQ&(lọc khách) — thẻ "Khách × mặt hàng" của BH23
 * (phiếu NT-BH-071 KH6): mỗi dòng = khách × mặt hàng × ĐVT trong kỳ — SL, tiền hàng, giảm, thành tiền, đơn giá bình quân / thấp nhất / cao
 * nhất (thành tiền ÷ SL, gồm thuế, sau giảm), số lần mua, mua gần nhất, cửa hàng. Chỉ dòng hàng có tiền (không quà), chưa trừ hàng trả.
 * Gộp đơn máy bán + phiếu bán BH10. Kỳ tối đa 92 ngày (như các báo cáo POS). Phạm vi chi nhánh của người xem như BH23.
 */
// [2026-11-29 11:56 PM Võ Hoàng] NGHIEM-THU — NT-BH-071: báo cáo khách × mặt hàng (đóng góp)
import { Errors, defineAction, sql, z } from '@bizcity/module-sdk';
import { customerFilter, customerQueryInput, customerQueryOf, filteredPurchases } from '../customer-report.js';
import { customerItems } from '../domain/customer-report.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const MAX_DAYS = 92;
const csv = (s: string | undefined) => [...new Set((s ?? '').split(',').map((x) => x.trim()).filter(Boolean))];
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export default defineAction({
  id: 'pos.report.customer-items', title: 'Báo cáo khách hàng — khách × mặt hàng', tags: ['Báo cáo bán lẻ'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({
    from: day.optional(), to: day.optional(), branchCodes: z.string().max(4000).optional(), channels: z.string().max(2000).optional(),
    skus: z.string().max(4000).optional(), itemGroups: z.string().max(2000).optional(), itemQ: z.string().trim().max(100).optional(),
    ...customerQueryInput,
  }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/reports/customer-items' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => {
    const f = customerFilter(ctx, i);
    if (f.from > f.to) throw Errors.validation('Từ ngày phải trước đến ngày', { field: 'from' });
    const days = Math.round((Date.parse(`${f.to}T00:00:00Z`) - Date.parse(`${f.from}T00:00:00Z`)) / 86_400_000) + 1;
    if (days > MAX_DAYS) throw Errors.validation(`Khách × mặt hàng xem tối đa ${MAX_DAYS} ngày một lần (đang chọn ${days} ngày) — thu hẹp kỳ`, { field: 'to', maxDays: MAX_DAYS });
    const { purchases } = await filteredPurchases(ctx, f, customerQueryOf(i), 'range');
    const skus = new Set(csv(i.skus).map((s) => s.toUpperCase()));
    const groups = csv(i.itemGroups).map((g) => g.toUpperCase());
    // Nhóm hàng (danh mục mặt hàng, chỉ đọc): mã hàng thuộc các nhóm đã chọn.
    const inGroup = groups.length ? await ctx.data.module(async (tx) => new Set((await sql<{ sku: string }>`
      SELECT sku FROM bizcity_read.products WHERE upper(coalesce(group_code, '')) IN (${sql.join(groups)})`.execute(tx)).rows.map((r) => r.sku.toUpperCase()))) : null;
    const words = fold(i.itemQ ?? '').split(/\s+/).filter(Boolean);
    const keep = (l: { sku: string; name: string }) => (!skus.size || skus.has(l.sku.toUpperCase())) && (!inGroup || inGroup.has(l.sku.toUpperCase()))
      && words.every((w) => fold(`${l.sku} ${l.name}`).includes(w));
    const rows = customerItems(purchases.map((p) => ({ ...p, lines: p.lines.filter(keep) })));
    ctx.meta('from', f.from);
    ctx.meta('to', f.to);
    ctx.meta('maxDays', MAX_DAYS);
    return rows;
  },
});
