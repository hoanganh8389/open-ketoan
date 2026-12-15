/** GET /api/v1/m/nhan-su/thue-nam — nhân viên có hợp đồng trong năm kèm cam kết thu nhập dưới ngưỡng, uỷ quyền quyết toán. */
// [2026-12-13 06:00 PM khanhtd] PHASE-044 — B9 (S044-11): danh sách cam kết / uỷ quyền theo năm (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { dsThueNam } from '../thue-tncn.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.thue-nam.list', title: 'Dữ liệu thuế TNCN theo năm', tags: ['Nhân sự'],
  permission: P.tncnXem, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ year: z.coerce.number().int().min(2000).max(2100), branchCodes: z.string().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/thue-nam' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => dsThueNam(ctx, i),
});
