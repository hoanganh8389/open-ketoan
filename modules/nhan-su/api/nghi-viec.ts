/**
 * Nghỉ việc và quyết toán nghỉ việc (PHASE-044 B10, S044-12; §11 bản mô tả nghiệp vụ).
 *
 * Hồ sơ: draft —duyệt (người khác người lập; chấm dứt hợp đồng tại ngày làm việc cuối)→ approved —đóng→ closed;  draft —huỷ→ cancelled.
 * - Luồng bàn giao: danh sách kiểm (đồng phục, chìa / mã két, thiết bị, kiểm quỹ ca cuối, tạm ứng, thu hồi quyền, báo giảm BH, trả giấy tờ).
 * - Luồng tiền: lương đến ngày nghỉ ở bảng lương tháng (đóng BH theo quy tắc 14 ngày); bảng quyết toán nghỉ việc (payroll_runs kind =
 *   termination, một dòng) cho tiền phép chưa nghỉ, trợ cấp thôi việc, bồi thường, khấu trừ thiếu hụt — gửi duyệt / duyệt / ghi sổ / bỏ ghi sổ
 *   dùng chung duyet-luong.ts; chi ở Chi lương (NSU05).
 * - Đóng hồ sơ khi: danh sách kiểm xong hết; bảng lương tháng của kỳ nghỉ đã ghi sổ; bảng quyết toán (nếu có) đã chi đủ. Đóng xong thì
 *   ngừng dùng hồ sơ nhân viên (không còn hợp đồng đang hiệu lực).
 */
// [2026-12-14 11:00 AM khanhtd] PHASE-044 — B10 (S044-12): hồ sơ nghỉ việc, danh sách kiểm, bảng quyết toán nghỉ việc (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { holidays } from './cai-dat.js';
import { chiTietBangLuong, payParams, type ParamSnap } from './bang-luong.js';
import { GROSS_UP_CODE, GROSS_UP_LABEL, buildPayParams, computePay, grossUpNet, periodEnd, type PayPolicy, type PayResult } from './domain/luong.js';
import {
  PAY_WARN_WORKDAYS, TERM_REASON, TERM_STATUS, checkSettleInput, checkTermHead, compensationOf, earliestLastDay, fullMonths, leavePayout, newChecklist,
  noticeRule, payDeadline, settleItems, severanceOf, workdaysLeft, type CheckItem, type SettleInput, type TermReason, type TermStatus,
} from './domain/nghi-viec.js';
import { balanceOf } from './domain/phep-nam.js';
import { taxMethodOf } from './domain/thue-tncn.js';
import { NO_PRIOR, applyMonthTax } from './domain/thuong.js';
import { nextDay } from './domain/chuc-vu.js';
import { assertBranch, oneBlock, scopeOf, throwIfBlocked, vnToday } from './service.js';
import { khiThoiLam } from './thoi-lam.js';
import { asEntry, entriesOf } from './store-pn.js';
import { commitmentsOf } from './store-qt.js';
import {
  contractHistory, getTermination, insertTermination, listTerminations, openTermination, patchTermination, runningContract, salaryLineOf, termRunOf,
  toTerm, updateTermination, type TermRow, type TermValues,
} from './store-nv.js';
import {
  dependentCounts, getEmployee, getRun, insertRun, priorTaxOf, runLines, setActive, setContractStatus, updateRun, upsertLine, type Tx,
} from './store.js';

/** Chính sách dùng khi tính dòng quyết toán bằng bộ tính lương: không BH, không đoàn phí, khấu trừ theo số đã có biên bản. */
const TERM_POLICY: PayPolicy = { unionFeePct: 0, unionFeeCapPctOfBaseRef: 0, noContribDays: 1, mealExemptMax: null, recoveryMaxPct: 100 };
const split = (s?: string) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : null);
const round2 = (n: number) => Math.round(n * 100) / 100;

