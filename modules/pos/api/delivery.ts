/**
 * Đơn giao của máy bán (phiếu NT-BH-073): lưu thông tin giao cùng giao dịch với đơn, đổi trạng thái ở màn Đơn giao, đọc cho BH13 và
 * hộp Hoàn hàng (đơn Không thành trả không tính hạn). Bảng mod_pos.deliveries — không lên sổ. Chạy trong ctx.data.module.
 */
// [2026-11-30 10:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: lưu / đọc / đổi trạng thái đơn giao, cài đặt mã phí ship + N ngày treo (đóng góp)
import { Errors, sql, type ActionContext } from '@bizcity/module-sdk';
import {
  DELIVERY_LABEL, daysInStatus, isStale, parseFeeSku, parseStaleDays, stepProblem,
  type DeliveryChange, type DeliveryDraft, type DeliveryLog, type DeliveryStatus,
} from './domain/delivery.js';
import { lockKey } from './order-service.js';
import { todayVn } from './read.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];

/** Khoá cấu hình của đơn giao (BH17 khối ⑤ Giao hàng). Mã phí ship: BH17 ghi cùng giá trị với bizcity.phieu_ban.ship_fee_sku. */
export const DELIVERY_KEYS = { feeSku: 'bizcity.pos.delivery_fee_sku', staleDays: 'bizcity.pos.delivery_stale_days' } as const;

export async function deliverySettings(ctx: Pick<ActionContext, 'settings'>): Promise<{ feeSku: string; staleDays: number }> {
  const [f, s] = await Promise.all([ctx.settings.get<unknown>(DELIVERY_KEYS.feeSku), ctx.settings.get<unknown>(DELIVERY_KEYS.staleDays)]);
  return { feeSku: parseFeeSku(f), staleDays: parseStaleDays(s) };
}

type Row = {
  order_id: string; branch_code: string; order_code: string; business_date: string; receiver: string; phone: string; address: string; note: string | null;
  fee: string; carrier: string | null; tracking_no: string | null; status: DeliveryStatus; status_at: Date; fail_reason: string | null; log: DeliveryLog[];
  created_by_name: string | null; updated_by_name: string | null; updated_at: Date;
};
const COLS = sql`d.order_id, d.branch_code, d.order_code, d.business_date::text AS business_date, d.receiver, d.phone, d.address, d.note, d.fee, d.carrier,
  d.tracking_no, d.status, d.status_at, d.fail_reason, d.log, d.created_by_name, d.updated_by_name, d.updated_at`;

export type DeliveryView = ReturnType<typeof toView>;
function toView(r: Row, today: string, staleDays: number) {
  const days = daysInStatus(r.status_at, today);
  return {
    orderId: r.order_id, orderCode: r.order_code, branchCode: r.branch_code, businessDate: r.business_date,
    receiver: r.receiver, phone: r.phone, address: r.address, note: r.note ?? '', fee: Number(r.fee), carrier: r.carrier ?? '', trackingNo: r.tracking_no ?? '',
    status: r.status, statusName: DELIVERY_LABEL[r.status], statusAt: r.status_at.toISOString(), days, stale: isStale(r.status, days, staleDays),
    failReason: r.fail_reason ?? '', log: r.log ?? [], createdByName: r.created_by_name ?? '', updatedByName: r.updated_by_name ?? '',
  };
}

/** Lập dòng giao của đơn (cùng giao dịch với đơn, sau khi ghi orders). Đơn gửi lại đã có dòng → giữ dòng cũ. */
export async function recordDelivery(tx: Tx, ctx: Pick<ActionContext, 'tenant' | 'actor'>, o: { orderId: string; orderCode: string; branchCode: string; businessDate: string; delivery: DeliveryDraft }) {
  const d = o.delivery;
  const log: DeliveryLog[] = [{ at: new Date().toISOString(), by: ctx.actor.id, byName: ctx.actor.name, from: null, to: 'waiting', ...(d.carrier ? { carrier: d.carrier } : {}) }];
  await sql`
    INSERT INTO mod_pos.deliveries (tenant_id, order_id, branch_code, order_code, business_date, receiver, phone, address, note, fee, carrier, log,
                                    created_by, created_by_name, updated_by, updated_by_name)
    VALUES (${ctx.tenant.id}, ${o.orderId}, ${o.branchCode}, ${o.orderCode}, ${o.businessDate}, ${d.receiver}, ${d.phone}, ${d.address}, ${d.note || null},
            ${d.fee}, ${d.carrier || null}, ${JSON.stringify(log)}::jsonb, ${ctx.actor.id}, ${ctx.actor.name || null}, ${ctx.actor.id}, ${ctx.actor.name || null})
    ON CONFLICT (tenant_id, order_id) DO NOTHING`.execute(tx);
}

/** Trạng thái giao của đơn (null = không phải đơn giao). */
export async function deliveryStatusOf(tx: Tx, orderId: string): Promise<DeliveryStatus | null> {
  return (await sql<{ status: DeliveryStatus }>`SELECT status FROM mod_pos.deliveries WHERE order_id = ${orderId}`.execute(tx)).rows[0]?.status ?? null;
}

