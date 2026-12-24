// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): test thuần luật hồ sơ, hợp đồng lao động; tham số là dữ liệu giả truyền vào (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  canTransit, checkContract, checkEmployee, daysInclusive, expiringSoon, lastDayWithin, monthsOverlap, parseHolidays, workdaysInclusive,
  type ContractIn, type EmployeeIn, type OtherContract,
} from '../api/domain/rules.js';

const emp = (over: Partial<EmployeeIn> = {}): EmployeeIn => ({
  code: 'NV001', fullName: 'Nguyễn Văn A', branchCode: 'CN01', hireDate: '2026-03-01', wageRegion: 1, status: 'probation',
  idNumber: '001200000001', personalTaxCode: '001200000001', dependents: [], ...over,
});
const codes = (f: { code: string; level: string }[], level?: string) => f.filter((x) => !level || x.level === level).map((x) => x.code);

// Tham số giả để kiểm phép so (giá trị thật đọc ở thư viện lúc chạy).
const P = { minWage: 5_000_000, probationMaxDays: 60, fixedTermMaxMonths: 36 };
const ct = (over: Partial<ContractIn> = {}): ContractIn => ({ kind: 'fixed_term', startDate: '2026-01-01', endDate: '2026-12-31', baseSalary: 8_000_000, insured: true, ...over });
const other = (over: Partial<OtherContract> = {}): OtherContract => ({ id: '9', contractNo: 'HD-9', kind: 'fixed_term', status: 'terminated', startDate: '2024-01-01', endDate: '2024-12-31', ...over });

describe('PHASE-044 B1 — hồ sơ nhân viên', () => {
  it('hồ sơ đủ thì không có lỗi chặn', () => {
    expect(codes(checkEmployee(emp()), 'block')).toEqual([]);
  });
  it('mã có dấu cách, thiếu tên, ngày sai, vùng 5 → chặn từng ô', () => {
    expect(codes(checkEmployee(emp({ code: 'NV 01', fullName: ' ', hireDate: '2026-02-30', wageRegion: 5 })), 'block'))
      .toEqual(['NS_NV_CODE_FORMAT', 'NS_NV_NAME_REQUIRED', 'NS_NV_HIRE_DATE', 'NS_NV_REGION']);
  });
  it('CCCD không đủ 12 số, MST 11 số → chặn; trống → chỉ nhắc', () => {
    expect(codes(checkEmployee(emp({ idNumber: '12345', personalTaxCode: '12345678901' })), 'block')).toEqual(['NS_NV_ID_FORMAT', 'NS_NV_TAX_FORMAT']);
    const f = checkEmployee(emp({ idNumber: null, personalTaxCode: '' }));
    expect(codes(f, 'block')).toEqual([]);
    expect(codes(f, 'warn')).toEqual(['NS_NV_ID_MISSING', 'NS_NV_TAX_MISSING']);
  });
  it('người phụ thuộc: tháng sai dạng, tháng kết thúc trước tháng bắt đầu', () => {
    const f = checkEmployee(emp({ dependents: [
      { fullName: 'Con 1', relation: 'Con', fromMonth: '2026-13' },
      { fullName: 'Con 2', relation: 'Con', fromMonth: '2026-05', toMonth: '2026-03' },
    ] }));
    expect(f.filter((x) => x.level === 'block').map((x) => [x.code, x.field])).toEqual([
      ['NS_NPT_MONTH', 'dependents[0].fromMonth'], ['NS_NPT_MONTH_ORDER', 'dependents[1].toMonth'],
    ]);
  });
  it('hai khoảng tháng giao nhau (trống = còn hiệu lực)', () => {
    expect(monthsOverlap({ fromMonth: '2026-03' }, { fromMonth: '2025-01', toMonth: '2026-03' })).toBe(true);
    expect(monthsOverlap({ fromMonth: '2026-04' }, { fromMonth: '2025-01', toMonth: '2026-03' })).toBe(false);
  });
});

