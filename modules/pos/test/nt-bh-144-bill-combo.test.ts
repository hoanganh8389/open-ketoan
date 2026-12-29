// [2026-12-25 08:36 AM Võ Hoàng] NGHIEM-THU — NT-BH-144: bản chụp đơn máy bán ghi dòng thuộc bộ combo nào (lines[].combo, tuỳ chọn) — không vào tiền,
//   không vào chứng từ sale; đơn cũ không có (đóng góp)
import { describe, expect, it } from 'vitest';
import { computeOrder, toOrderSnapshot, toSaleDocument, type CatalogItem } from '../api/domain/order.js';
import { orderDraftSchema, type OrderDraft } from '../api/domain/schema.js';

const item = (sku: string, name: string, unit: string): CatalogItem => ({ sku, name, unit, taxCode: 'KCT', taxRate: 0, itemId: null, variant: 'normal', sendTax: true });
const catalog = new Map<string, CatalogItem>([['BI-DO', item('BI-DO', 'Bí đỏ', 'Quả')], ['THIT', item('THIT', 'Thịt ba chỉ', 'Gam')], ['SUA', item('SUA', 'Sữa', 'Hộp')]]);
const methods = [{ code: 'TM', name: 'Tiền mặt' }];
const branch = { code: 'CN01', name: 'CN01', taxCode: '', address: '' };
const COMBO = { key: 'COMBO-144', code: 'BO-BI-THIT', name: 'Bí đỏ + thịt 500 g', times: 1 };
const ref = { key: 'COMBO-144', version: 1, line: 'discount' as const };

const lines = (withCombo: boolean) => [
  { lineId: 'bi', sku: 'BI-DO', unitName: 'Quả', unitQty: 1, clientUnitPrice: 60_000, promoDiscount: 10_000, policyRef: ref, ...(withCombo ? { combo: [{ ...COMBO, qty: 1 }] } : {}) },
  { lineId: 'thit', sku: 'THIT', unitName: 'Gam', unitQty: 500, clientUnitPrice: 360, promoDiscount: 30_000, policyRef: ref, ...(withCombo ? { combo: [{ ...COMBO, qty: 500 }] } : {}) },
  { lineId: 'sua', sku: 'SUA', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 30_000 },
];
const draft = (ls: unknown[]): OrderDraft => orderDraftSchema.parse({
  id: '0193a1b2-0000-7000-8000-000000014401', branchCode: 'CN01', businessDate: '2026-12-25', shiftId: 'x', exportReasonCode: 'XBA',
  customer: { retail: true }, lines: ls, promotionSelections: [], payment: { mode: 'cash', cashGiven: 230_000 }, clientTotal: 230_000,
  coreVersion: '0.1.0', promotionsVersion: '', policyRefs: [{ key: 'COMBO-144', version: 1, hash: 'h'.repeat(64) }],
});
const run = (d: OrderDraft) => {
  const o = computeOrder({ draft: d, catalog, paymentMethods: methods });
  if ('problem' in o) throw new Error(o.problem.message);
  return {
    o,
    snap: toOrderSnapshot(o, { draft: d, code: 'HD2612000001', branch, createdAt: '2026-12-25T02:00:00Z' }),
    doc: toSaleDocument(o, { draft: d, branchCode: 'CN01', code: 'HD2612000001' }),
  };
};

describe('NT-BH-144 — bản chụp đơn ghi combo', () => {
  const a = run(draft(lines(true)));
  const b = run(draft(lines(false)));

  it('lines[].combo giữ nguyên trên bản chụp đơn (dòng thuộc bộ); dòng ngoài bộ không có', () => {
    expect(a.snap.lines.find((l) => l.lineId === 'bi')).toMatchObject({ combo: [{ ...COMBO, qty: 1 }], promoDiscount: 10_000 });
    expect(a.snap.lines.find((l) => l.lineId === 'thit')).toMatchObject({ combo: [{ ...COMBO, qty: 500 }], promoDiscount: 30_000 });
    expect(a.snap.lines.find((l) => l.lineId === 'sua')).not.toHaveProperty('combo');
  });

  it('tiền đơn, thanh toán, chứng từ sale giống hệt đơn không ghi combo; chứng từ sale không mang combo (ledger_intake không đổi)', () => {
    expect(a.o.total).toBe(230_000);
    expect([a.o.subtotal, a.o.taxTotal, a.o.total, a.o.payments, a.o.change]).toEqual([b.o.subtotal, b.o.taxTotal, b.o.total, b.o.payments, b.o.change]);
    expect(a.doc).toEqual(b.doc);
    expect(JSON.stringify(a.doc)).not.toContain('BO-BI-THIT');
  });

  it('đơn cũ không có combo: bản chụp không có trường', () => {
    expect(b.snap.lines.every((l) => !('combo' in l))).toBe(true);
  });

  it('khuôn combo sai (số bộ 0, thiếu mã bộ, tên quá dài) → không qua kiểm dữ liệu chuẩn', () => {
    const bad = (c: object) => orderDraftSchema.safeParse({ ...draft(lines(false)), lines: [{ ...lines(false)[0], combo: [c] }] }).success;
    expect(bad({ ...COMBO })).toBe(true);
    expect(bad({ ...COMBO, times: 0 })).toBe(false);
    expect(bad({ key: 'K', name: 'X', times: 1 })).toBe(false);
    expect(bad({ ...COMBO, name: 'x'.repeat(121) })).toBe(false);
  });
});
