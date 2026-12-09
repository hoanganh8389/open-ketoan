/**
 * Bộ tính lương một nhân viên trong một kỳ (PHASE-044 B2, 00 §8.2) — hàm thuần, không chạm CSDL, không viết số pháp lý cứng.
 * Mọi tỷ lệ, trần, mức giảm trừ, bậc thuế truyền vào qua `PayParams` (service đọc thư viện `vn.tham-so-phap-ly` theo ngày).
 * Tiền là số đồng nguyên: mỗi khoản làm tròn tới đồng ngay khi tính (Math.round), tổng cộng từ các khoản đã làm tròn.
 * Phạm vi B2: cá nhân cư trú, HĐLĐ từ 3 tháng, lương tháng. Part-time theo giờ, vãng lai 10%, không cư trú 20%, lương net → gross: B9.
 */
// [2026-12-09 10:40 AM khanhtd] PHASE-044 — B2 (S044-4): bộ tính lương thuần — thu nhập, bảo hiểm, đoàn phí, TNCN, thực lĩnh (đóng góp)

export type OtKind = 'weekday' | 'weekend' | 'holiday';
export type TaxTreatment = 'taxable' | 'meal' | 'exempt';

/** Tham số pháp lý / chính sách của kỳ. Tỷ lệ tính bằng phần trăm (8 = 8%). */
export type PayParams = {
  hoursPerDay: number;                       // GIO_LAM_VIEC_NGAY
  otRatePct: Record<OtKind, number>;         // LAM_THEM_NGAY_THUONG / _NGHI_TUAN / _LE_TET
  nightPct: number;                          // LAM_DEM_THEM — phụ cấp làm đêm trên đơn giá giờ
  otNightPct: number;                        // LAM_THEM_DEM_THEM — làm thêm ban đêm cộng thêm trên đơn giá ngày
  otMonthCap: number;                        // GIOI_HAN_LAM_THEM_THANG
  ins: {
    bhxhEmp: number; bhytEmp: number; bhtnEmp: number;           // BHXH_NLD, BHYT_NLD, BHTN_NLD
    bhxhCo: number; bhytCo: number; bhtnCo: number; kpcdCo: number; // Σ BHXH_DN_*, BHYT_DN, BHTN_DN, TY_LE_KPCD
  };
  baseRef: number;                           // LUONG_CO_SO
  capBhxhFactor: number;                     // HE_SO_TRAN_BHXH (× lương cơ sở, áp cho BHXH, BHYT)
  capBhtnFactor: number;                     // HE_SO_TRAN_BHTN (× lương tối thiểu vùng)
  minWage: number;                           // LUONG_TOI_THIEU_VUNG_<vùng của nhân viên>
  noContribDays: number;                     // số ngày không làm, không hưởng lương thì không đóng BH tháng đó
  unionFee: { pct: number; capPctOfBaseRef: number }; // quy chế công đoàn (đơn vị khai)
  pit: {
    brackets: { upTo: number | null; ratePct: number }[];       // TNCN_BAC_n_DEN / TNCN_THUE_SUAT_n, theo tháng
    selfDeduction: number;                   // TNCN_GIAM_TRU_BAN_THAN
    dependentDeduction: number;              // TNCN_GIAM_TRU_NPT
    otExemptFull: boolean;                   // TNCN_MIEN_LAM_THEM_BAN_DEM = 1: miễn toàn bộ; 0: chỉ phần trả cao hơn giờ thường (Q044-6)
    mealExemptMax: number | null;            // mức miễn tiền ăn giữa ca (kế toán thuế xác nhận); null = không miễn
  };
  recoveryMaxPct: number;                    // trần thu hồi bồi thường mỗi tháng (Điều 102 BLLĐ)
};

export type FixedItem = { code: string; label: string; amount: number; tax: TaxTreatment };

export type PayInput = {
  baseSalary: number;                        // mức lương theo HĐLĐ (tháng)
  insAllowance: number;                      // phụ cấp tính đóng BHXH (chức vụ, trách nhiệm…) theo HĐLĐ / quyết định
  standardDays: number;                      // công chuẩn
  paidDays: number;                          // công hưởng lương (làm việc + phép + lễ + việc riêng có lương)
  unpaidDays: number;                        // ngày làm việc không làm và không hưởng lương trong tháng
  otHours: Partial<Record<OtKind, number>>;
  nightHours: number;                        // giờ làm ban đêm (kể cả giờ làm thêm ban đêm)
  otNightHours: number;                      // phần giờ làm thêm rơi vào ban đêm
  items: FixedItem[];                        // năng suất, hoa hồng, ăn ca, khoán, thưởng, truy lĩnh, phép thanh toán…
  unionMember: boolean;
  dependents: number;                        // số người phụ thuộc còn hiệu lực trong tháng
  advance: number;                           // đã tạm ứng trong kỳ
  recovery: number;                          // thu hồi bồi thường theo quyết định đã ký
  otherDeductions: number;                   // khoản trừ khác có văn bản đồng ý
};

export type PayFinding = { field?: string; code: string; title: string; level: 'block' | 'warn' };

export type PayLine = { code: string; label: string; amount: number; tax: TaxTreatment };

export type PayResult = {
  earnings: PayLine[];
  gross: number;
  hourRate: number;
  insSalary: { bhxh: number; bhtn: number; contributes: boolean };
  employeeIns: { bhxh: number; bhyt: number; bhtn: number; total: number };
  employerIns: { bhxh: number; bhyt: number; bhtn: number; kpcd: number; total: number };
  unionFee: number;
  exempt: { meal: number; ot: number };
  taxableIncome: number;
  deductions: { self: number; dependents: number; insurance: number };
  assessable: number;
  pit: number;
  recovery: number;
  otherDeductions: number;
  net: number;
  advance: number;
  transfer: number;
  employerCost: number;
  findings: PayFinding[];
};

