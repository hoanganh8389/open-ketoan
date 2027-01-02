// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
/**
 * Khuôn chứng từ kế toán NHẬP TAY.
 *
 * 1. Phiếu thu, phiếu chi, phiếu báo có, phiếu báo nợ, phiếu kế toán
 *    (API: POST /api/v1/vouchers, PUT /api/v1/vouchers/:id).
 *    Mỗi dòng là một cặp định khoản Nợ / Có với một số tiền dương.
 *      - Phiếu thu    : tài khoản Nợ phải là tiền mặt (111).
 *      - Phiếu chi    : tài khoản Có phải là tiền mặt (111).
 *      - Phiếu báo có : tài khoản Nợ phải là tiền gửi / tiền đang chuyển (112, 113).
 *      - Phiếu báo nợ : tài khoản Có phải là tiền gửi / tiền đang chuyển (112, 113).
 *      - Phiếu kế toán: tự do, miễn tài khoản là tài khoản chi tiết đang dùng.
 *
 * 2. Số dư tài khoản đầu kỳ (API: POST /api/v1/opening-balances, PUT /api/v1/opening-balances/:id).
 *    Mỗi dòng là số dư Nợ HOẶC số dư Có của một tài khoản (kèm đối tượng nếu tài khoản theo dõi đối tượng).
 */
import { z } from 'zod';

export const VOUCHER_TYPES = ['receipt', 'payment', 'bank_receipt', 'bank_payment', 'manual'] as const;
export type VoucherType = (typeof VOUCHER_TYPES)[number];

/** Tiền tố số phiếu tự cấp: PT26-000001, PC…, NTTK… (thu tiền gửi), UNC… (uỷ nhiệm chi), PK…; số dư đầu kỳ: SD….
 * [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — tiền gửi đổi BC / BN thành NTTK / UNC theo mẫu (tài liệu 57); chứng từ đã lập giữ số cũ (đóng góp) */
export const VOUCHER_PREFIX: Record<VoucherType | 'opening', string> = {
  receipt: 'PT',
  payment: 'PC',
  bank_receipt: 'NTTK',
  bank_payment: 'UNC',
  manual: 'PK',
  opening: 'SD',
};

/**
 * Luật tài khoản tiền của từng loại phiếu: phía nào (Nợ / Có) phải là tài khoản tiền,
 * và được dùng những đầu số nào. Phiếu kế toán không ràng buộc.
 */
export const VOUCHER_MONEY: Record<VoucherType, { side: 'debit' | 'credit'; prefixes: readonly string[]; label: string } | null> = {
  receipt: { side: 'debit', prefixes: ['111'], label: 'Phiếu thu: tài khoản Nợ phải là tiền mặt (111)' },
  payment: { side: 'credit', prefixes: ['111'], label: 'Phiếu chi: tài khoản Có phải là tiền mặt (111)' },
  bank_receipt: { side: 'debit', prefixes: ['112', '113'], label: 'Thu tiền gửi: tài khoản Nợ phải là tiền gửi ngân hàng (112, 113)' },
  bank_payment: { side: 'credit', prefixes: ['112', '113'], label: 'Chi tiền gửi: tài khoản Có phải là tiền gửi ngân hàng (112, 113)' },
  manual: null,
};

/** Tài khoản có hợp lệ làm tài khoản tiền của loại phiếu không. */
export const isMoneyAccountFor = (type: VoucherType, code: string): boolean => {
  const rule = VOUCHER_MONEY[type];
  return !rule || rule.prefixes.some((p) => code.startsWith(p));
};

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');

