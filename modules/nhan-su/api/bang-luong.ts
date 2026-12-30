/**
 * Bảng lương tính thử (PHASE-044 B2, S044-4): lập bảng lương một kỳ × một chi nhánh, nhập công / làm thêm / khoản khoán / tạm ứng, tính lại, huỷ.
 * Chưa ghi sổ, chưa duyệt (B3–B4). Không viết số tài khoản, không gọi ledger.
 *
 * - Tham số pháp lý đọc ở thư viện vn.tham-so-phap-ly tại NGÀY CUỐI KỲ, ngoài khối ctx.data.module (vai trò mod_nhan_su_rw không đọc được cấu hình thư viện).
 *   Thiếu mã nào thì chặn NS_LIB_PARAM_MISSING, không lấy mặc định. Mã đã dùng + phiên bản lưu vào payroll_runs.params.
 * - Chính sách đơn vị chưa có ở thư viện (đoàn phí, ngưỡng ngày không đóng BH, mức miễn ăn ca, trần thu hồi): người lập nhập (00 §8.3).
 * - Nhân viên vào bảng: hồ sơ đang dùng của chi nhánh, có hợp đồng đã duyệt giao với kỳ. Lương, phụ cấp, đóng bảo hiểm lấy từ hợp đồng;
 *   đoàn viên, cư trú, người phụ thuộc lấy từ hồ sơ tại lúc tính. Tính lại là tính lại cả bảng với dữ liệu hiện hành.
 * - Có bảng công ĐÃ CHỐT của kỳ × chi nhánh (B6): công chuẩn, công hưởng lương / không lương, giờ làm thêm, giờ đêm lấy từ bảng công;
 *   các ô đó gửi lên bị bỏ qua. Bảng công chưa chốt: vẫn tính thử với công nhập tay, nhưng không gửi duyệt được. Không có bảng công: nhập tay như B2.
 * - Q044-6 (kế toán trưởng 2026-12-16): chỉ miễn thuế phần tiền làm thêm trả cao hơn giờ thường; cài đặt bizcity.nhan_su.pit_ot_exempt = 'library'
 *   thì theo cờ TNCN_MIEN_LAM_THEM_BAN_DEM của thư viện. Cách đã dùng lưu ở params.otExempt của bảng.
 * - Kế toán trưởng 2026-12-11: chỉ miễn thuế phần giờ làm thêm trong giới hạn BLLĐ — ngày (từ bảng công đã chốt), tháng, năm (cộng bảng lương các kỳ trước);
 *   người vào / nghỉ giữa tháng đóng BH khi công hưởng lương ≥ ngưỡng của chính sách (14).
 */
// [2026-12-11 11:00 AM khanhtd] PHASE-044 — giới hạn làm thêm ngày / năm cho miễn thuế; tháng vào / nghỉ giữa chừng đóng BH theo công hưởng lương (đóng góp)
// [2026-12-09 11:05 AM khanhtd] PHASE-044 — B2 (S044-4): service bảng lương tính thử — lập, tính lại, huỷ, xem (đóng góp)
// [2026-12-14 05:05 PM khanhtd] PHASE-044 — B11 (S044-13): khoản NANG_SUAT_CH lấy từ quỹ năng suất đã duyệt của kỳ (mọi cửa hàng nhân viên được chia), không nhập tay
// [2026-12-11 02:10 PM khanhtd] PHASE-044 — B8 (Q044-7): thuế tháng gộp với đợt thưởng / bảng khác cùng kỳ đã gửi duyệt; danh sách lọc theo loại bảng (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import {
  GROSS_UP_CODE, GROSS_UP_LABEL, PAY_PARAM_CODES, buildPayParams, checkRunInput, computePay, grossUpNet, periodEnd, periodStart,
  type FixedItem, type PayFinding, type PayParamCode, type PayPolicy, type PayResult,
} from './domain/luong.js';
import { LIB, P, assertBranch, oneBlock, scopeOf, throwIfBlocked } from './service.js';
import { attendanceFor } from './cham-cong.js';
import { advancesOf } from './store-chi.js';
import { NO_PRIOR, applyMonthTax, type PriorTax } from './domain/thuong.js';
import { taxMethodOf } from './domain/thue-tncn.js';
import { commitmentsOf } from './store-qt.js';
import { approvedProdPay } from './store-ns.js';
import { costSplitNotes } from './chia-luong.js';
import { runSplits } from './store-chia.js';
import { activeBenefits, benefitsOfRun } from './store-tt.js';
import { PROD_ITEM } from './domain/nang-suat.js';
import { RUN_FLOW, planStep, runDoc, runSubject } from './quy-trinh.js';
import { costSplitMinHours, otExemptMode, type OtExemptMode } from './cai-dat.js';
import { prepareAdjustments, withAdjustmentItems } from './truy-linh.js';
import type { Adjustment, BackIns } from './domain/truy-linh.js';
import {
  branches, cancelRun, confidentialIds, deleteLinesExcept, dependentCounts, getRun, insertRun, listRuns, openRun, otHoursYtd, payrollStaff, priorTaxOf, runLines, setRunTimesheet, toRun,
  updateRun, upsertLine, type RunKind, type RunStatus, type Tx, postingLines
} from './store.js';

