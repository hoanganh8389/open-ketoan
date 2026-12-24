/**
 * Đợt thưởng, lương tháng 13, trích trước (PHASE-044 B8, S044-10; §10 bản mô tả nghiệp vụ).
 *
 * - Đợt thưởng là một bảng trong payroll_runs (kind = 'bonus'): lập → nhập số thưởng từng người → tính → gửi duyệt → duyệt (phân tách nhiệm vụ)
 *   → ghi sổ (chứng từ payroll, không BH: Nợ chi phí theo nhóm / Có 334, Nợ 334 / Có 3335) → chi, nộp thuế ở NSU05. Luồng duyệt / ghi sổ
 *   dùng chung duyet-luong.ts; các action thưởng gác bằng quyền nhan-su:thuong-*.
 * - Thuế: thuế tháng trên tổng thu nhập của tháng chi trừ số đã khấu trừ ở bảng khác cùng tháng (domain/thuong.ts applyMonthTax).
 *   Thưởng không tính thuế: năm loại kế toán trưởng trả lời 2026-12-11 (exempt_category).
 * - Lương 13 / thưởng Tết có trích trước: phiếu trích trước hằng tháng (manual_journal theo lý do reason_accrual_13, Nợ chi phí / Có 335);
 *   ghi sổ đợt thưởng thì hoàn nhập phần đã trích còn lại (reason_release_13, Nợ 335 / Có chi phí). Chi phí cả năm = số thưởng thực chi.
 * - Ghi sổ đợt thưởng: manual_journal mỗi nhân viên một phiếu (lý do reason_bonus Nợ chi phí / Có 33411; reason_bonus_pit Nợ 33411 / Có 3335) — Kernel chỉ
 *   nhận một chứng từ payroll mỗi chi nhánh × kỳ (Q044-2), bảng lương tháng đã giữ chỗ đó. Thưởng từ quỹ khen thưởng (Nợ 3531 / Có 334): khai lý do
 *   ghi nhận khác (Nợ 3531 / Có 33411) — cài đặt chung cho cả đơn vị, chưa chọn theo đợt.
 */
// [2026-12-11 01:50 PM khanhtd] PHASE-044 — B8 (S044-10): đợt thưởng, lương tháng 13, trích trước 335 (đóng góp)
import { Errors, roundMoney, type ActionContext } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { payParams, type ParamSnap } from './bang-luong.js';
import { chiTietBangLuong } from './bang-luong.js';
import { settingText } from './cai-dat.js';
import { GROSS_UP_CODE, GROSS_UP_LABEL, buildPayParams, computePay, grossUpNet, periodEnd, periodStart, type PayFinding, type PayPolicy, type PayResult } from './domain/luong.js';
import { buildPaymentDoc } from './domain/so-sach.js';
import { taxMethodOf } from './domain/thue-tncn.js';
import { commitmentsOf } from './store-qt.js';
import {
  BONUS_KINDS, NO_PRIOR, accrualDocKey, accrualDocNo, applyMonthTax, checkBonusHead, checkBonusLines, releaseDue, suggest13th,
  type BonusKind, type ExemptCategory,
} from './domain/thuong.js';
import { assertBranch, oneBlock, scopeOf, throwIfBlocked } from './service.js';
import {
  branches, dependentCounts, deleteLinesExcept, getRun, insertRun, listRuns, priorTaxOf, runLines, toRun, updateRun, upsertLine,
  type BonusValues, type RunRow, type RunStatus, type Tx,
} from './store.js';
import {
  accrualBalance, activeAccrual, bonusStaff, cancelAccrual, getAccrual, insertAccrual, listAccruals, monthlyBase, releasedRuns, setAccrualDoc, toAccrual,
} from './store-th.js';

/** Chính sách dùng khi tính đợt thưởng bằng bộ tính lương: không BH (hợp đồng coi như không đóng), không đoàn phí, không ăn ca. */
const BONUS_POLICY: PayPolicy = { unionFeePct: 0, unionFeeCapPctOfBaseRef: 0, noContribDays: 1, mealExemptMax: null, recoveryMaxPct: 100 };

