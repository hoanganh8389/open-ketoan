/**
 * Bộ tính lương một nhân viên trong một kỳ (PHASE-044 B2, 00 §8.2) — hàm thuần, không chạm CSDL, không viết số pháp lý cứng.
 * Mọi tỷ lệ, trần, mức giảm trừ, bậc thuế truyền vào qua `PayParams` (service đọc thư viện `vn.tham-so-phap-ly` theo ngày).
 * Tiền là số đồng nguyên: mỗi khoản làm tròn tới đồng ngay khi tính (Math.round), tổng cộng từ các khoản đã làm tròn.
 * Phạm vi B2: cá nhân cư trú, HĐLĐ từ 3 tháng, lương tháng. B9: không cư trú (thuế suất toàn phần, không giảm trừ), HĐLĐ dưới 3 tháng
 * (khấu trừ tỷ lệ vãng lai khi mỗi lần chi từ ngưỡng, có cam kết thì không khấu trừ) — bản mô tả §6.3. Part-time theo giờ, lương net → gross: chưa làm.
 */
// [2026-12-09 10:40 AM khanhtd] PHASE-044 — B2 (S044-4): bộ tính lương thuần — thu nhập, bảo hiểm, đoàn phí, TNCN, thực lĩnh (đóng góp)
// [2026-12-11 10:30 AM khanhtd] PHASE-044 — trả lời kế toán trưởng 2026-12-11: miễn thuế làm thêm chỉ phần giờ trong giới hạn BLLĐ; người vào / nghỉ giữa tháng đóng BH khi công hưởng lương ≥ ngưỡng (đóng góp)
// [2026-12-13 04:00 PM khanhtd] PHASE-044 — B9 (S044-11): cách khấu trừ thuế theo người — lũy tiến, không cư trú, vãng lai (đóng góp)

import type { BackIns } from './truy-linh.js';

export type OtKind = 'weekday' | 'weekend' | 'holiday';
export type TaxTreatment = 'taxable' | 'meal' | 'exempt';
/** Cách khấu trừ TNCN (bản mô tả §6.2–6.3): progressive lũy tiến (cư trú, HĐLĐ từ 3 tháng) · non_resident không cư trú · casual HĐLĐ dưới 3 tháng / không HĐLĐ. */
export type TaxMethod = 'progressive' | 'non_resident' | 'casual';

/** Tham số pháp lý / chính sách của kỳ. Tỷ lệ tính bằng phần trăm (8 = 8%). */
export type PayParams = {
  hoursPerDay: number;                       // GIO_LAM_VIEC_NGAY
  otRatePct: Record<OtKind, number>;         // LAM_THEM_NGAY_THUONG / _NGHI_TUAN / _LE_TET
  nightPct: number;                          // LAM_DEM_THEM — phụ cấp làm đêm trên đơn giá giờ
  otNightPct: number;                        // LAM_THEM_DEM_THEM — làm thêm ban đêm cộng thêm trên đơn giá ngày
  otMonthCap: number;                        // GIOI_HAN_LAM_THEM_THANG
  otYearCap: number;                         // giới hạn làm thêm năm 200 / 300 giờ (Điều 107 BLLĐ — chính sách đơn vị chọn)
  ins: {
    bhxhEmp: number; bhytEmp: number; bhtnEmp: number;           // BHXH_NLD, BHYT_NLD, BHTN_NLD
    bhxhCo: number; bhytCo: number; bhtnCo: number; kpcdCo: number; // Σ BHXH_DN_*, BHYT_DN, BHTN_DN, TY_LE_KPCD
  };
  baseRef: number;                           // LUONG_CO_SO
  capBhxhFactor: number;                     // HE_SO_TRAN_BHXH (× lương cơ sở, áp cho BHXH, BHYT)
  capBhtnFactor: number;                     // HE_SO_TRAN_BHTN (× lương tối thiểu vùng)
  minWage: number;                           // LUONG_TOI_THIEU_VUNG_<vùng của nhân viên>
  noContribDays: number;                     // số ngày không làm, không hưởng lương thì không đóng BH tháng đó; tháng vào / nghỉ giữa chừng: công hưởng lương từ số này mới đóng
  unionFee: { pct: number; capPctOfBaseRef: number }; // quy chế công đoàn (đơn vị khai)
  pit: {
    brackets: { upTo: number | null; ratePct: number }[];       // TNCN_BAC_n_DEN / TNCN_THUE_SUAT_n, theo tháng
    selfDeduction: number;                   // TNCN_GIAM_TRU_BAN_THAN
    dependentDeduction: number;              // TNCN_GIAM_TRU_NPT
    otExemptFull: boolean;                   // true: miễn toàn bộ; false: chỉ phần trả cao hơn giờ thường (Q044-6, mặc định — kế toán trưởng 2026-12-16)
    mealExemptMax: number | null;            // mức miễn tiền ăn giữa ca (kế toán thuế xác nhận); null = không miễn
    nonResidentPct: number;                  // TNCN_THUE_SUAT_KHONG_CU_TRU — trên thu nhập chịu thuế, không giảm trừ
    casualPct: number;                       // TNCN_TY_LE_VANG_LAI — trên thu nhập mỗi lần chi
    casualThreshold: number;                 // TNCN_NGUONG_KHAU_TRU_VANG_LAI — mỗi lần chi từ mức này mới khấu trừ
  };
  recoveryMaxPct: number;                    // trần thu hồi bồi thường mỗi tháng (Điều 102 BLLĐ)
};

