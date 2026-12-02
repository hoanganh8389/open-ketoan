// [2026-12-01 12:15 PM Võ Hoàng] NGHIEM-THU — NT-BH-077: test hàm đơn mất mạng chờ duyệt (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  alignToCollected, comparePromo, evaluateLines, flaggedReasons, missingRefs, promoOfDraft, receiptOf, staleRefs, vnClock,
} from '../api/domain/offline-review.js';
import { computeOrder, type CatalogItem } from '../api/domain/order.js';
import type { OrderDraft } from '../api/domain/schema.js';

const ref = { key: 'KM77', version: 1, hash: 'h1' };
const draft = (over: Partial<OrderDraft> = {}): OrderDraft => ({
  id: '0193a1b2-0000-7000-8000-000000077001', branchCode: 'CN01', businessDate: '2026-12-01', shiftId: 's', exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', sku: 'SUA77', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 100_000, promoDiscount: 10_000, policyRef: { key: 'KM77', version: 1, line: 'discount' } }],
  promotionSelections: [], payment: { mode: 'cash', cashGiven: 100_000 }, clientTotal: 90_000, coreVersion: '0.1.0', promotionsVersion: '', policyRefs: [ref],
  offlineCreatedAt: '2026-12-01T03:05:00.000Z', ...over,
} as OrderDraft);
const catalog = new Map<string, CatalogItem>([['SUA77', { sku: 'SUA77', name: 'Sữa 77', unit: 'Hộp', taxCode: 'R08', taxRate: 8, itemId: null, variant: '', sendTax: true }]]);
const methods = [{ code: 'TM', name: 'Tiền mặt' }];

