/**
 * Đọc cài đặt của module nhan-su (khoá bizcity.nhan_su.*, settings.registry.json). Đọc NGOÀI ctx.data.module.
 * Giá trị trống = chưa khai; nơi dùng tự chặn với mã lỗi riêng (không đoán lý do / đối tượng / tài khoản).
 */
// [2026-12-11 09:30 AM khanhtd] PHASE-044 — B4 (S044-6): cài đặt ghi sổ, chi lương, số cấp duyệt (đóng góp)
import type { ActionContext } from '@bizcity/module-sdk';
import { APPROVAL, type ApprovalAsk } from '@ketoan/ledger-port/approval';
import { DEFAULT_SHARE_MIN_HOURS } from './domain/chia-chi-phi.js';
import { DEFAULT_REMIND_DAYS } from './domain/nhac-han.js';
import { DEFAULT_COMP_RATIO, DEFAULT_OT_WARN_HOURS } from './domain/cham-cong.js';
import type { PostingSettings } from './domain/so-sach.js';
import { DEFAULT_ADVANCE_MAX, DEFAULT_HOLD_WORKDAYS, type BankHold } from './domain/tam-ung.js';
import { parseHolidays } from './domain/rules.js';

export const KEY = {
  approvalLevels: 'bizcity.nhan_su.approval_levels',
  remitInsurance: 'bizcity.nhan_su.remit_insurance', remitUnion: 'bizcity.nhan_su.remit_union', remitTax: 'bizcity.nhan_su.remit_tax',
  reasonUnionFee: 'bizcity.nhan_su.reason_union_fee', reasonRecovery: 'bizcity.nhan_su.reason_recovery', reasonOtherDeduction: 'bizcity.nhan_su.reason_other_deduction',
  reasonSalaryPayment: 'bizcity.nhan_su.reason_salary_payment',
  reasonPayBhxh: 'bizcity.nhan_su.reason_pay_bhxh', reasonPayBhyt: 'bizcity.nhan_su.reason_pay_bhyt', reasonPayBhtn: 'bizcity.nhan_su.reason_pay_bhtn',
  reasonPayKpcd: 'bizcity.nhan_su.reason_pay_kpcd',
  // [2026-12-18 09:55 AM khanhtd] PHASE-044 — G24 / NT-NS-010: lý do nộp đoàn phí (trống = lý do nộp KPCĐ) (đóng góp)
  reasonPayUnionFee: 'bizcity.nhan_su.reason_pay_union_fee',
  // [2026-12-18 09:58 AM khanhtd] PHASE-044 — G24 / NT-NS-010: tài khoản doanh thu / giảm trừ doanh thu cho báo cáo chi phí nhân sự (người dùng khai, module không tự điền) (đóng góp)
  // [2026-12-18 12:07 PM khanhtd] PHASE-044 — G21 / NT-NS-011: lý do chi phí cộng tác viên, lý do thuế (đóng góp)
  reasonContractor: 'bizcity.nhan_su.reason_contractor', reasonContractorPit: 'bizcity.nhan_su.reason_contractor_pit',
  // [2026-12-18 03:43 PM khanhtd] PHASE-044 — G19 / NT-NS-013: lý do chuyển / nhận chi phí lương nhân viên luân chuyển (đóng góp)
  reasonCostSplitOut: 'bizcity.nhan_su.reason_cost_split_out', reasonCostSplitIn: 'bizcity.nhan_su.reason_cost_split_in',
  revenueAccounts: 'bizcity.nhan_su.revenue_accounts', revenueDeductionAccounts: 'bizcity.nhan_su.revenue_deduction_accounts',
  reasonPayPit: 'bizcity.nhan_su.reason_pay_pit',
  reasonAccrual13: 'bizcity.nhan_su.reason_accrual_13', reasonRelease13: 'bizcity.nhan_su.reason_release_13',
  // [2026-12-12 05:35 PM khanhtd] PHASE-044 — B7: hạn phép tồn chuyển năm (MM-DD) (đóng góp)
  leaveCarryExpiry: 'bizcity.nhan_su.leave_carry_expiry',
  // [2026-12-11 03:40 PM khanhtd] PHASE-044 — B8: lý do ghi nhận thưởng, thuế trên thưởng, đối tượng của 335 (đóng góp)
  reasonBonus: 'bizcity.nhan_su.reason_bonus', reasonBonusPit: 'bizcity.nhan_su.reason_bonus_pit', accrualPartner: 'bizcity.nhan_su.accrual_partner',
  // [2026-12-13 05:30 PM khanhtd] PHASE-044 — B9: lý do thu / hoàn thuế TNCN khi quyết toán năm (đóng góp)
  reasonPitSettleDue: 'bizcity.nhan_su.reason_pit_settle_due', reasonPitSettleRefund: 'bizcity.nhan_su.reason_pit_settle_refund',
  // [2026-12-14 11:30 AM khanhtd] PHASE-044 — B10: lý do tiền phép khi nghỉ việc, trợ cấp thôi việc, bồi thường do nghỉ trái luật (đóng góp)
  reasonTermLeave: 'bizcity.nhan_su.reason_term_leave', reasonSeverance: 'bizcity.nhan_su.reason_severance', reasonTermComp: 'bizcity.nhan_su.reason_term_comp',
  // [2026-12-16 08:49 AM khanhtd] PHASE-044 — Q044-6 kế toán trưởng chốt 2026-12-16: chỉ miễn thuế phần tiền làm thêm trả cao hơn giờ thường; khoá chọn lại theo thư viện khi chính sách đổi (đóng góp)
  pitOtExempt: 'bizcity.nhan_su.pit_ot_exempt',
  // [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03: số ngày chặn chi chuyển khoản sau khi duyệt đổi số tài khoản (tài liệu nghiệp vụ lương §5.1 bước 2) (đóng góp)
  bankHoldDays: 'bizcity.nhan_su.bank_change_hold_days',
  // [2026-12-17 11:12 AM khanhtd] PHASE-044 — G14 / NT-NS-002: số ngày nhắc trước hạn nộp BH, tờ khai thuế, trả lương (đóng góp)
  remindDays: 'bizcity.nhan_su.remind_days',
  // [2026-12-17 03:04 PM khanhtd] PHASE-044 — G12 / NT-NS-006: lý do trợ cấp BHXH trả thay lương (Nợ 3383 / Có 334) (đóng góp)
  reasonBhxhBenefit: 'bizcity.nhan_su.reason_bhxh_benefit',
  // [2026-12-18 08:45 AM khanhtd] PHASE-044 — G16 / NT-NS-008: ký hiệu chứng từ khấu trừ; tổ chức trả thu nhập tạm khai ở đây tới khi module đọc được hồ sơ sổ (obs-0007) (đóng góp)
  pitCertSymbol: 'bizcity.nhan_su.pit_cert_symbol', payerName: 'bizcity.nhan_su.payer_name', payerTaxCode: 'bizcity.nhan_su.payer_tax_code',
  payerAddress: 'bizcity.nhan_su.payer_address',
  // [2026-12-18 08:35 PM khanhtd] PHASE-044 — G09 / NT-NS-015: tỉnh trụ sở để biết chi nhánh khác tỉnh trên tờ khai 05/KK (đóng góp)
  taxHqProvince: 'bizcity.nhan_su.tax_hq_province',
  // [2026-12-21 07:52 PM khanhtd] PHASE-044 — kế toán trả lời 21/12: trần tạm ứng, ngưỡng giờ chia chi phí, lý do chuyển phần BH, nơi nhận đoàn phí, tài khoản thuế TNCN để đối chiếu (đóng góp)
  advanceMax: 'bizcity.nhan_su.advance_max', costSplitMinHours: 'bizcity.nhan_su.cost_split_min_hours',
  reasonCostSplitInsOut: 'bizcity.nhan_su.reason_cost_split_ins_out', reasonCostSplitInsIn: 'bizcity.nhan_su.reason_cost_split_ins_in',
  remitUnionFee: 'bizcity.nhan_su.remit_union_fee', pitAccount: 'bizcity.nhan_su.pit_account',
  // [2026-12-24 01:40 PM khanhtd] PHASE-044 — B12 §9.4b: tài khoản nhân viên tạo ở open-ketoan (mật khẩu riêng) hay WordPress (POS, qua cầu nối) (đóng góp)
  accountSource: 'bizcity.nhan_su.account_source',
  // [2026-12-24 04:30 PM khanhtd] PHASE-044 — E3 (kế toán chốt 24/12): ngày lễ, Tết của đơn vị — bỏ khi đếm ngày làm việc (đóng góp)
  holidays: 'bizcity.nhan_su.holidays',
  // [2026-12-29 02:10 PM khanhtd] PHASE-044 — mốc cảnh báo đỏ giờ làm thêm trong tháng ở bảng công, thẻ chấm công POS (đóng góp)
  otWarnHours: 'bizcity.nhan_su.ot_warn_hours',
  // [2026-12-29 04:27 PM khanhtd] PHASE-044 — tỷ lệ đổi giờ làm thêm sang giờ nghỉ bù (đóng góp)
  compRatio: 'bizcity.nhan_su.comp_ratio',
} as const;
export type SettingName = keyof typeof KEY;

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Một khoá dạng chuỗi (mã lý do / mã đối tượng). */
export async function settingText(ctx: ActionContext, name: SettingName): Promise<string | null> {
  return text(await ctx.settings.get<unknown>(KEY[name]));
}

