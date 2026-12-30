/** Kiểu, hằng, hàm nhỏ dùng chung các màn nhân sự (B1). */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): dùng chung màn nhân sự (đóng góp)
// [2026-12-09 11:50 AM khanhtd] PHASE-044 — B2 (S044-4): kiểu bảng lương, quyền bảng lương, trường đoàn viên / cư trú / phụ cấp tính BHXH (đóng góp)
// [2026-12-11 04:30 PM khanhtd] PHASE-044 — B4–B5: quyền duyệt / chi lương, trạng thái bảng, phiếu chi, cài đặt (đóng góp)
// [2026-12-12 01:30 PM khanhtd] PHASE-044 — B6: quyền chấm công, kiểu bảng công, ngày công, ca, đơn từ (đóng góp)
export const M = '/api/v1/m/nhan-su';
export const P = {
  nvXem: 'nhan-su:employee-read', nvLap: 'nhan-su:employee-create', nvSua: 'nhan-su:employee-update',
  // [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03: duyệt đổi số tài khoản (đóng góp)
  stkDuyet: 'nhan-su:bank-account-approve',
  // [2026-12-16 01:56 PM khanhtd] PHASE-044 — G02: duyệt lệnh chi cấp 1 (kế toán trưởng), cấp 2 (chủ đơn vị) (đóng góp)
  lcDuyet: 'nhan-su:payment-order-approve', lcDuyet2: 'nhan-su:payment-order-approve-final',
  // [2026-12-16 03:28 PM khanhtd] PHASE-044 — G05: khai đơn vị BHXH (đóng góp)
  dvBhSua: 'nhan-su:insurance-unit-update',
  // [2026-12-17 12:05 PM khanhtd] PHASE-044 — G14 / NT-NS-002: khai danh mục vùng lương, đợt trả lương (đóng góp)
  cdSua: 'nhan-su:setting-update',
  hdXem: 'nhan-su:labor-contract-read', hdLap: 'nhan-su:labor-contract-create', hdDuyet: 'nhan-su:labor-contract-approve', hdHuy: 'nhan-su:labor-contract-cancel',
  blXem: 'nhan-su:payroll-read', blLap: 'nhan-su:payroll-create', blHuy: 'nhan-su:payroll-cancel',
  blDuyet: 'nhan-su:payroll-approve', blBoDuyet: 'nhan-su:payroll-unapprove', baoMat: 'nhan-su:confidential-salary-read',
  chiXem: 'nhan-su:salary-payment-read', chiLap: 'nhan-su:salary-payment-create', chiHuy: 'nhan-su:salary-payment-cancel',
  ccXem: 'nhan-su:timesheet-read', ccLap: 'nhan-su:timesheet-create', ccDuyet: 'nhan-su:timesheet-approve',
  pnXem: 'nhan-su:annual-leave-read', pnLap: 'nhan-su:annual-leave-create', pnDuyet: 'nhan-su:annual-leave-approve',
  thXem: 'nhan-su:bonus-read', thLap: 'nhan-su:bonus-create', thDuyet: 'nhan-su:bonus-approve',
  // [2026-12-13 06:40 PM khanhtd] PHASE-044 — B9: quyền thuế TNCN (đóng góp)
  tncnXem: 'nhan-su:personal-income-tax-read', tncnLap: 'nhan-su:personal-income-tax-create', tncnDuyet: 'nhan-su:personal-income-tax-approve',
  // [2026-12-14 03:00 PM khanhtd] PHASE-044 — B10: quyền nghỉ việc (đóng góp)
  nvViecXem: 'nhan-su:termination-read', nvViecLap: 'nhan-su:termination-create', nvViecDuyet: 'nhan-su:termination-approve',
  // [2026-12-14 06:20 PM khanhtd] PHASE-044 — B11: quyền lương năng suất (đóng góp)
  nsXem: 'nhan-su:productivity-pay-read', nsLap: 'nhan-su:productivity-pay-create', nsDuyet: 'nhan-su:productivity-pay-approve',
} as const;

// [2026-12-18 09:40 AM khanhtd] PHASE-044 — G22 / NT-NS-009: trạng thái đăng ký NPT với cơ quan thuế, ngày nộp (đóng góp)
export type DependentRegStatus = 'none' | 'submitted' | 'registered';
export const DEP_REG: Record<DependentRegStatus, string> = { none: 'Chưa đăng ký', submitted: 'Đã nộp', registered: 'Đã đăng ký' };
export type Dependent = {
  fullName: string; relation: string; idNumber: string | null; taxCode: string | null; fromMonth: string; toMonth: string | null;
  regStatus?: DependentRegStatus; regSubmittedOn?: string | null; birthDate?: string | null;
};
export type EmpStatus = 'probation' | 'official' | 'left';
export type Employee = {
  id: string; code: string; fullName: string; branchCode: string; hireDate: string; wageRegion: number; idNumber: string | null;
  personalTaxCode: string | null; socialInsuranceNo: string | null; bankAccount: string | null; bankName: string | null; status: EmpStatus;
  isActive: boolean; note: string; version: number; dependents?: Dependent[]; contracts?: Contract[]; unionMember?: boolean; taxResident?: boolean;
  costGroup?: CostGroup; orgUnitCode?: string | null; confidential?: boolean; partnerCode?: string | null; annualLeaveBase?: 12 | 14 | 16;
  bankChangedOn?: string | null;
  /** [2026-12-21 10:30 AM khanhtd] PHASE-044 — G04 / G18: in ở D02-LT cột (2), (3) (đóng góp). */
  birthDate?: string | null; jobTitle?: string | null;
  /** [2026-12-18 12:11 PM khanhtd] PHASE-044 — G21 / NT-NS-011: loại hồ sơ — staff = có HĐLĐ, contractor = cộng tác viên / thuê ngoài (không HĐLĐ, chi qua NSU19). */
  kind?: EmpKind;
  /** Mục danh mục vùng lương (NSU09) đang gắn; null = chọn vùng I–IV trực tiếp. */
  wageZoneCode?: string | null; // [2026-12-17 12:28 PM khanhtd] PHASE-044 — G14 / NT-NS-002 (đóng góp)
  /** [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: chức vụ, nơi làm việc, tài khoản đăng nhập (đóng góp). */
  positionId?: string | null; positionName?: string | null; positionRole?: string | null; scopeCodes?: string[]; loginEmail?: string | null; userId?: string | null;
  accountState?: AccountState; accountRole?: string | null; accountScope?: string[]; assignmentIds?: string[];
  wpSub?: string | null; wpAccountState?: 'none' | 'queued' | 'ready' | 'failed' | 'locked'; wpAccountError?: string | null; // [2026-12-24 02:20 PM khanhtd] PHASE-044 — B12: tài khoản POS (đóng góp)
  /** [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: ngày phải khoá (sau ngày làm việc cuối), lúc đã thu hồi vai + khoá người dùng (đóng góp). */
  accountRevokeFrom?: string | null; accountLockedAt?: string | null;
};
export type AccountState = 'none' | 'pending' | 'active' | 'revoke' | 'locked';
export type ScopeMode = 'one' | 'many' | 'subtree';
/** Chức vụ = vai trò loại vị trí công việc của lõi (đồng bộ ở NSU09) + cấp cơ cấu được chọn làm nơi làm việc + cách chọn (NT-NS-017). */
export type Position = {
  id: string; roleKey: string; name: string; scopeLevel: string; scopeMode: ScopeMode; roleActive: boolean; isActive: boolean; note: string; posRole?: string;
  syncedAt: string | null; rowVersion: number; employees: number;
};
/** Yêu cầu đổi số tài khoản nhận lương (G03). */
export type BankChange = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; branchCode: string; oldAccount: string | null; oldBank: string | null;
  newAccount: string | null; newBank: string | null; status: 'submitted' | 'approved' | 'rejected' | 'cancelled'; statusLabel: string; note: string;
  decidedReason: string | null; createdBy: string; createdAt: string; version: number;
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
  salaryType?: 'gross' | 'net'; insSalary?: number | null; // G20: lương net, lương đóng BH của HĐ net
  version: number; endedOn: string | null; endedReason: string | null; expiringSoon?: boolean;
};
export type DanhMuc = { branches: { code: string; name: string }[]; today: string; can: Record<string, boolean> };
export type Finding = { field?: string; code: string; title: string; level: 'block' | 'warn' };

