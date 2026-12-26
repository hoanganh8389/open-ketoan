/**
 * Ca bán, danh sách đơn, tổng quan (phiếu NT-BH-007) — đọc / ghi bảng của module (mod_pos.shifts, orders, returns). Không ghi sổ.
 * Chạy trong ctx.data.module (RLS lọc theo đơn vị).
 */
import { randomUUID } from 'node:crypto';
import { Errors, roundMoney, sql, type ActionContext } from '@bizcity/module-sdk';
import { paymentKind } from './domain/order.js';
import { dashboard, shiftNumbers, type OrderSnap, type ReturnSnap, type TransferSnap } from './domain/shifts.js';
import { lockKey } from './order-service.js';
import { activePaymentMethods, todayVn } from './read.js';
import { waitingCount } from './einvoice-holds.js';
import { withDebtState } from './debt.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: lọc đơn theo kênh của danh mục (đơn không mang kênh = kênh mặc định) (đóng góp)
import { orderChannelSql } from './channels.js';
import { channelKey } from './domain/channels.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
export type ShiftRow = {
  shift_id: string; branch_code: string; status: 'open' | 'closed'; opened_at: Date; opened_by_name: string; opening_cash: string;
  closed_at: Date | null; report: Record<string, unknown> | null;
};

/** Mã tiền mặt + tên các hình thức thanh toán của đơn vị (để in tên ở ca / tổng quan). */
export async function methodsOf(tx: Tx): Promise<{ cashCode: string; methodNames: Record<string, string> }> {
  const list = await activePaymentMethods(tx);
  return { cashCode: list.find((m) => paymentKind(m.code) === 'cash')?.code ?? 'TM', methodNames: Object.fromEntries(list.map((m) => [m.code, m.name])) };
}

export async function openShiftOf(tx: Tx, branch: string): Promise<ShiftRow | null> {
  return (await sql<ShiftRow>`
    SELECT shift_id, branch_code, status, opened_at, opened_by_name, opening_cash, closed_at, report
      FROM mod_pos.shifts WHERE branch_code = ${branch} AND status = 'open'`.execute(tx)).rows[0] ?? null;
}

async function windowData(tx: Tx, branch: string, from: Date, to: Date | null): Promise<{ orders: OrderSnap[]; returns: ReturnSnap[]; collections: { method: string; amount: number }[]; transfers: TransferSnap[] }> {
  const until = to ?? new Date('9999-12-31T00:00:00Z');
  const orders = (await sql<{ snapshot: OrderSnap; status: string }>`
    SELECT snapshot, status FROM mod_pos.orders WHERE branch_code = ${branch} AND created_at >= ${from} AND created_at <= ${until} ORDER BY created_at`.execute(tx))
    .rows.map((r) => ({ ...r.snapshot, status: r.status }));
  const returns = (await sql<{ refund_method: string; refund_total: string }>`
    SELECT refund_method, refund_total FROM mod_pos.returns WHERE branch_code = ${branch} AND created_at >= ${from} AND created_at <= ${until}`.execute(tx))
    .rows.map((r) => ({ refundMethod: r.refund_method, refundTotal: Number(r.refund_total) }));
  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: thu nợ tại quầy trong ca (tiền mặt vào két) (đóng góp)
  const collections = (await sql<{ method_code: string; amount: string }>`
    SELECT method_code, amount FROM mod_pos.debt_collections WHERE branch_code = ${branch} AND created_at >= ${from} AND created_at <= ${until}`.execute(tx))
    .rows.map((r) => ({ method: r.method_code, amount: Number(r.amount) }));
  // [2026-12-14 09:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: phiếu chuyển tiền đã ghi sổ, lập trong giờ ca (khung nhìn 0243) — trừ / cộng két phải có (đóng góp)
  const transfers = (await sql<{ doc_no: string; branch_code: string; to_branch_code: string | null; from_method_code: string; from_bank_code: string | null; to_method_code: string; to_bank_code: string | null; amount: string }>`
    SELECT doc_no, branch_code, to_branch_code, from_method_code, from_bank_code, to_method_code, to_bank_code, amount
      FROM bizcity_read.cash_transfers
     WHERE branch_code = ${branch} AND status = 'posted' AND received_at >= ${from} AND received_at <= ${until} ORDER BY received_at`.execute(tx))
    .rows.map((r) => ({ docNo: r.doc_no, branchCode: r.branch_code, toBranchCode: r.to_branch_code, fromMethodCode: r.from_method_code, fromBankCode: r.from_bank_code,
      toMethodCode: r.to_method_code, toBankCode: r.to_bank_code, amount: Number(r.amount) }));
  return { orders, returns, collections, transfers };
}

