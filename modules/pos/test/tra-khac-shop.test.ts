// [2026-11-29 03:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 công tắc trả / đổi hàng khác shop: hàm thuần + đọc khoá cài đặt (không CSDL) (đóng góp)
// T1: công tắc chung + danh sách shop không nhận; T2: một luật cho trả và đổi; T3: chặn hẳn, câu nêu shop bán gốc.
import { describe, expect, it } from 'vitest';
import { acceptsOtherShop, computeReturn, crossShopOffMessage, isCrossShopOff, otherShopProblem, parseShopList, type ReturnInput, type SoldLine } from '../api/domain/returns.js';
import { POS_SETTING_KEYS, crossShopPolicy, posSettings } from '../api/settings.js';

const TA: SoldLine = { lineId: 'l2', sku: 'TA01', name: 'Tã quần L', unitName: 'Gói', unitRatio: 1, soldQty: 1, net: 195_455, tax: 19_545, taxRate: 10, taxCode: 'R10', itemId: null, isGift: false };
const MST = '0100000030';
const input = (over: Partial<ReturnInput> = {}): ReturnInput => ({
  draft: { id: 'r1', lines: [{ lineId: 'l2', qty: 1 }], refundMethod: 'TM', reason: 'Khách trả hàng' },
  order: { status: 'completed', branchCode: 'CN01', businessDate: '2026-11-28', branchTaxCode: MST },
  lines: [TA], done: new Map(), branchCode: 'CN02', branchTaxCode: MST, today: '2026-11-29', days: 3, paymentMethods: [{ code: 'TM', name: 'Tiền mặt' }], exchange: false,
  ...over,
});
const problem = (r: ReturnType<typeof computeReturn>) => ('problem' in r ? r.problem : null);
const ON = { enabled: true, offShops: [] };
const CN03_OFF = { enabled: true, offShops: ['CN03'] };
const OFF = { enabled: false, offShops: [] };
const MSG = 'Đơn mua ở CN01 — cửa hàng này không nhận trả / đổi hàng của cửa hàng khác, mời khách ra CN01 hoặc bấm "Gửi yêu cầu trả / đổi khác shop" chờ kế toán trưởng duyệt';

describe('NT-BH-070 T1 — công tắc chung + danh sách shop không nhận', () => {
  it('mặc định (không truyền luật) và Bật + danh sách trống → CN02 trả đơn CN01 được, 215.000', () => {
    for (const crossShop of [undefined, ON]) {
      const r = computeReturn(input(crossShop ? { crossShop } : {}));
      if ('problem' in r) throw new Error(r.problem.message);
      expect(r.refundTotal).toBe(215_000);
    }
  });
  it('Bật + [CN03] → CN02 nhận được; CN03 bị chặn CROSS_SHOP_OFF, câu nêu shop bán gốc', () => {
    expect(problem(computeReturn(input({ crossShop: CN03_OFF })))).toBeNull();
    const p = problem(computeReturn(input({ branchCode: 'CN03', crossShop: CN03_OFF })));
    expect(p).toMatchObject({ kind: 'conflict', reason: 'POS_RETURN_OTHER_SHOP', details: { orderBranch: 'CN01', cause: 'CROSS_SHOP_OFF', branch: 'CN03', scope: 'shop' } });
    expect(p!.message).toBe(MSG);
    expect(crossShopOffMessage('CN01')).toBe(MSG);
  });
  it('Tắt → không shop nào nhận (cả CN02), scope all; đơn của chính shop vẫn trả', () => {
    expect(problem(computeReturn(input({ crossShop: OFF })))).toMatchObject({ details: { cause: 'CROSS_SHOP_OFF', scope: 'all' } });
    expect(problem(computeReturn(input({ branchCode: 'CN01', crossShop: OFF })))).toBeNull();
    expect(otherShopProblem('CN03', '', 'CN03', '', OFF)).toBeNull();
  });
  it('acceptsOtherShop: không luật / bật → nhận; trong danh sách / tắt → không', () => {
    expect([acceptsOtherShop(undefined, 'CN03'), acceptsOtherShop(ON, 'CN03'), acceptsOtherShop(CN03_OFF, 'CN02'), acceptsOtherShop(CN03_OFF, 'CN03'), acceptsOtherShop(OFF, 'CN02')])
      .toEqual([true, true, true, false, false]);
  });
  it('công tắc xét trước MST: tắt mà shop nhận khác MST (CN04) → CROSS_SHOP_OFF; bật mà khác MST → TAX_CODE_DIFFERENT như NT-BH-030', () => {
    expect(problem(computeReturn(input({ branchCode: 'CN04', branchTaxCode: '0100000031', crossShop: OFF })))).toMatchObject({ details: { cause: 'CROSS_SHOP_OFF' } });
    expect(problem(computeReturn(input({ branchCode: 'CN04', branchTaxCode: '0100000031', crossShop: ON })))).toMatchObject({ details: { cause: 'TAX_CODE_DIFFERENT' } });
  });
});

