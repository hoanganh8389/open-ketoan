/**
 * Đợt thưởng, lương tháng 13, thuế TNCN của tháng có nhiều lần chi (PHASE-044 B8, §10 bản mô tả nghiệp vụ) — hàm thuần, không chạm CSDL.
 *
 * - Đợt thưởng tính bằng chính bộ tính lương (computePay) với lương = 0, không công, không bảo hiểm, không đoàn phí: thưởng không tính đóng BHXH (§10.1).
 * - Thuế của tháng chi (Q044-7, kế toán trưởng 2026-12-11): mỗi bảng (lương hay thưởng) tính thuế trên TỔNG thu nhập chịu thuế của tháng —
 *   gồm các bảng khác cùng kỳ đã gửi duyệt trở đi — rồi trừ số đã khấu trừ ở các bảng đó. Giảm trừ bản thân / người phụ thuộc tính một lần / tháng.
 * - Thưởng không tính thuế (kế toán trưởng 2026-12-11): năm loại theo `EXEMPT_CATEGORIES`; còn lại cộng vào thu nhập chịu thuế của tháng.
 * - Lương tháng 13 gợi ý = lương cơ bản bình quân các tháng làm việc × số tháng làm việc / 12 = Σ lương cơ bản cuối mỗi tháng có hợp đồng / 12 (§10.1).
 */
// [2026-12-11 01:20 PM khanhtd] PHASE-044 — B8 (S044-10): loại thưởng, thưởng miễn thuế, thuế tháng gộp nhiều lần chi, gợi ý lương 13 (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';
import { pitProgressive, type PayParams, type PayResult } from './luong.js';

export type BonusKind = '13th' | 'tet' | 'other';
export const BONUS_KINDS: Record<BonusKind, string> = { '13th': 'Lương tháng 13', tet: 'Thưởng Tết', other: 'Thưởng khác' };

export type ExemptCategory = 'state_title' | 'emulation' | 'national_award' | 'invention' | 'violation_report';
/** Thưởng không tính thuế TNCN — danh sách kế toán trưởng trả lời 2026-12-11. */
export const EXEMPT_CATEGORIES: Record<ExemptCategory, string> = {
  state_title: 'Thưởng kèm danh hiệu được Nhà nước phong tặng',
  emulation: 'Thưởng kèm danh hiệu thi đua, hình thức khen thưởng theo Luật Thi đua, khen thưởng',
  national_award: 'Thưởng kèm giải thưởng quốc gia, quốc tế được Nhà nước Việt Nam thừa nhận',
  invention: 'Thưởng cải tiến kỹ thuật, sáng chế, phát minh được cơ quan nhà nước có thẩm quyền công nhận',
  violation_report: 'Thưởng phát hiện, khai báo hành vi vi phạm pháp luật với cơ quan nhà nước có thẩm quyền',
};

export type Finding = { field?: string; code: string; title: string; level: 'block' | 'warn' };

export type BonusHead = {
  period: string; branchCode: string; bonusKind: BonusKind; title: string; basis: string;
  exemptCategory?: ExemptCategory | null; accrualYear?: number | null;
};

/** Kiểm đầu đợt thưởng (không cần CSDL). */
export function checkBonusHead(h: BonusHead): Finding[] {
  const f: Finding[] = [];
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(h.period)) f.push({ field: 'period', code: 'NS_BL_PERIOD', title: 'Kỳ chi thưởng không đúng dạng YYYY-MM', level: 'block' });
  if (!(h.bonusKind in BONUS_KINDS)) f.push({ field: 'bonusKind', code: 'NS_TH_KIND', title: 'Chọn loại thưởng', level: 'block' });
  if (!h.title.trim()) f.push({ field: 'title', code: 'NS_TH_TITLE', title: 'Nhập tên đợt thưởng', level: 'block' });
  if (!h.basis.trim()) {
    f.push({ field: 'basis', code: 'NS_TH_BASIS', title: 'Nhập căn cứ: quy chế thưởng, HĐLĐ hoặc quyết định khen thưởng số … (bản mô tả §10: mọi khoản thưởng phải có căn cứ)', level: 'block' });
  }
  if (h.exemptCategory && !(h.exemptCategory in EXEMPT_CATEGORIES)) {
    f.push({ field: 'exemptCategory', code: 'NS_TH_EXEMPT', title: 'Loại thưởng không tính thuế không đúng danh sách', level: 'block' });
  }
  if (h.bonusKind !== 'other' && h.bonusKind in BONUS_KINDS && h.accrualYear == null) {
    f.push({ field: 'accrualYear', code: 'NS_TH_ACCRUAL_YEAR', title: 'Chọn năm hưởng (năm làm việc được tính lương 13 / thưởng Tết)', level: 'block' });
  }
  if (h.accrualYear != null) {
    if (h.bonusKind === 'other') {
      f.push({ field: 'accrualYear', code: 'NS_TH_ACCRUAL_KIND', title: 'Chỉ lương tháng 13 và thưởng Tết có năm hưởng / trích trước — bỏ năm hưởng', level: 'block' });
    } else if (!(Number.isInteger(h.accrualYear) && h.accrualYear >= 2000 && h.accrualYear <= Number(h.period.slice(0, 4)))) {
      f.push({ field: 'accrualYear', code: 'NS_TH_ACCRUAL_YEAR', title: 'Năm hưởng phải là năm của kỳ chi hoặc năm trước đó', level: 'block' });
    }
  }
  return f;
}

