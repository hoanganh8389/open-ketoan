/**
 * Quỹ lương năng suất cửa hàng (PHASE-044 B11, S044-13; §4.3 bản mô tả nghiệp vụ).
 *
 * Quỹ: draft —duyệt (người khác người lập / sửa cuối)→ approved —bỏ duyệt (lý do)→ draft;  draft —huỷ→ cancelled. Mỗi kỳ × cửa hàng một quỹ chưa huỷ.
 * - Lập: doanh thu thuần, chỉ tiêu, tỷ lệ, ngưỡng, trần, hệ số hao hụt / khách hàng bí mật, nguồn số liệu. Dòng gợi ý từ bảng công đã chốt của
 *   cửa hàng (công thực tế = công hưởng lương − phép năm − lễ) và chức danh ở quỹ gần nhất; bảng công còn mở thì chặn. Nhân viên cửa hàng khác
 *   hỗ trợ: thêm dòng với giờ hỗ trợ (không nhập công).
 * - Quỹ đã duyệt: bảng lương tháng của từng người lấy số chia thành khoản NANG_SUAT_CH (chịu thuế, không đóng BH) khi tính lại; gửi duyệt bảng lương
 *   chặn khi quỹ của cửa hàng còn nháp hoặc số trên bảng khác số chia (NS_BL_PROD_DRAFT / NS_BL_PROD_STALE). Duyệt / bỏ duyệt quỹ chặn khi
 *   bảng lương tháng có dòng của người trong quỹ đã gửi duyệt trở đi (NS_NSU_RUN_LOCKED).
 * - Số liệu doanh thu do người lập nhập theo báo cáo POS: Core chưa có cửa đọc doanh số theo cửa hàng cho module (đề xuất năng lực Core).
 */
// [2026-12-14 05:30 PM khanhtd] PHASE-044 — B11 (S044-13): quỹ lương năng suất — lập, sửa, duyệt, bỏ duyệt, huỷ (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { payParams } from './bang-luong.js';
import { attendanceFor } from './cham-cong.js';
import { periodEnd, periodStart } from './domain/luong.js';
import {
  FUND_STATUS, PROD_DEFAULTS, PROD_ROLE, checkFundHead, checkFundLines, fundOf, splitFund, type FundHead, type FundStatus, type ProdLineIn, type ProdRole,
} from './domain/nang-suat.js';
import { assertBranch, oneBlock, scopeOf, throwIfBlocked } from './service.js';
import {
  employeesByIds, fundLines, getFund, insertFund, lastRoles, listFunds, lockedSalaryRuns, openFund, replaceFundLines, setFundStatus, toFund,
  updateFund, type FundRow, type FundValues,
} from './store-ns.js';
import { branches, payrollStaff, type Tx } from './store.js';

const split = (s?: string) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : null);
const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;

export type FundHeadIn = Partial<Omit<FundHead, 'revenue' | 'target' | 'ratePct' | 'source'>> & Pick<FundHead, 'revenue' | 'target' | 'ratePct' | 'source'> & { note?: string };
export type FundLineIn = { employeeId: string; role: ProdRole; workDays: number; supportHours: number; note?: string };

const headOf = (i: FundHeadIn): FundHead => ({
  revenue: i.revenue, target: i.target, ratePct: i.ratePct, thresholdPct: i.thresholdPct ?? PROD_DEFAULTS.thresholdPct, capPct: i.capPct ?? PROD_DEFAULTS.capPct,
  shrinkAdjPct: i.shrinkAdjPct ?? PROD_DEFAULTS.shrinkAdjPct, mysteryAdjPct: i.mysteryAdjPct ?? PROD_DEFAULTS.mysteryAdjPct, source: (i.source ?? '').trim(),
});

// ── Đọc ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const view = (r: FundRow) => ({ ...toFund(r), statusLabel: FUND_STATUS[r.status] });

export async function dsNangSuat(ctx: ActionContext, i: { period?: string; status?: FundStatus; branchCodes?: string }) {
  return ctx.data.module(async (tx) => {
    const items = (await listFunds(tx, { period: i.period, status: i.status, branches: scopeOf(ctx, split(i.branchCodes)) })).map(view);
    return { items, count: items.length };
  });
}

