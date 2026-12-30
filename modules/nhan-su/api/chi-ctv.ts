/**
 * Bảng chi thu nhập cho cộng tác viên, thuê ngoài không có HĐLĐ (PHASE-044 G21, NT-NS-011).
 *
 * - Một bảng trong payroll_runs (kind = contractor), theo chi nhánh × kỳ, nhiều bảng một kỳ: lập → nhập số chi từng người → tính → gửi duyệt →
 *   duyệt → ghi sổ (mỗi người một phiếu kế toán — domain/chi-ctv.ts) → chi, nộp thuế ở NSU05. Duyệt / ghi sổ / bỏ ghi sổ dùng chung
 *   duyet-luong.ts; huỷ dùng chung bang-luong.ts; luồng và quyền ở vòng đời nhan-su.chi-cong-tac-vien ở modules/phan-quyen/permissions/nhan-su.json (quyền bảng lương).
 * - Chỉ hồ sơ loại cộng tác viên của đúng chi nhánh vào được bảng (NT-NS-011 §3): người có HĐLĐ phải trả qua bảng lương.
 * - Thuế: computePay với cách khấu trừ vãng lai (cư trú) / không cư trú; cam kết năm lấy ở NSU11 (employee_tax_years).
 */
// [2026-12-18 12:07 PM khanhtd] PHASE-044 — G21 / NT-NS-011: bảng chi cộng tác viên, thuê ngoài (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { chiTietBangLuong, payParams, type ParamSnap } from './bang-luong.js';
import { checkCtvHead, checkCtvLines, ctvTaxMethod } from './domain/chi-ctv.js';
import { buildPayParams, computePay, periodEnd, type PayFinding, type PayPolicy, type PayResult } from './domain/luong.js';
import { assertBranch, oneBlock, scopeOf, throwIfBlocked } from './service.js';
import { contractorStaff, type CtvStaff } from './store-ctv.js';
import { commitmentsOf } from './store-qt.js';
import { branches, deleteLinesExcept, getRun, insertRun, listRuns, runLines, toRun, updateRun, upsertLine, type RunRow, type RunStatus, type Tx } from './store.js';

/** Không bảo hiểm, không đoàn phí, không ăn ca. */
const CTV_POLICY: PayPolicy = { unionFeePct: 0, unionFeeCapPctOfBaseRef: 0, noContribDays: 1, mealExemptMax: null, recoveryMaxPct: 100 };

export type CtvLineIn = { employeeId: string; amount: number };
type Head = { title: string; basis: string; reasonCode: string | null };

/** Tính các dòng có số chi > 0. Lỗi chặn trỏ `lines[k]` với k = vị trí người trong danh sách cộng tác viên (thứ tự mã). */
async function computeCtv(tx: Tx, staff: CtvStaff[], amounts: Map<string, number>, snap: ParamSnap, head: Head, period: string) {
  const paying = staff.filter((s) => (amounts.get(s.employee_id) ?? 0) > 0);
  const committed = await commitmentsOf(tx, paying.map((s) => s.employee_id), Number(period.slice(0, 4)));
  const blocks: PayFinding[] = [];
  const rows: { s: CtvStaff; amount: number; result: PayResult; warnings: PayFinding[] }[] = [];
  staff.forEach((s, k) => {
    const amount = amounts.get(s.employee_id) ?? 0;
    if (!(amount > 0)) return;
    const tag = (f: PayFinding): PayFinding => ({ ...f, field: `lines[${k}].${f.field ?? 'amount'}`, title: `${s.code} ${s.full_name}: ${f.title}` });
    const p = buildPayParams(snap.values, s.wage_region, CTV_POLICY, snap.snapshot.otExempt);
    const result = computePay({
      baseSalary: 0, insAllowance: 0, insured: false, standardDays: 1, paidDays: 0, unpaidDays: 0, otHours: {}, nightHours: 0, otNightHours: 0,
      items: [{ code: 'CTV', label: head.title, amount, tax: 'taxable' }],
      unionMember: false, dependents: 0, advance: 0, recovery: 0, otherDeductions: 0,
      taxMethod: ctvTaxMethod(s.tax_resident), casualCommitment: committed.has(s.employee_id),
    }, p);
    blocks.push(...result.findings.filter((f) => f.level === 'block').map(tag));
    rows.push({ s, amount, result, warnings: result.findings.filter((f) => f.level === 'warn').map(tag) });
  });
  throwIfBlocked('Bảng chi có dòng chưa đúng — xem các ô được đánh dấu', blocks);
  const sum = (f: (r: PayResult) => number) => rows.reduce((a, x) => a + f(x.result), 0);
  const totals = {
    count: rows.length, gross: sum((r) => r.gross), employeeIns: 0, employerIns: 0, unionFee: 0, pit: sum((r) => r.pit), net: sum((r) => r.net),
    advance: 0, transfer: sum((r) => r.transfer), employerCost: sum((r) => r.gross),
  };
  return { rows, totals };
}

