// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: hàm thuần voucher (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  autoCode, autoEligible, campaignInput, campaignProblems, checkCode, displayStatus, expiryOf, keepAfterReturn, normalizePhone, qualifyingQty, randomCode, valueLabel,
  voucherBase, voucherValue, type Campaign, type CartLine, type CodeRow,
} from '../api/domain/voucher.js';

const camp = (p: Partial<Campaign> = {}): Campaign => ({
  id: 'c1', code: 'ABBOTT50K', name: 'Abbott 50K', kind: 'cash', issuer: 'brand', issuerPartnerCode: 'NCC-ABBOTT', paymentMethodCode: 'VC-ABBOTT', faceValue: 50_000,
  minOrder: 0, validFrom: '2026-11-01', validTo: '2026-12-31', validDays: null, itemIds: [], brandCodes: [], issueMode: 'manual', autoRule: null, status: 'active',
  discountType: 'amount', discountPercent: null, maxDiscount: null, perCustomer: null, branchCodes: [], ...p,
});
const code = (p: Partial<CodeRow> = {}): CodeRow => ({
  code: 'V1', campaignId: 'c1', phone: '0901111111', partnerCode: null, status: 'active', expiresOn: '2026-12-31', usedSource: null, usedRefId: null, usedRefCode: null,
  usedBranch: null, usedOn: null, revokeReason: null, ...p,
});
const cart: CartLine[] = [
  { sku: 'BIOMIL', itemId: 'item-biomil', brandCode: 'BIO', qty: 2, amount: 600_000 },
  { sku: 'SUA330', itemId: 'item-330', brandCode: 'ABB', qty: 1, amount: 330_000 },
];
const ctx = (p: Partial<Parameters<typeof checkCode>[3]> = {}) => ({ phones: new Set(['0901111111']), customerCode: null, refId: 'o1', date: '2026-11-18', orderTotal: 930_000, cart, ...p });

describe('kiểm mã cho một đơn', () => {
  it('đúng khách, còn hạn → dùng được; tương đương tiền = cả đơn', () => {
    expect(checkCode('V1', code(), camp(), ctx())).toEqual({ applicableSkus: null });
  });
  it('khách khác → VOUCHER_NOT_OWNER; mã khách theo mã danh mục cũng nhận', () => {
    expect(checkCode('V1', code(), camp(), ctx({ phones: new Set(['0902222222']) }))).toMatchObject({ problem: { reason: 'VOUCHER_NOT_OWNER' } });
    expect(checkCode('V1', code({ partnerCode: 'KH-A' }), camp(), ctx({ phones: new Set(), customerCode: 'KH-A' }))).toEqual({ applicableSkus: null });
  });
  it('đã dùng ở đơn khác → VOUCHER_USED nêu đơn; đã dùng ở chính đơn này (gửi lại) → được', () => {
    const used = code({ status: 'used', usedRefId: 'o0', usedRefCode: 'HD2611000001', usedSource: 'pos', usedBranch: 'CN01', usedOn: '2026-11-17' });
    const r = checkCode('V1', used, camp(), ctx());
    expect(r).toMatchObject({ problem: { reason: 'VOUCHER_USED', usedIn: { refCode: 'HD2611000001', branch: 'CN01', date: '2026-11-17' } } });
    expect((r as { problem: { message: string } }).problem.message).toContain('HD2611000001');
    expect(checkCode('V1', { ...used, usedRefId: 'o1' }, camp(), ctx())).toEqual({ applicableSkus: null });
  });
  it('hết hạn / chưa tới ngày / thu hồi / đợt ngừng / không có mã', () => {
    expect(checkCode('V1', code({ expiresOn: '2026-11-10' }), camp(), ctx())).toMatchObject({ problem: { reason: 'VOUCHER_EXPIRED' } });
    expect(checkCode('V1', code(), camp({ validFrom: '2026-11-20' }), ctx())).toMatchObject({ problem: { reason: 'VOUCHER_EXPIRED' } });
    expect(checkCode('V1', code({ status: 'revoked', revokeReason: 'Trả hàng' }), camp(), ctx())).toMatchObject({ problem: { reason: 'VOUCHER_REVOKED' } });
    expect(checkCode('V1', code(), camp({ status: 'stopped' }), ctx())).toMatchObject({ problem: { reason: 'VOUCHER_REVOKED' } });
    expect(checkCode('V9', null, null, ctx())).toMatchObject({ problem: { reason: 'VOUCHER_NOT_FOUND' } });
  });
  it('đơn tối thiểu; lần mua sau chỉ khi giỏ có sản phẩm / nhãn áp dụng', () => {
    expect(checkCode('V1', code(), camp({ minOrder: 1_000_000 }), ctx())).toMatchObject({ problem: { reason: 'VOUCHER_MIN_ORDER' } });
    expect(checkCode('V1', code(), camp({ kind: 'next_purchase', itemIds: ['item-biomil'] }), ctx())).toEqual({ applicableSkus: ['BIOMIL'] });
    expect(checkCode('V1', code(), camp({ kind: 'next_purchase', brandCodes: ['ABB'] }), ctx())).toEqual({ applicableSkus: ['SUA330'] });
    expect(checkCode('V1', code(), camp({ kind: 'next_purchase', itemIds: ['item-khac'] }), ctx())).toMatchObject({ problem: { reason: 'VOUCHER_NOT_APPLICABLE' } });
  });
});

