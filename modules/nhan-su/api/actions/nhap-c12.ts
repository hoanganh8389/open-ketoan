/**
 * POST /api/v1/m/nhan-su/nhap/c12 — nhập số C12-TS (đơn vị BHXH × kỳ, từng quỹ) từ tệp Excel mẫu của phần mềm.
 * Kỳ đã có số thì ghi đè như sửa ở form (bỏ lý do chấp nhận lệch cũ). Lưu qua luuC12Tx (cùng luật, quyền, phạm vi chi nhánh). Idempotency-Key bắt buộc.
 */
// [2026-12-22 09:25 AM khanhtd] PHASE-044 — G11 / NT-NS-005: action nhập Excel C12-TS (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { nhapC12, nhapRows } from '../nhap-excel.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.nhap.c12', title: 'Nhập số C12-TS từ Excel', tags: ['Nhân sự'],
  permission: P.chiLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({ dryRun: z.boolean().default(true), rows: nhapRows(500) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nhap/c12' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.insurance-unit', objectId: (i) => `nhap-c12:${i.rows.length}` },
  handler: async (ctx, i) => nhapC12(ctx, i),
});