type Staff = Awaited<ReturnType<typeof bonusStaff>>[number];
export type BonusLineIn = { employeeId: string; amount: number };

/** Khoảng hợp đồng của người được thưởng: lương 13 / thưởng Tết → cả năm hưởng tới hết kỳ chi; thưởng khác → kỳ chi. */
function staffRange(period: string, kind: BonusKind, year: number | null) {
  return { from: kind !== 'other' && year ? `${year}-01-01` : periodStart(period), to: periodEnd(period) };
}

function headOf(i: { title: string; basis: string; exemptCategory?: ExemptCategory | null; accrualYear?: number | null }, kind: BonusKind): BonusValues {
  return { bonusKind: kind, title: i.title.trim(), basis: i.basis.trim(), exemptCategory: i.exemptCategory ?? null, accrualYear: kind === 'other' ? null : i.accrualYear ?? null };
}

/** Tính các dòng có số thưởng > 0. Lỗi chặn trỏ `lines[k].amount` với k = vị trí nhân viên trong danh sách (thứ tự mã). */
async function computeBonus(tx: Tx, staff: Staff[], amounts: Map<string, number>, snap: ParamSnap, head: BonusValues, period: string, runId: string | null) {
  const paying = staff.filter((s) => (amounts.get(s.employee_id) ?? 0) > 0);
  const deps = await dependentCounts(tx, paying.map((s) => s.employee_id), period);
  const prior = await priorTaxOf(tx, paying.map((s) => s.employee_id), period, runId);
  const committed = await commitmentsOf(tx, paying.map((s) => s.employee_id), Number(period.slice(0, 4)));
  const blocks: PayFinding[] = [];
  const rows: { s: Staff; amount: number; result: PayResult; warnings: PayFinding[] }[] = [];
  staff.forEach((s, k) => {
    const amount = amounts.get(s.employee_id) ?? 0;
    if (!(amount > 0)) return;
    const tag = (f: PayFinding): PayFinding => ({ ...f, field: `lines[${k}].${f.field ?? 'amount'}`, title: `${s.code} ${s.full_name}: ${f.title}` });
    const p = buildPayParams(snap.values, s.wage_region, BONUS_POLICY, snap.snapshot.otExempt);
    const thuong = { code: 'THUONG', label: head.title, amount, tax: head.exemptCategory ? 'exempt' as const : 'taxable' as const };
    const payAt = (gu: number) => applyMonthTax(computePay({
      baseSalary: 0, insAllowance: 0, insured: false, standardDays: 1, paidDays: 0, unpaidDays: 0, otHours: {}, nightHours: 0, otNightHours: 0,
      items: gu > 0 ? [thuong, { code: GROSS_UP_CODE, label: GROSS_UP_LABEL, amount: gu, tax: 'taxable' }] : [thuong],
      unionMember: false, dependents: deps.get(s.employee_id) ?? 0, advance: 0, recovery: 0, otherDeductions: 0,
      taxMethod: taxMethodOf(s.tax_resident, s.contract_start, s.contract_end, s.contract_kind), casualCommitment: committed.has(s.employee_id), // B9
    }, p), prior.get(s.employee_id) ?? NO_PRIOR, p.pit);
    // [2026-12-18 03:18 PM khanhtd] PHASE-044 — G20: người lương net — khoản chi cũng là số net, quy đổi gross (Q-G20-3, chốt 18/12) (đóng góp)
    const g = s.salary_type === 'net' ? grossUpNet(payAt) : null;
    const result: PayResult = g ? { ...g.result, netContract: { target: g.target, grossUp: g.grossUp } } : payAt(0);
    blocks.push(...result.findings.filter((f) => f.level === 'block').map(tag));
    rows.push({ s, amount, result, warnings: result.findings.filter((f) => f.level === 'warn').map(tag) });
  });
  throwIfBlocked('Đợt thưởng có dòng chưa đúng — xem các ô được đánh dấu', blocks);
  const sum = (f: (r: PayResult) => number) => rows.reduce((a, x) => a + f(x.result), 0);
  const totals = {
    count: rows.length, gross: sum((r) => r.gross), employeeIns: 0, employerIns: 0, unionFee: 0, pit: sum((r) => r.pit), net: sum((r) => r.net),
    advance: 0, transfer: sum((r) => r.transfer), employerCost: sum((r) => r.gross),
  };
  return { rows, totals };
}

