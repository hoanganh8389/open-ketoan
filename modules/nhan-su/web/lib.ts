/** Kiểu, hằng, hàm nhỏ dùng chung các màn nhân sự (B1). */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): dùng chung màn nhân sự (đóng góp)
// [2026-12-09 11:50 AM khanhtd] PHASE-044 — B2 (S044-4): kiểu bảng lương, quyền bảng lương, trường đoàn viên / cư trú / phụ cấp tính BHXH (đóng góp)
// [2026-12-11 04:30 PM khanhtd] PHASE-044 — B4–B5: quyền duyệt / chi lương, trạng thái bảng, phiếu chi, cài đặt (đóng góp)
// [2026-12-12 01:30 PM khanhtd] PHASE-044 — B6: quyền chấm công, kiểu bảng công, ngày công, ca, đơn từ (đóng góp)
export const M = '/api/v1/m/nhan-su';
export const P = {
  nvXem: 'nhan-su:nhan-vien-xem', nvLap: 'nhan-su:nhan-vien-lap', nvSua: 'nhan-su:nhan-vien-sua',
  hdXem: 'nhan-su:hop-dong-xem', hdLap: 'nhan-su:hop-dong-lap', hdDuyet: 'nhan-su:hop-dong-duyet', hdHuy: 'nhan-su:hop-dong-huy',
  blXem: 'nhan-su:bang-luong-xem', blLap: 'nhan-su:bang-luong-lap', blHuy: 'nhan-su:bang-luong-huy',
  blDuyet: 'nhan-su:bang-luong-duyet', blBoDuyet: 'nhan-su:bang-luong-bo-duyet', baoMat: 'nhan-su:luong-bao-mat-xem',
  chiXem: 'nhan-su:chi-luong-xem', chiLap: 'nhan-su:chi-luong-lap', chiHuy: 'nhan-su:chi-luong-huy',
  ccXem: 'nhan-su:cham-cong-xem', ccLap: 'nhan-su:cham-cong-lap', ccDuyet: 'nhan-su:cham-cong-duyet',
  pnXem: 'nhan-su:phep-nam-xem', pnLap: 'nhan-su:phep-nam-lap', pnDuyet: 'nhan-su:phep-nam-duyet',
  thXem: 'nhan-su:thuong-xem', thLap: 'nhan-su:thuong-lap', thDuyet: 'nhan-su:thuong-duyet',
  // [2026-12-13 06:40 PM khanhtd] PHASE-044 — B9: quyền thuế TNCN (đóng góp)
  tncnXem: 'nhan-su:thue-tncn-xem', tncnLap: 'nhan-su:thue-tncn-lap', tncnDuyet: 'nhan-su:thue-tncn-duyet',
  // [2026-12-14 03:00 PM khanhtd] PHASE-044 — B10: quyền nghỉ việc (đóng góp)
  nvViecXem: 'nhan-su:nghi-viec-xem', nvViecLap: 'nhan-su:nghi-viec-lap', nvViecDuyet: 'nhan-su:nghi-viec-duyet',
  // [2026-12-14 06:20 PM khanhtd] PHASE-044 — B11: quyền lương năng suất (đóng góp)
  nsXem: 'nhan-su:nang-suat-xem', nsLap: 'nhan-su:nang-suat-lap', nsDuyet: 'nhan-su:nang-suat-duyet',
} as const;

export type Dependent = { fullName: string; relation: string; idNumber: string | null; taxCode: string | null; fromMonth: string; toMonth: string | null };
export type EmpStatus = 'probation' | 'official' | 'left';
export type Employee = {
  id: string; code: string; fullName: string; branchCode: string; hireDate: string; wageRegion: number; idNumber: string | null;
  personalTaxCode: string | null; socialInsuranceNo: string | null; bankAccount: string | null; bankName: string | null; status: EmpStatus;
  isActive: boolean; note: string; version: number; dependents?: Dependent[]; contracts?: Contract[]; unionMember?: boolean; taxResident?: boolean;
  costGroup?: CostGroup; orgUnitCode?: string | null; confidential?: boolean; partnerCode?: string | null; annualLeaveBase?: 12 | 14 | 16;
};
export type CostGroup = 'production' | 'production_overhead' | 'selling' | 'admin';
export const COST_GROUP: Record<CostGroup, string> = {
  production: 'Trực tiếp sản xuất', production_overhead: 'Quản lý phân xưởng', selling: 'Bán hàng', admin: 'Quản lý doanh nghiệp',
};
export type Kind = 'probation' | 'fixed_term' | 'indefinite';
export type CStatus = 'draft' | 'running' | 'terminated' | 'cancelled';
export type Contract = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; branchCode: string; contractNo: string; kind: Kind;
  probationLevel: string | null; startDate: string; endDate: string | null; baseSalary: number; insAllowance?: number; insured: boolean; status: CStatus; note: string;
  version: number; endedOn: string | null; endedReason: string | null; expiringSoon?: boolean;
};
export type DanhMuc = { branches: { code: string; name: string }[]; today: string; can: Record<string, boolean> };
export type Finding = { field?: string; code: string; title: string; level: 'block' | 'warn' };

