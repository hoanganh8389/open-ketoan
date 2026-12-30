/**
 * Thuế TNCN (PHASE-044 B9, bản mô tả §6): cách khấu trừ theo người, bảng kê đã khấu trừ theo tháng / quý, quyết toán năm thay nhân viên
 * uỷ quyền. Hàm thuần — không chạm CSDL, không viết số tài khoản (bút toán đi lý do ở cài đặt).
 *
 * - Quyết toán năm (§6.4 bước 8, ví dụ §10.3): thu nhập chịu thuế cả năm = Σ các bảng lương / đợt thưởng đã ghi sổ có kỳ chi trong năm;
 *   giảm trừ bản thân đủ 12 tháng; người phụ thuộc = Σ theo tháng (mỗi tháng lấy một lần); BH bắt buộc = Σ; thuế năm theo bậc năm (= bậc tháng × 12).
 *   Thiếu (thuế năm > đã khấu trừ): Nợ 33411 / Có 3335, thu qua kỳ lương được chọn. Thừa: Nợ 3335 / Có 33411, hoàn qua kỳ lương đó.
 * - Chỉ quyết toán thay người uỷ quyền, cư trú, cả năm khấu trừ lũy tiến (không có lần chi vãng lai / không cư trú), còn làm việc.
 */
// [2026-12-13 04:20 PM khanhtd] PHASE-044 — B9 (S044-11): cách khấu trừ, bảng kê, quyết toán năm thuế TNCN (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';
import { pitAnnual, type PayParams, type TaxMethod } from './luong.js';
import type { ContractKind } from './rules.js';

type Finding = { field?: string; code: string; title: string; level: 'block' | 'warn' };

export const TAX_METHOD: Record<TaxMethod, string> = {
  progressive: 'Lũy tiến (cư trú, HĐLĐ từ 3 tháng)',
  non_resident: 'Không cư trú',
  casual: 'Vãng lai (HĐLĐ dưới 3 tháng)',
};

/**
 * Cách khấu trừ của một người trong kỳ: hồ sơ không cư trú → non_resident; hợp đồng thử việc riêng (kind = probation) → casual
 * dù thời hạn bao lâu (F1, R35); hợp đồng có thời hạn dưới 3 tháng → casual; còn lại lũy tiến. Thử việc ghi trong HĐLĐ là HĐ
 * xác định / không xác định thời hạn nên lũy tiến.
 * `contractStart` / `contractEnd` là hợp đồng dùng cho dòng bảng (YYYY-MM-DD); hợp đồng không thời hạn: end = null.
 */
// [2026-12-24 04:10 PM khanhtd] PHASE-044 — F1 (Q044-11, kế toán chốt 24/12): hợp đồng thử việc riêng không đóng BH, khấu trừ 10%; thử việc trong HĐLĐ đóng BH, lũy tiến (R35) (đóng góp)
export function taxMethodOf(taxResident: boolean, contractStart: string, contractEnd: string | null, kind?: ContractKind): TaxMethod {
  if (!taxResident) return 'non_resident';
  if (kind === 'probation') return 'casual';
  if (!contractEnd) return 'progressive';
  const [y, m, d] = contractStart.split('-').map(Number) as [number, number, number];
  const three = new Date(Date.UTC(y, m - 1 + 3, d)).toISOString().slice(0, 10);
  return contractEnd < three ? 'casual' : 'progressive';
}

/** Kết quả thuế của một dòng bảng lương / đợt thưởng đã ghi sổ (đọc từ payroll_lines.result). */
export type TaxRow = {
  runId: string; period: string; kind: 'salary' | 'bonus'; taxMethod: TaxMethod;
  taxableIncome: number; deductions: { self: number; dependents: number; insurance: number }; pit: number;
};

export type SettleOpts = { authorized: boolean; active: boolean; selfDeductionMonth: number; brackets: PayParams['pit']['brackets'] };

export type SettleLine = {
  eligible: boolean; reasons: string[];
  taxable: number; selfDeduction: number; dependentDeduction: number; insurance: number; assessable: number;
  annualTax: number; withheld: number; diff: number; months: number; runs: number;
};