async function writeBonusLines(tx: Tx, tenantId: string, runId: string, rows: Awaited<ReturnType<typeof computeBonus>>['rows']) {
  await deleteLinesExcept(tx, runId, rows.map((r) => r.s.employee_id));
  for (const r of rows) {
    await upsertLine(tx, tenantId, runId, {
      employeeId: r.s.employee_id, contractId: r.s.contract_id, inputs: { employeeId: r.s.employee_id, amount: r.amount }, result: r.result, warnings: r.warnings,
      gross: r.result.gross, employeeIns: 0, employerIns: 0, unionFee: 0, pit: r.result.pit, net: r.result.net, transfer: r.result.transfer,
    });
  }
}

/** Đầu đợt thưởng: đọc + kiểm chi nhánh, loại bảng. */
async function bonusRun(ctx: ActionContext, tx: Tx, id: string, lock = false): Promise<RunRow> {
  const run = await getRun(tx, id, lock);
  if (!run || run.kind !== 'bonus') throw Errors.notFound(`đợt thưởng ${id}`);
  assertBranch(ctx, run.branch_code);
  return run;
}

// ── Action đợt thưởng ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsDotThuong(ctx: ActionContext, i: { period?: string; branchCodes?: string; status?: RunStatus }) {
  const asked = i.branchCodes ? i.branchCodes.split(',').map((s) => s.trim()).filter(Boolean) : null;
  return ctx.data.module(async (tx) => {
    const items = (await listRuns(tx, { period: i.period, status: i.status, branches: scopeOf(ctx, asked), kind: 'bonus' })).map(toRun);
    return { items, count: items.length };
  });
}

/** Đợt thưởng kèm dòng (che nhóm lương bảo mật như bảng lương), danh sách người có thể thưởng, số trích trước còn lại. */
export async function chiTietDotThuong(ctx: ActionContext, id: string) {
  const d = await chiTietBangLuong(ctx, id);
  if (d.kind !== 'bonus') throw Errors.notFound(`đợt thưởng ${id}`);
  return ctx.data.module(async (tx) => {
    const run = (await getRun(tx, id))!;
    const r = staffRange(run.period, run.bonus_kind!, run.accrual_year);
    const staff = await bonusStaff(tx, run.branch_code, r.from, r.to);
    const inRun = new Set(d.lines.map((l) => l.employeeId));
    const candidates = staff.filter((s) => !inRun.has(s.employee_id)).map((s) => ({ employeeId: s.employee_id, employeeCode: s.code, employeeName: s.full_name }));
    const accrual = run.accrual_year
      ? await (async () => {
        const b = await accrualBalance(tx, run.branch_code, run.bonus_kind!, run.accrual_year!, run.id);
        return { year: run.accrual_year, accrued: b.accrued, releasedByOthers: b.released, due: releaseDue(b.accrued, b.released) };
      })()
      : null;
    return { ...d, order: staff.map((s) => s.employee_id), candidates, accrual };
  });
}

export type LapThuongInput = {
  period: string; branchCode: string; bonusKind: BonusKind; title: string; basis: string; exemptCategory?: ExemptCategory | null; accrualYear?: number | null; note?: string;
};