// [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 6c-A: phiếu tồn đọng khi chốt ca — chỉ cảnh báo, KHÔNG chặn (đóng góp)
export type ShiftWarningKind = 'einvoice_waiting' | 'online_open' | 'online_requests' | 'transfer_receive_pending' | 'transfer_request_pending';
export type ShiftWarning = { kind: ShiftWarningKind; count: number; message: string };

/** Đơn online còn mở (Mới / Đã xác nhận / Đang giao) + yêu cầu chưa xong + khiếu nại chưa xong của chi nhánh (bảng của module). */
async function onlineWarnings(tx: Tx, branch: string): Promise<ShiftWarning[]> {
  const c = (await sql<{ open: string; requests: string; complaints: string }>`
    SELECT (SELECT count(*) FROM mod_pos.online_orders WHERE branch_code = ${branch} AND status IN ('new', 'confirmed', 'shipping')) AS open,
           (SELECT count(*) FROM mod_pos.online_requests q JOIN mod_pos.online_orders x ON x.online_id = q.online_id WHERE x.branch_code = ${branch} AND q.status = 'open') AS requests,
           (SELECT count(*) FROM mod_pos.online_complaints k JOIN mod_pos.online_orders x ON x.online_id = k.online_id WHERE x.branch_code = ${branch} AND k.status <> 'resolved') AS complaints`.execute(tx)).rows[0]!;
  const open = Number(c.open), req = Number(c.requests), comp = Number(c.complaints);
  const out: ShiftWarning[] = [];
  if (open) out.push({ kind: 'online_open', count: open, message: `Còn ${open} đơn online chưa xong (Mới / Đã xác nhận / Đang giao)` });
  if (req + comp) out.push({ kind: 'online_requests', count: req + comp, message: `Còn ${req + comp} yêu cầu / khiếu nại đơn online chưa xử lý (${req} yêu cầu, ${comp} khiếu nại)` });
  return out;
}

/**
 * Phiếu tồn đọng của phân hệ khác — đọc bằng action đọc (ctx.actions.call, quyền của người chốt ca), KHÔNG đọc / ghi bảng của phân hệ khác:
 * - `transfer_receive_pending`: phiếu chuyển kho KHO01 đến chi nhánh còn chờ nhận — `core.queue.mine` (việc "Nhận hàng" ở chi nhánh nhận);
 * - `transfer_request_pending`: đề nghị điều chuyển KHO04 về chi nhánh chờ shop nhận duyệt — `de-nghi-dieu-chuyen.phieu.list` (side=to, pending).
 * Người chốt chưa có quyền đọc / phân hệ chưa bật → bỏ cảnh báo đó (ghi bằng chứng), không chặn chốt ca. Gọi NGOÀI giao dịch module.
 */
export async function crossWarnings(ctx: ActionContext, branch: string): Promise<ShiftWarning[]> {
  const out: ShiftWarning[] = [];
  try {
    type Q = { tasks?: Record<string, { key: string; source: string; branchCode: string }[]> };
    const q = await ctx.actions.call<Q>('core.queue.mine', { branchCodes: branch });
    const keys = new Set(Object.values(q.tasks ?? {}).flat()
      .filter((t) => t.source === 'stock_transfer' && t.branchCode === branch && t.key.endsWith(':receive')).map((t) => t.key));
    if (keys.size) out.push({ kind: 'transfer_receive_pending', count: keys.size, message: `Còn ${keys.size} phiếu chuyển kho đến chi nhánh chờ nhận hàng (KHO01)` });
  } catch (err) {
    // nuot-loi: người chốt ca chưa có quyền đọc hàng việc (documents:read) — bỏ cảnh báo này, không chặn chốt ca; ghi bằng chứng để tra lại
    ctx.evidence.note('pos.shift.warning.transfer_receive_pending', { skipped: true, error: (err as { code?: string }).code ?? 'ERROR' });
  }
  try {
    const r = await ctx.actions.call<{ count: number }>('de-nghi-dieu-chuyen.phieu.list', { branchCodes: branch, side: 'to', status: 'pending' });
    if (r.count) out.push({ kind: 'transfer_request_pending', count: r.count, message: `Còn ${r.count} đề nghị điều chuyển về chi nhánh chờ duyệt nhận (KHO04)` });
  } catch (err) {
    // nuot-loi: phân hệ đề nghị điều chuyển chưa bật / người chốt chưa có quyền xem — bỏ cảnh báo này, không chặn chốt ca; ghi bằng chứng
    ctx.evidence.note('pos.shift.warning.transfer_request_pending', { skipped: true, error: (err as { code?: string }).code ?? 'ERROR' });
  }
  return out;
}

