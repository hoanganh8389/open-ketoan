/**
 * POST /api/v1/m/nhan-su/nhap/tra-thay — nhập trợ cấp BHXH trả thay lương (danh sách C70a-HD) từ tệp Excel mẫu của phần mềm.
 * Chỉ thêm dòng mới; trùng người × loại × số quyết định thì báo dòng sai. Lưu qua luuTraThayTx (kỳ đã ghi sổ, phạm vi chi nhánh). Idempotency-Key bắt buộc.
 */
// [2026-12-22 09:25 AM khanhtd] PHASE-044 — G12 / NT-NS-006: action nhập Excel trợ cấp C70a-HD (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { nhapRows, nhapTraThay } from '../nhap-excel.js';
import { P } from '../service.js';

export default defineAction({
  id: 'nhan-su.nhap.tra-thay', title: 'Nhập trợ cấp BHXH trả thay từ Excel', tags: ['Nhân sự'],
  permission: P.chiLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({ dryRun: z.boolean().default(true), rows: nhapRows(2000) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nhap/tra-thay' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.employee', objectId: (i) => `nhap-tra-thay:${i.rows.length}` },
  handler: async (ctx, i) => nhapTraThay(ctx, i),
});
