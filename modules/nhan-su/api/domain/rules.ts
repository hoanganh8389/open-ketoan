/**
 * Luật thuần của module nhan-su (B1): kiểm hồ sơ nhân viên, người phụ thuộc, hợp đồng lao động. Không đọc CSDL, không đọc thư viện:
 * mọi tham số pháp lý (lương tối thiểu vùng, thời hạn thử việc, thời hạn hợp đồng xác định thời hạn) do service lấy ở thư viện
 * vn.tham-so-phap-ly tại ngày bắt đầu hợp đồng rồi truyền vào (không viết cứng số — SC-LIB-2).
 */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): luật hồ sơ nhân viên, người phụ thuộc, hợp đồng lao động (đóng góp)

export type Level = 'block' | 'warn';
export type Finding = { field: string; code: string; title: string; level: Level };

export type ContractKind = 'probation' | 'fixed_term' | 'indefinite';
export type ProbationLevel = 'quan_ly' | 'cao_dang' | 'trung_cap' | 'khac';
export type ContractStatus = 'draft' | 'running' | 'terminated' | 'cancelled';

export const KIND_LABEL: Record<ContractKind, string> = {
  probation: 'Thử việc', fixed_term: 'Xác định thời hạn', indefinite: 'Không xác định thời hạn',
};
export const STATUS_LABEL: Record<ContractStatus, string> = {
  draft: 'Nháp', running: 'Đang hiệu lực', terminated: 'Đã chấm dứt', cancelled: 'Đã huỷ',
};
/** Mã tham số thời hạn thử việc tối đa theo mức công việc (thư viện vn.tham-so-phap-ly, BLLĐ 2019 Điều 25). */
export const PROBATION_PARAM: Record<ProbationLevel, string> = {
  quan_ly: 'THU_VIEC_QUAN_LY', cao_dang: 'THU_VIEC_CAO_DANG', trung_cap: 'THU_VIEC_TRUNG_CAP', khac: 'THU_VIEC_KHAC',
};
/** Mã tham số lương tối thiểu theo vùng 1–4. */
export const MIN_WAGE_PARAM = ['LUONG_TOI_THIEU_VUNG_I', 'LUONG_TOI_THIEU_VUNG_II', 'LUONG_TOI_THIEU_VUNG_III', 'LUONG_TOI_THIEU_VUNG_IV'] as const;
export const FIXED_TERM_PARAM = 'HD_XAC_DINH_TOI_DA_THANG';
/** Hợp đồng sắp hết hạn trong số ngày này thì nhắc (quy chế nội bộ, không phải tham số pháp lý). */
export const EXPIRING_DAYS = 30;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export const isDay = (s: string) => DAY.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const utc = (s: string) => Date.parse(`${s}T00:00:00Z`);
/** Số ngày lịch từ a tới b, tính cả hai đầu. */
export const daysInclusive = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 86_400_000) + 1;
// [2026-12-24 04:30 PM khanhtd] PHASE-044 — E3 (kế toán chốt 24/12): ngày làm việc bỏ cả Chủ nhật và ngày lễ, Tết khai ở NSU09 (đóng góp)
/** Đọc danh sách ngày lễ, Tết đã khai (chuỗi "YYYY-MM-DD, …" hoặc mảng): bỏ ngày sai, bỏ trùng, xếp tăng dần. */
export function parseHolidays(raw: unknown): string[] {
  const parts = Array.isArray(raw) ? raw.map(String) : typeof raw === 'string' ? raw.split(/[\s,;]+/) : [];
  return [...new Set(parts.map((x) => x.trim()).filter((x) => isDay(x)))].sort();
}
/** Ngày làm việc = không phải Chủ nhật và không nằm trong danh sách ngày lễ, Tết của đơn vị (YYYY-MM-DD). */
export const isWorkday = (day: string, holidays: readonly string[] = []) => new Date(`${day}T00:00:00Z`).getUTCDay() !== 0 && !holidays.includes(day);
/** Số ngày làm việc (trừ Chủ nhật và ngày lễ, Tết trong `holidays`) từ a tới b, tính cả hai đầu. */
export function workdaysInclusive(a: string, b: string, holidays: readonly string[] = []): number {
  let n = 0;
  for (let t = utc(a); t <= utc(b); t += 86_400_000) if (isWorkday(new Date(t).toISOString().slice(0, 10), holidays)) n += 1;
  return n;
}
/** Ngày cuối cùng còn trong hạn `months` tháng kể từ `start` (vd 2026-01-15 + 36 tháng → 2029-01-14). */
export function lastDayWithin(start: string, months: number): string {
  const d = new Date(`${start}T00:00:00Z`);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, d.getUTCDate()));
  // Tháng đích ngắn hơn (vd 31/01 + 1 tháng): Date tràn sang tháng sau — lùi về ngày cuối của tháng đích.
  if (target.getUTCDate() !== d.getUTCDate()) target.setUTCDate(0);
  target.setUTCDate(target.getUTCDate() - 1);
  return target.toISOString().slice(0, 10);
}