export async function summaryOf(tx: Tx, s: ShiftRow, extra: readonly ShiftWarning[] = []) {
  const data = await windowData(tx, s.branch_code, s.opened_at, s.closed_at);
  const n = shiftNumbers({ openingCash: Number(s.opening_cash), ...data, branchCode: s.branch_code, ...(await methodsOf(tx)) });
  // [2026-12-11 05:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: còn hoá đơn chờ kế toán phát hành → cảnh báo khi chốt ca, KHÔNG chặn (chốt 11/12 "chỉ cảnh báo") (đóng góp)
  const waiting = await waitingCount(tx, s.branch_code, todayVn());
  const warnings: ShiftWarning[] = waiting ? [{ kind: 'einvoice_waiting', count: waiting, message: `Còn ${waiting} đơn chờ kế toán phát hành hoá đơn (BH27)` }] : [];
  // [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 6c-A: đơn online / yêu cầu / khiếu nại (bảng module) + phiếu tồn đọng phân hệ khác (`extra`, crossWarnings) (đóng góp)
  if (s.status === 'open') warnings.push(...(await onlineWarnings(tx, s.branch_code)), ...extra);
  return { id: s.shift_id, openedAt: s.opened_at.toISOString(), cashier: s.opened_by_name, openingCash: Number(s.opening_cash), ...n, warnings };
}

/** [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 6b-A: dòng đếm tiền theo mệnh giá (VND, số tờ). */
export type CashCountLine = { denom: number; qty: number };

/** Chi nhánh của ca còn mở (null = không thấy / đã chốt) — để đọc phiếu tồn đọng phân hệ khác trước giao dịch chốt ca. */
export async function openShiftBranch(tx: Tx, shiftId: string): Promise<string | null> {
  return (await sql<{ branch_code: string }>`SELECT branch_code FROM mod_pos.shifts WHERE shift_id = ${shiftId} AND status = 'open'`.execute(tx)).rows[0]?.branch_code ?? null;
}

export async function currentShift(tx: Tx, branch: string, extra: readonly ShiftWarning[] = []) {
  const s = await openShiftOf(tx, branch);
  return s ? summaryOf(tx, s, extra) : null;
}

export async function openShift(tx: Tx, tenantId: string, branch: string, actor: { id: string; name: string }, openingCash: number) {
  await lockKey(tx, `pos:shift:${branch}`);
  const cur = await openShiftOf(tx, branch);
  if (cur) throw Errors.conflict(`Chi nhánh ${branch} đang có ca mở — chốt ca đó trước`, { reason: 'POS_SHIFT_ALREADY_OPEN', shiftId: cur.shift_id });
  const id = randomUUID();
  const row = (await sql<{ opened_at: Date }>`
    INSERT INTO mod_pos.shifts (tenant_id, shift_id, branch_code, status, opened_by, opened_by_name, opening_cash)
    VALUES (${tenantId}, ${id}, ${branch}, 'open', ${actor.id}, ${actor.name}, ${openingCash})
    RETURNING opened_at`.execute(tx)).rows[0]!;
  return { id, openedAt: row.opened_at.toISOString() };
}

