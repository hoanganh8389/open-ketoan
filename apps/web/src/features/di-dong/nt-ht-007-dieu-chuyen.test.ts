// [2026-12-24 11:15 AM kiennt] NT-HT-007 — GĐ3: luật Điều chuyển trên điện thoại — như hộp Nhận hàng KHO01 (thiếu phải ghi chú, lệch chuẩn #4) và đề nghị KHO04 (đóng góp)
import { describe, expect, it } from 'vitest';
import type { CkDoc } from '@/phan-he/kho/chuyen-kho/api';
import { choCnNhan, daNhanTheoDong, dongCuaMa, kiemLapPhieu, kiemNhan, loiDongLap, ngayNhanMacDinh, phieuChoNhan, phieuCuaChiNhanh, phieuDaXuat, phieuNhanLech, thanNhan, thanPhieuChuyen, thanXinHang, themMaDeNghi, thieuCua } from './dieuChuyen';

const phieu = (x: Omit<Partial<CkDoc>, 'lines'> & { lines: [string, string, number][] }): CkDoc => ({
  id: '1', docNo: 'CK1', docDate: '2026-12-20', status: 'shipped', fromBranchCode: '07000', toBranchCode: '07001', receipts: [], rev: 'r1',
  ...x,
  lines: x.lines.map(([lineKey, sku, qty]) => ({ lineKey, sku, qty, name: sku, unit: 'Lon' })),
} as unknown as CkDoc);

const D = phieu({ lines: [['a', '110011001', 20], ['b', '110011002', 10]] });
const tatCa = new Set(['a', 'b']);

describe('NT-HT-007 GĐ3 — Điều chuyển: danh sách', () => {
  it('chờ nhận = đã xuất / đang nhận tới shop; đã xuất = shop xuất đi chưa nhận đủ', () => {
    const ds = [
      phieu({ id: '1', docNo: 'CK2', toBranchCode: '07001', lines: [] }),
      phieu({ id: '2', docNo: 'CK1', toBranchCode: '07001', status: 'receiving', docDate: '2026-12-01', lines: [] }),
      phieu({ id: '3', docNo: 'CK3', toBranchCode: '07001', status: 'draft', lines: [] }),
      phieu({ id: '4', docNo: 'CK4', fromBranchCode: '07001', toBranchCode: '07002', lines: [] }),
    ];
    expect(phieuChoNhan(ds, '07001').map((d) => d.docNo)).toEqual(['CK1', 'CK2']);
    expect(phieuDaXuat(ds, '07001').map((d) => d.docNo)).toEqual(['CK4']);
  });
});

describe('NT-HT-007 GĐ3 — Điều chuyển: nhận hàng như KHO01', () => {
  it('nhận đủ, đã kiểm hết ⇒ ghi được, không cần ghi chú', () => {
    expect(kiemNhan(D, { a: 20, b: 10 }, tatCa, '', '2026-12-24').loi).toBeNull();
  });

  it('nhận thiếu mà để trống ghi chú ⇒ chặn (lệch chuẩn #4); có ghi chú ⇒ ghi được', () => {
    const k = kiemNhan(D, { a: 18, b: 10 }, tatCa, '  ', '2026-12-24');
    expect(k).toMatchObject({ loi: 'thieu_ghi_chu', thieu: true, tongCho: 30, tongNhan: 28 });
    expect(kiemNhan(D, { a: 18, b: 10 }, tatCa, 'Vỡ 2 lon', '2026-12-24').loi).toBeNull();
  });

  it('nhận vượt số còn chờ / tổng 0 / ngày trước ngày xuất ⇒ chặn', () => {
    expect(kiemNhan(D, { a: 21, b: 10 }, tatCa, 'x', '2026-12-24').loi).toBe('vuot');
    expect(kiemNhan(D, { a: 0, b: 0 }, tatCa, 'x', '2026-12-24').loi).toBe('chua_co_so');
    expect(kiemNhan(D, { a: 20, b: 10 }, tatCa, '', '2026-12-19').loi).toBe('ngay_truoc');
  });

  it('điện thoại: còn dòng chưa kiểm ⇒ chặn', () => {
    expect(kiemNhan(D, { a: 20, b: 10 }, new Set(['a']), '', '2026-12-24').loi).toBe('chua_kiem');
  });

  it('lần nhận thứ hai: chỉ tính phần còn chờ, ngày không trước lần nhận trước', () => {
    const d2 = phieu({ status: 'receiving', receipts: [{ date: '2026-12-22', lines: [{ lineKey: 'a', qty: 15 }] }] as CkDoc['receipts'], lines: [['a', '110011001', 20], ['b', '110011002', 10]] });
    expect(kiemNhan(d2, { a: 5, b: 10 }, tatCa, '', '2026-12-24').loi).toBeNull();
    expect(kiemNhan(d2, { a: 6, b: 10 }, tatCa, '', '2026-12-24').loi).toBe('vuot');
    expect(ngayNhanMacDinh(d2, '2026-12-21')).toBe('2026-12-22');
  });

  it('thân lệnh gửi đủ mọi dòng (kể cả 0), ghi chú cắt trắng, kèm phiên bản phiếu', () => {
    expect(thanNhan(D, { a: 18 }, ' Vỡ 2 lon ', '2026-12-24')).toEqual({ receivedDate: '2026-12-24', note: 'Vỡ 2 lon', lines: [{ lineKey: 'a', receivedQty: 18 }, { lineKey: 'b', receivedQty: 0 }], expectedRev: 'r1' });
  });

  it('quét mã: tìm dòng đúng mã còn chờ, ưu tiên dòng chưa kiểm; mã lạ ⇒ null', () => {
    const d = phieu({ lines: [['a', '110011001', 5], ['b', '110011001', 5], ['c', 'X', 1]] });
    expect(dongCuaMa(d, '110011001', new Set())).toBe('a');
    expect(dongCuaMa(d, '110011001', new Set(['a']))).toBe('b');
    expect(dongCuaMa(d, 'khong-co', new Set())).toBeNull();
  });
});