export const EMP_STATUS: Record<EmpStatus, string> = { probation: 'Thử việc', official: 'Chính thức', left: 'Đã nghỉ' };
export const KIND: Record<Kind, string> = { probation: 'Thử việc', fixed_term: 'Xác định thời hạn', indefinite: 'Không xác định thời hạn' };
export const C_STATUS: Record<CStatus, string> = { draft: 'Nháp', running: 'Đang hiệu lực', terminated: 'Đã chấm dứt', cancelled: 'Đã huỷ' };
export const LEVEL: Record<string, string> = { quan_ly: 'Quản lý doanh nghiệp', cao_dang: 'Cao đẳng trở lên', trung_cap: 'Trung cấp, công nhân kỹ thuật', khac: 'Công việc khác' };
export const REGION = ['I', 'II', 'III', 'IV'];

/** Lỗi máy chủ → { ô: câu báo } (details.findings) để tô ô và cuộn tới. */
export function fieldErrors(err: unknown): Record<string, string> {
  const f = (err as { details?: { findings?: Finding[] } } | null)?.details?.findings ?? [];
  return Object.fromEntries(f.filter((x) => x.field && x.level !== 'warn').map((x) => [x.field!, x.title]));
}
/** Cuộn tới ô lỗi đầu tiên (data-field). */
export function focusFirst(errs: Record<string, string>) {
  const first = Object.keys(errs)[0];
  if (!first) return;
  const el = document.querySelector<HTMLElement>(`[data-field="${first}"]`);
  el?.scrollIntoView({ block: 'center' });
  el?.querySelector<HTMLElement>('input,select,textarea')?.focus();
}
export const money = (n: number) => new Intl.NumberFormat('vi-VN').format(n);
/** Hiển thị đơn giá (đồng, không số lẻ) — chỉ định dạng, không làm tròn số tiền dùng để tính. */
export const moneyUnit = (n: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(n);

// ── Bảng lương (B2) ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Tax = 'taxable' | 'meal' | 'exempt';
export type PayItem = { code: string; label: string; amount: number; tax: Tax };
export type Policy = { unionFeePct: number; unionFeeCapPctOfBaseRef: number; noContribDays: number; mealExemptMax: number | null; recoveryMaxPct: number; otYearCap?: number };
export type LineInput = {
  employeeId: string; paidDays: number; unpaidDays: number; holidayDays?: number; otWeekday: number; otWeekend: number; otHoliday: number; nightHours: number; otNightHours: number;
  items: PayItem[]; advance: number; recovery: number; otherDeductions: number;
};
export type PayResult = {
  earnings: { code: string; label: string; amount: number }[]; gross: number; hourRate: number;
  insSalary: { bhxh: number; bhtn: number; contributes: boolean };
  employeeIns: { total: number; bhxh: number; bhyt: number; bhtn: number }; employerIns: { total: number; bhxh: number; bhyt: number; bhtn: number; kpcd: number };
  unionFee: number; exempt: { meal: number; ot: number }; taxableIncome: number; deductions: { self: number; dependents: number; insurance: number };
  assessable: number; pit: number; net: number; advance: number; transfer: number; employerCost: number;
};
/** Dòng bảng lương; nhóm lương bảo mật mà người xem không có quyền thì `masked` và không có số. */
export type PayLine = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; contractNo: string; inputs: LineInput | null; result: PayResult | null;
  warnings: Finding[]; masked?: boolean;
};
export type Totals = { count: number; gross: number; employeeIns: number; employerIns: number; unionFee: number; pit: number; net: number; advance: number; transfer: number; employerCost: number };
export type Run = {
  id: string; period: string; branchCode: string; standardDays: number; policy: Policy; status: RunStatus; note: string; version: number;
  totals: Totals | Record<string, never>; cancelledReason: string | null; updatedAt: string | null;
  computedBy?: string | null; submittedBy?: string | null; submittedAt?: string | null; approvalLevels?: number | null;
  approved1By?: string | null; approved1At?: string | null; approvedBy?: string | null; approvedAt?: string | null; returnedReason?: string | null;
  docKey?: string | null; docNo?: string | null; ledgerVersion?: number; ledgerStatus?: string | null; postedBy?: string | null; postedAt?: string | null;
  timesheetId?: string | null; timesheetClosedAt?: string | null;
  kind?: 'salary' | 'bonus' | 'termination'; terminationId?: string | null; bonusKind?: BonusKind | null; title?: string | null; basis?: string | null; exemptCategory?: ExemptCategory | null;
  accrualYear?: number | null; releaseAmount?: number; releaseDocKey?: string | null;
  params: { library?: string; libraryVersion?: string; at?: string; params?: Record<string, number> };
  lines?: PayLine[];
};
export type RunStatus = 'draft' | 'submitted' | 'approved' | 'posted' | 'paid' | 'cancelled';
export const RUN_STATUS: Record<RunStatus, string> = {
  draft: 'Nháp', submitted: 'Chờ duyệt', approved: 'Đã duyệt', posted: 'Đã ghi sổ', paid: 'Đã chi lương', cancelled: 'Đã huỷ',
};
/** Khoản nhập nhanh trên màn (máy chủ nhận danh sách khoản tuỳ ý). */
export const QUICK_ITEMS: { code: string; label: string; tax: Tax }[] = [
  { code: 'NANG_SUAT', label: 'Năng suất, hoa hồng', tax: 'taxable' },
  { code: 'AN_CA', label: 'Tiền ăn giữa ca', tax: 'meal' },
  { code: 'PHU_CAP_KHAC', label: 'Phụ cấp khác, thưởng', tax: 'taxable' },
];