/** Số ngày trả không cần duyệt dùng khi lập phiếu trả: đơn giao Không thành → không tính hạn (G2). */
export const NO_RETURN_DEADLINE = 36_500;
export async function returnDaysFor(tx: Tx, orderId: string, days: number): Promise<number> {
  return (await deliveryStatusOf(tx, orderId)) === 'failed' ? NO_RETURN_DEADLINE : days;
}

/** Thông tin giao của nhiều đơn (BH13). */
export async function deliveriesOf(tx: Tx, orderIds: readonly string[], staleDays: number, today = todayVn()): Promise<Map<string, DeliveryView>> {
  if (!orderIds.length) return new Map();
  const rows = (await sql<Row>`SELECT ${COLS} FROM mod_pos.deliveries d WHERE d.order_id IN (${sql.join([...orderIds])})`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.order_id, toView(r, today, staleDays)]));
}

/** Lọc BH13 theo giao hàng: any = chỉ đơn giao; open = Chờ lấy + Đang giao; stale = treo quá N ngày; hoặc một trạng thái. */
export type DeliveryFilter = 'any' | 'open' | 'stale' | DeliveryStatus;
export const DELIVERY_FILTERS = ['any', 'open', 'stale', 'waiting', 'shipping', 'delivered', 'failed'] as const;

/** Mốc "treo": vào trạng thái trước ngày (hôm nay − N) theo lịch Việt Nam → quá N ngày. */
export const staleBefore = (today: string, staleDays: number) => {
  const d = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10)));
  d.setUTCDate(d.getUTCDate() - staleDays);
  return d.toISOString().slice(0, 10);
};
const staleSql = (alias: string, today: string, staleDays: number) =>
  sql`${sql.ref(`${alias}.status`)} IN ('waiting', 'shipping') AND (${sql.ref(`${alias}.status_at`)} AT TIME ZONE 'Asia/Ho_Chi_Minh')::date < ${staleBefore(today, staleDays)}::date`;

/** Điều kiện SQL (AND …) cho bảng đơn `o` theo bộ lọc giao hàng. */
export function deliveryWhere(f: DeliveryFilter | undefined, today: string, staleDays: number) {
  if (!f) return sql``;
  const cond = f === 'any' ? sql`true`
    : f === 'open' ? sql`d.status IN ('waiting', 'shipping')`
      : f === 'stale' ? staleSql('d', today, staleDays)
        : sql`d.status = ${f}`;
  return sql`AND EXISTS (SELECT 1 FROM mod_pos.deliveries d WHERE d.order_id = o.order_id AND ${cond})`;
}

/** Số đơn giao treo quá N ngày của các chi nhánh (mọi ngày bán) — ô cảnh báo BH13. */
export async function staleCount(tx: Tx, branches: readonly string[], today: string, staleDays: number): Promise<number> {
  const r = (await sql<{ n: string }>`
    SELECT count(*) AS n FROM mod_pos.deliveries d WHERE ${staleSql('d', today, staleDays)}
     ${branches.length ? sql`AND d.branch_code IN (${sql.join([...branches])})` : sql``}`.execute(tx)).rows[0];
  return Number(r?.n ?? 0);
}

/**
 * Màn Đơn giao của shop. Mặc định (không trạng thái) = chưa xong (Chờ lấy + Đang giao) mọi ngày; có trạng thái / khoảng ngày thì lọc theo.
 * Kèm tổng đơn, trạng thái thu tiền của đơn (đơn QR chờ tiền chưa giao được).
 */
export async function listDeliveries(tx: Tx, f: { branch: string; filter?: DeliveryFilter; q?: string; from?: string; to?: string; page: number; pageSize: number; staleDays: number; today?: string }) {
  const today = f.today ?? todayVn();
  const q = f.q?.trim();
  const filter = f.filter ?? 'open';
  const cond = filter === 'any' ? sql`` : filter === 'open' ? sql`AND d.status IN ('waiting', 'shipping')`
    : filter === 'stale' ? sql`AND ${staleSql('d', today, f.staleDays)}` : sql`AND d.status = ${filter}`;
  const where = sql`d.branch_code = ${f.branch} ${cond}
    ${f.from ? sql`AND d.business_date >= ${f.from}::date` : sql``} ${f.to ? sql`AND d.business_date <= ${f.to}::date` : sql``}
    ${q ? sql`AND (d.order_code ILIKE ${`%${q}%`} OR d.phone ILIKE ${`%${q}%`} OR d.receiver ILIKE ${`%${q}%`} OR d.tracking_no ILIKE ${`%${q}%`})` : sql``}`;
  const agg = (await sql<{ n: string; fee: string | null }>`SELECT count(*) AS n, sum(d.fee) AS fee FROM mod_pos.deliveries d WHERE ${where}`.execute(tx)).rows[0]!;
  const rows = (await sql<Row & { order_status: string; total: string; customer_name: string | null }>`
    SELECT ${COLS}, o.status AS order_status, o.total, o.snapshot->'customer'->>'name' AS customer_name
      FROM mod_pos.deliveries d JOIN mod_pos.orders o ON o.order_id = d.order_id
     WHERE ${where}
     ORDER BY (d.status IN ('waiting', 'shipping')) DESC, d.status_at ASC, d.id ASC
     LIMIT ${f.pageSize} OFFSET ${(f.page - 1) * f.pageSize}`.execute(tx)).rows;
  return {
    items: rows.map((r) => ({ ...toView(r, today, f.staleDays), orderStatus: r.order_status, total: Number(r.total), customerName: r.customer_name ?? '' })),
    meta: { page: f.page, pageSize: f.pageSize, total: Number(agg.n), staleDays: f.staleDays, sums: { deliveries: Number(agg.n), fee: Number(agg.fee ?? 0), stale: await staleCount(tx, [f.branch], today, f.staleDays) } },
  };
}