async function detail(tx: Tx, id: string) {
  const f = await getFund(tx, id);
  if (!f) throw Errors.notFound(`quỹ năng suất ${id}`);
  const lines = (await fundLines(tx, id)).map((l) => ({
    employeeId: l.employee_id, employeeCode: l.employee_code, employeeName: l.employee_name, homeBranch: l.home_branch, support: l.home_branch !== f.branch_code,
    role: l.role, roleLabel: PROD_ROLE[l.role], coef: Number(l.coef), workDays: Number(l.work_days), supportHours: Number(l.support_hours),
    weight: Number(l.weight), amount: Number(l.amount), note: l.note,
  }));
  const head = toFund(f);
  const findings = checkFundHead(head).filter((x) => x.level === 'warn');
  const locked = await lockedSalaryRuns(tx, f.period, lines.map((l) => l.employeeId));
  return { ...view(f), lines, findings, lockedRuns: locked.map((r) => ({ id: r.id, branchCode: r.branch_code, status: r.status })) };
}

export async function chiTietNangSuat(ctx: ActionContext, id: string) {
  return ctx.data.module(async (tx) => {
    const d = await detail(tx, id);
    assertBranch(ctx, d.branchCode);
    return d;
  });
}

// ── Ghi ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Dòng gợi ý: nhân viên cửa hàng có hợp đồng trong kỳ; công thực tế từ bảng công đã chốt; chức danh ở quỹ gần nhất (mặc định thu ngân / bán hàng). */
async function suggestLines(tx: Tx, period: string, branchCode: string, hoursPerDay: number): Promise<FundLineIn[]> {
  const att = await attendanceFor(tx, period, branchCode, hoursPerDay);
  if (att?.state === 'open') {
    throw oneBlock('period', 'NS_NSU_TIMESHEET_OPEN', `Bảng công kỳ ${period} cửa hàng ${branchCode} chưa chốt — chốt công trước để lấy công thực tế chia quỹ`);
  }
  const staff = await payrollStaff(tx, branchCode, periodStart(period), periodEnd(period));
  const seen = new Set<string>();
  const ids = staff.map((s) => s.employee_id).filter((id) => (seen.has(id) ? false : (seen.add(id), true)));
  const roles = await lastRoles(tx, ids, period);
  return ids.map((id) => {
    const a = att?.state === 'closed' ? att.byEmp.get(id) : undefined;
    const workDays = a ? Math.max(0, Math.round((a.paidDays - a.annualDays - a.holidayDays) * 100) / 100) : 0;
    return { employeeId: id, role: roles.get(id) ?? 'staff', workDays, supportHours: 0 };
  });
}

/** Kiểm dòng với hồ sơ: nhân viên có, đang dùng; người của cửa hàng khác chỉ nhận theo giờ hỗ trợ. */
async function checkLineEmployees(tx: Tx, branchCode: string, lines: FundLineIn[]) {
  const emps = await employeesByIds(tx, lines.map((l) => l.employeeId));
  const f: { field: string; code: string; title: string; level: 'block' }[] = [];
  lines.forEach((l, k) => {
    const e = emps.get(l.employeeId);
    if (!e || !e.is_active) {
      f.push({ field: `lines[${k}].employeeId`, code: 'NS_NSU_EMP_UNKNOWN', level: 'block', title: `Nhân viên ${l.employeeId} không có hoặc đã ngừng dùng` });
    } else if (e.branch_code !== branchCode && l.workDays > 0) {
      f.push({ field: `lines[${k}].workDays`, code: 'NS_NSU_SUPPORT_DAYS', level: 'block',
        title: `${e.code} ${e.full_name} thuộc cửa hàng ${e.branch_code} — nhân viên hỗ trợ nhận phần theo giờ hỗ trợ, không nhập công` });
    }
  });
  throwIfBlocked('Quỹ năng suất có dòng chưa đúng — xem các ô được đánh dấu', f);
}