// ── Chi lương, nộp cơ quan (B5) ──────────────────────────────────────────────────────────────────────────────────────────────────
export type PayKind = 'advance' | 'salary' | 'bhxh' | 'bhyt' | 'bhtn' | 'kpcd' | 'pit';
export type RemitKind = Exclude<PayKind, 'advance' | 'salary'>;
export const PAY_KIND: Record<PayKind, string> = {
  advance: 'Tạm ứng lương', salary: 'Chi lương', bhxh: 'Nộp BHXH', bhyt: 'Nộp BHYT', bhtn: 'Nộp BHTN', kpcd: 'Nộp KPCĐ', pit: 'Nộp thuế TNCN',
};
export type Payment = {
  id: string; kind: PayKind; period: string; branchCode: string; runId: string | null; employeeId: string | null; employeeCode: string | null;
  employeeName: string | null; partnerCode: string | null; reasonCode: string; payDate: string; amount: number; note: string; docKey: string; docNo: string;
  ledgerStatus: string; status: 'active' | 'cancelled'; cancelledReason: string | null;
};
export type Due = {
  runId: string; period: string; branchCode: string; status: RunStatus;
  salary: { employeeId: string; employeeCode: string; net: number; manualAdvance: number; recordedAdvance: number; paid: number; due: number }[];
  remit: { kind: RemitKind; label: string; total: number; paid: number; due: number }[];
  payments: Payment[];
};
/** Cài đặt của module (GET /cai-dat): tên ngắn → { khoá đầy đủ, giá trị }. Ghi qua PUT /api/v1/settings/values/:key (quyền settings:write). */
export type Settings = Record<string, { key: string; value: unknown }>;
/** Nhãn từng khoá cài đặt trên NSU09, theo nhóm. */
export const SETTING_GROUPS: { title: string; note: string; items: { name: string; label: string; hint: string; kind: 'reason' | 'partner' | 'levels' | 'mmdd' }[] }[] = [
  // [2026-12-12 07:10 PM khanhtd] PHASE-044 — B7: nhóm phép năm (hạn phép tồn) (đóng góp)
  { title: 'Phép năm', note: 'Phép tồn năm trước chuyển sang khi chốt phép năm (NSU08); nghỉ trước hạn trừ phép tồn trước, quá hạn phần tồn mất.', items: [
    { name: 'leaveCarryExpiry', label: 'Hạn dùng phép tồn', hint: 'Dạng MM-DD của năm sau; trống = 03-31 (hết quý I)', kind: 'mmdd' },
  ] },
  // [2026-12-11 03:40 PM khanhtd] PHASE-044 — B8: nhóm thưởng, lương tháng 13, trích trước (đóng góp)
  { title: 'Thưởng, lương tháng 13 (loại journal)', note: 'Đợt thưởng ghi sổ mỗi nhân viên một phiếu: dòng thưởng theo lý do ghi nhận, dòng thuế theo lý do thuế (đối tượng = cơ quan thuế). Trích trước / hoàn nhập dùng tài khoản 335.', items: [
    { name: 'reasonBonus', label: 'Ghi nhận thưởng phải trả', hint: 'Nợ 64111 (hoặc chi phí lương của nhóm) / Có 33411', kind: 'reason' },
    { name: 'reasonBonusPit', label: 'Thuế TNCN trên thưởng', hint: 'Nợ 33411 / Có 3335', kind: 'reason' },
    { name: 'reasonAccrual13', label: 'Trích trước lương 13, thưởng Tết', hint: 'Nợ chi phí lương / Có 335', kind: 'reason' },
    { name: 'reasonRelease13', label: 'Hoàn nhập trích trước khi chi thưởng', hint: 'Nợ 335 / Có chi phí lương', kind: 'reason' },
    { name: 'accrualPartner', label: 'Đối tượng ghi kèm 335', hint: 'Khi tài khoản 335 bắt buộc đối tượng (vd "Cán bộ công nhân viên"); trống = không gửi', kind: 'partner' },
  ] },
  // [2026-12-13 06:40 PM khanhtd] PHASE-044 — B9: nhóm quyết toán thuế TNCN năm (đóng góp)
  { title: 'Quyết toán thuế TNCN năm (loại journal)', note: 'Ghi sổ quyết toán: mỗi người thiếu / thừa thuế một phiếu, đối tượng = cơ quan thuế; số thiếu / thừa bù trừ vào bảng lương kỳ bù trừ (NSU11).', items: [
    { name: 'reasonPitSettleDue', label: 'Thu thuế còn thiếu', hint: 'Nợ 33411 / Có 3335', kind: 'reason' },
    { name: 'reasonPitSettleRefund', label: 'Hoàn thuế nộp thừa', hint: 'Nợ 3335 / Có 33411', kind: 'reason' },
  ] },
  // [2026-12-14 03:00 PM khanhtd] PHASE-044 — B10: nhóm quyết toán nghỉ việc (đóng góp)
  { title: 'Quyết toán nghỉ việc (loại journal)', note: 'Ghi sổ bảng quyết toán nghỉ việc mỗi người một phiếu: tiền phép, trợ cấp thôi việc ghi nhận phải trả; thuế dùng lý do "Thuế TNCN trên thưởng"; thiếu hụt dùng lý do "Thu hồi bồi thường".', items: [
    { name: 'reasonTermLeave', label: 'Tiền phép chưa nghỉ khi nghỉ việc', hint: 'Nợ chi phí lương / Có 33411', kind: 'reason' },
    { name: 'reasonSeverance', label: 'Trợ cấp thôi việc', hint: 'Nợ 642 (hoặc 641) / Có 33411', kind: 'reason' },
    { name: 'reasonTermComp', label: 'Bồi thường do nghỉ trái luật', hint: 'Nợ 33411 / Có 711', kind: 'reason' },
  ] },
  { title: 'Duyệt bảng lương', note: 'Người tính và người gửi duyệt không được duyệt; hai cấp thì hai người duyệt khác nhau.', items: [
    { name: 'approvalLevels', label: 'Số cấp duyệt', hint: '1 = một người duyệt; 2 = hai người duyệt khác nhau', kind: 'levels' },
  ] },
  { title: 'Cơ quan nhận khoản phải nộp', note: 'Mã ở danh mục đối tượng (phải có sẵn). Gắn vào dòng Có 338x / 3335 của bảng lương và phiếu nộp.', items: [
    { name: 'remitInsurance', label: 'Cơ quan BHXH', hint: 'Nhận BHXH, BHYT, BHTN', kind: 'partner' },
    { name: 'remitUnion', label: 'Công đoàn', hint: 'Nhận KPCĐ và đoàn phí', kind: 'partner' },
    { name: 'remitTax', label: 'Cơ quan thuế', hint: 'Nhận thuế TNCN khấu trừ', kind: 'partner' },
  ] },
  { title: 'Lý do khoản trừ lương (loại journal)', note: 'Lý do khai ở Lý do – tài khoản (ACC18): tài khoản Có là nơi ghi khoản trừ. Bảng có khoản trừ mà chưa khai lý do thì không ghi sổ được.', items: [
    { name: 'reasonUnionFee', label: 'Đoàn phí', hint: 'Nợ 33411 / Có 3382 (Có phải đúng tài khoản lý do nộp KPCĐ ghi Nợ)', kind: 'reason' },
    { name: 'reasonRecovery', label: 'Thu hồi bồi thường', hint: 'Nợ 33411 / Có 1388', kind: 'reason' },
    { name: 'reasonOtherDeduction', label: 'Khoản trừ khác', hint: 'Nợ 33411 / Có …', kind: 'reason' },
  ] },
  { title: 'Lý do chi, nộp (loại journal)', note: 'Mỗi lý do mang cả tài khoản tiền: chi tiền mặt và chuyển khoản là hai lý do; người lập phiếu chọn lý do khác được.', items: [
    { name: 'reasonSalaryPayment', label: 'Chi lương, tạm ứng lương', hint: 'Nợ 33411 / Có 1111 hoặc 1121', kind: 'reason' },
    { name: 'reasonPayBhxh', label: 'Nộp BHXH', hint: 'Nợ 3383 / Có 1121', kind: 'reason' },
    { name: 'reasonPayBhyt', label: 'Nộp BHYT', hint: 'Nợ 3384 / Có 1121', kind: 'reason' },
    { name: 'reasonPayBhtn', label: 'Nộp BHTN', hint: 'Nợ 3386 / Có 1121', kind: 'reason' },
    { name: 'reasonPayKpcd', label: 'Nộp KPCĐ, đoàn phí', hint: 'Nợ 3382 / Có 1121', kind: 'reason' },
    { name: 'reasonPayPit', label: 'Nộp thuế TNCN', hint: 'Nợ 3335 / Có 1121', kind: 'reason' },
  ] },
];

