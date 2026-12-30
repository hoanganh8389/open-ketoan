/**
 * Chấm công (PHASE-044 B6, S044-8): ca làm việc, bảng công kỳ × chi nhánh, đơn từ có duyệt, chốt / mở lại công.
 *
 * - Bảng công lập cho một kỳ × một chi nhánh, mỗi nhân viên một dòng mỗi ngày trong khoảng hợp đồng: mặc định X ngày thường, N nghỉ tuần, L lễ.
 *   Đơn đã duyệt ghi vào ngày công (source = request). Người chấm sửa tay từng ngày (source = manual).
 * - open —chốt→ closed —mở lại (lý do)→ open; open —huỷ→ cancelled. Bảng lương chỉ lấy công từ bảng đã chốt; bảng lương đã gửi duyệt trở đi thì
 *   không mở lại được công (trả lại bảng lương trước).
 * - Đơn: submitted → approved / rejected; submitted / approved → cancelled. Duyệt / huỷ đơn chạm ngày thuộc bảng công đã chốt thì chặn.
 * - Người lập đơn không tự duyệt đơn của mình (phân tách nhiệm vụ, NS_DT_SOD).
 * - Không ghi sổ, không viết số tài khoản.
 */
// [2026-12-12 10:10 AM khanhtd] PHASE-044 — B6 (S044-8): nghiệp vụ ca, bảng công, đơn từ, chốt công (đóng góp)
// [2026-12-12 04:15 PM khanhtd] PHASE-044 — B6: trần chốt công = công chuẩn + ngày lễ (bản mô tả §3.2 bước 3) (đóng góp)
// [2026-12-12 05:50 PM khanhtd] PHASE-044 — B7: chốt công ghi sổ phép, mở lại công huỷ; đơn phép năm chặn vượt số dư (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import {
  checkCalendar, checkDay, checkRequest, compEarned, compUsed, datesOf, defaultDayCode, otMonthHours, overOtWarn, requestEffects, standardDaysOf, summarize,
  type Attendance, type Calendar, type DayCode, type DayIn, type Finding, type HalfCode, type LeaveKind, type OtMode,
} from './domain/cham-cong.js';
import { periodEnd, periodStart } from './domain/luong.js';
import { checkSupportBranch } from './domain/chia-chi-phi.js';
import { assertLeaveBalance, planPeriod, reopenPeriod, writePeriod } from './phep-nam.js';
import { posDay, type PosPunch, type PosReview } from './domain/cham-cong-pos.js';
import { punchesForEmployees, unmatchedCount } from './store-ccpos.js';
import { compRatio, holidays, otWarnHours } from './cai-dat.js';
import { assertBranch, oneBlock, scopeOf, throwIfBlocked } from './service.js';
import { REQUEST_FLOW, TIMESHEET_FLOW, planStep } from './quy-trinh.js';
import {
  approvedRequests, compBalance, compOtHoursByEmployee, getRequest, setOtMode, getShift, getTimesheet, insertRequest, insertShift, insertTimesheet, listRequests, listShifts, listTimesheets, liveTimesheet,
  overlappingLeave, pendingRequestCount, pruneDays, setRequestState, setTimesheetState, shiftByCode, timesheetDays, timesheetStaff, toRequest, toShift, toTimesheet,
  touchTimesheet, updateShift, updateTimesheetHeader, upsertDay,
  type DayDbRow, type RequestRow, type RequestStatus, type TimesheetRow, type TimesheetStatus,
} from './store-cc.js';
import { branches, getEmployee, openRun, getRun, type Tx } from './store.js';

const n = (s: string) => Number(s);
const calOf = (t: Pick<TimesheetRow, 'period' | 'weekly_off' | 'holidays'>): Calendar => ({ period: t.period, weeklyOff: t.weekly_off, holidays: t.holidays });
const split = (s?: string) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : null);

// ── Ca làm việc ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsCa(ctx: ActionContext) {
  return ctx.data.module(async (tx) => { const items = (await listShifts(tx)).map(toShift); return { items, count: items.length }; });
}

export type ShiftIn = { id?: string; version?: number; code: string; name: string; startTime: string; endTime: string; breakMinutes: number; nightHours: number; isActive: boolean };

/** Số giờ làm của ca = (ra − vào, qua đêm thì cộng 24h) − nghỉ giữa ca. */
export function shiftHours(start: string, end: string, breakMinutes: number): number {
  const m = (t: string) => { const [h, mm] = t.split(':').map(Number) as [number, number]; return h * 60 + mm; };
  let span = m(end) - m(start);
  if (span <= 0) span += 1440;
  return Math.round(((span - breakMinutes) / 60) * 100) / 100;
}

export async function luuCa(ctx: ActionContext, i: ShiftIn) {
  const workHours = shiftHours(i.startTime, i.endTime, i.breakMinutes);
  const f: Finding[] = [];
  if (!(workHours > 0)) f.push({ field: 'breakMinutes', code: 'NS_CC_SHIFT_HOURS', title: 'Nghỉ giữa ca dài hơn cả ca — kiểm tra giờ vào / ra', level: 'block' });
  if (i.nightHours > workHours) f.push({ field: 'nightHours', code: 'NS_CC_SHIFT_HOURS', title: `Giờ đêm của ca không quá giờ làm (${workHours})`, level: 'block' });
  throwIfBlocked('Ca làm việc chưa đúng — xem các ô được đánh dấu', f);
  const v = { code: i.code.trim(), name: i.name.trim(), startTime: i.startTime, endTime: i.endTime, breakMinutes: i.breakMinutes, workHours, nightHours: i.nightHours, isActive: i.isActive };
  return ctx.data.module(async (tx) => {
    if (i.id) {
      const cur = await getShift(tx, i.id);
      if (!cur) throw Errors.notFound(`ca ${i.id}`);
      if (cur.code !== v.code) throw oneBlock('code', 'NS_CC_SHIFT_CODE', 'Không đổi mã ca đã lập — lập ca mới, ngừng dùng ca cũ');
      if (!(await updateShift(tx, i.id, i.version ?? -1, v, ctx.actor.id))) throw Errors.conflict(`Ca ${v.code} vừa được người khác sửa — tải lại`, { cause: 'version' });
      return toShift((await getShift(tx, i.id))!);
    }
    if (await shiftByCode(tx, v.code)) throw oneBlock('code', 'NS_CC_SHIFT_CODE', `Đã có ca mã ${v.code}`);
    const id = await insertShift(tx, ctx.tenant.id, v, ctx.actor.id);
    return toShift((await getShift(tx, id))!);
  });
}

