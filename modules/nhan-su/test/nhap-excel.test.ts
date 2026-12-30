/** Nhập Excel nhân sự — đọc ô (hàm thuần, không CSDL). */
// [2026-12-16 10:27 PM khanhtd] PHASE-044 — nhập Excel: test đọc ô hồ sơ, người phụ thuộc, hợp đồng, ngày công (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  docHopDong, docNgayCong, docNguoiPhuThuoc, docNhanVien, gopNguoiPhuThuoc, hoSoGop, hoSoMoi, oCo, oNgay, oNhan, oSo, oThang, oVung, NV_STATUS,
} from '../api/domain/nhap-excel.js';

describe('nhập Excel — đọc ô', () => {
  it('ngày: dd/mm/yyyy, d/m/yy, yyyy-mm-dd, số ngày Excel; ngày không có thật → null; trống → ""', () => {
    expect([oNgay('01/11/2026'), oNgay('1/2/26'), oNgay('2026-3-5'), oNgay('46327'), oNgay('31/02/2026'), oNgay(''), oNgay('abc')])
      .toEqual(['2026-11-01', '2026-02-01', '2026-03-05', '2026-11-01', null, '', null]);
  });
  it('tháng: mm/yyyy, yyyy-mm, một ngày; tháng 13 → null', () => {
    expect([oThang('3/2026'), oThang('2026-03'), oThang('15/03/2026'), oThang('13/2026'), oThang(' ')]).toEqual(['2026-03', '2026-03', '2026-03', null, '']);
  });
  it('có / không, số, vùng, nhãn không dấu', () => {
    expect([oCo('Có'), oCo('x'), oCo('KHÔNG'), oCo(''), oCo('hmm')]).toEqual([true, true, false, undefined, null]);
    expect([oSo('10.000.000'), oSo('1,000,000'), oSo('7,5'), oSo(''), Number.isNaN(oSo('mười'))]).toEqual([10000000, 1000000, 7.5, undefined, true]);
    expect([oVung('II'), oVung('Vùng IV'), oVung('3'), oVung('V'), oVung('')]).toEqual([2, 4, 3, null, undefined]);
    expect([oNhan('chinh thuc', NV_STATUS), oNhan('official', NV_STATUS), oNhan('Nghỉ', NV_STATUS)]).toEqual(['official', 'official', null]);
  });
});

