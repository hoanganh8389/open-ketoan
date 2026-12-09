/** Kiểu, hằng, hàm nhỏ dùng chung các màn nhân sự (B1). */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): dùng chung màn nhân sự (đóng góp)
export const M = '/api/v1/m/nhan-su';
export const P = {
  nvXem: 'nhan-su:nhan-vien-xem', nvLap: 'nhan-su:nhan-vien-lap', nvSua: 'nhan-su:nhan-vien-sua',
  hdXem: 'nhan-su:hop-dong-xem', hdLap: 'nhan-su:hop-dong-lap', hdDuyet: 'nhan-su:hop-dong-duyet', hdHuy: 'nhan-su:hop-dong-huy',
} as const;

export type Dependent = { fullName: string; relation: string; idNumber: string | null; taxCode: string | null; fromMonth: string; toMonth: string | null };
export type EmpStatus = 'probation' | 'official' | 'left';
export type Employee = {
  id: string; code: string; fullName: string; branchCode: string; hireDate: string; wageRegion: number; idNumber: string | null;
  personalTaxCode: string | null; socialInsuranceNo: string | null; bankAccount: string | null; bankName: string | null; status: EmpStatus;
  isActive: boolean; note: string; version: number; dependents?: Dependent[]; contracts?: Contract[];
};
export type Kind = 'probation' | 'fixed_term' | 'indefinite';
export type CStatus = 'draft' | 'running' | 'terminated' | 'cancelled';
export type Contract = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; branchCode: string; contractNo: string; kind: Kind;
  probationLevel: string | null; startDate: string; endDate: string | null; baseSalary: number; insured: boolean; status: CStatus; note: string;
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