export type FixedItem = { code: string; label: string; amount: number; tax: TaxTreatment };

/** Khoản nhập nhanh trên bảng lương nháp (màn và tệp nhập Excel dùng chung; máy chủ vẫn nhận danh sách khoản tuỳ ý). */
// [2026-12-22 04:50 PM khanhtd] PHASE-044 — nhập Excel bảng lương: khoản nhập nhanh dời về domain để màn và tệp nhập dùng chung (đóng góp)
export const QUICK_ITEMS: readonly { code: string; label: string; tax: TaxTreatment }[] = [
  { code: 'NANG_SUAT', label: 'Năng suất, hoa hồng', tax: 'taxable' },
  { code: 'AN_CA', label: 'Tiền ăn giữa ca', tax: 'meal' },
  { code: 'PHU_CAP_KHAC', label: 'Phụ cấp khác, thưởng', tax: 'taxable' },
];

export type PayInput = {
  baseSalary: number;                        // mức lương theo HĐLĐ (tháng)
  insAllowance: number;                      // phụ cấp tính đóng BHXH (chức vụ, trách nhiệm…) theo HĐLĐ / quyết định
  standardDays: number;                      // công chuẩn
  paidDays: number;                          // công hưởng lương (làm việc + phép + lễ + việc riêng có lương)
  unpaidDays: number;                        // ngày làm việc không làm và không hưởng lương trong tháng
  holidayDays?: number;                      // ngày lễ (mã L) trong công hưởng lương — trần công = công chuẩn + ngày lễ (bản mô tả §3.2 bước 3)
  otHours: Partial<Record<OtKind, number>>;
  nightHours: number;                        // giờ làm ban đêm (kể cả giờ làm thêm ban đêm)
  otNightHours: number;                      // phần giờ làm thêm rơi vào ban đêm
  items: FixedItem[];                        // năng suất, hoa hồng, ăn ca, khoán, thưởng, truy lĩnh, phép thanh toán…
  unionMember: boolean;
  dependents: number;                        // số người phụ thuộc còn hiệu lực trong tháng
  advance: number;                           // đã tạm ứng trong kỳ
  recovery: number;                          // thu hồi bồi thường theo quyết định đã ký
  otherDeductions: number;                   // khoản trừ khác có văn bản đồng ý
  insured?: boolean;                         // hợp đồng có đóng BHXH / BHYT / BHTN (mặc định có)
  partialMonth?: boolean;                    // hợp đồng không phủ cả kỳ (vào / nghỉ giữa tháng): đóng BH khi công hưởng lương ≥ noContribDays (kế toán trưởng 2026-12-11)
  otEligibleHours?: Partial<Record<OtKind, number>>; // giờ làm thêm trong giới hạn ngày (bảng công); không có = coi như trong giới hạn
  otYearUsed?: number;                       // giờ làm thêm đã làm trong năm trước kỳ này (bảng lương các kỳ trước)
  taxMethod?: TaxMethod;                     // mặc định progressive
  casualCommitment?: boolean;                // vãng lai: có bản cam kết thu nhập dưới ngưỡng của năm → tạm không khấu trừ
  backIns?: BackIns[];                       // G17: truy đóng BH theo kỳ gốc (tỷ lệ, trần của bảng gốc) — cộng vào BH kỳ này
  insSalary?: number;                        // G20: lương đóng BH của hợp đồng lương net (thay lương cơ bản + phụ cấp tính đóng BH)
};

