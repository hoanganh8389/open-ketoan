// [2026-12-21 07:00 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: test logic thuần màn nhập tồn khởi đầu — dữ liệu giả theo phiếu §3 (đóng góp)
/** NT-KHO-018 — logic thuần của màn Nhập tồn khởi đầu (TI17). Dữ liệu giả, không lấy từ tệp của đơn vị. */
import { describe, expect, it } from 'vitest';
import { theoLo, chuanHoa, docDong, docKhoaPhieu, docSo, dungCay, dvtTheoDanhMuc, ghiChuCanTon, GHI_CHU_TOI_DA, tonNhapTay, kyGiaVon, lapKeHoach, laDongBo, loiDong, maNhomTuTen, timCapGop, tonCapKhop, type DongNhap, type DongTep, type NhomCo } from '../web/lib/nhap-ton';

const dong = (x: Partial<DongTep> & { ma: string }): DongTep => ({ row: 2, loai: 'Hàng hóa', nhom: 'Rau , củ , quả', maVach: '', ten: `Hàng ${x.ma}`, giaBan: 10000, giaVon: 6000, ton: 5, ...x });
const NHOM_CO: NhomCo[] = [{ code: 'CCDC', name: 'Công cụ dụng cụ', parentCode: null, skuCode: 'CCDC', role: 'tool' }, { code: '11', name: 'Sữa bột', parentCode: null, skuCode: '11' }];

describe('đọc số', () => {
  it('ô Excel đã định dạng và kiểu gõ Việt', () => {
    expect(docSo('13,000')).toBe(13000);
    expect(docSo('53,448.27')).toBe(53448.27);
    expect(docSo('0.25')).toBe(0.25);
    expect(docSo('0,25')).toBe(0.25);
    expect(docSo('1.586.384.334,69')).toBe(1586384334.69);
    expect(docSo('-8')).toBe(-8);
    expect(docSo('(3)')).toBe(-3);
    expect(docSo('')).toBeNull();
    expect(docSo('abc')).toBeNull();
    expect(docSo(42)).toBe(42);
  });
});

describe('đọc dòng', () => {
  it('dòng trống bỏ; dòng có mã thì đủ 8 cột', () => {
    expect(docDong({}, 3)).toBeNull();
    expect(docDong({ loai: 'Hàng hóa', nhom: 'Hoa quả', ma: 'SP900001', ten: ' Nho  đỏ ', giaBan: '79,000', giaVon: '53,448.27', ton: '0.25' }, 2))
      .toEqual({ row: 2, loai: 'Hàng hóa', nhom: 'Hoa quả', ma: 'SP900001', maVach: '', ten: 'Nho đỏ', giaBan: 79000, giaVon: 53448.27, ton: 0.25, dvt: '' });
  });
  it('lỗi chặn: thiếu mã, mã có khoảng trắng, thiếu nhóm, tồn không phải số', () => {
    expect(loiDong(dong({ ma: '' }))).toContain('thieu_ma');
    expect(loiDong(dong({ ma: 'SP 1' }))).toContain('ma_khoang_trang');
    expect(loiDong(dong({ ma: 'A', nhom: '' }))).toContain('thieu_nhom');
    expect(loiDong(dong({ ma: 'A', ton: null }))).toContain('ton_khong_so');
    expect(loiDong(dong({ ma: 'A' }))).toEqual([]);
  });
});

describe('chuẩn hoá (R04, R06)', () => {
  it('bỏ nhóm Chạy Pot; tồn âm ghi 0; giá vốn 0 không ghi giá vốn', () => {
    expect(laDongBo({ nhom: 'Chạy  Pot' })).toBe(true);
    const r = chuanHoa([dong({ ma: 'P1', nhom: 'Chạy Pot' }), dong({ ma: 'A', ton: -8 }), dong({ ma: 'B', giaVon: 0 }), dong({ ma: 'C', ton: 1.5, giaVon: 1000.456 })]);
    expect(r.map((d) => d.ma)).toEqual(['A', 'B', 'C']);
    expect(r[0]).toMatchObject({ tonGhi: 0, canhBao: ['ton_am'] });
    expect(r[1]).toMatchObject({ giaVonGhi: null, canhBao: ['gia_von_0'] });
    expect(r[2]).toMatchObject({ tonGhi: 1.5, giaVonGhi: 1000.46, canhBao: ['ton_le'] });
  });
  it('vật tư tiêu hao → CCDC; tài sản dưới 30 triệu → CCDC, từ 30 triệu → không nhập, cảnh báo', () => {
    const r = chuanHoa([dong({ ma: 'V', nhom: 'Vật Tư Tiêu Hao' }), dong({ ma: 'T1', nhom: 'Tài Sản Cố Đinh', giaVon: 151666.67 }), dong({ ma: 'T2', nhom: 'Tài sản cố định', giaVon: 30_000_000 })]);
    expect(r.map((d) => d.dich)).toEqual(['ccdc', 'ccdc', 'khong']);
    expect(r[2]!.canhBao).toContain('tscd_lon');
  });
  it('tên dài cắt còn 50 ký tự, cảnh báo', () => {
    const [d] = chuanHoa([dong({ ma: 'L', ten: 'x'.repeat(60) })]);
    expect(d!.tenGhi).toHaveLength(50);
    expect(d!.canhBao).toContain('ten_dai');
  });
});

