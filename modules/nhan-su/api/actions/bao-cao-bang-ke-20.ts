/**
 * GET /api/v1/m/nhan-su/bao-cao/bang-ke-20 — bảng kê người phụ thuộc cho tờ khai đăng ký thuế 20-ĐKT-TH (TT 90/2026, Phụ lục II):
 * người Chưa đăng ký đang giảm trừ tại tháng xem, mục 3.1 (chưa có MST) / 3.2 (đã có MST). Trả số định danh nên cần quyền lập thuế TNCN.
 */
// [2026-12-22 09:35 AM khanhtd] PHASE-044 — G22 / NT-NS-009: bảng kê 20-ĐKT-TH (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { bangKe20 } from '../bao-cao.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.bao-cao.bang-ke-20', title: 'Bảng kê người phụ thuộc mẫu 20-ĐKT-TH', tags: ['Nhân sự'],
  permission: P.tncnLap, effect: 'read', idempotency: 'none', errors: ['FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
    branchCodes: z.string().max(2000).optional(),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/bao-cao/bang-ke-20' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => bangKe20(ctx, i),
});
