/**
 * Hoá đơn POS chờ kế toán phát hành (NT-BH-110, màn BH27) — công tắc BH17 "Hoá đơn POS chờ kế toán phát hành" (mặc định tắt; TGS phát hành
 * ngay tại quầy). Bật: máy bán không phát hành; mỗi đơn vào `mod_pos.einvoice_holds` (cùng giao dịch với đơn, kèm chứng từ bán đã nộp sổ).
 *
 *   Sửa (chờ / lỗi, đơn bán đã hoàn tất — đơn đổi hàng khoá, đơn QR chờ tiền sửa sau khi tiền về): dựng lại chứng từ bán
 *   (domain/einvoice-hold.ts) → nộp lại cùng mã chứng từ, phiên bản + 1 (lõi đảo + ghi lại); phần chênh: tăng → phiếu thu thêm, giảm → phiếu
 *   chi trả lại khách (hình thức kế toán chọn); ghi bản chụp đơn mới + phát lại `pos.order.recorded` (bản sao website ghi đè). Nhật ký sửa.
 *   Phát hành: trạng thái Đang phát hành, phát `pos.einvoice.requested` (cầu nối chuyển cho tgs_pos — plugin hoá đơn Viettel phát hành từ bản
 *   sao đơn đúng phiên bản) → website gọi `POST /einvoice-holds/:orderId/result` báo Đã phát hành (số HĐ) hoặc Lỗi (phát hành lại được).
 */