export const voucherLineSchema = z.object({
  debitAccount: z.string().trim().min(3).max(20),
  creditAccount: z.string().trim().min(3).max(20),
  amount: z.number().finite().positive('Số tiền phải lớn hơn 0'),
  description: z.string().trim().max(500).default(''),
  /** Đối tượng của riêng dòng này; để trống thì dùng đối tượng chung của phiếu. */
  partnerCode: z.string().trim().max(64).optional(),
  /** Đối tượng riêng của bên Có (cấn trừ / chuyển nợ giữa hai đối tượng); trống = như bên Nợ. */
  creditPartnerCode: z.string().trim().max(64).optional(),

  // --- Chiều phân tích (mã ở các danh mục Khoản mục, Bộ phận, Hợp đồng). Bắt buộc khi tài khoản có bật theo dõi.
  costItem: z.string().trim().max(64).optional(),
  department: z.string().trim().max(64).optional(),
  /** [2026-12-31 06:00 PM Nguyễn Văn Thủy] HT — mã hàng / dịch vụ của dòng (chứng từ mua dịch vụ, chi phí): ghi xuống sổ cái cùng item_id ở dòng Nợ / Có chính (đóng góp) */
  productSku: z.string().trim().max(64).optional(),
  contract: z.string().trim().max(64).optional(),
  /** Nhân viên phụ trách khoản tiền / công nợ (mã ở danh mục Nhân viên). */
  employee: z.string().trim().max(64).optional(),
  /** Vụ việc, dự án, nguồn vốn (mã ở các danh mục tương ứng). */
  case: z.string().trim().max(64).optional(),
  project: z.string().trim().max(64).optional(),
  capitalSource: z.string().trim().max(64).optional(),
  /** Mục thu / chi (danh mục cash_item: cây THU / CHI) — báo cáo Dòng tiền gom theo mục. */
  cashItem: z.string().trim().max(64).optional(),
  /** Mã chỉ tiêu lưu chuyển tiền tệ (01, 02…) của dòng tiền; chỉ dùng khi tài khoản tiền có theo dõi dòng tiền. */
  cashflowCode: z.string().trim().max(16).optional(),

  // --- Thuế GTGT của dòng (ví dụ phiếu chi mua dịch vụ có hoá đơn). `amount` là tiền CHƯA thuế.
  /** Mã loại thuế (V10, V08… cho thuế đầu vào; R10… cho thuế đầu ra). */
  taxCode: z.string().trim().max(16).optional(),
  taxAmount: z.number().finite().min(0).default(0),
  /** [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — TK thuế GTGT kế toán chọn trên dòng (cột TK thuế GTGT của lưới chứng từ mua); trống = theo loại thuế / ACC41 (đóng góp) */
  taxAccount: z.string().trim().regex(/^[0-9]{3,10}$/).optional(),
  invoiceNo: z.string().trim().max(32).optional(),
  invoiceSerial: z.string().trim().max(32).optional(),
  invoiceForm: z.string().trim().max(32).optional(),
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  /** Tên và mã số thuế của đơn vị trên hoá đơn (người bán với thuế đầu vào). */
  invoicePartnerName: z.string().trim().max(255).optional(),
  invoicePartnerTaxCode: z.string().trim().max(32).optional(),

  // --- Chứng từ còn nợ mà dòng này thanh toán (chọn ở nút "Tìm chứng từ" của phiếu thu / chi).
  /** id khoản công nợ (/api/v1/debt-items); số tiền của dòng là số trả cho khoản đó. */
  settleItemId: z.string().regex(/^[1-9][0-9]*$/).optional(),
  /** Số hoá đơn, ngày, tổng tiền, số còn nợ của chứng từ tại lúc chọn (để hiện lại trên phiếu). */
  settleDocNo: z.string().trim().max(64).optional(),
  settleDocDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  settleTotal: z.number().finite().optional(),
  settleRemaining: z.number().finite().optional(),
  /** [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — dòng chiết khấu thanh toán khi trả / thu theo hoá đơn: trả Nợ 331 / Có 515, thu Nợ 635 / Có 131;
   *  không qua tài khoản tiền, phải gắn khoản công nợ (settleItemId) — trừ nợ cùng số trả, không cộng vào tổng tiền chi / thu (đóng góp) */
  paymentDiscount: z.boolean().optional(),

  // --- Phiếu kế toán nhập theo kiểu "dòng chính + tài khoản đối ứng": các cặp cùng `group` thuộc một dòng chính;
  // `mainSide` là phía của tài khoản dòng chính (debit: dòng chính ghi Nợ, các tài khoản đối ứng ghi Có).
  group: z.number().int().min(0).optional(),
  mainSide: z.enum(['debit', 'credit']).optional(),
});
export type VoucherLine = z.infer<typeof voucherLineSchema>;

