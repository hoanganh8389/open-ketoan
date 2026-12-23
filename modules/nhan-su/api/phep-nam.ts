/**
 * Phép năm (PHASE-044 B7, §9 bản mô tả nghiệp vụ kế toán): sổ phép, cộng dồn khi chốt công, chặn vượt số dư, phiếu điều chỉnh có duyệt, chốt năm.
 *
 * - Chốt công một kỳ: mỗi nhân viên một dòng cộng dồn (tháng đủ điều kiện) và một dòng đã nghỉ (số công P). Số dư sau kỳ âm thì không chốt được.
 *   Mở lại công huỷ hai dòng đó; không mở lại được khi kỳ sau cùng năm đã chốt hoặc năm đã chốt phép.
 * - Đơn phép năm: lập và duyệt đều kiểm số dư còn lại trừ các đơn phép khác chưa vào bảng công đã chốt (NS_PN_OVER_BALANCE).
 * - Phiếu điều chỉnh (số dư đầu, sửa sai): người lập ≠ người duyệt (NS_PN_SOD). Không sửa năm đã chốt phép.
 * - Chốt năm (theo chi nhánh): cần bảng công tháng 12 đã chốt, không còn phiếu chờ duyệt; số dư cuối năm chuyển thành phép tồn năm sau, hết hạn theo cài đặt.
 * Không ghi sổ, không viết số tài khoản. Thanh toán phép chưa nghỉ đi bảng lương / quyết toán nghỉ việc (B8, B10).
 */
// [2026-12-12 05:30 PM khanhtd] PHASE-044 — B7: sổ phép, cộng dồn khi chốt công, chặn vượt số dư, phiếu điều chỉnh, chốt năm (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import type { Attendance, Calendar } from './domain/cham-cong.js';
import { periodEnd } from './domain/luong.js';
import {
  accrualOf, balanceOf, carryExpiry, checkAdjust, entitlement, nextPeriod, qualifies, requestDays, type Entry, type Finding,
} from './domain/phep-nam.js';
import { KEY } from './cai-dat.js';
import { P, assertBranch, oneBlock, scopeOf, throwIfBlocked, vnToday } from './service.js';
import { liveTimesheet, type TimesheetRow } from './store-cc.js';
import {
  annualRequests, asEntry, bookEmployees, branchCalendars, cancelCarry, cancelTimesheetEntries, carriedEmployees, entriesOf, getEntry, insertEntry,
  laterClosedTimesheet, listAdjusts, pendingAdjustCount, setEntryState, timesheetEntryEmployees, toEntry, usedCount, type EntryRow, type EntryStatus, type EntryValues,
} from './store-pn.js';
import { getEmployee, type Tx } from './store.js';

const yearEnd = (y: number) => `${y}-12-31`;
const yearOf = (d: string) => Number(d.slice(0, 4));
const round2 = (n: number) => Math.round(n * 100) / 100;
const split = (s?: string) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : null);
const ENTRY_LABEL: Record<EntryStatus, string> = { submitted: 'chờ duyệt', approved: 'đã duyệt', cancelled: 'đã huỷ' };

async function ledger(tx: Tx, ids: string[], year: number): Promise<Map<string, EntryRow[]>> {
  const m = new Map<string, EntryRow[]>(ids.map((id) => [id, []]));
  for (const r of await entriesOf(tx, ids, year)) m.get(r.employee_id)?.push(r);
  return m;
}

/**
 * Số ngày phép của các đơn phép năm (chờ duyệt / đã duyệt) chưa vào bảng công đã chốt, trong năm `year`.
 * Ngày thuộc kỳ đã chốt công của chi nhánh đã nằm ở dòng "đã nghỉ" nên bỏ qua.
 */
async function pendingDays(tx: Tx, employeeId: string, year: number, exceptId?: string): Promise<number> {
  let n = 0;
  for (const r of await annualRequests(tx, employeeId, year, exceptId)) n += await daysOfRequest(tx, { ...r, fromDate: r.from_date, toDate: r.to_date, halfDay: r.half_day, branchCode: r.branch_code }, year);
  return round2(n);
}

