// [2026-11-30 12:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-071: hàm thuần báo cáo khách tổng hợp — loại quà, mới / cũ, voucher 4 cột, nơi / kênh mua nhiều nhất, lọc nhóm / loại khách, khách × mặt hàng (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  customerExtraTotals, customerItems, customerReport, customerTotals, customerTypeOf, decorateRows, filterRows, giftKindOf, isNewIn, periodRange, purchaseMatches,
  voucherStats, withGiftValues, type CustomerInfo, type Purchase, type PurchaseLine, type VoucherFact,
} from '../api/domain/customer-report.js';

const p = (over: Partial<Purchase>): Purchase => ({
  source: 'pos', kind: 'sale', refId: 'o1', refCode: 'HD1', date: '2026-11-05', branchCode: 'CN01', channel: 'GAN_SHOP', customerCode: '0909071071', customerName: 'Chị Lan',
  phone: '0909071071', goods: 0, discount: 0, total: 0, returns: 0, vouchers: [], pointsEarned: 0, pointsRedeemed: 0, lines: [], ...over,
});
const line = (over: Partial<PurchaseLine>): PurchaseLine => ({ sku: 'SUA071', name: 'Sữa', unit: 'Lon', qty: 1, unitPrice: 300_000, discount: 0, amount: 300_000, isGift: false, promo: null, ...over });
const gift = (sku: string, kind: 'promo' | 'points' | 'zero', value: number) => withGiftValues([line({ sku, unitPrice: 0, amount: 0, isGift: true, promo: kind === 'promo' ? 'KM-071' : null, giftKind: kind })], () => value)[0]!;
const info = (over: Partial<CustomerInfo>): CustomerInfo => ({ name: '', groupCode: '', customerType: 'personal', firstDate: null, lastDate: null, tierEnd: '', tierNow: '', pointsEnd: null, vouchers: [], ...over });
const R = { groupBy: 'range' as const, from: '2026-11-28', to: '2026-11-29' };

describe('NT-BH-071 KH1 — quà tách 3 loại', () => {
  it('lp:… = đổi điểm; có chương trình = KM (kể cả nằm ở bill Z); còn lại = hàng 0đ', () => {
    expect(giftKindOf({ promo: null, giftKey: 'lp:lp_4_qua1' })).toBe('points');
    expect(giftKindOf({ promo: 'CT-019-TANG', giftKey: 'pol:x' })).toBe('promo');
    expect(giftKindOf({ promo: null })).toBe('zero');
  });
  it('Chị Lan: quà KM 1 — 150.000; đổi điểm 1 — 90.000; hàng 0đ 1 — 5.000; tổng 3 — 245.000', () => {
    const rows = customerReport([
      p({ refId: 'o1', total: 600_000, goods: 600_000, lines: [line({ qty: 2, amount: 600_000 }), gift('QKM071', 'promo', 150_000), gift('TUI071', 'zero', 5_000)] }),
      p({ refId: 'o2', date: '2026-11-29', total: 300_000, goods: 300_000, lines: [line({}), gift('QDD071', 'points', 90_000)] }),
    ], R);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ giftPromoQty: 1, giftPromoValue: 150_000, giftPointsQty: 1, giftPointsValue: 90_000, giftZeroQty: 1, giftZeroValue: 5_000, giftQty: 3, giftValue: 245_000 });
    expect(customerTotals(rows)).toMatchObject({ giftPromoValue: 150_000, giftPointsValue: 90_000, giftZeroValue: 5_000, giftValue: 245_000 });
  });
});

describe('NT-BH-071 KH2 — khách mới / cũ, gộp cửa hàng', () => {
  it('mới = lần mua đầu trên toàn hệ thống rơi vào kỳ; theo tháng: tháng của dòng', () => {
    expect(isNewIn('2026-11-28', R)).toBe(true);
    expect(isNewIn('2026-10-19', R)).toBe(false);
    expect(isNewIn(null, R)).toBe(false);
    expect(periodRange('2026-02', { from: '2026-01-15', to: '2026-03-10' })).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodRange('2026-01', { from: '2026-01-15', to: '2026-03-10' })).toEqual({ from: '2026-01-15', to: '2026-01-31' });
    expect(periodRange('2026-03', { from: '2026-01-15', to: '2026-03-10' })).toEqual({ from: '2026-03-01', to: '2026-03-10' });
  });
  it('gộp mọi cửa hàng: một dòng mỗi khách, cửa hàng trống; mặc định vẫn tách', () => {
    const list = [p({ refId: 'a', total: 100 }), p({ refId: 'b', branchCode: 'CN02', total: 50 })];
    expect(customerReport(list, R)).toHaveLength(2);
    expect(customerReport(list, { ...R, byBranch: false })).toEqual([expect.objectContaining({ branchCode: '', orders: 2, net: 150, shops: 'CN01, CN02' })]);
  });
  it('cá nhân / doanh nghiệp: ô Loại khách thắng; trống thì có MST = doanh nghiệp', () => {
    expect(customerTypeOf({ customerType: '', taxCode: '0101234567' })).toBe('business');
    expect(customerTypeOf({ customerType: 'personal', taxCode: '0101234567' })).toBe('personal');
    expect(customerTypeOf({ customerType: null, taxCode: null })).toBe('personal');
  });
});

