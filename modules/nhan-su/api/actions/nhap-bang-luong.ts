/**
 * POST /api/v1/m/nhan-su/bang-luong/:id/nhap — nhập đầu vào kỳ của bảng lương NHÁP từ Excel (công, làm thêm, năng suất, ăn ca, phụ cấp
 * khác, tạm ứng thêm, thu hồi, trừ khác) rồi tính lại cả bảng — cùng luật và cùng bộ tính với nút Tính lại (nhan-su.bang-luong.tinh).
 * Ô trống giữ số cũ; bảng lấy công từ bảng công đã chốt thì ô công / giờ phải trống. Idempotency-Key bắt buộc.
 */
// [2026-12-22 04:50 PM khanhtd] PHASE-044 — nhập Excel bảng lương: action nhập đầu vào bảng nháp (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchOfRun } from '../bang-luong.js';
import { nhapBangLuong, nhapRows } from '../nhap-excel.js';
import { P, coGhe } from '../service.js';

export default defineAction({
  id: 'nhan-su.nhap.bang-luong', title: 'Nhập đầu vào bảng lương từ Excel', tags: ['Nhân sự'],
  permission: P.blLap, effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: z.string().regex(/^\d{1,18}$/), dryRun: z.boolean().default(true), rows: nhapRows(2000) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/bang-luong/:id/nhap' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.payroll-run', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfRun(tx, i.id)),
  handler: async (ctx, i) => { await coGhe(ctx, P.blLap); return nhapBangLuong(ctx, i); },
});
