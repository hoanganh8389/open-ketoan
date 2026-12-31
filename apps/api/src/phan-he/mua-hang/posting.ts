// @bizcity-layer D modules/mua-hang
// [2026-12-20 08:44 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-8: sự việc mang sourceRef.version = số bản của phiếu nguồn
/**
 * DUYỆT chứng từ mua hàng = GHI SỔ THẬT qua lõi có sẵn (không có sổ riêng):
 *   nhập mua, chi phí mua hàng    → chứng từ "purchase" qua cổng chứng từ (bút toán, sổ hoá đơn mua vào, công nợ, kho, lô)
 *   trả hàng, thưởng cuối kỳ      → chứng từ "purchase_return" (thưởng: dòng SL 0, chỉ giảm giá trị → giá vốn bình quân tự chia)
 *   đổi hàng                      → một "purchase_return" (dòng trả đi) + một "purchase" (dòng nhận về) + đối trừ / trả chênh lệch
 *   nhận quà / xuất quà           → "stock_adjustment" tăng / giảm, mục đích xuất NQUA (Có 711…) / XQUA (Nợ 641…)
 *   ứng trước, trả tiền, CKTT     → phiếu chi / báo nợ / phiếu kế toán, trừ thẳng vào khoản công nợ (debt_items)
 *   đơn đặt hàng                  → không ghi sổ (chỉ giữ hạn mức)
 * Mỗi chứng từ kế toán sinh ra lưu ở links; bỏ duyệt = huỷ đúng các chứng từ đó (đảo bút toán bằng số âm, không xoá).
 */
import { sql } from 'kysely';
import { REBATE_AS_TEXT, TAX_RATE, khongGanHang, ktOf, lyDoKhongLapPhieu, type Policy } from '@bizcity/mua-hang-domain';
import { allocate as allocateParts, amountTax, coDongDichVu, baseUnitOf, computeDoc, giftLineValue, invoiceKey, invoicesOf, moneyAccountOf, ratioOf, splitLinesByInvoice, type DocCalc, type PDoc, type ProductUnit } from '@bizcity/mua-hang-domain';
import { invoiceQtyForReceipt } from './hoa-don.js';
import { unitsOf } from './gia-mua.js';
import { ingestDocumentSchema, voucherInputSchema, type IngestDocument } from '@ketoan/contracts';
import { toNumber, type Db } from '../../db/client.js';
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { zodIssueTexts } from '@bizcity/platform/core/http';
import { postDocumentIn, voucherService, allocateDebt, ensurePostingReason, ensureStockPurpose } from '../../kernel/public.js';
import type { Accounts } from '@bizcity/mua-hang-domain';
import type { StoredDoc } from './store.js';
import { NHAP_CHO_MUA, giaThucPhieuNhap } from './nhap-truoc.js';

export interface Link { docKey: string; docNo: string; eventId: string; role: string }

async function partnerInfo(trx: Db, tenantId: string, code: string) {
  const p = await trx.selectFrom('partners').select(['code', 'name', 'tax_code', 'address']).where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  return { code, name: p?.name ?? code, taxCode: p?.tax_code ?? undefined, address: p?.address ?? undefined };
}

async function eventOf(trx: Db, tenantId: string, docKey: string): Promise<{ id: string; doc_no: string }> {
  const e = await trx.selectFrom('accounting_events').select(['id', 'doc_no', 'status', 'error_message']).where('tenant_id', '=', tenantId).where('doc_key', '=', docKey).executeTakeFirst();
  if (!e) throw Errors.posting(`Không tạo được chứng từ kế toán ${docKey}`);
  if (e.status === 'error') throw Errors.posting(`Không ghi sổ được: ${e.error_message ?? ''}`);
  return { id: String(e.id), doc_no: e.doc_no };
}

/** Lý do kho của phân hệ (nhận quà / xuất quà) — chưa có thì tự thêm vào Cấu hình hạch toán. */
// [2026-11-03 12:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W5 (SC-MOD-2): thêm lý do qua Kernel (ensurePostingReason) — không ghi thẳng posting_reasons
async function ensureReason(trx: Db, tenantId: string, code: string, name: string, kind: 'in' | 'out', counter: string) {
  await ensurePostingReason(trx, tenantId, 'mua-hang', 'module:mua-hang', { code, name, kind, counterAccount: counter });
}

// [2026-11-15 Nguyễn Văn Thủy] nhận / xuất quà là phiếu điều chỉnh kho có MỤC ĐÍCH XUẤT (Quy tắc hạch toán) — tài khoản theo cài đặt Mua hàng (đóng góp)
/** Mục đích "Nhận quà NCC" (tăng kho, Có thu nhập quà) / "Xuất quà tặng khách" (giảm kho, Nợ chi phí quà): đổi cài đặt thì mục đích đổi theo. */
// [2026-11-15 Nguyễn Văn Thủy] mục đích NQUA / XQUA chỉ tạo lần đầu; đã có thì giữ tài khoản kế toán khai ở Quy tắc hạch toán (đóng góp)
async function ensureGiftPurpose(trx: Db, tenantId: string, code: string, name: string, isIn: boolean, account: string) {
  const had = await trx.selectFrom('stock_purposes').select(['name', 'account_code', 'is_active']).where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  if (had?.is_active) return;
  if (had) { name = had.name; account = had.account_code ?? account; }
  await ensureStockPurpose(trx, tenantId, 'mua-hang', 'module:mua-hang', { code, name, direction: isIn ? 'increase' : 'decrease', accountCode: account });
}

/**
 * Lý do GGHM "Giảm giá hàng mua" cho phiếu thưởng / CK sau mua (ghi như trả hàng NCC, số lượng 0): chép tài khoản của lý do trả
 * hàng mặc định (bút toán như cũ) nhưng KHÔNG mang cờ returnAtOpeningCost — giá vốn tháng lấy đúng số tiền giảm, thay vì định
 * giá theo tồn đầu × số lượng trả (= 0, khoản thưởng bị bỏ qua).
 */
export const REBATE_REASON = 'GGHM';
async function ensureRebateReason(trx: Db, tenantId: string): Promise<string> {
  const rows = await trx.selectFrom('posting_reasons').selectAll().where('tenant_id', '=', tenantId).execute();
  if (rows.some((r) => r.code === REBATE_REASON)) return REBATE_REASON;
  const def = rows.find((r) => (r.flags as Record<string, unknown> | null)?.default === 'purchase_return');
  const { returnAtOpeningCost: _o, default: _d, ...flags } = (def?.flags ?? { postToLedger: true }) as Record<string, unknown>;
  await ensurePostingReason(trx, tenantId, 'mua-hang', 'module:mua-hang', {
    code: REBATE_REASON, name: 'Giảm giá hàng mua (thưởng / chiết khấu sau mua)', kind: 'out',
    counterAccount: def?.counter_account ?? null, revenueAccount: def?.revenue_account ?? null, expenseAccount: def?.expense_account ?? null, flags,
  });
  return REBATE_REASON;
}

type Units = Record<string, ProductUnit[]>;
/** Quy một dòng về ĐVT nhỏ nhất của mặt hàng: nhập 2 Thùng (tỉ lệ 48) → kho ghi 96 Hộp. */
function toBase(units: Units, sku: string, unit: string, qty: number) {
  const us = units[sku] ?? [];
  const r = ratioOf(us, unit) || 1;
  const base = us.length ? baseUnitOf(us) : unit;
  return { unit: base || unit, qty: Math.round(qty * r * 10000) / 10000, ratio: r, note: r !== 1 ? `${qty.toLocaleString('vi-VN')} ${unit} × ${r} = ${(qty * r).toLocaleString('vi-VN')} ${base}` : undefined };
}

