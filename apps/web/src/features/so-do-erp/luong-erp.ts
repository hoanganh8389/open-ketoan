// [2026-12-23 03:30 AM Nguyễn Văn Thủy] BL-25 — Sơ đồ ERP: luồng nghiệp vụ của Open Kế toán theo làn (ai làm) × giai đoạn (làm gì trước, gì sau) (đóng góp)
/**
 * ============================================================================================================================
 * LUỒNG ERP — khai một nơi cho màn Sơ đồ ERP (/so-do-erp)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Làn (hàng ngang) = khối nghiệp vụ, mỗi làn có những người chịu trách nhiệm. Giai đoạn (cột) = vòng đời một nghiệp vụ:
 *   khai báo → lập / đặt → thực hiện → đối chiếu, chốt → thanh toán → ghi sổ → báo cáo.
 * Ô (bước) trỏ tới màn có sẵn (`path`), loại chứng từ trong sổ chứng từ chung (`types`, đếm số + nối luồng thật từ liên kết chứng từ)
 * và mã quyền của việc chính (`perm`, lấy vai trò mặc định từ sổ quyền ⇒ "ai làm").
 * Mũi tên khai ở `FLOWS` là luồng thiết kế; số trên mũi tên lấy từ liên kết chứng từ thật (GET /api/v1/documents/flow).
 * Bước chưa có màn: bỏ `path` — ô hiện mờ "đang phát triển" (từ đó thấy chỗ còn thiếu so với phần mềm cũ).
 * ============================================================================================================================
 */

export interface ErpStep {
  id: string; lane: string; stage: number; label: string; icon: string;
  path?: string; types?: string[]; perm?: string; desc: string;
  /** Báo cáo / tra cứu chính của bước (mở thẳng). */
  reports?: { label: string; path: string }[];
}
export interface ErpLane { id: string; label: string; icon: string; color: string }
export interface ErpFlow { from: string; to: string; label: string }

export const STAGES = ['erp.stage.declare', 'erp.stage.order', 'erp.stage.do', 'erp.stage.check', 'erp.stage.pay', 'erp.stage.post', 'erp.stage.report'] as const;

export const LANES: ErpLane[] = [
  { id: 'mua', label: 'Mua hàng', icon: 'Truck', color: '#2563eb' },
  { id: 'kho', label: 'Kho, hàng hoá', icon: 'Warehouse', color: '#0d9488' },
  { id: 'ban', label: 'Cửa hàng, bán hàng', icon: 'Store', color: '#ea580c' },
  { id: 'tien', label: 'Tiền mặt, ngân hàng', icon: 'Wallet', color: '#16a34a' },
  { id: 'tai-san', label: 'Tài sản, công cụ', icon: 'Building2', color: '#7c3aed' },
  { id: 'ke-toan', label: 'Kế toán, sổ sách', icon: 'BookOpen', color: '#475569' },
];

