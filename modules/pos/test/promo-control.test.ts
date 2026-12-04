// [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085: hàm thuần thẻ Kiểm soát BH18 (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  checkOrder, daysLeft, expiringSoon, expiryDaysOf, giftEntitlementsOf, manualDiscounts, manualGifts, quotaLevel, toCtlPolicy, type CtlOrder, type CtlPolicy,
} from '../api/domain/promo-control.js';

const pol = (key: string, o: Partial<CtlPolicy> = {}): CtlPolicy => ({
  key, name: `CT ${key}`, contract: 'sale.promo.price_lines@2', params: { lines: [{ sku: 'SUA1' }, { sku: 'SUA2' }] }, branchCodes: [], from: '2026-12-01', to: '2026-12-31', ...o,
});
const order = (o: Partial<CtlOrder> = {}): CtlOrder => ({
  orderId: 'o1', code: 'CN01BT10001', branch: 'CN01', date: '2026-12-04', cashier: 'Lan',
  lines: [{ sku: 'SUA1', unitQty: 2, clientUnitPrice: 100_000, policyRef: { key: 'A' }, promoDiscount: 20_000 }], ...o,
});
const at = (...ps: CtlPolicy[]) => (_d: string, key: string) => ps.find((p) => p.key === key);

describe('NT-BH-085 K6 — hậu kiểm đơn (không tính lại)', () => {
  it('đúng phạm vi → không cảnh báo', () => {
    expect(checkOrder(order(), at(pol('A')))).toEqual([]);
  });
  it('cửa hàng ngoài phạm vi', () => {
    const f = checkOrder(order(), at(pol('A', { branchCodes: ['CN02'] })));
    expect(f.map((x) => x.kind)).toEqual(['branch']);
    expect(f[0]!.message).toContain('CN02');
  });
  it('mã hàng ngoài phạm vi (dòng được giảm); dòng quà mã khác không xét', () => {
    const o = order({ lines: [
      { sku: 'BANH', unitQty: 1, clientUnitPrice: 50_000, policyRef: { key: 'A' }, promoDiscount: 5_000 },
      { sku: 'QUA9', unitQty: 1, isGift: true, policyRef: { key: 'A' } },
    ] });
    expect(checkOrder(o, at(pol('A'))).map((x) => [x.kind, x.sku])).toEqual([['sku', 'BANH']]);
  });
  it('chương trình theo cả đơn (không giới hạn mã) không báo mã hàng', () => {
    const p = pol('A', { contract: 'sale.promo.order_discount@1', params: {} });
    expect(checkOrder(order({ lines: [{ sku: 'BAT_KY', unitQty: 1, policyRef: { key: 'A' }, promoDiscount: 1 }] }), at(p))).toEqual([]);
  });
  it('ngày bán ngoài thời gian / không có bản hiệu lực', () => {
    expect(checkOrder(order({ date: '2027-01-02' }), at(pol('A'))).map((x) => x.kind)).toEqual(['date']);
    expect(checkOrder(order(), at()).map((x) => x.kind)).toEqual(['date']);
  });
  it('Q7: chồng chương trình chỉ lỗi khi có chương trình áp riêng', () => {
    const o = order({ lines: [
      { sku: 'SUA1', unitQty: 1, policyRef: { key: 'A' }, promoDiscount: 1 },
      { sku: 'SUA2', unitQty: 1, policyRef: { key: 'B' }, promoDiscount: 1 },
    ] });
    expect(checkOrder(o, at(pol('A'), pol('B')))).toEqual([]);
    const f = checkOrder(o, at(pol('A', { params: { lines: [{ sku: 'SUA1' }, { sku: 'SUA2' }], exclusive: true } }), pol('B')));
    expect(f.map((x) => [x.kind, x.key])).toEqual([['exclusive', 'A']]);
  });
});

describe('NT-BH-085 K7 — tặng thiếu quà (máy bán gửi số được hưởng)', () => {
  it('CT cho 10, tặng 8 → thiếu 2; tặng đủ → không báo; hạ về 0 vẫn báo', () => {
    const gifts = giftEntitlementsOf([
      { policyKey: 'A', sku: 'QUA1', entitled: 10, given: 8 },
      { policyKey: 'A', sku: 'QUA2', entitled: 1, given: 1 },
      { policyKey: 'A', sku: 'QUA3', entitled: 2, given: 0 },
      { policyKey: 1, sku: 'X', entitled: 1, given: 0 },
    ]);
    expect(gifts).toHaveLength(3);
    const f = checkOrder(order({ gifts }), at(pol('A')));
    expect(f.map((x) => [x.kind, x.sku, x.entitled, x.given])).toEqual([['gift-short', 'QUA1', 10, 8], ['gift-short', 'QUA3', 2, 0]]);
    expect(f[0]!.message).toBe('CT cho 10, tặng 8, thiếu 2');
  });
  it('đơn cũ không có trường → không báo', () => {
    expect(giftEntitlementsOf(undefined)).toEqual([]);
  });
});

describe('NT-BH-085 K8 — chiết khấu nhập tay', () => {
  it('tiền giảm của riêng phần nhập tay (số tiền / %)', () => {
    const rows = manualDiscounts(order({ lines: [
      { sku: 'SUA1', name: 'Sữa 1', unitQty: 2, clientUnitPrice: 100_000, manualDiscount: { kind: 'amount', value: 20_000 } },
      { sku: 'SUA2', unitQty: 1, clientUnitPrice: 50_000, manualDiscount: { kind: 'percent', value: 10 }, promoDiscount: 3_000 },
      { sku: 'SUA3', unitQty: 1, clientUnitPrice: 50_000 },
    ] }));
    expect(rows.map((r) => [r.sku, r.amount])).toEqual([['SUA1', 20_000], ['SUA2', 5_000]]);
    expect(rows[0]!.cashier).toBe('Lan');
  });
});