// ── Đọc ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const view = (r: TermRow, today: string, hol: readonly string[]) => {
  const t = toTerm(r);
  const left = r.status === 'closed' || r.status === 'cancelled' ? null : workdaysLeft(today, r.pay_deadline, hol);
  return {
    ...t, reasonLabel: TERM_REASON[r.reason], statusLabel: TERM_STATUS[r.status], daysLeft: left,
    dueSoon: left !== null && left <= PAY_WARN_WORKDAYS, overdue: left !== null && left < 0,
    checklistOpen: r.checklist.filter((c) => !c.done).length,
  };
};

export async function dsNghiViec(ctx: ActionContext, i: { status?: TermStatus; from?: string; to?: string; q?: string; branchCodes?: string }) {
  const hol = await holidays(ctx); // E3: ngày lễ, Tết của đơn vị (NSU09)
  const today = vnToday();
  return ctx.data.module(async (tx) => {
    const items = (await listTerminations(tx, { branches: scopeOf(ctx, split(i.branchCodes)), status: i.status, from: i.from, to: i.to, q: i.q })).map((r) => view(r, today, hol));
    return { items, count: items.length, today };
  });
}

type ContractRow = Awaited<ReturnType<typeof contractHistory>>[number];
/** Hợp đồng dùng cho tiền quyết toán: hợp đồng bắt đầu muộn nhất không sau ngày làm việc cuối. */
const lastContract = (h: ContractRow[], lastDay: string) => [...h].reverse().find((c) => c.start_date <= lastDay) ?? null;
// [2026-12-21 08:20 PM khanhtd] PHASE-044 — G20 / NT-NS-014: kế toán chốt trợ cấp thôi việc, tiền phép, bồi thường của người lương net tính trên lương đóng bảo hiểm (đóng góp)
/** Hợp đồng lương net có lương đóng BH: mức để tính các khoản khi nghỉ việc. Hợp đồng net không đóng BH không có số này nên vẫn dùng lương net. */
const netInsSalary = (c: ContractRow) => (c.salary_type === 'net' && Number(c.ins_salary ?? 0) > 0 ? Number(c.ins_salary) : null);
const monthEnd = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); // m = 1..12

/** Gợi ý số liệu quyết toán: số ngày phép còn lại, thời gian làm việc / BHTN, lương 6 tháng liền kề, bồi thường khi nghỉ trái luật. */
async function suggestion(tx: Tx, r: TermRow, hol: readonly string[]) {
  const h = await contractHistory(tx, r.employee_id);
  const c = lastContract(h, r.last_day);
  const base = c ? netInsSalary(c) ?? Number(c.base_salary) : 0;
  // Thời gian làm việc thực tế tính từ ngày vào làm (hồ sơ) hoặc hợp đồng đầu tiên nếu sớm hơn
  const hire = (await getEmployee(tx, r.employee_id))?.hire_date ?? r.last_day;
  const serviceStart = [hire, h[0]?.start_date ?? hire].sort()[0]!;
  // Thời gian đã tham gia BHTN ước theo hợp đồng có đóng BH (dữ liệu BHXH thật chưa nối — người lập sửa theo sổ BHXH)
  const insuredMonths = h.filter((x) => x.insured && x.start_date <= r.last_day)
    .reduce((a, x) => a + fullMonths(x.start_date, !x.end_eff || x.end_eff > r.last_day ? r.last_day : x.end_eff), 0);
  const [y, m] = r.last_day.split('-').map(Number) as [number, number];
  const salaries: number[] = [];
  for (let k = 6; k >= 1; k -= 1) {
    const d = monthEnd(y, m - k); // Date.UTC tự lùi năm khi tháng ≤ 0
    const at = lastContract(h.filter((x) => !x.end_eff || x.end_eff >= d), d);
    if (at) salaries.push(netInsSalary(at) ?? Number(at.base_salary) + Number(at.ins_allowance));
  }
  const year = y;
  const entries = (await entriesOf(tx, [r.employee_id], year)).filter((e) => e.status === 'approved').map(asEntry);
  const leaveDays = Math.max(0, round2(balanceOf(entries, r.last_day).remaining));
  const salary = await salaryLineOf(tx, r.employee_id, r.last_day.slice(0, 7));
  // Công chuẩn lấy của bảng lương tháng nghỉ; chưa có bảng thì 26 (chế độ 6 ngày / tuần — Q044-8 còn chờ), người lập sửa được
  const standardDays = salary ? Number(salary.standard_days) || 26 : 26;
  const rule = c ? noticeRule(c.kind, c.start_date, c.end_eff) : null;
  const comp = r.reason === 'resign_unlawful' && rule ? compensationOf(base, standardDays, r.last_day, earliestLastDay(r.request_date, rule, hol), hol) : { shortDays: 0, amount: 0 };
  return { base, serviceStart, insuredMonths, salaries, leaveDays, standardDays, compensation: comp, salary };
}

