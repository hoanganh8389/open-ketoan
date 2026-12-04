/**
 * GET /api/v1/m/pos/reports/promo-control?from&to&branchCodes — BH18 thẻ Kiểm soát (phiếu NT-BH-085): tổng quan chương trình khuyến mại,
 * hạn mức lượt sắp hết (≥ 80 %) / đã hết, chương trình sắp hết hạn (cài đặt bizcity.pos.promo_expiry_days, mặc định 3 ngày), đơn máy bán
 * lệch phạm vi chương trình, chiết khấu nhập tay, tặng ít hơn mức chương trình. Chỉ đọc, không giá vốn. Quyền pos:promo-control;
 * người bị giới hạn cửa hàng (NT-BH-055) chỉ thấy cửa hàng mình. Kỳ mặc định tháng này, tối đa 92 ngày. `orderId` → chi tiết một đơn.
 * NT-BH-092: mỗi dòng cảnh báo kèm `alert` (trạng thái Mới / Đã xem / Đã xử lý / Bỏ qua, người / giờ xử lý, ghi chú); mở thẻ = nạp bù cảnh báo
 * theo đơn của kỳ + tính lại cảnh báo theo chương trình (tự đóng khi hết điều kiện); `summary.alertsOpen` = số cảnh báo chưa xử lý.
 */
// [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085: action thẻ Kiểm soát BH18 (đóng góp)
import { Errors, defineAction, z } from '@bizcity/module-sdk';
import { customerFilter } from '../customer-report.js';
import { promoControl, promoControlOrder } from '../promo-control.js';
// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092: gắn trạng thái xử lý cảnh báo vào từng dòng, đồng bộ cảnh báo khi mở thẻ (đóng góp)
import { withAlerts } from '../promo-alerts.js';
import { todayVn } from '../read.js';
import { checkRange } from '../sales-report.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export default defineAction({
  id: 'pos.report.promo-control', title: 'Kiểm soát chương trình khuyến mại', tags: ['Chương trình khuyến mại'],
  permission: 'pos:promo-control', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR', 'NOT_FOUND'],
  input: z.object({ from: day.optional(), to: day.optional(), branchCodes: z.string().max(4000).optional(), orderId: z.string().trim().min(1).max(64).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/reports/promo-control' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => {
    // K9: bấm dòng → một đơn (dòng hàng, chương trình, tiền giảm, chiết khấu tay, quà được hưởng); đơn ngoài cửa hàng được xem → không thấy.
    if (i.orderId) {
      const o = await promoControlOrder(ctx, i.orderId, ctx.branchScope);
      if (!o) throw Errors.notFound(`đơn ${i.orderId}`);
      return o as unknown as Record<string, unknown>;
    }
    const to = i.to ?? todayVn();
    const from = i.from ?? `${to.slice(0, 8)}01`;
    checkRange(from, to);
    const f = customerFilter(ctx, { from, to, branchCodes: i.branchCodes });
    ctx.meta('from', f.from);
    ctx.meta('to', f.to);
    return (await withAlerts(ctx, await promoControl(ctx, f), f)) as unknown as Record<string, unknown>;
  },
});
