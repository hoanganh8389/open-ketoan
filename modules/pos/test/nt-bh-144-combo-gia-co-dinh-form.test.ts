// [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-144: form BH18 loại "Combo giá cố định" — nhiều bộ, Import Excel, lưu combo@2 (đóng góp)
import { describe, expect, it } from 'vitest';
import { OLD_TYPE, bundleRowsFromPaste, bundlesFromPaste, emptyOld, hienTrenBh18, khongVatOf, oldFromParams, oldToParams, type ComboBundle, type OldForm } from '../web/screens/khuyen-mai/old-types.js';
import { phamViHang } from '../web/screens/khuyen-mai/chi-tiet.js';
import { KIND_BY_CONTRACT } from '../web/screens/khuyen-mai/model.js';
import { skusOf } from '../api/domain/promo.js';

const D0 = '2026-12-24';
const row = (sku: string, qty: string, unitName = '', unitRatio = '') => ({ sku, qty, unitName, unitRatio });
const BO1: ComboBundle = { code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', price: '200.000', maxTimes: '', rows: [row('BI-DO', '1'), row('THIT', '0,5', 'Kg', '1000')] };
const form = (bundles: ComboBundle[], p: Partial<OldForm> = {}): OldForm => ({ ...emptyOld('combo_fixed', D0), key: 'TGS_1226_02', name: 'Combo', bundles, ...p });

describe('NT-BH-144 — form → combo@2', () => {
  it('loại mới "Combo giá cố định", khuôn combo@2', () => {
    expect(OLD_TYPE.combo_fixed).toMatchObject({ label: 'Combo giá cố định', contract: 'sale.promo.combo@2' });
    expect(KIND_BY_CONTRACT['sale.promo.combo@2']).toBe('combo2');
  });
  it('một bộ: SL theo ĐVT (0,5 Kg tỉ lệ 1000), giá trọn bộ, tối đa bộ / đơn', () => {
    const r = oldToParams(form([{ ...BO1, maxTimes: '2' }]));
    expect(r.problems).toEqual([]);
    expect(r.contract).toBe('sale.promo.combo@2');
    expect(r.params.bundles).toEqual([{ code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', price: 200_000, maxTimes: 2,
      items: [{ sku: 'BI-DO', qty: 1 }, { sku: 'THIT', qty: 0.5, unit: { name: 'Kg', ratio: 1000 } }] }]);
  });
  it('lỗi theo bộ: thiếu mã / tên / giá, trùng mã bộ, trùng mã trong bộ, ĐVT chưa tra được tỉ lệ', () => {
    const msg = (bs: ComboBundle[]) => oldToParams(form(bs)).problems.join(' | ');
    expect(msg([{ ...BO1, code: '' }])).toContain('Bộ 1: chưa nhập mã bộ');
    expect(msg([{ ...BO1, name: '' }])).toContain('chưa nhập tên bộ');
    expect(msg([{ ...BO1, price: '' }])).toContain('giá bộ');
    expect(msg([BO1, { ...BO1, code: 'bo-bi-thit' }])).toContain('Mã bộ BO-BI-THIT khai trùng');
    expect(msg([{ ...BO1, rows: [row('A', '1'), row('A', '2')] }])).toContain('mã A khai trùng');
    expect(msg([{ ...BO1, rows: [row('THIT', '0,5', 'Kg', '')] }])).toContain('chưa tra được ĐVT "Kg"');
  });
  it('T3: Import Excel 6 dòng (2 bộ × 3 mã, có tiêu đề) → 2 bộ đúng thành phần, giữ thứ tự', () => {
    const text = ['Mã bộ\tTên bộ\tGiá bộ\tMã SKU\tĐVT\tSố lượng',
      'BO1\tBộ một\t150000\tA\t\t1', 'BO1\t\t\tB\tHộp\t2', 'BO1\t\t\tC\t\t1',
      'BO2\tBộ hai\t90000\tA\t\t1', 'BO2\t\t\tD\tKg\t0,5', 'BO2\t\t\tE\t\t3'].join('\n');
    const bs = bundlesFromPaste(text);
    expect(bs.map((b) => [b.code, b.name, b.price, b.rows.map((r) => `${r.sku}:${r.qty}:${r.unitName}`)])).toEqual([
      ['BO1', 'Bộ một', '150000', ['A:1:', 'B:2:Hộp', 'C:1:']],
      ['BO2', 'Bộ hai', '90000', ['A:1:', 'D:0,5:Kg', 'E:3:']],
    ]);
    // Bộ có mã bắt đầu bằng "Ma…" không bị coi là dòng tiêu đề.
    expect(bundlesFromPaste('MA1\tBộ\t1000\tA\t\t1').map((b) => b.code)).toEqual(['MA1']);
    // ĐVT dán chỉ có tên — form tra tỉ lệ; tỉ lệ có rồi thì lưu được.
    const fixed = bs.map((b) => ({ ...b, rows: b.rows.map((r) => (r.unitName ? { ...r, unitRatio: r.unitName === 'Hộp' ? '1' : '1000' } : r)) }));
    const r = oldToParams(form(fixed));
    expect(r.problems).toEqual([]);
    expect((r.params.bundles as unknown[]).length).toBe(2);
    expect(bundleRowsFromPaste('Mã SKU\tĐVT\tSố lượng\nX\tGói\t2')).toEqual([{ sku: 'X', unitName: 'Gói', unitRatio: '', qty: '2' }]);
  });
  it('mở lại combo@2 → đúng các bộ; hiện ở BH18; bỏ tích Xuất VAT dòng bộ → noVatItems', () => {
    const r = oldToParams(form([BO1, { code: 'BO2', name: 'Bộ hai', price: '65000', maxTimes: '1', rows: [{ ...row('BI-DO', '1'), xuatVat: false }, row('HANH', '0,2', 'Kg', '1000')] }]));
    expect(r.problems).toEqual([]);
    expect(r.params.noVatItems).toEqual(['BI-DO']);
    expect(hienTrenBh18(r.contract, r.params, D0)).toBe(true);
    const f = oldFromParams(r.contract, r.params, { key: 'K', today: D0 })!;
    expect(f.type).toBe('combo_fixed');
    expect(f.bundles.map((b) => [b.code, b.price, b.maxTimes, b.rows.length])).toEqual([['BO-BI-THIT', '200000', '', 2], ['BO2', '65000', '1', 2]]);
    expect(f.bundles[0]!.rows[1]).toMatchObject({ sku: 'THIT', qty: '0,5', unitName: 'Kg', unitRatio: '1000' });
    expect(oldToParams(f).params.bundles).toEqual(r.params.bundles);
    expect(khongVatOf(f).items).toEqual(['BI-DO']);
    expect(phamViHang(f)[0]).toEqual({ muc: 'BO-BI-THIT — Bí đỏ + thịt 500 g', giaTri: '1 BI-DO + 0,5 THIT (Kg × 1000) = 200.000đ' });
  });
  it('T8: kiểm trùng giữa chương trình — skusOf đọc mã của mọi bộ', () => {
    expect(skusOf('sale.promo.combo@2', { bundles: [{ items: [{ sku: 'BI-DO' }, { sku: 'THIT' }] }, { items: [{ sku: 'BI-DO' }, { sku: 'HANH' }] }] })?.sort()).toEqual(['BI-DO', 'HANH', 'THIT']);
  });
});
