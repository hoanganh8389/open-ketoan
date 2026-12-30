// [2026-12-18 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-133: combo bộ sản phẩm chỉ áp một cách tính; thông tin khách bắt buộc của chương trình (đóng góp)
import { describe, expect, it } from 'vitest';
import { khachBatBuocCua, khachThieu, khachThieuMessage } from '../api/domain/khach-bat-buoc.js';
import { emptyOld, oldFromParams, oldToParams, type OldForm } from '../web/screens/khuyen-mai/old-types.js';
import { lineAccountOf, taiKhoanCuaChinhSach } from '../api/domain/order.js';

const D0 = '2026-12-18';
const U = { unitName: '', unitRatio: '' };
const base = (t: OldForm['type'], p: Partial<OldForm> = {}): OldForm => ({ ...emptyOld(t, D0), key: 'TGS_1218_01', name: 'Thử', ...p });
const pool = (p: Partial<OldForm> = {}) => base('pool', { poolRows: [{ sku: 'A', ...U }, { sku: 'B', ...U }, { sku: 'C', ...U }], poolTiers: [{ minQty: '2', pct: '10' }], poolComboTiers: [{ minDistinct: '2', pct: '20' }], ...p });
// [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-143: pool lưu khuôn @3 (comboTiers thay combo) — ca NT-BH-133 giữ nguyên ý (đóng góp)

describe('NT-BH-133 — Combo bộ sản phẩm: ô "Chỉ áp một cách tính"', () => {
  it('không tích: như cũ — gửi cả bậc và combo, không có `only`', () => {
    const r = oldToParams(pool());
    expect(r.problems).toEqual([]);
    expect(r.params).toMatchObject({ qtyTiers: [{ min: 2, pct: 10 }], comboTiers: [{ minDistinct: 2, pct: 20 }] });
    expect(r.params.only).toBeUndefined();
  });
  it('chỉ theo số lượng: gửi `only: qty`, bỏ combo; mở lại giữ lựa chọn', () => {
    const r = oldToParams(pool({ poolOnly: 'qty' }));
    expect(r.problems).toEqual([]);
    expect(r.params.only).toBe('qty');
    expect(r.params.comboTiers).toEqual([]);
    expect(oldFromParams(r.contract, r.params, { key: 'K', today: D0 })!.poolOnly).toBe('qty');
  });
  it('chỉ theo combo: gửi `only: combo`, bậc rỗng; thiếu % combo → báo lỗi', () => {
    const r = oldToParams(pool({ poolOnly: 'combo' }));
    expect(r.params).toMatchObject({ only: 'combo', qtyTiers: [], comboTiers: [{ minDistinct: 2, pct: 20 }] });
    expect(oldToParams(pool({ poolOnly: 'combo', poolComboTiers: [{ minDistinct: '', pct: '' }] })).problems.join(' ')).toContain('Chỉ theo combo');
    expect(oldToParams(pool({ poolOnly: 'qty', poolTiers: [{ minQty: '', pct: '' }] })).problems.join(' ')).toContain('Chỉ theo số lượng');
  });
});