/** Đầu vào kỳ của một nhân viên (màn nhập; mặc định đủ công, không làm thêm, không khoản khác). */
export type LineInput = {
  employeeId: string;
  paidDays: number; unpaidDays: number; holidayDays?: number;
  /** Người lập đã gửi công của người này (Tính lại); trống = công mặc định đủ tháng lúc lập bảng — chưa đủ căn cứ tạm ứng. */
  daysEntered?: boolean;
  otWeekday: number; otWeekend: number; otHoliday: number; nightHours: number; otNightHours: number;
  /** Giờ làm thêm trong giới hạn ngày — chỉ có khi lấy từ bảng công đã chốt; nhập tay thì coi như trong giới hạn. */
  otEligWeekday?: number; otEligWeekend?: number; otEligHoliday?: number;
  items: FixedItem[];
  advance: number; recovery: number; otherDeductions: number;
  /** G17: truy lĩnh (+) / truy thu (−) có kỳ gốc; đổi thành khoản TRUY_LINH / TRUY_THU khi tính. */
  adjustments?: Adjustment[];
};

type Staff = Awaited<ReturnType<typeof payrollStaff>>[number];
export type ParamSnap = { values: Record<PayParamCode, number>; snapshot: { library: string; libraryVersion: string; at: string; params: Record<string, number>; otExempt: OtExemptMode; splitMinHours: number } };

/** Đọc toàn bộ tham số bộ tính tại ngày `at`. Gọi NGOÀI ctx.data.module. */
export async function payParams(ctx: ActionContext, at: string): Promise<ParamSnap> {
  const values = {} as Record<PayParamCode, number>;
  let version = '';
  for (const code of PAY_PARAM_CODES) {
    const r = await ctx.libraries.validate('vn.tham-so-phap-ly', code, { at, field: 'nhan-su.bang-luong#period' });
    const v = r?.value;
    if (!r || typeof v !== 'number' || !Number.isFinite(v)) {
      throw oneBlock('period', 'NS_LIB_PARAM_MISSING', `Thư viện ${LIB} chưa có giá trị ${code} tại ngày ${at} — kiểm tra ở Kho thư viện (HT14)`);
    }
    values[code] = v;
    version = r.library.version;
  }
  // [2026-12-16 08:49 AM khanhtd] PHASE-044 — Q044-6 kế toán trưởng chốt 2026-12-16: chỉ miễn thuế phần tiền làm thêm trả cao hơn giờ thường: đọc cài đặt cùng lúc với thư viện, lưu vào căn cứ của bảng (đóng góp)
  return { values, snapshot: { library: LIB, libraryVersion: version, at, params: { ...values }, otExempt: await otExemptMode(ctx), splitMinHours: await costSplitMinHours(ctx) } };
}

const defaultInput = (employeeId: string, standardDays: number): LineInput => ({
  employeeId, paidDays: standardDays, unpaidDays: 0, otWeekday: 0, otWeekend: 0, otHoliday: 0, nightHours: 0, otNightHours: 0,
  items: [], advance: 0, recovery: 0, otherDeductions: 0,
});

/**
 * Tính một dòng. Lỗi chặn mang `field` dạng `lines[k].<ô>` để màn tô đúng ô của đúng dòng.
 * Tạm ứng trừ lương = tạm ứng nhập tay (đã chi ngoài module, Nợ 334) + phiếu tạm ứng lương của module trong kỳ (B5).
 */
