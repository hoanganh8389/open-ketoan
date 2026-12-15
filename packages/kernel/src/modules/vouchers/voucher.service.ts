// @bizcity-layer K kernel/intake
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-10-30 07:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — một cửa ghi sổ: eventStore cho phiếu tay, kết chuyển, khấu hao, giá vốn.
// [2026-10-30 07:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-006 — transactional outbox, subscriber, đồng hồ, correlation_id.
// [2026-10-30 10:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-009 — phiếu kế toán nháp chờ duyệt (Q009-1 a): draftIn lưu sự việc pending không bút toán, approve ghi qua eventStore; accounting.journal.post.
// [2026-11-01 12:16 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — số phiếu tay lấy từ documentNumbers.next (documents.numbering), không tự ghi document_sequences
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/vouchers/voucher.service.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
/**
 * Chứng từ kế toán nhập tay: phiếu thu, phiếu chi, phiếu báo có, phiếu báo nợ, phiếu kế toán,
 * và số dư tài khoản đầu kỳ.
 *
 * Dùng chung kho chứng từ gốc (accounting_events, source_system = 'manual') và ghi sổ qua eventStore (cửa ghi của sự việc
 * Kernel tự lập: phiên bản, posted_version, posting_log), nên mọi sổ sách, báo cáo, khoá kỳ áp dụng như nhau.
 *
 * Luật:
 *  - Số phiếu để trống thì tự cấp (tiền tố theo loại + năm + số thứ tự); số tự nhập không được trùng.
 *  - Phiếu thu / chi phải đi qua tiền mặt; báo có / báo nợ phải đi qua tiền gửi (xem VOUCHER_MONEY).
 *  - Tài khoản theo dõi đối tượng thì phải có đối tượng (của dòng, hoặc đối tượng chung của phiếu).
 *  - Sửa phiếu: bút toán cũ được đảo bằng ghi số âm, ghi bút toán mới, phiên bản tăng 1.
 *    Loại phiếu và số phiếu không đổi được. Kỳ đã khoá thì không sửa, không huỷ được.
 *  - Huỷ phiếu: dùng chung documentService.cancel().
 *  - Phiếu nháp (trợ lý AI đề xuất qua accounting.journal.post — PHASE-009 S009-2): sự việc `pending`, chưa bút toán, đã giữ số phiếu.
 *    Người có quyền duyệt (approve) hoặc sửa rồi lưu (update) thì mới ghi sổ; huỷ nháp dùng chung documentService.cancel().
 */
import { assertDateRules } from '@bizcity/platform/core/date-rules';
import {
  VOUCHER_MONEY,
  VOUCHER_PREFIX,
  VOUCHER_TYPES,
  fromCents,
  isMoneyAccountFor,
  toCents,
  type DimensionKind,
  type DocType,
  type OpeningInput,
  type VoucherInput,
  type VoucherType,
  voucherInputSchema,
  CHIEU_CHI_TIET, cauBaoThieu, kiemChiTietDong, type TaiKhoanChiTiet,
} from '@ketoan/contracts';
import { db, type Db } from '@bizcity/platform/db/client';
import { Errors } from '@bizcity/platform/core/errors';
import { zodIssueTexts } from '@bizcity/platform/core/http';
import { writeAudit } from '@bizcity/platform/core/audit';
// [2026-11-10 10:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — S029-25 đợt 1: dấu tự duyệt dùng chung với engine workflow
import { noteSelfApproval } from '@bizcity/platform/core/workflow';
import { assertCanModify, type AuthContext } from '@bizcity/platform/core/auth';
import { settleFromEvent } from '../debts/debt.service.js';
import type { Account } from '@ketoan/legacy/db-types';
import { accountRepository } from '../accounts/account.repository.js';
import { tatChiTietDong, theoDoiChiTietBat } from '../accounts/account.repository.js';
import { documentRepository } from '../documents/document.repository.js';
import { eventStore } from '../documents/event-store.js';
import { documentNumbers } from '../documents/numbering.js';
import { logPosting } from '../documents/document.service.js';
import { taxInvoiceRepository } from '../tax-invoices/tax-invoice.repository.js';
import type { DraftLine } from '../ledger/ledger.types.js';
import { applyTaxFlags } from '../tax-info/tax-patch.js';
import { isProfitLossAccount } from '../closing/closing.service.js';

type ManualType = VoucherType | 'opening';
export const isVoucherType = (t: string): t is VoucherType => (VOUCHER_TYPES as readonly string[]).includes(t);
export const isManualType = (t: string): t is ManualType => isVoucherType(t) || t === 'opening';

/** Nội dung đã chuẩn hoá của một chứng từ nhập tay, đủ để lưu và ghi sổ. */
interface ManualDoc {
  docType: ManualType;
  branchCode: string;
  docDate: string;
  docNo?: string;
  description: string;
  /** Đối tượng chung của chứng từ (ghi lên thân bút toán). */
  partnerCode?: string;
  /** Lý do thu / chi ghi lên bút toán. */
  reasonCode?: string;
  total: number;
  /** Nội dung gốc lưu lại để mở sửa. */
  payload: Record<string, unknown>;
  /** Mọi mã đối tượng xuất hiện trong chứng từ (để tra một lần). */
  partnerCodes: string[];
  /** Các khoản công nợ phiếu này thanh toán (undefined = không đụng tới đối trừ đã có). */
  settle?: { debtItemId: string; amount: number }[];
  buildLines(ctx: BuildContext): DraftLine[];
  /** Hoá đơn GTGT kê trên các dòng (ghi vào sổ hoá đơn). */
  taxInvoices?(ctx: BuildContext): TaxInvoiceDraft[];
}

/** Danh mục đã nạp sẵn để kiểm tra và dựng dòng sổ cái. */
interface BuildContext {
  accounts: Map<string, Account>;
  /** mã đối tượng → id */
  partners: Map<string, string>;
  /** loại chiều phân tích → các mã đang dùng */
  dims: Record<DimensionKind, Set<string>>;
  taxCodes: Map<string, { code: string; name?: string; rate: number; direction: string; accountCode: string | null; reportGroup: string; validFrom?: string | null; validTo?: string | null }>;
  /** Mã lý do đang dùng. */
  reasons: Set<string>;
  /** [2026-11-19 kiennt] NT-DM-012 — TK thuế của Quy tắc hạch toán: tax_input, tax_output, tax_input_fixed_asset (đóng góp) */
  taxDefaults?: Map<string, string>;
}

