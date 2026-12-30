/**
 * Tiền ship thu hộ (NT-BH-111): khách trả ship cùng đơn — tiền giữ hộ bên ship, không phải doanh thu, không lên hoá đơn.
 * Phiếu bán không có khoản này (computeOrder cắt ra `shipPayments`). Module nộp:
 *   1. mỗi hình thức một phiếu thu tiền khách (`customer_payment`, vào, lý do mặc định): Nợ 111 / 112 theo hình thức / Có 131;
 *   2. một phiếu kế toán (`manual_journal`) lý do POS-SHIP-THU-HO (loại journal, cặp tài khoản kế toán khai ở ACC41):
 *      Nợ 1311 / Có 33888 — chuyển khoản vừa thu sang tiền giữ hộ bên ship.
 *   Cộng lại: Nợ 111 / 112 / Có 33888, 131 của khách về 0. (Lõi lấy TK đối ứng phiếu thu khách hàng theo "phải thu" mặc định,
 *   không theo lý do — nên không thu thẳng vào 33888 được.)
 * Như phiếu voucher đổi điểm: nộp trong SAVEPOINT — sổ từ chối thì không chặn đơn, trạng thái ghi vào đơn.
 *
 * NT-BH-137 (đơn ship ghi nợ, công tắc Bán ghi nợ bật): phiếu thu `-SH` chỉ ghi phần ship đã thu (không có thì không lập); phiếu kế toán
 * `-SHK` vẫn ghi TOÀN BỘ tiền ship (Nợ 1311 khách / Có 33888) — phần chưa thu nằm lại trên 1311 của khách thành nợ ship, Thu nợ đối trừ
 * thẳng vào `-SHK` (lines[].invoiceDocKey). Đơn có nợ thì các phiếu ship ghi sổ ngay như phiếu bán ghi nợ (công nợ 131 đúng tức thời).
 */
// [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-137: -SHK ghi đủ tiền ship kể cả phần nợ; đơn có nợ thì phiếu ship ghi sổ ngay (đóng góp)
// [2026-12-11 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-111: phiếu thu tiền ship thu hộ, lỗi sổ không chặn bán, huỷ đơn huỷ theo (đóng góp)
// [2026-12-11 02:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-111: thu theo lý do mặc định + phiếu kế toán Nợ 1311 / Có 33888 (đóng góp)
import { AppError, sql, type ActionContext } from '@bizcity/module-sdk';
import { CHO_CHOT, soPos } from './ghi-so.js'; // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — nộp / huỷ qua cổng ghi sổ theo chế độ (đóng góp)

export const SHIP_COLLECT_REASON = 'POS-SHIP-THU-HO';
/** Đối tượng mặc định của phiếu thu khách hàng khi đơn không chọn khách (lõi tự gán cho customer_payment). */
const RETAIL_PARTNER = { code: 'KHACH-LE', name: 'Khách lẻ' };

export type ShipCollectDoc = { docKey: string; docNo: string; kind: 'receipt' | 'journal'; methodCode?: string; amount: number; status: string; error?: string };
export type ShipCollectState = { amount: number; payments: { methodCode: string; amount: number }[]; docs?: ShipCollectDoc[]; /** NT-BH-137: phần ship khách nợ. */ debt?: number };

type Meta = { branchCode: string; orderId: string; orderCode: string; businessDate: string; customer?: { code: string; name: string } | null };

/** Phiếu thu tiền ship của một hình thức (lý do mặc định của phiếu thu tiền khách). */
export function shipCollectDocument(m: Meta, part: { methodCode: string; amount: number }, n: number, count: number) {
  const suffix = count > 1 ? `-${n + 1}` : '';
  return {
    docType: 'customer_payment' as const,
    docKey: `pos:${m.branchCode}:ship:${m.orderId}${suffix}`,
    version: 1,
    branchCode: m.branchCode,
    docNo: `${m.orderCode}-SH${suffix}`,
    docDate: m.businessDate,
    description: `Tiền ship thu hộ đơn ${m.orderCode}`,
    sourceRef: { type: 'pos.ship-collect', id: m.orderId, label: m.orderCode },
    ...(m.customer ? { partner: { code: m.customer.code, name: m.customer.name } } : {}),
    methodCode: part.methodCode,
    direction: 'in' as const,
    lines: [{ lineKey: '1', amount: part.amount }],
    totals: { total: part.amount },
  };
}