/** Mã nhân viên = mã DM04: chữ, số, gạch; không dấu cách. */
export const EMPLOYEE_CODE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/;
/** CCCD 12 số. */
export const ID_NUMBER = /^\d{12}$/;
/** MST cá nhân: 10 số, hoặc 12 số (dùng số CCCD làm MST từ 07/2025). */
export const PERSONAL_TAX_CODE = /^(\d{10}|\d{12})$/;

export type EmployeeIn = {
  code: string; fullName: string; branchCode: string; hireDate: string; wageRegion: number;
  /** Mục danh mục vùng lương (NT-NS-002): mã → vùng theo mục; "" / null → bỏ gắn; không gửi → giữ mục đang gắn. */
  wageZoneCode?: string | null;
  idNumber?: string | null; personalTaxCode?: string | null; socialInsuranceNo?: string | null;
  bankAccount?: string | null; bankName?: string | null; status: 'probation' | 'official' | 'left'; note?: string;
  kind?: 'staff' | 'contractor'; // G21: hồ sơ cộng tác viên / thuê ngoài — không HĐLĐ
  unionMember?: boolean; taxResident?: boolean; // B2: đoàn viên (trừ đoàn phí), cá nhân cư trú (thuế lũy tiến)
  // [2026-12-11 09:20 AM khanhtd] PHASE-044 — B4 (S044-6): nhóm chi phí, bộ phận khi ghi sổ; nhóm lương bảo mật (đóng góp)
  costGroup?: 'production' | 'production_overhead' | 'selling' | 'admin'; orgUnitCode?: string | null; confidential?: boolean; partnerCode?: string | null;
  annualLeaveBase?: 12 | 14 | 16; // B7: phép năm cơ bản (Điều 113 BLLĐ)
  // [2026-12-21 10:30 AM khanhtd] PHASE-044 — G04 / G18: ngày sinh, chức danh in ở D02-LT; không gửi = giữ giá trị đang có, trống = xoá (đóng góp)
  birthDate?: string | null; jobTitle?: string | null;
  dependents: DependentIn[];
};
// [2026-12-18 09:39 AM khanhtd] PHASE-044 — G22 / NT-NS-009: trạng thái đăng ký NPT với cơ quan thuế + ngày nộp (đóng góp)
export type DependentRegStatus = 'none' | 'submitted' | 'registered';
export type DependentIn = {
  fullName: string; relation: string; idNumber?: string | null; taxCode?: string | null; fromMonth: string; toMonth?: string | null;
  /** Không gửi = 'none'. Chỉ theo dõi, không đổi giảm trừ. */
  regStatus?: DependentRegStatus; regSubmittedOn?: string | null;
  /** Ngày sinh — in ở phụ lục 05-3/BK-QTT; không bắt buộc. */
  birthDate?: string | null;
};

const blank = (s: string | null | undefined) => !s || !s.trim();
/** Ngày sinh không bắt buộc; có thì đúng dạng và không sau hôm nay. */
function birthFinding(field: string, who: string, day: string | null | undefined, today?: string): Finding[] {
  if (blank(day)) return [];
  const d = day!.trim();
  if (!isDay(d)) return [{ field, code: 'NS_NV_BIRTH_DATE', title: `${who}: ngày sinh không đúng dạng YYYY-MM-DD`, level: 'block' }];
  return today && d > today ? [{ field, code: 'NS_NV_BIRTH_DATE', title: `${who}: ngày sinh sau hôm nay`, level: 'block' }] : [];
}