// ── Bảng công: đọc ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const toDay = (d: DayDbRow) => ({
  id: d.id, date: d.work_date, code: d.code, halfCode: d.half_code, shiftCode: d.shift_code, otHours: n(d.ot_hours), nightHours: n(d.night_hours),
  otNightHours: n(d.ot_night_hours), source: d.source, requestId: d.request_id, note: d.note, supportBranch: d.support_branch, workHours: n(d.work_hours),
});
const asRow = (d: DayDbRow) => ({ date: d.work_date, code: d.code, halfCode: d.half_code, otHours: n(d.ot_hours), nightHours: n(d.night_hours), otNightHours: n(d.ot_night_hours), workHours: n(d.work_hours) });

export async function dsBangCong(ctx: ActionContext, i: { period?: string; branchCodes?: string; status?: TimesheetStatus }) {
  return ctx.data.module(async (tx) => {
    const items = (await listTimesheets(tx, { period: i.period, status: i.status, branches: scopeOf(ctx, split(i.branchCodes)) })).map(toTimesheet);
    return { items, count: items.length };
  });
}

async function detail(tx: Tx, id: string) {
  const t = await getTimesheet(tx, id);
  if (!t) throw Errors.notFound(`bảng công ${id}`);
  const cal = calOf(t);
  const staff = await timesheetStaff(tx, t.branch_code, periodStart(t.period), periodEnd(t.period));
  const byEmp = new Map<string, DayDbRow[]>();
  for (const d of await timesheetDays(tx, id)) { const a = byEmp.get(d.employee_id) ?? []; a.push(d); byEmp.set(d.employee_id, a); }
  const names = new Map(staff.map((s) => [s.employee_id, s]));
  const ids = [...new Set([...byEmp.keys(), ...staff.map((s) => s.employee_id)])];
  const employees = await Promise.all(ids.map(async (eid) => {
    const s = names.get(eid) ?? await getEmployee(tx, eid).then((e) => (e ? { employee_id: e.id, code: e.code, full_name: e.full_name, from_date: '', to_date: '' } : null));
    const days = byEmp.get(eid) ?? [];
    return {
      employeeId: eid, employeeCode: s?.code ?? eid, employeeName: s?.full_name ?? '', fromDate: s?.from_date || null, toDate: s?.to_date || null,
      inStaff: names.has(eid), days: days.map(toDay), summary: summarize(days.map(asRow), cal),
    };
  }));
  employees.sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
  return {
    ...toTimesheet(t), dates: datesOf(t.period),
    pendingRequests: await pendingRequestCount(tx, t.branch_code, periodStart(t.period), periodEnd(t.period)),
    staffChanged: employees.some((e) => !e.inStaff || !e.days.length),
    employees,
  };
}

// [2026-12-29 02:10 PM khanhtd] PHASE-044 — mốc cảnh báo giờ làm thêm / tháng (NSU09) đọc ngoài giao dịch; mỗi nhân viên có tổng giờ làm thêm và cờ vượt mốc (đóng góp)
export async function chiTietBangCong(ctx: ActionContext, id: string) {
  const warn = await otWarnHours(ctx);
  return ctx.data.module(async (tx) => {
    const d = await detail(tx, id);
    assertBranch(ctx, d.branchCode);
    // [2026-12-29 04:27 PM khanhtd] PHASE-044 — giờ làm thêm tính nghỉ bù (không nằm trong bảng công) vẫn cộng vào cảnh báo (đóng góp)
    const comp = await compOtHoursByEmployee(tx, d.branchCode, periodStart(d.period), periodEnd(d.period));
    const employees = d.employees.map((e) => { const ot = Math.round((otMonthHours(e.summary) + (comp.get(e.employeeId) ?? 0)) * 100) / 100; return { ...e, otHours: ot, compOtHours: comp.get(e.employeeId) ?? 0, otOver: overOtWarn(ot, warn) }; });
    return { ...d, employees, otWarnHours: warn, otOverCount: employees.filter((e) => e.otOver).length };
  });
}

/** Chi nhánh của bảng công cho `branchOf`. */
export async function branchOfTimesheet(tx: Tx, id: string): Promise<string | undefined> {
  return (await getTimesheet(tx, id))?.branch_code;
}
export async function branchOfRequest(tx: Tx, id: string): Promise<string | undefined> {
  return (await getRequest(tx, id))?.branch_code;
}

