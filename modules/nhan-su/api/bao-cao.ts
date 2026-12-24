/**
 * Báo cáo nhân sự – lương (PHASE-044 G15; bản mô tả nghiệp vụ 4.6 mục 6, 6.6 mục 4). Chỉ đọc, không ghi sổ.
 *
 * - Bảng trích bảo hiểm (quyền xem bảng lương): bảng lương tháng đã ghi sổ của kỳ. Nhóm lương bảo mật: người không có quyền
 *   nhan-su:confidential-salary-read thấy tên, không thấy số (tổng vẫn gồm các dòng đó) — như màn bảng lương.
 * - Danh sách người phụ thuộc (quyền xem thuế TNCN): trạng thái giảm trừ tại một tháng, sắp hết hạn trong N tháng, chưa có MST, MST trùng.
 */
// [2026-12-17 09:30 AM khanhtd] PHASE-044 — G15: bảng trích bảo hiểm, danh sách người phụ thuộc (đóng góp)
import type { ActionContext } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { settingText } from './cai-dat.js';
import { addMonths, classifyDependents, insOf, reg20Rows, insTotals, isMonth, parseAccounts, payrollFund, payVariance, staffCostRatio } from './domain/bao-cao.js';
import { P, oneBlock, scopeOf, vnToday } from './service.js';
import { dependentList, dependentRegList, employeesWithoutTaxCode, fundLines, insLines, staffCostOf } from './store-bc.js';

const branchList = (s?: string) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : null);

export async function bangTrichBh(ctx: ActionContext, i: { period?: string; branchCodes?: string }) {
  const period = i.period || vnToday().slice(0, 7);
  if (!isMonth(period)) throw oneBlock('period', 'NS_BC_PERIOD', 'Kỳ báo cáo phải là tháng YYYY-MM');
  const seeAll = ctx.can(P.baoMat);
  const raw = await ctx.data.module((tx) => insLines(tx, period, scopeOf(ctx, branchList(i.branchCodes))));
  const amounts = raw.map((r) => insOf(r.result));
  const lines = raw.map((r, k) => {
    const head = { runId: r.run_id, branchCode: r.branch_code, employeeId: r.employee_id, employeeCode: r.code, employeeName: r.full_name };
    return r.confidential && !seeAll
      ? { ...head, socialInsuranceNo: null, masked: true as const }
      : { ...head, socialInsuranceNo: r.social_insurance_no, masked: false as const, ...amounts[k]! };
  });
  return { period, lines, totals: insTotals(amounts) };
}

export async function dsNguoiPhuThuoc(ctx: ActionContext, i: { month?: string; within?: number; branchCodes?: string }) {
  const month = i.month || vnToday().slice(0, 7);
  if (!isMonth(month)) throw oneBlock('month', 'NS_BC_PERIOD', 'Tháng xem phải là YYYY-MM');
  const within = i.within ?? 3;
  const scope = scopeOf(ctx, branchList(i.branchCodes));
  const [raw, noTax] = await ctx.data.module(async (tx) => [await dependentList(tx, scope), await employeesWithoutTaxCode(tx, scope)] as const);
  const { rows, totals } = classifyDependents(raw.map((r) => ({
    id: r.id, employeeId: r.employee_id, employeeCode: r.code, employeeName: r.full_name, branchCode: r.branch_code, employeeActive: r.is_active,
    name: r.dep_name, relation: r.relation, taxCode: r.tax_code, fromMonth: r.from_month, toMonth: r.to_month,
    regStatus: r.reg_status, regSubmittedOn: r.reg_submitted_on, hasIdNumber: r.has_id,
  })), month, within);
  // G22 / NT-NS-009: nhân viên đang làm chưa có MST cá nhân (cần đăng ký MST thay nhân viên)
  const employeesNoTaxCode = noTax.map((e) => ({ id: e.id, code: e.code, name: e.full_name, branchCode: e.branch_code, hireDate: e.hire_date, hasIdNumber: e.has_id }));
  return { month, within, rows, totals, employeesNoTaxCode };
}

