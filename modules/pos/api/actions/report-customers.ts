/**
 * GET /api/v1/m/pos/reports/customers?from&to&branchCodes&channels&groupBy — báo cáo khách hàng (phiếu NT-BH-034 §2 B): khách × kỳ × cửa
 * hàng — số đơn, tiền hàng, giảm giá, thực trả, trả hàng, voucher đã dùng, điểm tích / đổi, quà đã nhận (số lượng, giá trị theo giá bán),
 * cửa hàng đã mua. Gộp đơn máy bán + phiếu bán BH10 (module phieu-ban gửi qua action đọc). Phạm vi chi nhánh của người xem như báo cáo
 * theo kênh. Màn xuất Excel từ bảng (DataGrid).
 */
// [2026-11-19 Võ Hoàng] NGHIEM-THU — NT-BH-034: báo cáo khách hàng (đóng góp)
// [2026-11-29 11:56 PM Võ Hoàng] NGHIEM-THU — NT-BH-071: quà 3 loại, khách mới / cũ, voucher 4 cột, điểm cuối kỳ, hạng, nơi / kênh mua nhiều nhất, gộp cửa hàng,
//   lọc nhóm / loại khách, số ngày chưa mua, voucher sắp hết hạn (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { customerFilter, customerQueryInput, customerQueryOf, filteredPurchases, reportNames } from '../customer-report.js';
import { customerExtraTotals, customerReport, customerTotals, decorateRows, filterRows } from '../domain/customer-report.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export default defineAction({
  id: 'pos.report.customers', title: 'Báo cáo khách hàng', tags: ['Báo cáo bán lẻ'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({
    from: day.optional(), to: day.optional(), branchCodes: z.string().max(4000).optional(), channels: z.string().max(2000).optional(),
    groupBy: z.enum(['range', 'month']).optional(),
    // NT-BH-071: '0' = gộp mọi cửa hàng (một dòng mỗi khách × kỳ).
    byBranch: z.enum(['0', '1']).optional(),
    ...customerQueryInput,
    minDaysSince: z.coerce.number().int().min(0).max(36_500).optional(), voucherExpiringDays: z.coerce.number().int().min(0).max(3650).optional(),
  }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/reports/customers' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => {
    const f = customerFilter(ctx, i);
    const groupBy = i.groupBy ?? 'range';
    const { purchases, info, tiers, meta, asOf } = await filteredPurchases(ctx, f, customerQueryOf(i), groupBy);
    const base = customerReport(purchases, { groupBy, from: f.from, to: f.to, byBranch: i.byBranch !== '0' });
    const rows = filterRows(decorateRows(base, purchases, info, await reportNames(ctx), { groupBy, from: f.from, to: f.to, asOf }), {
      ...(i.minDaysSince !== undefined ? { minDaysSince: i.minDaysSince } : {}), ...(i.voucherExpiringDays !== undefined ? { voucherExpiringDays: i.voucherExpiringDays } : {}),
    }, asOf);
    ctx.meta('totals', { ...customerTotals(rows), ...customerExtraTotals(rows) });
    ctx.meta('phieuBan', meta.phieuBan);
    ctx.meta('voucher', meta.voucher);
    ctx.meta('loyalty', meta.loyalty);
    ctx.meta('firstLast', meta.firstLast);
    ctx.meta('points', meta.points);
    ctx.meta('vouchers', meta.vouchers);
    ctx.meta('tiers', tiers);
    ctx.meta('asOf', asOf);
    ctx.meta('from', f.from);
    ctx.meta('to', f.to);
    return rows;
  },
});
