/** GET /api/v1/m/nhan-su/tra-thay/doi-chieu — tiền BHXH chuyển về (phiếu thu Có tài khoản người xem nhập) so với trợ cấp đã ghi sổ trả, theo tháng. */
// [2026-12-21 01:47 PM khanhtd] PHASE-044 — G12 / NT-NS-006: đối chiếu tiền BHXH chuyển về (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { P } from '../service.js';
import { doiChieuTraThay } from '../tra-thay.js';

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Tháng phải có dạng YYYY-MM');

export default defineAction({
  id: 'nhan-su.tra-thay.doi-chieu', title: 'Đối chiếu tiền BHXH chuyển về với trợ cấp đã trả', tags: ['Nhân sự'],
  permission: P.chiXem, effect: 'read', idempotency: 'none', errors: ['FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ from: month.optional(), to: month.optional(), account: z.string().regex(/^\d{3,10}$/, 'Số tài khoản gồm 3 đến 10 chữ số').optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/tra-thay/doi-chieu' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => doiChieuTraThay(ctx, i),
});
