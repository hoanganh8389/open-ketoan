/**
 * Số liệu ca bán và tổng quan bán hàng (phiếu NT-BH-007) — hàm thuần trên bản chụp đơn / phiếu trả của module, không đọc CSDL.
 * Tiền theo hình thức: đơn "tiền mặt" (mode cash) = tổng đơn vào hình thức tiền mặt (đã trừ thối); đơn nhiều hình thức lấy từng
 * phần; phần đối trừ (đổi hàng) không phải tiền thu nên không tính.
 */
import { roundMoney } from '@bizcity/module-sdk';
import { isOffsetMethod, paymentKind } from './order.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: đơn không mang kênh / "tai_quay" gộp vào kênh mặc định (Gần shop) (đóng góp)
import { channelKey } from './channels.js';

export type OrderSnap = {
  code: string; status: string; total: number; createdAt: string; saleSource?: string;
  payment: { mode: string; parts?: { method: string; amount: number }[] };
  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: phần khách nợ lại — không phải tiền thu (đóng góp)
  debt?: { amount: number };
  // [2026-12-11 12:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-111: tiền ship thu hộ — tiền thu thật (vào két nếu tiền mặt), không vào tổng đơn (đóng góp)
  shipCollect?: { amount: number; /** NT-BH-137: phần ship khách nợ (nằm trong debt, chưa vào két). */ debt?: number };
  lines?: { sku: string; name: string; unitQty: number; unitRatio?: number; amount: number; taxAmount: number }[];
};
// [2026-11-30 03:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-075 T6: trả hàng theo kênh (kênh của đơn gốc) + thuần theo kênh cho khối "Theo kênh" máy bán (đóng góp)
/** Phiếu trả; `saleSource` = kênh của đơn gốc (có thì cộng vào trả hàng theo kênh). */
export type ReturnSnap = { refundMethod: string; refundTotal: number; saleSource?: string };
export type MethodAmount = { method: string; name: string; amount: number };

export function orderPayments(o: Pick<OrderSnap, 'payment' | 'total' | 'debt' | 'shipCollect'>, cashCode: string, qrCode = 'QR'): MethodAmount[] {
  if (o.payment.mode === 'split') {
    return (o.payment.parts ?? []).filter((p) => !isOffsetMethod(p.method) && p.amount > 0).map((p) => ({ method: p.method, name: p.method, amount: p.amount }));
  }
  if (o.payment.mode === 'cash') { const paid = o.total + (o.shipCollect?.amount ?? 0) - (o.debt?.amount ?? 0); return paid > 0 ? [{ method: cashCode, name: cashCode, amount: paid }] : []; }
  if (o.payment.mode === 'qr') return o.total > 0 ? [{ method: qrCode, name: qrCode, amount: o.total }] : [];
  return o.total > 0 ? [{ method: o.payment.mode, name: o.payment.mode, amount: o.total }] : [];
}

const addTo = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
const sorted = (m: Map<string, number>, names: Record<string, string> = {}): MethodAmount[] =>
  [...m].map(([method, amount]) => ({ method, name: names[method] ?? method, amount })).sort((a, b) => b.amount - a.amount || a.method.localeCompare(b.method));

export type ShiftNumbers = {
  orderCount: number; total: number; byPayment: MethodAmount[]; cashSales: number; returnCount: number; cashRefunds: number; expectedCash: number;
  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: Ghi nợ = phần nợ của đơn trong ca (không vào két); Thu nợ = tiền thu nợ tại quầy trong ca (tiền mặt vào két) (đóng góp)
  debtSales: number; debtOrderCount: number; debtCollected: MethodAmount[]; cashDebtCollected: number;
  /** NT-BH-111: tiền ship thu hộ trong ca (đã nằm trong byPayment / két theo hình thức; không vào doanh thu ca). */
  shipCollected: number;
  // [2026-12-14 09:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: phiếu chuyển tiền lập trong ca — tiền mặt mang ra khỏi két (nộp ngân hàng / chuyển chi nhánh) trừ két phải có (đóng góp)
  /** NT-BH-123: tiền mặt ra khỏi két bằng phiếu chuyển tiền trong ca (đã trừ ở expectedCash). */
  cashTransferOut: number;
  /** NT-BH-123: tiền mặt vào két bằng phiếu chuyển tiền trong chi nhánh (vd rút ngân hàng về két) trong ca (đã cộng ở expectedCash). */
  cashTransferIn: number;
  /** NT-BH-123: từng phiếu chuyển tiền làm đổi két trong ca; amount âm = ra khỏi két. */
  cashTransfers: { docNo: string; amount: number; toBranchCode: string | null; toBankCode: string | null }[];
  blockers: { kind: 'awaiting_payment'; ref: string; message: string }[];
};