describe('cặp trùng tên (R05, Q2)', () => {
  it('gợi ý tỉ lệ từ tồn khi hai dòng là cùng lượng tồn (giá bán thùng có chiết khấu)', () => {
    const ds = chuanHoa([dong({ ma: 'LON', ten: 'Bia', giaBan: 13000, ton: 1656 }), dong({ ma: 'THUNG', ten: 'Bia', giaBan: 299000, ton: 69 })]);
    expect(timCapGop(ds)[0]!.tiLeGoiY).toBe(24);
  });
  it('gợi ý tỉ lệ từ giá bán, chờ người nhập quyết', () => {
    const ds = chuanHoa([dong({ ma: 'LON', ten: 'Bia lon X', giaBan: 13000 }), dong({ ma: 'THUNG', ten: 'Bia lon  x', giaBan: 299000 })]);
    expect(ds.every((d) => d.canhBao.includes('trung_ten'))).toBe(true);
    expect(timCapGop(ds)).toEqual([{ khoa: 'bia lon x', nho: 'LON', lon: 'THUNG', tiLeGoiY: 23, tiLe: null, trangThai: 'cho', dvtLon: '' }]);
  });
});

describe('cây nhóm (R02)', () => {
  it('Loại → cấp 1, Nhóm → cấp 2, mã ngắn còn trống; CCDC dưới nhóm cố định; tìm theo tên không tạo lại', () => {
    const ds = chuanHoa([dong({ ma: 'A' }), dong({ ma: 'B', nhom: 'Hoa quả' }), dong({ ma: 'V', nhom: 'Vật tư tiêu hao' })]);
    const c = dungCay(ds, NHOM_CO);
    expect(c.loi).toEqual([]);
    expect(c.tao).toEqual([
      { code: 'TK-HANG-HOA', name: 'Hàng hóa', parentCode: null, skuCode: '10' },
      { code: 'TK-RAU-CU-QUA', name: 'Rau , củ , quả', parentCode: 'TK-HANG-HOA', skuCode: '001' },
      { code: 'TK-HOA-QUA', name: 'Hoa quả', parentCode: 'TK-HANG-HOA', skuCode: '002' },
      { code: 'TK-VAT-TU-TIEU-HAO', name: 'Vật tư tiêu hao', parentCode: 'CCDC' },
    ]);
    const lan2 = dungCay(ds, [...NHOM_CO, ...c.tao.map((x) => ({ ...x, skuCode: x.skuCode ?? '' }))]);
    expect(lan2.tao).toEqual([]);
    expect([...lan2.maNhom.values()]).toEqual([...c.maNhom.values()]);
  });
  it('mã nhóm trùng thì thêm số', () => {
    const da = new Set(['TK-HOA-QUA']);
    expect(maNhomTuTen('Hoa quả', da)).toBe('TK-HOA-QUA-2');
  });
});

