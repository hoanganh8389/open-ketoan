/** PHASE-044 G06 — mẫu in 02-LĐTL (cột ký nhận, cộng, dòng bảo mật không in) và phiếu lương từng người. */
// [2026-12-16 04:07 PM khanhtd] PHASE-044 — G06: test hàm dựng HTML in (đóng góp)
import { describe, expect, it } from 'vitest';
import { bang02LDTL, banNhap, cotLuong, phieuLuong } from '../web/in-luong.js';
import type { PayLine, PayResult, Run } from '../web/lib.js';

const res = (gross: number, advance: number): PayResult => {
  const ins = { bhxh: gross * 0.08, bhyt: gross * 0.015, bhtn: gross * 0.01 };
  const total = ins.bhxh + ins.bhyt + ins.bhtn;
  const pit = 100_000;
  const net = gross - total - pit;
  return {
    earnings: [{ code: 'LUONG', label: 'Lương theo công', amount: gross }], gross, hourRate: 0,
    insSalary: { bhxh: gross, bhtn: gross, contributes: true }, employeeIns: { total, ...ins }, employerIns: { total: 0, bhxh: 0, bhyt: 0, bhtn: 0, kpcd: 0 },
    unionFee: 0, exempt: { meal: 0, ot: 0 }, taxableIncome: 0, deductions: { self: 0, dependents: 0, insurance: total },
    assessable: 0, pit, net, advance, transfer: net - advance, employerCost: gross,
  };
};
const line = (code: string, gross: number, advance = 0, masked = false): PayLine => ({
  id: code, employeeId: `e-${code}`, employeeCode: code, employeeName: `Nhân viên ${code}`, contractNo: '', warnings: [], masked,
  inputs: masked ? null : { employeeId: `e-${code}`, paidDays: 26, unpaidDays: 0, otWeekday: 0, otWeekend: 0, otHoliday: 0, nightHours: 0, otNightHours: 0, items: [], advance, recovery: 0, otherDeductions: 0 },
  result: masked ? null : res(gross, advance),
});
const run = (status: Run['status'], lines: PayLine[]) => ({ id: 'r', period: '2027-01', branchCode: 'CN01', status, lines } as unknown as Run);

describe('02-LĐTL', () => {
  it('khấu trừ = BH NLĐ + thuế; kỳ II = thực lĩnh − tạm ứng (12.000.000, tạm ứng 2.000.000)', () => {
    const x = cotLuong(line('NV1', 12_000_000, 2_000_000))!;
    expect([x.bhxh, x.bhyt, x.bhtn, x.pit, x.deduct]).toEqual([960_000, 180_000, 120_000, 100_000, 1_360_000]);
    expect([x.net, x.transfer]).toEqual([10_640_000, 8_640_000]);
  });
  it('có cột ký nhận, dòng cộng, bỏ dòng bảo mật và ghi số dòng ẩn', () => {
    const h = bang02LDTL(run('approved', [line('NV1', 12_000_000, 2_000_000), line('NV2', 6_000_000), line('NV3', 0, 0, true)]), 'Chi nhánh 1');
    expect(h).toContain('Mẫu số 02 - LĐTL');
    expect(h).toContain('Ký nhận');
    expect(h).toContain('NV2');
    expect(h).not.toContain('NV3');
    expect(h).toContain('Có 1 dòng thuộc nhóm lương bảo mật');
    expect(h).toContain(new Intl.NumberFormat('vi-VN').format(18_000_000));
    expect(h).not.toContain('BẢN TÍNH THỬ');
  });
  it('bảng chưa duyệt in kèm dòng BẢN TÍNH THỬ', () => {
    expect([banNhap({ status: 'draft' }), banNhap({ status: 'submitted' }), banNhap({ status: 'posted' })]).toEqual([true, true, false]);
    expect(bang02LDTL(run('draft', [line('NV1', 6_000_000)]), 'X')).toContain('BẢN TÍNH THỬ');
  });
});

describe('phiếu lương', () => {
  it('một người một trang, dòng bảo mật không có phiếu, chuỗi được thoát', () => {
    const r = run('paid', []);
    const h = phieuLuong(r, line('NV1', 12_000_000, 2_000_000), '<Đơn vị>');
    expect(h).toContain('PHIẾU LƯƠNG');
    expect(h).toContain('Còn được nhận');
    expect(h).toContain('&lt;Đơn vị&gt;');
    expect(phieuLuong(r, line('NV3', 0, 0, true), 'X')).toBe('');
    expect(h).not.toContain('Trợ cấp BHXH');
  });
  // [2026-12-21 11:09 AM khanhtd] PHASE-044 — G12 / NT-NS-006: trợ cấp BHXH trên phiếu lương (đóng góp)
  it('trợ cấp BHXH: ghi riêng sau "Còn được nhận" 8.640.000, tổng 26.640.000; thu nhập, thực lĩnh không đổi; chỉ của người đó', () => {
    const r = { ...run('paid', []), benefits: [
      { employeeId: 'e-NV1', kind: 'maternity', decisionNo: 'QĐ<1>', amount: 18_000_000 }, { employeeId: 'e-NV2', kind: 'sickness', decisionNo: 'QĐ2', amount: 500_000 },
    ] } as Run;
    const n = (x: number) => new Intl.NumberFormat('vi-VN').format(x);
    const h = phieuLuong(r, line('NV1', 12_000_000, 2_000_000), 'X');
    expect(h).toContain('Trợ cấp BHXH trả thay: Thai sản (quyết định QĐ&lt;1&gt;)');
    for (const x of [12_000_000, 10_640_000, 8_640_000, 18_000_000, 26_640_000]) expect(h).toContain(n(x));
    expect(h).not.toContain('QĐ2');
  });
});