export async function closeShift(tx: Tx, input: {
  shiftId: string; countedCash: number; force?: boolean; note?: string; actorId: string;
  cashCount?: readonly CashCountLine[]; cashOther?: number; extraWarnings?: readonly ShiftWarning[];
}) {
  // [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 6b-A: đếm theo mệnh giá — tiền đếm được phải đúng Σ mệnh giá × số tờ + tiền khác (lẻ / ngoại lệ) (đóng góp)
  const cashCount = input.cashCount?.filter((l) => l.qty > 0);
  if (input.cashCount) {
    const sum = roundMoney(input.cashCount.reduce((t, l) => t + l.denom * l.qty, 0) + (input.cashOther ?? 0));
    if (sum !== roundMoney(input.countedCash)) {
      // [2026-12-24 08:48 AM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 6: bỏ reason riêng (danh mục ERROR_REASONS ở lõi, SC-ERR-2) — lỗi kiểm dữ liệu theo trường cashCount (đóng góp)
      throw Errors.validation(`Tiền đếm theo mệnh giá (${sum.toLocaleString('vi-VN')}) khác tiền đếm được (${input.countedCash.toLocaleString('vi-VN')}) — đếm lại`,
        { field: 'cashCount', counted: input.countedCash, sum });
    }
  }
  const s = (await sql<ShiftRow>`
    SELECT shift_id, branch_code, status, opened_at, opened_by_name, opening_cash, closed_at, report
      FROM mod_pos.shifts WHERE shift_id = ${input.shiftId}`.execute(tx)).rows[0];
  if (!s) throw Errors.notFound(`ca ${input.shiftId}`);
  await lockKey(tx, `pos:shift:${s.branch_code}`);
  if (s.status === 'closed') throw Errors.conflict('Ca đã chốt', { reason: 'POS_SHIFT_CLOSED', shiftId: s.shift_id });
  const closedAt = new Date();
  const summary = await summaryOf(tx, { ...s, closed_at: closedAt }, input.extraWarnings);
  const note = input.note?.trim() || undefined;
  if (summary.blockers.length && !input.force) {
    throw Errors.conflict('Còn việc dở trong ca — chọn chốt bất chấp và ghi lý do', { reason: 'POS_SHIFT_BLOCKED', items: summary.blockers.map((b) => b.ref) });
  }
  if (summary.blockers.length && !note) throw Errors.validation('Chốt bất chấp phải ghi lý do', { reason: 'POS_SHIFT_BLOCKED', items: summary.blockers.map((b) => b.ref) });
  const report = {
    ...summary, branchCode: s.branch_code, closedAt: closedAt.toISOString(), countedCash: input.countedCash, difference: input.countedCash - summary.expectedCash,
    forced: Boolean(input.force && summary.blockers.length), ...(note ? { note } : {}),
    ...(cashCount ? { cashCount, cashOther: input.cashOther ?? 0 } : {}), // chốt 23/12 mục 6b-A
  };
  await sql`
    UPDATE mod_pos.shifts SET status = 'closed', closed_at = ${closedAt}, closed_by = ${input.actorId}, counted_cash = ${input.countedCash},
           expected_cash = ${summary.expectedCash}, difference = ${report.difference}, forced = ${report.forced}, note = ${note ?? null},
           report = ${JSON.stringify(report)}::jsonb
     WHERE shift_id = ${s.shift_id}`.execute(tx);
  return report;
}

// [2026-12-05 08:39 AM Võ Hoàng] NGHIEM-THU — NT-BH-094 S3: "Giảm KM" của bảng điều hành = tổng tiền giảm khuyến mại thật của đơn trong kỳ (trước: gán cứng 0) (đóng góp)
type PromoLine = { isGift?: boolean; policyRef?: { key?: string } | null; promoDiscount?: number | string | null };
type PromoOrder = { status: string; lines?: readonly PromoLine[] | null; zBill?: { lines?: readonly PromoLine[] | null } | null };
/**
 * Tiền giảm khuyến mại (VND, gồm thuế) của các đơn hoàn tất: Σ `promoDiscount` dòng có chương trình (`policyRef`, BH18 / BH12), không tính
 * dòng quà — cùng cách cộng "Giảm theo CT" của BH18 thẻ Kiểm soát; gồm dòng bill Z. Đơn chưa hoàn tất / đã huỷ không tính (như "Doanh thu").
 */
export function promoDiscountOf(orders: readonly PromoOrder[]): number {
  let t = 0;
  for (const o of orders) {
    if (o.status !== 'completed') continue;
    for (const l of [...(o.lines ?? []), ...(o.zBill?.lines ?? [])]) {
      if (!l.policyRef?.key || l.isGift) continue;
      t += Number(l.promoDiscount ?? 0) || 0;
    }
  }
  return roundMoney(t);
}