export const STEPS: ErpStep[] = [
  // Mua hàng
  { id: 'hop-dong', lane: 'mua', stage: 0, label: 'Hợp đồng, chính sách mua', icon: 'FileSignature', path: '/mua-hang/hop-dong', perm: 'mua-hang:contract-update',
    types: ['purchase.contract', 'contract.application', 'contract.appendix', 'contract.retail', 'contract.rent', 'contract.service', 'contract.partnership', 'pricing.policy', 'pricing.price_list'],
    desc: 'Giá mua, chiết khấu, hạn mức, điều khoản với nhà cung cấp; mọi đơn và phiếu nhập áp theo đây.',
    reports: [{ label: 'Tình hình thực hiện hợp đồng', path: '/mua-hang/thuc-hien-hop-dong' }, { label: 'Thực hiện chính sách', path: '/mua-hang/thuc-hien-chinh-sach' }] },
  { id: 'don-dat', lane: 'mua', stage: 1, label: 'Đơn đặt hàng', icon: 'ClipboardList', path: '/mua-hang/tong-hop?loai=order', perm: 'mua-hang:document-approve',
    types: ['purchase.order', 'purchase.prepayment'], desc: 'Kế hoạch đặt theo định mức tồn → đơn đặt → duyệt → gửi nhà cung cấp.',
    reports: [{ label: 'Phân tích đặt hàng', path: '/mua-hang/dat-hang' }] },
  { id: 'nhap-mua', lane: 'mua', stage: 2, label: 'Nhận hàng, nhập kho', icon: 'PackageCheck', path: '/mua-hang/tong-hop?loai=receipt', perm: 'mua-hang:document-create',
    types: ['inventory.receipt', 'purchase.cost'], desc: 'Nhận hàng theo đơn, lô và hạn dùng, chi phí mua; thủ kho xác nhận số thực nhận.',
    reports: [{ label: 'Lô và hạn sử dụng', path: '/mua-hang/lo-han' }] },
  { id: 'hoa-don', lane: 'mua', stage: 3, label: 'Hoá đơn đầu vào', icon: 'FileCheck2', path: '/mua-hang/hoa-don-ncc', perm: 'mua-hang:supplier-invoice-update',
    types: ['purchase.invoice', 'inventory.item_mapping'], desc: 'Hoá đơn kéo về tự động, ghép mã, khớp với phiếu nhập và đơn đặt.',
    reports: [{ label: 'Đối chiếu hoá đơn', path: '/mua-hang/doi-chieu-hoa-don' }] },
  { id: 'tra-ncc', lane: 'mua', stage: 3, label: 'Trả, đổi hàng nhà cung cấp', icon: 'RotateCcw', path: '/mua-hang/tong-hop?loai=return', perm: 'mua-hang:document-create',
    types: ['inventory.issue', 'inventory.exchange'], desc: 'Hàng lỗi, cận hạn, sai quy cách trả lại hoặc đổi theo phiếu nhập gốc.' },
  { id: 'tt-ncc', lane: 'mua', stage: 4, label: 'Công nợ, thanh toán NCC', icon: 'Banknote', path: '/mua-hang/tong-hop?loai=payment', perm: 'quy:payment-voucher-approve',
    types: ['finance.payment', 'finance.payment_request', 'purchase.rebate'], desc: 'Đề nghị thanh toán theo hạn nợ, chiết khấu / thưởng NCC trừ vào công nợ.',
    reports: [{ label: 'Công nợ phải trả', path: '/mua-hang/han-muc' }] },
  // Kho
  { id: 'chuyen-kho', lane: 'kho', stage: 2, label: 'Chuyển kho về cửa hàng', icon: 'ArrowLeftRight', path: '/kho/chuyen-kho', perm: 'kho:transfer-approve-issue',
    types: ['inventory.transfer'], desc: 'Kho tổng xuất → hàng đi đường → cửa hàng nhận; thủ kho hai đầu ký xác nhận.',
    reports: [{ label: 'Hàng chờ nhập / xuất', path: '/kho/cho-nhap-xuat' }] },
  { id: 'nhap-xuat-khac', lane: 'kho', stage: 2, label: 'Nhập, xuất kho khác', icon: 'PackageOpen', path: '/kho/phieu-xuat', perm: 'kho:adjustment-create',
    types: ['stock.receipt', 'stock.issue'], desc: 'Xuất dùng nội bộ, hàng hỏng, điều chỉnh có lý do và người duyệt.' },
  { id: 'kiem-ke', lane: 'kho', stage: 3, label: 'Kiểm kê kho', icon: 'ScanLine', path: '/kho/kiem-ke', perm: 'kho:stock-count-update',
    types: ['inventory.count', 'stock.count'], desc: 'Đếm thực tế, lệch tồn quy về chứng từ và người chịu trách nhiệm.' },
  { id: 'ton-kho', lane: 'kho', stage: 6, label: 'Tồn kho, thẻ kho', icon: 'Boxes', path: '/kho/the-kho', desc: 'Tồn theo kho, lô, hoá đơn; lần ngược từng phiếu.',
    reports: [{ label: 'Tồn theo lô', path: '/kho/ton-theo-lo' }, { label: 'Đối chiếu kho với sổ cái', path: '/kho/doi-chieu-so-cai' }] },
  // Cửa hàng
  { id: 'ban-buon', lane: 'ban', stage: 1, label: 'Đơn bán, bán buôn', icon: 'ShoppingCart', path: '/app/phieu-ban/don-dat-hang', perm: 'phieu-ban:read',
    types: ['sales.invoice'], desc: 'Đơn khách đặt, phiếu bán nhập tay, giao hàng.' },
  { id: 'pos', lane: 'ban', stage: 2, label: 'Bán lẻ tại quầy (POS)', icon: 'ScanBarcode', path: '/ban-hang/phieu-ban?nguon=pos', perm: 'pos:sell',
    desc: 'Đơn bán, trả hàng, khuyến mại tại cửa hàng; mỗi đơn có nhân viên bán và ca.',
    reports: [{ label: 'Báo cáo bán hàng', path: '/ban-hang/bao-cao' }, { label: 'Biểu đồ bán hàng', path: '/ban-hang/bieu-do' }] },
  { id: 'chot-ngay', lane: 'ban', stage: 3, label: 'Chốt ngày cửa hàng', icon: 'CalendarCheck', path: '/app/pos/chot-ngay', perm: 'pos:close-day',
    desc: 'Kiểm đơn trong ngày → cân quỹ → chốt; chứng từ đủ mới lên sổ. Quản lý vùng theo dõi cửa hàng chưa chốt.' },
  { id: 'thu-kh', lane: 'ban', stage: 4, label: 'Thu tiền khách', icon: 'HandCoins', path: '/ban-hang/thu-tien', perm: 'quy:bank-credit-approve',
    types: ['finance.customer_receipt'], desc: 'Khách chuyển khoản / trả nợ, đối soát với đơn bán.' },
  // Tiền
  { id: 'thu', lane: 'tien', stage: 4, label: 'Phiếu thu, báo có', icon: 'ArrowDownLeft', path: '/quy/thu-chi', perm: 'quy:receipt-voucher-create',
    types: ['finance.receipt', 'finance.bank_receipt'], desc: 'Tiền vào quỹ / tài khoản, gắn với chứng từ nguồn.' },
  { id: 'chi', lane: 'tien', stage: 4, label: 'Phiếu chi, uỷ nhiệm chi', icon: 'ArrowUpRight', path: '/quy/thu-chi-tien-gui', perm: 'quy:payment-voucher-approve',
    types: ['finance.cash_payment', 'finance.bank_payment'], desc: 'Chi theo đề nghị đã duyệt; người lập khác người duyệt.' },
  { id: 'chuyen-tien', lane: 'tien', stage: 4, label: 'Chuyển tiền nội bộ', icon: 'Repeat', path: '/quy/phieu-chuyen-tien', perm: 'quy:internal-transfer-read',
    types: ['finance.transfer'], desc: 'Cửa hàng nộp tiền về công ty; bên nhận xác nhận.' },
  { id: 'so-quy', lane: 'tien', stage: 6, label: 'Sổ quỹ, sổ tiền gửi', icon: 'Landmark', path: '/quy/so-quy-tien-mat', desc: 'Tồn quỹ từng ngày; lệch quỹ lần về phiếu và người lập.',
    reports: [{ label: 'Sổ tiền gửi', path: '/quy/so-tien-gui' }, { label: 'Dòng tiền', path: '/quy/dong-tien' }] },
  // Tài sản
  { id: 'ghi-tang', lane: 'tai-san', stage: 2, label: 'Ghi tăng tài sản, công cụ', icon: 'PackagePlus', path: '/tai-san/tscd', types: ['asset.increase'],
    desc: 'Từ phiếu mua mục đích tài sản / công cụ; giao người sử dụng.' },
  { id: 'dieu-chuyen-ts', lane: 'tai-san', stage: 3, label: 'Điều chuyển, kiểm kê tài sản', icon: 'MoveRight', path: '/tai-san/dieu-chuyen', types: ['asset.transfer', 'asset.count'],
    desc: 'Tài sản đổi chỗ, đổi người giữ; kiểm kê định kỳ.' },
  { id: 'khau-hao', lane: 'tai-san', stage: 5, label: 'Khấu hao, phân bổ', icon: 'TrendingDown', path: '/tai-san/khau-hao', types: ['asset.depreciation'],
    desc: 'Tính hàng tháng theo chi nhánh, tự sinh bút toán.' },
  // Kế toán
  { id: 'so-du', lane: 'ke-toan', stage: 0, label: 'Số dư đầu kỳ', icon: 'Scale', path: '/nghiep-vu/so-du-tai-khoan', types: ['accounting.opening'], desc: 'Số dư tài khoản, công nợ, tồn khi bắt đầu dùng.' },
  { id: 'gia-von', lane: 'ke-toan', stage: 3, label: 'Tính giá vốn cuối kỳ', icon: 'Calculator', path: '/nghiep-vu/tinh-gia-von', perm: 'ke-toan:cogs-calculate',
    types: [], desc: 'Cuối kỳ tính giá xuất kho từ phiếu nhập, xuất đã ghi; giá vốn lên sổ tự động, kế toán chỉ kiểm và chốt.' },
  { id: 'so-cai', lane: 'ke-toan', stage: 5, label: 'Sổ cái — bút toán tự sinh', icon: 'BookOpen', path: '/so-cai/but-toan', types: ['ledger'],
    desc: 'Chứng từ ghi sổ ⇒ bút toán tự sinh theo quy tắc hạch toán; kế toán chỉ kiểm và khoá kỳ.' },
  { id: 'bao-cao', lane: 'ke-toan', stage: 6, label: 'Báo cáo tài chính, thuế', icon: 'BarChart3', path: '/bao-cao', desc: 'Cân đối, kết quả kinh doanh, tờ khai thuế.',
    reports: [{ label: 'Lập báo cáo tài chính', path: '/tong-hop/lap-bctc' }, { label: 'Tờ khai GTGT', path: '/thue/to-khai-gtgt' }] },
];

