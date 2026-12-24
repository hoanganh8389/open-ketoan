// [2026-12-24 11:15 AM kiennt] NT-HT-007 — GĐ3: luật Điều chuyển trên điện thoại — như hộp Nhận hàng KHO01 (thiếu phải ghi chú, lệch chuẩn #4) và đề nghị KHO04 (đóng góp)
import { describe, expect, it } from 'vitest';
import type { CkDoc } from '@/phan-he/kho/chuyen-kho/api';
import { daNhanTheoDong, dongCuaMa, kiemDeNghi, kiemNhan, ngayNhanMacDinh, phieuChoNhan, phieuDaXuat, thanNhan, themMaDeNghi } from './dieuChuyen';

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

  it('chưa chọn chi nhánh nhận / chưa có dòng / số 0 / vượt tồn ⇒ chặn', () => {
    expect(kiemDeNghi('', [{ sku: 'A', name: '', unit: '', qty: 1, ton: 5 }])).toBe('chua_chon_ben_nhan');
    expect(kiemDeNghi('07000', [])).toBe('chua_co_dong');
    expect(kiemDeNghi('07000', [{ sku: 'A', name: '', unit: '', qty: 0, ton: 5 }])).toBe('so_luong');
    expect(kiemDeNghi('07000', [{ sku: 'A', name: '', unit: '', qty: 6, ton: 5 }])).toBe('vuot_ton');
    expect(kiemDeNghi('07000', [{ sku: 'A', name: '', unit: '', qty: 5, ton: 5 }])).toBeNull();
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