describe('NT-BH-077 — đơn bán lúc mất mạng: lý do chờ duyệt (hàm)', () => {
  it('biên nhận: không lý do → posted; có lý do → pending_approval', () => {
    expect(receiptOf([], 'x').outcome).toBe('posted');
    expect(receiptOf([{ reason: 'PROMO_QUOTA', message: 'm' }], 'x')).toMatchObject({ outcome: 'pending_approval', reasons: [{ reason: 'PROMO_QUOTA' }] });
  });

  it('căn cứ chương trình: đủ mã + bản + băm → không lý do; thiếu băm / khác bản → PROMO_REF_MISSING', () => {
    expect(missingRefs(draft())).toBeNull();
    expect(missingRefs(draft({ policyRefs: [{ key: 'KM77', version: 1 }] }))?.reason).toBe('PROMO_REF_MISSING');
    expect(missingRefs(draft({ policyRefs: [{ ...ref, version: 2 }] }))?.items).toEqual([{ lineId: 'l1', sku: 'SUA77' }]);
  });

  it('bản chính sách: cùng bản + băm → không; bản khác / khác băm / đã ngừng → PROMO_VERSION_STALE', () => {
    expect(staleRefs([ref], [{ policyKey: 'KM77', version: 1, contentHash: 'h1' }])).toBeNull();
    const v2 = staleRefs([ref], [{ policyKey: 'KM77', version: 2, contentHash: 'h2' }]);
    expect(v2).toMatchObject({ reason: 'PROMO_VERSION_STALE', items: [{ key: 'KM77', version: 1, live: 2 }] });
    expect(v2!.message).toContain('KM77 bản 1 (bản hiệu lực là 2)');
    expect(staleRefs([ref], [{ policyKey: 'KM77', version: 1, contentHash: 'khac' }])!.message).toContain('nội dung khác');
    expect(staleRefs([ref], [])!.message).toContain('không còn hiệu lực');
  });

  it('so kết quả tính lại: cùng tiền giảm / quà → không; khác → PROMO_MISMATCH kèm số', () => {
    const lines = draft().lines;
    expect(comparePromo(lines, { discounts: [{ amount: 10_000, policyRef: { key: 'KM77' } }], gifts: [] })).toBeNull();
    const d = comparePromo(lines, { discounts: [{ amount: 20_000, policyRef: { key: 'KM77' } }], gifts: [{ sku: 'QUA', qty: 1, policyRef: { key: 'KM77' } }] });
    expect(d).toMatchObject({ reason: 'PROMO_MISMATCH', items: { discount: 10_000, recomputedDiscount: 20_000, recomputedGifts: { QUA: 1 } } });
    expect(d!.message).toContain('tiền giảm máy ghi 10.000, tính lại 20.000');
    expect(d!.message).toContain('quà QUA máy ghi 0, tính lại 1');
  });

  it('khuyến mại của đơn: quà theo đơn vị nhỏ nhất, bỏ quà đổi điểm và dòng giảm tay', () => {
    const p = promoOfDraft([
      { lineId: 'a', sku: 'A', unitName: 'Lốc', unitQty: 2, unitRatio: 4, clientUnitPrice: 0, isGift: true, policyRef: { key: 'K', version: 1 } },
      { lineId: 'b', sku: 'B', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 0, isGift: true, giftKey: 'lp:1' },
      { lineId: 'c', sku: 'C', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 50_000, promoDiscount: 5_000, policyRef: { key: 'K', version: 1 } },
    ] as OrderDraft['lines']);
    expect(p.discount).toBe(5_000);
    expect(Object.fromEntries(p.gifts)).toEqual({ A: 8 });
  });

  it('giỏ gửi Core tính lại: đơn vị nhỏ nhất, bỏ quà / giảm tay', () => {
    expect(evaluateLines([
      { lineId: 'l1', sku: 'X', unitName: 'Lốc', unitQty: 2, unitRatio: 4, clientUnitPrice: 100_000 },
      { lineId: 'g', sku: 'Q', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 0, isGift: true },
    ] as OrderDraft['lines'])).toEqual([{ lineKey: 'l1', sku: 'X', qty: 8, price: 25_000 }]);
  });

  it('giờ bán theo giờ Việt Nam', () => {
    expect(vnClock('2026-12-01T03:05:00.000Z')).toEqual({ time: '10:05', weekday: 2 });
    expect(vnClock('2026-12-06T17:30:00.000Z')).toEqual({ time: '00:30', weekday: 1 });
    expect(vnClock('khong-phai-ngay')).toBeNull();
  });

  it('nhánh đã có: giá / lượt / kênh / tồn → PRICE_MISMATCH, PROMO_QUOTA, PROMO_CHANNEL, STOCK_SHORT', () => {
    const r = flaggedReasons({
      price: [{ sku: 'SUA77', unit: 'Hộp', price: 110_000, ratio: 1, clientPrice: 100_000, clientRatio: 1 }],
      quota: [{ key: 'KM77', quota: 5, used: 5 }], channel: [{ key: 'KM77', channel: 'GAN_SHOP', kind: 'offline', why: 'chỉ áp kênh online' }],
      stock: [{ sku: 'SUA77', need: 3, have: 1 }],
    });
    expect(r.map((x) => x.reason)).toEqual(['PRICE_MISMATCH', 'PROMO_QUOTA', 'PROMO_CHANNEL', 'STOCK_SHORT']);
    expect(r[0]!.message).toContain('100.000 → 110.000');
  });

  it('ghi theo tiền đã thu: thu ít hơn 10.000 → chia giảm vào dòng, tổng = tiền thu; thu nhiều hơn → bớt tiền giảm khuyến mại', () => {
    const two = draft({
      lines: [{ lineId: 'l1', sku: 'SUA77', unitName: 'Hộp', unitQty: 2, clientUnitPrice: 100_000 }], policyRefs: [], clientTotal: 190_000, payment: { mode: 'cash', cashGiven: 200_000 },
    });
    const c0 = computeOrder({ draft: two, catalog, paymentMethods: methods, offline: true });
    if ('problem' in c0) throw new Error(c0.problem.message);
    expect(c0.total).toBe(200_000);
    const a = alignToCollected(two, c0.total, new Map(c0.lines.map((l) => [l.draft.lineId, l.money.gross])));
    expect(a).toMatchObject({ left: 0, reason: { reason: 'TOTAL_MISMATCH', items: { clientTotal: 190_000, total: 200_000 } } });
    const c1 = computeOrder({ draft: a.draft, catalog, paymentMethods: methods, offline: true });
    if ('problem' in c1) throw new Error(c1.problem.message);
    expect(c1.total).toBe(190_000);
    expect(c1.payments).toEqual([{ methodCode: 'TM', amount: 190_000 }]);
    // Thu nhiều hơn tổng (máy ghi giảm 10.000 nhưng thu 95.000): bớt 5.000 tiền giảm.
    const more = draft({ clientTotal: 95_000 });
    const b = alignToCollected(more, 90_000, new Map([['l1', 90_000]]));
    expect(b.left).toBe(0);
    expect(b.draft.lines[0]!.promoDiscount).toBe(5_000);
    // Không có tiền giảm để bớt → còn lại phần chưa chia.
    expect(alignToCollected(draft({ lines: [{ lineId: 'l1', sku: 'SUA77', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 100_000 }], clientTotal: 101_000 }), 100_000, new Map([['l1', 100_000]])).left).toBe(1_000);
  });

  it('computeOrder: đơn có mạng tổng lệch / thiếu căn cứ → chặn như cũ; đơn mất mạng (offline) → tính được', () => {
    const noHash = draft({ policyRefs: [{ key: 'KM77', version: 1 }] });
    expect(computeOrder({ draft: noHash, catalog, paymentMethods: methods })).toMatchObject({ problem: { reason: 'POS_GIFT_WITHOUT_POLICY' } });
    expect(computeOrder({ draft: noHash, catalog, paymentMethods: methods, offline: true })).toMatchObject({ total: 90_000 });
    const wrong = draft({ clientTotal: 85_000 });
    expect(computeOrder({ draft: wrong, catalog, paymentMethods: methods })).toMatchObject({ problem: { reason: 'POS_PRICE_CHANGED' } });
    expect(computeOrder({ draft: wrong, catalog, paymentMethods: methods, offline: true })).toMatchObject({ total: 90_000 });
  });
});