describe('NT-BH-070 T2 — một luật cho trả và đổi hàng', () => {
  it('đổi hàng (đối trừ) ở shop không nhận → chặn như trả', () => {
    const p = problem(computeReturn(input({ branchCode: 'CN03', crossShop: CN03_OFF, exchange: true, draft: { id: 'r2', lines: [{ lineId: 'l2', qty: 1 }], refundMethod: 'doi_tru', reason: 'Đổi size' } })));
    expect(p).toMatchObject({ reason: 'POS_RETURN_OTHER_SHOP', details: { cause: 'CROSS_SHOP_OFF' } });
  });
});

describe('NT-BH-070 — đọc khoá cài đặt BH17', () => {
  const ctxOf = (vals: Record<string, unknown>) => ({ settings: { get: async <T,>(k: string) => vals[k] as T } });
  it('chưa đặt / giá trị lạ → Bật, danh sách trống', async () => {
    expect(await crossShopPolicy(ctxOf({}))).toEqual({ enabled: true, offShops: [] });
    expect(await crossShopPolicy(ctxOf({ [POS_SETTING_KEYS.returnCrossShop]: 'false', [POS_SETTING_KEYS.returnCrossShopOffShops]: 'CN03' }))).toEqual({ enabled: true, offShops: [] });
  });
  it('danh sách: bỏ phần tử không phải mã cửa hàng, bỏ trùng, xếp theo mã; posSettings trả hai khoá mới', async () => {
    expect(parseShopList([' CN03', 'CN01', 'CN03', '', 7, 'CN 02', null])).toEqual(['CN01', 'CN03']);
    const s = await posSettings(ctxOf({ [POS_SETTING_KEYS.returnCrossShop]: false, [POS_SETTING_KEYS.returnCrossShopOffShops]: ['CN03', 'CN02'] }));
    expect(s).toMatchObject({ returnCrossShop: false, returnCrossShopOffShops: ['CN02', 'CN03'] });
    expect(POS_SETTING_KEYS).toMatchObject({ returnCrossShop: 'bizcity.pos.return_cross_shop', returnCrossShopOffShops: 'bizcity.pos.return_cross_shop_off_shops' });
  });
});

// [2026-11-29 05:25 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 H2 / H3: yêu cầu trả / đổi khác shop đã duyệt bỏ qua công tắc (vẫn xét MST); câu kèm tên shop (đóng góp)
describe('NT-BH-070 H2 / H3 — yêu cầu trả / đổi khác shop', () => {
  it('bị chặn → isCrossShopOff, details.approvable; đã duyệt (crossApproved) → lập được 215.000; MST khác vẫn chặn', () => {
    const p = problem(computeReturn(input({ crossShop: OFF })));
    expect(isCrossShopOff(p)).toBe(true);
    expect(p).toMatchObject({ details: { approvable: true } });
    const ok = computeReturn(input({ crossShop: OFF, crossApproved: true }));
    if ('problem' in ok) throw new Error(ok.problem.message);
    expect(ok.refundTotal).toBe(215_000);
    const tax = problem(computeReturn(input({ branchCode: 'CN04', branchTaxCode: '0100000031', crossShop: OFF, crossApproved: true })));
    expect(tax).toMatchObject({ details: { cause: 'TAX_CODE_DIFFERENT' } });
    expect(isCrossShopOff(tax)).toBe(false);
  });
  it('H3: có tên cửa hàng bán gốc → "Đơn mua ở CN01 (Cầu Giấy) — …"; tên trùng mã / trống → chỉ mã', () => {
    const p = problem(computeReturn(input({ crossShop: OFF, order: { status: 'completed', branchCode: 'CN01', businessDate: '2026-11-28', branchTaxCode: MST, branchName: 'Cầu Giấy' } })));
    expect(p!.message.startsWith('Đơn mua ở CN01 (Cầu Giấy) — cửa hàng này không nhận')).toBe(true);
    expect(p).toMatchObject({ details: { orderBranchName: 'Cầu Giấy' } });
    expect(crossShopOffMessage('CN01', 'CN01')).toBe(MSG);
    expect(crossShopOffMessage('CN01', '')).toBe(MSG);
  });
});