/** Lập đợt thưởng nháp. Lương tháng 13: gợi ý số = Σ lương cơ bản cuối mỗi tháng có hợp đồng trong năm hưởng / 12; loại khác: 0, người lập nhập. */
export async function lapDotThuong(ctx: ActionContext, i: LapThuongInput) {
  throwIfBlocked('Đợt thưởng chưa đúng — xem các ô được đánh dấu', checkBonusHead(i));
  assertBranch(ctx, i.branchCode);
  const head = headOf(i, i.bonusKind);
  const r = staffRange(i.period, i.bonusKind, head.accrualYear);
  await ctx.data.module(async (tx) => {
    if (!(await branches(tx)).some((b) => b.code === i.branchCode)) throw oneBlock('branchCode', 'NS_NV_BRANCH_UNKNOWN', `Không có chi nhánh ${i.branchCode} trong danh mục`);
    if (!(await bonusStaff(tx, i.branchCode, r.from, r.to)).length) {
      throw oneBlock('branchCode', 'NS_BL_NO_EMPLOYEE', `Chi nhánh ${i.branchCode} không có nhân viên có hợp đồng đã duyệt từ ${r.from} đến ${r.to}`);
    }
  });
  const snap = await payParams(ctx, r.to);
  return ctx.data.module(async (tx) => {
    const staff = await bonusStaff(tx, i.branchCode, r.from, r.to);
    const amounts = new Map<string, number>();
    if (i.bonusKind === '13th') {
      const base = await monthlyBase(tx, staff.map((s) => s.employee_id), head.accrualYear!);
      // Người không cư trú không gợi ý (thuế 20% làm ở B9) — người lập tự nhập nếu thật sự thưởng
      for (const s of staff) amounts.set(s.employee_id, suggest13th((base.get(s.employee_id) ?? []).map((x) => x.base)));
    }
    const { rows, totals } = await computeBonus(tx, staff, amounts, snap, head, i.period, null);
    const id = await insertRun(tx, ctx.tenant.id, {
      period: i.period, branchCode: i.branchCode, standardDays: 1, policy: BONUS_POLICY, params: snap.snapshot, totals, note: (i.note ?? '').trim(), bonus: head,
    }, ctx.actor.id);
    await writeBonusLines(tx, ctx.tenant.id, id, rows);
    return { id };
  }).then((x) => chiTietDotThuong(ctx, x.id));
}

export type TinhThuongInput = {
  id: string; version: number; title: string; basis: string; exemptCategory?: ExemptCategory | null; accrualYear?: number | null; note?: string; lines: BonusLineIn[];
};

/** Tính lại đợt thưởng nháp: số thưởng gửi lên thay số cũ (dòng không gửi giữ số cũ; số 0 = bỏ khỏi đợt). */
export async function tinhDotThuong(ctx: ActionContext, i: TinhThuongInput) {
  const first = await ctx.data.module(async (tx) => bonusRun(ctx, tx, i.id));
  const head = headOf(i, first.bonus_kind!);
  throwIfBlocked('Đợt thưởng chưa đúng — xem các ô được đánh dấu', [
    ...checkBonusHead({ ...head, period: first.period, branchCode: first.branch_code }), ...checkBonusLines(i.lines),
  ]);
  const r = staffRange(first.period, head.bonusKind, head.accrualYear);
  const snap = await payParams(ctx, periodEnd(first.period));
  await ctx.data.module(async (tx) => {
    const run = await bonusRun(ctx, tx, i.id, true);
    if (run.status !== 'draft') throw Errors.conflict(`Đợt thưởng "${run.title}" không còn là nháp — trả lại / bỏ ghi sổ về nháp rồi mới tính lại`, { cause: 'state', status: run.status });
    if (i.version !== run.row_version) throw Errors.conflict(`Đợt thưởng "${run.title}" vừa được người khác sửa — tải lại`, { cause: 'version' });
    const staff = await bonusStaff(tx, run.branch_code, r.from, r.to);
    const known = new Set(staff.map((s) => s.employee_id));
    const stray = i.lines.findIndex((l) => !known.has(l.employeeId));
    if (stray >= 0) {
      throw oneBlock(`lines[${stray}].employeeId`, 'NS_BL_LINE_UNKNOWN', `Nhân viên ${i.lines[stray]!.employeeId} không thuộc đợt thưởng này (khác chi nhánh hoặc không có hợp đồng trong khoảng ${r.from} – ${r.to})`);
    }
    const amounts = new Map((await runLines(tx, run.id)).map((l) => [l.employee_id, Number((l.inputs as { amount?: number }).amount ?? 0)]));
    for (const l of i.lines) amounts.set(l.employeeId, l.amount);
    const { rows, totals } = await computeBonus(tx, staff, amounts, snap, head, run.period, run.id);
    const n = await updateRun(tx, run.id, i.version, { standardDays: 1, policy: BONUS_POLICY, params: snap.snapshot, totals, note: (i.note ?? run.note).trim(), bonus: head }, ctx.actor.id);
    if (!n) throw Errors.conflict(`Đợt thưởng "${run.title}" vừa được người khác sửa — tải lại`, { cause: 'version' });
    await writeBonusLines(tx, ctx.tenant.id, run.id, rows);
  });
  return chiTietDotThuong(ctx, i.id);
}