/** Số ngày phép một đơn chiếm trong năm `year`, theo lịch bảng công của chi nhánh (chưa lập bảng công: nghỉ Chủ nhật, không lễ). */
async function daysOfRequest(tx: Tx, r: { fromDate: string; toDate: string; halfDay: boolean; branchCode: string }, year: number): Promise<number> {
  const from = r.fromDate < `${year}-01-01` ? `${year}-01-01` : r.fromDate;
  const to = r.toDate > yearEnd(year) ? yearEnd(year) : r.toDate;
  if (from > to) return 0;
  const periods: string[] = [];
  for (let p = from.slice(0, 7); p <= to.slice(0, 7); p = nextPeriod(p)) periods.push(p);
  const cals = new Map((await branchCalendars(tx, r.branchCode, periods)).map((c) => [c.period, c]));
  const calOf = (p: string): Calendar => ({ period: p, weeklyOff: cals.get(p)?.weekly_off ?? [0], holidays: cals.get(p)?.holidays ?? [] });
  return requestDays({ fromDate: from, toDate: to, halfDay: r.halfDay }, calOf, (p) => cals.get(p)?.status === 'closed');
}

/**
 * Chặn đơn phép năm vượt số dư (lập, duyệt). Số dư tính tới ngày cuối của đơn (phép tồn quá hạn thì không dùng được).
 */
export async function assertLeaveBalance(tx: Tx, r: { id?: string; employeeId: string; fromDate: string; toDate: string; halfDay: boolean; branchCode: string }) {
  const e = await getEmployee(tx, r.employeeId);
  if (!e) return;
  const year = yearOf(r.fromDate);
  const asOf = r.toDate > yearEnd(year) ? yearEnd(year) : r.toDate;
  const bal = balanceOf((await entriesOf(tx, [r.employeeId], year)).map(asEntry), asOf);
  const others = await pendingDays(tx, r.employeeId, year, r.id);
  const mine = await daysOfRequest(tx, r, year);
  const avail = round2(bal.remaining - others);
  if (mine > avail) {
    throw oneBlock('toDate', 'NS_PN_OVER_BALANCE',
      `${e.code}: xin ${mine} ngày phép năm, còn ${Math.max(0, avail)} ngày${others ? ` (đã trừ ${others} ngày của đơn phép khác chưa chốt công)` : ''} — rút ngắn đơn, chuyển phần thiếu sang nghỉ không lương, hoặc lập phiếu điều chỉnh phép nếu số dư sai`);
  }
}

// ── Chốt công / mở lại công ───────────────────────────────────────────────────────────────────────────────────────────────────────

type PeriodEmp = { employeeId: string; employeeCode: string; employeeName: string; summary: Attendance };