// ── Chấm công, đơn từ (B6) ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** Mã công theo bảng 2.3 của bản mô tả nghiệp vụ; N = nghỉ hằng tuần. */
export type DayCode = 'X' | 'X/2' | 'P' | 'L' | 'R' | 'HT' | 'RO' | 'Ô' | 'TS' | 'V' | 'N';
export type HalfCode = Exclude<DayCode, 'X/2' | 'L' | 'TS' | 'N'>;
export const DAY_CODE: Record<DayCode, string> = {
  X: 'Làm việc đủ ca', 'X/2': 'Làm nửa ca', P: 'Nghỉ phép năm', L: 'Nghỉ lễ, tết', R: 'Việc riêng có lương', HT: 'Hỗ trợ cửa hàng khác',
  RO: 'Nghỉ không lương', 'Ô': 'Nghỉ ốm có chứng từ', TS: 'Nghỉ thai sản', V: 'Vắng không phép', N: 'Nghỉ hằng tuần',
};
export const HALF_CODES: HalfCode[] = ['X', 'P', 'R', 'HT', 'RO', 'Ô', 'V'];
export const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export type TsStatus = 'open' | 'closed' | 'cancelled';
export const TS_STATUS: Record<TsStatus, string> = { open: 'Đang chấm', closed: 'Đã chốt', cancelled: 'Đã huỷ' };
export type TsDay = {
  id: string; date: string; code: DayCode; halfCode: HalfCode | null; shiftCode: string | null; otHours: number; nightHours: number; otNightHours: number;
  source: 'auto' | 'manual' | 'request'; requestId: string | null; note: string;
};
export type Attendance = {
  paidDays: number; unpaidDays: number; annualDays: number; sickDays: number; maternityDays: number; holidayDays: number; otWeekday: number; otWeekend: number; otHoliday: number; nightHours: number; otNightHours: number;
};
export type TsEmployee = {
  employeeId: string; employeeCode: string; employeeName: string; fromDate: string | null; toDate: string | null; inStaff: boolean; days: TsDay[]; summary: Attendance;
};
export type Timesheet = {
  id: string; period: string; branchCode: string; standardDays: number; weeklyOff: number[]; holidays: string[]; status: TsStatus; note: string;
  closedBy: string | null; closedAt: string | null; reopenedReason: string | null; cancelledReason: string | null; version: number;
  dates?: string[]; pendingRequests?: number; staffChanged?: boolean; employees?: TsEmployee[];
};
export type Shift = { id: string; code: string; name: string; startTime: string; endTime: string; breakMinutes: number; workHours: number; nightHours: number; isActive: boolean; version: number };
export type LeaveKind = 'annual' | 'paid' | 'unpaid' | 'sick' | 'maternity' | 'support' | 'ot' | 'forgot_punch';
export const LEAVE_KIND: Record<LeaveKind, string> = {
  annual: 'Nghỉ phép năm (P)', paid: 'Nghỉ việc riêng có lương (R)', unpaid: 'Nghỉ không lương (RO)', sick: 'Nghỉ ốm có chứng từ (Ô)', maternity: 'Nghỉ thai sản (TS)',
  support: 'Hỗ trợ cửa hàng khác (HT)', ot: 'Làm thêm giờ', forgot_punch: 'Quên chấm công (X)',
};
export type ReqStatus = 'submitted' | 'approved' | 'rejected' | 'cancelled';
export const REQ_STATUS: Record<ReqStatus, string> = { submitted: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối', cancelled: 'Đã huỷ' };
export type LeaveRequest = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; branchCode: string; kind: LeaveKind; fromDate: string; toDate: string;
  halfDay: boolean; hours: number; nightHours: number; reason: string; status: ReqStatus; decidedBy: string | null; decidedAt: string | null;
  decidedNote: string | null; version: number; createdBy: string;
};

