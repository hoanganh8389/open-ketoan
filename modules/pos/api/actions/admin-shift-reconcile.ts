// [2026-12-24 05:04 AM Nguyễn Văn Thủy] BL-07 — GET đối chiếu một ca: tiền theo hình thức, phiếu nộp của ca, thực nhận, tiền treo, hoàn sau chốt (đóng góp)
/** GET /api/v1/m/pos/admin/shifts/:id/doi-chieu — BH15 / Q2: đối chiếu ca bán với phiếu nộp tiền (BL-07, FR41/FR42). Không ghi gì. */
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfCa, doiChieu } from '../doi-chieu-ca.js';

export default defineAction({
  id: 'pos.admin.shift-reconcile', title: 'Đối chiếu ca bán với phiếu nộp tiền', tags: ['Quản trị bán lẻ'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['NOT_FOUND'],
  input: z.object({ id: z.string().trim().min(1).max(64) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/admin/shifts/:id/doi-chieu' }, mcp: true, ai: 'read' },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfCa(tx, i.id)),
  handler: async (ctx, i) => ctx.data.module((tx) => doiChieu(tx, i.id)),
});
