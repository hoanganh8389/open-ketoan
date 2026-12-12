// [2026-12-12 Võ Hoàng] NGHIEM-THU — NT-BH-121: cột Mã Z trên dòng quà của form BH18 → params.zGifts; mở lại chương trình thì tích lại đúng dòng (đóng góp)
import { describe, expect, it } from 'vitest';
import { draftContentSchema } from '../api/domain/promo.js';
import { emptyOld, oldFromParams, oldToParams, zGiftsOf, type OldForm, type QtyRow } from '../web/screens/khuyen-mai/old-types.js';

const D = '2026-12-12';
const U = { unitName: '', unitRatio: '' };
const row = (sku: string, qty = '1', z?: boolean): QtyRow => ({ sku, qty, ...U, ...(z ? { z } : {}) });
const base = (t: OldForm['type'], p: Partial<OldForm> = {}): OldForm => ({ ...emptyOld(t, D), key: 'TGS_1212_01', name: 'Quà Z', ...p });

describe('NT-BH-121 — cột Mã Z trên dòng quà BH18', () => {
  it('Mua X tặng Y: chỉ quà tích Z vào zGifts (mọi combo, bỏ trùng); hàng mua không bao giờ vào', () => {
    const f = base('bxgy', {
      buyRows: [row('SUA01', '2')], giftRows: [row('BINH01', '1', true), row('MUONG01')],
      moreCombos: [{ buyRows: [row('SUA02', '3')], giftRows: [row('BINH01', '1', true), row('KHAN01', '1', true)] }],
    });
    const r = oldToParams(f);
    expect(r.problems).toEqual([]);
    expect(r.contract).toBe('sale.promo.buy_x_get_y@2');
    expect(r.params.zGifts).toEqual(['BINH01', 'KHAN01']);
    // Mở lại: dòng quà mang z đúng mã; hàng mua không có z.
    const back = oldFromParams(r.contract, r.params, { key: 'TGS_1212_01', reason: 'Quà Z', today: D })!;
    expect(back.giftRows.filter((x) => x.sku).map((x) => [x.sku, !!x.z])).toEqual([['BINH01', true], ['MUONG01', false]]);
    expect(back.moreCombos[0]!.giftRows.filter((x) => x.sku).map((x) => [x.sku, !!x.z])).toEqual([['BINH01', true], ['KHAN01', true]]);
    expect(back.buyRows.some((x) => x.z)).toBe(false);
    expect(zGiftsOf(back)).toEqual(['BINH01', 'KHAN01']);
  });

  it('Quà theo giá trị đơn: quà tích Z → zGifts; không tích gì → không có trường zGifts (chương trình cũ giữ nguyên nội dung)', () => {
    const tich = oldToParams(base('order_gift', { minOrderTotal: '500000', giftRows: [row('BINH01', '1', true), row('MUONG01')] }));
    expect(tich.problems).toEqual([]);
    expect(tich.params.zGifts).toEqual(['BINH01']);
    const khong = oldToParams(base('order_gift', { minOrderTotal: '500000', giftRows: [row('BINH01'), row('MUONG01')] }));
    expect('zGifts' in khong.params).toBe(false);
  });

  it('Loại không có quà (chiết khấu %) không sinh zGifts dù dòng quà cũ còn dấu z', () => {
    expect(zGiftsOf(base('ck', { giftRows: [row('BINH01', '1', true)] }))).toEqual([]);
  });

  it('Bản nháp BH18 nhận params có zGifts', () => {
    const r = oldToParams(base('bxgy', { buyRows: [row('SUA01', '2')], giftRows: [row('BINH01', '1', true)] }));
    const parsed = draftContentSchema.safeParse({ key: 'TGS_1212_01', ruleContract: r.contract, params: r.params, effectiveFrom: D });
    expect(parsed.success).toBe(true);
  });
});