// ── Phép năm (B7) ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-12 06:30 PM khanhtd] PHASE-044 — B7: kiểu dữ liệu sổ phép, phiếu điều chỉnh phép (đóng góp)
export type LeaveBalance = {
  accrued: number; carryIn: number; carryExpiresOn: string | null; carryUsed: number; carryExpired: number; carryLeft: number;
  used: number; adjust: number; remaining: number; pending: number; available: number;
};
export type LeaveBookRow = LeaveBalance & {
  employeeId: string; employeeCode: string; employeeName: string; branchCode: string; hireDate: string; isActive: boolean;
  baseDays: number; seniorityDays: number; entitlement: number; carryExpiringSoon: boolean;
};
export type EntryKind = 'accrual' | 'used' | 'carry_in' | 'adjust';
export const ENTRY_KIND: Record<EntryKind, string> = { accrual: 'Cộng phép tháng', used: 'Đã nghỉ (P)', carry_in: 'Phép tồn năm trước', adjust: 'Phiếu điều chỉnh' };
export type EntryStatus = 'submitted' | 'approved' | 'cancelled';
export const ENTRY_STATUS: Record<EntryStatus, string> = { submitted: 'Chờ duyệt', approved: 'Đã duyệt', cancelled: 'Đã huỷ' };
export type LeaveEntry = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; branchCode: string; year: number; kind: EntryKind; period: string | null;
  days: number; expiresOn: string | null; timesheetId: string | null; qualifying: boolean | null; status: EntryStatus; reason: string;
  approvedBy: string | null; approvedAt: string | null; cancelledNote: string | null; version: number; createdBy: string; createdAt: string | null;
};
export type LeaveDetail = LeaveBookRow & { year: number; asOf: string; entries: LeaveEntry[] };

