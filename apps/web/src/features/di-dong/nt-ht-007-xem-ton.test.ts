// [2026-12-24 11:50 AM kiennt] NT-HT-007 — GĐ2: gom số màn Xem tồn — đúng mã (ô tìm khớp một phần), đúng chi nhánh, đang chuyển đến, lô, cùng nhóm (đóng góp)
import { describe, expect, it } from 'vitest';
import type { CkDoc } from '@/phan-he/kho/chuyen-kho/api';
import { chuanMa, cungNhom, dangChuyenDen, danhSachTon, khopLoc, khopTim, loGanHetHan, maGanGiong, thongTinMa, tonNoiKhac, tonTaiChiNhanh, tongGiaTri, type DongTon } from './xemTon';
import { CHU_DI_DONG } from './messages';

const dong = (branchCode: string, sku: string, closingQty: number, x: Partial<DongTon> = {}): DongTon =>
  ({ branchCode, branchName: `CN ${branchCode}`, sku, name: `Hàng ${sku}`, unit: 'Lon', openingQty: 0, inQty: 0, outQty: 0, closingQty, ...x });

// Ô tìm của stock-movement khớp một phần: tìm 110011001 trả cả 1100110010.
const ROWS: DongTon[] = [
  dong('07001', '110011001', 36, { openingQty: 12, inQty: 30, outQty: 6, closingValue: 720_000 }),
  dong('07001', '1100110010', 99, { openingQty: 99 }),
  dong('CN01', '110011001', 121),
  dong('HL-HH', '110011001', 96),
  dong('07002', '110011001', 6),
  dong('07003', '110011001', 0),
];

type Ck = Pick<CkDoc, 'toBranchCode' | 'status' | 'lines' | 'receipts'>;
const phieu = (toBranchCode: string, status: CkDoc['status'], lines: [string, string, number][], receipts: [string, number][] = []): Ck => ({
  toBranchCode, status,
  lines: lines.map(([lineKey, sku, qty]) => ({ lineKey, sku, qty })) as CkDoc['lines'],
  receipts: receipts.length ? [{ lines: receipts.map(([lineKey, qty]) => ({ lineKey, qty })) }] as CkDoc['receipts'] : [],
});

describe('NT-HT-007 GĐ2 — Xem tồn: số tại chi nhánh đang làm', () => {
  it('chỉ lấy đúng mã, không lẫn mã dài hơn do ô tìm khớp một phần', () => {
    expect(tonTaiChiNhanh(ROWS, '110011001', '07001')).toEqual({ sku: '110011001', name: 'Hàng 110011001', unit: 'Lon', ton: 36, dauKy: 12, nhap: 30, xuat: 6, giaTri: 720_000 });
  });

  it('gõ chữ thường / thừa khoảng trắng, xuống dòng của máy quét vẫn ra đúng mã', () => {
    expect(chuanMa('  110011001\r\n')).toBe('110011001');
    expect(tonTaiChiNhanh([dong('07001', 'AB-01', 5)], 'ab-01', '07001')?.ton).toBe(5);
  });

  it('chi nhánh chưa có phát sinh ⇒ null (màn hiện 0), tên vẫn lấy từ chi nhánh khác', () => {
    expect(tonTaiChiNhanh(ROWS, '110011001', '09999')).toBeNull();
    expect(thongTinMa(ROWS, '110011001')?.name).toBe('Hàng 110011001');
  });
});

describe('NT-HT-007 GĐ2 — Xem tồn: nơi khác, mã gần giống', () => {
  it('nơi khác: bỏ chi nhánh đang làm và chi nhánh tồn 0, nhiều trước — như ACC83N', () => {
    expect(tonNoiKhac(ROWS, '110011001', '07001').map((x) => [x.branchCode, x.ton])).toEqual([['CN01', 121], ['HL-HH', 96], ['07002', 6]]);
  });

  it('không có đúng mã ⇒ gợi ý các mã ô tìm trả về', () => {
    expect(maGanGiong(ROWS, '11001100').map((x) => x.sku)).toEqual(['110011001', '1100110010']);
    expect(maGanGiong(ROWS, '110011001').map((x) => x.sku)).toEqual(['1100110010']);
  });
});

