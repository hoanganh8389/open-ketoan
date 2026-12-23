/**
 * Trợ cấp ốm đau, thai sản, dưỡng sức do BHXH chi trả qua doanh nghiệp (PHASE-044 G12, NT-NS-006).
 *
 * - Mỗi dòng một người: loại, số quyết định, ngày, số ngày, số tiền, kỳ trả. Chi nhánh = chi nhánh của người lúc lưu.
 * - Trả cùng bảng lương tháng của (kỳ trả, chi nhánh): ghi sổ bảng thì mỗi dòng một phiếu kế toán theo lý do "Trợ cấp BHXH trả thay lương"
 *   (kế toán khai ở ACC18: Nợ 3383 / Có 334 — module không viết số tài khoản), chiều nhân viên = người hưởng, đối tượng = cơ quan BHXH;
 *   số còn phải chi của người đó cộng thêm khoản này (chi-luong.ts#dueOf).
 * - Bảng của kỳ đã ghi sổ thì không thêm / sửa / huỷ dòng của kỳ đó (bỏ ghi sổ bảng trước). Tiền BHXH chuyển về: phiếu thu ở Quỹ, module không ghi,
 *   chỉ đọc sổ để đối chiếu (doiChieuTraThay).
 */
// [2026-12-17 03:06 PM khanhtd] PHASE-044 — G12 / NT-NS-006: nhập / huỷ trợ cấp BHXH trả thay, phiếu gửi sổ cùng bảng lương (đóng góp)
import { Errors, roundMoney, type ActionContext } from '@bizcity/module-sdk';
import { addMonths } from './domain/bao-cao.js';
import { lastDayOf } from './domain/bao-hiem.js';
import { benefitRecon } from './domain/doi-chieu-tro-cap.js';
import { buildPaymentDoc } from './domain/so-sach.js';
import { assertBranch, oneBlock, scopeOf, vnToday } from './service.js';
import { getEmployee, type Tx } from './store.js';
import {
  activeBenefits, benefitTotals, cancelBenefit, getBenefit, insertBenefit, listBenefits, postedSalaryRun, receiptsOn, sameDecision, toBenefit, updateBenefit,
  type BenefitKind, type BenefitRow, type BenefitValues,
} from './store-tt.js';

export const BENEFIT_KIND: Record<BenefitKind, string> = { sickness: 'ốm đau', maternity: 'thai sản', recovery: 'dưỡng sức phục hồi sức khoẻ' };
export const benefitDocKey = (id: string) => `nhan-su:bhxh-tra-thay:${id}`;
const benefitDocNo = (b: BenefitRow) => `TT-${b.pay_period.replace('-', '')}-${b.branch_code}-${b.id}`.slice(0, 64);

async function assertNotPosted(tx: Tx, period: string, branchCode: string) {
  const run = await postedSalaryRun(tx, period, branchCode);
  if (run) {
    throw oneBlock('payPeriod', 'NS_BHXH_TT_RUN_POSTED', `Bảng lương tháng ${period} của chi nhánh ${branchCode} đã ghi sổ — bỏ ghi sổ bảng lương (NSU04) rồi mới thêm / sửa / huỷ trợ cấp của kỳ này`);
  }
}

async function assertNoDup(tx: Tx, employeeId: string, v: BenefitValues, exceptId: string | null) {
  const same = await sameDecision(tx, employeeId, v.kind, v.decisionNo, exceptId);
  if (same) {
    throw oneBlock('decisionNo', 'NS_BHXH_TT_DUP', `Người này đã có trợ cấp ${BENEFIT_KIND[v.kind]} theo quyết định ${v.decisionNo} (kỳ trả ${same.payPeriod}) — sửa dòng đó, không nhập lại`);
  }
}

/** Danh sách theo kỳ trả trong phạm vi chi nhánh; kỳ mặc định = tháng này. */
export async function dsTraThay(ctx: ActionContext, i: { period?: string; branchCode?: string; all?: boolean }) {
  const period = i.period || vnToday().slice(0, 7);
  const branches = scopeOf(ctx, i.branchCode ? [i.branchCode] : null);
  return ctx.data.module(async (tx) => {
    const items = (await listBenefits(tx, { period, branches, all: i.all })).map(toBenefit);
    const total = roundMoney(items.filter((b) => b.status === 'active').reduce((a, b) => a + b.amount, 0));
    return { period, items, count: items.length, total };
  });
}

