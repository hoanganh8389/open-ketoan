/**
 * GET /api/v1/m/pos/online-orders/bom?phone= — số lần khách bom hàng theo SĐT (cảnh báo khi khách đặt lại, phiếu NT-BH-109);
 * không gửi phone → báo cáo khách bom: mỗi SĐT một dòng (số lần, lần gần nhất, lý do gần nhất), nhiều lần trước.
 */
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109: số lần / báo cáo khách bom hàng theo SĐT (đóng góp)
import { defineAction, sql, z } from '@bizcity/module-sdk';

export default defineAction({
  id: 'pos.online.bom', title: 'Khách bom hàng theo SĐT', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ phone: z.string().trim().max(20).optional() }),
  output: z.array(z.object({ phone: z.string(), customerName: z.string(), count: z.number(), lastAt: z.string(), lastReason: z.string(), lastCode: z.string() })),
  expose: { http: { method: 'GET', path: '/online-orders/bom' }, mcp: false, ai: 'read' },
  handler: async (ctx, { phone }) => ctx.data.module(async (tx) => {
    const rows = (await sql<{ phone: string; customer_name: string; n: string; last_at: Date | string; last_reason: string | null; last_code: string }>`
      SELECT DISTINCT ON (phone) phone, customer_name, count(*) OVER (PARTITION BY phone) AS n, cancelled_at AS last_at, cancel_reason AS last_reason, code AS last_code
        FROM mod_pos.online_orders
       WHERE status = 'cancelled' AND cancel_kind = 'bom' AND phone <> '' ${phone ? sql`AND phone = ${phone}` : sql``}
       ORDER BY phone, cancelled_at DESC`.execute(tx)).rows;
    return rows
      .map((r) => ({ phone: r.phone, customerName: r.customer_name, count: Number(r.n), lastAt: new Date(r.last_at).toISOString(), lastReason: r.last_reason ?? '', lastCode: r.last_code }))
      .sort((a, b) => b.count - a.count || b.lastAt.localeCompare(a.lastAt));
  }),
});
