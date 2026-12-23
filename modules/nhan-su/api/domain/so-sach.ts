/**
 * Dựng chứng từ gửi sổ từ bảng lương (PHASE-044 B4–B5, B8) — hàm thuần, không chạm CSDL, không viết số tài khoản.
 * Kernel chọn tài khoản theo khoá payroll_* (bảng lương) và theo lý do (phiếu chi, phiếu kế toán); module chỉ gửi số tiền và mã.
 *
 * Bảng lương (docType payroll, bizcity_ledger_intake@1 §4.1):
 *   - một dòng = một nhân viên; gross / BH người lao động / BH + KPCĐ doanh nghiệp / thuế lấy từ kết quả bộ tính;
 *   - đoàn phí, thu hồi bồi thường, khoản trừ khác → otherDeductions theo lý do loại journal (cài đặt của đơn vị);
 *   - tạm ứng lương đã chi Nợ 334 trong kỳ (00 §8.1, B5) nên KHÔNG gửi `advance` (= 0): 334 của người đó sau bút toán = thực lĩnh,
 *     phiếu chi tạm ứng đã trừ trước, phiếu chi lương chỉ chi phần chuyển khoản (thực lĩnh − tạm ứng) → 334 về 0.
 *   - net = thực lĩnh của bộ tính = gross − BH người lao động − thuế − Σ khoản trừ (Kernel kiểm lại tới xu, IN-SUM-007).
 */
// [2026-12-11 09:10 AM khanhtd] PHASE-044 — B4 (S044-6): dựng chứng từ payroll từ bảng lương đã duyệt (đóng góp)

export type CostGroup = 'production' | 'production_overhead' | 'selling' | 'admin';

/** Phần kết quả bộ tính dùng để gửi sổ (khớp PayResult của luong.ts). */
export type LineResult = {
  gross: number;
  employeeIns: { bhxh: number; bhyt: number; bhtn: number };
  employerIns: { bhxh: number; bhyt: number; bhtn: number; kpcd: number };
  unionFee: number; pit: number; recovery: number; otherDeductions: number; net: number;
};

export type PayrollSource = {
  runId: string; period: string; branchCode: string; docDate: string; version: number;
  /** Đợt thưởng (B8): số và diễn giải riêng; trống = bảng lương tháng. */
  docNo?: string; description?: string;
  lines: { employeeCode: string; costGroup: CostGroup; orgUnitCode: string | null; partnerCode?: string | null; result: LineResult }[];
};

/** Cài đặt ghi sổ của đơn vị (khoá bizcity.nhan_su.* — settings.registry.json). */
export type PostingSettings = {
  remitInsurance: string | null; remitUnion: string | null; remitTax: string | null;
  /** Nơi nhận đoàn phí; trống = cùng nơi nhận KPCĐ (kế toán chốt 21/12/2026). */
  remitUnionFee?: string | null;
  reasonUnionFee: string | null; reasonRecovery: string | null; reasonOtherDeduction: string | null;
};

export type Finding = { field?: string; code: string; title: string; level: 'block' | 'warn' };

export const payrollDocKey = (runId: string) => `nhan-su:payroll:${runId}`;
export const payrollDocNo = (period: string, branchCode: string) => `BL-${period}-${branchCode}`.slice(0, 64);

const c = (n: number) => Math.round(n * 100);
const money = (cents: number) => cents / 100;