// [2026-12-11 04:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: hàng chờ phát hành hoá đơn — sửa (sổ sửa theo), phát hành qua website, nhận kết quả (đóng góp)
import { Errors, docRef, roundMoney, sql, type ActionContext } from '@bizcity/module-sdk';
import { soPos } from './ghi-so.js'; // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — nộp / huỷ qua cổng ghi sổ theo chế độ (đóng góp)
import { holdLines, rebuildSaleDoc, snapshotLines, type EditLineInput, type SaleDoc, chungTuDieuChinh, withSourceVersion, type AdjustOf } from './domain/einvoice-hold.js';
import { lenHoaDon, paymentKind, type LineWarehouses } from './domain/order.js';
import { checkStock, lockKey } from './order-service.js';
import { emitOrderChange, saveOrderChange } from './order-update.js';
import { warehousesFor } from './catalog.js';
import { activePaymentMethods, catalogFor, pricesFor, todayVn } from './read.js';
import { giftWarehouses } from './settings.js';
import { findOrder } from './return-service.js';
import { invoiceBuyerProblem, type BuyerProblem } from './domain/invoice-buyer.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
export type HoldStatus = 'waiting' | 'issuing' | 'issued' | 'error';
export type Buyer = {
  name?: string | undefined; companyName?: string | undefined; taxCode?: string | undefined; address?: string | undefined; email?: string | undefined;
  phone?: string | undefined; noInvoice?: boolean | undefined;
  /** [2026-12-16 03:15 PM Võ Hoàng] NGHIEM-THU — NT-BH-129: mã dòng hoá đơn (website) thu ngân bỏ ở màn Khách xuất hoá đơn — website phát hành đúng các dòng còn lại (đóng góp) */
  excludedItemIds?: number[] | undefined;
};
// [2026-12-11 03:26 PM Võ Hoàng] NGHIEM-THU — NT-BH-118: người mua nháp từ đơn máy bán — ghi vào hàng chờ; luật bắt buộc (MST → tên, địa chỉ; căn cước → email) kiểm lúc phát hành (đóng góp)
const BUYER_KEYS = ['name', 'companyName', 'taxCode', 'address', 'email', 'phone'] as const;
/** Gộp các nguồn người mua (nguồn sau đè nguồn trước), chỉ giữ ô có chữ; không có ô nào → null. */
export function draftBuyer(...parts: readonly (Record<string, unknown> | null | undefined)[]): Buyer | null {
  const out: Record<string, string> = {};
  for (const p of parts) for (const k of BUYER_KEYS) {
    const v = typeof p?.[k] === 'string' ? (p[k] as string).trim() : '';
    if (v) out[k] = v;
  }
  return Object.keys(out).length ? (out as Buyer) : null;
}
/** Ô người mua chưa đủ để phát hành (null = phát hành được). Khách lẻ / không lấy hoá đơn → không kiểm. */
export function buyerIssueProblem(b: Buyer | null): BuyerProblem {
  if (!b || b.noInvoice) return null;
  return invoiceBuyerProblem({ name: b.name, companyName: b.companyName, address: b.address, email: b.email, taxCode: b.taxCode });
}
export type HoldEdit = {
  at: string; by: string; byName: string; reason: string;
  before: { total: number; lines: ReturnType<typeof holdLines> }; after: { total: number; lines: ReturnType<typeof holdLines> };
  buyer?: Buyer; settle?: { kind: 'collect' | 'refund'; methodCode: string; amount: number; docKey: string; docNo: string; status: string };
  /** [2026-12-17 11:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-132: chứng từ điều chỉnh của lần sửa (mã / số mới) và chứng từ ngay trước bị đảo. */
  adjust?: { docKey: string; docNo: string; prevDocKey: string; prevDocNo: string };
};
type HoldRow = {
  order_id: string; branch_code: string; order_code: string; business_date: string; status: HoldStatus; kind: 'sale' | 'exchange';
  sale_doc: SaleDoc; ledger_version: number; total: string; paid_total: string; buyer: Buyer | null; edits: HoldEdit[];
  request_version: number | null; invoice_no: string | null; lookup_code: string | null; error: string | null;
  requested_at: Date | null; issued_at: Date | null; created_at: Date; updated_at: Date;
};
const COLS = sql`h.order_id, h.branch_code, h.order_code, h.business_date::text AS business_date, h.status, h.kind, h.sale_doc, h.ledger_version, h.total, h.paid_total,
  h.buyer, h.edits, h.request_version, h.invoice_no, h.lookup_code, h.error, h.requested_at, h.issued_at, h.created_at, h.updated_at`;

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
function view(r: HoldRow, order?: { status: string; customer?: unknown }) {
  return {
    orderId: r.order_id, code: r.order_code, branchCode: r.branch_code, businessDate: r.business_date, status: r.status, kind: r.kind,
    total: Number(r.total), paidTotal: Number(r.paid_total), ledgerVersion: r.ledger_version, buyer: r.buyer, buyerProblem: r.status === 'issued' ? null : buyerIssueProblem(r.buyer), editCount: r.edits.length,
    invoiceNo: r.invoice_no, lookupCode: r.lookup_code, error: r.error, requestedAt: iso(r.requested_at), issuedAt: iso(r.issued_at), createdAt: iso(r.created_at),
    ...(order ? { orderStatus: order.status, customer: order.customer ?? null, editable: editBlock(r, order.status) === null } : {}),
  };
}

/** Vì sao không sửa được (null = sửa được). `lock` đi ở details của lỗi 409 (máy / màn đọc để hiện đúng câu). */
type EditLock = 'issued' | 'issuing' | 'exchange' | 'awaiting_payment' | 'cancelled';
function editBlock(r: Pick<HoldRow, 'status' | 'kind' | 'order_code'>, orderStatus: string): { lock: EditLock; message: string } | null {
  if (r.status === 'issued' || r.status === 'issuing') return { lock: r.status, message: `Đơn ${r.order_code} ${r.status === 'issued' ? 'đã phát hành hoá đơn' : 'đang phát hành'} — không sửa được` };
  if (r.kind === 'exchange') return { lock: 'exchange', message: `Đơn ${r.order_code} là đơn đổi hàng (gắn phiếu trả) — chỉ phát hành, không sửa` };
  if (orderStatus === 'awaiting_payment') return { lock: 'awaiting_payment', message: `Đơn ${r.order_code} còn chờ tiền QR — tiền về rồi mới sửa` };
  if (orderStatus !== 'completed') return { lock: 'cancelled', message: `Đơn ${r.order_code} đã huỷ — không sửa / phát hành` };
  return null;
}