// [2026-12-11 10:50 AM khanhtd] PHASE-044 — B5 (S044-7): cộng phiếu tạm ứng đã chi trong kỳ vào khoản tạm ứng trừ lương (đóng góp)
function computeLine(k: number, s: Staff, inp: LineInput, snap: ParamSnap, policy: PayPolicy, standardDays: number, dependents: number, recordedAdvance: number,
  ctxLine: { otYearUsed: number; partialMonth: boolean; prior: PriorTax; commitment: boolean; backIns?: BackIns[]; extra?: PayFinding[] }) {
  const findings: PayFinding[] = [...(ctxLine.extra ?? [])];
  const params = buildPayParams(snap.values, s.wage_region, policy, snap.snapshot.otExempt);
  const payAt = (items: FixedItem[], insSalary?: number) => computePay({
    baseSalary: Number(s.base_salary), insAllowance: Number(s.ins_allowance), insured: s.insured && s.contract_kind !== 'probation', insSalary, // F1 (R35): HĐ thử việc riêng không đóng BH, kể cả HĐ cũ đã tích
    standardDays, paidDays: inp.paidDays, unpaidDays: inp.unpaidDays, holidayDays: inp.holidayDays ?? 0,
    otHours: { weekday: inp.otWeekday, weekend: inp.otWeekend, holiday: inp.otHoliday }, nightHours: inp.nightHours, otNightHours: inp.otNightHours,
    otEligibleHours: inp.otEligWeekday === undefined ? undefined : { weekday: inp.otEligWeekday, weekend: inp.otEligWeekend ?? 0, holiday: inp.otEligHoliday ?? 0 },
    otYearUsed: ctxLine.otYearUsed, partialMonth: ctxLine.partialMonth,
    items, unionMember: s.union_member, dependents, advance: inp.advance + recordedAdvance, recovery: inp.recovery, otherDeductions: inp.otherDeductions,
    taxMethod: taxMethodOf(s.tax_resident, s.contract_start, s.contract_end, s.contract_kind), casualCommitment: ctxLine.commitment, // B9: không cư trú, vãng lai
    backIns: ctxLine.backIns,
  }, params);
  // tháng đã có đợt thưởng gửi duyệt trước: thuế trên tổng tháng (Q044-7)
  // [2026-12-18 03:18 PM khanhtd] PHASE-044 — G20: hợp đồng lương net → quy đổi gross, DN chịu thay BH người lao động và thuế (NT-NS-014) (đóng góp)
  let result: PayResult;
  if (s.salary_type === 'net') {
    const ins = Number(s.ins_salary ?? 0);
    const g = grossUpNet((gu) => applyMonthTax(payAt(gu > 0 ? [...inp.items, { code: GROSS_UP_CODE, label: GROSS_UP_LABEL, amount: gu, tax: 'taxable' }] : inp.items, ins), ctxLine.prior, params.pit));
    result = { ...g.result, netContract: { target: g.target, grossUp: g.grossUp } };
  } else {
    result = applyMonthTax(payAt(inp.items), ctxLine.prior, params.pit);
  }
  // [2026-12-21 08:20 PM khanhtd] PHASE-044 — G17 / NT-NS-003: lưu vùng lương lúc tính để truy đóng sau này dùng đúng trần BHTN của tháng gốc (đóng góp)
  result = { ...result, wageRegion: s.wage_region };
  findings.push(...result.findings);
  const tag = (f: PayFinding): PayFinding => ({
    ...f, field: `lines[${k}].${f.field ?? 'net'}`, title: `${s.code} ${s.full_name}: ${f.title}`,
  });
  return { result, blocks: findings.filter((f) => f.level === 'block').map(tag), warnings: findings.filter((f) => f.level === 'warn').map(tag) };
}

/**
 * Khoản NANG_SUAT_CH chỉ đến từ quỹ năng suất đã duyệt (B11): bỏ số của lần tính trước, thêm số của các quỹ đã duyệt của kỳ.
 * Cột nhập tay "Năng suất, hoa hồng" (NANG_SUAT) giữ nguyên — năng suất / hoa hồng cá nhân không qua quỹ.
 */
export function withProdItem(items: FixedItem[], prod: { amount: number; branches: string[] } | undefined): FixedItem[] {
  const rest = items.filter((it) => it.code !== PROD_ITEM);
  return prod && prod.amount > 0 ? [...rest, { code: PROD_ITEM, label: `Lương năng suất (quỹ ${prod.branches.join(', ')})`, amount: prod.amount, tax: 'taxable' }] : rest;
}

