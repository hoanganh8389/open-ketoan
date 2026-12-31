// @bizcity-layer D modules/mua-hang
/**
 * PHÂN TÍCH một chứng từ mua hàng bằng SỐ LIỆU THẬT: bộ máy tính dùng chung ('@bizcity/mua-hang-domain') + dữ liệu sổ.
 *   - Nợ NCC hiện tại   = công nợ theo chứng từ trên tài khoản 331* tới ngày phiếu (debt_items: ghi Có − ghi Nợ).
 *   - Đang chờ          = phiếu mua chờ duyệt + đơn đặt đã duyệt chưa nhận hàng.
 *   - Nợ nhãn tại CN    = số dư đầu khai ở cài đặt + phần CHƯA TRẢ của các phiếu nhập đã duyệt của nhãn tại chi nhánh.
 *   - Lịch sử giá       = phiếu nhập của phân hệ + hàng nhập mua từ nguồn khác (biến động kho loại purchase).
 *   - Ứng trước         = phần chưa đối trừ của phiếu ứng trước gắn cùng đơn đặt.
 *   - Tài khoản         = tài khoản thật của đơn vị (cài đặt mua hàng, không khai thì chọn theo hệ thống tài khoản).
 */
import { writeTenantSection } from '@bizcity/platform/core/settings';
import { mucDichTheoNhom } from '../../modules/catalog/muc-dich-nhom.js';
import { sql } from 'kysely';
import {
  ACC, brandMix, brandShare, checkDoc, codeSwaps, computeDoc, creditStatus, docBrand, fefoCheck, findPolicy, termFromRule, orderProgress, postingFor, ratioIn, receiptsOfOrder, scheduleStatus, type OrderLineProgress,
  type Accounts, type Check, type CreditStatus, type ProductUnit, type SupplierProduct, type DocCalc, type Entry, type PDoc, type Policy, type PriceRow, type Product, deliveryBranches, invoicesOf, invoiceQtyBySku, invoiceGrossBySku,
  TAX_RATE, ngayCT, coDongDichVu, activationOf, activationResult, activationText, contractAppliesDoc, periodRange, scopeBranches, layHanMucTuan, chuaDuyet, khongGanHang, type RuleHanMucNhan } from '@bizcity/mua-hang-domain';
import { toNumber, type Db } from '../../db/client.js';
import { FREEZE_KINDS, FREEZE_VERSION, freezeOf, listPolicies, noDueDate, receiptsWithSku, toDoc, type StoredDoc } from './store.js';
import { listSupplierProducts, unitsOf } from './gia-mua.js';
import { invoiceCheck, invoiceQtyForReceipt } from './hoa-don.js';
// [2026-11-05 01:50 PM Nguyễn Văn Thủy] PHASE-026 — S026-21: sổ kho theo mã hiện hành (đóng góp)
import { theoMa } from './ma-hien-hanh.js';
import { checkWarehouseFor } from '../../modules/warehouses/warehouse-types.js';
import { branchTree, ownerOf } from './cay-don-vi.js';
import { applyControls, contractScopeIssues, contractTermsAt, controlsOf, internalPartners, withApplicationTerms, type ControlLevel, type ControlRule } from './kiem-soat-hop-dong.js';
import { isObligationDoc } from './hop-dong.js';

/** [2026-11-13 12:00 AM Nguyễn Văn Thủy] Loại phiếu mua → nghiệp vụ dùng kho (Danh mục → Loại kho) (đóng góp) */
export const WAREHOUSE_OP_OF: Record<string, string> = { receipt: 'purchase_in', return: 'purchase_return_out', gift_in: 'gift_in', gift_out: 'gift_out' };

export interface PurchaseSettings { holidays: string[]; brandOpening: Record<string, Record<string, number>>; warnDays: number; /** Đơn giá lệch quá % này so với giá NCC / lần nhập trước thì cảnh báo (một mức cho cả đơn vị). */ priceWarnPct: number;
  /** Phiếu nhập mua bắt buộc lập từ đơn đặt đã duyệt (bật: chặn duyệt phiếu nhập không theo đơn; tắt: chỉ cảnh báo). */
  requireOrder: boolean;
  /** [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6 tài liệu 30: mọi phiếu mua mới phải theo hợp đồng (hợp đồng khung hoặc hồ sơ mua lẻ); phiếu cũ không hợp đồng giữ nguyên (đóng góp) */
  requireContract?: boolean;
  /** [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1: hợp đồng giá trị từ ngưỡng này trở lên chỉ chủ đơn vị duyệt (0 = không áp) (đóng góp) */
  contractOwnerApproveFrom?: number;
  /** [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.3: mức kiểm soát từng quy tắc nội bộ (off / warn / block) (đóng góp) */
  controls?: Record<ControlRule, ControlLevel>;
  /** [2026-11-13 12:00 AM Nguyễn Văn Thủy] Chặn duyệt phiếu nhập nhận nhiều hơn phần còn lại của đơn đặt / mã ngoài đơn (tắt: chỉ cảnh báo) (đóng góp) */
  blockOverOrder?: boolean;
  /** Đuôi mã biến thể tách riêng khi phân tích đặt hàng (MH26) — lưu riêng qua /purchase/variants, MH12 lưu giữ nguyên. */
  variantSeparate?: string[];
  /** [2026-11-23 12:00 AM Nguyễn Văn Thủy] MST người mua nhận hoá đơn đầu vào (MH22, mst-nhan-hoa-don.ts) — lưu riêng ở MH22, MH12 lưu giữ nguyên (đóng góp) */
  invoiceBuyerTaxCodes?: string[];
  /** [2026-12-09 07:30 AM Nguyễn Văn Thủy] MH — chế độ NHẬP MUA TRỰC TIẾP: phiếu nhập không bắt hợp đồng, đơn đặt, lý do nhập ngoài đơn (đơn vị mua lẻ, không qua quy trình đặt hàng); bật / tắt ngay ở phiếu nhập (đóng góp) */
  simpleReceipt?: boolean;
  /** [2026-12-11 Nguyễn Văn Thủy] HOADONZ — đơn vị có chờ hoá đơn đầu vào nhận sau (tắt: phiếu nhập chỉ có / không hoá đơn ngay lúc nhập, ẩn "Nhận hoá đơn sau") (đóng góp) */
  invoiceLater?: boolean;
  /** Đơn vị dùng bảng kê thay hoá đơn (tắt: ẩn "Kèm bảng kê") */
  invoiceList?: boolean;
  /** Xuất kho chuyển kho kiêm phiếu xuất kho kiêm vận chuyển nội bộ điện tử gửi thuế (khai trước, xử lý sau) */
  transferEInvoice?: boolean;
  /** [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — duyệt nhiều cấp theo QT.KS.02 (duyet-nhieu-cap.ts): bật từng bước, ngưỡng GĐCN, vai trò nền từng bước — lưu riêng, MH12 lưu giữ nguyên (đóng góp) */
  approval?: unknown }

export async function loadSettings(trx: Db, tenantId: string): Promise<PurchaseSettings> {
  const t = await trx.selectFrom('tenants').select('settings').where('id', '=', tenantId).executeTakeFirst();
  const p = ((t?.settings ?? {}) as Record<string, any>).purchase ?? {};
  return { holidays: p.holidays ?? [], brandOpening: p.brandOpening ?? {}, warnDays: Number(p.warnDays ?? 3), priceWarnPct: Number(p.priceWarnPct ?? 2), requireOrder: Boolean(p.requireOrder), blockOverOrder: Boolean(p.blockOverOrder), requireContract: Boolean(p.requireContract), contractOwnerApproveFrom: Number(p.contractOwnerApproveFrom ?? 0) || 0, controls: controlsOf(p), ...(Array.isArray(p.variantSeparate) ? { variantSeparate: p.variantSeparate } : {}),
    ...(Array.isArray(p.invoiceBuyerTaxCodes) ? { invoiceBuyerTaxCodes: p.invoiceBuyerTaxCodes.map(String) } : {}), ...(p.simpleReceipt ? { simpleReceipt: true } : {}),
    invoiceLater: p.invoiceLater !== false, invoiceList: p.invoiceList !== false, transferEInvoice: Boolean(p.transferEInvoice), ...(p.approval ? { approval: p.approval } : {}) };
}

// [2026-11-03 12:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W5 (SC-MOD-2): ghi qua writeTenantSection của Platform
export async function saveSettings(trx: Db, tenantId: string, s: PurchaseSettings): Promise<void> {
  // [2026-11-23 12:00 AM Nguyễn Văn Thủy] MH12 không gửi danh sách MST nhận hoá đơn (MH22 lưu riêng): giữ nguyên, không xoá mất (đóng góp)
  const cu = s.invoiceBuyerTaxCodes === undefined || s.approval === undefined ? await loadSettings(trx, tenantId) : undefined;
  const keep = s.invoiceBuyerTaxCodes === undefined ? cu?.invoiceBuyerTaxCodes : undefined;
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.3: không gửi bảng kiểm soát thì giữ bảng đang lưu (đóng góp)
  const t = s.controls === undefined ? await trx.selectFrom('tenants').select('settings').where('id', '=', tenantId).executeTakeFirst() : undefined;
  const ctl = s.controls ?? (((t?.settings ?? {}) as Record<string, any>).purchase?.controls as PurchaseSettings['controls']);
  const out: PurchaseSettings = { ...s, ...(keep ? { invoiceBuyerTaxCodes: keep } : {}), ...(s.approval === undefined && cu?.approval ? { approval: cu.approval } : {}) };
  if (ctl) out.controls = ctl; else delete out.controls;
  await writeTenantSection(trx, tenantId, 'purchase', out);
}

/** Tài khoản dùng khi ghi sổ / xem trước: Quy tắc hạch toán / hình thức thanh toán → tài khoản chi tiết đầu tiên có trong hệ thống tài khoản. */
export async function resolveAccounts(trx: Db, tenantId: string, _s?: PurchaseSettings): Promise<Accounts> {
  const rows = await trx.selectFrom('accounts').select(['code', 'is_posting']).where('tenant_id', '=', tenantId).execute();
  const posting = new Set(rows.filter((r) => r.is_posting).map((r) => r.code));
  const sorted = [...posting].sort();
  /** Ứng viên đầu tiên là tài khoản chi tiết; không có thì tài khoản chi tiết đầu tiên mang tiền tố của ứng viên cuối. */
  const pick = (...c: string[]) => c.find((x) => posting.has(x)) ?? sorted.find((x) => x.startsWith(c[c.length - 1]!)) ?? c[c.length - 1]!;
  // Tài khoản tiền: theo hình thức thanh toán tiền mặt (TM) / chuyển khoản (CK) đã khai.
  const methods = await trx.selectFrom('payment_methods').select(['code', 'account_code', 'is_receivable']).where('tenant_id', '=', tenantId).where('is_active', '=', true).execute();
  const methodAcc = (prefix: string, codes: string[]) => methods.find((m) => codes.includes(m.code) && !m.is_receivable && posting.has(m.account_code))?.account_code
    ?? methods.find((m) => !m.is_receivable && m.account_code.startsWith(prefix) && posting.has(m.account_code))?.account_code;
  // [2026-11-15 12:00 AM Nguyễn Văn Thủy] một nơi khai: tài khoản của Quy tắc hạch toán (ACC41) → tự chọn; cài đặt mua hàng không còn tài khoản riêng (đóng góp)
  const defaults = new Map((await trx.selectFrom('posting_defaults').select(['key', 'account_code']).where('tenant_id', '=', tenantId).execute()).map((d) => [d.key, d.account_code]));
  // [2026-11-26 05:20 PM Nguyễn Văn Thủy] MH — bút toán xem trước dùng ĐÚNG tài khoản sẽ ghi (kể cả khi ACC41 đang trỏ TK tổng hợp — kiểm tra báo lỗi chặn riêng), không tự đổi sang TK con (đóng góp)
  const def = (key: string) => defaults.get(key) || undefined;
  return {
    // [2026-12-07 Nguyễn Văn Thủy] VD — TK chi phí mặc định của Mua dịch vụ: chi phí dịch vụ mua ngoài (đóng góp)
    expense: def('service_expense') ?? pick('6427', '6422', '642'),
    stock: def('inventory') ?? pick('1561', '156'),
    vatIn: def('tax_input') ?? pick('1331', '133'),
    payable: def('payable') ?? pick('3312', '33111', '3311', '331'),
    // [2026-12-31 06:00 PM Nguyễn Văn Thủy] HT — phải trả NCC của chứng từ mua không nhập kho (dịch vụ, chi phí, CCDC, TSCĐ, 242): khoá ACC41 riêng; chưa đặt thì như phải trả NCC (đóng góp)
    payableExpense: def('payable_expense') ?? def('payable') ?? pick('3312', '33111', '3311', '331'),
    cash: methodAcc('111', ['TM']) ?? pick('1111', '111'),
    bank: methodAcc('112', ['CK', 'NH']) ?? pick('1121', '112'),
    giftIncome: pick('71153', '7118', '711'),
    giftExpense: def('promotion_expense') ?? pick('64184', '64188', '6418', '6428'),
    finIncome: def('payment_discount_income') ?? pick('5152', '5158', '515'),
    otherIncome: def('other_income') ?? pick('7118', '711'),
    // [2026-12-15 Nguyễn Văn Thủy] CSTM — hỗ trợ NCC theo nhóm KT03 / KT04 (đóng góp)
    serviceRevenue: def('service_revenue') ?? pick('5113', '511'),
    vatOut: def('tax_output') ?? pick('33311', '3331'),
    sellingExpense: def('selling_expense') ?? pick('6418', '6417', '641'),
  };
}