describe('tự phát lần mua sau', () => {
  const auto = camp({ id: 'c2', kind: 'next_purchase', issuer: 'tgs', itemIds: ['item-biomil'], issueMode: 'auto', autoRule: { itemIds: ['item-biomil'], brandCodes: [], minQty: 2, branches: [] } });
  it('mua 2 Biomil → đủ; 1 Biomil → chưa; khác cửa hàng / đợt ngừng → không', () => {
    expect(autoEligible([auto], { branch: 'CN01', date: '2026-11-18', cart }).map((c) => c.id)).toEqual(['c2']);
    expect(autoEligible([auto], { branch: 'CN01', date: '2026-11-18', cart: [{ ...cart[0]!, qty: 1 }] })).toEqual([]);
    expect(autoEligible([{ ...auto, autoRule: { ...auto.autoRule!, branches: ['CN02'] } }], { branch: 'CN01', date: '2026-11-18', cart })).toEqual([]);
    expect(autoEligible([{ ...auto, status: 'stopped' }], { branch: 'CN01', date: '2026-11-18', cart })).toEqual([]);
  });
  it('mã định theo đơn × đợt (gửi lại ra cùng mã); mã ngẫu nhiên 10 ký tự', () => {
    expect(autoCode('o1', 'c2')).toBe(autoCode('o1', 'c2'));
    expect(autoCode('o1', 'c2')).not.toBe(autoCode('o2', 'c2'));
    expect(autoCode('o1', 'c2')).toMatch(/^L[A-Z2-9]{9}$/);
    expect(randomCode()).toMatch(/^V[A-Z2-9]{9}$/);
  });
});

describe('hạn, SĐT, khuôn đợt', () => {
  it('hạn = sớm hơn giữa ngày phát + số ngày và ngày hết hạn đợt', () => {
    expect(expiryOf({ validTo: '2026-12-31', validDays: 30 }, '2026-11-18')).toBe('2026-12-17');
    expect(expiryOf({ validTo: '2026-11-30', validDays: 30 }, '2026-11-18')).toBe('2026-11-30');
    expect(expiryOf({ validTo: null, validDays: null }, '2026-11-18')).toBeNull();
    expect(displayStatus({ status: 'active', expiresOn: '2026-11-10' }, '2026-11-18')).toBe('expired');
  });
  it('SĐT chuẩn hoá +84 → 0; sai → rỗng', () => {
    expect(normalizePhone('+84 901 111 111')).toBe('0901111111');
    expect(normalizePhone('12345')).toBe('');
  });
  it('voucher hãng phải có hãng + hình thức thanh toán; lần mua sau phải có sản phẩm / nhãn; tự phát phải có điều kiện', () => {
    const base = campaignInput.parse({ code: 'X', name: 'X', kind: 'cash', issuer: 'brand', faceValue: 50_000, validFrom: '2026-11-18' });
    expect(campaignProblems(base)).toHaveLength(2);
    const np = campaignInput.parse({ code: 'Y', name: 'Y', kind: 'next_purchase', issuer: 'tgs', faceValue: 30_000, validFrom: '2026-11-18', issueMode: 'auto' });
    expect(campaignProblems(np)).toHaveLength(2);
  });
});