export type PayFinding = { field?: string; code: string; title: string; level: 'block' | 'warn' };

export type PayLine = { code: string; label: string; amount: number; tax: TaxTreatment };

export type PayResult = {
  earnings: PayLine[];
  gross: number;
  hourRate: number;
  insSalary: { bhxh: number; bhtn: number; contributes: boolean };
  wageRegion?: number; // vùng lương lúc tính (bảng tính trước 21/12/2026 không có)
  employeeIns: { bhxh: number; bhyt: number; bhtn: number; total: number };
  employerIns: { bhxh: number; bhyt: number; bhtn: number; kpcd: number; total: number };
  unionFee: number;
  exempt: { meal: number; ot: number; otHours: number };
  taxableIncome: number;
  deductions: { self: number; dependents: number; insurance: number };
  assessable: number;
  pit: number;
  taxMethod: TaxMethod;
  recovery: number;
  otherDeductions: number;
  net: number;
  advance: number;
  transfer: number;
  employerCost: number;
  backIns?: BackIns[];
  /** G20: hợp đồng lương net — tổng net của kỳ và khoản DN chịu thay đã cộng vào gross. */
  netContract?: { target: number; grossUp: number };
  findings: PayFinding[];
};

const r = Math.round;
/** Làm tròn số giờ tới 2 chữ số thập phân (giờ công, không phải tiền). */
const hours2 = (h: number): number => Math.round(h * 100) / 100;
const pct = (amount: number, p: number) => r((amount * p) / 100);

/** Thuế lũy tiến từng phần, tính trực tiếp từ bảng bậc (không dùng hằng số rút gọn — 00 §8.2 mục 4). */
export function pitProgressive(assessable: number, brackets: PayParams['pit']['brackets']): number {
  if (assessable <= 0) return 0;
  let lower = 0;
  let tax = 0;
  for (const b of brackets) {
    const upper = b.upTo ?? Infinity;
    if (assessable > lower) tax += ((Math.min(assessable, upper) - lower) * b.ratePct) / 100;
    lower = upper;
    if (assessable <= upper) break;
  }
  return r(tax);
}

/** Thuế cả năm khi quyết toán: bậc năm = bậc tháng × 12. */
export function pitAnnual(assessableYear: number, brackets: PayParams['pit']['brackets']): number {
  return pitProgressive(assessableYear, brackets.map((b) => ({ upTo: b.upTo === null ? null : b.upTo * 12, ratePct: b.ratePct })));
}

const OT_LABEL: Record<OtKind, string> = { weekday: 'Làm thêm giờ ngày thường', weekend: 'Làm thêm giờ ngày nghỉ hằng tuần', holiday: 'Làm thêm giờ ngày lễ, tết' };