// [2026-11-19 06:34 PM kiennt] NT-DM-012 — loại thuế cố định dùng chung mua / bán (chiều 'both', không khai TK): chiều suy từ TK của dòng
// (Có doanh thu / thu nhập 5…, 7… → đầu ra; còn lại → đầu vào), TK thuế theo Quy tắc hạch toán (TSCĐ 211 / 213 / 217 / 241 → 1332) (đóng góp)
const FIXED_ASSET_RE = /^(211|213|217|241)/;
type TaxOfLine = { direction: 'input' | 'output'; account: string | null };
function taxOfLine(
  tax: { direction: string; accountCode: string | null },
  line: { debitAccount: string; creditAccount: string },
  defaults: Map<string, string> | undefined,
): TaxOfLine {
  const direction: 'input' | 'output' = tax.direction === 'input' ? 'input'
    : tax.direction === 'output' ? 'output'
    : /^[57]/.test(line.creditAccount) ? 'output' : 'input';
  if (tax.accountCode) return { direction, account: tax.accountCode };
  if (direction === 'output') return { direction, account: defaults?.get('tax_output') ?? null };
  const asset = FIXED_ASSET_RE.test(line.debitAccount) ? defaults?.get('tax_input_fixed_asset') : undefined;
  return { direction, account: asset ?? defaults?.get('tax_input') ?? null };
}
const vnDate = (d: string) => d.split('-').reverse().join('/');

interface TaxInvoiceDraft {
  direction: 'input' | 'output';
  invoiceNo: string;
  serial: string;
  form: string;
  date: string;
  partnerName: string;
  partnerTaxCode: string;
  description: string;
  amount: number;
  tax: number;
  taxCode: string;
  rate: number;
  reportGroup: string;
}

const tracksPartner = (a: Account | undefined) => Boolean(a && (a.track_partner || a.is_debt || a.normal_side === 'both'));

async function nextDocNo(trx: Db, tenantId: string, docType: ManualType, year: number): Promise<string> {
  const n = await documentNumbers.next(trx, tenantId, docType, year);
  return `${VOUCHER_PREFIX[docType]}${String(year).slice(2)}-${String(n).padStart(6, '0')}`;
}

/** Tra mã đối tượng → id; mã không có trong danh mục thì báo lỗi rõ. */
async function resolvePartners(trx: Db, tenantId: string, codes: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(codes.filter(Boolean))];
  if (!unique.length) return new Map();
  const rows = await trx.selectFrom('partners').select(['id', 'code']).where('tenant_id', '=', tenantId).where('code', 'in', unique).execute();
  const map = new Map(rows.map((r) => [r.code, r.id]));
  const missing = unique.filter((c) => !map.has(c));
  if (missing.length) throw Errors.validation(`Mã đối tượng này không tồn tại: ${missing.join(', ')}`);
  return map;
}

/** Phiếu mới không dùng đối tượng đã khoá (sửa phiếu cũ thì vẫn được, để chữa sổ). */
async function assertActivePartners(trx: Db, tenantId: string, codes: string[]): Promise<void> {
  const unique = [...new Set(codes.filter(Boolean))];
  if (!unique.length) return;
  const locked = await trx.selectFrom('partners').select('code').where('tenant_id', '=', tenantId).where('code', 'in', unique).where('is_active', '=', false).execute();
  if (locked.length) throw Errors.validation(`Đối tượng đã khoá, không dùng cho phiếu mới: ${locked.map((p) => p.code).join(', ')}`);
}

async function branchIdOf(trx: Db, tenantId: string, code: string): Promise<string> {
  const row = await trx.selectFrom('branches').select(['id', 'is_active']).where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  if (!row) throw Errors.validation(`Chi nhánh ${code} chưa khai báo trong danh mục`);
  if (!row.is_active) throw Errors.validation(`Chi nhánh ${code} đã ngừng sử dụng`);
  return row.id;
}

/** Nạp các danh mục cần để kiểm tra và dựng dòng. */
async function loadContext(trx: Db, tenantId: string, doc: ManualDoc): Promise<BuildContext> {
  let accounts = await accountRepository.mapByCode(trx, tenantId);
  // [2026-12-14 03:00 PM Nguyễn Văn Thủy] TDCT — công tắc theo dõi chi tiết tắt: không bắt chiều chi tiết khi ghi sổ (đối tượng công nợ giữ nguyên)
  if (!(await theoDoiChiTietBat(trx, tenantId))) accounts = new Map([...accounts].map(([k, a]) => [k, tatChiTietDong(a)]));
  const partners = await resolvePartners(trx, tenantId, doc.partnerCodes);
  const dimRows = await trx.selectFrom('dimensions').select(['kind', 'code']).where('tenant_id', '=', tenantId).where('is_active', '=', true).execute();
  const taxRows = await trx.selectFrom('tax_codes').selectAll().where('tenant_id', '=', tenantId).where('is_active', '=', true).execute();
  const taxDefaultRows = await trx.selectFrom('posting_defaults').select(['key', 'account_code']).where('tenant_id', '=', tenantId)
    .where('key', 'in', ['tax_input', 'tax_output', 'tax_input_fixed_asset']).execute();
  const reasonRows = doc.reasonCode ? await trx.selectFrom('posting_reasons').select('code').where('tenant_id', '=', tenantId).where('code', '=', doc.reasonCode).execute() : [];
  const dims: BuildContext['dims'] = { cost_item: new Set(), department: new Set(), contract: new Set(), employee: new Set(), case: new Set(), project: new Set(), capital_source: new Set(), tool_group: new Set(), usage_purpose: new Set(), cash_item: new Set(), contract_type: new Set() };
  for (const d of dimRows) dims[d.kind as DimensionKind]?.add(d.code);
  return {
    accounts,
    partners,
    dims,
    taxCodes: new Map(taxRows.map((t) => [t.code, { code: t.code, name: t.name, rate: Number(t.rate), direction: t.direction, accountCode: t.account_code, reportGroup: t.report_group, validFrom: t.valid_from, validTo: t.valid_to }])),
    reasons: new Set(reasonRows.map((r) => r.code)),
    taxDefaults: new Map(taxDefaultRows.map((d) => [d.key, d.account_code])),
  };
}

