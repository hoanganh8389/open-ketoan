// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100: test hàm thuần tặng thừa, dòng giá 0, cảnh báo, nhật ký thay đổi CTKM (đóng góp)
import { describe, expect, it } from 'vitest';
import { evalLinesOf, giftChoiceOf, giftOverMessage, giftOverOf, sentGifts, zeroPriceOf, type CheckLine } from '../api/domain/gift-check.js';
import { checkLinesOfDraft, giftCheckAlerts } from '../api/domain/gift-check-pos.js';
import { diffParams, inPeriod, limitChanges, versionChanges, type RegPolicy } from '../api/domain/promo-change-log.js';
import { mucKiemSoat } from '../web/screens/khuyen-mai/kiem-soat-muc.js';
import { BAO_CAO_BH18, baoCaoDuocXem } from '../web/screens/khuyen-mai/the-bh18.js';

const buy = (sku: string, qty: number, price = 100_000): CheckLine => ({ lineKey: `b-${sku}`, sku, qty, price });
const gift = (sku: string, qty: number, key: string, extra: Partial<CheckLine> = {}): CheckLine => ({ lineKey: `g-${sku}-${key}`, sku, qty, price: 0, isGift: true, policyKey: key, ...extra });

describe('NT-BH-100 D1 — tặng thừa so với Core tính lại', () => {
  const ev = (gifts: { sku: string; qty: number; key: string }[], applied = [...new Set(gifts.map((g) => g.key))]) => ({
    applied: applied.map((key) => ({ policyRef: { key } })), gifts: gifts.map((g) => ({ sku: g.sku, qty: g.qty, policyRef: { key: g.key } })),
  });

  it('mua 2 tặng 1: gửi 2 quà → vượt; gửi 1 → không', () => {
    const over = giftOverOf([buy('SUA', 2), gift('QUA', 2, 'KM1')], ev([{ sku: 'QUA', qty: 1, key: 'KM1' }]));
    expect(over).toEqual([{ key: 'KM1', sku: 'QUA', sent: 2, entitled: 1, why: 'tặng 2, chương trình chỉ cho 1' }]);
    expect(giftOverMessage(over)).toContain('Quà vượt chương trình');
    expect(giftOverOf([buy('SUA', 2), gift('QUA', 1, 'KM1')], ev([{ sku: 'QUA', qty: 1, key: 'KM1' }]))).toEqual([]);
  });

  it('khách chọn N: lựa chọn = mã quà trên đơn; chọn thừa (Core báo chờ chọn kèm lý do) → vượt', () => {
    const lines = [buy('SUA', 3), gift('Q1', 1, 'KMC'), gift('Q2', 1, 'KMC')];
    expect(giftChoiceOf(lines)).toEqual({ KMC: ['Q1', 'Q2'] });
    const over = giftOverOf(lines, { applied: [], gifts: [], pendingChoices: [{ key: 'KMC', choose: 1, options: [{ sku: 'Q1', qty: 1 }, { sku: 'Q2', qty: 1 }], problem: 'chọn 2 món, chỉ được 1' }] });
    expect(over.map((o) => o.sku)).toEqual(['Q1', 'Q2']);
    expect(over[0]!.why).toContain('được chọn 1 món');
  });

  // [2026-12-08 Võ Hoàng] NGHIEM-THU — NT-BH-100: khách lấy ít món hơn số được chọn / sai món / dòng quà SL 0 (đóng góp)
  it('khách chọn N: lấy ít món hơn N (Core báo "phải chọn 2, đang chọn 1") → không vượt, trừ khi SL món đó quá lựa chọn', () => {
    const pc = { key: 'KMC', choose: 2, options: [{ sku: 'Q1', qty: 1 }, { sku: 'Q2', qty: 1 }, { sku: 'Q3', qty: 1 }], problem: 'phải chọn 2 món quà, đang chọn 1' };
    expect(giftOverOf([buy('SUA', 3), gift('Q1', 1, 'KMC')], { applied: [], gifts: [], pendingChoices: [pc] })).toEqual([]);
    expect(giftOverOf([buy('SUA', 3), gift('Q1', 2, 'KMC')], { applied: [], gifts: [], pendingChoices: [pc] }))
      .toEqual([{ key: 'KMC', sku: 'Q1', sent: 2, entitled: 1, why: 'tặng 2, chương trình chỉ cho 1' }]);
  });

  it('khách chọn N: sai món → chỉ món sai bị báo vượt; dòng quà SL 0 không tính là món đã chọn', () => {
    const pc = { key: 'KMC', choose: 1, options: [{ sku: 'Q1', qty: 1 }, { sku: 'Q2', qty: 1 }], problem: 'Q9 không có trong danh sách quà của chương trình' };
    expect(giftOverOf([buy('SUA', 3), gift('Q9', 1, 'KMC')], { applied: [], gifts: [], pendingChoices: [pc] }).map((o) => o.sku)).toEqual(['Q9']);
    expect(giftChoiceOf([buy('SUA', 3), gift('Q1', 0, 'KMC'), gift('Q2', 1, 'KMC')])).toEqual({ KMC: ['Q2'] });
  });

  it('máy bán cũ không gửi lựa chọn: một quà đúng danh sách → Core tính theo mã trên đơn → không vượt', () => {
    const lines = [buy('SUA', 3), gift('Q2', 1, 'KMC')];
    expect(giftOverOf(lines, ev([{ sku: 'Q2', qty: 1, key: 'KMC' }]))).toEqual([]);
  });

  it('chương trình Core không kết luận (bỏ qua vì lý do khác) → không chặn', () => {
    expect(giftOverOf([buy('SUA', 1), gift('QUA', 5, 'KMX')], { applied: [], gifts: [] })).toEqual([]);
  });

  it('quà tay, quà đổi điểm không xét; quà tính theo ĐVT nhỏ nhất, cộng các dòng cùng mã', () => {
    const lines = [buy('SUA', 2), gift('QUA', 1, 'KM1'), gift('QUA', 1, 'KM1', { lineKey: 'g2' }), gift('TAY', 3, '', { policyKey: undefined, manual: true }), gift('LP', 1, '', { policyKey: undefined, loyalty: true })];
    expect([...sentGifts(lines).get('KM1')!]).toEqual([['QUA', 2]]);
    expect(sentGifts(lines).size).toBe(1);
    expect(evalLinesOf(lines)).toEqual([{ lineKey: 'b-SUA', sku: 'SUA', qty: 2, price: 100_000 }]);
  });

  it('dòng đơn máy bán → dòng kiểm: quy ĐVT nhỏ nhất, đánh dấu quà tay / đổi điểm / hàng Nội bộ', () => {
    const lines = checkLinesOfDraft([
      { lineId: 'l1', sku: 'SUA', unitName: 'Thùng', unitRatio: 24, unitQty: 1, clientUnitPrice: 480_000 },
      { lineId: 'g1', sku: 'QUA', unitName: 'Cái', unitQty: 2, clientUnitPrice: 0, isGift: true, policyRef: { key: 'KM1', version: 1, line: 'gift' } },
      { lineId: 'g2', sku: 'TAY', unitName: 'Cái', unitQty: 1, clientUnitPrice: 0, isGift: true, giftKey: 'tay:g2' },
      { lineId: 'n1', sku: 'NB', unitName: 'Cái', unitQty: 1, clientUnitPrice: 0 },
    ] as never, new Map([['NB', { variant: 'internal' }]]));
    expect(lines[0]).toMatchObject({ qty: 24, price: 20_000, isGift: false });
    expect(lines[1]).toMatchObject({ qty: 2, isGift: true, policyKey: 'KM1', manual: false });
    expect(lines[2]).toMatchObject({ manual: true });
    expect(lines[3]).toMatchObject({ internal: true });
  });
});

