/**
 * Nhập Excel nhân sự (PHASE-044) — hàm thuần: đọc ô của tệp (chuỗi) thành đầu vào của hàm lưu. Không chạm CSDL.
 *
 * Ô nhận nhiều cách viết người dùng hay gõ: ngày dd/mm/yyyy · yyyy-mm-dd · số ngày của Excel; tháng mm/yyyy · yyyy-mm; có / không,
 * x, 1 / 0; vùng 1–4 hoặc I–IV; nhãn tiếng Việt (có dấu hay không) hoặc mã máy. Ô sai trả lỗi theo tên cột, không đoán.
 * Luật nghiệp vụ (CCCD 12 số, lương tối thiểu, ngày công…) vẫn do hàm lưu kiểm — ở đây chỉ đổi dạng.
 */
// [2026-12-16 10:27 PM khanhtd] PHASE-044 — nhập Excel: đọc ô hồ sơ, người phụ thuộc, hợp đồng, ngày công (đóng góp)
import { DAY_CODES, HALF_CODES } from './cham-cong.js';
import type { ContractKind, DependentIn, EmployeeIn, ProbationLevel } from './rules.js';

export type Cells = Record<string, string | undefined>;
/** Kết quả đọc một dòng: giá trị đã đổi dạng + lỗi theo cột (câu tiếng Việt). */
export type Doc<T> = { value: T; errors: string[] };

/** Bỏ dấu, chữ thường, gộp khoảng trắng — để so nhãn. */
export const boDau = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
const t = (v: string | undefined) => (v ?? '').trim();
const pad = (n: number | string) => String(n).padStart(2, '0');

/** Số ngày của Excel (1900) → yyyy-mm-dd. */
function serial(n: number): string {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
  return d.toISOString().slice(0, 10);
}
const validDay = (s: string) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/** Ô ngày → yyyy-mm-dd; trống → ''; sai → null. */
export function oNgay(v: string | undefined): string | null {
  const s = t(v);
  if (!s) return '';
  let out: string | null = null;
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s)) { const [y, m, d] = s.split('-'); out = `${y}-${pad(m!)}-${pad(d!)}`; }
  else {
    const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
    if (m) out = `${m[3]!.length === 2 ? `20${m[3]}` : m[3]}-${pad(m[2]!)}-${pad(m[1]!)}`;
    else if (/^\d{5}(\.\d+)?$/.test(s)) out = serial(Number(s));
  }
  return out && validDay(out) ? out : null;
}