type Computed = { s: Staff; input: LineInput; result: PayResult; warnings: PayFinding[] };

function totalsOf(rows: Computed[]) {
  const sum = (f: (r: PayResult) => number) => rows.reduce((a, x) => a + f(x.result), 0);
  return {
    count: rows.length, gross: sum((r) => r.gross), employeeIns: sum((r) => r.employeeIns.total), employerIns: sum((r) => r.employerIns.total),
    unionFee: sum((r) => r.unionFee), pit: sum((r) => r.pit), net: sum((r) => r.net), advance: sum((r) => r.advance), transfer: sum((r) => r.transfer),
    employerCost: sum((r) => r.employerCost),
  };
}

type Att = Awaited<ReturnType<typeof attendanceFor>>;

/**
 * Công chuẩn dùng để tính: bảng công đã chốt thắng số người lập nhập. Trả cả bảng công để ghi vào bảng lương.
 */
// [2026-12-12 10:35 AM khanhtd] PHASE-044 — B6 (S044-8): lấy công chuẩn, công, làm thêm, giờ đêm từ bảng công đã chốt (đóng góp)
function standardOf(att: Att, asked: number): number {
  return att?.state === 'closed' ? Number(att.timesheet.standard_days) : asked;
}

/** Tính cả bảng; có lỗi chặn ở dòng nào thì chặn cả lần ghi (bảng nháp không chứa dòng sai). */
async function computeAll(tx: Tx, staff: Staff[], inputs: Map<string, LineInput>, snap: ParamSnap, policy: PayPolicy, standardDays: number, period: string, branchCode: string, att: Att,
  runId: string | null) {
  const deps = await dependentCounts(tx, staff.map((s) => s.employee_id), period);
  const adv = await advancesOf(tx, period, branchCode);
  const ytd = await otHoursYtd(tx, staff.map((s) => s.employee_id), period);
  const prior = await priorTaxOf(tx, staff.map((s) => s.employee_id), period, runId);
  const committed = await commitmentsOf(tx, staff.map((s) => s.employee_id), Number(period.slice(0, 4)));
  const prod = await approvedProdPay(tx, period, staff.map((s) => s.employee_id));
  // [2026-12-17 11:14 AM khanhtd] PHASE-044 — G17: dòng truy lĩnh / truy thu kiểm kỳ gốc đã khoá, truy đóng BH theo bảng gốc (đóng góp)
  const adj = await prepareAdjustments(tx, period, staff.map((s) => ({
    employeeId: s.employee_id, wageRegion: s.wage_region, adjustments: inputs.get(s.employee_id)?.adjustments ?? [],
  })));
  const from = periodStart(period); const to = periodEnd(period);
  const rows: Computed[] = [];
  const blocks: PayFinding[] = [];
  staff.forEach((s, k) => {
    let input = inputs.get(s.employee_id) ?? defaultInput(s.employee_id, standardDays);
    // Giới hạn ngày chỉ biết từ bảng công đã chốt; nhập tay thì bỏ số cũ
    input = { ...input, otEligWeekday: undefined, otEligWeekend: undefined, otEligHoliday: undefined };
    if (att?.state === 'closed') {
      const a = att.byEmp.get(s.employee_id);
      if (!a) {
        blocks.push({ field: `lines[${k}].paidDays`, code: 'NS_BL_TIMESHEET_MISSING_EMP', level: 'block',
          title: `${s.code} ${s.full_name}: không có trong bảng công đã chốt kỳ ${period} — mở lại công, cập nhật nhân viên rồi chốt lại` });
        return;
      }
      input = { ...input, paidDays: a.paidDays, unpaidDays: a.unpaidDays, holidayDays: a.holidayDays, otWeekday: a.otWeekday, otWeekend: a.otWeekend, otHoliday: a.otHoliday,
        nightHours: a.nightHours, otNightHours: a.otNightHours, otEligWeekday: a.otEligWeekday, otEligWeekend: a.otEligWeekend, otEligHoliday: a.otEligHoliday };
    }
    const a = adj.get(s.employee_id);
    input = { ...input, items: withAdjustmentItems(withProdItem(input.items, prod.get(s.employee_id)), a) };
    const c = computeLine(k, s, input, snap, policy, standardDays, deps.get(s.employee_id) ?? 0, adv.get(s.employee_id) ?? 0,
      { otYearUsed: ytd.get(s.employee_id) ?? 0, partialMonth: s.cover_from > from || s.cover_to < to, prior: prior.get(s.employee_id) ?? NO_PRIOR, commitment: committed.has(s.employee_id),
        backIns: a?.backIns, extra: a ? [...a.blocks, ...a.warnings] : undefined });
    blocks.push(...c.blocks);
    rows.push({ s, input, result: c.result, warnings: c.warnings });
  });
  throwIfBlocked('Bảng lương có dòng chưa đúng — xem các ô được đánh dấu', blocks);
  return rows;
}