/** Dòng chứng từ kế toán từ dòng phiếu đã tính (bỏ dòng SL 0 không tiền); số lượng ghi kho theo ĐVT nhỏ nhất. */
function ingestLines(calc: DocCalc, units: Units, filter: (l: DocCalc['lines'][number]) => boolean = () => true) {
  // [2026-11-10 03:30 PM Nguyễn Văn Thủy] PHASE-026 — dòng mang chương trình (policyRef) để quy tắc định khoản theo loại chương trình (đóng góp)
  const refs = new Map(policyRefsOf(calc).map((r) => [r.key, r]));
  return calc.lines.filter((l) => filter(l) && (l.qty > 0 || l.beforeTax)).map((l) => { const b = toBase(units, l.sku, l.unit, l.qty); const ref = l.program ? refs.get(l.program) : undefined; return ({
    ...(ref ? { policyRef: { key: ref.key, version: ref.version } } : {}),
    lineKey: l.lineKey, sku: l.sku, name: l.name, unit: b.unit, qty: b.qty,
    unitPrice: b.qty ? Math.round((l.beforeTax / b.qty) * 100) / 100 : 0, amountBeforeTax: l.beforeTax,
    discount: l.lineDiscount + l.orderDiscount, taxCode: l.taxCode, taxAmount: l.tax, isGift: l.lineType !== 'buy', excludeFromCost: l.lineType === 'gift_consumer' || undefined,
    lotNo: l.lotNo, expDate: l.expDate, ...(l.warehouseCode ? { warehouseCode: l.warehouseCode } : {}), note: [b.note, l.lineType === 'gift_seller' ? 'KM người bán (chia vào giá)' : l.lineType === 'gift_consumer' ? 'KM người tiêu dùng / quà' : undefined].filter(Boolean).join(' · ') || undefined,
  }); });
}

// [2026-11-08 12:25 AM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W2a (S031-9): tham chiếu chính sách đi kèm sự việc (bizcity_ledger_intake@1 §3.1)
/**
 * Mỗi chính sách ĐÃ CÓ BẢN trong vết tính của phiếu (policyTrace.version + hash, từ W1) thành một mục policyRefs. Vết không có bản
 * (phiếu duyệt trước W1) hoặc dòng thủ công ("Trên phiếu") thì bỏ qua — không đoán. Không gửi policyId: Kernel tra theo mã ở sổ đăng ký
 * (mã chính sách mua hàng duy nhất trong đơn vị — UNIQUE (tenant_id, code)).
 */
export function policyRefsOf(calc: DocCalc): { key: string; version: number; hash: string }[] {
  const seen = new Set<string>();
  const out: { key: string; version: number; hash: string }[] = [];
  for (const t of calc.trace) {
    if (!t.version || !t.hash || seen.has(t.policy)) continue;
    seen.add(t.policy);
    out.push({ key: t.policy, version: t.version, hash: t.hash });
  }
  return out;
}

async function ingest(trx: Db, auth: AuthContext, raw: Record<string, unknown>, role: string, warehouseCode?: string, policyRefs: ReturnType<typeof policyRefsOf> = []): Promise<Link> {
  if (policyRefs.length) raw = { ...raw, policyRefs };
  // Phân kho của phiếu mua → từng dòng hàng (dòng chưa ghi kho riêng).
  if (warehouseCode && Array.isArray(raw.lines)) raw = { ...raw, lines: (raw.lines as Record<string, unknown>[]).map((l) => (l.warehouseCode ? l : { ...l, warehouseCode })) };
  // Số bản của phiếu mua tại lúc dựng sự việc (PHASE-048 S048-8, D048-10): bản nháp đang được duyệt là nội dung sinh ra bút toán.
  const src = raw.sourceRef as { type?: string; id?: string } | undefined;
  if (src?.type === 'purchase_document') {
    const b = (await sql<{ version: number }>`SELECT version FROM business_documents WHERE tenant_id = ${auth.tenantId} AND doc_ref = ${`mua-hang.document:${src.id}`}`.execute(trx)).rows[0];
    if (b) raw = { ...raw, sourceRef: { ...src, version: Number(b.version) } };
  }
  const parsed = ingestDocumentSchema.safeParse(raw);
  if (!parsed.success) throw Errors.validation('Chứng từ kế toán dựng từ phiếu mua không đúng khuôn', zodIssueTexts(parsed.error));
  const doc = parsed.data as IngestDocument;
  await postDocumentIn(trx, auth, doc, { post: true, force: true });
  const e = await eventOf(trx, auth.tenantId, doc.docKey);
  return { docKey: doc.docKey, docNo: e.doc_no, eventId: e.id, role };
}

async function voucher(trx: Db, auth: AuthContext, input: Record<string, unknown>, role: string, contract?: string): Promise<Link> {
  // Phiếu thuộc hợp đồng: mọi dòng phiếu chi / phiếu kế toán mang mã hợp đồng (công nợ theo hợp đồng).
  if (contract && Array.isArray(input.lines)) input = { ...input, lines: (input.lines as Record<string, unknown>[]).map((l) => (l.contract ? l : { ...l, contract })) };
  // [2026-12-16 Nguyễn Văn Thủy] PDCKT — bút toán của chứng từ mua mang chính số chứng từ mua (NM…, TT…), không cấp số phiếu kế toán PK riêng;
  //   gắn chứng từ gốc để sổ / báo cáo mở thẳng phiếu mua và không lẫn vào Phiếu điều chỉnh kế toán. Ghi lại sau bỏ ghi sổ → thêm đuôi -2, -3… (đóng góp)
  const goc = typeof input.reference === 'string' ? input.reference.trim() : '';
  if (goc && !input.docNo && input.docType === 'manual') {
    let no = goc;
    for (let i = 2; await trx.selectFrom('accounting_events').select('id').where('tenant_id', '=', auth.tenantId).where('doc_key', '=', `manual:manual:${no}`).executeTakeFirst(); i++) no = `${goc}-${i}`;
    input = { ...input, docNo: no, sourceRef: { type: 'mua-hang.document', label: `Chứng từ mua ${goc}`, url: `/mua-hang/tong-hop?mo=${encodeURIComponent(goc)}` } };
  }
  const created = await voucherService.createIn(trx, auth, voucherInputSchema.parse(await withDepartment(trx, auth.tenantId, input)));
  return { docKey: created.docKey, docNo: created.docNo, eventId: String(created.id), role };
}

/**
 * Tài khoản bắt buộc bộ phận (vd 5152 thu nhập tài chính): dòng chưa có bộ phận thì lấy bộ phận gắn với chi nhánh của phiếu
 * — người lập phiếu mua hàng không chọn bộ phận, để trống thì chứng từ không duyệt được.
 */
async function withDepartment(trx: Db, tenantId: string, input: Record<string, unknown>): Promise<Record<string, unknown>> {
  const lines = (input.lines ?? []) as { debitAccount: string; creditAccount: string; department?: string }[];
  const accs = [...new Set(lines.flatMap((l) => [l.debitAccount, l.creditAccount]))];
  if (!accs.length || !input.branchCode) return input;
  const need = new Set((await trx.selectFrom('accounts').select('code').where('tenant_id', '=', tenantId).where('code', 'in', accs).where('track_department', '=', true).execute()).map((r) => r.code));
  if (!need.size) return input;
  const dep = (await trx.selectFrom('branches').select('department_code').where('tenant_id', '=', tenantId).where('code', '=', String(input.branchCode)).executeTakeFirst())?.department_code;
  if (!dep) return input;
  return { ...input, lines: lines.map((l) => (l.department || !(need.has(l.debitAccount) || need.has(l.creditAccount)) ? l : { ...l, department: dep })) };
}

/**
 * Hạn ghi vào sổ công nợ của phiếu nhập: trả nhiều đợt → hạn đợt đầu (đợt sớm nhất phải trả); không thì hạn theo điều khoản.
 * (Trạng thái từng đợt xem ở MH05 — sổ công nợ chỉ có một hạn cho mỗi khoản.)
 */
function receiptDue(d: PDoc, termDue?: string): string | undefined {
  const first = [...(d.schedule ?? [])].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  return first?.dueDate ?? termDue;
}

/** Khoản công nợ (ghi Có / Nợ) của một chứng từ kế toán trên 331*. */
async function itemsOf(trx: Db, tenantId: string, eventIds: string[], side: 'credit' | 'debit') {
  if (!eventIds.length) return [];
  return trx.selectFrom('debt_items').select(['id', 'account_code', 'amount', 'settled_amount', 'due_date']).where('tenant_id', '=', tenantId)
    .where('event_id', 'in', eventIds).where('side', '=', side).where('account_code', 'like', '331%').execute();
}
const left = (i: { amount: string; settled_amount: string }) => toNumber(i.amount) - toNumber(i.settled_amount);
/** [2026-12-07 Nguyễn Văn Thủy] VD bước 8 — số còn nợ NCC (331, bên Có) của các sự việc kế toán của một phiếu (đóng góp) */
export async function payableLeft(trx: Db, tenantId: string, eventIds: string[]): Promise<number> {
  return Math.round((await itemsOf(trx, tenantId, eventIds, 'credit')).reduce((s, i) => s + left(i), 0) * 100) / 100;
}

