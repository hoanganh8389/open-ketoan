/**
 * POST /api/v1/m/pos/reports/promo-control/alerts — đổi trạng thái cảnh báo khuyến mại của BH18 thẻ Kiểm soát (phiếu NT-BH-092 E2–E4):
 * `ids` (chọn nhiều dòng), `status` = seen (Đã xem — chỉ từ Mới; màn gọi khi người xử lý mở chi tiết) / done (Đã xử lý) / ignored (Bỏ qua);
 * Đã xử lý / Bỏ qua bắt `note`. Không giao người — ghi người xử lý. Mỗi lần đổi ghi lịch sử. Quyền pos:promo-alert-handle; người bị giới hạn
 * cửa hàng chỉ xử lý cảnh báo của cửa hàng mình (cảnh báo cả chuỗi → 403).
 */
// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092: action đổi trạng thái cảnh báo khuyến mại (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { updateAlerts } from '../promo-alerts.js';

export default defineAction({
  id: 'pos.promo-alert.update', title: 'Xử lý cảnh báo khuyến mại', tags: ['Chương trình khuyến mại'],
  permission: 'pos:promo-alert-handle', effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    ids: z.array(z.number().int().positive()).min(1).max(500),
    status: z.enum(['seen', 'done', 'ignored']),
    note: z.string().max(500).optional(),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/reports/promo-control/alerts' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.promo-alert', objectId: (i) => i.ids.join(',').slice(0, 120) },
  handler: async (ctx, i) => {
    const r = await updateAlerts(ctx, i.ids, i.status, i.note);
    ctx.evidence.note('pos.promo-alert', { status: i.status, changed: r.changed, count: i.ids.length });
    return r as unknown as Record<string, unknown>;
  },
});