describe('NT-HT-007 GĐ3 — Điều chuyển: đề nghị như KHO04', () => {
  it('quét cùng mã hai lần ⇒ một dòng số lượng 2', () => {
    expect(themMaDeNghi(themMaDeNghi([], 'A1'), 'a1')).toEqual([{ sku: 'A1', name: '', unit: '', qty: 2, ton: null }]);
  });
});

// [2026-12-24 02:53 PM kiennt] NT-HT-007 — số đã nhận theo dòng ở chi tiết phiếu đã xuất (đóng góp)
describe('NT-HT-007 — Điều chuyển: đã nhận theo dòng', () => {
  it('cộng mọi lần nhận, bỏ biên bản chênh lệch', () => {
    const r = (kind: string, qty: number) => ({ kind, date: '2026-12-24', lines: [{ lineKey: 'L1', qty }] });
    expect(daNhanTheoDong({ receipts: [r('receipt', 2), r('receipt', 1.5), r('diff', 9)] } as unknown as CkDoc)).toEqual({ L1: 3.5 });
  });
  it('phiếu cũ đã nhận không có danh sách lần nhận: lấy số nhận của dòng, không có thì nhận đủ', () => {
    const d = { status: 'received', lines: [{ lineKey: 'A', qty: 5 }, { lineKey: 'B', qty: 3, receivedQty: 2 }] } as unknown as CkDoc;
    expect(daNhanTheoDong(d)).toEqual({ A: 5, B: 2 });
    expect(daNhanTheoDong({ ...d, status: 'shipped' })).toEqual({});
  });
});

// [2026-12-30 04:20 PM kiennt] NT-HT-007 — màn 3a lập phiếu: thứ tự lỗi chân màn như bản vẽ, thân lệnh phiếu chuyển kho / đề nghị xin hàng về (đóng góp)
describe('NT-HT-007 — màn 3a lập phiếu điều chuyển', () => {
  const dong = (sku: string, qty: number, ton: number | null) => ({ sku, name: sku, unit: 'Lon', qty, ton });
  it('lỗi dòng: không có mã → số ≤ 0 → vượt tồn; tồn chưa biết thì không chặn', () => {
    expect(loiDongLap(dong('A', 5, 3), false)).toBe('khong_co_ma');
    expect(loiDongLap(dong('A', 0, 3), true)).toBe('so_luong');
    expect(loiDongLap(dong('A', 4, 3), true)).toBe('vuot_ton');
    expect(loiDongLap(dong('A', 18.25, 18.25), true)).toBeNull();
    expect(loiDongLap(dong('A', 99, null), true)).toBeNull();
  });
  it('lỗi cả phiếu theo thứ tự bản vẽ: chưa có hàng → vượt tồn → thiếu số lượng, rồi nơi, ngày (ca lệch chuẩn 9)', () => {
    expect(kiemLapPhieu('07002', '2026-12-30', [], [])).toBe('chua_co_dong');
    expect(kiemLapPhieu('', '2026-12-30', [dong('A', 0, 5), dong('B', 9, 5)], [])).toBe('vuot_ton');
    expect(kiemLapPhieu('', '2026-12-30', [dong('A', 0, 5)], [])).toBe('so_luong');
    expect(kiemLapPhieu('07002', '2026-12-30', [dong('A', 1, 5)], ['a'])).toBe('khong_co_ma');
    expect(kiemLapPhieu('', '2026-12-30', [dong('A', 1, 5)], [])).toBe('chua_chon_noi');
    expect(kiemLapPhieu('07002', '', [dong('A', 1, 5)], [])).toBe('ngay');
    expect(kiemLapPhieu('07002', '2026-12-30', [dong('A', 1, 5)], [])).toBeNull();
  });
  it('phiếu chuyển kho: chi nhánh đang làm xuất, kho để trống = kho mặc định, số phiếu máy chủ cấp, ghi chú cắt khoảng trắng', () => {
    const b = thanPhieuChuyen('07001', '07002', '2026-12-30', '  bù hàng  ', [dong('110011001', 4, 36), { ...dong('X', 2, 9), name: '' }], 'ship');
    expect(b).toMatchObject({ docNo: '', docDate: '2026-12-30', fromBranchCode: '07001', fromWarehouse: '', toBranchCode: '07002', toWarehouse: '', note: 'bù hàng', mode: 'ship' });
    expect(b.lines).toEqual([{ lineKey: '1', sku: '110011001', name: '110011001', unit: 'Lon', qty: 4 }, { lineKey: '2', sku: 'X', name: 'X', unit: 'Lon', qty: 2 }]);
    expect(thanPhieuChuyen('07001', '07002', '2026-12-30', '', [dong('A', 1, 1)], 'draft').mode).toBe('draft');
  });
  it('xin hàng về: bên đề nghị (bên xuất) là nơi xin, bên nhận là chi nhánh đang làm', () => {
    const b = thanXinHang('07001', '07002', ' ', [dong('A', 3, 10)]);
    expect(b).toEqual({ branchCode: '07002', toBranchCode: '07001', note: undefined, source: 'ketoan', lines: [{ sku: 'A', name: 'A', unit: 'Lon', qty: 3 }] });
  });
});

