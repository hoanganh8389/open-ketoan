// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: hàm thuần quà tay / giảm tay (đóng góp)
/** NT-BH-087 — quà tay / giảm tay trên máy bán: luật thuần (không CSDL). Phần máy chủ: apps/api/test/nt-bh-087-qua-tay-giam-tay.test.ts. */
import { describe, expect, it } from 'vitest';
import {
  isManualDiscount, isManualGift, lineNote, manualLines, mergeCandidates, missingReasonMessage, missingReasons, noRightMessage, noRightOffline,
  normalizeUserIds, unknownUserIds,
} from '../api/domain/manual-promo.js';
import { computeOrder, lineMoney, toSaleDocument, type CatalogItem } from '../api/domain/order.js';
import { missingRefs, promoOfDraft } from '../api/domain/offline-review.js';
import { checkPrices, priceKey } from '../api/domain/price.js';
import { requiredGiftReturns, returnableLines, type SoldLine } from '../api/domain/returns.js';
import { orderDraftSchema, type OrderDraft } from '../api/domain/schema.js';

const item = (sku: string, name: string, taxRate: number, over: Partial<CatalogItem> = {}): CatalogItem =>
  ({ sku, name, unit: 'Hộp', taxCode: `R${String(taxRate).padStart(2, '0')}`, taxRate, itemId: `ID-${sku}`, variant: 'normal', sendTax: true, ...over });
const catalog = new Map<string, CatalogItem>([
  ['SUA500', item('SUA500', 'Sữa bột 500g', 8)],
  ['BINH', item('BINH', 'Bình giữ nhiệt', 8)],
]);
const methods = [{ code: 'TM', name: 'Tiền mặt' }];
const GIFT = { lineId: 'g1', sku: 'BINH', unitName: 'Cái', unitQty: 1, clientUnitPrice: 150_000, isGift: true, giftKey: 'tay:g1', manualReason: 'khai trương' };
const draft = (lines: unknown[], over: Record<string, unknown> = {}): OrderDraft => orderDraftSchema.parse({
  id: '0193a1b2-0000-7000-8000-000000087001', branchCode: 'CN01', businessDate: '2026-12-04', shiftId: 'ngay-2026-12-04', exportReasonCode: 'XBA',
  customer: { retail: true }, lines, promotionSelections: [], payment: { mode: 'cash', cashGiven: 500_000 }, clientTotal: 450_000,
  coreVersion: '0.1.0', promotionsVersion: '', ...over,
});

describe('NT-BH-087 — nhận dạng dòng giảm tay / quà tay', () => {
  it('quà tay = quà giftKey tay:…, không chương trình; quà chương trình / đổi điểm không phải quà tay', () => {
    expect(isManualGift(GIFT)).toBe(true);
    expect(isManualGift({ ...GIFT, policyRef: { key: 'KM1', version: 1 } })).toBe(false);
    expect(isManualGift({ ...GIFT, promotionId: 7 })).toBe(false);
    expect(isManualGift({ ...GIFT, giftKey: 'lp:R1' })).toBe(false);
    expect(isManualGift({ ...GIFT, isGift: false })).toBe(false);
  });
  it('giảm tay = dòng hàng có manualDiscount > 0', () => {
    expect(isManualDiscount({ manualDiscount: { value: 50_000 } })).toBe(true);
    expect(isManualDiscount({ manualDiscount: { value: 0 } })).toBe(false);
    expect(isManualDiscount({ isGift: true, manualDiscount: { value: 1 } })).toBe(false);
  });
  it('manualLines: dòng cần quyền; câu báo nói rõ giảm tay và quà ngoài chương trình', () => {
    const xs = manualLines([
      { lineId: 'l1', sku: 'SUA500', manualDiscount: { value: 50_000 } }, { lineId: 'l2', sku: 'SUA500' }, GIFT,
    ]);
    expect(xs).toEqual([{ lineId: 'l1', sku: 'SUA500', kind: 'discount' }, { lineId: 'g1', sku: 'BINH', kind: 'gift' }]);
    expect(noRightMessage(xs)).toContain('giảm tay SUA500');
    expect(noRightMessage(xs)).toContain('quà ngoài chương trình BINH');
  });
});