// [2026-11-27 09:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-050: voucher %, lô mã, mỗi khách, cửa hàng, trả một phần (đóng góp)
describe('NT-BH-050 — voucher như chính sách voucher cũ', () => {
  const pct = camp({ issuer: 'tgs', discountType: 'percent', discountPercent: 10, maxDiscount: 50_000, faceValue: 0 });
  it('V1 giảm %: 10% đơn 930.000 = 93.000 → trần 50.000; đơn 300.000 = 30.000; không trần = đủ %; làm tròn đồng (nửa xa số 0)', () => {
    expect(voucherValue(pct, 930_000)).toBe(50_000);
    expect(voucherValue(pct, 300_000)).toBe(30_000);
    expect(voucherValue({ ...pct, maxDiscount: null }, 930_000)).toBe(93_000);
    expect(voucherValue({ ...pct, discountPercent: 7.5, maxDiscount: null }, 99_999)).toBe(7_500);
    expect(voucherValue(camp(), 930_000)).toBe(50_000);
    expect(valueLabel(pct)).toBe('Giảm 10%, tối đa 50.000đ');
    expect(valueLabel(camp())).toBe('50.000đ');
  });
  it('V1 giảm % lần mua sau: tính trên tiền dòng áp dụng, không phải cả đơn', () => {
    expect(voucherBase(['BIOMIL'], 930_000, cart)).toBe(600_000);
    expect(voucherBase(null, 930_000, cart)).toBe(930_000);
    expect(voucherValue({ ...pct, maxDiscount: null }, voucherBase(['SUA330'], 930_000, cart))).toBe(33_000);
  });
  it('V1 khuôn: giảm % phải có %; mệnh giá tiền phải có mệnh giá', () => {
    const noPct = campaignInput.parse({ code: 'P', name: 'P', kind: 'cash', issuer: 'tgs', discountType: 'percent', validFrom: '2026-11-18' });
    expect(campaignProblems(noPct).join()).toContain('phần trăm');
    const ok = campaignInput.parse({ code: 'P', name: 'P', kind: 'cash', issuer: 'tgs', discountType: 'percent', discountPercent: 10, maxDiscount: 50_000, validFrom: '2026-11-18' });
    expect(campaignProblems(ok)).toEqual([]);
    const noFace = campaignInput.parse({ code: 'A', name: 'A', kind: 'cash', issuer: 'tgs', validFrom: '2026-11-18' });
    expect(campaignProblems(noFace).join()).toContain('mệnh giá');
    // [2026-12-04 11:40 AM khanhtd] NGHIEM-THU — NT-BH-086: "> 100" kiểm ở campaignProblems (câu tiếng Việt), không ở khuôn kiểm (đóng góp)
    const over = campaignInput.parse({ code: 'P', name: 'P', kind: 'cash', issuer: 'tgs', discountType: 'percent', discountPercent: 120, validFrom: '2026-11-18' });
    expect(campaignProblems(over)).toEqual(['Phần trăm giảm tối đa 100 (vd 10 = giảm 10 %)']);
    const zero = campaignInput.parse({ code: 'P', name: 'P', kind: 'cash', issuer: 'tgs', discountType: 'percent', discountPercent: 0, validFrom: '2026-11-18' });
    expect(campaignProblems(zero).join()).toContain('phải nhập phần trăm giảm');
    const full = campaignInput.parse({ code: 'P', name: 'P', kind: 'cash', issuer: 'tgs', discountType: 'percent', discountPercent: 100, validFrom: '2026-11-18' });
    expect(campaignProblems(full)).toEqual([]);
  });
  it('V2 mã lô không gắn SĐT: khách nào cũng dùng; mỗi khách tối đa N mã của đợt', () => {
    const bearer = code({ phone: null });
    expect(checkCode('V1', bearer, camp(), ctx({ phones: new Set(['0909999999']) }))).toEqual({ applicableSkus: null });
    const limited = camp({ perCustomer: 1 });
    expect(checkCode('V1', bearer, limited, ctx({ customerUsed: 0 }))).toEqual({ applicableSkus: null });
    const r = checkCode('V1', bearer, limited, ctx({ customerUsed: 1 }));
    expect(r).toMatchObject({ problem: { reason: 'VOUCHER_USED' } });
    expect((r as { problem: { message: string } }).problem.message).toContain('tối đa 1');
    // dùng lại ở chính đơn đó (gửi lại / duyệt lại) không bị tính quá lượt
    expect(checkCode('V1', { ...bearer, status: 'used', usedRefId: 'o1' }, limited, ctx({ customerUsed: 1 }))).toEqual({ applicableSkus: null });
  });
  // [2026-12-04 11:40 AM khanhtd] NGHIEM-THU — NT-BH-086: câu báo mỗi khách tối đa tách "đơn trước" / "đơn này" (đóng góp)
  it('NT-BH-086: câu báo mỗi khách tối đa — đơn này đã có mã / đã dùng ở đơn trước / cả hai', () => {
    const bearer = code({ phone: null });
    const limited = camp({ name: 'Hè 50K', perCustomer: 1 });
    const msg = (o: Partial<Parameters<typeof checkCode>[3]>) => (checkCode('HE2', bearer, limited, ctx(o)) as { problem: { reason: string; message: string } }).problem;
    expect(msg({ customerUsed: 1, inOrder: 1 })).toEqual(expect.objectContaining({ reason: 'VOUCHER_USED', message: 'Đơn này đã có 1 mã của đợt Hè 50K — mỗi khách tối đa 1, bỏ bớt mã HE2' }));
    expect(msg({ customerUsed: 1 }).message).toBe('Khách đã dùng 1 voucher của đợt Hè 50K — mỗi khách tối đa 1');
    expect(msg({ customerUsed: 2, inOrder: 1 }).message).toBe('Khách đã dùng 1 voucher của đợt Hè 50K ở đơn trước, đơn này đã có 1 mã — mỗi khách tối đa 1, bỏ bớt mã HE2');
  });
  it('cửa hàng áp dụng: đúng cửa hàng được, khác cửa hàng → VOUCHER_NOT_APPLICABLE; không gửi cửa hàng thì không kiểm', () => {
    const shop = camp({ branchCodes: ['08004'] });
    expect(checkCode('V1', code(), shop, ctx({ branch: '08004' }))).toEqual({ applicableSkus: null });
    expect(checkCode('V1', code(), shop, ctx({ branch: '18003' }))).toMatchObject({ problem: { reason: 'VOUCHER_NOT_APPLICABLE' } });
    expect(checkCode('V1', code(), shop, ctx())).toEqual({ applicableSkus: null });
  });
  it('V5 trả một phần: mua 3 (ngưỡng 2) trả 1 → giữ; trả 2 → thu hồi; mã cũ không biết số mua → giữ', () => {
    expect(qualifyingQty({ itemIds: ['item-biomil'], brandCodes: [] }, cart)).toBe(2);
    expect(qualifyingQty({ itemIds: [], brandCodes: ['ABB', 'BIO'] }, cart)).toBe(3);
    expect(keepAfterReturn(3, 1, 2)).toBe(true);
    expect(keepAfterReturn(3, 2, 2)).toBe(false);
    expect(keepAfterReturn(null, 5, 2)).toBe(true);
  });
});
