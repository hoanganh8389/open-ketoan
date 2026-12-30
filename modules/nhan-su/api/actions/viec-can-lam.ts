/**
 * GET /api/v1/m/nhan-su/viec-can-lam — việc sắp hạn / quá hạn trong phạm vi chi nhánh của người xem: nộp BH, tờ khai 05/KK-TNCN (quyền xem thuế,
 * mọi chi nhánh), đợt trả lương, tài khoản nhân viên nghỉ việc chưa khoá (cần users:write). `kinds` = bh,thue,luong,tk (trống = tất cả).
 */
// [2026-12-17 11:40 AM khanhtd] PHASE-044 — G14 / NT-NS-002: danh mục vùng lương, đợt trả lương, việc cần làm (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { P } from '../service.js';
import { viecCanLam } from '../viec-can-lam.js';

// [2026-12-29 10:35 PM Nguyễn Văn Thủy] VFER-G3B — khai branchCodes: tầng chi nhánh ép về phạm vi người xem và cộng quyền tại đó (KTT vùng không còn 403) (đóng góp)
export default defineAction({
  id: 'nhan-su.viec-can-lam.list', title: 'Việc cần làm (nhắc hạn)', tags: ['Nhân sự'],
  permission: P.chiXem, effect: 'read', idempotency: 'none',
  errors: ['FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ kinds: z.string().trim().max(40).optional(), branchCodes: z.string().max(2000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/viec-can-lam' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => viecCanLam(ctx, i),
});