/** Kiểm trước khi gửi: khoản trừ có số mà chưa khai lý do → chặn (không đoán lý do / tài khoản). */
export function checkPostingSettings(src: PayrollSource, s: PostingSettings): Finding[] {
  const f: Finding[] = [];
  const has = (k: keyof LineResult) => src.lines.some((l) => Number(l.result[k] ?? 0) > 0);
  if (has('unionFee') && !s.reasonUnionFee) {
    f.push({ field: 'settings.reasonUnionFee', code: 'NS_SO_REASON_MISSING', title: 'Bảng có đoàn phí mà chưa khai lý do trừ đoàn phí (cài đặt bizcity.nhan_su.reason_union_fee, lý do loại journal Nợ 334 / Có 3382 hoặc 3388)', level: 'block' });
  }
  if (has('recovery') && !s.reasonRecovery) {
    f.push({ field: 'settings.reasonRecovery', code: 'NS_SO_REASON_MISSING', title: 'Bảng có thu hồi bồi thường mà chưa khai lý do (cài đặt bizcity.nhan_su.reason_recovery, lý do loại journal Nợ 334 / Có 1388)', level: 'block' });
  }
  if (has('otherDeductions') && !s.reasonOtherDeduction) {
    f.push({ field: 'settings.reasonOtherDeduction', code: 'NS_SO_REASON_MISSING', title: 'Bảng có khoản trừ khác mà chưa khai lý do (cài đặt bizcity.nhan_su.reason_other_deduction, lý do loại journal Nợ 334 / Có …)', level: 'block' });
  }
  return f;
}

/** Chứng từ payroll gửi Kernel. Tổng cộng bằng xu từ chính các dòng (Kernel kiểm lại). */
export function buildPayrollDoc(src: PayrollSource, s: PostingSettings) {
  const lines = src.lines.map((l, k) => {
    const r = l.result;
    // Đối tượng dòng Có: đoàn phí → công đoàn (remit_union); thu hồi / khoản trừ khác → nhân viên ở danh mục đối tượng (hồ sơ partner_code).
    const who = (code: string | null | undefined) => (code ? { partnerCode: code } : {});
    const other: { reasonCode: string; amount: number; partnerCode?: string }[] = [];
    if (r.unionFee > 0) other.push({ reasonCode: s.reasonUnionFee!, amount: r.unionFee, ...who(s.remitUnionFee ?? s.remitUnion) });
    if (r.recovery > 0) other.push({ reasonCode: s.reasonRecovery!, amount: r.recovery, ...who(l.partnerCode) });
    if (r.otherDeductions > 0) other.push({ reasonCode: s.reasonOtherDeduction!, amount: r.otherDeductions, ...who(l.partnerCode) });
    return {
      lineKey: `L${k + 1}-${l.employeeCode}`.slice(0, 64), employeeCode: l.employeeCode, costGroup: l.costGroup,
      ...(l.orgUnitCode ? { orgUnitCode: l.orgUnitCode } : {}),
      gross: r.gross,
      employeeContrib: { bhxh: r.employeeIns.bhxh, bhyt: r.employeeIns.bhyt, bhtn: r.employeeIns.bhtn },
      employerContrib: { bhxh: r.employerIns.bhxh, bhyt: r.employerIns.bhyt, bhtn: r.employerIns.bhtn, kpcd: r.employerIns.kpcd },
      pit: r.pit, advance: 0, otherDeductions: other, net: r.net,
    };
  });
  const sum = (f: (l: (typeof lines)[number]) => number) => money(lines.reduce((a, l) => a + c(f(l)), 0));
  const gross = sum((l) => l.gross);
  const employer = sum((l) => l.employerContrib.bhxh + l.employerContrib.bhyt + l.employerContrib.bhtn + l.employerContrib.kpcd);
  const remitTo = {
    ...(s.remitInsurance ? { insurance: s.remitInsurance } : {}), ...(s.remitUnion ? { union: s.remitUnion } : {}), ...(s.remitTax ? { tax: s.remitTax } : {}),
  };
  return {
    docType: 'payroll' as const, docKey: payrollDocKey(src.runId), version: src.version, branchCode: src.branchCode,
    docNo: src.docNo ?? payrollDocNo(src.period, src.branchCode), docDate: src.docDate, period: src.period, sourceSystem: 'nhan-su',
    description: src.description ?? `Bảng lương kỳ ${src.period} — chi nhánh ${src.branchCode}`,
    ...(Object.keys(remitTo).length ? { remitTo } : {}),
    lines,
    totals: { gross, employerContrib: employer, net: sum((l) => l.net), total: money(c(gross) + c(employer)) },
  };
}