/** Danh mục chiều phân tích. */
/** Danh mục dùng chung bảng dimensions. tool_group, usage_purpose chỉ gắn trên thẻ tài sản, không phải chiều phân tích dòng phiếu. */
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ1 tài liệu 30: thêm kind contract_type (Loại hợp đồng là danh mục cấu hình) (đóng góp)
export const DIMENSION_KINDS = ['cost_item', 'department', 'contract', 'employee', 'case', 'project', 'capital_source', 'tool_group', 'usage_purpose', 'cash_item', 'contract_type'] as const;
export type DimensionKind = (typeof DIMENSION_KINDS)[number];
export const DIMENSION_LABELS: Record<DimensionKind, string> = { cost_item: 'Khoản mục', department: 'Bộ phận', contract: 'Hợp đồng', employee: 'Nhân viên', case: 'Vụ việc', project: 'Dự án', capital_source: 'Nguồn vốn', tool_group: 'Nhóm công cụ dụng cụ', usage_purpose: 'Mục đích sử dụng', cash_item: 'Mục thu/chi', contract_type: 'Loại hợp đồng' };

/**
 * Các chiều phân tích ghi trên dòng phiếu: tên trường trên dòng phiếu và trong cột dims của dòng sổ (field),
 * loại danh mục (kind), cờ theo dõi trên tài khoản (flag). Thêm chiều mới: thêm vào đây, DIMENSION_KINDS,
 * migration (CHECK của dimensions + cột cờ trên accounts).
 */
export const ANALYSIS_DIMS = [
  { field: 'costItem', kind: 'cost_item', flag: 'trackCostItem', label: 'Khoản mục' },
  { field: 'department', kind: 'department', flag: 'trackDepartment', label: 'Bộ phận' },
  { field: 'contract', kind: 'contract', flag: 'trackContract', label: 'Hợp đồng' },
  { field: 'employee', kind: 'employee', flag: 'trackEmployee', label: 'Nhân viên' },
  { field: 'case', kind: 'case', flag: 'trackCase', label: 'Vụ việc' },
  { field: 'project', kind: 'project', flag: 'trackProject', label: 'Dự án' },
  { field: 'capitalSource', kind: 'capital_source', flag: 'trackCapitalSource', label: 'Nguồn vốn' },
  { field: 'cashItem', kind: 'cash_item', flag: 'trackCashItem', label: 'Mục thu/chi' },
] as const;
export type AnalysisDimField = (typeof ANALYSIS_DIMS)[number]['field'];


// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ1 tài liệu 30: Loại hợp đồng là khuôn cấu hình — mã khoá (code) giữ đúng giá trị extra.type của hợp đồng
// đã có (goods_supplier, rent…) để mọi chỗ đang đọc không đổi; mã hiển thị HD01… ở extra.ma; cờ quyết định form hiện gì, sinh chứng từ gì (đóng góp)
/** Nhóm đối tác của loại hợp đồng: NCC · khách hàng · chủ nhà / bên cho thuê · sàn TMĐT · bất kỳ. */
export const CONTRACT_PARTNER_KINDS = ['supplier', 'customer', 'landlord', 'platform', 'any'] as const;
export interface ContractTypeFlags {
  /** Mã hiển thị (HD01…). */
  ma: string;
  /** Nhóm nghiệp vụ: mua · bán · chi phí · tài chính · nội bộ. */
  group: 'purchase' | 'sale' | 'expense' | 'finance' | 'internal';
  partnerKind: (typeof CONTRACT_PARTNER_KINDS)[number];
  /** Có dòng mặt hàng (hàng hoá theo hợp đồng). */
  hasItems: boolean;
  /** Có giá và chính sách (giá mua / bán, chiết khấu, thưởng…). */
  hasPrices: boolean;
  /** Có lịch / kỳ thanh toán. */
  hasSchedule: boolean;
  /** Có tiền đặt cọc. */
  hasDeposit: boolean;
  /** Có gia hạn. */
  hasRenewal: boolean;
  /** Đơn vị (chi nhánh) đăng ký áp dụng: giá trị phân bổ, hạn mức công nợ, chính sách trong khung HO. */
  hasApplications: boolean;
  /** Hồ sơ nội bộ (mua lẻ), không phải hợp đồng ký giữa các bên. */
  isRecord?: boolean;
  /** [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9: kỳ phải nghiệm thu mới lập yêu cầu thanh toán (đóng góp) */
  hasAcceptance?: boolean;
  /** [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9: kỳ có đối soát doanh thu / phí (sàn TMĐT, hợp tác) (đóng góp) */
  hasReconcile?: boolean;
  /** Chứng từ được sinh từ hợp đồng loại này (nhãn hiển thị). */
  docs: string[];
  /** Trường riêng gợi ý (nhãn) — hiện ở khối "Thông tin riêng" của form. */
  fields: string[];
}
const F = (ma: string, group: ContractTypeFlags['group'], partnerKind: ContractTypeFlags['partnerKind'], o: Partial<ContractTypeFlags>): ContractTypeFlags =>
  ({ ma, group, partnerKind, hasItems: false, hasPrices: false, hasSchedule: false, hasDeposit: false, hasRenewal: false, hasApplications: false, docs: [], fields: [], ...o });
