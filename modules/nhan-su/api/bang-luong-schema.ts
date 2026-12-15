/** Khuôn đầu vào dùng chung của action bảng lương: chính sách đơn vị, đầu vào kỳ từng nhân viên. */
// [2026-12-09 11:15 AM khanhtd] PHASE-044 — B2 (S044-4): khuôn chính sách đơn vị và đầu vào dòng bảng lương (đóng góp)
import { z } from '@bizcity/module-sdk';

const money = z.coerce.number().finite().min(0).max(1e13);
const hours = z.coerce.number().finite().min(0).max(744);

export const policySchema = z.object({
  unionFeePct: z.coerce.number().finite(), unionFeeCapPctOfBaseRef: z.coerce.number().finite(), noContribDays: z.coerce.number().int(),
  mealExemptMax: z.coerce.number().finite().nullable(), recoveryMaxPct: z.coerce.number().finite(),
  otYearCap: z.coerce.number().int().optional(), // 200 / 300 giờ (Điều 107 BLLĐ)
});

export const lineSchema = z.object({
  employeeId: z.string().regex(/^\d{1,18}$/),
  paidDays: z.coerce.number().finite(), unpaidDays: z.coerce.number().finite().min(0).max(31).default(0), holidayDays: z.coerce.number().finite().min(0).max(31).default(0),
  otWeekday: hours.default(0), otWeekend: hours.default(0), otHoliday: hours.default(0), nightHours: hours.default(0), otNightHours: hours.default(0),
  items: z.array(z.object({
    code: z.string().trim().regex(/^[A-Z][A-Z0-9_]{1,31}$/, 'Mã khoản: chữ in hoa, số, gạch dưới'), label: z.string().trim().min(1).max(120),
    amount: z.coerce.number().finite().min(-1e13).max(1e13), tax: z.enum(['taxable', 'meal', 'exempt']),
  })).max(30).default([]),
  advance: money.default(0), recovery: money.default(0), otherDeductions: money.default(0),
});