/** Số cấp mặc định khi loại chứng từ chưa phát hành chính sách cấp duyệt (đọc ngoài ctx.data.module). */
export async function approvalLevels(ctx: ActionContext): Promise<1 | 2> {
  return Number(await ctx.settings.get<unknown>(KEY.approvalLevels)) === 2 ? 2 : 1;
}

// [2026-12-30 01:50 AM Nguyễn Văn Thủy] TRINH-DUYET — số cấp theo khung trình duyệt chung (đóng góp)
/**
 * Số cấp phải duyệt của chứng từ loại `type`: chính sách chung `DUYET.<LOẠI>[.<CHI NHÁNH>]` (HT12 · Trình duyệt chứng từ: theo số tiền,
 * nâng theo số lượng / vị trí người lập) qua cổng APPROVAL; chưa phát hành → `macDinh` (cài đặt). Vòng đời nhân sự có tối đa 2 cấp.
 */
export async function soCapDuyet(ctx: ActionContext, type: string, x: ApprovalAsk, macDinh: 1 | 2): Promise<1 | 2> {
  const c = await ctx.port(APPROVAL).levels(type, x);
  return c ? (c.count >= 2 ? 2 : 1) : macDinh;
}

/** Cách miễn thuế tiền làm thêm (Q044-6): 'premium' = chỉ phần trả cao hơn giờ thường (mặc định); 'library' = theo cờ TNCN_MIEN_LAM_THEM_BAN_DEM của thư viện. */
export type OtExemptMode = 'premium' | 'library';
export async function otExemptMode(ctx: ActionContext): Promise<OtExemptMode> {
  return (await ctx.settings.get<unknown>(KEY.pitOtExempt)) === 'library' ? 'library' : 'premium';
}