describe('nhập Excel — dựng đầu vào', () => {
  it('hồ sơ mới lấy mặc định của form; cập nhật chỉ đè ô có giá trị', () => {
    const d = docNhanVien({ code: 'NV1', fullName: 'A', branchCode: 'CN01', hireDate: '01/11/2026', costGroup: 'Bán hàng', unionMember: 'x' });
    expect(d.errors).toEqual([]);
    const moi = hoSoMoi(d.value);
    expect([moi.status, moi.wageRegion, moi.costGroup, moi.unionMember, moi.taxResident, moi.annualLeaveBase]).toEqual(['probation', 1, 'selling', true, true, 12]);
    const gop = hoSoGop({ ...moi, note: 'cũ', idNumber: '001200000001' }, docNhanVien({ code: 'NV1', note: 'mới' }).value);
    expect([gop.fullName, gop.note, gop.idNumber, gop.costGroup]).toEqual(['A', 'mới', '001200000001', 'selling']);
  });
  it('ô sai báo theo tên cột', () => {
    expect(docNhanVien({ code: 'NV1', wageRegion: 'V', status: 'Tạm nghỉ', annualLeaveBase: '13' }).errors).toHaveLength(3);
    expect(docHopDong({ contractNo: 'HD1', kind: 'Hợp đồng miệng', startDate: '', baseSalary: 'abc' }).errors).toEqual([
      expect.stringContaining('Loại hợp đồng'), 'Thiếu ngày bắt đầu', expect.stringContaining('Lương cơ bản'),
    ]);
    expect(docNgayCong({ employeeCode: 'NV1', date: '01/12/2026', code: 'ZZ', otHours: '30' }).errors).toHaveLength(2);
    // mã G làm theo giờ: cột Giờ làm (G)
    expect(docNgayCong({ employeeCode: 'NV1', date: '01/12/2026', code: 'g', workHours: '3' })).toMatchObject({ errors: [], value: { code: 'G', workHours: 3 } });
    expect(docNgayCong({ employeeCode: 'NV1', date: '01/12/2026', code: 'G', workHours: '30' }).errors).toHaveLength(1);
  });
  it('hợp đồng: nhãn và từ quen gọi đều nhận', () => {
    expect([docHopDong({ kind: 'không thời hạn' }).value.kind, docHopDong({ kind: 'XĐTH' }).value.kind, docHopDong({ probationLevel: 'đại học' }).value.probationLevel])
      .toEqual(['indefinite', 'fixed_term', 'cao_dang']);
  });
  it('hợp đồng: kiểu lương trống = gross; Net kèm lương đóng BH; Gross mà ghi lương đóng BH, kiểu lương lạ → lỗi', () => {
    const base = { contractNo: 'HD1', employeeCode: 'NV1', kind: 'Không xác định thời hạn', startDate: '01/11/2026', baseSalary: '20.000.000' };
    const doc = (x: Record<string, string>) => { const d = docHopDong({ ...base, ...x }); return [d.value.salaryType, d.value.insSalary, d.errors.length]; };
    expect([doc({}), doc({ salaryType: 'NET', insSalary: '10.000.000' }), doc({ salaryType: 'gross', insSalary: '1' })]).toEqual([['gross', null, 0], ['net', 10000000, 0], ['gross', 1, 1]]);
    expect(docHopDong({ ...base, salaryType: 'khoán', insSalary: 'abc' }).errors).toEqual([expect.stringContaining('Kiểu lương'), expect.stringContaining('Lương đóng BH')]);
  });
  it('người phụ thuộc: trùng CCCD thì thay; không giấy tờ thì so họ tên', () => {
    const a = docNguoiPhuThuoc({ employeeCode: 'NV1', fullName: 'Con A', relation: 'Con', idNumber: '001', fromMonth: '01/2026' }).value;
    const { employeeCode: _c, ...dep } = a;
    const g1 = gopNguoiPhuThuoc([], dep);
    const g2 = gopNguoiPhuThuoc(g1.list, { ...dep, fullName: 'Con A đổi tên', toMonth: '2026-06' });
    const g3 = gopNguoiPhuThuoc(g2.list, { fullName: 'con b', relation: 'Con', fromMonth: '2026-02' });
    const g4 = gopNguoiPhuThuoc(g3.list, { fullName: 'Con B', relation: 'Con', fromMonth: '2026-03' });
    expect([g1.action, g2.action, g3.action, g4.action]).toEqual(['create', 'update', 'create', 'update']);
    expect(g4.list.map((x) => [x.fullName, x.fromMonth])).toEqual([['Con A đổi tên', '2026-01'], ['Con B', '2026-03']]);
  });
  // [2026-12-18 09:43 AM khanhtd] PHASE-044 — G22 / NT-NS-009: nhập Excel cập nhật NPT không làm mất trạng thái đăng ký (đóng góp)
  it('người phụ thuộc: dòng nhập cập nhật cùng người giữ trạng thái đăng ký, ngày nộp đang có', () => {
    const cur = { fullName: 'Con A', relation: 'Con', idNumber: '001', fromMonth: '2026-01', regStatus: 'registered' as const, regSubmittedOn: '2026-01-05' };
    const g = gopNguoiPhuThuoc([cur], { fullName: 'Con A', relation: 'Con', idNumber: '001', fromMonth: '2026-01', toMonth: '2026-12' });
    expect(g.list.map((x) => [x.toMonth, x.regStatus, x.regSubmittedOn])).toEqual([['2026-12', 'registered', '2026-01-05']]);
  });
});