/** Dòng sổ phép một kỳ công sinh ra khi chốt, và các lỗi chặn (số dư âm, nhân viên đã có dòng của kỳ từ bảng công khác). */
export async function planPeriod(ctx: ActionContext, tx: Tx, t: TimesheetRow, emps: PeriodEmp[]): Promise<{ findings: Finding[]; writes: EntryValues[] }> {
  const year = yearOf(t.period);
  const end = periodEnd(t.period);
  const std = Number(t.standard_days);
  const books = await ledger(tx, emps.map((e) => e.employeeId), year);
  const findings: Finding[] = [];
  const writes: EntryValues[] = [];
  for (const [k, x] of emps.entries()) {
    const e = await getEmployee(tx, x.employeeId);
    if (!e) continue;
    const rows = books.get(x.employeeId) ?? [];
    if (rows.some((r) => r.period === t.period && r.timesheet_id !== t.id)) {
      findings.push({ field: `employees[${k}].summary`, code: 'NS_PN_TWO_TIMESHEETS', title: `${x.employeeCode} ${x.employeeName}: sổ phép kỳ ${t.period} đã có từ bảng công của chi nhánh khác — mở lại bảng công đó, bỏ ngày của nhân viên này`, level: 'block' });
      continue;
    }
    const entries = rows.map(asEntry);
    const accrued = entries.filter((r) => r.kind === 'accrual');
    const q = qualifies(x.summary, std);
    const total = entitlement(e.annual_leave_base, e.hire_date, end).total;
    const acc = q ? Math.max(0, accrualOf(total, rows.filter((r) => r.kind === 'accrual' && r.qualifying).length + 1, round2(accrued.reduce((s, r) => s + r.days, 0)))) : 0;
    const used = x.summary.annualDays;
    const next: Entry[] = [...entries, { kind: 'accrual', period: t.period, days: acc, expiresOn: null }, { kind: 'used', period: t.period, days: used, expiresOn: null }];
    const bal = balanceOf(next, end);
    if (bal.remaining < 0) {
      findings.push({ field: `employees[${k}].summary`, code: 'NS_PN_OVER_BALANCE', title: `${x.employeeCode} ${x.employeeName}: nghỉ phép ${used} ngày, quỹ phép chỉ còn ${round2(bal.remaining + used)} — đổi phần vượt sang RO / R, hoặc lập phiếu điều chỉnh phép (số dư đầu)`, level: 'block' });
    }
    const base = { employeeId: x.employeeId, branchCode: t.branch_code, year, period: t.period, expiresOn: null, timesheetId: t.id, status: 'approved' as const, approvedBy: ctx.actor.id };
    writes.push({ ...base, kind: 'accrual', days: acc, qualifying: q, reason: q ? `Cộng phép tháng ${t.period}` : `Tháng ${t.period} không đủ 50% công chuẩn — không cộng phép` });
    if (used > 0) writes.push({ ...base, kind: 'used', days: used, qualifying: null, reason: `Nghỉ phép năm tháng ${t.period} (mã P)` });
  }
  return { findings, writes };
}

export async function writePeriod(ctx: ActionContext, tx: Tx, writes: EntryValues[]) {
  for (const w of writes) await insertEntry(tx, ctx.tenant.id, w, ctx.actor.id);
}

/** Trước khi mở lại công: chặn khi kỳ sau cùng năm đã chốt hoặc năm đã chốt phép; rồi huỷ dòng sổ phép của lần chốt. */
export async function reopenPeriod(ctx: ActionContext, tx: Tx, t: TimesheetRow, reason: string) {
  const later = await laterClosedTimesheet(tx, t.branch_code, t.period);
  if (later) {
    throw Errors.conflict(`Kỳ ${later} của chi nhánh ${t.branch_code} đã chốt công — mở lại kỳ đó trước (phép cộng dồn tính nối tiếp từng tháng)`,
      { findings: [{ field: 'status', code: 'NS_CC_LATER_CLOSED', title: `Kỳ ${later} đã chốt công`, level: 'block' }] });
  }
  const touched = await timesheetEntryEmployees(tx, t.id);
  const carried = await carriedEmployees(tx, touched, yearOf(t.period) + 1);
  if (carried.length) {
    throw Errors.conflict(`Năm ${yearOf(t.period)} đã chốt phép (đã chuyển phép tồn) — mở lại chốt năm trước rồi mới mở lại công`,
      { findings: [{ field: 'status', code: 'NS_PN_YEAR_CLOSED', title: `Năm ${yearOf(t.period)} đã chốt phép`, level: 'block' }] });
  }
  await cancelTimesheetEntries(tx, t.id, `Mở lại công: ${reason}`, ctx.actor.id);
}

