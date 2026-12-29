/**
 * Nghiệp vụ VnUid nội bộ (NT-KHO-019): phạm vi tạo, tạo, in, huỷ, quét theo phiếu (cả thùng hoặc số lượng lẻ), tra cứu, đối chiếu.
 * Không ghi sổ, không đổi tồn: mọi số tồn đọc từ phân hệ kho (TR-06). Sai thì huỷ / đảo có lý do, không xoá (TR-07).
 */
// [2026-12-27 07:58 PM khanhtd] NGHIEM-THU — NT-KHO-019: tạo VnUid, quét, mở, huỷ, tra cứu (đóng góp)
import { randomUUID } from 'node:crypto';
import { Errors, workspaceWhere, type ActionContext } from '@bizcity/module-sdk';
import { fromInt, maxUids, newCodes, normalizeCode, toInt, untagged, validCode } from './domain/uid.js';
import * as db from './store.js';
import type { Doc, Item, Tx, UidRow, Warehouse } from './store.js';

export const P_READ = 'trace3:uid-read', P_CREATE = 'trace3:uid-create', P_SCAN = 'trace3:uid-scan', P_CANCEL = 'trace3:uid-cancel';
export const MAX_PER_BATCH = 1000;
const invalid = (field: string, reason: string, message: string) => Errors.validation(message, { field, reason });
const refuse = (reason: string, message: string) => Errors.conflict(message, { reason });

/** Người không có ghế nào làm được việc này thì dừng (SC-ACT-3); chi nhánh cụ thể do `branchOf` giữ. Cùng khuôn seatReaches của pos. */
export async function hasSeat(ctx: ActionContext, permission: `${string}:${string}`): Promise<void> {
  if ((await workspaceWhere(ctx, permission, { branch: 'branch_id' })).empty) throw Errors.forbidden(`Bạn không có ghế nào làm được việc này (${permission})`);
}
/** Chi nhánh được xem: bộ lọc trên màn ∩ phạm vi của người gọi; null = tất cả. */
export function branchFilter(ctx: ActionContext, asked: string | undefined): readonly string[] | null {
  const want = (asked ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!ctx.branchScope) return want.length ? want : null;
  return want.length ? want.filter((b) => ctx.branchScope!.includes(b)) : ctx.branchScope;
}
/** Mã quét được → mã chuẩn; sai khuôn thì báo ngay, không tra. */
export function readCode(raw: string): string {
  const code = normalizeCode(raw);
  if (!validCode(code)) throw invalid('code', 'UID_MALFORMED', `"${raw.trim().slice(0, 40)}" không phải mã VnUid của phần mềm (sai ký tự hoặc quét thiếu)`);
  return code;
}

/* ── phạm vi tạo VnUid ── */

export interface ScopeLine { itemId: string; sku: string; name: string; baseUnit: string; lotNo: string; expDate: string | null; stock: number; tagged: number; available: number; tracksLot: boolean; units: { unit: string; ratio: number; max: number }[] }
type Lots = Awaited<ReturnType<typeof db.taggedOf>>;
const sumQty = (rows: { qty: number }[]) => fromInt(rows.reduce((s, r) => s + toInt(r.qty), 0));
const sameLot = (a: { lotNo: string; expDate: string | null }, b: { lotNo: string; expDate: string | null }) => a.lotNo === b.lotNo && a.expDate === b.expDate;

