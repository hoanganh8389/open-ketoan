// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: hàm thuần hạn mức số lượng / ngân sách chương trình khuyến mại (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  LIMIT_EACH, LIMIT_TOTAL, branchGroups, budgetLevel, budgetPct, cleanLimits, hasQtyLimit, isEmptyLimits, limitChanges, limitMessage, limitRows,
  limitShorts, limitsOf, limitsSchema, maxOf, promoQtyIssues, qtyLevel, qtyUsesOf, remainingOf, stateOf, unitOf,
} from '../api/domain/promo-limits.js';
import { flaggedReasons } from '../api/domain/offline-review.js';

const L = { budget: 1_000_000, gift: { total: 1_000, perShop: 50, shops: { PT01: 30 } }, discountQty: { total: 200 } };

describe('NT-BH-088 — hạn mức số lượng / ngân sách (hàm thuần)', () => {
  it('D4: mức ↔ dòng bảng (tổng + ngân sách ở @tong, mặc định *, riêng cửa hàng), khứ hồi', () => {
    const rows = limitRows(L);
    expect(rows).toEqual([
      { branch: LIMIT_TOTAL, giftMax: 1_000, discountQtyMax: 200, budget: 1_000_000 },
      { branch: LIMIT_EACH, giftMax: 50, discountQtyMax: null, budget: null },
      { branch: 'PT01', giftMax: 30, discountQtyMax: null, budget: null },
    ]);
    expect(limitsOf(rows)).toEqual(L);
    expect(hasQtyLimit(rows)).toBe(true);
    expect(hasQtyLimit(limitRows({ budget: 5 }))).toBe(false);
    expect(isEmptyLimits({ gift: {}, discountQty: { shops: {} } })).toBe(true);
    expect(cleanLimits({ budget: 1000.4 })).toEqual({ budget: 1000 });
  });

  it('chặn số âm ở máy chủ', () => {
    expect(limitsSchema.safeParse({ gift: { total: -1 } }).success).toBe(false);
    expect(limitsSchema.safeParse({ budget: -5 }).success).toBe(false);
    expect(limitsSchema.safeParse({ gift: { shops: { CN01: 0 } } }).success).toBe(true);
  });

  it('D5: mức cửa hàng = riêng, không thì mặc định; còn lại = min(tổng còn, cửa hàng còn), không âm', () => {
    const rows = limitRows(L);
    expect(maxOf(rows, 'PT01', 'gift')).toEqual({ total: 1_000, shop: 30 });
    expect(maxOf(rows, 'CN09', 'gift')).toEqual({ total: 1_000, shop: 50 });
    expect(maxOf(rows, 'CN09', 'discountQty')).toEqual({ total: 200, shop: null });
    // Tổng 1.000 đã hết, Phú Thọ (mức 30) mới tặng 10 → Phú Thọ cũng dừng.
    expect(remainingOf({ total: 1_000, shop: 30 }, 1_000, 10)).toBe(0);
    expect(remainingOf({ total: 1_000, shop: 30 }, 500, 28)).toBe(2);
    expect(remainingOf({ total: 10, shop: null }, 12, 0)).toBe(0);
    expect(remainingOf({ total: null, shop: null }, 5, 5)).toBeNull();
  });

  it('D10: đếm quà / hàng được giảm theo ĐVT nhỏ nhất; promoQty khi giảm một phần; chỉ chương trình của dòng', () => {
    const m = qtyUsesOf([
      { policyRef: { key: 'A' }, isGift: true, unitQty: 2, unitRatio: 1 },
      { policyRef: { key: 'A' }, unitQty: 3, unitRatio: 6, promoDiscount: 10_000 },
      { policyRef: { key: 'A' }, unitQty: 5, promoDiscount: 5_000, promoQty: 2 },
      { policyRef: { key: 'A' }, unitQty: 9, promoDiscount: 0 },
      { policyRef: { key: 'B' }, isGift: true, unitQty: 1, unitRatio: 12 },
      { unitQty: 1, promoDiscount: 1_000 },
    ]);
    expect(Object.fromEntries(m)).toEqual({ A: { gift: 2, discountQty: 20 }, B: { gift: 12, discountQty: 0 } });
    expect(promoQtyIssues([{ lineId: 'l1', sku: 'S', unitQty: 1, unitRatio: 6, promoQty: 7 }, { lineId: 'l2', sku: 'T', unitQty: 1, unitRatio: 6, promoQty: 6 }]))
      .toEqual([{ lineId: 'l1', sku: 'S', promoQty: 7, baseQty: 6 }]);
  });

  it('D5 / D6: đơn vượt phần còn lại → thiếu (mã hạn mức POS_PROMO_QUOTA); vừa đủ → nhận', () => {
    const rows = limitRows({ gift: { total: 3 } });
    const st = stateOf('KM3', rows, 'CN01', { total: { gift: 2, discountQty: 0 }, shop: { gift: 2, discountQty: 0 } });
    expect(st.gift.remaining).toBe(1);
    expect(st.discountQty.remaining).toBeNull();
    const short = limitShorts([st], new Map([['KM3', { gift: 2, discountQty: 5 }]]));
    expect(short).toEqual([{ policyKey: 'KM3', kind: 'gift', remaining: 1, need: 2, total: 3, shop: null, usedTotal: 2, usedShop: 2 }]);
    expect(limitShorts([st], new Map([['KM3', { gift: 1, discountQty: 0 }]]))).toEqual([]);
    expect(limitMessage(short, 'CN01')).toBe('Chương trình khuyến mại hết hạn mức số lượng ở CN01: KM3 — SL quà tặng còn 1, đơn 2 — tặng / giảm tới phần còn lại (hoặc bỏ khuyến mại đó) rồi thanh toán lại');
  });

  it('D8: đơn mất mạng vượt hạn mức số lượng → lý do PROMO_QUOTA (nhận, chờ duyệt)', () => {
    const r = flaggedReasons({ price: [], quota: [], channel: [], stock: [], limits: [{ policyKey: 'KM3', kind: 'gift', remaining: 0, need: 1, total: 3, shop: null, usedTotal: 3, usedShop: 3 }] });
    expect(r).toEqual([expect.objectContaining({ reason: 'PROMO_QUOTA', message: 'Vượt hạn mức số lượng khuyến mại: KM3 — SL quà tặng còn 0, đơn 1' })]);
  });

  it('D3: ngân sách chỉ cảnh báo — sắp hết ≥ 80 %, vượt > 100 %', () => {
    expect(budgetLevel(820_000, 1_000_000)).toBe('near');
    expect(budgetPct(820_000, 1_000_000)).toBe(82);
    expect(budgetLevel(1_000_000, 1_000_000)).toBe('near');
    expect(budgetLevel(1_000_001, 1_000_000)).toBe('over');
    expect(budgetLevel(799_999, 1_000_000)).toBeNull();
    expect(budgetLevel(10, null)).toBeNull();
    expect(budgetLevel(1, 0)).toBe('over');
    expect(budgetPct(1, 0)).toBeNull();
    expect(qtyLevel(8, 10)).toBe('near');
    expect(qtyLevel(10, 10)).toBe('out');
    expect(qtyLevel(7, 10)).toBeNull();
  });

  it('D7: nhật ký cũ → mới', () => {
    expect(limitChanges({ gift: { total: 3 } }, { gift: { total: 5 } })).toEqual(['Tối đa SL quà tặng — tổng: 3 → 5']);
    expect(limitChanges(null, { budget: 1_000_000, discountQty: { perShop: 10, shops: { CN01: 2 } } })).toEqual([
      'Ngân sách: trống → 1.000.000đ', 'Tối đa SL hàng được giảm — mỗi cửa hàng: trống → 10', 'Tối đa SL hàng được giảm — CN01: trống → 2',
    ]);
    expect(limitChanges(L, L)).toEqual([]);
  });

  it('D9: nhóm cửa hàng đang dùng theo đơn vị cấp trên (DM16); cửa hàng ngừng / chưa có cấp trên không vào', () => {
    const g = branchGroups([
      { code: 'PT', name: 'Chi nhánh Phú Thọ', unitParentCode: null, isActive: true },
      { code: 'PT02', name: 'Shop Việt Trì 2', unitParentCode: 'PT', isActive: true },
      { code: 'PT01', name: 'Shop Việt Trì 1', unitParentCode: 'PT', isActive: true },
      { code: 'PT03', name: 'Shop đã đóng', unitParentCode: 'PT', isActive: false },
      { code: 'HN01', name: 'Shop Hà Nội', unitParentCode: null, isActive: true },
    ]);
    expect(g).toEqual([{ code: 'PT', name: 'Chi nhánh Phú Thọ', shops: [{ code: 'PT01', name: 'Shop Việt Trì 1' }, { code: 'PT02', name: 'Shop Việt Trì 2' }] }]);
    expect(unitOf(g)('PT02')).toBe('PT');
    expect(unitOf(g)('HN01')).toBe('');
  });
});
