/**
 * POST /api/v1/m/nhan-su/nhan-vien — thêm (không id) hoặc sửa (id + version) hồ sơ, thay cả danh sách người phụ thuộc.
 * Thêm: mã phải có sẵn ở Danh mục nhân viên DM04 (màn thêm vào DM04 trước, bằng phiên người dùng). Trùng mã / CCCD / MST → CONFLICT.
 * Thiếu CCCD / MST chỉ nhắc (warnings). Idempotency-Key bắt buộc.
 */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): thêm / sửa hồ sơ nhân viên (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { P, branchOfEmployee, luuNhanVien } from '../service.js';

const opt = (n: number) => z.string().trim().max(n).nullish();
const month = z.string().trim().max(7);
const dependent = z.object({
  fullName: z.string().trim().max(255), relation: z.string().trim().max(64), idNumber: opt(32), taxCode: opt(32),
  fromMonth: month, toMonth: month.nullish(),
  // [2026-12-18 09:39 AM khanhtd] PHASE-044 — G22 / NT-NS-009: trạng thái đăng ký NPT, ngày nộp (đóng góp)
  regStatus: z.enum(['none', 'submitted', 'registered']).default('none'), regSubmittedOn: z.string().trim().max(10).nullish(),
  birthDate: z.string().trim().max(10).nullish(),
});

export default defineAction({
  id: 'nhan-su.nhan-vien.save', title: 'Thêm / sửa hồ sơ nhân viên', tags: ['Nhân sự'],
  permission: P.nvLap, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    id: z.string().regex(/^\d{1,18}$/).optional(), version: z.coerce.number().int().optional(),
    code: z.string().trim().min(1, 'Thiếu mã nhân viên').max(64), fullName: z.string().trim().max(255), branchCode: z.string().trim().max(32),
    hireDate: z.string().trim().max(10), wageRegion: z.coerce.number().int().default(1),
    // [2026-12-17 11:55 AM khanhtd] PHASE-044 — G14 / NT-NS-002: mục danh mục vùng lương; "" / null = bỏ gắn, không gửi = giữ (đóng góp)
    wageZoneCode: z.string().trim().max(32).nullish(),
    idNumber: opt(32), personalTaxCode: opt(32), socialInsuranceNo: opt(32), bankAccount: opt(64), bankName: opt(255),
    status: z.enum(['probation', 'official', 'left']).default('probation'), note: z.string().trim().max(2000).optional(),
    kind: z.enum(['staff', 'contractor']).default('staff'), unionMember: z.boolean().default(false), taxResident: z.boolean().default(true),
    // [2026-12-11 09:20 AM khanhtd] PHASE-044 — B4 (S044-6): nhóm chi phí, bộ phận, lương bảo mật (đóng góp)
    costGroup: z.enum(['production', 'production_overhead', 'selling', 'admin']).default('admin'), orgUnitCode: opt(32), confidential: z.boolean().default(false), partnerCode: opt(64),
    // [2026-12-12 05:15 PM khanhtd] PHASE-044 — B7: phép năm cơ bản 12 / 14 / 16 (Điều 113 BLLĐ) (đóng góp)
    annualLeaveBase: z.union([z.literal(12), z.literal(14), z.literal(16)]).default(12),
    // [2026-12-21 10:30 AM khanhtd] PHASE-044 — G04 / G18: ngày sinh, chức danh (không gửi = giữ) (đóng góp)
    birthDate: z.string().trim().max(10).nullish(), jobTitle: opt(255),
    dependents: z.array(dependent).max(20).default([]),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/nhan-vien' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'nhan-su.employee', objectId: (i) => i.code },
  branchOf: async (ctx, i) => (i.id ? ctx.data.module((tx) => branchOfEmployee(tx, i.id!)) : i.branchCode),
  handler: async (ctx, i) => luuNhanVien(ctx, i),
});