/** Bộ loại hợp đồng nạp sẵn (đơn vị sửa / thêm được ở Danh mục › Loại hợp đồng). */
export const CONTRACT_TYPE_DEFAULTS: { code: string; name: string; flags: ContractTypeFlags }[] = [
  { code: 'goods_supplier', name: 'Mua hàng hoá', flags: F('HD01', 'purchase', 'supplier', { hasItems: true, hasPrices: true, hasApplications: true, docs: ['Đơn mua', 'Nhập kho', 'Trả hàng', 'Hoá đơn', 'Thanh toán'], fields: [] }) },
  { code: 'sale', name: 'Bán hàng hoá', flags: F('HD02', 'sale', 'customer', { hasItems: true, hasPrices: true, hasApplications: true, docs: ['Đơn bán', 'Xuất kho', 'Hoá đơn', 'Thu tiền'], fields: ['Doanh số cam kết'] }) },
  { code: 'service', name: 'Mua dịch vụ', flags: F('HD03', 'expense', 'supplier', { hasSchedule: true, hasApplications: true, hasAcceptance: true, docs: ['Nghiệm thu', 'Hoá đơn', 'Thanh toán'], fields: ['Nội dung dịch vụ', 'Khối lượng'] }) },
  { code: 'rent', name: 'Thuê nhà, mặt bằng', flags: F('HD04', 'expense', 'landlord', { hasSchedule: true, hasDeposit: true, hasRenewal: true, docs: ['Đặt cọc', 'Chi phí thuê', 'Thanh toán', 'Hoàn cọc'], fields: ['Địa điểm thuê', 'Diện tích (m²)'] }) },
  { code: 'transport', name: 'Vận chuyển', flags: F('HD05', 'expense', 'supplier', { hasSchedule: true, hasApplications: true, hasAcceptance: true, docs: ['Xác nhận vận chuyển', 'Chi phí', 'Thanh toán'], fields: ['Tuyến', 'Đơn giá', 'Bên chịu phí'] }) },
  { code: 'display', name: 'Trưng bày', flags: F('HD06', 'expense', 'supplier', { hasAcceptance: true, hasSchedule: true, hasApplications: true, docs: ['Xác nhận thực hiện', 'Đối soát', 'Thu / chi tiền'], fields: ['Nhãn hàng', 'Vị trí', 'Mức hỗ trợ'] }) },
  { code: 'marketing', name: 'Truyền thông, marketing', flags: F('HD07', 'expense', 'supplier', { hasAcceptance: true, hasSchedule: true, docs: ['Nghiệm thu', 'Hoá đơn', 'Thanh toán'], fields: ['Kênh', 'KPI', 'Ngân sách'] }) },
  { code: 'ecommerce', name: 'Sàn TMĐT, Ecom, livestream', flags: F('HD08', 'sale', 'platform', { hasSchedule: true, hasApplications: true, hasReconcile: true, docs: ['Đối soát doanh thu', 'Phí sàn', 'Thu tiền sàn'], fields: ['Nền tảng', 'Gian hàng', 'Phí / hoa hồng (%)', 'Kỳ đối soát'] }) },
  { code: 'asset_service', name: 'Mua tài sản, công cụ dụng cụ', flags: F('HD09', 'expense', 'supplier', { hasItems: true, docs: ['Nhập tài sản', 'Bàn giao', 'Thanh toán'], fields: ['Bảo hành (tháng)'] }) },
  { code: 'retail', name: 'Mua lẻ, phát sinh', flags: F('HD10', 'purchase', 'supplier', { isRecord: true, hasApplications: true, docs: ['Nhập mua', 'Chi phí', 'Thanh toán'], fields: ['Căn cứ giao dịch'] }) },
  { code: 'partnership', name: 'Hợp tác kinh doanh', flags: F('HD11', 'internal', 'any', { hasSchedule: true, hasApplications: true, hasReconcile: true, docs: ['Đối soát', 'Quyết toán', 'Thu / chi tiền'], fields: ['Tỷ lệ phân chia (%)'] }) },
  { code: 'credit', name: 'Tín dụng, vay', flags: F('HD12', 'finance', 'any', { hasSchedule: true, docs: ['Giải ngân', 'Trả lãi', 'Trả gốc'], fields: ['Hạn mức', 'Lãi suất (%/năm)'] }) },
  { code: 'other', name: 'Khác', flags: F('HD99', 'internal', 'any', { docs: [], fields: [] }) },
];