/** Kiểm dòng thưởng: số tiền không âm, có ít nhất một người được thưởng. */
export function checkBonusLines(lines: { amount: number }[]): Finding[] {
  const f: Finding[] = [];
  lines.forEach((l, k) => {
    if (!(Number.isFinite(l.amount) && l.amount >= 0)) f.push({ field: `lines[${k}].amount`, code: 'NS_TH_AMOUNT', title: 'Số thưởng phải là số không âm', level: 'block' });
  });
  return f;
}

/** Gợi ý lương tháng 13: Σ lương cơ bản của các tháng có hợp đồng trong năm / 12, làm tròn tới đồng. */
export function suggest13th(monthlyBase: number[]): number {
  return Math.round(monthlyBase.reduce((a, b) => a + b, 0) / 12);
}

/** Phần thuế của các bảng khác cùng tháng đã gửi duyệt trở đi (đã cộng vào tháng). */
export type PriorTax = { taxable: number; insurance: number; pit: number; runs: string[] };
export const NO_PRIOR: PriorTax = { taxable: 0, insurance: 0, pit: 0, runs: [] };

export type MonthTax = { taxable: number; assessable: number; pit: number; priorTaxable: number; priorInsurance: number; withheldBefore: number; runs: string[] };

/**
 * Thuế của bảng này khi tháng đã có bảng khác: thuế tháng trên tổng thu nhập chịu thuế trừ số đã khấu trừ.
 * Giảm trừ gia cảnh lấy của bảng này (một lần / tháng); BH bắt buộc cộng mọi bảng. Không có bảng trước → giữ nguyên kết quả.
 * Ví dụ §10.3: lương tháng có TNTT 5.485.200 (thuế 274.260) + lương 13 18.200.000 → TNTT tháng 23.685.200, thuế tháng 1.868.520,
 * đợt thưởng khấu trừ 1.594.260.
 */
// [2026-12-13 04:05 PM khanhtd] PHASE-044 — B9 (S044-11): thuế tháng theo cách khấu trừ — không cư trú gộp tháng theo thuế suất toàn phần, vãng lai tính riêng từng lần chi (đóng góp)
export function applyMonthTax(res: PayResult, prior: PriorTax, pitParams: PayParams['pit']): PayResult & { monthTax: MonthTax } {
  if (res.taxMethod === 'casual') {
    // Vãng lai: khấu trừ trên từng lần chi, không gộp tháng (bản mô tả §6.3)
    return { ...res, monthTax: { taxable: res.taxableIncome, assessable: res.assessable, pit: res.pit, priorTaxable: 0, priorInsurance: 0, withheldBefore: 0, runs: [] } };
  }
  const taxable = res.taxableIncome + prior.taxable;
  const nonResident = res.taxMethod === 'non_resident';
  const assessable = nonResident ? Math.max(0, taxable)
    : Math.max(0, taxable - res.deductions.self - res.deductions.dependents - res.deductions.insurance - prior.insurance);
  const monthPit = nonResident ? roundMoney((assessable * pitParams.nonResidentPct) / 100) : pitProgressive(assessable, pitParams.brackets);
  const monthTax: MonthTax = {
    taxable, assessable, pit: monthPit, priorTaxable: prior.taxable, priorInsurance: prior.insurance, withheldBefore: prior.pit, runs: [...prior.runs].sort(),
  };
  if (!prior.runs.length) return { ...res, monthTax };
  const pit = Math.max(0, monthPit - prior.pit);
  const net = res.net + res.pit - pit;
  const findings = res.findings.filter((x) => x.code !== 'NS_LUONG_NET_NEGATIVE');
  if (net < 0) findings.push({ code: 'NS_LUONG_NET_NEGATIVE', title: `Thực lĩnh âm (${net}) sau khi tính thuế cả tháng — kiểm tra khoản trừ`, level: 'block' });
  return { ...res, assessable, pit, net, transfer: net - res.advance, findings, monthTax };
}

/** Căn cứ thuế tháng đã dùng có còn đúng không (bảng khác cùng tháng vừa gửi duyệt / trả lại sau lần tính). */
export function sameMonthBasis(used: MonthTax | undefined, now: PriorTax): boolean {
  const runs = [...now.runs].sort();
  if (!used) return runs.length === 0;
  return used.withheldBefore === now.pit && used.priorTaxable === now.taxable && used.priorInsurance === now.insurance
    && JSON.stringify(used.runs) === JSON.stringify(runs);
}