/**
 * NT-BH-123: phiếu chuyển tiền (khung nhìn bizcity_read.cash_transfers, đã lọc trong giờ ca + đã ghi sổ). `branchCode` = chi nhánh chuyển;
 * `toBranchCode` vắng = cùng chi nhánh.
 */
export type TransferSnap = {
  docNo: string; branchCode: string; toBranchCode: string | null; fromMethodCode: string; fromBankCode: string | null;
  toMethodCode: string; toBankCode: string | null; amount: number;
};

/**
 * Phiếu chuyển tiền làm đổi tiền mặt trong két của chi nhánh `branch` (NT-BH-123, Hoàng chốt 14/12):
 *   - RA khỏi két: chi nhánh chuyển = `branch`, chuyển từ hình thức tiền mặt (không từ tài khoản ngân hàng) — vd mang tiền đi nộp ngân hàng.
 *   - VÀO két: chuyển TRONG chi nhánh (chi nhánh nhận = `branch`) vào hình thức tiền mặt — vd rút ngân hàng về két. Tiền chi nhánh khác
 *     chuyển tới không tính (kế toán xác nhận đã nhận mới vào sổ nơi nhận; tiền không tự vào két quầy).
 *   - Tiền mặt → tiền mặt cùng chi nhánh: ra và vào bù nhau = 0.
 */
export function shiftTransfers(branch: string, transfers: readonly TransferSnap[], cashCode: string) {
  const isCash = (m: string) => paymentKind(m) === 'cash' || m === cashCode;
  let out = 0, inn = 0;
  const list: ShiftNumbers['cashTransfers'] = [];
  for (const t of transfers) {
    const amount = Math.abs(t.amount);
    const o = t.branchCode === branch && !t.fromBankCode && isCash(t.fromMethodCode) ? amount : 0;
    const i = t.branchCode === branch && (t.toBranchCode ?? branch) === branch && !t.toBankCode && isCash(t.toMethodCode) ? amount : 0;
    if (!o && !i) continue;
    out += o; inn += i;
    if (i - o !== 0) list.push({ docNo: t.docNo, amount: roundMoney(i - o), toBranchCode: t.toBranchCode, toBankCode: t.toBankCode });
  }
  return { cashTransferOut: roundMoney(out), cashTransferIn: roundMoney(inn), cashTransfers: list };
}