function compute(h: FundHead, lines: FundLineIn[], hoursPerDay: number, note: string) {
  throwIfBlocked('Quỹ năng suất chưa đúng — xem các ô được đánh dấu', checkFundHead(h));
  const r = fundOf(h);
  // Nháp được lưu khi chưa ai có công (bảng công chưa có, nhập sau); duyệt mới chặn NS_NSU_NO_WEIGHT
  throwIfBlocked('Quỹ năng suất có dòng chưa đúng — xem các ô được đánh dấu', checkFundLines(lines as ProdLineIn[], r.fund).filter((f) => f.code !== 'NS_NSU_NO_WEIGHT'));
  const s = splitFund(r.fund, lines as ProdLineIn[], hoursPerDay);
  const values: FundValues = { ...h, attainmentPct: r.attainmentPct, fund: r.fund, totalWeight: s.totalWeight, note: note.trim() };
  return { values, lines: s.lines };
}

export type LapNangSuatInput = FundHeadIn & { period: string; branchCode: string; lines?: FundLineIn[] };

export async function lapNangSuat(ctx: ActionContext, i: LapNangSuatInput) {
  if (!PERIOD.test(i.period)) throw oneBlock('period', 'NS_NSU_PERIOD', 'Kỳ phải dạng YYYY-MM');
  assertBranch(ctx, i.branchCode);
  const h = headOf(i);
  throwIfBlocked('Quỹ năng suất chưa đúng — xem các ô được đánh dấu', checkFundHead(h));
  await ctx.data.module(async (tx) => {
    if (!(await branches(tx)).some((b) => b.code === i.branchCode)) throw oneBlock('branchCode', 'NS_NV_BRANCH_UNKNOWN', `Không có chi nhánh ${i.branchCode} trong danh mục`);
    await assertNoOpenFund(tx, i.period, i.branchCode);
  });
  const snap = await payParams(ctx, periodEnd(i.period));
  const hpd = snap.values.GIO_LAM_VIEC_NGAY;
  return ctx.data.module(async (tx) => {
    await assertNoOpenFund(tx, i.period, i.branchCode); // lập song song: chỉ mục productivity_funds_open_uq là chốt cuối
    const lines = i.lines ?? await suggestLines(tx, i.period, i.branchCode, hpd);
    await checkLineEmployees(tx, i.branchCode, lines);
    const c = compute(h, lines, hpd, i.note ?? '');
    const id = await insertFund(tx, ctx.tenant.id, i.period, i.branchCode, c.values, ctx.actor.id);
    await replaceFundLines(tx, ctx.tenant.id, id, c.lines);
    return detail(tx, id);
  });
}

async function assertNoOpenFund(tx: Tx, period: string, branchCode: string) {
  const open = await openFund(tx, period, branchCode);
  if (open) {
    throw Errors.conflict(`Kỳ ${period} cửa hàng ${branchCode} đã có quỹ năng suất — mở quỹ đó để sửa, hoặc huỷ rồi lập lại`,
      { findings: [{ field: 'period', code: 'NS_NSU_EXISTS', title: `Kỳ ${period} cửa hàng ${branchCode} đã có quỹ năng suất`, level: 'block' }], fundId: open.id });
  }
}

type VersionIn = { id: string; version: number };

async function lockFund(ctx: ActionContext, tx: Tx, i: VersionIn, allowed: FundStatus[], what: string): Promise<FundRow> {
  const f = await getFund(tx, i.id, true);
  if (!f) throw Errors.notFound(`quỹ năng suất ${i.id}`);
  assertBranch(ctx, f.branch_code);
  if (!allowed.includes(f.status)) {
    throw Errors.conflict(`Quỹ năng suất kỳ ${f.period} cửa hàng ${f.branch_code} đang "${FUND_STATUS[f.status]}" — không ${what} được`, { cause: 'state', status: f.status });
  }
  if (i.version !== f.row_version) throw Errors.conflict(`Quỹ năng suất kỳ ${f.period} vừa được người khác sửa — tải lại`, { cause: 'version' });
  return f;
}
const stale = (f: FundRow) => Errors.conflict(`Quỹ năng suất kỳ ${f.period} vừa được người khác sửa — tải lại`, { cause: 'version' });