export function computePay(i: PayInput, p: PayParams): PayResult {
  const findings: PayFinding[] = [];
  if (!(i.standardDays > 0)) findings.push({ field: 'standardDays', code: 'NS_LUONG_STANDARD_DAYS', title: 'Công chuẩn phải lớn hơn 0', level: 'block' });
  // [2026-12-12 04:10 PM khanhtd] PHASE-044 — B6: trần công hưởng lương = công chuẩn + ngày lễ (bản mô tả §3.2 bước 3) (đóng góp)
  const cap = i.standardDays + (i.holidayDays ?? 0);
  if (i.paidDays < 0 || i.paidDays > cap) {
    findings.push({ field: 'paidDays', code: 'NS_LUONG_PAID_DAYS', title: `Công hưởng lương (${i.paidDays}) phải từ 0 đến công chuẩn${i.holidayDays ? ' + ngày lễ' : ''} (${cap})`, level: 'block' });
  }
  const std = i.standardDays > 0 ? i.standardDays : 1;

  // 1. Thu nhập
  const hourRate = (i.baseSalary + i.insAllowance) / std / p.hoursPerDay;
  const earnings: PayLine[] = [
    { code: 'LUONG_CB', label: 'Lương cơ bản', amount: r((i.baseSalary * i.paidDays) / std), tax: 'taxable' },
  ];
  if (i.insAllowance) earnings.push({ code: 'PHU_CAP_BH', label: 'Phụ cấp tính đóng BHXH', amount: r((i.insAllowance * i.paidDays) / std), tax: 'taxable' });
  let otTotalHours = 0;
  for (const k of ['weekday', 'weekend', 'holiday'] as OtKind[]) {
    const h = i.otHours[k] ?? 0;
    if (!h) continue;
    otTotalHours += h;
    const amount = r((hourRate * h * p.otRatePct[k]) / 100);
    earnings.push({ code: `OT_${k.toUpperCase()}`, label: OT_LABEL[k], amount, tax: 'taxable' });
  }
  const nightBase = r((hourRate * i.nightHours * p.nightPct) / 100);
  const otNight = r((hourRate * i.otNightHours * p.otNightPct) / 100);
  const night = nightBase + otNight;
  if (night) earnings.push({ code: 'LAM_DEM', label: 'Phụ cấp làm đêm', amount: night, tax: 'taxable' });
  // Miễn thuế làm thêm chỉ cho giờ trong giới hạn BLLĐ (kế toán trưởng 2026-12-11): ngày (bảng công), tháng, năm. Vượt thì vẫn trả, phần vượt chịu thuế.
  if (otTotalHours > p.otMonthCap) {
    findings.push({ field: 'otHours', code: 'NS_LUONG_OT_CAP', title: `Làm thêm ${otTotalHours} giờ vượt giới hạn ${p.otMonthCap} giờ / tháng của BLLĐ — phần vượt không được miễn thuế`, level: 'warn' });
  }
  const yearUsed = i.otYearUsed ?? 0;
  if (otTotalHours && yearUsed + otTotalHours > p.otYearCap) {
    findings.push({ field: 'otHours', code: 'NS_LUONG_OT_YEAR_CAP', title: `Làm thêm cả năm ${yearUsed + otTotalHours} giờ vượt giới hạn ${p.otYearCap} giờ / năm — phần vượt không được miễn thuế`, level: 'warn' });
  }
  const elig: Record<OtKind, number> = { weekday: 0, weekend: 0, holiday: 0 };
  for (const k of ['weekday', 'weekend', 'holiday'] as OtKind[]) elig[k] = Math.max(0, Math.min(i.otHours[k] ?? 0, i.otEligibleHours?.[k] ?? Infinity));
  const eligTotal = elig.weekday + elig.weekend + elig.holiday;
  const room = Math.max(0, Math.min(p.otMonthCap, p.otYearCap - yearUsed));
  const factor = eligTotal > 0 ? Math.min(1, room / eligTotal) : 0;
  const otExemptHours = hours2(eligTotal * factor);
  if (otExemptHours < otTotalHours && eligTotal < otTotalHours) {
    findings.push({ field: 'otHours', code: 'NS_LUONG_OT_DAY_CAP', title: `${hours2(otTotalHours - eligTotal)} giờ làm thêm vượt giới hạn ngày của BLLĐ — không được miễn thuế`, level: 'warn' });
  }
  for (const it of i.items) if (it.amount) earnings.push({ code: it.code, label: it.label, amount: r(it.amount), tax: it.tax });
  const gross = earnings.reduce((s, l) => s + l.amount, 0);

  // 2. Bảo hiểm: lương đóng theo HĐLĐ (không theo công), có trần; tháng nghỉ không lương từ ngưỡng trở lên thì không đóng.
  const contributes = (i.insured ?? true) && (i.partialMonth ? i.paidDays >= p.noContribDays : i.unpaidDays < p.noContribDays);
  // [2026-12-18 03:17 PM khanhtd] PHASE-044 — G20: hợp đồng lương net đóng BH theo lương đóng BH nhập riêng (chốt 18/12) (đóng góp)
  const insBase = i.insSalary ?? i.baseSalary + i.insAllowance;
  const bhxhSal = contributes ? Math.min(insBase, p.capBhxhFactor * p.baseRef) : 0;
  const bhtnSal = contributes ? Math.min(insBase, p.capBhtnFactor * p.minWage) : 0;
  const employeeIns = { bhxh: pct(bhxhSal, p.ins.bhxhEmp), bhyt: pct(bhxhSal, p.ins.bhytEmp), bhtn: pct(bhtnSal, p.ins.bhtnEmp), total: 0 };
  employeeIns.total = employeeIns.bhxh + employeeIns.bhyt + employeeIns.bhtn;
  const employerIns = { bhxh: pct(bhxhSal, p.ins.bhxhCo), bhyt: pct(bhxhSal, p.ins.bhytCo), bhtn: pct(bhtnSal, p.ins.bhtnCo), kpcd: pct(bhxhSal, p.ins.kpcdCo), total: 0 };
  // [2026-12-17 11:14 AM khanhtd] PHASE-044 — G17: truy đóng BH kỳ gốc cộng vào BH kỳ này (không đổi lương đóng, đoàn phí của kỳ) (đóng góp)
  for (const b of i.backIns ?? []) {
    employeeIns.bhxh += b.employee.bhxh; employeeIns.bhyt += b.employee.bhyt; employeeIns.bhtn += b.employee.bhtn;
    employerIns.bhxh += b.employer.bhxh; employerIns.bhyt += b.employer.bhyt; employerIns.bhtn += b.employer.bhtn; employerIns.kpcd += b.employer.kpcd;
  }
  employeeIns.total = employeeIns.bhxh + employeeIns.bhyt + employeeIns.bhtn;
  employerIns.total = employerIns.bhxh + employerIns.bhyt + employerIns.bhtn + employerIns.kpcd;

  // 3. Đoàn phí (không giảm trừ khi tính thuế)
  const unionFee = i.unionMember && contributes ? Math.min(pct(bhxhSal, p.unionFee.pct), pct(p.baseRef, p.unionFee.capPctOfBaseRef)) : 0;

  // 4. TNCN
  const mealTotal = earnings.filter((l) => l.tax === 'meal').reduce((s, l) => s + l.amount, 0);
  const meal = p.pit.mealExemptMax === null ? 0 : Math.min(mealTotal, p.pit.mealExemptMax);
  let otExempt = nightBase;
  for (const k of ['weekday', 'weekend', 'holiday'] as OtKind[]) {
    if (elig[k]) otExempt += r((hourRate * elig[k] * factor * (p.pit.otExemptFull ? p.otRatePct[k] : p.otRatePct[k] - 100)) / 100);
  }
  otExempt += otTotalHours > 0 ? r(otNight * Math.min(1, otExemptHours / otTotalHours)) : otNight;
  const exemptOther = earnings.filter((l) => l.tax === 'exempt').reduce((s, l) => s + l.amount, 0);
  const taxableIncome = gross - meal - otExempt - exemptOther;
  const taxMethod: TaxMethod = i.taxMethod ?? 'progressive';
  let deductions = { self: 0, dependents: 0, insurance: 0 };
  let assessable = Math.max(0, taxableIncome);
  let pit: number;
  if (taxMethod === 'non_resident') {
    pit = pct(assessable, p.pit.nonResidentPct);                       // không giảm trừ gia cảnh, không trừ BH (§6.3)
  } else if (taxMethod === 'casual') {
    // Mỗi lần chi (một bảng / đợt) từ ngưỡng trở lên thì khấu trừ tỷ lệ vãng lai trên thu nhập; có cam kết của năm thì tạm không khấu trừ
    pit = i.casualCommitment || gross < p.pit.casualThreshold ? 0 : pct(assessable, p.pit.casualPct);
  } else {
    deductions = { self: p.pit.selfDeduction, dependents: p.pit.dependentDeduction * i.dependents, insurance: employeeIns.total };
    assessable = Math.max(0, taxableIncome - deductions.self - deductions.dependents - deductions.insurance);
    pit = pitProgressive(assessable, p.pit.brackets);
  }

  // 5. Thực lĩnh
  const recoveryCap = pct(gross - employeeIns.total - pit, p.recoveryMaxPct);
  if (i.recovery > 0 && i.recovery > recoveryCap) { // G17: thu nhập âm vì truy thu làm trần âm — không thu hồi thì không chặn
    findings.push({ field: 'recovery', code: 'NS_LUONG_RECOVERY_CAP', title: `Thu hồi bồi thường ${i.recovery} vượt ${p.recoveryMaxPct}% lương thực trả (${recoveryCap})`, level: 'block' });
  }
  // G17: truy thu vượt trần thu hồi của chính sách (mặc định 30%) trên thu nhập kỳ trước khi trừ truy thu → cảnh báo, vẫn lưu
  const clawback = -earnings.filter((l) => l.code === 'TRUY_THU').reduce((s, l) => s + l.amount, 0);
  if (clawback > 0 && clawback > pct(gross + clawback, p.recoveryMaxPct)) {
    findings.push({ field: 'adjustments', code: 'NS_LUONG_TRUY_THU_CAP', title: `Truy thu ${clawback} vượt ${p.recoveryMaxPct}% thu nhập kỳ (${pct(gross + clawback, p.recoveryMaxPct)}) — cân nhắc chia sang kỳ sau`, level: 'warn' });
  }
  const net = gross - employeeIns.total - unionFee - pit - i.recovery - i.otherDeductions;
  if (net < 0) findings.push({ code: 'NS_LUONG_NET_NEGATIVE', title: `Thực lĩnh âm (${net}) — kiểm tra khoản trừ, truy thu`, level: 'block' });
  else if (net < p.minWage && i.paidDays >= i.standardDays) {
    findings.push({ code: 'NS_LUONG_NET_BELOW_MIN', title: `Thực lĩnh ${net} thấp hơn lương tối thiểu vùng ${p.minWage}`, level: 'warn' });
  }
  const transfer = net - i.advance;
  if (net >= 0 && transfer < 0) findings.push({ field: 'advance', code: 'NS_LUONG_ADVANCE_OVER', title: `Tạm ứng ${i.advance} lớn hơn thực lĩnh ${net}`, level: 'block' });

  return {
    earnings, gross, hourRate: Math.round(hourRate * 100) / 100,
    insSalary: { bhxh: bhxhSal, bhtn: bhtnSal, contributes },
    employeeIns, employerIns, unionFee,
    exempt: { meal, ot: otExempt, otHours: otExemptHours }, taxableIncome, deductions, assessable, pit, taxMethod,
    recovery: i.recovery, otherDeductions: i.otherDeductions, net, advance: i.advance, transfer,
    employerCost: gross + employerIns.total,
    ...(i.backIns?.length ? { backIns: i.backIns } : {}),
    findings,
  };
}