// ── Bảng công: lập, cập nhật ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Ghi một đơn đã duyệt vào các ngày của bảng công đang mở. `only` = chỉ ghi vào các ngày vừa tạo. */
async function applyRequest(ctx: ActionContext, tx: Tx, t: TimesheetRow, r: RequestRow, only?: Set<string>) {
  const rows = new Map((await timesheetDays(tx, t.id, r.employee_id)).map((d) => [d.work_date, d]));
  for (const e of requestEffects({ kind: r.kind, fromDate: r.from_date, toDate: r.to_date, halfDay: r.half_day, hours: n(r.hours), nightHours: n(r.night_hours), otMode: r.ot_mode }, calOf(t))) {
    const d = rows.get(e.date);
    if (!d || (only && !only.has(`${r.employee_id}|${e.date}`))) continue; // ngoài khoảng hợp đồng
    const base = { employeeId: r.employee_id, date: e.date, shiftCode: d.shift_code, note: d.note, source: 'request' as const, requestId: r.id };
    if (e.set) {
      await upsertDay(tx, ctx.tenant.id, t.id, { ...base, code: e.set.code, halfCode: e.set.halfCode, otHours: n(d.ot_hours), nightHours: n(d.night_hours), otNightHours: n(d.ot_night_hours), supportBranch: r.kind === 'support' ? r.support_branch : null }, ctx.actor.id);
    } else if (e.addOt) {
      await upsertDay(tx, ctx.tenant.id, t.id, {
        ...base, code: d.code, halfCode: d.half_code, otHours: n(d.ot_hours) + e.addOt.hours,
        nightHours: n(d.night_hours) + e.addOt.nightHours, otNightHours: n(d.ot_night_hours) + e.addOt.nightHours, supportBranch: d.support_branch,
      }, ctx.actor.id);
    }
  }
}

/** Gỡ một đơn khỏi bảng công đang mở: ngày nghỉ về mã mặc định của lịch, giờ làm thêm trừ lại. */
async function revertRequest(ctx: ActionContext, tx: Tx, t: TimesheetRow, r: RequestRow) {
  const cal = calOf(t);
  for (const d of (await timesheetDays(tx, t.id, r.employee_id)).filter((x) => x.request_id === r.id)) {
    const base = { employeeId: r.employee_id, date: d.work_date, shiftCode: d.shift_code, note: d.note, requestId: null };
    if (r.kind === 'ot') {
      const h = n(r.hours); const nh = n(r.night_hours);
      await upsertDay(tx, ctx.tenant.id, t.id, {
        ...base, code: d.code, halfCode: d.half_code, source: 'manual', otHours: Math.max(0, n(d.ot_hours) - h),
        nightHours: Math.max(0, n(d.night_hours) - nh), otNightHours: Math.max(0, n(d.ot_night_hours) - nh), supportBranch: d.support_branch,
      }, ctx.actor.id);
    } else {
      await upsertDay(tx, ctx.tenant.id, t.id, {
        ...base, code: defaultDayCode(d.work_date, cal), halfCode: null, source: 'auto', otHours: n(d.ot_hours), nightHours: n(d.night_hours), otNightHours: n(d.ot_night_hours),
      }, ctx.actor.id);
    }
  }
}

/**
 * Đồng bộ ngày công với danh sách nhân viên và lịch hiện hành: thêm ngày còn thiếu (mã mặc định), đặt lại mã của ngày chưa ai sửa (source auto)
 * theo lịch mới, bỏ ngày ngoài khoảng hợp đồng; ghi đơn đã duyệt vào các ngày vừa thêm.
 */
async function syncDays(ctx: ActionContext, tx: Tx, t: TimesheetRow) {
  const cal = calOf(t);
  const from = periodStart(t.period); const to = periodEnd(t.period);
  const staff = await timesheetStaff(tx, t.branch_code, from, to);
  await pruneDays(tx, t.id, staff.map((s) => ({ employeeId: s.employee_id, from: s.from_date, to: s.to_date })));
  const have = new Map((await timesheetDays(tx, t.id)).map((d) => [`${d.employee_id}|${d.work_date}`, d]));
  const added = new Set<string>();
  for (const s of staff) {
    for (const date of datesOf(t.period).filter((d) => d >= s.from_date && d <= s.to_date)) {
      const key = `${s.employee_id}|${date}`;
      const cur = have.get(key);
      const code = defaultDayCode(date, cal);
      if (!cur) {
        added.add(key);
        await upsertDay(tx, ctx.tenant.id, t.id, { employeeId: s.employee_id, date, code, halfCode: null, shiftCode: null, otHours: 0, nightHours: 0, otNightHours: 0, source: 'auto', requestId: null, note: '' }, ctx.actor.id);
      } else if (cur.source === 'auto' && cur.code !== code) {
        await upsertDay(tx, ctx.tenant.id, t.id, { employeeId: s.employee_id, date, code, halfCode: null, shiftCode: cur.shift_code, otHours: n(cur.ot_hours), nightHours: n(cur.night_hours), otNightHours: n(cur.ot_night_hours), source: 'auto', requestId: null, note: cur.note }, ctx.actor.id);
      }
    }
  }
  if (added.size) for (const r of await approvedRequests(tx, t.branch_code, from, to)) await applyRequest(ctx, tx, t, r, added);
}

export type LapCongInput = { period: string; branchCode: string; standardDays?: number; weeklyOff?: number[]; holidays?: string[]; note?: string };

export async function lapBangCong(ctx: ActionContext, i: LapCongInput) {
  const weeklyOff = i.weeklyOff ?? [0];
  const holidays = [...new Set(i.holidays ?? [])].sort();
  const standardDays = i.standardDays ?? (/^\d{4}-(0[1-9]|1[0-2])$/.test(i.period) ? standardDaysOf(i.period, weeklyOff) : 0);
  throwIfBlocked('Bảng công chưa đúng — xem các ô được đánh dấu', checkCalendar({ period: i.period, standardDays, weeklyOff, holidays }));
  assertBranch(ctx, i.branchCode);
  return ctx.data.module(async (tx) => {
    if (!(await branches(tx)).some((b) => b.code === i.branchCode)) throw oneBlock('branchCode', 'NS_NV_BRANCH_UNKNOWN', `Không có chi nhánh ${i.branchCode} trong danh mục`);
    const live = await liveTimesheet(tx, i.period, i.branchCode);
    if (live) {
      throw Errors.conflict(`Kỳ ${i.period} của chi nhánh ${i.branchCode} đã có bảng công — mở bảng đó, hoặc huỷ rồi lập lại`,
        { findings: [{ field: 'period', code: 'NS_CC_EXISTS', title: `Kỳ ${i.period} chi nhánh ${i.branchCode} đã có bảng công`, level: 'block' }], timesheetId: live.id });
    }
    if (!(await timesheetStaff(tx, i.branchCode, periodStart(i.period), periodEnd(i.period))).length) {
      throw oneBlock('branchCode', 'NS_CC_NO_EMPLOYEE', `Chi nhánh ${i.branchCode} không có nhân viên đang dùng có hợp đồng đã duyệt trong kỳ ${i.period}`);
    }
    const id = await insertTimesheet(tx, ctx.tenant.id, { period: i.period, branchCode: i.branchCode, standardDays, weeklyOff, holidays, note: (i.note ?? '').trim() }, ctx.actor.id);
    await syncDays(ctx, tx, (await getTimesheet(tx, id))!);
    return detail(tx, id);
  });
}