export async function salesDashboard(tx: Tx, branch: string, from: string, to: string, saleSourceNames: Record<string, string>) {
  const orders = (await sql<{ snapshot: OrderSnap; status: string }>`
    SELECT snapshot, status FROM mod_pos.orders WHERE branch_code = ${branch} AND business_date BETWEEN ${from} AND ${to}`.execute(tx))
    .rows.map((r) => ({ ...r.snapshot, status: r.status }));
  // [2026-11-30 03:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-075 T6: phiếu trả mang kênh của đơn gốc để máy bán hiện thuần theo kênh (đóng góp)
  const returns = (await sql<{ refund_method: string; refund_total: string; channel: string }>`
    SELECT r.refund_method, r.refund_total, ${orderChannelSql('o.snapshot')} AS channel
      FROM mod_pos.returns r JOIN mod_pos.orders o ON o.order_id = r.order_id
     WHERE r.branch_code = ${branch} AND r.business_date BETWEEN ${from} AND ${to}`.execute(tx))
    .rows.map((r) => ({ refundMethod: r.refund_method, refundTotal: Number(r.refund_total), saleSource: r.channel }));
  const d = dashboard({ from, to, orders, returns, ...(await methodsOf(tx)), saleSourceNames });
  // NT-BH-094 S3: hàm thuần dashboard (domain/shifts.ts) còn để 0 — lớp đọc điền tiền giảm khuyến mại thật của kỳ.
  return { ...d, promoDiscount: promoDiscountOf(orders as readonly PromoOrder[]) };
}

export type OrderFilter = { from: string; to: string; q?: string; status?: string; saleSource?: string; page: number; pageSize: number };

/** Danh sách đơn của chi nhánh, mới nhất trước; sums của cả kết quả lọc (khách phải trả, đã hoàn). */
export async function listOrders(tx: Tx, branch: string, f: OrderFilter) {
  const q = f.q?.trim();
  const where = sql`branch_code = ${branch} AND business_date BETWEEN ${f.from} AND ${f.to}
    ${f.status ? sql`AND status = ${f.status}` : sql``}
    ${f.saleSource ? sql`AND ${orderChannelSql('snapshot')} = ${channelKey(f.saleSource)}` : sql``}
    ${q ? sql`AND (code ILIKE ${`%${q}%`} OR snapshot->'customer'->>'phone' ILIKE ${`%${q}%`} OR snapshot->'customer'->>'name' ILIKE ${`%${q}%`})` : sql``}`;
  const agg = (await sql<{ n: string; total: string | null; returned: string | null }>`
    SELECT count(*) AS n, sum(total) FILTER (WHERE status = 'completed') AS total,
           (SELECT sum(r.refund_total) FROM mod_pos.returns r WHERE r.order_id IN (SELECT order_id FROM mod_pos.orders WHERE ${where})) AS returned
      FROM mod_pos.orders WHERE ${where}`.execute(tx)).rows[0]!;
  // NT-BH-105: kèm thu ngân lập đơn (cột Nhân viên màn Đơn hàng máy bán); đơn cũ chưa ghi tên thì trống
  const rows = (await sql<{ snapshot: Record<string, unknown>; status: string; created_by: string | null; cashier_name: string | null }>`
    SELECT snapshot, status, created_by, cashier_name FROM mod_pos.orders WHERE ${where}
     ORDER BY created_at DESC LIMIT ${f.pageSize} OFFSET ${(f.page - 1) * f.pageSize}`.execute(tx)).rows;
  return {
    // NT-BH-108: kèm nợ còn lại của đơn ghi nợ (đơn huỷ không tính nợ); NT-BH-105: kèm thu ngân lập đơn
    items: await withDebtState(tx, rows.map((r) => ({ ...r.snapshot, status: r.status, cashier: r.cashier_name ?? '', cashierId: r.created_by ?? '', ...(r.status === 'cancelled' ? { debt: undefined } : {}) }))),
    meta: { page: f.page, pageSize: f.pageSize, total: Number(agg.n), sums: { total: Number(agg.total ?? 0), promoDiscount: 0, returnedAmount: Number(agg.returned ?? 0) } },
  };
}