describe('kế hoạch ghi', () => {
  const chon = (ds: DongNhap[], dvt = 'Kg') => ds.map((d) => ({ ...d, dvt }));
  it('chặn khi còn cặp chưa quyết, thiếu ĐVT, thiếu kho', () => {
    const ds = chuanHoa([dong({ ma: 'LON', ten: 'Bia', giaBan: 13000 }), dong({ ma: 'THUNG', ten: 'Bia', giaBan: 299000 }), dong({ ma: 'A' })]);
    const cay = dungCay(ds, NHOM_CO);
    const kh = lapKeHoach(ds, timCapGop(ds), cay, { hang: '', ccdc: '' });
    expect(kh.chan).toEqual(expect.arrayContaining(['cap_cho:LON', 'thieu_dvt:A', 'thieu_kho']));
  });
  it('gộp: một mặt hàng hai ĐVT, tồn lấy theo dòng ĐVT nhỏ (dòng lớn là cùng lượng tồn), giá bán cả hai ĐVT', () => {
    // Tệp bán lẻ: 54 lon = 2 thùng (+ 6 lon lẻ) — cùng một lượng tồn, không cộng hai dòng.
    const ds = chon(chuanHoa([dong({ ma: 'LON', ten: 'Bia', giaBan: 13000, giaVon: 10000, ton: 54 }), dong({ ma: 'THUNG', ten: 'Bia', giaBan: 299000, giaVon: 240000, ton: 2 })]), 'Lon');
    const caps = timCapGop(ds).map((c) => ({ ...c, trangThai: 'gop' as const, tiLe: 24, dvtLon: 'Thùng' }));
    const kh = lapKeHoach(ds, caps, dungCay(ds, NHOM_CO), { hang: 'K1', ccdc: 'K2' });
    expect(kh.chan).toEqual([]);
    expect(kh.hang).toHaveLength(1);
    expect(kh.hang[0]!.units).toEqual([{ unit: 'Lon', ratio: 1, isDefault: true, isPurchaseDefault: true }, { unit: 'Thùng', ratio: 24 }]);
    expect(kh.ton).toEqual([{ row: 2, kho: 'K1', sku: 'LON', name: 'Bia', qty: 54 }]);
    expect(kh.giaVon).toEqual([{ sku: 'LON', unitCost: 10000 }]);
    expect(kh.lech).toEqual([]);
    expect(kh.gia).toEqual(expect.arrayContaining([{ sku: 'LON', unit: 'Lon', price: 13000 }, { sku: 'LON', unit: 'Thùng', price: 299000 }]));
  });
  it('gộp: tồn dòng ĐVT lớn không khớp thì vẫn lấy tồn ĐVT nhỏ và cảnh báo; dòng nhỏ thiếu giá vốn thì quy từ dòng lớn', () => {
    const ds = chon(chuanHoa([dong({ ma: 'LON', ten: 'Bia', giaBan: 13000, giaVon: 0, ton: 24 }), dong({ ma: 'THUNG', ten: 'Bia', giaBan: 299000, giaVon: 240000, ton: 5 })]), 'Lon');
    const caps = timCapGop(ds).map((c) => ({ ...c, trangThai: 'gop' as const, tiLe: 24, dvtLon: 'Thùng' }));
    const kh = lapKeHoach(ds, caps, dungCay(ds, NHOM_CO), { hang: 'K1', ccdc: 'K2' });
    expect(kh.ton.map((t) => t.qty)).toEqual([24]);
    expect(kh.giaVon).toEqual([{ sku: 'LON', unitCost: 10000 }]);
    expect(kh.lech).toEqual(['LON']);
    expect(tonCapKhop({ tonGhi: 1657 }, { tonGhi: 69 }, 24)).toBe(true);
    expect(tonCapKhop({ tonGhi: 1656 }, { tonGhi: 70 }, 24)).toBe(false);
  });
  it('tách: giữ hai mặt hàng, tên dòng ĐVT lớn thêm ĐVT để không trùng tên', () => {
    const ds = chon(chuanHoa([dong({ ma: 'LON', ten: 'Bia', giaBan: 13000 }), dong({ ma: 'THUNG', ten: 'Bia', giaBan: 299000 })]));
    const caps = timCapGop(ds).map((c) => ({ ...c, trangThai: 'tach' as const, dvtLon: 'Thùng' }));
    const kh = lapKeHoach(ds, caps, dungCay(ds, NHOM_CO), { hang: 'K1', ccdc: 'K2' });
    expect(kh.hang.map((h) => h.name)).toEqual(['Bia', 'Bia (Thùng)']);
  });
  it('CCDC vào kho vật tư, không tính vào tổng giá trị hàng hoá; tồn 0 không có dòng cân tồn; giá vốn trống không ghi', () => {
    const ds = chon(chuanHoa([dong({ ma: 'A', ton: 2, giaVon: 5000 }), dong({ ma: 'V', nhom: 'Vật tư tiêu hao', ton: 10, giaVon: 100 }), dong({ ma: 'Z', ton: 0 }), dong({ ma: 'G', ton: 3, giaVon: 0 })]));
    const kh = lapKeHoach(ds, [], dungCay(ds, NHOM_CO), { hang: 'K1', ccdc: 'K2' });
    expect(kh.ton.map((t) => [t.sku, t.kho, t.qty])).toEqual([['A', 'K1', 2], ['V', 'K2', 10], ['G', 'K1', 3]]);
    expect(kh.giaVon.map((g) => g.sku)).toEqual(['A', 'V']);
    expect(kh.tongGiaTri).toBe(10000);
  });
});