// [2026-12-21 01:47 PM khanhtd] PHASE-044 — G12 / NT-NS-006: đối chiếu tiền BHXH chuyển về (đóng góp)
const MAX_MONTHS = 36;
/** Tiền BHXH chuyển về ↔ trợ cấp đã ghi sổ trả, theo tháng và cộng dồn (chỉ xem). Tài khoản do người xem nhập: module không viết số
 * tài khoản; chưa nhập thì chỉ trả số đã trả / chờ ghi sổ. Khoảng mặc định: từ đầu năm tới tháng này. */
export async function doiChieuTraThay(ctx: ActionContext, q: { from?: string; to?: string; account?: string }) {
  if (ctx.branchScope) throw Errors.forbidden('Tiền BHXH chuyển về ghi chung cho cả đơn vị — cần quyền với mọi chi nhánh');
  const to = q.to ?? vnToday().slice(0, 7);
  const i = { from: q.from ?? `${to.slice(0, 4)}-01`, to };
  const account = q.account ?? null;
  if (i.from > i.to) throw oneBlock('from', 'VALIDATION_ERROR', 'Từ tháng phải trước hoặc bằng đến tháng');
  if (addMonths(i.from, MAX_MONTHS) <= i.to) throw oneBlock('from', 'VALIDATION_ERROR', `Chỉ xem tối đa ${MAX_MONTHS} tháng một lần`);
  return ctx.data.module(async (tx) => {
    const totals = await benefitTotals(tx, i.from, i.to);
    const paid = roundMoney(totals.reduce((a, t) => a + t.posted, 0));
    const pending = roundMoney(totals.reduce((a, t) => a + t.pending, 0));
    if (!account) return { ...i, account, months: [], receipts: [], received: null, paid, pending, diff: null };
    const receipts = await receiptsOn(tx, account, `${i.from}-01`, lastDayOf(i.to));
    const received = new Map<string, number>();
    for (const r of receipts) received.set(r.postingDate.slice(0, 7), (received.get(r.postingDate.slice(0, 7)) ?? 0) + r.amount);
    const months = benefitRecon(i.from, i.to, received, new Map(totals.map((t) => [t.month, t.posted])));
    return { ...i, account, months, receipts, received: roundMoney(months.reduce((a, m) => a + m.received, 0)), paid, pending, diff: months.at(-1)!.running };
  });
}

export type TraThayInput = {
  id?: string; employeeId: string; kind: BenefitKind; decisionNo: string; decisionDate: string; days?: number | null; amount: number; payPeriod: string;
  note?: string; rowVersion?: number;
};

// [2026-12-22 09:15 AM khanhtd] PHASE-044 — nhập Excel C70a-HD: lưu trong giao dịch có sẵn, dùng chung cho form và nhập Excel (đóng góp)
/** Lưu một dòng trợ cấp trong giao dịch có sẵn (form, nhập Excel); trả id dòng. Cùng luật: kỳ đã ghi sổ, trùng quyết định, phạm vi chi nhánh. */
export async function luuTraThayTx(ctx: ActionContext, tx: Tx, i: TraThayInput): Promise<string> {
  const v: BenefitValues = {
    kind: i.kind, decisionNo: i.decisionNo.trim(), decisionDate: i.decisionDate, days: i.days ?? null, amount: i.amount, payPeriod: i.payPeriod, note: (i.note ?? '').trim(),
  };
  if (!v.decisionNo) throw oneBlock('decisionNo', 'VALIDATION_ERROR', 'Nhập số quyết định / danh sách BHXH duyệt');
  const e = await getEmployee(tx, i.employeeId);
  if (!e) throw Errors.notFound(`nhân viên ${i.employeeId}`);
  assertBranch(ctx, e.branch_code);
  if (!i.id) {
    await assertNotPosted(tx, v.payPeriod, e.branch_code);
    await assertNoDup(tx, e.id, v, null);
    return insertBenefit(tx, ctx.tenant.id, e.id, e.branch_code, v, ctx.actor.id);
  }
  const old = await getBenefit(tx, i.id, true);
  if (!old || old.employee_id !== e.id) throw Errors.notFound(`trợ cấp ${i.id}`);
  if (old.status !== 'active') throw Errors.conflict('Dòng trợ cấp đã huỷ — không sửa được', { cause: 'state' });
  await assertNotPosted(tx, old.pay_period, old.branch_code);
  await assertNotPosted(tx, v.payPeriod, old.branch_code);
  await assertNoDup(tx, e.id, v, old.id);
  if (i.rowVersion === undefined) throw oneBlock('rowVersion', 'VALIDATION_ERROR', 'Thiếu phiên bản bản ghi — tải lại rồi sửa');
  if (!(await updateBenefit(tx, old.id, i.rowVersion, v, ctx.actor.id))) throw Errors.conflict('Dòng trợ cấp vừa được người khác sửa — tải lại', { cause: 'version' });
  return old.id;
}

