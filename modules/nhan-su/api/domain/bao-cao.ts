/**
 * Báo cáo nhân sự – lương (PHASE-044 G15; bản mô tả nghiệp vụ 4.6 mục 6, 6.6 mục 4): hàm thuần, không đọc CSDL.
 *
 * - Bảng trích bảo hiểm: từng người của bảng lương tháng đã ghi sổ — lương đóng, phần người lao động, phần doanh nghiệp, đoàn phí.
 *   Số lấy nguyên từ kết quả bộ tính đã lưu ở dòng bảng lương (domain/luong.ts), không tính lại.
 * - Danh sách người phụ thuộc: trạng thái giảm trừ của từng người tại một tháng (đang giảm trừ, sắp hết hạn, đã hết, chưa tới tháng),
 *   chưa có MST, MST trùng giữa hai nhân viên cùng giảm trừ trong tháng.
 */
// [2026-12-17 09:30 AM khanhtd] PHASE-044 — G15: hàm thuần bảng trích bảo hiểm, trạng thái người phụ thuộc (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';

/** Phần bảo hiểm của một dòng bảng lương, đọc từ `payroll_lines.result` (PayResult). */
export type InsAmounts = {
  insSalary: number; insSalaryBhtn: number; contributes: boolean;
  employee: { bhxh: number; bhyt: number; bhtn: number; total: number };
  employer: { bhxh: number; bhyt: number; bhtn: number; kpcd: number; total: number };
  unionFee: number;
};

const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v ?? 0) || 0);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const c = (v: number) => Math.round(v * 100); // tiền → xu
const money = (cents: number) => cents / 100;

/** Tách phần bảo hiểm khỏi kết quả bộ tính đã lưu. Thiếu khoá thì là 0 (bảng lập trước khi có khoá đó). */
export function insOf(result: unknown): InsAmounts {
  const r = obj(result);
  const s = obj(r.insSalary);
  const e = obj(r.employeeIns);
  const d = obj(r.employerIns);
  return {
    insSalary: n(s.bhxh), insSalaryBhtn: n(s.bhtn), contributes: s.contributes !== false,
    employee: { bhxh: n(e.bhxh), bhyt: n(e.bhyt), bhtn: n(e.bhtn), total: n(e.total) },
    employer: { bhxh: n(d.bhxh), bhyt: n(d.bhyt), bhtn: n(d.bhtn), kpcd: n(d.kpcd), total: n(d.total) },
    unionFee: n(r.unionFee),
  };
}

/** Cộng phần bảo hiểm của nhiều dòng (gồm cả dòng nhóm lương bảo mật bị che số chi tiết). */
export function insTotals(rows: readonly InsAmounts[]) {
  const s = (f: (r: InsAmounts) => number) => rows.reduce((a, r) => a + f(r), 0);
  return {
    people: rows.length, contributing: rows.filter((r) => r.contributes).length,
    insSalary: s((r) => r.insSalary),
    employee: { bhxh: s((r) => r.employee.bhxh), bhyt: s((r) => r.employee.bhyt), bhtn: s((r) => r.employee.bhtn), total: s((r) => r.employee.total) },
    employer: {
      bhxh: s((r) => r.employer.bhxh), bhyt: s((r) => r.employer.bhyt), bhtn: s((r) => r.employer.bhtn), kpcd: s((r) => r.employer.kpcd),
      total: s((r) => r.employer.total),
    },
    unionFee: s((r) => r.unionFee),
    all: s((r) => r.employee.total + r.employer.total),
  };
}

// ── Người phụ thuộc ────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type DependentState = 'active' | 'expiring' | 'ended' | 'upcoming';

const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
export const isMonth = (m: string) => PERIOD.test(m);