describe('NT-BH-071 KH3 — voucher 4 cột', () => {
  const v = (over: Partial<VoucherFact>): VoucherFact => ({ code: 'V', source: 'voucher', issuedOn: '2026-11-28', expiresOn: null, usedOn: null, closedOn: null, value: 30_000, ...over });
  const list = [
    v({ code: 'TA1', expiresOn: '2026-12-29' }),
    v({ code: 'TA2', expiresOn: '2026-11-28' }),
    v({ code: 'DD1', source: 'loyalty', value: 50_000, expiresOn: '2026-12-29', usedOn: '2026-11-29' }),
    v({ code: 'CU', issuedOn: '2026-10-01', expiresOn: '2026-10-31' }),
  ];
  it('phát 3 — 110.000; còn hạn 1 — 30.000; hết hạn chưa dùng 1 — 30.000 (mã hết hạn trước kỳ không tính)', () => {
    expect(voucherStats(list, '2026-11-28', '2026-11-29')).toEqual({
      issued: 3, issuedValue: 110_000, active: 1, activeValue: 30_000, expired: 1, expiredValue: 30_000, nextExpiry: '2026-12-29',
    });
  });
  it('đã dùng / thu hồi trước hạn → không là "hết hạn chưa dùng"; dùng sau ngày chốt → vẫn còn hạn ở ngày chốt', () => {
    expect(voucherStats([v({ expiresOn: '2026-11-28', closedOn: '2026-11-28' })], '2026-11-28', '2026-11-29')).toMatchObject({ expired: 0, active: 0 });
    expect(voucherStats([v({ expiresOn: '2026-12-31', usedOn: '2026-12-05' })], '2026-11-01', '2026-11-30')).toMatchObject({ active: 1 });
    expect(voucherStats([v({ issuedOn: '2026-12-01' })], '2026-11-01', '2026-11-30')).toMatchObject({ issued: 0, active: 0 });
  });
});