describe('NT-HT-007 GĐ2 — Xem tồn: đang chuyển đến', () => {
  it('cộng số còn chờ của các dòng đúng mã, chỉ phiếu đến chi nhánh đang làm, đã xuất / đang nhận', () => {
    const docs = [
      phieu('07001', 'shipped', [['a', '110011001', 10], ['b', '1100110010', 50]]),
      phieu('07001', 'receiving', [['a', '110011001', 8]], [['a', 5]]),
      phieu('07002', 'shipped', [['a', '110011001', 30]]), // đi chi nhánh khác
      phieu('07001', 'draft', [['a', '110011001', 40]]), // chưa xuất
      phieu('07001', 'received', [['a', '110011001', 7]], [['a', 7]]),
    ];
    expect(dangChuyenDen(docs, '110011001', '07001')).toEqual({ soLuong: 13, soPhieu: 2 });
  });

  it('nhận đủ rồi ⇒ 0 phiếu', () => {
    expect(dangChuyenDen([phieu('07001', 'receiving', [['a', '110011001', 4]], [['a', 4]])], '110011001', '07001')).toEqual({ soLuong: 0, soPhieu: 0 });
  });
});

describe('NT-HT-007 GĐ2 — Xem tồn: lô, cùng nhóm, chữ', () => {
  it('lô gần hết hạn: lô đầu còn hàng của đúng mã; không quản lý lô ⇒ null', () => {
    const goiY = [{ sku: '110011001', lots: [{ lotNo: '', expDate: null, warehouse: 'K1', available: 3 }, { lotNo: 'L2401', expDate: '2027-01-15', warehouse: 'K1', available: 9 }] }];
    expect(loGanHetHan(goiY, '110011001')).toEqual({ lotNo: 'L2401', expDate: '2027-01-15', conLai: 9 });
    expect(loGanHetHan([{ sku: '110011001', lots: [] }], '110011001')).toBeNull();
  });

  it('cùng nhóm: hàng khác còn tồn tại chi nhánh, bỏ chính mã đang xem', () => {
    const rows = [dong('07001', '110011001', 36), dong('07001', '110011002', 25), dong('07001', '110011003', 18.25), dong('07001', '110011004', 0), dong('07002', '110011005', 70)];
    expect(cungNhom(rows, '110011001', '07001').map((x) => [x.sku, x.ton])).toEqual([['110011002', 25], ['110011003', 18.25]]);
  });

  it('chữ màn Xem tồn có đủ ở vi và en, cùng tham số', () => {
    const khoa = (o: Record<string, string>) => Object.keys(o).filter((k) => k.startsWith('xt.'));
    expect(khoa(CHU_DI_DONG.en)).toEqual(khoa(CHU_DI_DONG.vi));
    const thamSo = (s: string | undefined) => ((s ?? '').match(/\{\w+\}/g) ?? []).sort().join();
    for (const k of khoa(CHU_DI_DONG.vi)) expect(thamSo((CHU_DI_DONG.en as Record<string, string>)[k]), k).toBe(thamSo((CHU_DI_DONG.vi as Record<string, string>)[k]));
  });
});

// [2026-12-24 05:13 PM kiennt] NT-HT-007 — danh sách Tồn kho của chi nhánh: hạn gần nhất, bộ lọc, tìm không dấu, giá trị kỳ (đóng góp)
describe('NT-HT-007 — Tồn kho: danh sách mặt hàng', () => {
  const rows = [
    dong('07001', 'B1', 5, { name: 'Sữa tươi', openingValue: 100, inValue: 50, outValue: 30, closingValue: 120 }),
    dong('07001', 'b1', 2, { name: 'Sữa tươi', closingValue: 40 }),
    dong('07001', 'A1', 0, { name: 'Đường trắng' }),
  ];
  const ds = danhSachTon(rows, [{ sku: 'B1', expDate: '2027-01-20', daysLeft: 27 }, { sku: 'b1', expDate: '2026-12-30', daysLeft: 6 }]);
  it('gom theo mã (không phân biệt hoa thường), hạn lấy lô sớm nhất, xếp theo tên', () => {
    expect(ds.map((x) => [x.sku, x.ton, x.giaTri, x.hsd, x.conNgay])).toEqual([['A1', 0, 0, null, null], ['B1', 7, 160, '2026-12-30', 6]]);
  });
  it('lọc Sắp hết hạn / Hết hàng', () => {
    expect((['tat-ca', 'sap-het', 'het-hang'] as const).map((l) => ds.filter((x) => khopLoc(x, l)).map((x) => x.sku))).toEqual([['A1', 'B1'], ['B1'], ['A1']]);
  });
  it('tìm theo mã hoặc tên, không dấu, đủ mọi chữ', () => {
    const tim = (s: string) => ds.filter((x) => khopTim(x, s)).map((x) => x.sku);
    expect([tim('duong'), tim('SUA tuoi'), tim('sua trang'), tim('b1'), tim(' ')]).toEqual([['A1'], ['B1'], [], ['B1'], ['A1', 'B1']]);
  });
  it('giá trị kỳ cộng mọi dòng; ô bị che tính 0', () => {
    expect(tongGiaTri(rows)).toEqual({ dau: 100, nhap: 50, xuat: 30, cuoi: 160 });
  });
});