// [2026-12-16 03:15 PM Võ Hoàng] NGHIEM-THU — NT-BH-129 (chốt 16/12): thu ngân điền người mua ở CÙNG màn Khách xuất hoá đơn rồi in bill — máy bán lưu ngầm (pos.order.invoice-buyer);
//   đơn đang chờ kế toán phát hành (waiting / error) nhận luôn bộ người mua đó (đè ô có chữ; tên công ty, SĐT, dòng bỏ đi đủ sang website) (đóng góp)
/** Người mua thu ngân lưu ở đơn → hàng chờ phát hành (nếu đơn đang chờ). Trả true khi đã ghi. */
export async function buyerFromCounter(tx: Tx, orderId: string, b: Record<string, unknown>): Promise<boolean> {
  const base = draftBuyer(b) ?? {};
  const ids = Array.isArray(b.excludedItemIds) ? [...new Set(b.excludedItemIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : null;
  const patch: Buyer = { ...base, ...(ids ? { excludedItemIds: ids } : {}) };
  if (!Object.keys(patch).length) return false;
  const r = await sql`UPDATE mod_pos.einvoice_holds SET buyer = COALESCE(buyer, '{}'::jsonb) || ${JSON.stringify(patch)}::jsonb, updated_at = now()
    WHERE order_id = ${orderId} AND status IN ('waiting', 'error')`.execute(tx);
  return Number(r.numAffectedRows ?? 0) > 0;
}

/** Đơn mới vào hàng chờ — gọi trong giao dịch ghi đơn (order-service). */
export async function insertHold(tx: Tx, tenantId: string, h: { orderId: string; branchCode: string; code: string; businessDate: string; doc: Record<string, unknown>; total: number; paid: number; exchange: boolean; buyer?: Buyer | null }) {
  await sql`INSERT INTO mod_pos.einvoice_holds (tenant_id, order_id, branch_code, order_code, business_date, kind, sale_doc, total, paid_total, buyer)
    VALUES (${tenantId}, ${h.orderId}, ${h.branchCode}, ${h.code}, ${h.businessDate}, ${h.exchange ? 'exchange' : 'sale'}, ${JSON.stringify(h.doc)}::jsonb, ${h.total}, ${h.paid},
      ${h.buyer ? JSON.stringify(h.buyer) : null}::jsonb)
    ON CONFLICT (tenant_id, order_id) DO NOTHING`.execute(tx);
}

async function holdOf(tx: Tx, orderId: string, lock = false): Promise<HoldRow> {
  const r = (await sql<HoldRow>`SELECT ${COLS} FROM mod_pos.einvoice_holds h WHERE h.order_id = ${orderId} ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0];
  if (!r) throw Errors.notFound(`đơn ${orderId} trong hàng chờ phát hành hoá đơn (đơn bán lúc công tắc BH17 tắt thì phát hành tại quầy)`);
  return r;
}

export async function listHolds(tx: Tx, f: { from: string; to: string; branches: string[] | null; status: HoldStatus | 'open' | 'any'; q?: string | undefined }) {
  const rows = (await sql<HoldRow & { o_status: string; customer: unknown }>`
    SELECT ${COLS}, o.status AS o_status, o.snapshot -> 'customer' AS customer
      FROM mod_pos.einvoice_holds h JOIN mod_pos.orders o USING (order_id)
     WHERE h.business_date BETWEEN ${f.from} AND ${f.to}
       ${f.branches ? sql`AND h.branch_code IN (${sql.join(f.branches)})` : sql``}
       ${f.status === 'open' ? sql`AND h.status IN ('waiting', 'error')` : f.status === 'any' ? sql`` : sql`AND h.status = ${f.status}`}
       ${f.q ? sql`AND (h.order_code ILIKE ${`%${f.q}%`} OR o.snapshot -> 'customer' ->> 'name' ILIKE ${`%${f.q}%`} OR o.snapshot -> 'customer' ->> 'phone' LIKE ${`%${f.q}%`})` : sql``}
     ORDER BY h.business_date DESC, h.created_at DESC LIMIT 1000`.execute(tx)).rows;
  // Cảnh báo cuối ngày (chỉ cảnh báo, không chặn — chốt 11/12): đơn còn chờ / lỗi của các ngày TRƯỚC hôm nay.
  // [2026-12-14 09:25 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: cảnh báo ghi rõ ngày + cửa hàng (màn bấm ngày để lọc đúng ngày đó) (đóng góp)
  const lateRows = (await sql<{ d: string; branch_code: string; n: string }>`
    SELECT business_date::text AS d, branch_code, count(*) AS n FROM mod_pos.einvoice_holds WHERE status IN ('waiting', 'error') AND business_date < ${todayVn()}
      ${f.branches ? sql`AND branch_code IN (${sql.join(f.branches)})` : sql``}
     GROUP BY business_date, branch_code ORDER BY business_date, branch_code`.execute(tx)).rows;
  const lateDays: { date: string; count: number; branches: { code: string; count: number }[] }[] = [];
  for (const r of lateRows) {
    let d = lateDays[lateDays.length - 1];
    if (d?.date !== r.d) { d = { date: r.d, count: 0, branches: [] }; lateDays.push(d); }
    d.count += Number(r.n);
    d.branches.push({ code: r.branch_code, count: Number(r.n) });
  }
  const late = lateDays.reduce((s, d) => s + d.count, 0);
  return { items: rows.map((r) => view(r, { status: r.o_status, customer: r.customer })), late, lateDays };
}

export async function getHold(tx: Tx, orderId: string) {
  const r = await holdOf(tx, orderId);
  const o = await findOrder(tx, orderId);
  return { ...view(r, { status: o.status, customer: (o.snapshot as { customer?: unknown }).customer }), lines: holdLines(r.sale_doc), edits: r.edits,
    blocked: editBlock(r, o.status)?.message ?? null, payment: (o.snapshot as { payment?: unknown }).payment ?? null };
}

/** Số đơn còn chờ / lỗi phát hành của cửa hàng trong ngày — cảnh báo (không chặn) khi chốt ca. */
export async function waitingCount(tx: Tx, branch: string, day: string): Promise<number> {
  return Number((await sql<{ n: string }>`SELECT count(*) AS n FROM mod_pos.einvoice_holds WHERE branch_code = ${branch} AND business_date <= ${day} AND status IN ('waiting', 'error')`.execute(tx)).rows[0]?.n ?? 0);
}

export type EditInput = { orderId: string; lines?: EditLineInput[] | undefined; buyer?: Buyer | undefined; reason: string; methodCode?: string | undefined };

/** Sửa đơn chờ phát hành: sổ sửa theo (chứng từ bán phiên bản mới) + phiếu thu thêm / chi trả lại phần chênh + bản chụp đơn mới. */
export async function editHold(ctx: ActionContext, i: EditInput) {
  const giftMap = await giftWarehouses(ctx);
  const plan = await ctx.data.module(async (tx) => {
    await lockKey(tx, `pos:order:${i.orderId}`);
    const h = await holdOf(tx, i.orderId, true);
    const o = await findOrder(tx, i.orderId);
    const block = editBlock(h, o.status);
    if (block) throw Errors.conflict(block.message, { lock: block.lock, status: h.status });
    if (!i.lines) return { h, o, rebuilt: null, settle: null } as const;
    const skus = [...new Set([...i.lines.map((l) => l.sku), ...h.sale_doc.lines.map((l) => l.sku)])];
    const catalog = await catalogFor(tx, skus);
    const prices = await pricesFor(tx, h.branch_code, skus);
    const ratios = new Map([...prices].map(([k, v]) => [k, v.ratio]));
    const whs = await warehousesFor(tx, h.branch_code, giftMap);
    const wh: LineWarehouses | undefined = whs.gift ? { sale: whs.sale, gift: whs.gift } : undefined;
    const r = rebuildSaleDoc({ doc: h.sale_doc, lines: i.lines, catalog, ratios, warehouses: wh, note: `Kế toán sửa (BH27): ${i.reason}` });
    if ('problem' in r) throw Errors.validation(r.problem.message, { ...(r.problem.reason ? { reason: r.problem.reason } : {}), ...(r.problem.field ? { field: r.problem.field } : {}), ...(r.problem.details as object ?? {}) });
    if (!r.changed) return { h, o, rebuilt: null, settle: null } as const;
    // Tồn: chỉ phần TĂNG so với phiếu cũ (phiếu cũ đã trừ tồn, sổ đảo rồi ghi lại).
    const need = new Map<string, { sku: string; qty: number; warehouse?: string }>();
    const add = (l: { sku: string; qty: number; warehouseCode?: string }, sign: number) => {
      const k = `${l.sku}|${l.warehouseCode ?? ''}`;
      const x = need.get(k) ?? { sku: l.sku, qty: 0, ...(l.warehouseCode ? { warehouse: l.warehouseCode } : {}) };
      x.qty += sign * Number(l.qty);
      need.set(k, x);
    };
    for (const l of r.doc.lines) add(l, 1);
    for (const l of h.sale_doc.lines) add(l, -1);
    const more = [...need.values()].filter((x) => x.qty > 1e-9).map((x) => (x.warehouse && x.warehouse === wh?.sale ? { sku: x.sku, qty: x.qty } : x));
    if (more.length) {
      const short = await checkStock(tx, h.branch_code, more, h.business_date);
      if (short.length) throw Errors.validation(`Không đủ tồn cho phần tăng: ${short.map((s) => `${s.sku} (cần ${s.need}, còn ${s.have})`).join('; ')}`, { reason: 'POS_STOCK_SHORT', items: short });
    }
    const diff = roundMoney(r.doc.totals.total - Number(h.total));
    let settle: { kind: 'collect' | 'refund'; methodCode: string; amount: number } | null = null;
    if (diff !== 0) {
      const methods = await activePaymentMethods(tx);
      const m = i.methodCode ? methods.find((x) => x.code === i.methodCode) : undefined;
      if (!m) throw Errors.validation(`Tổng đơn ${diff > 0 ? 'tăng' : 'giảm'} ${Math.abs(diff).toLocaleString('vi-VN')}đ — chọn hình thức ${diff > 0 ? 'thu thêm của khách' : 'trả lại khách'}`, { reason: 'POS_SPLIT_MISMATCH', field: 'methodCode', diff });
      if (!['cash', 'transfer', 'card'].includes(paymentKind(m.code))) throw Errors.validation(`Hình thức ${m.code} không dùng cho thu thêm / trả lại (chỉ tiền mặt, chuyển khoản, thẻ)`, { reason: 'POS_SPLIT_MISMATCH', field: 'methodCode' });
      settle = { kind: diff > 0 ? 'collect' : 'refund', methodCode: m.code, amount: Math.abs(diff) };
    }
    return { h, o, rebuilt: r.doc, settle, catalog } as const;
  });

  const { h, o } = plan;
  const n = h.edits.length + 1;
  // [2026-12-17 11:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-132 (nghiep-vu/60 §3.1): sổ — ĐẢO chứng từ ngay trước, rồi ghi CHỨNG TỪ ĐIỀU CHỈNH (mã + số mới, tham chiếu trước + gốc), rồi phiếu chênh
  //   lệch. Không nộp lại cùng mã (sửa tại chỗ). Lỗi sổ → huỷ cả lần sửa (cùng giao dịch của action) (đóng góp)
  let settleDoc: (NonNullable<HoldEdit['settle']>) | undefined;
  const dc = plan.rebuilt ? chungTuDieuChinh(h.sale_doc, plan.rebuilt, i.reason) : null;
  if (plan.rebuilt && dc) {
    const huy = await soPos(ctx).cancel(h.sale_doc.docKey, `Điều chỉnh bởi ${dc.doc.docNo}: ${i.reason}`.slice(0, 500));
    if (!huy.cancelled) {
      throw Errors.conflict(`Chứng từ ${h.sale_doc.docNo} chưa đảo được ngay (loại chứng từ đặt chờ duyệt huỷ) — duyệt huỷ ở Trạm chứng từ rồi sửa lại`, { docKey: h.sale_doc.docKey });
    }
    // [2026-12-20 09:58 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-8: chứng từ điều chỉnh mang số bản đang có của đơn, không chép số của chứng từ trước
    dc.doc = withSourceVersion(dc.doc, (await ctx.documents.get(docRef('pos.order', h.order_id))).version);
    const r = await soPos(ctx).submit(dc.doc);
    if (r.status === 'error') throw Errors.validation(`Sổ không ghi được chứng từ điều chỉnh ${dc.doc.docNo}: ${'error' in r && r.error ? r.error.message : 'lỗi định khoản'}`, { docKey: dc.doc.docKey });
    if (plan.settle) {
      const docKey = `pos:${h.branch_code}:hold-adj:${h.order_id}:${n}`;
      const docNo = `${h.order_code}-S${n}`;
      const partner = (h.sale_doc as { partner?: { code: string; name: string } }).partner;
      const s = await soPos(ctx).submit({
        docType: 'customer_payment', docKey, version: 1, branchCode: h.branch_code, docNo, docDate: todayVn(),
        description: `${plan.settle.kind === 'collect' ? 'Thu thêm' : 'Trả lại khách'} theo chứng từ điều chỉnh ${dc.doc.docNo} (đơn ${h.order_code}, BH27): ${i.reason}`.slice(0, 1000),
        // NT-BH-132: phiếu chênh lệch tham chiếu số chứng từ điều chỉnh.
        sourceRef: { type: 'pos.einvoice-hold', id: h.order_id, label: dc.doc.docNo }, reference: dc.doc.docNo,
        ...(partner?.code ? { partner: { code: partner.code, name: partner.name } } : {}),
        methodCode: plan.settle.methodCode, direction: plan.settle.kind === 'collect' ? 'in' : 'out',
        lines: [{ lineKey: '1', amount: plan.settle.amount }], totals: { total: plan.settle.amount },
      });
      if (s.status === 'error') throw Errors.validation(`Sổ không ghi được phiếu ${plan.settle.kind === 'collect' ? 'thu thêm' : 'chi trả lại'}: ${'error' in s && s.error ? s.error.message : 'lỗi định khoản'}`, { docKey });
      settleDoc = { ...plan.settle, docKey, docNo, status: s.status };
    }
  }

  const change = await ctx.data.module(async (tx) => {
    const before = { total: Number(h.total), lines: holdLines(h.sale_doc) };
    const doc = dc?.doc ?? h.sale_doc;
    const edit: HoldEdit = {
      at: new Date().toISOString(), by: ctx.actor.id, byName: ctx.actor.name || ctx.actor.id, reason: i.reason, before,
      after: { total: doc.totals.total, lines: holdLines(doc) }, ...(i.buyer ? { buyer: i.buyer } : {}), ...(settleDoc ? { settle: settleDoc } : {}),
      ...(dc ? { adjust: { docKey: dc.doc.docKey, docNo: dc.doc.docNo, prevDocKey: h.sale_doc.docKey, prevDocNo: h.sale_doc.docNo } } : {}),
    };
    const paid = roundMoney(Number(h.paid_total) + (settleDoc ? (settleDoc.kind === 'collect' ? 1 : -1) * settleDoc.amount : 0));
    await sql`UPDATE mod_pos.einvoice_holds SET sale_doc = ${JSON.stringify(doc)}::jsonb, ledger_version = ${doc.version}, total = ${doc.totals.total},
        paid_total = ${paid}, buyer = (CASE WHEN ${i.buyer ? JSON.stringify(i.buyer) : null}::jsonb IS NULL THEN buyer ELSE COALESCE(buyer, '{}'::jsonb) || ${i.buyer ? JSON.stringify(i.buyer) : null}::jsonb END)
          - ${plan.rebuilt ? 'excludedItemIds' : ''}::text, status = 'waiting', error = NULL, -- NT-BH-129: sửa dòng → bản sao website đổi mã dòng, bỏ danh sách dòng bỏ cũ
        edits = edits || ${JSON.stringify([edit])}::jsonb, updated_at = now()
      WHERE order_id = ${h.order_id}`.execute(tx);
    if (!plan.rebuilt) return null;
    // Bản chụp đơn + dòng đơn theo chứng từ mới; phát lại pos.order.recorded (phiên bản mới) để bản sao website ghi đè trước khi phát hành.
    const snap = o.snapshot as Record<string, unknown> & { lines?: Record<string, unknown>[]; zBill?: { code: string; lines?: Record<string, unknown>[] } };
    const bill = snapshotLines(doc, [...(snap.lines ?? []), ...(snap.zBill?.lines ?? [])], plan.catalog!);
    const next: Record<string, unknown> = {
      ...snap, lines: bill.main, subtotal: doc.totals.beforeTax, taxTotal: doc.totals.tax, total: doc.totals.total,
      einvoiceHold: { edits: n, ledgerVersion: doc.version, paidTotal: paid },
      // NT-BH-132: chứng từ hiện hành + tham chiếu điều chỉnh (bản sao website, màn đơn) + lịch sử điều chỉnh của đơn.
      ...(dc ? {
        docKey: doc.docKey, docNo: doc.docNo, adjustOf: dc.adjustOf,
        adjustments: [...((snap as { adjustments?: unknown[] }).adjustments ?? []), {
          docKey: doc.docKey, docNo: doc.docNo, prevDocNo: dc.adjustOf.docNo, at: edit.at, by: edit.byName, reason: i.reason, totalBefore: before.total, totalAfter: doc.totals.total,
        }],
      } : {}),
    };
    if (bill.z.length) next.zBill = { code: snap.zBill?.code ?? `${h.order_code}Z`, lines: bill.z };
    else delete next.zBill;
    // NT-BH-132: đơn trỏ chứng từ HIỆN HÀNH (bản điều chỉnh cuối) — phiếu trả, chuyển bill Z, phát hành đọc mã này.
    await sql`UPDATE mod_pos.orders SET subtotal = ${doc.totals.beforeTax}, tax_total = ${doc.totals.tax}, total = ${doc.totals.total}, doc_key = ${doc.docKey},
        sale_doc = ${JSON.stringify(doc)}::jsonb WHERE order_id = ${h.order_id}`.execute(tx);
    await sql`DELETE FROM mod_pos.order_lines WHERE order_id = ${h.order_id}`.execute(tx);
    for (const l of doc.lines) {
      await sql`INSERT INTO mod_pos.order_lines (tenant_id, order_id, line_key, item_id, sku, item_name, unit_name, unit_qty, unit_ratio, amount, amount_before_tax, tax_amount, discount, tax_code, send_tax)
        VALUES (${ctx.tenant.id}, ${h.order_id}, ${l.lineKey}, ${l.itemId ?? null}, ${l.sku}, ${String(l.name ?? l.sku)}, ${String(l.unit ?? '')}, ${l.unitQty}, ${l.unitRatio},
                ${roundMoney(Number(l.amountBeforeTax) + Number(l.taxAmount))}, ${l.amountBeforeTax}, ${l.taxAmount}, ${l.discount}, ${l.taxCode ?? null},
                ${(() => { const it = plan.catalog!.get(l.sku); return it ? lenHoaDon(it) : true; })()})`.execute(tx);
    }
    return saveOrderChange(tx, o, next);
  });
  if (change) await emitOrderChange(ctx, change);
  return ctx.data.module((tx) => getHold(tx, i.orderId));
}

/** Bấm Phát hành (một hoặc nhiều đơn): chờ / lỗi → Đang phát hành, phát `pos.einvoice.requested` mang phiên bản bản sao đơn. */
export async function requestIssue(ctx: ActionContext, orderIds: readonly string[]) {
  const out: { orderId: string; code: string; ok: boolean; message?: string; field?: string }[] = [];
  for (const id of orderIds) {
    const r = await ctx.data.module(async (tx) => {
      await lockKey(tx, `pos:order:${id}`);
      const h = await holdOf(tx, id, true);
      const o = await findOrder(tx, id);
      if (h.status === 'issued' || h.status === 'issuing') return { ok: false as const, h, message: `Đơn ${h.order_code} ${h.status === 'issued' ? 'đã phát hành' : 'đang phát hành'}` };
      if (o.status !== 'completed') return { ok: false as const, h, message: `Đơn ${h.order_code} ${o.status === 'awaiting_payment' ? 'còn chờ tiền QR' : 'đã huỷ'} — chưa phát hành được` };
      // NT-BH-118: người mua nháp từ máy bán chưa đủ (vd có MST mà thiếu địa chỉ) → không gửi; kế toán sửa ở hộp Sửa rồi phát hành lại.
      const bad = buyerIssueProblem(h.buyer);
      if (bad) return { ok: false as const, h, message: `Đơn ${h.order_code}: ${bad.message}`, field: bad.field };
      await sql`UPDATE mod_pos.einvoice_holds SET status = 'issuing', request_version = ${o.version}, requested_by = ${ctx.actor.id}, requested_at = now(), error = NULL, updated_at = now()
        WHERE order_id = ${id}`.execute(tx);
      return { ok: true as const, h, o };
    });
    if (!r.ok) { out.push({ orderId: id, code: r.h.order_code, ok: false, message: r.message, ...('field' in r && r.field ? { field: r.field } : {}) }); continue; }
    await ctx.events.emit('pos.einvoice.requested', {
      orderId: id, code: r.h.order_code, branchCode: r.h.branch_code, businessDate: r.h.business_date, version: r.o.version, docKey: r.o.doc_key,
      total: Number(r.h.total), ...(r.h.buyer ? { buyer: r.h.buyer } : {}), requestedBy: { id: ctx.actor.id, name: ctx.actor.name || ctx.actor.id },
    }, { subject: `pos.order:${id}`, dedupeKey: `pos.einvoice.requested:${id}:v${r.o.version}:${Date.now()}` });
    out.push({ orderId: id, code: r.h.order_code, ok: true });
  }
  return out;
}

export type ResultInput = { orderId: string; version: number; ok: boolean; invoiceNo?: string | undefined; lookupCode?: string | undefined; message?: string | undefined };

/** Website báo kết quả phát hành. Chỉ nhận cho yêu cầu đang chờ đúng phiên bản; báo lại cùng kết quả thì trả trạng thái hiện tại. */
export async function recordResult(ctx: ActionContext, i: ResultInput) {
  return ctx.data.module(async (tx) => {
    const h = await holdOf(tx, i.orderId, true);
    if (h.status === 'issued') return { ...view(h), accepted: h.invoice_no === (i.invoiceNo ?? null) };
    if (h.status !== 'issuing' || h.request_version !== i.version) {
      throw Errors.conflict(`Đơn ${h.order_code} không chờ kết quả phiên bản ${i.version} (trạng thái ${h.status}, phiên bản yêu cầu ${h.request_version ?? '—'})`, { stale: true, status: h.status, requestVersion: h.request_version });
    }
    if (i.ok && !i.invoiceNo) throw Errors.validation('Thiếu số hoá đơn', { field: 'invoiceNo' });
    const r = (await sql<HoldRow>`UPDATE mod_pos.einvoice_holds h SET status = ${i.ok ? 'issued' : 'error'}, invoice_no = ${i.ok ? i.invoiceNo! : null},
        lookup_code = ${i.ok ? i.lookupCode ?? null : null}, error = ${i.ok ? null : (i.message || 'Website báo lỗi phát hành').slice(0, 1000)},
        issued_at = ${i.ok ? sql`now()` : sql`NULL`}, updated_at = now()
      WHERE h.order_id = ${i.orderId} RETURNING ${COLS}`.execute(tx)).rows[0]!;
    return { ...view(r), accepted: true };
  });
}