async function writeLines(tx: Tx, tenantId: string, runId: string, rows: Computed[]) {
  await deleteLinesExcept(tx, runId, rows.map((r) => r.s.employee_id));
  for (const r of rows) {
    await upsertLine(tx, tenantId, runId, {
      employeeId: r.s.employee_id, contractId: r.s.contract_id, inputs: r.input, result: r.result, warnings: r.warnings,
      gross: r.result.gross, employeeIns: r.result.employeeIns.total, employerIns: r.result.employerIns.total, unionFee: r.result.unionFee,
      pit: r.result.pit, net: r.result.net, transfer: r.result.transfer,
    });
  }
}

/**
 * Bảng lương kèm dòng. Nhóm lương bảo mật (hồ sơ confidential, 00 §8.1 B4): người không có quyền nhan-su:confidential-salary-read chỉ thấy tên,
 * không thấy đầu vào / kết quả (tổng của bảng vẫn gồm các dòng đó).
 */
// [2026-12-11 10:50 AM khanhtd] PHASE-044 — B4 (S044-6): che dòng nhóm lương bảo mật (đóng góp)
async function detail(ctx: ActionContext, tx: Tx, id: string) {
  const run = await getRun(tx, id);
  if (!run) throw Errors.notFound(`bảng lương ${id}`);
  const hidden = ctx.can(P.baoMat) ? new Set<string>() : await confidentialIds(tx, id);
  const lines = (await runLines(tx, id)).map((l) => (hidden.has(l.employee_id)
    ? { id: l.id, employeeId: l.employee_id, employeeCode: l.employee_code, employeeName: l.employee_name, contractNo: l.contract_no, inputs: null, result: null, warnings: [], masked: true }
    : { id: l.id, employeeId: l.employee_id, employeeCode: l.employee_code, employeeName: l.employee_name, contractNo: l.contract_no, inputs: l.inputs, result: l.result, warnings: l.warnings, masked: false }));
  // G19: phần chi phí chuyển sang cửa hàng được hỗ trợ — nhân viên bảo mật thì ẩn như dòng lương
  const costSplits = (await runSplits(tx, id)).filter((c) => !hidden.has(c.employee_id)).map((c) => ({
    employeeCode: c.employee_code, employeeName: c.employee_name, toBranch: c.to_branch, hours: Number(c.hours), totalHours: Number(c.total_hours), cost: Number(c.cost), amount: Number(c.amount), insAmount: Number(c.ins_amount),
  }));
  const costSplitWarnings = await costSplitNotes(tx, run, (await postingLines(tx, id)).filter((l) => !hidden.has(l.employee_id)));
  // [2026-12-21 11:09 AM khanhtd] PHASE-044 — G12 / NT-NS-006: trợ cấp BHXH trả kèm bảng, in trên phiếu lương (đóng góp)
  // Bảng đã ghi sổ: đúng các dòng đã gửi sổ cùng bảng; chưa ghi sổ: các dòng còn hiệu lực của kỳ trả. Dòng của người bảo mật ẩn như dòng lương.
  const paid = run.status === 'posted' || run.status === 'paid';
  const benefits = run.kind !== 'salary' || run.status === 'cancelled' ? [] : (paid ? await benefitsOfRun(tx, id) : await activeBenefits(tx, run.period, run.branch_code))
    .filter((b) => !hidden.has(b.employee_id)).map((b) => ({ employeeId: b.employee_id, kind: b.kind, decisionNo: b.decision_no, amount: Number(b.amount) }));
  return { ...toRun(run), lines, costSplits, costSplitWarnings, benefits };
}

// ── Action ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsBangLuong(ctx: ActionContext, i: { period?: string; branchCodes?: string; status?: RunStatus; kind?: RunKind | 'all' }) {
  const asked = i.branchCodes ? i.branchCodes.split(',').map((s) => s.trim()).filter(Boolean) : null;
  return ctx.data.module(async (tx) => {
    const items = (await listRuns(tx, { period: i.period, status: i.status, branches: scopeOf(ctx, asked), kind: i.kind })).map(toRun);
    return { items, count: items.length };
  });
}