/** Kiểm khuôn hồ sơ + người phụ thuộc (không cần CSDL). Thiếu CCCD / MST / số BHXH không chặn — nhắc vì B2 tính lương cần. */
/** `today` (YYYY-MM-DD) dùng kiểm ngày nộp đăng ký NPT không sau hôm nay; bỏ trống thì không kiểm. */
export function checkEmployee(e: EmployeeIn, today?: string): Finding[] {
  const f: Finding[] = [];
  if (!EMPLOYEE_CODE.test(e.code)) f.push({ field: 'code', code: 'NS_NV_CODE_FORMAT', title: 'Mã nhân viên chỉ gồm chữ, số, dấu chấm, gạch; không dấu cách, tối đa 32 ký tự', level: 'block' });
  if (blank(e.fullName)) f.push({ field: 'fullName', code: 'NS_NV_NAME_REQUIRED', title: 'Chưa nhập họ tên', level: 'block' });
  if (blank(e.branchCode)) f.push({ field: 'branchCode', code: 'NS_NV_BRANCH_REQUIRED', title: 'Chưa chọn chi nhánh làm việc', level: 'block' });
  if (!isDay(e.hireDate)) f.push({ field: 'hireDate', code: 'NS_NV_HIRE_DATE', title: 'Ngày vào làm không đúng dạng YYYY-MM-DD', level: 'block' });
  if (!(e.wageRegion >= 1 && e.wageRegion <= 4)) f.push({ field: 'wageRegion', code: 'NS_NV_REGION', title: 'Vùng lương phải là I, II, III hoặc IV', level: 'block' });
  if (!blank(e.idNumber) && !ID_NUMBER.test(e.idNumber!.trim())) f.push({ field: 'idNumber', code: 'NS_NV_ID_FORMAT', title: 'Số CCCD phải đủ 12 chữ số', level: 'block' });
  if (!blank(e.personalTaxCode) && !PERSONAL_TAX_CODE.test(e.personalTaxCode!.trim())) f.push({ field: 'personalTaxCode', code: 'NS_NV_TAX_FORMAT', title: 'MST cá nhân phải có 10 hoặc 12 chữ số', level: 'block' });
  if (blank(e.idNumber)) f.push({ field: 'idNumber', code: 'NS_NV_ID_MISSING', title: 'Chưa có số CCCD — cần khi tính lương, khai bảo hiểm', level: 'warn' });
  if (blank(e.personalTaxCode)) f.push({ field: 'personalTaxCode', code: 'NS_NV_TAX_MISSING', title: 'Chưa có MST cá nhân — cần khi khấu trừ, quyết toán thuế TNCN', level: 'warn' });
  f.push(...birthFinding('birthDate', 'Nhân viên', e.birthDate, today));
  e.dependents.forEach((d, i) => {
    const at = `dependents[${i}]`;
    f.push(...birthFinding(`${at}.birthDate`, `Người phụ thuộc dòng ${i + 1}`, d.birthDate, today));
    if (blank(d.fullName)) f.push({ field: `${at}.fullName`, code: 'NS_NPT_NAME_REQUIRED', title: `Người phụ thuộc dòng ${i + 1}: chưa nhập họ tên`, level: 'block' });
    if (blank(d.relation)) f.push({ field: `${at}.relation`, code: 'NS_NPT_RELATION_REQUIRED', title: `Người phụ thuộc dòng ${i + 1}: chưa nhập quan hệ`, level: 'block' });
    if (!MONTH.test(d.fromMonth)) f.push({ field: `${at}.fromMonth`, code: 'NS_NPT_MONTH', title: `Người phụ thuộc dòng ${i + 1}: tháng bắt đầu không đúng dạng YYYY-MM`, level: 'block' });
    if (!blank(d.toMonth) && !MONTH.test(d.toMonth!)) f.push({ field: `${at}.toMonth`, code: 'NS_NPT_MONTH', title: `Người phụ thuộc dòng ${i + 1}: tháng kết thúc không đúng dạng YYYY-MM`, level: 'block' });
    else if (!blank(d.toMonth) && MONTH.test(d.fromMonth) && d.toMonth! < d.fromMonth) f.push({ field: `${at}.toMonth`, code: 'NS_NPT_MONTH_ORDER', title: `Người phụ thuộc dòng ${i + 1}: tháng kết thúc trước tháng bắt đầu`, level: 'block' });
    if (!blank(d.taxCode) && !PERSONAL_TAX_CODE.test(d.taxCode!.trim())) f.push({ field: `${at}.taxCode`, code: 'NS_NPT_TAX_FORMAT', title: `Người phụ thuộc dòng ${i + 1}: MST phải có 10 hoặc 12 chữ số`, level: 'block' });
    const reg = d.regStatus ?? 'none';
    if (reg !== 'none') {
      if (blank(d.regSubmittedOn) || !isDay(d.regSubmittedOn!.trim()))
        f.push({ field: `${at}.regSubmittedOn`, code: 'NS_NPT_REG_DATE', title: `Người phụ thuộc dòng ${i + 1}: đã nộp / đã đăng ký thì nhập ngày nộp hồ sơ (YYYY-MM-DD)`, level: 'block' });
      else if (today && d.regSubmittedOn!.trim() > today)
        f.push({ field: `${at}.regSubmittedOn`, code: 'NS_NPT_REG_DATE', title: `Người phụ thuộc dòng ${i + 1}: ngày nộp hồ sơ sau hôm nay`, level: 'block' });
    }
    if (reg === 'registered' && blank(d.taxCode) && blank(d.idNumber))
      f.push({ field: `${at}.taxCode`, code: 'NS_NPT_REG_ID', title: `Người phụ thuộc dòng ${i + 1}: đã đăng ký thì nhập MST hoặc số CCCD / giấy khai sinh của người phụ thuộc`, level: 'block' });
  });
  return f;
}