async function lineOf(tx: Tx, w: Warehouse, item: Item, lots: db.Lot[], tagged: Lots, lot: { lotNo: string; expDate: string | null } | null, receipt?: { qty: number; tagged: number }): Promise<ScopeLine> {
  const stock = await db.stockOf(tx, w, item.itemId), units = await db.unitsOf(tx, w.branchCode, item);
  const lotRoom = lot?.lotNo ? { stock: lots.find((l) => sameLot(l, lot))?.stock ?? 0, tagged: sumQty(tagged.filter((t) => sameLot(t, lot))) } : undefined;
  const available = untagged({ stock, tagged: sumQty(tagged), ...(lotRoom ? { lot: lotRoom } : {}), ...(receipt ? { receipt } : {}) });
  return { itemId: item.itemId, sku: item.sku, name: item.name, baseUnit: item.baseUnit, lotNo: lot?.lotNo ?? '', expDate: lot?.expDate ?? null,
    stock: lotRoom?.stock ?? stock, tagged: lotRoom?.tagged ?? sumQty(tagged), available, tracksLot: lots.some((l) => l.lotNo !== ''),
    units: units.map((u) => ({ ...u, max: Math.min(MAX_PER_BATCH, maxUids(available, u.ratio)) })) };
}
export interface ScopeInput { scope: 'lot' | 'receipt' | 'item'; branchCode: string; warehouseCode: string; sku?: string | undefined; docKey?: string | undefined }
/** Các dòng tạo được VnUid của một phạm vi: theo lô = mỗi lô còn tồn một dòng; theo mặt hàng = một dòng; theo đợt nhập = các dòng hàng của phiếu ở kho này. */
export async function scopeLines(tx: Tx, i: ScopeInput): Promise<{ receipt: Doc | null; lines: ScopeLine[] }> {
  const w = await db.warehouse(tx, i.branchCode, i.warehouseCode);
  if (i.scope !== 'receipt') {
    const item = await db.itemBySku(tx, i.sku ?? '');
    const lots = await db.lotsOf(tx, w, item.itemId), tagged = await db.taggedOf(tx, w, item.itemId);
    if (i.scope === 'item') return { receipt: null, lines: [await lineOf(tx, w, item, lots, tagged, null)] };
    const lines: ScopeLine[] = [];
    for (const l of lots.filter((x) => x.stock > 0)) lines.push(await lineOf(tx, w, item, lots, tagged, l));
    return { receipt: null, lines };
  }
  const doc = await db.docOf(tx, i.docKey ?? '');
  if (!doc) throw Errors.notFound('phiếu nhập trong sổ kho (chưa ghi sổ hoặc đã huỷ)');
  const lines: ScopeLine[] = [];
  for (const leg of doc.legs.filter((x) => x.qty > 0 && x.branchCode === w.branchCode && x.warehouseCode === w.code)) {
    const item = await db.itemBySku(tx, leg.sku);
    const lots = await db.lotsOf(tx, w, item.itemId), tagged = await db.taggedOf(tx, w, item.itemId), done = await db.taggedOfReceipt(tx, doc.docKey, item.itemId);
    const parts = doc.lots.filter((l) => l.itemId === item.itemId && l.lotNo !== '' && l.qty > 0).map((l) => ({ lotNo: l.lotNo, expDate: l.expDate, qty: l.qty }));
    const rest = fromInt(toInt(leg.qty) - toInt(sumQty(parts)));
    if (rest > 0) parts.push({ lotNo: '', expDate: null, qty: rest });
    for (const p of parts) lines.push(await lineOf(tx, w, item, lots, tagged, p, { qty: Math.min(p.qty, leg.qty), tagged: sumQty(done.filter((d) => sameLot(d, p))) }));
  }
  return { receipt: doc, lines };
}

/* ── tạo, in, huỷ, mở ── */