export async function chiTietNghiViec(ctx: ActionContext, id: string) {
  const hol = await holidays(ctx); // E3: ngày lễ, Tết của đơn vị (NSU09)
  const today = vnToday();
  const out = await ctx.data.module(async (tx) => {
    const r = await getTermination(tx, id);
    if (!r) throw Errors.notFound(`hồ sơ nghỉ việc ${id}`);
    assertBranch(ctx, r.branch_code);
    const h = await contractHistory(tx, r.employee_id);
    const c = lastContract(h, r.last_day);
    const findings = checkTermHead({ reason: r.reason, requestDate: r.request_date, lastDay: r.last_day, basis: r.basis,
      contract: c ? { kind: c.kind, startDate: c.start_date, endDate: c.end_eff } : null, holidays: hol }).filter((f) => f.level === 'warn');
    const s = await suggestion(tx, r, hol);
    const salary = s.salary ? {
      runId: s.salary.run_id, status: s.salary.status, gross: Number(s.salary.gross), pit: Number(s.salary.pit), net: Number(s.salary.net),
      insured: Boolean((s.salary.result as { insSalary?: { contributes?: boolean } }).insSalary?.contributes),
    } : null;
    return { term: view(r, today, hol), findings, salary, suggest: { ...s, salary: undefined } };
  });
  const run = out.term.runId ? await chiTietBangLuong(ctx, out.term.runId) : null;
  const settleNet = run ? Number((run.totals as { net?: number }).net ?? 0) : 0;
  return { ...out.term, findings: out.findings, salary: out.salary, suggest: out.suggest, run, totalNet: (out.salary?.net ?? 0) + settleNet };
}

// ── Lập, sửa, duyệt, huỷ hồ sơ ───────────────────────────────────────────────────────────────────────────────────────────────────

export type TermInput = { employeeId: string; reason: TermReason; requestDate: string; lastDay: string; basis: string; note?: string };

/** Kiểm + dựng giá trị ghi của hồ sơ (dùng cho lập và sửa). */
async function termValues(tx: Tx, i: TermInput, exceptId: string | null, hol: readonly string[]): Promise<TermValues> {
  const e = await getEmployee(tx, i.employeeId);
  if (!e) throw oneBlock('employeeId', 'NS_NV_EMPLOYEE', `Không có hồ sơ nhân viên ${i.employeeId}`);
  const c = await runningContract(tx, e.id, i.lastDay);
  const head = { reason: i.reason, requestDate: i.requestDate, lastDay: i.lastDay, basis: i.basis,
    contract: c ? { kind: c.kind, startDate: c.start_date, endDate: c.end_date } : null, holidays: hol };
  throwIfBlocked('Hồ sơ nghỉ việc chưa đúng — xem các ô được đánh dấu', checkTermHead(head));
  const open = await openTermination(tx, e.id, exceptId);
  if (open) {
    throw Errors.conflict(`${e.code} ${e.full_name} đã có hồ sơ nghỉ việc (${TERM_STATUS[open.status].toLowerCase()}) — mở hồ sơ đó, hoặc huỷ rồi lập lại`,
      { findings: [{ field: 'employeeId', code: 'NS_NV_EXISTS', title: 'Nhân viên đã có hồ sơ nghỉ việc chưa huỷ', level: 'block' }], terminationId: open.id });
  }
  const rule = noticeRule(c!.kind, c!.start_date, c!.end_date);
  const notice = i.reason === 'resign' || i.reason === 'resign_unlawful';
  return {
    employeeId: e.id, contractId: c!.id, branchCode: e.branch_code, reason: i.reason, requestDate: i.requestDate, lastDay: i.lastDay, basis: i.basis.trim(),
    noticeRequired: notice ? rule.label : '', earliestLastDay: notice ? earliestLastDay(i.requestDate, rule, hol) : null, payDeadline: payDeadline(i.lastDay, hol),
    note: (i.note ?? '').trim(),
  };
}

