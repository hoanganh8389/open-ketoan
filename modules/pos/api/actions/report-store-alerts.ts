/**
 * GET /api/v1/m/pos/reports/store-alerts — cảnh báo cửa hàng bất thường (phiếu NT-BH-076, BH26). `view`:
 *   summary (mặc định): mỗi cửa hàng một dòng, mỗi loại một ô đỏ / vàng / xanh + điểm rủi ro (đỏ × 2 + vàng), xếp shop đáng lo lên đầu;
 *   detail: chi tiết một ô — cần `branch` + `kind` (revenue · negative · high · slow · cost · returns · cash · qr · shift).
 * Kỳ mặc định 30 ngày gần nhất (CB7), tối đa 92 ngày. Ngưỡng ở BH17 (khoá bizcity.pos.alert_thresholds, chung + riêng từng cửa hàng).
 * Chỉ ở open-ketoan (quyền pos:report); máy bán không có (CB5). Lô cận date màn tự tính từ Tồn theo lô của Mua hàng.
 */
// [2026-11-30 03:33 PM Võ Hoàng] NGHIEM-THU — NT-BH-076: action cảnh báo cửa hàng (đóng góp)
import { Errors, defineAction, z } from '@bizcity/module-sdk';
import { customerFilter } from '../customer-report.js';
import { addDays } from '../domain/store-alerts.js';
import { todayVn } from '../read.js';
import { checkRange } from '../sales-report.js';
import { storeAlertDetail, storeAlerts, type AlertDetailKind } from '../store-alerts.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const KINDS = ['revenue', 'negative', 'high', 'slow', 'cost', 'returns', 'cash', 'qr', 'shift'] as const;

export default defineAction({
  id: 'pos.report.store-alerts', title: 'Cảnh báo cửa hàng bất thường', tags: ['Báo cáo bán lẻ'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({
    from: day.optional(), to: day.optional(), branchCodes: z.string().max(4000).optional(),
    view: z.enum(['summary', 'detail']).optional(), branch: z.string().trim().max(32).optional(), kind: z.enum(KINDS).optional(),
  }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/reports/store-alerts' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => {
    const to = i.to ?? todayVn();
    const from = i.from ?? addDays(to, -29);
    checkRange(from, to);
    const f = customerFilter(ctx, { from, to, branchCodes: i.branchCodes });
    ctx.meta('from', f.from);
    ctx.meta('to', f.to);
    if ((i.view ?? 'summary') === 'detail') {
      if (!i.branch) throw Errors.validation('Chọn một cửa hàng để xem chi tiết', { field: 'branch' });
      if (!i.kind) throw Errors.validation('Chọn loại cảnh báo để xem chi tiết', { field: 'kind' });
      if (ctx.branchScope && !ctx.branchScope.includes(i.branch)) throw Errors.forbidden(`Bạn chỉ xem được cửa hàng ${ctx.branchScope.join(', ')}`);
      const d = await storeAlertDetail(ctx, f, i.branch, i.kind as AlertDetailKind);
      for (const [k, v] of Object.entries(d.meta)) ctx.meta(k, v);
      return d.rows;
    }
    const r = await storeAlerts(ctx, f);
    for (const [k, v] of Object.entries(r.meta)) ctx.meta(k, v);
    return r.rows as unknown as Record<string, unknown>[];
  },
});
