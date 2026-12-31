// @bizcity-layer K kernel/config
// [2026-11-23 09:01 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10f (R-SIG-1, R-SIG-7): chữ ký kiến trúc — chủ dự án duyệt tệp framework do người đóng góp tạo
// [2026-11-15 Nguyễn Văn Thủy] Quy tắc hạch toán: khung Nợ / Có bất biến của từng nghiệp vụ + tài khoản của quy tắc có phạm vi (đóng góp)
/**
 * QUY TẮC HẠCH TOÁN — một nguồn mô tả cho màn ACC41, API đọc quy tắc và tài liệu (docs/nghiep-vu/24-quy-tac-hach-toan.md).
 *
 *   SCHEME   : khung Nợ / Có của từng nghiệp vụ. Bất biến — đúng như luật định khoản trong rules/*.rule.ts; đổi khung là đổi code.
 *   RULE_KEYS: tài khoản của quy tắc (posting_defaults). Đổi được, nhưng chỉ trong PHẠM VI đầu số và phải là tài khoản chi tiết.
 *
 * Mỗi chân lấy tài khoản từ đúng một nguồn:
 *   rule      tài khoản của quy tắc (RULE_KEYS[key])
 *   payment   hình thức thanh toán (DM05) / tài khoản ngân hàng (DM09)
 *   warehouse loại kho của phân kho trên dòng (DM18); loại kho chưa khai TK → TK kho của quy tắc
 *   tax       loại thuế của dòng (ACC43); loại thuế chưa khai TK → TK thuế của quy tắc
 *   purpose   mục đích xuất của phiếu (bảng stock_purposes); không có mục đích → TK của quy tắc
 */

export type SchemeSource = 'rule' | 'payment' | 'warehouse' | 'tax' | 'purpose' | 'reason';
export type SchemeAmount = 'goods' | 'tax' | 'total' | 'paid' | 'unpaid' | 'cost' | 'discount';

export interface SchemeLine {
  side: 'debit' | 'credit';
  /** Dòng sổ này để làm gì. */
  role: string;
  amount: SchemeAmount;
  source: SchemeSource;
  /** Khoá tài khoản của quy tắc: nguồn 'rule', hoặc tài khoản dự phòng của nguồn khác. Nguồn 'reason': mã lý do ở `reason` (REASON_KEYS). */
  key?: string; reason?: string;
  /** Khi nào có dòng này (trống = luôn có). */
  when?: string;
}

export interface SchemeGroup {
  name: string;
  lines: SchemeLine[];
}

export interface SchemeBusiness {
  code: string;
  name: string;
  /** Loại chứng từ ở cổng nhận chứng từ (docType). */
  docType: string;
  description: string;
  groups: SchemeGroup[];
}

export interface RuleKey {
  label: string;
  /** Đầu số được chọn. */
  range: string[];
  /** Tài khoản gợi ý khi đơn vị chưa đặt. */
  suggest: string;
  help: string;
}

