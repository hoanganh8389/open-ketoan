// [2026-12-14 11:32 AM Võ Hoàng] PHASE-047 — S047-11: ca tự kiểm SC-MOD-1 — module import cổng sổ @ketoan/ledger-port là hợp lệ (BIZCITY-LEDGER-INTAKE 1.6.0) (đóng góp)
import type { LedgerQuery } from '@ketoan/ledger-port';
// [2026-12-14 11:50 AM Võ Hoàng] PHASE-047 — S047-12: module import gói hợp đồng @ketoan/contracts là hợp lệ (Q047-7; module làm tròn tiền bằng roundMoney — SC-STD-5) (đóng góp)
import { roundMoney } from '@ketoan/contracts';

export const cauHoiSoDu: LedgerQuery = { to: '2026-12-31', accounts: ['131'], groupBy: 'partner' };
export const tienLamTron = (x: number): number => roundMoney(x);