/** Chi nhánh của đợt thưởng cho `branchOf`. */
export async function branchOfBonus(tx: Tx, id: string): Promise<string | undefined> {
  const r = await getRun(tx, id);
  return r?.kind === 'bonus' ? r.branch_code : undefined;
}

// ── Trích trước ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsTrichTruoc(ctx: ActionContext, i: { year?: number; branchCodes?: string; all?: boolean }) {
  const asked = i.branchCodes ? i.branchCodes.split(',').map((s) => s.trim()).filter(Boolean) : null;
  return ctx.data.module(async (tx) => {
    const items = (await listAccruals(tx, { year: i.year, branches: scopeOf(ctx, asked), all: i.all })).map(toAccrual);
    return { items, count: items.length };
  });
}

/** Gợi ý số trích lương 13 của kỳ: Σ lương cơ bản (hợp đồng còn hiệu lực ngày cuối kỳ) / 12. */
export async function goiYTrichTruoc(ctx: ActionContext, i: { period: string; branchCode: string }) {
  assertBranch(ctx, i.branchCode);
  return ctx.data.module(async (tx) => {
    const staff = await bonusStaff(tx, i.branchCode, periodEnd(i.period), periodEnd(i.period));
    const year = Number(i.period.slice(0, 4));
    const base = await monthlyBase(tx, staff.map((s) => s.employee_id), year);
    const month = Number(i.period.slice(5, 7));
    let total = 0;
    for (const s of staff) total += (base.get(s.employee_id) ?? []).find((x) => x.month === month)?.base ?? 0;
    return { period: i.period, branchCode: i.branchCode, count: staff.length, suggested13th: roundMoney(total / 12) };
  });
}

export type TrichTruocInput = { period: string; branchCode: string; bonusKind: 'tet' | '13th'; amount: number; basis?: string; reasonCode?: string };