// [2026-12-18 12:11 PM khanhtd] PHASE-044 — G21 / NT-NS-011: loại hồ sơ (đóng góp)
export type EmpKind = 'staff' | 'contractor';
export const EMP_KIND: Record<EmpKind, string> = { staff: 'Nhân viên có HĐLĐ', contractor: 'Cộng tác viên / thuê ngoài (không HĐLĐ)' };
export const EMP_STATUS: Record<EmpStatus, string> = { probation: 'Thử việc', official: 'Chính thức', left: 'Đã nghỉ' };
export const KIND: Record<Kind, string> = { probation: 'Thử việc', fixed_term: 'Xác định thời hạn', indefinite: 'Không xác định thời hạn' };
export const C_STATUS: Record<CStatus, string> = { draft: 'Nháp', running: 'Đang hiệu lực', terminated: 'Đã chấm dứt', cancelled: 'Đã huỷ' };
export const LEVEL: Record<string, string> = { quan_ly: 'Quản lý doanh nghiệp', cao_dang: 'Cao đẳng trở lên', trung_cap: 'Trung cấp, công nhân kỹ thuật', khac: 'Công việc khác' };
export const REGION = ['I', 'II', 'III', 'IV'];
// [2026-12-17 08:40 AM khanhtd] PHASE-044 — giải thích vùng lương tối thiểu cho dấu ? ở hồ sơ và tệp mẫu nhập Excel (đóng góp)
/** Giải thích ô Vùng lương tối thiểu (dấu ? ở form hồ sơ, ghi chú cột của tệp mẫu). Không ghi số tiền: mức đổi theo nghị định, đọc ở thư viện. */
export const GIAI_THICH_VUNG = [
  'Nhà nước chia xã, phường thành 4 vùng, mỗi vùng một mức lương tối thiểu tháng: Vùng I cao nhất (nội thành và vùng phát triển nhất của Hà Nội, TP.HCM, Hải Phòng, khu công nghiệp lớn), Vùng II, Vùng III thấp dần, Vùng IV thấp nhất (nông thôn, miền núi).',
  'Chọn theo NƠI LÀM VIỆC thực tế (địa bàn chi nhánh / cửa hàng), không theo nơi ở hay quê quán. Chưa rõ thì hỏi kế toán vùng của chi nhánh.',
  'Dùng khi lập, duyệt hợp đồng lao động: lương cơ bản không được thấp hơn mức tối thiểu của vùng tại ngày bắt đầu hợp đồng.',
  'Mức từng vùng đọc ở Kho thư viện (HT14), thư viện vn.tham-so-phap-ly — nghị định đổi mức thì cập nhật ở đó, không phải sửa hồ sơ.',
].join('\n');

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
  adjustments?: Adjustment[];
};
// [2026-12-17 11:14 AM khanhtd] PHASE-044 — G17 (NT-NS-003): dòng truy lĩnh / truy thu có kỳ gốc; truy đóng BH theo bảng gốc (đóng góp)
/** Truy lĩnh (+) / truy thu (−) cho bảng lương đã khoá của kỳ gốc. */
export type Adjustment = { originPeriod: string; amount: number; reason: string; insBase: boolean };
export type BackIns = {
  period: string; oldWage: number; newWage: number;
  employee: { bhxh: number; bhyt: number; bhtn: number }; employer: { bhxh: number; bhyt: number; bhtn: number; kpcd: number };
};
/** Mã khoản máy chủ sinh từ dòng truy lĩnh / truy thu — màn không cho sửa trực tiếp. */
export const ADJUST_CODES = new Set(['TRUY_LINH', 'TRUY_THU']);
export type PayResult = {
  backIns?: BackIns[];
  earnings: { code: string; label: string; amount: number }[]; gross: number; hourRate: number;
  insSalary: { bhxh: number; bhtn: number; contributes: boolean };
  employeeIns: { total: number; bhxh: number; bhyt: number; bhtn: number }; employerIns: { total: number; bhxh: number; bhyt: number; bhtn: number; kpcd: number };
  unionFee: number; exempt: { meal: number; ot: number }; taxableIncome: number; deductions: { self: number; dependents: number; insurance: number };
  assessable: number; pit: number; net: number; advance: number; transfer: number; employerCost: number;
};
/** Dòng bảng lương; nhóm lương bảo mật mà người xem không có quyền thì `masked` và không có số. */
export type PayLine = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; contractNo: string | null; inputs: LineInput | null; result: PayResult | null;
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
  /** G19: phần chi phí lương chuyển sang cửa hàng được hỗ trợ (bảng lương tháng đã ghi sổ). */
  costSplits?: { employeeCode: string; employeeName: string; toBranch: string; hours: number; totalHours: number; cost: number; amount: number; insAmount: number }[];
  /** G19: nhân viên có giờ hỗ trợ cửa hàng khác nhưng không chia chi phí (câu của máy chủ). */
  costSplitWarnings?: string[];
  /** G12: trợ cấp BHXH trả thay trả kèm bảng (in trên phiếu lương). */
  benefits?: { employeeId: string; kind: Benefit['kind']; decisionNo: string; amount: number }[];
  kind?: 'salary' | 'bonus' | 'termination' | 'contractor'; terminationId?: string | null; bonusKind?: BonusKind | null; title?: string | null; basis?: string | null; exemptCategory?: ExemptCategory | null;
  accrualYear?: number | null; releaseAmount?: number; releaseDocKey?: string | null;
  params: { library?: string; libraryVersion?: string; at?: string; params?: Record<string, number>; otExempt?: 'premium' | 'library' };
  lines?: PayLine[];
};
export type RunStatus = 'draft' | 'submitted' | 'approved' | 'posted' | 'paid' | 'cancelled';
export const RUN_STATUS: Record<RunStatus, string> = {
  draft: 'Nháp', submitted: 'Chờ duyệt', approved: 'Đã duyệt', posted: 'Đã ghi sổ', paid: 'Đã chi lương', cancelled: 'Đã huỷ',
};
/** Khoản nhập nhanh trên màn (máy chủ nhận danh sách khoản tuỳ ý) — một nguồn với tệp nhập Excel bảng lương. */
export { QUICK_ITEMS } from '../api/domain/luong';

