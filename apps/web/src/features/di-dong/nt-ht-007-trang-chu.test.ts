// [2026-12-24 02:14 PM kiennt] NT-HT-007 — bổ sung: luật trang chủ — hàng sắp hết hạn, nhãn hạn, "Bạn sẽ dùng được" (đóng góp)
import { describe, expect, it } from 'vitest';
import { loSapHetHan, soThieu, thieuHoaDon, type LoTon } from './trangChu';

const lo = (sku: string, lotNo: string, daysLeft: number | null, stock: number): LoTon => ({ id: `${sku}-${lotNo}`, sku, name: sku, lotNo, expDate: null, daysLeft, stock });

describe('NT-HT-007 bổ sung — hàng sắp hết hạn tại shop', () => {
  it('chỉ lô còn tồn > 0, hết hạn trong 30 ngày (kể cả đã quá hạn); hạn sớm trước', () => {
    const ds = [lo('A', '1', 40, 5), lo('B', '1', 10, 3), lo('C', '1', -2, 1), lo('D', '1', 5, 0), lo('E', '1', 3, -4), lo('F', '1', null, 9), lo('G', '1', 30, 2)];
    expect(loSapHetHan(ds).map((l) => l.sku)).toEqual(['C', 'B', 'G']);
  });

  it('cùng hạn: theo mã rồi theo số lô', () => {
    expect(loSapHetHan([lo('B', '2', 7, 1), lo('A', '9', 7, 1), lo('B', '1', 7, 1)]).map((l) => `${l.sku}/${l.lotNo}`)).toEqual(['A/9', 'B/1', 'B/2']);
  });
});

// [2026-12-24 05:13 PM kiennt] NT-HT-007 — việc "Chờ bạn xử lý": thiếu hoá đơn, nhận thiếu (đóng góp)
describe('NT-HT-007 — trang chủ: Chờ bạn xử lý', () => {
  const p = (x: object) => ({ status: 'approved', ...x }) as Parameters<typeof thieuHoaDon>[0];
  it('thiếu hoá đơn: đã ghi sổ, chưa có số hoá đơn nào, không khai "không hoá đơn"', () => {
    expect(thieuHoaDon(p({}))).toBe(true);
    expect(thieuHoaDon(p({ invoicePlan: { mode: 'later' } }))).toBe(true);
    expect(thieuHoaDon(p({ status: 'draft' }))).toBe(false);
    expect(thieuHoaDon(p({ invoice: { no: '123' } }))).toBe(false);
    expect(thieuHoaDon(p({ invoices: [{ no: '9' }] }))).toBe(false);
    expect(thieuHoaDon(p({ invoicePlan: { mode: 'none' } }))).toBe(false);
  });

  const ck = (lines: [string, number, string][], nhan: [string, number][]) => ({
    lines: lines.map(([lineKey, qty, unit]) => ({ lineKey, sku: lineKey, qty, unit })), receipts: [{ lines: nhan.map(([lineKey, qty]) => ({ lineKey, qty })) }],
  }) as unknown as Parameters<typeof soThieu>[0];
  it('số nhận thiếu: cộng phần còn chờ, chỉ kèm ĐVT khi các dòng thiếu cùng đơn vị', () => {
    expect(soThieu(ck([['a', 10, 'Lon'], ['b', 5, 'Hộp']], [['a', 8], ['b', 5]]))).toEqual({ n: 2, dvt: 'Lon' });
    expect(soThieu(ck([['a', 10, 'Lon'], ['b', 5, 'Hộp']], [['a', 8], ['b', 4]]))).toEqual({ n: 3, dvt: '' });
    expect(soThieu(ck([['a', 1, 'Lon']], [['a', 1]]))).toEqual({ n: 0, dvt: '' });
  });
});