export async function chiTietBangLuong(ctx: ActionContext, id: string) {
  return ctx.data.module(async (tx) => {
    const d = await detail(ctx, tx, id);
    assertBranch(ctx, d.branchCode);
    return d;
  });
}

export type LapInput = { period: string; branchCode: string; standardDays: number; policy: PayPolicy; note?: string };

export async function lapBangLuong(ctx: ActionContext, i: LapInput) {
  throwIfBlocked('Bảng lương chưa đúng — xem các ô được đánh dấu', checkRunInput(i));
  assertBranch(ctx, i.branchCode);
  const from = periodStart(i.period);
  const to = periodEnd(i.period);
  // Kiểm những gì không cần tham số trước (chi nhánh, bảng trùng, có nhân viên không) để báo đúng lỗi; rồi mới đọc thư viện ngoài khối module.
  await ctx.data.module(async (tx) => {
    if (!(await branches(tx)).some((b) => b.code === i.branchCode)) throw oneBlock('branchCode', 'NS_NV_BRANCH_UNKNOWN', `Không có chi nhánh ${i.branchCode} trong danh mục`);
    await assertNoOpenRun(tx, i.period, i.branchCode);
    if (!(await payrollStaff(tx, i.branchCode, from, to)).length) {
      throw oneBlock('branchCode', 'NS_BL_NO_EMPLOYEE', `Chi nhánh ${i.branchCode} không có nhân viên đang dùng có hợp đồng đã duyệt trong kỳ ${i.period}`);
    }
  });
  const snap = await payParams(ctx, to);
  return ctx.data.module(async (tx) => {
    await assertNoOpenRun(tx, i.period, i.branchCode); // lập song song: chỉ mục duy nhất payroll_runs_open_uq là chốt cuối
    const staff = await payrollStaff(tx, i.branchCode, from, to);
    const att = await attendanceFor(tx, i.period, i.branchCode, snap.values.GIO_LAM_VIEC_NGAY);
    const std = standardOf(att, i.standardDays);
    const rows = await computeAll(tx, staff, new Map(), snap, i.policy, std, i.period, i.branchCode, att, null);
    const id = await insertRun(tx, ctx.tenant.id, {
      period: i.period, branchCode: i.branchCode, standardDays: std, policy: i.policy, params: snap.snapshot, totals: totalsOf(rows), note: (i.note ?? '').trim(),
    }, ctx.actor.id);
    await setRunTimesheet(tx, id, att?.state === 'closed' ? att.timesheet.id : null);
    await writeLines(tx, ctx.tenant.id, id, rows);
    return detail(ctx, tx, id);
  });
}

async function assertNoOpenRun(tx: Tx, period: string, branchCode: string) {
  const open = await openRun(tx, period, branchCode);
  if (open) {
    throw Errors.conflict(`Kỳ ${period} của chi nhánh ${branchCode} đã có bảng lương — mở bảng đó để tính lại, hoặc huỷ rồi lập lại`,
      { findings: [{ field: 'period', code: 'NS_BL_EXISTS', title: `Kỳ ${period} chi nhánh ${branchCode} đã có bảng lương`, level: 'block' }], runId: open.id });
  }
}

export type TinhInput = { id: string; version: number; standardDays: number; policy: PayPolicy; note?: string; lines: LineInput[] };

/** Tính lại cả bảng nháp với đầu vào gửi lên (dòng không gửi giữ đầu vào cũ), tham số thư viện và dữ liệu hồ sơ / hợp đồng hiện hành. */
export async function tinhBangLuong(ctx: ActionContext, i: TinhInput) {
  const head = await ctx.data.module(async (tx) => getRun(tx, i.id));
  if (!head) throw Errors.notFound(`bảng lương ${i.id}`);
  assertBranch(ctx, head.branch_code);
  throwIfBlocked('Bảng lương chưa đúng — xem các ô được đánh dấu', checkRunInput({ period: head.period, standardDays: i.standardDays, policy: i.policy }));
  const snap = await payParams(ctx, periodEnd(head.period));
  return ctx.data.module(async (tx) => tinhTx(ctx, tx, i, snap));
}

