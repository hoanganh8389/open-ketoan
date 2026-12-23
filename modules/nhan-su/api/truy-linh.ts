/**
 * Truy lĩnh / truy thu (PHASE-044 G17, NT-NS-003): ghép dòng điều chỉnh của bảng lương nháp với bảng gốc đã khoá.
 * Bảng gốc giữ nguyên số; chỉ đọc lương đóng BH đã dùng, tỷ lệ và trần đã lưu ở bảng gốc để truy đóng.
 */
// [2026-12-17 11:14 AM khanhtd] PHASE-044 — G17 (NT-NS-003): kiểm kỳ gốc đã khoá, đổi dòng điều chỉnh thành khoản thu nhập, truy đóng BH theo bảng gốc (đóng góp)
import { buildPayParams, type FixedItem, type PayFinding, type PayParamCode, type PayPolicy } from './domain/luong.js';
import {
  adjustmentItems, backInsurance, checkAdjustments, insDeltaByPeriod, isAdjustmentItem,
  type Adjustment, type BackIns, type OriginIns,
} from './domain/truy-linh.js';
import { backInsLines, lockedOriginLines, type OriginLineRow } from './store-tl.js';
import type { Tx } from './store.js';

export type Prepared = { items: FixedItem[]; backIns: BackIns[]; blocks: PayFinding[]; warnings: PayFinding[] };

// [2026-12-21 08:20 PM khanhtd] PHASE-044 — G17 / NT-NS-003: kế toán chốt trần BHTN truy đóng theo vùng của tháng gốc (đóng góp)
/** Phần bảng gốc cần để truy đóng. Trần BHTN theo vùng lưu ở dòng gốc; dòng tính trước khi lưu vùng thì theo hồ sơ hiện tại (NT-NS-003 §5). */
function originIns(o: OriginLineRow, currentRegion: number): OriginIns | null {
  const sal = o.result.insSalary;
  const values = o.params.params as Record<PayParamCode, number> | undefined;
  if (!sal || !values) return null;
  const p = buildPayParams(values, o.result.wageRegion ?? currentRegion, o.policy as PayPolicy);
  return {
    period: o.period, bhxhSal: Number(sal.bhxh), bhtnSal: Number(sal.bhtn), contributes: !!sal.contributes,
    ins: p.ins, capBhxh: p.capBhxhFactor * p.baseRef, capBhtn: p.capBhtnFactor * p.minWage,
  };
}

/**
 * Với mỗi người có dòng điều chỉnh: lỗi chặn / cảnh báo (field `adjustments.{j}.<ô>`), khoản thu nhập thay cho các khoản
 * TRUY_LINH / TRUY_THU cũ, và truy đóng BH từng kỳ gốc. Người không có dòng điều chỉnh không có trong kết quả.
 */
export async function prepareAdjustments(tx: Tx, period: string, people: { employeeId: string; wageRegion: number; adjustments: readonly Adjustment[] }[]) {
  const withAdj = people.filter((x) => x.adjustments.length);
  const periods = [...new Set(withAdj.flatMap((x) => x.adjustments.map((a) => a.originPeriod)))].filter((p) => /^\d{4}-\d{2}$/.test(p));
  const rows = await lockedOriginLines(tx, withAdj.map((x) => x.employeeId), periods);
  const by = new Map<string, OriginLineRow>();
  for (const r of rows) by.set(`${r.employee_id}:${r.period}`, r);
  const out = new Map<string, Prepared>();
  for (const x of withAdj) {
    const locked = new Set(periods.filter((p) => by.has(`${x.employeeId}:${p}`)));
    const found = checkAdjustments(period, x.adjustments, locked);
    const warnings: PayFinding[] = [];
    const backIns: BackIns[] = [];
    for (const [per, delta] of insDeltaByPeriod(x.adjustments)) {
      const row = by.get(`${x.employeeId}:${per}`);
      const o = row ? originIns(row, x.wageRegion) : null;
      if (!o) continue; // kỳ gốc chưa khoá: đã chặn ở checkAdjustments
      const b = backInsurance(o, delta);
      if (b) backIns.push(b);
      else {
        const j = x.adjustments.findIndex((a) => a.originPeriod === per && a.insBase);
        warnings.push({ field: `adjustments.${j}.insBase`, code: 'NS_TL_NO_BACK_INS', level: 'warn',
          title: o.contributes ? `Kỳ ${per} lương đóng BH đã chạm trần — không truy đóng` : `Kỳ ${per} người này không đóng BH — không truy đóng` });
      }
    }
    out.set(x.employeeId, { items: adjustmentItems(x.adjustments), backIns, blocks: found.filter((f) => f.level === 'block'), warnings });
  }
  return out;
}

/** Khoản của dòng: bỏ khoản truy lĩnh / truy thu của lần tính trước, thêm khoản theo dòng điều chỉnh hiện tại. */
export const withAdjustmentItems = (items: FixedItem[], prepared: Prepared | undefined): FixedItem[] =>
  [...items.filter((it) => !isAdjustmentItem(it.code)), ...(prepared?.items ?? [])];

/** Dòng D02-LT "điều chỉnh" từ truy đóng BH trong bảng lương tháng (chưa huỷ) của kỳ: từ tháng gốc, mức cũ → mức mới. */
export async function backInsD02(tx: Tx, period: string, branches: readonly string[]) {
  return (await backInsLines(tx, period, branches)).flatMap((l) => l.back_ins.map((b) => ({
    employeeId: l.employee_id, employeeCode: l.employee_code, employeeName: l.full_name, socialInsuranceNo: l.social_insurance_no, branchCode: l.branch_code,
    kind: 'dieu-chinh' as const, reason: `Truy đóng tăng lương đóng BH kỳ ${b.period.slice(5, 7)}/${b.period.slice(0, 4)}`, from: `${b.period}-01`,
    oldWage: Number(b.oldWage), newWage: Number(b.newWage), contractNo: l.contract_no, back: true as const,
    person: { birthDate: l.birth_date, jobTitle: l.job_title, contracts: [{ contractNo: l.contract_no, kind: l.contract_kind, startDate: l.contract_start, base: 0, allowance: 0 }] },
  })));
}
