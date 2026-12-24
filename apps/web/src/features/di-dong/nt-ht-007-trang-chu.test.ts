// [2026-12-24 02:14 PM kiennt] NT-HT-007 — bổ sung: luật trang chủ — hàng sắp hết hạn, nhãn hạn, "Bạn sẽ dùng được" (đóng góp)
import { describe, expect, it } from 'vitest';
import { quyenCua } from './khung';
import { dungDuoc, loSapHetHan, nhanHan, type LoTon } from './trangChu';

const lo = (sku: string, lotNo: string, daysLeft: number | null, stock: number): LoTon => ({ id: `${sku}-${lotNo}`, sku, name: sku, lotNo, expDate: null, daysLeft, stock });
const coQuyen = (...ds: string[]) => (p: string) => ds.includes(p);

describe('NT-HT-007 bổ sung — hàng sắp hết hạn tại shop', () => {
  it('chỉ lô còn tồn > 0, hết hạn trong 30 ngày (kể cả đã quá hạn); hạn sớm trước', () => {
    const ds = [lo('A', '1', 40, 5), lo('B', '1', 10, 3), lo('C', '1', -2, 1), lo('D', '1', 5, 0), lo('E', '1', 3, -4), lo('F', '1', null, 9), lo('G', '1', 30, 2)];
    expect(loSapHetHan(ds).map((l) => l.sku)).toEqual(['C', 'B', 'G']);
  });

  it('cùng hạn: theo mã rồi theo số lô', () => {
    expect(loSapHetHan([lo('B', '2', 7, 1), lo('A', '9', 7, 1), lo('B', '1', 7, 1)]).map((l) => `${l.sku}/${l.lotNo}`)).toEqual(['A/9', 'B/1', 'B/2']);
  });

  it('nhãn hạn: quá hạn N ngày / hết hạn hôm nay / còn N ngày', () => {
    expect(nhanHan(-3)).toEqual({ khoa: 'shh.qua', n: 3 });
    expect(nhanHan(0)).toEqual({ khoa: 'shh.hom_nay', n: 0 });
    expect(nhanHan(12)).toEqual({ khoa: 'shh.con', n: 12 });
  });
});

describe('NT-HT-007 bổ sung — "Bạn sẽ dùng được" ở chọn chi nhánh', () => {
  it('đủ năm ô theo thứ tự trang chủ, ô nào được giao thì duoc = true', () => {
    const r = dungDuoc(coQuyen(quyenCua('kho.chuyen-kho', 'receive')!));
    expect(r.map((x) => x.ma)).toEqual(['xem-ton', 'nhap-mua', 'dieu-chuyen', 'gia-ban', 'ctkm']);
    expect(r.filter((x) => x.duoc).map((x) => x.ma)).toEqual(['dieu-chuyen']);
  });

  it('không có quyền nào ⇒ mọi ô chưa được giao', () => {
    expect(dungDuoc(coQuyen()).every((x) => !x.duoc)).toBe(true);
  });
});