/** Luồng thiết kế: bước trước → bước sau. */
export const FLOWS: ErpFlow[] = [
  { from: 'hop-dong', to: 'don-dat', label: 'áp giá, chính sách' },
  { from: 'don-dat', to: 'nhap-mua', label: 'nhận hàng theo đơn' },
  { from: 'nhap-mua', to: 'hoa-don', label: 'khớp hoá đơn' },
  { from: 'hoa-don', to: 'tt-ncc', label: 'ghi nợ phải trả' },
  { from: 'nhap-mua', to: 'tra-ncc', label: 'trả / đổi' },
  { from: 'nhap-mua', to: 'chuyen-kho', label: 'đưa về cửa hàng' },
  { from: 'nhap-mua', to: 'ghi-tang', label: 'mua tài sản, công cụ' },
  { from: 'chuyen-kho', to: 'pos', label: 'hàng lên kệ' },
  { from: 'pos', to: 'chot-ngay', label: 'cuối ngày' },
  { from: 'ban-buon', to: 'thu-kh', label: 'thu nợ khách' },
  { from: 'tt-ncc', to: 'chi', label: 'chi trả' },
  { from: 'thu-kh', to: 'thu', label: 'tiền về' },
  { from: 'chot-ngay', to: 'chuyen-tien', label: 'nộp tiền' },
  { from: 'chot-ngay', to: 'so-cai', label: 'lên sổ' },
  { from: 'chi', to: 'so-cai', label: 'lên sổ' },
  { from: 'thu', to: 'so-cai', label: 'lên sổ' },
  { from: 'khau-hao', to: 'so-cai', label: 'bút toán khấu hao' },
  { from: 'gia-von', to: 'so-cai', label: 'giá vốn' },
  { from: 'so-cai', to: 'bao-cao', label: 'tổng hợp' },
  { from: 'kiem-ke', to: 'ton-kho', label: 'chốt tồn' },
];

