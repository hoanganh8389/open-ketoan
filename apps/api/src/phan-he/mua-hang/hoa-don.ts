// @bizcity-layer D modules/mua-hang
// [2026-11-01 12:47 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — số tệp của hoá đơn đếm trên đính kèm chung (document_attachments, 0046)
/**
 * HOÁ ĐƠN ĐẦU VÀO CỦA NCC — lưu riêng từng hoá đơn (đầu + dòng theo cách NCC ghi), nhận diện mã bên mình, học cách ghi của NCC,
 * đối soát với phiếu nhập (gắn qua NCC + số / ký hiệu hoá đơn).
 *   prepareInvoices  hoá đơn đọc được (Excel / AI / API) → chuẩn hoá + nhận diện mã + báo trùng — chưa lưu (xem trước)
 *   saveInvoice      thêm / sửa; dòng người dùng chọn mã (matchSource 'manual') → học vào supplier_item_aliases
 *   getInvoice       hoá đơn + gợi ý mã cho dòng chưa nhận diện + phiếu nhập cùng số hoá đơn + kết quả đối soát
 *   invoiceCheck     dùng ở bộ máy phiếu nhập: phiếu có số hoá đơn đã lưu → đối soát, cảnh báo chỗ lệch
 * Nhật ký: JSONL mua hàng (invoice_created / invoice_updated / invoice_cancelled / invoice_imported / invoice_scanned / alias_learned / alias_deleted).
 */
