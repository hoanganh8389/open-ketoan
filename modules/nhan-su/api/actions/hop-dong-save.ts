/**
 * POST /api/v1/m/nhan-su/hop-dong — lập (không id) hoặc sửa bản nháp (id + version) hợp đồng lao động.
 * Kiểm theo thư viện vn.tham-so-phap-ly tại ngày bắt đầu: lương ≥ tối thiểu vùng, thử việc ≤ hạn mức công việc, xác định thời hạn ≤ hạn tối đa,
 * hợp đồng xác định thời hạn thứ ba, chồng thời gian với hợp đồng đang hiệu lực. Idempotency-Key bắt buộc.
 */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): lập / sửa hợp đồng lao động (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { P, branchOfEmployee, luuHopDong } from '../service.js';

export default defineAction({
  id: 'nhan-su.hop-dong.save', title: 'Lập / sửa hợp đồng lao động', tags: ['Nhân sự'],
  permission: P.hdLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    id: z.string().regex(/^\d{1,18}$/).optional(), version: z.coerce.number().int().optional(),
    employeeId: z.string().regex(/^\d{1,18}$/, 'Chưa chọn nhân viên'), contractNo: z.string().trim().min(1, 'Thiếu số hợp đồng').max(64),
    kind: z.enum(['probation', 'fixed_term', 'indefinite']), probationLevel: z.enum(['quan_ly', 'cao_dang', 'trung_cap', 'khac']).nullish(),
    startDate: z.string().trim().max(10), endDate: z.string().trim().max(10).nullish(),
    baseSalary: z.coerce.number().finite(), insAllowance: z.coerce.number().finite().default(0), insured: z.boolean().optional(), note: z.string().trim().max(2000).optional(), // F1 (R35): bỏ trống → HĐ thử việc riêng không đóng BH, HĐLĐ có đóng
    salaryType: z.enum(['gross', 'net']).default('gross'), insSalary: z.coerce.number().finite().nullish(), // G20
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/hop-dong' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.contract', objectId: (i) => i.contractNo },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfEmployee(tx, i.employeeId)),
  handler: async (ctx, i) => luuHopDong(ctx, { ...i, insured: i.insured ?? i.kind !== 'probation' }),
});
