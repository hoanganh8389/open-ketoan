/**
 * Đơn bán lúc mất mạng gửi bù (phiếu NT-BH-077): tính lại khuyến mại theo Core (bản hiệu lực tại ngày bán + kết quả tính lại theo giờ bán),
 * ghi dòng chờ duyệt cùng giao dịch với đơn, danh sách + duyệt cho quản lý (BH13 thẻ "Đơn mất mạng chờ duyệt").
 * Khuôn sổ nhận của Core open-silk (ADR-0003): nhận rồi mới xét; lệch → trạng thái chờ duyệt kèm lý do, không sửa nội dung gốc để qua cổng.
 */
// [2026-12-01 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-077: tính lại khuyến mại đơn mất mạng, dòng chờ duyệt, danh sách + duyệt (đóng góp)
import { Errors, sql, type ActionContext } from '@bizcity/module-sdk';
import { customerInvoiceInfoOf, type OrderDraft } from './domain/schema.js';
import { couponCodes, normalizePhone } from './domain/order.js';
import { customerByPhone } from './customers.js';
import { comparePromo, evaluateLines, staleRefs, vnClock, type LivePolicy, type OfflineReason, type Recomputed } from './domain/offline-review.js';
import type { Tx } from './promo.js';

/**
 * Khách nhập SĐT lúc mất mạng (máy không tra được danh mục): có khách theo SĐT (mã / di động / điện thoại) → đơn ghi đúng khách đó (tích điểm theo
 * khách); chưa có → khách mới theo SĐT, tên trống thì "Khách <SĐT>" (module pos tự thêm vào danh mục khi nộp chứng từ). Đơn khác: giữ nguyên.
 */
export async function offlineCustomer(tx: Tx, draft: OrderDraft): Promise<OrderDraft> {
  const c = draft.customer;
  if (!('phone' in c)) return draft;
  const phone = normalizePhone(c.phone);
  const found = await customerByPhone(tx, phone);
  if (found) return { ...draft, customer: { partnerId: found.id, ...customerInvoiceInfoOf(c) } };
  return c.name.trim() ? draft : { ...draft, customer: { ...c, name: `Khách ${phone}` } };
}

/**
 * Tính lại khuyến mại của đơn mất mạng (ngoài phần đánh dấu sẵn có): bản chương trình trên đơn còn hiệu lực tại ngày bán không
 * (core.policy.list), Core tính lại cùng giỏ, kênh, giờ bán ra cùng tiền giảm / quà không (core.policy.evaluate — chỉ các chương trình trên
 * đơn; đơn không mang chương trình nào thì tính mọi chương trình). Core không trả lời → không kết luận (không thêm lý do).
 */
export async function recheckPromo(ctx: ActionContext, draft: OrderDraft, branchCode: string, channel: string | null): Promise<OfflineReason[]> {
  const out: OfflineReason[] = [];
  const refs = draft.policyRefs ?? [];
  const lineKeys = [...new Set(draft.lines.map((l) => l.policyRef?.key).filter((k): k is string => Boolean(k)))];
  const keys = [...new Set([...refs.map((r) => r.key), ...lineKeys])];
  if (keys.length) {
    try {
      const live = (await ctx.actions.call<{ items: LivePolicy[] }>('core.policy.list', { domain: 'sale', at: draft.businessDate, branch: branchCode })).items;
      const versions = new Map(refs.map((r) => [r.key, r]));
      const claimed = keys.map((k) => versions.get(k) ?? { key: k, version: draft.lines.find((l) => l.policyRef?.key === k)?.policyRef?.version ?? 0 });
      const stale = staleRefs(claimed, live);
      if (stale) out.push(stale);
    } catch { /* nuot-loi: Core không trả lời — không kết luận bản chính sách (cửa nạp còn kiểm policyRefs) */ }
  }
  const lines = evaluateLines(draft.lines);
  if (!lines.length) return out;
  const at = draft.offlineCreatedAt ? vnClock(draft.offlineCreatedAt) : null;
  const coupons = couponCodes(draft);
  try {
    const core = await ctx.actions.call<Recomputed>('core.policy.evaluate', {
      docDate: draft.businessDate, branchCode, ...(channel ? { channel } : {}), lines, orderType: 'retail',
      ...(at ? { at } : {}), ...(coupons.length ? { coupons } : {}), ...(keys.length ? { policies: keys.slice(0, 50).map((key) => ({ key })) } : {}),
    });
    const diff = comparePromo(draft.lines, core);
    if (diff) out.push(diff);
  } catch { /* nuot-loi: Core không tính được (mất mạng nội bộ, dữ liệu lạ) — không kết luận khuyến mại */ }
  return out;
}