/** Cộng / trừ tháng trên chuỗi YYYY-MM. */
export function addMonths(m: string, by: number): string {
  const [y, mo] = m.split('-').map(Number) as [number, number];
  const t = y * 12 + (mo - 1) + by;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

/**
 * Trạng thái giảm trừ tại tháng `month`:
 * - upcoming: tháng bắt đầu sau `month`;
 * - ended: tháng kết thúc trước `month`;
 * - expiring: đang giảm trừ và tháng kết thúc nằm trong `within` tháng tính từ `month` (gồm cả `month`);
 * - active: đang giảm trừ, chưa tới hạn kết thúc hoặc không có tháng kết thúc.
 */
export function dependentState(d: { fromMonth: string; toMonth: string | null }, month: string, within: number): DependentState {
  if (d.fromMonth > month) return 'upcoming';
  if (d.toMonth && d.toMonth < month) return 'ended';
  if (d.toMonth && within > 0 && d.toMonth <= addMonths(month, within - 1)) return 'expiring';
  return 'active';
}

export type DependentIn = {
  id: string; employeeId: string; fromMonth: string; toMonth: string | null; taxCode: string | null;
  /** G22 / NT-NS-009 — trạng thái đăng ký với cơ quan thuế; không gửi = 'none'. */
  regStatus?: 'none' | 'submitted' | 'registered';
};

/**
 * Gắn trạng thái, cờ chưa có MST và cờ MST trùng (cùng MST ở hai nhân viên khác nhau, cả hai đang giảm trừ trong `month`).
 * Trùng là cảnh báo để kế toán kiểm: một người phụ thuộc chỉ được tính giảm trừ cho một người nộp thuế trong cùng tháng.
 */
export function classifyDependents<T extends DependentIn>(list: readonly T[], month: string, within: number) {
  const withState = list.map((d) => ({ ...d, state: dependentState(d, month, within), missingTaxCode: !d.taxCode?.trim() }));
  const owners = new Map<string, Set<string>>();
  for (const d of withState) {
    if (d.missingTaxCode || (d.state !== 'active' && d.state !== 'expiring')) continue;
    const k = d.taxCode!.trim();
    owners.set(k, (owners.get(k) ?? new Set()).add(d.employeeId));
  }
  // [2026-12-18 09:40 AM khanhtd] PHASE-044 — G22 / NT-NS-009: cần đăng ký = đang giảm trừ / sắp hết hạn mà chưa "Đã đăng ký" (đóng góp)
  const rows = withState.map((d) => ({
    ...d,
    duplicateTaxCode: !d.missingTaxCode && (d.state === 'active' || d.state === 'expiring') && (owners.get(d.taxCode!.trim())?.size ?? 0) > 1,
    needsRegistration: (d.state === 'active' || d.state === 'expiring') && (d.regStatus ?? 'none') !== 'registered',
  }));
  const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  return {
    rows,
    totals: {
      all: rows.length, active: count((r) => r.state === 'active'), expiring: count((r) => r.state === 'expiring'),
      ended: count((r) => r.state === 'ended'), upcoming: count((r) => r.state === 'upcoming'),
      missingTaxCode: count((r) => r.missingTaxCode && (r.state === 'active' || r.state === 'expiring')),
      duplicateTaxCode: count((r) => r.duplicateTaxCode),
      notRegistered: count((r) => r.needsRegistration && (r.regStatus ?? 'none') === 'none'),
      submitted: count((r) => r.needsRegistration && r.regStatus === 'submitted'),
    },
  };
}

// ── Chi phí nhân sự / doanh thu (G24) ──────────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-18 09:57 AM khanhtd] PHASE-044 — G24 / NT-NS-010: tỉ lệ chi phí nhân sự / doanh thu theo chi nhánh × tháng (đóng góp)

/** Tài khoản khai ở cài đặt (cách nhau dấu phẩy / khoảng trắng): giữ mã số hợp lệ, bỏ trùng; mã sai trả riêng để màn nhắc. */
export function parseAccounts(v: string | null): { accounts: string[]; invalid: string[] } {
  const parts = (v ?? '').split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
  const ok = parts.filter((x) => /^\d{1,10}$/.test(x));
  return { accounts: [...new Set(ok)].slice(0, 50), invalid: parts.filter((x) => !/^\d{1,10}$/.test(x)) };
}

export type CostIn = { branchCode: string; employees: number; gross: number; employerIns: number };
export type LedgerAmt = { branchCode: string; amount: number };

/**
 * Gộp chi phí nhân sự (bảng đã ghi sổ) với doanh thu thuần đọc từ sổ theo chi nhánh. revenue / deductions = null khi chưa khai tài khoản doanh thu:
 * cột doanh thu và tỉ lệ để trống. Tỉ lệ (%) chỉ khi doanh thu > 0; làm tròn 2 chữ số.
 */
export function staffCostRatio(cost: CostIn[], revenue: LedgerAmt[] | null, deductions: LedgerAmt[] | null) {
  const codes = [...new Set([...cost.map((x) => x.branchCode), ...(revenue ?? []).map((x) => x.branchCode)])].sort();
  const pick = (a: LedgerAmt[] | null, b: string) => (a ? (a.find((x) => x.branchCode === b)?.amount ?? 0) : null);
  const ratio = (cs: number, rv: number | null) => (rv !== null && rv > 0 ? Math.round((cs / rv) * 10000) / 100 : null);
  const rows = codes.map((b) => {
    const k = cost.find((x) => x.branchCode === b);
    const gross = k?.gross ?? 0; const employerIns = k?.employerIns ?? 0;
    const staffCost = money(c(gross) + c(employerIns));
    const rv = pick(revenue, b); const dd = pick(deductions, b) ?? 0;
    const net = rv === null ? null : money(c(rv) - c(dd));
    return { branchCode: b, employees: k?.employees ?? 0, gross, employerIns, staffCost, revenue: rv, deductions: rv === null ? null : dd, netRevenue: net, ratio: ratio(staffCost, net) };
  });
  const sum = (f: (r: (typeof rows)[number]) => number | null) => money(rows.reduce((a, r) => a + c(f(r) ?? 0), 0));
  const staffCost = sum((r) => r.staffCost);
  const netRevenue = revenue === null ? null : sum((r) => r.netRevenue);
  return { rows, totals: { employees: rows.reduce((a, r) => a + r.employees, 0), gross: sum((r) => r.gross), employerIns: sum((r) => r.employerIns), staffCost, netRevenue, ratio: ratio(staffCost, netRevenue) } };
}

// [2026-12-18 10:04 PM khanhtd] PHASE-044 — G15 / NT-NS-016: quỹ lương cố định / biến động theo chi nhánh × bộ phận × nhóm chi phí; biến động lương theo người (đóng góp)
/** Khoản cố định của bảng lương tháng (NT-NS-016 quy tắc 3); mọi khoản khác và mọi bảng khác là biến động. */
export const FIXED_EARNINGS = ['LUONG_CB', 'PHU_CAP_BH'] as const;

export type FundLineIn = {
  kind: string; branchCode: string; orgUnit: string | null; costGroup: string; employeeId: string; gross: number; employerIns: number; earnings: unknown;
};

/** Phần cố định của một dòng: chỉ bảng lương tháng, cộng các khoản LUONG_CB, PHU_CAP_BH trong `result.earnings`. */
export function fixedOf(kind: string, earnings: unknown): number {
  if (kind !== 'salary' || !Array.isArray(earnings)) return 0;
  const set = new Set<string>(FIXED_EARNINGS);
  return roundMoney(earnings.reduce((s: number, x: { code?: unknown; amount?: unknown }) => s + (set.has(String(x?.code)) ? Number(x?.amount ?? 0) : 0), 0));
}

export type FundRow = { branchCode: string; orgUnit: string | null; costGroup: string; employees: number; fixed: number; variable: number; gross: number; employerIns: number; cost: number };

/** Quỹ lương theo chi nhánh của bảng × bộ phận × nhóm chi phí; cố định + biến động = tổng thu nhập; + DN đóng = tổng chi phí. */
export function payrollFund(lines: readonly FundLineIn[]): { rows: FundRow[]; totals: Omit<FundRow, 'branchCode' | 'orgUnit' | 'costGroup'> } {
  const by = new Map<string, FundRow & { ids: Set<string> }>();
  for (const l of lines) {
    const k = `${l.branchCode}|${l.orgUnit ?? ''}|${l.costGroup}`;
    const a = by.get(k) ?? { branchCode: l.branchCode, orgUnit: l.orgUnit, costGroup: l.costGroup, employees: 0, fixed: 0, variable: 0, gross: 0, employerIns: 0, cost: 0, ids: new Set<string>() };
    const fixed = fixedOf(l.kind, l.earnings);
    a.ids.add(l.employeeId);
    a.fixed = roundMoney(a.fixed + fixed);
    a.variable = roundMoney(a.variable + l.gross - fixed);
    a.gross = roundMoney(a.gross + l.gross);
    a.employerIns = roundMoney(a.employerIns + l.employerIns);
    a.cost = roundMoney(a.gross + a.employerIns);
    by.set(k, a);
  }
  const rows = [...by.values()].map(({ ids, ...r }) => ({ ...r, employees: ids.size }))
    .sort((a, b) => a.branchCode.localeCompare(b.branchCode) || (a.orgUnit ?? '').localeCompare(b.orgUnit ?? '') || a.costGroup.localeCompare(b.costGroup));
  const sum = (f: (r: FundRow) => number) => roundMoney(rows.reduce((s, r) => s + f(r), 0));
  return { rows, totals: { employees: new Set(lines.map((l) => l.employeeId)).size, fixed: sum((r) => r.fixed), variable: sum((r) => r.variable), gross: sum((r) => r.gross), employerIns: sum((r) => r.employerIns), cost: sum((r) => r.cost) } };
}

export type VarianceState = 'new' | 'gone' | 'flag' | 'ok';
export type VarianceRow = { employeeId: string; current: number; previous: number; diff: number; pct: number | null; state: VarianceState };

/** Biến động tổng thu nhập theo người giữa tháng xem và tháng trước; đánh dấu khi |%| ≥ ngưỡng (NT-NS-016 quy tắc 4). */
export function payVariance(current: ReadonlyMap<string, number>, previous: ReadonlyMap<string, number>, thresholdPct: number): VarianceRow[] {
  const ids = new Set([...current.keys(), ...previous.keys()]);
  return [...ids].map((employeeId) => {
    const cur = roundMoney(current.get(employeeId) ?? 0);
    const prev = roundMoney(previous.get(employeeId) ?? 0);
    const diff = roundMoney(cur - prev);
    const pct = prev ? roundMoney((diff * 100) / prev) : null;
    const state: VarianceState = !prev ? 'new' : !cur ? 'gone' : Math.abs(pct!) >= thresholdPct ? 'flag' : 'ok';
    return { employeeId, current: cur, previous: prev, diff, pct, state };
  }).filter((r) => r.current || r.previous);
}

// ── Bảng kê tờ khai 20-ĐKT-TH (TT 90/2026, Phụ lục II) ───────────────────────────────────────────────────────────────────────────
// [2026-12-22 09:35 AM khanhtd] PHASE-044 — G22 / NT-NS-009: chia người phụ thuộc chưa đăng ký vào mục 3.1 / 3.2 của mẫu 20-ĐKT-TH (đóng góp)

export type Reg20In = {
  id: string; employeeCode: string; employeeName: string; branchCode: string; employeeTaxCode: string | null;
  name: string; relation: string; birthDate: string | null; taxCode: string | null; idNumber: string | null; fromMonth: string; toMonth: string | null;
  needsRegistration: boolean; regStatus?: 'none' | 'submitted' | 'registered';
};
/** Mục 3.1: chưa có MST, đăng ký lần đầu. Mục 3.2: đã có MST, đăng ký giảm trừ với cơ quan chi trả này. */
export type Reg20Part = '3.1' | '3.2';
export type Reg20Row = Reg20In & { part: Reg20Part; missing: string[] };

/**
 * Người cần kê = đang giảm trừ / sắp hết hạn tại tháng xem và trạng thái Chưa đăng ký (đã nộp, chờ kết quả thì không kê lại).
 * Không có MST người phụ thuộc → mục 3.1; có → mục 3.2. `missing` = ô mẫu bắt buộc mà hồ sơ chưa có (không chặn, để người lập bổ sung):
 * cả hai mục cần số định danh, ngày sinh (mục 3.2 ghi đủ — kế toán chốt F12 ngày 24/12/2026) và MST của nhân viên (13 / 14).
 */
// [2026-12-24 05:30 PM khanhtd] PHASE-044 — F12: mục 3.2 cũng cần ngày sinh, số định danh (đóng góp)
export function reg20Rows<T extends Reg20In>(list: readonly T[]): (T & { part: Reg20Part; missing: string[] })[] {
  return list
    .filter((d) => d.needsRegistration && (d.regStatus ?? 'none') === 'none')
    .map((d) => {
      const part: Reg20Part = d.taxCode?.trim() ? '3.2' : '3.1';
      const missing = [
        !d.idNumber ? 'Chưa có số định danh' : '',
        !d.birthDate ? 'Chưa có ngày sinh' : '',
        !d.employeeTaxCode ? 'Nhân viên chưa có MST' : '',
      ].filter(Boolean);
      return { ...d, part, missing };
    });
}