// ── Lương net → gross (G20) ───────────────────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-18 03:17 PM khanhtd] PHASE-044 — G20 / NT-NS-014: quy đổi net → gross bằng chính bộ tính (lũy tiến, không cư trú, vãng lai) (đóng góp)

/** Mã dòng thu nhập "thuế TNCN, BH người lao động doanh nghiệp chịu thay" của người lương net. */
export const GROSS_UP_CODE = 'NET_GROSS_UP';
export const GROSS_UP_LABEL = 'Thuế TNCN, BH người lao động DN chịu thay (quy đổi net → gross)';

/** Phần thực nhận sau BH người lao động và thuế (trước đoàn phí, thu hồi, khoản trừ khác). */
const netOfInsTax = (r: PayResult) => r.gross - r.employeeIns.total - r.pit;

/**
 * Hợp đồng lương net (chốt 18/12/2026, NT-NS-014): mọi khoản thu nhập của kỳ (lương theo công, làm thêm, thưởng…) là số net;
 * doanh nghiệp chịu thay BH người lao động và thuế TNCN. Tìm khoản cộng thêm `gu` (chịu thuế) nhỏ nhất sao cho
 * gross − BH người lao động − thuế ≥ tổng net của kỳ. Thuế tính bằng chính `evalAt` (bảng bậc thư viện, giảm trừ, thuế tháng gộp đợt thưởng),
 * không dùng bảng quy đổi rút gọn. Vì thuế suất biên < 100%, gross − BH − thuế tăng theo `gu` nên tìm nhị phân trên đồng.
 * Ví dụ (thư viện 2026, cư trú, 0 NPT): net 20.000.000, lương đóng BH 10.000.000 (BH 1.050.000) ⇒ thuế 236.842, gross 21.286.842 (test/luong-net.test.ts).
 * Kết quả: thực nhận lệch net tối đa 1 đồng do làm tròn thuế (quy tắc 8).
 */