/** Kiểm lại phép cộng như cửa nạp (§4.3) — module tự chặn trước khi gửi, báo đúng dòng. */
export function checkPayrollDoc(doc: ReturnType<typeof buildPayrollDoc>): Finding[] {
  const f: Finding[] = [];
  doc.lines.forEach((l, k) => {
    const ded = c(l.employeeContrib.bhxh) + c(l.employeeContrib.bhyt) + c(l.employeeContrib.bhtn) + c(l.pit) + c(l.advance)
      + l.otherDeductions.reduce((a, d) => a + c(d.amount), 0);
    if (c(l.gross) - ded !== c(l.net)) {
      f.push({ field: `lines[${k}].net`, code: 'NS_SO_NET_MISMATCH', title: `${l.employeeCode}: thực lĩnh ${l.net} ≠ thu nhập − khấu trừ ${money(c(l.gross) - ded)}`, level: 'block' });
    }
  });
  if (!doc.lines.length) f.push({ code: 'NS_SO_EMPTY', title: 'Bảng lương không có dòng nào', level: 'block' });
  return f;
}

// ── Phiếu chi lương, tạm ứng, nộp cơ quan (B5) ───────────────────────────────────────────────────────────────────────────────────
// [2026-12-11 10:30 AM khanhtd] PHASE-044 — B5 (S044-7): dựng phiếu supplier_payment; số phải chi / phải nộp của bảng lương (đóng góp)

// [2026-12-18 09:55 AM khanhtd] PHASE-044 — G24 / NT-NS-010: tách đoàn phí khỏi KPCĐ thành loại nộp riêng (đóng góp)
export type RemitKind = 'bhxh' | 'bhyt' | 'bhtn' | 'kpcd' | 'union_fee' | 'pit';
export const REMIT_LABEL: Record<RemitKind | 'advance' | 'salary', string> = {
  advance: 'Tạm ứng lương', salary: 'Chi lương', bhxh: 'Nộp BHXH', bhyt: 'Nộp BHYT', bhtn: 'Nộp BHTN', kpcd: 'Nộp KPCĐ', union_fee: 'Nộp đoàn phí', pit: 'Nộp thuế TNCN',
};

/**
 * Số phải nộp cơ quan của một bảng lương: BH = phần người lao động + phần doanh nghiệp; KPCĐ = phần doanh nghiệp; đoàn phí = đoàn phí đã trừ
 * lương (G24: phiếu nộp riêng; cả hai vẫn ghi Có cùng tài khoản, cùng đối tượng remit_union khi ghi sổ bảng lương); thuế = thuế khấu trừ.
 */
// [2026-12-11 03:40 PM khanhtd] PHASE-044 — B5: số phải nộp KPCĐ gồm đoàn phí đã trừ lương (Q044-10 chờ kế toán trưởng: tách phiếu nộp đoàn phí riêng?) (đóng góp)
export function remitDue(results: LineResult[]): Record<RemitKind, number> {
  const s = (f: (r: LineResult) => number) => money(results.reduce((a, r) => a + c(f(r)), 0));
  return {
    bhxh: s((r) => r.employeeIns.bhxh + r.employerIns.bhxh), bhyt: s((r) => r.employeeIns.bhyt + r.employerIns.bhyt),
    bhtn: s((r) => r.employeeIns.bhtn + r.employerIns.bhtn), kpcd: s((r) => r.employerIns.kpcd), union_fee: s((r) => r.unionFee), pit: s((r) => r.pit),
  };
}