type VersionIn = { id: string; version: number };

/** Đọc + khoá bảng công; lõi (vòng đời nhan-su.bang-cong ở modules/phan-quyen/permissions/nhan-su.json) quyết định chuyển `verb`; rồi kiểm phiên bản. */
// [2026-12-14 03:55 PM khanhtd] PHASE-044 — Framework-First: chốt / mở lại / huỷ bảng công đi Workflow lõi (đóng góp)
async function lockTs(ctx: ActionContext, tx: Tx, i: VersionIn, verb: 'chot' | 'mo-lai' | 'huy' | 'sua', reason?: string): Promise<TimesheetRow> {
  const t = await getTimesheet(tx, i.id, true);
  if (!t) throw Errors.notFound(`bảng công ${i.id}`);
  assertBranch(ctx, t.branch_code);
  if (verb === 'sua') {
    // Sửa nội dung: chỉ khi trạng thái thuộc nhóm draft của workflow (Workflow.editable)
    if (!TIMESHEET_FLOW.editable(t.status)) throw Errors.conflict(`Bảng công kỳ ${t.period} đang ở trạng thái "${TIMESHEET_FLOW.label(t.status).toLowerCase()}" — không sửa được`, { cause: 'state', status: t.status });
  } else planStep(ctx, TIMESHEET_FLOW, verb, { id: t.id, status: t.status, createdBy: t.created_by }, { subject: `Bảng công kỳ ${t.period}`, reason });
  if (t.row_version !== i.version) throw Errors.conflict(`Bảng công kỳ ${t.period} vừa được người khác sửa — tải lại`, { cause: 'version' });
  return t;
}
const staleTs = (t: TimesheetRow) => Errors.conflict(`Bảng công kỳ ${t.period} vừa được người khác sửa — tải lại`, { cause: 'version' });

export type SuaCongInput = VersionIn & { standardDays: number; weeklyOff: number[]; holidays: string[]; note?: string };

/** Sửa lịch (công chuẩn, nghỉ tuần, lễ) và cập nhật danh sách nhân viên của bảng công đang mở. */
export async function suaBangCong(ctx: ActionContext, i: SuaCongInput) {
  return ctx.data.module(async (tx) => {
    const t = await lockTs(ctx, tx, i, 'sua');
    const holidays = [...new Set(i.holidays)].sort();
    throwIfBlocked('Bảng công chưa đúng — xem các ô được đánh dấu', checkCalendar({ period: t.period, standardDays: i.standardDays, weeklyOff: i.weeklyOff, holidays }));
    if (!(await updateTimesheetHeader(tx, t.id, i.version, { standardDays: i.standardDays, weeklyOff: i.weeklyOff, holidays, note: (i.note ?? t.note).trim() }, ctx.actor.id))) throw staleTs(t);
    await syncDays(ctx, tx, (await getTimesheet(tx, t.id))!);
    return detail(tx, t.id);
  });
}

export type DayEdit = Omit<DayIn, 'nightHours'> & { employeeId: string; nightHours?: number; supportBranch?: string | null };

/** Sửa tay ngày công của bảng đang mở. Lỗi trỏ `days[k].<ô>`. */
// [2026-12-16 10:22 PM khanhtd] PHASE-044 — nhập Excel: tách thân hàm lưu thành hàm nhận tx để trình nhập chạy từng dòng trong SAVEPOINT (đóng góp)
export async function ngayCong(ctx: ActionContext, i: VersionIn & { days: DayEdit[] }) {
  return ctx.data.module((tx) => ngayCongTx(ctx, tx, i));
}