export interface CreateInput extends ScopeInput { kind: 'internal' | 'vnuid'; sku: string; lotNo: string; expDate?: string | undefined; unit: string; qty: number; requestId: string }
export async function createUids(ctx: ActionContext, tx: Tx, i: CreateInput) {
  if (i.kind === 'vnuid') {
    throw invalid('kind', 'VNUID_NOT_AVAILABLE', 'VnUid theo cổng Trace3 chỉ dành cho hàng có mã GS1 đứng tên doanh nghiệp và chưa mở trong phần mềm. Chọn VnUid nội bộ để dán tem và tra cứu trong phần mềm này.');
  }
  const batch = async (id: string) => (await db.listBatches(tx, { id, branches: null, limit: 1 }))[0]!;
  const w = await db.warehouse(tx, i.branchCode, i.warehouseCode), item = await db.itemBySku(tx, i.sku);
  await db.lockItem(tx, ctx.tenant.id, w, item.itemId);
  const old = await db.batchByRequest(tx, i.requestId);
  if (old) return { batch: await batch(old), repeated: true };
  if (i.scope === 'lot' && !i.lotNo) throw invalid('lotNo', 'LOT_REQUIRED', 'Lô không có số nên không tạo VnUid theo lô được. Tạo theo mặt hàng, hoặc sửa số lô ở phân hệ kho trước.');
  const { receipt, lines } = await scopeLines(tx, i);
  const at = { lotNo: i.scope === 'item' ? '' : i.lotNo, expDate: i.scope === 'item' || !i.lotNo ? null : i.expDate || null };
  const line = lines.find((l) => l.itemId === item.itemId && sameLot(l, at));
  if (!line) throw invalid(i.scope === 'receipt' ? 'docKey' : 'lotNo', 'SCOPE_EMPTY', i.scope === 'receipt' ? `Phiếu ${receipt?.docNo ?? ''} không có ${item.sku}${at.lotNo ? ` lô ${at.lotNo}` : ''} nhập vào kho ${w.code}` : `Lô ${at.lotNo} của ${item.sku} không còn tồn ở kho ${w.code}`);
  const u = line.units.find((x) => x.unit === i.unit);
  if (!u) throw invalid('unit', 'UNIT_NO_RATIO', `${item.sku} chưa khai đơn vị "${i.unit}" kèm tỉ lệ quy đổi. Khai ở danh mục Mặt hàng rồi tạo lại.`);
  if (i.qty > u.max) {
    throw invalid('qty', 'QTY_OVER_STOCK', `Tạo tối đa ${u.max} ${u.unit}: còn ${line.available} ${item.baseUnit} chưa có VnUid${u.ratio === 1 ? '' : `, 1 ${u.unit} = ${u.ratio} ${item.baseUnit}`}${u.max === MAX_PER_BATCH ? ` (mỗi lần tạo tối đa ${MAX_PER_BATCH})` : ''}`);
  }
  const batchId = randomUUID();
  await db.insertBatch(ctx, tx, { batchId, requestId: i.requestId, scope: i.scope, w, item, ...at, receipt, unit: u.unit, ratio: u.ratio, codes: newCodes(i.qty) });
  return { batch: await batch(batchId), repeated: false };
}

const qtyFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });
const show = (n: number) => qtyFormat.format(n);
const minus = (a: number, b: number) => fromInt(toInt(a) - toInt(b));
/** VnUid đang thế nào, để nói lý do từ chối. */
async function stateText(tx: Tx, u: UidRow, held: db.Holding[]): Promise<string> {
  if (u.cancelled) return `VnUid ${u.code} đã huỷ`;
  if (held.length) return `VnUid ${u.code} ${sumQty(held) < Number(u.ratio) ? `còn ${held.map((h) => `${show(h.qty)} ở kho ${h.warehouseCode}`).join(', ')}` : `đang trong kho ${held.map((h) => h.warehouseCode).join(', ')}`}`;
  const last = (await db.eventsOf(tx, u.uid_id)).filter((e) => e.kind === 'out' && !e.removed && !e.gone).at(-1);
  return `VnUid ${u.code} đã xuất hết${last ? ` ở phiếu ${last.doc_no}` : ''}`;
}

/** Ghi một lần in tem cho từng VnUid; mã giữ nguyên. Trả tem để màn in. */
export async function printUids(ctx: ActionContext, tx: Tx, codes: readonly string[]) {
  for (const u of await db.lockUids(tx, codes)) {
    if (u.cancelled) throw refuse('UID_CANCELLED', `VnUid ${u.code} đã huỷ, không in tem`);
    await db.addEvent(ctx, tx, u, { kind: 'print' });
  }
  return { printed: codes.length };
}
export async function cancelUids(ctx: ActionContext, tx: Tx, codes: readonly string[], reason: string) {
  for (const u of await db.lockUids(tx, codes)) {
    const held = await db.holdingsOf(tx, u.uid_id);
    if (u.cancelled || !held.length) throw refuse('UID_NOT_IN_STOCK', `${await stateText(tx, u, held)}, không huỷ được`);
    await db.addEvent(ctx, tx, u, { kind: 'cancel', reason });
  }
  return { cancelled: codes.length };
}

/* ── quét theo phiếu (tuỳ chọn, TR-05) ── */

const abs = Math.abs;
export async function mustDoc(tx: Tx, docKey: string): Promise<Doc> {
  const doc = await db.docOf(tx, docKey);
  if (!doc) throw Errors.notFound('phiếu trong sổ kho (chưa ghi sổ hoặc đã huỷ)');
  return doc;
}
/** Lô của một mặt hàng trên phiếu. Phiếu chuyển kho hai đầu: xuất và nhận triệt tiêu nhau nên chỉ biết số lô, không biết số lượng. */
function lotLimit(doc: Doc, itemId: string, lot: { lotNo: string; expDate: string | null }): { known: boolean; found: boolean; qty: number | null } {
  const lots = doc.lots.filter((l) => l.itemId === itemId && l.lotNo !== '');
  const hit = lots.find((l) => sameLot(l, lot));
  return { known: lots.length > 0, found: !!hit, qty: hit && hit.qty !== 0 ? abs(hit.qty) : null };
}