// [2026-12-30 04:28 PM kiennt] NT-HT-007 — sát bản vẽ đợt 1: danh sách 2 tab, nhận lệch báo cả bên gửi (đóng góp)
describe('NT-HT-007 sát bản vẽ — tab Phiếu chuyển', () => {
  const di = { fromBranchCode: '07001', toBranchCode: '07002' };
  it('gồm phiếu đi và phiếu đến mọi trạng thái; chờ mình nhận trước (cũ trước), còn lại mới trước; bỏ trùng', () => {
    const cu = phieu({ id: '1', docNo: 'CK1', docDate: '2026-08-01', lines: [] });
    const ds = [
      phieu({ id: '5', docNo: 'CK5', docDate: '2026-12-24', ...di, status: 'draft', lines: [] }),
      phieu({ id: '2', docNo: 'CK2', docDate: '2026-12-20', lines: [] }),
      cu, cu,
      phieu({ id: '4', docNo: 'CK4', docDate: '2026-12-25', ...di, status: 'received', lines: [] }),
      phieu({ id: '3', docNo: 'CK3', docDate: '2026-12-22', status: 'received', lines: [] }),
      phieu({ id: '6', docNo: 'CK6', docDate: '2026-12-23', ...di, status: 'cancelled', lines: [] }),
    ];
    expect(phieuCuaChiNhanh(ds, '07001').map((d) => d.docNo)).toEqual(['CK1', 'CK2', 'CK4', 'CK5', 'CK6', 'CK3']);
    expect(choCnNhan(cu, '07001')).toBe(true);
    expect(choCnNhan(cu, '07000')).toBe(false);
  });

  it('không hiện phiếu nháp của nơi khác và phiếu không liên quan', () => {
    expect(phieuCuaChiNhanh([phieu({ id: '1', status: 'draft', lines: [] }), phieu({ id: '2', toBranchCode: '07005', lines: [] })], '07001')).toEqual([]);
  });

  it('nhận lệch: cả phiếu mình nhận lẫn phiếu mình gửi, chỉ khi đang nhận dở; chuyển nội bộ không đếm hai lần', () => {
    const ds = [
      phieu({ id: '1', docNo: 'GUI', ...di, status: 'receiving', lines: [] }),
      phieu({ id: '2', docNo: 'NHAN', status: 'receiving', lines: [] }),
      phieu({ id: '3', docNo: 'MOI', ...di, lines: [] }),
      phieu({ id: '4', docNo: 'NOI', docDate: '2026-12-21', fromBranchCode: '07001', status: 'receiving', lines: [] }),
    ];
    expect(phieuNhanLech(ds, '07001').map((d) => d.docNo)).toEqual(['NHAN', 'NOI', 'GUI']);
    expect(phieuNhanLech(ds, '07002').map((d) => d.docNo)).toEqual(['GUI']);
  });

  it('số thiếu: đang nhận = còn chờ; đã nhận = xuất − thực nhận; chưa nhận = không báo thiếu', () => {
    const nhan18 = [{ n: 1, kind: 'receipt', date: '2026-12-21', lines: [{ lineKey: 'a', qty: 18 }] }] as unknown as CkDoc['receipts'];
    const lines: [string, string, number][] = [['a', 'X', 20]];
    expect(thieuCua(phieu({ status: 'receiving', receipts: nhan18, lines }))).toEqual({ n: 2, dvt: 'Lon' });
    expect(thieuCua(phieu({ status: 'received', receipts: nhan18, lines }))).toEqual({ n: 2, dvt: 'Lon' });
    expect(thieuCua(phieu({ status: 'received', lines }))).toEqual({ n: 0, dvt: '' });
    expect(thieuCua(phieu({ status: 'shipped', lines }))).toEqual({ n: 0, dvt: '' });
  });
});