/** Hai khoảng tháng [from, to] (to trống = mở) có giao nhau không. */
export const monthsOverlap = (a: { fromMonth: string; toMonth?: string | null }, b: { fromMonth: string; toMonth?: string | null }) =>
  a.fromMonth <= (b.toMonth || '9999-12') && b.fromMonth <= (a.toMonth || '9999-12');

export type ContractIn = {
  kind: ContractKind; probationLevel?: ProbationLevel | null; startDate: string; endDate?: string | null; baseSalary: number; insured: boolean;
  insAllowance?: number; // B2: phụ cấp tính đóng BHXH theo hợp đồng
  salaryType?: 'gross' | 'net'; // G20: lương trên hợp đồng là gross (mặc định) hay net
  insSalary?: number | null; // G20: lương đóng BH của hợp đồng net
};
/** Tham số thư viện tại ngày bắt đầu hợp đồng (service lấy, kèm phiên bản để lưu căn cứ). */
export type ContractParams = { minWage: number; probationMaxDays?: number; fixedTermMaxMonths?: number; holidays?: readonly string[] };
/** Hợp đồng khác của cùng nhân viên (để kiểm chồng thời gian, đếm số lần xác định thời hạn). */
export type OtherContract = { id: string; contractNo: string; kind: ContractKind; status: ContractStatus; startDate: string; endDate: string | null };

/** Khoảng [start, end] (end trống = không thời hạn) giao nhau không. */
export const datesOverlap = (a: { startDate: string; endDate?: string | null }, b: { startDate: string; endDate?: string | null }) =>
  a.startDate <= (b.endDate || '9999-12-31') && b.startDate <= (a.endDate || '9999-12-31');