export async function lapNghiViec(ctx: ActionContext, i: TermInput) {
  const hol = await holidays(ctx); // E3: ngày lễ, Tết của đơn vị (NSU09)
  const id = await ctx.data.module(async (tx) => {
    const e = await getEmployee(tx, i.employeeId);
    if (e) assertBranch(ctx, e.branch_code);
    const v = await termValues(tx, i, null, hol);
    return insertTermination(tx, ctx.tenant.id, v, newChecklist(), ctx.actor.id);
  });
  return chiTietNghiViec(ctx, id);
}

async function lockTerm(ctx: ActionContext, tx: Tx, id: string, version: number, allowed: TermStatus[], what: string): Promise<TermRow> {
  const r = await getTermination(tx, id, true);
  if (!r) throw Errors.notFound(`hồ sơ nghỉ việc ${id}`);
  assertBranch(ctx, r.branch_code);
  if (!allowed.includes(r.status)) {
    throw Errors.conflict(`Hồ sơ nghỉ việc ${r.employee_code} đang "${TERM_STATUS[r.status].toLowerCase()}" — không ${what} được`, { cause: 'state', status: r.status });
  }
  if (version !== r.row_version) throw stale(r);
  return r;
}
const stale = (r: TermRow) => Errors.conflict(`Hồ sơ nghỉ việc ${r.employee_code} vừa được người khác sửa — tải lại`, { cause: 'version' });

export async function suaNghiViec(ctx: ActionContext, i: Omit<TermInput, 'employeeId'> & { id: string; version: number }) {
  const hol = await holidays(ctx); // E3: ngày lễ, Tết của đơn vị (NSU09)
  await ctx.data.module(async (tx) => {
    const r = await lockTerm(ctx, tx, i.id, i.version, ['draft'], 'sửa');
    const v = await termValues(tx, { ...i, employeeId: r.employee_id }, r.id, hol);
    if (!(await updateTermination(tx, r.id, i.version, v, ctx.actor.id))) throw stale(r);
  });
  return chiTietNghiViec(ctx, i.id);
}

/** Duyệt hồ sơ: chấm dứt hợp đồng tại ngày làm việc cuối (lịch ca, chấm công, bảng lương sau ngày này không còn người này). */
export async function duyetNghiViec(ctx: ActionContext, i: { id: string; version: number }) {
  await ctx.data.module(async (tx) => {
    const r = await lockTerm(ctx, tx, i.id, i.version, ['draft'], 'duyệt');
    if (r.created_by === ctx.actor.id) throw Errors.forbidden('Bạn là người lập hồ sơ nghỉ việc này — người khác phải duyệt (phân tách nhiệm vụ) [NS_NV_SOD]');
    const c = await runningContract(tx, r.employee_id, r.last_day);
    if (!c || c.id !== r.contract_id) {
      throw oneBlock('lastDay', 'NS_NV_CONTRACT_CHANGED', `Hợp đồng ${r.contract_no} không còn hiệu lực / đã có hợp đồng mới — sửa hồ sơ (chọn lại ngày làm việc cuối) rồi duyệt`);
    }
    if (!(await setContractStatus(tx, c.id, c.row_version, { status: 'terminated', endedOn: r.last_day, endedReason: `${TERM_REASON[r.reason]} — ${r.basis}` }, ctx.actor.id))) {
      throw Errors.conflict(`Hợp đồng ${r.contract_no} vừa được người khác sửa — tải lại`, { cause: 'version' });
    }
    if (!(await patchTermination(tx, r.id, i.version, ['draft'], { status: 'approved', approved_by: ctx.actor.id }, ctx.actor.id))) throw stale(r);
    // [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: duyệt nghỉ việc → tài khoản chờ thu hồi quyền + khoá từ ngày sau ngày làm việc cuối (đóng góp)
    await khiThoiLam(tx, r.employee_id, nextDay(r.last_day), ctx.actor.id);
  });
  return chiTietNghiViec(ctx, i.id);
}