// ── Thưởng, lương tháng 13, trích trước (B8) ─────────────────────────────────────────────────────────────────────────────────────
// [2026-12-11 04:00 PM khanhtd] PHASE-044 — B8: kiểu, nhãn đợt thưởng, loại thưởng miễn thuế, phiếu trích trước (đóng góp)
export type BonusKind = '13th' | 'tet' | 'other';
export const BONUS_KIND: Record<BonusKind, string> = { '13th': 'Lương tháng 13', tet: 'Thưởng Tết', other: 'Thưởng khác' };
export type ExemptCategory = 'state_title' | 'emulation' | 'national_award' | 'invention' | 'violation_report';
/** Thưởng không tính thuế TNCN — kế toán trưởng trả lời 2026-12-11. */
export const EXEMPT_CATEGORY: Record<ExemptCategory, string> = {
  state_title: 'Kèm danh hiệu được Nhà nước phong tặng',
  emulation: 'Kèm danh hiệu thi đua, hình thức khen thưởng theo Luật Thi đua, khen thưởng',
  national_award: 'Kèm giải thưởng quốc gia, quốc tế được Nhà nước thừa nhận',
  invention: 'Cải tiến kỹ thuật, sáng chế, phát minh được cơ quan nhà nước công nhận',
  violation_report: 'Phát hiện, khai báo vi phạm pháp luật với cơ quan nhà nước',
};
export type MonthTax = { taxable: number; assessable: number; pit: number; priorTaxable: number; withheldBefore: number; runs: string[] };
export type BonusLine = Omit<PayLine, 'inputs' | 'result'> & { inputs: { employeeId: string; amount: number } | null; result: (PayResult & { monthTax?: MonthTax }) | null };
export type BonusRun = Omit<Run, 'lines'> & {
  lines: BonusLine[]; order: string[]; candidates: { employeeId: string; employeeCode: string; employeeName: string }[];
  accrual: { year: number; accrued: number; releasedByOthers: number; due: number } | null;
};
export type Accrual = {
  id: string; period: string; branchCode: string; bonusKind: Exclude<BonusKind, 'other'>; accrualYear: number; amount: number; basis: string; reasonCode: string;
  docKey: string; docNo: string; ledgerStatus: string; status: 'active' | 'cancelled'; cancelledReason: string | null; createdBy: string; createdAt: string;
};

