/**
 * Bảng lương tính thử (PHASE-044 B2, S044-4): lập bảng lương một kỳ × một chi nhánh, nhập công / làm thêm / khoản khoán / tạm ứng, tính lại, huỷ.
 * Chưa ghi sổ, chưa duyệt (B3–B4). Không viết số tài khoản, không gọi ledger.
 *
 * - Tham số pháp lý đọc ở thư viện vn.tham-so-phap-ly tại NGÀY CUỐI KỲ, ngoài khối ctx.data.module (vai trò mod_nhan_su_rw không đọc được cấu hình thư viện).
 *   Thiếu mã nào thì chặn NS_LIB_PARAM_MISSING, không lấy mặc định. Mã đã dùng + phiên bản lưu vào payroll_runs.params.
 * - Chính sách đơn vị chưa có ở thư viện (đoàn phí, ngưỡng ngày không đóng BH, mức miễn ăn ca, trần thu hồi): người lập nhập (00 §8.3).
 * - Nhân viên vào bảng: hồ sơ đang dùng của chi nhánh, có hợp đồng đã duyệt giao với kỳ. Lương, phụ cấp, đóng bảo hiểm lấy từ hợp đồng;
 *   đoàn viên, cư trú, người phụ thuộc lấy từ hồ sơ tại lúc tính. Tính lại là tính lại cả bảng với dữ liệu hiện hành.
 * - Q044-6 (miễn thuế toàn bộ tiền làm thêm hay chỉ phần chênh) theo TNCN_MIEN_LAM_THEM_BAN_DEM của thư viện; màn ghi "chưa được kế toán trưởng xác nhận".
 */
// [2026-12-09 11:05 AM khanhtd] PHASE-044 — B2 (S044-4): service bảng lương tính thử — lập, tính lại, huỷ, xem (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import {
  PAY_PARAM_CODES, buildPayParams, checkRunInput, computePay, periodEnd, periodStart,
  type FixedItem, type PayFinding, type PayParamCode, type PayPolicy, type PayResult,
} from './domain/luong.js';
import { LIB, assertBranch, oneBlock, scopeOf, throwIfBlocked } from './service.js';
import {
  branches, cancelRun, deleteLinesExcept, dependentCounts, getRun, insertRun, listRuns, openRun, payrollStaff, runLines, toRun, updateRun, upsertLine,
  type Tx,
} from './store.js';

/** Đầu vào kỳ của một nhân viên (màn nhập; mặc định đủ công, không làm thêm, không khoản khác). */
export type LineInput = {
  employeeId: string;
  paidDays: number; unpaidDays: number;
  otWeekday: number; otWeekend: number; otHoliday: number; nightHours: number; otNightHours: number;
  items: FixedItem[];
  advance: number; recovery: number; otherDeductions: number;
};

type Staff = Awaited<ReturnType<typeof payrollStaff>>[number];
type ParamSnap = { values: Record<PayParamCode, number>; snapshot: { library: string; libraryVersion: string; at: string; params: Record<string, number> } };

/** Đọc toàn bộ tham số bộ tính tại ngày `at`. Gọi NGOÀI ctx.data.module. */
async function payParams(ctx: ActionContext, at: string): Promise<ParamSnap> {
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
  return { values, snapshot: { library: LIB, libraryVersion: version, at, params: { ...values } } };
}

const defaultInput = (employeeId: string, standardDays: number): LineInput => ({
  employeeId, paidDays: standardDays, unpaidDays: 0, otWeekday: 0, otWeekend: 0, otHoliday: 0, nightHours: 0, otNightHours: 0,
  items: [], advance: 0, recovery: 0, otherDeductions: 0,
});

