// [2026-12-14 11:24 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: dòng mặt hàng Không khai thuế không lên hoá đơn, vẫn là dòng bán (đóng góp)
import { describe, expect, it } from 'vitest';
import { computeOrder, isBillZLine, lenHoaDon, toOrderSnapshot, toSaleDocument, type CatalogItem } from '../api/domain/order.js';
import { toProducts, type CatalogRow } from '../api/domain/catalog.js';
import { orderDraftSchema } from '../api/domain/schema.js';

const item = (sku: string, over: Partial<CatalogItem> = {}): CatalogItem =>
  ({ sku, name: sku, unit: 'Hộp', taxCode: 'R08', taxRate: 8, itemId: null, variant: 'normal', sendTax: true, ...over });
const catalog = new Map<string, CatalogItem>([['CO', item('CO')], ['KHONG', item('KHONG', { declareTax: false })], ['QUAZ', item('QUAZ', { variant: 'internal', sendTax: false, declareTax: false })]]);
const methods = [{ code: 'TM', name: 'Tiền mặt' }];
const draft = (lines: { sku: string; price: number }[]) => orderDraftSchema.parse({
  id: '0193a1b2-0000-7000-8000-000000000926', branchCode: 'CN01', businessDate: '2026-12-14', shiftId: 'x', exportReasonCode: 'XBA', customer: { retail: true },
  lines: lines.map((l, i) => ({ lineId: `l${i + 1}`, sku: l.sku, unitName: 'Hộp', unitQty: 1, clientUnitPrice: l.price })),
  promotionSelections: [], payment: { mode: 'cash', cashGiven: 1_000_000 }, clientTotal: lines.reduce((t, l) => t + l.price, 0), coreVersion: '0.1.0', promotionsVersion: '',
});

describe('NT-DM-026 — mặt hàng Không khai thuế ở máy bán', () => {
  it('lenHoaDon: chỉ khi gửi lên thuế VÀ khai thuế; thiếu ô (dữ liệu cũ) = khai thuế', () => {
    expect(lenHoaDon({ sendTax: true })).toBe(true);
    expect(lenHoaDon({ sendTax: true, declareTax: false })).toBe(false);
    expect(lenHoaDon({ sendTax: false, declareTax: true })).toBe(false);
  });

  it('danh mục máy bán: declareTax theo ô; mã Z / Nội bộ luôn false', () => {
    const row = (sku: string, over: Partial<CatalogRow>): CatalogRow => ({ sku, name: sku, base_unit: 'Hộp', barcode: null, group_code: null, item_id: null, parent_item_id: null,
      variant_code: 'normal', send_to_tax: true, tax_code: 'R08', tax_rate: 8, unit: 'Hộp', ratio: 1, price: 10_000, is_default_unit: true, ...over });
    const ps = toProducts([row('A', {}), row('B', { declare_tax: false }), row('C', { send_to_tax: false, variant_code: 'internal' })]);
    expect(ps.map((p) => [p.sku, p.sendTax, p.declareTax])).toEqual([['A', true, true], ['B', true, false], ['C', false, false]]);
  });

  it('dòng thu tiền Không khai thuế: là dòng bán (không quà, có thuế trên chứng từ), bill chính, sendTax = false, sổ kho cờ không hoá đơn', () => {
    const d = draft([{ sku: 'CO', price: 108_000 }, { sku: 'KHONG', price: 54_000 }]);
    const o = computeOrder({ draft: d, catalog, paymentMethods: methods });
    if ('problem' in o) throw new Error(o.problem.message);
    expect(o.lines.map(isBillZLine)).toEqual([false, false]);
    const doc = toSaleDocument(o, { draft: d, branchCode: 'CN01', code: 'HD1' });
    expect(doc.lines[1]).not.toHaveProperty('isGift');
    expect(doc.totals.total).toBe(162_000);
    expect((doc as { extra?: { zLines?: string[] } }).extra?.zLines).toEqual(['l2']);
    const snap = toOrderSnapshot(o, { draft: d, code: 'HD1', branch: { code: 'CN01', name: 'CN01', taxCode: '', address: '' }, createdAt: '2026-12-14T00:00:00Z' });
    expect(snap.lines.map((l) => [l.sku, l.sendTax])).toEqual([['CO', true], ['KHONG', false]]);
    expect(snap.zBill).toBeUndefined();
  });

  it('quà 0đ mã Z (QUAZ — docs/nghiep-vu/72) vẫn sang bill Z như cũ khi có mặt hàng Không khai thuế trong đơn', () => {
    const d = draft([{ sku: 'CO', price: 108_000 }, { sku: 'QUAZ', price: 0 }]);
    const o = computeOrder({ draft: d, catalog, paymentMethods: methods });
    if ('problem' in o) throw new Error(o.problem.message);
    const snap = toOrderSnapshot(o, { draft: d, code: 'HD2', branch: { code: 'CN01', name: 'CN01', taxCode: '', address: '' }, createdAt: '2026-12-14T00:00:00Z' });
    expect(snap.zBill?.lines.map((l) => l.sku)).toEqual(['QUAZ']);
  });
});