/**
 * Phần ghi của Tính lại, trong giao dịch có sẵn (tham số thư viện đã đọc NGOÀI khối module): dùng chung cho nút Tính lại và nhập Excel
 * bảng lương (chạy trong SAVEPOINT; chạy thử thì cuộn lại). Dòng gửi lên mang `daysEntered` riêng thì giữ, không thì coi là đã nhập công.
 */
// [2026-12-22 04:50 PM khanhtd] PHASE-044 — nhập Excel bảng lương: tách phần ghi của Tính lại thành tinhTx để nhập Excel gọi lại, không viết bộ tính thứ hai (đóng góp)
export async function tinhTx(ctx: ActionContext, tx: Tx, i: TinhInput, snap: ParamSnap) {
  const run = await getRun(tx, i.id, true);
  if (!run) throw Errors.notFound(`bảng lương ${i.id}`);
  if (run.kind !== 'salary') throw Errors.notFound(`bảng lương ${i.id}`);
  if (run.status !== 'draft') throw Errors.conflict(`Bảng lương kỳ ${run.period} không còn là nháp (${run.status}) — trả lại / bỏ ghi sổ về nháp rồi mới tính lại`, { cause: 'state', status: run.status });
  if (i.version !== run.row_version) throw Errors.conflict(`Bảng lương kỳ ${run.period} vừa được người khác tính lại — tải lại rồi sửa tiếp`, { cause: 'version' });
  const staff = await payrollStaff(tx, run.branch_code, periodStart(run.period), periodEnd(run.period));
  const known = new Set(staff.map((s) => s.employee_id));
  const stray = i.lines.findIndex((l) => !known.has(l.employeeId));
  if (stray >= 0) {
    throw oneBlock(`lines[${stray}].employeeId`, 'NS_BL_LINE_UNKNOWN', `Nhân viên ${i.lines[stray]!.employeeId} không thuộc bảng lương này (khác chi nhánh, ngừng dùng hoặc không có hợp đồng trong kỳ)`);
  }
  const inputs = new Map((await runLines(tx, run.id)).map((l) => [l.employee_id, l.inputs as LineInput]));
  for (const l of i.lines) inputs.set(l.employeeId, { daysEntered: true, ...l });
  const att = await attendanceFor(tx, run.period, run.branch_code, snap.values.GIO_LAM_VIEC_NGAY);
  const std = standardOf(att, i.standardDays);
  const rows = await computeAll(tx, staff, inputs, snap, i.policy, std, run.period, run.branch_code, att, run.id);
  const changed = await updateRun(tx, run.id, i.version, {
    standardDays: std, policy: i.policy, params: snap.snapshot, totals: totalsOf(rows), note: (i.note ?? run.note).trim(),
  }, ctx.actor.id);
  if (!changed) throw Errors.conflict(`Bảng lương kỳ ${run.period} vừa được người khác tính lại — tải lại`, { cause: 'version' });
  await setRunTimesheet(tx, run.id, att?.state === 'closed' ? att.timesheet.id : null);
  await writeLines(tx, ctx.tenant.id, run.id, rows);
  return detail(ctx, tx, run.id);
}

export async function huyBangLuong(ctx: ActionContext, i: { id: string; version: number; reason: string; kind?: RunKind }) {
  return ctx.data.module(async (tx) => {
    const run = await getRun(tx, i.id, true);
    if (!run || run.kind !== (i.kind ?? 'salary')) throw Errors.notFound(`${{ salary: 'bảng lương', bonus: 'đợt thưởng', termination: 'bảng quyết toán nghỉ việc', contractor: 'bảng chi cộng tác viên' }[i.kind ?? 'salary']} ${i.id}`);
    assertBranch(ctx, run.branch_code);
    // [2026-12-14 03:55 PM khanhtd] PHASE-044 — Framework-First: huỷ đi Workflow lõi (chỉ bảng nháp, bắt lý do) (đóng góp)
    planStep(ctx, RUN_FLOW[run.kind], 'huy', runDoc(run), { subject: runSubject(run), reason: i.reason });
    if (!(await cancelRun(tx, i.id, i.version, i.reason, ctx.actor.id))) {
      throw Errors.conflict(`Bảng lương kỳ ${run.period} vừa được người khác sửa — tải lại`, { cause: 'version' });
    }
    return toRun((await getRun(tx, i.id))!);
  });
}

/** Chi nhánh của bảng lương cho `branchOf`. */
export async function branchOfRun(tx: Tx, id: string): Promise<string | undefined> {
  return (await getRun(tx, id))?.branch_code;
}
