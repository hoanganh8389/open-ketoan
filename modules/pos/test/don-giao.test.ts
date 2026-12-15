// [2026-11-30 09:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: test hàm đơn giao máy bán (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  daysInStatus, deliveryDraftSchema, deliveryProblem, isStale, parseFeeSku, parseStaleDays, priceCheckedLines, shipFeeLines, stepProblem, vouchersWithoutShip, withoutShip,
} from '../api/domain/delivery.js';
import { staleBefore } from '../api/delivery.js';

const delivery = { receiver: 'Chị Lan', phone: '0901234567', address: '12 Lý Thường Kiệt, Hà Nội', fee: 30_000 };
const lines = [
  { lineId: 'l1', sku: 'SUA400', unitQty: 2, clientUnitPrice: 324_000 },
  { lineId: 'ship', sku: 'PHISHIP', unitQty: 1, clientUnitPrice: 30_000 },
];

describe('NT-BH-073 — đơn giao máy bán (hàm)', () => {
  it('thông tin giao: thiếu người nhận / SĐT sai / phí âm bị từ chối', () => {
    expect(deliveryDraftSchema.safeParse(delivery).success).toBe(true);
    expect(deliveryDraftSchema.safeParse({ ...delivery, receiver: ' ' }).success).toBe(false);
    expect(deliveryDraftSchema.safeParse({ ...delivery, phone: '12345' }).success).toBe(false);
    expect(deliveryDraftSchema.safeParse({ ...delivery, fee: -1 }).success).toBe(false);
    expect(deliveryDraftSchema.safeParse({ ...delivery, fee: 1.5 }).success).toBe(false);
  });

  it('dòng phí ship: chỉ khi đơn có giao; bỏ khỏi kiểm bảng giá', () => {
    expect(shipFeeLines({ delivery, lines }, 'PHISHIP').map((l) => l.lineId)).toEqual(['ship']);
    expect(shipFeeLines({ lines }, 'PHISHIP')).toEqual([]);
    expect(priceCheckedLines({ delivery, lines }, 'PHISHIP').map((l) => l.lineId)).toEqual(['l1']);
    expect(priceCheckedLines({ lines }, 'PHISHIP').map((l) => l.lineId)).toEqual(['l1', 'ship']);
  });

  it('kiểm đơn giao: đúng phí → được; chưa khai mã / lệch phí / đổi hàng → từ chối', () => {
    expect(deliveryProblem({ delivery, lines }, 'PHISHIP')).toBeNull();
    expect(deliveryProblem({ delivery, lines }, '')).toMatchObject({ reason: 'PHIEU_BAN_NO_SHIP_FEE_ITEM', details: { fee: 30_000 } });
    expect(deliveryProblem({ delivery: { ...delivery, fee: 25_000 }, lines }, 'PHISHIP')).toMatchObject({ kind: 'conflict', reason: 'POS_PRICE_CHANGED', details: { fee: 25_000, shipLines: 30_000 } });
    expect(deliveryProblem({ delivery, lines: [lines[0]!] }, 'PHISHIP')).toMatchObject({ reason: 'POS_PRICE_CHANGED' });
    expect(deliveryProblem({ delivery: { ...delivery, fee: 0 }, lines: [lines[0]!] }, '')).toBeNull();
    expect(deliveryProblem({ delivery, lines }, 'PHISHIP', { exchange: true })).toMatchObject({ reason: 'POS_NOT_SUPPORTED_YET' });
    // NT-BH-108 (chốt 10/12): bật bán ghi nợ thì đổi hàng kèm giao được
    expect(deliveryProblem({ delivery, lines }, 'PHISHIP', { exchange: true, exchangeDelivery: true })).toBeNull();
    expect(deliveryProblem({ lines }, '')).toBeNull();
  });

  it('bước trạng thái: Chờ lấy → Đang giao → Đã giao | Không thành; bước cuối không đổi', () => {
    expect(stepProblem('waiting', 'shipping')).toBeNull();
    expect(stepProblem('waiting', 'failed')).toBeNull();
    expect(stepProblem('shipping', 'delivered')).toBeNull();
    expect(stepProblem('shipping', 'failed')).toBeNull();
    expect(stepProblem('waiting', 'delivered')).toMatch(/Không chuyển được từ "Chờ lấy hàng" sang "Đã giao"/);
    expect(stepProblem('delivered', 'failed')).toMatch(/bước cuối "Đã giao"/);
    expect(stepProblem('failed', 'shipping')).toMatch(/bước cuối "Không thành"/);
  });

  it('ngày treo: theo ngày lịch Việt Nam; treo khi quá N ngày và còn Chờ lấy / Đang giao', () => {
    // 2026-11-24 18:00 UTC = 25/11 01:00 giờ Việt Nam.
    expect(daysInStatus('2026-11-24T18:00:00Z', '2026-11-30')).toBe(5);
    expect(daysInStatus('2026-11-24T16:00:00Z', '2026-11-30')).toBe(6);
    expect(isStale('waiting', 6, 5)).toBe(true);
    expect(isStale('shipping', 5, 5)).toBe(false);
    expect(isStale('delivered', 30, 5)).toBe(false);
    expect(staleBefore('2026-11-30', 5)).toBe('2026-11-25');
  });

  it('đọc khoá: N lạ → 5; mã phí ship lạ → trống', () => {
    expect(parseStaleDays(7)).toBe(7);
    for (const v of [0, 99, '7', null, 2.5]) expect(parseStaleDays(v)).toBe(5);
    expect(parseFeeSku(' PHISHIP ')).toBe('PHISHIP');
    for (const v of ['', 'A B', 5, null]) expect(parseFeeSku(v)).toBe('');
  });
  // [2026-11-30 11:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-073 (Hoàng chốt 30/11 câu 3): phí ship không vào ngưỡng voucher / điểm, không bị trừ voucher (đóng góp)
  it('chốt 30/11 câu 3: đơn hỏi voucher / điểm bỏ dòng phí ship; voucher chỉ trừ trên hàng', () => {
    const base = { total: 678_000, lines: [{ draft: { lineId: 'l1' }, money: { gross: 648_000 } }, { draft: { lineId: 'ship' }, money: { gross: 30_000 } }] };
    expect(withoutShip(base, { delivery, lines }, 'PHISHIP')).toMatchObject({ total: 648_000, lines: [{ draft: { lineId: 'l1' } }] });
    expect(withoutShip(base, { lines }, 'PHISHIP')).toBe(base);
    expect(withoutShip({ problem: { kind: 'validation', reason: 'X', message: 'x' } } as never, { delivery, lines }, 'PHISHIP')).toHaveProperty('problem');
    const v = [{ code: 'A', applicableSkus: null }, { code: 'B', applicableSkus: ['SUA400', 'PHISHIP'] }];
    expect(vouchersWithoutShip(v, { delivery, lines }, 'PHISHIP').map((x) => x.applicableSkus)).toEqual([['SUA400'], ['SUA400']]);
    expect(vouchersWithoutShip(v, { lines }, 'PHISHIP')).toEqual(v);
  });
});