/**
 * Số đã nộp theo từng loại (G24 / NT-NS-010 quy tắc 4). Phiếu "Nộp KPCĐ" lập trước khi tách gộp cả đoàn phí: tiền của loại kpcd trừ vào KPCĐ
 * trước, phần vượt số KPCĐ của bảng tính là đoàn phí đã nộp. Không đổi phiếu cũ.
 */
// [2026-12-18 09:55 AM khanhtd] PHASE-044 — G24 / NT-NS-010: phiếu KPCĐ gộp cũ trừ KPCĐ trước, phần dư sang đoàn phí (đóng góp)
export function paidByRemit(totals: Record<RemitKind, number>, paid: { kind: string; total: number }[]): Record<RemitKind, number> {
  const out = { bhxh: 0, bhyt: 0, bhtn: 0, kpcd: 0, union_fee: 0, pit: 0 } as Record<RemitKind, number>;
  for (const p of paid) if (p.kind in out) out[p.kind as RemitKind] += c(p.total);
  const over = out.kpcd - c(totals.kpcd);
  if (over > 0) { out.kpcd -= over; out.union_fee += over; }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v / 100])) as Record<RemitKind, number>;
}

/**
 * Còn phải chi lương cho một người = thực lĩnh + trợ cấp BHXH trả thay (G12) − tạm ứng nhập tay (đã chi ngoài module, Nợ 334) − tạm ứng đã chi
 * trong module − đã chi lương. Đúng bằng số dư 334 của người đó sau khi ghi sổ bảng lương và các phiếu (đối chiếu 00 §8.2 mục 6).
 */
// [2026-12-17 03:04 PM khanhtd] PHASE-044 — G12 / NT-NS-006: cộng trợ cấp BHXH trả thay vào số còn phải chi (đóng góp)
export const salaryDue = (net: number, manualAdvance: number, recordedAdvance: number, paid: number, benefit = 0) =>
  money(c(net) + c(benefit) - c(manualAdvance) - c(recordedAdvance) - c(paid));

export type PaymentDocIn = {
  docKey: string; docNo: string; branchCode: string; payDate: string; reasonCode: string; amount: number; description: string;
  employee?: { code: string; name: string }; partnerCode?: string | null;
  /** Phiên bản chứng từ (mặc định 1; gửi lại sau khi huỷ thì tăng — hoàn nhập 335 của đợt thưởng ghi sổ lại, B8). */
  version?: number;
};

/**
 * Phiếu chi / nộp gửi sổ: manual_journal một dòng theo lý do loại journal — kế toán khai cặp Nợ / Có ở lý do (vd Nợ 334 / Có 1111,
 * Nợ 3383 / Có 1121), module không viết số tài khoản. Chi lương / tạm ứng mang `employee` ở đầu phiếu → Kernel ghi chiều nhân viên lên
 * mọi dòng (334 theo dõi từng người); nộp cơ quan mang mã cơ quan ở dòng (tài khoản 338x / 3335 bắt buộc đối tượng).
 * Không dùng supplier_payment: luật trả NCC luôn ghi Nợ tài khoản phải trả NCC của quy tắc, không theo lý do (cash.rule.ts).
 */
// [2026-12-11 03:20 PM khanhtd] PHASE-044 — B5: phiếu chi lương / nộp cơ quan đi manual_journal theo lý do journal thay supplier_payment (đóng góp)
export function buildPaymentDoc(p: PaymentDocIn) {
  return {
    docType: 'manual_journal' as const, docKey: p.docKey, version: p.version ?? 1, branchCode: p.branchCode, docNo: p.docNo, docDate: p.payDate,
    description: p.description, sourceSystem: 'nhan-su',
    ...(p.employee ? { employee: p.employee } : {}),
    lines: [{ lineKey: '1', reasonCode: p.reasonCode, amount: p.amount, description: p.description, ...(p.partnerCode ? { partnerCode: p.partnerCode } : {}) }],
    totals: { total: p.amount },
  };
}