/** Ghi lại sổ hoá đơn của chứng từ: xoá bản cũ, thêm hoá đơn kê trên các dòng. */
async function saveTaxInvoices(trx: Db, auth: AuthContext, a: { docId: string; branchId: string; docNo: string; doc: ManualDoc; ctx: BuildContext }): Promise<void> {
  await trx.deleteFrom('tax_invoices').where('event_id', '=', a.docId).execute();
  if (!a.doc.taxInvoices) return;
  for (const inv of a.doc.taxInvoices(a.ctx)) {
    const row = await trx
      .insertInto('tax_invoices')
      .values({
        tenant_id: auth.tenantId, branch_id: a.branchId, direction: inv.direction, event_id: a.docId, doc_type: a.doc.docType, doc_no: a.docNo, doc_date: a.doc.docDate,
        invoice_no: inv.invoiceNo, invoice_serial: inv.serial, invoice_form: inv.form, invoice_date: inv.date, status: 'valid',
        partner_id: a.ctx.partners.get(a.doc.partnerCode ?? '') ?? null, buyer_name: inv.partnerName, buyer_tax_code: inv.partnerTaxCode, buyer_address: '',
        total_before_tax: inv.amount, total_tax: inv.tax, sign: 1,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx
      .insertInto('tax_invoice_lines')
      .values({ tax_invoice_id: row.id, line_no: 1, sku: '', name: inv.description, unit: '', qty: 0, amount_before_tax: inv.amount, tax_code: inv.taxCode, tax_rate: inv.rate, report_group: inv.reportGroup, tax_amount: inv.tax })
      .execute();
  }
}

/** Ghi bút toán của chứng từ vào sổ kế toán. */
async function postEntries(trx: Db, auth: AuthContext, a: { docId: string; version: number; branchId: string; docNo: string; doc: ManualDoc }): Promise<string[]> {
  const { doc } = a;
  const ctx = await loadContext(trx, auth.tenantId, doc);
  const { accounts, partners } = ctx;
  const lines = doc.buildLines(ctx);
  await saveTaxInvoices(trx, auth, { docId: a.docId, branchId: a.branchId, docNo: a.docNo, doc, ctx });
  await applyTaxFlags(trx, a.docId);
  const posted = await eventStore.post(
    trx,
    auth,
    { id: a.docId, version: a.version },
    {
      branchId: a.branchId,
      docType: doc.docType as DocType,
      docNo: a.docNo,
      invoiceNo: null,
      docDate: doc.docDate,
      postingDate: doc.docDate,
      partnerId: partners.get(doc.partnerCode ?? '') ?? null,
      reasonCode: doc.reasonCode ?? null,
      description: doc.description,
      lines,
    },
    accounts,
  );
  return [posted.id];
}

/**
 * Không cho lập chứng từ có ngày sau cuối tháng hiện tại, trừ khi kỳ kế toán của tháng đó đã được khai
 * (kế toán chủ động mở kỳ trước để lập chứng từ cho tháng sau).
 */
export async function assertNotFutureDate(trx: Db, tenantId: string, docDate: string) {
  const now = new Date();
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const limit = `${endOfMonth.getFullYear()}-${String(endOfMonth.getMonth() + 1).padStart(2, '0')}-${String(endOfMonth.getDate()).padStart(2, '0')}`;
  if (docDate <= limit) return;
  const [y, m] = docDate.split('-').map(Number) as [number, number];
  const period = await trx.selectFrom('fiscal_periods').select('id').where('tenant_id', '=', tenantId).where('year', '=', y).where('month', '=', m).executeTakeFirst();
  if (!period) throw Errors.validation(`Ngày chứng từ ${docDate.split('-').reverse().join('/')} sau cuối tháng hiện tại. Muốn lập chứng từ cho tháng sau, hãy khai kỳ kế toán của tháng đó trước (Đóng / mở kỳ kế toán, tab Danh sách kỳ).`);
}

/** Lập chứng từ mới và ghi sổ ngay. */
async function createManual(auth: AuthContext, doc: ManualDoc) {
  return db.transaction().execute((trx) => createManualIn(trx, auth, doc));
}

/** Lập chứng từ trong giao dịch có sẵn (bút toán lặp: ghi kỳ đã sinh cùng giao dịch). */
async function createManualIn(trx: Db, auth: AuthContext, doc: ManualDoc) {
  const ev = await insertManual(trx, auth, doc);
  const entryIds = await postManual(trx, auth, ev, doc);
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: `${doc.docType}.create`, objectType: 'source_document', objectId: ev.docKey, after: { total: doc.total } });
  return { id: ev.id, docKey: ev.docKey, docNo: ev.docNo, version: 1, entryIds };
}

type ManualEvent = { id: string; docKey: string; docNo: string; branchId: string; version: number };

/** Kiểm ngày, cấp số, lưu sự việc phiên bản 1 (trạng thái mặc định `pending`, chưa bút toán). */
async function insertManual(trx: Db, auth: AuthContext, doc: ManualDoc): Promise<ManualEvent> {
  await assertNotFutureDate(trx, auth.tenantId, doc.docDate);
  await assertDateRules(trx, auth, 'lập', [doc.docDate]);
  const branchId = await branchIdOf(trx, auth.tenantId, doc.branchCode);
  const docNo = doc.docNo || (await nextDocNo(trx, auth.tenantId, doc.docType, Number(doc.docDate.slice(0, 4))));
  const docKey = `manual:${doc.docType}:${docNo}`;
  if (await documentRepository.findByKey(trx, auth.tenantId, docKey)) throw Errors.conflict(`Số phiếu ${docNo} đã tồn tại. Để trống ô số phiếu để hệ thống tự sinh số mới.`);

  await assertActivePartners(trx, auth.tenantId, doc.partnerCodes);
  const partners = await resolvePartners(trx, auth.tenantId, [doc.partnerCode ?? '']);
  const created = await documentRepository.insert(trx, {
    tenant_id: auth.tenantId,
    source_system: 'manual',
    created_by: auth.actor,
    doc_key: docKey,
    version: 1,
    doc_type: doc.docType,
    branch_id: branchId,
    doc_no: docNo,
    doc_date: doc.docDate,
    partner_id: partners.get(doc.partnerCode ?? '') ?? null,
    invoice_no: null,
    total: doc.total,
    payload: JSON.stringify({ ...doc.payload, docNo }),
  });
  return { id: created.id, docKey, docNo, branchId, version: 1 };
}

// [2026-12-15 12:20 AM Nguyễn Văn Thủy] QUY — chứng từ đích ghi sổ lại (bỏ ghi sổ → ghi sổ ở Mua / Bán) thì khoản công nợ đổi mã: phiếu tiền
//   tìm lại khoản theo số chứng từ đã chọn trên dòng (settleDocNo) + tài khoản của dòng, khoản còn hiệu lực mới nhất (đóng góp)
async function settleHienHanh(trx: Db, tenantId: string, eventId: string, doc: ManualDoc): Promise<{ debtItemId: string; amount: number }[]> {
  const lines = ((doc.payload as { lines?: { settleItemId?: string; settleDocNo?: string; debitAccount?: string; creditAccount?: string }[] }).lines) ?? [];
  const out: { debtItemId: string; amount: number }[] = [];
  for (const st of doc.settle ?? []) {
    const con = await trx.selectFrom('debt_items').select('id').where('tenant_id', '=', tenantId).where('id', '=', st.debtItemId).executeTakeFirst();
    if (con) { out.push(st); continue; }
    const dong = lines.find((l) => l.settleItemId === st.debtItemId);
    if (!dong?.settleDocNo) throw Errors.validation('Chứng từ công nợ mà phiếu này trả / thu đã bị bỏ ghi sổ hoặc đã xoá, nên không còn khoản để trừ. Ghi sổ lại chứng từ đó, hoặc bấm Sửa → Tìm chứng từ để chọn lại khoản còn nợ.');
    const tk = [dong.debitAccount, dong.creditAccount].filter((x): x is string => Boolean(x));
    const moi = await trx.selectFrom('debt_items').select('id').where('tenant_id', '=', tenantId).where('doc_no', '=', dong.settleDocNo)
      .where('event_id', '!=', eventId).$if(tk.length > 0, (q) => q.where('account_code', 'in', tk)).orderBy('updated_at', 'desc').executeTakeFirst();
    if (!moi) throw Errors.validation(`Chứng từ ${dong.settleDocNo} mà phiếu này trả / thu đang chưa ghi sổ (hoặc đã xoá), nên không còn khoản công nợ để trừ. Ghi sổ lại ${dong.settleDocNo} trước, hoặc bấm Sửa → Tìm chứng từ để chọn khoản khác.`);
    out.push({ debtItemId: moi.id, amount: st.amount });
  }
  return out;
}