type SettingsReader = { settings: { get<T = unknown>(key: string): Promise<T> } };
/** Khoá dạng số; trống / không phải số → NaN. */
async function settingNumber(ctx: SettingsReader, name: SettingName): Promise<number> {
  const raw = await ctx.settings.get<unknown>(KEY[name]);
  return typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
}

/** Số ngày làm việc phải đổi số tài khoản trước ngày chi (G03): số nguyên 0..30; trống / sai = 1 (kế toán chốt 21/12/2026); 0 = không chặn. */
export async function bankHoldDays(ctx: ActionContext): Promise<number> {
  const n = await settingNumber(ctx, 'bankHoldDays');
  return Number.isInteger(n) && n >= 0 && n <= 30 ? n : DEFAULT_HOLD_WORKDAYS;
}

/** Ngày lễ, Tết của đơn vị (NSU09, E3): ngày YYYY-MM-DD cách nhau dấu phẩy; ngày sai bị bỏ qua. Nhận ctx của action hoặc subscriber. */
export async function holidays(ctx: SettingsReader): Promise<string[]> {
  return parseHolidays(await ctx.settings.get<unknown>(KEY.holidays));
}

/** Chặn chi chuyển khoản sau khi đổi số tài khoản: số ngày làm việc (G03) + ngày lễ, Tết (E3). */
export async function bankHold(ctx: ActionContext): Promise<BankHold> {
  return { days: await bankHoldDays(ctx), holidays: await holidays(ctx) };
}