describe('PHASE-044 B1 — hợp đồng lao động', () => {
  it('đếm ngày', () => {
    expect(daysInclusive('2026-01-01', '2026-03-01')).toBe(60);
    expect(workdaysInclusive('2026-12-07', '2026-12-13')).toBe(6); // T2 → CN: trừ Chủ nhật
    expect(workdaysInclusive('2026-12-07', '2026-12-13', ['2026-12-08', '2026-12-13'])).toBe(5); // E3: bỏ ngày lễ; lễ rơi Chủ nhật không trừ hai lần
    expect(parseHolidays(' 2027-01-01, sai;2026-12-30 2027-01-01')).toEqual(['2026-12-30', '2027-01-01']);
    expect(lastDayWithin('2026-01-15', 36)).toBe('2029-01-14');
    expect(lastDayWithin('2026-01-31', 1)).toBe('2026-02-27');
  });
  it('F1 (R35): hợp đồng thử việc riêng có tích đóng BH → NS_HD_PROBATION_INSURED; bỏ tích thì được; HĐLĐ có đóng BH vẫn được', () => {
    const p = ct({ kind: 'probation', probationLevel: 'cao_dang', startDate: '2026-01-01', endDate: '2026-02-28' });
    expect(codes(checkContract({ ...p, insured: true }, P, []))).toEqual(['NS_HD_PROBATION_INSURED']);
    expect(checkContract({ ...p, insured: false }, P, [])).toEqual([]);
    expect(checkContract(ct({ insured: true }), P, [])).toEqual([]);
  });
  it('hợp đồng hợp lệ thì không có lỗi', () => {
    expect(checkContract(ct(), P, [])).toEqual([]);
  });
  it('lương dưới tối thiểu vùng → NS_HD_BELOW_MIN_WAGE', () => {
    expect(codes(checkContract(ct({ baseSalary: 4_999_999 }), P, []))).toEqual(['NS_HD_BELOW_MIN_WAGE']);
  });
  it('thử việc 61 ngày với hạn 60 → NS_HD_PROBATION_TOO_LONG; 60 ngày thì được', () => {
    const p = ct({ kind: 'probation', insured: false, probationLevel: 'cao_dang', startDate: '2026-01-01', endDate: '2026-03-02' });
    expect(codes(checkContract(p, P, []))).toEqual(['NS_HD_PROBATION_TOO_LONG']);
    expect(checkContract({ ...p, endDate: '2026-03-01' }, P, [])).toEqual([]);
  });
  it('thử việc mức "khác" tính ngày làm việc (trừ Chủ nhật)', () => {
    const p = ct({ kind: 'probation', insured: false, probationLevel: 'khac', startDate: '2026-12-07', endDate: '2026-12-13' }); // 6 ngày làm việc
    expect(checkContract(p, { ...P, probationMaxDays: 6 }, [])).toEqual([]);
    expect(codes(checkContract({ ...p, endDate: '2026-12-14' }, { ...P, probationMaxDays: 6 }, []))).toEqual(['NS_HD_PROBATION_TOO_LONG']);
  });
  it('xác định thời hạn quá 36 tháng → NS_HD_FIXED_TOO_LONG', () => {
    expect(checkContract(ct({ startDate: '2026-01-15', endDate: '2029-01-14' }), P, [])).toEqual([]);
    expect(codes(checkContract(ct({ startDate: '2026-01-15', endDate: '2029-01-15' }), P, []))).toEqual(['NS_HD_FIXED_TOO_LONG']);
  });
  it('T030-NSU-2: đã ký hai hợp đồng xác định thời hạn → hợp đồng xác định thời hạn thứ ba bị chặn, không xác định thời hạn thì được', () => {
    const two = [other({ id: '1', contractNo: 'HD-1' }), other({ id: '2', contractNo: 'HD-2', startDate: '2025-01-01', endDate: '2025-12-31' })];
    expect(codes(checkContract(ct(), P, two))).toEqual(['NS_HD_FIXED_THIRD']);
    expect(checkContract(ct({ kind: 'indefinite', endDate: null }), P, two)).toEqual([]);
    // Bản nháp / đã huỷ không tính là đã ký.
    expect(checkContract(ct(), P, [two[0]!, other({ id: '3', status: 'cancelled' })])).toEqual([]);
  });
  it('trùng thời gian với hợp đồng đang hiệu lực → NS_HD_OVERLAP', () => {
    const running = other({ id: '5', contractNo: 'HD-5', kind: 'indefinite', status: 'running', startDate: '2025-06-01', endDate: null });
    expect(codes(checkContract(ct(), P, [running]))).toEqual(['NS_HD_OVERLAP']);
  });
  it('thiếu ngày kết thúc / mức thử việc → chặn ở khuôn, không kiểm tiếp', () => {
    expect(codes(checkContract(ct({ endDate: null }), P, []))).toEqual(['NS_HD_END_REQUIRED']);
    expect(codes(checkContract(ct({ kind: 'probation', insured: false, probationLevel: null }), P, []))).toEqual(['NS_HD_PROBATION_LEVEL']);
  });
  it('sắp hết hạn trong 30 ngày', () => {
    expect(expiringSoon({ status: 'running', endDate: '2027-01-06' }, '2026-12-07')).toBe(true);
    expect(expiringSoon({ status: 'running', endDate: '2027-01-07' }, '2026-12-07')).toBe(false);
    expect(expiringSoon({ status: 'draft', endDate: '2026-12-10' }, '2026-12-07')).toBe(false);
  });
  it('chuyển trạng thái: chỉ bản nháp được sửa / duyệt / huỷ; chỉ hợp đồng hiệu lực được chấm dứt', () => {
    expect(canTransit('draft', 'duyet').ok).toBe(true);
    expect(canTransit('running', 'sua').ok).toBe(false);
    expect(canTransit('running', 'cham-dut').ok).toBe(true);
    expect(canTransit('terminated', 'cham-dut').ok).toBe(false);
  });
});
