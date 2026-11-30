// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-068 / NT-BH-069: dữ liệu mẫu chung của phiếu §4 (đóng góp)
/**
 * Dữ liệu mẫu NT-BH-068 §4 / NT-BH-069 §4: cửa hàng CN01; giá vốn tháng 11 QUA1 = 20.000 / hộp (tháng 12 chưa tính); lốc = 4 hộp;
 * giá bán lẻ QUA1 25.000 / hộp, 90.000 / lốc.
 */
import { LOYALTY_GIFT, costGifts, costLookup, type CostRow, type DocRef, type GiftMove, type UseRow, type VoucherRow } from '../api/domain/promo-cost.js';

export const COSTS: CostRow[] = [{ branchCode: 'CN01', year: 2026, month: 11, sku: 'QUA1', itemId: 'I-QUA1', whType: '', unitCost: 20_000 }];

const doc = (refId: string, date: string, total: number, source: 'pos' | 'phieu-ban' = 'pos'): DocRef => ({ source, refId, refCode: refId, date, branchCode: 'CN01', total });
export const DOCS = [doc('D1', '2026-11-05', 270_000), doc('D2', '2026-11-06', 200_000), doc('P1', '2026-11-08', 180_000, 'phieu-ban'),
  doc('D4', '2026-11-07', 150_000), doc('D5', '2026-11-09', 300_000), doc('D3', '2026-12-02', 100_000)];
export const docMap = (from: string, to: string) => new Map(DOCS.filter((d) => d.date >= from && d.date <= to).map((d) => [`${d.source}:${d.refId}`, d]));

const K1 = { customerCode: 'K1', customerName: 'Khách Một', phone: '0909000001' };
const gift = (o: Partial<GiftMove> & Pick<GiftMove, 'refId' | 'date' | 'qty' | 'baseQty'>): GiftMove => ({
  source: 'pos', kind: 'sale', refCode: o.refId, originalCode: '', branchCode: 'CN01', customerCode: '', customerName: '', phone: '',
  programKey: 'KM-B', sku: 'QUA1', itemId: 'I-QUA1', name: 'Quà 1', unit: 'Hộp', retailPrice: 25_000, ...o,
});
export const GIFTS: GiftMove[] = [
  gift({ refId: 'D2', date: '2026-11-06', qty: 2, baseQty: 2, ...K1 }),
  gift({ refId: 'D4', date: '2026-11-07', qty: 1, baseQty: 1, programKey: LOYALTY_GIFT, customerCode: 'K2', customerName: 'Khách Hai', phone: '0909000002' }),
  gift({ refId: 'P1', source: 'phieu-ban', date: '2026-11-08', qty: 1, baseQty: 4, unit: 'Lốc', itemId: null, retailPrice: 90_000, customerCode: 'K3', customerName: 'Khách Ba' }),
  gift({ refId: 'R1', kind: 'return', originalCode: 'D2', date: '2026-11-10', qty: -1, baseQty: -1, ...K1 }),
  gift({ refId: 'D3', date: '2026-12-02', qty: 1, baseQty: 1, ...K1 }),
];
export const USES: UseRow[] = [{ key: 'KM-A', source: 'pos', refId: 'D1', discount: 30_000 }, { key: 'KM-B', source: 'pos', refId: 'D2', discount: 0 },
  { key: 'KM-B', source: 'phieu-ban', refId: 'P1', discount: 0 }, { key: 'KM-B', source: 'pos', refId: 'D3', discount: 0 }];
export const VOUCHERS: VoucherRow[] = [
  { campaignId: 'V1', campaignName: 'Voucher TGS 50K', issuer: 'tgs', source: 'pos', refId: 'D1', refCode: 'D1', date: '2026-11-05', branchCode: 'CN01', amount: 50_000 },
  { campaignId: 'V2', campaignName: 'Voucher hãng 100K', issuer: 'brand', source: 'pos', refId: 'D2', refCode: 'D2', date: '2026-11-06', branchCode: 'CN01', amount: 100_000 },
];
export const POINT_VOUCHERS = [{ refId: 'D5', amount: 30_000 }];

export const inRange = <T extends { date: string }>(xs: readonly T[], from: string, to: string) => xs.filter((x) => x.date >= from && x.date <= to);
export const costed = (from: string, to: string) => costGifts(inRange(GIFTS, from, to), costLookup(COSTS));
export const names = (k: string) => ({ 'KM-A': 'Chiết khấu A', 'KM-B': 'Mua 2 tặng 1', 'V:V1': 'Voucher TGS 50K', 'V:V2': 'Voucher hãng 100K' } as Record<string, string>)[k] ?? k;
