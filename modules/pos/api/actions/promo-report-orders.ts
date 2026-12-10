/**
 * GET /api/v1/m/pos/promo/report/orders?key&branchCodes&from&to — đơn máy bán / phiếu bán đã áp một chương trình ở cửa hàng (một / nhiều / mọi cửa hàng trong
 * phạm vi quyền) trong kỳ. `branchCodes` = tham số lọc chi nhánh chuẩn (cửa phạm vi của API ép về phạm vi, xin ngoài phạm vi → 403 như promo-control);
 * `branch` (cũ) vẫn nhận: giao với `branchCodes`.
 */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: action chương trình khuyến mại (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { promoReportOrders } from '../promo.js';
import { branchList } from '../admin.js';
import { customerFilter } from '../customer-report.js';

export default defineAction({
  id: 'pos.promo.report-orders', title: 'Đơn đã áp một chương trình khuyến mại', tags: ['Chương trình khuyến mại'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ key: z.string().trim().max(64).default(''), branchCodes: z.string().max(4000).optional(), branch: z.string().trim().max(32).default(''), from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/promo/report/orders' }, mcp: false, ai: 'read' },
  // [2026-12-07 06:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (13): cửa hàng theo phạm vi quyền (cùng tham số branchCodes + customerFilter của báo cáo Tổng quan /
  // Chi phí KM / Quyết toán quà): không chọn cửa hàng ("Tất cả") → mọi cửa hàng trong phạm vi (quản trị: mọi cửa hàng); xin ngoài phạm vi → 403 ở cửa phạm vi;
  // `branch` cũ ngoài phạm vi → rỗng (đóng góp)
  handler: async (ctx, i) => {
    if (!i.key) return [];
    const chon = branchList(i.branch);
    let codes = branchList(i.branchCodes);
    if (chon.length) codes = codes.length ? codes.filter((c) => chon.includes(c)) : chon;
    if (chon.length && !codes.length) return [];
    const f = customerFilter(ctx, { from: i.from, to: i.to, branchCodes: codes.join(',') });
    if (f.empty || (codes.length && !f.branches.length)) return [];
    return ctx.data.module((tx) => promoReportOrders(tx, { key: i.key, branches: f.branches.length ? f.branches : null, from: f.from, to: f.to }));
  },
});