export async function luuTraThay(ctx: ActionContext, i: TraThayInput) {
  const id = await ctx.data.module((tx) => luuTraThayTx(ctx, tx, i));
  return xemTraThay(ctx, id);
}

export async function huyTraThay(ctx: ActionContext, i: { id: string; reason: string; rowVersion: number }) {
  const reason = i.reason.trim();
  if (!reason) throw oneBlock('reason', 'VALIDATION_ERROR', 'Ghi lý do huỷ dòng trợ cấp');
  await ctx.data.module(async (tx) => {
    const old = await getBenefit(tx, i.id, true);
    if (!old) throw Errors.notFound(`trợ cấp ${i.id}`);
    assertBranch(ctx, old.branch_code);
    if (old.status !== 'active') throw Errors.conflict('Dòng trợ cấp đã huỷ', { cause: 'state' });
    await assertNotPosted(tx, old.pay_period, old.branch_code);
    if (!(await cancelBenefit(tx, old.id, i.rowVersion, reason, ctx.actor.id))) throw Errors.conflict('Dòng trợ cấp vừa được người khác sửa — tải lại', { cause: 'version' });
  });
  return xemTraThay(ctx, i.id);
}

export async function xemTraThay(ctx: ActionContext, id: string) {
  return ctx.data.module(async (tx) => {
    const b = await getBenefit(tx, id);
    if (!b) throw Errors.notFound(`trợ cấp ${id}`);
    assertBranch(ctx, b.branch_code);
    return toBenefit(b);
  });
}

export type BenefitSettings = { reason: string | null; remitInsurance: string | null };

/**
 * Ghi sổ bảng lương tháng: phiếu trợ cấp của (kỳ, chi nhánh). Chặn khi có dòng mà chưa khai lý do, hoặc người hưởng không có trong bảng.
 * Gọi trong ctx.data.module của ghiSo; phiếu gửi sổ ngoài khối đó, cùng giao dịch của runtime.
 */
export async function benefitDocs(tx: Tx, run: { period: string; branch_code: string }, inRun: Set<string>, s: BenefitSettings, docDate: string) {
  const rows = await activeBenefits(tx, run.period, run.branch_code);
  if (!rows.length) return { rows, docs: [] };
  if (!s.reason) {
    throw oneBlock('settings.reasonBhxhBenefit', 'NS_BHXH_TT_REASON', `Kỳ ${run.period} có ${rows.length} dòng trợ cấp BHXH trả thay lương mà chưa khai lý do "Trợ cấp BHXH trả thay lương" (Nợ 3383 / Có 334) — khai ở Cài đặt nhân sự – lương (NSU09)`);
  }
  const out = rows.filter((b) => !inRun.has(b.employee_id));
  if (out.length) {
    throw oneBlock('benefits', 'NS_BHXH_TT_NOT_IN_RUN', `${out.map((b) => b.employee_code).join(', ')} có trợ cấp BHXH trả thay kỳ ${run.period} nhưng không có trong bảng lương — thêm người vào bảng, hoặc đổi kỳ trả của dòng trợ cấp (NSU17)`);
  }
  const docs = rows.map((b) => buildPaymentDoc({
    docKey: benefitDocKey(b.id), docNo: benefitDocNo(b), branchCode: b.branch_code, payDate: docDate, reasonCode: s.reason!, amount: Number(b.amount),
    version: b.ledger_version + 1, employee: { code: b.employee_code, name: b.employee_name }, partnerCode: s.remitInsurance,
    description: `BHXH trả thay lương — trợ cấp ${BENEFIT_KIND[b.kind]} QĐ ${b.decision_no}, ${b.employee_code}, kỳ ${b.pay_period}`,
  }));
  return { rows, docs };
}
