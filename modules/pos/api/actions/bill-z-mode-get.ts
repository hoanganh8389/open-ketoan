/**
 * GET /api/v1/m/pos/bill-z-mode — chế độ bill Z (khoá bizcity.pos.bill_z_mode, BH17): 'gift_only' chỉ quà 0đ / 'any' cả dòng có tiền.
 * Module phieu-ban gọi (ctx.actions.call) khi tách bill Z phiếu bán BH10 — một khoá dùng chung máy bán và BH10.
 */
// [2026-12-12 Nguyễn Văn Thủy] TACHZ — action đọc chế độ bill Z cho phieu-ban (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { billZMode } from '../settings.js';

export default defineAction({
  id: 'pos.bill-z-mode.get', title: 'Chế độ bill Z (chỉ quà 0đ / cả dòng có tiền)', tags: ['Máy bán POS'],
  permission: 'catalog:read', effect: 'read', idempotency: 'none',
  errors: [],
  input: z.object({}),
  output: z.object({ mode: z.enum(['gift_only', 'any']) }),
  expose: { http: { method: 'GET', path: '/bill-z-mode' }, mcp: false, ai: 'read' },
  handler: async (ctx) => ({ mode: await billZMode(ctx) }),
});