/** Hàng Con người (dưới cùng): ai làm, ở đâu, thấy việc gì, vết của ai. */
export const PEOPLE: { label: string; icon: string; path: string; desc: string }[] = [
  { label: 'Cơ cấu tổ chức', icon: 'Network', path: '/danh-muc/so-do-to-chuc', desc: 'Công ty → vùng → chi nhánh → cửa hàng, kho, bộ phận.' },
  { label: 'Phân quyền', icon: 'ShieldCheck', path: '/app/phan-quyen/vai-tro', desc: 'Vai trò × chi nhánh làm việc; tích nút cha là làm ở mọi chi nhánh con.' },
  { label: 'Bàn làm việc', icon: 'LayoutGrid', path: '/', desc: 'Mỗi người mở ra thấy việc của mình theo vai trò và chi nhánh.' },
  { label: 'Sổ chứng từ — người tham gia', icon: 'History', path: '/he-thong/so-chung-tu', desc: 'Mọi chứng từ: ai lập, ai sửa, ai duyệt, đang chờ ai, nối với chứng từ nào.' },
  { label: 'Nhân sự, chấm công, lương', icon: 'Users', path: '/app/nhan-su/bang-luong', desc: 'Hồ sơ nhân viên, ca, công, lương theo chi nhánh.' },
];
