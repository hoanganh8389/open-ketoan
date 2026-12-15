/**
 * GET /api/v1/m/pos/reports/dashboard?from&to&branch — tổng quan bán hàng của chi nhánh (mặc định hôm nay): số đơn, doanh thu, trả
 * hàng, thuần; theo hình thức, nguồn bán, giờ; mặt hàng bán chạy (phiếu NT-BH-007). Khuyến mại: chưa có ở module (byPromotion rỗng).
 */
import { defineAction, z } from '@bizcity/module-sdk';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: tên nguồn bán theo danh mục Kênh bán hàng (đóng góp)
import { channelNames } from '../channels.js';
import { todayVn } from '../read.js';
// [2026-12-14 10:30 AM Võ Hoàng] SUA-LOI — phạm vi chi nhánh như BH Báo cáo bán hàng (NT-BH-055): nhân viên chỉ xem shop của mình; trước chỉ kiểm chi nhánh có tồn tại (đóng góp)
import { allowedBranch } from '../sales-report.js';
import { salesDashboard } from '../shifts.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export default defineAction({
  id: 'pos.report.dashboard', title: 'Tổng quan bán hàng máy POS của chi nhánh', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({ from: day.optional(), to: day.optional(), branch: z.string().trim().max(32).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/reports/dashboard' }, mcp: false, ai: 'read' },
  branchOf: async (_ctx, i) => i.branch || null,
  handler: async (ctx, { from, to, branch }) => ctx.data.module(async (tx) => {
    const f = from ?? todayVn();
    return salesDashboard(tx, await allowedBranch(ctx, tx, branch || undefined), f, to ?? f, await channelNames(tx, ctx.tenant.id));
  }),
});