export function grossUpNet(evalAt: (gu: number) => PayResult): { result: PayResult; target: number; grossUp: number } {
  const base = evalAt(0);
  const target = base.gross;
  if (netOfInsTax(base) >= target) return { result: base, target, grossUp: 0 };
  let lo = 0;
  let hi = Math.max(1, base.employeeIns.total + base.pit);
  while (netOfInsTax(evalAt(hi)) < target) hi *= 2;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (netOfInsTax(evalAt(mid)) >= target) hi = mid; else lo = mid;
  }
  return { result: evalAt(hi), target, grossUp: hi };
}

// ── Ghép tham số kỳ lương ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-09 10:40 AM khanhtd] PHASE-044 — B2 (S044-4): mã tham số thư viện bộ tính cần + ghép PayParams từ giá trị thư viện và chính sách đơn vị (đóng góp)

/** Mã tham số thư viện vn.tham-so-phap-ly bộ tính đọc (service đọc từng mã tại ngày cuối kỳ; thiếu mã nào thì chặn, không lấy mặc định). */
export const PAY_PARAM_CODES = [
  'GIO_LAM_VIEC_NGAY', 'LAM_THEM_NGAY_THUONG', 'LAM_THEM_NGHI_TUAN', 'LAM_THEM_LE_TET', 'LAM_DEM_THEM', 'LAM_THEM_DEM_THEM', 'GIOI_HAN_LAM_THEM_THANG',
  'BHXH_NLD', 'BHYT_NLD', 'BHTN_NLD', 'BHXH_DN_HUU_TRI_TU_TUAT', 'BHXH_DN_OM_DAU_THAI_SAN', 'BHXH_DN_TNLD_BNN', 'BHYT_DN', 'BHTN_DN', 'TY_LE_KPCD',
  'LUONG_CO_SO', 'HE_SO_TRAN_BHXH', 'HE_SO_TRAN_BHTN',
  'LUONG_TOI_THIEU_VUNG_I', 'LUONG_TOI_THIEU_VUNG_II', 'LUONG_TOI_THIEU_VUNG_III', 'LUONG_TOI_THIEU_VUNG_IV',
  'TNCN_BAC_1_DEN', 'TNCN_BAC_2_DEN', 'TNCN_BAC_3_DEN', 'TNCN_BAC_4_DEN',
  'TNCN_THUE_SUAT_1', 'TNCN_THUE_SUAT_2', 'TNCN_THUE_SUAT_3', 'TNCN_THUE_SUAT_4', 'TNCN_THUE_SUAT_5',
  'TNCN_GIAM_TRU_BAN_THAN', 'TNCN_GIAM_TRU_NPT', 'TNCN_MIEN_LAM_THEM_BAN_DEM',
  'TNCN_THUE_SUAT_KHONG_CU_TRU', 'TNCN_TY_LE_VANG_LAI', 'TNCN_NGUONG_KHAU_TRU_VANG_LAI',
] as const;
export type PayParamCode = (typeof PAY_PARAM_CODES)[number];