// ── Chi lương, nộp cơ quan (B5) ──────────────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-18 09:56 AM khanhtd] PHASE-044 — G24 / NT-NS-010: phiếu nộp đoàn phí riêng (đóng góp)
export type PayKind = 'advance' | 'salary' | 'bhxh' | 'bhyt' | 'bhtn' | 'kpcd' | 'union_fee' | 'pit';
export type RemitKind = Exclude<PayKind, 'advance' | 'salary'>;
export const PAY_KIND: Record<PayKind, string> = {
  advance: 'Tạm ứng lương', salary: 'Chi lương', bhxh: 'Nộp BHXH', bhyt: 'Nộp BHYT', bhtn: 'Nộp BHTN', kpcd: 'Nộp KPCĐ', union_fee: 'Nộp đoàn phí', pit: 'Nộp thuế TNCN',
};
export type Payment = {
  id: string; kind: PayKind; period: string; branchCode: string; runId: string | null; employeeId: string | null; employeeCode: string | null;
  employeeName: string | null; partnerCode: string | null; reasonCode: string; payDate: string; amount: number; note: string; docKey: string; docNo: string;
  ledgerStatus: string; status: 'active' | 'cancelled'; cancelledReason: string | null; method?: 'bank' | 'cash';
  /** G13: lệnh chi đã chuyển giữ phiếu này — không huỷ lẻ, ghi "Ngân hàng trả về" ở NSU16. */
  orderNo?: string | null;
};
export type Due = {
  runId: string; period: string; branchCode: string; status: RunStatus;
  salary: { employeeId: string; employeeCode: string; net: number; manualAdvance: number; recordedAdvance: number; benefit?: number; paid: number; due: number }[];
  remit: { kind: RemitKind; label: string; total: number; paid: number; due: number }[];
  payments: Payment[];
};
// [2026-12-16 03:28 PM khanhtd] PHASE-044 — G04 / G05: đơn vị BHXH, BH phải nộp theo đơn vị × kỳ, phiếu nộp gộp, D02-LT (đóng góp)
// [2026-12-17 12:05 PM khanhtd] PHASE-044 — G14 / NT-NS-002: vùng lương tự khai, đợt trả lương, việc cần làm (đóng góp)
export type WageZone = { id: string; code: string; name: string; legalRegion: number; isActive: boolean; note: string; rowVersion: number; employees: number };
export type PayRound = { seq: number; label: string; payDay: number; monthOffset: 0 | 1; kind: 'advance' | 'salary' };
/** Mức nhắc: sap-han (còn ≤ N ngày) · qua-han · tra-lai (trả lương chậm từ 15 ngày, BLLĐ Điều 97). */
export type TodoLevel = 'sap-han' | 'qua-han' | 'tra-lai';
export type TodoItem = { key: string; kind: 'bh' | 'thue' | 'luong' | 'tk'; level: TodoLevel; title: string; detail: string; due: string; daysLeft: number; link: string };
export type InsUnit = { id: string; code: string; name: string; province: string; partnerCode: string; isActive: boolean; note: string; rowVersion: number; branchCodes: string[]; taxAuthority: string };
export type FundDue = { kind: 'bhxh' | 'bhyt' | 'bhtn'; label: string; total: number; paid: number; due: number };
export type BranchInsDue = { branchCode: string; runId: string | null; runStatus: string | null; posted: boolean; funds: FundDue[]; due: number };
/** Hạn nộp: con-han · sap-han (còn ≤ 5 ngày) · qua-han (quá hạn chưa nộp đủ) · da-nop. */
export type DeadlineState = 'da-nop' | 'con-han' | 'sap-han' | 'qua-han';
export type UnitDue = {
  unit: InsUnit; period: string; branches: BranchInsDue[]; funds: FundDue[]; total: number; paid: number; due: number;
  deadline: string; daysLeft: number; state: DeadlineState; notPosted: string[];
  /** G11: trạng thái đối chiếu C12-TS của đơn vị × kỳ (mismatch = chặn nộp). */
  c12?: { status: C12Status; funds: C12Fund[] };
};
// [2026-12-17 02:44 PM khanhtd] PHASE-044 — G11 / NT-NS-005: đối chiếu C12-TS (đóng góp)
export type C12Status = 'none' | 'matched' | 'accepted' | 'mismatch';
export type C12Fund = { kind: 'bhxh' | 'bhyt' | 'bhtn'; notice: number | null; payroll: number; diff: number | null };
export type C12Notice = { id: string; unitId: string; period: string; bhxh: number; bhyt: number; bhtn: number; closingDue: number | null; note: string;
  acceptedReason: string | null; acceptedBy: string | null; acceptedAt: string | null; updatedBy: string; updatedAt: string; rowVersion: number };
export type C12View = { unit: { id: string; code: string; name: string; branchCodes: string[] }; period: string; status: C12Status; funds: C12Fund[];
  notice: C12Notice | null; notPosted: string[]; ledger: { account: string; balance: number }[] | null; ledgerTotal?: number };