/** Loại hợp đồng nạp sẵn dạng [mã, tên] (lưu ở extra.type của hợp đồng). Đơn vị thêm loại riêng ở Danh mục › Loại hợp đồng. */
export const CONTRACT_TYPES: [string, string][] = CONTRACT_TYPE_DEFAULTS.map((t) => [t.code, t.name]);

export const dimensionInputSchema = z.object({
  name: z.string().trim().min(1).max(255),
  parentCode: z.string().trim().max(64).optional(),
  note: z.string().trim().max(500).default(''),
  isActive: z.boolean().default(true),
  /** Thông tin thêm của hợp đồng: type, signedDate, endDate, value, partnerCode, landlordTax. */
  extra: z.record(z.string(), z.unknown()).prefault({}),
});
export type DimensionInput = z.infer<typeof dimensionInputSchema>;

/**
 * Mục đích của phiếu nhập tay (để lọc danh sách và mở đúng màn):
 *   offset            cấn trừ công nợ
 *   ar_increase / ar_decrease   ghi tăng / ghi giảm công nợ phải thu
 *   ap_increase / ap_decrease   ghi tăng / ghi giảm công nợ phải trả
 *   deposit_received  khách đặt cọc, trả trước        deposit_paid  đặt cọc, trả trước cho nhà cung cấp
 */
export const VOUCHER_PURPOSES = {
  offset: 'Cấn trừ công nợ',
  ar_increase: 'Ghi tăng công nợ phải thu',
  ar_decrease: 'Ghi giảm công nợ phải thu',
  ap_increase: 'Ghi tăng công nợ phải trả',
  ap_decrease: 'Ghi giảm công nợ phải trả',
  deposit_received: 'Khách đặt cọc, trả trước',
  deposit_paid: 'Đặt cọc, trả trước cho nhà cung cấp',
} as const;
export type VoucherPurpose = keyof typeof VOUCHER_PURPOSES;
export const VOUCHER_PURPOSE_CODES = ['offset', 'ar_increase', 'ar_decrease', 'ap_increase', 'ap_decrease', 'deposit_received', 'deposit_paid'] as const;

/** Loại chứng từ nguồn nhận từ hệ thống mua hàng, bán hàng (chỉ lưu để tham chiếu khi lập phiếu công nợ). */
export const REFERENCE_DOC_KINDS = {
  purchase_order: 'Đơn đặt hàng mua',
  purchase_quotation: 'Báo giá mua',
  goods_receipt: 'Phiếu nhập hàng',
  purchase_return: 'Phiếu xuất trả nhà cung cấp',
  sales_order: 'Đơn bán hàng',
  sales_quotation: 'Báo giá bán',
  goods_issue: 'Phiếu xuất hàng',
  sales_return: 'Phiếu khách trả hàng',
  purchase_invoice: 'Hoá đơn mua vào (từ cổng hoá đơn điện tử)',
  sales_invoice: 'Hoá đơn bán ra (từ cổng hoá đơn điện tử)',
  other: 'Khác',
} as const;
export type ReferenceDocKind = keyof typeof REFERENCE_DOC_KINDS;