/** Ghi dòng chờ duyệt cùng giao dịch với đơn (chỉ khi có lý do). */
export async function recordReview(tx: Tx, ctx: ActionContext, r: {
  orderId: string; orderCode: string; branchCode: string; businessDate: string; offlineCreatedAt?: string | undefined; total: number; clientTotal: number; reasons: readonly OfflineReason[];
}): Promise<void> {
  if (!r.reasons.length) return;
  const at = r.offlineCreatedAt && Number.isFinite(Date.parse(r.offlineCreatedAt)) ? r.offlineCreatedAt : null;
  await sql`INSERT INTO mod_pos.offline_reviews (tenant_id, order_id, order_code, branch_code, business_date, offline_created_at, total, client_total, reasons, cashier_name)
    VALUES (${ctx.tenant.id}, ${r.orderId}, ${r.orderCode}, ${r.branchCode}, ${r.businessDate}, ${at}, ${r.total}, ${r.clientTotal}, ${JSON.stringify(r.reasons)}::jsonb, ${ctx.actor.name || null})`.execute(tx);
}

type ReviewRow = {
  order_id: string; order_code: string; branch_code: string; business_date: string; offline_created_at: Date | null; total: string; client_total: string;
  reasons: OfflineReason[]; status: 'pending_approval' | 'approved'; cashier_name: string | null; received_at: Date;
  decided_by: string | null; decided_by_name: string | null; decided_at: Date | null; decision_note: string | null;
};
const COLS = sql`order_id, order_code, branch_code, business_date::text AS business_date, offline_created_at, total, client_total, reasons, status, cashier_name,
  received_at, decided_by, decided_by_name, decided_at, decision_note`;
const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
function toReview(r: ReviewRow) {
  return {
    orderId: r.order_id, orderCode: r.order_code, branchCode: r.branch_code, businessDate: r.business_date, offlineCreatedAt: iso(r.offline_created_at),
    total: Number(r.total), clientTotal: Number(r.client_total), reasons: r.reasons, status: r.status, cashierName: r.cashier_name ?? '', receivedAt: iso(r.received_at),
    decidedBy: r.decided_by, decidedByName: r.decided_by_name ?? '', decidedAt: iso(r.decided_at), note: r.decision_note ?? '',
  };
}
export type OfflineReview = ReturnType<typeof toReview>;

/** BH13 thẻ "Đơn mất mạng chờ duyệt": lọc trạng thái, ngày bán, cửa hàng; chờ duyệt lên đầu. `pending` = số đơn chờ duyệt của bộ lọc ngày / cửa hàng. */
export async function listReviews(tx: Tx, f: { status?: 'pending_approval' | 'approved' | undefined; from?: string | undefined; to?: string | undefined; branches: string[]; page: number; pageSize: number }) {
  const scope = sql`TRUE ${f.from ? sql`AND business_date >= ${f.from}` : sql``} ${f.to ? sql`AND business_date <= ${f.to}` : sql``}
    ${f.branches.length ? sql`AND branch_code IN (${sql.join(f.branches)})` : sql``}`;
  const where = sql`${scope} ${f.status ? sql`AND status = ${f.status}` : sql``}`;
  const n = Number((await sql<{ n: string }>`SELECT count(*) AS n FROM mod_pos.offline_reviews WHERE ${where}`.execute(tx)).rows[0]!.n);
  const pending = Number((await sql<{ n: string }>`SELECT count(*) AS n FROM mod_pos.offline_reviews WHERE ${scope} AND status = 'pending_approval'`.execute(tx)).rows[0]!.n);
  const rows = (await sql<ReviewRow>`SELECT ${COLS} FROM mod_pos.offline_reviews WHERE ${where}
    ORDER BY (status = 'pending_approval') DESC, business_date DESC, received_at DESC, id DESC LIMIT ${f.pageSize} OFFSET ${(f.page - 1) * f.pageSize}`.execute(tx)).rows;
  return { items: rows.map(toReview), total: n, pending };
}

/** Duyệt (xác nhận đã xem, chấp nhận số đã thu). Đã duyệt rồi → trả kết quả cũ (không ghi lại). */
export async function approveReview(tx: Tx, ctx: ActionContext, orderId: string, note?: string): Promise<OfflineReview> {
  const r = (await sql<ReviewRow>`SELECT ${COLS} FROM mod_pos.offline_reviews WHERE order_id = ${orderId} FOR UPDATE`.execute(tx)).rows[0];
  if (!r) throw Errors.notFound(`đơn mất mạng chờ duyệt ${orderId}`);
  if (r.status === 'approved') return toReview(r);
  const done = (await sql<ReviewRow>`UPDATE mod_pos.offline_reviews SET status = 'approved', decided_by = ${ctx.actor.id}, decided_by_name = ${ctx.actor.name || null},
      decided_at = now(), decision_note = ${note?.trim() || null}
    WHERE order_id = ${orderId} AND status = 'pending_approval' RETURNING ${COLS}`.execute(tx)).rows[0]!;
  return toReview(done);
}