/** Ghi sổ phiên bản đang lưu của chứng từ (lập mới hoặc duyệt nháp): bút toán, đối trừ công nợ, chứng từ nguồn, posted_version. */
async function postManual(trx: Db, auth: AuthContext, ev: ManualEvent, doc: ManualDoc): Promise<string[]> {
  const entryIds = await postEntries(trx, auth, { docId: ev.id, version: ev.version, branchId: ev.branchId, docNo: ev.docNo, doc });
  if (doc.settle?.length) await settleFromEvent(trx, auth.tenantId, ev.id, await settleHienHanh(trx, auth.tenantId, ev.id, doc), auth.actorName);
  const sourceDocKey = (doc.payload as { sourceDocKey?: string }).sourceDocKey;
  if (sourceDocKey) {
    const res = await trx.updateTable('reference_documents').set({ status: 'used', used_event_id: ev.id, updated_at: new Date() }).where('tenant_id', '=', auth.tenantId).where('doc_key', '=', sourceDocKey).executeTakeFirst();
    if (!Number(res.numUpdatedRows)) throw Errors.validation(`Chứng từ nguồn ${sourceDocKey} không tồn tại`);
  }
  await eventStore.markPosted(trx, auth, { id: ev.id, version: ev.version, docKey: ev.docKey, docType: doc.docType, docNo: ev.docNo, entryIds, total: doc.total, action: 'post' });
  // [2026-12-06 10:00 PM Nguyễn Văn Thủy] VD — người duyệt (ghi sổ) vào sổ chứng từ chung qua cột approved_by (0211, docs/nghiep-vu/41) (đóng góp)
  await trx.updateTable('accounting_events').set({ approved_by: auth.actorName || auth.actor }).where('tenant_id', '=', auth.tenantId).where('id', '=', ev.id).execute();
  return entryIds;
}

/**
 * Lập phiếu NHÁP chờ duyệt (accounting.journal.post — PHASE-009 S009-2, Q009-1 phương án a): lưu sự việc `pending`, giữ số phiếu,
 * không bút toán, chưa đối trừ công nợ, chưa đánh dấu chứng từ nguồn. Tài khoản trên dòng chỉ là đề xuất: kế toán xem, sửa (update)
 * hoặc duyệt (approve) mới vào sổ.
 * preview: ghi sổ thử trong giao dịch (người gọi huỷ giao dịch) — trả đúng bút toán sẽ ghi khi duyệt.
 */
async function draftManualIn(trx: Db, auth: AuthContext, doc: ManualDoc, opts: { preview?: boolean } = {}) {
  const ev = await insertManual(trx, auth, doc);
  if (opts.preview) {
    const entryIds = await postManual(trx, auth, ev, doc);
    return { id: ev.id, docKey: ev.docKey, docNo: ev.docNo, version: 1, status: 'preview' as const, entryIds };
  }
  // Dựng dòng sổ cái (không ghi) để chặn sớm phiếu sai tài khoản / thiếu đối tượng — nháp hỏng không nằm chờ duyệt.
  doc.buildLines(await loadContext(trx, auth.tenantId, doc));
  await logPosting(trx, { tenantId: auth.tenantId, eventId: ev.id, docType: doc.docType, docNo: ev.docNo, version: 1, action: 'receive', total: doc.total, message: 'Phiếu nháp chờ duyệt', actor: auth.actor });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: `${doc.docType}.draft`, objectType: 'source_document', objectId: ev.docKey, after: { total: doc.total } });
  return { id: ev.id, docKey: ev.docKey, docNo: ev.docNo, version: 1, status: 'pending' as const, entryIds: [] as string[] };
}

/**
 * Duyệt phiếu nháp: ghi sổ đúng nội dung đã lưu qua eventStore. Gọi lại khi phiếu đã ghi → `approved: false` (idempotent).
 * Chỉ người dùng có quyền (action `ai: deny`): trợ lý AI không tự duyệt đề xuất của mình (STD-MCP-6).
 */
async function approveDraftIn(trx: Db, auth: AuthContext, id: string) {
  {
    const found = await documentRepository.findById(trx, auth.tenantId, id);
    if (!found) throw Errors.notFound('phiếu');
    const row = (await documentRepository.findByKeyForUpdate(trx, auth.tenantId, found.doc_key))!;
    if (row.source_system !== 'manual' || !isVoucherType(row.doc_type)) throw Errors.conflict('Chỉ duyệt được phiếu thu, chi, báo có, báo nợ, phiếu kế toán lập trong phần mềm');
    if (row.status === 'cancelled') throw Errors.conflict(`${row.doc_no}: phiếu đã huỷ`);
    const base = { id: row.id, docKey: row.doc_key, docNo: row.doc_no, version: row.version };
    if (row.status === 'posted' && row.posted_version === row.version) return { ...base, approved: false, entryIds: [] as string[] };
    if (row.posted_version !== null || row.cancel_requested_at) throw Errors.conflict(`${row.doc_no}: không phải phiếu nháp (đã ghi sổ hoặc đang chờ huỷ)`);
    const parsed = voucherInputSchema.safeParse(row.payload);
    // [2026-11-02 11:47 PM Johnny Chu - Chu Hoàng Anh] R-ERR — details của lỗi sai khuôn là mảng câu (zodIssueTexts) thay flatten() — web chỉ hiện details dạng mảng (apps/web/src/lib/api.ts errorText), trước đây người dùng không thấy trường nào sai
    if (!parsed.success) throw Errors.validation(`${row.doc_no}: nội dung phiếu nháp không đúng khuôn — mở phiếu sửa rồi lưu`, zodIssueTexts(parsed.error));
    const doc = fromVoucher(parsed.data);
    await assertNotFutureDate(trx, auth.tenantId, doc.docDate);
    await assertDateRules(trx, auth, 'lập', [doc.docDate]);
    await assertActivePartners(trx, auth.tenantId, doc.partnerCodes);
    const entryIds = await postManual(trx, auth, { ...base, branchId: row.branch_id }, doc);
    // [2026-11-10 10:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — S029-25 đợt 1 (RV-R1-11, DOCUMENT 1.4.0 §5.1, R-WF-17): người lập tự duyệt phiếu → ghi dấu, chưa chặn
    // Nháp do trợ lý AI đề xuất thay người dùng (bằng chứng accounting.journal.post có actor_kind = ai) rồi chính người đó duyệt là luồng chuẩn (STD-MCP-6), không phải tự duyệt.
    if (row.created_by && row.created_by === auth.actor) {
      const byAi = await trx.selectFrom('audit_logs').select('id').where('tenant_id', '=', auth.tenantId).where('action', '=', 'accounting.journal.post')
        .where('object_id', '=', row.doc_key).where('actor_kind', '=', 'ai').where('result_ok', '=', true).limit(1).executeTakeFirst();
      if (!byAi) noteSelfApproval({ objectType: 'accounting.journal', objectId: row.doc_key, verb: 'approve', from: 'pending', to: 'posted', createdBy: row.created_by });
    }
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: `${doc.docType}.approve`, objectType: 'source_document', objectId: row.doc_key, after: { total: doc.total, proposedBy: row.created_by } });
    return { ...base, approved: true, entryIds };
  }
}

