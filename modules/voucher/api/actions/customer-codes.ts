/**
 * GET /api/v1/m/voucher/reports/customer-codes?partnerCodes&phones&to — mã voucher của các khách (phiếu NT-BH-071 KH3): ngày phát, hạn, đã dùng /
 * thu hồi ngày nào, mệnh giá. Module pos gọi (ctx.actions.call) để báo cáo khách hàng có cột Được phát / Còn hạn / Hết hạn chưa dùng mà không
 * đọc bảng của module này. Voucher là của khách (dùng được nhiều cửa hàng) nên không lọc theo chi nhánh.
 */
// [2026-11-29 11:52 PM Võ Hoàng] NGHIEM-THU — NT-BH-071: action đọc mã voucher theo khách cho báo cáo khách hàng (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { normalizePhone } from '../domain/voucher.js';
import { customerCodes } from '../store.js';
import { todayVn } from '../today.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const list = (s: string | undefined) => [...new Set((s ?? '').split(',').map((x) => x.trim()).filter(Boolean))];

export default defineAction({
  id: 'voucher.customer.codes', title: 'Mã voucher theo khách (báo cáo khách hàng)', tags: ['Voucher'],
  permission: 'voucher:read', effect: 'read', idempotency: 'none', errors: ['VALIDATION_ERROR'],
  input: z.object({ partnerCodes: z.string().max(200_000).optional(), phones: z.string().max(200_000).optional(), to: day.optional() }),
  output: z.object({ codes: z.array(z.record(z.string(), z.unknown())) }),
  expose: { http: { method: 'GET', path: '/reports/customer-codes' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const phones = list(i.phones).map((p) => normalizePhone(p)).filter(Boolean);
    return { codes: await customerCodes(tx, { partnerCodes: list(i.partnerCodes), phones: [...new Set(phones)], to: i.to ?? todayVn() }) };
  }),
});
