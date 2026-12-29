// [2026-12-25 08:26 AM Võ Hoàng] NGHIEM-THU — BH18 mở lại chương trình — số lẻ 0,5 / 1,5 / 12,5 % và 1.000.000 đ không đổi ở mọi loại (trước đây "0.5" mở lại thành 5)
import { describe, expect, it } from 'vitest';
import { emptyOld, oldFromParams, oldToParams, so, type OldForm, type OldType } from '../web/screens/khuyen-mai/old-types.js';
import { phamViHang } from '../web/screens/khuyen-mai/chi-tiet.js';
import { num } from '../web/screens/khuyen-mai/model.js';

const D0 = '2026-12-25';
const U = { unitName: '', unitRatio: '' };
const form = (type: OldType, p: Partial<OldForm>): OldForm => ({ ...emptyOld(type, D0), key: 'TGS_1225_01', name: 'Thử số lẻ', ...p });

/** Lưu (form → params) → mở lại (params → form) → lưu lần nữa: params phải y hệt lần đầu. */
function vongLai(f: OldForm) {
  const r1 = oldToParams(f);
  expect(r1.problems).toEqual([]);
  const back = oldFromParams(r1.contract, r1.params, { key: f.key, today: D0, quota: r1.quota, reason: f.name })!;
  expect(back).not.toBeNull();
  expect(back.type).toBe(f.type);
  const r2 = oldToParams(back);
  expect(r2.problems).toEqual([]);
  expect(r2.params).toEqual(r1.params);
  expect(r2.quota).toEqual(r1.quota);
  return { p: r1.params, back };
}

describe('num — số gõ kiểu Việt, không nhầm dấu chấm thập phân thành phân cách nghìn', () => {
  it.each([
    ['0,5', 0.5], ['1,5', 1.5], ['12,5', 12.5], ['1.000.000', 1_000_000], ['1.000', 1000], ['12.500,5', 12500.5], ['1000000', 1_000_000],
    ['0.5', 0.5], ['1.5', 1.5], ['12.5', 12.5], ['0.500', 0.5], [' 1 000 000 ', 1_000_000],
  ])('%s → %d', (s, n) => expect(num(s)).toBe(n));
  it('so: số → chuỗi theo cách gõ của form, num đọc lại đúng số', () => {
    for (const n of [0.5, 1.5, 12.5, 1_000_000, 2, 1234.25]) expect(num(so(n))).toBe(n);
    expect(so(0.5)).toBe('0,5');
    expect(so('2026-12-25')).toBe('2026-12-25');
    expect(so(undefined)).toBe('');
  });
});