/**
 * Nhãn hàng chỉ khai ở danh mục mặt hàng: ghi nhãn của mặt hàng vào từng dòng, nhãn phiếu = nhãn chiếm giá trị lớn nhất.
 * Phiếu không có dòng hàng (thưởng / chi phí theo nhãn) giữ nhãn gửi lên (lấy từ chính sách).
 */
export async function withBrands<T extends Pick<PDoc, 'lines' | 'brandCode'>>(trx: Db, tenantId: string, doc: T): Promise<T> {
  const skus = [...new Set(doc.lines.map((l) => l.sku).filter(Boolean))];
  if (!skus.length) return doc;
  const rows = await trx.selectFrom('products').select(['sku', 'brand_code']).where('tenant_id', '=', tenantId).where('sku', 'in', skus).execute();
  const map = new Map(rows.map((r) => [r.sku, r.brand_code ?? undefined]));
  const lines = doc.lines.map((l) => { const b = map.has(l.sku) ? map.get(l.sku) : l.brandCode; const { brandCode: _b, ...rest } = l; return b ? { ...rest, brandCode: b } : rest; });
  return { ...doc, lines, brandCode: docBrand(lines) ?? (lines.some((l) => l.lineType === 'buy') ? undefined : doc.brandCode) };
}

export async function loadProducts(trx: Db, tenantId: string, skus: string[]): Promise<Product[]> {
  if (!skus.length) return [];
  // [2026-11-10 10:30 AM Nguyễn Văn Thủy] PHASE-026 — mua hàng đi đúng đường thuế theo mã (đóng góp): ô Gửi lên thuế, Biến thể, Loại hàng, mã cha để kiểm đường thuế.
  const rows = await trx.selectFrom('products').select(['sku', 'name', 'unit', 'brand_code', 'group_code', 'tax_in_code', 'type_code', 'parent_sku',
    sql<boolean>`send_to_tax`.as('send_to_tax'), sql<string>`variant_code`.as('variant_code')]).where('tenant_id', '=', tenantId).where('sku', 'in', [...new Set(skus)]).execute();
  return rows.map((r) => ({ sku: r.sku, name: r.name, unit: r.unit, brandCode: r.brand_code ?? '', groupCode: r.group_code ?? undefined, taxCode: r.tax_in_code ?? 'V08',
    sendToTax: r.send_to_tax, variantCode: r.variant_code, typeCode: r.type_code, parentSku: r.parent_sku }));
}

/** Mã không gửi thuế cùng họ (cùng mã cha) với từng mã: gợi ý khi phiếu chọn sai đường thuế. */
export async function noTaxFamily(trx: Db, tenantId: string, products: Product[]): Promise<(sku: string) => string[]> {
  const roots = [...new Set(products.map((p) => p.parentSku || p.sku))];
  if (!roots.length) return () => [];
  const rows = await sql<{ sku: string; root: string }>`
    SELECT sku, COALESCE(parent_sku, sku) AS root FROM products
     WHERE tenant_id = ${tenantId} AND is_active AND NOT send_to_tax AND COALESCE(parent_sku, sku) = ANY(${roots}::text[]) ORDER BY sku`.execute(trx);
  const by = new Map<string, string[]>();
  for (const r of rows.rows) by.set(r.root, [...(by.get(r.root) ?? []), r.sku]);
  return (sku) => { const p = products.find((x) => x.sku === sku); return by.get(p?.parentSku || sku) ?? []; };
}

const evKeys = (d: StoredDoc) => d.links.map((l) => l.eventId).filter(Boolean);

/** Nợ phải trả NCC trên 331* tới ngày asOf (theo sổ), trừ các chứng từ kế toán của phiếu đang xét. */
export async function apBalance(trx: Db, tenantId: string, partnerCode: string | string[], asOf: string, excludeEvents: string[] = []): Promise<number> {
  const codes = Array.isArray(partnerCode) ? partnerCode : [partnerCode];
  let q = trx.selectFrom('debt_items as i').innerJoin('partners as p', 'p.id', 'i.partner_id')
    .select(sql<string>`COALESCE(SUM(CASE WHEN i.side = 'credit' THEN i.amount ELSE -i.amount END), 0)`.as('bal'))
    .where('i.tenant_id', '=', tenantId).where('p.code', 'in', codes.length ? codes : ['']).where('i.account_code', 'like', '331%').where('i.doc_date', '<=', asOf);
  if (excludeEvents.length) q = q.where('i.event_id', 'not in', excludeEvents);
  return toNumber((await q.executeTakeFirst())?.bal ?? 0);
}

/** Nợ chưa trả theo nhãn: mỗi phiếu góp phần chưa trả × tỉ trọng của nhãn trong phiếu (phiếu nhiều nhãn chia đúng phần). */
export async function openOfBrand(trx: Db, tenantId: string, docs: StoredDoc[], brand: string): Promise<number> {
  const ds = docs.map((d) => ({ d, share: brandShare(d, brand) })).filter((x) => x.share > 0 && evKeys(x.d).length);
  if (!ds.length) return 0;
  const ids = ds.flatMap((x) => evKeys(x.d));
  const rows = await trx.selectFrom('debt_items').select(['event_id', sql<string>`SUM(CASE WHEN side = 'credit' THEN amount - settled_amount ELSE -(amount - settled_amount) END)`.as('open')])
    .where('tenant_id', '=', tenantId).where('event_id', 'in', ids).where('account_code', 'like', '331%').groupBy('event_id').execute();
  const byEv = new Map(rows.map((r) => [String(r.event_id), toNumber(r.open)]));
  return Math.round(ds.reduce((s, x) => s + evKeys(x.d).reduce((a, e) => a + (byEv.get(e) ?? 0), 0) * x.share, 0));
}

// [2026-11-21 12:00 AM Nguyễn Văn Thủy] hạn mức công nợ theo hợp đồng: nợ của các phiếu thuộc hợp đồng (docs/nghiep-vu/28) (đóng góp)
/** Hạn mức của hợp đồng đang bị chiếm: nợ còn mở của phiếu đã duyệt thuộc hợp đồng + đơn / phiếu đang chờ thuộc hợp đồng. */
export async function contractUsage(trx: Db, tenantId: string, docs: StoredDoc[], contractCode: string, asOf: string, self?: { id: string; refIds?: string[] }) {
  const of = (d: StoredDoc) => (d.contractCode ?? '') === contractCode;
  const current = await openOf(trx, tenantId, docs.filter((d) => of(d) && d.status === 'approved' && d.id !== self?.id && d.docDate <= asOf).flatMap(evKeys));
  // Nợ không thuộc phiếu mua nào (số dư đầu kỳ, chứng từ hệ thống khác) của NCC có ĐÚNG MỘT hợp đồng đang hiệu lực → thuộc hợp đồng đó.
  const ncc = await contractPartner(trx, tenantId, contractCode);
  const extra = ncc && (await soleContract(trx, tenantId, ncc, asOf)) === contractCode ? await looseDebt(trx, tenantId, ncc, docs, asOf, self) : 0;
  return { current: Math.round(current + extra), pending: pendingOf(docs, of, asOf, self) };
}

/** NCC của hợp đồng mua. */
async function contractPartner(trx: Db, tenantId: string, code: string): Promise<string | null> {
  const r = await sql<{ p: string | null }>`SELECT extra->>'partnerCode' AS p FROM dimensions WHERE tenant_id = ${tenantId} AND kind = 'contract' AND code = ${code}`.execute(trx);
  return r.rows[0]?.p ?? null;
}
/** Hợp đồng mua DUY NHẤT đang hiệu lực của NCC ở ngày xét (nhiều / không có → null). */
export async function soleContract(trx: Db, tenantId: string, partnerCode: string, asOf: string): Promise<string | null> {
  const r = await sql<{ code: string }>`SELECT code FROM dimensions WHERE tenant_id = ${tenantId} AND kind = 'contract' AND extra->>'partnerCode' = ${partnerCode}
    AND COALESCE(extra->>'status', 'active') = 'active' AND COALESCE(NULLIF(extra->>'startDate', ''), '0000-01-01') <= ${asOf} AND COALESCE(NULLIF(extra->>'endDate', ''), '9999-12-31') >= ${asOf}`.execute(trx);
  return r.rows.length === 1 ? r.rows[0]!.code : null;
}
/** Nợ 331 của NCC không thuộc phiếu mua nào của phân hệ (số dư đầu kỳ, chứng từ từ hệ thống khác). */
export async function looseDebt(trx: Db, tenantId: string, partnerCode: string, docs: StoredDoc[], asOf: string, self?: { id: string }): Promise<number> {
  const all = await apBalance(trx, tenantId, partnerCode, asOf, self ? docs.filter((d) => d.id === self.id).flatMap(evKeys) : []);
  const ofDocs = await openOf(trx, tenantId, docs.filter((d) => d.partnerCode === partnerCode && d.status === 'approved' && d.id !== self?.id && d.docDate <= asOf).flatMap(evKeys));
  return Math.round(all - ofDocs);
}

/** Phần chưa trả của các khoản công nợ (ghi Có) sinh từ các chứng từ kế toán cho trước. */
export async function openOf(trx: Db, tenantId: string, eventIds: string[]): Promise<number> {
  if (!eventIds.length) return 0;
  const r = await trx.selectFrom('debt_items').select(sql<string>`COALESCE(SUM(CASE WHEN side = 'credit' THEN amount - settled_amount ELSE -(amount - settled_amount) END), 0)`.as('open'))
    .where('tenant_id', '=', tenantId).where('event_id', 'in', eventIds).where('account_code', 'like', '331%').executeTakeFirst();
  return toNumber(r?.open ?? 0);
}

/** Đang chờ: phiếu chờ duyệt (nhập, đặt) + đơn đặt đã duyệt chưa có phiếu nhập đã duyệt. */
/** Phiếu nhập mua ngoài đơn: phiếu nhập có hàng mua mà không gắn đơn đặt nào. */
export function isOutsideOrder(doc: PDoc, refOrder?: unknown): boolean {
  return doc.kind === 'receipt' && !refOrder && doc.lines.some((l) => l.lineType === 'buy');
}

export function pendingOf(docs: StoredDoc[], filter: (d: StoredDoc) => boolean, asOf: string, self?: { id: string; refIds?: string[] }, weight: (d: StoredDoc) => number = () => 1): number {
  // Đơn đặt đã có phiếu nhập (đã duyệt hoặc đang chờ duyệt) hay chính phiếu đang xét lập từ đơn đó: tiền đã nằm ở phiếu nhập — không
  // tính thêm lần nữa (không thì phiếu nhập lập từ đơn bị cộng trùng: đơn + phiếu → báo vượt hạn mức sai).
  const received = new Set([...docs.filter((d) => d.kind === 'receipt' && (d.status === 'approved' || d.status === 'pending_approval')).flatMap((d) => d.refIds ?? []), ...(self?.refIds ?? [])]);
  return Math.round(docs.filter((d) => filter(d) && d.id !== self?.id && d.docDate <= asOf
    && ((d.status === 'pending_approval' && (d.kind === 'receipt' || d.kind === 'order')) || (d.kind === 'order' && d.status === 'approved' && !received.has(d.id))))
    .reduce((s, d) => s + d.totals.total * weight(d), 0));
}

/** Lịch sử giá mua của mã: phiếu nhập đã duyệt của phân hệ + hàng nhập mua từ nguồn khác (biến động kho), mới nhất trước. */
export async function priceHistory(trx: Db, tenantId: string, sku: string, before: string, excludeId?: string, limit = 5): Promise<(PriceRow & { discountPct?: number })[]> {
  // Phiếu nhập của phân hệ có mã này (chỉ mục GIN) + hàng nhập mua từ nguồn khác (biến động kho không thuộc phân hệ).
  const docs = await receiptsWithSku(trx, tenantId, sku, before, limit + 5);
  const own = docs.filter((d) => d.id !== excludeId).flatMap((d) => {
    const c = computeDoc(d, []);
    return c.lines.filter((l) => l.sku === sku && l.lineType === 'buy' && l.qty > 0).map((l) => ({
      date: ngayCT(d), partnerCode: d.partnerCode, docNo: d.docNo, unitPrice: l.price, includesVat: d.priceIncludesVat, unit: l.unit, qty: l.qty,
      discountPct: l.gross ? Math.round(((l.lineDiscount + l.orderDiscount) / l.gross) * 10000) / 100 : 0,
    }));
  });
  const q = trx.selectFrom('inventory_movements as m').innerJoin('accounting_events as e', 'e.id', 'm.event_id').leftJoin('partners as p', 'p.id', 'e.partner_id')
    .select(['m.doc_date', 'm.qty', 'm.amount', 'e.doc_no', 'p.code as partner_code'])
    .where('m.tenant_id', '=', tenantId).where(theoMa(tenantId, [sku], 'm.item_id')).where('m.kind', '=', 'purchase').where('m.is_gift', '=', false).where('m.qty', '>', '0').where('m.doc_date', '<=', before)
    .where('e.doc_key', 'not like', 'mh:%').orderBy('m.doc_date', 'desc').limit(limit);
  // Biến động kho ghi theo ĐVT nhỏ nhất — ghi kèm ĐVT đó để nơi dùng quy đổi về ĐVT của dòng (vd đặt theo Thùng).
  const base = (await trx.selectFrom('product_units').select('unit').where('tenant_id', '=', tenantId).where('sku', '=', sku).where('ratio', '=', '1').executeTakeFirst())?.unit
    ?? (await trx.selectFrom('products').select('unit').where('tenant_id', '=', tenantId).where('sku', '=', sku).executeTakeFirst())?.unit;
  const other = (await q.execute()).filter((r) => toNumber(r.amount) > 0).map((r) => ({
    date: String(r.doc_date).slice(0, 10), partnerCode: r.partner_code ?? '', docNo: r.doc_no, unitPrice: Math.round((toNumber(r.amount) / toNumber(r.qty)) * 100) / 100, includesVat: false, qty: toNumber(r.qty), ...(base ? { unit: base } : {}),
  }));
  return [...own, ...other].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
}