/** Kiểm khuôn hợp đồng, không cần tham số. */
export function checkContractShape(c: ContractIn): Finding[] {
  const f: Finding[] = [];
  if (!isDay(c.startDate)) f.push({ field: 'startDate', code: 'NS_HD_START', title: 'Ngày bắt đầu không đúng dạng YYYY-MM-DD', level: 'block' });
  if (c.kind !== 'indefinite' && !c.endDate) f.push({ field: 'endDate', code: 'NS_HD_END_REQUIRED', title: `Hợp đồng ${KIND_LABEL[c.kind].toLowerCase()} phải có ngày kết thúc`, level: 'block' });
  if (c.endDate && !isDay(c.endDate)) f.push({ field: 'endDate', code: 'NS_HD_END', title: 'Ngày kết thúc không đúng dạng YYYY-MM-DD', level: 'block' });
  else if (c.endDate && isDay(c.startDate) && c.endDate < c.startDate) f.push({ field: 'endDate', code: 'NS_HD_END_ORDER', title: 'Ngày kết thúc trước ngày bắt đầu', level: 'block' });
  // [2026-12-24 04:10 PM khanhtd] PHASE-044 — F1 (Q044-11, kế toán chốt 24/12): hợp đồng thử việc riêng không đóng BH, khấu trừ 10%; thử việc trong HĐLĐ đóng BH, lũy tiến (R35) (đóng góp)
  if (c.kind === 'probation' && c.insured) f.push({ field: 'insured', code: 'NS_HD_PROBATION_INSURED', title: 'Hợp đồng thử việc riêng không đóng bảo hiểm (khấu trừ thuế 10%). Thử việc có đóng bảo hiểm thì ghi trong hợp đồng lao động xác định / không xác định thời hạn', level: 'block' });
  if (c.kind === 'probation' && !c.probationLevel) f.push({ field: 'probationLevel', code: 'NS_HD_PROBATION_LEVEL', title: 'Chọn mức công việc thử việc (quyết định thời hạn thử việc tối đa)', level: 'block' });
  if (!(c.baseSalary >= 0)) f.push({ field: 'baseSalary', code: 'NS_HD_SALARY', title: 'Lương cơ bản phải là số không âm', level: 'block' });
  // [2026-12-09 10:50 AM khanhtd] PHASE-044 — B2 (S044-4): phụ cấp tính đóng BHXH không âm (đóng góp)
  if (!((c.insAllowance ?? 0) >= 0)) f.push({ field: 'insAllowance', code: 'NS_HD_INS_ALLOWANCE', title: 'Phụ cấp tính đóng BHXH phải là số không âm', level: 'block' });
  // [2026-12-18 03:20 PM khanhtd] PHASE-044 — G20: kiểu lương gross / net, lương đóng BH của HĐ net (NT-NS-014) (đóng góp)
  if (c.salaryType === 'net') {
    if ((c.insAllowance ?? 0) > 0) f.push({ field: 'insAllowance', code: 'NS_HD_NET_ALLOWANCE', title: 'Hợp đồng lương net: gộp phụ cấp vào lương net; mức đóng BH nhập ở ô Lương đóng BH', level: 'block' });
    if (c.insured && !((c.insSalary ?? 0) > 0)) f.push({ field: 'insSalary', code: 'NS_HD_INS_SALARY', title: 'Hợp đồng lương net có đóng BH phải nhập lương đóng BH (số trước thuế, theo thang bảng lương)', level: 'block' });
    else if (c.insSalary !== null && c.insSalary !== undefined && !(c.insSalary >= 0)) f.push({ field: 'insSalary', code: 'NS_HD_INS_SALARY', title: 'Lương đóng BH phải là số không âm', level: 'block' });
  }
  return f;
}

/**
 * Kiểm hợp đồng theo luật lao động (BLLĐ 2019 Điều 20, 25; NĐ lương tối thiểu vùng) với tham số đã lấy ở thư viện:
 * - lương cơ bản < lương tối thiểu vùng nơi làm việc → chặn;
 * - thử việc quá thời hạn tối đa của mức công việc (mức "khác" tính theo ngày làm việc) → chặn;
 * - xác định thời hạn quá số tháng tối đa → chặn;
 * - đã có hai hợp đồng xác định thời hạn (đã duyệt) → hợp đồng thứ ba phải là không xác định thời hạn → chặn;
 * - chồng thời gian với hợp đồng đang hiệu lực khác → chặn.
 */