/** Tính một dòng. Lỗi chặn mang `field` dạng `lines[k].<ô>` để màn tô đúng ô của đúng dòng. */
function computeLine(k: number, s: Staff, inp: LineInput, snap: ParamSnap, policy: PayPolicy, standardDays: number, dependents: number) {
  const findings: PayFinding[] = [];
  if (!s.tax_resident) {
    findings.push({ field: 'taxResident', code: 'NS_LUONG_NON_RESIDENT', title: 'Cá nhân không cư trú — bảng lương B2 chưa tính thuế 20% (làm ở B9); bỏ khỏi bảng hoặc sửa hồ sơ', level: 'block' });
  }
  const result = computePay({
    baseSalary: Number(s.base_salary), insAllowance: Number(s.ins_allowance), insured: s.insured,
    standardDays, paidDays: inp.paidDays, unpaidDays: inp.unpaidDays,
    otHours: { weekday: inp.otWeekday, weekend: inp.otWeekend, holiday: inp.otHoliday }, nightHours: inp.nightHours, otNightHours: inp.otNightHours,
    items: inp.items, unionMember: s.union_member, dependents, advance: inp.advance, recovery: inp.recovery, otherDeductions: inp.otherDeductions,
  }, buildPayParams(snap.values, s.wage_region, policy));
  findings.push(...result.findings);
  const tag = (f: PayFinding): PayFinding => ({
    ...f, field: `lines[${k}].${f.field ?? 'net'}`, title: `${s.code} ${s.full_name}: ${f.title}`,
  });
  return { result, blocks: findings.filter((f) => f.level === 'block').map(tag), warnings: findings.filter((f) => f.level === 'warn').map(tag) };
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

/** Tính cả bảng; có lỗi chặn ở dòng nào thì chặn cả lần ghi (bảng nháp không chứa dòng sai). */
async function computeAll(tx: Tx, staff: Staff[], inputs: Map<string, LineInput>, snap: ParamSnap, policy: PayPolicy, standardDays: number, period: string) {
  const deps = await dependentCounts(tx, staff.map((s) => s.employee_id), period);
  const rows: Computed[] = [];
  const blocks: PayFinding[] = [];
  staff.forEach((s, k) => {
    const input = inputs.get(s.employee_id) ?? defaultInput(s.employee_id, standardDays);
    const c = computeLine(k, s, input, snap, policy, standardDays, deps.get(s.employee_id) ?? 0);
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

async function detail(tx: Tx, id: string) {
  const run = await getRun(tx, id);
  if (!run) throw Errors.notFound(`bảng lương ${id}`);
  const lines = (await runLines(tx, id)).map((l) => ({
    id: l.id, employeeId: l.employee_id, employeeCode: l.employee_code, employeeName: l.employee_name, contractNo: l.contract_no,
    inputs: l.inputs, result: l.result, warnings: l.warnings,
  }));
  return { ...toRun(run), lines };
}

// ── Action ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsBangLuong(ctx: ActionContext, i: { period?: string; branchCodes?: string; status?: 'draft' | 'cancelled' }) {
  const asked = i.branchCodes ? i.branchCodes.split(',').map((s) => s.trim()).filter(Boolean) : null;
  return ctx.data.module(async (tx) => {
    const items = (await listRuns(tx, { period: i.period, status: i.status, branches: scopeOf(ctx, asked) })).map(toRun);
    return { items, count: items.length };
  });
}

export async function chiTietBangLuong(ctx: ActionContext, id: string) {
  return ctx.data.module(async (tx) => {
    const d = await detail(tx, id);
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
    const rows = await computeAll(tx, staff, new Map(), snap, i.policy, i.standardDays, i.period);
    const id = await insertRun(tx, ctx.tenant.id, {
      period: i.period, branchCode: i.branchCode, standardDays: i.standardDays, policy: i.policy, params: snap.snapshot, totals: totalsOf(rows), note: (i.note ?? '').trim(),
    }, ctx.actor.id);
    await writeLines(tx, ctx.tenant.id, id, rows);
    return detail(tx, id);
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
  return ctx.data.module(async (tx) => {
    const run = await getRun(tx, i.id, true);
    if (!run) throw Errors.notFound(`bảng lương ${i.id}`);
    if (run.status !== 'draft') throw Errors.conflict(`Bảng lương kỳ ${run.period} đã huỷ — lập bảng mới`, { cause: 'state', status: run.status });
    if (i.version !== run.row_version) throw Errors.conflict(`Bảng lương kỳ ${run.period} vừa được người khác tính lại — tải lại rồi sửa tiếp`, { cause: 'version' });
    const staff = await payrollStaff(tx, run.branch_code, periodStart(run.period), periodEnd(run.period));
    const known = new Set(staff.map((s) => s.employee_id));
    const stray = i.lines.findIndex((l) => !known.has(l.employeeId));
    if (stray >= 0) {
      throw oneBlock(`lines[${stray}].employeeId`, 'NS_BL_LINE_UNKNOWN', `Nhân viên ${i.lines[stray]!.employeeId} không thuộc bảng lương này (khác chi nhánh, ngừng dùng hoặc không có hợp đồng trong kỳ)`);
    }
    const inputs = new Map((await runLines(tx, run.id)).map((l) => [l.employee_id, l.inputs as LineInput]));
    for (const l of i.lines) inputs.set(l.employeeId, l);
    const rows = await computeAll(tx, staff, inputs, snap, i.policy, i.standardDays, run.period);
    const changed = await updateRun(tx, run.id, i.version, {
      standardDays: i.standardDays, policy: i.policy, params: snap.snapshot, totals: totalsOf(rows), note: (i.note ?? run.note).trim(),
    }, ctx.actor.id);
    if (!changed) throw Errors.conflict(`Bảng lương kỳ ${run.period} vừa được người khác tính lại — tải lại`, { cause: 'version' });
    await writeLines(tx, ctx.tenant.id, run.id, rows);
    return detail(tx, run.id);
  });
}

export async function huyBangLuong(ctx: ActionContext, i: { id: string; version: number; reason: string }) {
  return ctx.data.module(async (tx) => {
    const run = await getRun(tx, i.id, true);
    if (!run) throw Errors.notFound(`bảng lương ${i.id}`);
    assertBranch(ctx, run.branch_code);
    if (run.status !== 'draft') throw Errors.conflict(`Bảng lương kỳ ${run.period} đã huỷ`, { cause: 'state', status: run.status });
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