async function writeCtvLines(tx: Tx, tenantId: string, runId: string, rows: Awaited<ReturnType<typeof computeCtv>>['rows']) {
  await deleteLinesExcept(tx, runId, rows.map((r) => r.s.employee_id));
  for (const r of rows) {
    await upsertLine(tx, tenantId, runId, {
      employeeId: r.s.employee_id, contractId: null, inputs: { employeeId: r.s.employee_id, amount: r.amount }, result: r.result, warnings: r.warnings,
      gross: r.result.gross, employeeIns: 0, employerIns: 0, unionFee: 0, pit: r.result.pit, net: r.result.net, transfer: r.result.transfer,
    });
  }
}

async function ctvRun(ctx: ActionContext, tx: Tx, id: string, lock = false): Promise<RunRow> {
  const run = await getRun(tx, id, lock);
  if (!run || run.kind !== 'contractor') throw Errors.notFound(`bảng chi cộng tác viên ${id}`);
  assertBranch(ctx, run.branch_code);
  return run;
}

export async function dsChiCtv(ctx: ActionContext, i: { period?: string; branchCodes?: string; status?: RunStatus }) {
  const asked = i.branchCodes ? i.branchCodes.split(',').map((s) => s.trim()).filter(Boolean) : null;
  return ctx.data.module(async (tx) => {
    const items = (await listRuns(tx, { period: i.period, status: i.status, branches: scopeOf(ctx, asked), kind: 'contractor' })).map(toRun);
    return { items, count: items.length };
  });
}

/** Bảng chi kèm dòng (che nhóm bảo mật như bảng lương) và cộng tác viên của chi nhánh chưa có trong bảng. */
export async function chiTietChiCtv(ctx: ActionContext, id: string) {
  const d = await chiTietBangLuong(ctx, id);
  if (d.kind !== 'contractor') throw Errors.notFound(`bảng chi cộng tác viên ${id}`);
  return ctx.data.module(async (tx) => {
    const run = (await getRun(tx, id))!;
    const staff = await contractorStaff(tx, run.branch_code);
    const inRun = new Set(d.lines.map((l) => l.employeeId));
    const candidates = staff.filter((s) => !inRun.has(s.employee_id)).map((s) => ({ employeeId: s.employee_id, employeeCode: s.code, employeeName: s.full_name }));
    return { ...d, order: staff.map((s) => s.employee_id), candidates };
  });
}

export type LapCtvInput = { period: string; branchCode: string; title: string; basis: string; reasonCode?: string; note?: string };

/** Lập bảng chi nháp (chưa có dòng; người lập nhập số chi rồi Tính). */
export async function lapChiCtv(ctx: ActionContext, i: LapCtvInput) {
  throwIfBlocked('Bảng chi chưa đúng — xem các ô được đánh dấu', checkCtvHead(i));
  assertBranch(ctx, i.branchCode);
  const snap = await payParams(ctx, periodEnd(i.period));
  const { id } = await ctx.data.module(async (tx) => {
    if (!(await branches(tx)).some((b) => b.code === i.branchCode)) throw oneBlock('branchCode', 'NS_NV_BRANCH_UNKNOWN', `Không có chi nhánh ${i.branchCode} trong danh mục`);
    if (!(await contractorStaff(tx, i.branchCode)).length) {
      throw oneBlock('branchCode', 'NS_CTV_NO_CONTRACTOR', `Chi nhánh ${i.branchCode} chưa có hồ sơ cộng tác viên đang dùng — lập hồ sơ loại "Cộng tác viên / thuê ngoài" ở Hồ sơ nhân viên (NSU02)`);
    }
    const totals = { count: 0, gross: 0, employeeIns: 0, employerIns: 0, unionFee: 0, pit: 0, net: 0, advance: 0, transfer: 0, employerCost: 0 };
    return { id: await insertRun(tx, ctx.tenant.id, {
      period: i.period, branchCode: i.branchCode, standardDays: 1, policy: CTV_POLICY, params: snap.snapshot, totals, note: (i.note ?? '').trim(),
      contractor: { title: i.title.trim(), basis: i.basis.trim(), reasonCode: i.reasonCode?.trim() || null },
    }, ctx.actor.id) };
  });
  return chiTietChiCtv(ctx, id);
}