/** Thân của ngayCong trong giao dịch có sẵn. */
export async function ngayCongTx(ctx: ActionContext, tx: Tx, i: VersionIn & { days: DayEdit[] }) {
  {
    const t = await lockTs(ctx, tx, i, 'sua');
    const cal = calOf(t);
    const have = new Map((await timesheetDays(tx, t.id)).map((d) => [`${d.employee_id}|${d.work_date}`, d]));
    const shifts = new Map((await listShifts(tx)).map((s) => [s.code, s]));
    const live = new Set((await branches(tx)).map((b) => b.code));
    const f: Finding[] = [];
    const vals = i.days.map((d, k) => {
      const field = `days[${k}]`;
      if (!have.has(`${d.employeeId}|${d.date}`)) f.push({ field: `${field}.date`, code: 'NS_CC_DAY_OUT', title: `Nhân viên ${d.employeeId} không có ngày ${d.date} trong bảng công (ngoài hợp đồng / không thuộc chi nhánh)`, level: 'block' });
      const sh = d.shiftCode ? shifts.get(d.shiftCode) : null;
      if (d.shiftCode && (!sh || !sh.is_active)) f.push({ field: `${field}.shiftCode`, code: 'NS_CC_SHIFT_UNKNOWN', title: `Không có ca ${d.shiftCode} đang dùng`, level: 'block' });
      const nightHours = d.nightHours ?? (sh ? n(sh.night_hours) : 0) + d.otNightHours;
      // G19: không truyền ô cửa hàng được hỗ trợ (nhập Excel) thì ngày còn là HT giữ giá trị đang có
      const ht = d.code === 'HT' || d.halfCode === 'HT';
      const supportBranch = !ht ? null : d.supportBranch === undefined ? have.get(`${d.employeeId}|${d.date}`)?.support_branch ?? null : d.supportBranch || null;
      const v = { ...d, halfCode: d.halfCode ?? null, shiftCode: d.shiftCode ?? null, nightHours, supportBranch, workHours: d.code === 'G' ? d.workHours ?? 0 : 0 };
      f.push(...checkDay(v, cal, field));
      f.push(...checkSupportBranch(ht, d.supportBranch, t.branch_code, live, `${field}.supportBranch`, 'NS_CC'));
      return v;
    });
    throwIfBlocked('Ngày công chưa đúng — xem các ô được đánh dấu', f);
    for (const v of vals) {
      await upsertDay(tx, ctx.tenant.id, t.id, {
        employeeId: v.employeeId, date: v.date, code: v.code as DayCode, halfCode: v.halfCode as HalfCode | null, shiftCode: v.shiftCode, otHours: v.otHours,
        nightHours: v.nightHours, otNightHours: v.otNightHours, source: 'manual', requestId: null, note: (v.note ?? '').trim(), supportBranch: v.supportBranch, workHours: v.workHours,
      }, ctx.actor.id);
    }
    if (!(await touchTimesheet(tx, t.id, i.version, ctx.actor.id))) throw staleTs(t);
    return detail(tx, t.id);
  }
}

export type LayPosResult = {
  filled: number; unchanged: number; reset: number; skippedEdited: number; unmatched: number;
  review: { employeeId: string; date: string; reason: PosReview }[]; outside: { employeeId: string; date: string }[];
};

/**
 * "Lấy công từ POS" (B12, NT-NS-018): điền ngày công của bảng đang mở từ lượt chấm POS đã ghép hồ sơ. open-ketoan là gốc bảng công —
 * chỉ ghi ngày nguồn `auto` / `pos`; ngày người chấm đã sửa (`manual`) hay từ đơn đã duyệt (`request`) giữ nguyên. Ngày `pos` mà lượt chấm
 * đã bị xoá ở POS thì về mã mặc định của lịch. Cách đổi theo phương án đề xuất Q-CC-1…4 (`domain/cham-cong-pos.ts`), chờ kế toán chốt.
 */
// [2026-12-24 11:35 AM khanhtd] PHASE-044 — B12 (S044-38): Lấy công từ POS vào bảng công đang mở (đóng góp)
export async function layCongPos(ctx: ActionContext, i: VersionIn) {
  return ctx.data.module(async (tx) => {
    const t = await lockTs(ctx, tx, i, 'sua');
    const cal = calOf(t);
    const from = periodStart(t.period); const to = periodEnd(t.period);
    const days = await timesheetDays(tx, t.id);
    const have = new Map(days.map((d) => [`${d.employee_id}|${d.work_date}`, d]));
    const byDay = new Map<string, PosPunch[]>();
    for (const p of await punchesForEmployees(tx, [...new Set(days.map((d) => d.employee_id))], from, to)) {
      const k = `${p.employee_id}|${p.work_date}`;
      const a = byDay.get(k) ?? [];
      a.push({
        branchCode: p.branch_code, checkIn: p.check_in_at ? String(p.check_in_at) : null, checkOut: p.check_out_at ? String(p.check_out_at) : null,
        leaveType: p.leave_type, status: p.status, workValue: Number(p.work_value), overtimeMinutes: p.overtime_minutes, workedMinutes: p.worked_minutes, isDeleted: p.is_deleted,
      });
      byDay.set(k, a);
    }
    const r: LayPosResult = { filled: 0, unchanged: 0, reset: 0, skippedEdited: 0, unmatched: await unmatchedCount(tx, t.branch_code, from, to), review: [], outside: [] };
    for (const [k, punches] of byDay) {
      if (!have.has(k) && punches.some((p) => !p.isDeleted)) { const [employeeId, date] = k.split('|'); r.outside.push({ employeeId: employeeId!, date: date! }); }
    }
    for (const d of days) {
      const punches = byDay.get(`${d.employee_id}|${d.work_date}`) ?? [];
      if (d.source === 'manual' || d.source === 'request') { if (punches.some((p) => !p.isDeleted)) r.skippedEdited++; continue; }
      const def = defaultDayCode(d.work_date, cal);
      const plan = posDay(punches, def, t.branch_code);
      const base = { employeeId: d.employee_id, date: d.work_date, halfCode: null, shiftCode: d.shift_code, requestId: null, note: d.note };
      if (plan.kind === 'review') { r.review.push({ employeeId: d.employee_id, date: d.work_date, reason: plan.reason }); continue; }
      if (plan.kind === 'none') {
        if (d.source !== 'pos') continue;
        await upsertDay(tx, ctx.tenant.id, t.id, { ...base, code: def, otHours: 0, nightHours: 0, otNightHours: 0, source: 'auto', supportBranch: null }, ctx.actor.id);
        r.reset++;
        continue;
      }
      if (d.source === 'pos' && d.code === plan.code && d.half_code === null && n(d.ot_hours) === plan.otHours && (d.support_branch ?? null) === plan.supportBranch && n(d.work_hours) === (plan.workHours ?? 0)) { r.unchanged++; continue; }
      await upsertDay(tx, ctx.tenant.id, t.id, {
        ...base, code: plan.code, otHours: plan.otHours, nightHours: n(d.night_hours), otNightHours: Math.min(n(d.ot_night_hours), plan.otHours),
        source: 'pos', supportBranch: plan.supportBranch, workHours: plan.workHours ?? 0,
      }, ctx.actor.id);
      r.filled++;
    }
    if (r.filled + r.reset > 0 && !(await touchTimesheet(tx, t.id, i.version, ctx.actor.id))) throw staleTs(t);
    return { timesheet: await detail(tx, t.id), result: r };
  });
}