// ── Sổ phép ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function soPhep(ctx: ActionContext, i: { year: number; branchCodes?: string; asOf?: string }) {
  const today = vnToday();
  const asOf = i.asOf ?? (today > yearEnd(i.year) ? yearEnd(i.year) : today);
  return ctx.data.module(async (tx) => {
    const emps = await bookEmployees(tx, scopeOf(ctx, split(i.branchCodes)), i.year);
    const books = await ledger(tx, emps.map((e) => e.id), i.year);
    const soon = addDays(asOf, 60);
    const items = await Promise.all(emps.map(async (e) => {
      const ent = entitlement(e.annual_leave_base, e.hire_date, yearEnd(i.year));
      const bal = balanceOf((books.get(e.id) ?? []).map(asEntry), asOf);
      const pending = await pendingDays(tx, e.id, i.year);
      return {
        employeeId: e.id, employeeCode: e.code, employeeName: e.full_name, branchCode: e.branch_code, hireDate: e.hire_date, isActive: e.is_active,
        baseDays: ent.base, seniorityDays: ent.seniority, entitlement: ent.total, ...bal, pending, available: round2(bal.remaining - pending),
        carryExpiringSoon: bal.carryLeft > 0 && !!bal.carryExpiresOn && bal.carryExpiresOn >= asOf && bal.carryExpiresOn <= soon,
      };
    }));
    return { year: i.year, asOf, items, count: items.length };
  });
}

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export async function chiTietPhep(ctx: ActionContext, i: { employeeId: string; year: number }) {
  const today = vnToday();
  const asOf = today > yearEnd(i.year) ? yearEnd(i.year) : today;
  return ctx.data.module(async (tx) => {
    const e = await getEmployee(tx, i.employeeId);
    if (!e) throw Errors.notFound(`hồ sơ nhân viên ${i.employeeId}`);
    assertBranch(ctx, e.branch_code);
    const all = await entriesOf(tx, [e.id], i.year, true);
    const ent = entitlement(e.annual_leave_base, e.hire_date, yearEnd(i.year));
    const bal = balanceOf(all.filter((r) => r.status === 'approved').map(asEntry), asOf);
    const pending = await pendingDays(tx, e.id, i.year);
    return {
      employeeId: e.id, employeeCode: e.code, employeeName: e.full_name, branchCode: e.branch_code, hireDate: e.hire_date, year: i.year, asOf,
      baseDays: ent.base, seniorityDays: ent.seniority, entitlement: ent.total, ...bal, pending, available: round2(bal.remaining - pending),
      entries: all.map(toEntry),
    };
  });
}

// ── Phiếu điều chỉnh phép ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsPhieuPhep(ctx: ActionContext, i: { year?: number; status?: EntryStatus; branchCodes?: string }) {
  return ctx.data.module(async (tx) => {
    const items = (await listAdjusts(tx, { branches: scopeOf(ctx, split(i.branchCodes)), year: i.year, status: i.status })).map(toEntry);
    return { items, count: items.length };
  });
}

export async function branchOfEntry(tx: Tx, id: string): Promise<string | undefined> {
  return (await getEntry(tx, id))?.branch_code;
}

async function assertYearOpen(tx: Tx, employeeId: string, year: number, code: string) {
  if ((await carriedEmployees(tx, [employeeId], year + 1)).length) {
    throw Errors.conflict(`${code}: năm ${year} đã chốt phép (đã chuyển phép tồn sang ${year + 1}) — điều chỉnh vào năm ${year + 1}`,
      { findings: [{ field: 'year', code: 'NS_PN_YEAR_CLOSED', title: `Năm ${year} đã chốt phép`, level: 'block' }] });
  }
}

/** Số dư còn dùng được của nhân viên trong năm (trừ đơn phép chưa chốt công), tính tới hôm nay hoặc cuối năm. */
async function availableOf(tx: Tx, employeeId: string, year: number): Promise<number> {
  const today = vnToday();
  const asOf = today > yearEnd(year) ? yearEnd(year) : today < `${year}-01-01` ? `${year}-01-01` : today;
  const bal = balanceOf((await entriesOf(tx, [employeeId], year)).map(asEntry), asOf);
  return round2(bal.remaining - await pendingDays(tx, employeeId, year));
}

