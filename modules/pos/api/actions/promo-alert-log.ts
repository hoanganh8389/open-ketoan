/**
 * GET /api/v1/m/pos/reports/promo-control/alerts/log?id= — một cảnh báo khuyến mại của BH18 thẻ Kiểm soát + lịch sử đổi trạng thái (phiếu NT-BH-092 E2):
 * ai, lúc nào, cũ → mới, ghi chú. Không truyền `id` → 100 lần đổi trạng thái gần nhất (`items`). Chỉ đọc (xem không đổi trạng thái). Quyền pos:promo-control; người bị giới hạn cửa hàng chỉ thấy cửa hàng mình;
 * cảnh báo ngân sách chỉ người được xem giá vốn (pos:report).
 */
// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092: action xem lịch sử cảnh báo khuyến mại (đóng góp)
import { Errors, defineAction, z } from '@bizcity/module-sdk';
import { alertLog, recentAlertLog } from '../promo-alerts.js';

export default defineAction({
  id: 'pos.promo-alert.log', title: 'Lịch sử xử lý cảnh báo khuyến mại', tags: ['Chương trình khuyến mại'],
  permission: 'pos:promo-control', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR', 'NOT_FOUND'],
  input: z.object({ id: z.coerce.number().int().positive().optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/reports/promo-control/alerts/log' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => {
    if (i.id === undefined) return (await recentAlertLog(ctx)) as unknown as Record<string, unknown>;
    const r = await alertLog(ctx, i.id);
    if (!r) throw Errors.notFound(`cảnh báo ${i.id}`);
    return r as unknown as Record<string, unknown>;
  },
});
