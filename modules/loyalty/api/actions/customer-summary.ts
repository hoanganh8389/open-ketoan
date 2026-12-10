/**
 * GET /api/v1/m/loyalty/reports/customer-summary?partnerCodes&to — mỗi khách: số dư điểm cuối ngày `to`, hạng cuối kỳ và hạng hiện tại (theo
 * tổng đã tích, bảng hạng của chính sách mới nhất — như thẻ Thành viên), voucher đổi điểm đã phát (phiếu NT-BH-071 A3, A4, NK3). Module pos
 * gọi (ctx.actions.call) cho báo cáo khách hàng mà không đọc bảng của module này. Điểm là của khách (dùng ở mọi cửa hàng) — không lọc chi nhánh.
 */
// [2026-11-29 11:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-071: action đọc điểm cuối kỳ / hạng / voucher đổi điểm theo khách cho báo cáo khách hàng (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { determineTier, normalizeTiers } from '../domain/engine.js';
import { latestAnyProgram, pointsAsOf, vouchersOfMany } from '../store.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
/** Đầu ngày hôm sau theo giờ Việt Nam (mốc "hết ngày `d`"). */
const vnEnd = (d: string) => new Date(Date.parse(`${d}T00:00:00+07:00`) + 86_400_000).toISOString();

export default defineAction({
  id: 'loyalty.customer.summary', title: 'Điểm cuối kỳ, hạng, voucher đổi điểm theo khách', tags: ['Điểm thành viên'],
  permission: 'loyalty:read', effect: 'read', idempotency: 'none', errors: ['VALIDATION_ERROR'],
  input: z.object({ partnerCodes: z.string().max(200_000).optional(), to: day.optional() }),
  output: z.object({ items: z.array(z.record(z.string(), z.unknown())), vouchers: z.array(z.record(z.string(), z.unknown())), tiers: z.array(z.record(z.string(), z.unknown())) }),
  expose: { http: { method: 'GET', path: '/reports/customer-summary' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const codes = [...new Set((i.partnerCodes ?? '').split(',').map((s) => s.trim()).filter(Boolean))];
    const to = i.to ?? new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const end = vnEnd(to);
    const tiers = normalizeTiers((await latestAnyProgram(tx))?.program.tiers ?? []);
    const name = (key: string) => tiers.find((t) => t.key === key)?.name ?? key;
    const items = (await pointsAsOf(tx, codes, end)).map((p) => ({
      partnerCode: p.partnerCode, balanceEnd: Math.round(p.balanceEnd * 100) / 100,
      tierEnd: name(determineTier(tiers, p.earnedEnd)), tierNow: name(determineTier(tiers, p.earnedNow)),
    }));
    return { items, vouchers: await vouchersOfMany(tx, codes, end), tiers: tiers.map((t) => ({ key: t.key, name: t.name })) };
  }),
});