export async function huyNghiViec(ctx: ActionContext, i: { id: string; version: number; reason: string }) {
  await ctx.data.module(async (tx) => {
    const r = await lockTerm(ctx, tx, i.id, i.version, ['draft'], 'huỷ');
    if (!(await patchTermination(tx, r.id, i.version, ['draft'], { status: 'cancelled', cancelled_reason: i.reason.trim() }, ctx.actor.id))) throw stale(r);
  });
  return chiTietNghiViec(ctx, i.id);
}

/** Cập nhật danh sách kiểm bàn giao / thu hồi (hồ sơ nháp hoặc đã duyệt). Mục không gửi giữ nguyên. */
export async function banGiaoNghiViec(ctx: ActionContext, i: { id: string; version: number; items: { key: string; done: boolean; note?: string }[] }) {
  await ctx.data.module(async (tx) => {
    const r = await lockTerm(ctx, tx, i.id, i.version, ['draft', 'approved'], 'cập nhật bàn giao');
    const known = new Set(r.checklist.map((c) => c.key));
    const stray = i.items.findIndex((x) => !known.has(x.key));
    if (stray >= 0) throw oneBlock(`items[${stray}].key`, 'NS_NV_CHECK_UNKNOWN', `Mục bàn giao "${i.items[stray]!.key}" không có trong hồ sơ`);
    const now = new Date().toISOString();
    const by = new Map(i.items.map((x) => [x.key, x]));
    const list: CheckItem[] = r.checklist.map((c) => {
      const x = by.get(c.key);
      if (!x) return c;
      const changed = x.done !== c.done;
      return { ...c, done: x.done, note: (x.note ?? c.note).trim(), by: changed ? (x.done ? ctx.actor.id : null) : c.by, at: changed ? (x.done ? now : null) : c.at };
    });
    if (!(await patchTermination(tx, r.id, i.version, ['draft', 'approved'], { checklist: list }, ctx.actor.id))) throw stale(r);
  });
  return chiTietNghiViec(ctx, i.id);
}

/** Đóng hồ sơ: bàn giao xong, lương tháng nghỉ đã ghi sổ, quyết toán đã chi đủ. Ngừng dùng hồ sơ nhân viên khi không còn hợp đồng hiệu lực. */
export async function dongNghiViec(ctx: ActionContext, i: { id: string; version: number }) {
  await ctx.data.module(async (tx) => {
    const r = await lockTerm(ctx, tx, i.id, i.version, ['approved'], 'đóng');
    const f: { field: string; code: string; title: string; level: 'block' }[] = [];
    const open = r.checklist.filter((c) => !c.done);
    if (open.length) f.push({ field: 'checklist', code: 'NS_NV_CHECKLIST_OPEN', title: `Còn ${open.length} mục bàn giao chưa xong: ${open.map((c) => c.label).join('; ')}`, level: 'block' });
    const sal = await salaryLineOf(tx, r.employee_id, r.last_day.slice(0, 7));
    if (!sal || !['posted', 'paid'].includes(sal.status)) {
      f.push({ field: 'salary', code: 'NS_NV_SALARY_OPEN', level: 'block',
        title: `Bảng lương tháng ${r.last_day.slice(0, 7)} (lương đến ngày nghỉ) ${sal ? 'chưa ghi sổ' : 'chưa có dòng của nhân viên này'} — lập / tính / ghi sổ bảng lương tháng trước` });
    }
    const run = await termRunOf(tx, r.id);
    if (run && run.status !== 'paid') {
      const full = (await getRun(tx, run.id))!;
      const zero = run.status === 'posted' && Number((full.totals as { transfer?: number }).transfer ?? 0) === 0;
      if (!zero) f.push({ field: 'run', code: 'NS_NV_SETTLE_OPEN', title: 'Bảng quyết toán nghỉ việc chưa ghi sổ / chưa chi đủ — chi ở Chi lương (NSU05)', level: 'block' });
    }
    throwIfBlocked('Chưa đóng được hồ sơ nghỉ việc — xem các mục còn thiếu', f);
    if (!(await patchTermination(tx, r.id, i.version, ['approved'], { status: 'closed', closed_by: ctx.actor.id }, ctx.actor.id))) throw stale(r);
    const e = await getEmployee(tx, r.employee_id, true);
    if (e && e.is_active && !(await runningContract(tx, e.id, '9999-12-31'))) await setActive(tx, e.id, e.row_version, false, ctx.actor.id);
    await khiThoiLam(tx, r.employee_id, nextDay(r.last_day), ctx.actor.id); // [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: hồ sơ duyệt trước khi có luật khoá vẫn vào hàng chờ khoá (đóng góp)
  });
  return chiTietNghiViec(ctx, i.id);
}

