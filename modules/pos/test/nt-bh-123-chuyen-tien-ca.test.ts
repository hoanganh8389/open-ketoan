// [2026-12-14 09:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: két phải có của ca trừ tiền mặt mang đi bằng phiếu chuyển tiền (đóng góp)
import { describe, expect, it } from 'vitest';
import { shiftNumbers, shiftTransfers, type TransferSnap } from '../api/domain/shifts.js';

const t = (docNo: string, amount: number, p: Partial<TransferSnap> = {}): TransferSnap => ({
  docNo, branchCode: 'CN01', toBranchCode: 'CN01', fromMethodCode: 'TM', fromBankCode: null, toMethodCode: 'TM', toBankCode: 'VCB01', amount, ...p,
});
const sale = (code: string, total: number) => ({ code, status: 'completed', total, createdAt: '2026-12-14T03:00:00Z', payment: { mode: 'cash' } });

describe('NT-BH-123 — két phải có trừ phiếu chuyển tiền trong ca', () => {
  it('ví dụ TGS: tối qua còn 5.000.000 trong két, sáng nộp ngân hàng 5.000.000, bán tiền mặt 1.200.000 → phải có 1.200.000', () => {
    const n = shiftNumbers({
      openingCash: 5_000_000, cashCode: 'TM', returns: [{ refundMethod: 'TM', refundTotal: 200_000 }], branchCode: 'CN01',
      orders: [sale('HD1', 700_000), sale('HD2', 700_000)], transfers: [t('CT1', 5_000_000)],
    });
    expect(n.cashSales).toBe(1_400_000);
    expect(n.cashTransferOut).toBe(5_000_000);
    expect(n.cashTransferIn).toBe(0);
    expect(n.expectedCash).toBe(5_000_000 + 1_400_000 - 200_000 - 5_000_000);
    expect(n.cashTransfers).toEqual([{ docNo: 'CT1', amount: -5_000_000, toBranchCode: 'CN01', toBankCode: 'VCB01' }]);
  });

  it('không có phiếu chuyển tiền → công thức cũ (đầu ca + bán − hoàn)', () => {
    const n = shiftNumbers({ openingCash: 1_000_000, cashCode: 'TM', returns: [], orders: [sale('HD1', 300_000)], branchCode: 'CN01' });
    expect(n.expectedCash).toBe(1_300_000);
    expect(n.cashTransfers).toEqual([]);
  });

  it('chuyển tiền mặt sang chi nhánh khác → ra khỏi két; chi nhánh khác chuyển tới không tự vào két', () => {
    const r = shiftTransfers('CN01', [
      t('CT1', 2_000_000, { toBranchCode: 'CN02', toBankCode: null }),
      t('CT2', 3_000_000, { branchCode: 'CN02', toBranchCode: 'CN01', toBankCode: null }),
    ], 'TM');
    expect(r).toEqual({ cashTransferOut: 2_000_000, cashTransferIn: 0, cashTransfers: [{ docNo: 'CT1', amount: -2_000_000, toBranchCode: 'CN02', toBankCode: null }] });
  });

  it('rút ngân hàng về két trong chi nhánh → cộng vào két; chuyển khoản → chuyển khoản không đụng két; tiền mặt → tiền mặt bù nhau', () => {
    const r = shiftTransfers('CN01', [
      t('CT1', 1_000_000, { fromMethodCode: 'CK', fromBankCode: 'VCB01', toBankCode: null }),
      t('CT2', 4_000_000, { fromMethodCode: 'CK', fromBankCode: 'VCB01', toMethodCode: 'CK', toBankCode: 'TCB01' }),
      t('CT3', 500_000, { toBankCode: null }),
    ], 'TM');
    expect(r.cashTransferIn).toBe(1_000_000 + 500_000);
    expect(r.cashTransferOut).toBe(500_000);
    expect(r.cashTransfers).toEqual([{ docNo: 'CT1', amount: 1_000_000, toBranchCode: 'CN01', toBankCode: null }]);
  });

  it('đột biến: bỏ trừ chuyển tiền thì ví dụ TGS báo thiếu 5.000.000 — test phải bắt được', () => {
    const n = shiftNumbers({ openingCash: 5_000_000, cashCode: 'TM', returns: [], branchCode: 'CN01', orders: [], transfers: [t('CT1', 5_000_000)] });
    const counted = 0;
    expect(counted - n.expectedCash).toBe(0);
    expect(counted - (n.expectedCash + n.cashTransferOut)).toBe(-5_000_000);
  });
});