/** Ứng trước còn chưa đối trừ của các đơn đặt mà phiếu nhập giao theo (khoản ghi Nợ 331 của phiếu ứng trước). */
export async function prepaymentFor(trx: Db, tenantId: string, doc: PDoc, docs: StoredDoc[]): Promise<{ amount: number; eventIds: string[] }> {
  const refs = new Set(doc.refIds ?? []);
  if (!refs.size) return { amount: 0, eventIds: [] };
  const pre = docs.filter((d) => d.kind === 'prepayment' && d.status === 'approved' && (d.refIds ?? []).some((r) => refs.has(r)));
  const eventIds = pre.flatMap(evKeys);
  return { amount: eventIds.length ? -(await openOf(trx, tenantId, eventIds)) : 0, eventIds };
}

export interface Analysis { prices: SupplierProduct[]; units: Record<string, ProductUnit[]>; calc: DocCalc; checks: Check[]; credit: CreditStatus[]; entries: Entry[]; blocking: Check[]; prepayment: number; refOrder?: StoredDoc; priceHistory: Record<string, (PriceRow & { discountPct?: number })[]>; accounts: Accounts; priceWarnPct: number;
  /** [2026-11-21 12:00 AM Nguyễn Văn Thủy] phiếu nhập: SL theo các hoá đơn (MH22) từng mã, ĐVT nhỏ nhất, cộng dồn; hoá đơn chưa đối soát được (đóng góp) */
  invoiceQty?: { bySku: Record<string, number>; invoices: string[]; missing: string[]; shared: string[]; /** Tiền hàng trước CK, chưa thuế theo hoá đơn từng mã (đơn giá hoá đơn = tiền / SL ĐVT nhỏ nhất). */ grossBySku?: Record<string, number> };
  /** [2026-11-21 12:00 AM Nguyễn Văn Thủy] chính sách chưa đạt điều kiện kích hoạt — không áp trên phiếu này (giao diện tính lại bỏ các mã này) (đóng góp) */
  blockedPolicies?: { code: string; name: string; reasons: string[]; wouldApply?: boolean }[];
  /** [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Xuất VAT mặc định của dòng chưa chọn (lineKey → có tích) — chỉ phân tích phiếu đang nhập trả (đóng góp) */
  xuatVatMacDinh?: Record<string, boolean> }

export interface Ctx { settings: PurchaseSettings; accounts: Accounts; policies: Policy[]; docs: StoredDoc[] }
/** opts.full: mọi loại chính sách (báo cáo, hồ sơ NCC, đề xuất đặt hàng); mặc định bỏ loại nhân theo mã hàng (tính phiếu). */
export async function loadCtx(trx: Db, tenantId: string, docs: StoredDoc[], opts: { full?: boolean } = {}): Promise<Ctx> {
  const settings = await loadSettings(trx, tenantId);
  return { settings, accounts: await resolveAccounts(trx, tenantId, settings), policies: await withApplicationTerms(trx, tenantId, await listPolicies(trx, tenantId)), docs };
}

/**
 * Phiếu nhập / trả / đổi ĐÃ DUYỆT chưa chốt (hoặc chốt bản cũ hơn FREEZE_VERSION): chốt chiết khấu tự áp theo chính sách
 * hiện hành. Chỉ chốt khi tính lại ra đúng tổng đã lưu (chính sách chưa đổi từ lúc lập phiếu); lệch thì giữ nguyên (bản chốt cũ
 * nếu có), trả số phiếu để xem tay. Chạy lại an toàn. Gọi từ job cơ sở dữ liệu (db/setup.ts).
 */
export async function freezeApproved(trx: Db): Promise<{ frozen: number; skipped: string[] }> {
  const rows = await trx.selectFrom('purchase_documents').selectAll().where('status', '=', 'approved').where('kind', 'in', [...FREEZE_KINDS])
    .where(sql<boolean>`coalesce(data->'frozen'->>'v', '') <> ${String(FREEZE_VERSION)}`).execute();
  const out = { frozen: 0, skipped: [] as string[] };
  const byTenant = new Map<string, typeof rows>();
  for (const r of rows) byTenant.set(r.tenant_id, [...(byTenant.get(r.tenant_id) ?? []), r]);
  for (const [tenantId, list] of byTenant) {
    const policies = await withApplicationTerms(trx, tenantId, await listPolicies(trx, tenantId));
    const { holidays } = await loadSettings(trx, tenantId);
    for (const r of list) {
      const d = toDoc({ ...r, data: { ...(r.data as Record<string, unknown>), frozen: undefined } });
      if (!d.lines.length) continue;
      const calc = computeDoc(d, policies, { holidays });
      if (Math.abs(calc.payable - d.totals.total) > 1) { out.skipped.push(d.docNo); continue; }
      await trx.updateTable('purchase_documents').set({ data: sql`data || jsonb_build_object('frozen', ${JSON.stringify(freezeOf(d, calc, policies))}::jsonb)` }).where('id', '=', r.id).execute();
      out.frozen++;
    }
  }
  return out;
}

const GOODS = ['order', 'receipt', 'return', 'exchange', 'gift_in', 'gift_out'];

// [2026-11-21 12:00 AM Nguyễn Văn Thủy] ĐIỀU KIỆN KÍCH HOẠT (docs/nghiep-vu/29): chính sách khai rule.activation chỉ áp khi phiếu đạt điều kiện (đóng góp)
/**
 * Xét điều kiện kích hoạt của mọi chính sách có khai điều kiện và đang áp được cho phiếu (NCC, hợp đồng xuyên suốt, chi nhánh, ngày).
 * Phạm vi số liệu theo chính sách: của hợp đồng X → phiếu thuộc X; ngoài hợp đồng → mọi phiếu của NCC (chính sách ngoài hợp đồng áp cả phiếu
 * theo hợp đồng — CSMUA 15/12); có nhãn → phần của nhãn.
 * Doanh số = phiếu nhập đã duyệt trừ phiếu trả hàng, trước thuế, trong kỳ chứa ngày phiếu (thời hạn hợp đồng: từ đầu đến ngày phiếu).
 */
export async function activationGate(trx: Db, tenantId: string, doc: PDoc, docs: StoredDoc[], policies: Policy[], credit: CreditStatus[], docValue: number) {
  const blocked: { code: string; name: string; reasons: string[] }[] = [];
  const passed: { code: string; name: string; met: string[] }[] = [];
  const hd = doc.contractCode || undefined;
  let overdueRows: { docNo: string; remaining: number }[] | null = null;
  for (const p of policies) {
    const a = activationOf(p);
    // [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — chính sách ngoài hợp đồng áp cả phiếu theo hợp đồng: xét điều kiện kích hoạt cả ở đó (đóng góp)
    if (!a || !p.isActive || chuaDuyet(p) || (p.validFrom && ngayCT(doc) < p.validFrom) || (p.validTo && ngayCT(doc) > p.validTo) || !contractAppliesDoc(p, hd)) continue;
    const pool = p.scope.partnerCode ? [p.scope.partnerCode, ...(p.scope.withChildren ? p.familyCodes ?? [] : [])] : null;
    if (pool && !pool.includes(doc.partnerCode)) continue;
    if (scopeBranches(p.scope).length && !scopeBranches(p.scope).includes(doc.branchCode)) continue;
    const inScope = (d: { partnerCode: string; contractCode?: string; branchCode: string }) => (!pool || pool.includes(d.partnerCode)) && contractAppliesDoc(p, d.contractCode) && (!scopeBranches(p.scope).length || scopeBranches(p.scope).includes(d.branchCode));
    let purchased: number | undefined, periodText: string | undefined;
    if (a.minPurchase) {
      const [from, to, txt] = a.minPurchase.period === 'contract' ? [p.validFrom ?? '0000-01-01', ngayCT(doc), hd ? `hợp đồng ${hd}` : 'từ ngày áp chính sách'] : periodRange(a.minPurchase.period, ngayCT(doc));
      periodText = txt;
      purchased = Math.round(docs.filter((d) => d.status === 'approved' && d.id !== doc.id && (d.kind === 'receipt' || d.kind === 'return') && ngayCT(d) >= from && ngayCT(d) <= to && inScope(d))
        .reduce((t, d) => t + (d.kind === 'return' ? -1 : 1) * d.totals.beforeTax * (p.scope.brandCode ? brandShare(d, p.scope.brandCode) : 1), 0));
    }
    let overdue: number | undefined;
    if (a.noOverdue) {
      overdueRows ??= await overdueOf(trx, tenantId, doc.partnerCode, docs, doc.docDate);
      const byNo = new Map(docs.map((d) => [d.docNo, d]));
      overdue = overdueRows.filter((r) => { const d = byNo.get(r.docNo); return contractAppliesDoc(p, d?.contractCode); }).reduce((t, r) => t + r.remaining, 0);
    }
    const creditExceeded = a.withinCreditLimit ? credit.filter((c) => !c.scope.startsWith('Nhãn ') && !c.scope.startsWith('Chi nhánh')).reduce((t, c) => t + c.exceeded, 0) : undefined;
    // Điều kiện thanh toán riêng (#49): hạn trên phiếu, không có thì điều khoản thanh toán của hợp đồng / NCC.
    let payDays: number | undefined;
    if (a.maxPayDays !== undefined) {
      const t = doc.term ?? (() => { const tp = findPolicy(policies, 'payment_term', { date: ngayCT(doc), partnerCode: doc.partnerCode, branchCode: doc.branchCode, contractCode: hd }); return tp ? termFromRule(tp.rule) : undefined; })();
      payDays = t ? Number(t.days) || 0 : undefined;
    }
    const r = activationResult(a, { purchased, docValue, overdue, creditExceeded, periodText, payDays });
    if (r.ok) passed.push({ code: p.code, name: p.name, met: r.met }); else blocked.push({ code: p.code, name: p.name, reasons: r.reasons });
  }
  return { blocked, passed };
}

/** Khoá ACC41 mà phiếu mua hàng ghi sổ dùng tới. */
const KHOA_MUA_HANG: [string, string][] = [['inventory', 'TK kho hàng hoá'], ['tax_input', 'TK thuế GTGT đầu vào'], ['payable', 'TK phải trả nhà cung cấp'], ['promotion_expense', 'TK chi phí quà tặng'], ['payment_discount_income', 'TK chiết khấu thanh toán được hưởng']];
/** Khoá ACC41 của Mua hàng đang trỏ vào TK tổng hợp (vd 1561 sau khi mở 15611) → kiểm tra chặn duyệt, câu có khoá để màn mở hộp sửa. */
async function acc41TongHop(trx: Db, tenantId: string): Promise<Check[]> {
  const defs = await trx.selectFrom('posting_defaults').select(['key', 'account_code']).where('tenant_id', '=', tenantId).where('key', 'in', KHOA_MUA_HANG.map(([k]) => k)).execute();
  if (!defs.length) return [];
  const accs = await trx.selectFrom('accounts').select(['code', 'is_posting']).where('tenant_id', '=', tenantId).execute();
  const tongHop = new Set(accs.filter((a) => !a.is_posting).map((a) => a.code));
  return defs.filter((d) => tongHop.has(d.account_code)).map((d) => {
    const con = accs.filter((a) => a.is_posting && a.code !== d.account_code && a.code.startsWith(d.account_code)).map((a) => a.code).sort().slice(0, 5);
    const ten = KHOA_MUA_HANG.find(([k]) => k === d.key)![1];
    return { level: 'error' as const, code: 'acc41_tong_hop', blocking: true, text: `${ten} ở Quy tắc hạch toán (ACC41) đang là ${d.account_code} — tài khoản tổng hợp; đổi sang tài khoản chi tiết${con.length ? ` (vd ${con.join(', ')})` : ''} (khoá "${d.key}")` };
  });
}