/** Tài khoản của quy tắc (posting_defaults). Khoá ngoài danh sách này không được ghi. */
export const RULE_KEYS: Record<string, RuleKey> = {
  receivable: { label: 'Phải thu khách hàng', range: ['131'], suggest: '1311', help: 'Bán chưa thu tiền, thu nợ khách, hàng bán trả lại trừ công nợ.' },
  payable: { label: 'Phải trả nhà cung cấp', range: ['331'], suggest: '3312', help: 'Nhập mua chưa trả tiền, trả hàng NCC, trả tiền NCC.' },
  revenue: { label: 'Doanh thu bán hàng', range: ['511'], suggest: '51111', help: 'Tiền hàng trước thuế của phiếu bán.' },
  sales_return: { label: 'Hàng bán bị trả lại', range: ['521'], suggest: '52131', help: 'Giảm trừ doanh thu khi khách trả hàng.' },
  cogs: { label: 'Giá vốn hàng bán', range: ['632'], suggest: '6321', help: 'Giá vốn hàng bán, ghi khi tính giá vốn cuối tháng.' },
  gift_cogs: { label: 'Giá vốn hàng tặng kèm', range: ['632', '641', '642'], suggest: '6321', help: 'Dòng hàng tặng trên phiếu bán. Để như giá vốn (632) nếu hàng tặng là một phần của giá bán; chọn 641 nếu tính là chi phí khuyến mại.' },
  internal_revenue: { label: 'Doanh thu bán hàng nội bộ', range: ['511'], suggest: '51116', help: 'Bán cho chi nhánh khác (phiếu bán ghi lý do bán nội bộ).' },
  internal_cogs: { label: 'Giá vốn hàng bán nội bộ', range: ['632'], suggest: '6326', help: 'Bán cho chi nhánh khác: giá vốn ghi ngay bằng giá bán.' },
  inventory: { label: 'Kho hàng hoá (khi loại kho chưa khai TK)', range: ['15'], suggest: '1561', help: 'Dự phòng: loại kho của phân kho đã khai TK kho thì dùng TK của loại kho.' },
  // [2026-11-19 kiennt] NT-DM-012 — loại thuế cố định không khai TK: TK thuế lấy từ ba khoá dưới; thêm khoá thuế đầu vào TSCĐ (1332) (đóng góp)
  tax_output: { label: 'Thuế GTGT đầu ra', range: ['3331'], suggest: '33311', help: 'Thuế GTGT của phiếu bán, hàng bán trả lại. Mã thuế cũ (R…) có khai TK riêng thì dùng TK đó.' },
  tax_input: { label: 'Thuế GTGT đầu vào', range: ['133'], suggest: '1331', help: 'Thuế GTGT được khấu trừ của hàng hoá, dịch vụ mua vào. Mã thuế cũ (V…) có khai TK riêng thì dùng TK đó.' },
  tax_input_fixed_asset: { label: 'Thuế GTGT đầu vào của TSCĐ', range: ['133'], suggest: '1332', help: 'Dòng mua ghi Nợ tài sản cố định / XDCB (211, 213, 217, 241) — TT 99/2025/TT-BTC. Chưa đặt thì dùng TK thuế đầu vào.' },
  goods_in_transit: { label: 'Hàng đang chuyển (cùng đơn vị hạch toán)', range: ['15'], suggest: '1579', help: 'Chuyển kho giữa hai chi nhánh cùng đơn vị hạch toán: xuất ghi vào đây, nhận ghi ra.' },
  internal_receivable_goods: { label: 'Phải thu nội bộ hàng', range: ['136', '138'], suggest: '13681', help: 'Chuyển kho sang chi nhánh khác đơn vị hạch toán; bán nội bộ cho chi nhánh khác.' },
  internal_receivable: { label: 'Phải thu nội bộ tiền', range: ['136', '138'], suggest: '13681', help: 'Chuyển tiền sang chi nhánh khác đơn vị hạch toán (phía chuyển).' },
  internal_payable: { label: 'Phải trả nội bộ tiền', range: ['336', '338'], suggest: '33681', help: 'Chuyển tiền từ chi nhánh khác đơn vị hạch toán (phía nhận).' },
  cash_in_transit: { label: 'Tiền đang chuyển', range: ['113'], suggest: '11319', help: 'Chuyển tiền giữa hai chi nhánh cùng đơn vị hạch toán.' }, bank_fee: { label: 'Phí ngân hàng', range: ['635', '641', '642', '811'], suggest: '64275', help: 'Phí ngân hàng giữ lại khi tiền về (phí QR, phí chuyển tiền) trên phiếu chuyển tiền có phí.' }, // [2026-12-25 10:55 AM Johnny Chu - Chu Hoàng Anh] L1-13 — bank_fee: phí ngân hàng giữ lại khi tiền về (BL-18 / UAT43)
  stock_surplus: { label: 'Hàng thừa chờ xử lý', range: ['338', '711'], suggest: '3381', help: 'Phiếu tăng kho không ghi mục đích (kiểm kê thừa).' },
  stock_shortage: { label: 'Hàng thiếu chờ xử lý', range: ['138', '632', '811'], suggest: '1381', help: 'Phiếu giảm kho không ghi mục đích (kiểm kê thiếu).' },
  // [2026-11-15 Nguyễn Văn Thủy] chiết khấu thanh toán được hưởng khi trả NCC đúng hạn (đóng góp)
  payment_discount_income: { label: 'Chiết khấu thanh toán được hưởng', range: ['515'], suggest: '5152', help: 'Trả nhà cung cấp đúng hạn được giảm (CKTT): Nợ phải trả NCC / Có tài khoản này.' },
  // [2026-11-17 Nguyễn Văn Thủy] chênh lệch giữa tiền trên phiếu trả NCC và giá trị trừ khỏi giá vốn (đóng góp)
  purchase_return_diff: { label: 'Chênh lệch hàng trả nhà cung cấp', range: ['632', '711', '811'], suggest: '6321', help: 'Tiền trên phiếu trả NCC khác giá trị trừ khỏi công thức giá vốn (vượt giá trị đang có, hoặc sổ thuế định giá theo tồn đầu). Ghi ở phiếu giá vốn cuối tháng.' },
  promotion_expense: { label: 'Chi phí hàng khuyến mại (mua hàng)', range: ['641', '642'], suggest: '64184', help: 'Hàng khuyến mại nhận từ NCC ghi chi phí ở màn mua hàng.' },
};