/** Sửa chứng từ: đảo bút toán cũ (ghi số âm), ghi bút toán mới, tăng phiên bản. */
async function updateManual(auth: AuthContext, id: string, doc: ManualDoc) {
  return db.transaction().execute((trx) => updateManualIn(trx, auth, id, doc));
}

// [2026-11-03 02:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 2 (SC-ACT-1): bản *In chạy trong giao dịch của action core.voucher.update / core.opening-balance.update
async function updateManualIn(trx: Db, auth: AuthContext, id: string, doc: ManualDoc) {
  {
    const found = await documentRepository.findById(trx, auth.tenantId, id);
    if (!found) throw Errors.notFound('phiếu');
    const row = (await documentRepository.findByKeyForUpdate(trx, auth.tenantId, found.doc_key))!;
    if (row.source_system !== 'manual' || !isManualType(row.doc_type)) throw Errors.conflict('Chỉ sửa được phiếu nhập tay; chứng từ nhận từ hệ thống khác phải sửa ở nơi phát sinh');
    if (row.status === 'cancelled') throw Errors.conflict('Phiếu đã huỷ, không sửa được');
    assertCanModify(auth, row, 'sửa');
    if (row.doc_type !== doc.docType) throw Errors.validation('Không đổi được loại phiếu');
    if (doc.docNo && doc.docNo !== row.doc_no) throw Errors.validation('Không đổi được số phiếu');
    await assertNotFutureDate(trx, auth.tenantId, doc.docDate);
    await assertDateRules(trx, auth, 'sửa', [row.doc_date, doc.docDate]);

    const branchId = await branchIdOf(trx, auth.tenantId, doc.branchCode);
    const version = row.version + 1;
    await documentRepository.archiveVersion(trx, row.id, row.version, row.payload, row.received_at);
    const accounts = await accountRepository.mapByCode(trx, auth.tenantId);
    const reversed = await eventStore.reverseActive(trx, auth, row.id, accounts, `Sửa phiếu sang phiên bản ${version}`);
    const partners = await resolvePartners(trx, auth.tenantId, [doc.partnerCode ?? '']);
    await documentRepository.update(trx, row.id, {
      version,
      branch_id: branchId,
      doc_date: doc.docDate,
      partner_id: partners.get(doc.partnerCode ?? '') ?? null,
      total: doc.total,
      payload: JSON.stringify({ ...doc.payload, docNo: row.doc_no }),
      received_at: new Date(),
    });
    const entryIds = await postEntries(trx, auth, { docId: row.id, version, branchId, docNo: row.doc_no, doc });
    if (doc.settle) await settleFromEvent(trx, auth.tenantId, row.id, await settleHienHanh(trx, auth.tenantId, row.id, doc), auth.actorName);
    await eventStore.markPosted(trx, auth, { id: row.id, version, docKey: row.doc_key, docType: doc.docType, docNo: row.doc_no, entryIds, reversed, total: doc.total, action: 'repost' });
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: `${doc.docType}.update`, objectType: 'source_document', objectId: row.doc_key, after: { version, total: doc.total } });
    return { id: row.id, docKey: row.doc_key, docNo: row.doc_no, version, entryIds };
  }
}

// [2026-12-14 10:30 PM Nguyễn Văn Thủy] QUY — vòng đời phiếu tiền như chứng từ mua: Nháp ⇄ Ghi sổ ⇄ Bỏ ghi sổ ⇄ Xoá nháp (đóng góp)
//   saveDraft: lập / sửa phiếu NHÁP (chưa bút toán; sửa nháp không ghi sổ — khác update là sửa phiếu đã ghi: đảo + ghi lại);
//   unpost: Bỏ ghi sổ — đảo bút toán đang hiệu lực (công nợ đã đối trừ đi theo bút toán), gỡ sổ hoá đơn, trả chứng từ nguồn về "open",
//   phiếu về nháp (pending, posted_version = null) để sửa rồi Ghi sổ lại (approve), hoặc Xoá (documents/cancel khi còn nháp).
async function saveDraftIn(trx: Db, auth: AuthContext, id: string | undefined, input: VoucherInput) {
  const doc = fromVoucher(input);
  if (!id) return draftManualIn(trx, auth, doc);
  const found = await documentRepository.findById(trx, auth.tenantId, id);
  if (!found) throw Errors.notFound('phiếu');
  const row = (await documentRepository.findByKeyForUpdate(trx, auth.tenantId, found.doc_key))!;
  if (row.source_system !== 'manual' || !isVoucherType(row.doc_type)) throw Errors.conflict('Chỉ lưu nháp được phiếu thu, chi, báo có, báo nợ, phiếu kế toán lập trong phần mềm');
  if (row.status === 'cancelled') throw Errors.conflict(`${row.doc_no}: phiếu đã xoá`);
  if (row.posted_version !== null || row.status === 'posted') throw Errors.conflict(`${row.doc_no}: phiếu đã ghi sổ — Bỏ ghi sổ trước rồi mới sửa nháp`);
  assertCanModify(auth, row, 'sửa');
  if (row.doc_type !== doc.docType) throw Errors.validation('Không đổi được loại phiếu');
  await assertNotFutureDate(trx, auth.tenantId, doc.docDate);
  await assertDateRules(trx, auth, 'sửa', [row.doc_date, doc.docDate]);
  doc.buildLines(await loadContext(trx, auth.tenantId, doc));
  const branchId = await branchIdOf(trx, auth.tenantId, doc.branchCode);
  const partners = await resolvePartners(trx, auth.tenantId, [doc.partnerCode ?? '']);
  const version = row.version + 1;
  await documentRepository.archiveVersion(trx, row.id, row.version, row.payload, row.received_at);
  await documentRepository.update(trx, row.id, {
    version, branch_id: branchId, doc_date: doc.docDate, partner_id: partners.get(doc.partnerCode ?? '') ?? null, total: doc.total,
    payload: JSON.stringify({ ...doc.payload, docNo: row.doc_no }), received_at: new Date(), status: 'pending', error_message: null,
  });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: `${doc.docType}.draft`, objectType: 'source_document', objectId: row.doc_key, after: { version, total: doc.total } });
  return { id: row.id, docKey: row.doc_key, docNo: row.doc_no, version, status: 'pending' as const, entryIds: [] as string[] };
}