export type SuaNangSuatInput = FundHeadIn & VersionIn & { lines: FundLineIn[] };

export async function suaNangSuat(ctx: ActionContext, i: SuaNangSuatInput) {
  const head = await ctx.data.module(async (tx) => getFund(tx, i.id));
  if (!head) throw Errors.notFound(`quỹ năng suất ${i.id}`);
  assertBranch(ctx, head.branch_code);
  const h = headOf(i);
  throwIfBlocked('Quỹ năng suất chưa đúng — xem các ô được đánh dấu', checkFundHead(h));
  const snap = await payParams(ctx, periodEnd(head.period));
  return ctx.data.module(async (tx) => {
    const f = await lockFund(ctx, tx, i, ['draft'], 'sửa');
    await checkLineEmployees(tx, f.branch_code, i.lines);
    const c = compute(h, i.lines, snap.values.GIO_LAM_VIEC_NGAY, i.note ?? f.note);
    if (!(await updateFund(tx, f.id, i.version, c.values, ctx.actor.id))) throw stale(f);
    await replaceFundLines(tx, ctx.tenant.id, f.id, c.lines);
    return detail(tx, f.id);
  });
}

/** Bảng lương tháng đã gửi duyệt trở đi có dòng của người trong quỹ: đổi số chia lúc này làm bảng đó sai — trả lại bảng đó trước. */
async function assertRunsOpen(tx: Tx, f: FundRow, what: string) {
  const ids = (await fundLines(tx, f.id)).map((l) => l.employee_id);
  const locked = await lockedSalaryRuns(tx, f.period, ids);
  if (locked.length) {
    const names = locked.map((r) => r.branch_code).join(', ');
    throw Errors.conflict(`Không ${what} được: bảng lương tháng ${f.period} của ${names} có người trong quỹ đã gửi duyệt / ghi sổ — trả lại / bỏ ghi sổ bảng đó về nháp trước`,
      { findings: [{ code: 'NS_NSU_RUN_LOCKED', title: `Bảng lương tháng ${f.period} của ${names} không còn nháp`, level: 'block' }] });
  }
}

export async function duyetNangSuat(ctx: ActionContext, i: VersionIn) {
  return ctx.data.module(async (tx) => {
    const f = await lockFund(ctx, tx, i, ['draft'], 'duyệt');
    if (f.created_by === ctx.actor.id || f.updated_by === ctx.actor.id) {
      throw Errors.forbidden('Người lập / sửa quỹ năng suất không tự duyệt — nhờ người khác có quyền duyệt [NS_NSU_SOD]');
    }
    if (Number(f.fund) > 0 && !(Number(f.total_weight) > 0)) {
      throw oneBlock('lines', 'NS_NSU_NO_WEIGHT', 'Có quỹ năng suất nhưng chưa có ai có công / giờ hỗ trợ để chia — nhập công rồi lưu');
    }
    await assertRunsOpen(tx, f, 'duyệt quỹ');
    if (!(await setFundStatus(tx, f.id, i.version, 'draft', 'approved', ctx.actor.id))) throw stale(f);
    return detail(tx, f.id);
  });
}

export async function boDuyetNangSuat(ctx: ActionContext, i: VersionIn & { reason: string }) {
  return ctx.data.module(async (tx) => {
    const f = await lockFund(ctx, tx, i, ['approved'], 'bỏ duyệt');
    await assertRunsOpen(tx, f, 'bỏ duyệt quỹ');
    if (!(await setFundStatus(tx, f.id, i.version, 'approved', 'draft', ctx.actor.id, i.reason.trim()))) throw stale(f);
    return detail(tx, f.id);
  });
}

export async function huyNangSuat(ctx: ActionContext, i: VersionIn & { reason: string }) {
  return ctx.data.module(async (tx) => {
    const f = await lockFund(ctx, tx, i, ['draft'], 'huỷ');
    if (!(await setFundStatus(tx, f.id, i.version, 'draft', 'cancelled', ctx.actor.id, i.reason.trim()))) throw stale(f);
    return detail(tx, f.id);
  });
}