const samePlace = (a: { branchCode: string; warehouseCode: string }, b: { branchCode: string; warehouseCode: string }) => a.branchCode === b.branchCode && a.warehouseCode === b.warehouseCode;
/**
 * Quét một VnUid vào phiếu. Không có `asked` = cả phần còn lại; có `asked` = số lượng lẻ theo đơn vị gốc: hàng lẻ dùng VnUid của thùng,
 * phần chưa xuất vẫn mang VnUid đó và quét tiếp được ở phiếu khác.
 */
export async function scanUid(ctx: ActionContext, tx: Tx, docKey: string, code: string, asked?: number) {
  await db.lockDoc(tx, ctx.tenant.id, docKey);
  const doc = await mustDoc(tx, docKey);
  const u = (await db.lockUids(tx, [code]))[0]!, held = await db.holdingsOf(tx, u.uid_id), left = sumQty(held);
  if (u.cancelled) throw refuse('UID_ENDED', `${await stateText(tx, u, held)}, không quét được`);
  if (await db.scanAt(tx, u.uid_id, docKey)) throw refuse('UID_SCANNED', `VnUid ${code} đã quét ở chính phiếu này. Muốn đổi số lượng thì bỏ quét rồi quét lại.`);
  const legs = doc.legs.filter((l) => l.itemId === u.item_id);
  if (!legs.length) throw refuse('ITEM_NOT_IN_DOC', `Mặt hàng của VnUid ${code} không có trong phiếu ${doc.docNo}`);
  const from = legs.find((l) => l.qty < 0 && held.some((h) => samePlace(h, l))), anyOut = legs.find((l) => l.qty < 0);
  let kind: 'out' | 'in' | 'move', leg: db.DocLeg, to: db.DocLeg | undefined, max: number;
  if (anyOut) {
    if (!from) throw left ? refuse('OTHER_WAREHOUSE', `${await stateText(tx, u, held)}; phiếu ${doc.docNo} xuất từ kho ${anyOut.warehouseCode}`) : refuse('UID_ALREADY_OUT', await stateText(tx, u, held));
    to = legs.find((l) => l.qty > 0 && !samePlace(l, from));
    kind = to ? 'move' : 'out'; leg = from; max = held.find((h) => samePlace(h, from))!.qty;
  } else {
    max = minus(Number(u.ratio), left);
    if (max <= 0) throw refuse('UID_IN_STOCK', `${await stateText(tx, u, held)}; phiếu ${doc.docNo} là phiếu nhận hàng vào`);
    if (doc.docType === 'purchase') throw refuse('UID_ALREADY_OUT', await stateText(tx, u, held));
    kind = 'in'; leg = to = legs[0]!;
  }
  const lot = { lotNo: u.lot_no, expDate: u.exp }, limit = lotLimit(doc, u.item_id, lot);
  if (u.lot_no && limit.known && !limit.found) throw refuse('LOT_NOT_IN_DOC', `VnUid ${code} thuộc lô ${u.lot_no}, phiếu ${doc.docNo} không có lô này`);
  const qty = asked ?? max;
  if (qty > max) throw refuse('QTY_OVER_UID', kind === 'in' ? `VnUid ${code} chỉ có ${show(max)} ${leg.unit} đã xuất, không nhận lại ${show(qty)} được` : `VnUid ${code} chỉ còn ${show(max)} ${leg.unit} ở kho ${leg.warehouseCode}, không xuất ${show(qty)} được`);
  const scanned = (await db.scannedOf(tx, docKey)).filter((s) => s.itemId === u.item_id);
  const rooms = [minus(abs(leg.qty), sumQty(scanned))];
  if (u.lot_no && limit.qty !== null) rooms.push(minus(limit.qty, sumQty(scanned.filter((s) => sameLot(s, lot)))));
  const room = Math.max(0, Math.min(...rooms));
  if (qty > room) {
    throw refuse('OVER_DOC_QTY', `Phiếu ${doc.docNo} chỉ còn ${show(room)} ${leg.unit} ${leg.sku}${u.lot_no ? ` lô ${u.lot_no}` : ''} chưa quét, VnUid ${code} đang quét ${show(qty)}.${room > 0 ? ' Lấy một phần thùng thì quét theo số lượng lẻ.' : ''}`);
  }
  await db.addEvent(ctx, tx, u, { kind, doc, qty, ...(from ? { from } : {}), ...(to ? { to } : {}) });
  return { code, kind, qty, unit: leg.unit, remaining: sumQty(await db.holdingsOf(tx, u.uid_id)), doc: await docView(tx, doc) };
}
/** Quét nhầm: bỏ lần quét của phiếu này, có lý do. */
export async function unscanUid(ctx: ActionContext, tx: Tx, docKey: string, code: string, reason: string) {
  await db.lockDoc(tx, ctx.tenant.id, docKey);
  const u = (await db.lockUids(tx, [code]))[0]!, e = await db.scanAt(tx, u.uid_id, docKey);
  if (!e) throw refuse('NOT_SCANNED', `VnUid ${code} không có lần quét nào còn hiệu lực ở phiếu này`);
  if (u.cancelled) throw refuse('UID_ENDED', `VnUid ${code} đã huỷ, không bỏ quét được`);
  const ok = await db.balanced(tx, u.uid_id);
  await db.addEvent(ctx, tx, u, { kind: 'reverse', reversed: e.event_id, reason, doc: { docKey, docNo: e.doc_no ?? '', docDate: e.doc_date!, partnerName: e.partner_name } });
  if (ok && !(await db.balanced(tx, u.uid_id))) throw refuse('LATER_SCAN', `VnUid ${code} đã quét tiếp ở phiếu sau. Bỏ quét ở phiếu sau trước.`);
  return { code, doc: await docView(tx, await mustDoc(tx, docKey)) };
}
/** Phiếu kèm số đã quét: mỗi mặt hàng × kho một dòng, theo đơn vị gốc. */
export async function docView(tx: Tx, doc: Doc) {
  const scanned = await db.scannedOf(tx, doc.docKey);
  const of = (itemId: string) => scanned.filter((s) => s.itemId === itemId);
  return { docKey: doc.docKey, docNo: doc.docNo, docDate: doc.docDate, docType: doc.docType, partnerName: doc.partnerName,
    lines: doc.legs.map((l) => ({ ...l, qty: abs(l.qty), direction: l.qty < 0 ? 'out' as const : 'in' as const, lots: doc.lots.filter((x) => x.itemId === l.itemId && x.lotNo !== '').map((x) => ({ lotNo: x.lotNo, expDate: x.expDate, qty: abs(x.qty) })),
      scannedQty: sumQty(of(l.itemId)), scannedUids: of(l.itemId).reduce((n, s) => n + s.count, 0) })) };
}