// [2026-12-21 11:30 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: cột ĐVT bán điền sẵn ĐVT; tồn ghi sửa tay (đóng góp)
describe('ĐVT bán từ tệp, tồn sửa tay', () => {
  it('cột ĐVT bán điền sẵn ĐVT của dòng; viết theo danh mục ĐVT; cặp gộp lấy ĐVT dòng lớn', () => {
    expect(docDong({ ma: 'A', ten: 'Táo', loai: 'Hàng hóa', nhom: 'Hoa quả', ton: '2', dvt: ' kg ' }, 2)?.dvt).toBe('kg');
    const [a] = chuanHoa([dong({ ma: 'A', dvt: 'Kg' })]);
    expect(a!.dvt).toBe('Kg');
    expect(dvtTheoDanhMuc('hộp', ['Gói', 'Hộp'])).toBe('Hộp');
    expect(dvtTheoDanhMuc('Bịch', ['Gói', 'Hộp'])).toBe('Bịch');
    const ds = chuanHoa([dong({ ma: 'LON', ten: 'Bia X', giaBan: 13000, dvt: 'Lon' }), dong({ ma: 'THUNG', ten: 'Bia X', giaBan: 299000, dvt: 'Thùng' })]);
    expect(timCapGop(ds)[0]!.dvtLon).toBe('Thùng');
    const cay = dungCay(ds.slice(0, 1), NHOM_CO);
    expect(lapKeHoach(ds.slice(0, 1), [], cay, { hang: 'K1', ccdc: 'K1' }).chan).toEqual([]);
  });
  it('tồn ghi gõ lại: không âm, trống = 0, chữ thì giữ số cũ; tồn âm sửa thành số dương thì có dòng cân tồn', () => {
    expect(tonNhapTay('12')).toBe(12);
    expect(tonNhapTay('0,385')).toBe(0.385);
    expect(tonNhapTay('-3')).toBe(0);
    expect(tonNhapTay('')).toBe(0);
    expect(tonNhapTay('abc')).toBeNull();
    const [d] = chuanHoa([dong({ ma: 'A', ton: -8, dvt: 'Cái' })]);
    const sua = { ...d!, tonGhi: 4 };
    const kh = lapKeHoach([sua], [], dungCay([sua], NHOM_CO), { hang: 'K1', ccdc: 'K1' });
    expect(kh.ton).toEqual([expect.objectContaining({ sku: 'A', qty: 4 })]);
  });
});

// [2026-12-22 12:20 AM Võ Hoàng] NGHIEM-THU — NT-KHO-018: vết sửa tay trong diễn giải phiếu, đọc khoá phiếu cho lịch sử (đóng góp)
describe('lịch sử nhập, vết sửa tay', () => {
  const nhan = { dau: 'Nhập tồn khởi đầu, ngày {ngay}.', sua: (n: number) => `Sửa tay ${n} dòng:`, con: (n: number) => `… và ${n} dòng khác` };
  it('chỉ dòng gõ lại tồn mới vào diễn giải; tồn âm để mặc định 0 không tính là sửa', () => {
    const ds = chuanHoa([dong({ ma: 'A', ton: -8 }), dong({ ma: 'B', ton: 3 }), dong({ ma: 'C', ton: -2 })]);
    expect(ghiChuCanTon(ds, '2026-10-31', nhan)).toBe('Nhập tồn khởi đầu, ngày 31/10/2026.');
    const sua = ds.map((d) => (d.ma === 'A' ? { ...d, tonGhi: 5 } : d.ma === 'B' ? { ...d, tonGhi: 2 } : d));
    expect(ghiChuCanTon(sua, '2026-10-31', nhan)).toBe('Nhập tồn khởi đầu, ngày 31/10/2026. Sửa tay 2 dòng: A: -8 → 5; B: 3 → 2');
  });
  it('dài quá 500 ký tự thì dừng, ghi số dòng còn lại', () => {
    const ds = chuanHoa(Array.from({ length: 80 }, (_, i) => dong({ ma: `SP${String(i).padStart(6, '0')}`, ton: 1 }))).map((d) => ({ ...d, tonGhi: 2 }));
    const g = ghiChuCanTon(ds, '2026-10-31', nhan);
    expect(g.length).toBeLessThanOrEqual(GHI_CHU_TOI_DA);
    expect(g).toMatch(/… và \d+ dòng khác$/);
  });
  it('đọc khoá phiếu cân tồn của màn; khoá khác trả null', () => {
    expect(docKhoaPhieu('khoi-dau:can-ton:CN02:CN02-K1:261221163600:0')).toEqual({ branchCode: 'CN02', kho: 'CN02-K1', luc: '2026-12-21T16:36:00Z' });
    expect(docKhoaPhieu('kho:nk:CN02:1')).toBeNull();
  });
});

describe('tiện ích', () => {
  it('cắt lô, kỳ giá vốn tháng kế tiếp', () => {
    expect(theoLo([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(kyGiaVon('2026-10-31')).toBe('2026-11');
    expect(kyGiaVon('2026-12-31')).toBe('2027-01');
  });
});