describe('NT-BH-087 C5 / C6 — lý do bắt buộc', () => {
  it('thiếu lý do ở dòng giảm tay / quà tay / hạ quà chương trình → chỉ ô cần sửa', () => {
    const d = { lines: [
      { lineId: 'l1', sku: 'SUA500', manualDiscount: { value: 50_000 }, manualReason: '  ' },
      { ...GIFT, manualReason: undefined },
      { lineId: 'l3', sku: 'SUA500' },
    ], giftEntitlements: [
      { sku: 'QUA1', entitled: 3, given: 1 }, { sku: 'QUA2', entitled: 2, given: 0, reason: 'hết quà' }, { sku: 'QUA3', entitled: 1, given: 1 },
    ] };
    const m = missingReasons(d);
    expect(m.map((x) => [x.field, x.path, x.kind])).toEqual([['manualReason', 'lines[0].manualReason', 'discount'], ['manualReason', 'lines[1].manualReason', 'gift'], ['giftEntitlements', 'giftEntitlements[0].reason', 'gift-short']]);
    expect(missingReasonMessage(m)).toBe('Thiếu lý do (gõ 1–200 ký tự): giảm tay SUA500; quà ngoài chương trình BINH; hạ quà chương trình QUA1');
  });
  it('đủ lý do → không thiếu; khuôn đơn bỏ khoảng trắng, chặn lý do quá 200 ký tự', () => {
    expect(missingReasons({ lines: [GIFT, { lineId: 'l1', sku: 'SUA500', manualDiscount: { value: 1 }, manualReason: 'khách VIP' }] })).toEqual([]);
    expect(draft([{ ...GIFT, manualReason: '  khai trương  ' }]).lines[0]!.manualReason).toBe('khai trương');
    expect(orderDraftSchema.safeParse({ ...draft([GIFT]), lines: [{ ...GIFT, manualReason: 'x'.repeat(201) }] }).success).toBe(false);
    expect(draft([GIFT], { giftEntitlements: [{ policyKey: 'KM1', sku: 'QUA1', entitled: 3, given: 1, reason: 'khách không lấy' }] }).giftEntitlements![0]!.reason).toBe('khách không lấy');
  });
  it('C10: lý do chờ duyệt MANUAL_PROMO_NO_RIGHT nêu người gửi và dòng', () => {
    const r = noRightOffline([{ lineId: 'g1', sku: 'BINH', kind: 'gift' }], 'Chị Lan');
    expect(r).toEqual({ reason: 'MANUAL_PROMO_NO_RIGHT', message: 'Chị Lan không có trong danh sách được tặng quà / giảm ngoài chương trình: quà tay BINH', items: [{ lineId: 'g1', sku: 'BINH', kind: 'gift' }] });
  });
});

describe('NT-BH-087 C7 / C8 — tiền và chứng từ', () => {
  it('giảm tay 50.000đ hộp 500.000đ → doanh thu 450.000đ (trừ thẳng vào giá dòng như tiền giảm KM)', () => {
    expect(lineMoney(500_000, 1, 8, { kind: 'amount', value: 50_000 })).toMatchObject({ gross: 450_000, discountGross: 50_000 });
  });
  it('quà tay không bị chặn "thiếu căn cứ chương trình"; dòng 0đ, chứng từ ghi quà + lý do ở ghi chú dòng', () => {
    const d = draft([
      { lineId: 'l1', sku: 'SUA500', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 500_000, manualDiscount: { kind: 'amount', value: 50_000 }, manualReason: 'khách VIP' },
      GIFT,
    ]);
    const o = computeOrder({ draft: d, catalog, paymentMethods: methods });
    expect('problem' in o).toBe(false);
    if ('problem' in o) return;
    expect(o.total).toBe(450_000);
    expect(o.lines.map((l) => [l.draft.lineId, l.money.gross])).toEqual([['l1', 450_000], ['g1', 0]]);
    const doc = toSaleDocument(o, { draft: d, branchCode: 'CN01', code: 'CN01BT00001', warehouses: { sale: 'KHO01', gift: 'KHO01-KM' } });
    const [l1, g1] = doc.lines as Record<string, unknown>[];
    expect(l1).toMatchObject({ amountBeforeTax: 416_667, note: 'Giảm tay: khách VIP', warehouseCode: 'KHO01' });
    expect(g1).toMatchObject({ isGift: true, amountBeforeTax: 0, taxAmount: 0, note: 'Quà ngoài CTKM: khai trương', warehouseCode: 'KHO01-KM', itemId: 'ID-BINH' });
    expect(g1).not.toHaveProperty('policyRef');
  });
  it('quà không chương trình, không phải quà tay → vẫn chặn POS_GIFT_WITHOUT_POLICY', () => {
    const o = computeOrder({ draft: draft([{ ...GIFT, giftKey: 'x:g1' }], { clientTotal: 0, payment: { mode: 'cash', cashGiven: 0 } }), catalog, paymentMethods: methods });
    expect('problem' in o && o.problem.reason).toBe('POS_GIFT_WITHOUT_POLICY');
  });
  it('ghi chú máy gửi giữ nguyên; dòng không giảm / không quà tay không có ghi chú', () => {
    expect(lineNote({ ...GIFT, note: 'gói quà' })).toBe('gói quà');
    expect(lineNote({ lineId: 'l1', sku: 'A' })).toBeUndefined();
  });
  it('đơn mất mạng: quà tay không vào PROMO_REF_MISSING, không tính vào quà chương trình', () => {
    expect(missingRefs({ lines: [GIFT] as OrderDraft['lines'], policyRefs: [] })).toBeNull();
    expect(promoOfDraft([GIFT] as OrderDraft['lines']).gifts.size).toBe(0);
  });
});