async function unpostVoucherIn(trx: Db, auth: AuthContext, id: string, reason: string) {
  const found = await documentRepository.findById(trx, auth.tenantId, id);
  if (!found) throw Errors.notFound('phiếu');
  const row = (await documentRepository.findByKeyForUpdate(trx, auth.tenantId, found.doc_key))!;
  if (row.source_system !== 'manual' || !isVoucherType(row.doc_type)) throw Errors.conflict('Chỉ bỏ ghi sổ được phiếu thu, chi, báo có, báo nợ, phiếu kế toán lập trong phần mềm');
  if (row.status === 'cancelled') throw Errors.conflict(`${row.doc_no}: phiếu đã xoá`);
  if (row.posted_version === null) return { id: row.id, docKey: row.doc_key, docNo: row.doc_no, version: row.version, reversed: 0 };
  assertCanModify(auth, row, 'sửa');
  await assertDateRules(trx, auth, 'sửa', [row.doc_date]);
  const accounts = await accountRepository.mapByCode(trx, auth.tenantId);
  const reversed = await eventStore.reverseActive(trx, auth, row.id, accounts, `Bỏ ghi sổ: ${reason}`);
  await taxInvoiceRepository.removeForDocument(trx, row.id);
  await trx.updateTable('reference_documents').set({ status: 'open', used_event_id: null, updated_at: new Date() }).where('tenant_id', '=', auth.tenantId).where('used_event_id', '=', row.id).execute();
  await documentRepository.update(trx, row.id, { status: 'pending', posted_at: null, posted_version: null, error_message: `Bỏ ghi sổ: ${reason}` });
  await trx.updateTable('accounting_events').set({ approved_by: '' }).where('tenant_id', '=', auth.tenantId).where('id', '=', row.id).execute();
  await logPosting(trx, { tenantId: auth.tenantId, eventId: row.id, docType: row.doc_type, docNo: row.doc_no, version: row.version, action: 'unpost', reversed, message: reason, actor: auth.actor });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: `${row.doc_type}.unpost`, objectType: 'source_document', objectId: row.doc_key, after: { reason, reversed } });
  return { id: row.id, docKey: row.doc_key, docNo: row.doc_no, version: row.version, reversed };
}

/** Tên gọi từng chiều phân tích trong thông báo lỗi và cờ tương ứng trên tài khoản. */
const DIM_RULES = [
  { field: 'costItem', kind: 'cost_item', flag: 'track_cost_item', label: 'khoản mục' },
  { field: 'department', kind: 'department', flag: 'track_department', label: 'bộ phận' },
  { field: 'contract', kind: 'contract', flag: 'track_contract', label: 'hợp đồng' },
  { field: 'employee', kind: 'employee', flag: 'track_employee', label: 'nhân viên' },
  { field: 'case', kind: 'case', flag: 'track_case', label: 'vụ việc' },
  { field: 'project', kind: 'project', flag: 'track_project', label: 'dự án' },
  { field: 'capitalSource', kind: 'capital_source', flag: 'track_capital_source', label: 'nguồn vốn' },
  { field: 'cashItem', kind: 'cash_item', flag: 'track_cash_item', label: 'mục thu/chi' },
] as const;

/**
 * Phiếu thu / chi / báo có / báo nợ / phiếu kế toán → chứng từ nhập tay.
 *
 * Mỗi dòng phiếu sinh một cặp Nợ/Có theo số tiền CHƯA thuế. Dòng có thuế sinh thêm một cặp thuế:
 *   thuế đầu vào: Nợ TK thuế (133…) / Có TK Có của dòng     (chi tiền mua dịch vụ có hoá đơn)
 *   thuế đầu ra : Nợ TK Nợ của dòng / Có TK thuế (3331…)    (thu tiền có xuất hoá đơn)
 */