export async function analyze(trx: Db, tenantId: string, doc: PDoc, ctx: Ctx): Promise<Analysis> {
  const { policies, docs, settings, accounts } = ctx;
  // ĐVT của các mã trên phiếu: bảng chiết khấu theo mã ghi ĐVT khác ĐVT phiếu (vd giảm / Thùng, phiếu theo Lon) quy đổi theo tỉ lệ.
  let calc = computeDoc(doc, policies, { holidays: settings.holidays, units: await unitsOf(trx, tenantId, doc.lines.map((l) => l.sku).filter(Boolean)) });
  const self = docs.find((d) => d.id === doc.id);
  const selfEvents = self ? evKeys(self) : [];
  const credit: CreditStatus[] = [];
  const affectsDebt = doc.kind === 'receipt' || doc.kind === 'order' || (doc.kind === 'exchange' && calc.payable > 0);
  if (affectsDebt && doc.partnerCode) {
    // Hạn mức theo NCC: chỉ chính sách đang bật VÀ còn hiệu lực ở ngày phiếu (từ / đến), như hạn mức theo nhãn bên dưới.
    // [2026-11-13 12:00 AM Nguyễn Văn Thủy] hạn mức khai ở đơn vị mẹ "áp cho cả đơn vị con": cả nhóm dùng chung một hạn mức (đóng góp)
    // [2026-11-21 12:00 AM Nguyễn Văn Thủy] hợp đồng xuyên suốt: phiếu theo hợp đồng X chỉ kiểm hạn mức của X (nợ các phiếu thuộc X); phiếu không theo
    // hợp đồng chỉ kiểm hạn mức "Không theo hợp đồng" của NCC (nợ NCC trừ phần thuộc các hợp đồng) (docs/nghiep-vu/28) (đóng góp)
    let pp = findPolicy(policies.filter((p) => p.scope.partnerCode && !p.scope.brandCode), 'credit_limit', { date: doc.docDate, partnerCode: doc.partnerCode, branchCode: doc.branchCode, contractCode: doc.contractCode || undefined });
    if (doc.contractCode) {
      if (pp) {
        const u = await contractUsage(trx, tenantId, docs, doc.contractCode, doc.docDate, doc);
        const cs = creditStatus(pp, u.current, u.pending, calc.payable);
        if (cs) credit.push({ ...cs, scope: `Hợp đồng ${doc.contractCode}` });
      }
      // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6 / GĐ6.1 tài liệu 30: hạn mức theo ĐĂNG KÝ ÁP DỤNG của đơn vị lập phiếu, tách 3 loại (đóng góp):
      //   công nợ (dư nợ của đơn vị theo hợp đồng) · mua hàng theo kỳ (tuần / tháng / quý, tổng nhập) · đặt hàng (đơn chưa nhận + chờ duyệt).
      // + hạn mức THỰC HIỆN HỢP ĐỒNG: hợp đồng "Hạn mức cứng" — đã mua cả hợp đồng (trước thuế) không vượt giá trị.
      const cn = doc.workBranchCode ?? doc.branchCode;
      // GĐ14 tài liệu 31 §2.3: đơn vị con chưa có đăng ký riêng dùng đăng ký cấp trên; hạn mức tính chung cho các đơn vị cùng dùng đăng ký đó.
      const dsDk = await trx.selectFrom('contract_applications').select(['id', 'branch_code', 'credit_limit', 'purchase_limit', 'purchase_period', 'order_limit']).where('tenant_id', '=', tenantId)
        .where('contract_code', '=', doc.contractCode).where('status', '=', 'approved').execute();
      const cay = await branchTree(trx, tenantId);
      const chu = ownerOf(cay, dsDk, cn);
      const dk = chu?.app;
      const nhom = new Set(chu ? cay.down(chu.owner).filter((b) => ownerOf(cay, dsDk, b)?.app === dk) : [cn]);
      const pol = (code: string, name: string, limit: number): Policy => ({ id: `dk-${code}`, code, kind: 'credit_limit', name, scope: { partnerCode: doc.partnerCode, contractCode: doc.contractCode }, isActive: true, rule: { limit, warnPct: 90 } });
      const cua = (d: StoredDoc) => (d.contractCode ?? '') === doc.contractCode && nhom.has(d.workBranchCode ?? d.branchCode) && d.id !== doc.id;
      const hm = (v: unknown) => (v === null || v === undefined ? 0 : toNumber(v as string));
      if (dk && hm(dk.credit_limit) > 0 && doc.kind !== 'order') {
        const cur = await openOf(trx, tenantId, docs.filter((d) => cua(d) && d.status === 'approved' && d.docDate <= doc.docDate).flatMap(evKeys));
        const cs = creditStatus(pol(`DK-CN-${chu?.owner ?? cn}`, 'Hạn mức công nợ của đơn vị', hm(dk.credit_limit)), Math.round(cur), pendingOf(docs, cua, doc.docDate, doc), calc.payable);
        if (cs) credit.push({ ...cs, scope: `Công nợ đơn vị ${chu?.owner ?? cn}${chu?.inherited ? ` (thừa hưởng, gồm ${cn})` : ''} — hợp đồng ${doc.contractCode}` });
      }
      if (dk && hm(dk.purchase_limit) > 0 && doc.kind !== 'order') {
        const ky = dk.purchase_period;
        const ngay = new Date(`${doc.docDate.slice(0, 10)}T00:00:00Z`);
        const tu = ky === 'month' ? `${doc.docDate.slice(0, 7)}-01`
          : ky === 'quarter' ? `${doc.docDate.slice(0, 4)}-${String(Math.floor(ngay.getUTCMonth() / 3) * 3 + 1).padStart(2, '0')}-01`
          : new Date(ngay.getTime() - ((ngay.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
        const trong = (d: StoredDoc) => cua(d) && d.docDate >= tu && d.docDate <= doc.docDate && ['receipt', 'exchange'].includes(d.kind) && d.status !== 'cancelled';
        const daMua = docs.filter((d) => trong(d) && d.status === 'approved').reduce((t, d) => t + (d.totals?.total ?? 0), 0);
        const choDuyet = docs.filter((d) => trong(d) && d.status !== 'approved').reduce((t, d) => t + (d.totals?.total ?? 0), 0);
        const cs = creditStatus(pol(`DK-MH-${chu?.owner ?? cn}`, 'Hạn mức mua hàng theo kỳ của đơn vị', hm(dk.purchase_limit)), Math.round(daMua), Math.round(choDuyet), calc.payable);
        if (cs) credit.push({ ...cs, scope: `Mua hàng đơn vị ${chu?.owner ?? cn} — hợp đồng ${doc.contractCode}, ${ky === 'month' ? 'tháng' : ky === 'quarter' ? 'quý' : 'tuần'} từ ${tu.split('-').reverse().join('/')}` });
      }
      if (dk && hm(dk.order_limit) > 0 && doc.kind === 'order') {
        const cs = creditStatus(pol(`DK-DH-${chu?.owner ?? cn}`, 'Hạn mức đặt hàng của đơn vị', hm(dk.order_limit)), 0, pendingOf(docs, (d) => cua(d) && d.kind === 'order', doc.docDate, doc), calc.payable);
        if (cs) credit.push({ ...cs, scope: `Đặt hàng đơn vị ${chu?.owner ?? cn} — hợp đồng ${doc.contractCode}` });
      }
      // GĐ6.3: điều khoản theo NGÀY PHIẾU (phụ lục hiệu lực sau ngày phiếu chưa tính).
      const hdx = (await contractTermsAt(trx, tenantId, doc.contractCode, ngayCT(doc).slice(0, 10))).terms;
      // GĐ6.3: hạn mức mỗi giao dịch (khung hồ sơ mua lẻ / hợp đồng) — vượt thì duyệt ngoại lệ (trình duyệt bổ sung).
      if (Number(hdx.txLimit) > 0 && (doc.kind === 'order' || doc.kind === 'receipt' || doc.kind === 'exchange')) {
        const cs = creditStatus(pol('HD-GD', 'Hạn mức mỗi giao dịch', Number(hdx.txLimit)), 0, 0, calc.beforeTax);
        if (cs) credit.push({ ...cs, scope: `Mỗi giao dịch — hợp đồng ${doc.contractCode}` });
      }
      if (hdx?.valueMode === 'cap' && Number(hdx.value) > 0 && (doc.kind === 'order' || doc.kind === 'receipt' || doc.kind === 'exchange')) {
        // Đã thực hiện = phiếu nhập (trước thuế) đã duyệt + đơn đặt / phiếu nhập đang treo của cả hợp đồng.
        const cuaHd = (d: StoredDoc) => (d.contractCode ?? '') === doc.contractCode && d.id !== doc.id;
        const daNhap = docs.filter((d) => cuaHd(d) && d.status === 'approved' && ['receipt', 'exchange'].includes(d.kind)).reduce((t, d) => t + (d.totals?.beforeTax ?? 0), 0);
        const treo = pendingOf(docs, cuaHd, '9999-12-31', doc);
        const cs = creditStatus(pol('HD-GT', 'Giá trị hợp đồng (hạn mức cứng)', Number(hdx.value)), Math.round(daNhap), treo, calc.beforeTax);
        if (cs) credit.push({ ...cs, scope: `Giá trị hợp đồng ${doc.contractCode} (hạn mức cứng)` });
      }
    } else {
      const pool = pp && pp.scope.partnerCode !== doc.partnerCode ? [pp.scope.partnerCode!, ...(pp.familyCodes ?? [])] : [doc.partnerCode];
      const partner = await trx.selectFrom('partners').select(['credit_limit', 'name']).where('tenant_id', '=', tenantId).where('code', '=', doc.partnerCode).executeTakeFirst();
      if (!pp) {
        // Không khai chính sách: dùng hạn mức ở danh mục đối tượng (DM13) nếu có.
        if (partner?.credit_limit && toNumber(partner.credit_limit) > 0) pp = { id: 'dm13', code: 'DM13', kind: 'credit_limit', name: 'Hạn mức ở danh mục đối tượng', scope: { partnerCode: doc.partnerCode }, isActive: true, rule: { limit: toNumber(partner.credit_limit), warnPct: 90 } };
      }
      if (pp) {
        const ngoai = (d: StoredDoc) => pool.includes(d.partnerCode) && !d.contractCode;
        const cuaHd = await openOf(trx, tenantId, docs.filter((d) => pool.includes(d.partnerCode) && d.contractCode && d.status === 'approved' && d.id !== doc.id && d.docDate <= doc.docDate).flatMap(evKeys));
        // Nợ không thuộc phiếu nào của NCC có đúng một hợp đồng đã tính vào hợp đồng đó — không tính lại ở ngoài hợp đồng.
        let loose = 0;
        for (const pc of pool) if (await soleContract(trx, tenantId, pc, doc.docDate)) loose += await looseDebt(trx, tenantId, pc, docs, doc.docDate, doc);
        const cs = creditStatus(pp, (await apBalance(trx, tenantId, pool, doc.docDate, selfEvents)) - cuaHd - loose, pendingOf(docs, ngoai, doc.docDate, doc), calc.payable);
        if (cs) credit.push({ ...cs, scope: `${pool.length > 1 ? `Cả nhóm ${pp.scope.partnerCode} (${pool.length} đơn vị)` : `NCC ${partner?.name || doc.partnerCode}`} — ngoài hợp đồng` });
      }
    }
    // Hạn mức toàn nhãn phân bổ chi nhánh: mỗi nhãn có trong phiếu tính theo PHẦN của nhãn (phiếu nhiều nhãn chia đúng phần).
    for (const { brandCode: brand, share } of brandMix(doc)) {
      const bp0 = findPolicy(policies.filter((p) => !p.scope.partnerCode), 'credit_limit', { date: doc.docDate, brandCode: brand, branchCode: doc.branchCode });
      // [2026-12-11 04:00 PM Nguyễn Văn Thủy] HMTUAN — phân bổ chi nhánh theo TUẦN của ngày phiếu (tuần chưa chỉnh giữ tuần gần nhất trước đó / mặc định) (đóng góp)
      const pbTuan = bp0 ? layHanMucTuan(bp0.rule as unknown as RuleHanMucNhan, doc.docDate) : undefined;
      const bp = bp0 && pbTuan ? { ...bp0, rule: { ...bp0.rule, branches: pbTuan.branches } } : bp0;
      const lim = pbTuan?.branches[doc.branchCode];
      if (bp && lim !== undefined) {
        const brandDocs = docs.filter((d) => d.branchCode === doc.branchCode && d.status === 'approved' && d.id !== doc.id && ['receipt', 'return', 'exchange', 'cost'].includes(d.kind));
        const current = (settings.brandOpening[brand]?.[doc.branchCode] ?? 0) + (await openOfBrand(trx, tenantId, brandDocs, brand));
        const pend = pendingOf(docs, (d) => d.branchCode === doc.branchCode, doc.docDate, doc, (d) => brandShare(d, brand));
        const bs = creditStatus(bp, current, pend, Math.round(calc.payable * share), doc.branchCode);
        if (bs) credit.push({ ...bs, scope: `Nhãn ${brand} — chi nhánh ${doc.branchCode}${pbTuan && pbTuan.nguon !== 'mac-dinh' ? `, phân bổ tuần ${Number(pbTuan.tuan.slice(6))}${pbTuan.nguon === 'tuan-truoc' ? ` (giữ từ tuần ${Number(pbTuan.tuanGoc!.slice(6))})` : ''}` : ''}${share < 0.999 ? ` (phần nhãn ${Math.round(share * 100)}% của phiếu)` : ''}` });
      }
    }
  }
  // Điều kiện kích hoạt: chính sách chưa đạt bỏ ra, tính lại phiếu (giá trị phiếu = trước thuế, trước chiết khấu).
  const gate = GOODS.includes(doc.kind) && doc.partnerCode ? await activationGate(trx, tenantId, doc, docs, policies, credit, Math.round(computeDoc(doc, []).lines.filter((l) => l.lineType === 'buy').reduce((t, l) => t + l.gross / (doc.priceIncludesVat ? 1 + (TAX_RATE[l.taxCode] ?? 0) / 100 : 1), 0))) : { blocked: [], passed: [] };
  const usePolicies = gate.blocked.length ? policies.filter((p) => !gate.blocked.some((b) => b.code === p.code)) : policies;
  // Đạt ngưỡng chương trình (tính với mọi chính sách thì chương trình có áp) nhưng chưa qua điều kiện tiên quyết → cảnh báo, không chỉ ghi thông tin.
  const daDatNguong = new Set(calc.trace.map((x) => x.policy));
  const blockedOut = gate.blocked.map((b) => ({ ...b, wouldApply: daDatNguong.has(b.code) }));
  if (gate.blocked.length) calc = computeDoc(doc, usePolicies, { holidays: settings.holidays, units: await unitsOf(trx, tenantId, doc.lines.map((l) => l.sku).filter(Boolean)) });
  const refOrder = docs.find((d) => d.kind === 'order' && (doc.refIds ?? []).includes(d.id));
  // Đối chiếu đơn đặt ↔ phiếu nhập theo PHẦN CÒN LẠI của đơn (trừ các phiếu nhập khác đã giao theo đơn): giao một phần là
  // bình thường (thông tin, lập phiếu tiếp từ đơn); chỉ cảnh báo khi nhận thừa hoặc lệch đơn giá.
  const orderChecks: Check[] = [];
  // ĐVT của mọi mã trong phiếu + đơn gốc + các phiếu giao theo đơn: mọi so sánh số lượng quy về ĐVT nhỏ nhất.
  const unitSkus = [...new Set([doc, ...(refOrder ? [refOrder, ...receiptsOfOrder(refOrder, docs)] : [])].flatMap((d) => d.lines.map((l) => l.sku)).filter(Boolean))];
  const units = await unitsOf(trx, tenantId, unitSkus);
  // Giá vốn thực tế từng dòng quy về ĐVT của dòng (mã nhiều ĐVT: dòng Thùng + quà theo Hộp chia đúng theo tỉ lệ) — tính lại khi đã
  // có bảng ĐVT; tiền, thuế, chiết khấu của phiếu không phụ thuộc ĐVT nên giữ nguyên.
  const withUnits = computeDoc(doc, usePolicies, { holidays: settings.holidays, units });
  calc.lines.forEach((l, i) => { l.realUnitCost = withUnits.lines[i]?.realUnitCost ?? l.realUnitCost; });
  // Đúng quy trình mua hàng: khai mã + giá của NCC → đơn đặt (duyệt, giữ hạn mức) → phiếu nhập lập từ đơn.
  // Ngoại lệ được phép: phiếu nhập NGOÀI ĐƠN — bắt buộc ghi lý do để duyệt, đóng dấu lúc duyệt, kế toán rà soát riêng.
  // [2026-12-04 09:02 PM Nguyễn Văn Thủy] HD — mục đích mua trên phiếu nhập: phải là mục đích mua vào đang dùng, có nhập kho (mục đích chi phí lập chứng từ chi phí) (tài liệu 40 B1) (đóng góp)
  if (doc.purposeCode && GOODS.includes(doc.kind)) {
    const md = await trx.selectFrom('stock_purposes').select(['name', 'direction', 'to_stock', 'is_active', 'stock_account_group']).where('tenant_id', '=', tenantId).where('code', '=', doc.purposeCode).executeTakeFirst();
    if (!md || md.direction !== 'purchase' || !md.is_active) orderChecks.push({ level: 'error', code: 'purpose_invalid', blocking: true, text: `Mục đích mua ${doc.purposeCode} không có hoặc đã ngừng dùng (Tài khoản ngầm định ACC41)` });
    // [2026-12-08 11:40 AM Nguyễn Văn Thủy] MH — mọi mục đích mua đều nhập kho (dùng ngay thì xuất kho sau) — bỏ chặn 'mục đích không nhập kho' (đóng góp)
    // [2026-12-05 01:40 PM Nguyễn Văn Thủy] HD — mục đích quyết định nhóm TK kho (0210): phân kho (đầu phiếu và từng dòng) phải có TK loại kho thuộc nhóm —
    // Hàng hóa → kho TK 156, Nguyên vật liệu → 152, CCDC nhập kho → 153. Chọn mục đích là đổi hạch toán thật, không lệch giá vốn khi xuất (đóng góp)
    // [2026-12-07 06:00 PM Nguyễn Văn Thủy] HT — kho chỉ là nơi để hàng, không quyết định TK (tài liệu 45): TK kho = TK kho của Quy tắc hạch toán (ACC41).
    // Mục đích mua nhập kho đòi nhóm TK kho khác (152 / 153) thì chặn rõ — không để sổ ghi 156 rồi lệch giá vốn khi xuất (đóng góp)
    else if (doc.kind === 'receipt' && md.stock_account_group) {
      const nhom = md.stock_account_group.split(',').map((x) => x.trim()).filter(Boolean);
      const tkKho = (await trx.selectFrom('posting_defaults').select('account_code').where('tenant_id', '=', tenantId).where('key', '=', 'inventory').executeTakeFirst())?.account_code ?? '';
      if (tkKho && !nhom.some((g) => tkKho.startsWith(g))) orderChecks.push({ level: 'error', code: 'purpose_stock_account', blocking: true,
        text: `Mục đích "${md.name}" nhập kho TK ${nhom.join(' / ')}, nhưng TK kho ở Quy tắc hạch toán (ACC41) là ${tkKho} — chưa ghi được: chọn mục đích khác (ví dụ xuất dùng ngay), hoặc nhờ kế toán chốt TK kho cho loại hàng này` });
    }
    // [2026-12-05 03:10 PM Nguyễn Văn Thủy] HD — mục đích do người dùng chọn, phần mềm không tự đổi; mặt hàng có Loại hàng (DM20) khai mục đích khác
    // thì chỉ NHẮC (không chặn) — hàng mua về dùng việc khác là bình thường, hạch toán vẫn theo mục đích của phiếu (đóng góp)
    if (md && md.is_active && md.direction === 'purchase' && doc.kind === 'receipt') {
      const skus = [...new Set(doc.lines.map((l) => l.sku).filter(Boolean))];
      const mdMa = await mucDichTheoNhom(trx, tenantId, skus);
      const tenMd = new Map((await trx.selectFrom('stock_purposes').select(['code', 'name']).where('tenant_id', '=', tenantId).execute()).map((x) => [x.code, x.name]));
      const dem = new Map<string, { loai: string; mucDich: string; n: number }>();
      for (const x of mdMa.values()) {
        if (!x.md || x.md === doc.purposeCode || !tenMd.has(x.md)) continue;
        const k = `${x.nhom}|${x.md}`;
        const c = dem.get(k) ?? { loai: x.nhom ?? '', mucDich: tenMd.get(x.md)!, n: 0 };
        c.n += 1; dem.set(k, c);
      }
      const lech = [...dem.values()];
      for (const r of lech) orderChecks.push({ level: 'warn', code: 'purpose_type_mismatch', blocking: false,
        text: `${Number(r.n)} mã nhóm "${r.loai}" thường mua với mục đích "${r.mucDich}", phiếu đang chọn "${md.name}" — đúng ý thì bỏ qua, nhầm thì đổi mục đích (hạch toán theo mục đích của phiếu)` });
    }
  }
  const nhapTrucTiep = Boolean(settings.simpleReceipt) && doc.kind === 'receipt';
  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — ô Hoá đơn theo cài đặt đơn vị (MH12): không dùng nhận hoá đơn sau / bảng kê thì chặn lựa chọn đó (đóng góp)
  if (doc.kind === 'receipt' && doc.invoicePlan?.mode === 'later' && settings.invoiceLater === false) orderChecks.push({ level: 'error', code: 'cai_dat_hd_sau', blocking: true, text: 'Đơn vị không dùng "Nhận hoá đơn sau" (Cài đặt mua hàng) — chọn Nhận kèm hoá đơn hoặc Z — không hoá đơn' });
  if (doc.kind === 'receipt' && doc.invoicePlan?.mode === 'list' && settings.invoiceList === false) orderChecks.push({ level: 'error', code: 'cai_dat_bang_ke', blocking: true, text: 'Đơn vị không dùng bảng kê thay hoá đơn (Cài đặt mua hàng) — chọn Nhận kèm hoá đơn hoặc Z — không hoá đơn' });
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — đơn đặt hàng không bắt buộc: phiếu nhập không theo đơn không còn cảnh báo / chặn / bắt lý do "nhập ngoài đơn" (đóng góp)
  void nhapTrucTiep;
  // [2026-12-07 Nguyễn Văn Thủy] VD — xuyên suốt hợp đồng ↔ đơn đặt: phiếu theo đơn thì hợp đồng của phiếu = hợp đồng của đơn (đóng góp)
  if (refOrder && (doc.kind === 'receipt' || doc.kind === 'prepayment') && (doc.contractCode ?? '') !== (refOrder.contractCode ?? '')) {
    // [2026-12-13 Nguyễn Văn Thủy] UXMH — hợp đồng trên phiếu nhập chỉ để đối chiếu: được chọn khác hợp đồng của đơn, Trợ lý nhắc (không chặn) (đóng góp)
    orderChecks.push({ level: 'warn', code: 'contract_order_mismatch', text: `Đơn ${refOrder.docNo} theo ${refOrder.contractCode ? `hợp đồng ${refOrder.contractCode}` : 'không hợp đồng'}, phiếu đang đối chiếu ${doc.contractCode ? `hợp đồng ${doc.contractCode}` : 'không hợp đồng'}` });
  }
  if (refOrder && doc.kind === 'receipt') {
    // Đúng quy trình: đơn đặt phải được duyệt (kể cả duyệt ngoại lệ hạn mức) rồi mới nhập kho theo đơn.
    if (refOrder.status !== 'approved') orderChecks.push({ level: 'error', code: 'po_not_approved', blocking: true, text: `Đơn đặt ${refOrder.docNo} chưa duyệt (${refOrder.status === 'pending_approval' ? 'đang chờ duyệt' : refOrder.status === 'cancelled' ? 'đã huỷ' : 'còn nháp'}) — duyệt đơn trước rồi mới duyệt phiếu nhập theo đơn` });
    // [2026-11-21 12:00 AM Nguyễn Văn Thủy] đơn giao nhiều chi nhánh: phiếu nhập đối chiếu phần của CHI NHÁNH PHIẾU (không cộng lẫn chi nhánh khác) (đóng góp)
    const nhieuNoi = deliveryBranches(refOrder).length > 1 || Boolean(refOrder.deliveryBranch);
    const prog = orderProgress(refOrder, docs, doc.id, units, nhieuNoi && deliveryBranches(refOrder).includes(doc.branchCode) ? doc.branchCode : undefined);
    if (nhieuNoi && !deliveryBranches(refOrder).includes(doc.branchCode)) orderChecks.push({ level: 'warn', code: 'po_branch', text: `Đơn ${refOrder.docNo} giao cho chi nhánh ${deliveryBranches(refOrder).join(', ')} — phiếu nhập đang ở chi nhánh ${doc.branchCode} (đối chiếu theo cả đơn)` });
    const q = (x: number) => x.toLocaleString('vi-VN');
    const gotBase = (sku: string) => doc.lines.filter((l) => l.lineType === 'buy' && (l.sku === sku || l.sku.slice(0, 9) === sku.slice(0, 9))).reduce((s, l) => s + l.qty * ratioIn(units, l.sku, l.unit, sku), 0);
    const inUnit = (p: OrderLineProgress, base: number) => { const r = ratioIn(units, p.sku, p.unit) || 1; return r === 1 ? `${q(base)} ${p.unit}` : `${q(Math.round((base / r) * 100) / 100)} ${p.unit} (${q(base)} ${p.baseUnit})`; };
    const over: string[] = [], price: string[] = [], partial: string[] = [];
    for (const p of prog.lines) {
      const g = gotBase(p.sku);
      if (g > p.remainingBase + 1e-6) over.push(`${p.sku} còn ${inUnit(p, p.remainingBase)} / nhận ${inUnit(p, g)}`);
      else if (g < p.remainingBase - 1e-6) partial.push(`${p.sku} còn ${inUnit(p, p.remainingBase - g)}`);
      // So đơn giá quy về cùng ĐVT của dòng đơn (đặt theo Thùng, hoá đơn theo Hộp vẫn so đúng).
      const rl = doc.lines.find((l) => l.lineType === 'buy' && l.sku === p.sku);
      const rlPrice = rl ? (rl.price / (ratioIn(units, rl.sku, rl.unit) || 1)) * (ratioIn(units, p.sku, p.unit) || 1) : 0;
      if (rl && Math.abs(rlPrice - p.price) > 0.5) price.push(`${p.sku} giá đặt ${q(p.price)} / ${p.unit}, hoá đơn ${q(rl.price)} / ${rl.unit}${rl.unit !== p.unit ? ` (= ${q(Math.round(rlPrice))} / ${p.unit})` : ''}`);
    }
    const extra = doc.lines.filter((l) => l.lineType === 'buy' && !prog.lines.some((p) => p.sku === l.sku || p.sku.slice(0, 9) === l.sku.slice(0, 9))).map((l) => l.sku);
    if (over.length || extra.length) {
      const text = `Nhận nhiều hơn đơn ${refOrder.docNo}: ${[...over, ...extra.map((x) => `${x} không có trong đơn`)].join('; ')}`;
      orderChecks.push(settings.blockOverOrder
        ? { level: 'error', code: 'po_over', blocking: true, text: `${text} — đơn vị không cho nhập vượt đơn (MH12): sửa số lượng hoặc lập đơn đặt bổ sung` }
        : { level: 'warn', code: 'po_over', text });
    }
    if (price.length) orderChecks.push({ level: 'warn', code: 'po_price', text: `Lệch đơn giá so với đơn ${refOrder.docNo}: ${price.join('; ')}` });
    orderChecks.push(partial.length
      ? { level: 'info', code: 'po_partial', text: `Giao một phần đơn ${refOrder.docNo} (đã nhận trước ${prog.received}/${prog.ordered}) — sau phiếu này còn: ${partial.join('; ')}. Lần giao sau: mở đơn → Lập phiếu nhập từ đơn` }
      : over.length || extra.length || price.length
        ? { level: 'info', code: 'po_full', text: `Nhận đủ số lượng đơn ${refOrder.docNo} — còn lệch đơn (xem cảnh báo thừa / lệch giá ở trên)` }
        : { level: 'info', code: 'po_match', text: `Nhận đủ đơn ${refOrder.docNo}${nhieuNoi && deliveryBranches(refOrder).includes(doc.branchCode) ? ` (phần chi nhánh ${doc.branchCode})` : ''} — số lượng, đơn giá khớp đơn đặt (đối soát hoá đơn xem riêng)` });
  }
  const pre = doc.kind === 'receipt' ? await prepaymentFor(trx, tenantId, doc, docs) : { amount: 0 };
  const skus = [...new Set(doc.lines.filter((l) => l.sku && l.lineType === 'buy').map((l) => l.sku))];
  const history: Record<string, (PriceRow & { discountPct?: number })[]> = {};
  for (const sku of skus) history[sku] = await priceHistory(trx, tenantId, sku, doc.docDate, doc.id);
  const allSkus = [...new Set(doc.lines.map((l) => l.sku).filter(Boolean))];
  const prices = await listSupplierProducts(trx, tenantId, { partnerCode: doc.partnerCode || '-', withGeneral: true, skus: allSkus });
  let checks: Check[] = [];
  if (GOODS.includes(doc.kind)) {
    // [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — nạp kèm mã đuôi Z cùng họ để báo mã Z còn thiếu trong danh mục (đóng góp)
    const products = await loadProducts(trx, tenantId, doc.lines.flatMap((l) => (l.sku ? [l.sku, `${l.sku}Z`] : [l.sku])));
    const noTaxFor = await noTaxFamily(trx, tenantId, products);
    const dupInvoice = doc.invoice?.no ? docs.filter((d) => d.partnerCode === doc.partnerCode && d.invoice?.no === doc.invoice?.no) : [];
    checks = checkDoc(doc, calc, {
      policies, products, credit, prices, units, otherDocs: dupInvoice, prepaymentAvailable: pre.amount, priceWarnPct: settings.priceWarnPct, branchCodes: (await branchTree(trx, tenantId)).up(doc.workBranchCode ?? doc.branchCode),
      priceHistory: (sku) => history[sku] ?? [], noTaxFor,
    }).filter((c) => doc.kind === 'receipt' || doc.kind === 'order' || !['no_invoice', 'gift_qty', 'price_last', 'price_fixed'].includes(c.code))
      .filter((c) => !(['gift_in', 'gift_out', 'return', 'exchange'].includes(doc.kind) && (c.code === 'near_expiry' || c.code === 'expired')));
    if (doc.kind === 'gift_out') checks = checks.filter((c) => c.code !== 'lot_missing');
    const whOp = WAREHOUSE_OP_OF[doc.kind];
    const whErr = whOp && doc.warehouseCode ? await checkWarehouseFor(trx, tenantId, doc.warehouseCode, whOp) : '';
    if (whErr) checks.push({ level: 'error', code: 'warehouse_type', blocking: true, text: whErr });
    if (doc.kind !== 'exchange' && calc.orderDiscount > calc.gross - calc.lineDiscount) checks.push({ level: 'error', code: 'discount_over', blocking: true, text: `Chiết khấu trên đơn ${calc.orderDiscount.toLocaleString('vi-VN')} lớn hơn tiền hàng ${(calc.gross - calc.lineDiscount).toLocaleString('vi-VN')} — số phải trả bị âm` });
  }
  // [2026-12-14 09:30 PM Nguyễn Văn Thủy] UXMH — phiếu trả tiền NCC: CHẶN ghi sổ khi chứng từ được trả đã hết nợ / số trả vượt số còn nợ
  //   (hai phiếu nháp cùng trả một chứng từ, ghi sổ phiếu trước rồi phiếu sau sẽ trả trùng — trước đây chỉ nhắc, tiền thừa thành trả trước) (đóng góp)
  if (doc.kind === 'payment' && doc.status !== 'approved' && (doc.refIds ?? []).length) {
    const fmt = (n: number) => Math.round(n).toLocaleString('vi-VN');
    const refs = docs.filter((x) => (doc.refIds ?? []).includes(x.id));
    const chuaGhi = refs.filter((r) => r.status !== 'approved');
    if (chuaGhi.length) checks.push({ level: 'error', code: 'pay_ref_draft', blocking: true, text: `${chuaGhi.map((r) => r.docNo).join(', ')} chưa ghi sổ — chưa có công nợ để trả; ghi sổ chứng từ mua trước hoặc bỏ khỏi phiếu trả` });
    const daGhi = refs.filter((r) => r.status === 'approved');
    let conNo = 0;
    const het: string[] = [];
    for (const r of daGhi) {
      const open = Math.max(0, await openOf(trx, tenantId, evKeys(r)));
      conNo += open;
      if (open <= 0.5) {
        const ai = docs.filter((p) => p.kind === 'payment' && p.status === 'approved' && p.id !== doc.id && (p.refIds ?? []).includes(r.id)).map((p) => p.docNo);
        het.push(`${r.docNo}${ai.length ? ` (đã trả bởi ${ai.join(', ')})` : ''}`);
      }
    }
    const tra = (doc.amount ?? 0) + (doc.ckttAmount ?? 0);
    // [2026-12-15 02:00 AM Nguyễn Văn Thủy] TIEN — không chặn trả vượt: phần dư thành trả trước cho NCC (công nợ âm), chỉ nhắc để tránh trả trùng (đóng góp)
    if (het.length) checks.push({ level: 'warn', code: 'paid_already', blocking: false, text: `Đã trả hết công nợ: ${het.join('; ')} — ghi sổ thì số này thành trả trước cho NCC; nếu lập trùng thì huỷ phiếu trả` });
    else if (daGhi.length && tra > conNo + 0.5) checks.push({ level: 'warn', code: 'pay_over', blocking: false, text: `Số trả ${fmt(tra)} lớn hơn số còn nợ ${fmt(conNo)} của ${daGhi.map((r) => r.docNo).join(', ')} — phần dư ${fmt(tra - conNo)} thành trả trước cho NCC` });
  }
  if (doc.kind === 'payment' && doc.ckttAmount) {
    const why = await ckttCheck(trx, tenantId, doc, docs);
    if (why) checks.push({ level: 'error', code: 'cktt_invalid', blocking: true, text: why });
  }
  // [2026-12-07 Nguyễn Văn Thủy] VD — Mua dịch vụ theo dòng: tiền lấy từ dòng; chỉ "Là chi phí mua hàng" mới bắt chọn phiếu nhập (đóng góp)
  const dongCp = coDongDichVu(doc);
  const tienCp = dongCp ? doc.lines.reduce((t, l) => t + l.qty * l.price, 0) : doc.amount ?? 0;
  if ((doc.kind === 'cost' || doc.kind === 'rebate') && !(tienCp > 0)) checks.push({ level: 'error', code: 'amount_missing', blocking: true, text: dongCp || doc.kind === 'cost' ? 'Chưa có dòng hàng có số tiền' : 'Chưa nhập số tiền' });
  const refRcpt = docs.filter((x) => x.kind === 'receipt' && x.status === 'approved' && (doc.refIds ?? []).includes(x.id));
  // Chứng từ chi phí đứng độc lập: có dòng thì ghi sổ được khi chưa chọn phiếu nhập (chỉ nhắc); không dòng, chỉ có số tiền thì cần phiếu nhập để phân bổ.
  if (doc.kind === 'cost' && (doc.purchaseCost || (!doc.lines.length && (doc.amount ?? 0) > 0)) && !refRcpt.length) checks.push(doc.lines.length
    ? { level: 'info', code: 'cost_unassigned', text: 'Chưa phân bổ vào phiếu nhập nào — ghi sổ như chi phí; muốn đưa vào giá vốn thì chọn ở thẻ Chi phí của phiếu nhập' }
    : { level: 'error', code: 'cost_unassigned', blocking: true, text: 'Chi phí chưa có dòng và chưa gắn phiếu nhập — thêm dòng chi phí hoặc chọn phiếu nhập để phân bổ' });
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — phân bổ tay từng phiếu nhập: tổng phải bằng thành tiền chưa thuế của chứng từ chi phí (đóng góp)
  if (doc.kind === 'receipt' && doc.phanBoTay && (doc.phanBoVao ?? []).length) {
    let tienPb = 0;
    try { tienPb = Math.round(computeDoc(doc, []).beforeTax); } catch { /* nuot-loi: dòng lỗi đã báo ở kiểm tra dòng — bỏ qua so tổng phân bổ */ }
    const tongPb = (doc.phanBoVao ?? []).reduce((t, id) => t + Math.round(doc.phanBoTay![id] ?? 0), 0);
    if (tienPb && tongPb !== tienPb) checks.push({ level: 'error', code: 'phan_bo_lech', blocking: true, text: `Tổng phân bổ cho các phiếu nhập ${tongPb.toLocaleString('vi-VN')} khác thành tiền chưa thuế ${tienPb.toLocaleString('vi-VN')} — sửa cột Phân bổ lần này hoặc bấm Tự chia lại` });
  }
  // [2026-11-20 khanhtd] MUA-HANG — khoản mục của phiếu chi phí phải có trong Danh mục khoản mục; chưa duyệt thì phải đang theo dõi (đóng góp)
  if (doc.kind === 'cost' && doc.costItem) {
    const ci = await trx.selectFrom('dimensions').select(['is_active']).where('tenant_id', '=', tenantId).where('kind', '=', 'cost_item').where('code', '=', doc.costItem).executeTakeFirst();
    if (!ci) checks.push({ level: 'error', code: 'cost_item_unknown', blocking: true, text: `Khoản mục ${doc.costItem} không có trong Danh mục khoản mục` });
    else if (!ci.is_active && doc.status !== 'approved') checks.push({ level: 'error', code: 'cost_item_inactive', blocking: true, text: `Khoản mục ${doc.costItem} đã ngừng theo dõi — chọn khoản mục khác` });
  }
  if (doc.kind === 'rebate' && !khongGanHang(doc) && !doc.rebate && !doc.allocation?.length && !refRcpt.length) checks.push({ level: 'error', code: 'rebate_unassigned', blocking: true, text: 'Chiết khấu bổ sung chưa gắn phiếu nhập — chọn phiếu nhập được giảm giá để phân bổ giảm giá vốn' });
  checks.push(...orderChecks);
  checks.push(...(await extraChecks(trx, tenantId, doc, docs, settings)));
  for (const b of blockedOut) { const p = policies.find((x) => x.code === b.code); checks.push(b.wouldApply
    ? { level: 'warn', code: 'policy_inactive', text: `Đã đạt ngưỡng chương trình ${b.code} — ${b.name} nhưng KHÔNG áp vì chưa qua điều kiện tiên quyết: ${b.reasons.join('; ')}. ${activationText(p ? activationOf(p) : undefined)}` }
    : { level: 'info', code: 'policy_inactive', text: `Chưa áp chương trình ${b.code} — ${b.name}: chưa đủ điều kiện kích hoạt (${b.reasons.join('; ')}). ${activationText(p ? activationOf(p) : undefined)}` }); }
  for (const g of gate.passed) checks.push({ level: 'info', code: 'policy_active', text: `Đủ điều kiện kích hoạt ${g.code} — ${g.name}: ${g.met.join('; ')}` });
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] phiếu theo hợp đồng chỉ dùng điều khoản của hợp đồng — hợp đồng chưa khai thì nhắc (không mượn bản ngoài hợp đồng) (đóng góp)
  if (doc.contractCode && (doc.kind === 'receipt' || doc.kind === 'order') && !doc.term && !policies.some((p) => p.kind === 'payment_term' && p.isActive && p.scope.contractCode === doc.contractCode))
    checks.push({ level: 'warn', code: 'contract_no_term', text: `Hợp đồng ${doc.contractCode} chưa khai điều khoản thanh toán — phiếu chưa có hạn thanh toán. Khai ở Hợp đồng mua hàng, bước Điều khoản hợp đồng (khối Công nợ & điều khoản thanh toán)` });
  // Ngân sách quà theo chương trình: phiếu mua / nhận quà làm tổng giá trị quà đã mua / nhận của chương trình vượt ngân sách → cảnh báo.
  if (doc.kind === 'receipt' || doc.kind === 'gift_in') {
    const progOf = (d: PDoc, l: PDoc['lines'][number]) => l.program ?? d.gift?.program ?? '';
    const isGift = (d: PDoc, l: PDoc['lines'][number]) => Boolean(d.gift) || d.kind === 'gift_in' || l.lineType === 'gift_consumer';
    const mine = [...new Set(doc.lines.filter((l) => isGift(doc, l) && progOf(doc, l)).map((l) => progOf(doc, l)))];
    for (const program of mine) {
      const bp = policies.find((p) => p.kind === 'gift_budget' && p.isActive && String(p.rule.program) === program && (!p.validFrom || p.validFrom <= ngayCT(doc)) && (!p.validTo || p.validTo >= ngayCT(doc)));
      if (!bp) continue;
      const valueOf = (d: PDoc) => d.lines.filter((l) => isGift(d, l) && progOf(d, l) === program).reduce((s, l) => s + l.qty * (l.price || 0), 0);
      const before = docs.filter((d) => d.id !== doc.id && d.status === 'approved' && (d.kind === 'receipt' || d.kind === 'gift_in')).reduce((s, d) => s + valueOf(d), 0);
      const after = before + valueOf(doc), amount = Number(bp.rule.amount);
      if (after > amount) checks.push({ level: 'warn', code: 'gift_budget_over', text: `Chương trình quà ${program}: đã mua / nhận ${Math.round(after).toLocaleString('vi-VN')} (kể cả phiếu này) vượt ngân sách ${amount.toLocaleString('vi-VN')} (${bp.code}) ${Math.round(after - amount).toLocaleString('vi-VN')}` });
    }
  }
  // FEFO: phiếu xuất theo lô (trả NCC, xuất quà, chiều Trả đi của phiếu đổi) chọn lô hạn xa trong khi cùng chi nhánh còn lô hạn
  // gần hơn (chưa hết hạn) → cảnh báo, không chặn. Lô đã hết hạn không tính là "nên xuất trước".
  const outLots = doc.lines.filter((l) => l.sku && l.lotNo && (doc.kind === 'return' || doc.kind === 'gift_out' || (doc.kind === 'exchange' && l.dir === 'out')));
  if (outLots.length) {
    const { lotStock } = await import('./reports.js');
    const lots = (await lotStock(trx, tenantId, ctx, doc.docDate)).lots.filter((l) => !l.expDate || l.expDate >= doc.docDate);
    for (const l of outLots) {
      const why = fefoCheck(lots, { sku: l.sku, lotNo: l.lotNo!, branchCode: doc.branchCode });
      if (why) checks.push({ level: 'warn', code: 'fefo', lineKey: l.lineKey, text: `${l.sku}: ${why}` });
    }
  }
  // Đối soát với hoá đơn NCC đã lưu (MH22) cùng số hoá đơn: từng mã, SL, giá chưa thuế, thuế suất, tổng tiền.
  checks.push(...(await invoiceCheck(trx, tenantId, doc, docs, policies)));
  // Quy định quy tắc mã hàng: không nhập đổi mã so với đơn đặt (vd đặt mã thường, nhập mã K/M/Q/T) — phải được duyệt.
  if (doc.kind === 'receipt' && refOrder) {
    const sw = codeSwaps(refOrder, doc);
    if (sw.length) checks.push({ level: 'error', code: 'code_swap', blocking: true, text: `Nhập đổi mã so với đơn ${refOrder.docNo}: ${sw.map((x) => `${x.from} → ${x.to}`).join(', ')} — theo quy tắc mã hàng phải được duyệt (Duyệt ngoại lệ, ghi lý do)` });
  }
  // [2026-12-07 Nguyễn Văn Thủy] VD — mục đích từng dòng: dòng không nhập kho ghi Nợ TK của mục đích (muc-dich-dong.ts) (đóng góp)
  // [2026-12-08 02:30 PM Nguyễn Văn Thủy] MH — một mục đích ở đầu phiếu, không còn mục đích từng dòng (đóng góp)
  const mdd = doc.kind === 'receipt' ? await (await import('./muc-dich-dong.js')).mucDichPhieu(trx, tenantId, doc) : null;
  for (const x of mdd?.loi ?? []) checks.push({ level: 'error', code: 'purpose_account', blocking: true, text: x });
  // [2026-12-08 10:00 PM Nguyễn Văn Thủy] TS — CCDC / TSCĐ / chờ phân bổ: dòng chưa khai đủ thẻ thì không duyệt (đóng góp)
  // [2026-12-09 kiennt] NT-MH-053 — Chờ ghi tăng: không bắt khai thẻ (đóng góp)
  if (mdd?.theBatBuoc) for (const x of await (await import('./muc-dich-dong.js')).kiemTheDong(trx, tenantId, doc, mdd.theBatBuoc)) checks.push({ level: 'error', code: 'asset_cards', blocking: true, text: x });
  // Chỉ mua hàng hoá (nhập kho) phải ghép mã bên mình; CCDC, TSCĐ, chi phí khai thẻ / TK trên dòng, không cần mã.
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH — chi phí / dịch vụ cũng bắt ghép mã dịch vụ bên mình (người dùng chốt 09/12); chỉ CCDC, TSCĐ theo dõi bằng thẻ (đóng góp)
  if (doc.kind === 'receipt' && !mdd?.loaiThe) for (const x of (await import('./muc-dich-dong.js')).dongChuaGhepMa(doc, Boolean(mdd?.khongQuaKho))) checks.push({ level: 'error', code: 'unmapped_sku', blocking: true, text: x });
  // [2026-12-09 11:30 AM Nguyễn Văn Thủy] MH — hàng nhập / xuất kho bắt buộc có phân kho thật (của chi nhánh lập hoặc chi nhánh con cháu); chi nhánh
  //   chưa thiết lập kho thì khai phân kho trước, không còn "kho mặc định" trống. Phiếu đã duyệt trước đây giữ nguyên (đóng góp)
  // chỉ mục đích Hàng hoá (nhóm TK kho 156); CCDC, NVL, tài sản, dịch vụ / chi phí không bắt phân kho
  const laHangHoa = doc.kind !== 'receipt' || !doc.purposeCode || String((await trx.selectFrom('stock_purposes').select('stock_account_group').where('tenant_id', '=', tenantId)
    .where('code', '=', doc.purposeCode).executeTakeFirst())?.stock_account_group ?? '').split(',').some((g) => g.trim() && '1561'.startsWith(g.trim()));
  if (laHangHoa && ['receipt', 'return', 'exchange', 'gift_in'].includes(doc.kind) && !mdd?.khongQuaKho && doc.status !== 'approved') {
    const thieu = doc.lines.filter((l) => l.sku && !(l.warehouseCode || doc.warehouseCode));
    if (thieu.length) checks.push({ level: 'error', code: 'warehouse_missing', blocking: true, lineKey: thieu[0]!.lineKey,
      text: `Chưa chọn phân kho cho ${thieu.length === doc.lines.length ? 'phiếu' : `dòng ${thieu.map((l) => l.sku).join(', ')}`} — chọn phân kho ở đầu phiếu; chi nhánh chưa có phân kho thì bấm + bên ô Phân kho để khai (kho của chi nhánh lập hoặc chi nhánh con)` });
  }
  // [2026-12-23 03:00 PM Nguyễn Văn Thủy] LOI-HDSD-#8 — chứng từ chi phí phân bổ vào phiếu nhập: xem hạch toán khớp lúc ghi sổ — Nợ TK kho (phiếu nhập kho)
  //   hoặc TK Nợ của dòng phiếu nhập không qua kho, không phải TK chi phí của mục đích (posting.ts) (đóng góp)
  let tkPb: string | undefined;
  if (mdd?.khongQuaKho && !mdd.loaiThe && (doc.phanBoVao ?? []).length) {
    const md = await import('./muc-dich-dong.js');
    const rc = docs.filter((x) => x.kind === 'receipt' && x.status === 'approved' && (doc.phanBoVao ?? []).includes(x.id));
    const tks = await Promise.all(rc.map(async (r) => { const m = await md.mucDichPhieu(trx, tenantId, r); return m.khongQuaKho ? m.tkDong(r.lines.find((l) => l.lineType === 'buy') ?? {}) : accounts.stock; }));
    tkPb = tks.find(Boolean);
  }
  const entries = postingFor(doc, calc, { accounts, ...(tkPb ? { lineAccount: () => tkPb } : mdd ? { lineAccount: mdd.tkDong } : {}) });
  let invoiceQty: Analysis['invoiceQty'];
  if (doc.kind === 'receipt' && invoicesOf(doc).length) {
    const q = await invoiceQtyForReceipt(trx, tenantId, doc, docs);
    const u2 = { ...units, ...(await unitsOf(trx, tenantId, q.list.flatMap((x) => x.lines.map((l) => l.sku)).filter((x) => !units[x]))) };
    invoiceQty = { bySku: Object.fromEntries(invoiceQtyBySku(q.list, u2)), grossBySku: Object.fromEntries(invoiceGrossBySku(q.list)), invoices: q.list.map((x) => x.key), missing: q.missing, shared: q.shared };
  }
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.3 tài liệu 30: quy tắc kiểm soát 3 mức — thiếu hợp đồng, phạm vi chi nhánh / đăng ký, tỷ lệ đổi trả;
  // lệch giá, vượt hạn mức theo mức đã chọn. Phiếu đã duyệt không kiểm lại (đóng góp)
  const issues: { rule: ControlRule; text: string }[] = [];
  if (doc.partnerCode && doc.kind !== 'gift_out' && (doc as { status?: string }).status !== 'approved') {
    if (!doc.contractCode) { if (!(Boolean(settings.simpleReceipt) && doc.kind === 'receipt') && !(await internalPartners(trx, tenantId, [doc.partnerCode])).has(doc.partnerCode)) issues.push({ rule: 'hd.thieu', text: 'Phiếu mua chưa theo hợp đồng — chọn hợp đồng của nhà cung cấp, hoặc bấm Mua lẻ' }); }
    else {
      const { terms } = await contractTermsAt(trx, tenantId, doc.contractCode, ngayCT(doc).slice(0, 10));
      issues.push(...await contractScopeIssues(trx, tenantId, doc, terms, isObligationDoc(doc.kind, doc.refIds)));
      // [2026-12-12 09:00 AM Nguyễn Văn Thủy] DOITRA — đổi trả: tỷ lệ cả hợp đồng + từng nhãn hàng, trong N ngày, date hàng trả; luôn hiện
      //   mức đã dùng / còn được trả cho người lập (thông tin), điểm vượt theo quy tắc kiểm soát "doi-tra" (đóng góp)
      if (doc.kind === 'return' || doc.kind === 'exchange') {
        const { kiemDoiTra } = await import('@bizcity/mua-hang-domain');
        const coNhan = await withBrands(trx, tenantId, doc);
        const maNhan = [...new Set(coNhan.lines.map((l) => l.brandCode).filter((x): x is string => Boolean(x)))];
        const tenNhan = new Map(maNhan.length ? (await trx.selectFrom('item_classes').select(['code', 'name']).where('tenant_id', '=', tenantId).where('code', 'in', maNhan).execute()).map((r) => [r.code, r.name]) : []);
        const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));
        // [2026-12-12 02:00 AM Nguyễn Văn Thủy] DOITRA — % riêng từng nhãn + số lượng tối đa từng mã (quy ĐVT nhỏ nhất theo ĐVT khai ở mặt hàng) (đóng góp)
        const maTra = [...new Set(coNhan.lines.map((l) => l.sku).filter(Boolean))];
        const dvt = maTra.length && num(terms.returnQtyPct) ? await trx.selectFrom('product_units').select(['sku', 'unit', 'ratio']).where('tenant_id', '=', tenantId).where('sku', 'in', maTra).execute() : [];
        const tiLe = new Map(dvt.map((u) => [`${u.sku}|${u.unit.toLowerCase()}`, Number(u.ratio) || 1]));
        const goc = new Map(dvt.filter((u) => Number(u.ratio) === 1).map((u) => [u.sku, u.unit]));
        const brandPct = terms.returnBrandPct && typeof terms.returnBrandPct === 'object' && !Array.isArray(terms.returnBrandPct) ? (terms.returnBrandPct as Record<string, number>) : {};
        const kq = kiemDoiTra({ ...coNhan, id: (doc as { id?: string }).id }, docs, { returnPct: num(terms.returnPct), returnDays: num(terms.returnDays), returnDateMin: num(terms.returnDateMin), returnDateMax: num(terms.returnDateMax), returnBrandPct: brandPct, returnQtyPct: num(terms.returnQtyPct) },
          { tenNhan: (c) => tenNhan.get(c) ?? c, tiLe: (sku, unit) => tiLe.get(`${sku}|${unit.toLowerCase()}`) ?? 1, dvtGoc: (sku) => goc.get(sku) ?? '' });
        if (kq.tomTat) checks.push({ level: 'info', code: 'return_usage', text: kq.tomTat });
        for (const t of kq.vuot) issues.push({ rule: 'doi-tra', text: t });
      }
    }
  }
  checks = applyControls(checks, settings.controls ?? controlsOf({}), issues);
  checks.push(...await acc41TongHop(trx, tenantId));
  return { prices, units, calc, checks, credit, entries, blocking: checks.filter((c) => c.blocking), prepayment: pre.amount, refOrder, priceHistory: history, accounts, priceWarnPct: settings.priceWarnPct, invoiceQty, ...(blockedOut.length ? { blockedPolicies: blockedOut } : {}) };
}

