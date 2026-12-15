/**
 * Đọc quản trị bán lẻ (phiếu NT-BH-008) — kế toán / quản lý xem đơn, phiếu trả, ca, tổng quan của NHIỀU chi nhánh (quyền module
 * `pos:report`). Chỉ đọc bảng của module; trạng thái chứng từ sổ là trạng thái lúc nộp (doc_status). Chạy trong ctx.data.module.
 */
import { sql, type ActionContext } from '@bizcity/module-sdk';
import { dashboard, orderPayments, type OrderSnap, type ReturnSnap } from './domain/shifts.js';
import { methodsOf, summaryOf, type ShiftRow } from './shifts.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: BH13 lọc / hiện kênh bán (đóng góp)
import { orderChannelSql } from './channels.js';
import { channelKey } from './domain/channels.js';
// [2026-11-30 09:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: BH13 lọc / hiện trạng thái giao của đơn giao máy bán (đóng góp)
import { deliveriesOf, deliveryWhere, type DeliveryFilter } from './delivery.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];

/** "CN01,CN02" → ['CN01','CN02']; rỗng = mọi chi nhánh. */
export const branchList = (s?: string) => [...new Set((s ?? '').split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 500);
const inBranches = (col: string, list: string[]) => (list.length ? sql`AND ${sql.ref(col)} IN (${sql.join(list)})` : sql``);

export type Range = { from: string; to: string; branches: string[] };
export type Page = { page: number; pageSize: number };

export async function adminOrders(tx: Tx, f: Range & Page & { q?: string; status?: string; cashier?: string; stockShort?: boolean; saleSource?: string; channelNames?: Record<string, string>; delivery?: DeliveryFilter; staleDays?: number; today?: string }) {
  const q = f.q?.trim();
  const where = sql`o.business_date BETWEEN ${f.from} AND ${f.to} ${inBranches('o.branch_code', f.branches)}
    ${f.status ? sql`AND o.status = ${f.status}` : sql``}
    ${f.cashier ? sql`AND o.cashier_name ILIKE ${`%${f.cashier.trim()}%`}` : sql``}
    ${f.saleSource ? sql`AND ${orderChannelSql('o.snapshot')} = ${channelKey(f.saleSource)}` : sql``}
    ${f.stockShort ? sql`AND (o.snapshot ? 'stockShortOffline' OR o.snapshot ? 'priceChangedOffline')` : sql``}
    ${deliveryWhere(f.delivery, f.today ?? f.to, f.staleDays ?? 5)}
    ${q ? sql`AND (o.code ILIKE ${`%${q}%`} OR o.snapshot->'customer'->>'phone' ILIKE ${`%${q}%`} OR o.snapshot->'customer'->>'name' ILIKE ${`%${q}%`})` : sql``}`;
  // [2026-11-29 03:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 T4: "Đã hoàn" theo shop bán gốc (gồm phiếu trả ở shop khác) + phần trả ở shop khác (đóng góp)
  const agg = (await sql<{ n: string; total: string | null; returned: string | null; returned_other: string | null }>`
    SELECT count(*) AS n, sum(o.total) FILTER (WHERE o.status = 'completed') AS total,
           (SELECT sum(r.refund_total) FROM mod_pos.returns r WHERE r.order_id IN (SELECT o.order_id FROM mod_pos.orders o WHERE ${where})) AS returned,
           (SELECT sum(r.refund_total) FROM mod_pos.returns r JOIN mod_pos.orders o2 ON o2.order_id = r.order_id
             WHERE r.branch_code <> o2.branch_code AND r.order_id IN (SELECT o.order_id FROM mod_pos.orders o WHERE ${where})) AS returned_other
      FROM mod_pos.orders o WHERE ${where}`.execute(tx)).rows[0]!;
  const rows = (await sql<{
    order_id: string; code: string; branch_code: string; business_date: string; created_at: Date; status: string; total: string; tax_total: string;
    doc_key: string; doc_status: string; cashier_name: string | null; snapshot: OrderSnap & Record<string, unknown>; draft: { shiftId?: string; note?: string };
  }>`
    SELECT o.order_id, o.code, o.branch_code, o.business_date::text AS business_date, o.created_at, o.status, o.total, o.tax_total, o.doc_key,
           o.doc_status, o.cashier_name, o.snapshot, o.draft
      FROM mod_pos.orders o WHERE ${where}
     ORDER BY o.created_at DESC, o.id DESC LIMIT ${f.pageSize} OFFSET ${(f.page - 1) * f.pageSize}`.execute(tx)).rows;
  // NT-BH-073: thông tin + trạng thái giao của các đơn giao trong trang.
  const deliveryOf = await deliveriesOf(tx, rows.map((r) => r.order_id), f.staleDays ?? 5, f.today);
  const { cashCode, methodNames } = await methodsOf(tx);
  const total = Number(agg.total ?? 0);
  const returned = Number(agg.returned ?? 0);
  // NT-BH-070: tiền đã hoàn của từng đơn và các cửa hàng đã nhận trả (đơn trả ở shop khác hiện mã shop nhận).
  const ids = rows.map((r) => r.order_id);
  const backOf = new Map((ids.length ? (await sql<{ order_id: string; refund: string; shops: string[] }>`
    SELECT order_id, sum(refund_total) AS refund, array_agg(DISTINCT branch_code ORDER BY branch_code) AS shops
      FROM mod_pos.returns WHERE order_id IN (${sql.join(ids)}) GROUP BY order_id`.execute(tx)).rows : []).map((r) => [r.order_id, r]));
  return {
    items: rows.map((r) => {
      const snap = r.snapshot as OrderSnap & { customer?: { name?: string; phone?: string }; lines?: unknown[]; zBill?: { lines?: unknown[] }; stockShortOffline?: unknown[]; priceChangedOffline?: unknown[]; saleSourceName?: string };
      const saleSource = channelKey(snap.saleSource);
      return {
        id: r.order_id, code: r.code, branchCode: r.branch_code, businessDate: r.business_date, createdAt: r.created_at.toISOString(), status: r.status,
        total: Number(r.total), taxTotal: Number(r.tax_total), docKey: r.doc_key, docStatus: r.doc_status, cashier: r.cashier_name ?? '',
        returned: Number(backOf.get(r.order_id)?.refund ?? 0), returnedAt: backOf.get(r.order_id)?.shops ?? [],
        // Kênh lưu trên đơn: tên lúc bán (đơn cũ vẫn hiện tên khi kênh đã ngừng); đơn không có tên → tên trong danh mục.
        saleSource, saleSourceName: snap.saleSourceName ?? f.channelNames?.[saleSource] ?? saleSource,
        shiftId: r.draft?.shiftId ?? '',
        // [2026-12-14 05:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-123 (kèm lỗi tester ghi chú hoá đơn): BH13 cột Ghi chú — bản chụp; đơn cũ lấy ở draft (đóng góp)
        note: String((snap as { note?: string }).note ?? r.draft?.note ?? '').trim(),
        customerName: snap.customer?.name ?? '', customerPhone: snap.customer?.phone ?? '',
        payments: orderPayments(snap, cashCode).map((p) => ({ ...p, name: methodNames[p.method] ?? p.method })), lines: [...(snap.lines ?? []), ...(snap.zBill?.lines ?? [])],
        stockShortOffline: snap.stockShortOffline ?? [],
        priceChangedOffline: snap.priceChangedOffline ?? [],
        delivery: deliveryOf.get(r.order_id) ?? null,
      };
    }),
    meta: { page: f.page, pageSize: f.pageSize, total: Number(agg.n), sums: { orders: Number(agg.n), total, returned, net: total - returned, returnedOtherShop: Number(agg.returned_other ?? 0) } },
  };
}

// [2026-11-29 03:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 T4: BH14 lọc theo shop bán gốc, chỉ phiếu trả khác shop, gom theo shop bán gốc × shop nhận (đóng góp)
/**
 * BH14: `branches` = cửa hàng nhận trả (nơi ghi sổ); `orderBranches` = shop bán gốc của đơn; `crossOnly` = chỉ phiếu trả ở shop khác shop bán.
 * meta.sums.crossShop = tiền hoàn của phiếu trả khác shop; meta.byOrigin = gom theo shop bán gốc × shop nhận (chấm doanh số theo shop bán, T4).
 */
export async function adminReturns(tx: Tx, f: Range & Page & { q?: string; orderBranches?: string[]; crossOnly?: boolean }) {
  const q = f.q?.trim();
  const where = sql`r.business_date BETWEEN ${f.from} AND ${f.to} ${inBranches('r.branch_code', f.branches)}
    ${inBranches('o.branch_code', f.orderBranches ?? [])}
    ${f.crossOnly ? sql`AND r.branch_code <> o.branch_code` : sql``}
    ${q ? sql`AND (r.code ILIKE ${`%${q}%`} OR o.code ILIKE ${`%${q}%`})` : sql``}`;
  const agg = (await sql<{ n: string; total: string | null; cross_total: string | null; cross_n: string }>`
    SELECT count(*) AS n, sum(r.refund_total) AS total, sum(r.refund_total) FILTER (WHERE r.branch_code <> o.branch_code) AS cross_total,
           count(*) FILTER (WHERE r.branch_code <> o.branch_code) AS cross_n
      FROM mod_pos.returns r JOIN mod_pos.orders o ON o.order_id = r.order_id WHERE ${where}`.execute(tx)).rows[0]!;
  const byOrigin = (await sql<{ order_branch_code: string; branch_code: string; n: string; refund: string; tax: string }>`
    SELECT o.branch_code AS order_branch_code, r.branch_code, count(*) AS n, sum(r.refund_total) AS refund, sum(r.refund_tax) AS tax
      FROM mod_pos.returns r JOIN mod_pos.orders o ON o.order_id = r.order_id WHERE ${where}
     GROUP BY o.branch_code, r.branch_code ORDER BY o.branch_code, r.branch_code`.execute(tx)).rows;
  const rows = (await sql<{
    return_id: string; code: string; order_code: string; order_id: string; branch_code: string; business_date: string; created_at: Date; refund_method: string;
    refund_total: string; refund_net: string; refund_tax: string; reason: string; approved_by: string | null; approval_note: string | null;
    exchange_order_id: string | null; doc_status: string; cashier_name: string | null; snapshot: { lines?: unknown[] }; order_branch_code: string; doc_key: string;
  }>`
    SELECT r.return_id, r.code, o.code AS order_code, r.order_id, r.branch_code, o.branch_code AS order_branch_code, r.business_date::text AS business_date, r.created_at, r.refund_method,
           r.refund_total, r.refund_net, r.refund_tax, r.reason, r.approved_by, r.approval_note, r.exchange_order_id, r.doc_status, r.cashier_name, r.snapshot, r.doc_key
      FROM mod_pos.returns r JOIN mod_pos.orders o ON o.order_id = r.order_id WHERE ${where}
     ORDER BY r.created_at DESC, r.id DESC LIMIT ${f.pageSize} OFFSET ${(f.page - 1) * f.pageSize}`.execute(tx)).rows;
  const { methodNames } = await methodsOf(tx);
  return {
    items: rows.map((r) => ({
      // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-030 Q1: cửa hàng bán của đơn gốc (trả ở cửa hàng khác cùng MST) (đóng góp)
      id: r.return_id, code: r.code, orderId: r.order_id, orderCode: r.order_code, branchCode: r.branch_code, orderBranchCode: r.order_branch_code, businessDate: r.business_date,
      createdAt: r.created_at.toISOString(), refundMethod: r.refund_method, refundMethodName: methodNames[r.refund_method] ?? r.refund_method,
      refundTotal: Number(r.refund_total), refundNet: Number(r.refund_net), refundTax: Number(r.refund_tax), reason: r.reason,
      approvedBy: r.approved_by ?? '', approvalNote: r.approval_note ?? '', exchange: r.exchange_order_id !== null, docStatus: r.doc_status,
      cashier: r.cashier_name ?? '', lines: r.snapshot?.lines ?? [],
      // [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: mã chứng từ nguồn để màn mở chứng từ kế toán (đóng góp)
      docKey: r.doc_key,
    })),
    meta: {
      page: f.page, pageSize: f.pageSize, total: Number(agg.n),
      sums: { returns: Number(agg.n), refundTotal: Number(agg.total ?? 0), crossShop: Number(agg.cross_total ?? 0), crossShopReturns: Number(agg.cross_n) },
      byOrigin: byOrigin.map((b) => ({
        orderBranchCode: b.order_branch_code, branchCode: b.branch_code, crossShop: b.order_branch_code !== b.branch_code,
        returns: Number(b.n), refundTotal: Number(b.refund), refundTax: Number(b.tax),
      })),
    },
  };
}

/** Sổ ca: ca mở trong khoảng ngày. Ca đã chốt lấy biên bản lúc chốt; ca đang mở tính tới lúc này. */
export async function adminShifts(tx: Tx, f: Range & { diffOnly?: boolean; alert: number }) {
  const rows = (await sql<ShiftRow & { counted_cash: string | null; expected_cash: string | null; difference: string | null; forced: boolean; note: string | null; closed_by: string | null }>`
    SELECT shift_id, branch_code, status, opened_at, opened_by_name, opening_cash, closed_at, report, counted_cash, expected_cash, difference, forced, note, closed_by
      FROM mod_pos.shifts
     WHERE (opened_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN ${f.from} AND ${f.to} ${inBranches('branch_code', f.branches)}
     ORDER BY opened_at DESC LIMIT 1000`.execute(tx)).rows;
  const items = [];
  for (const s of rows) {
    const closed = s.status === 'closed' && s.report;
    const rep = (closed ? s.report : await summaryOf(tx, s)) as Record<string, unknown>;
    const difference = s.difference === null ? null : Number(s.difference);
    const item = {
      id: s.shift_id, branchCode: s.branch_code, status: s.status, openedAt: s.opened_at.toISOString(), closedAt: s.closed_at?.toISOString() ?? null,
      cashier: s.opened_by_name, openingCash: Number(s.opening_cash), orderCount: Number(rep.orderCount ?? 0), total: Number(rep.total ?? 0),
      cashSales: Number(rep.cashSales ?? 0), cashRefunds: Number(rep.cashRefunds ?? 0),
      // [2026-12-14 09:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: tiền mặt chuyển ra / vào két bằng phiếu chuyển tiền trong ca (ca chốt trước 14/12 không có = 0) (đóng góp)
      cashTransferNet: Number(rep.cashTransferIn ?? 0) - Number(rep.cashTransferOut ?? 0),
      cashTransfers: (rep.cashTransfers as unknown[] | undefined) ?? [],
      expectedCash: Number(s.expected_cash ?? rep.expectedCash ?? 0),
      countedCash: s.counted_cash === null ? null : Number(s.counted_cash), difference, forced: s.forced, note: s.note ?? '',
      // Vượt ngưỡng Cài đặt bán hàng (bizcity.pos.cash_diff_alert; 0 = mọi chênh lệch).
      alert: difference !== null && difference !== 0 && Math.abs(difference) >= f.alert,
      byPayment: (rep.byPayment as unknown[]) ?? [],
      // Phiếu kế toán chênh lệch két (NT-BH-014): trạng thái lúc chốt ca; sửa lỗi / ghi sổ lại xem ở ACC14.
      journal: (closed ? (s.report as { journal?: unknown }).journal ?? null : null) as { docKey: string; docNo: string; status: string; amount: number; error?: string } | null,
    };
    if (!f.diffOnly || (difference !== null && difference !== 0)) items.push(item);
  }
  return items;
}

export async function adminDashboard(tx: Tx, f: Range, saleSourceNames: Record<string, string>) {
  const orders = (await sql<{ snapshot: OrderSnap; status: string; branch_code: string }>`
    SELECT snapshot, status, branch_code FROM mod_pos.orders WHERE business_date BETWEEN ${f.from} AND ${f.to} ${inBranches('branch_code', f.branches)}`.execute(tx)).rows;
  // [2026-11-30 03:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-075 T6: phiếu trả mang kênh của đơn gốc (bySaleSource có trả hàng, thuần — như máy bán) (đóng góp)
  const returns = (await sql<{ refund_method: string; refund_total: string; branch_code: string; channel: string }>`
    SELECT r.refund_method, r.refund_total, r.branch_code, ${orderChannelSql('o.snapshot')} AS channel
      FROM mod_pos.returns r JOIN mod_pos.orders o ON o.order_id = r.order_id
     WHERE r.business_date BETWEEN ${f.from} AND ${f.to} ${inBranches('r.branch_code', f.branches)}`.execute(tx)).rows;
  const ret: (ReturnSnap & { branch: string })[] = returns.map((r) => ({ refundMethod: r.refund_method, refundTotal: Number(r.refund_total), branch: r.branch_code, saleSource: r.channel }));
  const snaps = orders.map((o) => ({ ...o.snapshot, status: o.status, branch: o.branch_code }));
  const d = dashboard({ from: f.from, to: f.to, orders: snaps, returns: ret, ...(await methodsOf(tx)), saleSourceNames });
  const by = new Map<string, { orders: number; total: number; returnTotal: number }>();
  for (const o of snaps) if (o.status === 'completed') { const b = by.get(o.branch) ?? { orders: 0, total: 0, returnTotal: 0 }; b.orders++; b.total += o.total; by.set(o.branch, b); }
  for (const r of ret) { const b = by.get(r.branch) ?? { orders: 0, total: 0, returnTotal: 0 }; b.returnTotal += r.refundTotal; by.set(r.branch, b); }
  const names = new Map((await sql<{ code: string; name: string }>`SELECT code, name FROM bizcity_read.branches`.execute(tx)).rows.map((b) => [b.code, b.name]));
  return {
    ...d,
    byBranch: [...by].map(([code, v]) => ({ code, name: names.get(code) ?? code, ...v, net: v.total - v.returnTotal })).sort((a, b) => b.total - a.total),
  };
}
