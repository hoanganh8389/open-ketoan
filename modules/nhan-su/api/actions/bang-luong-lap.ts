/**
 * POST /api/v1/m/nhan-su/bang-luong — lập bảng lương tính thử cho một kỳ × một chi nhánh: lấy nhân viên có hợp đồng đã duyệt trong kỳ,
 * mặc định đủ công, tính ngay. Mỗi kỳ × chi nhánh một bảng chưa huỷ (NS_BL_EXISTS). Chưa ghi sổ. Idempotency-Key bắt buộc.
 */
// [2026-12-09 11:15 AM khanhtd] PHASE-044 — B2 (S044-4): lập bảng lương tính thử (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { lapBangLuong } from '../bang-luong.js';
import { P } from '../service.js';
import { policySchema } from '../bang-luong-schema.js';

export default defineAction({
  id: 'nhan-su.bang-luong.lap', title: 'Lập bảng lương tính thử', tags: ['Nhân sự'],
  permission: P.blLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    period: z.string().trim().max(7), branchCode: z.string().trim().min(1, 'Chưa chọn chi nhánh').max(32),
    standardDays: z.coerce.number().finite(), policy: policySchema, note: z.string().trim().max(2000).optional(),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-luong' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => `${i.period}/${i.branchCode}` },
  branchOf: async (_ctx, i) => i.branchCode,
  handler: async (ctx, i) => lapBangLuong(ctx, i),
});
