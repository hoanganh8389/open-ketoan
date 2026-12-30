/** Nhập Excel C12-TS, trợ cấp C70a-HD và bảng kê 20-ĐKT-TH — hàm thuần, không CSDL. */
// [2026-12-22 09:20 AM khanhtd] PHASE-044 — G11 / G12 / G22: test đọc ô C12-TS, C70a-HD; chia mục bảng kê 20-ĐKT-TH (đóng góp)
import { describe, expect, it } from 'vitest';
import { docC12, docTraThay } from '../api/domain/nhap-excel.js';
import { reg20Rows, type Reg20In } from '../api/domain/bao-cao.js';

describe('nhập C12-TS — đọc ô', () => {
  it('số kiểu Việt, kỳ mm/yyyy; số cuối kỳ không bắt buộc', () => {
    const d = docC12({ unitCode: ' BHXH-01 ', period: '2/2027', bhxh: '2.600.000', bhyt: '450000', bhtn: '200.000', note: ' ghi chú ' });
    expect(d.errors).toEqual([]);
    expect(d.value).toEqual({ unitCode: 'BHXH-01', period: '2027-02', bhxh: 2_600_000, bhyt: 450_000, bhtn: 200_000, closingDue: null, note: 'ghi chú' });
  });
  it('thiếu quỹ, chữ ở ô số, kỳ không đọc được → nêu từng ô', () => {
    const d = docC12({ unitCode: 'BHXH-01', period: '13/2027', bhxh: 'abc', bhyt: '', bhtn: '1', closingDue: 'x' });
    expect(d.errors).toEqual(['Kỳ "13/2027" không đọc được — ghi mm/yyyy', 'số BHXH "abc" không phải số', 'Thiếu số BHYT', 'số còn phải nộp cuối kỳ "x" không phải số']);
  });
});

describe('nhập trợ cấp C70a-HD — đọc ô', () => {
  const ok = { employeeCode: 'NV1', kind: 'Thai sản', decisionNo: 'QĐ-1', decisionDate: '05/02/2027', days: '', amount: '18.000.000', payPeriod: '02/2027' };
  it('loại theo chữ có dấu hoặc không dấu; số ngày không bắt buộc', () => {
    expect(docTraThay(ok)).toEqual({ value: { ...ok, kind: 'maternity', decisionDate: '2027-02-05', days: null, amount: 18_000_000, payPeriod: '2027-02', note: undefined }, errors: [] });
    expect([docTraThay({ ...ok, kind: 'om dau' }).value.kind, docTraThay({ ...ok, kind: 'Dưỡng sức phục hồi sức khoẻ' }).value.kind]).toEqual(['sickness', 'recovery']);
  });
  it('loại lạ, thiếu số quyết định, ngày sai, thiếu tiền, kỳ trả sai → lỗi', () => {
    const d = docTraThay({ ...ok, kind: 'Nghỉ mát', decisionNo: '', decisionDate: '31/02/2027', amount: '', payPeriod: 'x' });
    expect(d.errors).toEqual([
      'Loại trợ cấp "Nghỉ mát" phải là Ốm đau, Thai sản, Dưỡng sức phục hồi sức khoẻ', 'Thiếu số quyết định / danh sách BHXH duyệt',
      'Ngày quyết định "31/02/2027" không đọc được — ghi dd/mm/yyyy', 'Thiếu số tiền', 'Kỳ trả "x" không đọc được — ghi mm/yyyy',
    ]);
  });
});

describe('bảng kê 20-ĐKT-TH — chia mục', () => {
  const base: Reg20In = {
    id: 'a', employeeCode: 'NV1', employeeName: 'A', branchCode: 'CN01', employeeTaxCode: '8000000001', name: 'Con A', relation: 'Con',
    birthDate: '2018-01-01', taxCode: null, idNumber: '001', fromMonth: '2027-01', toMonth: null, needsRegistration: true, regStatus: 'none',
  };
  it('chưa có MST → 3.1, có MST → 3.2; đã nộp / đã đăng ký / không cần đăng ký → không kê', () => {
    const r = reg20Rows([
      base, { ...base, id: 'b', taxCode: '8000000002', idNumber: null, birthDate: null },
      { ...base, id: 'c', regStatus: 'submitted' }, { ...base, id: 'd', regStatus: 'registered' }, { ...base, id: 'e', needsRegistration: false },
    ]);
    // F12 (kế toán chốt 24/12): mục 3.2 cũng ghi đủ ngày sinh, số định danh → thiếu thì nêu
    expect(r.map((x) => [x.id, x.part, x.missing])).toEqual([['a', '3.1', []], ['b', '3.2', ['Chưa có số định danh', 'Chưa có ngày sinh']]]);
  });
  it('3.1 thiếu số định danh, ngày sinh; nhân viên chưa có MST → nêu ô còn thiếu', () => {
    const [x] = reg20Rows([{ ...base, idNumber: null, birthDate: null, employeeTaxCode: null }]);
    expect(x!.missing).toEqual(['Chưa có số định danh', 'Chưa có ngày sinh', 'Nhân viên chưa có MST']);
  });
});