// [2026-12-22 09:35 AM khanhtd] PHASE-044 — G22 / NT-NS-009: bảng kê 20-ĐKT-TH — có số định danh nên quyền lập thuế TNCN, không dùng quyền xem (đóng góp)
/** Bảng kê cho tờ khai 20-ĐKT-TH (TT 90/2026): người phụ thuộc Chưa đăng ký đang giảm trừ tại `month`, chia mục 3.1 / 3.2. */
export async function bangKe20(ctx: ActionContext, i: { month?: string; branchCodes?: string }) {
  const month = i.month || vnToday().slice(0, 7);
  if (!isMonth(month)) throw oneBlock('month', 'NS_BC_PERIOD', 'Tháng xem phải là YYYY-MM');
  const raw = await ctx.data.module((tx) => dependentRegList(tx, scopeOf(ctx, branchList(i.branchCodes))));
  const { rows } = classifyDependents(raw.map((r) => ({
    id: r.id, employeeId: r.employee_id, employeeCode: r.code, employeeName: r.full_name, branchCode: r.branch_code, employeeTaxCode: r.employee_tax_code,
    name: r.dep_name, relation: r.relation, birthDate: r.birth_date, taxCode: r.tax_code, idNumber: r.id_number, fromMonth: r.from_month, toMonth: r.to_month,
    regStatus: r.reg_status,
  })), month, 0);
  return { month, rows: reg20Rows(rows).map(({ employeeId: _e, state: _s, missingTaxCode: _m, duplicateTaxCode: _d, needsRegistration: _n, ...r }) => r) };
}

// [2026-12-18 09:57 AM khanhtd] PHASE-044 — G24 / NT-NS-010: tỉ lệ chi phí nhân sự / doanh thu — doanh thu đọc từ sổ qua cổng ledger.query, tài khoản do người dùng khai (đóng góp)
const lastDay = (period: string) => { const [y, m] = period.split('-').map(Number); return `${period}-${String(new Date(Date.UTC(y!, m!, 0)).getUTCDate()).padStart(2, '0')}`; };

export async function chiPhiNhanSu(ctx: ActionContext, i: { period?: string; branchCodes?: string }) {
  const period = i.period || vnToday().slice(0, 7);
  if (!isMonth(period)) throw oneBlock('period', 'NS_BC_PERIOD', 'Kỳ báo cáo phải là tháng YYYY-MM');
  const scope = scopeOf(ctx, branchList(i.branchCodes));
  const rev = parseAccounts(await settingText(ctx, 'revenueAccounts'));
  const ded = parseAccounts(await settingText(ctx, 'revenueDeductionAccounts'));
  const cost = (await ctx.data.module((tx) => staffCostOf(tx, period, scope))).map((r) => ({ branchCode: r.branch_code, employees: r.employees, gross: Number(r.gross), employerIns: Number(r.employer_ins) }));
  // Phạm vi rỗng (người xem không được giao chi nhánh nào) thì không hỏi sổ: hỏi không kèm chi nhánh là đọc cả đơn vị.
  const none = scope !== null && scope.length === 0;
  // Chỉ lấy chiều Có của tài khoản doanh thu và chiều Nợ của tài khoản giảm trừ: bút toán kết chuyển cuối kỳ nằm ở chiều ngược lại nên không trừ mất doanh thu (NT-NS-010 #8).
  const read = async (accounts: string[], side: 'credit' | 'debit') => {
    if (!accounts.length || none) return [];
    const rows = await ctx.port(LEDGER).query({ from: `${period}-01`, to: lastDay(period), accounts, groupBy: ['branch'], ...(scope ? { branchCodes: [...scope] } : {}) });
    return rows.filter((r) => r[side] !== 0).map((r) => ({ branchCode: r.branchCode ?? '', amount: r[side] })); // cổng trả cả dòng chỉ có số dư đầu kỳ
  };
  const revenue = rev.accounts.length ? await read(rev.accounts, 'credit') : null;
  const deductions = revenue === null ? null : await read(ded.accounts, 'debit');
  return { period, revenueAccounts: rev.accounts, deductionAccounts: ded.accounts, invalidAccounts: [...rev.invalid, ...ded.invalid], ...staffCostRatio(cost, revenue, deductions) };
}

