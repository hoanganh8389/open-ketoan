// [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: hàm thuần bán buôn đợt 1 — loại đơn gửi Core, điều kiện Loại đơn của khuyến mại, quyền, lý do nộp sổ (đóng góp)
import { describe, expect, it } from 'vitest';
import { needsWholesalePermission, orderTypeIssues, orderTypeMessage, orderTypeMismatch, orderTypeOf, saleTypeField, saleTypeOf } from '../api/domain/ban-buon.js';
import { computeDoc, formatNo, lyDoBanBuon, PREFIX_BAN_BUON, toLedgerDoc, type CatalogItem, type DocInput } from '../api/domain/doc.js';

describe('NT-BH-079 — bán buôn đợt 1 (hàm thuần)', () => {
  it('§2.2 loại đơn gửi Core: BH10 lẻ → retail, BH10 buôn → wholesale; BH20 lẻ → so, BH20 buôn → wholesale', () => {
    expect(orderTypeOf('doc', undefined)).toBe('retail');
    expect(orderTypeOf('doc', 'retail')).toBe('retail');
    expect(orderTypeOf('doc', 'wholesale')).toBe('wholesale');
    expect(orderTypeOf('order', undefined)).toBe('so');
    expect(orderTypeOf('order', '')).toBe('so');
    expect(orderTypeOf('order', 'wholesale')).toBe('wholesale');
  });

  it('§2.1 Loại bán chuẩn hoá: chỉ wholesale là Bán buôn; thân chứng từ chỉ ghi ô khi Bán buôn (phiếu cũ không đổi)', () => {
    expect(saleTypeOf('wholesale')).toBe('wholesale');
    expect(saleTypeOf('WHOLESALE')).toBe('retail');
    expect(saleTypeOf(null)).toBe('retail');
    expect(saleTypeField('wholesale')).toEqual({ saleType: 'wholesale' });
    expect(saleTypeField('retail')).toEqual({});
    expect(saleTypeField(undefined)).toEqual({});
  });

  it('§2.2 chương trình "chỉ đơn bán sỉ" trên phiếu Bán lẻ → không giữ (câu như Core); phiếu Bán buôn → giữ; không điều kiện → giữ', () => {
    const si = { orderTypes: ['wholesale'] };
    expect(orderTypeMismatch(si, 'retail')).toBe('chỉ áp đơn bán sỉ');
    expect(orderTypeMismatch(si, 'wholesale')).toBeNull();
    expect(orderTypeMismatch({ orderTypes: ['retail', 'so'] }, 'wholesale')).toBe('chỉ áp đơn bán lẻ, đặt hàng');
    expect(orderTypeMismatch(null, 'retail')).toBeNull();
    expect(orderTypeMismatch({}, 'so')).toBeNull();
    const conds = new Map<string, { orderTypes?: string[] } | null>([['KM79-SI', si], ['KM79-ALL', null]]);
    const xs = orderTypeIssues(['KM79-SI', 'KM79-ALL', 'KM79-SI', 'KM-KHAC'], conds, 'retail');
    expect(xs).toEqual([{ key: 'KM79-SI', orderType: 'retail', why: 'chỉ áp đơn bán sỉ' }]);
    expect(orderTypeMessage(xs, 'retail')).toBe('Khuyến mại không áp được cho chứng từ Bán lẻ: KM79-SI — chỉ áp đơn bán sỉ — đổi Loại bán hoặc bấm Áp khuyến mại lại');
    expect(orderTypeIssues(['KM79-SI'], conds, 'wholesale')).toEqual([]);
  });

  it('§2.5 quyền Lập phiếu bán buôn: lập / sửa Bán buôn, hoặc đổi Bán buôn → Bán lẻ cần quyền; Bán lẻ → Bán lẻ không cần', () => {
    expect(needsWholesalePermission(undefined, 'wholesale')).toBe(true);
    expect(needsWholesalePermission('wholesale', 'wholesale')).toBe(true);
    expect(needsWholesalePermission('wholesale', undefined)).toBe(true);
    expect(needsWholesalePermission(undefined, 'retail')).toBe(false);
    expect(needsWholesalePermission(undefined, undefined)).toBe(false);
  });

  it('§2.3 phiếu Bán buôn: thân phiếu mang saleType; chứng từ nộp sổ mang reasonCode khi có lý do, không có thì không gửi', () => {
    const catalog = new Map<string, CatalogItem>([['SUA79', { sku: 'SUA79', name: 'Sữa 79', unit: 'Hộp', taxCode: 'R08', itemId: 'i-79' }]]);
    const input = { docDate: '2026-12-02', branchCode: 'CN01', partner: { code: 'KH079' }, saleType: 'wholesale',
      lines: [{ lineKey: 'L1', sku: 'SUA79', qty: 2, unitPrice: 100_000 }], payments: [] } as unknown as DocInput;
    const { body, problems } = computeDoc(input, { catalog, taxRates: new Map([['R08', 8]]), methods: new Set(), partner: { code: 'KH079', name: 'Đại lý 79', taxCode: null } });
    expect(problems).toEqual([]);
    expect(body).toMatchObject({ saleType: 'wholesale', totals: { beforeTax: 200_000, tax: 16_000, total: 216_000 } });
    const base = { docId: 'd-79', kind: 'sale' as const, branchCode: 'CN01', docNo: 'BH2612000001', docDate: '2026-12-02', body, version: 1, catalog };
    expect(toLedgerDoc({ ...base, reasonCode: 'XBBUON' })).toMatchObject({ docType: 'sale', reasonCode: 'XBBUON' });
    expect(toLedgerDoc({ ...base, reasonCode: null })).not.toHaveProperty('reasonCode');
    const retail = computeDoc({ ...input, saleType: undefined } as DocInput, { catalog, taxRates: new Map([['R08', 8]]), methods: new Set(), partner: { code: 'KH079', name: 'Đại lý 79', taxCode: null } });
    expect(retail.body).not.toHaveProperty('saleType');
  });
});