export const voucherInputSchema = z.object({
  docType: z.enum(VOUCHER_TYPES),
  branchCode: z.string().trim().min(1).max(32),
  docDate: day,
  /** Để trống: hệ thống tự cấp số theo loại phiếu và năm. */
  docNo: z.string().trim().max(64).optional(),
  description: z.string().trim().min(1, 'Cần nhập diễn giải').max(1000),
  /** Người nộp tiền / người nhận tiền (ghi trên phiếu in). */
  counterparty: z.string().trim().max(255).default(''),
  /** Đối tượng công nợ chung của phiếu (mã ở danh mục Đối tượng). */
  partnerCode: z.string().trim().max(64).optional(),
  /** Số chứng từ gốc kèm theo (hoá đơn, giấy báo có…). */
  reference: z.string().trim().max(255).default(''),
  /** Lý do thu / chi (mã ở danh mục Lý do); ghi lên bút toán. */
  reasonCode: z.string().trim().max(64).optional(),
  /** Nhân viên lập / phụ trách phiếu (mã ở danh mục Nhân viên); dòng chưa chọn nhân viên lấy theo ô này. */
  employeeCode: z.string().trim().max(64).optional(),
  /** Tên, điện thoại, địa chỉ của khách hàng / nhà cung cấp in trên phiếu. */
  partnerName: z.string().trim().max(255).optional(),
  phone: z.string().trim().max(64).optional(),
  address: z.string().trim().max(500).optional(),
  /** [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — hình thức chi tiền gửi: uỷ nhiệm chi (mặc định), séc chuyển khoản, séc tiền mặt (đóng góp) */
  paymentMethod: z.enum(['unc', 'sec_ck', 'sec_tm']).optional(),
  /** Mục đích của phiếu (xem VOUCHER_PURPOSES); để trống với phiếu thường. */
  purpose: z.enum(VOUCHER_PURPOSE_CODES).optional(),
  /** Hạn thanh toán của khoản công nợ phiếu này sinh ra; trống = ngày phiếu + hạn thanh toán của đối tượng. */
  dueDate: day.optional(),
  /** Khoá chứng từ nguồn (reference_documents.doc_key) mà phiếu này lập từ đó; chứng từ nguồn chuyển sang "đã dùng". */
  sourceDocKey: z.string().trim().max(160).optional(),
  /** Phiếu này thanh toán cho các khoản công nợ nào (id ở /api/v1/debt-items) và mỗi khoản bao nhiêu. */
  settle: z.array(z.object({ debtItemId: z.string().regex(/^[1-9][0-9]*$/), amount: z.number().finite().positive() })).max(500).optional(),
  /** [2026-12-16 Nguyễn Văn Thủy] PDCKT — bút toán do nghiệp vụ tự sinh (mua hàng, tài sản…): chứng từ gốc để mở thẳng; không hiện ở Phiếu điều chỉnh kế toán (đóng góp) */
  sourceRef: z.object({ type: z.string().trim().min(1).max(64), label: z.string().trim().max(255).optional(), url: z.string().trim().max(500).optional() }).optional(),
  /** [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — phiếu điều chỉnh: phiếu được điều chỉnh (id), phiếu gốc của chuỗi, lý do; máy chủ điền lại số / gốc (đóng góp) */
  adjustOf: z.object({ id: z.string().regex(/^[1-9][0-9]*$/), docNo: z.string().max(64).default(''), rootId: z.string().max(32).default(''), rootDocNo: z.string().max(64).default(''), reason: z.string().trim().max(500).default('') }).optional(),
  lines: z.array(voucherLineSchema).min(1, 'Phiếu phải có ít nhất một dòng').max(500),
});
export type VoucherInput = z.infer<typeof voucherInputSchema>;

/**
 * Bút toán mẫu: thân phiếu nhập tay không có ngày, số phiếu; số tiền dòng được để 0 (nhập khi lập phiếu).
 * Diễn giải (chung và từng dòng) dùng được {ky} (10/2026, Q4/2026, 2026 tuỳ chu kỳ), {thang}, {nam}.
 */
