// [2026-11-30 02:23 PM Võ Hoàng] NGHIEM-THU — NT-BH-074: phiếu trả ghi kèm tiền dòng phí ship (đóng góp)
import { describe, expect, it } from 'vitest';
import { shipFeeRefundOf } from '../api/domain/delivery.js';

const giao = { delivery: { receiver: 'Chị Lan', fee: 30_000, feeSku: 'PHISHIP' } };
const hang = { sku: 'SUA400', isGift: false, refundNet: 300_000, refundTax: 24_000 };
const ship = { sku: 'PHISHIP', isGift: false, refundNet: 27_778, refundTax: 2_222 };

describe('NT-BH-074 — tiền dòng phí ship của phiếu trả', () => {
  it('phiếu có dòng phí ship → shipFeeRefund = tiền dòng phí ship gồm thuế', () => {
    expect(shipFeeRefundOf(giao, [hang, ship])).toEqual({ shipFeeRefund: 30_000 });
    expect(shipFeeRefundOf(giao, [ship])).toEqual({ shipFeeRefund: 30_000 });
  });
  it('phiếu chỉ có hàng / dòng quà mang mã phí ship / đơn không giao / đơn giao chưa khai mã → không có trường', () => {
    expect(shipFeeRefundOf(giao, [hang])).toEqual({});
    expect(shipFeeRefundOf(giao, [{ ...ship, isGift: true }])).toEqual({});
    expect(shipFeeRefundOf({ lines: [] }, [hang, ship])).toEqual({});
    expect(shipFeeRefundOf({ delivery: { fee: 0 } }, [hang])).toEqual({});
    expect(shipFeeRefundOf(null, [ship])).toEqual({});
  });
});