function fromVoucher(input: VoucherInput): ManualDoc {
  const rule = VOUCHER_MONEY[input.docType];
  return {
    docType: input.docType,
    branchCode: input.branchCode,
    docDate: input.docDate,
    docNo: input.docNo,
    description: input.description,
    partnerCode: input.partnerCode,
    reasonCode: input.reasonCode || undefined,
    // Dòng chiết khấu thanh toán không phải tiền chi / thu: không cộng vào tổng phiếu.
    total: fromCents(input.lines.reduce((s, l) => s + (l.paymentDiscount ? 0 : toCents(l.amount) + toCents(l.taxAmount ?? 0)), 0)),
    payload: input,
    settle: input.settle,
    partnerCodes: [input.partnerCode ?? '', ...input.lines.flatMap((l) => [l.partnerCode ?? '', l.creditPartnerCode ?? ''])],
    buildLines({ accounts, partners, dims, taxCodes, reasons, taxDefaults }) {
      const problems: string[] = [];
      if (input.reasonCode && !reasons.has(input.reasonCode)) problems.push(`Lý do "${input.reasonCode}" không tồn tại`);
      const lines: DraftLine[] = [];
      let pairNo = 0;
      input.lines.forEach((l, i) => {
        const row = `Dòng ${i + 1}`;
        if (l.debitAccount === l.creditAccount) problems.push(`${row}: tài khoản Nợ và Có trùng nhau`);
        // [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — dòng chiết khấu thanh toán (gắn khoản công nợ) không qua TK tiền (đóng góp)
        if (l.paymentDiscount && !l.settleItemId) problems.push(`${row}: dòng chiết khấu thanh toán phải gắn chứng từ công nợ được chiết khấu`);
        if (rule && !l.paymentDiscount && !isMoneyAccountFor(input.docType, rule.side === 'debit' ? l.debitAccount : l.creditAccount)) problems.push(`${row}: ${rule.label}`);

        // Chiều phân tích: mã phải có trong danh mục; tài khoản bật theo dõi chiều nào thì chiều đó bắt buộc
        // (với điều kiện đơn vị đã khai danh mục của chiều đó).
        const lineDims: Record<string, string> = {};
        for (const r of DIM_RULES) {
          // Dòng chưa chọn nhân viên: lấy nhân viên ở đầu phiếu.
          const code = r.field === 'employee' ? l.employee || input.employeeCode : l[r.field];
          if (code) {
            if (!dims[r.kind].has(code)) problems.push(`${row}: mã ${r.label} "${code}" không có trong danh mục`);
            lineDims[r.field] = code;
          }
        }
        // [2026-12-03 05:00 PM Nguyễn Văn Thủy] HD — chiều bắt buộc theo MỨC RÀNG BUỘC của tài khoản (bắt buộc / ít nhất một trong nhóm / không bắt buộc),
        // quy tắc dùng chung ở @ketoan/contracts (chi-tiet-tai-khoan) — màn nhập kiểm cùng một hàm. Chiều đơn vị chưa khai danh mục thì chưa chặn (đóng góp)
        const thieuDong = kiemChiTietDong([accounts.get(l.debitAccount), accounts.get(l.creditAccount)] as unknown as TaiKhoanChiTiet[],
          (k) => Boolean(lineDims[k]), (k) => dims[CHIEU_CHI_TIET.find((c) => c.key === k)!.kind].size > 0);
        for (const t of thieuDong) for (const cau of cauBaoThieu(t)) problems.push(`${row}: ${cau}`);
        if (l.cashflowCode) lineDims.cashflow = l.cashflowCode;

        const partnerId = partners.get(l.partnerCode || input.partnerCode || '') ?? null;
        const creditPartnerId = l.creditPartnerCode ? partners.get(l.creditPartnerCode) ?? null : partnerId;
        const description = l.description || input.description;
        const side = (accountCode: string, debit: number, credit: number, part: DraftLine['part'], taxCode: string | null): DraftLine => ({
          accountCode, debit, credit, pairNo, part, taxCode, description,
          partnerId: tracksPartner(accounts.get(accountCode)) ? (credit > 0 ? creditPartnerId : partnerId) : null,
          dims: lineDims,
        });
        pairNo += 1;
        lines.push(side(l.debitAccount, l.amount, 0, 'other', l.taxCode ?? null), side(l.creditAccount, 0, l.amount, 'other', l.taxCode ?? null));

        // Thuế GTGT của dòng.
        const taxAmount = l.taxAmount ?? 0;
        if (taxAmount > 0 && !l.taxCode) problems.push(`${row}: bạn chưa chọn loại thuế.`);
        if (l.taxCode) {
          const tax = taxCodes.get(l.taxCode);
          if (!tax) problems.push(`${row}: loại thuế "${l.taxCode}" không có trong danh mục`);
          else {
            if (tax.validTo && input.docDate > tax.validTo) problems.push(`${row}: loại thuế ${l.taxCode} hết hiệu lực sau ngày ${vnDate(tax.validTo)} — chọn lại loại thuế`);
            if (tax.validFrom && input.docDate < tax.validFrom) problems.push(`${row}: loại thuế ${l.taxCode} chỉ có hiệu lực từ ngày ${vnDate(tax.validFrom)}`);
          }
          if (tax && taxAmount > 0) {
            // [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — TK thuế kế toán chọn trên dòng thắng TK của loại thuế (đóng góp)
            const t0 = taxOfLine(tax, l, taxDefaults);
            const t = l.taxAccount ? { ...t0, account: l.taxAccount } : t0;
            if (!t.account) problems.push(`${row}: chưa đặt tài khoản thuế GTGT ${t.direction === 'input' ? 'đầu vào' : 'đầu ra'} ở Quy tắc hạch toán (ACC41)`);
            else {
              pairNo += 1;
              if (t.direction === 'input') lines.push(side(t.account, taxAmount, 0, 'tax', l.taxCode), side(l.creditAccount, 0, taxAmount, 'tax', l.taxCode));
              else lines.push(side(l.debitAccount, taxAmount, 0, 'tax', l.taxCode), side(t.account, 0, taxAmount, 'tax', l.taxCode));
            }
          }
        }
      });
      if (problems.length) throw Errors.validation('Phiếu chưa hợp lệ', problems);
      return lines;
    },
    // Mỗi dòng có loại thuế và số hoá đơn là một hoá đơn trên bảng kê (đầu vào hoặc đầu ra theo loại thuế).
    taxInvoices({ taxCodes, taxDefaults }) {
      return input.lines
        .filter((l) => l.taxCode && l.invoiceNo && taxCodes.has(l.taxCode))
        .map((l) => {
          const tax = taxCodes.get(l.taxCode!)!;
          return {
            direction: taxOfLine(tax, l, taxDefaults).direction,
            invoiceNo: l.invoiceNo!,
            serial: l.invoiceSerial ?? '',
            form: l.invoiceForm ?? '',
            date: l.invoiceDate ?? input.docDate,
            partnerName: l.invoicePartnerName || input.counterparty || '',
            partnerTaxCode: l.invoicePartnerTaxCode ?? '',
            description: l.description || input.description,
            amount: l.amount,
            tax: l.taxAmount ?? 0,
            taxCode: tax.code,
            rate: tax.rate,
            reportGroup: tax.reportGroup,
          };
        });
    },
  };
}