export type TinhCtvInput = { id: string; version: number; title: string; basis: string; reasonCode?: string; note?: string; lines: CtvLineIn[] };

/** Tính lại bảng chi nháp: số gửi lên thay số cũ (dòng không gửi giữ số cũ; số 0 = bỏ khỏi bảng). Không gửi `reasonCode` thì giữ lý do đã chọn, gửi chuỗi trống thì về theo cài đặt. */
// [2026-12-21 08:05 PM khanhtd] PHASE-044 — G21 / NT-NS-011: người lập chọn lý do chi phí theo từng bảng (641, 642, 154 …) (đóng góp)
export async function tinhChiCtv(ctx: ActionContext, i: TinhCtvInput) {
  const first = await ctx.data.module(async (tx) => ctvRun(ctx, tx, i.id));
  const head: Head = { title: i.title.trim(), basis: i.basis.trim(), reasonCode: i.reasonCode === undefined ? first.reason_code : i.reasonCode.trim() || null };
  throwIfBlocked('Bảng chi chưa đúng — xem các ô được đánh dấu', [...checkCtvHead({ ...head, period: first.period }), ...checkCtvLines(i.lines)]);
  const snap = await payParams(ctx, periodEnd(first.period));
  await ctx.data.module(async (tx) => {
    const run = await ctvRun(ctx, tx, i.id, true);
    if (run.status !== 'draft') throw Errors.conflict(`Bảng chi "${run.title}" không còn là nháp — trả lại / bỏ ghi sổ về nháp rồi mới tính lại`, { cause: 'state', status: run.status });
    if (i.version !== run.row_version) throw Errors.conflict(`Bảng chi "${run.title}" vừa được người khác sửa — tải lại`, { cause: 'version' });
    const staff = await contractorStaff(tx, run.branch_code);
    const known = new Set(staff.map((s) => s.employee_id));
    const stray = i.lines.findIndex((l) => !known.has(l.employeeId) && l.amount > 0);
    if (stray >= 0) {
      throw oneBlock(`lines[${stray}].employeeId`, 'NS_CTV_LINE_UNKNOWN',
        `Hồ sơ ${i.lines[stray]!.employeeId} không phải cộng tác viên đang dùng của chi nhánh ${run.branch_code} — người có HĐLĐ trả qua bảng lương / đợt thưởng`);
    }
    const amounts = new Map((await runLines(tx, run.id)).map((l) => [l.employee_id, Number((l.inputs as { amount?: number }).amount ?? 0)]));
    for (const l of i.lines) amounts.set(l.employeeId, l.amount);
    const { rows, totals } = await computeCtv(tx, staff, amounts, snap, head, run.period);
    const n = await updateRun(tx, run.id, i.version, { standardDays: 1, policy: CTV_POLICY, params: snap.snapshot, totals, note: (i.note ?? run.note).trim(), contractor: head }, ctx.actor.id);
    if (!n) throw Errors.conflict(`Bảng chi "${run.title}" vừa được người khác sửa — tải lại`, { cause: 'version' });
    await writeCtvLines(tx, ctx.tenant.id, run.id, rows);
  });
  return chiTietChiCtv(ctx, i.id);
}

/** Chi nhánh của bảng chi cộng tác viên cho `branchOf`. */
export async function branchOfCtv(tx: Tx, id: string): Promise<string | undefined> {
  const r = await getRun(tx, id);
  return r?.kind === 'contractor' ? r.branch_code : undefined;
}
