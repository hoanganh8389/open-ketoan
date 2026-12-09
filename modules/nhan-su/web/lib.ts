/** Kiểu, hằng, hàm nhỏ dùng chung các màn nhân sự (B1). */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): dùng chung màn nhân sự (đóng góp)
// [2026-12-09 11:50 AM khanhtd] PHASE-044 — B2 (S044-4): kiểu bảng lương, quyền bảng lương, trường đoàn viên / cư trú / phụ cấp tính BHXH (đóng góp)
export const M = '/api/v1/m/nhan-su';
export const P = {
  nvXem: 'nhan-su:nhan-vien-xem', nvLap: 'nhan-su:nhan-vien-lap', nvSua: 'nhan-su:nhan-vien-sua',
  hdXem: 'nhan-su:hop-dong-xem', hdLap: 'nhan-su:hop-dong-lap', hdDuyet: 'nhan-su:hop-dong-duyet', hdHuy: 'nhan-su:hop-dong-huy',
  blXem: 'nhan-su:bang-luong-xem', blLap: 'nhan-su:bang-luong-lap', blHuy: 'nhan-su:bang-luong-huy',
} as const;

export type Dependent = { fullName: string; relation: string; idNumber: string | null; taxCode: string | null; fromMonth: string; toMonth: string | null };
export type EmpStatus = 'probation' | 'official' | 'left';
export type Employee = {
  id: string; code: string; fullName: string; branchCode: string; hireDate: string; wageRegion: number; idNumber: string | null;
  personalTaxCode: string | null; socialInsuranceNo: string | null; bankAccount: string | null; bankName: string | null; status: EmpStatus;
  isActive: boolean; note: string; version: number; dependents?: Dependent[]; contracts?: Contract[]; unionMember?: boolean; taxResident?: boolean;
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

// ── Bảng lương (B2) ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Tax = 'taxable' | 'meal' | 'exempt';
export type PayItem = { code: string; label: string; amount: number; tax: Tax };
export type Policy = { unionFeePct: number; unionFeeCapPctOfBaseRef: number; noContribDays: number; mealExemptMax: number | null; recoveryMaxPct: number };
export type LineInput = {
  employeeId: string; paidDays: number; unpaidDays: number; otWeekday: number; otWeekend: number; otHoliday: number; nightHours: number; otNightHours: number;
  items: PayItem[]; advance: number; recovery: number; otherDeductions: number;
};
export type PayResult = {
  earnings: { code: string; label: string; amount: number }[]; gross: number; hourRate: number;
  insSalary: { bhxh: number; bhtn: number; contributes: boolean };
  employeeIns: { total: number; bhxh: number; bhyt: number; bhtn: number }; employerIns: { total: number; bhxh: number; bhyt: number; bhtn: number; kpcd: number };
  unionFee: number; exempt: { meal: number; ot: number }; taxableIncome: number; deductions: { self: number; dependents: number; insurance: number };
  assessable: number; pit: number; net: number; advance: number; transfer: number; employerCost: number;
};
export type PayLine = { id: string; employeeId: string; employeeCode: string; employeeName: string; contractNo: string; inputs: LineInput; result: PayResult; warnings: Finding[] };
export type Totals = { count: number; gross: number; employeeIns: number; employerIns: number; unionFee: number; pit: number; net: number; advance: number; transfer: number; employerCost: number };
export type Run = {
  id: string; period: string; branchCode: string; standardDays: number; policy: Policy; status: 'draft' | 'cancelled'; note: string; version: number;
  totals: Totals | Record<string, never>; cancelledReason: string | null; updatedAt: string | null;
  params: { library?: string; libraryVersion?: string; at?: string; params?: Record<string, number> };
  lines?: PayLine[];
};
export const RUN_STATUS: Record<Run['status'], string> = { draft: 'Tính thử (nháp)', cancelled: 'Đã huỷ' };
/** Khoản nhập nhanh trên màn (máy chủ nhận danh sách khoản tuỳ ý). */
export const QUICK_ITEMS: { code: string; label: string; tax: Tax }[] = [
  { code: 'NANG_SUAT', label: 'Năng suất, hoa hồng', tax: 'taxable' },
  { code: 'AN_CA', label: 'Tiền ăn giữa ca', tax: 'meal' },
  { code: 'PHU_CAP_KHAC', label: 'Phụ cấp khác, thưởng', tax: 'taxable' },
];
