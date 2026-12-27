/**
 * Đọc / ghi CSDL của module trace3 (một tệp). Bảng riêng mod_trace3.*, danh mục và số kho đọc qua bizcity_read.* (không ghi). RLS lọc theo đơn vị.
 * Số lượng còn lại của VnUid ở từng kho suy từ lịch sử (`holdings`): lần quét của phiếu không còn dòng kho (bị huỷ) thì không tính, không chờ ai sửa tay.
 */
// [2026-12-27 07:56 PM khanhtd] NGHIEM-THU — NT-KHO-019: kho dữ liệu của module Trace 3 (đóng góp)
import { Errors, sql, type ActionContext } from '@bizcity/module-sdk';
import { fromInt, toInt } from './domain/uid.js';

export type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
export type Status = 'in_stock' | 'out' | 'opened' | 'cancelled';
const num = (v: string | number | null | undefined): number => fromInt(toInt(v ?? 0));
const iso = (d: Date | string): string => new Date(d).toISOString();

/* ── kho, mặt hàng, tồn (chỉ đọc) ── */

export interface Warehouse { code: string; name: string; branchCode: string; isDefault: boolean }
export async function warehousesOf(tx: Tx, branch: string): Promise<Warehouse[]> {
  return (await sql<{ code: string; name: string; branch_code: string; is_default: boolean }>`
    SELECT code, name, branch_code, is_default FROM bizcity_read.warehouses WHERE branch_code = ${branch} AND is_active ORDER BY is_default DESC, code`.execute(tx)).rows
    .map((r) => ({ code: r.code, name: r.name, branchCode: r.branch_code, isDefault: r.is_default }));
}
export async function warehouse(tx: Tx, branch: string, code: string): Promise<Warehouse> {
  const w = (await warehousesOf(tx, branch)).find((x) => x.code === code);
  if (!w) throw Errors.validation(`Kho ${code || '(trống)'} không thuộc chi nhánh ${branch || '(trống)'} hoặc đã ngừng dùng`, { field: 'warehouseCode' });
  return w;
}
/** Dòng sổ cũ không ghi mã kho thuộc kho mặc định của chi nhánh. */
const atWarehouse = (w: Warehouse) => sql`branch_code = ${w.branchCode} AND (warehouse_code = ${w.code} ${w.isDefault ? sql`OR COALESCE(warehouse_code, '') = ''` : sql``})`;

export interface Item { itemId: string; sku: string; name: string; baseUnit: string }
export async function itemBySku(tx: Tx, sku: string): Promise<Item> {
  const r = (await sql<{ item_id: string | null; sku: string; name: string; unit: string }>`
    SELECT item_id, sku, name, unit FROM bizcity_read.products WHERE sku = ${sku}`.execute(tx)).rows[0];
  if (!r) throw Errors.validation(`Không có mặt hàng ${sku || '(trống)'}`, { field: 'sku' });
  if (!r.item_id) throw Errors.validation(`Mặt hàng ${sku} chưa có định danh trong danh mục`, { field: 'sku' });
  return { itemId: r.item_id, sku: r.sku, name: r.name, baseUnit: r.unit };
}
/** Đơn vị tính đã khai tỉ lệ quy đổi; đơn vị gốc luôn có, tỉ lệ 1. */
export async function unitsOf(tx: Tx, branch: string, item: Item): Promise<{ unit: string; ratio: number }[]> {
  const rows = (await sql<{ unit: string; ratio: string }>`
    SELECT unit, ratio::text FROM bizcity_read.branch_prices WHERE branch_code = ${branch} AND item_id = ${item.itemId} AND ratio > 0 ORDER BY ratio DESC, unit`.execute(tx)).rows;
  return [...rows.filter((r) => r.unit !== item.baseUnit).map((r) => ({ unit: r.unit, ratio: num(r.ratio) })), { unit: item.baseUnit, ratio: 1 }];
}
export async function stockOf(tx: Tx, w: Warehouse, itemId: string): Promise<number> {
  return num((await sql<{ q: string | null }>`SELECT sum(qty)::text AS q FROM bizcity_read.stock_on_hand WHERE ${atWarehouse(w)} AND item_id = ${itemId}`.execute(tx)).rows[0]?.q);
}
export interface Lot { lotNo: string; expDate: string | null; stock: number }
export async function lotsOf(tx: Tx, w: Warehouse, itemId: string): Promise<Lot[]> {
  return (await sql<{ lot_no: string; exp: string | null; q: string }>`
    SELECT lot_no, exp_date::text AS exp, sum(qty)::text AS q FROM bizcity_read.lot_on_hand
     WHERE ${atWarehouse(w)} AND item_id = ${itemId} GROUP BY lot_no, exp_date ORDER BY exp_date NULLS LAST, lot_no`.execute(tx)).rows
    .map((r) => ({ lotNo: r.lot_no, expDate: r.exp, stock: num(r.q) }));
}

/* ── phiếu trong sổ kho (chỉ đọc) ── */