export async function lapPhieuPhep(ctx: ActionContext, i: { employeeId: string; year: number; days: number; reason: string }) {
  throwIfBlocked('Phiếu điều chỉnh phép chưa đúng — xem các ô được đánh dấu', checkAdjust(i));
  return ctx.data.module(async (tx) => {
    const e = await getEmployee(tx, i.employeeId);
    if (!e) throw oneBlock('employeeId', 'NS_PN_EMPLOYEE', `Không có hồ sơ nhân viên ${i.employeeId}`);
    assertBranch(ctx, e.branch_code);
    if (!e.is_active) throw oneBlock('employeeId', 'NS_PN_EMPLOYEE', `Hồ sơ ${e.code} đã ngừng dùng`);
    await assertYearOpen(tx, e.id, i.year, e.code);
    const id = await insertEntry(tx, ctx.tenant.id, {
      employeeId: e.id, branchCode: e.branch_code, year: i.year, kind: 'adjust', period: null, days: i.days, expiresOn: null, timesheetId: null, qualifying: null,
      status: 'submitted', reason: i.reason.trim(), approvedBy: null,
    }, ctx.actor.id);
    return toEntry((await getEntry(tx, id))!);
  });
}

async function lockAdjust(ctx: ActionContext, tx: Tx, i: { id: string; version: number }, allowed: EntryStatus[], what: string): Promise<EntryRow> {
  const r = await getEntry(tx, i.id, true);
  if (!r || r.kind !== 'adjust') throw Errors.notFound(`phiếu điều chỉnh phép ${i.id}`);
  assertBranch(ctx, r.branch_code);
  if (!allowed.includes(r.status)) throw Errors.conflict(`Phiếu điều chỉnh phép của ${r.employee_code} đang ${ENTRY_LABEL[r.status]} — không ${what} được`, { cause: 'state', status: r.status });
  if (r.row_version !== i.version) throw Errors.conflict(`Phiếu điều chỉnh phép của ${r.employee_code} vừa được người khác sửa — tải lại`, { cause: 'version' });
  return r;
}
const stale = () => Errors.conflict('Phiếu điều chỉnh phép vừa được người khác sửa — tải lại', { cause: 'version' });

export async function duyetPhieuPhep(ctx: ActionContext, i: { id: string; version: number }) {
  return ctx.data.module(async (tx) => {
    const r = await lockAdjust(ctx, tx, i, ['submitted'], 'duyệt');
    if (r.created_by === ctx.actor.id) throw Errors.forbidden('Người lập phiếu điều chỉnh phép không tự duyệt phiếu của mình [NS_PN_SOD]');
    await assertYearOpen(tx, r.employee_id, r.year, r.employee_code);
    const days = Number(r.days);
    if (days < 0) {
      const avail = await availableOf(tx, r.employee_id, r.year);
      if (avail + days < 0) throw oneBlock('days', 'NS_PN_OVER_BALANCE', `${r.employee_code}: trừ ${-days} ngày làm số dư phép âm (còn ${avail} ngày, đã trừ đơn phép chưa chốt công)`);
    }
    if (!(await setEntryState(tx, r.id, i.version, ['submitted'], 'approved', null, ctx.actor.id))) throw stale();
    return toEntry((await getEntry(tx, r.id))!);
  });
}

export async function huyPhieuPhep(ctx: ActionContext, i: { id: string; version: number; note: string }) {
  return ctx.data.module(async (tx) => {
    const r = await lockAdjust(ctx, tx, i, ['submitted', 'approved'], 'huỷ');
    if (r.status === 'approved') {
      if (!ctx.can(P.pnDuyet)) throw Errors.forbidden('Huỷ phiếu điều chỉnh phép đã duyệt cần quyền duyệt phép (nhan-su:annual-leave-approve)');
      await assertYearOpen(tx, r.employee_id, r.year, r.employee_code);
      const days = Number(r.days);
      if (days > 0) {
        const avail = await availableOf(tx, r.employee_id, r.year);
        if (avail - days < 0) throw oneBlock('days', 'NS_PN_OVER_BALANCE', `${r.employee_code}: huỷ phiếu cộng ${days} ngày làm số dư phép âm (còn ${avail} ngày) — nhân viên đã nghỉ phần phép này`);
      }
    }
    if (!(await setEntryState(tx, r.id, i.version, ['submitted', 'approved'], 'cancelled', i.note.trim(), ctx.actor.id))) throw stale();
    return toEntry((await getEntry(tx, r.id))!);
  });
}