/** Khung Nợ / Có của từng nghiệp vụ — đúng như luật định khoản. */
export const SCHEME: SchemeBusiness[] = [
  {
    code: 'sale', name: 'Bán hàng', docType: 'sale',
    description: 'Phiếu bán từ cửa hàng / bán buôn. Thu bao nhiêu ghi tiền bấy nhiêu, phần chưa thu thành công nợ khách. Giá vốn ghi khi tính giá vốn cuối tháng.',
    groups: [
      { name: 'Doanh thu', lines: [
        { side: 'debit', role: 'Phải thu khách', amount: 'total', source: 'rule', key: 'receivable' },
        { side: 'credit', role: 'Doanh thu', amount: 'goods', source: 'rule', key: 'revenue' },
        { side: 'credit', role: 'Thuế đầu ra', amount: 'tax', source: 'tax', key: 'tax_output' },
      ] },
      { name: 'Thu tiền (mỗi khoản thu một phiếu thu)', lines: [
        { side: 'debit', role: 'Tiền thu', amount: 'paid', source: 'payment', when: 'Có khoản thu không phải ghi nợ' },
        { side: 'credit', role: 'Giảm phải thu khách', amount: 'paid', source: 'rule', key: 'receivable', when: 'Có khoản thu không phải ghi nợ' },
      ] },
      { name: 'Giá vốn (theo kho xuất)', lines: [
        { side: 'debit', role: 'Giá vốn hàng bán', amount: 'cost', source: 'rule', key: 'cogs', when: 'Dòng hàng bán' },
        { side: 'debit', role: 'Giá vốn hàng tặng kèm', amount: 'cost', source: 'rule', key: 'gift_cogs', when: 'Dòng hàng tặng' },
        { side: 'credit', role: 'Hàng rời kho', amount: 'cost', source: 'warehouse', key: 'inventory' },
      ] },
    ],
  },
  {
    code: 'sale_internal', name: 'Bán nội bộ', docType: 'sale',
    description: 'Bán cho chi nhánh khác: phiếu bán ghi lý do bán nội bộ (cờ giá vốn theo giá bán). Công nợ, doanh thu, giá vốn nội bộ; giá vốn ghi ngay bằng giá bán, không tính vào đơn giá vốn tháng.',
    groups: [
      { name: 'Doanh thu nội bộ', lines: [
        { side: 'debit', role: 'Phải thu nội bộ (chi nhánh mua)', amount: 'total', source: 'rule', key: 'internal_receivable_goods' },
        { side: 'credit', role: 'Doanh thu nội bộ', amount: 'goods', source: 'rule', key: 'internal_revenue' },
        { side: 'credit', role: 'Thuế đầu ra', amount: 'tax', source: 'tax', key: 'tax_output' },
      ] },
      { name: 'Giá vốn nội bộ (bằng giá bán, ghi ngay)', lines: [
        { side: 'debit', role: 'Giá vốn nội bộ', amount: 'goods', source: 'rule', key: 'internal_cogs' },
        { side: 'credit', role: 'Hàng rời kho', amount: 'goods', source: 'warehouse', key: 'inventory' },
      ] },
    ],
  },
  {
    code: 'sale_return', name: 'Hàng bán trả lại', docType: 'sale_return',
    description: 'Khách trả hàng: giảm doanh thu và thuế đầu ra; trả tiền lại khách hoặc trừ công nợ; hàng nhập lại kho.',
    groups: [
      { name: 'Giảm doanh thu', lines: [
        { side: 'debit', role: 'Hàng bán bị trả lại', amount: 'goods', source: 'rule', key: 'sales_return' },
        { side: 'debit', role: 'Giảm thuế đầu ra', amount: 'tax', source: 'tax', key: 'tax_output' },
        { side: 'credit', role: 'Giảm phải thu khách', amount: 'total', source: 'rule', key: 'receivable' },
      ] },
      { name: 'Trả tiền khách (mỗi khoản một phiếu chi)', lines: [
        { side: 'debit', role: 'Phải thu khách', amount: 'paid', source: 'rule', key: 'receivable', when: 'Có khoản trả tiền' },
        { side: 'credit', role: 'Tiền trả', amount: 'paid', source: 'payment', when: 'Có khoản trả tiền' },
      ] },
      { name: 'Hàng về kho', lines: [
        { side: 'debit', role: 'Hàng nhập lại kho', amount: 'cost', source: 'warehouse', key: 'inventory' },
        { side: 'credit', role: 'Giảm giá vốn', amount: 'cost', source: 'rule', key: 'cogs' },
      ] },
    ],
  },
  {
    code: 'purchase', name: 'Mua hàng', docType: 'purchase',
    description: 'Phiếu nhập từ nhà cung cấp: hàng vào kho, thuế được khấu trừ, ghi nợ NCC; trả tiền ngay thì thêm phiếu chi.',
    groups: [
      { name: 'Hàng vào kho', lines: [
        { side: 'debit', role: 'Hàng nhập kho', amount: 'goods', source: 'warehouse', key: 'inventory' },
        { side: 'debit', role: 'Thuế đầu vào', amount: 'tax', source: 'tax', key: 'tax_input' },
        { side: 'credit', role: 'Phải trả NCC', amount: 'total', source: 'rule', key: 'payable' },
      ] },
      { name: 'Trả tiền ngay', lines: [
        { side: 'debit', role: 'Giảm phải trả NCC', amount: 'paid', source: 'rule', key: 'payable', when: 'Có khoản trả tiền' },
        { side: 'credit', role: 'Tiền trả', amount: 'paid', source: 'payment', when: 'Có khoản trả tiền' },
      ] },
      // [2026-11-15 Nguyễn Văn Thủy] quà NCC không hoá đơn: phiếu nhận quà ghi theo mục đích NQUA (sửa ở bảng Mục đích xuất) (đóng góp)
      { name: 'Nhận quà không hoá đơn', lines: [
        { side: 'debit', role: 'Quà vào kho', amount: 'cost', source: 'warehouse', key: 'inventory', when: 'Phiếu nhận quà' },
        { side: 'credit', role: 'Thu nhập quà tặng (mục đích NQUA)', amount: 'cost', source: 'purpose', key: 'stock_surplus', when: 'Phiếu nhận quà' },
      ] },
    ],
  },
  {
    code: 'purchase_return', name: 'Trả hàng NCC', docType: 'purchase_return',
    description: 'Xuất trả nhà cung cấp: hàng ra khỏi kho, giảm thuế đầu vào, giảm nợ NCC.',
    groups: [
      { name: 'Hàng ra kho', lines: [
        { side: 'debit', role: 'Giảm phải trả NCC', amount: 'total', source: 'rule', key: 'payable' },
        { side: 'credit', role: 'Hàng xuất trả', amount: 'goods', source: 'warehouse', key: 'inventory' },
        { side: 'credit', role: 'Giảm thuế đầu vào', amount: 'tax', source: 'tax', key: 'tax_input' },
      ] },
      // [2026-11-26 05:50 PM Nguyễn Văn Thủy] ACC41 — dòng riêng cho phiếu Thưởng / CK cuối kỳ (Mua hàng MH06): kế toán thấy và sửa tài khoản ở ACC41; giảm giá trị hàng (TK kho) để giá vốn bình quân tự chia hàng còn tồn / đã bán (đóng góp)
      { name: 'Thưởng / CK cuối kỳ', lines: [
        { side: 'debit', role: 'Giảm phải trả NCC', amount: 'total', source: 'rule', key: 'payable', when: 'Phiếu thưởng / chiết khấu cuối kỳ (MH06)' },
        { side: 'credit', role: 'Giảm giá trị hàng mua (giá vốn tự chia hàng còn tồn / đã bán)', amount: 'goods', source: 'warehouse', key: 'inventory', when: 'Phiếu thưởng / chiết khấu cuối kỳ (MH06)' },
        { side: 'credit', role: 'Giảm thuế đầu vào (khi có hoá đơn điều chỉnh giảm)', amount: 'tax', source: 'tax', key: 'tax_input', when: 'Phiếu thưởng có hoá đơn điều chỉnh giảm' },
      ] },
      { name: 'Chênh lệch khi tính giá vốn (cuối tháng)', lines: [
        { side: 'debit', role: 'Hàng (phiếu trả lớn hơn giá trị tính giá vốn)', amount: 'cost', source: 'warehouse', key: 'inventory', when: 'Phiếu trả lớn hơn' },
        { side: 'credit', role: 'Chênh lệch hàng trả NCC', amount: 'cost', source: 'rule', key: 'purchase_return_diff', when: 'Phiếu trả lớn hơn' },
        { side: 'debit', role: 'Chênh lệch hàng trả NCC', amount: 'cost', source: 'rule', key: 'purchase_return_diff', when: 'Phiếu trả nhỏ hơn' },
        { side: 'credit', role: 'Hàng (phiếu trả nhỏ hơn giá trị tính giá vốn)', amount: 'cost', source: 'warehouse', key: 'inventory', when: 'Phiếu trả nhỏ hơn' },
      ] },
    ],
  },
  {
    code: 'customer_payment', name: 'Thu tiền khách', docType: 'customer_payment',
    description: 'Thu nợ sau, khách ứng trước / đặt cọc.',
    groups: [
      { name: 'Thu tiền', lines: [
        { side: 'debit', role: 'Tiền thu', amount: 'total', source: 'payment' },
        { side: 'credit', role: 'Giảm phải thu khách', amount: 'total', source: 'rule', key: 'receivable' },
      ] },
    ],
  },
  {
    code: 'supplier_payment', name: 'Trả tiền NCC', docType: 'supplier_payment',
    description: 'Thanh toán, ứng trước nhà cung cấp.',
    groups: [
      { name: 'Trả tiền', lines: [
        { side: 'debit', role: 'Giảm phải trả NCC', amount: 'total', source: 'rule', key: 'payable' },
        { side: 'credit', role: 'Tiền trả', amount: 'total', source: 'payment' },
      ] },
      { name: 'Chiết khấu thanh toán', lines: [
        { side: 'debit', role: 'Giảm phải trả NCC', amount: 'discount', source: 'rule', key: 'payable', when: 'Trả đúng hạn được CKTT' },
        { side: 'credit', role: 'Chiết khấu thanh toán được hưởng', amount: 'discount', source: 'rule', key: 'payment_discount_income' },
      ] },
    ],
  },
  {
    code: 'transfer', name: 'Chuyển kho', docType: 'transfer',
    description: 'Hàng đi giữa các phân kho. Cùng chi nhánh: chỉ đổi kho. Khác chi nhánh: qua hàng đang chuyển (cùng đơn vị) hoặc phải thu nội bộ (khác đơn vị).',
    groups: [
      { name: 'Chi nhánh xuất', lines: [
        { side: 'debit', role: 'Hàng đang chuyển', amount: 'cost', source: 'rule', key: 'goods_in_transit', when: 'Cùng đơn vị hạch toán' },
        { side: 'debit', role: 'Phải thu nội bộ hàng', amount: 'cost', source: 'rule', key: 'internal_receivable_goods', when: 'Khác đơn vị hạch toán' },
        { side: 'credit', role: 'Hàng rời kho xuất', amount: 'cost', source: 'warehouse', key: 'inventory' },
      ] },
      { name: 'Chi nhánh nhận (khi xác nhận nhận hàng)', lines: [
        { side: 'debit', role: 'Hàng vào kho nhận', amount: 'cost', source: 'warehouse', key: 'inventory' },
        { side: 'credit', role: 'Hàng đang chuyển', amount: 'cost', source: 'rule', key: 'goods_in_transit', when: 'Cùng đơn vị hạch toán' },
        { side: 'credit', role: 'Phải thu nội bộ hàng', amount: 'cost', source: 'rule', key: 'internal_receivable_goods', when: 'Khác đơn vị hạch toán' },
        // [2026-12-20 09:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-19: khai đơn vị công nợ riêng thì bên nhận ghi phải trả nội bộ
        { side: 'credit', role: 'Phải trả nội bộ', amount: 'cost', source: 'rule', key: 'internal_payable', when: 'Khác đơn vị công nợ đã khai (chính sách theo ánh xạ)' },
      ] },
    ],
  },
  {
    code: 'stock_out', name: 'Xuất kho không bán', docType: 'stock_adjustment',
    description: 'Hủy, mất, dùng cho bộ phận, tặng, đào tạo, kiểm kê thiếu. Mục đích xuất quyết tài khoản chi phí.',
    groups: [
      { name: 'Hàng ra kho', lines: [
        { side: 'debit', role: 'Chi phí / xử lý theo mục đích', amount: 'cost', source: 'purpose', key: 'stock_shortage' },
        { side: 'credit', role: 'Hàng rời kho', amount: 'cost', source: 'warehouse', key: 'inventory' },
      ] },
    ],
  },
  {
    code: 'stock_in', name: 'Nhập kho khác', docType: 'stock_adjustment',
    description: 'Kiểm kê thừa, nhập điều chỉnh tăng.',
    groups: [
      { name: 'Hàng vào kho', lines: [
        { side: 'debit', role: 'Hàng vào kho', amount: 'cost', source: 'warehouse', key: 'inventory' },
        { side: 'credit', role: 'Thừa chờ xử lý / theo mục đích', amount: 'cost', source: 'purpose', key: 'stock_surplus' },
      ] },
    ],
  },
  {
    code: 'cash_transfer', name: 'Chuyển tiền', docType: 'cash_transfer',
    description: 'Nộp tiền shop về ngân hàng, chuyển giữa quỹ, giữa chi nhánh.',
    groups: [
      { name: 'Nơi chuyển', lines: [
        { side: 'debit', role: 'Tiền đang chuyển', amount: 'total', source: 'rule', key: 'cash_in_transit', when: 'Cùng đơn vị hạch toán' },
        { side: 'debit', role: 'Phải thu nội bộ tiền', amount: 'total', source: 'rule', key: 'internal_receivable', when: 'Khác đơn vị hạch toán' },
        { side: 'credit', role: 'Tiền chuyển đi', amount: 'total', source: 'payment' },
      ] },
      { name: 'Nơi nhận', lines: [
        { side: 'debit', role: 'Tiền nhận', amount: 'total', source: 'payment' },
        { side: 'credit', role: 'Tiền đang chuyển', amount: 'total', source: 'rule', key: 'cash_in_transit', when: 'Cùng đơn vị hạch toán' },
        { side: 'credit', role: 'Phải trả nội bộ tiền', amount: 'total', source: 'rule', key: 'internal_payable', when: 'Khác đơn vị hạch toán' },
      ] },
    ],
  },
  {
    code: 'pos_cash_diff', name: 'Chênh lệch két máy bán', docType: 'manual_journal',
    description: 'Chốt ca máy bán đếm tiền lệch: phân hệ bán lẻ lập một phiếu kế toán theo lý do thiếu / thừa, đối tượng là chi nhánh. Tài khoản nằm trên lý do, đổi ngay ở đây trong phạm vi đầu số.',
    groups: [
      { name: 'Thiếu tiền két', lines: [
        { side: 'debit', role: 'Thiếu chờ xử lý (đối tượng chi nhánh)', amount: 'total', source: 'reason', reason: 'POS-THIEU-KET', when: 'Đếm ít hơn phải có' },
        { side: 'credit', role: 'Tiền mặt két', amount: 'total', source: 'reason', reason: 'POS-THIEU-KET', when: 'Đếm ít hơn phải có' },
      ] },
      { name: 'Thừa tiền két', lines: [
        { side: 'debit', role: 'Tiền mặt két', amount: 'total', source: 'reason', reason: 'POS-THUA-KET', when: 'Đếm nhiều hơn phải có' },
        { side: 'credit', role: 'Thừa chờ xử lý (đối tượng chi nhánh)', amount: 'total', source: 'reason', reason: 'POS-THUA-KET', when: 'Đếm nhiều hơn phải có' },
      ] },
    ],
  },
  // [2026-12-09 02:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3: khung Nợ / Có bảng lương (00-MASTER-PLAN §5); gợi ý TT99, đơn vị khai ở ACC41 (seed gói nền chờ S030-12)
  {
    code: 'payroll', name: 'Bảng lương', docType: 'payroll',
    description: 'Phân hệ nhân sự gửi bảng lương đã tính theo từng nhân viên. Chi phí theo nhóm chi phí của nhân viên; phải trả người lao động theo từng người, sau bút toán bằng thực lĩnh.',
    groups: [
      { name: 'Lương phải trả', lines: [
        { side: 'debit', role: 'Chi phí lương theo nhóm chi phí', amount: 'total', source: 'rule', key: 'payroll_expense_admin' },
        { side: 'credit', role: 'Phải trả người lao động', amount: 'total', source: 'rule', key: 'payroll_payable' },
      ] },
      { name: 'Khấu trừ người lao động', lines: [
        { side: 'debit', role: 'Phải trả người lao động', amount: 'total', source: 'rule', key: 'payroll_payable' },
        { side: 'credit', role: 'BHXH / BHYT / BHTN phải nộp', amount: 'total', source: 'rule', key: 'payroll_ins_bhxh' },
        { side: 'credit', role: 'Thuế TNCN phải nộp', amount: 'total', source: 'rule', key: 'payroll_pit' },
        { side: 'credit', role: 'Tạm ứng', amount: 'total', source: 'rule', key: 'payroll_advance', when: 'Có tạm ứng trừ lương' },
      ] },
      { name: 'Doanh nghiệp đóng', lines: [
        { side: 'debit', role: 'Chi phí theo nhóm chi phí', amount: 'total', source: 'rule', key: 'payroll_expense_admin' },
        { side: 'credit', role: 'BHXH / BHYT / BHTN phải nộp', amount: 'total', source: 'rule', key: 'payroll_ins_bhxh' },
        { side: 'credit', role: 'Kinh phí công đoàn', amount: 'total', source: 'rule', key: 'payroll_kpcd', when: 'Có KPCĐ' },
      ] },
    ],
  },
];