/** Phiếu chi / báo nợ trả NCC: trừ vào các khoản đang mở (ưu tiên phiếu được chọn, rồi hạn sớm trước); phần dư thành tiền trả trước. */
async function payVoucher(trx: Db, auth: AuthContext, d: PDoc, A: Accounts, amount: number, preferEvents: string[], role: string, deposit = false, paidEvents?: Set<string>): Promise<Link> {
  const money = moneyAccountOf(d, A);
  const settle: { debtItemId: string; amount: number; account: string }[] = [];
  if (!deposit) {
    const open = await trx.selectFrom('debt_items as i').innerJoin('partners as p', 'p.id', 'i.partner_id')
      .select(['i.id', 'i.account_code', 'i.amount', 'i.settled_amount', 'i.due_date', 'i.event_id'])
      .where('i.tenant_id', '=', auth.tenantId).where('p.code', '=', d.partnerCode).where('i.side', '=', 'credit').where('i.account_code', 'like', '331%')
      .where(sql<boolean>`i.amount > i.settled_amount`).orderBy('i.due_date').orderBy('i.id').execute();
    const ordered = [...open.filter((i) => preferEvents.includes(String(i.event_id))), ...open.filter((i) => !preferEvents.includes(String(i.event_id)))];
    let rest = amount;
    for (const i of ordered) {
      if (rest <= 0) break;
      const take = Math.min(rest, left(i));
      if (take > 0) { settle.push({ debtItemId: String(i.id), amount: take, account: i.account_code }); rest -= take; paidEvents?.add(String(i.event_id)); }
    }
  }
  const byAccount = new Map<string, number>();
  for (const s of settle) byAccount.set(s.account, (byAccount.get(s.account) ?? 0) + s.amount);
  const rest = amount - settle.reduce((s, x) => s + x.amount, 0);
  if (rest > 0.5) byAccount.set(A.payable, (byAccount.get(A.payable) ?? 0) + rest);
  return voucher(trx, auth, {
    docType: money.startsWith('112') ? 'bank_payment' : 'payment', branchCode: d.branchCode, docDate: d.docDate, docNo: undefined,
    description: d.note || (deposit ? `Ứng trước nhà cung cấp ${d.docNo}` : `Trả tiền nhà cung cấp ${d.docNo}`), partnerCode: d.partnerCode, reference: d.docNo, ...(d.receiver ? { counterparty: d.receiver } : {}),
    purpose: deposit || (rest > 0.5 && !settle.length) ? 'deposit_paid' : undefined,
    lines: [...byAccount].map(([debitAccount, amt]) => ({ debitAccount, creditAccount: money, amount: Math.round(amt), description: deposit ? 'Ứng trước nhà cung cấp' : 'Trả tiền nhà cung cấp' })),
    settle: settle.length ? settle.map(({ debtItemId, amount: a }) => ({ debtItemId, amount: Math.round(a) })) : undefined,
  }, role, d.contractCode);
}

/** Đối trừ hai nhóm khoản công nợ (ứng trước ↔ hoá đơn, hàng trả ↔ hàng nhận). */
async function offset(trx: Db, auth: AuthContext, debitEvents: string[], creditEvents: string[], date: string, note: string) {
  const debits = (await itemsOf(trx, auth.tenantId, debitEvents, 'debit')).filter((i) => left(i) > 0);
  const credits = (await itemsOf(trx, auth.tenantId, creditEvents, 'credit')).filter((i) => left(i) > 0);
  const pairs: { debitItemId: string; creditItemId: string; amount: number }[] = [];
  for (const c of credits) {
    let need = left(c);
    for (const d of debits) {
      if (need <= 0) break;
      if (d.account_code !== c.account_code) continue;
      const avail = left(d) - pairs.filter((p) => p.debitItemId === String(d.id)).reduce((s, p) => s + p.amount, 0);
      const take = Math.min(need, avail);
      if (take > 0) { pairs.push({ debitItemId: String(d.id), creditItemId: String(c.id), amount: take }); need -= take; }
    }
  }
  if (pairs.length) await allocateDebt(trx, auth.tenantId, pairs, { actor: auth.actor, date, note });
}

/** Phân bổ một khoản (chi phí, chiết khấu bổ sung) vào các mã của một hay nhiều phiếu nhập theo giá trị / số lượng.
 *  Trả về theo mã (gộp các phiếu) và theo từng (phiếu, mã) — tổng khớp tới đồng. */
export function spreadOverMany(receipts: PDoc[], amount: number, basis: 'value' | 'qty' = 'value') {
  const parts: { receiptId: string; sku: string; name: string; unit: string; taxCode: string; value: number; qty: number; amount: number }[] = [];
  for (const r of receipts) {
    for (const l of computeDoc(r, []).lines.filter((x) => x.lineType !== 'gift_consumer' && x.sku)) {
      const x = parts.find((p) => p.receiptId === r.id && p.sku === l.sku) ?? parts[parts.push({ receiptId: r.id, sku: l.sku, name: l.name, unit: l.unit, taxCode: l.taxCode, value: 0, qty: 0, amount: 0 }) - 1]!;
      x.value += l.beforeTax; x.qty += l.qty;
    }
  }
  const alloc = allocateParts(Math.round(amount), parts.map((p) => (basis === 'qty' ? p.qty : p.value)));
  parts.forEach((p, i) => { p.amount = alloc[i]!; });
  const bySku = new Map<string, { sku: string; name: string; unit: string; taxCode: string; value: number; qty: number; amount: number }>();
  for (const p of parts) {
    const x = bySku.get(p.sku) ?? { sku: p.sku, name: p.name, unit: p.unit, taxCode: p.taxCode, value: 0, qty: 0, amount: 0 };
    x.value += p.value; x.qty += p.qty; x.amount += p.amount; bySku.set(p.sku, x);
  }
  return { rows: [...bySku.values()], parts };
}
export const spreadOver = (receipt: PDoc, amount: number, basis: 'value' | 'qty' = 'value') => spreadOverMany([receipt], amount, basis).rows;
/** Phiếu nhập đã duyệt được phiếu chi phí / chiết khấu bổ sung tham chiếu. */
export const refReceipts = (d: PDoc, docs: PDoc[]) => docs.filter((x) => x.kind === 'receipt' && x.status === 'approved' && (d.refIds ?? []).includes(x.id));

const base = (d: PDoc, partner: Awaited<ReturnType<typeof partnerInfo>>, key: string, version: number) => ({
  docKey: key, version, branchCode: d.branchCode, docNo: d.docNo, docDate: d.docDate, description: d.note || d.reason || '', partner,
  sourceSystem: 'erp', sourceRef: { type: 'purchase_document', id: d.id, label: d.docNo },
  ...(d.contractCode ? { contract: d.contractCode } : {}),
});

// [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — TK kế toán chọn trên lưới chứng từ mua (TK kho, TK công nợ, TK thuế GTGT) → extra.lineAccounts của chứng từ nạp;
//   luật định khoản mua của lõi lấy TK đã chọn thay TK gợi ý (đóng góp)
function tkChonDong(d: PDoc, laKho: (l: PDoc['lines'][number]) => boolean): { extra?: { lineAccounts: Record<string, { debit?: string; credit?: string; tax?: string }> } } {
  const m: Record<string, { debit?: string; credit?: string; tax?: string }> = {};
  for (const l of d.lines) {
    if (!laKho(l)) continue;
    const debit = l.account, credit = l.accounts?.payable, tax = l.accounts?.tax;
    if (debit || credit || tax) m[l.lineKey] = { ...(debit ? { debit } : {}), ...(credit ? { credit } : {}), ...(tax ? { tax } : {}) };
  }
  return Object.keys(m).length ? { extra: { lineAccounts: m } } : {};
}

/** Hoá đơn của dòng dịch vụ đầu tiên có số (chi phí mua hàng phân bổ: một chứng từ kế toán mang một hoá đơn). */
const hdDongDau = (d: PDoc) => { const l = d.lines.find((x) => x.invoice?.no); return l?.invoice ? { no: l.invoice.no, serial: l.invoice.serial ?? '', date: l.invoice.date ?? d.docDate } : undefined; };

