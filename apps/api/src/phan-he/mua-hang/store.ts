// @bizcity-layer D modules/mua-hang
// [2026-12-22 04:08 PM Võ Hoàng] S047-19 — lát C: nhận CK ghi tay qua laCkTrenPhieu của domain, không so chữ 'Trên phiếu' (dữ liệu giữ nguyên) (đóng góp)
// [2026-11-01 12:16 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — số phiếu mua lấy từ documentNumbers.next của Kernel (documents.numbering), khoá dãy mh:<loại> giữ nguyên; thôi ghi document_sequences (A-17)
/**
 * Lưu / đọc chứng từ và chính sách mua hàng (bảng purchase_documents, purchase_policies — db/migrations/0010_mua_hang.sql).
 * Khuôn trả ra giao diện là PDoc / Policy của '@bizcity/mua-hang-domain' (cùng khuôn bộ máy tính).
 */
import { sql } from 'kysely';
import { documentNumbers } from '../../kernel/public.js';
import { z } from 'zod';
import { unitsOf } from './gia-mua.js';
import { checkContractItems } from './pham-vi-hop-dong.js';
import { cacBuocDuyet, duyetOf, laCkTrenPhieu, phieuNhapZ, ACTIVATION_KINDS, PURCHASE_KINDS, amountTax, termFromRule, type DocCalc, type PDoc, type Policy, type PolicyKind, type PolicyDocStatus, type PolicySnapshot, type PolicyVersion } from '@bizcity/mua-hang-domain';
import { contentHash } from '@bizcity/platform/core/documents';
import { listPolicyVersions, registerPolicyVersion, retirePolicy } from '@bizcity/platform/core/policies';
import { settingsToday } from '@bizcity/platform/core/settings';
import { db, toNumber, type Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { buocChinhSach } from './duyet-nhieu-cap.js'; // [2026-12-30 01:25 PM Nguyễn Văn Thủy] VONG-DOI (đóng góp)

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày theo dạng YYYY-MM-DD');
const code = z.string().trim().min(1).max(64);

export const lineSchema = z.object({
  lineKey: z.string().trim().min(1).max(64),
  sku: z.string().trim().max(64),
  name: z.string().trim().max(500).default(''),
  unit: z.string().trim().max(32).default(''),
  qty: z.number().finite().min(0),
  price: z.number().finite().min(0).default(0),
  discountPct: z.number().finite().min(0).max(100).optional(),
  discountAmt: z.number().finite().min(0).optional(),
  // [2026-12-01 11:15 AM kiennt] NT-MH-037 — đơn đặt: đơn giá sửa tay, giao diện không tự đưa về giá hợp đồng (đóng góp)
  priceManual: z.boolean().optional(),
  // [2026-12-10 kiennt] NT-MH-055 — số sửa tay Thành tiền chưa thuế / Tiền thuế theo hoá đơn GTGT; base / taxCode = số tính và thuế suất lúc sửa (đóng góp)
  invoiceFix: z.object({
    beforeTax: z.number().finite().optional(), tax: z.number().finite().optional(),
    base: z.number().finite(), taxCode: z.string().trim().max(16),
  }).optional().transform((x) => (x && (x.beforeTax !== undefined || x.tax !== undefined) ? {
    ...(x.beforeTax !== undefined ? { beforeTax: Math.round(x.beforeTax) } : {}), ...(x.tax !== undefined ? { tax: Math.round(x.tax) } : {}), base: x.base, taxCode: x.taxCode,
  } : undefined)),
  taxCode: z.string().trim().min(1).max(16).default('V08'),
  lineType: z.enum(['buy', 'gift_seller', 'gift_consumer']).default('buy'),
  // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô Xuất VAT của dòng thay cột Z (TACHZ); false = không hoá đơn, tách sang chứng từ số + "Z".
  //   Không gửi = máy chủ điền mặc định (kế thừa đơn đặt / chính sách mua / ô Khai thuế của mặt hàng) — xuat-vat-mua.ts (đóng góp)
  xuatVat: z.boolean().nullish().transform((x) => x ?? undefined),
  chinhSachXuatVat: z.string().trim().max(64).optional(),
  lotNo: z.string().trim().max(64).optional(),
  /** [2026-12-07 Nguyễn Văn Thủy] VD — Mua dịch vụ: TK chi phí của dòng (đóng góp) */
  /** [2026-12-08 10:00 PM Nguyễn Văn Thủy] TS — mã thẻ CCDC / TSCĐ / chờ phân bổ khai trên dòng (đóng góp) */
  assetCodes: z.array(z.string().trim().min(1).max(64)).max(1000).optional(),
  account: z.string().trim().regex(/^[0-9]{3,10}$/, 'TK Nợ phải là số tài khoản').optional().or(z.literal('')).transform((x) => x || undefined),
  /** [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — cột TK trên lưới phiếu mua (như mẫu): TK công nợ (Có) và TK thuế GTGT của dòng kế toán chọn; trống = theo ACC41 (đóng góp) */
  accounts: z.object({
    payable: z.string().trim().regex(/^[0-9]{3,10}$/, 'TK công nợ phải là số tài khoản').optional().or(z.literal('')).transform((x) => x || undefined),
    tax: z.string().trim().regex(/^[0-9]{3,10}$/, 'TK thuế GTGT phải là số tài khoản').optional().or(z.literal('')).transform((x) => x || undefined),
  }).optional().transform((x) => (x?.payable || x?.tax ? { ...(x.payable ? { payable: x.payable } : {}), ...(x.tax ? { tax: x.tax } : {}) } : undefined)),
  /** [2026-12-07 Nguyễn Văn Thủy] Mua dịch vụ: hoá đơn của dòng; số trống = không có hoá đơn (đóng góp) */
  invoice: z.object({ no: z.string().trim().max(32), serial: z.string().trim().max(32).optional(), date: day.optional() }).optional()
    .transform((x) => (x?.no ? { no: x.no, ...(x.serial ? { serial: x.serial } : {}), ...(x.date ? { date: x.date } : {}) } : undefined)),
  expDate: day.optional(),
  mfgDate: day.optional(),
  program: z.string().trim().max(64).optional(),
  /** [2026-11-26 12:10 AM Nguyễn Văn Thủy] MH-KM — mã CTKM đang áp vào dòng, máy chủ ghi lúc lưu (đóng góp) */
  ctkm: z.array(z.string().trim().max(64)).max(30).optional(),
  dir: z.enum(['out', 'in']).optional(),
  autoGift: z.boolean().optional(),
  /** Nhãn của mặt hàng — máy chủ ghi lại theo danh mục khi lưu (giá trị gửi lên chỉ dùng khi mã chưa có trong danh mục). */
  brandCode: z.string().trim().max(64).optional(),
  note: z.string().trim().max(500).optional(),
  pack: z.number().finite().positive().optional(),
  // [2026-12-08 02:30 PM Nguyễn Văn Thủy] MH — bỏ mục đích từng dòng: chỉ một mục đích ở đầu phiếu (purposeCode của phiếu); dữ liệu cũ gửi lên thì bỏ qua (đóng góp)
  nccSku: z.string().trim().max(64).optional(),
  nccName: z.string().trim().max(500).optional(),
  nccUnit: z.string().trim().max(50).optional(),
  barcode: z.string().trim().max(500).optional(),
  newItem: z.boolean().optional(),
  refLineKey: z.string().trim().max(64).optional(),
  stockInfo: z.record(z.string(), z.number().finite()).optional(),
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — phân kho / chi nhánh nhận (đơn giao nhiều nơi) / khoản mục của từng dòng (đóng góp)
  warehouseCode: z.string().trim().max(64).optional().or(z.literal('')).transform((x) => x || undefined),
  branchCode: z.string().trim().max(64).optional().or(z.literal('')).transform((x) => x || undefined),
  costItem: z.string().trim().max(64).optional().or(z.literal('')).transform((x) => x || undefined),
  family: z.array(z.object({ sku: z.string().max(64), kind: z.string().max(80), tonKho: z.number().finite(), tonShop: z.number().finite(), banShop: z.number().finite(), dangDat: z.number().finite(), maxKho: z.number().finite().optional(), maxShop: z.number().finite().optional(), diDuong: z.number().finite().optional(), banThangTruoc: z.number().finite().optional() })).max(50).optional(),
});

/** Điều khoản thanh toán (dùng cho chính sách payment_term và điều khoản riêng của phiếu). */
const termSchema = z.object({
  basis: z.enum(['receipt_date', 'invoice_date', 'order_date', 'fixed', 'immediate', 'prepay']),
  days: z.number().int().min(0).max(3650).default(0),
  workingDays: z.boolean().default(false),
  dayType: z.enum(['working', 'working6', 'calendar']).optional(),
  payDays: z.array(z.number().int().min(1).max(31)).max(10).optional(),
  monthDay: z.number().int().min(1).max(31).optional(),
});

/** Khuôn chứng từ gửi lên (thêm / sửa / phân tích). Tổng tiền máy chủ tự tính. */
export const docInputSchema = z.object({
  id: z.string().optional(),
  kind: z.enum(PURCHASE_KINDS as [string, ...string[]]),
  docNo: z.string().trim().max(64).default(''),
  docDate: day,
  branchCode: code,
  /** Chi nhánh đang làm việc của người lập (đại diện nơi lập) — ghi một lần lúc lập, không đổi khi sửa. */
  workBranchCode: z.string().trim().max(64).optional().or(z.literal('')).transform((x) => x || undefined),
  /** Bộ phận (thuộc chi nhánh của chứng từ). */
  departmentCode: z.string().trim().max(64).optional().or(z.literal('')).transform((x) => x || undefined),
  partnerCode: code,
  brandCode: z.string().trim().max(64).optional().nullable().transform((x) => x || undefined),
  priceIncludesVat: z.boolean().default(true),
  invoice: z.object({ no: z.string().trim().min(1).max(32), serial: z.string().trim().max(32).optional(), date: day, total: z.number().finite().optional() }).optional(),
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — phiếu nhập nhiều hoá đơn (hoá đơn đầu = invoice) + đơn giao nhiều kho (tham chiếu) (đóng góp)
  invoices: z.array(z.object({ no: z.string().trim().min(1).max(32), serial: z.string().trim().max(32).optional().or(z.literal('')).transform((x) => x || undefined), date: day, total: z.number().finite().optional(),
    supplierInvoiceId: z.string().regex(/^[1-9][0-9]*$/).optional(), adjusts: z.string().trim().max(80).optional().or(z.literal('')).transform((x) => x || undefined), note: z.string().trim().max(300).optional(),
    by: z.string().max(120).optional(), at: z.string().max(40).optional() })).max(50).optional(),
  deliveryWarehouses: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
  receiveBranches: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
  orderDiscount: z.object({ pct: z.number().min(0).max(100).optional(), amount: z.number().min(0).optional() }).optional(),
  term: termSchema.optional(),
  receivedDate: day.optional(),
  invoiceFix: z.object({ from: day, to: day }).optional(),
  /** Nhập ngoài đơn: chỉ nhận lý do từ người lập; người duyệt / rà soát do máy chủ ghi. */
  outsideOrder: z.object({ reason: z.string().trim().max(500) }).optional(),
  // [2026-12-04 09:02 PM Nguyễn Văn Thủy] HD — mục đích mua của phiếu (tài liệu 40 B1) (đóng góp)
  purposeCode: z.string().trim().max(32).optional(),
  // [2026-12-09 kiennt] NT-MH-053 — cách ghi tăng của mục đích TSCĐ / CCDC / chờ phân bổ: 'cho' = Chờ ghi tăng; trống = Ghi tăng ngay (đóng góp)
  cachGhiTang: z.enum(['cho']).optional(),
  /** Mã chính sách bỏ tích trên phiếu này (không áp). */
  skipPolicies: z.array(z.string().trim().min(1).max(64)).max(200).optional(),
  cktt: z.object({ pct: z.number().min(0).max(100) }).optional(),
  lines: z.array(lineSchema).max(2000).default([]),
  schedule: z.array(z.object({ seq: z.number().int(), dueDate: day, amount: z.number().finite().positive() })).max(60).optional(),
  amount: z.number().finite().min(0).optional(),
  method: z.enum(['bank', 'cash']).optional(),
  moneyAccount: z.string().trim().max(20).regex(/^11[12]/, 'Tài khoản tiền phải là 111* (tiền mặt) hoặc 112* (ngân hàng)').optional().or(z.literal('')),
  ckttAmount: z.number().finite().min(0).optional(),
  // [2026-12-07 Nguyễn Văn Thủy] VD bước 8 — phiếu nhập trả ngay (đóng góp)
  purchaseCost: z.boolean().optional(),
  buyMode: z.enum(['goods', 'service']).optional(),
  // [2026-12-15 Nguyễn Văn Thủy] CSTM — ghi sổ phiếu thưởng / hỗ trợ theo nhóm KT (KT01 goods · KT02 fin_income · KT03 service · KT04 expense_offset · KT05 other_income) (đóng góp)
  rebateAs: z.enum(['goods', 'fin_income', 'service', 'expense_offset', 'other_income']).optional(),
  tenHienThi: z.enum(['minh', 'ncc']).optional(),
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — người giao hàng, nhân viên mua hàng, số chứng từ gốc kèm theo, ngày chứng từ (đóng góp)
  nguoiGiao: z.string().trim().max(200).optional().or(z.literal('')).transform((x) => x || undefined),
  nvMua: z.string().trim().max(200).optional().or(z.literal('')).transform((x) => x || undefined),
  kemTheo: z.number().int().min(0).max(9999).optional(),
  ngayChungTu: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')).transform((x) => x || undefined),
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — dòng ghi chú trên bảng hàng, mã / đường dẫn tra cứu hoá đơn điện tử (đóng góp)
  ghiChuDong: z.array(z.object({ key: z.string().min(1).max(40), sau: z.string().max(40).optional(), text: z.string().max(500) })).max(200).optional(),
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — trả tiền theo hoá đơn: TK chiết khấu thanh toán (5* / 7*) (đóng góp)
  phanBoVao: z.array(z.string().max(64)).max(50).optional(),
  phanBoTay: z.record(z.string().max(64), z.number().finite().min(0)).optional(),
  tkChietKhau: z.string().trim().max(20).regex(/^[57]/, 'TK chiết khấu thanh toán phải là TK đầu 5 hoặc 7').optional().or(z.literal('')).transform((x) => x || undefined),
  maTraCuu: z.string().trim().max(100).optional().or(z.literal('')).transform((x) => x || undefined),
  linkTraCuu: z.string().trim().max(500).optional().or(z.literal('')).transform((x) => x || undefined),
  stockReceiptKey: z.string().regex(/^kho:nk:[A-Za-z0-9-]{8,64}$/, 'Phiếu nhập kho không hợp lệ').optional().or(z.literal('')).transform((x) => x || undefined),
  discountMode: z.object({ mode: z.enum(['pct', 'amount']), value: z.number().min(0), basis: z.enum(['gia_tri', 'so_luong', 'tu_nhap']).optional() }).optional(), // [2026-12-13 Nguyễn Văn Thủy] UXMH — basis (đóng góp)
  payNow: z.object({ method: z.enum(['bank', 'cash']), moneyAccount: z.string().trim().max(20).regex(/^11[12]/, 'Tài khoản tiền phải là 111* hoặc 112*').optional().or(z.literal('')).transform((x) => x || undefined),
    receiver: z.string().trim().max(255).optional().or(z.literal('')).transform((x) => x || undefined), reason: z.string().trim().max(1000).optional().or(z.literal('')).transform((x) => x || undefined) }).optional(),
  receiver: z.string().trim().max(255).optional().or(z.literal('')).transform((x) => x || undefined),
  taxCode: z.string().trim().max(16).optional(),
  costType: z.enum(['van_chuyen', 'boc_xep', 'luu_kho', 'bao_hiem', 'kiem_dinh', 'khac']).optional(),
  // [2026-11-20 khanhtd] MUA-HANG — phiếu chi phí mua: mã khoản mục (Danh mục khoản mục), kiểm có trong danh mục ở analysis (đóng góp)
  costItem: z.string().trim().max(64).optional().or(z.literal('')),
  basis: z.enum(['value', 'qty']).optional(),
  refIds: z.array(z.string().regex(/^[1-9][0-9]*$/)).max(50).optional(),
  settle: z.enum(['offset', 'pay', 'refund']).optional(),
  reason: z.string().trim().max(500).optional(),
  gift: z.object({ source: z.enum(['ncc_program', 'ncc_extra', 'self_buy']), program: z.string().trim().max(64).optional(), hasVat: z.boolean() }).optional(),
  rebate: z.object({ policyCode: z.string(), period: z.string(), base: z.number(), rate: z.number(), detail: z.array(z.string()),
    // [2026-12-15 Nguyễn Văn Thủy] CSTM — đối soát: dự kiến · NCC xác nhận · lý do chênh (đóng góp)
    expected: z.number().min(0).optional(), confirmed: z.number().min(0).optional(), diffReason: z.string().trim().max(500).optional(),
    // [2026-12-16] CSTM — kết quả thực hiện trong kỳ (điểm trưng bày, tỷ lệ đạt, sản lượng, ảnh, quyền lợi khai trương…) do chi nhánh nhập ở Theo dõi thực hiện
    thucHien: z.record(z.string(), z.unknown()).optional() }).optional(),
  allocation: z.array(z.object({ sku: z.string().min(1), name: z.string().optional(), amount: z.number().finite() })).max(2000).optional(),
  note: z.string().trim().max(1000).optional(),
  budget: z.number().finite().min(0).optional(),
  deliveryDate: day.optional(),
  deliveryWarehouse: z.string().trim().max(64).optional(),
  deliveryBranch: z.string().trim().max(64).optional().or(z.literal('')).transform((x) => x || undefined),
  warehouseCode: z.string().trim().max(64).optional(),
  /** Thuộc hợp đồng mua (mã Danh mục hợp đồng) (0163). */
  contractCode: z.string().trim().max(64).optional(),
  /** [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1: phiên bản hợp đồng đã áp dụng (máy chủ ghi) (đóng góp) */
  contractVersion: z.number().int().min(1).optional(),
  /** Kế hoạch hoá đơn đầu vào (đơn đặt khai, phiếu nhập kế thừa). */
  invoicePlan: z.object({ mode: z.enum(['with_goods', 'later', 'list', 'none']), days: z.number().int().min(0).max(365).optional(), from: z.enum(['order', 'receipt']).optional() }).optional(),
});
export type DocInput = z.infer<typeof docInputSchema>;

/** Phần lưu ở cột data (jsonb). */
const DATA_KEYS = ['priceIncludesVat', 'orderDiscount', 'term', 'cktt', 'lines', 'schedule', 'amount', 'method', 'moneyAccount', 'ckttAmount', 'taxCode', 'costType', 'costItem', 'basis', 'settle', 'reason', 'gift', 'rebate', 'allocation', 'override', 'note', 'checks', 'policyTrace', 'invoiceTotal', 'receivedDate', 'invoiceFix', 'budget', 'deliveryDate', 'deliveryWarehouse', 'warehouseCode', 'outsideOrder', 'purposeCode', 'cachGhiTang', 'skipPolicies', 'adjust', 'adjustments', 'boGhiSo', 'daXoa', 'contractCode', 'contractVersion', 'invoicePlan', 'workBranchCode', 'departmentCode', 'deliveryBranch', 'invoices', 'deliveryWarehouses', 'receiveBranches', 'payNow', 'discountMode', 'purchaseCost', 'receiver', 'buyMode', 'stockReceiptKey', 'rebateAs', 'tenHienThi', 'nguoiGiao', 'nvMua', 'kemTheo', 'ngayChungTu', 'ghiChuDong', 'maTraCuu', 'linkTraCuu', 'tkChietKhau', 'phanBoVao', 'phanBoTay', 'adjustOf', 'adjustedBy', 'huy'] as const;

type Row = Awaited<ReturnType<typeof selectDocs>>[number];
function selectDocs(trx: Db, tenantId: string) {
  return trx.selectFrom('purchase_documents').selectAll().where('tenant_id', '=', tenantId).execute();
}

/**
 * CHIẾT KHẤU TỰ ÁP CHỐT LÚC DUYỆT: CK dòng bộ máy lấy từ chính sách (bậc số lượng, CK theo mã), CK đơn (CKTM NCC), CKTT và
 * điều khoản thanh toán (hạn / công nợ cố định)
 * khi phiếu không ghi tay. Ghi ở data.frozen; phiếu đã duyệt đọc ra thì gắn sẵn vào dòng / đầu phiếu, nên mọi chỗ tính lại
 * không cần chính sách (computeDoc(d, [])) — giá vốn thực tế, tổng hợp mua, phân bổ chi phí, lịch sử giá — ra đúng như bút
 * toán, kể cả khi chính sách sau đó bị sửa / tắt. Bỏ duyệt về nháp thì bỏ qua (phiếu nháp tính lại theo chính sách hiện hành).
 * Chốt cả dòng KHÔNG được CK (0%) để chính sách thêm sau không tự áp ngược vào phiếu cũ.
 * Không chốt ĐƠN ĐẶT: lập phiếu nhập từ đơn chép dòng của đơn (giao một phần phải xét lại bậc theo SL thực nhận).
 */
export const FREEZE_KINDS = ['receipt', 'return', 'exchange'] as const;
export const FREEZE_VERSION = 3;
export interface Frozen { v?: number; lines: ({ discountPct?: number; discountAmt?: number } | null)[]; orderDiscount?: PDoc['orderDiscount']; orderDiscountLines?: string[]; cktt?: PDoc['cktt']; term?: PDoc['term'] }

/** Phiếu "công nợ cố định": không tính hạn từng phiếu — không bao giờ quá hạn (sổ công nợ vẫn ghi hạn = ngày phiếu). */
export const noDueDate = (d: Pick<PDoc, 'term'>) => d.term?.basis === 'fixed';

export function freezeOf(doc: PDoc, calc: DocCalc, policies: Policy[]): Frozen {
  const auto = (kind: string) => calc.trace.find((t) => t.kind === kind && !laCkTrenPhieu(t))?.policy;
  const rule = (code?: string) => (code ? policies.find((p) => p.code === code)?.rule : undefined);
  const lines = doc.lines.map((l, i) => {
    const c = calc.lines[i];
    if (!c || l.lineType !== 'buy' || l.discountPct !== undefined || l.discountAmt !== undefined) return null;
    const amt = c.lineDiscount - Math.round((c.gross * (c.discountPct ?? 0)) / 100);
    return { discountPct: c.discountPct ?? 0, ...(amt ? { discountAmt: amt } : {}) };
  });
  const f: Frozen = { v: FREEZE_VERSION, lines };
  if (doc.orderDiscount === undefined && (doc.kind === 'receipt' || doc.kind === 'order')) {
    const r = rule(auto('trade_discount'));
    // CK số tiền: chốt đúng số đã giảm (cộng dồn nhiều lần thì là tổng), không phải số tiền một lần của chính sách.
    f.orderDiscount = r ? (Number(r.pct) ? { pct: Number(r.pct) } : { amount: calc.orderDiscount || undefined }) : {};
    // CK trên đơn không chia vào mã đang áp riêng chương trình khác: chốt luôn các dòng được chia.
    const buy = calc.lines.filter((l) => l.lineType === 'buy');
    if (r && buy.some((l) => !l.orderDiscount) && buy.some((l) => l.orderDiscount)) f.orderDiscountLines = buy.filter((l) => l.orderDiscount).map((l) => l.lineKey);
  }
  if (doc.term === undefined && (doc.kind === 'receipt' || doc.kind === 'order')) { const r = rule(auto('payment_term')); if (r) f.term = termFromRule(r); }
  if (doc.cktt === undefined && (doc.kind === 'receipt' || doc.kind === 'order')) { const pct = Number(rule(auto('payment_discount'))?.pct) || 0; if (pct) f.cktt = { pct }; }
  return f;
}

export function withFrozen<T extends PDoc>(doc: T, f?: Frozen): T {
  if (!f) return doc;
  return {
    ...doc,
    lines: doc.lines.map((l, i) => (f.lines[i] ? { ...l, ...f.lines[i] } : l)),
    orderDiscount: doc.orderDiscount ?? f.orderDiscount,
    ...(doc.orderDiscount === undefined && f.orderDiscountLines ? { orderDiscountLines: f.orderDiscountLines } : {}),
    cktt: doc.cktt ?? f.cktt,
    term: doc.term ?? f.term,
  };
}

export interface StoredDoc extends PDoc {
  revision: number;
  links: { docKey: string; docNo: string; eventId: string; role: string }[];
  checks?: { level: string; code: string; text: string }[];
  policyTrace?: unknown[];
  totals: { beforeTax: number; tax: number; total: number };
  dueDate?: string;
  isDemo: boolean;
  createdByName: string;
  approvedBy: string | null;
  approvedAt: string | null;
  updatedAt: string;
  /** Người tạo (mã tài khoản, vd user:12), thời điểm tạo; người duyệt (mã tài khoản, ghi lúc duyệt). */
  createdBy?: string; createdAt?: string; approvedActor?: string;
  /** Nhãn hiển thị "đăng nhập (Họ tên)" — danh sách chứng từ điền (userLabels). */
  createdByLabel?: string; approvedByLabel?: string;
  /** Công nợ NCC (TK 331) phát sinh từ phiếu đã ghi sổ — danh sách chứng từ điền (withDebtStatus):
   *  owed / owedPaid  = phải trả NCC (bên Có) và số đã trả / đã đối trừ; advance / advanceUsed = NCC nợ lại mình (ứng trước, trả hàng, thưởng…) và số đã đối trừ. */
  debt?: { owed: number; owedPaid: number; advance: number; advanceUsed: number };
  /** [2026-11-15 12:00 AM Nguyễn Văn Thủy] Trạng thái sổ (withLedgerStatus): none = loại không ghi sổ (đơn đặt); not_sent = chưa duyệt, chưa gửi
   *  vào cổng chờ; pending = đang chờ định khoản (kể cả có phiên bản mới, sổ còn theo bản cũ); posted; error; cancelled (đóng góp) */
  ledger?: LedgerStatus;
  /** [2026-11-15 12:00 AM Nguyễn Văn Thủy] Đang điều chỉnh phiếu đã ghi sổ (bản nháp mới; sổ còn theo bản cũ cho tới khi duyệt) (đóng góp) */
  adjust?: AdjustInfo;
  /** Các lần điều chỉnh đã duyệt (lịch sử phiên bản). */
  adjustments?: (AdjustInfo & { approvedBy: string; approvedAt: string; changes: string[] })[];
  /** [2026-12-13 Nguyễn Văn Thủy] MH — các lần Bỏ ghi sổ (đảo bút toán, về nháp): người, lúc, lý do, chứng từ kế toán đã đảo, bản đã ghi sổ lúc đó (đóng góp) */
  boGhiSo?: { reason: string; by: string; at: string; revision: number; docNos: string[]; ban: { docNo: string; docDate: string; totals: StoredDoc['totals']; invoices: unknown[]; lines: Record<string, unknown>[] } }[];
  /** [2026-12-13 Nguyễn Văn Thủy] UXMH — đã xoá (mềm) khỏi danh sách: người, giờ; phiếu ở trạng thái Đã huỷ (đóng góp) */
  daXoa?: { by: string; at: string };
  /** [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — phiếu điều chỉnh: phiếu được điều chỉnh (trước), phiếu gốc của cả chuỗi, lý do (đóng góp) */
  adjustOf?: DieuChinhTruoc;
  /** Phiếu này đã / đang bị điều chỉnh: posted=false — phiếu điều chỉnh còn nháp (phiếu này vẫn ghi sổ, Đang điều chỉnh);
   *  posted=true — phiếu điều chỉnh đã ghi sổ, phiếu này đã đảo bút toán (Đã được điều chỉnh) */
  adjustedBy?: DieuChinhSau;
  /** Huỷ phiếu (đã ghi sổ thì đảo bút toán, khoá): người, lúc, lý do, chứng từ kế toán đã đảo */
  huy?: { by: string; at: string; reason: string; docNos?: string[] };
}
export interface DieuChinhTruoc { id: string; docNo: string; rootId: string; rootDocNo: string; reason: string }
export interface DieuChinhSau { id: string; docNo: string; by: string; at: string; posted: boolean; postedAt?: string; docNos?: string[] }
export interface AdjustInfo { reason: string; by: string; at: string; fromRevision: number; fromDocNos: string[]; snapshot?: Record<string, unknown> }
/** Loại phiếu sửa sau duyệt bằng BẢN ĐIỀU CHỈNH (ghi sổ qua cổng chờ: đảo bản cũ + ghi bản mới). Phiếu tiền (trả tiền, ứng trước) dùng huỷ. */
export const ADJUST_KINDS: readonly string[] = ['receipt', 'return', 'exchange', 'gift_in', 'gift_out', 'cost', 'rebate'];
export type LedgerStatus = 'none' | 'not_sent' | 'pending' | 'posted' | 'error' | 'cancelled';
/** Loại phiếu KHÔNG phát sinh kế toán (loại A): chỉ có trạng thái phiếu, không bao giờ vào cổng chờ / sổ. */
export const NO_LEDGER_KINDS: readonly string[] = ['order'];

/** Gắn tình trạng công nợ cho từng phiếu đã ghi sổ: cộng debt_items TK 331 của các chứng từ kế toán phiếu sinh ra (một lượt truy vấn). */
export async function withDebtStatus(trx: Db, tenantId: string, docs: StoredDoc[]): Promise<StoredDoc[]> {
  const ev = [...new Set(docs.flatMap((d) => d.links.map((l) => l.eventId)).filter(Boolean))];
  if (!ev.length) return docs;
  const rows = await trx.selectFrom('debt_items').select(['event_id', 'side', sql<string>`SUM(amount)`.as('amount'), sql<string>`SUM(settled_amount)`.as('settled')])
    .where('tenant_id', '=', tenantId).where('account_code', 'like', '331%').where('event_id', 'in', ev).groupBy(['event_id', 'side']).execute();
  const by = new Map<string, { owed: number; owedPaid: number; advance: number; advanceUsed: number }>();
  for (const r of rows) {
    const x = by.get(r.event_id) ?? by.set(r.event_id, { owed: 0, owedPaid: 0, advance: 0, advanceUsed: 0 }).get(r.event_id)!;
    if (r.side === 'credit') { x.owed += toNumber(r.amount); x.owedPaid += toNumber(r.settled); } else { x.advance += toNumber(r.amount); x.advanceUsed += toNumber(r.settled); }
  }
  return docs.map((d) => {
    if (!d.links.length) return d;
    const t = { owed: 0, owedPaid: 0, advance: 0, advanceUsed: 0 };
    for (const l of d.links) { const x = by.get(l.eventId); if (x) { t.owed += x.owed; t.owedPaid += x.owedPaid; t.advance += x.advance; t.advanceUsed += x.advanceUsed; } }
    return { ...d, debt: t };
  });
}

/** Trạng thái sổ của từng phiếu: gộp trạng thái các chứng từ kế toán phiếu sinh ra (xấu nhất thắng: lỗi > chờ > đã huỷ > đã ghi). */
export async function withLedgerStatus(trx: Db, tenantId: string, docs: StoredDoc[]): Promise<StoredDoc[]> {
  const ev = [...new Set(docs.flatMap((d) => d.links.map((l) => l.eventId)).filter(Boolean))];
  const st = new Map<string, LedgerStatus>();
  if (ev.length) {
    for (const r of await trx.selectFrom('accounting_events').select(['id', 'status', 'version', 'posted_version']).where('tenant_id', '=', tenantId).where('id', 'in', ev).execute()) {
      const s = r.status === 'posted' && r.posted_version !== null && Number(r.posted_version) < Number(r.version) ? 'pending' : r.status;
      st.set(String(r.id), (['pending', 'posted', 'error', 'cancelled'].includes(s) ? s : 'pending') as LedgerStatus);
    }
  }
  const rank: LedgerStatus[] = ['error', 'pending', 'cancelled', 'posted'];
  return docs.map((d) => {
    if (NO_LEDGER_KINDS.includes(d.kind)) return { ...d, ledger: 'none' };
    const all = d.links.map((l) => st.get(l.eventId)).filter(Boolean) as LedgerStatus[];
    if (!all.length) return { ...d, ledger: 'not_sent' };
    return { ...d, ledger: rank.find((x) => all.includes(x)) ?? 'posted' };
  });
}

/** Đổi mã tài khoản (user:<id> / apikey:<id>) thành "email đăng nhập (Họ tên)" / "khoá API <tên>" — một lượt truy vấn. */
export async function userLabels(trx: Db, tenantId: string, actors: string[]): Promise<Map<string, string>> {
  const ids = (p: string) => [...new Set(actors.filter((a) => a?.startsWith(p)).map((a) => a.slice(p.length)).filter((x) => /^[0-9]+$/.test(x)))];
  const out = new Map<string, string>();
  const u = ids('user:'), k = ids('apikey:');
  if (u.length) for (const r of await trx.selectFrom('users').select(['id', 'email', 'full_name']).where('tenant_id', '=', tenantId).where('id', 'in', u).execute()) out.set(`user:${r.id}`, r.full_name && r.full_name !== r.email ? `${r.email} (${r.full_name})` : r.email);
  if (k.length) for (const r of await trx.selectFrom('api_keys').select(['id', 'name']).where('tenant_id', '=', tenantId).where('id', 'in', k).execute()) out.set(`apikey:${r.id}`, `khoá API ${r.name}`);
  return out;
}
/** Gắn nhãn người tạo / người duyệt cho danh sách chứng từ (phiếu cũ chưa có mã người duyệt thì dùng tên đã lưu). */
export async function withUserLabels(trx: Db, tenantId: string, docs: StoredDoc[]): Promise<StoredDoc[]> {
  const m = await userLabels(trx, tenantId, docs.flatMap((d) => [d.createdBy ?? '', d.approvedActor ?? '']));
  return docs.map((d) => ({ ...d, createdByLabel: m.get(d.createdBy ?? '') ?? d.createdByName, approvedByLabel: d.status === 'approved' ? (m.get(d.approvedActor ?? '') ?? d.approvedBy ?? undefined) : undefined }));
}

export function toDoc(r: Row): StoredDoc {
  const d = (r.data ?? {}) as Record<string, any>;
  const doc: StoredDoc = {
    id: String(r.id), kind: r.kind as PDoc['kind'], status: r.status as PDoc['status'], docNo: r.doc_no, docDate: String(r.doc_date).slice(0, 10),
    branchCode: r.branch_code, partnerCode: r.partner_code, brandCode: r.brand_code ?? undefined,
    priceIncludesVat: d.priceIncludesVat ?? true,
    invoice: r.invoice_no ? { no: r.invoice_no, serial: r.invoice_serial || undefined, date: String(r.invoice_date ?? r.doc_date).slice(0, 10), total: d.invoiceTotal } : undefined,
    orderDiscount: d.orderDiscount, term: d.term, cktt: d.cktt, lines: d.lines ?? [], schedule: d.schedule, amount: d.amount, method: d.method, moneyAccount: d.moneyAccount || undefined, ckttAmount: d.ckttAmount,
    taxCode: d.taxCode, costType: d.costType, costItem: d.costItem || undefined, basis: d.basis, refIds: (r.ref_ids ?? []).map(String), settle: d.settle, reason: d.reason, gift: d.gift, rebate: d.rebate, allocation: d.allocation,
    override: d.override, adjust: d.adjust, adjustments: d.adjustments, boGhiSo: d.boGhiSo, daXoa: d.daXoa, note: d.note, checks: d.checks, policyTrace: d.policyTrace, receivedDate: d.receivedDate, invoiceFix: d.invoiceFix, budget: d.budget, deliveryDate: d.deliveryDate, deliveryWarehouse: d.deliveryWarehouse, deliveryBranch: d.deliveryBranch || undefined, deliveryWarehouses: d.deliveryWarehouses, receiveBranches: d.receiveBranches?.length ? d.receiveBranches : undefined, invoices: d.invoices, warehouseCode: d.warehouseCode, outsideOrder: d.outsideOrder, purposeCode: d.purposeCode || undefined, cachGhiTang: d.cachGhiTang, skipPolicies: d.skipPolicies, contractCode: d.contractCode || undefined, contractVersion: d.contractVersion, invoicePlan: d.invoicePlan, payNow: d.payNow, receiver: d.receiver || undefined, discountMode: d.discountMode, purchaseCost: d.purchaseCost, buyMode: d.buyMode, rebateAs: d.rebateAs, tenHienThi: d.tenHienThi, nguoiGiao: d.nguoiGiao, nvMua: d.nvMua, kemTheo: d.kemTheo, ngayChungTu: d.ngayChungTu, ghiChuDong: d.ghiChuDong, maTraCuu: d.maTraCuu, linkTraCuu: d.linkTraCuu, tkChietKhau: d.tkChietKhau, phanBoVao: d.phanBoVao?.length ? d.phanBoVao : undefined, phanBoTay: d.phanBoTay && Object.keys(d.phanBoTay).length ? d.phanBoTay : undefined, adjustOf: d.adjustOf, adjustedBy: d.adjustedBy, huy: d.huy, stockReceiptKey: d.stockReceiptKey || undefined, workBranchCode: d.workBranchCode || undefined, departmentCode: d.departmentCode || undefined,
    revision: r.revision, links: (r.links ?? []) as StoredDoc['links'],
    totals: { beforeTax: toNumber(r.total_before_tax), tax: toNumber(r.total_tax), total: toNumber(r.total) },
    dueDate: r.due_date ? String(r.due_date).slice(0, 10) : undefined,
    isDemo: r.is_demo, createdByName: r.created_by_name, approvedBy: r.approved_by, approvedAt: r.approved_at ? new Date(r.approved_at).toISOString() : null,
    updatedAt: new Date(r.updated_at).toISOString(),
    createdBy: r.created_by, createdAt: new Date(r.created_at as unknown as string).toISOString(), approvedActor: d.approvedActor,
  };
  return r.status === 'approved' ? withFrozen(doc, d.frozen as Frozen | undefined) : doc;
}

/**
 * Chỉ các chứng từ LIÊN QUAN tới một phiếu (phân tích / lưu / duyệt không đọc toàn bộ): cùng NCC (đơn đang mở, phiếu nhập theo
 * đơn, ứng trước, trùng hoá đơn, trả / đổi), cùng nhãn (hạn mức nhãn), phiếu được gắn và phiếu gắn vào phiếu này (chi phí /
 * thưởng của NCC khác trỏ tới phiếu nhập), quà cùng chi nhánh (xuất quà). Lịch sử giá tra riêng bằng SQL (priceHistory).
 */
export async function listDocsFor(trx: Db, tenantId: string, doc: { id?: string; partnerCode: string; brandCode?: string; branchCode: string; kind: string; refIds?: string[]; phanBoVao?: string[]; lines?: { brandCode?: string }[] }): Promise<StoredDoc[]> {
  const brands = [...new Set([doc.brandCode, ...(doc.lines ?? []).map((l) => l.brandCode)].filter(Boolean))] as string[];
  // [2026-12-23 02:00 PM Nguyễn Văn Thủy] LOI-HDSD-#1 — chi phí của NCC khác phân bổ vào phiếu nhập: nạp cả phiếu nhập được phân bổ (khác NCC) (đóng góp)
  const pbv = (doc.phanBoVao ?? []).filter((x) => /^[1-9][0-9]*$/.test(x));
  const refs = (doc.refIds ?? []).filter((x) => /^[1-9][0-9]*$/.test(x));
  const own = doc.id && /^[1-9][0-9]*$/.test(doc.id) ? doc.id : undefined;
  const rows = await trx.selectFrom('purchase_documents').selectAll().where('tenant_id', '=', tenantId).where((eb) => eb.or([
    eb('partner_code', '=', doc.partnerCode),
    // Cùng nhãn (hạn mức toàn nhãn): phiếu có nhãn chính đó hoặc có dòng thuộc nhãn đó (chỉ mục GIN trên data->'lines').
    ...brands.flatMap((b) => [eb('brand_code', '=', b), sql<boolean>`data -> 'lines' @> ${JSON.stringify([{ brandCode: b }])}::jsonb`]),
    ...(refs.length ? [eb('id', 'in', refs), sql<boolean>`ref_ids && ${sql.val(refs)}::bigint[]`] : []),
    ...(own ? [eb('id', '=', own), sql<boolean>`${own}::bigint = ANY(ref_ids)`] : []),
    ...(pbv.length ? [eb('id', 'in', pbv)] : []),
    ...(doc.kind === 'gift_out' ? [eb.and([eb('branch_code', '=', doc.branchCode), eb('kind', 'in', ['gift_in', 'gift_out', 'receipt'])])] : []),
  ])).orderBy('doc_date', 'desc').orderBy('id', 'desc').execute();
  return rows.map(toDoc);
}

/** Phiếu nhập đã duyệt có dòng chứa mã hàng (chỉ mục GIN trên data->'lines'), mới nhất trước. */
export async function receiptsWithSku(trx: Db, tenantId: string, sku: string, before: string, limit = 20): Promise<StoredDoc[]> {
  const rows = await trx.selectFrom('purchase_documents').selectAll().where('tenant_id', '=', tenantId).where('kind', '=', 'receipt').where('status', '=', 'approved')
    .where('doc_date', '<=', before).where(sql<boolean>`data -> 'lines' @> ${JSON.stringify([{ sku }])}::jsonb`).orderBy('doc_date', 'desc').limit(limit).execute();
  return rows.map(toDoc);
}

/** Phiếu đã duyệt đang dựa trên phiếu id (bỏ duyệt phải bỏ các phiếu này trước). */
export async function dependentsOf(trx: Db, tenantId: string, id: string): Promise<StoredDoc[]> {
  const rows = await trx.selectFrom('purchase_documents').selectAll().where('tenant_id', '=', tenantId).where('status', '=', 'approved').where('id', '<>', id)
    .where(sql<boolean>`${id}::bigint = ANY(ref_ids)`).execute();
  return rows.map(toDoc);
}

/** Danh sách chứng từ; bộ lọc chạy trong SQL (chỉ mục theo NCC / trạng thái / ngày). */
// [2026-12-29 04:50 PM Nguyễn Văn Thủy] THANH-NUT-CHUNG — danh sách MH11 nhận branchCodes: người giao theo chi nhánh / vùng mở được danh sách (lớp quyền chi nhánh ép về phạm vi được giao; thiếu tham số này lớp đó bỏ quyền đọc ⇒ 403 cho mọi vị trí chi nhánh) (đóng góp)
export async function listDocs(trx: Db, tenantId: string, f: { kind?: string; status?: string; partnerCode?: string; from?: string; to?: string; branchCodes?: string[] } = {}): Promise<StoredDoc[]> {
  let q = trx.selectFrom('purchase_documents').selectAll().where('tenant_id', '=', tenantId);
  if (f.branchCodes?.length) q = q.where('branch_code', 'in', f.branchCodes);
  if (f.kind) q = q.where('kind', 'in', f.kind.split(','));
  if (f.status) q = q.where('status', '=', f.status);
  if (f.partnerCode) q = q.where('partner_code', '=', f.partnerCode);
  if (f.from) q = q.where('doc_date', '>=', f.from);
  if (f.to) q = q.where('doc_date', '<=', f.to);
  const rows = await q.orderBy('doc_date', 'desc').orderBy('id', 'desc').execute();
  return rows.map(toDoc);
}

export async function getDoc(trx: Db, tenantId: string, id: string, lock = false): Promise<StoredDoc> {
  let q = trx.selectFrom('purchase_documents').selectAll().where('tenant_id', '=', tenantId).where('id', '=', id);
  if (lock) q = q.forUpdate();
  const r = await q.executeTakeFirst();
  if (!r) throw Errors.notFound('chứng từ mua hàng');
  return toDoc(r);
}

const PREFIX: Record<string, string> = { order: 'DH', receipt: 'NM', return: 'TN', exchange: 'DO', gift_in: 'QT', gift_out: 'XQ', cost: 'CP', rebate: 'TT', prepayment: 'UT', payment: 'UC' };

/**
 * Phiếu KHÔNG HOÁ ĐƠN (docs/nghiep-vu/38): chỉ hàng tặng — nhận quà NCC không hoá đơn, quà tự mua không VAT, xuất quà tặng khách.
 * Hàng chính luôn có hoá đơn (nhập chưa có hoá đơn = chờ hoá đơn, không phải "không hoá đơn").
 * [2026-12-04 Nguyễn Văn Thủy] HD — phiếu không hoá đơn số đuôi Z, dải riêng (đóng góp)
 */
// [2026-12-11 Nguyễn Văn Thủy] HOADONZ — thêm phiếu nhập ô Hoá đơn = Z (không hoá đơn) / Nhận hoá đơn sau chưa có hoá đơn: số đuôi Z, dải riêng (đóng góp)
export function khongHoaDon(doc: Pick<PDoc, 'kind' | 'gift' | 'invoicePlan' | 'invoice' | 'invoices'>): boolean {
  if (phieuNhapZ(doc)) return true;
  if (doc.kind === 'gift_out') return true;
  if (doc.kind === 'gift_in') return !doc.gift?.hasVat;
  return doc.kind === 'receipt' && Boolean(doc.gift) && !doc.gift?.hasVat;
}

/** Số do phần mềm tự cấp (<tiền tố><yy><mm><số>[Z]) — số gõ tay không bị cấp lại. */
export const soTuCap = (kind: string, docNo: string) => new RegExp(`^${PREFIX[kind] ?? 'MH'}\\d{8,}Z?$`).test(docNo);

/**
 * Số phiếu tự cấp: <tiền tố><yy><mm><4 số>, bộ đếm của Kernel (documents.numbering) theo loại + năm, khoá dãy mh:<loại> như cũ.
 * Phiếu không hoá đơn: dải riêng mh:<loại>:z, thêm đuôi "Z" — không chiếm số của dải chính (dải chính liền mạch).
 */
/** [2026-12-11 Nguyễn Văn Thủy] HOADONZ — số dự kiến (chưa cấp) để hiện trên form trước khi ghi; đổi ô Hoá đơn (Z ↔ dải chính) là đổi theo (đóng góp) */
export async function soDuKien(trx: Db, tenantId: string, kind: string, docDate: string, noInvoice = false): Promise<string> {
  const r = (await sql<{ n: number }>`SELECT last_no AS n FROM document_sequences WHERE tenant_id = ${tenantId} AND doc_type = ${noInvoice ? `mh:${kind}:z` : `mh:${kind}`} AND year = ${Number(docDate.slice(0, 4))}`.execute(trx)).rows[0];
  return `${PREFIX[kind] ?? 'MH'}${docDate.slice(2, 4)}${docDate.slice(5, 7)}${String((r?.n ?? 0) + 1).padStart(4, '0')}${noInvoice ? 'Z' : ''}`;
}

// [2026-12-12 03:30 PM Nguyễn Văn Thủy] TACHZ — số đã dùng (phiếu Z tách = số phiếu chính + "Z" trùng dạng với dải Z) thì bỏ qua, lấy số kế tiếp (đóng góp)
export async function nextDocNo(trx: Db, tenantId: string, kind: string, docDate: string, noInvoice = false): Promise<string> {
  for (;;) {
    const n = await documentNumbers.next(trx, tenantId, noInvoice ? `mh:${kind}:z` : `mh:${kind}`, Number(docDate.slice(0, 4)));
    const no = `${PREFIX[kind] ?? 'MH'}${docDate.slice(2, 4)}${docDate.slice(5, 7)}${String(n).padStart(4, '0')}${noInvoice ? 'Z' : ''}`;
    if (!(await trx.selectFrom('purchase_documents').select('id').where('tenant_id', '=', tenantId).where('kind', '=', kind).where('doc_no', '=', no).executeTakeFirst())) return no;
  }
}

/** Ghi các cột + data từ chứng từ đã tính. */
export function rowValues(doc: PDoc & { invoiceTotal?: number }, calc: { beforeTax: number; tax: number; payable: number; dueDate?: string }, extra: Record<string, unknown> = {}) {
  const data: Record<string, unknown> = {};
  const src = { ...doc, invoiceTotal: doc.invoice?.total, ...extra } as Record<string, unknown>;
  for (const k of DATA_KEYS) if (src[k] !== undefined) data[k] = src[k];
  const gift = doc.kind === 'gift_in' || doc.kind === 'gift_out';
  const giftValue = gift ? doc.lines.reduce((s, l) => s + Math.round(l.qty * (l.price || 0)), 0) : 0;
  const amountOnly = !doc.lines.length && (doc.kind === 'cost' || doc.kind === 'rebate');
  const tax = amountOnly ? amountTax(doc) : 0;
  const money = gift ? giftValue : doc.lines.length ? calc.payable : (doc.amount ?? 0) + tax;
  return {
    kind: doc.kind, doc_no: doc.docNo, doc_date: doc.docDate, branch_code: doc.branchCode, partner_code: doc.partnerCode, brand_code: doc.brandCode ?? null,
    invoice_no: doc.invoice?.no ?? null, invoice_serial: doc.invoice?.serial ?? '', invoice_date: doc.invoice?.date ?? null, due_date: calc.dueDate ?? null,
    total_before_tax: gift ? giftValue : doc.lines.length ? calc.beforeTax : doc.amount ?? 0, total_tax: doc.lines.length && !gift ? calc.tax : tax, total: money,
    ref_ids: doc.refIds ?? [], data: JSON.stringify(data),
  };
}

/* ------------------------------------------------------------------ chính sách */

export const POLICY_KINDS: PolicyKind[] = ['trade_discount', 'item_discount', 'qty_tier', 'payment_discount', 'promo_gift', 'period_rebate', 'target_rebate', 'stage_rebate', 'credit_limit', 'payment_term', 'supply_target', 'lot_tracking', 'gift_budget', 'trade_support'];
const num = z.number().finite().min(0);
const pct = z.number().finite().min(0).max(100);
// [2026-11-13 12:00 AM Nguyễn Văn Thủy] MH — thưởng theo cha – con: tính doanh số trên cả nhóm, bên trả thưởng, chi nhánh mình nhận (đóng góp)
/**
 * Các bên của chính sách thưởng (ký với NCC = scope.partnerCode):
 *   family   — tính doanh số trên NCC ký và mọi đơn vị con của họ (vd ký với công ty mẹ, hàng do các chi nhánh giao);
 *   payer    — mã NCC trả thưởng (đơn vị lập hoá đơn chiết khấu / trừ nợ); trống = NCC ký;
 *   receiver — chi nhánh bên mình nhận thưởng (phiếu thưởng ghi vào chi nhánh này); trống = chi nhánh mua nhiều nhất.
 */
const REBATE_PARTIES = {
  family: z.boolean().optional(),
  payer: z.string().trim().max(64).optional().transform((x) => x || undefined),
  receiver: z.string().trim().max(64).optional().transform((x) => x || undefined),
};
/** Khuôn quy tắc từng loại — kế toán nhập bằng form, máy chủ vẫn kiểm. */
export const RULE_SCHEMAS: Record<PolicyKind, z.ZodTypeAny> = {
  trade_discount: z.union([z.object({ pct }), z.object({ amount: num })]),
  // Bảng nhiều mã: mỗi dòng một mã (một mã nhiều dòng khi khác ĐVT / SL tối thiểu); % hoặc giảm tiền trên 1 ĐVT.
  // Ô trống gửi lên là null / 0 → coi như không ghi (chỉ một trong hai: % hoặc giảm tiền).
  item_discount: z.object({ items: z.array(z.object({ sku: z.string().trim().min(1).max(64), pct: pct.nullish().transform((x) => x || undefined), amount: num.nullish().transform((x) => x || undefined), unit: z.string().trim().max(32).nullish().transform((x) => x || undefined), minQty: num.nullish().transform((x) => x || undefined), note: z.string().max(200).nullish().transform((x) => x || undefined),
    // [2026-11-20 khanhtd] TRA-CUU — áp riêng + ưu tiên theo từng dòng (trống = theo chính sách) (đóng góp)
    apply: z.enum(['exclusive']).nullish(), priority: z.number().int().min(-999).max(999).nullish(),
    // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô Xuất VAT của mã (trống = có tích); dòng bỏ tích được để trống % / số tiền giảm (chỉ khai Xuất VAT) (đóng góp)
    xuatVat: z.boolean().nullish() })
    .superRefine((i, ctx) => { if (i.xuatVat === false && !i.pct && !i.amount) return; if (Boolean(i.pct) === Boolean(i.amount)) ctx.addIssue({ code: 'custom', message: i.pct ? `mã ${i.sku} đang ghi cả ${i.pct}% và giảm ${i.amount!.toLocaleString('vi-VN')}đ — chỉ giữ một trong hai` : `mã ${i.sku} chưa ghi % chiết khấu hoặc số tiền giảm` }); })).min(1).max(10000)
    .superRefine((items, ctx) => { const seen = new Map<string, number>(); items.forEach((i, n) => { const k = `${i.sku}|${(i.unit ?? '').toLowerCase()}|${i.minQty ?? 0}`; if (seen.has(k)) ctx.addIssue({ code: 'custom', path: [n], message: `dòng ${n + 1} trùng dòng ${seen.get(k)! + 1} (${i.sku})` }); else seen.set(k, n); }); }) }),
  qty_tier: z.object({ tiers: z.array(z.object({ from: num, pct })).min(1) }),
  payment_discount: z.object({ pct }),
  // Mua X tặng Y: dạng bảng nhiều dòng (items, có ĐVT) hoặc dạng cũ một dòng (buy / get / giftSku).
  promo_gift: z.union([
    z.object({ splitIntoCost: z.boolean(), items: z.array(z.object({
      sku: z.string().trim().min(1, 'thiếu mã hàng mua'), buyQty: z.number().positive('SL mua phải lớn hơn 0'), buyUnit: z.string().trim().default(''),
      giftSku: z.string().trim().default(''), getQty: z.number().positive('SL tặng phải lớn hơn 0'), getUnit: z.string().trim().default(''),
      repeat: z.boolean().optional(), apply: z.enum(['exclusive']).optional(), note: z.string().max(300).optional(),
      xuatVat: z.boolean().optional(), // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Xuất VAT của mã hàng mua (trống = có tích) (đóng góp)
    })).min(1, 'thêm ít nhất một dòng mua – tặng').max(5000) }),
    z.object({ buy: z.number().int().positive(), get: z.number().int().positive(), giftSku: z.string().default(''), splitIntoCost: z.boolean() }),
  ]),
  period_rebate: z.object({ period: z.enum(['month', 'quarter', 'year']), tiers: z.array(z.object({ from: num, pct })).min(1), vatPct: z.number().optional(), ...REBATE_PARTIES }),
  target_rebate: z.object({ period: z.enum(['month', 'quarter', 'year']), target: z.number().positive(), tiers: z.array(z.object({ fromPct: num, pct })).min(1), ...REBATE_PARTIES }),
  stage_rebate: z.object({ mode: z.enum(['stage', 'cumulative']), stages: z.array(z.object({ from: z.number().int().min(1).max(31), to: z.number().int().min(1).max(31), min: num, pct: pct.optional(), amount: num.optional() })).min(1), ...REBATE_PARTIES }),
  credit_limit: z.object({ limit: z.number().positive(), warnPct: pct.default(90), branches: z.record(z.string(), num).prefault({}) }),
  payment_term: termSchema,
  supply_target: z.object({ period: z.string().regex(/^\d{4}-\d{2}$/), branches: z.record(z.string(), num) }),
  lot_tracking: z.object({ required: z.boolean().default(true) }),
  gift_budget: z.object({ program: z.string().trim().min(1), amount: z.number().positive() }),
  // [2026-12-15 Nguyễn Văn Thủy] CSTM — chính sách thương mại NCC: loại CS, bản chất KT, tham số theo loại (tài liệu 59) (đóng góp)
  trade_support: z.object({
    cs: z.string().regex(/^CS\d{2}$/, 'chọn loại chính sách (CS01–CS21)'), kt: z.string().regex(/^KT0\d$/).nullish(),
    amount: num.nullish(), threshold: num.nullish(), freightRate: num.nullish(), photoDueDay: z.number().int().min(1).max(31).nullish(),
    rates: z.array(z.object({ label: z.string().max(100), unit: z.string().max(32).default(''), rate: num })).max(20).nullish(),
    items: z.array(z.object({ name: z.string().min(1).max(200), promised: z.string().max(200).default(''), kt: z.string().regex(/^KT0\d$/).nullish() })).max(50).nullish(),
    needsVerify: z.boolean().nullish(), note: z.string().max(1000).nullish(),
  }).passthrough(),
};
export const policyInputSchema = z.object({
  code: z.string().trim().min(1).max(64),
  kind: z.enum(POLICY_KINDS as [PolicyKind, ...PolicyKind[]]),
  name: z.string().trim().min(1).max(255),
  scope: z.object({ partnerCode: z.string().optional(), brandCode: z.string().optional(), sku: z.string().optional(), branchCode: z.string().optional(), branchCodes: z.array(z.string().min(1).max(64)).max(2000).optional(), withChildren: z.boolean().optional(), contractCode: z.string().trim().max(64).optional() }).prefault({}),
  validFrom: day.optional().nullable(),
  validTo: day.optional().nullable(),
  priority: z.number().int().default(0),
  isActive: z.boolean().default(true),
  rule: z.record(z.string(), z.unknown()),
  // [2026-11-10 03:30 PM Nguyễn Văn Thủy] PHASE-026 — loại chương trình (program_kinds, 0096) để quy tắc định khoản phân biệt hàng tặng / giảm giá theo chương trình (đóng góp)
  /** Loại chương trình (KM-NCC…): quy tắc định khoản đặt điều kiện theo loại. Không thuộc nội dung chính sách (không sinh bản mới). */
  programKind: z.string().trim().max(32).nullish(),
  // [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — chính sách mới lập ở trạng thái nào: 'draft' = nháp (giao diện gửi), trống = đã duyệt (dữ liệu nạp, API cũ).
  //   Chỉ đọc khi THÊM; sửa giữ trạng thái đang có — đổi trạng thái qua lệnh vòng đời (đóng góp)
  docStatus: z.enum(['draft', 'pending', 'approved']).optional(),
}).superRefine((p, ctx) => {
  const r = RULE_SCHEMAS[p.kind].safeParse(p.rule);
  if (!r.success) ctx.addIssue({ code: 'custom', path: ['rule'], message: `Nội dung chính sách chưa đúng: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}` });
  if (p.kind === 'credit_limit') {
    const rule = p.rule as { limit?: number; branches?: Record<string, number> };
    const sum = Object.values(rule.branches ?? {}).reduce((a, b) => a + b, 0);
    if (rule.limit && sum > rule.limit) ctx.addIssue({ code: 'custom', path: ['rule'], message: `Tổng phân bổ chi nhánh ${sum.toLocaleString('vi-VN')} vượt hạn mức tổng ${rule.limit.toLocaleString('vi-VN')}` });
  }
  if (p.validFrom && p.validTo && p.validTo < p.validFrom) ctx.addIssue({ code: 'custom', path: ['validTo'], message: 'Ngày hết hiệu lực trước ngày bắt đầu' });
  // [2026-12-15 Nguyễn Văn Thủy] CSTM — phần chung mọi loại chính sách (mockup đặc tả V1.1): nhóm bản chất kế toán (KT00–KT07), mô tả, ước tính giá trị hỗ trợ (đóng góp)
  const chung = POLICY_COMMON.safeParse(p.rule);
  if (!chung.success) ctx.addIssue({ code: 'custom', path: ['rule'], message: `Thông tin chung chưa đúng: ${chung.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}` });
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — điều kiện kích hoạt (tuỳ chọn) — docs/nghiep-vu/29 (đóng góp)
  const act = (p.rule as { activation?: unknown }).activation;
  if (act !== undefined && act !== null) {
    const r = ACTIVATION_SCHEMA.safeParse(act);
    if (!r.success) ctx.addIssue({ code: 'custom', path: ['rule', 'activation'], message: `Điều kiện kích hoạt chưa đúng: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}` });
    else if (!(ACTIVATION_KINDS as string[]).includes(p.kind) && Object.values(r.data).some(Boolean)) ctx.addIssue({ code: 'custom', path: ['rule', 'activation'], message: 'Loại chính sách này không khai điều kiện kích hoạt (chỉ chiết khấu, bậc SL, CKTT, mua X tặng Y)' });
  }
});
/** Phần chung mọi loại chính sách: kt = nhóm bản chất kế toán (trống = theo loại), desc = mô tả, estimate = ước tính giá trị hỗ trợ (cột Giá trị dự kiến). */
const POLICY_COMMON = z.object({
  kt: z.string().regex(/^KT0[0-7]$/, 'nhóm bản chất kế toán KT00–KT07').nullish(),
  desc: z.string().max(1000).nullish(),
  // [2026-12-16] TK Nợ / Có kế toán chọn ở khối 4 — phiếu hỗ trợ bằng tiền ghi sổ theo đúng TK này (trống = theo nhóm KT)
  taiKhoan: z.object({ no: z.string().regex(/^\d{3,12}$/, 'TK Nợ là số tài khoản').nullish(), co: z.string().regex(/^\d{3,12}$/, 'TK Có là số tài khoản').nullish() }).nullish(),
  estimate: z.object({ value: z.number().min(0, 'giá trị dự kiến không âm').nullish(), base: z.number().min(0).nullish(), note: z.string().max(300).nullish() }).nullish(),
});
/** Điều kiện kích hoạt: ô trống / 0 = không xét. */
const ACTIVATION_SCHEMA = z.object({
  minPurchase: z.object({ amount: z.number().min(0), period: z.enum(['month', 'quarter', 'year', 'contract']).default('month'), includeCurrent: z.boolean().optional() }).nullish(),
  minDocValue: z.number().min(0).nullish(),
  noOverdue: z.boolean().nullish(),
  withinCreditLimit: z.boolean().nullish(),
});
export type PolicyInput = z.infer<typeof policyInputSchema>;

export async function listPolicies(trx: Db, tenantId: string, opts: { exclude?: PolicyKind[] } = {}): Promise<Policy[]> {
  let q = trx.selectFrom('purchase_policies').selectAll().where('tenant_id', '=', tenantId);
  if (opts.exclude?.length) q = q.where('kind', 'not in', opts.exclude);
  const rows = await q.orderBy('kind').orderBy('code').execute();
  const versions = rows.length ? await policyVersionsByPolicy(trx, tenantId) : new Map<string, PolicyVersion[]>();
  // [2026-11-13 12:00 AM Nguyễn Văn Thủy] MH — chính sách đơn vị mẹ áp cho đơn vị con: điền mã mọi cấp con (không lưu) (đóng góp)
  const heads = [...new Set(rows.filter((r) => (r.scope as Policy['scope'] | null)?.withChildren && (r.scope as Policy['scope']).partnerCode).map((r) => (r.scope as Policy['scope']).partnerCode!))];
  const fam = new Map<string, string[]>();
  for (const h of heads) fam.set(h, await partnerDescendants(trx, tenantId, h));
  return rows.map((r) => {
    const vs = versions.get(String(r.id)) ?? [];
    return {
      id: String(r.id), code: r.code, kind: r.kind as PolicyKind, name: r.name, scope: (r.scope ?? {}) as Policy['scope'],
      validFrom: r.valid_from ? String(r.valid_from).slice(0, 10) : undefined, validTo: r.valid_to ? String(r.valid_to).slice(0, 10) : undefined,
      priority: r.priority, isActive: r.is_active, rule: (r.rule ?? {}) as Record<string, unknown>, programKind: (r as { program_kind?: string | null }).program_kind ?? null,
      // [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — vòng đời chứng từ (0249) (đóng góp)
      docStatus: (['draft', 'pending', 'rejected'].includes(r.doc_status) ? r.doc_status : 'approved') as PolicyDocStatus,
      approvedBy: r.approved_by ?? null,
      approvedAt: r.approved_at ? new Date(r.approved_at).toISOString() : null,
      createdBy: r.created_by, createdAt: new Date(r.created_at as unknown as string).toISOString(), updatedBy: r.updated_by, updatedAt: new Date(r.updated_at as unknown as string).toISOString(),
      ...(vs.length ? { version: vs.at(-1)!.version, contentHash: vs.at(-1)!.hash, versions: vs } : {}),
      ...((r.scope as Policy['scope'] | null)?.withChildren && fam.get((r.scope as Policy['scope']).partnerCode ?? '') ? { familyCodes: fam.get((r.scope as Policy['scope']).partnerCode!) } : {}),
    };
  });
}

/** Mã mọi cấp đơn vị con của một đối tượng (không gồm chính nó) — cha – con 0132. */
export async function partnerDescendants(trx: Db, tenantId: string, code: string): Promise<string[]> {
  const r = await sql<{ code: string }>`
    WITH RECURSIVE t AS (
      SELECT uid, code, 0 AS d FROM partners WHERE tenant_id = ${tenantId} AND code = ${code}
      UNION ALL
      SELECT p.uid, p.code, t.d + 1 FROM partners p JOIN t ON p.parent_uid = t.uid WHERE p.tenant_id = ${tenantId} AND t.d < 20
    ) SELECT code FROM t WHERE d > 0`.execute(trx);
  return r.rows.map((x) => x.code);
}

/* ------------------------------------------------------------------ phiên bản chính sách */
// [2026-11-07 09:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W1 (S031-5, chữ chốt PHASE-031 · 00 §7): mỗi lần nội dung đổi là một bản (purchase_policy_versions, 0079) + một phong bì ở sổ đăng ký; purchase_policies vẫn là bản hiện hành cho engine

/** Định danh ổn định của chính sách mua hàng trong sổ đăng ký (policy_registry.policy_id). */
export const purchasePolicyRef = (id: string) => `mua-hang:purchase_policies:${id}`;
/** Nội dung các bản của chính sách ở document_versions (0158). */
export const policyDocRef = (id: string) => `mua-hang.policy:${id}`;

/** Nội dung một bản — cùng khoá với ảnh chụp nạp ngược của 0079, để so "có đổi không" bằng contentHash trên cả hai. */
export function policySnapshot(p: PolicyInput): PolicySnapshot {
  return {
    code: p.code, kind: p.kind, name: p.name, scope: Object.fromEntries(Object.entries(p.scope).filter(([, x]) => x)) as Policy['scope'],
    rule: p.rule, validFrom: p.validFrom ?? null, validTo: p.validTo ?? null, priority: p.priority, isActive: p.isActive,
  };
}

type VersionRow = { policy_id: string; version: number; effective_from: string | null; content_hash: string; snapshot: PolicySnapshot };
async function policyVersionsByPolicy(trx: Db, tenantId: string, policyId?: string): Promise<Map<string, PolicyVersion[]>> {
  // [2026-11-18 12:00 AM Nguyễn Văn Thủy] MH — nội dung bản ở document_versions chung, ngày áp ở phong bì policy_registry (0158, bỏ purchase_policy_versions) (đóng góp)
  const r = await sql<VersionRow>`
    SELECT substr(v.doc_ref, length('mua-hang.policy:') + 1) AS policy_id, v.version, g.effective_from::text AS effective_from, v.content_hash, v.snapshot
    FROM document_versions v
    LEFT JOIN policy_registry g ON g.tenant_id = v.tenant_id AND g.policy_id = 'mua-hang:purchase_policies:' || substr(v.doc_ref, length('mua-hang.policy:') + 1) AND g.version = v.version
    WHERE v.tenant_id = ${tenantId} AND ${policyId ? sql`v.doc_ref = ${policyDocRef(policyId)}` : sql`v.doc_ref LIKE 'mua-hang.policy:%'`}
    ORDER BY v.doc_ref, v.version`.execute(trx);
  const out = new Map<string, PolicyVersion[]>();
  for (const v of r.rows) {
    const list = out.get(v.policy_id) ?? [];
    list.push({ version: Number(v.version), effectiveFrom: v.effective_from, hash: v.content_hash, snapshot: v.snapshot });
    out.set(v.policy_id, list);
  }
  return out;
}

/** Các bản của một chính sách (cũ trước) kèm phong bì ở sổ đăng ký: hiệu lực đến ngày, người phát hành, lý do. */
export async function policyVersions(trx: Db, tenantId: string, id: string) {
  const [vs, env] = await Promise.all([policyVersionsByPolicy(trx, tenantId, id), listPolicyVersions(trx, tenantId, purchasePolicyRef(id))]);
  const byVersion = new Map(env.map((e) => [e.version, e]));
  return (vs.get(id) ?? []).map((v) => {
    const e = byVersion.get(v.version);
    return { ...v, effectiveTo: e?.effectiveTo ?? null, status: e?.status ?? 'published', publishedBy: e?.publishedBy ?? '', publishedAt: e?.publishedAt ?? null, reason: e?.reason ?? null };
  });
}

/**
 * Ghi bản mới nếu nội dung khác bản hiện hành. Bản 1 áp từ đầu; bản sau áp cho chứng từ từ `effectiveFrom` (mặc định hôm nay),
 * không lùi về trước ngày áp của bản trước; lùi về trước hôm nay cần lý do. Cùng giao dịch với dòng purchase_policies.
 */
async function recordPolicyVersion(trx: Db, tenantId: string, actor: string, id: string, p: PolicyInput, opts: PolicyVersionOpts): Promise<void> {
  const snap = policySnapshot(p);
  const last = (await policyVersionsByPolicy(trx, tenantId, id)).get(id)?.at(-1);
  const hash = contentHash(snap);
  if (last && contentHash(last.snapshot) === hash) return;
  const version = (last?.version ?? 0) + 1;
  const today = settingsToday();
  const effectiveFrom = last ? (opts.effectiveFrom ?? today) : null;
  const reason = opts.reason?.trim() || null;
  if (effectiveFrom && effectiveFrom < today && (!reason || reason.length < 3)) throw Errors.validation(`Chính sách ${p.code}: áp cho chứng từ từ ${effectiveFrom} (trước hôm nay) — cần lý do (≥ 3 ký tự)`);
  await registerPolicyVersion(trx, {
    tenantId, ownerModule: 'mua-hang', policyKey: p.code, policyId: purchasePolicyRef(id), version, ruleContract: `purchase.${p.kind}@1`,
    scope: { ...snap.scope }, effectiveFrom, store: 'module', storeRef: `document_versions:${policyDocRef(id)}@${version}`, content: snap, hash, actor, reason,
  });
  await trx.insertInto('document_versions').values({ tenant_id: tenantId, doc_ref: policyDocRef(id), version, snapshot: JSON.stringify(snap), content_hash: hash, created_by: actor }).execute();
  await sql`UPDATE purchase_policies SET version = ${version}, content_hash = ${hash} WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(trx);
}
export interface PolicyVersionOpts { effectiveFrom?: string | null; reason?: string | null; /** Người bấm có mã quyền này không (kiểm quyền từng khâu duyệt). */ coQuyen?: (permission: string) => boolean }

/**
 * Xoá chính sách: chỉ khi CHƯA áp vào chứng từ nào còn hiệu lực (vết tính policyTrace, chương trình KM trên dòng hàng,
 * phiếu thưởng). Đã áp thì giữ để tra lại cách tính phiếu cũ — tắt "Áp dụng" để ngừng.
 */
export async function deletePolicy(trx: Db, tenantId: string, id: string): Promise<Policy> {
  const p = (await listPolicies(trx, tenantId)).find((x) => x.id === id);
  if (!p) throw Errors.notFound(`chính sách #${id}`);
  const used = await phieuDaAp(trx, tenantId, p.code);
  if (used.length) throw Errors.conflict(`Chính sách ${p.code} đã áp vào phiếu ${used.join(', ')}${used.length === 5 ? '…' : ''} — không xoá được (phiếu cũ cần tra lại cách tính). Dùng "Ngừng áp dụng" để thôi áp cho phiếu mới.`);
  await trx.deleteFrom('purchase_policies').where('tenant_id', '=', tenantId).where('id', '=', id).execute();
  await retirePolicy(trx, tenantId, purchasePolicyRef(id)); // các bản giữ trong sổ đăng ký + document_versions (PHASE-031 W1, 0158)
  return p;
}

/**
 * Mua X tặng Y dạng bảng: kiểm mã + ĐVT có trong danh mục, rồi ghi kèm tỉ lệ quy đổi ĐVT của mã mua / mã tặng (buyRatios /
 * giftRatios) để bộ máy quy mọi ĐVT trên phiếu về ĐVT nhỏ nhất mà không phải tra danh mục.
 */
async function withGiftRatios(trx: Db, tenantId: string, p: PolicyInput): Promise<PolicyInput> {
  if (p.kind !== 'promo_gift' || !Array.isArray(p.rule.items)) return p;
  const items = p.rule.items as { sku: string; buyUnit: string; giftSku: string; getUnit: string }[];
  const units = await unitsOf(trx, tenantId, items.flatMap((i) => [i.sku, i.giftSku]).filter(Boolean));
  const ratios = (sku: string) => Object.fromEntries((units[sku] ?? []).map((u) => [u.unit.trim().toLowerCase(), u.ratio]));
  const problems: string[] = [];
  const out = items.map((it, i) => {
    const gift = it.giftSku || it.sku;
    const has = (sku: string, u: string) => !u || (units[sku] ?? []).some((x) => x.unit.trim().toLowerCase() === u.trim().toLowerCase());
    if (!units[it.sku]?.length) problems.push(`Dòng ${i + 1}: mã mua ${it.sku} chưa có trong danh mục mặt hàng`);
    else if (!has(it.sku, it.buyUnit)) problems.push(`Dòng ${i + 1}: mã ${it.sku} không có ĐVT "${it.buyUnit}"`);
    if (it.giftSku && !units[it.giftSku]?.length) problems.push(`Dòng ${i + 1}: mã tặng ${it.giftSku} chưa có trong danh mục mặt hàng`);
    else if (units[gift]?.length && !has(gift, it.getUnit)) problems.push(`Dòng ${i + 1}: mã ${gift} không có ĐVT "${it.getUnit}"`);
    return { ...it, buyRatios: ratios(it.sku), ...(it.giftSku && it.giftSku !== it.sku ? { giftRatios: ratios(it.giftSku) } : {}) };
  });
  if (problems.length) throw Errors.validation(problems.slice(0, 10).join('; ') + (problems.length > 10 ? ` … (+${problems.length - 10})` : ''));
  return { ...p, scope: { ...p.scope, sku: undefined }, rule: { ...p.rule, items: out } };
}

export async function savePolicy(trx: Db, tenantId: string, actor: string, input: PolicyInput, id?: string, isDemo = false, opts: PolicyVersionOpts = {}): Promise<string> {
  // [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — nháp: chưa áp vào phiếu nào (is_active = false), chưa phát hành bản (bản 1 ghi lúc duyệt) (đóng góp)
  const cur = id ? (await sql<{ doc_status: string }>`SELECT doc_status FROM purchase_policies WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(trx)).rows[0] : undefined;
  if (id && !cur) throw Errors.notFound('chính sách');
  const s0 = cur?.doc_status ?? input.docStatus ?? 'approved';
  const status: PolicyDocStatus = s0 === 'draft' || s0 === 'rejected' ? (s0 as PolicyDocStatus) : s0 === 'pending' ? 'pending' : 'approved';
  // [2026-12-15 Nguyễn Văn Thủy] CSTM — chờ duyệt: khoá sửa (người duyệt đang xem); từ chối: sửa được rồi trình lại (đóng góp)
  if (status === 'pending' && id) throw Errors.conflict('Chính sách đang chờ duyệt — rút về nháp (hoặc chờ người duyệt từ chối) rồi mới sửa được');
  const nhap = status !== 'approved';
  const saved = await savePolicyRow(trx, tenantId, actor, nhap ? { ...input, isActive: false } : input, id, isDemo);
  if (!id) await sql`UPDATE purchase_policies SET doc_status = ${status}, approved_by = ${nhap ? null : actor}, approved_at = ${nhap ? null : new Date()} WHERE tenant_id = ${tenantId} AND id = ${saved.id}`.execute(trx);
  if (input.programKind !== undefined) {
    const kind = input.programKind?.trim() || null;
    if (kind && !(await sql<{ code: string }>`SELECT code FROM program_kinds WHERE tenant_id = ${tenantId} AND code = ${kind}`.execute(trx)).rows.length) throw Errors.validation(`Loại chương trình ${kind} chưa có`);
    await sql`UPDATE purchase_policies SET program_kind = ${kind} WHERE tenant_id = ${tenantId} AND id = ${saved.id}`.execute(trx);
  }
  if (!nhap) await recordPolicyVersion(trx, tenantId, actor, saved.id, saved.p, opts);
  return saved.id;
}

/* ------------------------------------------------------------------ vòng đời chứng từ của chính sách */
// [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — chính sách là chứng từ (sổ chứng từ pricing.policy), không có sự kiện kinh tế, không ghi sổ:
//   Nháp —Duyệt→ Đã duyệt (đang áp) —Ngừng áp dụng⇄Áp dụng lại—; Bỏ duyệt về Nháp khi chưa áp vào chứng từ nào; Xoá nháp = deletePolicy (đóng góp)
// [2026-12-15 Nguyễn Văn Thủy] CSTM — Trình duyệt (nháp / từ chối → chờ duyệt), Rút về nháp, Từ chối (chờ duyệt → từ chối, bắt buộc lý do) — 0253 (đóng góp)
export type PolicyLifecycleAction = 'submit' | 'recall' | 'reject' | 'approve' | 'unapprove' | 'stop' | 'resume';

/** Phiếu (chưa huỷ) đã áp chính sách: vết tính, chương trình trên dòng hàng, phiếu thưởng — tối đa 5 số phiếu. */
async function phieuDaAp(trx: Db, tenantId: string, code: string): Promise<string[]> {
  const used = await trx.selectFrom('purchase_documents').select(['doc_no']).where('tenant_id', '=', tenantId).where('status', '<>', 'cancelled')
    .where((eb) => eb.or([
      sql<boolean>`data->'policyTrace' @> ${JSON.stringify([{ policy: code }])}::jsonb`,
      sql<boolean>`data->'lines' @> ${JSON.stringify([{ program: code }])}::jsonb`,
      sql<boolean>`data->'rebate'->>'policyCode' = ${code}`,
    ])).limit(5).execute();
  return used.map((u) => u.doc_no || '(nháp)');
}

/**
 * Đổi trạng thái chính sách: approve (Nháp → Đã duyệt, áp từ nay — bản 1 áp từ đầu), unapprove (Đã duyệt → Nháp, chỉ khi chưa áp
 * vào phiếu nào), stop / resume (ngừng / áp lại — ghi thành bản mới áp cho chứng từ từ `effectiveFrom`, phiếu trước ngày đó giữ như cũ).
 */
export async function doiTrangThaiChinhSach(trx: Db, tenantId: string, actor: string, id: string, action: PolicyLifecycleAction, opts: PolicyVersionOpts = {}): Promise<{ before: Policy; after: Policy }> {
  const before = (await listPolicies(trx, tenantId)).find((x) => x.id === id);
  if (!before) throw Errors.notFound(`chính sách #${id}`);
  const nhap = before.docStatus !== 'approved';
  const set = (s: 'draft' | 'pending' | 'rejected') => sql`UPDATE purchase_policies SET doc_status = ${s}, is_active = false, approved_by = NULL, approved_at = NULL, updated_by = ${actor}, updated_at = now() WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(trx);
  const input = (isActive: boolean): PolicyInput => ({ code: before.code, kind: before.kind, name: before.name, scope: before.scope, validFrom: before.validFrom ?? null, validTo: before.validTo ?? null,
    priority: before.priority ?? 0, isActive, rule: before.rule });
  if (action === 'submit') {
    if (before.docStatus !== 'draft' && before.docStatus !== 'rejected') throw Errors.conflict(`Chính sách ${before.code} không ở Nháp / Từ chối — không trình duyệt được`);
    await set('pending');
    // [2026-12-16] CSTM — trình duyệt lại: bắt đầu từ bước 1
    // [2026-12-30 01:25 PM Nguyễn Văn Thủy] VONG-DOI — chụp các bước theo vòng đời chung (HT12) lúc trình (đóng góp)
    const khau = await buocChinhSach(trx, tenantId, before);
    await sql`UPDATE purchase_policies SET rule = jsonb_set(rule, '{duyet}', ${JSON.stringify({ buoc: 0, lich: [], khau })}::jsonb) WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(trx);
  } else if (action === 'recall') {
    if (before.docStatus !== 'pending') throw Errors.conflict(`Chính sách ${before.code} không chờ duyệt`);
    await set('draft');
  } else if (action === 'reject') {
    if (before.docStatus !== 'pending') throw Errors.conflict(`Chỉ từ chối được chính sách đang chờ duyệt`);
    if (!opts.reason?.trim()) throw Errors.validation('Ghi lý do từ chối để người lập sửa lại');
    await set('rejected');
  } else if (action === 'approve') {
    if (!nhap) throw Errors.conflict(`Chính sách ${before.code} đã duyệt`);
    if (before.docStatus === 'rejected') throw Errors.conflict(`Chính sách ${before.code} đã bị từ chối — sửa rồi trình duyệt lại`);
    // [2026-12-16] CSTM — phê duyệt nhiều cấp: đang chờ duyệt mà chưa tới bước cuối thì chỉ qua bước, chưa áp vào chứng từ
    // [2026-12-30 01:25 PM Nguyễn Văn Thủy] VONG-DOI — có khâu trước Duyệt cuối thì phải Trình duyệt trước; mỗi bước kiểm đúng mã quyền của khâu (đóng góp)
    if (before.docStatus === 'draft') {
      const ds = await buocChinhSach(trx, tenantId, before);
      if (ds.length > 1) throw Errors.conflict(`Chính sách ${before.code} còn khâu "${ds[0]!.ten}" — bấm Trình duyệt trước`);
      if (opts.coQuyen && !opts.coQuyen(ds[0]!.quyen)) throw Errors.forbidden(`Bước "${ds[0]!.ten}" cần quyền ${ds[0]!.quyen} — bạn chưa được giao`);
    }
    if (before.docStatus === 'pending') {
      const buoc = cacBuocDuyet(before); const d = duyetOf(before);
      const dang = buoc[d.buoc];
      if (dang?.quyen && opts.coQuyen && !opts.coQuyen(dang.quyen)) throw Errors.forbidden(`Bước "${dang.ten}" cần quyền ${dang.quyen} — bạn chưa được giao`);
      const lich = [...d.lich, { buoc: d.buoc, ai: actor, luc: new Date().toISOString() }];
      if (d.buoc + 1 < buoc.length) {
        await sql`UPDATE purchase_policies SET rule = jsonb_set(rule, '{duyet}', ${JSON.stringify({ buoc: d.buoc + 1, lich })}::jsonb), updated_by = ${actor}, updated_at = now() WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(trx);
        const after = (await listPolicies(trx, tenantId)).find((x) => x.id === id)!;
        return { before, after };
      }
      await sql`UPDATE purchase_policies SET rule = jsonb_set(rule, '{duyet}', ${JSON.stringify({ buoc: buoc.length, lich })}::jsonb) WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(trx);
    }
    await sql`UPDATE purchase_policies SET doc_status = 'approved', is_active = true, approved_by = ${actor}, approved_at = now(), updated_by = ${actor}, updated_at = now() WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(trx);
    await recordPolicyVersion(trx, tenantId, actor, id, input(true), opts);
  } else if (action === 'unapprove') {
    if (nhap) throw Errors.conflict(`Chính sách ${before.code} đang là nháp`);
    const used = await phieuDaAp(trx, tenantId, before.code);
    if (used.length) throw Errors.conflict(`Chính sách ${before.code} đã áp vào phiếu ${used.join(', ')}${used.length === 5 ? '…' : ''} — không bỏ duyệt được (phiếu cũ cần tra lại cách tính). Dùng "Ngừng áp dụng" để thôi áp cho phiếu mới.`);
    await set('draft');
  } else {
    if (nhap) throw Errors.conflict(`Chính sách ${before.code} còn là nháp — bấm Duyệt để áp dụng`);
    const on = action === 'resume';
    if (before.isActive === on) throw Errors.conflict(`Chính sách ${before.code} ${on ? 'đang áp dụng' : 'đã ngừng áp dụng'}`);
    await sql`UPDATE purchase_policies SET is_active = ${on}, updated_by = ${actor}, updated_at = now() WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(trx);
    await recordPolicyVersion(trx, tenantId, actor, id, input(on), opts);
  }
  const after = (await listPolicies(trx, tenantId)).find((x) => x.id === id)!;
  return { before, after };
}

async function savePolicyRow(trx: Db, tenantId: string, actor: string, input: PolicyInput, id: string | undefined, isDemo: boolean): Promise<{ id: string; p: PolicyInput }> {
  const p = await withGiftRatios(trx, tenantId, input);
  // Chính sách thuộc hợp đồng: mã ở phạm vi và mã hàng MUA trong bảng (chiết khấu theo mã, mua – tặng) phải thuộc hàng hoá của hợp đồng; hàng tặng không khoanh.
  if (p.scope.contractCode) {
    const items = Array.isArray((p.rule as { items?: unknown }).items) ? ((p.rule as { items: { sku?: string }[] }).items) : [];
    await checkContractItems(trx, tenantId, p.scope.contractCode, [p.scope.sku ?? '', ...items.map((i) => i.sku ?? '')], 'Chính sách theo hợp đồng');
  }
  const values = {
    code: p.code, kind: p.kind, name: p.name, scope: JSON.stringify(Object.fromEntries(Object.entries(p.scope).filter(([, x]) => x && !(Array.isArray(x) && !x.length)))),
    valid_from: p.validFrom ?? null, valid_to: p.validTo ?? null, priority: p.priority, rule: JSON.stringify(p.rule), is_active: p.isActive, updated_by: actor, updated_at: new Date(),
  };
  const dup = await trx.selectFrom('purchase_policies').select('id').where('tenant_id', '=', tenantId).where('code', '=', p.code).executeTakeFirst();
  if (dup && String(dup.id) !== id) throw Errors.conflict(`Mã chính sách ${p.code} đã có`);
  if (id) {
    const r = await trx.updateTable('purchase_policies').set(values).where('tenant_id', '=', tenantId).where('id', '=', id).returning('id').executeTakeFirst();
    if (!r) throw Errors.notFound('chính sách');
    return { id: String(r.id), p };
  }
  return { id: String((await trx.insertInto('purchase_policies').values({ tenant_id: tenantId, is_demo: isDemo, created_by: actor, ...values }).returning('id').executeTakeFirstOrThrow()).id), p };
}

export { db };

// [2026-12-14 09:30 PM Nguyễn Văn Thủy] UXMH — chi tiết phiếu trả tiền NCC: từng chứng từ mua được trả (như lưới "Trả tiền theo hoá đơn");
//   đã ghi sổ: số thực trừ nợ lấy từ đối trừ công nợ (debt_allocations); nháp: chia số trả theo thứ tự chứng từ, tối đa số còn nợ (đóng góp)
export interface DongTraTien {
  id: string; kind: string; docNo: string; docDate: string; invoiceNo: string; invoiceDate: string; dueDate: string; status: string;
  tongNo: number; conNo: number; traLanNay: number; ckLanNay: number; trongPhieu: boolean;
  phieuKhac: { id: string; docNo: string; status: string }[];
}
export async function chiTietTraTien(trx: Db, tenantId: string, id: string): Promise<{ id: string; status: string; rows: DongTraTien[] }> {
  const pay = await getDoc(trx, tenantId, id);
  if (pay.kind !== 'payment') throw Errors.validation('Không phải phiếu trả tiền nhà cung cấp');
  const all = await withDebtStatus(trx, tenantId, await listDocs(trx, tenantId, { partnerCode: pay.partnerCode }));
  const refs = pay.refIds ?? [];
  const evToDoc = new Map<string, StoredDoc>();
  for (const d of all) if (d.id !== pay.id) for (const l of d.links) if (l.eventId) evToDoc.set(String(l.eventId), d);
  const tra = new Map<string, { tien: number; ck: number }>();
  if (pay.status === 'approved' && pay.links.length) {
    const ev = pay.links.map((l) => String(l.eventId)).filter(Boolean);
    const ckEv = new Set(pay.links.filter((l) => l.role === 'Chiết khấu thanh toán').map((l) => String(l.eventId))); // i18n: miễn — vai trò liên kết lưu trong dữ liệu chứng từ, so giá trị dữ liệu, không phải chữ hiển thị
    const r = await sql<{ pay_ev: string; doc_ev: string; amount: string }>`
      SELECT dd.event_id::text AS pay_ev, dc.event_id::text AS doc_ev, SUM(a.amount)::text AS amount
        FROM debt_allocations a JOIN debt_items dd ON dd.id = a.debit_item_id JOIN debt_items dc ON dc.id = a.credit_item_id
       WHERE dd.tenant_id = ${tenantId} AND dd.event_id::text = ANY(${ev}::text[]) GROUP BY dd.event_id, dc.event_id`.execute(trx);
    for (const x of r.rows) {
      const d = evToDoc.get(x.doc_ev);
      if (!d) continue;
      const t = tra.get(d.id) ?? { tien: 0, ck: 0 };
      if (ckEv.has(x.pay_ev)) t.ck += toNumber(x.amount); else t.tien += toNumber(x.amount);
      tra.set(d.id, t);
    }
  }
  const ids = [...refs, ...[...tra.keys()].filter((k) => !refs.includes(k))];
  let rest = pay.status === 'approved' ? 0 : pay.amount ?? 0;
  let ck = pay.status === 'approved' ? 0 : pay.ckttAmount ?? 0;
  const rows: DongTraTien[] = [];
  for (const rid of ids) {
    const d = all.find((x) => x.id === rid);
    if (!d) continue;
    const tongNo = d.debt?.owed ?? 0;
    const conNo = Math.max(0, tongNo - (d.debt?.owedPaid ?? 0));
    let t = tra.get(rid) ?? { tien: 0, ck: 0 };
    if (pay.status !== 'approved') {
      const tien = Math.min(rest, conNo); rest -= tien;
      const c = Math.min(ck, Math.max(0, conNo - tien)); ck -= c;
      t = { tien, ck: c };
    }
    const hd = d.invoices?.length ? d.invoices[0] : d.invoice;
    rows.push({
      id: d.id, kind: d.kind, docNo: d.docNo, docDate: d.docDate, invoiceNo: hd?.no ?? '', invoiceDate: hd?.date ?? '', dueDate: d.dueDate ?? '', status: d.status,
      tongNo, conNo, traLanNay: Math.round(t.tien), ckLanNay: Math.round(t.ck), trongPhieu: refs.includes(rid),
      phieuKhac: all.filter((p) => p.kind === 'payment' && p.id !== pay.id && p.status !== 'cancelled' && (p.refIds ?? []).includes(rid)).map((p) => ({ id: p.id, docNo: p.docNo, status: p.status })),
    });
  }
  return { id: pay.id, status: pay.status, rows };
}