describe('BH18 mở lại chương trình — số lẻ giữ nguyên ở mọi loại', () => {
  it('Chiết khấu: từ SL 1,5 / 0,5; 12,5 %; giảm 1.000.000 đ; tối đa; ĐVT tỉ lệ lẻ; trần KM 12,5 %; đơn tối thiểu 1.000.000', () => {
    const { p, back } = vongLai(form('ck', {
      legalCapPct: '12,5', minOrderTotal: '1.000.000',
      ckRows: [
        { sku: 'A', ...U, fromQty: '0,5', pct: '12,5', amount: '', maxDiscount: '1.000.000' },
        { sku: 'A', ...U, fromQty: '1,5', pct: '', amount: '1.000.000', maxDiscount: '' },
        { sku: 'B', unitName: 'Lốc', unitRatio: '2,5', fromQty: '1', pct: '0,5', amount: '', maxDiscount: '' },
      ] as OldForm['ckRows'],
    }));
    expect(p).toMatchObject({
      legalCapPct: 12.5, conditions: { minOrderAmount: 1_000_000 },
      lines: [{ sku: 'A', tiers: [{ min: 0.5, pct: 12.5, maxDiscount: 1_000_000 }, { min: 1.5, amountPerUnit: 1_000_000 }] }, { sku: 'B', pct: 0.5, unit: { name: 'Lốc', ratio: 2.5 } }],
    });
    expect(back.legalCapPct).toBe('12,5');
    expect(back.ckRows.map((r) => [r.fromQty, r.pct, r.amount, r.maxDiscount, r.unitRatio])).toEqual([
      ['0,5', '12,5', '', '1000000', ''], ['1,5', '', '1000000', '', ''], ['1', '0,5', '', '', '2,5'],
    ]);
  });
  it('Giá cố định: từ SL 0,5 / 1,5; giá mới 12,5 đ và 1.000.000 đ', () => {
    const { p, back } = vongLai(form('fixed', {
      fixedRows: [{ sku: 'A', ...U, fromQty: '0,5', price: '12,5' }, { sku: 'A', ...U, fromQty: '1,5', price: '1.000.000' }] as OldForm['fixedRows'],
    }));
    expect(p).toMatchObject({ lines: [{ sku: 'A', tiers: [{ min: 0.5, unitPrice: 12.5 }, { min: 1.5, unitPrice: 1_000_000 }] }] });
    expect(back.fixedRows.map((r) => [r.fromQty, r.price])).toEqual([['0,5', '12,5'], ['1,5', '1000000']]);
  });
  it('Theo lô hàng: từ SL 1,5, giá 1.000.000', () => {
    const { back } = vongLai(form('batch', {
      fixedRows: [{ sku: 'A', ...U, fromQty: '1,5', price: '1.000.000', hsdMode: 'lot', hsdValue: 'L1' }] as OldForm['fixedRows'],
    }));
    expect(back.fixedRows.map((r) => [r.fromQty, r.price, r.hsdValue])).toEqual([['1,5', '1000000', 'L1']]);
  });
  it('Mua X tặng Y: hàng cân 0,5 / 1,5 kg, quà 0,5; combo 2 cũng giữ số lẻ', () => {
    const { p, back } = vongLai(form('bxgy', {
      buyRows: [{ sku: 'CAN', ...U, qty: '1,5' }, { sku: 'B', ...U, qty: '0,5' }],
      giftRows: [{ sku: 'Q', ...U, qty: '0,5' }],
      moreCombos: [{ buyRows: [{ sku: 'C', ...U, qty: '12,5' }], giftRows: [{ sku: 'Q2', ...U, qty: '1,5' }] }],
    }));
    expect(p).toMatchObject({ buy: { items: [{ sku: 'CAN', qty: 1.5 }, { sku: 'B', qty: 0.5 }] }, get: { options: [{ sku: 'Q', qty: 0.5 }] } });
    expect(back.buyRows.map((r) => r.qty)).toEqual(['1,5', '0,5']);
    expect(back.giftRows.map((r) => r.qty)).toEqual(['0,5']);
    expect(back.moreCombos.map((c) => [c.buyRows[0]!.qty, c.giftRows[0]!.qty])).toEqual([['12,5', '1,5']]);
  });
  it('Voucher %: 12,5 %, tối đa 1.000.000, đơn tối thiểu 1.000.000', () => {
    const { p, back } = vongLai(form('voucher', { vcCodes: 'GIAM', vcType: 'percent', vcValue: '12,5', vcMax: '1.000.000', vcMinOrder: '1.000.000', vcPerCustomer: '1' }));
    expect(p).toMatchObject({ tiers: [{ minOrder: 1_000_000, pct: 12.5, maxDiscount: 1_000_000 }] });
    expect([back.vcValue, back.vcMax, back.vcMinOrder]).toEqual(['12,5', '1000000', '1000000']);
  });
  it('Voucher tiền: 1.000.000 đ; % lẻ 0,5', () => {
    expect(vongLai(form('voucher', { vcCodes: 'G1', vcType: 'fixed', vcValue: '1.000.000' })).back.vcValue).toBe('1000000');
    expect(vongLai(form('voucher', { vcCodes: 'G2', vcType: 'percent', vcValue: '0,5' })).back.vcValue).toBe('0,5');
  });
  it('Combo bộ sản phẩm: từ SL 0,5 / 1,5; 12,5 %; giảm 1.000.000 đ mỗi SP', () => {
    const { p, back } = vongLai(form('pool', {
      poolRows: [{ sku: 'A', ...U }, { sku: 'B', ...U }],
      poolTiers: [{ minQty: '0,5', pct: '12,5', amount: '' }, { minQty: '1,5', pct: '', amount: '1.000.000' }],
      poolComboTiers: [{ minDistinct: '2', pct: '0,5', amount: '' }],
    }));
    expect(p).toMatchObject({ qtyTiers: [{ min: 0.5, pct: 12.5 }, { min: 1.5, amountPerUnit: 1_000_000 }], comboTiers: [{ minDistinct: 2, pct: 0.5 }] });
    expect(back.poolTiers).toEqual([{ minQty: '0,5', pct: '12,5', amount: '' }, { minQty: '1,5', pct: '', amount: '1000000' }]);
    expect(back.poolComboTiers).toEqual([{ minDistinct: '2', pct: '0,5', amount: '' }]);
  });
  it('Combo giá cố định: SL 0,5 / 1,5, ĐVT tỉ lệ 2,5, giá bộ 1.000.000', () => {
    const { p, back } = vongLai(form('combo_fixed', {
      bundles: [{ code: 'BO1', name: 'Bộ 1', price: '1.000.000', maxTimes: '', rows: [{ sku: 'A', ...U, qty: '0,5' }, { sku: 'B', unitName: 'Lốc', unitRatio: '2,5', qty: '1,5' }] }],
    }));
    expect(p).toMatchObject({ bundles: [{ price: 1_000_000, items: [{ sku: 'A', qty: 0.5 }, { sku: 'B', qty: 1.5, unit: { name: 'Lốc', ratio: 2.5 } }] }] });
    expect(back.bundles[0]!.price).toBe('1000000');
    expect(back.bundles[0]!.rows.map((r) => [r.qty, r.unitRatio])).toEqual([['0,5', ''], ['1,5', '2,5']]);
  });
  it('Quà theo giá trị đơn: đơn ≥ 1.000.000, quà 0,5 / 1,5', () => {
    const { p, back } = vongLai(form('order_gift', { minOrderTotal: '1.000.000', giftRows: [{ sku: 'Q', ...U, qty: '0,5' }, { sku: 'R', ...U, qty: '1,5' }] }));
    expect(p).toMatchObject({ tiers: [{ minOrder: 1_000_000, gifts: [{ sku: 'Q', qty: 0.5 }, { sku: 'R', qty: 1.5 }] }] });
    expect(back.minOrderTotal).toBe('1000000');
    expect(back.giftRows.map((r) => r.qty)).toEqual(['0,5', '1,5']);
  });
  it('Tặng SP giá thấp nhất: số nguyên giữ nguyên; trần KM 0,5 %', () => {
    const { back } = vongLai(form('lowest', { lowRows: [{ sku: 'A', ...U }], lowRequired: '4', lowGift: '1', legalCapPct: '0,5' }));
    expect([back.lowRequired, back.lowGift, back.legalCapPct]).toEqual(['4', '1', '0,5']);
  });
  it('chương trình lưu bằng số máy (0.5 / 12.5) mở lại không thành 5 / 125', () => {
    const f = oldFromParams('sale.promo.price_lines@2', { basis: 'qty', lines: [{ sku: 'A', pct: 12.5 }, { sku: 'B', tiers: [{ min: 0.5, amountPerUnit: 1_000_000 }] }] }, { key: 'K', today: D0 })!;
    expect(f.ckRows.map((r) => [r.fromQty, r.pct, r.amount])).toEqual([['1', '12,5', ''], ['0,5', '', '1000000']]);
    const r = oldToParams({ ...f, name: 'x' });
    expect(r.params.lines).toEqual([{ sku: 'A', pct: 12.5 }, { sku: 'B', tiers: [{ min: 0.5, amountPerUnit: 1_000_000 }] }]);
  });
  it('xem chi tiết: tiền lẻ và 1.000.000 hiện đúng', () => {
    const d = phamViHang(form('fixed', { fixedRows: [{ sku: 'A', ...U, fromQty: '1', price: '1250,5' }, { sku: 'B', ...U, fromQty: '1', price: '1.000.000' }] as OldForm['fixedRows'] }))
      .map((x) => x.giaTri).join(' | ');
    expect(d).toContain('giá mới 1.250,5đ');
    expect(d).toContain('giá mới 1.000.000đ');
  });
});