// [2026-12-18 10:40 PM khanhtd] PHASE-044 — G15 / NT-NS-016: quỹ lương (chi nhánh × bộ phận × nhóm chi phí) và biến động lương theo người (đóng góp)
/** Quỹ lương của tháng: mọi bảng đã ghi sổ / đã chi, nhóm theo chi nhánh của bảng × bộ phận × nhóm chi phí. Tổng gồm cả nhóm lương bảo mật. */
export async function quyLuong(ctx: ActionContext, i: { period?: string; branchCodes?: string }) {
  const period = i.period || vnToday().slice(0, 7);
  if (!isMonth(period)) throw oneBlock('period', 'NS_BC_PERIOD', 'Kỳ báo cáo phải là tháng YYYY-MM');
  const raw = await ctx.data.module((tx) => fundLines(tx, [period], scopeOf(ctx, branchList(i.branchCodes))));
  return {
    period,
    ...payrollFund(raw.map((r) => ({
      kind: r.kind, branchCode: r.branch_code, orgUnit: r.org_unit_code, costGroup: r.cost_group, employeeId: r.employee_id,
      gross: Number(r.gross), employerIns: Number(r.employer_ins), earnings: r.earnings,
    }))),
  };
}

/** Biến động tổng thu nhập theo người: tháng xem so với tháng trước, cùng nguồn và phạm vi chi nhánh. Nhóm lương bảo mật: người không có quyền thấy tên, không thấy số. */
export async function bienDongLuong(ctx: ActionContext, i: { period?: string; threshold?: number; branchCodes?: string }) {
  const period = i.period || vnToday().slice(0, 7);
  if (!isMonth(period)) throw oneBlock('period', 'NS_BC_PERIOD', 'Kỳ báo cáo phải là tháng YYYY-MM');
  const threshold = i.threshold ?? 10;
  const previousPeriod = addMonths(period, -1);
  const raw = await ctx.data.module((tx) => fundLines(tx, [period, previousPeriod], scopeOf(ctx, branchList(i.branchCodes))));
  const cur = new Map<string, number>();
  const prev = new Map<string, number>();
  const who = new Map<string, { employeeCode: string; employeeName: string; confidential: boolean; branches: Set<string> }>();
  for (const r of raw) {
    const m = r.period === period ? cur : prev;
    m.set(r.employee_id, (m.get(r.employee_id) ?? 0) + Number(r.gross));
    const w = who.get(r.employee_id) ?? { employeeCode: r.code, employeeName: r.full_name, confidential: r.confidential, branches: new Set<string>() };
    w.branches.add(r.branch_code);
    who.set(r.employee_id, w);
  }
  const seeAll = ctx.can(P.baoMat);
  const rows = payVariance(cur, prev, threshold).map((v) => {
    const w = who.get(v.employeeId)!;
    const head = { employeeId: v.employeeId, employeeCode: w.employeeCode, employeeName: w.employeeName, branchCodes: [...w.branches].sort() };
    return w.confidential && !seeAll ? { ...head, masked: true as const } : { ...head, masked: false as const, current: v.current, previous: v.previous, diff: v.diff, pct: v.pct, state: v.state };
  }).sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
  const count = (s: string) => rows.filter((r) => !r.masked && r.state === s).length;
  return { period, previousPeriod, threshold, rows, totals: { people: rows.length, flag: count('flag'), new: count('new'), gone: count('gone'), masked: rows.filter((r) => r.masked).length } };
}