/**
 * Quyết toán năm một nhân viên. `diff` > 0: thuế còn thiếu (thu thêm); < 0: nộp thừa (hoàn). Người không đủ điều kiện vẫn có số để xem,
 * nhưng `eligible = false` và không ghi sổ (nhân viên tự quyết toán; doanh nghiệp cấp chứng từ khấu trừ).
 * Ví dụ §10.3: TNTT 12 tháng × 5.485.200 + lương 13 18.200.000 = 84.022.400 → thuế năm 4.201.120; đã khấu trừ 4.885.380 → hoàn 684.260.
 */
export function settleEmployee(rows: TaxRow[], o: SettleOpts): SettleLine {
  const reasons: string[] = [];
  if (!o.authorized) reasons.push('không uỷ quyền quyết toán — tự quyết toán');
  if (!o.active) reasons.push('đã nghỉ việc — không nhận uỷ quyền, cấp chứng từ khấu trừ');
  const other = [...new Set(rows.filter((r) => r.taxMethod !== 'progressive').map((r) => TAX_METHOD[r.taxMethod]))];
  if (other.length) reasons.push(`có lần chi khấu trừ ${other.join(', ').toLowerCase()} — không quyết toán thay`);
  const taxable = rows.reduce((a, r) => a + r.taxableIncome, 0);
  const insurance = rows.reduce((a, r) => a + r.deductions.insurance, 0);
  const withheld = rows.reduce((a, r) => a + r.pit, 0);
  const depByMonth = new Map<string, number>();
  for (const r of rows) depByMonth.set(r.period, Math.max(depByMonth.get(r.period) ?? 0, r.deductions.dependents));
  const dependentDeduction = [...depByMonth.values()].reduce((a, b) => a + b, 0);
  const selfDeduction = o.selfDeductionMonth * 12;
  const assessable = Math.max(0, taxable - selfDeduction - dependentDeduction - insurance);
  const annualTax = pitAnnual(assessable, o.brackets);
  return {
    eligible: reasons.length === 0, reasons, taxable, selfDeduction, dependentDeduction, insurance, assessable, annualTax, withheld,
    diff: roundMoney(annualTax - withheld), months: depByMonth.size, runs: rows.length,
  };
}