describe('NT-BH-085 K4 / K5 — hạn mức, sắp hết hạn', () => {
  it('80 % → sắp hết, 100 % → đã hết, hạn mức 0 → đã hết', () => {
    expect(quotaLevel(79, 100)).toBeNull();
    expect(quotaLevel(80, 100)).toBe('near');
    expect(quotaLevel(82, 100)).toBe('near');
    expect(quotaLevel(100, 100)).toBe('out');
    expect(quotaLevel(0, 0)).toBe('out');
  });
  it('cài đặt số ngày: mặc định 3, sai → 3', () => {
    expect(expiryDaysOf(undefined)).toBe(3);
    expect(expiryDaysOf(7)).toBe(7);
    expect(expiryDaysOf('0')).toBe(0);
    expect(expiryDaysOf(99)).toBe(3);
    expect(expiryDaysOf('x')).toBe(3);
  });
  it('sắp hết hạn: còn ≤ N ngày (kể cả hôm nay); không hạn / đã qua → không', () => {
    expect(expiringSoon({ to: '2026-12-06' }, '2026-12-04', 3)).toBe(true);
    expect(expiringSoon({ to: '2026-12-07' }, '2026-12-04', 3)).toBe(true);
    expect(expiringSoon({ to: '2026-12-08' }, '2026-12-04', 3)).toBe(false);
    expect(expiringSoon({ to: '2026-12-04' }, '2026-12-04', 0)).toBe(true);
    expect(expiringSoon({ to: null }, '2026-12-04', 3)).toBe(false);
    expect(expiringSoon({ to: '2026-12-03' }, '2026-12-04', 3)).toBe(false);
    expect(daysLeft('2026-12-10', '2026-12-04')).toBe(6);
  });
  it('bản chương trình: khoảng = max(ngày áp, validFrom) → min(effectiveTo, validTo)', () => {
    const p = toCtlPolicy({ policyKey: 'A', ruleContract: 'sale.promo.tiered@1', params: { name: 'Giảm', validFrom: '2026-12-05', validTo: '2026-12-20' }, scope: { branchCodes: ['CN01'] }, effectiveFrom: '2026-12-01', effectiveTo: '2026-12-15' });
    expect([p.name, p.from, p.to, p.branchCodes]).toEqual(['Giảm', '2026-12-05', '2026-12-15', ['CN01']]);
  });
});

// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C12: quà tay, người giảm + lý do, lý do hạ quà (đóng góp)
describe('NT-BH-087 C12 — thẻ Kiểm soát: quà tay, lý do', () => {
  it('chiết khấu tay có người giảm + lý do (đơn cũ không lý do → rỗng)', () => {
    const rows = manualDiscounts(order({ cashier: 'Chị Lan', lines: [
      { sku: 'SUA500', unitQty: 1, clientUnitPrice: 500_000, manualDiscount: { kind: 'amount', value: 50_000 }, manualReason: 'khách VIP' },
      { sku: 'SUA1', unitQty: 1, clientUnitPrice: 100_000, manualDiscount: { kind: 'amount', value: 1_000 } },
    ] }));
    expect(rows.map((r) => [r.sku, r.amount, r.giver, r.reason])).toEqual([['SUA500', 50_000, 'Chị Lan', 'khách VIP'], ['SUA1', 1_000, 'Chị Lan', '']]);
  });
  it('quà tay: giá bán = giá bảng giá × SL; quà chương trình / đổi điểm không vào bảng', () => {
    const rows = manualGifts(order({ cashier: 'Chị Lan', time: '2026-12-04T09:15:00', lines: [
      { lineId: 'g1', sku: 'BINH', name: 'Bình giữ nhiệt', unitName: 'Cái', unitQty: 2, clientUnitPrice: 150_000, isGift: true, giftKey: 'tay:g1', manualReason: 'khai trương', itemId: 'ID-BINH' },
      { lineId: 'g2', sku: 'QUA1', unitQty: 1, clientUnitPrice: 0, isGift: true, giftKey: 'g2', policyRef: { key: 'A' } },
      { lineId: 'g3', sku: 'QUA2', unitQty: 1, clientUnitPrice: 0, isGift: true, giftKey: 'lp:R1' },
    ] }));
    expect(rows).toEqual([{
      orderId: 'o1', code: 'CN01BT10001', branch: 'CN01', date: '2026-12-04', time: '2026-12-04T09:15:00', giver: 'Chị Lan', lineId: 'g1', sku: 'BINH', name: 'Bình giữ nhiệt',
      unit: 'Cái', qty: 2, unitRatio: 1, itemId: 'ID-BINH', unitPrice: 150_000, saleValue: 300_000, reason: 'khai trương',
    }]);
  });
  it('tặng thiếu quà mang lý do hạ quà', () => {
    const gifts = giftEntitlementsOf([{ policyKey: 'A', sku: 'QUA1', entitled: 3, given: 1, reason: ' khách không lấy ' }, { policyKey: 'A', sku: 'QUA2', entitled: 2, given: 0 }]);
    expect(gifts[0]!.reason).toBe('khách không lấy');
    const f = checkOrder(order({ gifts }), at(pol('A')));
    expect(f.map((x) => [x.sku, x.reason ?? null])).toEqual([['QUA1', 'khách không lấy'], ['QUA2', null]]);
  });
});