describe('NT-BH-071 KH4, A2 — cột mức khách', () => {
  const lan = info({ name: 'Chị Lan', groupCode: 'KLE', firstDate: '2026-11-28', lastDate: '2026-11-29', tierEnd: 'Bạc', pointsEnd: 157,
    vouchers: [{ code: 'TA1', source: 'voucher', issuedOn: '2026-11-28', expiresOn: '2026-12-29', usedOn: null, closedOn: null, value: 30_000 }] });
  const minh = info({ name: 'Anh Minh', groupCode: 'KBUON', customerType: 'business', firstDate: '2026-10-19', lastDate: '2026-11-29' });
  const list = [
    p({ refId: 'o1', date: '2026-11-28', channel: 'ZALO', total: 600_000 }),
    p({ refId: 'o2', date: '2026-11-29', channel: 'GAN_SHOP', total: 300_000 }),
    p({ refId: 'o3', date: '2026-11-29', branchCode: 'CN02', channel: 'GAN_SHOP', total: 250_000 }),
    p({ refId: 'o4', customerCode: '0909071072', customerName: 'Anh Minh', phone: '0909071072', branchCode: 'CN02', total: 300_000, date: '2026-11-29' }),
    p({ refId: 'o5', customerCode: '', customerName: '', phone: '', total: 100_000, date: '2026-11-29' }),
  ];
  const infos = new Map([['0909071071', lan], ['0909071072', minh]]);
  const names = { branches: new Map([['CN01', 'Cửa hàng 071 Lê Lợi'], ['CN02', 'Cửa hàng 071 Hà Đông']]), channels: new Map([['ZALO', 'Zalo'], ['GAN_SHOP', 'Gần shop']]) };
  const rows = decorateRows(customerReport(list, { ...R, byBranch: false }), list, infos, names, { ...R, asOf: '2026-11-29' });
  const row = (c: string) => rows.find((r) => r.customerCode === c)!;
  it('Chị Lan: Mới, đơn TB, số ngày chưa mua 0, tên cửa hàng, cửa hàng / kênh nhiều nhất (hoà số đơn → thực trả lớn hơn)', () => {
    expect(row('0909071071')).toMatchObject({
      customerKind: 'member', groupCode: 'KLE', customerType: 'personal', newOld: 'Mới', firstPurchase: '2026-11-28', lastPurchase: '2026-11-29', daysSinceLast: 0,
      orders: 3, net: 1_150_000, avgOrder: 383_333, tierEnd: 'Bạc', pointsEnd: 157, vouchersIssued: 1, vouchersActive: 1, vouchersActiveValue: 30_000,
      shopNames: 'Cửa hàng 071 Lê Lợi (CN01), Cửa hàng 071 Hà Đông (CN02)', topShop: 'Cửa hàng 071 Lê Lợi (2 đơn)', topChannel: 'Gần shop (2 đơn)',
    });
  });
  it('Anh Minh: Cũ, Doanh nghiệp; Khách lẻ: Vãng lai, không mới / cũ', () => {
    expect(row('0909071072')).toMatchObject({ newOld: 'Cũ', customerType: 'business', firstPurchase: '2026-10-19' });
    expect(row('')).toMatchObject({ customerKind: 'guest', newOld: '', customerType: '', daysSinceLast: null, customerName: 'Khách lẻ' });
  });
  it('thẻ số: 1 mới, 1 cũ; voucher còn hạn 30.000 (mỗi khách một lần)', () => {
    // [2026-12-14 11:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: cờ isNew khớp chữ newOld
    for (const r of rows) expect(r.isNew).toBe(r.newOld === 'Mới');
    expect(customerExtraTotals(rows)).toMatchObject({ newCustomers: 1, oldCustomers: 1, vouchersActive: 1, vouchersActiveValue: 30_000 });
  });
  it('lọc dòng: số ngày chưa mua ≥ 1 → không ai; voucher hết hạn trong 30 ngày → Chị Lan; 10 ngày → không ai', () => {
    expect(filterRows(rows, { minDaysSince: 1 }, '2026-11-29')).toHaveLength(0);
    expect(filterRows(rows, { voucherExpiringDays: 30 }, '2026-11-29').map((r) => r.customerCode)).toEqual(['0909071071']);
    expect(filterRows(rows, { voucherExpiringDays: 10 }, '2026-11-29')).toHaveLength(0);
  });

  it('NK1, NK3, NK4 — lọc nhóm / loại khách xét từng lần mua', () => {
    const keep = (q: Parameters<typeof purchaseMatches>[2]) => list.filter((x) => purchaseMatches(x, infos.get(x.customerCode), q, R)).map((x) => x.refId);
    expect(keep({ groups: ['kle'] })).toEqual(['o1', 'o2', 'o3']);
    expect(keep({ groups: ['-'] })).toEqual([]);
    expect(keep({ member: 'guest' })).toEqual(['o5']);
    expect(keep({ member: 'member' })).toEqual(['o1', 'o2', 'o3', 'o4']);
    expect(keep({ ctype: 'business' })).toEqual(['o4']);
    expect(keep({ newOld: 'new' })).toEqual(['o1', 'o2', 'o3']);
    expect(keep({ newOld: 'old' })).toEqual(['o4']);
    expect(keep({ q: 'minh' })).toEqual(['o4']);
    // Hạng lúc mua: chỉ đơn lúc khách là Vàng.
    const withTier = [p({ refId: 't1', tier: 'Bạc' }), p({ refId: 't2', tier: 'Vàng' })];
    expect(withTier.filter((x) => purchaseMatches(x, lan, { tiers: ['vang'] }, R)).map((x) => x.refId)).toEqual(['t2']);
  });
});

describe('NT-BH-071 KH6 — khách × mặt hàng', () => {
  it('SL 4, 3 lần mua, đơn giá thấp nhất 250.000 / cao nhất 300.000 / bình quân = thành tiền ÷ SL; quà không tính', () => {
    const rows = customerItems([
      p({ refId: 'o1', lines: [line({ qty: 2, amount: 600_000 }), gift('QKM071', 'promo', 150_000)] }),
      p({ refId: 'o2', date: '2026-11-29', lines: [line({})] }),
      p({ refId: 'o3', date: '2026-11-29', branchCode: 'CN02', lines: [line({ discount: 50_000, amount: 250_000 })] }),
      p({ refId: 'r1', kind: 'return', returns: 300_000 }),
    ]);
    expect(rows).toEqual([expect.objectContaining({
      customerCode: '0909071071', sku: 'SUA071', qty: 4, goods: 1_200_000, discount: 50_000, amount: 1_150_000, avgPrice: 287_500, minPrice: 250_000, maxPrice: 300_000,
      times: 3, lastDate: '2026-11-29', shops: 'CN01, CN02',
    })]);
  });
});