// ── Thuế TNCN, quyết toán năm (B9) ───────────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-13 06:40 PM khanhtd] PHASE-044 — B9: kiểu bảng kê, cam kết / uỷ quyền, quyết toán năm (đóng góp)
export type TaxMethod = 'progressive' | 'non_resident' | 'casual';
export const TAX_METHOD: Record<TaxMethod, string> = { progressive: 'Lũy tiến', non_resident: 'Không cư trú (20%)', casual: 'Vãng lai (10%)' };
export type TaxYear = {
  employeeId: string; employeeCode: string; employeeName: string; branchCode: string; isActive: boolean; taxResident: boolean;
  id: string | null; commitment: boolean; authorized: boolean; note: string; version: number | null;
};
export type TaxListLine = {
  employeeId: string; employeeCode: string; employeeName: string; taxCode: string | null; taxMethod: TaxMethod;
  taxableIncome: number; deductions: number; assessable: number; pit: number; runs: number;
};
export type TaxList = {
  period: string; from: string; to: string; lines: TaxListLine[];
  summary: { people: number; withheldPeople: number; taxableIncome: number; pit: number; byMethod: Record<TaxMethod, { people: number; taxableIncome: number; pit: number }> };
};
export type SettleStatus = 'draft' | 'posted' | 'cancelled';
export const SETTLE_STATUS: Record<SettleStatus, string> = { draft: 'Nháp', posted: 'Đã ghi sổ', cancelled: 'Đã huỷ' };
export type SettleLine = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; taxCode: string | null; branchCode: string; eligible: boolean; reasons: string[];
  taxable: number; selfDeduction: number; dependentDeduction: number; insurance: number; assessable: number; annualTax: number; withheld: number; diff: number;
  months: number; runs: number; docKey: string | null; ledgerStatus: string | null;
};
export type Settlement = {
  id: string; year: number; applyPeriod: string; settleDate: string; status: SettleStatus; note: string; cancelledReason: string | null; version: number;
  computedAt: string | null; postedBy: string | null; postedAt: string | null;
  lines?: SettleLine[]; totals?: { people: number; eligible: number; due: number; refund: number; annualTax: number; withheld: number };
};