describe('NT-BH-133 — thông tin khách bắt buộc', () => {
  it('form → requireCustomer theo thứ tự chuẩn; tích mà không chọn trường → báo lỗi; mở lại giữ', () => {
    const r = oldToParams(base('ck', { ckRows: [{ sku: 'A', ...U, hsdMode: '', hsdValue: '', fromQty: '1', pct: '10', amount: '', maxDiscount: '' }], khachOn: true, khachFields: ['taxCode', 'phone'] }));
    expect(r.problems).toEqual([]);
    expect(r.params.requireCustomer).toEqual(['phone', 'taxCode']);
    const back = oldFromParams(r.contract, r.params, { key: 'K', today: D0 })!;
    expect([back.khachOn, back.khachFields]).toEqual([true, ['phone', 'taxCode']]);
    expect(oldToParams(base('ck', { khachOn: true, khachFields: [] })).problems.join(' ')).toContain('chưa chọn trường nào');
    expect(oldToParams(base('ck', { khachOn: false, khachFields: ['phone'] })).params.requireCustomer).toBeUndefined();
  });
  it('máy chủ: Khách lẻ thiếu mọi trường; khách thiếu MST; ngày sinh không kiểm ở máy chủ', () => {
    const map = new Map([['KM1', khachBatBuocCua({ requireCustomer: ['phone', 'taxCode', 'birthday', 'lạ'] })], ['KM2', khachBatBuocCua({})]]);
    expect(map.get('KM1')).toEqual(['phone', 'taxCode', 'birthday']);
    expect(khachThieu(map, ['KM1', 'KM2'], null, true)).toEqual([{ key: 'KM1', missing: ['phone', 'taxCode'] }]);
    expect(khachThieu(map, ['KM1'], { phone: '0901234567', taxCode: ' ' }, true)).toEqual([{ key: 'KM1', missing: ['taxCode'] }]);
    expect(khachThieu(map, ['KM1'], { phone: '0901234567', taxCode: '0101234567' }, true)).toEqual([]);
    expect(khachThieu(map, ['KM1'], { phone: '0901234567', taxCode: '0101234567' })).toEqual([{ key: 'KM1', missing: ['birthday'] }]);
    expect(khachThieuMessage([{ key: 'KM1', missing: ['phone', 'taxCode'] }])).toContain('KM1 cần SĐT, MST');
  });
});

describe('NT-BH-133 — hạch toán thủ công', () => {
  const ck = (p: Partial<OldForm>) => base('ck', { ckRows: [{ sku: 'A', ...U, hsdMode: '', hsdValue: '', fromQty: '1', pct: '10', amount: '', maxDiscount: '' }], ...p });
  it('form → accounts; tích mà không chọn TK → lỗi; bỏ tích không gửi; mở lại giữ', () => {
    const r = oldToParams(ck({ tkOn: true, tkDiscount: ' 52111 ', tkGiftCogs: '' }));
    expect(r.problems).toEqual([]);
    expect(r.params.accounts).toEqual({ discount: '52111' });
    expect([oldFromParams(r.contract, r.params, { key: 'K', today: D0 })!.tkOn, oldFromParams(r.contract, r.params, { key: 'K', today: D0 })!.tkDiscount]).toEqual([true, '52111']);
    expect(oldToParams(ck({ tkOn: true })).problems.join(' ')).toContain('chưa chọn tài khoản');
    expect(oldToParams(ck({ tkOn: true, tkDiscount: '52 1' })).problems.join(' ')).toContain('TK giảm giá');
    expect(oldToParams(ck({ tkOn: false, tkDiscount: '52111' })).params.accounts).toBeUndefined();
  });
  it('máy bán: dòng giảm mang TK + phần giảm của chương trình; dòng quà mang TK giá vốn; chương trình không khai → không', () => {
    const acc = new Map([['KM1', taiKhoanCuaChinhSach({ accounts: { discount: '52111', giftCogs: '64184' } })!]]);
    const line = (p: object) => ({ draft: { lineId: 'l1', policyRef: { key: 'KM1' }, promoDiscount: 20000, ...p }, money: { discountGross: 20000 } }) as never;
    expect(lineAccountOf(line({}), 18519, acc)).toEqual({ discount: '52111', discountAmount: 18519 });
    expect(lineAccountOf(line({ isGift: true, promoDiscount: 0 }), 0, acc)).toEqual({ cogs: '64184' });
    expect(lineAccountOf(({ draft: { lineId: 'l1', policyRef: { key: 'KM1' }, promoDiscount: 20000 }, money: { discountGross: 40000 } }) as never, 37037, acc)).toEqual({ discount: '52111', discountAmount: 18519 });
    expect(lineAccountOf(line({ policyRef: { key: 'KHAC' } }), 18519, acc)).toBeNull();
    expect(taiKhoanCuaChinhSach({})).toBeNull();
  });
});