/** Số liệu ca: chỉ đơn hoàn tất tính doanh thu; đơn chờ trả tiền là việc dở chặn chốt ca thường. */
export function shiftNumbers(input: {
  openingCash: number; orders: readonly OrderSnap[]; returns: readonly ReturnSnap[]; cashCode: string; methodNames?: Record<string, string>;
  collections?: readonly { method: string; amount: number }[]; branchCode?: string; transfers?: readonly TransferSnap[];
}): ShiftNumbers {
  const done = input.orders.filter((o) => o.status === 'completed');
  const by = new Map<string, number>();
  for (const o of done) for (const p of orderPayments(o, input.cashCode)) addTo(by, p.method, p.amount);
  const cashSales = [...by].filter(([m]) => paymentKind(m) === 'cash' || m === input.cashCode).reduce((s, [, v]) => s + v, 0);
  const cashRefunds = input.returns.filter((r) => paymentKind(r.refundMethod) === 'cash' || r.refundMethod === input.cashCode).reduce((s, r) => s + r.refundTotal, 0);
  const indebted = done.filter((o) => (o.debt?.amount ?? 0) > 0);
  const coll = new Map<string, number>();
  for (const c of input.collections ?? []) if (c.amount > 0) addTo(coll, c.method, c.amount);
  const cashDebtCollected = [...coll].filter(([m]) => paymentKind(m) === 'cash' || m === input.cashCode).reduce((s, [, v]) => s + v, 0);
  const tr = shiftTransfers(input.branchCode ?? '', input.transfers ?? [], input.cashCode);
  return {
    orderCount: done.length,
    total: done.reduce((s, o) => s + o.total, 0),
    byPayment: sorted(by, input.methodNames),
    cashSales,
    returnCount: input.returns.length,
    cashRefunds,
    // NT-BH-123: két phải có = đầu ca + bán tiền mặt + thu nợ tiền mặt − hoàn tiền mặt − tiền mặt chuyển đi + tiền mặt chuyển về két.
    expectedCash: roundMoney(input.openingCash + cashSales + cashDebtCollected - cashRefunds - tr.cashTransferOut + tr.cashTransferIn),
    debtSales: indebted.reduce((s, o) => s + (o.debt?.amount ?? 0), 0),
    debtOrderCount: indebted.length,
    debtCollected: sorted(coll, input.methodNames),
    cashDebtCollected,
    // [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-137: chỉ phần ship đã thu; phần ship nợ nằm trong Ghi nợ (đóng góp)
    shipCollected: done.reduce((s, o) => s + (o.shipCollect?.amount ?? 0) - (o.shipCollect?.debt ?? 0), 0),
    ...tr,
    blockers: input.orders.filter((o) => o.status === 'awaiting_payment')
      .map((o) => ({ kind: 'awaiting_payment' as const, ref: o.code, message: `Đơn ${o.code} còn chờ trả tiền` })),
  };
}

export type Dashboard = {
  from: string; to: string; orderCount: number; total: number; taxTotal: number; promoDiscount: number; returnCount: number; returnTotal: number; net: number;
  byPayment: MethodAmount[]; bySaleSource: { code: string; name: string; orders: number; total: number; returns: number; net: number }[];
  byPromotion: never[]; topProducts: { sku: string; name: string; qty: number; total: number }[]; byHour: { hour: number; orders: number; total: number }[];
};

/** Giờ Việt Nam (UTC+7) của một thời điểm. */
export const vnHour = (iso: string) => (new Date(iso).getUTCHours() + 7) % 24;

export function dashboard(input: {
  from: string; to: string; orders: readonly OrderSnap[]; returns: readonly ReturnSnap[]; cashCode: string; saleSourceNames?: Record<string, string>; methodNames?: Record<string, string>; top?: number;
}): Dashboard {
  const done = input.orders.filter((o) => o.status === 'completed');
  const pay = new Map<string, number>();
  const src = new Map<string, { orders: number; total: number; returns: number }>();
  const prod = new Map<string, { name: string; qty: number; total: number }>();
  const hours = new Map<number, { orders: number; total: number }>();
  let taxTotal = 0;
  for (const o of done) {
    for (const p of orderPayments(o, input.cashCode)) addTo(pay, p.method, p.amount);
    const s = src.get(channelKey(o.saleSource)) ?? { orders: 0, total: 0, returns: 0 };
    src.set(channelKey(o.saleSource), { ...s, orders: s.orders + 1, total: s.total + o.total });
    const h = vnHour(o.createdAt);
    const hh = hours.get(h) ?? { orders: 0, total: 0 };
    hours.set(h, { orders: hh.orders + 1, total: hh.total + o.total });
    for (const l of o.lines ?? []) {
      const x = prod.get(l.sku) ?? { name: l.name, qty: 0, total: 0 };
      // Dòng đơn: amount chưa thuế + taxAmount = tiền khách trả của dòng; qty theo ĐVT nhỏ nhất.
      prod.set(l.sku, { name: x.name, qty: x.qty + l.unitQty * (l.unitRatio ?? 1), total: x.total + l.amount + l.taxAmount });
      taxTotal += l.taxAmount;
    }
  }
  // NT-BH-075 T6: trả hàng vào kênh của đơn gốc (ngày trả); kênh chỉ có trả trong kỳ vẫn có dòng (0 đơn, thuần âm).
  for (const r of input.returns) {
    if (r.saleSource === undefined) continue;
    const s = src.get(channelKey(r.saleSource)) ?? { orders: 0, total: 0, returns: 0 };
    src.set(channelKey(r.saleSource), { ...s, returns: roundMoney(s.returns + r.refundTotal) });
  }
  const total = done.reduce((s, o) => s + o.total, 0);
  const returnTotal = input.returns.reduce((s, r) => s + r.refundTotal, 0);
  return {
    from: input.from, to: input.to, orderCount: done.length, total, taxTotal, promoDiscount: 0,
    returnCount: input.returns.length, returnTotal, net: total - returnTotal,
    byPayment: sorted(pay, input.methodNames),
    bySaleSource: [...src].map(([code, v]) => ({ code, name: input.saleSourceNames?.[code] ?? code, ...v, net: roundMoney(v.total - v.returns) })).sort((a, b) => b.total - a.total),
    byPromotion: [],
    topProducts: [...prod].map(([sku, v]) => ({ sku, ...v })).sort((a, b) => b.total - a.total || a.sku.localeCompare(b.sku)).slice(0, input.top ?? 10),
    byHour: [...hours].map(([hour, v]) => ({ hour, ...v })).sort((a, b) => a.hour - b.hour),
  };
}