/** Chính sách đơn vị chưa có ở thư viện (00 §8.3) — người lập bảng lương nhập, lưu vào payroll_runs.policy. */
export type PayPolicy = {
  unionFeePct: number;            // đoàn phí: % lương đóng BHXH
  unionFeeCapPctOfBaseRef: number; // trần đoàn phí: % lương cơ sở
  noContribDays: number;          // nghỉ không lương từ số ngày này trở lên thì không đóng BH tháng đó
  mealExemptMax: number | null;   // mức miễn thuế tiền ăn giữa ca; null = không miễn
  recoveryMaxPct: number;         // trần thu hồi bồi thường mỗi tháng (% lương thực trả)
  otYearCap?: number;             // giới hạn làm thêm năm: 200 giờ, hoặc 300 giờ với ngành được phép (Điều 107 BLLĐ); trống = 200
};

const REGION_CODE: PayParamCode[] = ['LUONG_TOI_THIEU_VUNG_I', 'LUONG_TOI_THIEU_VUNG_II', 'LUONG_TOI_THIEU_VUNG_III', 'LUONG_TOI_THIEU_VUNG_IV'];

/** Tham số bộ tính cho một nhân viên (vùng lương 1–4) từ giá trị thư viện và chính sách đơn vị. */
// [2026-12-16 08:49 AM khanhtd] PHASE-044 — Q044-6 kế toán trưởng chốt 2026-12-16: chỉ miễn thuế phần tiền làm thêm trả cao hơn giờ thường — mặc định không miễn toàn bộ dù thư viện = 1 (đóng góp)
export function buildPayParams(v: Record<PayParamCode, number>, wageRegion: number, policy: PayPolicy, otExempt: 'premium' | 'library' = 'premium'): PayParams {
  return {
    hoursPerDay: v.GIO_LAM_VIEC_NGAY,
    otRatePct: { weekday: v.LAM_THEM_NGAY_THUONG, weekend: v.LAM_THEM_NGHI_TUAN, holiday: v.LAM_THEM_LE_TET },
    nightPct: v.LAM_DEM_THEM, otNightPct: v.LAM_THEM_DEM_THEM, otMonthCap: v.GIOI_HAN_LAM_THEM_THANG, otYearCap: policy.otYearCap ?? 200,
    ins: {
      bhxhEmp: v.BHXH_NLD, bhytEmp: v.BHYT_NLD, bhtnEmp: v.BHTN_NLD,
      bhxhCo: v.BHXH_DN_HUU_TRI_TU_TUAT + v.BHXH_DN_OM_DAU_THAI_SAN + v.BHXH_DN_TNLD_BNN, bhytCo: v.BHYT_DN, bhtnCo: v.BHTN_DN, kpcdCo: v.TY_LE_KPCD,
    },
    baseRef: v.LUONG_CO_SO, capBhxhFactor: v.HE_SO_TRAN_BHXH, capBhtnFactor: v.HE_SO_TRAN_BHTN,
    minWage: v[REGION_CODE[wageRegion - 1] ?? 'LUONG_TOI_THIEU_VUNG_I'],
    noContribDays: policy.noContribDays,
    unionFee: { pct: policy.unionFeePct, capPctOfBaseRef: policy.unionFeeCapPctOfBaseRef },
    pit: {
      brackets: [
        { upTo: v.TNCN_BAC_1_DEN, ratePct: v.TNCN_THUE_SUAT_1 }, { upTo: v.TNCN_BAC_2_DEN, ratePct: v.TNCN_THUE_SUAT_2 },
        { upTo: v.TNCN_BAC_3_DEN, ratePct: v.TNCN_THUE_SUAT_3 }, { upTo: v.TNCN_BAC_4_DEN, ratePct: v.TNCN_THUE_SUAT_4 },
        { upTo: null, ratePct: v.TNCN_THUE_SUAT_5 },
      ],
      selfDeduction: v.TNCN_GIAM_TRU_BAN_THAN, dependentDeduction: v.TNCN_GIAM_TRU_NPT,
      otExemptFull: otExempt === 'library' && v.TNCN_MIEN_LAM_THEM_BAN_DEM === 1, mealExemptMax: policy.mealExemptMax,
      nonResidentPct: v.TNCN_THUE_SUAT_KHONG_CU_TRU, casualPct: v.TNCN_TY_LE_VANG_LAI, casualThreshold: v.TNCN_NGUONG_KHAU_TRU_VANG_LAI,
    },
    recoveryMaxPct: policy.recoveryMaxPct,
  };
}

