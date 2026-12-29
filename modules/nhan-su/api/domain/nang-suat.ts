/**
 * Lương năng suất cửa hàng (PHASE-044 B11, S044-13; §4.3 và ví dụ §8 bản mô tả nghiệp vụ) — hàm thuần, không chạm CSDL.
 *
 * - Quỹ năng suất kỳ × cửa hàng = tỷ lệ % × phần doanh thu vượt chỉ tiêu (doanh thu được tính − chỉ tiêu), nhân hệ số điều chỉnh hao hụt kiểm kê
 *   và điểm khách hàng bí mật (kế toán chốt F9 ngày 24/12/2026: ví dụ chỉ tiêu 1 tỷ, doanh thu 1,2 tỷ, tỷ lệ 2% → 4.000.000 đ).
 *   Chỉ có quỹ khi đạt từ ngưỡng kích hoạt (mặc định 90% chỉ tiêu) và doanh thu vượt chỉ tiêu; doanh thu được tính tối đa trần % chỉ tiêu
 *   (mặc định 150%) để tránh chi đột biến. Ngưỡng, trần, tỷ lệ là đầu vào của từng quỹ theo quy chế.
 * - Chia quỹ: hệ số chức danh × công thực tế; nhân viên hỗ trợ từ cửa hàng khác nhận phần theo giờ hỗ trợ (đổi ra công = giờ / giờ làm việc ngày).
 *   Phần lẻ do làm tròn từng người dồn vào dòng có trọng số lớn nhất để tổng chia = quỹ.
 * - Doanh thu, chỉ tiêu, hao hụt hiện do người lập nhập theo báo cáo POS / kho (ghi nguồn): Core chưa có cửa đọc doanh số theo cửa hàng /
 *   nhân viên cho module — đề xuất năng lực Core, không import phân hệ bán hàng.
 */
// [2026-12-14 04:10 PM khanhtd] PHASE-044 — B11 (S044-13): quỹ năng suất, ngưỡng / trần, chia theo hệ số chức danh × công (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';

export type Finding = { field?: string; code: string; title: string; level: 'block' | 'warn' };

export type ProdRole = 'manager' | 'deputy' | 'staff' | 'part_time';
/** Hệ số chức danh (§4.3): cửa hàng trưởng 2,0; phó 1,5; thu ngân, bán hàng 1,0; part-time 0,6. */
export const ROLE_COEF: Record<ProdRole, number> = { manager: 2, deputy: 1.5, staff: 1, part_time: 0.6 };
export const PROD_ROLE: Record<ProdRole, string> = {
  manager: 'Cửa hàng trưởng', deputy: 'Cửa hàng phó', staff: 'Thu ngân / bán hàng', part_time: 'Part-time',
};

export type FundStatus = 'draft' | 'approved' | 'cancelled';
export const FUND_STATUS: Record<FundStatus, string> = { draft: 'Nháp', approved: 'Đã duyệt', cancelled: 'Đã huỷ' };

/** Mã khoản lương năng suất cửa hàng trên dòng bảng lương (chịu thuế TNCN, không tính đóng BHXH). Khác NANG_SUAT (cột nhập tay năng suất / hoa hồng của NSU04). */
export const PROD_ITEM = 'NANG_SUAT_CH';
export const PROD_DEFAULTS = { thresholdPct: 90, capPct: 150, shrinkAdjPct: 100, mysteryAdjPct: 100 } as const;

export type FundHead = {
  revenue: number; target: number; ratePct: number; thresholdPct: number; capPct: number; shrinkAdjPct: number; mysteryAdjPct: number; source: string;
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const round4 = (n: number) => Math.round(n * 10_000) / 10_000;
const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n);

export function checkFundHead(h: FundHead): Finding[] {
  const f: Finding[] = [];
  if (!num(h.target) || h.target <= 0) f.push({ field: 'target', code: 'NS_NSU_TARGET', level: 'block', title: 'Chỉ tiêu doanh thu phải lớn hơn 0' });
  if (!num(h.revenue) || h.revenue < 0) f.push({ field: 'revenue', code: 'NS_NSU_REVENUE', level: 'block', title: 'Doanh thu thuần không được âm' });
  if (!num(h.ratePct) || h.ratePct <= 0 || h.ratePct > 100) f.push({ field: 'ratePct', code: 'NS_NSU_RATE', level: 'block', title: 'Tỷ lệ quỹ phải trong (0; 100] %' });
  if (!num(h.thresholdPct) || h.thresholdPct < 0 || h.thresholdPct > 200) {
    f.push({ field: 'thresholdPct', code: 'NS_NSU_THRESHOLD', level: 'block', title: 'Ngưỡng kích hoạt phải trong [0; 200] % chỉ tiêu' });
  }
  if (!num(h.capPct) || h.capPct < 100 || h.capPct > 1000) f.push({ field: 'capPct', code: 'NS_NSU_CAP', level: 'block', title: 'Trần quỹ phải từ 100% chỉ tiêu trở lên' });
  for (const k of ['shrinkAdjPct', 'mysteryAdjPct'] as const) {
    if (!num(h[k]) || h[k] < 0 || h[k] > 200) f.push({ field: k, code: 'NS_NSU_ADJ', level: 'block', title: 'Hệ số điều chỉnh phải trong [0; 200] %' });
  }
  if (!h.source?.trim()) {
    f.push({ field: 'source', code: 'NS_NSU_SOURCE', level: 'block', title: 'Ghi nguồn số liệu (báo cáo doanh thu POS, biên bản kiểm kê, phiếu chấm khách hàng bí mật)' });
  }
  if (f.length) return f;
  const r = fundOf(h);
  if (!r.eligible) {
    f.push({ field: 'revenue', code: 'NS_NSU_BELOW_THRESHOLD', level: 'warn', title: `Đạt ${r.attainmentPct}% chỉ tiêu, dưới ngưỡng ${h.thresholdPct}% — không có quỹ năng suất` });
  } else if (!(r.excessRevenue > 0)) {
    f.push({ field: 'revenue', code: 'NS_NSU_NO_EXCESS', level: 'warn', title: `Đạt ${r.attainmentPct}% chỉ tiêu, không vượt chỉ tiêu — quỹ năng suất bằng 0 (quỹ tính trên phần vượt)` });
  } else if (r.capped) {
    f.push({ field: 'revenue', code: 'NS_NSU_CAPPED', level: 'warn', title: `Đạt ${r.attainmentPct}% chỉ tiêu — doanh thu được tính tối đa ${h.capPct}% chỉ tiêu` });
  }
  return f;
}