// [2026-12-09 02:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3: khoá payroll.* của luật bảng lương (00-MASTER-PLAN §5); gợi ý TT99, đơn vị khai ở ACC41 (seed gói nền chờ S030-12).
// Thêm vào RULE_KEYS ở đây (không chèn giữa khối) để không dời dòng các dấu cũ phía dưới — SC-SIG-2 đang lấy số dòng làm khoá nợ cũ.
Object.assign(RULE_KEYS, {
  'payroll_payable': { label: 'Phải trả người lao động', range: ['334'], suggest: '3341', help: 'Bảng lương: lương gộp ghi Có; BH người lao động, thuế TNCN, tạm ứng, khoản trừ ghi Nợ. Chiều nhân viên ở mọi dòng của tài khoản này.' },
  'payroll_expense_production': { label: 'Chi phí nhân công trực tiếp', range: ['622'], suggest: '622', help: 'Lương và BH doanh nghiệp đóng của nhân viên nhóm chi phí "production".' },
  'payroll_expense_production_overhead': { label: 'Chi phí nhân viên phân xưởng', range: ['627'], suggest: '6271', help: 'Lương và BH doanh nghiệp đóng của nhân viên nhóm chi phí "production_overhead".' },
  'payroll_expense_selling': { label: 'Chi phí nhân viên bán hàng', range: ['641'], suggest: '6411', help: 'Lương và BH doanh nghiệp đóng của nhân viên nhóm chi phí "selling".' },
  'payroll_expense_admin': { label: 'Chi phí nhân viên quản lý', range: ['642'], suggest: '6421', help: 'Lương và BH doanh nghiệp đóng của nhân viên nhóm chi phí "admin".' },
  'payroll_ins_bhxh': { label: 'Bảo hiểm xã hội phải nộp', range: ['338'], suggest: '3383', help: 'BHXH người lao động và doanh nghiệp đóng.' },
  'payroll_ins_bhyt': { label: 'Bảo hiểm y tế phải nộp', range: ['338'], suggest: '3384', help: 'BHYT người lao động và doanh nghiệp đóng.' },
  'payroll_ins_bhtn': { label: 'Bảo hiểm thất nghiệp phải nộp', range: ['338'], suggest: '3386', help: 'BHTN người lao động và doanh nghiệp đóng.' },
  'payroll_kpcd': { label: 'Kinh phí công đoàn', range: ['338'], suggest: '3382', help: 'Kinh phí công đoàn doanh nghiệp đóng (chỉ cần khi bảng lương có KPCĐ).' },
  'payroll_pit': { label: 'Thuế TNCN phải nộp', range: ['3335'], suggest: '3335', help: 'Thuế TNCN khấu trừ trên bảng lương.' },
  'payroll_advance': { label: 'Tạm ứng trừ lương', range: ['141'], suggest: '141', help: 'Tạm ứng trừ vào lương (chỉ cần khi bảng lương có tạm ứng). Chiều nhân viên ở cả hai phía.' },
} satisfies Record<string, RuleKey>);

