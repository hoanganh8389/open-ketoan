// [2026-12-07 10:09 AM Võ Hoàng] NGHIEM-THU — NT-BH-096 (M2, M4): BH18 một giao diện — ngày đọc nội dung theo mã (paramsAt), chương trình / nháp
// không chuyển được sang 8 loại cũ thì ẩn khỏi danh sách (hienTrenBh18) (đóng góp)
import { describe, expect, it } from 'vitest';
import { paramsAt } from '../web/screens/khuyen-mai/model.js';
import { OLD_TYPES, hienTrenBh18, oldFromParams } from '../web/screens/khuyen-mai/old-types.js';

const D = '2026-12-07';

describe('NT-BH-096 (M2) — ngày đọc nội dung bản mới nhất theo mã', () => {
  it('chương trình đã ngừng: bản mới nhất áp từ 04/12, không áp đến → hôm nay (API có key không lọc thời gian trong nội dung)', () => {
    expect(paramsAt({ effectiveFrom: '2026-12-04', effectiveTo: null }, D)).toBe(D);
  });
  it('bản chờ áp từ sau hôm nay → ngày áp của bản đó', () => {
    expect(paramsAt({ effectiveFrom: '2026-12-20', effectiveTo: null }, D)).toBe('2026-12-20');
  });
  it('bản đã đóng trước hôm nay → ngày áp đến của bản đó', () => {
    expect(paramsAt({ effectiveFrom: '2026-11-01', effectiveTo: '2026-11-30' }, D)).toBe('2026-11-30');
  });
  it('bản đang chạy (đóng sau hôm nay / đóng đúng hôm nay / không ngày) → hôm nay', () => {
    expect(paramsAt({ effectiveFrom: '2026-11-01', effectiveTo: '2026-12-31' }, D)).toBe(D);
    expect(paramsAt({ effectiveFrom: '2026-11-01', effectiveTo: D }, D)).toBe(D);
    expect(paramsAt({ effectiveFrom: null, effectiveTo: null }, D)).toBe(D);
    expect(paramsAt({ effectiveFrom: D, effectiveTo: null }, D)).toBe(D);
  });
});

/** Nội dung mẫu của 8 loại cũ (mỗi loại một chương trình) — đều mở bằng PolicyForm. */
const OLD8: { type: string; contract: string; params: Record<string, unknown> }[] = [
  { type: 'ck', contract: 'sale.promo.price_lines@2', params: { lines: [{ sku: 'A', pct: 10 }, { sku: 'B', amountPerUnit: 5000 }] } },
  { type: 'bxgy', contract: 'sale.promo.buy_x_get_y@2', params: { buy: { items: [{ sku: 'A', qty: 2 }], mode: 'each' }, get: { options: [{ sku: 'Q', qty: 1 }], choose: 1 } } },
  { type: 'fixed', contract: 'sale.promo.price_lines@2', params: { lines: [{ sku: 'A', unitPrice: 90_000 }] } },
  { type: 'batch', contract: 'sale.promo.price_lines@2', params: { lines: [{ sku: 'A', unitPrice: 90_000, lotFilter: { lotNos: ['L1'] } }] } },
  { type: 'voucher', contract: 'sale.promo.order_discount@1', params: { tiers: [{ minOrder: 0, pct: 10, maxDiscount: 50_000 }], conditions: { couponCodes: ['GIAM10'] } } },
  { type: 'pool', contract: 'sale.promo.pool_combo@2', params: { skus: ['A', 'B', 'C'], combo: { minDistinct: 2, pct: 10 }, qtyTiers: [{ min: 2, pct: 5 }] } },
  { type: 'order_gift', contract: 'sale.promo.order_gift@2', params: { tiers: [{ minOrder: 500_000, gifts: [{ sku: 'Q', qty: 1 }] }] } },
  { type: 'lowest', contract: 'sale.promo.cheapest_free@1', params: { skus: ['A', 'B', 'C'], buyQty: 3, freeQty: 1 } },
  // [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-143/NT-BH-144: pool @3 và loại mới Combo giá cố định cũng mở bằng PolicyForm (đóng góp)
  { type: 'pool', contract: 'sale.promo.pool_combo@3', params: { skus: ['A', 'B'], qtyTiers: [{ min: 2, amountPerUnit: 5_000 }], comboTiers: [] } },
  { type: 'combo_fixed', contract: 'sale.promo.combo@2', params: { bundles: [{ code: 'BO1', name: 'Bộ 1', price: 100_000, items: [{ sku: 'A', qty: 1 }, { sku: 'B', qty: 1 }] }] } },
];

describe('NT-BH-096 (M4) — chương trình không chuyển được sang 8 loại cũ thì ẩn', () => {
  it('mẫu đủ 8 loại cũ của form', () => {
    expect(new Set(OLD8.map((x) => x.type))).toEqual(new Set(OLD_TYPES.map((t) => t.id)));
  });
  it.each(OLD8)('loại cũ $type → hiện, mở đúng loại', ({ type, contract, params }) => {
    expect(hienTrenBh18(contract, params, D)).toBe(true);
    expect(oldFromParams(contract, params, { key: 'K', today: D })!.type).toBe(type);
  });
  it.each([
    { name: 'giảm theo bậc tiered@1 (KM-THU-BAC)', contract: 'sale.promo.tiered@1', params: { skus: ['A'], basis: 'qty', tiers: [{ min: 2, pct: 10 }, { min: 5, pct: 20 }] } },
    { name: 'mua X tặng Y bản 1 (buy_x_get_y@1)', contract: 'sale.promo.buy_x_get_y@1', params: { buy: { sku: 'A', qty: 2 }, get: { sku: 'Q', qty: 1 }, repeat: true } },
    { name: 'mua bất kỳ buy_x_get_y@2 mode any (E2E-QUA-CHON-*)', contract: 'sale.promo.buy_x_get_y@2', params: { buy: { items: [{ sku: 'A' }, { sku: 'B' }], mode: 'any', qty: 3 }, get: { options: [{ sku: 'Q1', qty: 1 }, { sku: 'Q2', qty: 1 }], choose: 1 } } },
    { name: 'mua đủ buy_x_get_y@2 mode all', contract: 'sale.promo.buy_x_get_y@2', params: { buy: { items: [{ sku: 'A', qty: 1 }, { sku: 'B', qty: 1 }], mode: 'all' }, get: { options: [{ sku: 'Q', qty: 1 }], choose: 1 } } },
    { name: 'price_lines@2 lẫn cách giảm (E2E-NHIEU-DONG-*)', contract: 'sale.promo.price_lines@2', params: { lines: [{ sku: 'A', pct: 10 }, { sku: 'B', unitPrice: 90_000 }] } },
    { name: 'quà theo tổng đơn bản 1 (order_gift@1)', contract: 'sale.promo.order_gift@1', params: { tiers: [{ minOrder: 500_000, gifts: [{ sku: 'Q', qty: 1 }] }] } },
  ])('$name → ẩn', ({ contract, params }) => {
    expect(oldFromParams(contract, params, { key: 'K', today: D })).toBeNull();
    expect(hienTrenBh18(contract, params, D)).toBe(false);
  });
  it('chưa đọc được nội dung (null / không có) → ẩn', () => {
    expect(hienTrenBh18('sale.promo.price_lines@2', null, D)).toBe(false);
    expect(hienTrenBh18('sale.promo.price_lines@2', undefined, D)).toBe(false);
  });
});