// [2026-12-24 05:10 PM khanhtd] PHASE-044 — F9 (kế toán chốt 24/12): quỹ = tỷ lệ × phần doanh thu vượt chỉ tiêu, không phải toàn bộ doanh thu (đóng góp)
/** Quỹ năng suất của kỳ × cửa hàng: tỷ lệ × (doanh thu được tính − chỉ tiêu) × hai hệ số điều chỉnh. */
export function fundOf(h: FundHead) {
  const attainmentPct = h.target > 0 ? round2((h.revenue / h.target) * 100) : 0;
  const eligible = h.target > 0 && attainmentPct >= h.thresholdPct;
  const capRevenue = roundMoney((h.target * h.capPct) / 100);
  const capped = h.revenue > capRevenue;
  const countedRevenue = Math.min(h.revenue, capRevenue);
  const excessRevenue = Math.max(0, roundMoney(countedRevenue - h.target));
  const fund = eligible ? roundMoney((((excessRevenue * h.ratePct) / 100) * h.shrinkAdjPct / 100) * h.mysteryAdjPct / 100) : 0;
  return { attainmentPct, eligible, capped, countedRevenue, excessRevenue, fund };
}

export type ProdLineIn = { employeeId: string; role: ProdRole; workDays: number; supportHours: number; note?: string };
export type ProdLine = ProdLineIn & { coef: number; units: number; weight: number; amount: number };

export function checkFundLines(lines: ProdLineIn[], fund: number): Finding[] {
  const f: Finding[] = [];
  const seen = new Set<string>();
  lines.forEach((l, k) => {
    if (seen.has(l.employeeId)) f.push({ field: `lines[${k}].employeeId`, code: 'NS_NSU_LINE_DUP', level: 'block', title: 'Nhân viên có hai dòng trong quỹ' });
    seen.add(l.employeeId);
    if (!(l.role in ROLE_COEF)) f.push({ field: `lines[${k}].role`, code: 'NS_NSU_ROLE', level: 'block', title: 'Chọn chức danh tính hệ số' });
    if (!num(l.workDays) || l.workDays < 0 || l.workDays > 31) f.push({ field: `lines[${k}].workDays`, code: 'NS_NSU_DAYS', level: 'block', title: 'Công thực tế phải trong [0; 31]' });
    if (!num(l.supportHours) || l.supportHours < 0 || l.supportHours > 744) {
      f.push({ field: `lines[${k}].supportHours`, code: 'NS_NSU_HOURS', level: 'block', title: 'Giờ hỗ trợ phải trong [0; 744]' });
    }
  });
  if (!f.length && fund > 0 && !lines.some((l) => l.workDays > 0 || l.supportHours > 0)) {
    f.push({ field: 'lines', code: 'NS_NSU_NO_WEIGHT', level: 'block', title: 'Có quỹ năng suất nhưng chưa có ai có công / giờ hỗ trợ để chia' });
  }
  return f;
}

/**
 * Chia quỹ: trọng số = hệ số × (công thực tế + giờ hỗ trợ / giờ làm việc ngày). Số từng người làm tròn đồng; phần lẻ dồn vào dòng có trọng
 * số lớn nhất (dòng đầu khi bằng nhau) để tổng = quỹ.
 */
export function splitFund(fund: number, lines: ProdLineIn[], hoursPerDay = 8): { lines: ProdLine[]; totalWeight: number } {
  const rows: ProdLine[] = lines.map((l) => {
    const coef = ROLE_COEF[l.role];
    const units = round4(l.workDays + l.supportHours / hoursPerDay);
    return { ...l, coef, units, weight: round4(coef * units), amount: 0 };
  });
  const totalWeight = round4(rows.reduce((a, r) => a + r.weight, 0));
  if (!(fund > 0) || !(totalWeight > 0)) return { lines: rows, totalWeight };
  for (const r of rows) r.amount = roundMoney((fund * r.weight) / totalWeight);
  const diff = roundMoney(fund - rows.reduce((a, r) => a + r.amount, 0));
  if (diff) {
    const top = rows.reduce((b, r) => (r.weight > b.weight ? r : b), rows[0]!);
    top.amount = roundMoney(top.amount + diff);
  }
  return { lines: rows, totalWeight };
}
