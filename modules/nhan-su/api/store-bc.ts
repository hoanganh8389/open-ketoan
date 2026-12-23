/**
 * Đọc CSDL cho báo cáo nhân sự – lương (PHASE-044 G15): chỉ đọc, chạy trong ctx.data.module (RLS lọc theo đơn vị).
 */
// [2026-12-17 09:30 AM khanhtd] PHASE-044 — G15: SQL bảng trích bảo hiểm, danh sách người phụ thuộc (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { Tx } from './store.js';

export type InsLineRow = {
  run_id: string; period: string; branch_code: string; employee_id: string; code: string; full_name: string;
  social_insurance_no: string | null; confidential: boolean; result: unknown;
};

/** Dòng của bảng lương tháng (kind = salary) đã ghi sổ / đã chi của kỳ, theo chi nhánh của bảng. Đợt thưởng, quyết toán nghỉ việc không đóng BH nên không lấy. */
export async function insLines(tx: Tx, period: string, branches: readonly string[] | null): Promise<InsLineRow[]> {
  return (await sql<InsLineRow>`
    SELECT r.id::text AS run_id, r.period, r.branch_code, l.employee_id::text, e.code, e.full_name, e.social_insurance_no, e.confidential, l.result
      FROM mod_nhan_su.payroll_lines l JOIN mod_nhan_su.payroll_runs r ON r.id = l.run_id JOIN mod_nhan_su.employees e ON e.id = l.employee_id
     WHERE r.kind = 'salary' AND r.status IN ('posted', 'paid') AND r.period = ${period}
       AND ${branches ? sql`r.branch_code = ANY(${branches as string[]})` : sql`true`}
     ORDER BY r.branch_code, e.code`.execute(tx)).rows;
}

export type DependentRow = {
  id: string; employee_id: string; code: string; full_name: string; branch_code: string; is_active: boolean;
  dep_name: string; relation: string; tax_code: string | null; from_month: string; to_month: string | null;
  reg_status: 'none' | 'submitted' | 'registered'; reg_submitted_on: string | null; has_id: boolean;
};

/** Người phụ thuộc của nhân viên thuộc các chi nhánh (theo chi nhánh làm việc ở hồ sơ). Không lấy số CCCD / giấy khai sinh. */
export async function dependentList(tx: Tx, branches: readonly string[] | null): Promise<DependentRow[]> {
  return (await sql<DependentRow>`
    SELECT d.id::text, d.employee_id::text, e.code, e.full_name, e.branch_code, e.is_active,
           d.full_name AS dep_name, d.relation, d.tax_code, d.from_month, d.to_month,
           d.reg_status, d.reg_submitted_on::text, (d.id_number IS NOT NULL AND btrim(d.id_number) <> '') AS has_id
      FROM mod_nhan_su.dependents d JOIN mod_nhan_su.employees e ON e.id = d.employee_id
     WHERE ${branches ? sql`e.branch_code = ANY(${branches as string[]})` : sql`true`}
     ORDER BY e.code, d.from_month, d.id`.execute(tx)).rows;
}

// [2026-12-18 09:40 AM khanhtd] PHASE-044 — G22 / NT-NS-009: nhân viên đang làm chưa có MST cá nhân (danh sách cần đăng ký MST thay nhân viên) (đóng góp)
export type NoTaxCodeRow = { id: string; code: string; full_name: string; branch_code: string; hire_date: string; has_id: boolean };

/** Nhân viên đang làm (chưa nghỉ, còn dùng) chưa có MST cá nhân. Chỉ trả cờ có / chưa có CCCD, không trả số. */
export async function employeesWithoutTaxCode(tx: Tx, branches: readonly string[] | null): Promise<NoTaxCodeRow[]> {
  return (await sql<NoTaxCodeRow>`
    SELECT e.id::text, e.code, e.full_name, e.branch_code, e.hire_date::text,
           (e.id_number IS NOT NULL AND btrim(e.id_number) <> '') AS has_id
      FROM mod_nhan_su.employees e
     WHERE e.is_active AND e.status <> 'left' AND (e.personal_tax_code IS NULL OR btrim(e.personal_tax_code) = '')
       AND ${branches ? sql`e.branch_code = ANY(${branches as string[]})` : sql`true`}
     ORDER BY e.branch_code, e.code`.execute(tx)).rows;
}