/** CKTT trên phiếu trả tiền: phải trả cho phiếu nhập có CKTT, trả trong hạn, trả đủ phần còn lại sau CKTT, đúng số tiền CKTT. */
export async function ckttCheck(trx: Db, tenantId: string, doc: PDoc, docs: StoredDoc[]): Promise<string | null> {
  const r = docs.find((d) => d.kind === 'receipt' && d.status === 'approved' && (doc.refIds ?? []).includes(d.id));
  if (!r) return 'Chiết khấu thanh toán chỉ ghi khi phiếu trả tiền chọn đúng phiếu nhập được hưởng';
  const pct = r.cktt?.pct ?? 0;
  if (!pct) return `Phiếu nhập ${r.docNo} không có chiết khấu thanh toán`;
  if (!r.dueDate || doc.docDate > r.dueDate) return `Trả ngày ${doc.docDate.split('-').reverse().join('/')} quá hạn ${r.dueDate?.split('-').reverse().join('/') ?? ''}: không được hưởng CKTT`;
  const expect = Math.round((r.totals.total * pct) / 100);
  if (Math.abs((doc.ckttAmount ?? 0) - expect) > 1) return `CKTT của phiếu ${r.docNo} là ${expect.toLocaleString('vi-VN')} (${Number(pct).toLocaleString('vi-VN')}%), phiếu ghi ${(doc.ckttAmount ?? 0).toLocaleString('vi-VN')}`;
  const open = await openOf(trx, tenantId, evKeys(r));
  if ((doc.amount ?? 0) + expect < open - 1) return `Chưa trả đủ: còn nợ ${open.toLocaleString('vi-VN')}, trả ${(doc.amount ?? 0).toLocaleString('vi-VN')} + CKTT ${expect.toLocaleString('vi-VN')}`;
  return null;
}