/** Nhập trước, mua sau: phiếu công nợ (Nợ TK của mục đích NHAP-CHO-MUA / Có phải trả, thuế + hoá đơn từng dòng) + ghi lại phiếu nhập theo giá thực. */
async function postNhapTruoc(trx: Db, auth: AuthContext, d: StoredDoc, calc: DocCalc, A: Accounts, partner: Awaited<ReturnType<typeof partnerInfo>>, units: Units): Promise<Link[]> {
  const invs = invoicesOf(d);
  if (invs.length > 1) throw Errors.validation('Chứng từ mua hoàn thiện phiếu nhập kho có sẵn chỉ một hoá đơn — nhiều hoá đơn thì nhập kho thành nhiều phiếu');
  const tk = (await sql<{ account_code: string | null }>`SELECT account_code FROM stock_purposes WHERE tenant_id = ${auth.tenantId} AND code = ${NHAP_CHO_MUA}`.execute(trx)).rows[0]?.account_code;
  if (!tk) throw Errors.validation('Chưa khai TK của mục đích "Nhập mua chưa có chứng từ" (NHAP-CHO-MUA) ở danh mục Mục đích nhập xuất');
  const ls = ingestLines(calc, units);
  const nk = await giaThucPhieuNhap(trx, auth, d.stockReceiptKey!, ls.map((l) => ({ sku: l.sku, qty: l.qty, amount: Math.round(l.amountBeforeTax) })), { id: d.id, docNo: d.docNo });
  const hd = invs[0] ?? (d.invoice ? { no: d.invoice.no, serial: d.invoice.serial ?? '', date: d.invoice.date } : undefined);
  const lines = ls.filter((l) => Math.round(l.amountBeforeTax) > 0).map((l) => ({
    debitAccount: tk, creditAccount: A.payable, amount: Math.round(l.amountBeforeTax),
    description: `${l.sku} ${l.name ?? ''} — theo phiếu nhập kho ${nk.docNo}`.slice(0, 500),
    taxCode: l.taxCode, taxAmount: Math.round(l.taxAmount ?? 0),
    ...(hd?.no ? { invoiceNo: hd.no, invoiceSerial: hd.serial || undefined, invoiceDate: hd.date || d.docDate, invoicePartnerName: partner.name, invoicePartnerTaxCode: partner.taxCode } : {}),
  }));
  if (!lines.length) return [nk];
  const cn = await voucher(trx, auth, { docType: 'manual', branchCode: d.branchCode, docDate: d.docDate, description: `Mua hàng của ${partner.name} — ${d.docNo} (hàng đã nhập kho ${nk.docNo})`,
    partnerCode: d.partnerCode, reference: d.docNo, purpose: 'ap_increase', ...(receiptDue(d, calc.dueDate) ? { dueDate: receiptDue(d, calc.dueDate) } : {}), lines }, 'Nhập mua — công nợ, hoá đơn', d.contractCode);
  return [cn, nk];
}