// [2026-11-25 11:30 PM Võ Hoàng] NT-BH-042 — C3/C4: nguồn "reason" (tài khoản lấy từ lý do loại journal), nghiệp vụ Chênh lệch két máy bán, phạm vi đầu số của hai lý do (đóng góp)
// Nguồn "reason" của SchemeLine: dòng phiếu kế toán (manual_journal) mang mã lý do; tài khoản là posting_reasons.debit_account / credit_account.
/** Lý do loại journal khai được ở ACC41: tài khoản Nợ / Có nằm trên lý do (posting_reasons), đổi trong phạm vi đầu số. */
export interface ReasonKey {
  label: string;
  /** Tên khi ACC41 tạo lý do lần đầu (đơn vị chưa có mã). */
  name: string;
  /** Khoá lý do mặc định (flags.default) và phân hệ cần lý do (flags.module). */
  flags: { default: string; module: string };
  debitRange: string[];
  creditRange: string[];
  help: string;
}

/**
 * Lý do loại journal có trên màn Quy tắc hạch toán — mã mặc định của module pos (khoá bizcity.pos.cash_short_reason /
 * cash_over_reason). Tài khoản gợi ý nằm ở dữ liệu (migration 0185), không ở đây.
 */
export const REASON_KEYS: Record<string, ReasonKey> = {
  'POS-THIEU-KET': {
    label: 'Thiếu tiền két', name: 'Thiếu tiền két chờ xử lý (máy bán POS)', flags: { default: 'manual_journal:pos_cash_short', module: 'pos' },
    debitRange: ['138', '334', '632', '811'], creditRange: ['111'],
    help: 'Chốt ca đếm thiếu tiền: Nợ tài sản thiếu chờ xử lý (đối tượng chi nhánh) / Có tiền mặt. Xử lý sau (bắt bồi thường, tính chi phí) là phiếu riêng của kế toán.',
  },
  'POS-THUA-KET': {
    label: 'Thừa tiền két', name: 'Thừa tiền két chờ xử lý (máy bán POS)', flags: { default: 'manual_journal:pos_cash_over', module: 'pos' },
    debitRange: ['111'], creditRange: ['338', '711'],
    help: 'Chốt ca đếm thừa tiền: Nợ tiền mặt / Có tài sản thừa chờ xử lý (đối tượng chi nhánh) hoặc thu nhập khác.',
  },
};