/** TK trung gian nhận phần lệch Nợ / Có của phiếu số dư đầu kỳ (nhập đủ mọi chi nhánh thì tự về 0). */
export const TK_TRUNG_GIAN_SO_DU = '999';
/** TK nhận phần lệch: chỉ TK trung gian 9xx (trừ 911); bỏ trống = 999. TK thật (1111, 4211…) bị từ chối — gác cổng cả khi gọi API trực tiếp. */
function tkCanDoi(input: OpeningInput): string {
  const b = input.balancingAccount?.trim() || TK_TRUNG_GIAN_SO_DU;
  if (!/^9/.test(b) || b.startsWith('911')) {
    throw Errors.validation(`Không dùng tài khoản ${b} để cân đối số dư đầu kỳ: phần lệch Nợ / Có tự ghi vào tài khoản trung gian ${TK_TRUNG_GIAN_SO_DU} (nhập đủ mọi chi nhánh thì tự về 0). Số dư thật của tài khoản nào thì nhập đúng dòng tài khoản đó.`);
  }
  return b;
}
/** Phiếu số dư lệch Nợ / Có mà chưa có TK trung gian 999: tạo một lần (tài khoản chi tiết, dư hai bên). */
async function damBaoTkTrungGian(trx: Db, tenantId: string, input: OpeningInput) {
  const no = input.lines.reduce((t, l) => t + toCents(l.debit), 0), co = input.lines.reduce((t, l) => t + toCents(l.credit), 0);
  if (no === co) return;
  const b = tkCanDoi(input);
  if (await accountRepository.findByCode(trx, tenantId, b)) return;
  await trx.insertInto('accounts').values({ tenant_id: tenantId, code: b, name: 'Chênh lệch số dư đầu kỳ (trung gian — nhập đủ chi nhánh thì về 0)', level: 1, normal_side: 'both', is_posting: true } as never)
    .onConflict((oc) => oc.columns(['tenant_id', 'code']).doNothing()).execute();
}
/** Số dư đầu kỳ → chứng từ nhập tay: mỗi dòng một bên; chênh lệch (nếu có) vào TK trung gian 999. */
function fromOpening(input: OpeningInput): ManualDoc {
  const debit = input.lines.reduce((s, l) => s + toCents(l.debit), 0);
  const credit = input.lines.reduce((s, l) => s + toCents(l.credit), 0);
  return {
    docType: 'opening',
    branchCode: input.branchCode,
    docDate: input.docDate,
    docNo: input.docNo,
    description: input.description || 'Số dư đầu kỳ',
    total: fromCents(Math.max(debit, credit)),
    payload: input,
    partnerCodes: input.lines.map((l) => l.partnerCode ?? ''),
    buildLines({ accounts, partners }) {
      // Doanh thu, chi phí (loại 5–8) và 911 không có số dư đầu kỳ: lãi lỗ luỹ kế trước khi dùng phần mềm nhập vào 4212.
      const profitLoss = [...new Set([...input.lines.map((l) => l.accountCode), input.balancingAccount ?? ''].filter(isProfitLossAccount))];
      if (profitLoss.length) {
        throw Errors.validation(`Tài khoản ${profitLoss.join(', ')} là doanh thu, chi phí hoặc xác định kết quả, không có số dư đầu kỳ. Lãi, lỗ luỹ kế trước ngày bắt đầu dùng phần mềm nhập vào 4212 (lợi nhuận năm nay) hoặc 4211 (năm trước).`, profitLoss);
      }
      // [2026-11-26 07:40 PM Nguyễn Văn Thủy] SO-DU — tiền mặt, tiền gửi, tiền đang chuyển (111, 112, 113) chỉ có số dư Nợ; TK theo dõi
      // đối tượng (131, 331, 141, 334…) phải ghi mã đối tượng có trong danh mục — trước đây thiếu mã thì số dư mất đối tượng, sổ công nợ không thấy (đóng góp)
      const soAm = input.lines.filter((l) => /^11[123]/.test(l.accountCode) && toCents(l.credit) > 0).map((l) => l.accountCode);
      if (soAm.length) {
        throw Errors.validation(`Tài khoản ${[...new Set(soAm)].join(', ')} là tiền (111 tiền mặt, 112 tiền gửi, 113 tiền đang chuyển): chỉ có số dư Nợ (số tiền đang có), không nhập Dư Có. Thấu chi ngân hàng ghi ở 341 (vay).`);
      }
      const thieuDT = input.lines.filter((l) => tracksPartner(accounts.get(l.accountCode)) && !(l.partnerCode ?? '').trim()).map((l) => l.accountCode);
      if (thieuDT.length) {
        throw Errors.validation(`Tài khoản ${[...new Set(thieuDT)].join(', ')} theo dõi theo đối tượng (khách hàng, nhà cung cấp, nhân viên): mỗi dòng cần Mã đối tượng để sổ công nợ có số dư đầu kỳ của từng đối tượng.`);
      }
      const saiDT = input.lines.filter((l) => (l.partnerCode ?? '').trim() && tracksPartner(accounts.get(l.accountCode)) && !partners.get(l.partnerCode!.trim())).map((l) => l.partnerCode!.trim());
      if (saiDT.length) {
        throw Errors.validation(`Mã đối tượng ${[...new Set(saiDT)].join(', ')} chưa có trong danh mục khách hàng / nhà cung cấp / nhân viên — khai báo đối tượng trước rồi nhập số dư.`);
      }
      const diff = debit - credit;
      // [2026-11-27 10:30 AM Nguyễn Văn Thủy] SO-DU — phần lệch Nợ / Có của phiếu (nhập riêng từng chi nhánh) LUÔN vào TK trung gian 9xx
      // (mặc định 999, tự tạo nếu chưa có); KHÔNG cho chọn TK thật — trước để người dùng chọn 1111 làm TK cân đối, tiền mặt bị ghi bên Có (đóng góp)
      const bal = tkCanDoi(input);
      if (diff !== 0 && !accounts.get(bal)) throw Errors.validation(`Chưa có tài khoản trung gian ${bal} để ghi phần lệch số dư đầu kỳ — thêm ở Danh mục tài khoản`);
      // Mỗi dòng một số cặp riêng: số dư đầu không có tài khoản đối ứng.
      const lines: DraftLine[] = input.lines.map((l, i) => ({
        accountCode: l.accountCode,
        debit: l.debit,
        credit: l.credit,
        pairNo: i + 1,
        part: 'other' as const,
        partnerId: tracksPartner(accounts.get(l.accountCode)) ? partners.get(l.partnerCode ?? '') ?? null : null,
        description: 'Số dư đầu kỳ',
      }));
      if (diff !== 0) {
        lines.push({ accountCode: bal, debit: diff < 0 ? fromCents(-diff) : 0, credit: diff > 0 ? fromCents(diff) : 0, pairNo: lines.length + 1, part: 'other', description: 'Cân đối số dư đầu kỳ' });
      }
      return lines;
    },
  };
}

export const voucherService = {
  create: (auth: AuthContext, input: VoucherInput) => createManual(auth, fromVoucher(input)),
  createIn: (trx: Db, auth: AuthContext, input: VoucherInput) => createManualIn(trx, auth, fromVoucher(input)),
  update: (auth: AuthContext, id: string, input: VoucherInput) => updateManual(auth, id, fromVoucher(input)),
  updateIn: (trx: Db, auth: AuthContext, id: string, input: VoucherInput) => updateManualIn(trx, auth, id, fromVoucher(input)),
  /** Phiếu nháp chờ duyệt (PHASE-009 S009-2). */
  draftIn: (trx: Db, auth: AuthContext, input: VoucherInput, opts: { preview?: boolean } = {}) => draftManualIn(trx, auth, fromVoucher(input), opts),
  approveIn: approveDraftIn,
  /** [2026-12-14 10:30 PM Nguyễn Văn Thủy] QUY — lưu / sửa nháp; bỏ ghi sổ về nháp (đóng góp) */
  saveDraftIn,
  unpostIn: unpostVoucherIn,
  approve: (auth: AuthContext, id: string) => db.transaction().execute((trx) => approveDraftIn(trx, auth, id)),
  createOpening: (auth: AuthContext, input: OpeningInput) => db.transaction().execute(async (trx) => { await damBaoTkTrungGian(trx, auth.tenantId, input); return createManualIn(trx, auth, fromOpening(input)); }),
  updateOpening: (auth: AuthContext, id: string, input: OpeningInput) => db.transaction().execute(async (trx) => { await damBaoTkTrungGian(trx, auth.tenantId, input); return updateManualIn(trx, auth, id, fromOpening(input)); }),
  createOpeningIn: async (trx: Db, auth: AuthContext, input: OpeningInput) => { await damBaoTkTrungGian(trx, auth.tenantId, input); return createManualIn(trx, auth, fromOpening(input)); },
  updateOpeningIn: async (trx: Db, auth: AuthContext, id: string, input: OpeningInput) => { await damBaoTkTrungGian(trx, auth.tenantId, input); return updateManualIn(trx, auth, id, fromOpening(input)); },
};
