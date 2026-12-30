/** POST /api/v1/m/nhan-su/don-tu — lập đơn cho nhân viên (chờ duyệt). Đơn nghỉ trùng ngày với đơn khác chưa huỷ thì chặn (NS_DT_OVERLAP). */
// [2026-12-12 11:00 AM khanhtd] PHASE-044 — B6 (S044-8): lập đơn từ (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { lapDonTu } from '../cham-cong.js';
import { P } from '../service.js';
import { getEmployee } from '../store.js';

export default defineAction({
  id: 'nhan-su.don-tu.lap', title: 'Lập đơn từ', tags: ['Nhân sự'],
  permission: P.ccLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ employeeId: z.string().regex(/^\d{1,18}$/, 'Chưa chọn nhân viên'), kind: z.enum(['annual', 'paid', 'unpaid', 'sick', 'maternity', 'support', 'ot', 'forgot_punch', 'comp']), fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD'), toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD'), halfDay: z.boolean().default(false), hours: z.coerce.number().finite().min(0).max(24).default(0), nightHours: z.coerce.number().finite().min(0).max(24).default(0), reason: z.string().trim().max(1000).default(''), supportBranch: z.string().trim().max(32).nullable().optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/don-tu' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.leave-request', objectId: (i) => `${i.employeeId}/${i.fromDate}` },
  branchOf: async (ctx, i) => ctx.data.module(async (tx) => (await getEmployee(tx, i.employeeId))?.branch_code),
  handler: async (ctx, i) => lapDonTu(ctx, i),
});
