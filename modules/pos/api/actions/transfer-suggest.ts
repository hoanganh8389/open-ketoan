/**
 * GET /api/v1/m/pos/transfer-suggest?branch&hours&coverDays — BH28 Điều chuyển cho đơn tạm (phiếu NT-BH-116, chốt 11/12 câu C3).
 * Theo cửa hàng × mã: SL đơn online còn mở tới hạn trong `hours` giờ tới (3 · 5 · 7 · 10), dự trữ bán lẻ `coverDays` ngày theo bán 7 ngày (bỏ trống = cài đặt bizcity.pos.transfer_reserve_days, mặc định 5),
 * tồn kho bán, thiếu; gợi ý nguồn (cửa hàng khác, kho tổng) còn dư. `branch` trống = mọi cửa hàng. Chỉ đọc — lập đề nghị ở KHO04.
 * Quyền pos:report (xem số mọi cửa hàng như báo cáo bán hàng); chạy khi BH17 bật "Đơn online" (cổng chung của nhóm đơn online).
 */
// [2026-12-11 11:44 AM Võ Hoàng] NGHIEM-THU — NT-BH-116: action đọc màn Điều chuyển cho đơn tạm (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { HORIZONS } from '../domain/transfer-suggest.js';
import { allowedBranch } from '../sales-report.js';
import { transferSuggest } from '../transfer-suggest.js';
// [2026-12-11 02:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-116: coverDays bỏ trống → lấy cài đặt bizcity.pos.transfer_reserve_days (đóng góp)
import { transferReserveDays } from '../settings.js';

export default defineAction({
  id: 'pos.transfer.suggest', title: 'Hàng cần điều chuyển cho đơn tạm (theo cửa hàng × khung giờ)', tags: ['Bán hàng'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({
    branch: z.string().trim().max(32).optional(),
    hours: z.coerce.number().int().refine((h) => (HORIZONS as readonly number[]).includes(h), 'Khung giờ 3 / 5 / 7 / 10').default(5),
    coverDays: z.coerce.number().int().min(0).max(30).optional(),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/transfer-suggest' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => {
    // Cài đặt đọc ngoài giao dịch module (vai module không đọc bảng tenants).
    const defaultCoverDays = await transferReserveDays(ctx);
    return ctx.data.module(async (tx) => {
      const branch = i.branch ? await allowedBranch(ctx, tx, i.branch) : undefined;
      return transferSuggest(tx, { branch, horizonHours: i.hours, coverDays: i.coverDays ?? defaultCoverDays, defaultCoverDays });
    });
  },
});