// [2026-12-17 03:06 PM khanhtd] PHASE-044 — G12 / NT-NS-006: trợ cấp BHXH trả thay lương (đóng góp)
export type BenefitKind = 'sickness' | 'maternity' | 'recovery';
export const BENEFIT_KIND: Record<BenefitKind, string> = { sickness: 'Ốm đau', maternity: 'Thai sản', recovery: 'Dưỡng sức phục hồi sức khoẻ' };
export type Benefit = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; branchCode: string; kind: BenefitKind; decisionNo: string; decisionDate: string;
  days: number | null; amount: number; payPeriod: string; note: string; status: 'active' | 'cancelled'; cancelledReason: string | null; runId: string | null;
  posted: boolean; ledgerVersion: number; updatedBy: string; updatedAt: string; rowVersion: number;
};
export const C12_STATUS: Record<C12Status, { label: string; style: { background: string; color: string } }> = {
  none: { label: 'Chưa nhập C12', style: { background: '#F3F4F6', color: '#374151' } },
  matched: { label: 'Khớp C12', style: { background: '#EAF6EF', color: '#165C35' } },
  accepted: { label: 'Lệch — đã chấp nhận', style: { background: '#FFF4DB', color: '#5C3B00' } },
  mismatch: { label: 'Lệch C12 — chặn nộp', style: { background: '#FDECEA', color: '#8C1D18' } },
};
export type InsRemit = {
  id: string; unitId: string; unitCode: string; unitName: string; partnerCode: string; period: string; payDate: string; docNo: string; amount: number;
  note: string; status: 'active' | 'cancelled'; cancelledReason: string | null; createdBy: string; createdAt: string;
  lines?: { id: string; kind: string; label: string; branchCode: string; runId: string; amount: number; docKey: string; ledgerStatus: string; status: string }[];
};
export type D02Row = {
  employeeId: string; employeeCode: string; employeeName: string; socialInsuranceNo: string | null; branchCode: string;
  kind: 'tang' | 'giam' | 'dieu-chinh'; reason: string; from: string; oldWage: number | null; newWage: number | null; contractNo: string;
};
// [2026-12-21 10:34 AM khanhtd] PHASE-044 — G04 / NT-NS-001: dòng theo cột mẫu D02-LT (đóng góp)
export type D02FormRow = {
  stt: number; employeeId: string; employeeCode: string; kind: D02Row['kind']; name: string; insNo: string; birthDate: string | null; jobTitle: string;
  wage: number | null; allowance: number | null; indefinite: boolean; fixedTerm: boolean; otherContract: boolean; effectiveOn: string | null;
  fromMonth: string; toMonth: string; note: string;
};
export const D02_KIND: Record<D02Row['kind'], string> = { tang: 'Tăng', giam: 'Giảm', 'dieu-chinh': 'Điều chỉnh mức đóng' };
export const DEADLINE: Record<DeadlineState, { label: string; style: { background: string; color: string } }> = {
  'da-nop': { label: 'Đã nộp đủ', style: { background: '#EAF6EF', color: '#165C35' } },
  'con-han': { label: 'Còn hạn', style: { background: '#F3F4F6', color: '#374151' } },
  'sap-han': { label: 'Sắp đến hạn', style: { background: '#FFF4DB', color: '#5C3B00' } },
  'qua-han': { label: 'Quá hạn', style: { background: '#FDECEA', color: '#8C1D18' } },
};
// [2026-12-16 01:56 PM khanhtd] PHASE-044 — G02: lệnh chi lương, bảng kê, gợi ý bảng kê (đóng góp)
export type PayMethod = 'bank' | 'cash';
export type OrderStatus = 'draft' | 'submitted' | 'approved' | 'transferred' | 'cancelled' | 'bounced';
/** `state` là trạng thái của luồng duyệt (approved1 = chờ duyệt cấp 2), `stateLabel` lấy từ máy chủ. */
export type OrderLine = { id: string; employeeId: string; employeeCode: string; employeeName: string; amount: number; method: PayMethod; cashNote: string | null; bankAccount: string | null; bankName: string | null; paymentId: string | null };
export type Order = {
  id: string; runId: string; period: string; branchCode: string; docNo: string; payDate: string; reasonCode: string; cashReasonCode: string | null; note: string;
  status: OrderStatus; state: string; stateLabel: string; total: number; lineCount: number; createdBy: string; createdAt: string;
  submittedAt: string | null; approved1By: string | null; approved1At: string | null; approvedBy: string | null; approvedAt: string | null;
  returnedReason: string | null; transferredBy: string | null; transferredAt: string | null; cancelledReason: string | null; version: number;
  /** G13: ngân hàng trả về; trả một phần thì lệnh tách (splitFrom = lệnh gốc), chi lại thì retryOf = lệnh bị trả. */
  splitFrom?: string | null; splitFromNo?: string | null; retryOf?: string | null; retryOfNo?: string | null;
  bouncedOn?: string | null; bouncedReason?: string | null; bouncedBy?: string | null; bouncedAt?: string | null;
  lines?: OrderLine[];
};
// [2026-12-17 02:07 PM khanhtd] PHASE-044 — G13 / NT-NS-004: lương treo — từng người của lệnh chi bị ngân hàng trả về, bảng lương chưa chi lại đủ (đóng góp)
export type HangingPay = {
  orderId: string; docNo: string; runId: string; period: string; branchCode: string; bouncedOn: string; reason: string; days: number;
  employeeId: string; employeeCode: string; employeeName: string; amount: number; due: number;
};
export type OrderSuggest = {
  runId: string; period: string; branchCode: string; payDate: string; openOrder: Order | null;
  lines: { employeeId: string; employeeCode: string; employeeName: string; bankAccount: string | null; bankName: string | null; net: number; advance: number; settlement: number; benefit?: number; paid: number; due: number; bankCheck: { code: string; title: string } | null }[];
};
/** Cài đặt của module (GET /cai-dat): tên ngắn → { khoá đầy đủ, giá trị }. Ghi qua PUT /api/v1/settings/values/:key (quyền settings:write). */
export type Settings = Record<string, { key: string; value: unknown }>;
/** Nhãn từng khoá cài đặt trên NSU09, theo nhóm. */
export const SETTING_GROUPS: { title: string; note: string; items: { name: string; label: string; hint: string; kind: 'reason' | 'partner' | 'levels' | 'mmdd' | 'otExempt' | 'days' | 'money' | 'hours' | 'ratio' | 'text' | 'accountSource' | 'holidays' }[] }[] = [
  // [2026-12-24 02:30 PM khanhtd] PHASE-044 — B12 §9.4b: nơi tạo tài khoản nhân viên; chữ là khoá i18n (màn dịch qua t()) (đóng góp)
  { title: 'nhan-su:tkwp.cd.title', note: 'nhan-su:tkwp.cd.note', items: [
    { name: 'accountSource', label: 'nhan-su:tkwp.cd.label', hint: 'nhan-su:tkwp.cd.hint', kind: 'accountSource' },
  ] },
  // [2026-12-24 04:30 PM khanhtd] PHASE-044 — E3 (kế toán chốt 24/12): ngày lễ, Tết của đơn vị — bỏ khi đếm ngày làm việc (đóng góp)
  { title: 'nhan-su:hol.title', note: 'nhan-su:hol.note', items: [
    { name: 'holidays', label: 'nhan-su:hol.label', hint: 'nhan-su:hol.hint', kind: 'holidays' },
  ] },
  // [2026-12-29 02:10 PM khanhtd] PHASE-044 — mốc cảnh báo đỏ giờ làm thêm trong tháng (đóng góp)
  { title: 'nhan-su:otw.title', note: 'nhan-su:otw.note', items: [
    { name: 'otWarnHours', label: 'nhan-su:otw.label', hint: 'nhan-su:otw.hint', kind: 'hours' },
    { name: 'compRatio', label: 'nhan-su:nb.cd.label', hint: 'nhan-su:nb.cd.hint', kind: 'ratio' },
  ] },
  // [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03: số ngày chặn chi chuyển khoản sau khi đổi số tài khoản (đóng góp)
  // [2026-12-17 12:05 PM khanhtd] PHASE-044 — G14 / NT-NS-002: số ngày nhắc trước hạn (đóng góp)
  { title: 'Nhắc hạn', note: 'Việc chưa xong (nộp BH, tờ khai 05/KK-TNCN, các đợt trả lương khai bên dưới) hiện ở khối "Việc cần làm" và gửi chuông mỗi sáng khi còn ≤ số ngày này tới hạn, khi quá hạn, và khi trả lương chậm từ 15 ngày (phải trả lãi).', items: [
    { name: 'remindDays', label: 'Số ngày nhắc trước hạn', hint: 'Số nguyên 0–30; trống = 5 (hạn 31 → nhắc từ ngày 26); 0 = chỉ nhắc khi tới / quá hạn', kind: 'days' },
  ] },
  { title: 'Chi lương chuyển khoản', note: 'Đổi số tài khoản nhận lương phải được người khác duyệt (NSU02). Phải đổi trước ngày chi ít nhất số ngày làm việc này mới chi chuyển khoản được (tạm ứng, chi lương); tiền mặt không kiểm.', items: [
    { name: 'bankHoldDays', label: 'Đổi số tài khoản trước ngày chi (ngày làm việc)', hint: 'Số nguyên 0–30; trống = 1 (đổi thứ bảy → chi chuyển khoản được từ thứ hai; chủ nhật không tính); 0 = không chặn', kind: 'days' },
  ] },
  // [2026-12-21 08:29 PM khanhtd] PHASE-044 — kế toán trả lời 21/12: trần tạm ứng (đóng góp)
  { title: 'Tạm ứng lương', note: 'Tạm ứng không vượt lương của những ngày đã làm, và không vượt mức dưới đây.', items: [
    { name: 'advanceMax', label: 'Tạm ứng tối đa mỗi người mỗi kỳ (đồng)', hint: 'Trống = 5000000; 0 = không giới hạn theo số tiền', kind: 'money' }, // library-ok: mức tạm ứng tối đa của đơn vị (kế toán chốt 21/12/2026), không phải ngưỡng thanh toán không tiền mặt
  ] },
  // [2026-12-16 08:49 AM khanhtd] PHASE-044 — Q044-6 kế toán trưởng chốt 2026-12-16: chỉ miễn thuế phần tiền làm thêm trả cao hơn giờ thường (đóng góp)
  { title: 'Thuế TNCN', note: 'Miễn thuế tiền làm thêm giờ, làm đêm chỉ cho giờ trong giới hạn của Bộ luật Lao động. Đổi cài đặt chỉ áp cho lần tính sau; bảng đã tính giữ cách cũ (ghi trên bảng).', items: [
    { name: 'pitOtExempt', label: 'Miễn thuế tiền làm thêm', hint: 'Mặc định: chỉ phần trả cao hơn giờ thường (kế toán trưởng chốt 16/12/2026)', kind: 'otExempt' },
  ] },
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
  // [2026-12-18 12:11 PM khanhtd] PHASE-044 — G21 / NT-NS-011: nhóm chi cộng tác viên, thuê ngoài (đóng góp)
  { title: 'Chi cộng tác viên, thuê ngoài (loại journal)', note: 'Bảng chi cộng tác viên (NSU19) ghi sổ mỗi người một phiếu: dòng chi phí theo lý do chi phí, dòng thuế khấu trừ 10% / 20% theo lý do thuế (đối tượng = cơ quan thuế).', items: [
    { name: 'reasonContractor', label: 'Chi phí cộng tác viên, thuê ngoài', hint: 'Nợ 641 / 642 (chi phí dịch vụ thuê ngoài) / Có 33411 — dùng khi bảng chi không chọn lý do riêng', kind: 'reason' },
    { name: 'reasonContractorPit', label: 'Thuế TNCN khấu trừ khi chi cộng tác viên', hint: 'Nợ 33411 / Có 3335; trống = dùng lý do thuế TNCN trên thưởng', kind: 'reason' },
  ] },
  // [2026-12-18 03:43 PM khanhtd] PHASE-044 — G19 / NT-NS-013: nhóm chia chi phí nhân viên luân chuyển (đóng góp)
  { title: 'Chia chi phí nhân viên luân chuyển (loại journal)', note: 'Ghi sổ bảng lương tháng: phần chi phí lương (thu nhập + BH doanh nghiệp đóng) theo giờ công ở cửa hàng được hỗ trợ (ngày HT) chuyển sang cửa hàng đó bằng một cặp phiếu kế toán; đối tượng là chi nhánh kia (mã CN-<mã chi nhánh>).', items: [
    { name: 'costSplitMinHours', label: 'Số giờ hỗ trợ tối thiểu trong tháng', hint: 'Mỗi cửa hàng tính riêng; dưới mức này thì không chia. Trống = 4; 0 = luôn chia', kind: 'hours' },
    { name: 'reasonCostSplitOut', label: 'Chuyển chi phí lương đi (ở cửa hàng nhà)', hint: 'Nợ 13681 phải thu nội bộ / Có 641 chi phí lương', kind: 'reason' },
    { name: 'reasonCostSplitIn', label: 'Nhận chi phí lương về (ở cửa hàng được hỗ trợ)', hint: 'Nợ 641 chi phí lương / Có 33681 phải trả nội bộ', kind: 'reason' },
    { name: 'reasonCostSplitInsOut', label: 'Chuyển phần BH doanh nghiệp đóng đi (ở cửa hàng nhà)', hint: 'Nợ 13681 phải thu nội bộ / Có 64112 chi phí BH', kind: 'reason' },
    { name: 'reasonCostSplitInsIn', label: 'Nhận phần BH doanh nghiệp đóng về (ở cửa hàng được hỗ trợ)', hint: 'Nợ 64112 chi phí BH / Có 33681 phải trả nội bộ', kind: 'reason' },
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
  // [2026-12-17 03:05 PM khanhtd] PHASE-044 — G12 / NT-NS-006: nhóm trợ cấp BHXH trả thay lương (đóng góp)
  { title: 'Trợ cấp BHXH trả thay lương (loại journal)', note: 'Trợ cấp ốm đau, thai sản, dưỡng sức nhập ở Nộp BH theo đơn vị BHXH (NSU17, thẻ Trả thay lương); ghi sổ bảng lương tháng của kỳ trả thì mỗi dòng một phiếu theo lý do này, đối tượng = Cơ quan BHXH. Không vào chi phí. Tiền BHXH chuyển về lập phiếu thu ở Quỹ.', items: [
    { name: 'reasonBhxhBenefit', label: 'Trợ cấp BHXH trả thay lương', hint: 'Nợ 3383 / Có 33411', kind: 'reason' },
  ] },
  // [2026-12-18 08:46 AM khanhtd] PHASE-044 — G16 / NT-NS-008: nhóm chứng từ khấu trừ thuế TNCN — ký hiệu, tổ chức trả thu nhập (tạm, tới khi đọc được hồ sơ sổ — obs-0007) (đóng góp)
  { title: 'Chứng từ khấu trừ thuế TNCN', note: 'Lập ở Thuế TNCN (NSU11, thẻ Chứng từ khấu trừ). Số chứng từ tăng liên tục theo ký hiệu; đổi ký hiệu thì đánh số lại từ 1. Tên, MST, địa chỉ in ở phần tổ chức trả thu nhập — tạm khai ở đây tới khi phần mềm đọc được hồ sơ của sổ; mỗi chứng từ lưu lại thông tin lúc lập.', items: [
    { name: 'pitCertSymbol', label: 'Ký hiệu chứng từ', hint: 'Vd CT/27E; trống thì chưa lập được chứng từ', kind: 'text' },
    { name: 'payerName', label: 'Tên tổ chức trả thu nhập', hint: 'Bắt buộc để lập chứng từ', kind: 'text' },
    { name: 'payerTaxCode', label: 'MST tổ chức trả thu nhập', hint: 'Bắt buộc để lập chứng từ', kind: 'text' },
    { name: 'payerAddress', label: 'Địa chỉ tổ chức trả thu nhập', hint: 'Được để trống', kind: 'text' },
  ] },
  // [2026-12-18 08:35 PM khanhtd] PHASE-044 — G09 / NT-NS-015: tỉnh trụ sở cho phụ lục phân bổ thuế 05-1/PBT (đóng góp)
  { title: 'Tờ khai 05/KK-TNCN — chi nhánh khác tỉnh', note: 'Tỉnh của từng chi nhánh lấy theo đơn vị BHXH chi nhánh thuộc (NSU17). Chi nhánh khác tỉnh trụ sở thì thuế đã khấu trừ trên bảng của chi nhánh đó kê ở phụ lục 05-1/PBT-KK-TNCN. Đơn vị một tỉnh để trống.', items: [
    { name: 'taxHqProvince', label: 'Tỉnh / thành của trụ sở', hint: 'Vd Hà Nội; bắt buộc khi chi nhánh có thuế ở từ hai tỉnh', kind: 'text' },
  ] },
  // [2026-12-21 08:29 PM khanhtd] PHASE-044 — G08: tài khoản để nhắc lệch 3335 (đóng góp)
  { title: 'Đối chiếu thuế TNCN với sổ', note: 'Quý đã nộp tờ khai mà phát sinh Có của tài khoản này trên sổ khác chỉ tiêu [42] đã khai thì hiện ở khối "Việc cần làm".', items: [
    { name: 'pitAccount', label: 'Tài khoản thuế TNCN phải nộp', hint: 'Vd 3335; trống = không nhắc', kind: 'text' },
  ] },
  // [2026-12-18 09:58 AM khanhtd] PHASE-044 — G24 / NT-NS-010: nhóm tài khoản doanh thu cho báo cáo chi phí nhân sự / doanh thu (đóng góp)
  { title: 'Báo cáo chi phí nhân sự / doanh thu', note: 'Báo cáo nhân sự – lương (NSU18, thẻ Chi phí nhân sự) đọc doanh thu thuần từ sổ: phát sinh Có của tài khoản doanh thu trừ phát sinh Nợ của tài khoản giảm trừ, theo chi nhánh × tháng. Mã khớp theo tiền tố (511 gồm 5111, 5112…). Trống thì báo cáo chỉ có chi phí.', items: [
    { name: 'revenueAccounts', label: 'Tài khoản doanh thu', hint: 'Vd 511; nhiều mã cách nhau dấu phẩy', kind: 'text' },
    { name: 'revenueDeductionAccounts', label: 'Tài khoản giảm trừ doanh thu', hint: 'Vd 521; trống nếu ghi giảm trừ thẳng vào tài khoản doanh thu', kind: 'text' },
  ] },
  { title: 'Duyệt bảng lương', note: 'Người tính và người gửi duyệt không được duyệt; hai cấp thì hai người duyệt khác nhau.', items: [
    { name: 'approvalLevels', label: 'Số cấp duyệt', hint: '1 = một người duyệt; 2 = hai người duyệt khác nhau', kind: 'levels' },
  ] },
  { title: 'Cơ quan nhận khoản phải nộp', note: 'Mã ở danh mục đối tượng (phải có sẵn). Gắn vào dòng Có 338x / 3335 của bảng lương và phiếu nộp.', items: [
    { name: 'remitInsurance', label: 'Cơ quan BHXH', hint: 'Nhận BHXH, BHYT, BHTN', kind: 'partner' },
    { name: 'remitUnion', label: 'Công đoàn', hint: 'Nhận KPCĐ', kind: 'partner' },
    { name: 'remitUnionFee', label: 'Nơi nhận đoàn phí', hint: 'Trống = cùng nơi nhận KPCĐ', kind: 'partner' },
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
    { name: 'reasonPayKpcd', label: 'Nộp KPCĐ', hint: 'Nợ 3382 / Có 1121', kind: 'reason' },
    { name: 'reasonPayUnionFee', label: 'Nộp đoàn phí', hint: 'Nợ 3382 / Có 1121 — khai riêng, không dùng chung với KPCĐ', kind: 'reason' },
    { name: 'reasonPayPit', label: 'Nộp thuế TNCN', hint: 'Nợ 3335 / Có 1121', kind: 'reason' },
  ] },
];

// ── Chấm công, đơn từ (B6) ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** Mã công theo bảng 2.3 của bản mô tả nghiệp vụ; N = nghỉ hằng tuần. */
// [2026-12-29 04:27 PM khanhtd] PHASE-044 — NB nghỉ bù; đơn Nghỉ bù; cách tính đơn làm thêm (đóng góp)
// [2026-12-30 09:19 AM khanhtd] PHASE-044 — G làm theo giờ (đóng góp)
export type DayCode = 'X' | 'X/2' | 'P' | 'L' | 'R' | 'HT' | 'RO' | 'Ô' | 'TS' | 'V' | 'N' | 'NB' | 'G';
export type HalfCode = Exclude<DayCode, 'X/2' | 'L' | 'TS' | 'N' | 'G'>;
export const DAY_CODE: Record<DayCode, string> = {
  X: 'Làm việc đủ ca', 'X/2': 'Làm nửa ca', P: 'Nghỉ phép năm', L: 'Nghỉ lễ, tết', R: 'Việc riêng có lương', HT: 'Hỗ trợ cửa hàng khác',
  RO: 'Nghỉ không lương', 'Ô': 'Nghỉ ốm có chứng từ', TS: 'Nghỉ thai sản', V: 'Vắng không phép', N: 'Nghỉ hằng tuần', NB: 'Nghỉ bù', G: 'Làm theo giờ',
};
export const HALF_CODES: HalfCode[] = ['X', 'P', 'R', 'HT', 'RO', 'Ô', 'V', 'NB'];
export const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export type TsStatus = 'open' | 'closed' | 'cancelled';
export const TS_STATUS: Record<TsStatus, string> = { open: 'Đang chấm', closed: 'Đã chốt', cancelled: 'Đã huỷ' };
export type TsDay = {
  id: string; date: string; code: DayCode; halfCode: HalfCode | null; shiftCode: string | null; otHours: number; nightHours: number; otNightHours: number;
  source: 'auto' | 'manual' | 'request' | 'pos'; requestId: string | null; note: string;
  /** G19: cửa hàng được hỗ trợ của ngày / nửa ngày HT; trống = tính về chi nhánh của bảng công. */
  supportBranch: string | null;
  /** Giờ làm của ngày G (làm theo giờ). */
  workHours?: number;
};
export type Attendance = {
  paidDays: number; unpaidDays: number; annualDays: number; sickDays: number; maternityDays: number; holidayDays: number; otWeekday: number; otWeekend: number; otHoliday: number; nightHours: number; otNightHours: number;
};
export type TsEmployee = {
  employeeId: string; employeeCode: string; employeeName: string; fromDate: string | null; toDate: string | null; inStaff: boolean; days: TsDay[]; summary: Attendance;
  /** Tổng giờ làm thêm tháng và cờ vượt mốc cảnh báo (NSU09) — chỉ có ở chi tiết bảng công. */
  otHours?: number; otOver?: boolean; compOtHours?: number;
};
export type Timesheet = {
  id: string; period: string; branchCode: string; standardDays: number; weeklyOff: number[]; holidays: string[]; status: TsStatus; note: string;
  closedBy: string | null; closedAt: string | null; reopenedReason: string | null; cancelledReason: string | null; version: number;
  dates?: string[]; pendingRequests?: number; staffChanged?: boolean; employees?: TsEmployee[];
  otWarnHours?: number; otOverCount?: number;
};
export type Shift = { id: string; code: string; name: string; startTime: string; endTime: string; breakMinutes: number; workHours: number; nightHours: number; isActive: boolean; version: number };
export type LeaveKind = 'annual' | 'paid' | 'unpaid' | 'sick' | 'maternity' | 'support' | 'ot' | 'forgot_punch' | 'comp';
export const LEAVE_KIND: Record<LeaveKind, string> = {
  annual: 'Nghỉ phép năm (P)', paid: 'Nghỉ việc riêng có lương (R)', unpaid: 'Nghỉ không lương (RO)', sick: 'Nghỉ ốm có chứng từ (Ô)', maternity: 'Nghỉ thai sản (TS)',
  support: 'Hỗ trợ cửa hàng khác (HT)', ot: 'Làm thêm giờ', forgot_punch: 'Quên chấm công (X)', comp: 'Nghỉ bù (NB)',
};
export type ReqStatus = 'submitted' | 'approved' | 'rejected' | 'cancelled';
export const REQ_STATUS: Record<ReqStatus, string> = { submitted: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối', cancelled: 'Đã huỷ' };
export type LeaveRequest = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; branchCode: string; kind: LeaveKind; fromDate: string; toDate: string;
  halfDay: boolean; hours: number; nightHours: number; reason: string; status: ReqStatus; decidedBy: string | null; decidedAt: string | null;
  decidedNote: string | null; version: number; createdBy: string;
  /** G19: đơn hỗ trợ cửa hàng khác — cửa hàng được hỗ trợ. */
  supportBranch: string | null;
  /** Đơn làm thêm đã duyệt: pay tính tiền theo giờ, comp tính nghỉ bù; giờ nghỉ bù cộng (làm thêm) / trừ (đơn Nghỉ bù). */
  otMode?: 'pay' | 'comp' | null; compHours?: number;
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
// [2026-12-18 12:11 PM khanhtd] PHASE-044 — G21 / NT-NS-011: bảng chi cộng tác viên — dòng như đợt thưởng (số chi trước thuế), không trích trước (đóng góp)
export type CtvRun = Omit<BonusRun, 'accrual'> & { reasonCode: string | null };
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
// [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 (S044-21): kiểu tờ khai 05/KK-TNCN (đóng góp)
export type PitFigureKey = 'c15' | 'c16' | 'c17' | 'c18' | 'c19' | 'c20' | 'c21' | 'c22' | 'c23' | 'c24' | 'c29' | 'c30' | 'c31' | 'c32' | 'c33' | 'c34' | 'c35' | 'c36' | 'c42' | 'c43' | 'c44' | 'c45';
export type PitFigures = Record<PitFigureKey, number>;
export type PitDeclaration = {
  id: string; period: string; seq: number; figures: PitFigures; submittedDate: string; note: string; status: 'submitted' | 'cancelled';
  cancelledReason: string | null; createdBy: string; createdAt: string; updatedBy: string; rowVersion: number; hasAnnexes?: boolean;
};
export type PitDeclView = {
  period: string; from: string; to: string; figures: PitFigures; paid: number; findings: Finding[]; deadline: string; daysLeft: number; state: DeadlineState;
  history: PitDeclaration[]; next: { seq: number; kind: 'lan-dau' | 'bo-sung' }; changed: PitFigureKey[];
  opening?: PitOpening | null; openings?: PitOpening[]; khbs?: { key: PitFigureKey; label: string; declared: number; now: number; diff: number }[];
  // [2026-12-18 08:39 PM khanhtd] PHASE-044 — G09 / NT-NS-015: chỉ tiêu [14] và phụ lục 05-1/PBT-KK-TNCN (đóng góp)
  changedAllocation?: string[]; hqProvince?: string; allocation?: { rows: PitAllocationRow[]; hqPit: number; c14: boolean; form?: PbtRow[] };
};
// [2026-12-21 10:34 AM khanhtd] PHASE-044 — G09 / NT-NS-015: dòng phụ lục 05-1/PBT-KK-TNCN đủ cột (đóng góp)
export type PbtRow = {
  stt: number; hq: boolean; branchCode: string; name: string; taxCode: string; province: string; taxAuthority: string;
  c10: number; c11: number; c12: number; c13: number; c14: number;
};
export type PitAllocationRow = { branchCode: string; name: string; taxCode: string; province: string; taxAuthority: string; pit: number };
// [2026-12-18 08:24 AM khanhtd] PHASE-044 — G10 / NT-NS-007: lần mở khai bổ sung, đối chiếu 3335 (đóng góp)
export type PitOpening = {
  id: string; period: string; declarationId: string; reason: string; status: 'open' | 'filed' | 'closed'; filedDeclarationId: string | null;
  closedReason: string | null; openedBy: string; openedAt: string; closedBy: string | null; closedAt: string | null; rowVersion: number;
};
// [2026-12-21 01:47 PM khanhtd] PHASE-044 — G12 / NT-NS-006: đối chiếu tiền BHXH chuyển về (đóng góp)
export type BenefitReconMonth = { month: string; received: number; paid: number; diff: number; running: number };
export type BenefitReceipt = { entryId: string; docNo: string; postingDate: string; partnerName: string; account: string; description: string; amount: number };
export type BenefitRecon = {
  from: string; to: string; account: string | null; months: BenefitReconMonth[]; receipts: BenefitReceipt[]; received: number | null; paid: number; pending: number; diff: number | null;
};
export type Pit3335Check = { key: string; label: string; left: number; right: number | null; state: 'match' | 'mismatch' | 'na' };
export type Pit3335 = {
  period: string; from: string; to: string; withheld: number; declared: number | null; declaredSeq: number | null; paid: number;
  ledger: { account: string; credit: number; debit: number; closing: number } | null; checks: Pit3335Check[]; matched: boolean;
};
// [2026-12-18 08:46 AM khanhtd] PHASE-044 — G16 / NT-NS-008: chứng từ khấu trừ thuế TNCN (đóng góp)
export type PitCertFigures = { taxable: number; insurance: number; deductions: number; assessable: number; pit: number };
export type PitCert = {
  id: string; employeeId: string; year: number; fromMonth: number; toMonth: number; symbol: string; number: number; no: string; issueDate: string;
  snapshot: {
    payer: { name: string; taxCode: string; address: string };
    employee: { code: string; name: string; taxCode: string | null; idNumber: string | null; resident: boolean };
    figures: PitCertFigures; sources: { runId: string; period: string; kind: 'salary' | 'bonus'; pit: number }[];
  };
  status: 'active' | 'cancelled'; replacesId: string | null; replacesNo: string | null; cancelledReason: string | null; cancelledAt: string | null;
  createdBy: string; createdAt: string; version: number; changed: (keyof PitCertFigures)[] | null; stale: boolean;
};
export const PIT_CERT_FIGURE: Record<keyof PitCertFigures, string> = {
  taxable: 'Tổng thu nhập chịu thuế', insurance: 'BH bắt buộc người lao động đóng', deductions: 'Tổng giảm trừ (gia cảnh + BH)', assessable: 'Thu nhập tính thuế', pit: 'Số thuế đã khấu trừ',
};
/** Dòng hiển thị tờ khai 05/KK: chỉ tiêu tổng, cột cư trú / không cư trú (null = không tách), cột cộng. Thứ tự theo mẫu TT 89/2026. */
export const PIT_ROWS: { no: string; label: string; res: PitFigureKey | null; non: PitFigureKey | null; total: PitFigureKey; count?: boolean; note?: string }[] = [
  { no: '[15]', label: 'Tổng số người lao động', res: null, non: null, total: 'c15', count: true },
  { no: '[16]', label: 'Trong đó: cá nhân cư trú có hợp đồng lao động', res: 'c16', non: null, total: 'c16', count: true },
  { no: '[17]–[19]', label: 'Số cá nhân đã khấu trừ thuế', res: 'c18', non: 'c19', total: 'c17', count: true },
  { no: '[20]–[22]', label: 'Tổng thu nhập chịu thuế đã trả cho cá nhân', res: 'c21', non: 'c22', total: 'c20' },
  { no: '[23]', label: 'Phí bảo hiểm nhân thọ / không bắt buộc của DN bảo hiểm nước ngoài', res: null, non: null, total: 'c23', note: 'chưa có dữ liệu nguồn' },
  { no: '[24]', label: 'Thu nhập được miễn (làm thêm, làm đêm cao hơn giờ thường)', res: null, non: null, total: 'c24', note: '[25]–[28] chưa phân loại' },
  { no: '[29]–[31]', label: 'Thu nhập chịu thuế thuộc diện khấu trừ', res: 'c30', non: 'c31', total: 'c29' },
  { no: '[32]–[34]', label: 'Thu nhập tính thuế', res: 'c33', non: 'c34', total: 'c32' },
  { no: '[35]', label: 'Thuế TNCN khấu trừ phát sinh trong kỳ', res: null, non: null, total: 'c35' },
  { no: '[36]', label: 'Thuế được miễn', res: null, non: null, total: 'c36', note: 'chưa có cờ miễn' },
  { no: '[42]–[44]', label: 'Tổng thuế TNCN đã khấu trừ', res: 'c43', non: 'c44', total: 'c42' },
  { no: '[45]', label: 'Thuế trên phí bảo hiểm nước ngoài', res: null, non: null, total: 'c45', note: 'chưa có dữ liệu nguồn' },
];

// [2026-12-18 09:03 PM khanhtd] PHASE-044 — G18 / NT-NS-012: tờ khai quyết toán năm 05/QTT-TNCN (ánh xạ đề xuất, chờ kế toán xác nhận) (đóng góp)
export type QttKey = 'c15' | 'c16' | 'c17' | 'c18' | 'c19' | 'c20' | 'c21' | 'c22' | 'c23' | 'c24' | 'c25' | 'c26' | 'c27' | 'c28' | 'c29' | 'c30' | 'c31' | 'c32'
  | 'c33' | 'c34' | 'c35' | 'c36' | 'c37' | 'c38' | 'c39' | 'c40' | 'c41' | 'c42' | 'c43' | 'c44' | 'c45';
// [2026-12-21 10:34 AM khanhtd] PHASE-044 — G18 / NT-NS-012: phụ lục 05-1, 05-2, 05-3/BK-QTT-TNCN; `cNN` = chỉ tiêu [NN] của phụ lục, null = lương bảo mật bị che (đóng góp)
type AnnexHead = { employeeId: string; stt: number; code: string; c07: string; c08: string; c09: string; masked?: boolean };
export type Annex1Row = AnnexHead & {
  c10: boolean; c12: number | null; c15: number; c16: number | null; c18: number | null; c20: number | null; c21: number | null;
  c22: number | null; c23: number | null; c24: number | null; small: boolean;
};
export type Annex2Row = AnnexHead & { c10: boolean; c11: number | null; c15: number | null; c20: number | null };
export type Annex3Row = {
  employeeId: string; stt: number; c07: string; c08: string; c09: string; c10: string | null; c11: string; c12: string; c13: string; c14: string; c15: string; c16: string;
};
export type ExemptRow = AnnexHead & { amount: number | null };
export type QttAnnexes = {
  year: number; filed: { id: string; seq: number; submittedDate: string; status: 'submitted' | 'cancelled' } | null; a1: Annex1Row[]; a2: Annex2Row[]; a3: Annex3Row[]; exempt: ExemptRow[]; findings: Finding[];
  checks: { key: string; label: string; left: number; right: number; ok: boolean }[];
};
export type QttView = {
  year: number; period: string; from: string; to: string; figures: Record<QttKey, number>; findings: Finding[];
  quarters: { period: string; declared: number | null; now: number }[]; small: { people: number; amount: number };
  deadline: string; daysLeft: number; state: DeadlineState; history: PitDeclaration[]; next: { seq: number; kind: 'lan-dau' | 'bo-sung' }; changed: QttKey[];
  opening?: PitOpening | null; openings?: PitOpening[];
};
export const QTT_ROWS: { no: string; label: string; res: QttKey | null; non: QttKey | null; total: QttKey; count?: boolean; note?: string }[] = [
  { no: '[15]', label: 'Tổng số người lao động', res: null, non: null, total: 'c15', count: true },
  { no: '[16]', label: 'Trong đó: cá nhân cư trú có hợp đồng lao động', res: 'c16', non: null, total: 'c16', count: true },
  { no: '[17]–[19]', label: 'Tổng số cá nhân đã khấu trừ thuế', res: 'c18', non: 'c19', total: 'c17', count: true },
  { no: '[20]', label: 'Cá nhân được miễn, giảm theo Hiệp định tránh đánh thuế hai lần', res: null, non: null, total: 'c20', count: true, note: 'chưa có dữ liệu nguồn' },
  { no: '[21]', label: 'Tổng số cá nhân giảm trừ gia cảnh', res: 'c21', non: null, total: 'c21', count: true },
  { no: '[22]–[24]', label: 'Tổng thu nhập chịu thuế trả cho cá nhân', res: 'c23', non: 'c24', total: 'c22' },
  { no: '[25]', label: 'Phí bảo hiểm nhân thọ / không bắt buộc của DN bảo hiểm nước ngoài', res: null, non: null, total: 'c25', note: 'chưa có dữ liệu nguồn' },
  { no: '[26]–[29]', label: 'Thu nhập được miễn (dầu khí; khoa học, công nghệ, đổi mới sáng tạo; chuyên gia khởi nghiệp)', res: null, non: null, total: 'c26', note: 'chưa có loại thu nhập này' },
  { no: '[30]–[32]', label: 'Thu nhập chịu thuế thuộc diện phải khấu trừ', res: 'c31', non: 'c32', total: 'c30' },
  { no: '[33]–[35]', label: 'Tổng số thuế TNCN đã khấu trừ', res: 'c34', non: 'c35', total: 'c33' },
  { no: '[36]', label: 'Trong đó: thuế trên phí bảo hiểm của DN bảo hiểm nước ngoài', res: null, non: null, total: 'c36', note: 'chưa có dữ liệu nguồn' },
  { no: '[37]', label: 'Số cá nhân uỷ quyền quyết toán thay', res: null, non: null, total: 'c37', count: true },
  { no: '[38]', label: 'Tổng số thuế đã khấu trừ (người uỷ quyền)', res: null, non: null, total: 'c38' },
  { no: '[39]', label: 'Trong đó: đã khấu trừ tại tổ chức trước khi điều chuyển', res: null, non: null, total: 'c39', note: 'không có điều chuyển' },
  { no: '[40]', label: 'Tổng số thuế phải nộp', res: null, non: null, total: 'c40' },
  { no: '[41]', label: 'Thuế được miễn do còn phải nộp từ 50.000 đ trở xuống', res: null, non: null, total: 'c41', note: 'chưa tự miễn — xem dòng chỉ báo' },
  { no: '[42]–[43]', label: 'Thuế được miễn của nhân lực công nghệ số / công nghệ cao', res: null, non: null, total: 'c42', note: 'chưa có dữ liệu nguồn' },
  { no: '[44]', label: 'Tổng số thuế còn phải nộp', res: null, non: null, total: 'c44' },
  { no: '[45]', label: 'Tổng số thuế nộp thừa', res: null, non: null, total: 'c45' },
];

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