/** Ngày cuối của kỳ YYYY-MM (tham số thư viện đọc tại ngày này). */
export function periodEnd(period: string): string {
  const [y, m] = period.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
export const periodStart = (period: string) => `${period}-01`;

/** Kiểm đầu vào của bảng lương (không cần CSDL). */
export function checkRunInput(r: { period: string; standardDays: number; policy: PayPolicy }): PayFinding[] {
  const f: PayFinding[] = [];
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.period)) f.push({ field: 'period', code: 'NS_BL_PERIOD', title: 'Kỳ lương không đúng dạng YYYY-MM', level: 'block' });
  if (!(r.standardDays > 0 && r.standardDays <= 31)) f.push({ field: 'standardDays', code: 'NS_LUONG_STANDARD_DAYS', title: 'Công chuẩn phải lớn hơn 0 và không quá 31', level: 'block' });
  const pctOk = (n: number) => n >= 0 && n <= 100;
  if (!pctOk(r.policy.unionFeePct)) f.push({ field: 'policy.unionFeePct', code: 'NS_BL_POLICY', title: 'Tỷ lệ đoàn phí phải từ 0 đến 100%', level: 'block' });
  if (!pctOk(r.policy.unionFeeCapPctOfBaseRef)) f.push({ field: 'policy.unionFeeCapPctOfBaseRef', code: 'NS_BL_POLICY', title: 'Trần đoàn phí phải từ 0 đến 100% lương cơ sở', level: 'block' });
  if (!(r.policy.noContribDays >= 1 && r.policy.noContribDays <= 31)) f.push({ field: 'policy.noContribDays', code: 'NS_BL_POLICY', title: 'Số ngày nghỉ không lương thì không đóng bảo hiểm phải từ 1 đến 31', level: 'block' });
  if (r.policy.mealExemptMax !== null && !(r.policy.mealExemptMax >= 0)) f.push({ field: 'policy.mealExemptMax', code: 'NS_BL_POLICY', title: 'Mức miễn thuế tiền ăn ca phải là số không âm (để trống nếu không miễn)', level: 'block' });
  if (r.policy.otYearCap !== undefined && r.policy.otYearCap !== 200 && r.policy.otYearCap !== 300) f.push({ field: 'policy.otYearCap', code: 'NS_BL_POLICY', title: 'Giới hạn làm thêm năm chỉ là 200 hoặc 300 giờ (Điều 107 BLLĐ)', level: 'block' });
  if (!pctOk(r.policy.recoveryMaxPct)) f.push({ field: 'policy.recoveryMaxPct', code: 'NS_BL_POLICY', title: 'Trần thu hồi bồi thường phải từ 0 đến 100%', level: 'block' });
  return f;
}
