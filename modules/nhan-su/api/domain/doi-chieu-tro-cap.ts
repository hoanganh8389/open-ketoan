/** Đối chiếu tiền BHXH chuyển về với trợ cấp trả thay lương đã trả, theo tháng, cộng dồn (PHASE-044 G12, NT-NS-006 quy tắc 10). Hàm thuần. */
// [2026-12-21 01:47 PM khanhtd] PHASE-044 — G12 / NT-NS-006: đối chiếu tiền BHXH chuyển về (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';
import { addMonths } from './bao-cao.js';

export type BenefitReconRow = { month: string; received: number; paid: number; diff: number; running: number };

/** Một dòng mỗi tháng của khoảng [from, to]; diff = chuyển về − đã trả, running = cộng dồn từ `from` (âm = doanh nghiệp đang ứng trước). */
export function benefitRecon(from: string, to: string, received: ReadonlyMap<string, number>, paid: ReadonlyMap<string, number>): BenefitReconRow[] {
  const rows: BenefitReconRow[] = [];
  let running = 0;
  for (let m = from; m <= to; m = addMonths(m, 1)) {
    const r = roundMoney(received.get(m) ?? 0);
    const p = roundMoney(paid.get(m) ?? 0);
    running = roundMoney(running + r - p);
    rows.push({ month: m, received: r, paid: p, diff: roundMoney(r - p), running });
  }
  return rows;
}