export function checkContract(c: ContractIn, p: ContractParams, others: OtherContract[]): Finding[] {
  const f = checkContractShape(c);
  if (f.some((x) => x.level === 'block')) return f;
  // G20: hợp đồng net có đóng BH so lương đóng BH với lương tối thiểu vùng (lương net nhỏ hơn gross)
  if (c.salaryType === 'net' && c.insured) {
    if ((c.insSalary ?? 0) < p.minWage) f.push({ field: 'insSalary', code: 'NS_HD_BELOW_MIN_WAGE', title: `Lương đóng BH ${fmt(c.insSalary ?? 0)} thấp hơn lương tối thiểu vùng ${fmt(p.minWage)}`, level: 'block' });
  } else if (c.baseSalary < p.minWage) {
    f.push({ field: 'baseSalary', code: 'NS_HD_BELOW_MIN_WAGE', title: `Lương cơ bản ${fmt(c.baseSalary)} thấp hơn lương tối thiểu vùng ${fmt(p.minWage)}`, level: 'block' });
  }
  if (c.kind === 'probation' && c.endDate && p.probationMaxDays !== undefined) {
    const used = c.probationLevel === 'khac' ? workdaysInclusive(c.startDate, c.endDate, p.holidays) : daysInclusive(c.startDate, c.endDate);
    if (used > p.probationMaxDays) {
      const unit = c.probationLevel === 'khac' ? 'ngày làm việc' : 'ngày';
      f.push({ field: 'endDate', code: 'NS_HD_PROBATION_TOO_LONG', title: `Thử việc ${used} ${unit}, quá mức tối đa ${p.probationMaxDays} ${unit} của mức công việc này`, level: 'block' });
    }
  }
  if (c.kind === 'fixed_term' && c.endDate && p.fixedTermMaxMonths !== undefined && c.endDate > lastDayWithin(c.startDate, p.fixedTermMaxMonths)) {
    f.push({ field: 'endDate', code: 'NS_HD_FIXED_TOO_LONG', title: `Hợp đồng xác định thời hạn không quá ${p.fixedTermMaxMonths} tháng (ngày kết thúc muộn nhất ${lastDayWithin(c.startDate, p.fixedTermMaxMonths)})`, level: 'block' });
  }
  const signed = others.filter((o) => o.status === 'running' || o.status === 'terminated');
  if (c.kind === 'fixed_term' && signed.filter((o) => o.kind === 'fixed_term').length >= 2) {
    f.push({ field: 'kind', code: 'NS_HD_FIXED_THIRD', title: 'Đã ký hai hợp đồng xác định thời hạn — hợp đồng tiếp theo phải là không xác định thời hạn', level: 'block' });
  }
  const clash = others.find((o) => o.status === 'running' && datesOverlap(c, o));
  if (clash) {
    f.push({ field: 'startDate', code: 'NS_HD_OVERLAP', title: `Trùng thời gian với hợp đồng ${clash.contractNo} đang hiệu lực (${clash.startDate} → ${clash.endDate ?? 'không thời hạn'})`, level: 'block' });
  }
  return f;
}

/** Hợp đồng đang hiệu lực sắp hết hạn (≤ EXPIRING_DAYS ngày tính từ hôm nay) thì nhắc. */
export function expiringSoon(c: { status: ContractStatus; endDate: string | null }, today: string): boolean {
  if (c.status !== 'running' || !c.endDate || c.endDate < today) return false;
  return daysInclusive(today, c.endDate) - 1 <= EXPIRING_DAYS;
}

/** Chuyển trạng thái hợp đồng: trả lý do khi không được. */
export function canTransit(from: ContractStatus, verb: 'sua' | 'duyet' | 'huy' | 'cham-dut'): { ok: boolean; why: string } {
  const ok = { ok: true, why: '' };
  if (verb === 'sua' || verb === 'duyet' || verb === 'huy') {
    return from === 'draft' ? ok : { ok: false, why: `Hợp đồng đang "${STATUS_LABEL[from]}" — chỉ sửa, duyệt, huỷ bản nháp. Thay đổi hợp đồng đã duyệt thì lập hợp đồng mới` };
  }
  return from === 'running' ? ok : { ok: false, why: `Hợp đồng đang "${STATUS_LABEL[from]}" — chỉ chấm dứt hợp đồng đang hiệu lực` };
}

export const fmt = (n: number) => `${new Intl.NumberFormat('vi-VN').format(n)} đ`;