/** Kỳ bù trừ quyết toán: YYYY-MM sau năm quyết toán. */
export function checkSettleHead(h: { year: number; applyPeriod: string; settleDate: string }): Finding[] {
  const f: Finding[] = [];
  if (!(Number.isInteger(h.year) && h.year >= 2000 && h.year <= 2100)) f.push({ field: 'year', code: 'NS_QT_YEAR', title: 'Năm quyết toán không đúng', level: 'block' });
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(h.applyPeriod) || Number(h.applyPeriod.slice(0, 4)) <= h.year) {
    f.push({ field: 'applyPeriod', code: 'NS_QT_APPLY_PERIOD', title: `Kỳ lương bù trừ phải là một tháng sau năm ${h.year} (YYYY-MM)`, level: 'block' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(h.settleDate) || Number(h.settleDate.slice(0, 4)) <= h.year) {
    f.push({ field: 'settleDate', code: 'NS_QT_DATE', title: `Ngày quyết toán phải sau năm ${h.year} (YYYY-MM-DD)`, level: 'block' });
  }
  return f;
}

// ── Bảng kê đã khấu trừ (tháng / quý) ────────────────────────────────────────────────────────────────────────────────────────────

export type ListRow = TaxRow & { employeeId: string; employeeCode: string; employeeName: string; taxCode: string | null };

export type ListLine = {
  employeeId: string; employeeCode: string; employeeName: string; taxCode: string | null; taxMethod: TaxMethod;
  taxableIncome: number; deductions: number; assessable: number; pit: number; runs: number;
};

export type ListSummary = {
  people: number; withheldPeople: number;
  taxableIncome: number; pit: number;
  byMethod: Record<TaxMethod, { people: number; taxableIncome: number; pit: number }>;
};

/**
 * Bảng kê theo nhân viên × cách khấu trừ trong khoảng kỳ chi; tổng thuế = Σ thuế đã khấu trừ trên các bảng (bản mô tả §6.4 bước 4).
 * Giảm trừ của một tháng chỉ tính một lần (bảng lương và đợt thưởng cùng tháng mang cùng giảm trừ bản thân / người phụ thuộc).
 */
export function buildTaxList(rows: ListRow[]): { lines: ListLine[]; summary: ListSummary } {
  const by = new Map<string, { line: ListLine; ded: Map<string, number>; ins: number }>();
  for (const r of rows) {
    const key = `${r.employeeId}|${r.taxMethod}`;
    const e = by.get(key) ?? {
      line: { employeeId: r.employeeId, employeeCode: r.employeeCode, employeeName: r.employeeName, taxCode: r.taxCode, taxMethod: r.taxMethod,
        taxableIncome: 0, deductions: 0, assessable: 0, pit: 0, runs: 0 },
      ded: new Map<string, number>(), ins: 0,
    };
    e.line.taxableIncome += r.taxableIncome;
    e.line.pit += r.pit;
    e.line.runs += 1;
    e.ins += r.deductions.insurance;
    e.ded.set(r.period, Math.max(e.ded.get(r.period) ?? 0, r.deductions.self + r.deductions.dependents));
    by.set(key, e);
  }
  const lines = [...by.values()].map(({ line, ded, ins }) => {
    const deductions = [...ded.values()].reduce((a, b) => a + b, 0) + ins;
    return { ...line, deductions, assessable: Math.max(0, line.taxableIncome - deductions) };
  }).sort((a, b) => a.employeeCode.localeCompare(b.employeeCode) || a.taxMethod.localeCompare(b.taxMethod));
  const zero = () => ({ people: 0, taxableIncome: 0, pit: 0 });
  const byMethod: ListSummary['byMethod'] = { progressive: zero(), non_resident: zero(), casual: zero() };
  const people = new Set<string>();
  const withheld = new Set<string>();
  for (const l of lines) {
    people.add(l.employeeId);
    if (l.pit > 0) withheld.add(l.employeeId);
    const m = byMethod[l.taxMethod];
    m.people += 1; m.taxableIncome += l.taxableIncome; m.pit += l.pit;
  }
  return {
    lines,
    summary: {
      people: people.size, withheldPeople: withheld.size,
      taxableIncome: lines.reduce((a, l) => a + l.taxableIncome, 0), pit: lines.reduce((a, l) => a + l.pit, 0), byMethod,
    },
  };
}

/** Khoảng kỳ của bảng kê: tháng YYYY-MM hoặc quý YYYY-Qn. */
export function periodRange(p: string): { from: string; to: string } | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(p);
  if (m) return { from: p, to: p };
  const q = /^(\d{4})-Q([1-4])$/.exec(p);
  if (!q) return null;
  const start = (Number(q[2]) - 1) * 3 + 1;
  const mm = (n: number) => String(n).padStart(2, '0');
  return { from: `${q[1]}-${mm(start)}`, to: `${q[1]}-${mm(start + 2)}` };
}

// ── Ghi sổ quyết toán ────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type SettleSettings = { reasonDue: string | null; reasonRefund: string | null; remitTax: string | null };

export function checkSettlePosting(diffs: number[], s: SettleSettings): Finding[] {
  const f: Finding[] = [];
  if (diffs.some((d) => d > 0) && !s.reasonDue) {
    f.push({ field: 'settings.reasonPitSettleDue', code: 'NS_QT_REASON_MISSING', title: 'Có người thiếu thuế mà chưa khai lý do thu thuế quyết toán (cài đặt bizcity.nhan_su.reason_pit_settle_due, Nợ 33411 / Có 3335)', level: 'block' });
  }
  if (diffs.some((d) => d < 0) && !s.reasonRefund) {
    f.push({ field: 'settings.reasonPitSettleRefund', code: 'NS_QT_REASON_MISSING', title: 'Có người nộp thừa mà chưa khai lý do hoàn thuế quyết toán (cài đặt bizcity.nhan_su.reason_pit_settle_refund, Nợ 3335 / Có 33411)', level: 'block' });
  }
  if (diffs.some((d) => d !== 0) && !s.remitTax) {
    f.push({ field: 'settings.remitTax', code: 'NS_CHI_REMIT_MISSING', title: 'Chưa khai mã cơ quan thuế (cài đặt bizcity.nhan_su.remit_tax) — dòng 3335 cần đối tượng', level: 'block' });
  }
  return f;
}

export const settleDocKey = (settlementId: string, employeeId: string) => `nhan-su:quyet-toan:${settlementId}:${employeeId}`;
export const settleDocNo = (year: number, settlementId: string, employeeCode: string) => `QT-${year}-${settlementId}-${employeeCode}`.slice(0, 64);