describe('NT-BH-100 D3 — dòng giá 0 không có chương trình', () => {
  it('dòng bán 0đ, dòng quà không gắn chương trình → cảnh báo; quà CT, quà tay, Nội bộ → không', () => {
    const z = zeroPriceOf([
      { lineKey: 'a', sku: 'A', qty: 1, price: 0 }, { lineKey: 'b', sku: 'B', qty: 1, price: 0, isGift: true },
      gift('C', 1, 'KM1'), { lineKey: 'd', sku: 'D', qty: 1, price: 0, isGift: true, manual: true }, { lineKey: 'e', sku: 'E', qty: 1, price: 0, internal: true },
      { lineKey: 'f', sku: 'F', qty: 1, price: 5_000 },
    ]);
    expect(z).toEqual([{ lineKey: 'a', sku: 'A', qty: 1, why: 'zero-price' }, { lineKey: 'b', sku: 'B', qty: 1, why: 'gift-no-policy' }]);
  });

  it('cảnh báo theo đơn: khoá ổn định theo nguồn, loại gift-over / zero-price; Core không kết luận → không có tặng thừa', () => {
    const d = { orderId: 'o1', code: 'BH1', branch: 'CN01', date: '2026-12-07' };
    const a = giftCheckAlerts('phieu-ban', d, { giftOver: [{ key: 'KM1', sku: 'QUA', sent: 2, entitled: 1, why: 'x' }], zeroPrice: [{ lineKey: 'a', sku: 'A', qty: 1, why: 'zero-price' }] });
    expect(a.map((x) => [x.kind, x.key, x.source])).toEqual([['gift-over', 'gift-over|phieu-ban:o1|KM1|QUA', 'phieu-ban'], ['zero-price', 'zero-price|phieu-ban:o1|a', 'phieu-ban']]);
    expect(giftCheckAlerts('pos', d, { giftOver: null, zeroPrice: [] })).toEqual([]);
  });
});