/** Chi nhánh của đơn giao (để xét phạm vi shop trước khi đổi). */
export async function deliveryBranchOf(tx: Tx, orderId: string): Promise<string> {
  const r = (await sql<{ branch_code: string }>`SELECT branch_code FROM mod_pos.deliveries WHERE order_id = ${orderId}`.execute(tx)).rows[0];
  if (!r) throw Errors.notFound(`đơn giao ${orderId}`);
  return r.branch_code;
}

/**
 * Đổi trạng thái / hãng / mã vận đơn (màn Đơn giao, NT-BH-073 G6). Khoá theo đơn. Đang giao: đơn phải đã thu đủ tiền (completed) và có hãng.
 * Không thành: phải ghi lý do (ô note). Gọi lại với đúng trạng thái đang có và không đổi gì → trả bản hiện tại (không ghi nhật ký).
 */
export async function changeDelivery(tx: Tx, ctx: Pick<ActionContext, 'actor'>, orderId: string, c: DeliveryChange, staleDays: number) {
  await lockKey(tx, `pos:order:${orderId}`);
  const cur = (await sql<Row & { order_status: string }>`
    SELECT ${COLS}, o.status AS order_status FROM mod_pos.deliveries d JOIN mod_pos.orders o ON o.order_id = d.order_id WHERE d.order_id = ${orderId}`.execute(tx)).rows[0];
  if (!cur) throw Errors.notFound(`đơn giao ${orderId}`);
  const to = c.status ?? cur.status;
  const carrier = c.carrier !== undefined ? c.carrier.trim() : cur.carrier ?? '';
  const trackingNo = c.trackingNo !== undefined ? c.trackingNo.trim() : cur.tracking_no ?? '';
  const note = c.note?.trim() ?? '';
  const moving = to !== cur.status;
  const infoChanged = carrier !== (cur.carrier ?? '') || trackingNo !== (cur.tracking_no ?? '');
  if (!moving && !infoChanged && !note) return toView(cur, todayVn(), staleDays);
  if (moving) {
    const bad = stepProblem(cur.status, to);
    if (bad) throw Errors.conflict(bad, { reason: 'PHIEU_BAN_SHIPMENT_STATE', status: cur.status, to });
  } else if (cur.status === 'delivered' || cur.status === 'failed') {
    throw Errors.conflict(`Đơn giao đã ở bước cuối "${DELIVERY_LABEL[cur.status]}" — không sửa được nữa`, { reason: 'PHIEU_BAN_SHIPMENT_STATE', status: cur.status });
  }
  if (to === 'shipping' && moving && cur.order_status !== 'completed') {
    throw Errors.conflict(`Đơn ${cur.order_code} chưa thu đủ tiền (${cur.order_status === 'awaiting_payment' ? 'chờ tiền QR' : 'đã huỷ'}) — thu đủ tiền rồi mới giao`,
      { reason: 'PHIEU_BAN_SHIPMENT_STATE', status: cur.order_status });
  }
  if (to === 'shipping' && !carrier) throw Errors.validation('Nhập hãng vận chuyển (shop tự giao: SHOP) trước khi chuyển Đang giao', { field: 'carrier' });
  if (to === 'failed' && moving && !note) throw Errors.validation('Ghi lý do giao không thành (khách không nhận, nhận một phần, sai địa chỉ…)', { field: 'note' });
  const log: DeliveryLog = {
    at: new Date().toISOString(), by: ctx.actor.id, byName: ctx.actor.name, from: cur.status, to,
    ...(note ? { note } : {}), ...(carrier ? { carrier } : {}), ...(trackingNo ? { trackingNo } : {}),
  };
  const row = (await sql<Row>`
    UPDATE mod_pos.deliveries d SET status = ${to}, carrier = ${carrier || null}, tracking_no = ${trackingNo || null},
           status_at = CASE WHEN ${moving} THEN now() ELSE d.status_at END,
           fail_reason = CASE WHEN ${to === 'failed' && moving} THEN ${note || null} ELSE d.fail_reason END,
           log = d.log || ${JSON.stringify([log])}::jsonb, updated_by = ${ctx.actor.id}, updated_by_name = ${ctx.actor.name || null}, updated_at = now()
     WHERE d.order_id = ${orderId}
    RETURNING ${COLS}`.execute(tx)).rows[0]!;
  return toView(row, todayVn(), staleDays);
}