// ── Bảng quyết toán nghỉ việc ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Số liệu người lập sửa được; trống = theo gợi ý. */
export type SettleIn = {
  leaveDays?: number; standardDays?: number; insuredMonths?: number; paidBeforeMonths?: number;
  severancePaid?: number | null; compensation?: number | null; shortage?: number; note?: string;
};
type LineInputs = Required<Omit<SettleIn, 'severancePaid' | 'compensation'>> & { severancePaid: number | null; compensation: number | null };

const termTitle = (r: TermRow) => `Quyết toán nghỉ việc ${r.employee_code} ${r.employee_name}`.slice(0, 200);

/** Tính dòng quyết toán: khoản theo gợi ý / số sửa, thuế gộp tháng với các bảng cùng kỳ. */
async function computeTerm(tx: Tx, r: TermRow, inp: LineInputs, snap: ParamSnap, runId: string | null, hol: readonly string[]) {
  const s = await suggestion(tx, r, hol);
  const sev = severanceOf({ reason: r.reason, serviceStart: s.serviceStart, lastDay: r.last_day, insuredMonths: inp.insuredMonths, paidBeforeMonths: inp.paidBeforeMonths, monthlySalaries: s.salaries });
  const settle: SettleInput = {
    leaveDays: inp.leaveDays, leaveRate: inp.standardDays > 0 ? s.base / inp.standardDays : 0, severanceLegal: sev.legal,
    severancePaid: inp.severancePaid ?? sev.legal, compensation: inp.compensation ?? s.compensation.amount, shortage: inp.shortage, note: inp.note,
  };
  throwIfBlocked('Bảng quyết toán chưa đúng — xem các ô được đánh dấu', [
    ...(inp.standardDays > 0 ? [] : [{ field: 'standardDays', code: 'NS_LUONG_STANDARD_DAYS', title: 'Công chuẩn phải lớn hơn 0', level: 'block' as const }]),
    ...checkSettleInput(settle),
  ]);
  const period = r.last_day.slice(0, 7);
  const e = (await getEmployee(tx, r.employee_id))!;
  const h = await contractHistory(tx, r.employee_id);
  const c = lastContract(h, r.last_day)!;
  const deps = await dependentCounts(tx, [r.employee_id], period);
  const prior = await priorTaxOf(tx, [r.employee_id], period, runId);
  const committed = await commitmentsOf(tx, [r.employee_id], Number(period.slice(0, 4)));
  const p = buildPayParams(snap.values, e.wage_region, TERM_POLICY, snap.snapshot.otExempt);
  const payAt = (gu: number) => applyMonthTax(computePay({
    baseSalary: 0, insAllowance: 0, insured: false, standardDays: 1, paidDays: 0, unpaidDays: 0, otHours: {}, nightHours: 0, otNightHours: 0,
    items: gu > 0 ? [...settleItems(settle), { code: GROSS_UP_CODE, label: GROSS_UP_LABEL, amount: gu, tax: 'taxable' }] : settleItems(settle), unionMember: false, dependents: deps.get(r.employee_id) ?? 0, advance: 0,
    recovery: settle.shortage, otherDeductions: settle.compensation,
    taxMethod: taxMethodOf(e.tax_resident, c.start_date, c.end_eff, c.kind), casualCommitment: committed.has(r.employee_id),
  }, p), prior.get(r.employee_id) ?? NO_PRIOR, p.pit);
  // [2026-12-18 03:18 PM khanhtd] PHASE-044 — G20: người lương net — khoản chi cũng là số net, quy đổi gross (Q-G20-3, chốt 18/12) (đóng góp)
  const g = c.salary_type === 'net' ? grossUpNet(payAt) : null;
  const result: PayResult & Record<string, unknown> = {
    ...(g ? { ...g.result, netContract: { target: g.target, grossUp: g.grossUp } } : payAt(0)),
    termination: { severance: sev, leaveRate: settle.leaveRate, leaveAmount: settleItems({ ...settle, severanceLegal: 0, severancePaid: 0 })[0]?.amount ?? 0,
      severancePaid: settle.severancePaid, compensation: settle.compensation, shortage: settle.shortage },
  };
  const blocks = result.findings.filter((f) => f.level === 'block');
  if (blocks.some((f) => f.code === 'NS_LUONG_NET_NEGATIVE')) {
    throw oneBlock('compensation', 'NS_NV_NET_NEGATIVE', `Khấu trừ (bồi thường ${settle.compensation}, thiếu hụt ${settle.shortage}) lớn hơn số quyết toán — giảm khấu trừ về số được chi, phần còn lại thu bằng phiếu thu ở Quỹ`);
  }
  throwIfBlocked('Bảng quyết toán có dòng chưa đúng', blocks);
  if (!(result.gross > 0) && !(result.recovery > 0) && !(result.otherDeductions > 0)) {
    throw oneBlock('leaveDays', 'NS_NV_NOTHING', 'Không có khoản nào để quyết toán (phép, trợ cấp, bồi thường, khấu trừ đều bằng 0) — đóng hồ sơ không cần bảng quyết toán');
  }
  const totals = {
    count: 1, gross: result.gross, employeeIns: 0, employerIns: 0, unionFee: 0, pit: result.pit, net: result.net, advance: 0, transfer: result.transfer, employerCost: result.gross,
  };
  return { e, c, result, totals, inputs: { employeeId: r.employee_id, ...inp } };
}