// [2026-11-13 08:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-014: phiếu kế toán chênh lệch két khi chốt ca (chữ chốt nghiep-vu/20 §3) (đóng góp)
/** Số tiền kiểu 1.320.000 (không phụ thuộc locale của máy chủ). */
const money = (n: number) => String(Math.abs(roundMoney(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** Ngày, giờ:phút theo giờ Việt Nam (UTC+7) của một thời điểm. */
const vnStamp = (d: Date) => { const s = new Date(d.getTime() + 7 * 3600_000).toISOString(); return { date: s.slice(0, 10), hm: s.slice(11, 16) }; };

/** Khoá chứng từ phiếu kế toán chênh lệch két của một ca (cố định theo ca: gửi lại không ghi trùng). */
export const cashDiffDocKey = (shiftId: string) => `pos:shift:${shiftId}:cash-diff`;

/**
 * Phiếu kế toán chênh lệch két (manual_journal, NT-BH-014). Lệch 0 → null. Thiếu → lý do `shortReason`, thừa → `overReason` —
 * module chỉ gửi mã lý do, không viết số tài khoản; cặp Nợ / Có của lý do khai ở Quy tắc hạch toán ACC41 (NT-BH-042).
 * Đối tượng: `CN-<chi nhánh>` khi đã có trong danh mục (tài khoản thiếu / thừa chờ xử lý theo dõi đối tượng); chưa có → không gửi,
 * Kernel báo lỗi định khoản, chứng từ nằm ở ACC14 thẻ Lỗi (ca vẫn chốt).
 */
export function cashDiffJournal(input: {
  shiftId: string; branchCode: string; openedAt: Date; closedAt: Date; cashier: string;
  expectedCash: number; countedCash: number; shortReason: string; overReason: string; partnerCode: string | null;
}) {
  const diff = roundMoney(input.countedCash - input.expectedCash);
  if (diff === 0) return null;
  const o = vnStamp(input.openedAt);
  const c = vnStamp(input.closedAt);
  const short = diff < 0;
  const amount = Math.abs(diff);
  return {
    docType: 'manual_journal' as const,
    docKey: cashDiffDocKey(input.shiftId),
    version: 1,
    branchCode: input.branchCode,
    docNo: `CA-${input.branchCode}-${c.date.replaceAll('-', '')}-${c.hm.replace(':', '')}`.slice(0, 64),
    docDate: c.date,
    description: `Chênh lệch két ca ${o.date === c.date ? o.hm : `${o.hm} ${o.date}`}–${c.hm} ngày ${c.date}, thu ngân ${input.cashier || '—'}`.slice(0, 1000),
    lines: [{
      lineKey: '1',
      reasonCode: short ? input.shortReason : input.overReason,
      amount,
      ...(input.partnerCode ? { partnerCode: input.partnerCode } : {}),
      description: `${short ? 'Thiếu' : 'Thừa'} tiền két ${money(amount)}: phải có ${money(input.expectedCash)}, đếm được ${money(input.countedCash)}`,
    }],
    totals: { total: amount },
  };
}
