// [2026-12-18 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-133: BH10 — thông tin khách bắt buộc + TK hạch toán thủ công của chương trình (đóng góp)
import { describe, expect, it } from 'vitest';
import { khachThieuPhieu, lineAccountsOf, taiKhoanCuaChinhSach } from '../api/domain/khach-bat-buoc.js';
import { toLedgerDoc } from '../api/domain/doc.js';

describe('NT-BH-133 — BH10', () => {
  it('BH10: dòng giảm / quà của chương trình → lineAccounts; khách thiếu MST → báo; ngày sinh không kiểm', () => {
    const pols = [{ policyKey: 'KM1', params: { accounts: { discount: '52111', giftCogs: '64184' }, requireCustomer: ['phone', 'taxCode', 'birthday'] } }];
    expect(lineAccountsOf([
      { lineKey: 'a', discount: 10000, policyRef: { key: 'KM1' } }, { lineKey: 'g', isGift: true, discount: 0, policyRef: { key: 'KM1' } }, { lineKey: 'x', discount: 5000 },
    ], taiKhoanCuaChinhSach(pols))).toEqual({ a: { discount: '52111', discountAmount: 10000 }, g: { cogs: '64184' } });
    expect(khachThieuPhieu(pols, [{ policyRef: { key: 'KM1' } }], { phone: '0901234567', taxCode: '' })).toEqual([{ key: 'KM1', missing: ['taxCode'] }]);
    expect(khachThieuPhieu(pols, [{ policyRef: { key: 'KM1' } }], null)).toEqual([{ key: 'KM1', missing: ['phone', 'taxCode'] }]);
    expect(khachThieuPhieu(pols, [{ policyRef: null }], null)).toEqual([]);
  });
  it('toLedgerDoc: phiếu bán mang extra.lineAccounts; phiếu trả không mang', () => {
    const body = { lines: [{ lineKey: 'a', sku: 'A', name: 'A', unit: 'Hộp', qty: 1, unitPrice: 100000, amountBeforeTax: 90000, discount: 10000, taxCode: 'R08', taxAmount: 7200, policyRef: { key: 'KM1', version: 1 } }],
      payments: [], totals: { beforeTax: 90000, tax: 7200, total: 97200 } } as never;
    const acc = new Map([['KM1', { discount: '52111' }]]);
    const base = { docId: '1', branchCode: 'CN01', docNo: 'PB1', docDate: '2026-12-18', body, version: 1, catalog: new Map() };
    expect(toLedgerDoc({ ...base, kind: 'sale', policyAccounts: acc }).extra).toEqual({ lineAccounts: { a: { discount: '52111', discountAmount: 10000 } } });
    expect((toLedgerDoc({ ...base, kind: 'sale_return', policyAccounts: acc }) as { extra?: unknown }).extra).toBeUndefined();
    expect((toLedgerDoc({ ...base, kind: 'sale' }) as { extra?: unknown }).extra).toBeUndefined();
  });
});