// [2026-12-02 01:54 PM Võ Hoàng] NGHIEM-THU — NT-BH-079 §2.5: người dùng thiếu quyền phieu-ban:wholesale → 403 khi lập / sửa chứng từ Bán buôn (đóng góp)
describe('NT-BH-079 — kiểm quyền Lập phiếu bán buôn ở máy chủ', () => {
  it('thiếu quyền: Bán buôn → FORBIDDEN, đổi Bán buôn → Bán lẻ → FORBIDDEN; Bán lẻ → qua; có quyền → qua', async () => {
    const { checkWholesale } = await import('../api/service.js');
    const ctx = (ok: boolean) => ({ can: (p: string) => ok && p === 'phieu-ban:wholesale' }) as unknown as Parameters<typeof checkWholesale>[0];
    const err = (f: () => void) => { try { f(); return null; } catch (e) { return e as { code?: string; message?: string }; } };
    expect(err(() => checkWholesale(ctx(false), undefined, 'wholesale'))).toMatchObject({ code: 'FORBIDDEN' });
    expect(err(() => checkWholesale(ctx(false), undefined, 'wholesale'))?.message).toContain('Lập phiếu bán buôn');
    expect(err(() => checkWholesale(ctx(false), 'wholesale', undefined))).toMatchObject({ code: 'FORBIDDEN' });
    expect(err(() => checkWholesale(ctx(false), undefined, 'retail'))).toBeNull();
    expect(err(() => checkWholesale(ctx(true), 'wholesale', 'wholesale'))).toBeNull();
  });

  // [2026-12-24 10:40 PM Nguyễn Văn Thủy] BAN-BUON — chứng từ Bán buôn (BH32): lý do theo phiếu chỉ giữ ở phiếu Bán buôn, số dải BB (đóng góp)
  it('BH32: lý do trên phiếu chỉ giữ khi Bán buôn (chữ hoa); số dải riêng BB + yyMM + 6 số', () => {
    expect(lyDoBanBuon({ saleType: 'wholesale', reasonCode: ' xcn ' })).toBe('XCN');
    expect(lyDoBanBuon({ saleType: 'retail', reasonCode: 'XCN' })).toBeUndefined();
    expect(lyDoBanBuon({ saleType: 'wholesale', reasonCode: '' })).toBeUndefined();
    const catalog = new Map<string, CatalogItem>([['SUA79', { sku: 'SUA79', name: 'Sữa 79', unit: 'Hộp', taxCode: 'R08', itemId: 'i-79' }]]);
    const ctx = { catalog, taxRates: new Map([['R08', 8]]), methods: new Set<string>(), partner: { code: 'KH079', name: 'Đại lý 79', taxCode: null } };
    const input = { docDate: '2026-12-24', branchCode: 'CN01', partner: { code: 'KH079' }, saleType: 'wholesale', reasonCode: 'xbbuon',
      lines: [{ lineKey: 'L1', sku: 'SUA79', qty: 1, unitPrice: 100_000 }], payments: [] } as unknown as DocInput;
    expect(computeDoc(input, ctx).body.reasonCode).toBe('XBBUON');
    expect(computeDoc({ ...input, saleType: undefined } as DocInput, ctx).body).not.toHaveProperty('reasonCode');
    expect(formatNo('sale', '2612', 7, PREFIX_BAN_BUON)).toBe('BB2612000007');
    expect(formatNo('sale', '2612', 7)).toBe('BH2612000007');
  });
});