export const voucherTemplateLineSchema = voucherLineSchema.extend({ amount: z.number().finite().min(0).default(0) });
export const voucherTemplateInputSchema = z.object({
  name: z.string().trim().min(1, 'Cần nhập tên mẫu').max(255),
  docType: z.enum(VOUCHER_TYPES),
  isActive: z.boolean().default(true),
  branchCode: z.string().trim().max(32).default(''),
  description: z.string().trim().min(1, 'Cần nhập diễn giải').max(1000),
  counterparty: z.string().trim().max(255).default(''),
  partnerCode: z.string().trim().max(64).optional(),
  reference: z.string().trim().max(255).default(''),
  lines: z.array(voucherTemplateLineSchema).min(1, 'Mẫu phải có ít nhất một dòng').max(500),
});
export type VoucherTemplateInput = z.infer<typeof voucherTemplateInputSchema>;

export const RECURRENCE_FREQUENCIES = { monthly: 'Hằng tháng', quarterly: 'Hằng quý', yearly: 'Hằng năm' } as const;
export type RecurrenceFrequency = keyof typeof RECURRENCE_FREQUENCIES;
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Tháng dạng YYYY-MM');
export const voucherRecurrenceInputSchema = z.object({
  templateCode: z.string().trim().min(1).max(64),
  name: z.string().trim().max(255).default(''),
  frequency: z.enum(['monthly', 'quarterly', 'yearly']),
  /** Ngày phiếu trong tháng; tháng ngắn hơn lấy ngày cuối tháng. */
  dayOfMonth: z.number().int().min(1).max(31),
  startMonth: month,
  endMonth: month.optional(),
  /** Chi nhánh của phiếu sinh ra; trống = chi nhánh trên mẫu. */
  branchCode: z.string().trim().max(32).optional(),
  isActive: z.boolean().default(true),
});
export type VoucherRecurrenceInput = z.infer<typeof voucherRecurrenceInputSchema>;

/** Nhãn kỳ của ngày phiếu theo chu kỳ: 10/2026 (tháng), Q4/2026 (quý), 2026 (năm). */
export function periodLabel(docDate: string, frequency: RecurrenceFrequency = 'monthly'): string {
  const [y, m] = docDate.split('-');
  if (frequency === 'yearly') return y!;
  if (frequency === 'quarterly') return `Q${Math.ceil(Number(m) / 3)}/${y}`;
  return `${m}/${y}`;
}

/** Thay {ky}, {thang}, {nam} trong diễn giải của bút toán mẫu theo ngày phiếu. */
export function fillPeriodText(text: string, docDate: string, frequency: RecurrenceFrequency = 'monthly'): string {
  const [y, m] = docDate.split('-');
  return text.replace(/\{ky\}/g, periodLabel(docDate, frequency)).replace(/\{thang\}/g, m!).replace(/\{nam\}/g, y!);
}

/** Một dòng số dư đầu kỳ: nhiều nhất một trong hai cột Dư Nợ / Dư Có lớn hơn 0 (dòng chuyển đổi dưới 1 xu giữ nguyên trên phiếu, không ghi sổ). */
export const openingLineSchema = z
  .object({
    accountCode: z.string().trim().min(3).max(20),
    partnerCode: z.string().trim().max(64).optional(),
    debit: z.number().finite().min(0).default(0),
    credit: z.number().finite().min(0).default(0),
    /** [2027-01-02 09:30 AM Nguyễn Văn Thủy] SO-DU — khoản mục, bộ phận của dòng số dư (chi phí luỹ kế chốt giữa năm, công nợ theo bộ phận): mã ở danh mục Khoản mục / Bộ phận, ghi xuống sổ cùng dòng (đóng góp) */
    costItem: z.string().trim().max(64).optional(),
    department: z.string().trim().max(64).optional(),
    /** [2027-01-02 10:00 AM Nguyễn Văn Thủy] SO-DU — nhận y tệp số dư chuyển đổi: nhân viên, hợp đồng, số dư ngoại tệ (FC) của dòng (đóng góp) */
    employee: z.string().trim().max(64).optional(),
    contract: z.string().trim().max(64).optional(),
    debitFc: z.number().finite().min(0).optional(),
    creditFc: z.number().finite().min(0).optional(),
  })
  .refine((l) => !(l.debit > 0 && l.credit > 0), { message: 'Mỗi dòng nhập Dư Nợ hoặc Dư Có (không nhập cả hai)' });
export type OpeningLine = z.infer<typeof openingLineSchema>;