describe('NT-BH-100 D4 — nhật ký thay đổi CTKM', () => {
  it('so nội dung hai bản: trường đổi cũ → mới, ngày dd/mm/yyyy, mảng mã không theo thứ tự', () => {
    const c = diffParams({ name: 'Mua 2 tặng 1', validTo: '2026-12-31', buy: { items: [{ sku: 'SUA', qty: 2 }] }, branchCodes: ['CN02', 'CN01'] },
      { name: 'Mua 3 tặng 1', validTo: '2027-01-15', buy: { items: [{ sku: 'SUA', qty: 3 }] }, branchCodes: ['CN01', 'CN02'] });
    expect(c.map((x) => [x.label, x.from, x.to])).toEqual([
      ['Hàng mua › Mặt hàng 1 › Số lượng', '2', '3'], ['Tên', 'Mua 2 tặng 1', 'Mua 3 tặng 1'], ['Đến ngày', '31/12/2026', '15/01/2027'],
    ]);
  });

  const reg: RegPolicy[] = [{
    policyId: 'pos.promo:KM1', policyKey: 'KM1', ruleContract: 'sale.promo.buy_x_get_y@2', versions: [
      { version: 1, effectiveFrom: '2026-12-01', effectiveTo: '2026-12-09', status: 'retired', scope: {}, publishedBy: 'u1', publishedAt: '2026-11-30T03:00:00Z', reason: null, applied: 12 },
      { version: 2, effectiveFrom: '2026-12-10', effectiveTo: null, status: 'published', scope: {}, publishedBy: 'u2', publishedAt: '2026-12-09T09:30:00Z', reason: 'đổi tỉ lệ', applied: 3 },
      { version: 3, effectiveFrom: '2026-12-20', effectiveTo: '2026-12-19', status: 'published', scope: {}, publishedBy: 'u2', publishedAt: '2026-12-20T01:00:00Z', reason: 'Ngừng khuyến mại', applied: 0 },
    ],
  }, {
    policyId: 'pos.promo:KM2', policyKey: 'KM2', ruleContract: 'sale.promo.price_lines@2', versions: [
      { version: 1, effectiveFrom: '2026-12-15', effectiveTo: null, status: 'published', scope: {}, publishedBy: 'u1', publishedAt: '2026-12-01T01:00:00Z', reason: null, applied: 0 },
      { version: 2, effectiveFrom: '2026-12-15', effectiveTo: null, status: 'published', scope: {}, publishedBy: 'u1', publishedAt: '2026-12-02T01:00:00Z', reason: 'sửa trước ngày chạy', applied: 0 },
    ],
  }];
  const params: Record<string, unknown> = { 'KM1@1': { name: 'KM 1', buy: { qty: 2 } }, 'KM1@2': { name: 'KM 1', buy: { qty: 3 } }, 'KM1@3': { name: 'KM 1', buy: { qty: 3 }, validTo: '2026-12-19' } };

  it('chỉ lần đổi chương trình ĐÃ CHẠY; bản mới / dừng; số chứng từ chạy bản cũ; người theo tên', () => {
    const rows = versionChanges(reg, (k, v) => params[`${k}@${v}`] ?? null, () => 'KM 1', (a) => (a === 'u2' ? 'Khánh' : a ?? ''));
    expect(rows.map((r) => [r.key, r.type, r.fromVersion, r.toVersion, r.oldApplied, r.who, r.at])).toEqual([
      ['KM1', 'version', 1, 2, 12, 'Khánh', '2026-12-09 16:30'],
      ['KM1', 'stop', 2, 3, 3, 'Khánh', '2026-12-20 08:00'],
    ]);
    expect(rows[0]!.changes.find((c) => c.field === 'buy.qty')).toMatchObject({ from: '2', to: '3' });
  });

  it('sửa hạn mức / ngân sách: cũ → mới; lọc kỳ, mới nhất trước', () => {
    const lim = limitChanges([{ key: 'KM1', source: 'edit', old: { giftMax: 100 }, new: { giftMax: 80 }, note: 'Hạn mức SL quà: 100 → 80', actor: 'u3', actorName: 'Lan', at: '2026-12-11T02:00:00Z' }], () => 'KM 1');
    expect(lim[0]).toMatchObject({ type: 'limit', who: 'Lan', changes: [{ label: 'Hạn mức SL quà', from: '100', to: '80' }] });
    const rows = versionChanges(reg, (k, v) => params[`${k}@${v}`] ?? null, () => '', (a) => a ?? '');
    expect(inPeriod([...rows, ...lim], '2026-12-01', '2026-12-15').map((r) => r.type)).toEqual(['limit', 'version']);
  });
});

describe('NT-BH-100 — BH18 Tổng quan có mục Tặng thừa / Dòng giá 0; Báo cáo có Nhật ký thay đổi CTKM', () => {
  it('mục kiểm soát mới, số từ summary', () => {
    const list = mucKiemSoat({ giftOver: 2, zeroPrice: 1 }, { expiryDays: 3, canCost: false });
    expect(list.find((m) => m.key === 'gift-over')).toMatchObject({ count: 2, tone: 'bad', view: 'gift-over' });
    expect(list.find((m) => m.key === 'zero-price')).toMatchObject({ count: 1, tone: 'warn', view: 'zero-price' });
  });
  it('báo cáo mới theo quyền kiểm soát', () => {
    expect(BAO_CAO_BH18.map((b) => b.key)).toContain('nhat-ky-ctkm');
    expect(baoCaoDuocXem((p) => p === 'pos:promo-control').map((b) => b.key)).toEqual(['nhat-ky-ctkm']);
  });
});
