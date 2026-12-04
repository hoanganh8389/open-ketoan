/**
 * GET /api/v1/m/pos/manual-promo/staff — danh sách nhân viên máy bán được tặng quà / giảm ngoài chương trình khuyến mại (phiếu NT-BH-087 C1, C2) và
 * người dùng máy bán chọn được (đã lập đơn / phiếu trả / mở ca). Quyền pos:promo-control (xem); sửa ở PUT cùng đường dẫn (pos:manual-promo-grant).
 */
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: xem danh sách nhân viên quà tay / giảm tay (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { staffView } from '../manual-promo.js';

export default defineAction({
  id: 'pos.manual-promo.staff', title: 'Nhân viên máy bán được tặng quà / giảm ngoài CTKM', tags: ['Chương trình khuyến mại'],
  permission: 'pos:promo-control', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({}),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/manual-promo/staff' }, mcp: false, ai: 'read' },
  handler: async (ctx) => {
    ctx.meta('canEdit', ctx.can('pos:manual-promo-grant'));
    return (await ctx.data.module((tx) => staffView(tx))) as unknown as Record<string, unknown>;
  },
});