/** Ô tháng → yyyy-mm; trống → ''; sai → null. Nhận cả một ngày (lấy tháng của ngày đó). */
export function oThang(v: string | undefined): string | null {
  const s = t(v);
  if (!s) return '';
  let m = s.match(/^(\d{1,2})[/.-](\d{4})$/);
  if (m) return Number(m[1]) >= 1 && Number(m[1]) <= 12 ? `${m[2]}-${pad(m[1]!)}` : null;
  m = s.match(/^(\d{4})[/.-](\d{1,2})$/);
  if (m) return Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${m[1]}-${pad(m[2]!)}` : null;
  const d = oNgay(s);
  return d ? d.slice(0, 7) : null;
}

const CO = new Set(['co', 'x', '1', 'true', 'yes', 'y', 'dung', 'dong', 'cu tru']);
const KHONG = new Set(['khong', '0', 'false', 'no', 'n', 'sai', 'khong dong', 'khong cu tru']);
/** Ô có / không → boolean; trống → undefined (giữ mặc định); sai → null. */
export function oCo(v: string | undefined): boolean | undefined | null {
  const s = boDau(t(v));
  if (!s) return undefined;
  if (CO.has(s)) return true;
  if (KHONG.has(s)) return false;
  return null;
}

/** Ô số tiền / số giờ: "1.000.000", "1,000,000", "7,5", "1 000 000"; trống → undefined; sai → NaN. */
export function oSo(v: string | undefined): number | undefined {
  let s = t(v).replace(/\s/g, '');
  if (!s) return undefined;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else s = s.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4 };
/** Ô vùng lương: 1–4, I–IV, "Vùng II"; trống → undefined; sai → null. */
export function oVung(v: string | undefined): number | undefined | null {
  const s = boDau(t(v)).replace(/^vung\s*/, '');
  if (!s) return undefined;
  if (/^[1-4]$/.test(s)) return Number(s);
  return ROMAN[s] ?? null;
}

/** Ô nhãn: khớp mã máy hoặc nhãn (không dấu, không phân biệt hoa thường); trống → undefined; sai → null. */
export function oNhan<K extends string>(v: string | undefined, labels: Record<K, string>, extra: Record<string, K> = {}): K | undefined | null {
  const s = boDau(t(v));
  if (!s) return undefined;
  for (const [k, l] of Object.entries(labels) as [K, string][]) if (boDau(k) === s || boDau(l) === s) return k;
  return extra[s] ?? null;
}

export const NV_STATUS = { probation: 'Thử việc', official: 'Chính thức', left: 'Đã nghỉ' } as const;
export const COST_GROUP = { production: 'Trực tiếp sản xuất', production_overhead: 'Quản lý phân xưởng', selling: 'Bán hàng', admin: 'Quản lý doanh nghiệp' } as const;
const COST_EXTRA: Record<string, keyof typeof COST_GROUP> = { 'san xuat': 'production', 'phan xuong': 'production_overhead', 'quan ly': 'admin', qldn: 'admin' };
export const HD_KIND: Record<ContractKind, string> = { probation: 'Thử việc', fixed_term: 'Xác định thời hạn', indefinite: 'Không xác định thời hạn' };
const KIND_EXTRA: Record<string, ContractKind> = { 'co thoi han': 'fixed_term', 'khong thoi han': 'indefinite', xdth: 'fixed_term', kxdth: 'indefinite' };
export const HD_LEVEL: Record<ProbationLevel, string> = { quan_ly: 'Quản lý doanh nghiệp', cao_dang: 'Cao đẳng trở lên', trung_cap: 'Trung cấp, công nhân kỹ thuật', khac: 'Công việc khác' };
// [2026-12-21 08:41 AM khanhtd] PHASE-044 — G20 / NT-NS-014: cột kiểu lương, lương đóng BH ở tệp nhập hợp đồng (đóng góp)
export const HD_SALARY: Record<'gross' | 'net', string> = { gross: 'Gross', net: 'Net' };
const LEVEL_EXTRA: Record<string, ProbationLevel> = { 'quan ly': 'quan_ly', 'cao dang': 'cao_dang', 'dai hoc': 'cao_dang', 'trung cap': 'trung_cap', 'cong nhan ky thuat': 'trung_cap', khac: 'khac' };

const opt = (s: string | undefined) => (t(s) ? t(s) : undefined);

// ── Hồ sơ nhân viên ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Các ô hồ sơ đọc được (undefined = ô trống: thêm mới lấy mặc định, cập nhật giữ giá trị cũ). Không gồm người phụ thuộc. */
export type EmployeeCells = Partial<Omit<EmployeeIn, 'dependents'>>;

export function docNhanVien(c: Cells): Doc<EmployeeCells> {
  const e: string[] = [];
  const v: EmployeeCells = {
    code: t(c.code), fullName: opt(c.fullName), branchCode: opt(c.branchCode), idNumber: opt(c.idNumber), personalTaxCode: opt(c.personalTaxCode),
    socialInsuranceNo: opt(c.socialInsuranceNo), bankAccount: opt(c.bankAccount), bankName: opt(c.bankName), orgUnitCode: opt(c.orgUnitCode),
    partnerCode: opt(c.partnerCode), note: opt(c.note), jobTitle: opt(c.jobTitle),
    wageZoneCode: opt(c.wageZoneCode), // [2026-12-17 12:00 PM khanhtd] PHASE-044 — G14 / NT-NS-002: mã mục danh mục vùng lương (đóng góp)
  };
  const hire = oNgay(c.hireDate);
  if (hire === null) e.push(`Ngày vào làm "${t(c.hireDate)}" không đọc được — ghi dd/mm/yyyy`); else if (hire) v.hireDate = hire;
  // [2026-12-21 10:30 AM khanhtd] PHASE-044 — G04 / G18: cột ngày sinh, chức danh (đóng góp)
  const birth = oNgay(c.birthDate);
  if (birth === null) e.push(`Ngày sinh "${t(c.birthDate)}" không đọc được — ghi dd/mm/yyyy`); else if (birth) v.birthDate = birth;
  const region = oVung(c.wageRegion);
  if (region === null) e.push(`Vùng lương "${t(c.wageRegion)}" phải là I, II, III, IV (hoặc 1–4)`); else if (region) v.wageRegion = region;
  const st = oNhan(c.status, NV_STATUS);
  if (st === null) e.push(`Trạng thái "${t(c.status)}" phải là Thử việc, Chính thức hoặc Đã nghỉ`); else if (st) v.status = st;
  const cg = oNhan(c.costGroup, COST_GROUP, COST_EXTRA);
  if (cg === null) e.push(`Nhóm chi phí "${t(c.costGroup)}" phải là ${Object.values(COST_GROUP).join(', ')}`); else if (cg) v.costGroup = cg;
  for (const [k, label] of [['unionMember', 'Đoàn viên'], ['taxResident', 'Cư trú'], ['confidential', 'Lương bảo mật']] as const) {
    const b = oCo(c[k]);
    if (b === null) e.push(`${label} "${t(c[k])}" phải là Có hoặc Không`); else if (b !== undefined) v[k] = b;
  }
  const al = oSo(c.annualLeaveBase);
  if (al !== undefined) { if (al === 12 || al === 14 || al === 16) v.annualLeaveBase = al; else e.push(`Phép năm cơ bản "${t(c.annualLeaveBase)}" phải là 12, 14 hoặc 16 ngày`); }
  return { value: v, errors: e };
}

/** Thêm mới: ô trống lấy mặc định của form; thiếu ô bắt buộc thì để hàm lưu báo. */
export function hoSoMoi(v: EmployeeCells): Omit<EmployeeIn, 'dependents'> {
  return {
    code: v.code ?? '', fullName: v.fullName ?? '', branchCode: v.branchCode ?? '', hireDate: v.hireDate ?? '', wageRegion: v.wageRegion ?? 1,
    idNumber: v.idNumber ?? null, personalTaxCode: v.personalTaxCode ?? null, socialInsuranceNo: v.socialInsuranceNo ?? null, bankAccount: v.bankAccount ?? null,
    bankName: v.bankName ?? null, status: v.status ?? 'probation', note: v.note ?? '', unionMember: v.unionMember ?? false, taxResident: v.taxResident ?? true,
    costGroup: v.costGroup ?? 'admin', orgUnitCode: v.orgUnitCode ?? null, confidential: v.confidential ?? false, partnerCode: v.partnerCode ?? null,
    annualLeaveBase: v.annualLeaveBase ?? 12, wageZoneCode: v.wageZoneCode ?? null,
    birthDate: v.birthDate ?? null, jobTitle: v.jobTitle ?? null,
  };
}

/** Cập nhật: chỉ ô có giá trị đè lên hồ sơ đang có (ô trống = giữ nguyên). */
export function hoSoGop(cur: Omit<EmployeeIn, 'dependents'>, v: EmployeeCells): Omit<EmployeeIn, 'dependents'> {
  const out = { ...cur };
  for (const [k, x] of Object.entries(v)) if (x !== undefined && x !== '') (out as Record<string, unknown>)[k] = x;
  return out;
}

// ── Người phụ thuộc ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

export function docNguoiPhuThuoc(c: Cells): Doc<{ employeeCode: string } & DependentIn> {
  const e: string[] = [];
  const from = oThang(c.fromMonth);
  const to = oThang(c.toMonth);
  if (from === null) e.push(`Từ tháng "${t(c.fromMonth)}" không đọc được — ghi mm/yyyy`);
  const birth = oNgay(c.birthDate);
  if (birth === null) e.push(`Ngày sinh "${t(c.birthDate)}" không đọc được — ghi dd/mm/yyyy hoặc để trống`);
  if (to === null) e.push(`Đến tháng "${t(c.toMonth)}" không đọc được — ghi mm/yyyy hoặc để trống`);
  return {
    value: {
      employeeCode: t(c.employeeCode), fullName: t(c.fullName), relation: t(c.relation), idNumber: opt(c.idNumber) ?? null, taxCode: opt(c.taxCode) ?? null,
      fromMonth: from ?? '', toMonth: to || null, ...(birth ? { birthDate: birth } : {}),
    },
    errors: e,
  };
}

/** Cùng một người phụ thuộc: trùng CCCD, trùng MST, hoặc (cả hai không có giấy tờ) trùng họ tên. */
export function cungNguoi(a: DependentIn, b: DependentIn): boolean {
  if (a.idNumber && b.idNumber) return a.idNumber.trim() === b.idNumber.trim();
  if (a.taxCode && b.taxCode) return a.taxCode.trim() === b.taxCode.trim();
  return boDau(a.fullName) === boDau(b.fullName);
}

/** Gộp dòng nhập vào danh sách người phụ thuộc đang có: trùng người thì thay, không thì thêm. */
export function gopNguoiPhuThuoc(list: DependentIn[], d: DependentIn): { list: DependentIn[]; action: 'create' | 'update' } {
  const k = list.findIndex((x) => cungNguoi(x, d));
  if (k < 0) return { list: [...list, d], action: 'create' };
  // [2026-12-18 09:39 AM khanhtd] PHASE-044 — G22 / NT-NS-009: dòng nhập không mang trạng thái đăng ký → giữ trạng thái, ngày nộp đang có (đóng góp)
  const cur = list[k]!;
  const merged: DependentIn = {
    ...d, birthDate: d.birthDate ?? cur.birthDate,
    ...(d.regStatus ? {} : { regStatus: cur.regStatus, regSubmittedOn: cur.regSubmittedOn }),
  };
  return { list: list.map((x, i) => (i === k ? merged : x)), action: 'update' };
}

// ── Hợp đồng lao động ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type ContractCells = {
  employeeCode: string; contractNo: string; kind: ContractKind; probationLevel: ProbationLevel | null; startDate: string; endDate: string | null;
  baseSalary: number; insAllowance: number; insured: boolean; note?: string;
  salaryType: 'gross' | 'net'; insSalary: number | null;
};

export function docHopDong(c: Cells): Doc<ContractCells> {
  const e: string[] = [];
  const kind = oNhan(c.kind, HD_KIND, KIND_EXTRA);
  if (!kind) e.push(kind === null ? `Loại hợp đồng "${t(c.kind)}" phải là ${Object.values(HD_KIND).join(', ')}` : 'Thiếu loại hợp đồng');
  const level = oNhan(c.probationLevel, HD_LEVEL, LEVEL_EXTRA);
  if (level === null) e.push(`Mức công việc thử việc "${t(c.probationLevel)}" phải là ${Object.values(HD_LEVEL).join(', ')}`);
  const start = oNgay(c.startDate);
  if (!start) e.push(start === null ? `Ngày bắt đầu "${t(c.startDate)}" không đọc được — ghi dd/mm/yyyy` : 'Thiếu ngày bắt đầu');
  const end = oNgay(c.endDate);
  if (end === null) e.push(`Ngày kết thúc "${t(c.endDate)}" không đọc được — ghi dd/mm/yyyy hoặc để trống`);
  const salary = oSo(c.baseSalary);
  if (salary === undefined || Number.isNaN(salary)) e.push(salary === undefined ? 'Thiếu lương cơ bản' : `Lương cơ bản "${t(c.baseSalary)}" không phải số`);
  const ins = oSo(c.insAllowance);
  if (Number.isNaN(ins)) e.push(`Phụ cấp tính BHXH "${t(c.insAllowance)}" không phải số`);
  const salaryType = oNhan(c.salaryType, HD_SALARY);
  if (salaryType === null) e.push(`Kiểu lương "${t(c.salaryType)}" phải là Gross hoặc Net`);
  const insSalary = oSo(c.insSalary);
  if (Number.isNaN(insSalary)) e.push(`Lương đóng BH "${t(c.insSalary)}" không phải số`);
  else if (insSalary && salaryType !== null && salaryType !== 'net') e.push('Lương đóng BH chỉ ghi cho hợp đồng lương Net — hợp đồng Gross đóng theo lương cơ bản + phụ cấp tính BHXH');
  const insured = oCo(c.insured);
  if (insured === null) e.push(`Đóng bảo hiểm "${t(c.insured)}" phải là Có hoặc Không`);
  return {
    value: {
      employeeCode: t(c.employeeCode), contractNo: t(c.contractNo), kind: kind ?? 'probation', probationLevel: level ?? null, startDate: start ?? '',
      endDate: end || null, baseSalary: salary ?? 0, insAllowance: ins !== undefined && !Number.isNaN(ins) ? ins : 0, insured: insured ?? (kind !== 'probation'), note: opt(c.note), // F1 (R35): ô trống — HĐ thử việc riêng không đóng BH
      salaryType: salaryType ?? 'gross', insSalary: insSalary !== undefined && !Number.isNaN(insSalary) ? insSalary : null,
    },
    errors: e,
  };
}

// ── Ngày công ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type DayCells = {
  employeeCode: string; date: string; code: (typeof DAY_CODES)[number]; halfCode: (typeof HALF_CODES)[number] | null; shiftCode: string | null;
  otHours: number; otNightHours: number; nightHours?: number; workHours?: number; note?: string;
};

const maCong = <T extends string>(v: string | undefined, list: readonly T[]): T | undefined | null => {
  const s = t(v).toUpperCase();
  if (!s) return undefined;
  return list.find((x) => x.toUpperCase() === s) ?? null;
};

export function docNgayCong(c: Cells): Doc<DayCells> {
  const e: string[] = [];
  const date = oNgay(c.date);
  if (!date) e.push(date === null ? `Ngày "${t(c.date)}" không đọc được — ghi dd/mm/yyyy` : 'Thiếu ngày');
  const code = maCong(c.code, DAY_CODES);
  if (!code) e.push(code === null ? `Ký hiệu công "${t(c.code)}" phải là một trong ${DAY_CODES.join(', ')}` : 'Thiếu ký hiệu công');
  const half = maCong(c.halfCode, HALF_CODES);
  if (half === null) e.push(`Nửa ngày còn lại "${t(c.halfCode)}" phải là một trong ${HALF_CODES.join(', ')}`);
  const num = (k: 'otHours' | 'otNightHours' | 'nightHours' | 'workHours', label: string) => {
    const n = oSo(c[k]);
    if (Number.isNaN(n) || (n !== undefined && (n < 0 || n > 24))) { e.push(`${label} "${t(c[k])}" phải là số giờ từ 0 tới 24`); return undefined; }
    return n;
  };
  const ot = num('otHours', 'Giờ làm thêm');
  const otNight = num('otNightHours', 'Giờ làm thêm ban đêm');
  const night = num('nightHours', 'Giờ làm đêm');
  const work = num('workHours', 'Giờ làm (G)');
  return {
    value: {
      employeeCode: t(c.employeeCode), date: date ?? '', code: code ?? 'X', halfCode: half ?? null, shiftCode: opt(c.shiftCode) ?? null,
      otHours: ot ?? 0, otNightHours: otNight ?? 0, ...(night !== undefined ? { nightHours: night } : {}), ...(work !== undefined ? { workHours: work } : {}), note: opt(c.note),
    },
    errors: e,
  };
}

// ── Số C12-TS của cơ quan BHXH, danh sách trợ cấp C70a-HD ─────────────────────────────────────────────────────────────────────────
// [2026-12-22 09:20 AM khanhtd] PHASE-044 — G11 / G12: đọc ô của tệp nhập C12-TS và trợ cấp C70a-HD (mẫu Excel của phần mềm) (đóng góp)

/** Ô tiền bắt buộc: trống → lỗi "Thiếu …"; không phải số → lỗi. */
function tien(e: string[], v: string | undefined, ten: string, batBuoc: boolean): number | null {
  const n = oSo(v);
  if (n === undefined) { if (batBuoc) e.push(`Thiếu ${ten}`); return null; }
  if (Number.isNaN(n)) { e.push(`${ten} "${t(v)}" không phải số`); return null; }
  return n;
}

export type C12Cells = { unitCode: string; period: string; bhxh: number; bhyt: number; bhtn: number; closingDue: number | null; note?: string };

/** Một dòng = một đơn vị BHXH × một kỳ, số phải đóng phát sinh trong kỳ của từng quỹ (phần doanh nghiệp + người lao động) như trên C12-TS. */
export function docC12(c: Cells): Doc<C12Cells> {
  const e: string[] = [];
  const period = oThang(c.period);
  if (!period) e.push(period === null ? `Kỳ "${t(c.period)}" không đọc được — ghi mm/yyyy` : 'Thiếu kỳ');
  const bhxh = tien(e, c.bhxh, 'số BHXH', true);
  const bhyt = tien(e, c.bhyt, 'số BHYT', true);
  const bhtn = tien(e, c.bhtn, 'số BHTN', true);
  const closingDue = tien(e, c.closingDue, 'số còn phải nộp cuối kỳ', false);
  return {
    value: { unitCode: t(c.unitCode), period: period ?? '', bhxh: bhxh ?? 0, bhyt: bhyt ?? 0, bhtn: bhtn ?? 0, closingDue, note: opt(c.note) },
    errors: e,
  };
}

export const TT_KIND = { sickness: 'Ốm đau', maternity: 'Thai sản', recovery: 'Dưỡng sức phục hồi sức khoẻ' } as const;
const TT_EXTRA: Record<string, keyof typeof TT_KIND> = { om: 'sickness', 'om dau': 'sickness', 'thai san': 'maternity', 'duong suc': 'recovery', dsphsk: 'recovery' };
export type TraThayCells = {
  employeeCode: string; kind: keyof typeof TT_KIND; decisionNo: string; decisionDate: string; days: number | null; amount: number; payPeriod: string; note?: string;
};

/** Một dòng = một người được hưởng theo một quyết định / danh sách duyệt (C70a-HD); kỳ trả = tháng trả cùng bảng lương. */
export function docTraThay(c: Cells): Doc<TraThayCells> {
  const e: string[] = [];
  const kind = oNhan(c.kind, TT_KIND, TT_EXTRA);
  if (!kind) e.push(kind === null ? `Loại trợ cấp "${t(c.kind)}" phải là ${Object.values(TT_KIND).join(', ')}` : 'Thiếu loại trợ cấp');
  if (!t(c.decisionNo)) e.push('Thiếu số quyết định / danh sách BHXH duyệt');
  const date = oNgay(c.decisionDate);
  if (!date) e.push(date === null ? `Ngày quyết định "${t(c.decisionDate)}" không đọc được — ghi dd/mm/yyyy` : 'Thiếu ngày quyết định');
  const days = tien(e, c.days, 'số ngày', false);
  const amount = tien(e, c.amount, 'số tiền', true);
  const pay = oThang(c.payPeriod);
  if (!pay) e.push(pay === null ? `Kỳ trả "${t(c.payPeriod)}" không đọc được — ghi mm/yyyy` : 'Thiếu kỳ trả');
  return {
    value: {
      employeeCode: t(c.employeeCode), kind: kind ?? 'sickness', decisionNo: t(c.decisionNo), decisionDate: date ?? '', days, amount: amount ?? 0,
      payPeriod: pay ?? '', note: opt(c.note),
    },
    errors: e,
  };
}

// ── Đầu vào bảng lương nháp ──────────────────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-22 04:50 PM khanhtd] PHASE-044 — nhập Excel bảng lương: đọc ô công, làm thêm, khoản nhập nhanh, tạm ứng, khoản trừ (đóng góp)

/** Ô công / giờ (lấy từ bảng công khi bảng công đã chốt). */
export const BL_DAY_KEYS = ['paidDays', 'unpaidDays', 'otWeekday', 'otWeekend', 'otHoliday', 'nightHours', 'otNightHours'] as const;
/** Ô tiền trừ / tạm ứng của dòng. */
export const BL_MONEY_KEYS = ['advance', 'recovery', 'otherDeductions'] as const;
export type BlDayKey = (typeof BL_DAY_KEYS)[number];
export type BlMoneyKey = (typeof BL_MONEY_KEYS)[number];
const BL_TEN: Record<BlDayKey | BlMoneyKey, string> = {
  paidDays: 'Công hưởng lương', unpaidDays: 'Nghỉ không lương', otWeekday: 'Làm thêm ngày thường', otWeekend: 'Làm thêm ngày nghỉ tuần',
  otHoliday: 'Làm thêm ngày lễ', nightHours: 'Giờ đêm', otNightHours: 'Làm thêm ban đêm', advance: 'Tạm ứng thêm', recovery: 'Thu hồi bồi thường',
  otherDeductions: 'Trừ khác',
};
export type BangLuongCells = {
  employeeCode: string;
  /** Chỉ ô có giá trị; ô trống = giữ số đang có trên bảng nháp. */
  set: Partial<Record<BlDayKey | BlMoneyKey, number>>;
  /** Khoản nhập nhanh theo mã (NANG_SUAT, AN_CA, PHU_CAP_KHAC); 0 = bỏ khoản. */
  quick: Record<string, number>;
};

/**
 * Một dòng = một nhân viên của bảng lương nháp. Ô trống giữ số cũ; số âm bị từ chối. Bảng lấy công từ bảng công đã chốt
 * (`fromTimesheet`) thì ô công / giờ phải để trống — sửa ở bảng công (NSU06), không đè ở đây.
 */
export function docBangLuong(c: Cells, quickItems: readonly { code: string; label: string }[], fromTimesheet: boolean): Doc<BangLuongCells> {
  const e: string[] = [];
  const set: BangLuongCells['set'] = {};
  const quick: Record<string, number> = {};
  const doc = (v: string | undefined, ten: string): number | undefined => {
    const n = oSo(v);
    if (n === undefined) return undefined;
    if (Number.isNaN(n)) { e.push(`${ten} "${t(v)}" không phải số`); return undefined; }
    if (n < 0) { e.push(`${ten} không được âm`); return undefined; }
    return n;
  };
  for (const k of BL_DAY_KEYS) {
    const n = doc(c[k], BL_TEN[k]);
    if (n === undefined) continue;
    if (fromTimesheet) { e.push(`${BL_TEN[k]}: bảng lương lấy công từ bảng công đã chốt — để trống ô này, sửa ở Bảng công (NSU06)`); continue; }
    set[k] = n;
  }
  for (const k of BL_MONEY_KEYS) { const n = doc(c[k], BL_TEN[k]); if (n !== undefined) set[k] = n; }
  for (const q of quickItems) { const n = doc(c[q.code], q.label); if (n !== undefined) quick[q.code] = n; }
  return { value: { employeeCode: t(c.employeeCode), set, quick }, errors: e };
}