describe('NT-BH-087 C11 — trả hàng: quà tay trả kèm khi trả hết hàng mua của đơn', () => {
  const sold = (o: Partial<SoldLine>): SoldLine => ({ lineId: 'l1', sku: 'SUA500', name: 'Sữa', unitName: 'Hộp', unitRatio: 1, soldQty: 2, net: 833_333, tax: 66_667, taxRate: 8, taxCode: 'R08', itemId: null, isGift: false, ...o });
  const lines = () => returnableLines([sold({}), sold({ lineId: 'g1', sku: 'BINH', soldQty: 1, net: 0, tax: 0, isGift: true, manualGift: true })], new Map());
  it('trả 1 / 2 hộp → khách còn giữ hàng mua, không bắt trả quà tay', () => {
    expect([...requiredGiftReturns(lines(), new Map([['l1', 1]]), () => null)]).toEqual([]);
  });
  it('trả hết 2 hộp → phải trả kèm quà tay', () => {
    expect([...requiredGiftReturns(lines(), new Map([['l1', 2]]), () => null)]).toEqual([['g1', 1]]);
  });
  it('đã trả 1 hộp trước, nay trả nốt → phải trả kèm quà tay; dòng quà tay mang cờ manualGift', () => {
    const ls = returnableLines([sold({}), sold({ lineId: 'g1', sku: 'BINH', soldQty: 1, net: 0, tax: 0, isGift: true, manualGift: true })], new Map([['l1', { qty: 1, refund: 450_000, net: 416_667 }]]));
    expect(ls[1]).toMatchObject({ manualGift: true, returnableQty: 1 });
    expect([...requiredGiftReturns(ls, new Map([['l1', 1]]), () => null)]).toEqual([['g1', 1]]);
  });
  // [2026-12-04 01:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C11: dòng trả được mang giftKey cho máy bán (đóng góp)
  it('dòng trả được mang giftKey của dòng quà (máy bán nhận quà tay); dòng hàng không có', () => {
    const ls = returnableLines([sold({}), sold({ lineId: 'g1', sku: 'BINH', soldQty: 1, net: 0, tax: 0, isGift: true, manualGift: true, giftKey: 'tay:g1' })], new Map());
    expect(ls[1]).toMatchObject({ giftKey: 'tay:g1', manualGift: true });
    expect(ls[0]).not.toHaveProperty('giftKey');
  });
});

// [2026-12-04 01:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C7: quà tay gửi giá bảng giá chỉ để xem — không kiểm giá (đóng góp)
describe('NT-BH-087 C7 — giá của dòng quà tay không bị kiểm POS_PRICE_CHANGED', () => {
  it('quà tay giá bảng giá hay giá lệch đều không vào changed / noPrice', () => {
    const items = new Map([['BINH', { variant: 'normal', sendTax: true }]]);
    const prices = new Map([[priceKey('BINH', 'Cái'), { price: 150_000, ratio: 1 }]]);
    for (const clientUnitPrice of [150_000, 99_000]) expect(checkPrices([{ ...GIFT, clientUnitPrice }], items, prices)).toEqual({ manual: [], noPrice: [], changed: [] });
    expect(checkPrices([{ ...GIFT, sku: 'CHUAGIA' }], new Map([['CHUAGIA', { variant: 'normal', sendTax: true }]]), new Map())).toEqual({ manual: [], noPrice: [], changed: [] });
  });
});

describe('NT-BH-087 C1 / C2 — danh sách nhân viên', () => {
  it('người dùng máy bán: gộp nguồn, chỉ tài khoản người (user:…), tên mới nhất', () => {
    const c = mergeCandidates([
      { userId: 'user:2', name: 'Lan', at: '2026-12-01T08:00:00' },
      { userId: 'user:2', name: 'Chị Lan', at: '2026-12-03T08:00:00' },
      { userId: 'user:3', name: 'Minh', at: '2026-12-02T08:00:00' },
      { userId: 'apikey:1', name: 'Máy', at: null },
      { userId: 'test', name: 'x', at: null },
    ]);
    expect(c.map((x) => [x.userId, x.name, x.lastSeen, x.email])).toEqual([['user:2', 'Chị Lan', '2026-12-03T08:00:00', null], ['user:3', 'Minh', '2026-12-02T08:00:00', null]]);
  });
  it('lưu: bỏ trùng / khoảng trắng; mã lạ bị từ chối', () => {
    expect(normalizeUserIds([' user:3', 'user:2', 'user:3', ''])).toEqual(['user:2', 'user:3']);
    expect(unknownUserIds(['user:2', 'user:9'], new Set(['user:2']))).toEqual(['user:9']);
  });
});