/** Phạm vi tài khoản đối ứng của mục đích xuất. */
export const PURPOSE_RANGE = ['138', '15', '211', '241', '242', '334', '338', '353', '632', '641', '642', '711', '811'];

/**
 * Phạm vi tài khoản của mục đích MUA VÀO (0201, TT 99/2025/TT-BTC): hàng tồn kho 15x, TSCĐ 211 / 213, XDCB 241,
 * chi phí chờ phân bổ 242, chi phí sản xuất / giá vốn 62x / 63x, chi phí bán hàng / quản lý 641 / 642, chi phí khác 811.
 */
export const PURCHASE_RANGE = ['15', '211', '213', '241', '242', '62', '63', '641', '642', '811'];

/** Kiểm một tài khoản có nằm trong phạm vi đầu số. */
export function inRange(code: string, range: string[]): boolean {
  return range.some((p) => code.startsWith(p));
}

// [2026-12-31 06:00 PM Nguyễn Văn Thủy] HT — sổ TK tách phải trả hàng hoá (3312) / tài sản, chi phí (3311): khoá riêng cho chứng từ mua không nhập kho; khai sau bảng để không xê dịch dòng có sẵn (đóng góp)
RULE_KEYS.payable_expense = { label: 'Phải trả nhà cung cấp tài sản, chi phí', range: ['331'], suggest: '33111', help: 'Mua dịch vụ, chi phí, CCDC, TSCĐ, chi phí trả trước (mục đích mua không nhập kho). Trống = như Phải trả nhà cung cấp.' };