export const openingInputSchema = z.object({
  branchCode: z.string().trim().min(1).max(32),
  /** Ngày chốt số dư: thường là ngày cuối của kỳ trước kỳ bắt đầu dùng phần mềm. */
  docDate: day,
  docNo: z.string().trim().max(64).optional(),
  description: z.string().trim().max(1000).default('Số dư đầu kỳ'),
  /**
   * Tài khoản nhận phần chênh lệch khi tổng Dư Nợ ≠ tổng Dư Có (ví dụ nhập số dư riêng từng chi nhánh).
   * Để trống thì hai tổng phải bằng nhau.
   */
  balancingAccount: z.string().trim().max(20).optional(),
  // [2026-12-29 09:22 PM Johnny Chu - Chu Hoàng Anh] MAU-CHUYEN-DOI — số dư chuyển đổi: một chi nhánh có tới 5.047 dòng công nợ theo đối tượng (14002Plus) → tối đa 20.000 dòng / phiếu, như nhập danh mục (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  lines: z.array(openingLineSchema).min(1, 'Cần ít nhất một dòng số dư').max(20000),
});
export type OpeningInput = z.infer<typeof openingInputSchema>;

/** Cách kết chuyển của một bút toán kết chuyển mẫu. */
export const CLOSING_MODES = {
  /** Kết chuyển bên Nợ (chi phí, giảm trừ): Nợ TK đích / Có TK nguồn = Nợ − Có trong kỳ. */
  DEBIT: 'debit',
  /** Kết chuyển bên Có (doanh thu, thu nhập): Nợ TK nguồn / Có TK đích = Có − Nợ trong kỳ. */
  CREDIT: 'credit',
  /** Theo số dư (lãi lỗ): bên nào lớn hơn thì chuyển phần chênh sang TK đích. */
  BALANCE: 'balance',
} as const;
export type ClosingMode = (typeof CLOSING_MODES)[keyof typeof CLOSING_MODES];

export const closingRuleSchema = z.object({
  seq: z.number().int().min(0).max(9999),
  fromAccount: z.string().trim().min(3).max(20).describe('Đầu số tài khoản nguồn (gồm mọi tài khoản con)'),
  toAccount: z.string().trim().min(3).max(20).describe('Tài khoản đích (tài khoản chi tiết)'),
  mode: z.enum(['debit', 'credit', 'balance']),
  description: z.string().trim().max(255).default(''),
  isActive: z.boolean().default(true),
  /** Lấy cả số dư đầu kỳ của tài khoản nguồn (dùng cho bước kết chuyển lãi lỗ 911 → 421). */
  includeOpening: z.boolean().default(false),
});
export type ClosingRule = z.infer<typeof closingRuleSchema>;

export const closingRunSchema = z.object({
  /** Kỳ kết chuyển, dạng YYYY-MM. */
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Kỳ dạng YYYY-MM'),
  branchCodes: z.array(z.string().trim().min(1)).min(1, 'Bạn chưa chọn chi nhánh kết chuyển').max(500),
  /** Kết chuyển xong thì kết chuyển lại luôn các tháng sau (cùng năm) đã kết chuyển của chi nhánh. */
  cascade: z.boolean().default(false),
});
export type ClosingRunInput = z.input<typeof closingRunSchema>;

/** Lưu danh sách bút toán kết chuyển mẫu: kèm lý do sửa, ghi vào lịch sử phiên bản. */
export const closingRulesSaveSchema = z.object({
  rules: z.array(closingRuleSchema).max(200),
  note: z.string().trim().max(500).default(''),
});

/**
 * Kết chuyển lợi nhuận năm trước khi sang năm mới: số dư của tài khoản lợi nhuận năm nay (4212) đến hết
 * 31/12 năm trước chuyển sang lợi nhuận năm trước (4211), ghi ngày 01/01 của năm mới.
 */
export const yearEndRunSchema = z.object({
  /** Năm MỚI (năm ghi bút toán 01/01). */
  year: z.number().int().min(2000).max(2100),
  branchCodes: z.array(z.string().trim().min(1)).min(1, 'Bạn chưa chọn chi nhánh').max(500),
  fromAccount: z.string().trim().min(3).max(20).default('4212'),
  toAccount: z.string().trim().min(3).max(20).default('4211'),
  /** true: chỉ tính, không ghi. */
  dryRun: z.boolean().default(false),
});
export type YearEndRunInput = z.infer<typeof yearEndRunSchema>;