export interface DocHead { docKey: string; docNo: string; docDate: string; docType: string; partnerName: string | null }
export interface DocLeg { branchCode: string; warehouseCode: string; itemId: string; sku: string; name: string; unit: string; qty: number }
export interface DocLot { itemId: string; lotNo: string; expDate: string | null; qty: number }
export interface Doc extends DocHead { legs: DocLeg[]; lots: DocLot[] }
/** Phiếu còn hiệu lực trong sổ kho; null = không có, chưa ghi sổ hoặc đã huỷ. Số lượng theo đơn vị gốc, âm = xuất. */
export async function docOf(tx: Tx, docKey: string): Promise<Doc | null> {
  const rows = (await sql<{ doc_no: string; doc_date: string; doc_type: string; partner_name: string | null; branch_code: string; warehouse_code: string; item_id: string; sku: string; name: string; unit: string; q: string }>`
    SELECT max(m.doc_no) AS doc_no, max(m.doc_date)::text AS doc_date, max(m.doc_type) AS doc_type, max(m.partner_name) AS partner_name, m.branch_code,
           COALESCE(NULLIF(m.warehouse_code, ''), (SELECT w.code FROM bizcity_read.warehouses w WHERE w.branch_code = m.branch_code AND w.is_default LIMIT 1), '') AS warehouse_code,
           m.item_id, max(m.sku) AS sku, max(m.name) AS name, max(m.unit) AS unit, sum(m.qty)::text AS q
      FROM bizcity_read.stock_moves m WHERE m.doc_key = ${docKey} AND m.item_id IS NOT NULL
     GROUP BY m.branch_code, 6, m.item_id ORDER BY max(m.sku), 6`.execute(tx)).rows;
  if (!rows.length) return null;
  const lots = (await sql<{ item_id: string; lot_no: string; exp: string | null; q: string }>`
    SELECT item_id, lot_no, exp_date::text AS exp, sum(qty)::text AS q FROM bizcity_read.document_lots
     WHERE doc_key = ${docKey} AND item_id IS NOT NULL GROUP BY item_id, lot_no, exp_date ORDER BY item_id, exp_date NULLS LAST, lot_no`.execute(tx)).rows;
  const h = rows[0]!;
  return {
    docKey, docNo: h.doc_no, docDate: h.doc_date, docType: h.doc_type, partnerName: h.partner_name,
    legs: rows.map((r) => ({ branchCode: r.branch_code, warehouseCode: r.warehouse_code, itemId: r.item_id, sku: r.sku, name: r.name, unit: r.unit, qty: num(r.q) })),
    lots: lots.map((r) => ({ itemId: r.item_id, lotNo: r.lot_no, expDate: r.exp, qty: num(r.q) })),
  };
}
export const branchesOfDoc = async (tx: Tx, docKey: string): Promise<string[]> =>
  (await sql<{ b: string }>`SELECT DISTINCT branch_code AS b FROM bizcity_read.stock_moves WHERE doc_key = ${docKey}`.execute(tx)).rows.map((r) => r.b);

/** Danh sách phiếu kho: `receipt` = có hàng vào (chọn khi tạo VnUid theo đợt nhập); `scan` = phiếu quét được (xuất, trả lại, chuyển kho), kèm số VnUid đã quét. */
export async function listDocs(tx: Tx, f: { dir: 'receipt' | 'scan'; branches: readonly string[] | null; warehouseCode?: string; from: string; to: string; q?: string; limit: number }) {
  const like = `%${(f.q ?? '').replace(/[%_\\]/g, '\\$&')}%`;
  return (await sql<{ doc_key: string; doc_no: string; doc_date: string; doc_type: string; partner_name: string | null; branch_code: string; warehouse_code: string; items: number; in_qty: string; out_qty: string; scanned: number }>`
    WITH d AS (
      SELECT doc_key, max(doc_no) AS doc_no, max(doc_date) AS doc_date, max(doc_type) AS doc_type, max(partner_name) AS partner_name,
             string_agg(DISTINCT branch_code, ', ') AS branch_code, string_agg(DISTINCT NULLIF(warehouse_code, ''), ', ') AS warehouse_code,
             count(DISTINCT item_id)::int AS items, COALESCE(sum(qty) FILTER (WHERE qty > 0), 0) AS in_qty, COALESCE(-sum(qty) FILTER (WHERE qty < 0), 0) AS out_qty
        FROM bizcity_read.stock_moves
       WHERE doc_date BETWEEN ${f.from}::date AND ${f.to}::date AND item_id IS NOT NULL
         AND ${f.dir === 'receipt' ? sql`qty > 0` : sql`doc_type <> 'purchase'`}
         AND ${f.branches ? sql`branch_code = ANY(${[...f.branches]}::text[])` : sql`true`}
         AND ${f.warehouseCode ? sql`warehouse_code = ${f.warehouseCode}` : sql`true`}
         AND ${f.q ? sql`(doc_no ILIKE ${like} OR partner_name ILIKE ${like} OR sku ILIKE ${like})` : sql`true`}
       GROUP BY doc_key)
    SELECT d.doc_key, d.doc_no, d.doc_date::text, d.doc_type, d.partner_name, d.branch_code, COALESCE(d.warehouse_code, '') AS warehouse_code, d.items, d.in_qty::text, d.out_qty::text,
           (SELECT count(*)::int FROM mod_trace3.uid_events e WHERE e.doc_key = d.doc_key AND e.kind IN ('out', 'in', 'move')
              AND NOT EXISTS (SELECT 1 FROM mod_trace3.uid_events r WHERE r.reversed_event_id = e.event_id)) AS scanned
      FROM d ORDER BY d.doc_date DESC, d.doc_no DESC LIMIT ${f.limit}`.execute(tx)).rows
    .map((r) => ({ docKey: r.doc_key, docNo: r.doc_no, docDate: r.doc_date, docType: r.doc_type, partnerName: r.partner_name, branchCode: r.branch_code, warehouseCode: r.warehouse_code,
      items: r.items, inQty: num(r.in_qty), outQty: num(r.out_qty), scanned: r.scanned }));
}

