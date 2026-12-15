// [2026-11-28 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-053: test hàm thẻ kho máy POS (đóng góp)
import { describe, expect, it } from 'vitest';
import { buildCard, cardRangeProblem, moveLabel, type MoveRow } from '../api/domain/stock-card.js';

const mv = (p: Partial<MoveRow>): MoveRow => ({
  docKey: 'k', docNo: 'P1', docType: 'sale', docDate: '2026-11-28', kind: 'sale', sourceType: null, qty: -1, partnerName: null, counterBranch: null, ...p,
});

describe('NT-BH-053 thẻ kho — hàm thuần', () => {
  it('tồn lũy kế từ tồn đầu, nhập / xuất số dương, bỏ dòng 0', () => {
    const c = buildCard(10, [mv({ qty: -3 }), mv({ kind: 'sale_return', qty: 1 }), mv({ qty: 0 }), mv({ kind: 'purchase', qty: 5.5 })]);
    expect(c.rows.map((r) => [r.nhap, r.xuat, r.ton_luy_ke])).toEqual([[0, 3, 7], [1, 0, 8], [5.5, 0, 13.5]]);
    expect(c.tonCuoi).toBe(13.5);
  });

  it('tên dòng: xuất điều chỉnh BH06, chuyển kho có chi nhánh đối ứng, diễn giải kèm đối tượng', () => {
    expect(moveLabel(mv({ sourceType: 'export_adjust' }))).toBe('Xuất điều chỉnh');
    expect(moveLabel(mv({ kind: 'transfer_out', counterBranch: 'CN03' }))).toBe('Xuất chuyển kho đến CN03');
    expect(moveLabel(mv({ kind: 'transfer_in', counterBranch: null, qty: 2 }))).toBe('Nhập chuyển kho');
    expect(moveLabel(mv({ kind: 'adjust_out', qty: -2 }))).toBe('Điều chỉnh giảm');
    expect(buildCard(0, [mv({ kind: 'purchase', qty: 4, partnerName: 'NCC A' })]).rows[0]!.dien_giai).toBe('Nhập mua — NCC A');
  });

  // [2026-12-12 05:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-053: dòng hàng Z ghi rõ trên diễn giải (đóng góp)
  it('dòng hàng Z (không hoá đơn) ghi rõ trên diễn giải', () => {
    expect(buildCard(5, [mv({ qty: -1, z: true })]).rows[0]!.dien_giai).toBe('Xuất bán · Z (không hoá đơn)');
    expect(buildCard(5, [mv({ qty: -1 })]).rows[0]!.dien_giai).toBe('Xuất bán');
  });

  it('khoảng ngày: sai khuôn, đảo ngược, quá 366 ngày', () => {
    expect(cardRangeProblem('2026-11-01', '2026-11-28')).toBeNull();
    expect(cardRangeProblem('2026/11/01', '2026-11-28')).toMatch('YYYY-MM-DD');
    expect(cardRangeProblem('2026-11-28', '2026-11-01')).toMatch('trước');
    expect(cardRangeProblem('2024-01-01', '2026-11-28')).toMatch('366');
  });
});