export { ACC };

/**
 * Khoản phải trả NCC còn mở theo HẠN, cùng cách tính với Công nợ đến hạn (MH05): phiếu nhập có lịch trả nhiều đợt thì xét
 * TỪNG ĐỢT (tiền đã trả trừ dần từ đợt sớm nhất), không lấy hạn của cả hoá đơn; phiếu "công nợ cố định" không có hạn
 * (dueDate null — không bao giờ quá hạn), số dư đầu kỳ không khai hạn cũng vậy. Không truyền partnerCode = mọi NCC.
 */
export async function openDueOf(trx: Db, tenantId: string, docs: StoredDoc[], asOf: string, partnerCode?: string): Promise<{ partnerCode: string; docNo: string; dueDate: string | null; remaining: number }[]> {
  let q = trx.selectFrom('debt_items as i').innerJoin('partners as p', 'p.id', 'i.partner_id').leftJoin('accounting_events as e', 'e.id', 'i.event_id')
    .select(['p.code', 'i.event_id', 'i.doc_no', 'i.due_date', 'i.amount', 'i.settled_amount', 'e.doc_type', sql<string | null>`e.payload->>'dueDate'`.as('explicit_due')])
    .where('i.tenant_id', '=', tenantId).where('i.side', '=', 'credit').where('i.account_code', 'like', '331%').where(sql<boolean>`i.amount > i.settled_amount`);
  if (partnerCode) q = q.where('p.code', '=', partnerCode);
  const items = await q.execute();
  const byEvent = new Map<string, StoredDoc>();
  for (const d of docs) for (const l of d.links) byEvent.set(l.eventId, d);
  const out: { partnerCode: string; docNo: string; dueDate: string | null; remaining: number }[] = [];
  for (const i of items) {
    const amount = toNumber(i.amount), paid = toNumber(i.settled_amount);
    const d = byEvent.get(String(i.event_id));
    // Số dư đầu kỳ không khai hạn: không có hạn (không bao giờ quá hạn), giống phiếu "công nợ cố định".
    const openingNoDue = !d && i.doc_type === 'opening' && !/^\d{4}-\d{2}-\d{2}$/.test(i.explicit_due ?? '');
    if (openingNoDue || (d?.kind === 'receipt' && noDueDate(d))) out.push({ partnerCode: i.code, docNo: i.doc_no, dueDate: null, remaining: amount - paid });
    else if (d?.schedule?.length && d.kind === 'receipt') {
      for (const s of scheduleStatus(d.schedule, paid, asOf)) if (s.remaining > 0) out.push({ partnerCode: i.code, docNo: i.doc_no, dueDate: s.dueDate, remaining: s.remaining });
    } else out.push({ partnerCode: i.code, docNo: i.doc_no, dueDate: String(i.due_date).slice(0, 10), remaining: amount - paid });
  }
  return out;
}