/* ── VnUid ── */

/** Dòng lịch sử `e` còn hiệu lực: chưa bị bỏ quét và phiếu của nó còn trong sổ kho. */
const NOT_REVERSED = sql`NOT EXISTS (SELECT 1 FROM mod_trace3.uid_events r WHERE r.reversed_event_id = e.event_id)`;
const DOC_LIVE = sql`EXISTS (SELECT 1 FROM bizcity_read.stock_moves m WHERE m.doc_key = e.doc_key)`;
type Cond = ReturnType<typeof sql>;
/** Vào / ra từng kho của các VnUid thoả `cond` (bảng uids tên `hu`): tổng thô, có thể âm khi một phiếu giữa chừng bị huỷ. */
const legs = (cond: Cond) => sql`(
  SELECT e.uid_id, hu.ratio, g.b, g.w, sum(g.q) AS raw FROM mod_trace3.uids hu JOIN mod_trace3.uid_events e ON e.uid_id = hu.uid_id
   CROSS JOIN LATERAL (VALUES (e.from_branch, e.from_warehouse, -e.qty), (e.to_branch, e.to_warehouse, e.qty)) g(b, w, q)
   WHERE NOT hu.cancelled AND ${cond} AND g.b IS NOT NULL AND e.qty IS NOT NULL AND ${NOT_REVERSED} AND (e.doc_key IS NULL OR ${DOC_LIVE})
   GROUP BY e.uid_id, hu.ratio, g.b, g.w)`;
/** Số lượng gốc còn lại của VnUid ở từng kho. Phiếu giữa chừng bị huỷ làm một kho âm hoặc tổng vượt cả thùng thì chia lại cho tổng nằm trong 0…ratio. */
const holdings = (cond: Cond) => sql`(
  SELECT z.uid_id, z.b AS branch_code, z.w AS warehouse_code, z.qty FROM (
    SELECT l.uid_id, l.b, l.w, round(greatest(l.raw, 0) * least(greatest(sum(l.raw) OVER p, 0), l.ratio) / NULLIF(sum(greatest(l.raw, 0)) OVER p, 0), 4) AS qty
      FROM ${legs(cond)} l WINDOW p AS (PARTITION BY l.uid_id)) z WHERE z.qty > 0)`;
/** VnUid kèm số còn lại và trạng thái. `branches`: mọi chi nhánh từng giữ (được tra). `doc_gone`: phiếu quét gần nhất không còn trong sổ kho. */
const EFF = sql`(
  SELECT u.uid_id, u.code, u.batch_id, u.item_id, u.lot_no, u.exp_date, u.ratio, u.print_count, h.remaining, t.branches, d.doc_key, d.doc_no, d.doc_date, d.partner_name, COALESCE(d.gone, false) AS doc_gone,
         CASE WHEN u.cancelled THEN 'cancelled' WHEN h.remaining = 0 THEN 'out' WHEN h.remaining < u.ratio OR h.places > 1 THEN 'opened' ELSE 'in_stock' END AS status,
         COALESCE(h.branch_code, o.b) AS branch_code, COALESCE(h.warehouse_code, o.w) AS warehouse_code
    FROM mod_trace3.uids u
    CROSS JOIN LATERAL (SELECT COALESCE(sum(x.qty), 0) AS remaining, count(*)::int AS places, string_agg(DISTINCT x.branch_code, ', ') AS branch_code, string_agg(DISTINCT x.warehouse_code, ', ') AS warehouse_code FROM ${holdings(sql`hu.uid_id = u.uid_id`)} x) h
    CROSS JOIN LATERAL (SELECT array_agg(DISTINCT g.b) AS branches FROM mod_trace3.uid_events e CROSS JOIN LATERAL (VALUES (e.from_branch), (e.to_branch)) g(b) WHERE e.uid_id = u.uid_id AND g.b IS NOT NULL) t
    LEFT JOIN LATERAL (SELECT COALESCE(e.from_branch, e.to_branch) AS b, COALESCE(e.from_warehouse, e.to_warehouse) AS w FROM mod_trace3.uid_events e WHERE e.uid_id = u.uid_id AND e.qty IS NOT NULL AND ${NOT_REVERSED} ORDER BY e.event_id DESC LIMIT 1) o ON true
    LEFT JOIN LATERAL (SELECT e.doc_key, e.doc_no, e.doc_date, e.partner_name, NOT ${DOC_LIVE} AS gone FROM mod_trace3.uid_events e
       WHERE e.uid_id = u.uid_id AND e.kind IN ('out', 'in', 'move') AND ${NOT_REVERSED} ORDER BY e.event_id DESC LIMIT 1) d ON true
)`;