// [2026-12-18 09:57 AM khanhtd] PHASE-044 — G24 / NT-NS-010: chi phí nhân sự theo chi nhánh của tháng (đóng góp)
export type CostRow = { branch_code: string; employees: number; gross: string; employer_ins: string };

/** Tổng thu nhập + phần doanh nghiệp đóng của mọi bảng lương, đợt thưởng, quyết toán nghỉ việc đã ghi sổ / đã chi của tháng, theo chi nhánh của bảng. */
export async function staffCostOf(tx: Tx, period: string, branches: readonly string[] | null): Promise<CostRow[]> {
  return (await sql<CostRow>`
    SELECT r.branch_code, COUNT(DISTINCT l.employee_id)::int AS employees, COALESCE(SUM(l.gross), 0)::text AS gross, COALESCE(SUM(l.employer_ins), 0)::text AS employer_ins
      FROM mod_nhan_su.payroll_lines l JOIN mod_nhan_su.payroll_runs r ON r.id = l.run_id
     WHERE r.status IN ('posted', 'paid') AND r.period = ${period}
       AND ${branches ? sql`r.branch_code = ANY(${branches as string[]})` : sql`true`}
     GROUP BY r.branch_code ORDER BY r.branch_code`.execute(tx)).rows;
}

// [2026-12-18 10:04 PM khanhtd] PHASE-044 — G15 / NT-NS-016: dòng quỹ lương — mọi bảng đã ghi sổ / đã chi của các tháng, theo chi nhánh của bảng (đóng góp)
export type FundLineRow = {
  period: string; kind: string; branch_code: string; org_unit_code: string | null; cost_group: string; employee_id: string; code: string; full_name: string;
  confidential: boolean; gross: string; employer_ins: string; earnings: unknown;
};

export async function fundLines(tx: Tx, periods: readonly string[], branches: readonly string[] | null): Promise<FundLineRow[]> {
  return (await sql<FundLineRow>`
    SELECT r.period, r.kind, r.branch_code, e.org_unit_code, e.cost_group, l.employee_id::text, e.code, e.full_name, e.confidential,
           l.gross::text, l.employer_ins::text, l.result->'earnings' AS earnings
      FROM mod_nhan_su.payroll_lines l JOIN mod_nhan_su.payroll_runs r ON r.id = l.run_id JOIN mod_nhan_su.employees e ON e.id = l.employee_id
     WHERE r.status IN ('posted', 'paid') AND r.period = ANY(${periods as string[]})
       AND ${branches ? sql`r.branch_code = ANY(${branches as string[]})` : sql`true`}
     ORDER BY r.branch_code, e.code`.execute(tx)).rows;
}

// [2026-12-22 09:35 AM khanhtd] PHASE-044 — G22 / NT-NS-009: dữ liệu cho bảng kê 20-ĐKT-TH (có số định danh — chỉ action quyền lập thuế TNCN gọi) (đóng góp)
export type DependentRegRow = DependentRow & {
  id_number: string | null; birth_date: string | null; employee_tax_code: string | null;
};

/** Như dependentList, thêm số định danh, ngày sinh người phụ thuộc, MST của nhân viên — để kê tờ khai đăng ký người phụ thuộc. */
export async function dependentRegList(tx: Tx, branches: readonly string[] | null): Promise<DependentRegRow[]> {
  return (await sql<DependentRegRow>`
    SELECT d.id::text, d.employee_id::text, e.code, e.full_name, e.branch_code, e.is_active,
           d.full_name AS dep_name, d.relation, d.tax_code, d.from_month, d.to_month,
           d.reg_status, d.reg_submitted_on::text, (d.id_number IS NOT NULL AND btrim(d.id_number) <> '') AS has_id,
           nullif(btrim(d.id_number), '') AS id_number, d.birth_date::text, nullif(btrim(e.personal_tax_code), '') AS employee_tax_code
      FROM mod_nhan_su.dependents d JOIN mod_nhan_su.employees e ON e.id = d.employee_id
     WHERE ${branches ? sql`e.branch_code = ANY(${branches as string[]})` : sql`true`}
     ORDER BY e.code, d.from_month, d.id`.execute(tx)).rows;
}