/** Phiếu kế toán chuyển tiền ship vừa thu sang tiền giữ hộ: Nợ 1311 / Có 33888 (cặp trên lý do POS-SHIP-THU-HO). */
export function shipCollectJournal(m: Meta, amount: number) {
  const description = `Tiền ship thu hộ đơn ${m.orderCode} — giữ hộ bên ship`;
  // 1311 / 33888 theo dõi đối tượng; phiếu kế toán không tự gán Khách lẻ như phiếu thu → ghi cùng đối tượng với phiếu thu
  const partner = m.customer ? { code: m.customer.code, name: m.customer.name } : RETAIL_PARTNER;
  return {
    docType: 'manual_journal' as const,
    docKey: `pos:${m.branchCode}:ship-kc:${m.orderId}`,
    version: 1,
    branchCode: m.branchCode,
    docNo: `${m.orderCode}-SHK`,
    docDate: m.businessDate,
    description,
    partner,
    lines: [{ lineKey: '1', reasonCode: SHIP_COLLECT_REASON, amount, partnerCode: partner.code, description }],
    totals: { total: amount },
  };
}

/** Nộp một phiếu trong SAVEPOINT; lỗi sổ (lý do chưa khai / thiếu tài khoản / khuôn sai) chỉ bỏ phiếu đó. */
async function submitOne(ctx: ActionContext, doc: { docKey: string; docNo: string }, head: Omit<ShipCollectDoc, 'status' | 'error'>, ngay = false): Promise<ShipCollectDoc> {
  await ctx.data.module((tx) => sql`SAVEPOINT pos_ship_collect`.execute(tx));
  try {
    const r = await soPos(ctx).submit(doc as never, { ngay });
    await ctx.data.module((tx) => sql`RELEASE SAVEPOINT pos_ship_collect`.execute(tx));
    return { ...head, status: r.status, ...('error' in r && r.error ? { error: r.error.message } : {}) };
  } catch (err) {
    if (!(err instanceof AppError) || (err.code !== 'POSTING_FAILED' && err.code !== 'VALIDATION_ERROR')) throw err;
    await ctx.data.module((tx) => sql`ROLLBACK TO SAVEPOINT pos_ship_collect`.execute(tx));
    const why = Array.isArray(err.details) ? `${err.message}: ${(err.details as unknown[]).join('; ')}` : err.message;
    return { ...head, status: 'not_created', error: why.slice(0, 500) };
  }
}

/** Nộp các phiếu thu tiền ship của đơn (phần đã thu) + phiếu kế toán chuyển sang 33888 (toàn bộ ship, gồm `shipDebt` khách nợ). */
export async function submitShipCollect(ctx: ActionContext, m: Meta, payments: readonly { methodCode: string; amount: number }[], shipDebt = 0, ngay = shipDebt > 0): Promise<ShipCollectState> {
  const docs: ShipCollectDoc[] = [];
  for (const [n, part] of payments.entries()) {
    const doc = shipCollectDocument(m, part, n, payments.length);
    docs.push(await submitOne(ctx, doc, { docKey: doc.docKey, docNo: doc.docNo, kind: 'receipt', methodCode: part.methodCode, amount: part.amount }, ngay));
  }
  const amount = payments.reduce((t, p) => t + p.amount, 0) + shipDebt;
  if (amount > 0) {
    const j = shipCollectJournal(m, amount);
    docs.push(await submitOne(ctx, j, { docKey: j.docKey, docNo: j.docNo, kind: 'journal', amount }, ngay));
  }
  return { amount, payments: [...payments], docs, ...(shipDebt > 0 ? { debt: shipDebt } : {}) };
}

const LIVE = new Set(['posted', 'pending', 'unchanged', 'error', CHO_CHOT]);

/** Huỷ đơn → huỷ các phiếu tiền ship đã vào sổ / trạm chứng từ. */
export async function cancelShipCollect(ctx: ActionContext, state: ShipCollectState | undefined | null, reason: string): Promise<void> {
  for (const d of state?.docs ?? []) if (LIVE.has(d.status)) await soPos(ctx).cancel(d.docKey, reason);
}