/** Ghi sổ một chứng từ mua hàng đã qua kiểm tra. Trả về các chứng từ kế toán đã sinh. */
export async function postPurchase(trx: Db, auth: AuthContext, d: StoredDoc, calc: DocCalc, A: Accounts, docs: StoredDoc[]): Promise<Link[]> {
  const version = d.revision + 1;
  const key = `mh:${d.id}`;
  const partner = await partnerInfo(trx, auth.tenantId, d.partnerCode);
  const links: Link[] = [];
  const invoice = d.invoice ? { no: d.invoice.no, serial: d.invoice.serial ?? '', date: d.invoice.date } : undefined;
  const evOf = (id: string) => docs.find((x) => x.id === id)?.links.map((l) => l.eventId) ?? [];
  const units = await unitsOf(trx, auth.tenantId, d.lines.map((l) => l.sku));

  switch (d.kind) {
    case 'order': break;
    case 'receipt': {
      // [2026-12-12 08:30 AM Nguyễn Văn Thủy] RA25 — TH2 theo luồng hiện tại (đã bỏ phiếu Nhận quà): Mua hàng chỉ có quà + ô Hoá đơn = Z → ghi như nhận quà
      //   không hoá đơn: nhập kho theo giá trị hợp lý (đơn giá ghi trên dòng quà), Có TK thu nhập quà (711), không công nợ; số phiếu đuôi Z → sổ kho cờ không hoá đơn (đóng góp)
      if (d.invoicePlan?.mode === 'none' && !d.lines.some((l) => l.lineType === 'buy' && l.qty > 0)) {
        await ensureReason(trx, auth.tenantId, 'NQUA', 'Nhận quà / hàng tặng không hoá đơn (phân hệ Mua hàng)', 'in', A.giftIncome);
        await ensureGiftPurpose(trx, auth.tenantId, 'NQUA', 'Nhận quà NCC (Mua hàng)', true, A.giftIncome);
        const lines = d.lines.filter((l) => l.sku && l.qty > 0).map((l) => { const b = toBase(units, l.sku, l.unit, l.qty); return { lineKey: l.lineKey, sku: l.sku, name: l.name, unit: b.unit, qty: b.qty, amount: giftLineValue(l), ...(l.lotNo ? { lotNo: l.lotNo } : {}), ...(l.expDate ? { expDate: l.expDate } : {}) }; });
        links.push(await ingest(trx, auth, { ...base(d, partner, key, version), docType: 'stock_adjustment', direction: 'increase', reasonCode: 'NQUA', purposeCode: 'NQUA', lines, totals: { total: lines.reduce((s, l) => s + l.amount, 0) } }, 'Nhận quà', d.warehouseCode));
        break;
      }
      // [2026-12-07 Nguyễn Văn Thủy] KHO — nhập trước, mua sau: hàng đã vào kho ở phiếu nhập kho có sẵn → ghi lại phiếu nhập theo giá thực,
      // chứng từ mua chỉ ghi công nợ + thuế + hoá đơn (Nợ TK của mục đích nhập / Có phải trả NCC) — không ghi kho lần hai (nhap-truoc.ts) (đóng góp)
      // [2026-12-07 Nguyễn Văn Thủy] VD — mục đích từng dòng: dòng không nhập kho (CCDC dùng ngay, TSCĐ, chi phí) tách khỏi phần vào kho (muc-dich-dong.ts) (đóng góp)
      // [2026-12-08 02:30 PM Nguyễn Văn Thủy] MH — mục đích ở đầu phiếu: không qua kho / dịch vụ → mọi dòng Nợ TK mục đích (sửa được từng dòng), không ghi kho (đóng góp)
      const mdd = await (await import('./muc-dich-dong.js')).mucDichPhieu(trx, auth.tenantId, d);
      if (mdd.loi.length) throw Errors.validation(mdd.loi.join('; '));
      const chuaGhep = mdd.loaiThe ? [] : (await import('./muc-dich-dong.js')).dongChuaGhepMa(d, mdd.khongQuaKho);
      if (chuaGhep.length) throw Errors.validation(chuaGhep.join('; '));
      const loiThe = await (await import('./muc-dich-dong.js')).kiemTheDong(trx, auth.tenantId, d, mdd.theBatBuoc);
      if (loiThe.length) throw Errors.validation(loiThe.join('; '));
      // [2026-12-13 Nguyễn Văn Thủy] UXMH — chứng từ mua dịch vụ, chi phí (phiếu nhập mục đích chi phí) chọn phân bổ vào phiếu nhập hàng đã ghi sổ:
      //   thành tiền chưa thuế rải vào giá nhập các mã (theo giá trị / số lượng) — Nợ TK kho từng mã / Có phải trả NCC; không chọn thì ghi như chi phí (đóng góp)
      if (mdd.khongQuaKho && !mdd.loaiThe && (d.phanBoVao ?? []).length) {
        const rc = docs.filter((x) => x.kind === 'receipt' && x.status === 'approved' && (d.phanBoVao ?? []).includes(x.id));
        if (!rc.length) throw Errors.validation('Phiếu nhập được phân bổ chi phí chưa ghi sổ — ghi sổ phiếu nhập hàng trước, hoặc bỏ chọn phân bổ để ghi như chi phí');
        const tien = Math.round(calc.beforeTax);
        // Phiếu nhập CCDC / TSCĐ / chờ phân bổ (không qua kho): phần chi phí cộng vào TK Nợ của dòng phiếu đó; phiếu nhập kho: vào giá nhập từng mã.
        const md = await import('./muc-dich-dong.js');
        const loai = await Promise.all(rc.map(async (r) => ({ r, m: await md.mucDichPhieu(trx, auth.tenantId, r) })));
        const can = (r: PDoc) => (d.basis === 'qty' ? r.lines.reduce((t, l) => t + (l.lineType === 'buy' ? l.qty : 0), 0) : computeDoc(r, []).beforeTax);
        // [2026-12-13 Nguyễn Văn Thủy] UXMH — số phân bổ từng phiếu nhập kế toán nhập tay (như mẫu: cột Số phân bổ lần này); không nhập thì tự chia (đóng góp)
        const tay = d.phanBoTay && rc.every((r) => d.phanBoTay![r.id] !== undefined) ? rc.map((r) => Math.round(d.phanBoTay![r.id]!)) : null;
        if (tay && tay.reduce((t, x) => t + x, 0) !== tien) throw Errors.validation(`Tổng số phân bổ từng phiếu (${tay.reduce((t, x) => t + x, 0).toLocaleString('vi-VN')}) phải bằng thành tiền chưa thuế ${tien.toLocaleString('vi-VN')}`);
        const phan = tay ?? allocateParts(tien, rc.map(can));
        const thuePhan = allocateParts(Math.round(calc.tax), phan);
        const maThue = calc.lines.find((l) => l.taxCode)?.taxCode;
        const kho = loai.map((x, i) => ({ ...x, i })).filter((x) => !x.m.khongQuaKho);
        const ngoai = loai.map((x, i) => ({ ...x, i })).filter((x) => x.m.khongQuaKho);
        const ghiChu = `Chi phí mua hàng phân bổ (${rc.map((r) => r.docNo).join(', ')})`;
        if (kho.length) {
          const tienKho = kho.reduce((t, x) => t + phan[x.i]!, 0), thueKho = kho.reduce((t, x) => t + thuePhan[x.i]!, 0);
          // Mỗi phiếu nhận đúng phần của mình rồi rải xuống từng mã của phiếu đó.
          const rows = kho.flatMap((x) => spreadOverMany([x.r], phan[x.i]!, d.basis ?? 'value').rows.map((p) => ({ ...p, i: x.i })));
          const taxes = allocateParts(thueKho, rows.map((p) => p.amount));
          const ls = rows.map((p, i) => ({ lineKey: `cp-${p.i}-${p.sku}`, sku: p.sku, name: p.name, unit: p.unit, qty: 0, amountBeforeTax: p.amount, taxCode: maThue || p.taxCode, taxAmount: taxes[i]!, note: ghiChu }));
          links.push(await ingest(trx, auth, { ...base(d, partner, key, version), docType: 'purchase', invoice: invoice ?? hdDongDau(d), dueDate: calc.dueDate ?? d.docDate, lines: ls, payments: [], totals: { beforeTax: tienKho, tax: thueKho, total: tienKho + thueKho } }, 'Chi phí mua hàng phân bổ'));
        }
        if (ngoai.length) {
          const hdv = invoice?.no ? { invoiceNo: invoice.no, invoiceSerial: invoice.serial || undefined, invoiceDate: invoice.date || d.docDate, invoicePartnerName: partner.name, invoicePartnerTaxCode: partner.taxCode } : {};
          const lines = ngoai.filter((x) => phan[x.i]! > 0).map((x) => ({ debitAccount: x.m.tkDong(x.r.lines.find((l) => l.lineType === 'buy') ?? {})!, creditAccount: A.payableExpense, ...(d.departmentCode ? { department: d.departmentCode } : {}), amount: phan[x.i]!, taxCode: maThue, taxAmount: thuePhan[x.i]!, description: `${ghiChu} — ${x.r.docNo}`.slice(0, 500), ...hdv }));
          if (lines.length) links.push(await voucher(trx, auth, { docType: 'manual', branchCode: d.branchCode, docDate: d.docDate, description: `Chi phí mua phân bổ — ${d.docNo}`, partnerCode: d.partnerCode, reference: d.docNo, purpose: 'ap_increase', ...(calc.dueDate ? { dueDate: calc.dueDate } : {}), lines }, 'Chi phí mua phân bổ', d.contractCode));
        }
        break;
      }
      const dongNgoai = calc.lines.filter((l) => mdd.tkDong(l) && (l.beforeTax || l.tax));
      if (dongNgoai.length && (d.stockReceiptKey || invoicesOf(d).length > 1)) throw Errors.validation(`Mục đích "${mdd.ten}" không qua kho chỉ ghi được khi phiếu có một hoá đơn và không theo phiếu nhập kho có sẵn — đổi mục đích nhập kho hoặc tách chứng từ`);
      if (d.stockReceiptKey) {
        links.push(...await postNhapTruoc(trx, auth, d, calc, A, partner, units));
        const preNt = docs.filter((x) => x.kind === 'prepayment' && x.status === 'approved' && (x.refIds ?? []).some((r) => (d.refIds ?? []).includes(r)));
        if (preNt.length) await offset(trx, auth, preNt.flatMap((x) => x.links.map((l) => l.eventId)), [links[0]!.eventId], d.docDate, `Đối trừ ứng trước — phiếu nhập ${d.docNo}`);
        break;
      }
      const lines = ingestLines(calc, units, (l) => !mdd.tkDong(l));
      const tkChon = tkChonDong(d, (l) => !mdd.tkDong(l));
      const invs = invoicesOf(d);
      if (invs.length > 1) {
        // [2026-11-21 Nguyễn Văn Thủy] NHIỀU HOÁ ĐƠN: lõi nhận một hoá đơn cho một chứng từ kế toán → tách theo từng hoá đơn (dòng chia theo SL
        // từng mã trên hoá đơn ở MH22; tiền / thuế / chiết khấu theo tỷ lệ SL, phần lẻ dồn phần cuối); SL không trên hoá đơn nào → phần không hoá đơn (đóng góp)
        const q = await invoiceQtyForReceipt(trx, auth.tenantId, d, docs);
        // [2026-11-25 Nguyễn Văn Thủy] thiếu dòng hàng của hoá đơn (chỉ có tổng / chưa nhận diện mã): chia mọi dòng theo tỷ lệ tổng tiền từng hoá đơn (đóng góp)
        const w = invs.map((i) => q.totals[invoiceKey(i)] ?? 0);
        if (q.missing.length && !w.every((x) => x > 0)) throw Errors.validation(`Phiếu có ${invs.length} hoá đơn — cần dòng hàng của mọi hoá đơn ở MH22, hoặc Tổng tiền HĐ của từng hoá đơn, để ghi sổ tách theo hoá đơn: ${q.missing.join('; ')}`);
        const tongW = w.reduce((s, x) => s + x, 0);
        const parts = q.missing.length
          ? invs.map((i, n) => ({ key: invoiceKey(i), lines: calc.lines.map((l) => ({ lineKey: l.lineKey, qty: Math.round(l.qty * (w[n]! / tongW) * 10000) / 10000, frac: w[n]! / tongW })) }))
          : splitLinesByInvoice(calc.lines, q.list, units);
        const byKey = new Map(lines.map((l) => [l.lineKey, l]));
        const daChia = new Map<string, { qty: number; amountBeforeTax: number; discount: number; taxAmount: number; n: number }>();
        const tongPhan = new Map<string, number>();
        for (const p of parts) for (const pl of p.lines) tongPhan.set(pl.lineKey, (tongPhan.get(pl.lineKey) ?? 0) + 1);
        const r2 = (n: number) => Math.round(n * 100) / 100;
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i]!;
          const pls = p.lines.flatMap((pl) => {
            const l = byKey.get(pl.lineKey);
            if (!l) return [];
            const da = daChia.get(pl.lineKey) ?? { qty: 0, amountBeforeTax: 0, discount: 0, taxAmount: 0, n: 0 };
            const cuoi = da.n + 1 === tongPhan.get(pl.lineKey);
            const part = cuoi
              ? { qty: Math.round((l.qty - da.qty) * 10000) / 10000, amountBeforeTax: r2(l.amountBeforeTax - da.amountBeforeTax), discount: r2((l.discount ?? 0) - da.discount), taxAmount: r2((l.taxAmount ?? 0) - da.taxAmount) }
              : { qty: Math.round(l.qty * pl.frac * 10000) / 10000, amountBeforeTax: Math.round(l.amountBeforeTax * pl.frac), discount: Math.round((l.discount ?? 0) * pl.frac), taxAmount: Math.round((l.taxAmount ?? 0) * pl.frac) };
            daChia.set(pl.lineKey, { qty: da.qty + part.qty, amountBeforeTax: da.amountBeforeTax + part.amountBeforeTax, discount: da.discount + part.discount, taxAmount: da.taxAmount + part.taxAmount, n: da.n + 1 });
            return [{ ...l, lineKey: i === 0 ? l.lineKey : `${l.lineKey}-${i + 1}`, ...part, unitPrice: part.qty ? Math.round((part.amountBeforeTax / part.qty) * 100) / 100 : 0 }];
          });
          if (!pls.length) continue;
          const hd = p.key ? invs.find((x) => invoiceKey(x) === p.key) : undefined;
          const bt = pls.reduce((s, l) => s + l.amountBeforeTax, 0), tx = pls.reduce((s, l) => s + (l.taxAmount ?? 0), 0);
          links.push(await ingest(trx, auth, {
            ...base(d, partner, i === 0 ? key : `${key}:hd${i + 1}`, version), ...tkChon, docType: 'purchase', ...(i === 0 ? {} : { docNo: `${d.docNo}-${i + 1}` }),
            invoice: hd ? { no: hd.no, serial: hd.serial ?? '', date: hd.date } : undefined, dueDate: receiptDue(d, calc.dueDate), lines: pls, payments: [],
            totals: { beforeTax: r2(bt), tax: r2(tx), total: r2(bt + tx) },
          }, hd ? `Nhập mua — HĐ ${p.key}` : 'Nhập mua — phần chưa có hoá đơn', d.warehouseCode, policyRefsOf(calc)));
        }
      } else {
        if (lines.length) {
          const bt = dongNgoai.length ? Math.round(lines.reduce((t, l) => t + l.amountBeforeTax, 0) * 100) / 100 : calc.beforeTax;
          const tx = dongNgoai.length ? Math.round(lines.reduce((t, l) => t + (l.taxAmount ?? 0), 0) * 100) / 100 : calc.tax;
          links.push(await ingest(trx, auth, { ...base(d, partner, key, version), ...tkChon, docType: 'purchase', invoice, dueDate: receiptDue(d, calc.dueDate), lines, payments: [], totals: { beforeTax: bt, tax: tx, total: bt + tx } }, 'Nhập mua', d.warehouseCode, policyRefsOf(calc)));
        }
        if (dongNgoai.length) {
          // Mục đích không qua kho: Nợ TK dòng (trống = TK của mục đích) + thuế (cùng hoá đơn) / Có phải trả NCC — một chứng từ kế toán, mỗi dòng một cặp.
          const hd = invoice?.no ? { invoiceNo: invoice.no, invoiceSerial: invoice.serial || undefined, invoiceDate: invoice.date || d.docDate, invoicePartnerName: partner.name, invoicePartnerTaxCode: partner.taxCode } : {};
          links.push(await voucher(trx, auth, {
            docType: 'manual', branchCode: d.branchCode, docDate: d.docDate, description: `Mua ${mdd.ten.toLowerCase()} của ${partner.name} — ${d.docNo}`, partnerCode: d.partnerCode, reference: d.docNo, purpose: 'ap_increase',
            ...(receiptDue(d, calc.dueDate) ? { dueDate: receiptDue(d, calc.dueDate) } : {}),
            // [2026-12-09 kiennt] NT-MH-053 — Chờ ghi tăng CCDC / chờ phân bổ: dòng Nợ 2411 mà thuế không phải thuế TSCĐ → giữ TK thuế đầu vào thường (sổ tự
            //   đẩy Nợ 241 sang thuế TSCĐ); TK thuế kế toán chọn trên dòng vẫn ưu tiên (đóng góp)
            lines: dongNgoai.map((l) => ({ debitAccount: mdd.tkDong(l)!, creditAccount: l.accounts?.payable || A.payableExpense, ...(d.departmentCode ? { department: d.departmentCode } : {}), ...(l.sku ? { productSku: l.sku } : {}), ...(l.accounts?.tax ? { taxAccount: l.accounts.tax } : mdd.choGhiTang && mdd.loaiThe !== 'fixed_asset' ? { taxAccount: A.vatIn } : {}), amount: Math.round(l.beforeTax), description: `${l.sku ? l.sku + ' ' : ''}${l.name ?? ''} — ${mdd.ten}`.slice(0, 500),
              taxCode: l.taxCode, taxAmount: Math.round(l.tax), ...(d.costItem ? { costItem: d.costItem } : {}), ...hd })),
          }, `Mua — ${mdd.ten}`, d.contractCode));
        }
      }
      // Ứng trước theo cùng đơn đặt → đối trừ ngay, không ghi trả trùng.
      const pre = docs.filter((x) => x.kind === 'prepayment' && x.status === 'approved' && (x.refIds ?? []).some((r) => (d.refIds ?? []).includes(r)));
      if (pre.length) await offset(trx, auth, pre.flatMap((x) => x.links.map((l) => l.eventId)), [links[0]!.eventId], d.docDate, `Đối trừ ứng trước — phiếu nhập ${d.docNo}`);
      break;
    }
    case 'return': {
      const orig = docs.find((x) => x.kind === 'receipt' && (d.refIds ?? []).includes(x.id));
      links.push(await ingest(trx, auth, { ...base(d, partner, key, version), ...tkChonDong(d, () => true), docType: 'purchase_return', originalDocKey: orig ? `mh:${orig.id}` : undefined, invoice, lines: ingestLines(calc, units), payments: [], totals: { beforeTax: calc.beforeTax, tax: calc.tax, total: calc.beforeTax + calc.tax } }, 'Trả lại hàng mua', d.warehouseCode, policyRefsOf(calc)));
      // [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước E — như mẫu: Giảm trừ công nợ (mặc định) / Thu tiền (NCC trả lại tiền: phiếu thu Nợ 111, 112 / Có 331
      //   trừ đúng khoản phải thu NCC do hàng trả sinh ra) (đóng góp)
      if (d.settle === 'refund') {
        const money = moneyAccountOf(d, A);
        const ev = links[links.length - 1]!.eventId;
        const items = (await itemsOf(trx, auth.tenantId, [ev], 'debit')).filter((i) => left(i) > 0);
        const tien = calc.beforeTax + calc.tax;
        links.push(await voucher(trx, auth, {
          docType: money.startsWith('112') ? 'bank_receipt' : 'receipt', branchCode: d.branchCode, docDate: d.docDate, description: d.note || `Thu tiền hàng trả lại nhà cung cấp ${d.docNo}`, partnerCode: d.partnerCode, reference: d.docNo,
          ...(d.receiver ? { counterparty: d.receiver } : {}),
          lines: [{ debitAccount: money, creditAccount: items[0]?.account_code ?? A.payable, amount: Math.round(tien), description: 'Thu tiền hàng trả lại' }],
          settle: items[0] ? [{ debtItemId: String(items[0].id), amount: Math.min(Math.round(tien), left(items[0])) }] : undefined,
        }, 'Thu tiền hàng trả lại', d.contractCode));
        break;
      }
      // Trừ ngay vào khoản nợ của hoá đơn gốc (phần còn nợ, đợt sớm nhất trước) — công nợ đến hạn / tuổi nợ đúng số sau trả.
      if (orig) await offset(trx, auth, [links[links.length - 1]!.eventId], orig.links.map((l) => l.eventId), d.docDate, `Trừ hàng trả ${d.docNo} vào ${orig.docNo}`);
      break;
    }
    case 'exchange': {
      const x = calc.exchange!;
      const out = ingestLines(calc, units, (l) => l.dir === 'out');
      const inn = ingestLines(calc, units, (l) => (l.dir ?? 'in') === 'in');
      // [2026-12-22 04:25 PM Võ Hoàng] S047-19 — lát B: giữ hai liên kết vừa tạo vào biến để bù trừ, không lọc lại theo vai trò bằng chữ; vai trò, thứ tự liên kết và dữ liệu lưu không đổi (đóng góp)
      const tra = out.length ? await ingest(trx, auth, { ...base(d, partner, `${key}:tra`, version), docType: 'purchase_return', docNo: `${d.docNo}-T`, lines: out, payments: [], totals: { beforeTax: x.outBeforeTax, tax: x.outTax, total: x.outBeforeTax + x.outTax } }, 'Hàng trả đi', d.warehouseCode, policyRefsOf(calc)) : undefined;
      const nhan = inn.length ? await ingest(trx, auth, { ...base(d, partner, `${key}:nhan`, version), docType: 'purchase', docNo: `${d.docNo}-N`, invoice, lines: inn, payments: [], totals: { beforeTax: x.inBeforeTax, tax: x.inTax, total: x.inBeforeTax + x.inTax } }, 'Hàng nhận về', d.warehouseCode, policyRefsOf(calc)) : undefined;
      for (const l of [tra, nhan]) if (l) links.push(l);
      const outEv = tra ? [tra.eventId] : [], inEv = nhan ? [nhan.eventId] : [];
      await offset(trx, auth, outEv, inEv, d.docDate, `Bù trừ đổi hàng ${d.docNo}`);
      if (x.diff > 0 && d.settle === 'pay') links.push(await payVoucher(trx, auth, d, A, x.diff, inEv, 'Trả chênh lệch'));
      if (x.diff < 0 && d.settle === 'refund') {
        const money = moneyAccountOf(d, A);
        const items = (await itemsOf(trx, auth.tenantId, outEv, 'debit')).filter((i) => left(i) > 0);
        links.push(await voucher(trx, auth, {
          docType: money.startsWith('112') ? 'bank_receipt' : 'receipt', branchCode: d.branchCode, docDate: d.docDate, description: `Nhà cung cấp hoàn tiền chênh lệch đổi hàng ${d.docNo}`, partnerCode: d.partnerCode, reference: d.docNo,
          lines: [{ debitAccount: money, creditAccount: items[0]?.account_code ?? A.payable, amount: -x.diff, description: 'NCC hoàn tiền chênh lệch' }],
          settle: items[0] ? [{ debtItemId: String(items[0].id), amount: Math.min(-x.diff, left(items[0])) }] : undefined,
        }, 'NCC hoàn tiền'));
      }
      break;
    }
    case 'gift_in': case 'gift_out': {
      const isIn = d.kind === 'gift_in';
      const code = isIn ? 'NQUA' : 'XQUA';
      await ensureReason(trx, auth.tenantId, code, isIn ? 'Nhận quà / hàng tặng không hoá đơn (phân hệ Mua hàng)' : 'Xuất quà tặng khách (phân hệ Mua hàng)', isIn ? 'in' : 'out', isIn ? A.giftIncome : A.giftExpense);
      await ensureGiftPurpose(trx, auth.tenantId, code, isIn ? 'Nhận quà NCC (Mua hàng)' : 'Xuất quà tặng khách (Mua hàng)', isIn, isIn ? A.giftIncome : A.giftExpense);
      const lines = d.lines.filter((l) => l.sku && l.qty > 0).map((l) => { const b = toBase(units, l.sku, l.unit, l.qty); return { lineKey: l.lineKey, sku: l.sku, name: l.name, unit: b.unit, qty: b.qty, amount: isIn ? giftLineValue(l) : 0 }; });
      links.push(await ingest(trx, auth, { ...base(d, partner, key, version), docType: 'stock_adjustment', direction: isIn ? 'increase' : 'decrease', reasonCode: code, purposeCode: code, lines, totals: { total: lines.reduce((s, l) => s + l.amount, 0) } }, isIn ? 'Nhận quà' : 'Xuất quà', d.warehouseCode));
      break;
    }
    case 'cost': {
      // [2026-12-07 Nguyễn Văn Thủy] VD — Mua dịch vụ theo dòng, không phải chi phí mua hàng: Nợ TK chi phí từng dòng + 1331 / Có phải trả NCC (đóng góp)
      // Chi phí mua hàng chưa chọn phiếu nhập: vẫn ghi sổ được như phiếu mua dịch vụ độc lập (phân bổ vào phiếu nhập làm sau, không bắt buộc).
      if (coDongDichVu(d) && (!d.purchaseCost || !refReceipts(d, docs).length)) {
        // [2026-12-07 Nguyễn Văn Thủy] mỗi dòng dịch vụ một dòng chứng từ mang thuế suất + hoá đơn của dòng (như mẫu): lõi tự ghi Nợ TK thuế / Có phải trả
        //   và đưa dòng có số hoá đơn vào sổ hoá đơn → bảng kê mua vào, MH22 nhận ra "Đã lập" theo số hoá đơn (đóng góp)
        // [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — TK trên dòng để thả: kế toán tự chọn, không chặn theo đầu số (đóng góp)
        const hdCu = invoicesOf(d).length === 1 ? invoicesOf(d)[0] : undefined;
        const lines = calc.lines.filter((l) => Math.round(l.beforeTax) > 0).map((l) => {
          const hd = l.invoice ?? (hdCu ? { no: hdCu.no, serial: hdCu.serial, date: hdCu.date } : undefined);
          return {
            debitAccount: l.account || A.expense, creditAccount: l.accounts?.payable || A.payable, ...(l.accounts?.tax ? { taxAccount: l.accounts.tax } : {}), amount: Math.round(l.beforeTax),
            description: (l.name || `Mua dịch vụ — ${d.docNo}`).slice(0, 500), ...(d.costItem ? { costItem: d.costItem } : {}),
            taxCode: l.taxCode, taxAmount: Math.round(l.tax),
            ...(hd?.no ? { invoiceNo: hd.no, invoiceSerial: hd.serial || undefined, invoiceDate: hd.date || d.docDate, invoicePartnerName: partner.name, invoicePartnerTaxCode: partner.taxCode } : {}),
          };
        });
        if (!lines.length) throw Errors.validation('Chứng từ mua dịch vụ chưa có dòng có số tiền');
        links.push(await voucher(trx, auth, { docType: 'manual', branchCode: d.branchCode, docDate: d.docDate, description: `Mua dịch vụ của ${partner.name} — ${d.docNo}`, partnerCode: d.partnerCode, reference: d.docNo, purpose: 'ap_increase', ...(calc.dueDate ? { dueDate: calc.dueDate } : {}), lines }, 'Mua dịch vụ', d.contractCode));
        break;
      }
      const receipts = refReceipts(d, docs);
      if (!receipts.length) throw Errors.validation('Chi phí chưa gắn phiếu nhập đã duyệt để phân bổ');
      // [2026-12-13 Nguyễn Văn Thủy] UXMH — chứng từ chi phí kiểu cũ cũng nhận phân bổ tay từng phiếu nhập (phanBoTay); không có thì tự chia (đóng góp)
      const tayCu = d.phanBoTay && receipts.every((r) => d.phanBoTay![r.id] !== undefined) ? receipts.map((r) => Math.round(d.phanBoTay![r.id]!)) : null;
      if (tayCu && tayCu.reduce((t, x) => t + x, 0) !== Math.round(d.amount ?? 0)) throw Errors.validation('Tổng số phân bổ từng phiếu nhập phải bằng số tiền chi phí');
      const rows = tayCu ? receipts.flatMap((r, i) => spreadOverMany([r], tayCu[i]!, d.basis ?? 'value').rows.map((p) => ({ ...p, sku: p.sku, k: i }))) : spreadOverMany(receipts, d.amount ?? 0, d.basis ?? 'value').rows.map((p) => ({ ...p, k: 0 }));
      const taxes = allocateParts(coDongDichVu(d) ? calc.tax : amountTax(d), rows.map((p) => p.amount));
      const lines = rows.map((p, i) => ({ lineKey: `cp-${p.k}-${p.sku}`, sku: p.sku, name: p.name, unit: p.unit, qty: 0, amountBeforeTax: p.amount, taxCode: d.taxCode || p.taxCode, taxAmount: taxes[i]!, note: `Chi phí mua hàng phân bổ (${receipts.map((r) => r.docNo).join(', ')})` }));
      const tax = taxes.reduce((s, t) => s + t, 0);
      links.push(await ingest(trx, auth, { ...base(d, partner, key, version), docType: 'purchase', invoice: invoice ?? hdDongDau(d), dueDate: calc.dueDate ?? d.docDate, lines, payments: [], totals: { beforeTax: d.amount ?? 0, tax, total: (d.amount ?? 0) + tax } }, 'Chi phí phân bổ'));
      break;
    }
    case 'rebate': {
      // [2026-12-15 Nguyễn Văn Thủy] CSTM — chính sách gốc chưa xác định bản chất (KT00) thì chặn ghi sổ; KT06 / KT07 không lập phiếu tiền (đặc tả V1.1) (đóng góp)
      // [2026-12-16] TK Nợ / Có kế toán chọn ở khối 4 của chính sách (rule.taiKhoan) thay TK mặc định theo nhóm KT cho bút toán chính
      let tkCs: { no?: string | null; co?: string | null } = {};
      if (d.rebate?.policyCode) {
        const pol = (await sql<{ kind: string; rule: unknown }>`SELECT kind, rule FROM purchase_policies WHERE tenant_id = ${auth.tenantId} AND code = ${d.rebate.policyCode}`.execute(trx)).rows[0];
        const ly = pol ? lyDoKhongLapPhieu(ktOf({ kind: pol.kind as Policy['kind'], rule: (typeof pol.rule === 'string' ? JSON.parse(pol.rule) : pol.rule) as Policy['rule'] })) : '';
        if (ly) throw Errors.validation(`Không ghi sổ được phiếu ${d.docNo || ''} theo chính sách ${d.rebate.policyCode}: ${ly}`);
        if (pol) tkCs = ((typeof pol.rule === 'string' ? JSON.parse(pol.rule) : pol.rule) as { taiKhoan?: typeof tkCs }).taiKhoan ?? {};
      }
      const no = (mac: string) => tkCs.no || mac; const co = (mac: string) => tkCs.co || mac;
      if (khongGanHang(d) && d.rebateAs !== 'other_income') {
        // [2026-12-15 Nguyễn Văn Thủy] CSTM — hỗ trợ bằng tiền trừ công nợ: KT02 Có 515 · KT03 Có 511 (+ 3331 theo mã thuế) · KT04 Có 641 (đóng góp)
        const amt = Math.round(d.amount ?? 0);
        if (!amt) throw Errors.validation('Phiếu hỗ trợ chưa có số tiền');
        const lines = d.rebateAs === 'fin_income' ? [{ debitAccount: no(A.payable), creditAccount: co(A.finIncome), amount: amt, description: 'Hỗ trợ / chiết khấu thanh toán của NCC — doanh thu tài chính' }]
          : d.rebateAs === 'expense_offset' ? [{ debitAccount: no(A.payable), creditAccount: co(A.sellingExpense), amount: amt, description: 'NCC hỗ trợ chi phí bán hàng — giảm chi phí' }]
          : [{ debitAccount: no(A.payable), creditAccount: co(A.serviceRevenue), amount: amt, description: 'Dịch vụ cung cấp cho NCC (trưng bày, quảng cáo) — doanh thu' },
            ...(TAX_RATE[d.taxCode ?? ''] ? [{ debitAccount: no(A.payable), creditAccount: A.vatOut, amount: Math.round((amt * (TAX_RATE[d.taxCode ?? ''] ?? 0)) / 100), description: 'Thuế GTGT đầu ra của dịch vụ cho NCC' }] : [])];
        links.push(await voucher(trx, auth, {
          docType: 'manual', branchCode: d.branchCode, docDate: d.docDate, description: `${REBATE_AS_TEXT[d.rebateAs!]} — ${partner.name} — ${d.docNo}`, partnerCode: d.partnerCode, reference: d.docNo, purpose: 'ap_decrease', lines,
        }, 'Hỗ trợ NCC', d.contractCode));
        break;
      }
      if (d.rebateAs === 'other_income') {
        // [2026-12-07 Nguyễn Văn Thủy] VD — hỗ trợ NCC không gắn hàng (trưng bày, marketing thuần tiền): Nợ 331 / Có 711, không giảm giá vốn (đóng góp)
        if (!(d.amount ?? 0)) throw Errors.validation('Phiếu hỗ trợ chưa có số tiền');
        links.push(await voucher(trx, auth, {
          docType: 'manual', branchCode: d.branchCode, docDate: d.docDate, description: `Hỗ trợ của ${partner.name} — ${d.docNo}`, partnerCode: d.partnerCode, reference: d.docNo, purpose: 'ap_decrease',
          lines: [{ debitAccount: no(A.payable), creditAccount: co(A.otherIncome), amount: Math.round(d.amount ?? 0), description: 'Hỗ trợ NCC không gắn hàng (thu nhập khác)' }],
        }, 'Hỗ trợ NCC', d.contractCode));
        break;
      }
      const alloc = d.allocation?.length ? d.allocation : spreadOverMany(refReceipts(d, docs), d.amount ?? 0, d.basis ?? 'value').rows.map((r) => ({ sku: r.sku, name: r.name, amount: r.amount }));
      if (!alloc.length) throw Errors.validation('Phiếu thưởng / chiết khấu bổ sung chưa có phân bổ theo mã hàng: chọn phiếu nhập được giảm giá, hoặc tính ở màn Tính thưởng cuối kỳ');
      const taxes = allocateParts(amountTax(d), alloc.map((a) => a.amount));
      const lines = alloc.filter((a) => a.amount > 0).map((a, i) => ({ lineKey: `tt-${a.sku}`, sku: a.sku, name: a.name ?? a.sku, unit: '', qty: 0, amountBeforeTax: a.amount, taxCode: d.taxCode || 'V08', taxAmount: taxes[i] ?? 0, note: 'Thưởng / chiết khấu sau mua giảm giá trị hàng nhập' }));
      const tax = lines.reduce((s, l) => s + l.taxAmount, 0);
      const reasonCode = await ensureRebateReason(trx, auth.tenantId);
      links.push(await ingest(trx, auth, { ...base(d, partner, key, version), docType: 'purchase_return', reasonCode, invoice, lines, payments: [], totals: { beforeTax: d.amount ?? 0, tax, total: (d.amount ?? 0) + tax } }, 'Thưởng / CK giảm giá vốn'));
      break;
    }
    case 'prepayment':
      links.push(await payVoucher(trx, auth, d, A, d.amount ?? 0, [], 'Ứng trước', true));
      break;
    case 'payment': {
      const prefer = (d.refIds ?? []).flatMap(evOf);
      const paid = new Set<string>();
      if (d.amount) links.push(await payVoucher(trx, auth, d, A, d.amount, prefer, 'Trả tiền', false, paid));
      // [2026-12-07 Nguyễn Văn Thủy] VD — sổ chứng từ: phiếu trả tiền "Thanh toán cho" đúng các chứng từ mua nó đã trừ nợ
      // (kể cả "trừ theo hạn sớm trước") → HT18 hiện phiếu trả tiền thụt dưới phiếu nhập / chi phí được trả (đóng góp)
      for (const x of docs) {
        if (x.id !== d.id && x.links.some((l) => paid.has(String(l.eventId)) || prefer.includes(l.eventId))) {
          await sql`SELECT bizcity_doc_link(${auth.tenantId}::bigint, ${'mua-hang.document:' + d.id}, ${'mua-hang.document:' + x.id}, 'settles', ${auth.actor})`.execute(trx);
        }
      }
      if (d.ckttAmount) {
        const items = (await itemsOf(trx, auth.tenantId, prefer, 'credit')).filter((i) => left(i) > 0);
        const it = items[0];
        if (!it) throw Errors.validation('Không còn khoản nợ của phiếu nhập để ghi chiết khấu thanh toán');
        links.push(await voucher(trx, auth, {
          docType: 'manual', branchCode: d.branchCode, docDate: d.docDate, description: `Chiết khấu thanh toán được hưởng — ${d.docNo}`, partnerCode: d.partnerCode, reference: d.docNo, purpose: 'ap_decrease',
          lines: [{ debitAccount: it.account_code, creditAccount: d.tkChietKhau || A.finIncome, amount: d.ckttAmount, description: 'Chiết khấu thanh toán trả đúng hạn' }], // [2026-12-13 Nguyễn Văn Thủy] UXMH — TK chiết khấu chọn ở màn Trả tiền theo hoá đơn (đóng góp)
          settle: [{ debtItemId: String(it.id), amount: Math.min(d.ckttAmount, left(it)) }],
        }, 'Chiết khấu thanh toán', d.contractCode));
      }
      break;
    }
  }
  return links;
}
