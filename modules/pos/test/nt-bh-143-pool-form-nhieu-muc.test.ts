// [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-143: form BH18 Combo bộ sản phẩm — bảng mức % hoặc tiền, lưu khuôn @3, mở chương trình @2 (đóng góp)
import { describe, expect, it } from 'vitest';
import { emptyOld, oldFromParams, oldToParams, tiersFromPaste, type OldForm } from '../web/screens/khuyen-mai/old-types.js';
import { phamViHang } from '../web/screens/khuyen-mai/chi-tiet.js';
import { KIND_BY_CONTRACT } from '../web/screens/khuyen-mai/model.js';

const D0 = '2026-12-24';
const U = { unitName: '', unitRatio: '' };
const pool = (p: Partial<OldForm> = {}): OldForm => ({ ...emptyOld('pool', D0), key: 'TGS_1226_01', name: 'Thử pool', poolRows: [{ sku: 'A', ...U }, { sku: 'B', ...U }, { sku: 'C', ...U }], ...p });

describe('NT-BH-143 — form → pool_combo@3', () => {
  it('hai bảng nhiều mức, mỗi mức % hoặc đ mỗi SP; mức sắp tăng dần', () => {
    const r = oldToParams(pool({
      poolTiers: [{ minQty: '5', pct: '', amount: '8.000' }, { minQty: '2', pct: '10', amount: '' }],
      poolComboTiers: [{ minDistinct: '3', pct: '', amount: '6.000' }, { minDistinct: '2', pct: '5', amount: '' }],
    }));
    expect(r.problems).toEqual([]);
    expect(r.contract).toBe('sale.promo.pool_combo@3');
    expect(r.params).toMatchObject({ skus: ['A', 'B', 'C'], qtyTiers: [{ min: 2, pct: 10 }, { min: 5, amountPerUnit: 8_000 }], comboTiers: [{ minDistinct: 2, pct: 5 }, { minDistinct: 3, amountPerUnit: 6_000 }] });
  });
  it('lỗi theo ô: vừa % vừa đ, trùng mức, % > 100, mức combo nhiều hơn số mã, số lẻ bằng dấu phẩy', () => {
    const msg = (p: Partial<OldForm>) => oldToParams(pool(p)).problems.join(' | ');
    expect(msg({ poolTiers: [{ minQty: '2', pct: '10', amount: '5000' }] })).toContain('Mức SL 1: nhập % giảm HOẶC giảm đ mỗi SP');
    expect(msg({ poolTiers: [{ minQty: '2', pct: '10' }, { minQty: '2', pct: '20' }] })).toContain('hai mức trùng');
    expect(msg({ poolComboTiers: [{ minDistinct: '2', pct: '120' }] })).toContain('tối đa 100');
    expect(msg({ poolComboTiers: [{ minDistinct: '4', pct: '10' }] })).toContain('pool chỉ có 3 mã');
    expect(oldToParams(pool({ poolTiers: [{ minQty: '1,5', pct: '10' }], poolComboTiers: [] })).params.qtyTiers).toEqual([{ min: 1.5, pct: 10 }]);
  });
  it('T4: mở chương trình @2 (combo một mức) trên form → lưu lại thành @3, nội dung tương đương', () => {
    const p2 = { skus: ['A', 'B', 'C'], qtyTiers: [{ min: 2, pct: 10 }], combo: { minDistinct: 2, pct: 20 }, only: 'combo' };
    const f = oldFromParams('sale.promo.pool_combo@2', p2, { key: 'POOL', today: D0 })!;
    expect(f.type).toBe('pool');
    expect(f.poolComboTiers).toEqual([{ minDistinct: '2', pct: '20', amount: '' }]);
    const r = oldToParams({ ...f, name: 'Pool cũ', validTo: '2026-12-31', dateOn: true });
    expect(r.problems).toEqual([]);
    expect(r.contract).toBe('sale.promo.pool_combo@3');
    expect(r.params).toMatchObject({ skus: ['A', 'B', 'C'], qtyTiers: [], comboTiers: [{ minDistinct: 2, pct: 20 }], only: 'combo', validTo: '2026-12-31' });
    // @3 mở lại đủ mức + cách giảm.
    const back = oldFromParams(r.contract, { ...r.params, qtyTiers: [{ min: 5, amountPerUnit: 8000 }] }, { key: 'POOL', today: D0 })!;
    expect(back.poolTiers).toEqual([{ minQty: '5', pct: '', amount: '8000' }]);
    // Số lẻ mở lại theo dấu phẩy, lưu lại không đổi (1,5 kg; 2,5 %).
    const le = oldFromParams(r.contract, { ...r.params, only: undefined, qtyTiers: [{ min: 1.5, pct: 2.5 }] }, { key: 'POOL', today: D0 })!;
    expect(le.poolTiers).toEqual([{ minQty: '1,5', pct: '2,5', amount: '' }]);
    expect(oldToParams({ ...le, name: 'x' }).params.qtyTiers).toEqual([{ min: 1.5, pct: 2.5 }]);
  });
  it('T5: Import Excel bảng mức — 3 dòng có tiêu đề → 3 mức, bỏ tiêu đề', () => {
    const t = tiersFromPaste('Từ SL\t% giảm\tGiảm đ mỗi SP\n2\t10\t\n5\t\t8000\n10\t20\t');
    expect(t).toEqual([{ min: '2', pct: '10', amount: '' }, { min: '5', pct: '', amount: '8000' }, { min: '10', pct: '20', amount: '' }]);
  });
  it('xem chi tiết + danh sách nhận khuôn @3', () => {
    const f = pool({ poolTiers: [{ minQty: '5', pct: '', amount: '8000' }], poolComboTiers: [{ minDistinct: '3', pct: '6', amount: '' }] });
    const d = phamViHang(f).map((x) => `${x.muc}: ${x.giaTri}`);
    expect(d).toContain('Đủ 3 mã khác nhau: giảm 6 %');
    expect(d).toContain('Từ 5 sản phẩm: giảm 8.000đ mỗi sản phẩm');
    expect(KIND_BY_CONTRACT['sale.promo.pool_combo@3']).toBe('pool_combo3');
  });
});