/** Lập phiếu trích trước một kỳ × chi nhánh × loại, gửi sổ ngay (manual_journal theo lý do). Mỗi kỳ × chi nhánh × loại một phiếu còn hiệu lực. */
export async function lapTrichTruoc(ctx: ActionContext, i: TrichTruocInput) {
  assertBranch(ctx, i.branchCode);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(i.period)) throw oneBlock('period', 'NS_BL_PERIOD', 'Kỳ trích không đúng dạng YYYY-MM');
  if (!(i.amount > 0)) throw oneBlock('amount', 'NS_TH_AMOUNT', 'Số trích phải lớn hơn 0');
  const reason = i.reasonCode?.trim() || (await settingText(ctx, 'reasonAccrual13'));
  if (!reason) {
    throw oneBlock('reasonCode', 'NS_TH_ACCRUAL_REASON', 'Chưa khai lý do trích trước (Nợ chi phí lương / Có 335) — khai ở Cài đặt nhân sự – lương (NSU09) hoặc chọn lý do trên phiếu');
  }
  const year = Number(i.period.slice(0, 4));
  const partner335 = await settingText(ctx, 'accrualPartner');
  const { id, doc } = await ctx.data.module(async (tx) => {
    if (!(await branches(tx)).some((b) => b.code === i.branchCode)) throw oneBlock('branchCode', 'NS_NV_BRANCH_UNKNOWN', `Không có chi nhánh ${i.branchCode} trong danh mục`);
    const dup = await activeAccrual(tx, i.period, i.branchCode, i.bonusKind);
    if (dup) {
      throw Errors.conflict(`Kỳ ${i.period} chi nhánh ${i.branchCode} đã có phiếu trích trước ${BONUS_KINDS[i.bonusKind]} (${dup.doc_no}) — huỷ phiếu đó rồi lập lại`,
        { findings: [{ field: 'period', code: 'NS_TH_ACCRUAL_EXISTS', title: 'Kỳ này đã trích trước', level: 'block' }] });
    }
    if (await releasedRuns(tx, i.branchCode, i.bonusKind, year)) {
      throw oneBlock('period', 'NS_TH_ACCRUAL_RELEASED', `${BONUS_KINDS[i.bonusKind]} năm ${year} của chi nhánh ${i.branchCode} đã chi và hoàn nhập — không trích thêm cho năm đó`);
    }
    const id = await insertAccrual(tx, ctx.tenant.id, {
      period: i.period, branchCode: i.branchCode, bonusKind: i.bonusKind, accrualYear: year, amount: i.amount, basis: (i.basis ?? '').trim(), reasonCode: reason,
    }, ctx.actor.id);
    const doc = buildPaymentDoc({
      docKey: accrualDocKey(id), docNo: accrualDocNo(i.period, i.branchCode, i.bonusKind), branchCode: i.branchCode, payDate: periodEnd(i.period),
      reasonCode: reason, amount: i.amount, description: `Trích trước ${BONUS_KINDS[i.bonusKind]} kỳ ${i.period} — chi nhánh ${i.branchCode}`, partnerCode: partner335,
    });
    return { id, doc };
  });
  const res = await ctx.port(LEDGER).submit(doc);
  if (res.status === 'error') {
    throw Errors.validation(`Sổ không nhận phiếu trích trước: ${res.error?.message ?? 'lỗi định khoản'} — kiểm lý do ở ACC18 (loại journal, Nợ chi phí / Có 335); 335 bắt buộc đối tượng thì khai "Đối tượng ghi kèm 335" ở NSU09`,
      { findings: [{ field: 'reasonCode', code: res.error?.code ?? 'NS_SO_REJECTED', title: res.error?.message ?? 'Sổ không nhận phiếu trích trước', level: 'block' }] });
  }
  return ctx.data.module(async (tx) => {
    await setAccrualDoc(tx, id, doc.docKey, doc.docNo, res.status);
    return toAccrual((await getAccrual(tx, id))!);
  });
}

/** Huỷ phiếu trích trước (đảo bút toán). Năm đó đã có đợt thưởng ghi sổ hoàn nhập thì chặn: bỏ ghi sổ đợt thưởng trước. */
export async function huyTrichTruoc(ctx: ActionContext, i: { id: string; reason: string }) {
  const a = await ctx.data.module(async (tx) => {
    const a = await getAccrual(tx, i.id, true);
    if (!a) throw Errors.notFound(`phiếu trích trước ${i.id}`);
    assertBranch(ctx, a.branch_code);
    if (a.status !== 'active') throw Errors.conflict('Phiếu trích trước đã huỷ', { cause: 'state' });
    if (await releasedRuns(tx, a.branch_code, a.bonus_kind, a.accrual_year)) {
      throw oneBlock('id', 'NS_TH_ACCRUAL_RELEASED', `${BONUS_KINDS[a.bonus_kind]} năm ${a.accrual_year} đã ghi sổ đợt thưởng và hoàn nhập — bỏ ghi sổ đợt thưởng trước, hoặc điều chỉnh bằng phiếu kế toán`);
    }
    return a;
  });
  const res = await ctx.port(LEDGER).cancel(a.doc_key, i.reason);
  return ctx.data.module(async (tx) => {
    await cancelAccrual(tx, a.id, i.reason, res.cancelled ? 'cancelled' : res.requested ? 'cancel_requested' : a.ledger_status, ctx.actor.id);
    return toAccrual((await getAccrual(tx, a.id))!);
  });
}

export async function branchOfAccrual(tx: Tx, id: string): Promise<string | undefined> {
  return (await getAccrual(tx, id))?.branch_code;
}