/** Khoá để hai người cùng tạo VnUid cho phần tồn cuối thì người sau tính lại sau người trước. */
export async function lockItem(tx: Tx, tenantId: string, w: Warehouse, itemId: string): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`trace3:item:${tenantId}:${w.branchCode}:${w.code}:${itemId}`}, 0))`.execute(tx);
}
export async function lockDoc(tx: Tx, tenantId: string, docKey: string): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`trace3:doc:${tenantId}:${docKey}`}, 0))`.execute(tx);
}

/** Số lượng gốc đang có VnUid còn trong kho, theo lô ('' = VnUid không gắn lô). */
export async function taggedOf(tx: Tx, w: Warehouse, itemId: string): Promise<{ lotNo: string; expDate: string | null; qty: number }[]> {
  return (await sql<{ lot_no: string; exp: string | null; q: string }>`
    SELECT u.lot_no, u.exp_date::text AS exp, sum(x.qty)::text AS q FROM ${holdings(sql`hu.item_id = ${itemId}`)} x JOIN mod_trace3.uids u ON u.uid_id = x.uid_id
     WHERE x.branch_code = ${w.branchCode} AND x.warehouse_code = ${w.code} GROUP BY u.lot_no, u.exp_date`.execute(tx)).rows
    .map((r) => ({ lotNo: r.lot_no, expDate: r.exp, qty: num(r.q) }));
}
/** Số lượng gốc của một phiếu nhập đã có VnUid (kể cả đã xuất / mở; VnUid đã huỷ thì tạo lại được). */
export async function taggedOfReceipt(tx: Tx, docKey: string, itemId: string): Promise<{ lotNo: string; expDate: string | null; qty: number }[]> {
  return (await sql<{ lot_no: string; exp: string | null; q: string }>`
    SELECT u.lot_no, u.exp_date::text AS exp, sum(u.ratio)::text AS q FROM mod_trace3.uids u JOIN mod_trace3.uid_batches b ON b.batch_id = u.batch_id
     WHERE b.receipt_doc_key = ${docKey} AND u.item_id = ${itemId} AND NOT u.cancelled GROUP BY u.lot_no, u.exp_date`.execute(tx)).rows
    .map((r) => ({ lotNo: r.lot_no, expDate: r.exp, qty: num(r.q) }));
}

export interface NewBatch {
  batchId: string; requestId: string; scope: 'lot' | 'receipt' | 'item'; w: Warehouse; item: Item; lotNo: string; expDate: string | null;
  receipt: { docKey: string; docNo: string; partnerName: string | null } | null; unit: string; ratio: number; codes: string[];
}
export async function insertBatch(ctx: ActionContext, tx: Tx, b: NewBatch): Promise<void> {
  const t = ctx.tenant.id;
  await sql`INSERT INTO mod_trace3.uid_batches (batch_id, tenant_id, request_id, scope, branch_code, warehouse_code, item_id, sku, item_name, base_unit, lot_no, exp_date,
      receipt_doc_key, receipt_doc_no, supplier_name, unit, ratio, qty, created_by, created_by_name)
    VALUES (${b.batchId}, ${t}, ${b.requestId}, ${b.scope}, ${b.w.branchCode}, ${b.w.code}, ${b.item.itemId}, ${b.item.sku}, ${b.item.name}, ${b.item.baseUnit}, ${b.lotNo}, ${b.expDate}::date,
      ${b.receipt?.docKey ?? null}, ${b.receipt?.docNo ?? null}, ${b.receipt?.partnerName ?? null}, ${b.unit}, ${b.ratio}, ${b.codes.length}, ${ctx.actor.id}, ${ctx.actor.name})`.execute(tx);
  await sql`WITH n AS (
      INSERT INTO mod_trace3.uids (tenant_id, code, batch_id, item_id, lot_no, exp_date, ratio)
      SELECT ${t}, c, ${b.batchId}::uuid, ${b.item.itemId}, ${b.lotNo}, ${b.expDate}::date, ${b.ratio} FROM unnest(${b.codes}::text[]) WITH ORDINALITY AS x(c, i) ORDER BY i
      RETURNING uid_id)
    INSERT INTO mod_trace3.uid_events (tenant_id, uid_id, kind, qty, to_branch, to_warehouse, actor, actor_name)
    SELECT ${t}, uid_id, 'create', ${b.ratio}, ${b.w.branchCode}, ${b.w.code}, ${ctx.actor.id}, ${ctx.actor.name} FROM n ORDER BY uid_id`.execute(tx);
}
export async function batchByRequest(tx: Tx, requestId: string): Promise<string | null> {
  return (await sql<{ id: string }>`SELECT batch_id::text AS id FROM mod_trace3.uid_batches WHERE request_id = ${requestId}`.execute(tx)).rows[0]?.id ?? null;
}

interface BatchRow { batch_id: string; scope: 'lot' | 'receipt' | 'item'; branch_code: string; warehouse_code: string; sku: string; item_name: string; base_unit: string; lot_no: string; exp: string | null;
  receipt_doc_key: string | null; receipt_doc_no: string | null; supplier_name: string | null; unit: string; ratio: string; qty: number; created_by_name: string; created_at: Date; printed: number; in_stock: number; out: number }
