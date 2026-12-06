/**
 * GET /api/v1/m/pos/admin/dashboard?from&to&branches — BH16 Tổng quan bán lẻ: như tổng quan máy bán nhưng nhiều chi nhánh, thêm byBranch (NT-BH-008).
 * NT-BH-075: `view=channels` = bảng điều hành theo kênh (đơn máy bán + phiếu BH10: thẻ số, theo kênh có lãi gộp tạm tính, theo ngày);
 * `compare` = kỳ so (month cùng kỳ tháng trước — mặc định / prev kỳ liền trước / year cùng kỳ năm trước); `kind` = chỉ kênh online / offline.
 * Kỳ tối đa 92 ngày (đọc tức thời). Phạm vi chi nhánh của người xem được áp.
 */
import { Errors, defineAction, roundMoney, z } from '@bizcity/module-sdk';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: tên nguồn bán theo danh mục Kênh bán hàng (đóng góp)
import { channelNames } from '../channels.js';
import { adminDashboard } from '../admin.js';
// [2026-11-30 03:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-075: bảng điều hành theo kênh, kỳ so sánh, trần 92 ngày, phạm vi chi nhánh người xem (đóng góp)
import { channelDashboardData } from '../channel-dashboard.js';
import { customerFilter } from '../customer-report.js';
import { CHANNEL_KINDS } from '../domain/channels.js';
import { COMPARE_MODES, MAX_DAYS, compareRange, daysOf } from '../domain/channel-dashboard.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const range = { from: day.optional(), to: day.optional(), branches: z.string().max(4000).optional() };

export default defineAction({
  id: 'pos.admin.dashboard', title: 'Tổng quan bán lẻ máy POS (nhiều chi nhánh)', tags: ['Quản trị bán lẻ'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ ...range, view: z.enum(['overview', 'channels']).optional(), compare: z.enum(COMPARE_MODES).optional(), kind: z.enum(CHANNEL_KINDS).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/admin/dashboard' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => {
    const f = customerFilter(ctx, { from: i.from, to: i.to, branchCodes: i.branches });
    if (f.from > f.to) throw Errors.validation('Từ ngày phải trước đến ngày', { field: 'from' });
    const days = daysOf(f.from, f.to);
    if (days > MAX_DAYS) {
      throw Errors.validation(`Tổng quan bán lẻ xem tối đa ${MAX_DAYS} ngày một lần (đang chọn ${days} ngày) — thu hẹp kỳ`, { field: 'to', maxDays: MAX_DAYS });
    }
    const mode = i.compare ?? 'month';
    if (i.view === 'channels') return channelDashboardData(ctx, f, mode, i.kind);
    const prev = compareRange(f.from, f.to, mode);
    return ctx.data.module(async (tx) => {
      const names = await channelNames(tx, ctx.tenant.id);
      // Người xem có phạm vi chi nhánh nhưng không chọn được cửa hàng nào trong phạm vi → mã không có thật (không đơn nào).
      const scoped = f.empty ? ['(ngoai-pham-vi)'] : f.branches;
      const cur = await adminDashboard(tx, { from: f.from, to: f.to, branches: scoped }, names);
      const p = await adminDashboard(tx, { ...prev, branches: scoped }, names);
      const avg = (d: { orderCount: number; total: number }) => (d.orderCount ? roundMoney(d.total / d.orderCount) : null);
      return {
        ...cur, avgOrder: avg(cur),
        compare: { mode, from: prev.from, to: prev.to, orderCount: p.orderCount, total: p.total, returnCount: p.returnCount, returnTotal: p.returnTotal, net: p.net, avgOrder: avg(p) },
      };
    });
  },
});