// ── Bảng công: chốt, mở lại, huỷ ──────────────────────────────────────────────────────────────────────────────────────────────────

export async function chotCong(ctx: ActionContext, i: VersionIn) {
  return ctx.data.module(async (tx) => {
    const t = await lockTs(ctx, tx, i, 'chot');
    const cal = calOf(t);
    const d = await detail(tx, t.id);
    const f: Finding[] = [];
    if (d.pendingRequests) f.push({ field: 'pendingRequests', code: 'NS_CC_REQUEST_PENDING', title: `Còn ${d.pendingRequests} đơn chờ duyệt trong kỳ — duyệt / từ chối trước khi chốt công`, level: 'block' });
    if (d.staffChanged) f.push({ field: 'employees', code: 'NS_CC_STAFF_CHANGED', title: 'Danh sách nhân viên / hợp đồng đã đổi sau khi lập bảng công — bấm "Cập nhật nhân viên, lịch" rồi chốt', level: 'block' });
    d.employees.forEach((e, k) => {
      e.days.forEach((x) => f.push(...checkDay({ ...x, halfCode: x.halfCode ?? null }, cal, `employees[${k}].days`).filter((y) => y.level === 'block')
        .map((y) => ({ ...y, title: `${e.employeeCode} ${e.employeeName}: ${y.title}` }))));
      // Trần = công chuẩn + ngày lễ (bản mô tả §3.2 bước 3)
      const cap = n(t.standard_days) + e.summary.holidayDays;
      if (e.summary.paidDays > cap) {
        f.push({ field: `employees[${k}].summary`, code: 'NS_CC_OVER_STANDARD', title: `${e.employeeCode} ${e.employeeName}: công hưởng lương ${e.summary.paidDays} vượt công chuẩn + ngày lễ (${cap}) — đi làm ngày nghỉ ghi là giờ làm thêm`, level: 'block' });
      }
    });
    // Phép năm (B7): cộng dồn tháng đủ điều kiện, trừ số công P; số dư sau kỳ âm thì chặn
    const leave = await planPeriod(ctx, tx, t, d.employees);
    f.push(...leave.findings);
    throwIfBlocked('Chưa chốt được bảng công — xem các mục được đánh dấu', f);
    if (!(await setTimesheetState(tx, t.id, i.version, 'open', 'closed', {}, ctx.actor.id))) throw staleTs(t);
    await writePeriod(ctx, tx, leave.writes);
    return detail(tx, t.id);
  });
}

export async function moLaiCong(ctx: ActionContext, i: VersionIn & { reason: string }) {
  return ctx.data.module(async (tx) => {
    const t = await lockTs(ctx, tx, i, 'mo-lai', i.reason);
    const run = await openRun(tx, t.period, t.branch_code);
    const r = run ? await getRun(tx, run.id) : null;
    if (r && r.status !== 'draft') {
      throw Errors.conflict(`Bảng lương kỳ ${t.period} đã gửi duyệt / ghi sổ — trả lại hoặc bỏ ghi sổ bảng lương về nháp rồi mới mở lại công`,
        { findings: [{ field: 'status', code: 'NS_CC_RUN_LOCKED', title: 'Bảng lương của kỳ không còn là nháp', level: 'block' }], runId: r.id });
    }
    await reopenPeriod(ctx, tx, t, i.reason.trim());
    if (!(await setTimesheetState(tx, t.id, i.version, 'closed', 'open', { reopenedReason: i.reason }, ctx.actor.id))) throw staleTs(t);
    return detail(tx, t.id);
  });
}

export async function huyBangCong(ctx: ActionContext, i: VersionIn & { reason: string }) {
  return ctx.data.module(async (tx) => {
    const t = await lockTs(ctx, tx, i, 'huy', i.reason);
    if (!(await setTimesheetState(tx, t.id, i.version, 'open', 'cancelled', { cancelledReason: i.reason }, ctx.actor.id))) throw staleTs(t);
    return toTimesheet((await getTimesheet(tx, t.id))!);
  });
}

/**
 * Công đã chốt của kỳ × chi nhánh cho bảng lương. null = chưa lập bảng công (nhập công tay như B2); `open` = có bảng công chưa chốt.
 */
export async function attendanceFor(tx: Tx, period: string, branchCode: string, hoursPerDay = 8): Promise<
  null | { state: 'open'; timesheet: TimesheetRow } | { state: 'closed'; timesheet: TimesheetRow; byEmp: Map<string, Attendance> }
> {
  const t = await liveTimesheet(tx, period, branchCode);
  if (!t) return null;
  if (t.status !== 'closed') return { state: 'open', timesheet: t };
  const cal = calOf(t);
  const g = new Map<string, DayDbRow[]>();
  for (const d of await timesheetDays(tx, t.id)) { const a = g.get(d.employee_id) ?? []; a.push(d); g.set(d.employee_id, a); }
  return { state: 'closed', timesheet: t, byEmp: new Map([...g].map(([k, v]) => [k, summarize(v.map(asRow), cal, hoursPerDay)])) };
}

// ── Đơn từ ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsDonTu(ctx: ActionContext, i: { branchCodes?: string; status?: RequestStatus; from?: string; to?: string; employeeId?: string }) {
  return ctx.data.module(async (tx) => {
    const items = (await listRequests(tx, { branches: scopeOf(ctx, split(i.branchCodes)), status: i.status, from: i.from, to: i.to, employeeId: i.employeeId })).map(toRequest);
    return { items, count: items.length };
  });
}