async function writeTermLine(tx: Tx, tenantId: string, runId: string, x: Awaited<ReturnType<typeof computeTerm>>, contractId: string) {
  await upsertLine(tx, tenantId, runId, {
    employeeId: x.e.id, contractId, inputs: x.inputs, result: x.result, warnings: x.result.findings.filter((f) => f.level === 'warn'),
    gross: x.result.gross, employeeIns: 0, employerIns: 0, unionFee: 0, pit: x.result.pit, net: x.result.net, transfer: x.result.transfer,
  });
}

const defaults = (s: Awaited<ReturnType<typeof suggestion>>, i: SettleIn, old?: Partial<LineInputs>): LineInputs => ({
  leaveDays: i.leaveDays ?? old?.leaveDays ?? s.leaveDays,
  standardDays: i.standardDays ?? old?.standardDays ?? s.standardDays,
  insuredMonths: i.insuredMonths ?? old?.insuredMonths ?? s.insuredMonths,
  paidBeforeMonths: i.paidBeforeMonths ?? old?.paidBeforeMonths ?? 0,
  severancePaid: i.severancePaid !== undefined ? i.severancePaid : old?.severancePaid ?? null,
  compensation: i.compensation !== undefined ? i.compensation : old?.compensation ?? null,
  shortage: i.shortage ?? old?.shortage ?? 0,
  note: (i.note ?? old?.note ?? '').trim(),
});

