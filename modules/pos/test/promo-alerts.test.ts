// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092: hàm thuần cảnh báo khuyến mại — khoá, đợt, tự đóng, chuyển trạng thái, phạm vi cửa hàng (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  AUTO_NOTE, alertKey, canHandleIn, canSee, orderAlertsOf, programAlertsOf, syncPlan, transition, type AlertCandidate,
} from '../api/domain/promo-alerts.js';
import type { CtlOrder, CtlPolicy } from '../api/domain/promo-control.js';

const pol = (key: string, o: Partial<CtlPolicy> = {}): CtlPolicy => ({
  key, name: `CT ${key}`, contract: 'sale.promo.price_lines@2', params: { lines: [{ sku: 'SUA1' }] }, branchCodes: [], from: '2026-12-01', to: '2026-12-31', ...o,
});
const order = (o: Partial<CtlOrder> = {}): CtlOrder => ({
  orderId: 'o1', code: 'CN01BT10001', branch: 'CN01', date: '2026-12-04', cashier: 'Lan',
  lines: [{ sku: 'BANH', unitQty: 1, clientUnitPrice: 50_000, policyRef: { key: 'A' }, promoDiscount: 5_000 }], ...o,
});
const at = (...ps: CtlPolicy[]) => (_d: string, key: string) => ps.find((p) => p.key === key);

describe('NT-BH-092 E1 / E6 — cảnh báo theo đơn, khoá ổn định', () => {
  it('đơn bán mã ngoài phạm vi → một cảnh báo sku, khoá loại|đơn|CT|mã; tính lại ra cùng khoá', () => {
    const a = orderAlertsOf(order(), at(pol('A')));
    expect(a.map((x) => [x.kind, x.key, x.scope, x.branches])).toEqual([['sku', 'sku|pos:o1|A|BANH', 'order', ['CN01']]]);
    expect(orderAlertsOf(order(), at(pol('A'))).map((x) => x.key)).toEqual(a.map((x) => x.key));
  });
  it('giảm tay, quà tay, tặng thiếu, vượt khi mất mạng — mỗi loại một khoá; quà tay không mang giá vốn', () => {
    const o = order({
      lines: [
        { lineId: 'l1', sku: 'SUA1', unitQty: 1, clientUnitPrice: 100_000, manualDiscount: { kind: 'amount', value: 10_000 }, manualReason: 'khách quen' },
        { lineId: 'g1', sku: 'BINH', unitQty: 1, clientUnitPrice: 150_000, isGift: true, giftKey: 'tay:g1', manualReason: 'khai trương' },
      ],
      gifts: [{ policyKey: 'A', sku: 'QUA', entitled: 2, given: 1, reason: 'hết quà' }],
    });
    const a = orderAlertsOf(o, at(pol('A')), { offlineOver: ['A', 'A'] });
    expect(a.map((x) => x.key).sort()).toEqual(['gift-short|pos:o1|A|QUA', 'manual-discount|pos:o1|l1', 'manual-gift|pos:o1|g1', 'offline-over|pos:o1|A'].sort());
    expect(JSON.stringify(a)).not.toMatch(/cost/i);
  });
  it('không đọc được sổ chính sách → chỉ phần không cần chính sách (không báo nhầm "không có bản hiệu lực")', () => {
    const o = order({ lines: [...order().lines, { lineId: 'l2', sku: 'SUA1', unitQty: 1, clientUnitPrice: 100_000, manualDiscount: { kind: 'percent', value: 5 } }] });
    expect(orderAlertsOf(o, undefined).map((x) => x.kind)).toEqual(['manual-discount']);
  });
  it('phiếu BH10: khoá phieu-ban:<phiếu>, không xét giảm tay / quà tay', () => {
    const a = orderAlertsOf(order({ orderId: 'pb1', code: 'PB001', branch: 'CN02' }), at(pol('A', { branchCodes: ['CN01'] })), { source: 'phieu-ban' });
    expect(a.map((x) => [x.kind, x.key, x.source])).toEqual([
      ['branch', 'branch|phieu-ban:pb1|A|', 'phieu-ban'], ['sku', 'sku|phieu-ban:pb1|A|BANH', 'phieu-ban'],
    ]);
  });
});

const quota = (level: 'near' | 'out', used = 85): AlertCandidate => programAlertsOf(
  { expiring: [], quotas: [{ key: 'KM-Q', name: 'Q', branch: 'CN01', level, used, quota: 100 }], limits: [], budgets: [] }, () => [],
)[0]!;