export type DonTuIn = { employeeId: string; kind: LeaveKind; fromDate: string; toDate: string; halfDay: boolean; hours: number; nightHours: number; reason: string; supportBranch?: string | null };

export async function lapDonTu(ctx: ActionContext, i: DonTuIn) {
  throwIfBlocked('Đơn chưa đúng — xem các ô được đánh dấu', checkRequest(i));
  // [2026-12-29 04:27 PM khanhtd] PHASE-044 — đơn Nghỉ bù: giờ trừ quỹ = ngày đi làm × giờ làm việc / ngày (thư viện tham số), bỏ ngày lễ NSU09 (đóng góp)
  const compH = i.kind === 'comp' ? compUsed(i, await hoursPerDay(ctx, i.fromDate), await holidays(ctx)) : 0;
  if (i.kind === 'comp' && !(compH > 0)) throw oneBlock('fromDate', 'NS_NB_NO_WORKDAY', 'Đơn nghỉ bù phải có ít nhất một ngày đi làm (không phải nghỉ tuần / lễ)');
  return ctx.data.module(async (tx) => {
    const e = await getEmployee(tx, i.employeeId);
    if (!e) throw oneBlock('employeeId', 'NS_DT_EMPLOYEE', `Không có hồ sơ nhân viên ${i.employeeId}`);
    assertBranch(ctx, e.branch_code);
    if (!e.is_active) throw oneBlock('employeeId', 'NS_DT_EMPLOYEE', `Hồ sơ ${e.code} đã ngừng dùng`);
    throwIfBlocked('Đơn chưa đúng — xem các ô được đánh dấu',
      checkSupportBranch(i.kind === 'support', i.supportBranch, e.branch_code, new Set((await branches(tx)).map((b) => b.code)), 'supportBranch', 'NS_DT'));
    if (i.kind !== 'ot') {
      const clash = await overlappingLeave(tx, i.employeeId, i.fromDate, i.toDate);
      if (clash.length) {
        const c = clash[0]!;
        throw oneBlock('fromDate', 'NS_DT_OVERLAP', `${e.code} đã có đơn ${c.from_date} → ${c.to_date} (${REQUEST_FLOW.label(c.status).toLowerCase()}) trùng ngày — huỷ đơn đó hoặc đổi ngày`);
      }
    }
    if (i.kind === 'annual') await assertLeaveBalance(tx, { employeeId: i.employeeId, fromDate: i.fromDate, toDate: i.toDate, halfDay: i.halfDay, branchCode: e.branch_code });
    if (i.kind === 'comp') await assertCompBalance(tx, i.employeeId, e.code, compH);
    const id = await insertRequest(tx, ctx.tenant.id, { ...i, branchCode: e.branch_code, reason: i.reason.trim(), supportBranch: i.supportBranch || null, compHours: compH }, ctx.actor.id);
    return toRequest((await getRequest(tx, id))!);
  });
}

/** Đọc + khoá đơn; lõi (vòng đời nhan-su.don-tu ở modules/phan-quyen/permissions/nhan-su.json) quyết định chuyển `verb` — kể cả người lập không tự duyệt (NS_DT_SOD); rồi kiểm phiên bản. */
// [2026-12-14 03:55 PM khanhtd] PHASE-044 — Framework-First: duyệt / từ chối / huỷ đơn đi Workflow lõi, tách nhiệm do lõi chặn (đóng góp)
async function lockReq(ctx: ActionContext, tx: Tx, i: VersionIn, verb: 'duyet' | 'tu-choi' | 'huy', reason?: string): Promise<RequestRow> {
  const r = await getRequest(tx, i.id, true);
  if (!r) throw Errors.notFound(`đơn ${i.id}`);
  assertBranch(ctx, r.branch_code);
  planStep(ctx, REQUEST_FLOW, verb, { id: r.id, status: r.status, createdBy: r.created_by }, { subject: `Đơn của ${r.employee_code}`, reason, sodCode: 'NS_DT_SOD' });
  if (r.row_version !== i.version) throw Errors.conflict(`Đơn của ${r.employee_code} vừa được người khác sửa — tải lại`, { cause: 'version' });
  return r;
}

/** Bảng công đang sống của các kỳ mà đơn chạm tới; kỳ đã chốt thì chặn. */
async function touchedTimesheets(tx: Tx, r: RequestRow, what: string): Promise<TimesheetRow[]> {
  const out: TimesheetRow[] = [];
  for (let p = r.from_date.slice(0, 7); p <= r.to_date.slice(0, 7); p = nextPeriod(p)) {
    const t = await liveTimesheet(tx, p, r.branch_code, true);
    if (!t) continue;
    if (t.status === 'closed') {
      throw Errors.conflict(`Bảng công kỳ ${p} của chi nhánh ${r.branch_code} đã chốt — mở lại công rồi mới ${what} đơn`,
        { findings: [{ field: 'fromDate', code: 'NS_DT_TIMESHEET_CLOSED', title: `Bảng công kỳ ${p} đã chốt`, level: 'block' }], timesheetId: t.id });
    }
    out.push(t);
  }
  return out;
}
const nextPeriod = (p: string) => { const [y, m] = p.split('-').map(Number) as [number, number]; return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };

// [2026-12-29 04:27 PM khanhtd] PHASE-044 — đơn làm thêm: người duyệt chọn tính tiền theo giờ (pay) hoặc nghỉ bù (comp, giờ × tỷ lệ NSU09 vào quỹ, không trả tiền) (đóng góp)
export async function duyetDonTu(ctx: ActionContext, i: VersionIn & { note?: string; otMode?: OtMode }) {
  const ratio = i.otMode === 'comp' ? await compRatio(ctx) : 1;
  return ctx.data.module(async (tx) => {
    const r = await lockReq(ctx, tx, i, 'duyet');
    const ts = await touchedTimesheets(tx, r, 'duyệt');
    if (r.kind === 'annual') await assertLeaveBalance(tx, { id: r.id, employeeId: r.employee_id, fromDate: r.from_date, toDate: r.to_date, halfDay: r.half_day, branchCode: r.branch_code });
    if (r.kind === 'comp') await assertCompBalance(tx, r.employee_id, r.employee_code, n(r.comp_hours), r.id);
    if (!(await setRequestState(tx, r.id, i.version, ['submitted'], 'approved', i.note?.trim() || null, ctx.actor.id))) throw Errors.conflict('Đơn vừa được người khác sửa — tải lại', { cause: 'version' });
    if (r.kind === 'ot') { const mode = i.otMode ?? 'pay'; await setOtMode(tx, r.id, mode, mode === 'comp' ? compEarned(n(r.hours), ratio) : 0); }
    const approved = (await getRequest(tx, r.id))!;
    for (const t of ts) await applyRequest(ctx, tx, t, approved);
    return toRequest(approved);
  });
}

export async function tuChoiDonTu(ctx: ActionContext, i: VersionIn & { note: string }) {
  return ctx.data.module(async (tx) => {
    const r = await lockReq(ctx, tx, i, 'tu-choi', i.note);
    if (!(await setRequestState(tx, r.id, i.version, ['submitted'], 'rejected', i.note.trim(), ctx.actor.id))) throw Errors.conflict('Đơn vừa được người khác sửa — tải lại', { cause: 'version' });
    return toRequest((await getRequest(tx, r.id))!);
  });
}

export async function huyDonTu(ctx: ActionContext, i: VersionIn & { note: string }) {
  return ctx.data.module(async (tx) => {
    const r = await lockReq(ctx, tx, i, 'huy', i.note);
    const ts = r.status === 'approved' ? await touchedTimesheets(tx, r, 'huỷ') : [];
    // [2026-12-29 04:27 PM khanhtd] PHASE-044 — huỷ đơn làm thêm đã đổi nghỉ bù: chặn khi giờ nghỉ bù đó đã được dùng / đặt chỗ (đóng góp)
    if (r.status === 'approved' && r.kind === 'ot' && r.ot_mode === 'comp') {
      const b = await compBalance(tx, r.employee_id, r.id);
      if (b.available < 0) throw oneBlock('id', 'NS_NB_CANCEL_USED', `Không huỷ được: ${r.employee_code} đã dùng / đặt nghỉ bù từ giờ của đơn này (quỹ sẽ âm ${-b.available} giờ) — huỷ đơn nghỉ bù trước`);
    }
    if (!(await setRequestState(tx, r.id, i.version, ['submitted', 'approved'], 'cancelled', i.note.trim(), ctx.actor.id))) throw Errors.conflict('Đơn vừa được người khác sửa — tải lại', { cause: 'version' });
    for (const t of ts) await revertRequest(ctx, tx, t, r);
    return toRequest((await getRequest(tx, r.id))!);
  });
}

/**
 * Công hưởng lương từng người của bảng công kỳ × chi nhánh, chỉ tính ngày ≤ `until` (G07: trần tạm ứng theo công đã làm).
 * null = kỳ chưa có bảng công. Bảng công đang mở hay đã chốt đều dùng được (tạm ứng giữa kỳ).
 */
// [2026-12-16 09:32 AM khanhtd] PHASE-044 — G07 (S044-20): công đã làm tới ngày tạm ứng (đóng góp)
export async function workedUntil(tx: Tx, period: string, branchCode: string, until: string): Promise<null | { standardDays: number; byEmp: Map<string, number> }> {
  const t = await liveTimesheet(tx, period, branchCode);
  if (!t) return null;
  const cal = calOf(t);
  const g = new Map<string, DayDbRow[]>();
  for (const d of await timesheetDays(tx, t.id)) {
    if (d.work_date > until) continue;
    const a = g.get(d.employee_id) ?? []; a.push(d); g.set(d.employee_id, a);
  }
  return { standardDays: Number(t.standard_days), byEmp: new Map([...g].map(([k, v]) => [k, summarize(v.map(asRow), cal).paidDays])) };
}

// [2026-12-29 04:27 PM khanhtd] PHASE-044 — quỹ nghỉ bù (đóng góp)
/** Giờ làm việc / ngày của thư viện tham số pháp lý tại ngày `at` (GIO_LAM_VIEC_NGAY); thiếu thì 8. Gọi NGOÀI ctx.data.module. */
async function hoursPerDay(ctx: ActionContext, at: string): Promise<number> {
  const r = await ctx.libraries.validate('vn.tham-so-phap-ly', 'GIO_LAM_VIEC_NGAY', { at, field: 'nhan-su.don-tu#fromDate' });
  return typeof r?.value === 'number' && r.value > 0 ? r.value : 8;
}

/** Chặn đơn Nghỉ bù vượt quỹ: `exceptId` = đơn đang duyệt (đã đặt chỗ trong quỹ). */
async function assertCompBalance(tx: Tx, employeeId: string, code: string, need: number, exceptId?: string) {
  const b = await compBalance(tx, employeeId, exceptId);
  if (need > b.available) throw oneBlock('fromDate', 'NS_NB_OVER_BALANCE', `${code} còn ${Math.max(0, b.available)} giờ nghỉ bù, đơn cần ${need} giờ — giảm số ngày hoặc chờ thêm giờ làm thêm tính nghỉ bù`);
}

/** Quỹ nghỉ bù của một nhân viên (màn Đơn từ). */
export async function quyNghiBu(ctx: ActionContext, employeeId: string) {
  return ctx.data.module(async (tx) => {
    const e = await getEmployee(tx, employeeId);
    if (!e) throw Errors.notFound(`hồ sơ nhân viên ${employeeId}`);
    assertBranch(ctx, e.branch_code);
    return { employeeId, employeeCode: e.code, ...(await compBalance(tx, employeeId)) };
  });
}