/** Lập bảng quyết toán nháp cho hồ sơ đã duyệt (số liệu theo gợi ý; sửa được ở bước Tính lại). */
export async function lapQuyetToanNghiViec(ctx: ActionContext, i: { id: string } & SettleIn) {
  const hol = await holidays(ctx); // E3: ngày lễ, Tết của đơn vị (NSU09)
  const head = await ctx.data.module(async (tx) => {
    const r = await getTermination(tx, i.id);
    if (!r) throw Errors.notFound(`hồ sơ nghỉ việc ${i.id}`);
    assertBranch(ctx, r.branch_code);
    if (r.status !== 'approved') throw Errors.conflict(`Hồ sơ nghỉ việc ${r.employee_code} chưa duyệt / đã đóng — duyệt hồ sơ trước khi lập quyết toán`, { cause: 'state', status: r.status });
    if (r.run_id) throw Errors.conflict(`Hồ sơ đã có bảng quyết toán — mở bảng đó để tính lại, hoặc huỷ rồi lập lại`, { findings: [{ code: 'NS_NV_RUN_EXISTS', title: 'Hồ sơ đã có bảng quyết toán', level: 'block' }], runId: r.run_id });
    return r;
  });
  const snap = await payParams(ctx, head.last_day);
  await ctx.data.module(async (tx) => {
    const r = (await getTermination(tx, i.id, true))!;
    if (r.run_id) throw Errors.conflict('Hồ sơ vừa có bảng quyết toán — tải lại', { cause: 'version' });
    const x = await computeTerm(tx, r, defaults(await suggestion(tx, r, hol), i), snap, null, hol);
    const runId = await insertRun(tx, ctx.tenant.id, {
      period: r.last_day.slice(0, 7), branchCode: r.branch_code, standardDays: 1, policy: TERM_POLICY, params: snap.snapshot, totals: x.totals, note: x.inputs.note,
      termination: { terminationId: r.id, title: termTitle(r), basis: `${TERM_REASON[r.reason]} — ${r.basis}`.slice(0, 500) },
    }, ctx.actor.id);
    await writeTermLine(tx, ctx.tenant.id, runId, x, r.contract_id);
  });
  return chiTietNghiViec(ctx, i.id);
}

/** Tính lại bảng quyết toán nháp với số liệu sửa (ô không gửi giữ số cũ; severancePaid / compensation = null → theo gợi ý). */
export async function tinhQuyetToanNghiViec(ctx: ActionContext, i: { runId: string; version: number } & SettleIn) {
  const hol = await holidays(ctx); // E3: ngày lễ, Tết của đơn vị (NSU09)
  const first = await ctx.data.module(async (tx) => {
    const run = await getRun(tx, i.runId);
    if (!run || run.kind !== 'termination') throw Errors.notFound(`bảng quyết toán nghỉ việc ${i.runId}`);
    assertBranch(ctx, run.branch_code);
    return run;
  });
  const snap = await payParams(ctx, periodEnd(first.period));
  await ctx.data.module(async (tx) => {
    const run = (await getRun(tx, i.runId, true))!;
    if (run.status !== 'draft') throw Errors.conflict(`Bảng quyết toán không còn là nháp — trả lại / bỏ ghi sổ về nháp rồi mới tính lại`, { cause: 'state', status: run.status });
    if (i.version !== run.row_version) throw Errors.conflict('Bảng quyết toán vừa được người khác sửa — tải lại', { cause: 'version' });
    const r = (await getTermination(tx, run.termination_id!))!;
    const old = (await runLines(tx, run.id))[0]?.inputs as Partial<LineInputs> | undefined;
    const x = await computeTerm(tx, r, defaults(await suggestion(tx, r, hol), i, old), snap, run.id, hol);
    const n = await updateRun(tx, run.id, i.version, { standardDays: 1, policy: TERM_POLICY, params: snap.snapshot, totals: x.totals, note: x.inputs.note }, ctx.actor.id);
    if (!n) throw Errors.conflict('Bảng quyết toán vừa được người khác sửa — tải lại', { cause: 'version' });
    await writeTermLine(tx, ctx.tenant.id, run.id, x, r.contract_id);
  });
  return chiTietQuyetToanRun(ctx, i.runId);
}

/** Hồ sơ của bảng quyết toán (trả về sau mỗi bước duyệt / ghi sổ của bảng). */
export async function chiTietQuyetToanRun(ctx: ActionContext, runId: string) {
  const t = await ctx.data.module(async (tx) => (await getRun(tx, runId))?.termination_id ?? null);
  if (!t) throw Errors.notFound(`bảng quyết toán nghỉ việc ${runId}`);
  return chiTietNghiViec(ctx, t);
}

export async function branchOfTermRun(tx: Tx, runId: string): Promise<string | undefined> {
  const run = await getRun(tx, runId);
  return run?.kind === 'termination' ? run.branch_code : undefined;
}