/** Trần tạm ứng mỗi người mỗi kỳ, đồng: trống / sai = 5.000.000 (kế toán chốt 21/12/2026); 0 = không giới hạn theo số tiền. */
export async function advanceMax(ctx: ActionContext): Promise<number> {
  const n = await settingNumber(ctx, 'advanceMax');
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_ADVANCE_MAX;
}

/** Số giờ hỗ trợ tối thiểu trong tháng ở một cửa hàng để chia chi phí lương: trống / sai = 4 (kế toán chốt 21/12/2026); 0 = luôn chia. */
export async function costSplitMinHours(ctx: ActionContext): Promise<number> {
  const n = await settingNumber(ctx, 'costSplitMinHours');
  return Number.isFinite(n) && n >= 0 && n <= 200 ? n : DEFAULT_SHARE_MIN_HOURS;
}

/** Mốc cảnh báo giờ làm thêm / tháng: số nguyên 0..200; trống / sai = 35; 0 = không cảnh báo. Nhận ctx của action hoặc subscriber. */
export async function otWarnHours(ctx: SettingsReader): Promise<number> {
  const n = await settingNumber(ctx, 'otWarnHours');
  return Number.isInteger(n) && n >= 0 && n <= 200 ? n : DEFAULT_OT_WARN_HOURS;
}

/** Tỷ lệ đổi nghỉ bù: khoá lưu phần trăm nguyên 10..500 (100 = 1 giờ làm thêm được 1 giờ nghỉ bù); trả về hệ số (1,5 = 150%); trống / sai = 1. */
export async function compRatio(ctx: SettingsReader): Promise<number> {
  const n = await settingNumber(ctx, 'compRatio');
  return Number.isInteger(n) && n >= 10 && n <= 500 ? n / 100 : DEFAULT_COMP_RATIO;
}

/** Số ngày nhắc trước hạn (G14, NT-NS-002): số nguyên 0..30; trống / sai = 5. Nhận ctx của action hoặc subscriber. */
export async function remindDays(ctx: SettingsReader): Promise<number> {
  const n = await settingNumber(ctx, 'remindDays');
  return Number.isInteger(n) && n >= 0 && n <= 30 ? n : DEFAULT_REMIND_DAYS;
}

export async function postingSettings(ctx: ActionContext): Promise<PostingSettings> {
  return {
    remitInsurance: await settingText(ctx, 'remitInsurance'), remitUnion: await settingText(ctx, 'remitUnion'), remitTax: await settingText(ctx, 'remitTax'),
    reasonUnionFee: await settingText(ctx, 'reasonUnionFee'), reasonRecovery: await settingText(ctx, 'reasonRecovery'),
    reasonOtherDeduction: await settingText(ctx, 'reasonOtherDeduction'), remitUnionFee: await settingText(ctx, 'remitUnionFee'),
  };
}

/** Toàn bộ cài đặt cho màn NSU09 (đọc). */
export async function allSettings(ctx: ActionContext) {
  const out: Record<string, unknown> = {};
  for (const [name, key] of Object.entries(KEY)) out[name] = { key, value: await ctx.settings.get<unknown>(key) };
  return out;
}