const r = Math.round;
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
  if (i.paidDays < 0 || i.paidDays > i.standardDays) {
    findings.push({ field: 'paidDays', code: 'NS_LUONG_PAID_DAYS', title: `Công hưởng lương (${i.paidDays}) phải từ 0 đến công chuẩn (${i.standardDays})`, level: 'block' });
  }
  const std = i.standardDays > 0 ? i.standardDays : 1;

  // 1. Thu nhập
  const hourRate = (i.baseSalary + i.insAllowance) / std / p.hoursPerDay;
  const earnings: PayLine[] = [
    { code: 'LUONG_CB', label: 'Lương cơ bản', amount: r((i.baseSalary * i.paidDays) / std), tax: 'taxable' },
  ];
  if (i.insAllowance) earnings.push({ code: 'PHU_CAP_BH', label: 'Phụ cấp tính đóng BHXH', amount: r((i.insAllowance * i.paidDays) / std), tax: 'taxable' });
  let otPay = 0;
  let otPremium = 0;
  let otTotalHours = 0;
  for (const k of ['weekday', 'weekend', 'holiday'] as OtKind[]) {
    const h = i.otHours[k] ?? 0;
    if (!h) continue;
    otTotalHours += h;
    const amount = r((hourRate * h * p.otRatePct[k]) / 100);
    otPay += amount;
    otPremium += r((hourRate * h * (p.otRatePct[k] - 100)) / 100);
    earnings.push({ code: `OT_${k.toUpperCase()}`, label: OT_LABEL[k], amount, tax: 'taxable' });
  }
  const night = r((hourRate * i.nightHours * p.nightPct) / 100) + r((hourRate * i.otNightHours * p.otNightPct) / 100);
  if (night) earnings.push({ code: 'LAM_DEM', label: 'Phụ cấp làm đêm', amount: night, tax: 'taxable' });
  if (otTotalHours > p.otMonthCap) {
    findings.push({ field: 'otHours', code: 'NS_LUONG_OT_CAP', title: `Làm thêm ${otTotalHours} giờ vượt trần ${p.otMonthCap} giờ / tháng`, level: 'block' });
  }
  for (const it of i.items) if (it.amount) earnings.push({ code: it.code, label: it.label, amount: r(it.amount), tax: it.tax });
  const gross = earnings.reduce((s, l) => s + l.amount, 0);

  // 2. Bảo hiểm: lương đóng theo HĐLĐ (không theo công), có trần; tháng nghỉ không lương từ ngưỡng trở lên thì không đóng.
  const contributes = i.unpaidDays < p.noContribDays;
  const insBase = i.baseSalary + i.insAllowance;
  const bhxhSal = contributes ? Math.min(insBase, p.capBhxhFactor * p.baseRef) : 0;
  const bhtnSal = contributes ? Math.min(insBase, p.capBhtnFactor * p.minWage) : 0;
  const employeeIns = { bhxh: pct(bhxhSal, p.ins.bhxhEmp), bhyt: pct(bhxhSal, p.ins.bhytEmp), bhtn: pct(bhtnSal, p.ins.bhtnEmp), total: 0 };
  employeeIns.total = employeeIns.bhxh + employeeIns.bhyt + employeeIns.bhtn;
  const employerIns = { bhxh: pct(bhxhSal, p.ins.bhxhCo), bhyt: pct(bhxhSal, p.ins.bhytCo), bhtn: pct(bhtnSal, p.ins.bhtnCo), kpcd: pct(bhxhSal, p.ins.kpcdCo), total: 0 };
  employerIns.total = employerIns.bhxh + employerIns.bhyt + employerIns.bhtn + employerIns.kpcd;

  // 3. Đoàn phí (không giảm trừ khi tính thuế)
  const unionFee = i.unionMember && contributes ? Math.min(pct(bhxhSal, p.unionFee.pct), pct(p.baseRef, p.unionFee.capPctOfBaseRef)) : 0;

  // 4. TNCN
  const mealTotal = earnings.filter((l) => l.tax === 'meal').reduce((s, l) => s + l.amount, 0);
  const meal = p.pit.mealExemptMax === null ? 0 : Math.min(mealTotal, p.pit.mealExemptMax);
  const otExempt = p.pit.otExemptFull ? otPay + night : otPremium + night;
  const exemptOther = earnings.filter((l) => l.tax === 'exempt').reduce((s, l) => s + l.amount, 0);
  const taxableIncome = gross - meal - otExempt - exemptOther;
  const deductions = { self: p.pit.selfDeduction, dependents: p.pit.dependentDeduction * i.dependents, insurance: employeeIns.total };
  const assessable = Math.max(0, taxableIncome - deductions.self - deductions.dependents - deductions.insurance);
  const pit = pitProgressive(assessable, p.pit.brackets);

  // 5. Thực lĩnh
  const recoveryCap = pct(gross - employeeIns.total - pit, p.recoveryMaxPct);
  if (i.recovery > recoveryCap) {
    findings.push({ field: 'recovery', code: 'NS_LUONG_RECOVERY_CAP', title: `Thu hồi bồi thường ${i.recovery} vượt ${p.recoveryMaxPct}% lương thực trả (${recoveryCap})`, level: 'block' });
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
    exempt: { meal, ot: otExempt }, taxableIncome, deductions, assessable, pit,
    recovery: i.recovery, otherDeductions: i.otherDeductions, net, advance: i.advance, transfer,
    employerCost: gross + employerIns.total,
    findings,
  };
}