import { boSungChuKy, chungTuHachToan, kiemTraHoaDon, nguCanhKiem, phanLoaiHoaDon, type ChungTuGan, type PhanLoai, type TrangThaiKiem } from './xu-ly-hoa-don.js';
import { sql } from 'kysely';
import { z } from 'zod';
import {
  TAX_RATE, computeDoc, dongKkknt, invoiceKey, invoiceLabel, invoiceQtyBySku, invoiceReplaced, invoiceReplacedText, invoicesOf, matchLine, nameKey, normalizeParsed, tenKhacXa, ratioIn, reconcileInvoice, sameInvoice, unitFor, type InvoiceQty,
  type Check, type InvoiceLine, type ItemAlias, type MatchSources, type ParsedInvoice, type PDoc, type Policy, type ProductUnit, type ReconcileResult, type ReceiptLineLite, type SupplierInvoice,
} from '@bizcity/mua-hang-domain';
import { toNumber, type Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { logEvents } from './log.js';
import { unitsOf } from './gia-mua.js';
import { mucDichTheoNhom } from '../../modules/catalog/muc-dich-nhom.js';
import type { StoredDoc } from './store.js';

/** Các mã thuộc cây nhóm Dịch vụ (group_role service) trong danh sách cho trước. */
async function maDichVuTrong(trx: Db, tenantId: string, skus: string[]): Promise<Set<string>> {
  if (!skus.length) return new Set();
  const r = await sql<{ sku: string }>`
    WITH RECURSIVE cay AS (SELECT code FROM item_classes WHERE tenant_id = ${tenantId} AND kind = 'group' AND group_role = 'service'
      UNION SELECT c.code FROM item_classes c JOIN cay ON c.parent_code = cay.code WHERE c.tenant_id = ${tenantId} AND c.kind = 'group')
    SELECT sku FROM products WHERE tenant_id = ${tenantId} AND sku = ANY(${skus}::text[]) AND group_code IN (SELECT code FROM cay)`.execute(trx);
  return new Set(r.rows.map((x) => x.sku));
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const money = z.number().finite();
export const invoiceLineSchema = z.object({
  id: z.string().optional(),
  lineNo: z.number().int().min(1).optional(),
  nccSku: z.string().trim().max(100).default(''),
  nccName: z.string().trim().max(500).default(''),
  nccUnit: z.string().trim().max(50).default(''),
  qty: z.number().finite().refine((x) => x !== 0, 'Số lượng phải khác 0'),
  price: z.number().finite().min(0, 'Đơn giá không được âm').default(0),
  discountAmount: z.number().finite().min(0).default(0),
  amount: money.default(0),
  taxRate: z.number().min(0).max(100).nullable().default(null),
  taxAmount: money.default(0),
  isGift: z.boolean().default(false),
  sku: z.string().trim().max(64).nullable().optional().transform((x) => x || null),
  unit: z.string().trim().max(32).nullable().optional().transform((x) => x || null),
  matchSource: z.enum(['alias', 'declared', 'own_sku', 'manual', 'none']).default('none'),
  // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — xác nhận "đúng là cùng hàng" khi tên hoá đơn khác tên mặt hàng (đóng góp)
  nameConfirmed: z.boolean().optional(),
}).refine((l) => l.nccName || l.nccSku, { message: 'Dòng hàng thiếu tên / mã hàng bên NCC', path: ['nccName'] });
export const invoiceInputSchema = z.object({
  partnerCode: z.string().trim().min(1, 'Chọn nhà cung cấp'),
  form: z.string().trim().max(20).default(''),
  series: z.string().trim().max(20).default(''),
  no: z.string().trim().min(1, 'Nhập số hoá đơn').max(30),
  date: day,
  sellerTaxCode: z.string().trim().max(20).default(''),
  sellerName: z.string().trim().max(300).default(''),
  buyerTaxCode: z.string().trim().max(20).default(''),
  totalBeforeTax: money.default(0),
  totalDiscount: money.default(0),
  totalTax: money.default(0),
  total: money.default(0),
  source: z.enum(['manual', 'excel', 'ai', 'api']).default('manual'),
  note: z.string().max(1000).default(''),
  data: z.record(z.string(), z.unknown()).prefault({}),
  lines: z.array(invoiceLineSchema).min(1, 'Hoá đơn chưa có dòng hàng').max(2000),
});
export type InvoiceInput = z.infer<typeof invoiceInputSchema>;
export const parsedInvoiceSchema = z.object({
  form: z.string().optional(), series: z.string().optional(), no: z.coerce.string().min(1), date: z.string().optional(),
  sellerTaxCode: z.string().optional(), sellerName: z.string().optional(), buyerTaxCode: z.string().optional(), priceIncludesVat: z.boolean().optional(),
  totalBeforeTax: z.number().optional(), totalDiscount: z.number().optional(), totalTax: z.number().optional(), total: z.number().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  lines: z.array(z.object({
    nccSku: z.coerce.string().optional(), nccName: z.coerce.string().default(''), nccUnit: z.coerce.string().optional(), qty: z.number(), price: z.number().optional(),
    discountAmount: z.number().optional(), amount: z.number().optional(), taxRate: z.number().nullable().optional(), taxAmount: z.number().optional(), isGift: z.boolean().optional(), kkknt: z.boolean().optional(),
  })).max(2000),
});

const iso = (v: unknown) => (v ? String(v instanceof Date ? v.toISOString() : v).slice(0, 10) : '');
const ts = (v: unknown) => (v ? new Date(v as string).toISOString() : undefined);
const json = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : v) as Record<string, unknown>;
const r2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ nguồn nhận diện */

/** Bảng nhận diện đã học + khai mặt hàng của NCC + danh mục mặt hàng (mã, tên, ĐVT). */
export async function matchSources(trx: Db, tenantId: string, partnerCode: string): Promise<MatchSources> {
  const [aliases, declared, products] = await Promise.all([
    trx.selectFrom('supplier_item_aliases').select(['ncc_sku', 'ncc_name', 'ncc_unit', 'sku', 'unit', 'source']).where('tenant_id', '=', tenantId).where('partner_code', '=', partnerCode).orderBy('hits', 'desc').execute(),
    trx.selectFrom('supplier_products').select(['sku', 'unit', 'ncc_sku', 'ncc_name']).where('tenant_id', '=', tenantId).where('partner_code', '=', partnerCode).where('is_active', '=', true).execute(),
    trx.selectFrom('products').select(['sku', 'name', 'unit']).where('tenant_id', '=', tenantId).where('is_active', '=', true).execute(),
  ]);
  return {
    aliases: aliases.map((a) => ({ nccSku: a.ncc_sku, nccName: a.ncc_name, nccUnit: a.ncc_unit, sku: a.sku, unit: a.unit, source: a.source })),
    declared: declared.map((d) => ({ sku: d.sku, unit: d.unit, nccSku: d.ncc_sku, nccName: d.ncc_name })),
    products: products.map((p) => ({ sku: p.sku, name: p.name, unit: p.unit ?? undefined })),
    units: {},
  };
}

/** Nhận diện các dòng (giữ dòng người dùng đã chọn mã); ĐVT bên mình theo ĐVT đã khai của mã. */
export async function matchLines(trx: Db, tenantId: string, src: MatchSources, lines: InvoiceLine[], opts: { suggest?: boolean } = {}): Promise<InvoiceLine[]> {
  const first: InvoiceLine[] = [];
  for (const l of lines) {
    // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — dòng tự nhận (đã học / đã khai) chấm lại mỗi lần đọc: luật "tên khác tên mặt hàng thì phải xác nhận" áp cả hoá đơn cũ (đóng góp)
    first.push(l.sku && (l.matchSource === 'manual' || l.matchSource === 'own_sku') ? l : { ...l, ...matchLine(l, src, opts.suggest === false ? 0 : undefined) });
    // Chấm gợi ý tốn CPU: nhường lượt giữa các dòng để API vẫn phục vụ người khác.
    await new Promise((r) => setImmediate(r));
  }
  const skus = [...new Set(first.flatMap((l) => [l.sku, ...(l.candidates ?? []).map((c) => c.sku)]).filter(Boolean) as string[])];
  const units = await unitsOf(trx, tenantId, skus);
  return first.map((l) => ({
    ...l,
    unit: l.sku ? (l.unit && (units[l.sku] ?? []).some((u) => u.unit === l.unit) ? l.unit : unitFor(units[l.sku], l.nccUnit, l.unit ?? undefined) || null) : null,
    candidates: (l.candidates ?? []).map((c) => ({ ...c, unit: unitFor(units[c.sku], l.nccUnit) })),
  }));
}

/* ------------------------------------------------------------------ đọc */

type InvRow = { id: string; partner_code: string; invoice_form: string; invoice_series: string; invoice_no: string; invoice_date: unknown; seller_tax_code: string; seller_name: string; buyer_tax_code: string; total_before_tax: string; total_discount: string; total_tax: string; total: string; source: string; status: string; data: unknown; note: string; created_by: string; updated_by: string; created_at: unknown; updated_at: unknown; cancelled_by: string | null; cancelled_at: unknown; cancel_reason: string | null };
type LineRow = { id: string; invoice_id: string; line_no: number; ncc_sku: string; ncc_name: string; ncc_unit: string; qty: string; price: string; discount_amount: string; amount: string; tax_rate: string | null; tax_amount: string; is_gift: boolean; sku: string | null; unit: string | null; match_source: string };
const toLine = (r: LineRow): InvoiceLine => ({
  id: String(r.id), lineNo: r.line_no, nccSku: r.ncc_sku, nccName: r.ncc_name, nccUnit: r.ncc_unit, qty: toNumber(r.qty), price: toNumber(r.price), discountAmount: toNumber(r.discount_amount),
  amount: toNumber(r.amount), taxRate: r.tax_rate === null ? null : toNumber(r.tax_rate), taxAmount: toNumber(r.tax_amount), isGift: r.is_gift, sku: r.sku, unit: r.unit, matchSource: r.match_source as InvoiceLine['matchSource'],
});
/** Gắn cờ KKKNT lên dòng theo data.kkknt (số dòng). */
const ganKkknt = (data: unknown, lines: InvoiceLine[]) => { const s = new Set(dongKkknt({ data })); return s.size ? lines.map((l) => (s.has(l.lineNo) ? { ...l, kkknt: true } : l)) : lines; };
const toInvoice = (r: InvRow, lines: InvoiceLine[]): SupplierInvoice => ({
  id: String(r.id), partnerCode: r.partner_code, form: r.invoice_form, series: r.invoice_series, no: r.invoice_no, date: iso(r.invoice_date), sellerTaxCode: r.seller_tax_code, sellerName: r.seller_name,
  buyerTaxCode: r.buyer_tax_code, totalBeforeTax: toNumber(r.total_before_tax), totalDiscount: toNumber(r.total_discount), totalTax: toNumber(r.total_tax), total: toNumber(r.total),
  source: r.source as SupplierInvoice['source'], status: r.status as SupplierInvoice['status'], data: json(r.data) ?? {}, note: r.note, lines: ganKkknt(json(r.data), lines),
  createdBy: r.created_by, updatedBy: r.updated_by, createdAt: ts(r.created_at), updatedAt: ts(r.updated_at), cancelledBy: r.cancelled_by, cancelledAt: ts(r.cancelled_at) ?? null, cancelReason: r.cancel_reason,
});

export async function loadInvoices(trx: Db, tenantId: string, f: { id?: string; ids?: string[]; partnerCode?: string; from?: string; to?: string; status?: string; withLines?: boolean; sellerMst?: string } = {}): Promise<SupplierInvoice[]> {
  let q = trx.selectFrom('supplier_invoices').selectAll().where('tenant_id', '=', tenantId);
  if (f.id) q = q.where('id', '=', f.id);
  if (f.ids) q = q.where('id', 'in', f.ids.length ? f.ids : ['0']);
  // [2026-11-25 Nguyễn Văn Thủy] sellerMst: thêm hoá đơn cùng MST người bán (bỏ đuôi chi nhánh) dù gắn mã NCC khác (đóng góp)
  if (f.partnerCode && f.sellerMst) { const pc = f.partnerCode, m = f.sellerMst; q = q.where((eb) => eb.or([eb('partner_code', '=', pc), eb(sql<string>`split_part(seller_tax_code, '-', 1)`, '=', m)])); }
  else if (f.partnerCode) q = q.where('partner_code', '=', f.partnerCode);
  if (f.from) q = q.where('invoice_date', '>=', f.from);
  if (f.to) q = q.where('invoice_date', '<=', f.to);
  if (f.status) q = q.where('status', '=', f.status);
  const rows = (await q.orderBy('invoice_date', 'desc').orderBy('id', 'desc').execute()) as unknown as InvRow[];
  if (!rows.length) return [];
  const lines = (await trx.selectFrom('supplier_invoice_lines').selectAll().where('tenant_id', '=', tenantId).where('invoice_id', 'in', rows.map((r) => r.id)).orderBy('invoice_id').orderBy('line_no').execute()) as unknown as LineRow[];
  const byInv = new Map<string, InvoiceLine[]>();
  for (const l of lines) (byInv.get(String(l.invoice_id)) ?? byInv.set(String(l.invoice_id), []).get(String(l.invoice_id))!).push(toLine(l));
  return rows.map((r) => toInvoice(r, byInv.get(String(r.id)) ?? []));
}

/** Hoá đơn còn hiệu lực trùng NCC × ký hiệu × số (bỏ số 0 đầu). */
export async function findDuplicate(trx: Db, tenantId: string, partnerCode: string, series: string, no: string, exceptId?: string) {
  let q = trx.selectFrom('supplier_invoices').select(['id', 'invoice_series', 'invoice_no']).where('tenant_id', '=', tenantId).where('partner_code', '=', partnerCode).where('status', '=', 'active')
    .where(sql<boolean>`ltrim(invoice_no, '0') = ltrim(${no}, '0')`).where(sql<boolean>`lower(invoice_series) = lower(${series})`);
  if (exceptId) q = q.where('id', '!=', exceptId);
  return q.executeTakeFirst();
}

/* ------------------------------------------------------------------ phiếu nhập cùng hoá đơn + đối soát */

/** Thuế suất của dòng phiếu: V13K / KCT / KKKN = không chịu thuế (null). */
const rateOfCode = (code: string): number | null => (['V13K', 'KCT', 'KKKN', 'R00K'].includes(code) ? null : TAX_RATE[code] ?? null);

/** Phiếu nhập (chưa huỷ) cùng NCC + số / ký hiệu hoá đơn. */
// [2026-11-21 Nguyễn Văn Thủy] phiếu nhập nhiều hoá đơn: hoá đơn thuộc phiếu nếu nằm trong danh sách hoá đơn của phiếu (đóng góp)
export const receiptsOfInvoice = (inv: Pick<SupplierInvoice, 'partnerCode' | 'no' | 'series'>, docs: StoredDoc[]) =>
  docs.filter((d) => d.kind === 'receipt' && d.status !== 'cancelled' && d.partnerCode === inv.partnerCode && invoicesOf(d).some((x) => sameInvoice({ no: x.no, series: x.serial }, inv)));

/** [2026-12-07 Nguyễn Văn Thủy] Mua dịch vụ (chưa huỷ, cả nháp) cùng NCC có dòng mang số / ký hiệu hoá đơn này — hoá đơn đã lập chứng từ (đóng góp) */
export const dichVuOfInvoice = (inv: Pick<SupplierInvoice, 'partnerCode' | 'no' | 'series'>, docs: StoredDoc[]) =>
  docs.filter((d) => d.kind === 'cost' && d.status !== 'cancelled' && d.partnerCode === inv.partnerCode && (d.lines.some((l) => l.invoice?.no && sameInvoice({ no: l.invoice.no, series: l.invoice.serial }, inv)) || invoicesOf(d).some((h) => sameInvoice({ no: h.no, series: h.serial }, inv))));
/** Chứng từ kế toán do các phiếu mua sinh ra — không kể lại ở "chứng từ hạch toán" (đã hiện số phiếu mua). */
const suKienCua = (ds: StoredDoc[]) => new Set(ds.flatMap((d) => d.links.map((l) => l.eventId)));

/**
 * SL theo các hoá đơn của một phiếu nhập (hoá đơn đã lưu ở MH22, dòng đã nhận diện mã). missing = hoá đơn chưa có ở MH22 hoặc còn
 * dòng chưa nhận diện mã (không đối soát / không chia ghi sổ được); shared = hoá đơn dùng chung với phiếu nhập khác (giao nhiều lần).
 */
// [2026-11-25 Nguyễn Văn Thủy] hoá đơn của phiếu tìm theo NCC của phiếu HOẶC cùng MST (bỏ đuôi chi nhánh -xxx): hoá đơn kéo về từ cầu nối
// có thể gắn mã NCC theo MST chi nhánh người bán (vd 0300588569-007) khác mã NCC trên phiếu. `totals` = tổng tiền từng hoá đơn (MH22, không có
// thì số gõ trên phiếu) — hoá đơn chỉ có tổng / chưa nhận diện đủ mã thì ghi sổ chia theo giá trị hoá đơn (đóng góp)
export async function invoiceQtyForReceipt(trx: Db, tenantId: string, doc: PDoc, docs: StoredDoc[]): Promise<{ list: InvoiceQty[]; missing: string[]; shared: string[]; totals: Record<string, number | undefined> }> {
  const invs = invoicesOf(doc);
  const out: { list: InvoiceQty[]; missing: string[]; shared: string[]; totals: Record<string, number | undefined> } = { list: [], missing: [], shared: [], totals: {} };
  if (doc.kind !== 'receipt' || !invs.length || !doc.partnerCode) return out;
  const ncc = await trx.selectFrom('partners').select('tax_code').where('tenant_id', '=', tenantId).where('code', '=', doc.partnerCode).executeTakeFirst();
  const mst = (ncc?.tax_code ?? '').trim().split('-')[0] ?? '';
  const rows = await trx.selectFrom('supplier_invoices').select(['id', 'invoice_series', 'invoice_no', 'partner_code']).where('tenant_id', '=', tenantId).where('status', '=', 'active')
    .where((eb) => (mst ? eb.or([eb('partner_code', '=', doc.partnerCode), eb(sql<string>`split_part(seller_tax_code, '-', 1)`, '=', mst)]) : eb('partner_code', '=', doc.partnerCode)))
    .where(sql<boolean>`ltrim(invoice_no, '0') IN (${sql.join(invs.map((i) => sql`ltrim(${i.no}, '0')`))})`).execute();
  for (const i of invs) {
    const k = invoiceKey(i);
    const cands = rows.filter((r) => sameInvoice({ no: r.invoice_no, series: r.invoice_series }, { no: i.no, series: i.serial }));
    const hit = cands.find((r) => r.partner_code === doc.partnerCode) ?? cands[0];
    out.totals[k] = i.total && i.total > 0 ? i.total : undefined;
    if (!hit) { out.missing.push(`${k} (chưa có ở MH22)`); continue; }
    const inv = (await loadInvoices(trx, tenantId, { id: String(hit.id) }))[0]!;
    if (inv.total > 0) out.totals[k] = inv.total;
    if (!inv.lines.length) { out.missing.push(`${k} (hoá đơn chỉ có tổng tiền, không có dòng hàng)`); continue; }
    if (inv.lines.some((l) => !l.sku)) { out.missing.push(`${k} (còn dòng chưa nhận diện mã)`); continue; }
    if (receiptsOfInvoice(inv, docs).some((d) => d.id !== doc.id)) out.shared.push(k);
    out.list.push({ key: k, lines: inv.lines.filter((l) => l.sku).map((l) => ({ sku: l.sku!, unit: l.unit || l.nccUnit, qty: l.qty, price: l.price })) });
  }
  return out;
}

/** Dòng + tổng tiền phiếu nhập để đối soát (phiếu đã duyệt: số đã chốt; nháp: tính theo chính sách hiện hành). */
export function receiptSide(docs: (PDoc & { totals?: StoredDoc['totals'] })[], policies: Policy[], units: Record<string, ProductUnit[]>): { lines: ReceiptLineLite[]; total: { beforeTax: number; tax: number; total: number } } {
  const lines: ReceiptLineLite[] = [];
  const total = { beforeTax: 0, tax: 0, total: 0 };
  for (const d of docs) {
    const c = computeDoc(d, d.status === 'approved' ? [] : policies, { units });
    for (const l of c.lines) if (l.sku) lines.push({ sku: l.sku, unit: l.unit, qty: l.qty, beforeTax: l.beforeTax, taxRate: rateOfCode(l.taxCode), gift: l.lineType !== 'buy', name: l.name });
    total.beforeTax += c.beforeTax; total.tax += c.tax; total.total += c.payable;
  }
  return { lines, total: { beforeTax: r2(total.beforeTax), tax: r2(total.tax), total: r2(total.total) } };
}

export async function reconcileWith(trx: Db, tenantId: string, inv: SupplierInvoice, receipts: (PDoc & { totals?: StoredDoc['totals'] })[], policies: Policy[]): Promise<ReconcileResult> {
  const skus = [...new Set([...inv.lines.map((l) => l.sku), ...receipts.flatMap((d) => d.lines.map((l) => l.sku))].filter(Boolean) as string[])];
  const units = await unitsOf(trx, tenantId, skus);
  const names = Object.fromEntries((skus.length ? await trx.selectFrom('products').select(['sku', 'name']).where('tenant_id', '=', tenantId).where('sku', 'in', skus).execute() : []).map((p) => [p.sku, p.name]));
  const side = receiptSide(receipts, policies, units);
  return reconcileInvoice(inv, side.lines, units, side.total, { names });
}

export type InvoiceState = 'chua_nhan_dien' | 'chua_co_phieu' | 'lech' | 'khop' | 'da_huy';
export interface InvoiceListRow extends Omit<SupplierInvoice, 'lines'> {
  lineCount: number; unmatched: number; receipts: { id: string; docNo: string; status: string; docDate: string }[]; state: InvoiceState; issues: string[]; attachments: number;
  // [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — xử lý hoá đơn đầu vào: kiểm tra, phân loại, chứng từ hạch toán, đã lập / chưa lập (đóng góp)
  kiemTra: TrangThaiKiem; loiKiem: string[]; phanLoai: PhanLoai; chungTu: ChungTuGan[]; hachToan: { by: string; at: string } | null; daLap: boolean;
  /** Tệp mở nhanh trên danh sách; bản xem là HTML khi không có PDF. */
  pdf?: InvoiceFileRef; xml?: InvoiceFileRef; viewHtml?: InvoiceFileRef;
}
export interface InvoiceFileRef { id: string; kind: string; fileName: string; mime: string; size: number }

/** Danh sách hoá đơn + tình trạng: chưa nhận diện mã / chưa có phiếu nhập / lệch phiếu / khớp. */
export async function listInvoices(trx: Db, tenantId: string, docs: StoredDoc[], policies: Policy[], f: { partnerCode?: string; from?: string; to?: string; status?: string } = {}): Promise<InvoiceListRow[]> {
  // Theo một NCC: gồm cả hoá đơn cùng MST người bán gắn mã NCC khác (cầu nối gắn theo MST chi nhánh người bán).
  const ncc = f.partnerCode ? await trx.selectFrom('partners').select('tax_code').where('tenant_id', '=', tenantId).where('code', '=', f.partnerCode).executeTakeFirst() : undefined;
  const sellerMst = (ncc?.tax_code ?? '').trim().split('-')[0] || undefined;
  const list = await loadInvoices(trx, tenantId, { ...f, sellerMst });
  const nccLoc = f.partnerCode;
  // Tệp của hoá đơn: đính kèm chung (0046), docRef mua-hang.invoice:<id>.
  const atts = list.length ? await trx.selectFrom('document_attachments').select(['id', 'doc_ref', 'kind', 'file_name', 'content_type', 'size_bytes']).where('tenant_id', '=', tenantId).where('archived_at', 'is', null)
    .where('doc_ref', 'in', list.map((x) => `mua-hang.invoice:${x.id!}`)).orderBy('id').execute() : [];
  const attOf = new Map<string, { n: number; pdf?: InvoiceFileRef; xml?: InvoiceFileRef; viewHtml?: InvoiceFileRef }>();
  for (const a of atts) {
    const key = a.doc_ref.slice('mua-hang.invoice:'.length);
    const cur = attOf.get(key) ?? { n: 0 };
    cur.n += 1;
    const ref: InvoiceFileRef = { id: String(a.id), kind: a.kind, fileName: a.file_name, mime: a.content_type, size: toNumber(a.size_bytes) };
    const name = a.file_name.toLowerCase();
    if (name.endsWith('.pdf')) cur.pdf = ref;
    else if (name.endsWith('.xml')) cur.xml = ref;
    else if (name.endsWith('.html') || name.endsWith('.htm')) cur.viewHtml = ref;
    attOf.set(key, cur);
  }
  const ctu = await chungTuHachToan(trx, tenantId, list);
  const dvMa = await maDichVuTrong(trx, tenantId, [...new Set(list.flatMap((x) => x.lines.filter((l) => l.sku).map((l) => l.sku!)))]);
  const ck = await nguCanhKiem(trx, tenantId);
  const nccRows = list.length ? await trx.selectFrom('partners').select(['code', 'name', 'tax_code']).where('tenant_id', '=', tenantId).where('code', 'in', [...new Set(list.map((x) => x.partnerCode))]).execute() : [];
  const nccOf = new Map(nccRows.map((p) => [p.code, { name: p.name, taxCode: p.tax_code }]));
  // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — dòng tự nhận mà tên hoá đơn khác tên mặt hàng (chưa xác nhận) tính là chưa nhận diện (đóng góp)
  const skuTuNhan = [...new Set(list.flatMap((x) => x.lines.filter((l) => l.sku && (l.matchSource === 'alias' || l.matchSource === 'declared')).map((l) => l.sku!)))];
  const tenSp = new Map((skuTuNhan.length ? await trx.selectFrom('products').select(['sku', 'name']).where('tenant_id', '=', tenantId).where('sku', 'in', skuTuNhan).execute() : []).map((p) => [p.sku, p.name]));
  const daXacNhan = new Set((list.length ? await trx.selectFrom('supplier_item_aliases').select(['partner_code', 'sku', 'ncc_name_key']).where('tenant_id', '=', tenantId).where('source', '=', 'xac_nhan')
    .where('partner_code', 'in', [...new Set(list.map((x) => x.partnerCode))]).execute() : []).map((a) => `${a.partner_code}|${a.sku}|${a.ncc_name_key}`));
  const canXacNhan = (inv: SupplierInvoice, l: InvoiceLine) => Boolean(l.sku && (l.matchSource === 'alias' || l.matchSource === 'declared')
    && !daXacNhan.has(`${inv.partnerCode}|${l.sku}|${nameKey(l.nccName)}`) && tenKhacXa(l.nccName, tenSp.get(l.sku!)));
  const out: InvoiceListRow[] = [];
  for (const inv of list) {
    const recs = [...receiptsOfInvoice(inv, docs), ...(nccLoc && inv.partnerCode !== nccLoc ? receiptsOfInvoice({ ...inv, partnerCode: nccLoc }, docs) : [])];
    const unmatched = inv.lines.filter((l) => !l.sku || canXacNhan(inv, l)).length;
    let state: InvoiceState, issues: string[] = [];
    if (inv.status === 'cancelled') state = 'da_huy';
    else if (unmatched) state = 'chua_nhan_dien';
    else if (!recs.length) state = 'chua_co_phieu';
    else { const rc = await reconcileWith(trx, tenantId, inv, recs, policies); issues = rc.issues; state = rc.ok ? 'khop' : 'lech'; }
    const { lines, ...head } = inv;
    const f = attOf.get(inv.id!);
    const kt = kiemTraHoaDon(inv, { ...ck, ncc: nccOf.get(inv.partnerCode) ?? null });
    const dv = dichVuOfInvoice(inv, docs);
    const daSinh = suKienCua(dv);
    const chungTu = (ctu.get(inv.id!) ?? []).filter((c) => !daSinh.has(c.id));
    const hachToan = ((inv.data as Record<string, unknown>)?.hachToan ?? null) as InvoiceListRow['hachToan'];
    // Hoá đơn dịch vụ đã lập Mua dịch vụ: không cần ghép mã hàng, không đối soát kho.
    if (dv.length && !recs.length && state !== 'da_huy') { state = 'khop'; issues = []; }
    out.push({ ...head, lineCount: lines.length, unmatched, receipts: [...recs, ...dv].map((d) => ({ id: d.id, docNo: d.docNo, status: d.status, docDate: d.docDate })), state, issues, attachments: f?.n ?? 0, pdf: f?.pdf, xml: f?.xml, viewHtml: f?.viewHtml,
      kiemTra: kt.trangThai, loiKiem: kt.loi, phanLoai: phanLoaiHoaDon(inv, recs.length > 0, dvMa).phanLoai, chungTu, hachToan, daLap: recs.length > 0 || dv.length > 0 || chungTu.length > 0 || Boolean(hachToan) });
  }
  return out;
}

/** Một hoá đơn: dòng (dòng chưa nhận diện kèm gợi ý), phiếu nhập cùng số hoá đơn, kết quả đối soát. */
export async function getInvoice(trx: Db, tenantId: string, id: string, docs: StoredDoc[], policies: Policy[]) {
  const inv0 = (await loadInvoices(trx, tenantId, { id }))[0];
  if (!inv0) throw Errors.notFound('hoá đơn NCC');
  // [2026-12-04 07:30 PM Nguyễn Văn Thủy] MH22 — hoá đơn nhận trước khi có kiểm chữ ký: kiểm từ tệp XML lúc mở, lưu lại (đóng góp)
  const inv = await boSungChuKy(trx, tenantId, inv0);
  const src = await matchSources(trx, tenantId, inv.partnerCode);
  inv.lines = await matchLines(trx, tenantId, src, inv.lines.map((l) => (l.sku ? { ...l, matchSource: l.matchSource === 'none' ? 'manual' : l.matchSource } : l)));
  const recs = receiptsOfInvoice(inv, docs);
  const dv = dichVuOfInvoice(inv, docs);
  const reconcile = recs.length ? await reconcileWith(trx, tenantId, inv, recs, policies) : null;
  const ncc = await trx.selectFrom('partners').select(['name', 'tax_code']).where('tenant_id', '=', tenantId).where('code', '=', inv.partnerCode).executeTakeFirst();
  const kiemTra = kiemTraHoaDon(inv, { ...(await nguCanhKiem(trx, tenantId)), ncc: ncc ? { name: ncc.name, taxCode: ncc.tax_code } : null });
  const daSinh = suKienCua(dv);
  const chungTu = ((await chungTuHachToan(trx, tenantId, [inv])).get(inv.id!) ?? []).filter((c) => !daSinh.has(c.id));
  // [2026-12-05 03:30 AM Nguyễn Văn Thủy] MH22 — chứng từ chi phí lập từ hoá đơn HỌC theo NCC (US-PBCP-06: mọi dòng mang khoản mục + TTCP ngay khi nhập, cuối kỳ không gắn lại):
  //   chứng từ nghiệp vụ khác gần nhất của cùng NCC có ghi số hoá đơn, không huỷ → TK Nợ, khoản mục, bộ phận của dòng đầu (đóng góp)
  const lt = await sql<{ l: { debitAccount?: string; costItem?: string; department?: string } | null; doc_no: string }>`
    SELECT e.payload->'lines'->0 AS l, e.doc_no FROM accounting_events e JOIN partners p ON p.id = e.partner_id
     WHERE e.tenant_id = ${tenantId} AND p.code = ${inv.partnerCode} AND e.doc_type = 'manual' AND e.status <> 'cancelled' AND jsonb_path_exists(e.payload, '$.lines[*].invoiceNo')
     ORDER BY e.doc_date DESC, e.id DESC LIMIT 1`.execute(trx);
  const l0 = lt.rows[0]?.l;
  const lanTruoc = l0?.debitAccount ? { docNo: lt.rows[0]!.doc_no, debitAccount: l0.debitAccount, costItem: l0.costItem || null, department: l0.department || null } : null;
  // [2026-12-05 09:20 AM Nguyễn Văn Thủy] MH22 — KHAI MỘT CHỖ: mục đích gợi ý theo LOẠI HÀNG của mặt hàng đã ghép (DM20 → mục đích mua vào);
  //   mọi dòng đã ghép (không quà, không mã tạm) cùng một mục đích thì trả mục đích đó, lẫn nhiều mục đích thì null (đóng góp)
  const skuGhep = [...new Set(inv.lines.filter((l) => !l.isGift && l.sku && !l.sku.startsWith('~')).map((l) => l.sku!))];
  // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — mục đích gợi ý theo NHÓM HÀNG (danh mục hàng hoá, dịch vụ), bỏ dùng loại hàng (đóng góp)
  const mdNhom = await mucDichTheoNhom(trx, tenantId, skuGhep);
  const mdRows = [...mdNhom.values()];
  const mdSet = new Set(mdRows.map((r) => r.md ?? ''));
  const mucDichHang = mdRows.length === skuGhep.length && mdSet.size === 1 && !mdSet.has('') ? [...mdSet][0]! : null;
  // [2026-12-07 Nguyễn Văn Thủy] VD — màn rà soát: GỢI Ý MỤC ĐÍCH TỪNG DÒNG (người dùng chọn lại được):
  //   1. loại hàng của mã đã ghép → mục đích mua của loại (DM20); 2. lần trước NCC này bán mã này → mục đích phiếu lần đó;
  //   3. dòng từ 30 triệu → TSCĐ; 4. hoá đơn dịch vụ → chi phí; còn lại → Hàng hoá, đánh dấu "chưa chắc" (đóng góp)
  const mds = await trx.selectFrom('stock_purposes').select(['code', 'follow_up', 'to_stock']).where('tenant_id', '=', tenantId).where('direction', '=', 'purchase').where('is_active', '=', true).execute();
  const coMd = (c: string | null | undefined) => (c && mds.some((m) => m.code === c) ? c : null);
  const skus = [...new Set(inv.lines.filter((l) => l.sku && !l.sku.startsWith('~')).map((l) => l.sku!))];
  const mdMa = await mucDichTheoNhom(trx, tenantId, skus);
  const theoLoai = new Map((skus.length ? await trx.selectFrom('products as p').select(['p.sku', 'p.name', 'p.unit']).where('p.tenant_id', '=', tenantId).where('p.sku', 'in', skus).execute() : [])
    .map((r) => [r.sku, { ...r, md: mdMa.get(r.sku)?.md ?? null, loai: mdMa.get(r.sku)?.nhom ?? null }]));
  /** Tên / ĐVT gốc bên mình của các mã đã ghép — màn rà soát hiện cạnh mã. */
  const tenMinh = Object.fromEntries([...theoLoai.values()].map((r) => [r.sku, { name: r.name, unit: r.unit, loai: r.loai ?? '' }]));
  const lanTruocMa = new Map<string, string>();
  for (const x of [...docs].filter((x) => x.partnerCode === inv.partnerCode && x.status === 'approved' && x.kind === 'receipt').sort((a, b) => a.docDate.localeCompare(b.docDate))) {
    for (const l of x.lines) if (l.sku) lanTruocMa.set(l.sku, x.purposeCode || 'MUA-HH');
  }
  const tscd = mds.find((m) => m.follow_up === 'fixed_asset')?.code ?? null;
  const dvMa = await maDichVuTrong(trx, tenantId, [...new Set(inv.lines.filter((l) => l.sku).map((l) => l.sku!))]);
  const phanLoai = phanLoaiHoaDon(inv, recs.length > 0, dvMa);
  const laDv = phanLoai.phanLoai === 'dich_vu';
  const goiYDong = inv.lines.map((l) => {
    const r = l.sku ? theoLoai.get(l.sku) : undefined;
    const a = coMd(r?.md);
    if (a) return { lineNo: l.lineNo, code: a, why: `Nhóm ${r?.loai ?? ''}`.trim() };
    const b = l.sku ? coMd(lanTruocMa.get(l.sku)) : null;
    if (b) return { lineNo: l.lineNo, code: b, why: 'Như lần mua trước' };
    if (!l.isGift && Number(l.amount) >= 30_000_000 && tscd) return { lineNo: l.lineNo, code: tscd, why: 'Từ 30 triệu' };
    if (laDv && (!l.sku || dvMa.has(l.sku))) { const c = coMd('MUA-DV-QL'); if (c) return { lineNo: l.lineNo, code: c, why: 'Hoá đơn dịch vụ' }; }
    return { lineNo: l.lineNo, code: coMd('MUA-HH') ?? '', why: '', chuaChac: true };
  });
  return { lanTruoc, mucDichHang, goiYDong, tenMinh, invoice: inv, receipts: [...recs, ...dv].map((d) => ({ id: d.id, docNo: d.docNo, status: d.status, docDate: d.docDate, total: d.totals?.total ?? 0 })), reconcile, kiemTra, chungTu, phanLoai };
}

/* ------------------------------------------------------------------ ghi */

// [2026-12-22 04:20 PM Võ Hoàng] S047-19 — lát B: mỗi câu cảnh báo kèm mã (`warningCodes`, cùng thứ tự với `warnings`) để màn bỏ cảnh báo theo mã, không so câu (đóng góp)
/** Mã cảnh báo khi xem trước hoá đơn, cùng thứ tự với `warnings`. */
export type InvoiceWarningCode = 'thieu-so' | 'thieu-ngay' | 'lech-tien-hang' | 'lech-thue' | 'trung';
/** Chuẩn hoá + nhận diện mã + báo trùng (chưa lưu) — xem trước khi nhập Excel / quét AI. */
export async function prepareInvoices(trx: Db, tenantId: string, partnerCode: string, parsed: ParsedInvoice[]) {
  const src = await matchSources(trx, tenantId, partnerCode);
  const out: (Omit<SupplierInvoice, 'source' | 'status' | 'note'> & { duplicateOf?: string; warnings: string[]; warningCodes: InvoiceWarningCode[] })[] = [];
  for (const p of parsed) {
    const n = normalizeParsed(p);
    const lines = await matchLines(trx, tenantId, src, n.lines);
    const dup = n.no && partnerCode ? await findDuplicate(trx, tenantId, partnerCode, n.series, n.no) : undefined;
    const warnings: string[] = []; const warningCodes: InvoiceWarningCode[] = [];
    const bao = (ma: InvoiceWarningCode, cau: string) => { warningCodes.push(ma); warnings.push(cau); };
    if (!n.no) bao('thieu-so', 'Thiếu số hoá đơn');
    if (!n.date) bao('thieu-ngay', 'Thiếu ngày hoá đơn');
    const sumBefore = r2(lines.reduce((s, l) => s + l.amount, 0)), sumTax = r2(lines.reduce((s, l) => s + l.taxAmount, 0));
    if (Math.abs(sumBefore - n.totalBeforeTax) > 10) bao('lech-tien-hang', `Cộng dòng ${sumBefore.toLocaleString('vi-VN')} khác tổng tiền hàng ghi trên HĐ ${n.totalBeforeTax.toLocaleString('vi-VN')}`);
    if (Math.abs(sumTax - n.totalTax) > 10) bao('lech-thue', `Cộng tiền thuế các dòng ${sumTax.toLocaleString('vi-VN')} khác tiền thuế trên HĐ ${n.totalTax.toLocaleString('vi-VN')}`);
    if (dup) bao('trung', `Đã có hoá đơn ${invoiceLabel({ series: dup.invoice_series, no: dup.invoice_no })} của NCC này — ghi sẽ bị bỏ qua`);
    out.push({ ...n, partnerCode, lines, ...(dup ? { duplicateOf: String(dup.id) } : {}), warnings, warningCodes });
  }
  return out;
}

/** Học cách ghi: NCC × mã / tên / ĐVT bên NCC → mã + ĐVT bên mình (đã có thì cộng số lần gặp, đổi mã nếu người dùng chọn khác). */
export async function learn(trx: Db, tenantId: string, actor: string, partnerCode: string, lines: InvoiceLine[], source: 'manual' | 'auto' | 'ai'): Promise<number> {
  let n = 0;
  for (const l of lines) {
    if (!l.sku || !l.unit) continue;
    const key = nameKey(l.nccName);
    const ex = await trx.selectFrom('supplier_item_aliases').select(['id', 'sku', 'unit']).where('tenant_id', '=', tenantId).where('partner_code', '=', partnerCode)
      .where(sql<boolean>`lower(ncc_sku) = lower(${l.nccSku})`).where('ncc_name_key', '=', key).where(sql<boolean>`lower(ncc_unit) = lower(${l.nccUnit})`).executeTakeFirst();
    // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — người dùng xác nhận "đúng là cùng hàng" (tên khác tên mặt hàng) → nguồn xac_nhan: lần sau tự nhận (đóng góp)
    const nguon = l.nameConfirmed ? 'xac_nhan' : source;
    if (ex) {
      const changed = ex.sku !== l.sku || ex.unit !== l.unit;
      await trx.updateTable('supplier_item_aliases').set({ sku: l.sku, unit: l.unit, hits: sql`hits + 1`, last_seen_at: new Date(), ...(changed || l.nameConfirmed ? { source: nguon, updated_by: actor, updated_at: new Date() } : {}) }).where('id', '=', ex.id).execute();
      if (changed) n++;
    } else {
      await trx.insertInto('supplier_item_aliases').values({ tenant_id: tenantId, partner_code: partnerCode, ncc_sku: l.nccSku, ncc_name: l.nccName, ncc_name_key: key, ncc_unit: l.nccUnit, sku: l.sku, unit: l.unit, source: nguon, created_by: actor, updated_by: actor }).execute();
      n++;
    }
  }
  return n;
}

async function checkSkus(trx: Db, tenantId: string, lines: InvoiceInput['lines']) {
  const skus = [...new Set(lines.map((l) => l.sku).filter(Boolean) as string[])];
  if (!skus.length) return;
  const units = await unitsOf(trx, tenantId, skus);
  // [2026-12-31 05:10 PM Nguyễn Văn Thủy] MH22 — mã dịch vụ / chi phí không ĐVT (như phiếu mua): dòng hoá đơn ghép mã dịch vụ không bắt ĐVT (đóng góp)
  const dv = await maDichVuTrong(trx, tenantId, skus);
  for (const [i, l] of lines.entries()) {
    if (!l.sku || (dv.has(l.sku) && !l.unit)) continue;
    if (!l.unit) throw Errors.validation(`Dòng ${i + 1} (${l.nccName || l.nccSku}): chọn ĐVT bên mình tương ứng ĐVT "${l.nccUnit}" NCC ghi — mã ${l.sku} chưa có ĐVT này (hoặc khai thêm ĐVT cho mặt hàng ở DM10)`);
    if (!units[l.sku]?.length) throw Errors.validation(`Dòng ${i + 1} (${l.nccName || l.nccSku}): mã ${l.sku} chưa có trong danh mục mặt hàng`);
    if (l.unit && !units[l.sku]!.some((u) => u.unit === l.unit)) throw Errors.validation(`Dòng ${i + 1}: ĐVT "${l.unit}" chưa khai cho mã ${l.sku} (có: ${units[l.sku]!.map((u) => u.unit).join(', ')})`);
  }
}

/** Thêm / sửa hoá đơn. Trùng NCC × ký hiệu × số với hoá đơn còn hiệu lực → báo lỗi. Dòng chọn mã tay → học. */
export async function saveInvoice(trx: Db, tenantId: string, actor: string, input: InvoiceInput, id?: string): Promise<SupplierInvoice> {
  if (id) {
    const cur = await trx.selectFrom('supplier_invoices').select(['status', 'data', 'invoice_series', 'invoice_no']).where('tenant_id', '=', tenantId).where('id', '=', id).executeTakeFirst();
    if (!cur) throw Errors.notFound('hoá đơn NCC');
    if (cur.status === 'cancelled') throw Errors.conflict('Hoá đơn đã huỷ — không sửa được');
    // NT-MH-038: hoá đơn bị thay thế (cầu nối cập nhật trạng thái bằng đường riêng, không qua đây)
    if (invoiceReplaced({ data: json(cur.data ?? {}) })) throw Errors.conflict(invoiceReplacedText(invoiceLabel({ series: cur.invoice_series, no: cur.invoice_no })), { reason: 'INVOICE_REPLACED' });
  }
  const dup = await findDuplicate(trx, tenantId, input.partnerCode, input.series, input.no, id);
  if (dup) throw Errors.conflict(`Hoá đơn ${invoiceLabel({ series: input.series, no: input.no })} của NCC ${input.partnerCode} đã có (mở hoá đơn đó để sửa)`, { duplicateOf: String(dup.id) });
  await checkSkus(trx, tenantId, input.lines);
  const head = {
    partner_code: input.partnerCode, invoice_form: input.form, invoice_series: input.series, invoice_no: input.no, invoice_date: input.date, seller_tax_code: input.sellerTaxCode,
    seller_name: input.sellerName, buyer_tax_code: input.buyerTaxCode, total_before_tax: input.totalBeforeTax, total_discount: input.totalDiscount, total_tax: input.totalTax, total: input.total,
    note: input.note, data: JSON.stringify(input.data ?? {}), updated_by: actor, updated_at: new Date(),
  };
  let invId = id;
  if (id) await trx.updateTable('supplier_invoices').set(head).where('tenant_id', '=', tenantId).where('id', '=', id).execute();
  else invId = String((await trx.insertInto('supplier_invoices').values({ tenant_id: tenantId, ...head, source: input.source, created_by: actor }).returning('id').executeTakeFirstOrThrow()).id);
  await trx.deleteFrom('supplier_invoice_lines').where('tenant_id', '=', tenantId).where('invoice_id', '=', invId!).execute();
  const lines: InvoiceLine[] = input.lines.map((l, i) => ({ ...l, lineNo: i + 1, sku: l.sku ?? null, unit: l.sku ? l.unit ?? null : null, matchSource: l.sku ? l.matchSource === 'none' ? 'manual' : l.matchSource : 'none' }));
  await trx.insertInto('supplier_invoice_lines').values(lines.map((l) => ({
    tenant_id: tenantId, invoice_id: invId!, line_no: l.lineNo, ncc_sku: l.nccSku, ncc_name: l.nccName, ncc_unit: l.nccUnit, qty: l.qty, price: l.price, discount_amount: l.discountAmount,
    amount: l.amount, tax_rate: l.taxRate, tax_amount: l.taxAmount, is_gift: l.isGift, sku: l.sku, unit: l.unit, match_source: l.matchSource, data: '{}',
  }))).execute();
  // Học: dòng người dùng chọn mã (hoặc AI chọn) — lần sau cùng cách ghi tự nhận đúng mã.
  const learned = await learn(trx, tenantId, actor, input.partnerCode, lines.filter((l) => l.matchSource === 'manual'), input.source === 'ai' ? 'ai' : 'manual');
  const label = invoiceLabel(input);
  await logEvents(tenantId, [
    { event: id ? 'invoice_updated' : 'invoice_created', docNo: label, user: actor, data: { partnerCode: input.partnerCode, invoiceId: invId, source: input.source, date: input.date, total: input.total, lines: lines.length, unmatched: lines.filter((l) => !l.sku).length } },
    ...(learned ? [{ event: 'alias_learned', docNo: label, user: actor, data: { partnerCode: input.partnerCode, count: learned, lines: lines.filter((l) => l.matchSource === 'manual').map((l) => ({ nccSku: l.nccSku, nccName: l.nccName, nccUnit: l.nccUnit, sku: l.sku, unit: l.unit })) } }] : []),
  ]);
  return (await loadInvoices(trx, tenantId, { id: invId }))[0]!;
}

/** Nhập nhiều hoá đơn một lần (Excel / AI / API): trùng thì bỏ qua (báo lại), dòng chưa nhận diện vẫn lưu để chọn mã sau. */
export async function importInvoices(trx: Db, tenantId: string, actor: string, list: InvoiceInput[]): Promise<{ saved: { id: string; label: string }[]; skipped: { label: string; reason: string }[] }> {
  const saved: { id: string; label: string }[] = [], skipped: { label: string; reason: string }[] = [];
  for (const x of list) {
    const label = invoiceLabel(x);
    if (await findDuplicate(trx, tenantId, x.partnerCode, x.series, x.no)) { skipped.push({ label, reason: 'đã có hoá đơn này' }); continue; }
    const inv = await saveInvoice(trx, tenantId, actor, x);
    saved.push({ id: inv.id!, label });
  }
  if (list.length) await logEvents(tenantId, [{ event: 'invoice_imported', docNo: '', user: actor, data: { partnerCode: list[0]!.partnerCode, source: list[0]!.source, saved: saved.map((s) => s.label), skipped } }]);
  return { saved, skipped };
}

export async function cancelInvoice(trx: Db, tenantId: string, actor: string, id: string, reason: string) {
  const cur = await trx.selectFrom('supplier_invoices').select(['status', 'invoice_series', 'invoice_no', 'partner_code', 'data']).where('tenant_id', '=', tenantId).where('id', '=', id).executeTakeFirst();
  if (!cur) throw Errors.notFound('hoá đơn NCC');
  if (cur.status === 'cancelled') throw Errors.conflict('Hoá đơn đã huỷ');
  if (invoiceReplaced({ data: json(cur.data ?? {}) })) throw Errors.conflict(invoiceReplacedText(invoiceLabel({ series: cur.invoice_series, no: cur.invoice_no })), { reason: 'INVOICE_REPLACED' });
  await trx.updateTable('supplier_invoices').set({ status: 'cancelled', cancelled_by: actor, cancelled_at: new Date(), cancel_reason: reason, updated_by: actor, updated_at: new Date() }).where('id', '=', id).execute();
  await logEvents(tenantId, [{ event: 'invoice_cancelled', docNo: invoiceLabel({ series: cur.invoice_series, no: cur.invoice_no }), user: actor, data: { partnerCode: cur.partner_code, invoiceId: id, reason } }]);
}

/* ------------------------------------------------------------------ bảng nhận diện */

export async function listAliases(trx: Db, tenantId: string, partnerCode?: string): Promise<(ItemAlias & { productName: string })[]> {
  let q = trx.selectFrom('supplier_item_aliases as a').leftJoin('products as p', (j) => j.onRef('p.tenant_id', '=', 'a.tenant_id').onRef('p.sku', '=', 'a.sku'))
    .select(['a.id', 'a.partner_code', 'a.ncc_sku', 'a.ncc_name', 'a.ncc_unit', 'a.sku', 'a.unit', 'a.hits', 'a.source', 'a.last_seen_at', 'a.created_by', 'a.updated_by', 'a.created_at', 'a.updated_at', 'p.name',
      // [2026-12-23 04:10 PM Nguyễn Văn Thủy] LOI-HDSD-#61 — người dạy hiện tên người dùng thay cho "user:<id>" (như cột Người duyệt của hộp ghép mã) (đóng góp)
      sql<string | null>`(SELECT u.full_name FROM users u WHERE u.tenant_id = a.tenant_id AND 'user:' || u.id = a.created_by)`.as('created_name'),
      sql<string | null>`(SELECT u.full_name FROM users u WHERE u.tenant_id = a.tenant_id AND 'user:' || u.id = a.updated_by)`.as('updated_name')])
    .where('a.tenant_id', '=', tenantId);
  if (partnerCode) q = q.where('a.partner_code', '=', partnerCode);
  const rows = await q.orderBy('a.partner_code').orderBy('a.ncc_name').execute();
  return rows.map((r) => ({ id: String(r.id), partnerCode: r.partner_code, nccSku: r.ncc_sku, nccName: r.ncc_name, nccUnit: r.ncc_unit, sku: r.sku, unit: r.unit, hits: r.hits, source: r.source as ItemAlias['source'],
    lastSeenAt: ts(r.last_seen_at), createdBy: r.created_name || r.created_by, updatedBy: r.updated_name || r.updated_by, createdAt: ts(r.created_at), updatedAt: ts(r.updated_at), productName: r.name ?? '' }));
}

export async function deleteAlias(trx: Db, tenantId: string, actor: string, id: string) {
  const row = await trx.selectFrom('supplier_item_aliases').selectAll().where('tenant_id', '=', tenantId).where('id', '=', id).executeTakeFirst();
  if (!row) throw Errors.notFound('cách ghi đã học');
  await trx.deleteFrom('supplier_item_aliases').where('id', '=', id).execute();
  // Xoá vĩnh viễn: nhật ký ghi đủ nội dung để tra lại.
  await logEvents(tenantId, [{ event: 'alias_deleted', docNo: '', user: actor, data: { partnerCode: row.partner_code, nccSku: row.ncc_sku, nccName: row.ncc_name, nccUnit: row.ncc_unit, sku: row.sku, unit: row.unit, hits: row.hits, source: row.source, createdBy: row.created_by } }]);
}

/* ------------------------------------------------------------------ dùng ở phiếu nhập */

/** Phiếu nhập có số hoá đơn đã lưu ở Hoá đơn NCC → đối soát ngay (cảnh báo, không chặn). */
export async function invoiceCheck(trx: Db, tenantId: string, doc: PDoc, docs: StoredDoc[], policies: Policy[]): Promise<Check[]> {
  if (doc.kind !== 'receipt' || !doc.partnerCode) return [];
  const invs = invoicesOf(doc);
  if (!invs.length) return [];
  const out: Check[] = [];
  // Một hoá đơn: đối soát từng dòng như cũ (SL, giá, thuế, tổng). Nhiều hoá đơn: mỗi hoá đơn chỉ là một phần phiếu → bỏ so từng hoá đơn với cả
  // phiếu (sẽ lệch giả), dùng phép cộng dồn SL bên dưới.
  for (const i of invs) out.push(...(await invoiceCheckOne(trx, tenantId, { ...doc, invoice: { no: i.no, serial: i.serial, date: i.date, total: i.total } }, docs, policies))
    .filter((c) => invs.length === 1 || (c.code !== 'inv_diff' && c.code !== 'inv_match')));
  // [2026-11-21 Nguyễn Văn Thủy] SL thực nhận ↔ SL theo hoá đơn (cộng dồn các hoá đơn của phiếu): lệch thì chặn duyệt, cho Duyệt ngoại lệ (đóng góp)
  const q = await invoiceQtyForReceipt(trx, tenantId, doc, docs);
  if (q.list.length && !q.shared.length) {
    const units = await unitsOf(trx, tenantId, [...doc.lines.map((l) => l.sku), ...q.list.flatMap((x) => x.lines.map((l) => l.sku))].filter(Boolean));
    const by = invoiceQtyBySku(q.list, units);
    const nhan = new Map<string, number>();
    for (const l of doc.lines.filter((x) => x.sku && x.qty > 0)) nhan.set(l.sku, (nhan.get(l.sku) ?? 0) + l.qty * (ratioIn(units, l.sku, l.unit) || 1));
    const lech: string[] = [];
    const fmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString('vi-VN');
    for (const sku of new Set([...nhan.keys(), ...by.keys()])) {
      const a = nhan.get(sku) ?? 0, b = by.get(sku) ?? 0;
      if (Math.abs(a - b) > 1e-6) lech.push(`${sku}: thực nhận ${fmt(a)}, hoá đơn ${fmt(b)}${q.missing.length ? '' : ''}`);
    }
    if (lech.length && !q.missing.length) out.push({ level: 'error', code: 'inv_qty_diff', blocking: true, text: `Lệch SL thực nhận ↔ hoá đơn (${q.list.map((x) => x.key).join(', ')}, theo ĐVT nhỏ nhất): ${lech.slice(0, 6).join('; ')}${lech.length > 6 ? ` … (+${lech.length - 6})` : ''} — sửa SL / thêm hoá đơn, hoặc người có quyền Duyệt ngoại lệ` });
    else if (!lech.length && !q.missing.length) out.push({ level: 'info', code: 'inv_qty_match', text: `SL thực nhận khớp ${q.list.length} hoá đơn (${q.list.map((x) => x.key).join(', ')})` });
  }
  // Nhiều hoá đơn: ghi sổ tách theo từng hoá đơn → mọi hoá đơn phải có ở MH22 và nhận diện đủ mã.
  // [2026-11-25 Nguyễn Văn Thủy] thiếu dòng hàng nhưng đủ tổng tiền từng hoá đơn → không chặn, ghi sổ chia theo giá trị hoá đơn (đóng góp)
  const duTong = invs.length > 1 && invs.every((i) => (q.totals[invoiceKey(i)] ?? 0) > 0);
  if (invs.length > 1 && q.missing.length && duTong) out.push({ level: 'warn', code: 'inv_split_value', text: `Phiếu có ${invs.length} hoá đơn, chưa đủ dòng hàng để tách theo SL (${q.missing.join('; ')}) — ghi sổ sẽ chia dòng theo tỷ lệ tổng tiền từng hoá đơn. Muốn tách đúng theo mã: nhận diện mã hoá đơn ở MH22` });
  if (invs.length > 1 && q.missing.length && !duTong) out.push({ level: 'error', code: 'inv_split_unknown', blocking: true, text: `Phiếu có ${invs.length} hoá đơn — ghi sổ tách theo từng hoá đơn cần dòng hàng của mọi hoá đơn, hoặc ít nhất Tổng tiền HĐ của từng hoá đơn (gõ ở bảng hoá đơn của phiếu): ${q.missing.join('; ')}. Nhập / nhận diện hoá đơn ở MH22` });
  return out;
}

async function invoiceCheckOne(trx: Db, tenantId: string, doc: PDoc, docs: StoredDoc[], policies: Policy[]): Promise<Check[]> {
  if (doc.kind !== 'receipt' || !doc.invoice?.no || !doc.partnerCode) return [];
  // [2026-11-25 Nguyễn Văn Thủy] cùng NCC hoặc cùng MST người bán (bỏ đuôi chi nhánh) — như invoiceQtyForReceipt (đóng góp)
  const ncc = await trx.selectFrom('partners').select('tax_code').where('tenant_id', '=', tenantId).where('code', '=', doc.partnerCode).executeTakeFirst();
  const mst = (ncc?.tax_code ?? '').trim().split('-')[0] ?? '';
  const cands = await trx.selectFrom('supplier_invoices').select(['id', 'invoice_series', 'invoice_no', 'partner_code']).where('tenant_id', '=', tenantId).where('status', '=', 'active')
    .where((eb) => (mst ? eb.or([eb('partner_code', '=', doc.partnerCode), eb(sql<string>`split_part(seller_tax_code, '-', 1)`, '=', mst)]) : eb('partner_code', '=', doc.partnerCode)))
    .where(sql<boolean>`ltrim(invoice_no, '0') = ltrim(${doc.invoice.no}, '0')`).execute();
  const khop = cands.filter((c) => sameInvoice({ no: c.invoice_no, series: c.invoice_series }, { no: doc.invoice!.no, series: doc.invoice!.serial }));
  const hit = khop.find((c) => c.partner_code === doc.partnerCode) ?? khop[0];
  if (!hit) {
    // Chỉ nhắc với NCC đã dùng Hoá đơn NCC (đã có ít nhất một hoá đơn lưu) — NCC chưa dùng thì không làm rối khung kiểm tra.
    const used = await trx.selectFrom('supplier_invoices').select('id').where('tenant_id', '=', tenantId).where('partner_code', '=', doc.partnerCode).limit(1).executeTakeFirst();
    return used ? [{ level: 'info', code: 'inv_not_stored', text: `Hoá đơn ${doc.invoice.no} chưa có ở Hoá đơn NCC (MH22) — nhập Excel / quét hoá đơn để đối soát từng dòng` }] : [];
  }
  const inv = (await loadInvoices(trx, tenantId, { id: String(hit.id) }))[0]!;
  // Các phiếu nhập khác cùng hoá đơn (giao nhiều lần) cộng chung với phiếu đang lập.
  const others = receiptsOfInvoice(inv, docs).filter((d) => d.id !== doc.id);
  const rc = await reconcileWith(trx, tenantId, inv, [...others, doc], policies);
  const label = invoiceLabel(inv);
  if (rc.ok) return [{ level: 'info', code: 'inv_match', text: `Đối soát hoá đơn NCC ${label}: khớp từng dòng (SL, giá chưa thuế, thuế suất, tổng tiền)` }];
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] HD — mục đích không qua kho (chi phí, CCDC, TSCĐ): dòng không quy về mã hàng bên mình → không đối soát từng mã,
  //   bỏ cảnh báo "chưa nhận diện mã" (người dùng chốt 09/12: dịch vụ / chi phí không cần ghép mã) (đóng góp)
  if ((await (await import('./muc-dich-dong.js')).mucDichPhieu(trx, tenantId, doc))?.khongQuaKho) return [];
  return [{ level: 'warn', code: 'inv_diff', text: `Lệch hoá đơn NCC ${label}: ${rc.issues.slice(0, 4).join('; ')}${rc.issues.length > 4 ? ` … (+${rc.issues.length - 4})` : ''}` }];
}

/* đọc hoá đơn bằng AI: ai/hoa-don-ai.ts (dùng chung cấu hình AI HT21) */