export async function listBatches(tx: Tx, f: { id?: string; branches: readonly string[] | null; from?: string; to?: string; q?: string; limit: number }) {
  const like = `%${(f.q ?? '').replace(/[%_\\]/g, '\\$&')}%`;
  const rows = (await sql<BatchRow>`
    WITH b AS (SELECT * FROM mod_trace3.uid_batches b
       WHERE ${f.id ? sql`b.batch_id = ${f.id}::uuid` : sql`true`}
         AND ${f.branches ? sql`b.branch_code = ANY(${[...f.branches]}::text[])` : sql`true`}
         AND ${f.from ? sql`(b.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= ${f.from}::date` : sql`true`} AND ${f.to ? sql`(b.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= ${f.to}::date` : sql`true`}
         AND ${f.q ? sql`(b.sku ILIKE ${like} OR b.item_name ILIKE ${like} OR b.lot_no ILIKE ${like} OR b.receipt_doc_no ILIKE ${like})` : sql`true`}
       ORDER BY b.created_at DESC LIMIT ${f.limit})
    SELECT b.batch_id::text, b.scope, b.branch_code, b.warehouse_code, b.sku, b.item_name, b.base_unit, b.lot_no, b.exp_date::text AS exp, b.receipt_doc_key, b.receipt_doc_no, b.supplier_name, b.unit, b.ratio::text, b.qty,
           b.created_by_name, b.created_at, c.printed, c.in_stock, c.out
      FROM b CROSS JOIN LATERAL (SELECT count(*) FILTER (WHERE x.print_count > 0)::int AS printed, count(*) FILTER (WHERE x.status IN ('in_stock', 'opened'))::int AS in_stock, count(*) FILTER (WHERE x.status = 'out')::int AS out
        FROM ${EFF} x WHERE x.batch_id = b.batch_id) c ORDER BY b.created_at DESC`.execute(tx)).rows;
  return rows.map((r) => ({ id: r.batch_id, scope: r.scope, branchCode: r.branch_code, warehouseCode: r.warehouse_code, sku: r.sku, itemName: r.item_name, baseUnit: r.base_unit, lotNo: r.lot_no, expDate: r.exp,
    receiptDocKey: r.receipt_doc_key, receiptDocNo: r.receipt_doc_no, supplierName: r.supplier_name, unit: r.unit, ratio: num(r.ratio), qty: r.qty, baseQty: num(num(r.ratio) * r.qty),
    createdByName: r.created_by_name, createdAt: iso(r.created_at), printed: r.printed, inStock: r.in_stock, out: r.out }));
}

export interface UidFilter { code?: string; batchId?: string; docKey?: string; receiptDocKey?: string; itemId?: string; lotNo?: string; status?: Status; q?: string; branches: readonly string[] | null; limit: number }
/** VnUid theo bộ lọc, kèm lần tạo (tên hàng, đơn vị, phiếu nhập) và phiếu quét gần nhất còn hiệu lực. */
export async function listUids(tx: Tx, f: UidFilter) {
  const like = `%${(f.q ?? '').replace(/[%_\\]/g, '\\$&')}%`;
  const rows = (await sql<{ uid_id: string; code: string; status: Status; branch_code: string; warehouse_code: string; sku: string; item_name: string; unit: string; base_unit: string; ratio: string; remaining: string; scanned: string | null; lot_no: string; exp: string | null;
    batch_id: string; receipt_doc_key: string | null; receipt_doc_no: string | null; supplier_name: string | null; print_count: number; doc_key: string | null; doc_no: string | null; doc_date: string | null;
    partner_name: string | null; doc_gone: boolean; created_at: Date; total: number }>`
    SELECT x.uid_id::text, x.code, x.status, x.branch_code, x.warehouse_code, b.sku, b.item_name, b.unit, b.base_unit, x.ratio::text, x.remaining::text, x.lot_no, x.exp_date::text AS exp, b.batch_id::text, b.receipt_doc_key, b.receipt_doc_no,
           b.supplier_name, x.print_count, x.doc_key, x.doc_no, x.doc_date::text, x.partner_name, x.doc_gone, b.created_at, count(*) OVER ()::int AS total,
           ${f.docKey ? sql`(SELECT sum(e.qty)::text FROM mod_trace3.uid_events e WHERE e.uid_id = x.uid_id AND e.doc_key = ${f.docKey} AND e.kind IN ('out', 'in', 'move') AND ${NOT_REVERSED})` : sql`NULL::text`} AS scanned
      FROM ${EFF} x JOIN mod_trace3.uid_batches b ON b.batch_id = x.batch_id
     WHERE ${f.code ? sql`x.code = ${f.code}` : sql`true`}
       AND ${f.batchId ? sql`x.batch_id = ${f.batchId}::uuid` : sql`true`}
       AND ${f.receiptDocKey ? sql`b.receipt_doc_key = ${f.receiptDocKey}` : sql`true`}
       AND ${f.docKey ? sql`EXISTS (SELECT 1 FROM mod_trace3.uid_events s WHERE s.uid_id = x.uid_id AND s.doc_key = ${f.docKey} AND s.kind IN ('out', 'in', 'move')
              AND NOT EXISTS (SELECT 1 FROM mod_trace3.uid_events r WHERE r.reversed_event_id = s.event_id))` : sql`true`}
       AND ${f.itemId ? sql`x.item_id = ${f.itemId}` : sql`true`} AND ${f.lotNo !== undefined ? sql`x.lot_no = ${f.lotNo}` : sql`true`} AND ${f.status ? sql`x.status = ${f.status}` : sql`true`}
       AND ${f.branches ? sql`x.branches && ${[...f.branches]}::text[]` : sql`true`}
       AND ${f.q ? sql`(x.code ILIKE ${like} OR b.sku ILIKE ${like} OR b.item_name ILIKE ${like} OR x.lot_no ILIKE ${like} OR b.receipt_doc_no ILIKE ${like} OR x.doc_no ILIKE ${like})` : sql`true`}
     ORDER BY x.uid_id DESC LIMIT ${f.limit}`.execute(tx)).rows;
  return {
    total: rows[0]?.total ?? 0,
    items: rows.map((r) => ({ uidId: r.uid_id, code: r.code, status: r.status, branchCode: r.branch_code, warehouseCode: r.warehouse_code, sku: r.sku, itemName: r.item_name, unit: r.unit, baseUnit: r.base_unit, ratio: num(r.ratio), remaining: num(r.remaining), scannedQty: r.scanned === null ? null : num(r.scanned),
      lotNo: r.lot_no, expDate: r.exp, batchId: r.batch_id, receiptDocKey: r.receipt_doc_key, receiptDocNo: r.receipt_doc_no, supplierName: r.supplier_name, printCount: r.print_count, createdAt: iso(r.created_at),
      docGone: r.doc_gone, doc: r.doc_key && !r.doc_gone ? { docKey: r.doc_key, docNo: r.doc_no ?? '', docDate: r.doc_date ?? '', partnerName: r.partner_name } : null, goneDocNo: r.doc_gone ? r.doc_no : null })),
  };
}

export interface UidRow { uid_id: string; code: string; item_id: string; lot_no: string; exp: string | null; ratio: string; cancelled: boolean }
const uidCols = sql`uid_id::text, code, item_id, lot_no, exp_date::text AS exp, ratio::text, cancelled`;
export interface Holding { branchCode: string; warehouseCode: string; qty: number }
export async function holdingsOf(tx: Tx, uidId: string): Promise<Holding[]> {
  return (await sql<{ b: string; w: string; q: string }>`SELECT x.branch_code AS b, x.warehouse_code AS w, x.qty::text AS q FROM ${holdings(sql`hu.uid_id = ${uidId}`)} x ORDER BY 1, 2`.execute(tx)).rows.map((r) => ({ branchCode: r.b, warehouseCode: r.w, qty: num(r.q) }));
}
/** Lịch sử có khớp không: không kho nào âm, tổng không vượt cả thùng. */
export async function balanced(tx: Tx, uidId: string): Promise<boolean> {
  return (await sql<{ ok: boolean }>`SELECT COALESCE(min(l.raw) >= 0 AND sum(l.raw) <= max(l.ratio), true) AS ok FROM ${legs(sql`hu.uid_id = ${uidId}`)} l`.execute(tx)).rows[0]!.ok;
}
/** Khoá các VnUid (thứ tự cố định) để ghi; mã nào không có thì NOT_FOUND. */
export async function lockUids(tx: Tx, codes: readonly string[]): Promise<UidRow[]> {
  const rows = (await sql<UidRow>`SELECT ${uidCols} FROM mod_trace3.uids WHERE code = ANY(${[...codes]}::text[]) ORDER BY uids.uid_id FOR UPDATE`.execute(tx)).rows;
  const miss = codes.find((c) => !rows.some((r) => r.code === c));
  if (miss) throw Errors.notFound(`VnUid ${miss}`);
  return rows;
}
/** `held`: chi nhánh đang giữ hàng (nơi giữ sau cùng khi đã xuất hết) — để ghi. `touched`: mọi chi nhánh từng giữ — để tra. */
export async function branchesOfUids(tx: Tx, codes: readonly string[], kind: 'held' | 'touched'): Promise<string[]> {
  const of = kind === 'touched' ? sql`unnest(x.branches)` : sql`unnest(string_to_array(x.branch_code, ', '))`;
  return (await sql<{ b: string }>`SELECT DISTINCT ${of} AS b FROM ${EFF} x WHERE x.code = ANY(${[...codes]}::text[])`.execute(tx)).rows.map((r) => r.b);
}

export interface EventRow { event_id: string; kind: string; qty: string | null; doc_key: string | null; doc_no: string | null; doc_date: string | null; partner_name: string | null; reason: string | null;
  from_branch: string | null; from_warehouse: string | null; to_branch: string | null; to_warehouse: string | null; actor_name: string; at: Date; removed: boolean; gone: boolean }
const evCols = sql`e.event_id::text, e.kind, e.qty::text, e.doc_key, e.doc_no, e.doc_date::text, e.partner_name, e.reason, e.from_branch, e.from_warehouse, e.to_branch, e.to_warehouse, e.actor_name, e.at,
  NOT ${NOT_REVERSED} AS removed, (e.doc_key IS NOT NULL AND NOT ${DOC_LIVE}) AS gone`;
export const eventsOf = async (tx: Tx, uidId: string): Promise<EventRow[]> => (await sql<EventRow>`SELECT ${evCols} FROM mod_trace3.uid_events e WHERE e.uid_id = ${uidId} ORDER BY e.event_id`.execute(tx)).rows;
/** Lần quét chưa bị bỏ của VnUid ở một phiếu. */
export const scanAt = async (tx: Tx, uidId: string, docKey: string): Promise<EventRow | null> =>
  (await sql<EventRow>`SELECT ${evCols} FROM mod_trace3.uid_events e WHERE e.uid_id = ${uidId} AND e.doc_key = ${docKey} AND e.kind IN ('out', 'in', 'move') AND ${NOT_REVERSED} ORDER BY e.event_id DESC LIMIT 1`.execute(tx)).rows[0] ?? null;

type Place = { branchCode: string; warehouseCode: string };
export interface NewEvent { kind: 'print' | 'out' | 'in' | 'move' | 'cancel' | 'reverse'; qty?: number; from?: Place; to?: Place; doc?: Pick<DocHead, 'docKey' | 'docNo' | 'docDate' | 'partnerName'>; reason?: string; reversed?: string }
/** Ghi một dòng lịch sử; in thì đếm lần in, huỷ thì kết thúc VnUid. */
export async function addEvent(ctx: ActionContext, tx: Tx, u: UidRow, c: NewEvent): Promise<void> {
  await sql`INSERT INTO mod_trace3.uid_events (tenant_id, uid_id, kind, qty, doc_key, doc_no, doc_date, partner_name, reason, from_branch, from_warehouse, to_branch, to_warehouse, reversed_event_id, actor, actor_name)
    VALUES (${ctx.tenant.id}, ${u.uid_id}, ${c.kind}, ${c.qty ?? null}, ${c.doc?.docKey ?? null}, ${c.doc?.docNo ?? null}, ${c.doc?.docDate ?? null}::date, ${c.doc?.partnerName ?? null}, ${c.reason ?? null},
      ${c.from?.branchCode ?? null}, ${c.from?.warehouseCode ?? null}, ${c.to?.branchCode ?? null}, ${c.to?.warehouseCode ?? null}, ${c.reversed ?? null}, ${ctx.actor.id}, ${ctx.actor.name})`.execute(tx);
  await sql`UPDATE mod_trace3.uids SET print_count = print_count + ${c.kind === 'print' ? 1 : 0}, cancelled = cancelled OR ${c.kind === 'cancel'}, updated_at = now() WHERE uid_id = ${u.uid_id}`.execute(tx);
}

/** Số lượng gốc đã quét còn hiệu lực trên một phiếu, theo mặt hàng và lô. */
export async function scannedOf(tx: Tx, docKey: string): Promise<{ itemId: string; lotNo: string; expDate: string | null; qty: number; count: number }[]> {
  return (await sql<{ item_id: string; lot_no: string; exp: string | null; q: string; n: number }>`
    SELECT u.item_id, u.lot_no, u.exp_date::text AS exp, sum(e.qty)::text AS q, count(*)::int AS n FROM mod_trace3.uid_events e JOIN mod_trace3.uids u ON u.uid_id = e.uid_id
     WHERE e.doc_key = ${docKey} AND e.kind IN ('out', 'in', 'move') AND NOT EXISTS (SELECT 1 FROM mod_trace3.uid_events r WHERE r.reversed_event_id = e.event_id)
     GROUP BY u.item_id, u.lot_no, u.exp_date`.execute(tx)).rows.map((r) => ({ itemId: r.item_id, lotNo: r.lot_no, expDate: r.exp, qty: num(r.q), count: r.n }));
}

/** Nơi có VnUid mà số lượng có VnUid lớn hơn tồn (xuất không quét): cần đối chiếu. Hai mức: tổng mặt hàng trong kho và từng lô. */
export async function mismatches(tx: Tx, branches: readonly string[] | null) {
  const t = await sql<{ branch_code: string; warehouse_code: string; item_id: string; lot_no: string; exp: string | null; tagged: string; uids: number }>`
    SELECT x.branch_code, x.warehouse_code, u.item_id, u.lot_no, u.exp_date::text AS exp, sum(x.qty)::text AS tagged, count(*)::int AS uids FROM ${holdings(sql`true`)} x JOIN mod_trace3.uids u ON u.uid_id = x.uid_id
     WHERE ${branches ? sql`x.branch_code = ANY(${[...branches]}::text[])` : sql`true`}
     GROUP BY x.branch_code, x.warehouse_code, u.item_id, u.lot_no, u.exp_date`.execute(tx);
  if (!t.rows.length) return [];
  const items = [...new Set(t.rows.map((r) => r.item_id))];
  const wh = sql`COALESCE(NULLIF(s.warehouse_code, ''), (SELECT w.code FROM bizcity_read.warehouses w WHERE w.branch_code = s.branch_code AND w.is_default LIMIT 1), '')`;
  const stock = (await sql<{ branch_code: string; wh: string; item_id: string; q: string }>`
    SELECT s.branch_code, ${wh} AS wh, s.item_id, sum(s.qty)::text AS q FROM bizcity_read.stock_on_hand s WHERE s.item_id = ANY(${items}::text[]) GROUP BY 1, 2, 3`.execute(tx)).rows;
  const lots = (await sql<{ branch_code: string; wh: string; item_id: string; lot_no: string; exp: string | null; q: string }>`
    SELECT s.branch_code, ${wh} AS wh, s.item_id, s.lot_no, s.exp_date::text AS exp, sum(s.qty)::text AS q FROM bizcity_read.lot_on_hand s WHERE s.item_id = ANY(${items}::text[]) GROUP BY 1, 2, 3, 4, 5`.execute(tx)).rows;
  const names = new Map((await sql<{ item_id: string; sku: string; name: string; unit: string }>`SELECT item_id, sku, name, unit FROM bizcity_read.products WHERE item_id = ANY(${items}::text[])`.execute(tx)).rows.map((r) => [r.item_id, r]));
  const key = (...p: (string | null)[]) => JSON.stringify(p);
  const stockAt = new Map(stock.map((s) => [key(s.branch_code, s.wh, s.item_id), num(s.q)]));
  const lotAt = new Map(lots.map((s) => [key(s.branch_code, s.wh, s.item_id, s.lot_no, s.exp), num(s.q)]));
  const sums = new Map<string, { r: (typeof t.rows)[number]; tagged: number; uids: number }>();
  for (const r of t.rows) {
    const k = key(r.branch_code, r.warehouse_code, r.item_id), cur = sums.get(k) ?? { r, tagged: 0, uids: 0 };
    cur.tagged = num(cur.tagged + num(r.tagged)); cur.uids += r.uids; sums.set(k, cur);
  }
  const row = (r: (typeof t.rows)[number], level: 'item' | 'lot', tagged: number, uids: number, onHand: number) => ({
    level, branchCode: r.branch_code, warehouseCode: r.warehouse_code, sku: names.get(r.item_id)?.sku ?? '', itemName: names.get(r.item_id)?.name ?? '', baseUnit: names.get(r.item_id)?.unit ?? '',
    lotNo: level === 'lot' ? r.lot_no : '', expDate: level === 'lot' ? r.exp : null, stock: onHand, tagged, uids, excess: num(tagged - onHand) });
  return [
    ...[...sums].map(([k, v]) => row(v.r, 'item', v.tagged, v.uids, stockAt.get(k) ?? 0)),
    ...t.rows.filter((r) => r.lot_no !== '').map((r) => row(r, 'lot', num(r.tagged), r.uids, lotAt.get(key(r.branch_code, r.warehouse_code, r.item_id, r.lot_no, r.exp)) ?? 0)),
  ].filter((r) => r.excess > 0).sort((a, b) => b.excess - a.excess);
}

/** Mọi phiếu kho có hàng của một lô (nhập, xuất, trả, chuyển), kể cả phần không có VnUid — dùng khi thu hồi. */
export async function lotDocs(tx: Tx, itemId: string, lotNo: string, branches: readonly string[] | null) {
  return (await sql<{ doc_key: string; doc_no: string; doc_date: string; doc_type: string; partner_name: string | null; branch_code: string; q: string; moved: string | null; uids: number }>`
    SELECT l.doc_key, max(m.doc_no) AS doc_no, max(m.doc_date)::text AS doc_date, max(m.doc_type) AS doc_type, max(m.partner_name) AS partner_name, m.branches AS branch_code, sum(l.qty)::text AS q,
           -- Phiếu chuyển kho: view lô cộng bù hai kho thành 0. Phiếu chỉ có một lô thì số chuyển là số của mặt hàng; nhiều lô thì không biết, để trống
           CASE WHEN sum(l.qty) = 0 AND (SELECT count(DISTINCT d.lot_no) FROM bizcity_read.document_lots d WHERE d.doc_key = l.doc_key AND d.item_id = ${itemId}) = 1 THEN max(m.moved)::text END AS moved,
           (SELECT count(*)::int FROM mod_trace3.uid_events e JOIN mod_trace3.uids u ON u.uid_id = e.uid_id WHERE e.doc_key = l.doc_key AND u.item_id = ${itemId} AND u.lot_no = ${lotNo} AND e.kind IN ('out', 'in', 'move')
              AND NOT EXISTS (SELECT 1 FROM mod_trace3.uid_events r WHERE r.reversed_event_id = e.event_id)) AS uids
      FROM (SELECT doc_key, sum(qty) AS qty FROM bizcity_read.document_lots WHERE item_id = ${itemId} AND lot_no = ${lotNo} GROUP BY doc_key) l
      CROSS JOIN LATERAL (SELECT max(s.doc_no) AS doc_no, max(s.doc_date) AS doc_date, max(s.doc_type) AS doc_type, max(s.partner_name) AS partner_name, max(s.received_at) AS received_at, string_agg(DISTINCT s.branch_code, ', ') AS branches, sum(s.qty) FILTER (WHERE s.qty > 0) AS moved,
             bool_or(${branches ? sql`s.branch_code = ANY(${[...branches]}::text[])` : sql`true`}) AS seen FROM bizcity_read.stock_moves s WHERE s.doc_key = l.doc_key AND s.item_id = ${itemId}) m
     WHERE m.seen GROUP BY l.doc_key, m.branches ORDER BY max(m.doc_date), max(m.received_at)`.execute(tx)).rows
    .map((r) => ({ docKey: r.doc_key, docNo: r.doc_no, docDate: r.doc_date, docType: r.doc_type, partnerName: r.partner_name, branchCode: r.branch_code, qty: num(r.q), movedQty: r.moved === null ? null : num(r.moved), uids: r.uids }));
}
