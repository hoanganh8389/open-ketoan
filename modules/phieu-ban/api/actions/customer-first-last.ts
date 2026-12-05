/**
 * GET /api/v1/m/phieu-ban/reports/customer-first-last?partnerCodes&to — ngày phiếu bán đã duyệt đầu tiên và gần nhất (tới hết `to`) của các
 * khách, trên mọi chi nhánh (phiếu NT-BH-071 KH2: khách mới = lần mua đầu trên toàn hệ thống). Chỉ trả ngày, không trả nơi mua / số tiền.
 * Module pos gọi (ctx.actions.call) cho báo cáo khách hàng mà không đọc bảng của module này.
 */
// [2026-11-29 11:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-071: action đọc lần mua đầu / gần nhất theo khách cho báo cáo khách hàng (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { customerFirstLast } from '../store.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export default defineAction({
  id: 'phieu-ban.customer.first-last', title: 'Lần mua đầu / gần nhất theo khách (phiếu bán)', tags: ['Phiếu bán nhập tay'],
  permission: 'phieu-ban:read', effect: 'read', idempotency: 'none', errors: ['VALIDATION_ERROR'],
  input: z.object({ partnerCodes: z.string().max(200_000).optional(), to: day.optional() }),
  output: z.object({ items: z.array(z.record(z.string(), z.unknown())) }),
  expose: { http: { method: 'GET', path: '/reports/customer-first-last' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const codes = [...new Set((i.partnerCodes ?? '').split(',').map((s) => s.trim()).filter(Boolean))];
    const to = i.to ?? new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    return { items: await customerFirstLast(tx, codes, to) };
  }),
});