describe('NT-BH-092 E5 — cảnh báo theo chương trình: đợt, tự đóng', () => {
  it('khoá gồm mức; dòng cả chương trình lấy phạm vi cửa hàng của chương trình; ngân sách "trong mức" không báo', () => {
    const a = programAlertsOf({
      expiring: [{ key: 'KM-E', name: 'E', branches: ['CN01'] }],
      quotas: [], limits: [{ key: 'KM-L', name: 'L', kind: 'gift', branch: '', level: 'out' }],
      budgets: [{ key: 'KM-B', name: 'B', level: 'near' }, { key: 'KM-C', name: 'C', level: null }],
    }, (k) => (k === 'KM-L' ? ['CN01', 'CN02'] : []));
    expect(a.map((x) => [x.kind, x.key, x.branches])).toEqual([
      ['expiring', 'expiring|KM-E', ['CN01']], ['limit', 'limit|KM-L|gift|@tong|out', ['CN01', 'CN02']], ['budget', 'budget|KM-B|near', []],
    ]);
    expect(quota('near').key).toBe(alertKey.quota({ key: 'KM-Q', branch: 'CN01', level: 'near' }));
  });
  it('85 % lần đầu → thêm mới; mở lại vẫn 85 % → không thêm, cập nhật số', () => {
    expect(syncPlan([], [quota('near')], ['quota'])).toEqual({ insert: [quota('near')], refresh: [], autoClose: [], clear: [] });
    const p = syncPlan([{ id: 7, key: quota('near').key, kind: 'quota', status: 'seen' }], [quota('near', 90)], ['quota']);
    expect(p).toEqual({ insert: [], refresh: [{ id: 7, detail: quota('near', 90).detail }], autoClose: [], clear: [] });
  });
  it('nâng hạn mức còn 43 % → đợt đang mở tự đóng; lại ≥ 80 % → dòng mới', () => {
    const live = [{ id: 7, key: quota('near').key, kind: 'quota' as const, status: 'new' as const }];
    expect(syncPlan(live, [], ['quota'])).toEqual({ insert: [], refresh: [], autoClose: [7], clear: [] });
    // Sau khi tự đóng, đợt đã kết thúc (không còn trong danh sách đợt chưa kết thúc) → điều kiện quay lại = thêm mới.
    expect(syncPlan([], [quota('near')], ['quota']).insert).toHaveLength(1);
    expect(AUTO_NOTE).toBe('Hết điều kiện');
  });
  it('người dùng đã xử lý mà điều kiện còn → không sinh lại; điều kiện hết → chỉ kết thúc đợt', () => {
    const live = [{ id: 8, key: quota('near').key, kind: 'quota' as const, status: 'done' as const }];
    expect(syncPlan(live, [quota('near')], ['quota']).insert).toEqual([]);
    expect(syncPlan(live, [], ['quota'])).toEqual({ insert: [], refresh: [], autoClose: [], clear: [8] });
  });
  it('sắp hết → đã hết: mức cũ tự đóng, mức mới thêm', () => {
    const live = [{ id: 7, key: quota('near').key, kind: 'quota' as const, status: 'seen' as const }];
    const p = syncPlan(live, [quota('out', 100)], ['quota']);
    expect([p.autoClose, p.insert.map((x) => x.key)]).toEqual([[7], ['quota|KM-Q|CN01|out']]);
  });
  it('loại không tính ở lần này (ngân sách khi người mở không xem được giá vốn) → không đóng, không thêm', () => {
    const live = [{ id: 9, key: 'budget|KM-B|near', kind: 'budget' as const, status: 'new' as const }];
    expect(syncPlan(live, [], ['expiring', 'quota', 'limit'])).toEqual({ insert: [], refresh: [], autoClose: [], clear: [] });
  });
});

describe('NT-BH-092 E2 — chuyển trạng thái', () => {
  it('Mới → Đã xem; đã xem / đã đóng → Đã xem không đổi', () => {
    expect(transition('new', 'seen', undefined)).toEqual({ ok: true, changed: true, note: null });
    expect(transition('seen', 'seen', undefined)).toEqual({ ok: true, changed: false, note: null });
    expect(transition('done', 'seen', undefined)).toEqual({ ok: true, changed: false, note: null });
  });
  it('Đã xử lý / Bỏ qua bắt ghi chú', () => {
    expect(transition('seen', 'done', '  ')).toMatchObject({ ok: false, field: 'note' });
    expect(transition('new', 'ignored', undefined)).toMatchObject({ ok: false, field: 'note' });
    expect(transition('seen', 'done', ' shop nhầm, đã nhắc ')).toEqual({ ok: true, changed: true, note: 'shop nhầm, đã nhắc' });
    expect(transition('new', 'ignored', 'không cần')).toEqual({ ok: true, changed: true, note: 'không cần' });
  });
  it('đã đóng → không đổi được nữa', () => {
    expect(transition('done', 'ignored', 'x')).toMatchObject({ ok: false, field: 'status' });
    expect(transition('ignored', 'done', 'x')).toMatchObject({ ok: false, field: 'status' });
  });
});

describe('NT-BH-092 E4 — phạm vi cửa hàng', () => {
  it('thấy: không giới hạn / cả chuỗi / có cửa hàng mình', () => {
    expect(canSee(['CN02'], null)).toBe(true);
    expect(canSee([], ['CN01'])).toBe(true);
    expect(canSee(['CN01', 'CN02'], ['CN01'])).toBe(true);
    expect(canSee(['CN02'], ['CN01'])).toBe(false);
  });
  it('xử lý: không giới hạn, hoặc cảnh báo nằm trọn trong cửa hàng mình', () => {
    expect(canHandleIn([], null)).toBe(true);
    expect(canHandleIn(['CN01'], ['CN01'])).toBe(true);
    expect(canHandleIn([], ['CN01'])).toBe(false);
    expect(canHandleIn(['CN01', 'CN02'], ['CN01'])).toBe(false);
  });
});