/* ── tra cứu ── */

export async function uidDetail(tx: Tx, code: string) {
  const uid = (await db.listUids(tx, { code, branches: null, limit: 1 })).items[0];
  if (!uid) throw Errors.notFound(`VnUid ${code}`);
  const history = (await db.eventsOf(tx, uid.uidId)).map((e) => ({ kind: e.kind, at: new Date(e.at).toISOString(), qty: e.qty === null ? null : Number(e.qty), docKey: e.doc_key, docNo: e.doc_no, partnerName: e.partner_name, reason: e.reason,
    fromWarehouse: e.from_warehouse, toWarehouse: e.to_warehouse, voided: e.kind === 'reverse' ? null : e.removed ? 'removed' as const : e.gone ? 'doc_gone' as const : null, actorName: e.actor_name }));
  return { ...uid, holdings: await db.holdingsOf(tx, uid.uidId), history };
}
export async function lotTrace(tx: Tx, sku: string, lotNo: string, branches: readonly string[] | null) {
  const item = await db.itemBySku(tx, sku);
  const uids = await db.listUids(tx, { itemId: item.itemId, lotNo, branches, limit: 1 });
  return { sku: item.sku, itemName: item.name, baseUnit: item.baseUnit, lotNo, uids: uids.total, docs: await db.lotDocs(tx, item.itemId, lotNo, branches) };
}