/** Số đã trích trước còn phải hoàn nhập khi ghi sổ đợt thưởng = đã trích − đã hoàn nhập ở các đợt đã ghi sổ (không âm). */
export const releaseDue = (accrued: number, released: number) => Math.max(0, Math.round((accrued - released) * 100) / 100);

export const accrualDocKey = (id: string) => `nhan-su:trich-truoc:${id}`;
export const accrualDocNo = (period: string, branchCode: string, kind: BonusKind) => `TT-${period}-${branchCode}-${kind}`.slice(0, 64);
export const releaseDocKey = (runId: string) => `nhan-su:hoan-nhap:${runId}`;
export const bonusDocNo = (period: string, branchCode: string, runId: string) => `TH-${period}-${branchCode}-${runId}`.slice(0, 64);

// ── Chứng từ đợt thưởng ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-11 03:45 PM khanhtd] PHASE-044 — B8: đợt thưởng gửi sổ bằng manual_journal mỗi nhân viên một phiếu — Kernel chỉ nhận một chứng từ payroll / chi nhánh × kỳ (Q044-2) (đóng góp)

export type BonusPostingSettings = { reasonBonus: string | null; reasonBonusPit: string | null; remitTax: string | null };
export type BonusSource = {
  runId: string; period: string; branchCode: string; docDate: string; version: number; title: string; kindLabel: string;
  lines: { employeeId: string; employeeCode: string; employeeName: string; gross: number; pit: number }[];
};

export const bonusLineDocKey = (runId: string, employeeId: string) => `nhan-su:thuong:${runId}:${employeeId}`;

/** Thiếu lý do / cơ quan thuế → chặn trước khi gửi (không đoán tài khoản). */
export function checkBonusPosting(src: BonusSource, s: BonusPostingSettings): Finding[] {
  const f: Finding[] = [];
  if (!src.lines.length) f.push({ code: 'NS_SO_EMPTY', title: 'Đợt thưởng không có dòng nào', level: 'block' });
  if (!s.reasonBonus) {
    f.push({ field: 'settings.reasonBonus', code: 'NS_TH_REASON_MISSING', title: 'Chưa khai lý do ghi nhận thưởng phải trả (cài đặt bizcity.nhan_su.reason_bonus, lý do loại journal Nợ chi phí lương / Có 33411)', level: 'block' });
  }
  if (src.lines.some((l) => l.pit > 0)) {
    if (!s.reasonBonusPit) {
      f.push({ field: 'settings.reasonBonusPit', code: 'NS_TH_REASON_MISSING', title: 'Đợt thưởng có thuế TNCN mà chưa khai lý do thuế trên thưởng (cài đặt bizcity.nhan_su.reason_bonus_pit, Nợ 33411 / Có 3335)', level: 'block' });
    }
    if (!s.remitTax) f.push({ field: 'settings.remitTax', code: 'NS_CHI_REMIT_MISSING', title: 'Chưa khai mã cơ quan thuế (cài đặt bizcity.nhan_su.remit_tax) — dòng Có 3335 cần đối tượng', level: 'block' });
  }
  return f;
}

/**
 * Mỗi nhân viên một phiếu kế toán: dòng 1 ghi nhận thưởng (Nợ chi phí / Có 33411 theo lý do), dòng 2 khấu trừ thuế (Nợ 33411 / Có 3335,
 * đối tượng cơ quan thuế). Chiều nhân viên ở đầu phiếu → 33411 theo dõi từng người; số còn phải trả = thưởng − thuế = thực lĩnh.
 */
export function buildBonusDocs(src: BonusSource, s: BonusPostingSettings) {
  return src.lines.map((l, k) => {
    const lines: { lineKey: string; reasonCode: string; amount: number; description: string; partnerCode?: string }[] = [
      { lineKey: '1', reasonCode: s.reasonBonus!, amount: l.gross, description: `${src.kindLabel}: ${src.title}` },
    ];
    if (l.pit > 0) lines.push({ lineKey: '2', reasonCode: s.reasonBonusPit!, amount: l.pit, description: `Thuế TNCN khấu trừ — ${src.title}`, partnerCode: s.remitTax! });
    return {
      docType: 'manual_journal' as const, docKey: bonusLineDocKey(src.runId, l.employeeId), version: src.version, branchCode: src.branchCode,
      docNo: `${bonusDocNo(src.period, src.branchCode, src.runId)}-${k + 1}`.slice(0, 64), docDate: src.docDate, sourceSystem: 'nhan-su',
      description: `${src.kindLabel}: ${src.title} — ${l.employeeCode}, kỳ ${src.period}`, employee: { code: l.employeeCode, name: l.employeeName },
      lines, totals: { total: roundMoney(l.gross + l.pit) },
    };
  });
}