// ── Chốt năm ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function chotNamPhep(ctx: ActionContext, i: { year: number; branchCode: string }) {
  assertBranch(ctx, i.branchCode);
  const mmdd = await ctx.settings.get<unknown>(KEY.leaveCarryExpiry);
  const expiresOn = carryExpiry(i.year + 1, typeof mmdd === 'string' ? mmdd.trim() : null);
  return ctx.data.module(async (tx) => {
    const dec = await liveTimesheet(tx, `${i.year}-12`, i.branchCode);
    const f: Finding[] = [];
    if (!dec || dec.status !== 'closed') f.push({ field: 'year', code: 'NS_PN_YEAR_OPEN', title: `Bảng công tháng 12/${i.year} của chi nhánh ${i.branchCode} chưa chốt — chốt công trước khi chốt phép năm`, level: 'block' });
    const pend = await pendingAdjustCount(tx, i.branchCode, i.year);
    if (pend) f.push({ field: 'year', code: 'NS_PN_ADJUST_PENDING', title: `Còn ${pend} phiếu điều chỉnh phép năm ${i.year} chờ duyệt — duyệt / huỷ trước`, level: 'block' });
    throwIfBlocked('Chưa chốt phép năm được — xem các mục được đánh dấu', f);
    const emps = await bookEmployees(tx, [i.branchCode], i.year);
    if ((await carriedEmployees(tx, emps.map((e) => e.id), i.year + 1)).length) {
      throw Errors.conflict(`Năm ${i.year} của chi nhánh ${i.branchCode} đã chốt phép`, { findings: [{ field: 'year', code: 'NS_PN_YEAR_CLOSED', title: `Năm ${i.year} đã chốt phép`, level: 'block' }] });
    }
    const books = await ledger(tx, emps.map((e) => e.id), i.year);
    const items = [];
    for (const e of emps) {
      const bal = balanceOf((books.get(e.id) ?? []).map(asEntry), yearEnd(i.year));
      if (bal.remaining > 0) {
        await insertEntry(tx, ctx.tenant.id, {
          employeeId: e.id, branchCode: e.branch_code, year: i.year + 1, kind: 'carry_in', period: null, days: bal.remaining, expiresOn, timesheetId: null,
          qualifying: null, status: 'approved', reason: `Phép tồn năm ${i.year}`, approvedBy: ctx.actor.id,
        }, ctx.actor.id);
      }
      items.push({ employeeId: e.id, employeeCode: e.code, employeeName: e.full_name, remaining: bal.remaining, carried: Math.max(0, bal.remaining), expiresOn });
    }
    return { year: i.year, branchCode: i.branchCode, expiresOn, items, count: items.length };
  });
}

export async function moLaiNamPhep(ctx: ActionContext, i: { year: number; branchCode: string; reason: string }) {
  assertBranch(ctx, i.branchCode);
  return ctx.data.module(async (tx) => {
    const emps = await bookEmployees(tx, [i.branchCode], i.year + 1);
    const carried = await carriedEmployees(tx, emps.map((e) => e.id), i.year + 1);
    if (!carried.length) throw Errors.conflict(`Năm ${i.year} của chi nhánh ${i.branchCode} chưa chốt phép`, { findings: [{ field: 'year', code: 'NS_PN_YEAR_NOT_CLOSED', title: `Năm ${i.year} chưa chốt phép`, level: 'block' }] });
    if (await usedCount(tx, carried, i.year + 1)) {
      throw Errors.conflict(`Đã chốt công các tháng năm ${i.year + 1} có nghỉ phép (đã trừ phép tồn) — mở lại các kỳ đó trước`,
        { findings: [{ field: 'year', code: 'NS_PN_CARRY_USED', title: `Phép tồn sang ${i.year + 1} đã được dùng`, level: 'block' }] });
    }
    const n = await cancelCarry(tx, carried, i.year + 1, `Mở lại chốt phép năm ${i.year}: ${i.reason.trim()}`, ctx.actor.id);
    return { year: i.year, branchCode: i.branchCode, cancelled: n };
  });
}