/** Khoản nợ NCC quá hạn tính tới ngày asOf (hạn < asOf), cũ nhất trước. */
export async function overdueOf(trx: Db, tenantId: string, partnerCode: string, docs: StoredDoc[], asOf: string): Promise<{ docNo: string; dueDate: string; remaining: number }[]> {
  return (await openDueOf(trx, tenantId, docs, asOf, partnerCode)).filter((x): x is typeof x & { dueDate: string } => x.dueDate !== null && x.dueDate < asOf)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** Kiểm tra theo sổ / theo chứng từ khác: nợ quá hạn của NCC, trả quá số đã nhập, xuất quà vượt tồn / sai chương trình. */
async function extraChecks(trx: Db, tenantId: string, doc: PDoc, docs: StoredDoc[], _s: PurchaseSettings): Promise<Check[]> {
  const out: Check[] = [];
  // Dòng hàng: SL phải > 0, ĐVT phải là ĐVT đã khai của mặt hàng (gửi thẳng lên máy chủ cũng không lọt) — chặn duyệt, nháp vẫn lưu được.
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH — mục đích Chi phí (không qua kho, không khai thẻ): dịch vụ không cần ĐVT → bỏ kiểm ĐVT. Hàng hoá, CCDC, TSCĐ:
  //   bắt buộc ĐVT; ĐVT hoá đơn chưa khai cho mã / phiếu chọn ĐVT khác hoá đơn → cảnh báo (người dùng tự + ĐVT, quy đổi) (đóng góp)
  const mdd = doc.kind === 'receipt' ? await (await import('./muc-dich-dong.js')).mucDichPhieu(trx, tenantId, doc) : null;
  const chiPhi = Boolean(mdd?.khongQuaKho && !mdd.loaiThe);
  const goods = doc.lines.filter((l) => l.sku && !l.newItem);
  const units = chiPhi ? {} as Awaited<ReturnType<typeof unitsOf>> : await unitsOf(trx, tenantId, goods.map((l) => l.sku));
  const fold = (x: string) => x.trim().toLowerCase();
  for (const l of goods) {
    if (!(l.qty > 0)) out.push({ level: 'error', code: 'qty_zero', blocking: true, lineKey: l.lineKey, text: `${l.sku}: số lượng phải lớn hơn 0` });
    // CCDC / TSCĐ chưa gắn mã hàng (mã tạm hàng NCC): ĐVT theo dõi trên thẻ, không kiểm theo danh mục.
    // CCDC / TSCĐ không khai ĐVT (theo dõi trên thẻ) — không chặn duyệt; có ĐVT thì vẫn kiểm như hàng hoá.
    if (chiPhi || (mdd?.loaiThe && (l.sku.startsWith('~') || !l.unit?.trim() || !units[l.sku]?.length))) continue;
    const us = units[l.sku];
    // Mã không có trong danh mục / dòng bỏ trống ĐVT: không nhập kho được (không quy đổi được) — chặn duyệt.
    if (!us?.length) {
      // Mã có trong danh mục nhưng chưa khai ĐVT (thường là mã dịch vụ) — báo đúng nguyên nhân thay vì "chưa có mã".
      const co = await trx.selectFrom('products').select('sku').where('tenant_id', '=', tenantId).where('sku', '=', l.sku).executeTakeFirst();
      out.push({ level: 'error', code: 'sku_unknown', blocking: true, lineKey: l.lineKey, text: co
        ? `${l.sku}: mã chưa khai ĐVT nên không nhập kho được — khai ĐVT ở danh mục, hoặc chọn mục đích Chi phí nếu đây là dịch vụ`
        : `${l.sku}: mã chưa có trong danh mục mặt hàng — chọn mã có sẵn hoặc khai mặt hàng trước` });
      continue;
    }
    if (!l.unit?.trim()) { out.push({ level: 'error', code: 'unit_unknown', blocking: true, lineKey: l.lineKey, text: `${l.sku}: chưa chọn ĐVT (có: ${us.map((u) => u.unit).join(', ')})` }); continue; }
    if (!us.some((u) => fold(u.unit) === fold(l.unit))) { out.push({ level: 'error', code: 'unit_unknown', blocking: true, lineKey: l.lineKey, text: `${l.sku}: ĐVT "${l.unit}" chưa khai cho mặt hàng (đang có: ${us.map((u) => u.unit).join(', ')})` }); continue; }
    const hd = l.nccUnit?.trim();
    if (hd && !us.some((u) => fold(u.unit) === fold(hd))) out.push({ level: 'warn', code: 'unit_invoice', lineKey: l.lineKey, text: `${l.nccName || l.sku}: hoá đơn ghi ĐVT "${hd}", mã ${l.sku} chưa khai ĐVT này — bấm + cạnh ô ĐVT để thêm ĐVT và quy đổi` });
    else if (hd && fold(hd) !== fold(l.unit)) out.push({ level: 'warn', code: 'unit_invoice', lineKey: l.lineKey, text: `${l.nccName || l.sku}: phiếu chọn ĐVT "${l.unit}", hoá đơn ghi "${hd}"` });
  }
  // [2026-12-05 11:20 AM Nguyễn Văn Thủy] HD — dịch vụ dùng chung bảng mặt hàng nhưng KHÔNG có tồn kho (Universal Item Master T06): phiếu có nhập / xuất kho
  // chứa mặt hàng thuộc loại tính chất Dịch vụ → chặn, hướng sang chứng từ chi phí từ hoá đơn (MH22) (đóng góp)
  // [2026-12-08 11:40 AM Nguyễn Văn Thủy] MH — mọi chứng từ mua là nhập kho, kể cả dịch vụ (theo dõi tồn dịch vụ đã mua, xuất dùng theo mục đích) — bỏ chặn dịch vụ nhập kho (đóng góp)
  if ((doc.kind === 'receipt' || doc.kind === 'order') && doc.partnerCode) {
    const overdue = await overdueOf(trx, tenantId, doc.partnerCode, docs, doc.docDate);
    const amt = overdue.reduce((s, x) => s + x.remaining, 0);
    if (amt > 0) out.push({ level: 'warn', code: 'credit_overdue', text: `NCC đang có ${overdue.length} khoản nợ quá hạn, tổng ${amt.toLocaleString('vi-VN')} (khoản cũ nhất hạn ${overdue[0]!.dueDate.split('-').reverse().join('/')}) — nên thanh toán trước khi nhập thêm` });
  }
  // Trả / đổi trả đi: không quá số đã nhận ở phiếu gốc trừ phần đã trả ở phiếu khác.
  if ((doc.kind === 'return' || doc.kind === 'exchange') && doc.refIds?.length) {
    const orig = docs.filter((x) => x.kind === 'receipt' && (doc.refIds ?? []).includes(x.id));
    // Chỉ phiếu trả ĐÃ DUYỆT mới tính là đã trả: phiếu nháp / chờ duyệt chưa đi đâu, duyệt nó thì kiểm lại lúc đó.
    const others = docs.filter((x) => x.id !== doc.id && x.status === 'approved' && (x.kind === 'return' || x.kind === 'exchange') && (x.refIds ?? []).some((r) => (doc.refIds ?? []).includes(r)));
    const qty = (ds: PDoc[], f: (l: PDoc['lines'][number], d: PDoc) => boolean) => {
      const m = new Map<string, number>();
      for (const d of ds) for (const l of d.lines) if (f(l, d)) m.set(l.sku, (m.get(l.sku) ?? 0) + l.qty);
      return m;
    };
    const got = qty(orig, () => true);
    const back = qty(others, (l, d) => d.kind === 'return' || l.dir === 'out');
    const now = qty([doc], (l) => doc.kind === 'return' || l.dir === 'out');
    for (const [sku, q] of now) {
      const can = (got.get(sku) ?? 0) - (back.get(sku) ?? 0);
      if (q > can) out.push({ level: 'error', code: 'return_over', blocking: true, text: `${sku}: trả ${q} nhưng phiếu gốc ${orig.map((o) => o.docNo).join(', ')} chỉ còn ${Math.max(0, can)} có thể trả (đã nhận ${got.get(sku) ?? 0}, đã trả ${back.get(sku) ?? 0})` });
    }
  }
  if (doc.kind === 'gift_in') for (const l of doc.lines.filter((x) => !(x.price > 0))) out.push({ level: 'error', code: 'gift_value', blocking: true, lineKey: l.lineKey, text: `${l.sku || 'Dòng quà'}: nhập giá trị hợp lý / ĐVT để ghi sổ (Nợ 1561 / Có 711)` });
  // Xuất quà: không vượt tồn quà tại chi nhánh; chương trình phải có quà nhập.
  if (doc.kind === 'gift_out') {
    const approved = docs.filter((x) => x.status === 'approved' && x.id !== doc.id && x.branchCode === doc.branchCode);
    for (const l of doc.lines) {
      const inQty = approved.filter((x) => x.kind === 'gift_in' || (x.kind === 'receipt' && (x.gift || x.lines.some((y) => y.lineType === 'gift_consumer'))))
        .flatMap((x) => x.lines.filter((y) => y.sku === l.sku && (x.gift || x.kind === 'gift_in' || y.lineType === 'gift_consumer') && (!l.program || (y.program ?? x.gift?.program ?? '') === l.program))).reduce((s, y) => s + y.qty, 0);
      const outQty = approved.filter((x) => x.kind === 'gift_out').flatMap((x) => x.lines.filter((y) => y.sku === l.sku && (!l.program || y.program === l.program))).reduce((s, y) => s + y.qty, 0);
      const left = inQty - outQty;
      if (l.qty > left) out.push({ level: 'error', code: 'gift_over', blocking: true, lineKey: l.lineKey, text: `${l.sku}: xuất ${l.qty} nhưng tồn quà${l.program ? ` chương trình ${l.program}` : ''} tại chi nhánh chỉ còn ${Math.max(0, left)}` });
      if (l.program && inQty === 0) out.push({ level: 'warn', code: 'gift_program', lineKey: l.lineKey, text: `${l.sku}: chưa có quà nào nhập theo chương trình ${l.program} — kiểm tra lại chương trình` });
    }
  }
  return out;
}
