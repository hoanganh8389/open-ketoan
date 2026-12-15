/**
 * Đọc cài đặt của module nhan-su (khoá bizcity.nhan_su.*, settings.registry.json). Đọc NGOÀI ctx.data.module.
 * Giá trị trống = chưa khai; nơi dùng tự chặn với mã lỗi riêng (không đoán lý do / đối tượng / tài khoản).
 */
// [2026-12-11 09:30 AM khanhtd] PHASE-044 — B4 (S044-6): cài đặt ghi sổ, chi lương, số cấp duyệt (đóng góp)
import type { ActionContext } from '@bizcity/module-sdk';
import type { PostingSettings } from './domain/so-sach.js';

export const KEY = {
  approvalLevels: 'bizcity.nhan_su.approval_levels',
  remitInsurance: 'bizcity.nhan_su.remit_insurance', remitUnion: 'bizcity.nhan_su.remit_union', remitTax: 'bizcity.nhan_su.remit_tax',
  reasonUnionFee: 'bizcity.nhan_su.reason_union_fee', reasonRecovery: 'bizcity.nhan_su.reason_recovery', reasonOtherDeduction: 'bizcity.nhan_su.reason_other_deduction',
  reasonSalaryPayment: 'bizcity.nhan_su.reason_salary_payment',
  reasonPayBhxh: 'bizcity.nhan_su.reason_pay_bhxh', reasonPayBhyt: 'bizcity.nhan_su.reason_pay_bhyt', reasonPayBhtn: 'bizcity.nhan_su.reason_pay_bhtn',
  reasonPayKpcd: 'bizcity.nhan_su.reason_pay_kpcd', reasonPayPit: 'bizcity.nhan_su.reason_pay_pit',
  reasonAccrual13: 'bizcity.nhan_su.reason_accrual_13', reasonRelease13: 'bizcity.nhan_su.reason_release_13',
  // [2026-12-12 05:35 PM khanhtd] PHASE-044 — B7: hạn phép tồn chuyển năm (MM-DD) (đóng góp)
  leaveCarryExpiry: 'bizcity.nhan_su.leave_carry_expiry',
  // [2026-12-11 03:40 PM khanhtd] PHASE-044 — B8: lý do ghi nhận thưởng, thuế trên thưởng, đối tượng của 335 (đóng góp)
  reasonBonus: 'bizcity.nhan_su.reason_bonus', reasonBonusPit: 'bizcity.nhan_su.reason_bonus_pit', accrualPartner: 'bizcity.nhan_su.accrual_partner',
  // [2026-12-13 05:30 PM khanhtd] PHASE-044 — B9: lý do thu / hoàn thuế TNCN khi quyết toán năm (đóng góp)
  reasonPitSettleDue: 'bizcity.nhan_su.reason_pit_settle_due', reasonPitSettleRefund: 'bizcity.nhan_su.reason_pit_settle_refund',
  // [2026-12-14 11:30 AM khanhtd] PHASE-044 — B10: lý do tiền phép khi nghỉ việc, trợ cấp thôi việc, bồi thường do nghỉ trái luật (đóng góp)
  reasonTermLeave: 'bizcity.nhan_su.reason_term_leave', reasonSeverance: 'bizcity.nhan_su.reason_severance', reasonTermComp: 'bizcity.nhan_su.reason_term_comp',
} as const;
export type SettingName = keyof typeof KEY;

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Một khoá dạng chuỗi (mã lý do / mã đối tượng). */
export async function settingText(ctx: ActionContext, name: SettingName): Promise<string | null> {
  return text(await ctx.settings.get<unknown>(KEY[name]));
}

export async function approvalLevels(ctx: ActionContext): Promise<1 | 2> {
  return Number(await ctx.settings.get<unknown>(KEY.approvalLevels)) === 2 ? 2 : 1;
}

export async function postingSettings(ctx: ActionContext): Promise<PostingSettings> {
  return {
    remitInsurance: await settingText(ctx, 'remitInsurance'), remitUnion: await settingText(ctx, 'remitUnion'), remitTax: await settingText(ctx, 'remitTax'),
    reasonUnionFee: await settingText(ctx, 'reasonUnionFee'), reasonRecovery: await settingText(ctx, 'reasonRecovery'),
    reasonOtherDeduction: await settingText(ctx, 'reasonOtherDeduction'),
  };
}

/** Toàn bộ cài đặt cho màn NSU09 (đọc). */
export async function allSettings(ctx: ActionContext) {
  const out: Record<string, unknown> = {};
  for (const [name, key] of Object.entries(KEY)) out[name] = { key, value: await ctx.settings.get<unknown>(key) };
  return out;
}
