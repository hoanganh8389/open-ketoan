// [2026-12-12 Võ Hoàng] NGHIEM-THU — NT-BH-121: cột Mã Z trên dòng quà của form BH18 → params.zGifts; mở lại chương trình thì tích lại đúng dòng (đóng góp)
// [2026-12-15 01:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột Mã Z thống nhất thành ô Xuất VAT (bỏ tích = không hoá đơn) trên dòng quà và dòng mặt hàng →
// params.noVatGifts / noVatItems; chương trình cũ có zGifts mở ra thì quà đó bỏ tích Xuất VAT (đóng góp)
import { describe, expect, it } from 'vitest';
import { draftContentSchema } from '../api/domain/promo.js';
import { emptyOld, khongVatOf, oldFromParams, oldToParams, type OldForm, type QtyRow } from '../web/screens/khuyen-mai/old-types.js';

const D = '2026-12-12';
const U = { unitName: '', unitRatio: '' };
/** Dòng; `vat` false = bỏ tích Xuất VAT. */
const row = (sku: string, qty = '1', vat?: false): QtyRow => ({ sku, qty, ...U, ...(vat === false ? { xuatVat: false } : {}) });
const base = (t: OldForm['type'], p: Partial<OldForm> = {}): OldForm => ({ ...emptyOld(t, D), key: 'TGS_1212_01', name: 'Quà không hoá đơn', ...p });
const vatOf = (rows: QtyRow[]) => rows.filter((x) => x.sku).map((x) => [x.sku, x.xuatVat !== false]);

describe('NT-BH-124 — ô Xuất VAT trên dòng quà / mặt hàng BH18 (thay cột Mã Z NT-BH-121)', () => {
  it('Mua X tặng Y: quà bỏ tích → noVatGifts (mọi combo, bỏ trùng); hàng mua bỏ tích → noVatItems; không còn ghi zGifts', () => {
    const f = base('bxgy', {
      buyRows: [row('SUA01', '2', false)], giftRows: [row('BINH01', '1', false), row('MUONG01')],
      moreCombos: [{ buyRows: [row('SUA02', '3')], giftRows: [row('BINH01', '1', false), row('KHAN01', '1', false)] }],
    });
    const r = oldToParams(f);
    expect(r.problems).toEqual([]);
    expect(r.contract).toBe('sale.promo.buy_x_get_y@2');
    expect(r.params.noVatGifts).toEqual(['BINH01', 'KHAN01']);
    expect(r.params.noVatItems).toEqual(['SUA01']);
    expect('zGifts' in r.params).toBe(false);
    // Mở lại: đúng dòng bỏ tích.
    const back = oldFromParams(r.contract, r.params, { key: 'TGS_1212_01', reason: 'Quà', today: D })!;
    expect(vatOf(back.giftRows)).toEqual([['BINH01', false], ['MUONG01', true]]);
    expect(vatOf(back.moreCombos[0]!.giftRows)).toEqual([['BINH01', false], ['KHAN01', false]]);
    expect(vatOf(back.buyRows)).toEqual([['SUA01', false]]);
    expect(vatOf(back.moreCombos[0]!.buyRows)).toEqual([['SUA02', true]]);
    expect(khongVatOf(back)).toEqual({ gifts: ['BINH01', 'KHAN01'], items: ['SUA01'] });
  });

  it('Chương trình cũ có zGifts (NT-BH-121): mở ra quà đó bỏ tích Xuất VAT; lưu lại thành noVatGifts', () => {
    const old = oldToParams(base('order_gift', { minOrderTotal: '500000', giftRows: [row('BINH01'), row('MUONG01')] }));
    const back = oldFromParams(old.contract, { ...old.params, zGifts: ['BINH01'] }, { key: 'TGS_1212_01', reason: 'Quà', today: D })!;
    expect(vatOf(back.giftRows)).toEqual([['BINH01', false], ['MUONG01', true]]);
    expect(oldToParams(back).params.noVatGifts).toEqual(['BINH01']);
  });

  it('Quà theo giá trị đơn: mặc định mọi dòng có tích → không có trường noVat (chương trình cũ giữ nguyên nội dung)', () => {
    const khong = oldToParams(base('order_gift', { minOrderTotal: '500000', giftRows: [row('BINH01'), row('MUONG01')] }));
    expect('noVatGifts' in khong.params).toBe(false);
    expect('noVatItems' in khong.params).toBe(false);
  });

  it('Chiết khấu %: dòng mặt hàng bỏ tích → noVatItems; dòng quà còn sót của loại khác không vào', () => {
    const f = base('ck', { giftRows: [row('BINH01', '1', false)] });
    f.ckRows = [{ ...f.ckRows[0]!, sku: 'SUA01', fromQty: '1', pct: '10', xuatVat: false }];
    expect(khongVatOf(f)).toEqual({ gifts: [], items: ['SUA01'] });
    const r = oldToParams(f);
    expect(r.params.noVatItems).toEqual(['SUA01']);
    const back = oldFromParams(r.contract, r.params, { key: 'TGS_1212_01', reason: 'CK', today: D })!;
    expect(back.ckRows.filter((x) => x.sku).map((x) => [x.sku, x.xuatVat !== false])).toEqual([['SUA01', false]]);
  });

  it('Bản nháp BH18 nhận params có noVatGifts / noVatItems', () => {
    const r = oldToParams(base('bxgy', { buyRows: [row('SUA01', '2', false)], giftRows: [row('BINH01', '1', false)] }));
    const parsed = draftContentSchema.safeParse({ key: 'TGS_1212_01', ruleContract: r.contract, params: r.params, effectiveFrom: D });
    expect(parsed.success).toBe(true);
  });
});