// ── Nghỉ việc, quyết toán nghỉ việc (B10) ────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-14 03:00 PM khanhtd] PHASE-044 — B10: kiểu hồ sơ nghỉ việc, danh sách kiểm, bảng quyết toán (đóng góp)
export type TermReason = 'resign' | 'resign_unlawful' | 'mutual' | 'contract_end' | 'probation_end' | 'dismissal';
export const TERM_REASON: Record<TermReason, string> = {
  resign: 'Nhân viên đơn phương nghỉ, có báo trước', resign_unlawful: 'Nghỉ không báo trước / bỏ việc (trái luật)', mutual: 'Hai bên thoả thuận chấm dứt',
  contract_end: 'Hết hạn hợp đồng', probation_end: 'Kết thúc thử việc, không ký tiếp', dismissal: 'Sa thải (xử lý kỷ luật)',
};
export type TermStatus = 'draft' | 'approved' | 'closed' | 'cancelled';
export const TERM_STATUS: Record<TermStatus, string> = { draft: 'Nháp', approved: 'Đã duyệt', closed: 'Đã đóng hồ sơ', cancelled: 'Đã huỷ' };
export type CheckItem = { key: string; label: string; done: boolean; note: string; by: string | null; at: string | null };
export type Severance = { eligible: boolean; reasons: string[]; serviceMonths: number; countedMonths: number; years: number; avgSalary: number; legal: number };
export type TermLineInputs = {
  leaveDays: number; standardDays: number; insuredMonths: number; paidBeforeMonths: number; severancePaid: number | null; compensation: number | null; shortage: number; note: string;
};
export type TermLine = Omit<PayLine, 'inputs' | 'result'> & {
  inputs: TermLineInputs | null;
  result: (PayResult & { monthTax?: MonthTax; termination?: { severance: Severance; leaveRate: number; leaveAmount: number; severancePaid: number; compensation: number; shortage: number } }) | null;
};
export type Termination = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; contractId: string; contractNo: string; contractKind: Kind; branchCode: string;
  reason: TermReason; reasonLabel: string; requestDate: string; lastDay: string; basis: string; noticeRequired: string; earliestLastDay: string | null;
  payDeadline: string; daysLeft: number | null; dueSoon: boolean; overdue: boolean; checklist: CheckItem[]; checklistOpen: number; status: TermStatus;
  statusLabel: string; note: string; cancelledReason: string | null; version: number; approvedBy: string | null; closedBy: string | null; createdBy: string;
  runId: string | null; runStatus: RunStatus | null;
};
export type TermDetail = Termination & {
  findings: Finding[];
  salary: { runId: string; status: RunStatus; gross: number; pit: number; net: number; insured: boolean } | null;
  suggest: { base: number; serviceStart: string; insuredMonths: number; salaries: number[]; leaveDays: number; standardDays: number; compensation: { shortDays: number; amount: number } };
  run: (Omit<Run, 'lines'> & { lines: TermLine[] }) | null;
  totalNet: number;
};

// [2026-12-14 06:20 PM khanhtd] PHASE-044 — B11 (S044-13): kiểu quỹ lương năng suất (đóng góp)
export type ProdRole = 'manager' | 'deputy' | 'staff' | 'part_time';
export const PROD_ROLE: Record<ProdRole, string> = { manager: 'Cửa hàng trưởng (2,0)', deputy: 'Cửa hàng phó (1,5)', staff: 'Thu ngân / bán hàng (1,0)', part_time: 'Part-time (0,6)' };
export type FundStatus = 'draft' | 'approved' | 'cancelled';
export const FUND_STATUS: Record<FundStatus, string> = { draft: 'Nháp', approved: 'Đã duyệt', cancelled: 'Đã huỷ' };
export type Fund = {
  id: string; period: string; branchCode: string; revenue: number; target: number; ratePct: number; thresholdPct: number; capPct: number;
  shrinkAdjPct: number; mysteryAdjPct: number; source: string; attainmentPct: number; fund: number; totalWeight: number; status: FundStatus;
  statusLabel: string; note: string; cancelledReason: string | null; version: number; approvedBy: string | null; approvedAt: string | null;
  createdBy: string; updatedBy: string; lineCount: number;
};
export type FundLine = {
  employeeId: string; employeeCode: string; employeeName: string; homeBranch: string; support: boolean; role: ProdRole; roleLabel: string; coef: number;
  workDays: number; supportHours: number; weight: number; amount: number; note: string;
};
export type FundDetail = Fund & { lines: FundLine[]; findings: Finding[]; lockedRuns: { id: string; branchCode: string; status: RunStatus }[] };
