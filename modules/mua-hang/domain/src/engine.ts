// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:17 PM Nguyễn Văn Thủy] R-REV — so giá lần nhập trước 4 chữ số lẻ và quy về ĐVT dòng; % hiển thị kiểu Việt Nam; CK theo mã quy đổi ĐVT bảng ↔ ĐVT phiếu; CK dòng không vượt tiền hàng (commit 6cd9908, f03e8e6, 3e45f20, đóng góp).
// [2026-10-31 04:53 PM Johnny Chu - Chu Hoàng Anh] R-REV — duyệt có sửa: ĐVT bảng CK chưa khai → không áp thay đổi của Nguyễn Văn Thủy (commit 6cd9908, f03e8e6, 3e45f20), biên bản docs/audits/REVIEW-2026-10-31-THUY.md §7.
/**
 * BỘ MÁY MUA HÀNG — hàm thuần (không gọi mạng, không cơ sở dữ liệu), dùng chung cho máy chủ (apps/api/src/phan-he/mua-hang)
 * và giao diện (tính tức thời khi sửa phiếu): hai phía ra đúng một con số. Thiết kế: docs/nghiep-vu/08-mua-hang.md.
 * Nhập: '@bizcity/mua-hang-domain'.
 *
 *   computeDoc      tính phiếu: CK dòng (bậc SL / %), CK đơn (% / tiền, phân bổ theo giá trị), tách thuế (giá gồm hay chưa VAT),
 *                   quà chia giá vào giá vốn, giá vốn thực tế từng mã, tổng phải trả, CKTT dự kiến, hạn thanh toán
 *   checkDoc        cảnh báo: lệch giá, vượt hạn mức, thiếu / thừa quà, trùng hoá đơn, lệch tổng hoá đơn, thiếu lô / cận date
 *   creditStatus    nợ hiện tại + đơn đang mở + phiếu này so với hạn mức NCC / nhãn / chi nhánh
 *   ckttFor         chiết khấu thanh toán khi trả: đúng hạn mới được hưởng
 *   rebateFor       thưởng cuối kỳ: theo bậc doanh số, theo chỉ tiêu (% hoàn thành), theo giai đoạn
 *   allocate        phân bổ một khoản (chi phí, thưởng) theo giá trị hoặc số lượng, tổng khớp tới đồng
 *   postingFor      bút toán xem trước (Nợ / Có) theo bảng hạch toán
 *   addDays         cộng ngày làm việc (trừ cuối tuần, ngày nghỉ / lễ) hoặc ngày lịch
 */
import { allocate as moneyAllocate, roundMoney, kiemMaZ, laMaZ } from '@ketoan/contracts';
import { donQuaChinhSach } from './thuong-mai.js';
import { priceFor, ratioOf, type ProductUnit, type SupplierProduct } from './gia-mua.js';

/* ------------------------------------------------------------------ kiểu dữ liệu */

export type LineType = 'buy' | 'gift_seller' | 'gift_consumer';
export type PurchaseKind = 'order' | 'receipt' | 'return' | 'exchange' | 'gift_in' | 'gift_out' | 'cost' | 'rebate' | 'prepayment' | 'payment';
export const PURCHASE_KINDS: PurchaseKind[] = ['order', 'receipt', 'return', 'exchange', 'gift_in', 'gift_out', 'cost', 'rebate', 'prepayment', 'payment'];
export type DocStatus = 'draft' | 'pending_approval' | 'approved' | 'cancelled';

export interface PLine {
  lineKey: string;
  sku: string;
  name: string;
  unit: string;
  qty: number;
  /** Đơn giá (gồm VAT nếu doc.priceIncludesVat). Dòng quà: 0. */
  price: number;
  discountPct?: number;
  discountAmt?: number;
  /** [2026-12-01 11:15 AM kiennt] NT-MH-037 — đơn đặt: đơn giá sửa tay (không tự đưa về giá hợp đồng / giá NCC) (đóng góp) */
  priceManual?: boolean;
  taxCode: string;
  lineType: LineType;
  lotNo?: string;
  /** [2026-12-07 Nguyễn Văn Thủy] VD — Mua dịch vụ: TK chi phí của dòng (Nợ), trống = TK chi phí mặc định (đóng góp) */
  account?: string;
  /** [2026-12-08 10:00 PM Nguyễn Văn Thủy] TS — mục đích CCDC / TSCĐ / chờ phân bổ: mã thẻ khai ngay trên dòng (mỗi thẻ một seri_item_id); đủ thẻ mới duyệt (tài liệu 48) (đóng góp) */
  assetCodes?: string[];
  /** [2026-12-07 Nguyễn Văn Thủy] Mua dịch vụ: hoá đơn của dòng (thẻ Thuế của lưới, như mẫu — một chứng từ nhiều hoá đơn: điện, internet…); trống = dòng không có hoá đơn (đóng góp) */
  invoice?: { no: string; serial?: string; date?: string };
  expDate?: string;
  mfgDate?: string;
  /** Chương trình KM của dòng quà (đối chiếu quà theo chương trình). */
  program?: string;
  /**
   * [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô "Xuất VAT" của dòng (thay cột Z cũ). Thiếu / true = có hoá đơn, kê khai GTGT;
   * false = không hoá đơn: lưu xong tách sang chứng từ số + "Z" (ô Hoá đơn = Z), chưa tách thì chặn duyệt. Mọi dòng của phiếu Z mang false (đóng góp)
   */
  xuatVat?: boolean;
  /** [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: mã chính sách mua cho Xuất VAT mặc định của dòng lúc lập (máy chủ ghi) — báo cáo hàng không xuất VAT đọc (đóng góp) */
  chinhSachXuatVat?: string;
  /** [2026-11-25 11:55 PM Nguyễn Văn Thủy] MH-KM — mã các chương trình khuyến mại / chiết khấu đang áp vào dòng, máy chủ ghi lúc lưu (ctkmCuaDong) — mở lại phiếu, báo cáo đọc lại (đóng góp) */
  ctkm?: string[];
  /** Dòng quà phần mềm tự thêm theo chương trình: SL tự chạy theo hàng mua; người dùng sửa SL thì thôi tự chạy (false). */
  autoGift?: boolean;
  /** Nhãn hàng của mặt hàng — luôn lấy từ danh mục mặt hàng (máy chủ ghi lại khi lưu), không nhập tay. */
  brandCode?: string;
  /** Phiếu đổi hàng: dòng trả đi (out) / nhận về (in). */
  dir?: 'out' | 'in';
  /** Ghi chú dòng (đơn đặt gửi NCC: tự điền từ ghi chú mặt hàng của NCC). */
  note?: string;
  /** Quy cách: số ĐVT nhỏ nhất trong một thùng (in đơn, làm tròn SL). */
  pack?: number;
  /** Mã / tên hàng bên NCC. */
  nccSku?: string;
  nccName?: string;
  /** ĐVT ghi trên hoá đơn NCC (dòng lập từ hoá đơn) — so với ĐVT bên mình, khác thì cảnh báo. */
  nccUnit?: string;
  /** Mã vạch (in đơn gửi NCC). */
  barcode?: string;
  /** [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — TK công nợ (Có) / TK thuế GTGT của dòng kế toán chọn trên lưới; trống = theo ACC41. TK Nợ (kho / chi phí) ở `account` (đóng góp) */
  accounts?: { payable?: string; tax?: string };
  /**
   * [2026-12-10 kiennt] NT-MH-055 — sửa tay Thành tiền chưa thuế / Tiền thuế của dòng mua cho khớp hoá đơn GTGT (lệch làm tròn).
   * `base` / `taxCode`: thành tiền chưa thuế phần mềm tính và thuế suất lúc sửa — số sửa tay chỉ áp khi hai giá trị này còn đúng,
   * đổi SL / giá / CK / thuế suất thì tự bỏ (đóng góp)
   */
  invoiceFix?: InvoiceFix;
  /** Dòng hàng mới chưa có mã trong danh mục (đơn đặt): có mã thì gắn sku sau. */
  newItem?: boolean;
  /** Phiếu nhập lập từ đơn: khoá dòng của đơn (gắn mã hàng mới thì ghi ngược vào đơn). */
  refLineKey?: string;
  /** Số liệu tồn lúc lập đơn đặt (phân tích đặt hàng) — để in đơn, không vào sổ. */
  /** Họ mã của dòng (lập từ phân tích đặt hàng): mã cha + mã con đuôi Z / Q / K / M / T / B… và số liệu từng mã lúc lập đơn. */
  family?: { sku: string; kind: string; tonKho: number; tonShop: number; banShop: number; dangDat: number; maxKho?: number; maxShop?: number; diDuong?: number; banThangTruoc?: number }[];
  stockInfo?: { need?: number; tonKho?: number; dangDat?: number; banThangTruoc?: number; banShop?: number; maxKho?: number; diDuong?: number; maxShop?: number; tonShop?: number };
  /** [2026-11-21 12:00 AM Nguyễn Văn Thủy] Phân kho của dòng (trống = phân kho đầu phiếu / giao tại kho của đơn); phải thuộc chi nhánh nhận hàng của dòng (đóng góp). */
  warehouseCode?: string;
  /** Đơn đặt giao nhiều nơi: chi nhánh nhận hàng của dòng (trống = chi nhánh đầu phiếu). Mỗi chi nhánh nhận lập phiếu nhập riêng của mình. */
  branchCode?: string;
  /** Khoản mục chi phí của dòng (Danh mục khoản mục) — mặc định theo khoản mục đầu phiếu; để so định mức chi phí theo khoản mục. */
  costItem?: string;
}
/**
 * Điều khoản thanh toán (theo các hợp đồng thực tế):
 *  - basis: tính từ ngày nhận đủ hàng + hồ sơ hợp lệ (receipt_date) / ngày hoá đơn / ngày đơn; fixed = công nợ cố định
 *    (không tính hạn từng phiếu); immediate = nhận hàng trả ngay; prepay = trả trước khi giao (đơn đặt phải ứng trước).
 *  - dayType: working = ngày làm việc T2–T6 trừ lễ; working6 = T2–T7 (chỉ trừ CN và lễ); calendar = ngày lịch. Hạn rơi vào
 *    ngày nghỉ / lễ thì sang ngày làm việc kế tiếp. workingDays giữ cho dữ liệu cũ (true = working).
 *  - payDays: chỉ trả vào các ngày cố định trong tháng (vd 5, 15, 25) — lấy ngày trả gần nhất không trễ hơn hạn.
 *  - monthDay: trả trước ngày N hàng tháng — nhận trước / đúng ngày N thì hạn ngày N tháng đó, sau ngày N thì ngày N tháng sau.
 */
/** [2026-12-10 kiennt] NT-MH-055 — số sửa tay của dòng theo hoá đơn GTGT (đóng góp) */
export interface InvoiceFix { beforeTax?: number; tax?: number; base: number; taxCode: string }
export type TermBasis = 'receipt_date' | 'invoice_date' | 'order_date' | 'fixed' | 'immediate' | 'prepay';
export type DayType = 'working' | 'working6' | 'calendar';
export interface PaymentTerm { basis: TermBasis; days: number; workingDays: boolean; dayType?: DayType; payDays?: number[]; monthDay?: number }
export interface PDoc {
  id: string;
  kind: PurchaseKind;
  status: DocStatus;
  docNo: string;
  docDate: string;
  branchCode: string;
  /** [2026-11-21 12:00 AM Nguyễn Văn Thủy] Chi nhánh ĐANG LÀM VIỆC của người lập (đại diện nơi lập, không cần phân kho) — có thể khác chi nhánh của chứng từ (lập hộ / mua hộ) (đóng góp). */
  workBranchCode?: string;
  /** Bộ phận của chứng từ (thuộc chi nhánh; mặc định bộ phận mặc định của chi nhánh). */
  departmentCode?: string;
  partnerCode: string;
  /** Nhãn hàng chính của phiếu — TỰ SUY từ nhãn các dòng (nhãn chiếm giá trị lớn nhất), không nhập tay. Phiếu không có dòng
   *  hàng (thưởng theo nhãn) mang nhãn của chính sách. */
  brandCode?: string;
  priceIncludesVat: boolean;
  invoice?: { no: string; serial?: string; date: string; total?: number };
  /** [2026-11-21 12:00 AM Nguyễn Văn Thủy] Phiếu nhập NHIỀU hoá đơn (NCC tách hoá đơn, hoá đơn điều chỉnh). `invoice` = hoá đơn đầu (dữ liệu cũ, báo cáo cũ) (đóng góp). */
  invoices?: DocInvoice[];
  /** Đơn đặt: các kho giao (tham chiếu, chọn nhiều) — phân kho thật lưu ở từng dòng. */
  deliveryWarehouses?: string[];
  /** [2026-11-25 12:00 AM Nguyễn Văn Thủy] Đơn đặt: các chi nhánh nhận (chi nhánh lập chứng từ hoặc chi nhánh con), chọn nhiều — chi nhánh nhận của dòng phải thuộc danh sách này; trống = suy từ dòng (đóng góp) */
  receiveBranches?: string[];
  orderDiscount?: { pct?: number; amount?: number };
  /** CK trên đơn chỉ chia vào các dòng này (lineKey) — chốt lúc duyệt khi có mã đang áp riêng chương trình khác. Trống = mọi dòng mua. */
  orderDiscountLines?: string[];
  term?: PaymentTerm;
  cktt?: { pct: number };
  lines: PLine[];
  /** Lịch trả nhiều đợt (trống = một đợt theo hạn). */
  schedule?: { seq: number; dueDate: string; amount: number }[];
  /** Phiếu chi / ứng trước: số tiền; chi phí / thưởng: số tiền trước thuế cần phân bổ. */
  amount?: number;
  /** Trả tiền / ứng trước: chuyển khoản hay tiền mặt. */
  method?: 'bank' | 'cash';
  /** [2026-12-07 Nguyễn Văn Thủy] VD bước 8 — phiếu nhập TRẢ NGAY: duyệt phiếu nhập thì tự lập + duyệt phiếu trả tiền con (Nợ 331 / Có 111·112),
   *  đối trừ đúng khoản nợ của phiếu nhập; trống = chưa thanh toán (docs/nghiep-vu/42) (đóng góp) */
  /** [2026-12-07 Nguyễn Văn Thủy] receiver = người nhận tiền, reason = lý do chi của phiếu chi / UNC con (thẻ Phiếu chi, như mẫu) (đóng góp) */
  payNow?: { method: 'bank' | 'cash'; moneyAccount?: string; receiver?: string; reason?: string };
  /** Trả tiền / ứng trước: người nhận tiền (in trên phiếu chi). */
  receiver?: string;
  /** [2026-12-07 Nguyễn Văn Thủy] VD — chiết khấu trên cả hoá đơn: theo % (mọi dòng mua cùng %) hoặc một số tiền rải theo giá trị dòng; không có = theo mặt hàng (đóng góp) */
  discountMode?: { mode: 'pct' | 'amount'; value: number; /** [2026-12-13 Nguyễn Văn Thủy] UXMH — cách chia số tiền vào dòng: giá trị (mặc định) · số lượng · tự nhập (đóng góp) */ basis?: 'gia_tri' | 'so_luong' | 'tu_nhap' };
  /** Mua dịch vụ: "Là chi phí mua hàng" — phân bổ vào giá các phiếu nhập (refIds) thay vì ghi chi phí. */
  purchaseCost?: boolean;
  /** Hình thức mua của chứng từ không qua kho (kind cost): 'goods' = mua hàng không qua kho (CCDC dùng ngay, TSCĐ…), 'service' / trống = mua dịch vụ, chi phí. */
  buyMode?: 'goods' | 'service';
  /** [2026-12-07 Nguyễn Văn Thủy] KHO — nhập trước, mua sau: phiếu nhập kho có sẵn (docKey kho:nk:<khoá>) chứng từ mua này hoàn thiện — hàng đã vào kho ở phiếu đó, chứng từ mua không ghi kho lần hai (đóng góp) */
  stockReceiptKey?: string;
  /** Trả tiền / ứng trước / chênh lệch đổi hàng: tài khoản tiền cụ thể (vd ngân hàng khác 11210002); trống = tài khoản mặc định theo cài đặt. */
  moneyAccount?: string;
  /** Trả tiền: chiết khấu thanh toán được hưởng (Nợ 3312 / Có 515), đã kiểm đúng hạn. */
  ckttAmount?: number;
  /** Chi phí / thưởng: loại thuế đầu vào của hoá đơn (dịch vụ, hoá đơn điều chỉnh giảm); trống = không thuế. */
  taxCode?: string;
  /** Chi phí mua hàng: loại chi phí. */
  costType?: 'van_chuyen' | 'boc_xep' | 'luu_kho' | 'bao_hiem' | 'kiem_dinh' | 'khac';
  // [2026-11-20 khanhtd] MUA-HANG — khoản mục chi phí của phiếu chi phí mua (đóng góp)
  /** Chi phí mua hàng: mã khoản mục ở Danh mục khoản mục (dimensions kind = cost_item) — theo dõi loại chi phí ở phân hệ; chưa vào sổ cái. */
  costItem?: string;
  /** Chi phí / thưởng: tiêu thức phân bổ vào các mã hàng. */
  basis?: 'value' | 'qty';
  /** [2026-12-07 Nguyễn Văn Thủy] VD — Thưởng / hỗ trợ NCC: 'goods' (mặc định) = giảm giá hàng mua (Có 156, giá vốn bình quân tự chia tồn / đã bán sang 632);
   *  'other_income' = hỗ trợ thuần tiền không gắn hàng (trưng bày, marketing không xuất hoá đơn) → Nợ 331 / Có 711 (tài liệu kế toán, docs/nghiep-vu/46) (đóng góp) */
  rebateAs?: RebateAs;
  /** [2026-12-07 Nguyễn Văn Thủy] VD — hiển thị cột Mã / Tên hàng trên phiếu: mã, tên bên mình (mặc định) hay của NCC; chỉ là cách xem, dòng luôn mang mã mình (đóng góp) */
  tenHienThi?: 'minh' | 'ncc';
  /** [2026-12-13 Nguyễn Văn Thủy] UXMH — ô đầu phiếu theo bố cục chuẩn: người giao hàng, nhân viên mua hàng, số chứng từ gốc kèm theo, ngày chứng từ (trống = ngày hạch toán) (đóng góp) */
  nguoiGiao?: string;
  nvMua?: string;
  kemTheo?: number;
  ngayChungTu?: string;
  /** [2026-12-13 Nguyễn Văn Thủy] UXMH — dòng ghi chú trên bảng hàng (sau dòng sau = lineKey; trống = cuối bảng), mã + đường dẫn tra cứu hoá đơn điện tử (đóng góp) */
  ghiChuDong?: { key: string; sau?: string; text: string }[];
  maTraCuu?: string;
  linkTraCuu?: string;
  /** [2026-12-13 Nguyễn Văn Thủy] UXMH — trả tiền NCC theo hoá đơn: TK chiết khấu thanh toán ghi Có (trống = TK doanh thu tài chính mặc định). TK phải trả luôn theo khoản nợ của phiếu nhập (đóng góp) */
  tkChietKhau?: string;
  /** Chứng từ mua dịch vụ, chi phí: các phiếu nhập hàng được phân bổ thành tiền (chưa thuế) vào giá nhập; trống = ghi sổ như chi phí. */
  phanBoVao?: string[];
  /** Số phân bổ (chưa thuế) kế toán nhập tay cho từng phiếu nhập (id → tiền); trống = tự chia theo giá trị / số lượng. Tổng phải bằng thành tiền chưa thuế. */
  phanBoTay?: Record<string, number>;
  /** Thưởng: chính sách + kỳ đã tính (chặn tính trùng). */
  /** [2026-12-15 Nguyễn Văn Thủy] CSTM — đối soát với NCC: expected = giá trị dự kiến (phần mềm tính), confirmed = NCC xác nhận (= số ghi sổ), diffReason = lý do chênh (đóng góp) */
  rebate?: { policyCode: string; period: string; base: number; rate: number; detail: string[]; expected?: number; confirmed?: number; diffReason?: string; thucHien?: Record<string, unknown> };
  /** [2026-11-18 12:00 AM Nguyễn Văn Thủy] Thuộc hợp đồng mua (mã trong Danh mục hợp đồng): đơn đặt chọn / tự gợi ý, phiếu lập từ đơn kế thừa; bút toán mang mã hợp đồng (đóng góp). */
  contractCode?: string;
  /** [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1: phiên bản hợp đồng đã áp dụng khi lập phiếu (đóng góp) */
  contractVersion?: number;
  /** [2026-11-20 12:00 AM Nguyễn Văn Thủy] Kế hoạch hoá đơn đầu vào, khai từ đơn đặt, phiếu nhập kế thừa: nhận cùng hàng / nhận sau N ngày (tính từ ngày nhận hàng) / không lấy hoá đơn (đóng góp). */
  invoicePlan?: InvoicePlan;
  /** Chi phí / thưởng: phần phân bổ theo mã hàng (máy chủ tính lúc lưu). */
  allocation?: { sku: string; name?: string; amount: number }[];
  refIds?: string[];
  /** Đổi hàng khác giá trị: chênh lệch xử lý bằng bù trừ công nợ / thanh toán bổ sung / hoàn tiền. */
  settle?: 'offset' | 'pay' | 'refund';
  /** Quà: nguồn (chương trình NCC / NCC tặng ngoài hợp đồng / TGS tự mua), có hoá đơn VAT hay không. */
  gift?: { source: 'ncc_program' | 'ncc_extra' | 'self_buy'; program?: string; hasVat: boolean };
  /** Lý do trả / đổi (lỗi, cận date, sai quy cách…). */
  reason?: string;
  override?: { by: string; at: string; reason: string };
  /** Phiếu nhập mua NGOÀI ĐƠN (không theo đơn đặt nào — ngoại lệ được phép): lý do bắt buộc khi duyệt; by / at = người duyệt;
   *  reviewed* = kế toán đã rà soát riêng (lọc "Nhập ngoài đơn", việc cần làm ở trang Quy trình). */
  outsideOrder?: { reason: string; by?: string; at?: string; reviewedBy?: string; reviewedAt?: string; reviewNote?: string };
  /** [2026-12-04 09:02 PM Nguyễn Văn Thủy] HD — mục đích mua của phiếu (ACC41, một phiếu một mục đích, mọi dòng theo phiếu); trống = Hàng hóa (docs/nghiep-vu/40 B1) (đóng góp) */
  purposeCode?: string;
  /** [2026-12-09 kiennt] NT-MH-053 — mục đích TSCĐ / CCDC / chờ phân bổ: 'cho' = Chờ ghi tăng (Nợ TK chờ ghi tăng 2411, khai thẻ sau ở phân hệ Tài sản); trống = Ghi tăng ngay (đóng góp) */
  cachGhiTang?: 'cho';
  /** Mã chính sách BỎ trên phiếu này (bỏ tích ở bảng khuyến mại: NCC hết quà, không cho CK lần này…) — mọi phép tính bỏ qua. */
  skipPolicies?: string[];
  /** Phiếu nhập: NGÀY NHẬN HOÁ ĐƠN (hàng nhận = ngày phiếu → có ngày này là đủ hàng + hồ sơ) — mốc tính hạn thanh toán "từ ngày nhận đủ hàng và hồ sơ" (trống = ngày phiếu). 21/11/2026 đổi tên trên giao diện. */
  receivedDate?: string;
  /** Hoá đơn sai phải điều chỉnh: hạn thanh toán lùi đúng số ngày từ lúc báo sai (from) đến lúc nhận hoá đơn đúng (to). */
  invoiceFix?: { from: string; to: string };
  note?: string;
  createdAt?: string;
  /** Đơn đặt: ngân sách mua được cấp (chỉ để ước lượng còn / vượt). */
  budget?: number;
  /** Đơn đặt: ngày giao, giao tại kho. */
  deliveryDate?: string;
  deliveryWarehouse?: string;
  /** [2026-11-21 12:00 AM Nguyễn Văn Thủy] Đơn đặt: chi nhánh sở hữu "Giao tại kho" khi kho thuộc chi nhánh con (trống = chi nhánh của đơn) — phiếu nhập lập ở chi nhánh này (đóng góp). */
  deliveryBranch?: string;
  /** Phân kho của phiếu hàng (nhập, trả, đổi, quà): mọi dòng đi theo kho này; trống → kho mặc định của chi nhánh (máy chủ điền khi lưu). */
  warehouseCode?: string;
}

export interface Product { sku: string; name: string; unit: string; brandCode: string; groupCode?: string; taxCode: string; trackLot?: boolean; isGiftItem?: boolean; giftValue?: number;
  /** Gửi lên thuế (0093): mỗi mã đi trọn một đường thuế. [2026-11-10 10:30 AM Nguyễn Văn Thủy] PHASE-026 — mua hàng đi đúng đường thuế theo mã (đóng góp) */
  sendToTax?: boolean; variantCode?: string; typeCode?: string | null; parentSku?: string | null }
export interface Partner { code: string; name: string; taxCode?: string; group?: string; address?: string; openingDebt?: number }

export type PolicyKind = 'trade_discount' | 'item_discount' | 'qty_tier' | 'payment_discount' | 'promo_gift' | 'period_rebate' | 'target_rebate' | 'stage_rebate'
  | 'credit_limit' | 'payment_term' | 'supply_target' | 'lot_tracking' | 'gift_budget'
  // [2026-12-15 Nguyễn Văn Thủy] CSTM — chính sách thương mại NCC (trưng bày, mặt kệ, tiếp thị, khai trương, vận chuyển, PG, bảo vệ giá…): bộ máy áp phiếu BỎ QUA, theo dõi ở MH41 (đóng góp)
  | 'trade_support';
// [2026-11-13 12:00 AM Nguyễn Văn Thủy] MH — withChildren: chính sách khai ở đơn vị mẹ áp cho mọi đơn vị con (cha – con 0132) (đóng góp)
// [2026-11-18 12:00 AM Nguyễn Văn Thủy] MH — contractCode: chính sách thuộc hợp đồng mua (Danh mục hợp đồng) — chỉ để gom, không đổi cách áp (đóng góp)
// [2026-11-19 12:00 AM Nguyễn Văn Thủy] MH — branchCodes: chính sách áp cho nhiều chi nhánh (chọn theo cây cơ cấu); branchCode một chi nhánh giữ cho dữ liệu cũ (đóng góp)
export interface Scope { partnerCode?: string; brandCode?: string; sku?: string; branchCode?: string; branchCodes?: string[]; withChildren?: boolean; contractCode?: string }
/** Các chi nhánh áp chính sách (trống = mọi chi nhánh): branchCodes, không có thì branchCode cũ. */
export const scopeBranches = (s: Pick<Scope, 'branchCode' | 'branchCodes'>): string[] => (s.branchCodes?.length ? s.branchCodes : s.branchCode ? [s.branchCode] : []);
export interface Policy {
  /** Người tạo / sửa và thời điểm (máy chủ điền khi đọc). */
  createdBy?: string; createdAt?: string; updatedBy?: string; updatedAt?: string;
  id: string;
  code: string;
  kind: PolicyKind;
  name: string;
  scope: Scope;
  validFrom?: string;
  validTo?: string;
  priority?: number;
  isActive: boolean;
  /** Khuôn theo kind — xem RULE_HINT. */
  rule: Record<string, unknown>;
  /** Mã các đơn vị con (mọi cấp) của scope.partnerCode — máy chủ điền khi scope.withChildren; không lưu. */
  familyCodes?: string[];
  // [2026-11-07 09:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W1 (S031-5): bản chính sách (sổ đăng ký 0079); engine chọn bản theo ngày chứng từ
  /** Bản đang mang nội dung trên (document_versions mua-hang.policy:<id> / policy_registry) và băm nội dung. */
  version?: number;
  contentHash?: string;
  /** Mọi bản, cũ trước — máy chủ điền khi đọc; engine đổi nội dung về bản của ngày chứng từ (policyAt). */
  versions?: PolicyVersion[];
  // [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — vòng đời chứng từ của chính sách (không có sự kiện kinh tế, không ghi sổ): Nháp → Đã duyệt.
  //   Nháp chưa áp vào đơn / phiếu nào (máy chủ giữ isActive = false); Đã duyệt + isActive = đang áp, Đã duyệt + !isActive = ngừng áp dụng (đóng góp)
  /** Trạng thái chứng từ: 'draft' = nháp (chưa áp), 'approved' = đã duyệt. Trống = đã duyệt (dữ liệu cũ, bộ máy ở client). */
  docStatus?: PolicyDocStatus;
  approvedBy?: string | null;
  approvedAt?: string | null;
}
// [2026-12-15 Nguyễn Văn Thủy] CSTM — thêm Chờ duyệt / Từ chối (0253): chỉ 'approved' mới áp vào đơn / phiếu (đóng góp)
export type PolicyDocStatus = 'draft' | 'pending' | 'rejected' | 'approved';
/** Chính sách chưa duyệt (nháp, chờ duyệt, từ chối): chưa áp vào đơn / phiếu nào. Trống = dữ liệu cũ, coi như đã duyệt. */
export const chuaDuyet = (p: { docStatus?: PolicyDocStatus }) => Boolean(p.docStatus) && p.docStatus !== 'approved';
/** Nội dung một bản chính sách (ảnh chụp lúc lưu). */
export type PolicySnapshot = Pick<Policy, 'code' | 'kind' | 'name' | 'scope' | 'rule' | 'isActive'> & { validFrom: string | null; validTo: string | null; priority: number };
export interface PolicyVersion { version: number; effectiveFrom: string | null; hash: string; snapshot: PolicySnapshot }

/**
 * Chính sách như ở ngày chứng từ `date`: bản mới nhất có ngày áp ≤ date (bản 1 áp từ đầu). Không có danh sách bản → giữ nguyên.
 * Nhờ đó phiếu ngày cũ tính lại vẫn ra số cũ sau khi chính sách đổi (ADR-0031 D-POL-0, xuyên suốt; T031-MH-1).
 */
export function policyAt(p: Policy, date: string | undefined): Policy {
  // Nháp: không lấy lại bản cũ đã duyệt (bản cũ có thể còn "đang áp") — nháp không áp cho ngày nào.
  if (chuaDuyet(p) || !p.versions?.length || !date) return p;
  const v = [...p.versions].reverse().find((x) => x.effectiveFrom === null || x.effectiveFrom <= date) ?? p.versions[0]!;
  if (v.version === p.version) return p;
  const s = v.snapshot;
  return { ...p, name: s.name, scope: s.scope ?? {}, rule: s.rule ?? {}, isActive: s.isActive, priority: s.priority,
    validFrom: s.validFrom ?? undefined, validTo: s.validTo ?? undefined, version: v.version, contentHash: v.hash };
}

export const POLICY_LABEL: Record<PolicyKind, string> = {
  trade_discount: 'Chiết khấu thương mại trên đơn',
  item_discount: 'Chiết khấu theo mặt hàng',
  qty_tier: 'Chiết khấu theo bậc số lượng',
  payment_discount: 'Chiết khấu thanh toán',
  promo_gift: 'Khuyến mại hàng tặng (mua X tặng Y)',
  period_rebate: 'Thưởng doanh số theo kỳ',
  target_rebate: 'Thưởng theo chỉ tiêu nhãn hàng',
  stage_rebate: 'Thưởng theo giai đoạn trong tháng',
  credit_limit: 'Hạn mức công nợ',
  payment_term: 'Điều khoản thanh toán',
  supply_target: 'Chỉ tiêu cung ứng theo chi nhánh',
  lot_tracking: 'Theo dõi lô, hạn sử dụng',
  gift_budget: 'Ngân sách hàng khuyến mại theo chương trình',
  trade_support: 'Chính sách thương mại (trưng bày, tiếp thị, vận chuyển…)',
};
/** Khuôn rule từng loại (giao diện hiện gợi ý, máy chủ kiểm bằng zod). */
export const RULE_HINT: Record<PolicyKind, string> = {
  trade_discount: '{ "pct": 7 }  hoặc  { "amount": 2000000 }',
  item_discount: '{ "items": [ { "sku": "130181002", "pct": 3 }, { "sku": "140181001", "amount": 500, "unit": "Hộp", "minQty": 48 } ] }',
  qty_tier: '{ "tiers": [ { "from": 0, "pct": 0 }, { "from": 50, "pct": 3 }, { "from": 100, "pct": 5 }, { "from": 200, "pct": 7 } ] }',
  payment_discount: '{ "pct": 2 }',
  promo_gift: '{ "splitIntoCost": true, "items": [{ "sku": "140181006", "buyQty": 1, "buyUnit": "Thùng", "giftSku": "", "getQty": 2, "getUnit": "Hộp", "repeat": true, "apply": "exclusive" }] }',
  period_rebate: '{ "period": "month", "tiers": [ { "from": 200000000, "pct": 2 }, { "from": 300000000, "pct": 3 } ] }',
  target_rebate: '{ "period": "month", "target": 500000000, "tiers": [ { "fromPct": 100, "pct": 2 }, { "fromPct": 110, "pct": 3 } ] }',
  stage_rebate: '{ "mode": "stage", "stages": [ { "from": 1, "to": 10, "min": 100000000, "pct": 1 }, … ] }',
  credit_limit: '{ "limit": 600000000, "warnPct": 90, "branches": { "CN-ND": 500000000 } }',
  payment_term: '{ "basis": "invoice_date", "days": 10, "workingDays": true }',
  supply_target: '{ "period": "2026-10", "branches": { "CN-ND": 600000000, "CN-PT": 700000000 } }',
  lot_tracking: '{ "required": true }',
  gift_budget: '{ "program": "TRI-AN-2026", "amount": 10000000 }',
  trade_support: '{ "cs": "CS09", "amount": 540000, "scoring": true, "photoDueDay": 20 }  ·  { "cs": "CS13", "threshold": 100, "unit": "Thùng", "excludePromo": true }',
};

// [2026-12-14 12:40 PM Nguyễn Văn Thủy] UXMH — NGÀY ÁP ĐIỀU KHOẢN THƯƠNG MẠI = NGÀY CHỨNG TỪ (ngày giao dịch thật: đặt, nhận hàng, hoá đơn), trống thì lấy ngày hạch toán.
//   Dùng cho: chính sách mua, khuyến mại, giá hợp đồng, hợp đồng còn hiệu lực, hạn thanh toán, lô / hạn dùng, đổi trả.
//   Ngày hạch toán chỉ quyết định kỳ kế toán, sổ cái, tồn kho, hạn mức công nợ (đóng góp)
export const ngayCT = (doc: { docDate: string; ngayChungTu?: string }): string => doc.ngayChungTu || doc.docDate;

/** Chính sách còn áp cho phiếu: bỏ các chính sách người dùng đã bỏ tích trên phiếu (doc.skipPolicies). */
export const policiesFor = (doc: Pick<PDoc, 'skipPolicies'> & Partial<Pick<PDoc, 'docDate' | 'ngayChungTu'>>, policies: Policy[]) =>
  (doc.skipPolicies?.length ? policies.filter((p) => !doc.skipPolicies!.includes(p.code)) : policies).map((p) => policyAt(p, doc.ngayChungTu || doc.docDate));

/** Mức tổng đơn tối thiểu để chính sách CK trên đơn được tự áp (CK số tiền không khai mức: phải lớn hơn số CK). */
export const tradeDiscountMin = (p: Policy) => num(p.rule.minOrder) || (num(p.rule.pct) ? 0 : num(p.rule.amount) + 1);
export const tradeDiscountReady = (p: Policy, net: number) => net >= tradeDiscountMin(p);
/**
 * CỘNG DỒN (rule.repeat) — đủ điều kiện nhiều lần thì được hưởng nhiều lần:
 *   - mua X tặng Y: mặc định CỘNG DỒN (mua 2 tặng 1 → mua 4 tặng 2); tắt = chỉ tặng một lần (mua 4 vẫn tặng 1);
 *   - CK số tiền cố định trên đơn có mức "Áp khi tổng đơn từ": mặc định MỘT LẦN; bật = mỗi đủ một mức giảm một lần
 *     (từ 50 triệu giảm 2 triệu → đơn 100 triệu giảm 4 triệu);
 *   - CK %, bậc số lượng, CK theo mã: vốn tính theo tiền / từng ĐVT nên không có lựa chọn này.
 */
export const canRepeat = (p: Pick<Policy, 'kind' | 'rule'>) => p.kind === 'promo_gift' || (p.kind === 'trade_discount' && !num(p.rule.pct) && num(p.rule.minOrder) > 0);
export const isRepeat = (p: Pick<Policy, 'kind' | 'rule'>) => (p.kind === 'promo_gift' ? p.rule.repeat !== false : canRepeat(p) && p.rule.repeat === true);
/** Số lần được hưởng CK số tiền trên đơn ở tổng đơn net (0 = chưa đủ điều kiện). */
export const tradeTimes = (p: Policy, net: number) => (!tradeDiscountReady(p, net) ? 0 : isRepeat(p) ? Math.floor(net / num(p.rule.minOrder)) : 1);
/** Số quà mua X tặng Y được với số lượng mua qty. */
export const giftQty = (p: Policy, qty: number) => { const b = num(p.rule.buy), g = num(p.rule.get); return !b || !g || qty < b ? 0 : isRepeat(p) ? Math.floor(qty / b) * g : g; };

/**
 * MUA X TẶNG Y nhiều dòng (rule.items): mỗi dòng "mua <SL> <ĐVT> mã A → tặng <SL> <ĐVT> mã B", mỗi dòng có cộng dồn / áp riêng riêng.
 * So sánh theo ĐVT NHỎ NHẤT: máy chủ ghi kèm tỉ lệ quy đổi của mã mua / mã tặng khi lưu (buyRatios / giftRatios, khoá = ĐVT viết
 * thường) — dòng phiếu ghi ĐVT nào cũng quy đổi đúng (mua 1 Thùng = 24 Lon: phiếu ghi 6 Lốc hay 24 Lon đều đủ).
 * Chính sách cũ một dòng (rule.buy / get / giftSku, mã ở phạm vi) đọc như một dòng: ĐVT trống = theo ĐVT của dòng phiếu.
 */
export interface GiftItem {
  /** Mã hàng mua ('' = mọi mã trong phạm vi chính sách — chỉ chính sách cũ). */
  sku: string;
  buyQty: number;
  /** ĐVT mua ('' = theo ĐVT của dòng phiếu). */
  buyUnit: string;
  /** Mã hàng tặng ('' = chính mã mua). */
  giftSku?: string;
  getQty: number;
  /** ĐVT tặng ('' = cùng ĐVT với dòng mua). */
  getUnit: string;
  /** Cộng dồn (mặc định có): đủ mấy lần tặng mấy lần. */
  repeat?: boolean;
  apply?: 'exclusive';
  note?: string;
  /** [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Xuất VAT của mã hàng mua dòng này — false = phiếu áp chính sách mặc định bỏ tích (đóng góp) */
  xuatVat?: boolean;
  buyRatios?: Record<string, number>;
  giftRatios?: Record<string, number>;
}
export function giftItemsOf(p: Pick<Policy, 'rule' | 'scope'>): GiftItem[] {
  if (Array.isArray(p.rule.items)) return p.rule.items as GiftItem[];
  const buy = num(p.rule.buy), get = num(p.rule.get);
  return buy && get ? [{ sku: p.scope?.sku ?? '', buyQty: buy, buyUnit: '', giftSku: String(p.rule.giftSku ?? ''), getQty: get, getUnit: '', repeat: p.rule.repeat !== false, ...(p.rule.apply === 'exclusive' ? { apply: 'exclusive' as const } : {}) }] : [];
}
/** Mua X tặng Y nhiều dòng: bao nhiêu dòng cộng dồn / áp riêng (để hiện ô tích ở danh sách: tất cả / không / theo dòng). */
export function giftFlags(p: Pick<Policy, 'rule' | 'scope'>): { rows: number; repeat: number; exclusive: number } {
  const it = giftItemsOf(p);
  return { rows: it.length, repeat: it.filter((i) => i.repeat !== false).length, exclusive: it.filter((i) => i.apply === 'exclusive' || p.rule.apply === 'exclusive').length };
}
const lc = (u?: string) => (u ?? '').trim().toLowerCase();
/** Kết quả một dòng mua X tặng Y trên các dòng mua của một mã. */
export interface GiftMatch {
  index: number; item: GiftItem; sku: string; giftSku: string;
  /** SL mua (theo ĐVT mua của dòng chính sách) và ĐVT đó. */
  buyQty: number; unit: string; buy: number;
  get: number; giftUnit: string; repeat: boolean; exclusive: boolean;
  expected: number; toNext: number;
  /** Giá trị quà ước tính (để chọn chương trình áp riêng lợi hơn). */
  value: number;
}
export function giftMatches(p: Policy, sku: string, ls: PLine[]): GiftMatch[] {
  const out: GiftMatch[] = [];
  giftItemsOf(p).forEach((item, index) => {
    if ((item.sku && item.sku !== sku) || !item.buyQty || !item.getQty || !ls.length) return;
    const first = ls[0]!;
    const unit = item.buyUnit || first.unit;
    const r = item.buyRatios ?? {};
    const ratio = (u: string) => (lc(u) === lc(unit) ? r[lc(unit)] ?? 1 : r[lc(u)]);
    const unitRatio = r[lc(unit)] ?? 1;
    // SL mua quy về ĐVT mua của chính sách: dòng ĐVT khác quy qua ĐVT nhỏ nhất; ĐVT chưa biết tỉ lệ thì không tính.
    const base = ls.reduce((t, l) => { const k = ratio(l.unit); return t + (k ? l.qty * k : 0); }, 0);
    const buyQty = Math.round((base / unitRatio) * 1000) / 1000;
    const repeat = item.repeat !== false;
    const times = buyQty < item.buyQty ? 0 : repeat ? Math.floor(buyQty / item.buyQty + 1e-9) : 1;
    const giftSku = item.giftSku || sku;
    const giftUnit = item.getUnit || (giftSku === sku ? unit : first.unit);
    const toNext = repeat ? Math.round((item.buyQty - (buyQty % item.buyQty)) * 1000) / 1000 : buyQty < item.buyQty ? Math.round((item.buyQty - buyQty) * 1000) / 1000 : 0;
    const gross = ls.reduce((t, l) => t + l.qty * l.price, 0);
    const giftBase = (item.giftRatios ?? (giftSku === sku ? r : {}))[lc(giftUnit)] ?? 1;
    const value = base ? (gross / base) * times * item.getQty * giftBase : 0;
    out.push({ index, item, sku, giftSku, buyQty, unit, buy: item.buyQty, get: item.getQty, giftUnit, repeat, exclusive: p.rule.apply === 'exclusive' || item.apply === 'exclusive', expected: times * item.getQty, toNext, value });
  });
  return out;
}

/** Thuế suất GTGT theo mã: đầu vào V… (V13K = không chịu thuế — hàng KCT mua vào; KKKN = không kê khai, quà không hoá đơn), đầu ra R… / KCT. */
// [2026-11-19 kiennt] NT-DM-012 — thêm 6 loại thuế cố định (KCT, 0, 5, 8, 10, KKKN dùng chung mua / bán); mã cũ giữ cho chứng từ cũ (đóng góp)
export const TAX_RATE: Record<string, number> = { '0': 0, '5': 5, '8': 8, '10': 10, V00: 0, V05: 5, V08: 8, V10: 10, V13K: 0, KKKN: 0, KCT: 0, R00K: 0, R00: 0, R05: 5, R08: 8, R10: 10 };
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);

/* ------------------------------------------------------------------ ngày */

/** Cộng ngày: workingDays = bỏ thứ 7, CN (workWeek mặc định T2–T6) và ngày nghỉ / lễ. */
export function addDays(date: string, n: number, opts: { workingDays?: boolean; holidays?: string[]; workWeek?: number[] } = {}): string {
  const d = new Date(`${date}T00:00:00Z`);
  if (!opts.workingDays) { d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  const week = opts.workWeek ?? [1, 2, 3, 4, 5];
  const off = new Set(opts.holidays ?? []);
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const iso = d.toISOString().slice(0, 10);
    if (week.includes(d.getUTCDay()) && !off.has(iso)) left--;
  }
  return d.toISOString().slice(0, 10);
}
const WEEK: Record<DayType, number[]> = { working: [1, 2, 3, 4, 5], working6: [1, 2, 3, 4, 5, 6], calendar: [0, 1, 2, 3, 4, 5, 6] };
const isWorkday = (iso: string, holidays: Set<string>, week = WEEK.working) => week.includes(new Date(`${iso}T00:00:00Z`).getUTCDay()) && !holidays.has(iso);
/** Rơi vào ngày nghỉ / lễ thì sang ngày làm việc kế tiếp. */
export function nextWorkday(iso: string, holidays: string[] = [], week = WEEK.working): string {
  const off = new Set(holidays);
  let d = iso;
  for (let i = 0; i < 60 && !isWorkday(d, off, week); i++) d = addDays(d, 1);
  return d;
}
export const termDayType = (t: Pick<PaymentTerm, 'dayType' | 'workingDays'>): DayType => t.dayType ?? (t.workingDays ? 'working' : 'calendar');
/** Mốc tính hạn của phiếu theo điều khoản. */
export function termBaseDate(term: PaymentTerm, doc: Pick<PDoc, 'docDate' | 'invoice' | 'receivedDate'> & Partial<Pick<PDoc, 'ngayChungTu'>>): string {
  const ct = ngayCT(doc);
  if (term.basis === 'invoice_date') return doc.invoice?.date || ct;
  if (term.basis === 'receipt_date' || term.basis === 'immediate') return doc.receivedDate || ct;
  return ct;
}
/** Hạn thanh toán của một phiếu theo điều khoản (undefined = công nợ cố định, không tính hạn từng phiếu). */
export function dueDateFor(term: PaymentTerm, doc: Pick<PDoc, 'docDate' | 'invoice' | 'receivedDate' | 'invoiceFix'> & Partial<Pick<PDoc, 'ngayChungTu'>>, holidays: string[] = []): string | undefined {
  if (term.basis === 'fixed') return undefined;
  const base = termBaseDate(term, doc);
  const type = termDayType(term);
  let due: string;
  if (term.basis === 'immediate' || term.basis === 'prepay') due = base;
  else if (term.monthDay) {
    const [y, m, d] = base.split('-').map(Number) as [number, number, number];
    const [yy, mm] = d <= term.monthDay ? [y, m] : m === 12 ? [y + 1, 1] : [y, m + 1];
    const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
    due = `${yy}-${String(mm).padStart(2, '0')}-${String(Math.min(term.monthDay, last)).padStart(2, '0')}`;
  } else due = type === 'calendar' ? addDays(base, term.days) : addDays(base, term.days, { workingDays: true, holidays, workWeek: WEEK[type] });
  if (doc.invoiceFix?.from && doc.invoiceFix.to && doc.invoiceFix.to > doc.invoiceFix.from) due = addDays(due, daysBetween(doc.invoiceFix.from, doc.invoiceFix.to));
  if (term.payDays?.length) {
    // Ngày trả cố định của tháng trước / tháng của hạn / tháng sau: lấy ngày muộn nhất không trễ hơn hạn và không sớm hơn mốc.
    const days = [...term.payDays].sort((a, b) => a - b);
    const cands: string[] = [];
    const [y, m] = due.split('-').map(Number) as [number, number];
    for (const off of [-1, 0, 1]) {
      const t = new Date(Date.UTC(y, m - 1 + off, 1));
      const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
      for (const pd of days) cands.push(`${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(pd, last)).padStart(2, '0')}`);
    }
    due = cands.filter((c) => c <= due && c >= base).pop() ?? cands.find((c) => c >= due) ?? due;
  }
  return nextWorkday(due, holidays, type === 'working6' ? WEEK.working6 : WEEK.working);
}
const TERM_BASIS_TEXT: Record<TermBasis, string> = { receipt_date: 'ngày nhận đủ hàng và hồ sơ', invoice_date: 'ngày hoá đơn', order_date: 'ngày đơn / phiếu', fixed: '', immediate: '', prepay: '' };
/** Điều khoản bằng chữ cho người đọc. */
export function termText(t: PaymentTerm): string {
  if (t.basis === 'fixed') return 'Công nợ cố định (duy trì số dư theo thoả thuận, không tính hạn từng phiếu)';
  if (t.basis === 'immediate') return 'Nhận hàng thanh toán ngay';
  if (t.basis === 'prepay') return 'Thanh toán trước khi giao hàng (đơn đặt phải ứng trước)';
  const type = termDayType(t);
  const head = t.monthDay ? `Trước ngày ${t.monthDay} hàng tháng (tính từ ${TERM_BASIS_TEXT[t.basis]})`
    : `${t.days} ngày ${type === 'calendar' ? 'lịch' : type === 'working6' ? 'làm việc (trừ CN, lễ)' : 'làm việc (trừ T7, CN, lễ)'} từ ${TERM_BASIS_TEXT[t.basis]}`;
  return head + (t.payDays?.length ? `; trả vào ngày ${t.payDays.join(', ')} hàng tháng` : '') + '; rơi vào ngày nghỉ thì sang ngày làm việc kế tiếp';
}
export const termFromRule = (r: Record<string, unknown>): PaymentTerm => ({
  basis: (r.basis as TermBasis) ?? 'invoice_date', days: num(r.days), workingDays: Boolean(r.workingDays), dayType: r.dayType as DayType | undefined,
  payDays: Array.isArray(r.payDays) && r.payDays.length ? (r.payDays as number[]).map(Number) : undefined, monthDay: r.monthDay ? num(r.monthDay) : undefined,
});
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/* ------------------------------------------------------------------ chính sách */

// [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — hạn mức công nợ + điều khoản thanh toán là ĐIỀU KHOẢN HỢP ĐỒNG: gắn hợp đồng X thì chỉ áp phiếu của X (docs/nghiep-vu/28) (đóng góp)
/** Loại "điều khoản" của hợp đồng (khai ở bước Điều khoản hợp đồng, không ở danh sách chính sách). */
export const CONTRACT_BOUND_KINDS: PolicyKind[] = ['credit_limit', 'payment_term'];
/**
 * Hợp đồng xuyên suốt (docs/nghiep-vu/28): phiếu theo hợp đồng X chỉ dùng chính sách / điều khoản của X; phiếu KHÔNG theo hợp đồng chỉ dùng
 * phần "Không theo hợp đồng" của NCC. Chính sách không gắn NCC (cấp nhãn, toàn công ty) áp cả hai.
 */
export function contractApplies(p: Pick<Policy, 'scope'>, docContract?: string | null): boolean {
  if (p.scope.contractCode) return p.scope.contractCode === (docContract || undefined);
  if (p.scope.partnerCode) return !docContract;
  return true;
}
// [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — chính sách NGOÀI hợp đồng áp cả đơn / phiếu theo hợp đồng (ưu tiên sau chính sách của hợp đồng);
//   điều khoản hợp đồng (hạn mức, hạn thanh toán) và thưởng tính theo kỳ giữ tách bạch như cũ (contractApplies) (đóng góp)
/** Loại vẫn tách bạch theo hợp đồng trên từng phiếu: điều khoản hợp đồng + thưởng / chỉ tiêu tính theo kỳ (cộng doanh số riêng từng hợp đồng). */
export const CONTRACT_STRICT_KINDS: PolicyKind[] = [...CONTRACT_BOUND_KINDS, 'period_rebate', 'target_rebate', 'stage_rebate', 'supply_target', 'gift_budget'];
/**
 * Chính sách có xét cho đơn / phiếu (theo hợp đồng `docContract` hay không) không:
 *   - chính sách của hợp đồng X: chỉ phiếu theo X;
 *   - chính sách ngoài hợp đồng (chiết khấu, khuyến mại, CKTT, lô / hạn dùng): mọi phiếu — phiếu theo hợp đồng xét sau chính sách của
 *     hợp đồng (cùng thứ tự áp thì hợp đồng thắng: `soUuTien`);
 *   - điều khoản hợp đồng, thưởng theo kỳ: như `contractApplies` (ngoài hợp đồng chỉ phiếu không theo hợp đồng).
 */
export function contractAppliesDoc(p: Pick<Policy, 'scope' | 'kind'>, docContract?: string | null): boolean {
  if (p.scope.contractCode || CONTRACT_STRICT_KINDS.includes(p.kind)) return contractApplies(p, docContract);
  return true;
}
/**
 * Thứ tự xét khi nhiều chính sách cùng khớp (đứng trước = thắng): thứ tự áp (priority, số lớn trước; không xếp = 0, sau cùng)
 * → cùng thứ tự thì chính sách thuộc hợp đồng trước chính sách ngoài hợp đồng → phạm vi hẹp hơn trước.
 * Phiếu không theo hợp đồng không gặp chính sách hợp đồng nên chỉ còn thứ tự áp + phạm vi.
 */
export function soUuTien(a: Pick<Policy, 'scope' | 'priority'>, b: Pick<Policy, 'scope' | 'priority'>, partnerCode?: string): number {
  return (b.priority ?? 0) - (a.priority ?? 0) || Number(Boolean(b.scope.contractCode)) - Number(Boolean(a.scope.contractCode)) || scopeRank(b, partnerCode) - scopeRank(a, partnerCode);
}
export function policyApplies(p: Policy, ctx: { date: string; partnerCode?: string; brandCode?: string; sku?: string; branchCode?: string; contractCode?: string }) {
  if (!p.isActive || chuaDuyet(p)) return false;
  if (!contractAppliesDoc(p, ctx.contractCode)) return false;
  if (p.validFrom && ctx.date < p.validFrom) return false;
  if (p.validTo && ctx.date > p.validTo) return false;
  const s = p.scope;
  return (!s.partnerCode || s.partnerCode === ctx.partnerCode || Boolean(s.withChildren && ctx.partnerCode && p.familyCodes?.includes(ctx.partnerCode))) && (!s.brandCode || s.brandCode === ctx.brandCode)
    && (!s.sku || s.sku === ctx.sku) && (!scopeBranches(s).length || scopeBranches(s).includes(ctx.branchCode ?? ''));
}
/**
 * Độ hẹp phạm vi để chọn chính sách: số ô phạm vi đã khai (không tính withChildren), cộng nửa điểm khi khai đúng NCC của phiếu
 * — chính sách riêng của đơn vị con thắng chính sách đơn vị mẹ áp xuống.
 */
export function scopeRank(p: Pick<Policy, 'scope'>, partnerCode?: string): number {
  const s = p.scope;
  return [s.partnerCode, s.brandCode, s.sku, scopeBranches(s).length ? 'cn' : ''].filter(Boolean).length + (s.partnerCode && s.partnerCode === partnerCode ? 0.5 : 0);
}
/** Chính sách khớp nhất (phạm vi hẹp hơn, ưu tiên cao hơn đứng trước). */
export function findPolicy(policies: Policy[], kind: PolicyKind, ctx: Parameters<typeof policyApplies>[1]): Policy | undefined {
  return policies.filter((p) => p.kind === kind && policyApplies(p, ctx)).sort((a, b) => soUuTien(a, b, ctx.partnerCode))[0];
}
/**
 * Bảng chiết khấu theo mã hàng (item_discount): một chính sách chứa nhiều mã — mỗi dòng { sku, pct | amount, unit?, minQty? }.
 * Dòng phiếu khớp mã (và ĐVT nếu dòng bảng có ghi ĐVT, SL ≥ minQty) thì lấy CK của dòng đó; nhiều chính sách cùng áp thì chính
 * sách phạm vi hẹp hơn / ưu tiên cao hơn thắng; trong một chính sách, dòng có minQty lớn nhất mà SL đạt thắng.
 */
// [2026-11-20 khanhtd] TRA-CUU — áp riêng + ưu tiên theo TỪNG DÒNG của bảng CK theo mã (như ô Áp riêng theo dòng của mua X tặng Y) (đóng góp)
export interface ItemDiscount {
  sku: string; pct?: number; amount?: number; unit?: string; minQty?: number; note?: string;
  /** Dòng áp riêng: mã nhận đúng dòng này thì không nhận chương trình nào khác. Trống = theo ô Áp riêng của chính sách. */
  apply?: 'exclusive';
  /** Ưu tiên của dòng khi tranh áp riêng ở mã này (số lớn thắng). Trống = ưu tiên của chính sách. Không đổi cách chọn giữa các bảng CK thường. */
  priority?: number;
  /** [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Xuất VAT của mã — false = phiếu áp chính sách mặc định bỏ tích (đóng góp) */
  xuatVat?: boolean;
}
/** Chính sách có áp riêng không — cả chính sách, hoặc một dòng của mua X tặng Y / bảng CK theo mã. */
export const hasExclusive = (p: Pick<Policy, 'kind' | 'rule' | 'scope'>) => isExclusive(p)
  || (p.kind === 'promo_gift' && giftItemsOf(p).some((i) => i.apply === 'exclusive'))
  || (p.kind === 'item_discount' && ((p.rule.items as ItemDiscount[] | undefined) ?? []).some((i) => i.apply === 'exclusive'));
/**
 * Dòng chiết khấu theo mã khớp dòng phiếu. Dòng bảng ghi ĐVT khác ĐVT của phiếu (vd giảm 105.000đ / Thùng, phiếu nhập theo Lon)
 * thì quy đổi theo tỉ lệ ĐVT của mặt hàng (units): factor = tỉ lệ ĐVT phiếu ÷ tỉ lệ ĐVT bảng — số tiền giảm / 1 ĐVT phiếu = amount × factor;
 * SL tối thiểu so sau khi quy về cùng ĐVT. Dòng đúng ĐVT được ưu tiên.
 */
export function itemDiscountFor(policies: Policy[], ctx: Parameters<typeof policyApplies>[1] & { sku: string; unit?: string; qty: number; units?: ProductUnit[] }): { policy: Policy; item: ItemDiscount; factor: number } | undefined {
  const cands = policies.filter((p) => p.kind === 'item_discount' && policyApplies(p, { ...ctx, sku: undefined })).sort((a, b) => soUuTien(a, b, ctx.partnerCode));
  const same = (a?: string, b?: string) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
  const us = ctx.units ?? [];
  // [2026-10-31 04:53 PM Johnny Chu - Chu Hoàng Anh] R-REV — sửa lỗi chặn (REVIEW-2026-10-31-THUY §7): ĐVT bảng CK chưa khai ở mặt hàng → 0 (không quy đổi), không lấy tỉ lệ 1 của ratioOf.
  // Tra đúng ĐVT, không dùng ratioOf (ĐVT lạ ở đó trả 1): ĐVT bảng chưa khai ở mặt hàng → 0 → dòng CK không áp, không quy đổi sai tỉ lệ.
  const r = (u?: string) => Number(us.find((x) => same(x.unit, u))?.ratio ?? 0);
  /** Tỉ lệ ĐVT phiếu ÷ ĐVT bảng; 0 = không quy đổi được (ĐVT lạ). */
  const factorOf = (i: ItemDiscount) => (!i.unit || same(i.unit, ctx.unit) ? 1 : r(ctx.unit) && r(i.unit) ? r(ctx.unit) / r(i.unit) : 0);
  for (const p of cands) {
    const items = ((p.rule.items as ItemDiscount[] | undefined) ?? []).filter((i) => i.sku === ctx.sku && factorOf(i) > 0 && ctx.qty * factorOf(i) >= (i.minQty ?? 0));
    const exact = (i: ItemDiscount) => (!i.unit || same(i.unit, ctx.unit) ? 1 : 0);
    const item = items.sort((a, b) => exact(b) - exact(a) || (b.minQty ?? 0) * factorOf(a) - (a.minQty ?? 0) * factorOf(b))[0];
    if (item && (item.pct || item.amount)) return { policy: p, item, factor: factorOf(item) };
  }
  return undefined;
}

/**
 * [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Xuất VAT dòng mới kế thừa từ chính sách mua (BR-05, US-HANG0-03 AC5): chính sách có
 * bảng mặt hàng (CK theo mã, mua X tặng Y) đang áp cho phiếu và có dòng của mã — chọn chính sách hẹp nhất / ưu tiên cao nhất như findPolicy;
 * một dòng của mã bỏ tích thì mã bỏ tích. Truyền chính sách đã đổi về bản của ngày chứng từ (policiesFor) — sửa chính sách sau không đổi
 * phiếu đã lưu (AC6). Không có chính sách nào khai mã → undefined (theo ô Khai thuế của mặt hàng, rồi có tích) (đóng góp)
 */
export function xuatVatTheoChinhSach(policies: Policy[], ctx: Parameters<typeof policyApplies>[1] & { sku: string }): { xuatVat: boolean; policy: string } | undefined {
  if (!ctx.sku) return undefined;
  const hang = (p: Policy): { sku: string; xuatVat?: boolean }[] => (p.kind === 'item_discount' ? ((p.rule.items as ItemDiscount[] | undefined) ?? []) : p.kind === 'promo_gift' ? giftItemsOf(p) : [])
    .filter((i) => i.sku === ctx.sku);
  const p = policies.filter((x) => (x.kind === 'item_discount' || x.kind === 'promo_gift') && policyApplies(x, ctx) && hang(x).length)
    .sort((a, b) => soUuTien(a, b, ctx.partnerCode))[0];
  return p ? { xuatVat: !hang(p).some((i) => i.xuatVat === false), policy: p.code } : undefined;
}

/** Bậc khớp: dòng có `from` lớn nhất ≤ giá trị (không áp nhầm bậc cao hơn). */
export function pickTier<T extends { from: number }>(tiers: T[], value: number): T | undefined {
  return [...tiers].sort((a, b) => b.from - a.from).find((t) => value >= t.from);
}

/* ------------------------------------------------------------------ áp riêng / áp đồng thời */

/**
 * Cách áp của chương trình chiết khấu / khuyến mại (rule.apply, khai ở form chính sách):
 *   - 'together' (mặc định, trống): áp ĐỒNG THỜI — cộng với các chương trình khác;
 *   - 'exclusive': ÁP RIÊNG — mã hàng đã nhận chương trình này thì không nhận chương trình chiết khấu / khuyến mại nào khác.
 * Chỉ các loại tính lúc lập phiếu (CK theo mã, bậc SL, CK trên đơn, mua X tặng Y); CKTT và thưởng cuối kỳ không xét.
 */
export type ApplyMode = 'together' | 'exclusive';
export const STACK_KINDS: PolicyKind[] = ['item_discount', 'qty_tier', 'trade_discount', 'promo_gift'];
export const isExclusive = (p: Pick<Policy, 'rule'>) => p.rule.apply === 'exclusive';
export interface ExclusiveHit { winner: Policy; blocked: Policy[]; /** Chương trình thắng là mua X tặng Y: chỉ dòng này của nó được áp cho mã. */ winnerRow?: number }

/**
 * Theo từng mã hàng mua của phiếu: các chương trình khớp mã đó; có chương trình áp riêng thì chọn MỘT (ưu tiên cao hơn,
 * bằng nhau thì lợi hơn — số tiền giảm / giá trị quà lớn hơn), mọi chương trình khác bị chặn cho mã đó (mã khác không ảnh hưởng).
 * policies đã bỏ các chương trình bỏ tích trên phiếu (bỏ tích chương trình áp riêng → các chương trình khác áp lại).
 */
export function exclusiveBySku(doc: PDoc, policies: Policy[]): Map<string, ExclusiveHit> {
  const out = new Map<string, ExclusiveHit>();
  if ((doc.kind !== 'receipt' && doc.kind !== 'order') || !policies.some((p) => STACK_KINDS.includes(p.kind) && hasExclusive(p))) return out;
  const buy = doc.lines.filter((l) => l.lineType === 'buy' && l.sku);
  const netAll = buy.reduce((t, l) => t + l.qty * l.price, 0);
  const bySku = new Map<string, PLine[]>();
  for (const l of buy) bySku.set(l.sku, [...(bySku.get(l.sku) ?? []), l]);
  for (const [sku, ls] of bySku) {
    const first = ls[0]!;
    const qty = ls.reduce((t, l) => t + l.qty, 0), gross = ls.reduce((t, l) => t + l.qty * l.price, 0), unitPrice = qty ? gross / qty : 0;
    const ctx = { date: ngayCT(doc), partnerCode: doc.partnerCode, brandCode: first.brandCode ?? doc.brandCode, branchCode: doc.branchCode, sku, contractCode: doc.contractCode || undefined };
    // priority: ưu tiên riêng của dòng (bảng CK theo mã) — trống thì dùng ưu tiên của chính sách.
    const cands: { p: Policy; value: number; row?: number; exclusive?: boolean; priority?: number }[] = [];
    for (const p of policies) {
      if (!STACK_KINDS.includes(p.kind)) continue;
      if (p.kind === 'item_discount') {
        if (!policyApplies(p, { ...ctx, sku: undefined })) continue;
        const item = ((p.rule.items as ItemDiscount[] | undefined) ?? []).filter((i) => i.sku === sku && (!i.unit || i.unit.toLowerCase() === first.unit.toLowerCase()) && qty >= (i.minQty ?? 0)).sort((a, b) => (b.minQty ?? 0) - (a.minQty ?? 0))[0];
        if (item && (item.pct || item.amount)) cands.push({ p, value: item.pct ? (gross * item.pct) / 100 : (item.amount ?? 0) * qty,
          exclusive: isExclusive(p) || item.apply === 'exclusive', ...(item.priority != null ? { priority: item.priority } : {}) });
      } else if (p.kind === 'qty_tier') {
        if (!policyApplies(p, ctx)) continue;
        const t = pickTier((p.rule.tiers as { from: number; pct: number }[]) ?? [], qty);
        if (t?.pct) cands.push({ p, value: (gross * t.pct) / 100 });
      } else if (p.kind === 'trade_discount') {
        if (p.scope.sku) { if (policyApplies(p, ctx)) cands.push({ p, value: num(p.rule.pct) ? (gross * num(p.rule.pct)) / 100 : num(p.rule.amount) }); }
        else if (doc.orderDiscount === undefined && policyApplies(p, { ...ctx, sku: undefined, brandCode: doc.brandCode }) && tradeDiscountReady(p, netAll)) {
          cands.push({ p, value: num(p.rule.pct) ? (gross * num(p.rule.pct)) / 100 : netAll ? (num(p.rule.amount) * tradeTimes(p, netAll) * gross) / netAll : 0 });
        }
      } else if (p.kind === 'promo_gift') {
        if (!policyApplies(p, { ...ctx, sku })) continue;
        for (const m of giftMatches(p, sku, ls)) if (m.expected) cands.push({ p, value: m.value, row: m.index, exclusive: m.exclusive });
      }
    }
    const pri = (c: (typeof cands)[number]) => c.priority ?? c.p.priority ?? 0;
    // Cùng thứ tự áp: chương trình của hợp đồng trước chương trình ngoài hợp đồng, rồi cái lợi hơn.
    const hd = (c: (typeof cands)[number]) => Number(Boolean(c.p.scope.contractCode));
    const ex = cands.filter((c) => c.exclusive ?? isExclusive(c.p)).sort((a, b) => pri(b) - pri(a) || hd(b) - hd(a) || b.value - a.value || a.p.code.localeCompare(b.p.code));
    if (ex.length) {
      const w = ex[0]!;
      // Dòng quà áp riêng thắng: các dòng khác của CÙNG chính sách cho mã này cũng không áp (winnerRow), chính sách khác bị chặn.
      out.set(sku, { winner: w.p, ...(w.row !== undefined ? { winnerRow: w.row } : {}), blocked: [...new Set(cands.filter((c) => c.p !== w.p).map((c) => c.p))] });
    }
  }
  return out;
}
/** Chính sách dùng được cho một mã hàng sau khi xét áp riêng. */
export const policiesForSku = (ex: Map<string, ExclusiveHit>, policies: Policy[], sku: string) => {
  const hit = ex.get(sku);
  return hit ? policies.filter((p) => !hit.blocked.includes(p)) : policies;
};

/* ------------------------------------------------------------------ tính phiếu */

export interface LineCalc extends PLine {
  gross: number;         // SL × đơn giá
  lineDiscount: number;  // CK dòng
  orderDiscount: number; // phần CK đơn phân bổ vào dòng
  after: number;         // sau CK (cùng loại giá với đơn giá)
  beforeTax: number;
  tax: number;
  /** [2026-12-10 kiennt] NT-MH-055 — thành tiền chưa thuế / thuế phần mềm tính (trước số sửa tay theo hoá đơn); `fixed` = đang áp số sửa tay (đóng góp) */
  beforeTaxAuto?: number;
  taxAuto?: number;
  fixed?: boolean;
  /** Giá vốn thực tế / ĐVT (trước thuế, sau CK, đã chia quà người bán). */
  realUnitCost: number;
}
/** `version` / `hash`: bản chính sách đã áp (PHASE-031 W1) — vết trên phiếu trỏ đúng bản, không chỉ mã. */
export interface TraceItem { policy: string; kind: PolicyKind | 'manual'; text: string; amount?: number; version?: number; hash?: string }

/** Gắn bản + băm của chính sách vào từng dòng vết (dòng 'Trên phiếu' / thủ công giữ nguyên). */
export function traceWithVersions(trace: TraceItem[], policies: Policy[]): TraceItem[] {
  const by = new Map(policies.map((p) => [p.code, p]));
  return trace.map((t) => { const p = by.get(t.policy); return p?.version ? { ...t, version: p.version, ...(p.contentHash ? { hash: p.contentHash } : {}) } : t; });
}
export interface DocCalc {
  lines: LineCalc[];
  gross: number; lineDiscount: number; orderDiscount: number; beforeTax: number; tax: number; payable: number;
  buyQty: number; giftSellerQty: number; giftConsumerQty: number;
  dueDate?: string; ckttExpected?: number;
  /** [2026-12-07 Nguyễn Văn Thủy] Điều khoản thanh toán đang áp (trên phiếu, không thì theo hợp đồng / NCC) — dòng Điều khoản TT · Số ngày được nợ · Hạn thanh toán (đóng góp) */
  term?: PaymentTerm;
  /** Phiếu đổi hàng: giá trị trả đi / nhận về (gồm thuế), chênh lệch = nhận − trả (dương: TGS trả thêm NCC). */
  exchange?: { outBeforeTax: number; outTax: number; inBeforeTax: number; inTax: number; diff: number };
  trace: TraceItem[];
}

// [2026-11-06 07:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-19: allocate là bọc mỏng quanh bản chung của @ketoan/contracts (R-MONEY-3, PHASE-030 · 18 §5); giữ tên và chữ ký để posting.ts, reports.ts, kich-ban.ts không đổi
/**
 * Phân bổ `total` theo trọng số, làm tròn đồng, phần dư theo dư lớn nhất → tổng khớp tuyệt đối. Lõi là `allocate` chung của
 * `@ketoan/contracts`; lớp bọc này chỉ giữ hai quy ước nghiệp vụ của phân hệ:
 *   - không có cơ sở phân bổ (mọi trọng số ≤ 0) hoặc tổng = 0 → không phân bổ phần nào (thưởng giai đoạn không đạt không chia cho mã
 *     không mua), khác bản chung vốn chia đều khi trọng số toàn 0;
 *   - trọng số âm (dòng giá trị âm) tính là 0; `total` không nguyên được làm tròn nửa xa số 0 trước khi chia.
 */
export function allocate(total: number, weights: number[]): number[] {
  const w = weights.map((x) => (x > 0 ? x : 0));
  const t = roundMoney(total);
  if (!t || !w.some((x) => x > 0)) return w.map(() => 0);
  return moneyAllocate(t, w);
}

/**
 * opts.units: ĐVT của các mã (tỉ lệ quy đổi) — giá vốn thực tế / ĐVT tính trên ĐVT NHỎ NHẤT rồi đổi lại theo ĐVT của dòng, nên
 * dòng mua theo Thùng + quà theo Lon cùng mã vẫn đúng. Không truyền thì coi mọi ĐVT tỉ lệ 1 (đúng khi các dòng cùng ĐVT).
 */
export function computeDoc(doc: PDoc, policies: Policy[], opts: { holidays?: string[]; units?: Record<string, ProductUnit[]> } = {}): DocCalc {
  // Dòng dịch vụ / chi phí / CCDC / TSCĐ có thể không có ĐVT (dữ liệu cũ lưu null) — chuẩn hoá về chuỗi rỗng để mọi phép so ĐVT không vỡ.
  doc = { ...doc, lines: (doc.lines ?? []).map((l) => (typeof l.unit === 'string' ? l : { ...l, unit: '' })) };
  policies = policiesFor(doc, policies);
  const trace: TraceItem[] = [];
  const ctxBase = { date: ngayCT(doc), partnerCode: doc.partnerCode, brandCode: doc.brandCode, branchCode: doc.branchCode, contractCode: doc.contractCode || undefined };
  // Chương trình áp riêng: mã hàng nhận nó thì các chương trình khác bị chặn cho mã đó.
  const ex = exclusiveBySku(doc, policies);
  const all = policies;
  // 1. CK dòng: % nhập tay → bảng chiết khấu theo mã hàng (item_discount) → bậc số lượng theo mã.
  // [2026-11-26 12:05 AM Nguyễn Văn Thủy] MH-KM — ngưỡng SL (bậc số lượng, CK theo mã "mua từ N") xét TỔNG SL các dòng mua cùng mã + cùng ĐVT của phiếu:
  // đơn giao nhiều chi nhánh (HDG 60 + AGG 40) vẫn là một đơn → được trọn bậc; tiền CK vẫn tính trên từng dòng theo đơn giá trước CK (đóng góp)
  const slCaPhieu = (l: PLine) => doc.lines.filter((x) => x.lineType === 'buy' && x.sku === l.sku && x.unit.toLowerCase() === l.unit.toLowerCase()).reduce((t, x) => t + x.qty, 0);
  const lines = doc.lines.map((l): LineCalc => {
    const policies = policiesForSku(ex, all, l.sku);
    const gross = l.lineType === 'buy' ? Math.round(l.qty * l.price) : 0;
    let pct = l.discountPct;
    let amt = l.discountAmt;
    if (pct === undefined && amt === undefined && l.lineType === 'buy') {
      const hit = itemDiscountFor(policies, { ...ctxBase, brandCode: l.brandCode ?? doc.brandCode, sku: l.sku, unit: l.unit, qty: slCaPhieu(l), units: opts.units?.[l.sku] });
      if (hit) {
        if (hit.item.pct) pct = hit.item.pct; else amt = Math.round((hit.item.amount ?? 0) * hit.factor * l.qty);
        trace.push({ policy: hit.policy.code, kind: 'item_discount', text: `${l.sku}: ${hit.item.pct ? `CK ${Number(hit.item.pct).toLocaleString('vi-VN')}%` : `giảm ${(hit.item.amount ?? 0).toLocaleString('vi-VN')}đ / ${hit.item.unit || l.unit}`}${hit.item.minQty ? ` (mua từ ${hit.item.minQty})` : ''} — ${hit.policy.name}` });
      }
    }
    if (pct === undefined && amt === undefined && l.lineType === 'buy') {
      const tier = findPolicy(policies, 'qty_tier', { ...ctxBase, brandCode: l.brandCode ?? doc.brandCode, sku: l.sku });
      const tong = slCaPhieu(l);
      const t = tier ? pickTier((tier.rule.tiers as { from: number; pct: number }[]) ?? [], tong) : undefined;
      if (tier && t && t.pct) { pct = t.pct; trace.push({ policy: tier.code, kind: 'qty_tier', text: `${l.sku}: SL ${tong !== l.qty ? `${l.qty} (cả phiếu ${tong})` : l.qty} → bậc từ ${t.from}, CK ${Number(t.pct).toLocaleString('vi-VN')}%` }); }
    }
    // CK trên đơn khai cho RIÊNG một mã (phạm vi có mã hàng): áp vào dòng mã đó như CK dòng (sau CK tay, bảng CK theo mã, bậc SL
    // — không cộng trùng). CK trên đơn không ghi mã vẫn áp cả đơn ở bước 2. Ghi vết là item_discount để không lẫn với CK đơn.
    if (pct === undefined && amt === undefined && l.lineType === 'buy' && (doc.kind === 'receipt' || doc.kind === 'order')) {
      const own = policies.filter((p) => p.kind === 'trade_discount' && p.scope.sku === l.sku && policyApplies(p, { ...ctxBase, brandCode: l.brandCode ?? doc.brandCode, sku: l.sku }))
        .sort((a, b) => soUuTien(a, b, doc.partnerCode))[0];
      if (own) {
        if (num(own.rule.pct)) pct = num(own.rule.pct); else if (num(own.rule.amount)) amt = num(own.rule.amount);
        if (pct !== undefined || amt !== undefined) trace.push({ policy: own.code, kind: 'item_discount', text: `${l.sku}: ${pct ? `CK ${Number(pct).toLocaleString('vi-VN')}%` : `giảm ${num(own.rule.amount).toLocaleString('vi-VN')}đ`} trên đơn (riêng mã) — ${own.name}` });
      }
    }
    // CK dòng không vượt tiền hàng của dòng (CK % tối đa 100%, CK tiền tối đa bằng tiền hàng).
    const lineDiscount = Math.min(gross, Math.round((gross * Math.min(100, pct ?? 0)) / 100) + Math.round(amt ?? 0));
    return { ...l, discountPct: pct, gross, lineDiscount, orderDiscount: 0, after: gross - lineDiscount, beforeTax: 0, tax: 0, realUnitCost: 0 };
  });
  // 2. CK đơn: % hoặc tiền, phân bổ vào các dòng mua theo giá trị sau CK dòng.
  let buyIdx = lines.map((l, i) => (l.lineType === 'buy' ? i : -1)).filter((i) => i >= 0);
  let net = buyIdx.reduce((s, i) => s + lines[i]!.after, 0);
  // Phiếu không ghi CK đơn (undefined) → lấy chính sách CKTM của NCC; ghi {} = thoả thuận không chiết khấu.
  let od = doc.orderDiscount;
  // Chính sách CKTM, hạn thanh toán, CKTT chỉ áp cho chứng từ phát sinh công nợ mua (đơn đặt, nhập mua).
  const commercial = doc.kind === 'receipt' || doc.kind === 'order';
  let fromPolicy: Policy | undefined;
  if (od === undefined && commercial) {
    // Chính sách CK trên đơn chỉ tự áp khi đơn đủ điều kiện: tổng đơn ≥ "Áp khi tổng đơn từ" (rule.minOrder); CK số tiền cố định
    // không khai mức tối thiểu thì tiền hàng phải lớn hơn số CK (không bao giờ tự áp làm số phải trả âm). Chưa đủ → gợi ý ở bảng KM.
    const p = findPolicy(policies, 'trade_discount', ctxBase);
    if (p && tradeDiscountReady(p, net)) {
      // Mã hàng đang nhận chương trình áp riêng khác: CK trên đơn không chia vào dòng mã đó (tính trên phần còn lại của đơn).
      const ok = buyIdx.filter((i) => !ex.get(lines[i]!.sku)?.blocked.includes(p));
      if (ok.length) {
        buyIdx = ok; net = ok.reduce((s, i) => s + lines[i]!.after, 0);
        // CK số tiền cộng dồn: mỗi đủ một mức "Áp khi tổng đơn từ" giảm một lần.
        const times = num(p.rule.pct) ? 1 : tradeTimes(p, net);
        if (times) { od = { pct: num(p.rule.pct) || undefined, amount: num(p.rule.amount) ? num(p.rule.amount) * times : undefined }; fromPolicy = p; }
      }
    }
  }
  if (!fromPolicy && od && doc.orderDiscountLines) { buyIdx = buyIdx.filter((i) => doc.orderDiscountLines!.includes(lines[i]!.lineKey)); net = buyIdx.reduce((s, i) => s + lines[i]!.after, 0); }
  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — CK % trên đơn tính và làm tròn TỪNG DÒNG (như hoá đơn: dòng giống nhau → số giống nhau), tổng CK = cộng
  // các dòng; trước đây tính trên tổng rồi chia → hai dòng y hệt lệch nhau 1 đồng. CK bằng số tiền cố định vẫn phân bổ theo giá trị (đóng góp)
  const pctParts = od?.pct ? buyIdx.map((i) => Math.round((lines[i]!.after * od!.pct!) / 100)) : null;
  const orderDisc = pctParts ? pctParts.reduce((t, x) => t + x, 0) : Math.round(od?.amount ?? 0);
  if (orderDisc) {
    const parts = pctParts ?? allocate(orderDisc, buyIdx.map((i) => lines[i]!.after));
    buyIdx.forEach((i, k) => { lines[i]!.orderDiscount = parts[k]!; lines[i]!.after -= parts[k]!; });
    // Một vết cho một khoản CK: theo chính sách (mã + tên) hoặc ghi trên phiếu.
    const times = fromPolicy && !od?.pct ? tradeTimes(fromPolicy, net) : 1;
    const what = od?.pct ? `CK ${Number(od.pct).toLocaleString('vi-VN')}% trên đơn × ${net.toLocaleString('vi-VN')}` : times > 1 ? `CK bằng tiền trên tổng đơn × ${times} lần (cộng dồn: mỗi đủ ${num(fromPolicy!.rule.minOrder).toLocaleString('vi-VN')}đ)` : 'CK bằng tiền trên tổng đơn';
    trace.push(fromPolicy ? { policy: fromPolicy.code, kind: 'trade_discount', text: `${fromPolicy.name}: ${what}`, amount: orderDisc } : { policy: 'Trên phiếu', kind: 'trade_discount', text: `${what} (ghi trên phiếu)`, amount: orderDisc });
  }
  // 3. Thuế: giá gồm VAT → tách ngược; giá chưa VAT → tính thuế trên tiền sau CK.
  for (const l of lines) {
    const rate = TAX_RATE[l.taxCode] ?? 0;
    if (doc.priceIncludesVat) { l.beforeTax = Math.round(l.after / (1 + rate / 100)); l.tax = l.after - l.beforeTax; }
    else { l.beforeTax = l.after; l.tax = Math.round((l.after * rate) / 100); }
    // [2026-12-10 kiennt] NT-MH-055 — số sửa tay theo hoá đơn GTGT: chỉ áp khi thành tiền tính ra và thuế suất còn như lúc sửa (đóng góp)
    const fix = l.lineType === 'buy' ? l.invoiceFix : undefined;
    if (fix && invoiceFixLive(fix, l.beforeTax, l.taxCode)) {
      l.beforeTaxAuto = l.beforeTax; l.taxAuto = l.tax;
      const bt = fix.beforeTax ?? l.beforeTax;
      l.beforeTax = bt;
      l.tax = fix.tax ?? (fix.beforeTax === undefined ? l.tax : doc.priceIncludesVat ? l.after - bt : roundMoney((bt * rate) / 100));
      l.fixed = true;
    }
  }
  // 4. Giá vốn thực tế: quà người bán chia vào giá (SL tăng, giá trị không đổi); quà người tiêu dùng không chia.
  const rt = (sku: string, unit: string) => (opts.units?.[sku]?.length ? ratioOf(opts.units[sku]!, unit) || 1 : 1);
  const bySku = new Map<string, { value: number; qty: number }>();
  for (const l of lines) {
    if (l.lineType === 'gift_consumer') continue;
    const cur = bySku.get(l.sku) ?? { value: 0, qty: 0 };
    cur.value += l.beforeTax; cur.qty += l.qty * rt(l.sku, l.unit);
    bySku.set(l.sku, cur);
  }
  for (const l of lines) {
    const s = bySku.get(l.sku);
    l.realUnitCost = l.lineType === 'gift_consumer' || !s?.qty ? 0 : Math.round((s.value / s.qty) * rt(l.sku, l.unit) * 100) / 100;
  }
  const sum = (f: (l: LineCalc) => number) => lines.reduce((s, l) => s + f(l), 0);
  const sideSum = (d: 'out' | 'in', f: (l: LineCalc) => number) => lines.reduce((s, l) => s + ((l.dir ?? 'in') === d ? f(l) : 0), 0);
  const exchange = doc.kind === 'exchange'
    ? { outBeforeTax: sideSum('out', (l) => l.beforeTax), outTax: sideSum('out', (l) => l.tax), inBeforeTax: sideSum('in', (l) => l.beforeTax), inTax: sideSum('in', (l) => l.tax), diff: 0 }
    : undefined;
  if (exchange) exchange.diff = exchange.inBeforeTax + exchange.inTax - exchange.outBeforeTax - exchange.outTax;
  const payable = exchange ? exchange.diff : sum((l) => l.beforeTax + l.tax);
  // 5. Hạn thanh toán: điều khoản trên phiếu, không có thì chính sách NCC.
  let term = doc.term;
  // Mua dịch vụ cũng ghi nợ NCC → hạn theo điều khoản của NCC như phiếu nhập (mẫu: dòng Điều khoản TT có trên mọi chứng từ mua chưa thanh toán).
  if (!term && (commercial || doc.kind === 'cost')) {
    const p = findPolicy(policies, 'payment_term', ctxBase);
    if (p) { term = termFromRule(p.rule); trace.push({ policy: p.code, kind: 'payment_term', text: termText(term) }); }
  }
  const dueDate = term ? dueDateFor(term, doc, opts.holidays) : undefined;
  // 6. CKTT dự kiến (chỉ hưởng nếu trả đúng hạn).
  const ckttPct = doc.cktt?.pct ?? (commercial ? num(findPolicy(policies, 'payment_discount', ctxBase)?.rule.pct) : 0);
  const ckttExpected = ckttPct ? Math.round((payable * ckttPct) / 100) : undefined;
  if (ckttPct) trace.push({ policy: doc.cktt ? 'Trên phiếu' : findPolicy(policies, 'payment_discount', ctxBase)?.code ?? '', kind: 'payment_discount', text: `CKTT ${Number(ckttPct).toLocaleString('vi-VN')}% nếu trả đúng hạn${dueDate ? ` (đến ${dueDate.split('-').reverse().join('/')})` : ''}`, amount: ckttExpected });
  return {
    lines, gross: sum((l) => l.gross), lineDiscount: sum((l) => l.lineDiscount), orderDiscount: orderDisc, beforeTax: sum((l) => l.beforeTax), tax: sum((l) => l.tax), payable,
    buyQty: sum((l) => (l.lineType === 'buy' ? l.qty : 0)), giftSellerQty: sum((l) => (l.lineType === 'gift_seller' ? l.qty : 0)), giftConsumerQty: sum((l) => (l.lineType === 'gift_consumer' ? l.qty : 0)),
    dueDate, ckttExpected, exchange, term, trace: traceWithVersions(trace, policies),
  };
}

/** [2026-12-10 kiennt] NT-MH-055 — số sửa tay còn hiệu lực: có số sửa, thành tiền tính ra và thuế suất còn như lúc sửa (đóng góp) */
export const invoiceFixLive = (fix: InvoiceFix, beforeTaxAuto: number, taxCode: string) =>
  (fix.beforeTax !== undefined || fix.tax !== undefined) && fix.base === beforeTaxAuto && fix.taxCode === taxCode;

/** [2026-12-10 kiennt] NT-MH-055 — mức lệch số sửa tay được coi là làm tròn: tối đa bằng SL của dòng (ít nhất 1 đồng); quá thì cảnh báo, không chặn (đóng góp) */
export const invoiceFixTolerance = (qty: number) => Math.max(1, Math.abs(qty));

/** CKTT khi trả tiền: trả đủ & không quá hạn mới được hưởng. */
export function ckttFor(payable: number, pct: number, dueDate: string | undefined, payDate: string, paid: number) {
  if (!pct || !dueDate) return { eligible: false, amount: 0, reason: 'Không có CKTT' };
  if (payDate > dueDate) return { eligible: false, amount: 0, reason: `Trả ngày ${payDate} quá hạn ${dueDate}: không được hưởng CKTT` };
  const amount = Math.round((payable * pct) / 100);
  if (paid + amount < payable) return { eligible: false, amount: 0, reason: 'Chưa trả đủ số phải trả sau CKTT' };
  return { eligible: true, amount, reason: `Trả đúng hạn (≤ ${dueDate}): được CKTT ${Number(pct).toLocaleString('vi-VN')}%` };
}

/* ------------------------------------------------------------------ hạn mức công nợ */

export interface CreditStatus { scope: string; limit: number; current: number; openOrders: number; thisDoc: number; after: number; remaining: number; exceeded: number; warn: boolean; policy?: string }
/** current = nợ đang có; openOrders = đơn đặt / phiếu chưa duyệt khác; thisDoc = phiếu đang lập. */
export function creditStatus(limitPolicy: Policy | undefined, current: number, openOrders: number, thisDoc: number, branchCode?: string): CreditStatus | undefined {
  if (!limitPolicy) return undefined;
  const branches = (limitPolicy.rule.branches as Record<string, number> | undefined) ?? {};
  const limit = branchCode && branches[branchCode] !== undefined ? branches[branchCode]! : num(limitPolicy.rule.limit);
  const after = current + openOrders + thisDoc;
  const warnPct = num(limitPolicy.rule.warnPct) || 90;
  return {
    scope: branchCode && branches[branchCode] !== undefined ? `Chi nhánh ${branchCode}` : limitPolicy.scope.brandCode ? `Nhãn ${limitPolicy.scope.brandCode}` : limitPolicy.scope.contractCode ? `Hợp đồng ${limitPolicy.scope.contractCode}` : `NCC ${limitPolicy.scope.partnerCode ?? ''}`,
    limit, current, openOrders, thisDoc, after, remaining: limit - after, exceeded: Math.max(0, after - limit), warn: after >= (limit * warnPct) / 100, policy: limitPolicy.code,
  };
}

/* ------------------------------------------------------------------ cảnh báo */

export type Level = 'info' | 'warn' | 'error';
/** Kế hoạch hoá đơn đầu vào của đơn / phiếu nhập. */
// [2026-12-11 Nguyễn Văn Thủy] HOADONZ — thêm 'list' = Kèm bảng kê (tương đương có hoá đơn, bắt đính kèm tệp, không theo dõi hoá đơn); 'none' = Z (không hoá đơn) (đóng góp)
export interface InvoicePlan { mode: 'with_goods' | 'later' | 'list' | 'none'; days?: number; /** Gửi sau N ngày tính từ: ngày đặt đơn / ngày nhận hàng (mặc định). */ from?: 'order' | 'receipt' }
/** Một hoá đơn của phiếu nhập. adjusts = số hoá đơn (ký hiệu-số) mà hoá đơn này điều chỉnh. */
export interface DocInvoice { no: string; serial?: string; date: string; total?: number; supplierInvoiceId?: string; adjusts?: string; note?: string; by?: string; at?: string }
/** Các hoá đơn của phiếu (dữ liệu cũ chỉ có `invoice`). */
export const invoicesOf = (d: Pick<PDoc, 'invoice' | 'invoices'>): DocInvoice[] => (d.invoices?.length ? d.invoices : d.invoice?.no ? [d.invoice] : []);
/** "ký hiệu-số" của hoá đơn. */
export const invoiceKey = (i: { no: string; serial?: string }) => (i.serial ? `${i.serial}-${i.no}` : i.no);
/** Hạn nhận hoá đơn của phiếu nhập theo kế hoạch: '' = không có hạn (giao kèm hàng thì hạn = ngày nhận, hàng không có hoá đơn thì không theo dõi).
 *  Gửi sau N ngày: tính từ ngày nhận hàng, hoặc từ ngày đặt đơn khi kế hoạch chọn `from = 'order'` (truyền orderDate). */
// receivedDate ở đây = ngày NHẬN HÀNG (ngày phiếu nhập), không phải PDoc.receivedDate (ngày nhận hoá đơn).
export function invoiceDueDate(plan: InvoicePlan | undefined, receivedDate: string, orderDate?: string): string {
  if (plan?.mode === 'none' || plan?.mode === 'list') return '';
  if (plan?.mode !== 'later') return receivedDate;
  const goc = plan.from === 'order' && orderDate ? orderDate : receivedDate;
  const d = new Date(`${goc}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + (plan.days ?? 0));
  return d.toISOString().slice(0, 10);
}
/** Chữ ngắn của kế hoạch hoá đơn. */
export const invoicePlanText = (plan?: InvoicePlan) => (plan?.mode === 'none' ? 'Z — không hoá đơn' : plan?.mode === 'list' ? 'Kèm bảng kê' : plan?.mode === 'later' ? `HĐ gửi sau ${plan.days ?? 0} ngày (từ ngày ${plan.from === 'order' ? 'đặt đơn' : 'nhận hàng'})` : 'HĐ giao kèm hàng');

/**
 * [2026-12-11 Nguyễn Văn Thủy] HOADONZ — phiếu nhập mang số dải Z (đuôi "Z", dải riêng — đồng bộ thuế loại ra): ô Hoá đơn = Z (không hoá đơn),
 * hoặc Nhận hoá đơn sau mà chưa có hoá đơn. Có hoá đơn / kèm bảng kê → dải chính. Đánh dấu đã nhận hoá đơn / bảng kê → cấp lại số dải chính (đóng góp)
 */
export const phieuNhapZ = (d: Pick<PDoc, 'kind' | 'invoicePlan' | 'invoice' | 'invoices'>): boolean =>
  d.kind === 'receipt' && (d.invoicePlan?.mode === 'none' || (d.invoicePlan?.mode === 'later' && !invoicesOf(d).length));
/** Cờ hoá đơn của dòng hàng (sổ kho inventory_movements.hoa_don) theo ô Hoá đơn của phiếu nhập. */
export type CoHoaDon = 'co_hoa_don' | 'bang_ke' | 'cho_hoa_don' | 'khong_hoa_don';
export const coHoaDonPhieu = (d: Pick<PDoc, 'kind' | 'invoicePlan' | 'invoice' | 'invoices'>): CoHoaDon =>
  d.invoicePlan?.mode === 'list' ? 'bang_ke' : d.invoicePlan?.mode === 'none' ? 'khong_hoa_don' : phieuNhapZ(d) ? 'cho_hoa_don' : 'co_hoa_don';
export const CO_HOA_DON_TEXT: Record<CoHoaDon, string> = { co_hoa_don: 'Có hoá đơn', bang_ke: 'Bảng kê', cho_hoa_don: 'Chờ hoá đơn (Z)', khong_hoa_don: 'Không hoá đơn (Z)' };

export interface Check { level: Level; code: string; text: string; lineKey?: string; blocking?: boolean }
export interface PriceRow { date: string; partnerCode: string; docNo: string; unitPrice: number; includesVat: boolean; unit?: string; qty?: number }

export interface CheckCtx {
  policies: Policy[];
  products: Product[];
  /** Lịch sử giá mua theo mã (mới nhất trước). */
  priceHistory: (sku: string) => PriceRow[];
  credit?: CreditStatus[];
  otherDocs: PDoc[];
  partnerTaxCode?: string;
  prepaymentAvailable?: number;
  /** Mã không gửi thuế cùng họ với một mã (gợi ý khi chọn sai đường thuế). */
  noTaxFor?: (sku: string) => string[];
  /** Đơn đặt hàng mà phiếu nhập này giao theo (đối chiếu 3 bên). */
  refOrder?: PDoc;
  /** Mặt hàng & giá mua của NCC (supplier_products) + ĐVT của các mã — so giá cố định. */
  prices?: SupplierProduct[];
  /** Đơn vị lập phiếu + các cấp trên (gần → xa) — chọn giá theo đơn vị. */
  branchCodes?: string[];
  units?: Record<string, ProductUnit[]>;
  /** Mức lệch giá cảnh báo (%) — cài đặt chung của đơn vị (mặc định 2). */
  priceWarnPct?: number;
}
/**
 * QUÀ THEO CHƯƠNG TRÌNH (mua X tặng Y) — một phép tính dùng chung cho kiểm tra, bảng khuyến mại và tự thêm dòng quà:
 * gộp hàng mua cùng mã (cùng ĐVT với dòng đầu), mỗi chính sách promo_gift khớp (NCC, nhãn của mặt hàng, mã, chi nhánh, ngày)
 * cho số quà được tặng = ⌊SL mua / X⌋ × Y; "got" = tổng SL các dòng quà đúng loại, đúng mã quà trên phiếu.
 */
export interface GiftPlanRow {
  key: string; policy: Policy; sku: string; buyLineKey: string;
  /** SL đang mua theo ĐVT mua của dòng chính sách (đã quy đổi). */
  buyQty: number; unit: string;
  buy: number; get: number; giftSku: string; giftUnit: string; lineType: LineType; expected: number; got: number;
  /** Cộng dồn: đủ nhiều mốc thì tặng nhiều lần. */
  repeat: boolean;
  /** Mua thêm bao nhiêu (ĐVT mua) để được tặng thêm (0 = không còn mốc). */
  toNext: number;
  /** Dòng thứ mấy của chính sách. */
  row: number;
}
export function giftPlan(doc: PDoc, policies: Policy[]): GiftPlanRow[] {
  if (doc.kind !== 'receipt' && doc.kind !== 'order') return [];
  policies = policiesFor(doc, policies);
  const ex = exclusiveBySku(doc, policies);
  const all = policies;
  const out: GiftPlanRow[] = [];
  const bySku = new Map<string, PLine[]>();
  for (const l of doc.lines) if (l.lineType === 'buy' && l.sku) bySku.set(l.sku, [...(bySku.get(l.sku) ?? []), l]);
  for (const [sku, ls] of bySku) {
    const first = ls[0]!;
    const ctx = { date: ngayCT(doc), partnerCode: doc.partnerCode, brandCode: first.brandCode ?? doc.brandCode, branchCode: doc.branchCode, sku, contractCode: doc.contractCode || undefined };
    const hit = ex.get(sku);
    for (const p of policiesForSku(ex, all, sku).filter((x) => x.kind === 'promo_gift')) {
      if (!policyApplies(p, { ...ctx, sku })) continue;
      const lineType: LineType = p.rule.splitIntoCost ? 'gift_seller' : 'gift_consumer';
      for (const m of giftMatches(p, sku, ls)) {
        if (hit?.winner === p && hit.winnerRow !== undefined && hit.winnerRow !== m.index) continue;
        const gr = m.item.giftRatios ?? (m.giftSku === sku ? m.item.buyRatios : undefined) ?? {};
        const toGiftUnit = (l: PLine) => (lc(l.unit) === lc(m.giftUnit) ? l.qty : gr[lc(l.unit)] && gr[lc(m.giftUnit)] ? (l.qty * gr[lc(l.unit)]!) / gr[lc(m.giftUnit)]! : 0);
        const got = doc.lines.filter((x) => x.lineType === lineType && x.sku === m.giftSku && (!x.program || x.program === p.code)).reduce((t, x) => t + toGiftUnit(x), 0);
        out.push({ key: `${p.code}|${m.index}|${sku}`, policy: p, sku, buyLineKey: first.lineKey, buyQty: m.buyQty, unit: m.unit, buy: m.buy, get: m.get, giftSku: m.giftSku, giftUnit: m.giftUnit,
          lineType, expected: m.expected, got: Math.round(got * 1000) / 1000, repeat: m.repeat, toNext: m.toNext, row: m.index });
      }
    }
  }
  return out;
}

/**
 * ĐƯỜNG THUẾ THEO MÃ ĐUÔI Z (docs/nghiep-vu/72, thay phần mã của tài liệu 38).
 * [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — phiếu Z (không hoá đơn) chỉ chứa mã đuôi Z; phiếu có hoá đơn: dòng bỏ tích Xuất VAT (tách sang phiếu Z) phải là mã Z, dòng còn lại không được là mã Z — chặn duyệt (đóng góp)
 */
export function taxPathChecks(doc: PDoc, c: Pick<CheckCtx, 'products' | 'noTaxFor'>): Check[] {
  if (!['receipt', 'return', 'gift_in', 'gift_out'].includes(doc.kind)) return [];
  const docZ = doc.kind === 'gift_out' || (doc.kind === 'gift_in' ? !doc.gift?.hasVat : doc.invoicePlan?.mode === 'none' || (Boolean(doc.gift) && !doc.gift?.hasVat));
  const coMa = (s: string) => c.products.some((p) => p.sku === s);
  const ls = doc.lines.filter((l) => l.sku);
  const out: Check[] = [];
  const kiem = (code: string, lines: PLine[], z: boolean) => {
    const m = kiemMaZ(lines.map((l) => l.sku), z, coMa);
    if (m) out.push({ level: 'error', code, blocking: true, lineKey: lines.find((l) => laMaZ(l.sku) !== z)?.lineKey, text: m });
  };
  if (docZ) kiem('tax_path_z', ls, true);
  else { kiem('tax_path_z', ls.filter((l) => l.xuatVat === false), true); kiem('tax_path_main', ls.filter((l) => l.xuatVat !== false), false); }
  return out;
}

export function checkDoc(doc: PDoc, calc: DocCalc, c: CheckCtx): Check[] {
  const out: Check[] = [];
  const ctx = { date: ngayCT(doc), partnerCode: doc.partnerCode, brandCode: doc.brandCode, branchCode: doc.branchCode, contractCode: doc.contractCode || undefined };
  // [2026-12-14 12:40 PM Nguyễn Văn Thủy] UXMH — ngày chứng từ (ngày áp chính sách, giá, hợp đồng) không được sau ngày hạch toán; lùi quá 30 ngày thì nhắc kiểm lại để không áp nhầm chương trình đã hết (đóng góp)
  if (doc.ngayChungTu && doc.ngayChungTu > doc.docDate) out.push({ level: 'error', code: 'ngay_ct_sau_ht', blocking: true, text: `Ngày chứng từ ${doc.ngayChungTu.split('-').reverse().join('/')} sau ngày hạch toán ${doc.docDate.split('-').reverse().join('/')} — ngày hạch toán phải bằng hoặc sau ngày chứng từ` });
  else if (doc.ngayChungTu && daysBetween(doc.ngayChungTu, doc.docDate) > 30) out.push({ level: 'warn', code: 'ngay_ct_lui_xa', text: `Ngày chứng từ cách ngày hạch toán ${daysBetween(doc.ngayChungTu, doc.docDate)} ngày — chính sách, giá hợp đồng, khuyến mại áp theo ngày chứng từ; kiểm lại ngày cho đúng giao dịch` });
  // Dòng hàng mới chưa có mã: đơn đặt được (gắn mã khi hàng về); phiếu nhập / trả phải gắn mã trước khi duyệt.
  const noSku = doc.lines.filter((l) => !l.sku && l.qty > 0);
  if (noSku.length) out.push(doc.kind === 'order'
    ? { level: 'info', code: 'new_item', text: `${noSku.length} dòng hàng mới chưa có mã (${noSku.slice(0, 3).map((l) => l.name || l.nccSku || '?').join(', ')}${noSku.length > 3 ? '…' : ''}) — gắn mã khi hàng về kho` }
    : { level: 'error', code: 'new_item_unlinked', blocking: true, text: `${noSku.length} dòng chưa có mã hàng (${noSku.slice(0, 3).map((l) => l.name || l.nccSku || '?').join(', ')}) — tạo / chọn mã hàng cho dòng trước khi ghi sổ` }); // [2026-12-23 03:30 PM Nguyễn Văn Thủy] LOI-HDSD-#72 — phiếu nhập nay chỉ có Ghi sổ (đóng góp)
  // Dòng hàng mua phải có đơn giá (hàng tặng thì chọn loại hàng tặng) — đơn / phiếu tổng 0 không được gửi duyệt / duyệt.
  // [2026-11-30 kiennt] NT-MH-030 — giá mua KHAI BẰNG 0 có chủ đích (hợp đồng / giá mua NCC ghi 0, khác "chưa khai giá" = trống):
  // dòng hàng mua giá 0 hợp lệ, đơn / phiếu toàn giá 0 cũng lập được. Giá trống (chưa khai) vẫn chặn như cũ (đóng góp)
  const giaKhai0 = (l: PLine) => Boolean(l.sku) && priceFor(c.prices ?? [], { date: ngayCT(doc), partnerCode: doc.partnerCode, sku: l.sku, unit: l.unit, contractCode: doc.contractCode, branchCodes: c.branchCodes }, c.units?.[l.sku] ?? [])?.price === 0;
  const coGia = (l: PLine) => l.price > 0 || (l.price === 0 && giaKhai0(l));
  if (['order', 'receipt', 'return', 'exchange'].includes(doc.kind)) {
    const noPrice = doc.lines.filter((l) => l.lineType === 'buy' && l.qty > 0 && !coGia(l));
    // [2026-12-01 10:19 AM kiennt] NT-MH-035 — ĐƠN ĐẶT: NCC chưa báo giá lúc lên đơn → dòng hàng mua giá 0 vẫn lập / duyệt được (cảnh báo, không chặn;
    // giao diện hỏi xác nhận trước khi ghi). Trả / đổi hàng vẫn chặn như cũ (đóng góp)
    const dsGia0 = `${noPrice.length} dòng hàng mua chưa có đơn giá (${noPrice.slice(0, 3).map((l) => l.sku || l.name || '?').join(', ')}${noPrice.length > 3 ? '…' : ''})`;
    // NT-MH-035 (bổ sung 01/12/2026): PHIẾU NHẬP MUA cũng chỉ cảnh báo — vẫn ghi / duyệt với giá 0 (hỏi xác nhận); trả / đổi hàng vẫn chặn
    if (noPrice.length) out.push(doc.kind === 'order'
      ? { level: 'warn', code: 'price_missing', lineKey: noPrice[0]!.lineKey, text: `${dsGia0} — NCC chưa báo giá: đơn vẫn lập được, nhập giá khi có (khai ở hợp đồng / giá mua của NCC)` }
      : doc.kind === 'receipt'
      ? { level: 'warn', code: 'price_missing', lineKey: noPrice[0]!.lineKey, text: `${dsGia0} — phiếu vẫn ghi được với giá 0: duyệt thì hàng vào kho giá trị 0, giá vốn thiếu tới khi điều chỉnh giá phiếu` }
      : { level: 'error', code: 'price_missing', blocking: true, lineKey: noPrice[0]!.lineKey, text: `${dsGia0} — nhập đơn giá, hàng tặng thì chọn loại hàng tặng` });
    // Đơn đặt / phiếu nhập toàn hàng tặng (nhập giá 0 thì dòng thành hàng tặng) → tổng 0: không phải đơn mua.
    // [2026-12-12 02:00 PM Nguyễn Văn Thủy] TACHZ — dòng không hoá đơn chưa tách sang chứng từ Z: chặn duyệt (đóng góp)
    // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột Z đổi thành ô Xuất VAT — dòng bỏ tích Xuất VAT chưa tách thì chặn duyệt (đóng góp)
    const chuaTach = doc.kind === 'receipt' && doc.invoicePlan?.mode !== 'none' && !(doc.gift && !doc.gift.hasVat) ? doc.lines.filter((l) => l.xuatVat === false && l.sku) : [];
    if (chuaTach.length) out.push({ level: 'error', code: 'z_chua_tach', blocking: true, lineKey: chuaTach[0]!.lineKey, text: `${chuaTach.length} dòng bỏ tích Xuất VAT (không hoá đơn) chưa tách — bấm Ghi hoặc Duyệt, phần mềm hỏi tách hàng không xuất VAT sang phiếu số + "Z"` });
    // [2026-12-12 08:30 AM Nguyễn Văn Thủy] RA25 — quà NCC tặng không hoá đơn: phiếu Mua hàng chỉ có quà, ô Hoá đơn = Z thì hợp lệ (đã bỏ phiếu Nhận quà riêng) (đóng góp)
    const quaZ = doc.kind === 'receipt' && doc.invoicePlan?.mode === 'none';
    // [2026-12-16 Nguyễn Văn Thủy] CSTM — đơn đặt hàng NCC hứa tặng theo chính sách (hỗ trợ khai trương): mọi dòng mang mã chính sách thì hợp lệ (đóng góp)
    if ((doc.kind === 'order' || doc.kind === 'receipt') && !quaZ && !donQuaChinhSach(doc) && doc.lines.length && !doc.lines.some((l) => l.lineType === 'buy' && l.qty > 0)) {
      out.push({ level: 'error', code: 'no_buy_line', blocking: true, text: `${doc.kind === 'order' ? 'Đơn đặt' : 'Phiếu nhập'} chỉ có quà / hàng tặng, không có dòng hàng mua — đổi loại dòng thành Hàng mua (chưa có giá vẫn lập được)${doc.kind === 'receipt' ? '; quà NCC tặng không hoá đơn thì chọn ô Hoá đơn = Z — không hoá đơn' : ''}` });
    }
  }
  for (const l of doc.lines.filter((x) => x.lineType === 'buy' && x.sku && !c.products.find((p) => p.sku === x.sku)?.isGiftItem)) {
    // Giá mua: so giá cố định (chính sách) và lần mua gần nhất.
    const fixed = priceFor(c.prices ?? [], { date: ngayCT(doc), partnerCode: doc.partnerCode, sku: l.sku, unit: l.unit, contractCode: doc.contractCode, branchCodes: c.branchCodes }, c.units?.[l.sku] ?? []);
    const warnPct = c.priceWarnPct ?? 2;
    const rate = TAX_RATE[l.taxCode] ?? 0;
    /** Quy giá về cùng loại với phiếu (gồm / chưa VAT) rồi mới so. */
    const sameBasis = (price: number, includesVat: boolean) => (includesVat === doc.priceIncludesVat ? price : includesVat ? Math.round((price / (1 + rate / 100)) * 10000) / 10000 : Math.round(price * (1 + rate / 100) * 10000) / 10000);
    if (fixed) {
      const fp = sameBasis(fixed.price, Boolean(fixed.row.priceIncludesVat));
      // NT-MH-030: giá thoả thuận 0đ mà phiếu ghi giá khác 0 → cảnh báo lệch, không tính %
      if (fp === 0 && l.price !== 0) out.push({ level: 'warn', code: 'price_fixed', lineKey: l.lineKey, text: `${l.sku}: đơn giá ${l.price.toLocaleString('vi-VN')} lệch giá thoả thuận 0đ / ${l.unit}` });
      const diff = fp ? ((l.price - fp) / fp) * 100 : 0;
      if (Math.abs(diff) > warnPct) out.push({ level: Math.abs(diff) > warnPct * 2 ? 'error' : 'warn', code: 'price_fixed', lineKey: l.lineKey, text: `${l.sku}: đơn giá ${l.price.toLocaleString('vi-VN')} lệch ${diff > 0 ? '+' : ''}${diff.toFixed(1)}% so với ${fixed.row.contractCode ? `giá hợp đồng ${fixed.row.contractCode}` : 'giá cố định'} ${fp.toLocaleString('vi-VN')} / ${l.unit}${fixed.row.partnerCode ? '' : ' (giá chung)'}${fixed.row.contractCode && Math.abs(diff) > warnPct * 2 ? ' — cần cấp trên duyệt' : ''}` });
    }
    const last = c.priceHistory(l.sku)[0];
    if (last) {
      // Lần nhập trước theo ĐVT khác (vd nhập lẻ theo Hộp, nay đặt theo Thùng): quy về ĐVT của dòng rồi mới so.
      const us = c.units?.[l.sku] ?? [];
      const k = last.unit && us.length && last.unit.toLowerCase() !== l.unit.toLowerCase() ? (ratioOf(us, l.unit) || 1) / (ratioOf(us, last.unit) || 1) : 1;
      const lp = Math.round(sameBasis(last.unitPrice, last.includesVat) * k * 10000) / 10000;
      // NT-MH-030: lần nhập trước giá 0 → không chia cho 0 (trước ra "Infinity%"): khác 0 thì báo lệch, không ghi %; cùng 0 thì không báo
      if (lp === 0) {
        if (l.price !== 0) out.push({ level: 'warn', code: 'price_last', lineKey: l.lineKey, text: `${l.sku}: đơn giá ${l.price.toLocaleString('vi-VN')} lệch lần nhập gần nhất (0đ / ${l.unit}, ${last.docNo} ${last.date})` });
        continue;
      }
      const diff = ((l.price - lp) / lp) * 100;
      if (Math.abs(diff) > warnPct) out.push({ level: 'warn', code: 'price_last', lineKey: l.lineKey, text: `${l.sku}: đơn giá ${diff > 0 ? 'cao' : 'thấp'} hơn lần nhập gần nhất ${Math.abs(diff).toFixed(1)}% (${lp.toLocaleString('vi-VN')} / ${l.unit}${k !== 1 ? ` — quy từ ${last.unit}` : ''} — phiếu ${last.docNo} ngày ${last.date})` });
    }
  }
  // Quà theo chương trình (mua X tặng Y): số được tặng so với số trên phiếu — cùng một phép tính với bảng khuyến mại.
  for (const g of giftPlan(doc, c.policies).filter((x) => x.expected !== x.got)) {
    out.push({ level: 'warn', code: 'gift_qty', lineKey: g.buyLineKey, text: `${g.policy.name}: mua ${g.buyQty} → được tặng ${g.expected} (${g.lineType === 'gift_seller' ? 'KM người bán, chia giá' : 'KM người tiêu dùng'}), phiếu ghi ${g.got} → ${g.got < g.expected ? `thiếu ${g.expected - g.got}` : `thừa ${g.got - g.expected}`}` });
  }
  // Lô / hạn dùng (khi hàng thực nhận vào kho — đơn đặt chưa có lô).
  for (const l of doc.kind === 'order' ? [] : doc.lines) {
    const p = c.products.find((x) => x.sku === l.sku);
    // Theo nhãn của mặt hàng trong danh mục; hàng mua (không phải quà) xét thêm nhãn chính của phiếu — mã nhãn trong danh mục
    // có thể khác cách gọi nhãn ở chính sách (ví dụ danh mục ghi mã hãng, chính sách ghi ANLENE).
    const lotCtx = { date: ngayCT(doc), partnerCode: doc.partnerCode, sku: l.sku, branchCode: doc.branchCode, contractCode: doc.contractCode || undefined };
    const lotPolicy = findPolicy(c.policies, 'lot_tracking', { ...lotCtx, brandCode: p?.brandCode })
      ?? (l.lineType !== 'gift_consumer' && !p?.isGiftItem ? findPolicy(c.policies, 'lot_tracking', { ...lotCtx, brandCode: doc.brandCode }) : undefined);
    const tracked = p?.trackLot || Boolean(lotPolicy && lotPolicy.rule.required !== false);
    if (tracked && (!l.lotNo || !l.expDate)) out.push({ level: 'error', code: 'lot_missing', lineKey: l.lineKey, blocking: true, text: `${l.sku}: mặt hàng theo dõi lô — nhập số lô và hạn dùng` });
    if (l.expDate) {
      const left = daysBetween(ngayCT(doc), l.expDate);
      if (left < 0) out.push({ level: 'error', code: 'expired', lineKey: l.lineKey, blocking: true, text: `${l.sku} lô ${l.lotNo ?? ''}: đã hết hạn (${l.expDate})` });
      else if (left <= 30) out.push({ level: left <= 7 ? 'error' : 'warn', code: 'near_expiry', lineKey: l.lineKey, text: `${l.sku} lô ${l.lotNo ?? ''}: còn ${left} ngày hết hạn (${l.expDate})` });
    }
  }
  // Hạn mức công nợ.
  for (const cs of c.credit ?? []) {
    if (cs.exceeded > 0) out.push({ level: 'error', code: 'credit_exceeded', blocking: !doc.override, text: `${cs.scope}: vượt hạn mức ${cs.exceeded.toLocaleString('vi-VN')} (nợ sau phiếu ${cs.after.toLocaleString('vi-VN')} / hạn mức ${cs.limit.toLocaleString('vi-VN')})${doc.override ? ` — đã duyệt ngoại lệ bởi ${doc.override.by}` : ' — cần duyệt ngoại lệ'}` });
    else if (cs.warn) out.push({ level: 'warn', code: 'credit_near', text: `${cs.scope}: đã dùng ${Math.round((cs.after / cs.limit) * 100)}% hạn mức, còn ${cs.remaining.toLocaleString('vi-VN')}` });
  }
  // [2026-12-07 11:30 PM Nguyễn Văn Thủy] VD — một phiếu nhập MỘT hoá đơn gốc (hoá đơn là chứng từ con của phiếu); hoá đơn thứ hai chỉ được khi là hoá đơn điều chỉnh / thay thế (đóng góp)
  if (doc.kind === 'receipt' && (doc.invoices?.length ?? 0) > 1 && doc.invoices!.slice(1).some((h) => !h.adjusts)) {
    out.push({ level: 'error', code: 'invoice_one', blocking: true, text: 'Một phiếu nhập chỉ một hoá đơn — NCC tách hoá đơn thì tách phiếu nhập; hoá đơn thứ hai chỉ được khi là hoá đơn điều chỉnh (chọn "Điều chỉnh cho HĐ")' });
  }
  // Hoá đơn: trùng số cùng NCC, lệch tổng.
  if (doc.invoice?.no) {
    const dup = c.otherDocs.find((d) => d.id !== doc.id && (d.status === 'approved' || d.status === 'pending_approval') && d.partnerCode === doc.partnerCode && d.invoice?.no === doc.invoice?.no && (d.invoice?.serial ?? '') === (doc.invoice?.serial ?? ''));
    if (dup) out.push({ level: 'error', code: 'invoice_dup', blocking: true, text: `Hoá đơn ${doc.invoice.no} của NCC này đã nhập ở phiếu ${dup.docNo}` });
    if (doc.invoice.total && Math.abs(doc.invoice.total - calc.payable) >= 1) out.push({ level: 'warn', code: 'invoice_total', text: `Tổng hoá đơn ${doc.invoice.total.toLocaleString('vi-VN')} lệch ${(doc.invoice.total - calc.payable).toLocaleString('vi-VN')} so với tổng tính ${calc.payable.toLocaleString('vi-VN')}` });
  } else if (doc.kind === 'receipt') {
    // [2026-12-07 Nguyễn Văn Thủy] VD — lời kiểm tra theo ô Hoá đơn đầu phiếu: nhận kèm / nhận sau / không có hoá đơn (đóng góp)
    const mode = doc.invoicePlan?.mode ?? 'with_goods';
    if (mode === 'list') out.push({ level: 'info', code: 'no_invoice', text: 'Kèm bảng kê: đính kèm tệp bảng kê (Đính kèm) mới duyệt được; không theo dõi hoá đơn, không kê khai thuế đầu vào' });
    else if (mode === 'none') {
      const coThue = doc.lines.filter((l) => l.lineType === 'buy' && l.sku && (TAX_RATE[l.taxCode] ?? 0) > 0).map((l) => l.sku);
      out.push(coThue.length
        ? { level: 'warn', code: 'no_invoice_tax', text: `Không có hoá đơn nhưng ${coThue.length} dòng còn thuế suất (${coThue.slice(0, 3).join(', ')}${coThue.length > 3 ? '…' : ''}) — thuế này không được khấu trừ: đổi thuế suất về "Không kê khai" hoặc chọn Nhận kèm hoá đơn` }
        : { level: 'info', code: 'no_invoice', text: 'Z — không hoá đơn: số phiếu đuôi Z (dải riêng), không kê khai thuế đầu vào; có hoá đơn / bảng kê sau thì đánh dấu lại, phiếu được cấp số dải chính' });
    } else if (mode === 'later') out.push({ level: 'info', code: 'no_invoice', text: 'Nhận hoá đơn sau: phiếu mang số đuôi Z, thuế đầu vào chưa khấu trừ — khi hoá đơn về, đánh dấu Đã nhận hoá đơn (hoặc nhận ở MH22), phiếu được cấp số dải chính' });
    else out.push({ level: 'warn', code: 'no_invoice', text: 'Nhận kèm hoá đơn nhưng chưa ghi số hoá đơn — ghi ở thẻ Hoá đơn (hoặc đổi ô Hoá đơn thành Nhận hoá đơn sau)' });
  }
  out.push(...taxPathChecks(doc, c));
  if (c.refOrder) {
    const bad = threeWayMatch(c.refOrder, doc).filter((m) => !m.ok);
    out.push(bad.length
      ? { level: 'warn', code: 'po_mismatch', text: `Lệch đơn đặt ${c.refOrder.docNo}: ${bad.map((m) => `${m.sku} ${m.text}`).join('; ')}` }
      : { level: 'info', code: 'po_match', text: `Khớp đơn đặt ${c.refOrder.docNo} (số lượng, đơn giá) — đối chiếu 3 bên đơn đặt ↔ phiếu nhập ↔ hoá đơn đạt` });
  }
  if (c.prepaymentAvailable) out.push({ level: 'info', code: 'prepayment', text: `NCC còn ${c.prepaymentAvailable.toLocaleString('vi-VN')} tiền ứng trước — tự đối trừ khi duyệt, không ghi trả trùng` });
  return out;
}

/* ------------------------------------------------------------------ thưởng cuối kỳ */

export interface RebateResult { policy: string; kind: PolicyKind; base: number; rate: number; amount: number; detail: string[]; /** Thưởng giai đoạn: tiền thưởng và khoảng ngày (luỹ kế: từ đầu tháng) của từng giai đoạn — để chia cho đúng hàng mua trong khoảng đó. */ stages?: { from: number; to: number; amount: number }[] }
/** sales: doanh số mua thuần trước thuế trong kỳ (stage: theo ngày trong tháng). */
export function rebateFor(p: Policy, sales: { total: number; byDay?: Record<number, number> }): RebateResult {
  const detail: string[] = [];
  if (p.kind === 'period_rebate') {
    const t = pickTier((p.rule.tiers as { from: number; pct: number }[]) ?? [], sales.total);
    const rate = t?.pct ?? 0;
    detail.push(`Doanh số ${sales.total.toLocaleString('vi-VN')} → bậc ${t ? `từ ${t.from.toLocaleString('vi-VN')}` : 'chưa đạt'}: ${Number(rate).toLocaleString('vi-VN')}%`);
    return { policy: p.code, kind: p.kind, base: sales.total, rate, amount: Math.round((sales.total * rate) / 100), detail };
  }
  if (p.kind === 'target_rebate') {
    const target = num(p.rule.target);
    // So ngưỡng bằng số tiền thật (doanh số × 100 ≥ ngưỡng % × chỉ tiêu), không qua % đã làm tròn: thiếu vài đồng là chưa đạt.
    // % hiện ra cắt (không làm tròn lên) 2 số lẻ: 109,999…% hiện 109,99%, không thành 110%.
    const pct = target ? Math.floor((sales.total / target) * 10000) / 100 : 0;
    const t = [...((p.rule.tiers as { fromPct: number; pct: number }[]) ?? [])].sort((a, b) => b.fromPct - a.fromPct).find((x) => target > 0 && sales.total * 100 >= x.fromPct * target);
    const rate = t?.pct ?? 0;
    detail.push(`Hoàn thành ${sales.total.toLocaleString('vi-VN')} / ${target.toLocaleString('vi-VN')} = ${Number(pct).toLocaleString('vi-VN')}% → ${t ? `ngưỡng ${Number(t.fromPct).toLocaleString('vi-VN')}%: thưởng ${Number(rate).toLocaleString('vi-VN')}%` : 'chưa đạt ngưỡng'}`);
    return { policy: p.code, kind: p.kind, base: sales.total, rate, amount: Math.round((sales.total * rate) / 100), detail };
  }
  // stage_rebate: mỗi giai đoạn tính trên doanh số CỦA giai đoạn đó (mode=stage) hoặc luỹ kế từ đầu tháng (mode=cumulative,
  // trừ phần đã thưởng ở giai đoạn trước để không tính trùng).
  const stages = (p.rule.stages as { from: number; to: number; min: number; pct?: number; amount?: number }[]) ?? [];
  const cumulative = p.rule.mode === 'cumulative';
  let total = 0, paidBase = 0, paidTo = 0;
  const parts: { from: number; to: number; amount: number }[] = [];
  for (const s of stages) {
    const inStage = Object.entries(sales.byDay ?? {}).filter(([d]) => Number(d) >= s.from && Number(d) <= s.to).reduce((a, [, v]) => a + v, 0);
    const cum = Object.entries(sales.byDay ?? {}).filter(([d]) => Number(d) <= s.to).reduce((a, [, v]) => a + v, 0);
    const base = cumulative ? cum : inStage;
    const ok = base >= s.min;
    const amt = ok ? (s.amount ?? Math.round(((cumulative ? base - paidBase : base) * (s.pct ?? 0)) / 100)) : 0;
    // Luỹ kế: phần thưởng mới tính trên doanh số tăng thêm từ lần thưởng trước → chia cho hàng mua sau mốc đó.
    if (amt) parts.push({ from: cumulative ? paidTo + 1 : s.from, to: s.to, amount: amt });
    if (ok && cumulative) { paidBase = base; paidTo = s.to; }
    total += amt;
    detail.push(`Giai đoạn ${s.from}–${s.to}: doanh số ${base.toLocaleString('vi-VN')} ${ok ? `≥ ${s.min.toLocaleString('vi-VN')} → ${s.amount ? `${s.amount.toLocaleString('vi-VN')}đ` : `${Number(s.pct).toLocaleString('vi-VN')}%`} = ${amt.toLocaleString('vi-VN')}` : `< ${s.min.toLocaleString('vi-VN')} → không thưởng`}`);
  }
  return { policy: p.code, kind: p.kind, base: sales.total, rate: 0, amount: total, detail, stages: parts };
}

/* ------------------------------------------------------------------ hạch toán xem trước */

export interface Entry { debit: string; credit: string; amount: number; text: string }
/** Tài khoản mặc định; máy chủ truyền tài khoản thật của đơn vị (cấu hình hạch toán) qua opts.accounts. */
export const ACC = { expense: '6427', stock: '1561', vatIn: '1331', payable: '3312',
  /** [2026-12-31 06:00 PM Nguyễn Văn Thủy] HT — phải trả NCC tài sản, chi phí (mục đích không nhập kho: dịch vụ, CCDC, TSCĐ, chờ phân bổ) — sổ TK tách 3311 / 3312 (đóng góp) */
  payableExpense: '33111', cash: '1111', bank: '1121', giftIncome: '711', giftExpense: '6418', finIncome: '515', otherIncome: '711',
  // [2026-12-15 Nguyễn Văn Thủy] CSTM — hỗ trợ NCC theo nhóm KT: doanh thu dịch vụ (KT03), thuế GTGT đầu ra, giảm chi phí bán hàng (KT04) (đóng góp)
  serviceRevenue: '5113', vatOut: '33311', sellingExpense: '6418' };
/**
 * [2026-12-15 Nguyễn Văn Thủy] CSTM — cách ghi sổ phiếu thưởng / hỗ trợ NCC theo nhóm bản chất kế toán (đặc tả V1.1):
 *   goods (KT01) giảm giá hàng mua · fin_income (KT02) Có 515 · service (KT03) Có 511 + 3331 · expense_offset (KT04) Có 641 · other_income (KT05) Có 711.
 *   Mọi khoản tiền trừ vào công nợ NCC (Nợ 331). (đóng góp)
 */
export type RebateAs = 'goods' | 'fin_income' | 'service' | 'expense_offset' | 'other_income';
export const REBATE_AS_TEXT: Record<RebateAs, string> = { goods: 'Giảm giá hàng mua (thưởng, chiết khấu, hỗ trợ giá)', fin_income: 'Doanh thu tài chính (chiết khấu thanh toán)', service: 'Doanh thu dịch vụ cho NCC (trưng bày, quảng cáo có hoá đơn)', expense_offset: 'Giảm chi phí bán hàng (hỗ trợ chi phí)', other_income: 'Thu nhập khác (thưởng, hỗ trợ độc lập)' };
/** Phiếu khoản tiền không gắn hàng (không phân bổ vào phiếu nhập). */
export const khongGanHang = (d: { rebateAs?: RebateAs }) => Boolean(d.rebateAs) && d.rebateAs !== 'goods';
export type Accounts = typeof ACC;

/** Giá trị quà không hoá đơn: giá trị hợp lý nhập trên dòng, không có thì giá trị khai ở mặt hàng. */
export const giftLineValue = (l: PLine, giftValue?: (sku: string) => number) => Math.round(l.qty * (l.price || giftValue?.(l.sku) || 0));

/**
 * Tài khoản tiền của phiếu: tài khoản chọn trên phiếu nếu đúng loại (tiền mặt 111*, chuyển khoản 112*), không thì mặc định theo cài đặt.
 */
export function moneyAccountOf(doc: Pick<PDoc, 'method' | 'moneyAccount'>, A: Pick<Accounts, 'cash' | 'bank'>): string {
  const cash = doc.method === 'cash';
  const pick = doc.moneyAccount?.trim();
  if (pick && pick.startsWith(cash ? '111' : '112')) return pick;
  return cash ? A.cash : A.bank;
}

export function postingFor(doc: PDoc, calc: DocCalc, opts: { giftValue?: (sku: string) => number; accounts?: Partial<Accounts>; lineAccount?: (l: DocCalc['lines'][number]) => string | undefined } = {}): Entry[] {
  const A = { ...ACC, ...opts.accounts };
  const money = moneyAccountOf(doc, A);
  const e: Entry[] = [];
  if (doc.kind === 'receipt') {
    // [2026-12-08 02:30 PM Nguyễn Văn Thủy] MH — mục đích đầu phiếu không qua kho / dịch vụ: Nợ TK của dòng (gợi ý theo mục đích, sửa được), không vào kho (đóng góp)
    // [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — TK từng dòng như cột trên lưới: Nợ TK kho (sửa được) / TK không qua kho, Có TK công nợ của dòng, thuế Nợ TK thuế của dòng (đóng góp)
    const gom = new Map<string, { debit: string; credit: string; amount: number; text: string }>();
    const cong = (debit: string, credit: string, amount: number, text: string) => { if (!amount) return; const k = `${debit}|${credit}|${text}`; const x = gom.get(k); if (x) x.amount += amount; else gom.set(k, { debit, credit, amount, text }); };
    let du = calc.beforeTax;
    for (const l of calc.lines) {
      const ngoai = opts.lineAccount?.(l);
      const co = l.accounts?.payable || A.payable;
      if (l.beforeTax) { cong(ngoai || l.account || A.stock, co, l.beforeTax, ngoai ? 'Không qua kho (theo mục đích mua)' : 'Giá trị hàng nhập (đã trừ chiết khấu thương mại; hàng KM nhập kho giá 0, chia vào giá vốn)'); du -= l.beforeTax; }
      if (l.tax) cong(l.accounts?.tax || A.vatIn, co, l.tax, 'Thuế GTGT đầu vào');
    }
    // Phần lẻ do làm tròn (chiết khấu đơn chia dòng) vào kho như cũ.
    if (Math.abs(roundMoney(du)) >= 1) cong(A.stock, A.payable, roundMoney(du), 'Giá trị hàng nhập (đã trừ chiết khấu thương mại; hàng KM nhập kho giá 0, chia vào giá vốn)');
    for (const x of gom.values()) e.push({ ...x, amount: roundMoney(x.amount) });
  } else if (doc.kind === 'gift_in') {
    const v = calc.lines.reduce((s, l) => s + giftLineValue(l, opts.giftValue), 0);
    if (v) e.push({ debit: A.stock, credit: A.giftIncome, amount: v, text: 'Nhận quà / hàng tặng không hoá đơn (giá trị hợp lý)' });
  } else if (doc.kind === 'gift_out') {
    const v = calc.lines.reduce((s, l) => s + giftLineValue(l, opts.giftValue), 0);
    if (v) e.push({ debit: A.giftExpense, credit: A.stock, amount: v, text: 'Xuất quà tặng khách (giá trị tạm tính; giá vốn chốt khi tính giá vốn tháng)' });
  } else if (doc.kind === 'return') {
    // [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — trả hàng theo TK từng dòng (cột TK trên lưới) (đóng góp)
    const gom = new Map<string, Entry>();
    const cong = (debit: string, credit: string, amount: number, text: string) => { if (!amount) return; const k = `${debit}|${credit}|${text}`; const x = gom.get(k); if (x) x.amount += amount; else gom.set(k, { debit, credit, amount, text }); };
    for (const l of calc.lines) {
      const no = l.accounts?.payable || A.payable;
      cong(no, l.account || A.stock, l.beforeTax, 'Trả hàng nhà cung cấp');
      cong(no, l.accounts?.tax || A.vatIn, l.tax, 'Giảm thuế GTGT đầu vào');
    }
    for (const x of gom.values()) e.push({ ...x, amount: roundMoney(x.amount) });
    if (doc.settle === 'refund' && calc.beforeTax + calc.tax) e.push({ debit: money, credit: A.payable, amount: calc.beforeTax + calc.tax, text: 'Nhà cung cấp trả lại tiền (phiếu thu)' });
  } else if (doc.kind === 'exchange' && calc.exchange) {
    const x = calc.exchange;
    if (x.outBeforeTax) e.push({ debit: A.payable, credit: A.stock, amount: x.outBeforeTax, text: 'Hàng trả đi (xuất kho trả NCC)' });
    if (x.outTax) e.push({ debit: A.payable, credit: A.vatIn, amount: x.outTax, text: 'Giảm thuế đầu vào hàng trả' });
    if (x.inBeforeTax) e.push({ debit: A.stock, credit: A.payable, amount: x.inBeforeTax, text: 'Hàng nhận về (nhập kho)' });
    if (x.inTax) e.push({ debit: A.vatIn, credit: A.payable, amount: x.inTax, text: 'Thuế đầu vào hàng nhận' });
    if (x.diff > 0 && doc.settle === 'pay') e.push({ debit: A.payable, credit: money, amount: x.diff, text: 'Thanh toán bổ sung phần chênh lệch' });
    if (x.diff < 0 && doc.settle === 'refund') e.push({ debit: money, credit: A.payable, amount: -x.diff, text: 'Nhà cung cấp hoàn tiền phần chênh lệch' });
  } else if (doc.kind === 'prepayment') {
    e.push({ debit: A.payable, credit: money, amount: num(doc.amount), text: 'Ứng trước cho nhà cung cấp (tự đối trừ khi nhận hàng, hoá đơn)' });
  } else if (doc.kind === 'payment') {
    const no = A.payable;
    if (num(doc.amount)) e.push({ debit: no, credit: money, amount: num(doc.amount), text: 'Trả tiền nhà cung cấp' });
    if (num(doc.ckttAmount)) e.push({ debit: no, credit: doc.tkChietKhau || A.finIncome, amount: num(doc.ckttAmount), text: 'Chiết khấu thanh toán được hưởng (trả đúng hạn)' });
  } else if (doc.kind === 'cost') {
    // [2026-12-07 Nguyễn Văn Thủy] VD — Mua dịch vụ theo dòng: Nợ TK chi phí từng dòng (hoặc 1561 khi là chi phí mua hàng) + 1331 / Có phải trả (đóng góp)
    if (coDongDichVu(doc)) {
      if (doc.purchaseCost) { if (calc.beforeTax) e.push({ debit: A.stock, credit: A.payable, amount: calc.beforeTax, text: 'Chi phí mua hàng phân bổ vào giá vốn từng mã của phiếu nhập' }); }
      else {
        // [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — TK chi phí / công nợ / thuế theo từng dòng (cột TK trên lưới) (đóng góp)
        const gom = new Map<string, Entry>();
        const cong = (debit: string, credit: string, amount: number, text: string) => { if (!amount) return; const k = `${debit}|${credit}|${text}`; const x = gom.get(k); if (x) x.amount += amount; else gom.set(k, { debit, credit, amount, text }); };
        for (const l of calc.lines) {
          const co = l.accounts?.payable || A.payable;
          cong(l.account || A.expense, co, l.beforeTax, 'Chi phí dịch vụ mua ngoài');
          cong(l.accounts?.tax || A.vatIn, co, l.tax, 'Thuế GTGT đầu vào của dịch vụ');
        }
        for (const x of gom.values()) e.push({ ...x, amount: roundMoney(x.amount) });
      }
      if (doc.purchaseCost && calc.tax) e.push({ debit: A.vatIn, credit: A.payable, amount: calc.tax, text: 'Thuế GTGT đầu vào của dịch vụ' });
    } else {
      e.push({ debit: A.stock, credit: A.payable, amount: num(doc.amount), text: 'Chi phí mua hàng phân bổ vào giá vốn từng mã' });
      const rate = TAX_RATE[doc.taxCode ?? ''] ?? 0;
      if (rate) e.push({ debit: A.vatIn, credit: A.payable, amount: Math.round((num(doc.amount) * rate) / 100), text: 'Thuế GTGT đầu vào của dịch vụ' });
    }
  } else if (doc.kind === 'rebate' && doc.rebateAs === 'other_income') {
    e.push({ debit: A.payable, credit: A.otherIncome, amount: num(doc.amount), text: 'Hỗ trợ của nhà cung cấp không gắn hàng (trưng bày, marketing) — thu nhập khác, trừ vào công nợ' });
  } else if (doc.kind === 'rebate' && doc.rebateAs === 'fin_income') {
    e.push({ debit: A.payable, credit: A.finIncome, amount: num(doc.amount), text: 'Hỗ trợ / chiết khấu thanh toán của NCC — doanh thu hoạt động tài chính, trừ vào công nợ' });
  } else if (doc.kind === 'rebate' && doc.rebateAs === 'service') {
    const rate = TAX_RATE[doc.taxCode ?? ''] ?? 0;
    e.push({ debit: A.payable, credit: A.serviceRevenue, amount: num(doc.amount), text: 'Dịch vụ cung cấp cho NCC (trưng bày, quảng cáo) — doanh thu, cấn trừ công nợ' });
    if (rate) e.push({ debit: A.payable, credit: A.vatOut, amount: roundMoney((num(doc.amount) * rate) / 100), text: 'Thuế GTGT đầu ra của dịch vụ cho NCC' });
  } else if (doc.kind === 'rebate' && doc.rebateAs === 'expense_offset') {
    e.push({ debit: A.payable, credit: A.sellingExpense, amount: num(doc.amount), text: 'NCC hỗ trợ chi phí bán hàng — giảm chi phí, trừ vào công nợ' });
  } else if (doc.kind === 'rebate') {
    const rate = TAX_RATE[doc.taxCode ?? ''] ?? 0;
    if (rate) e.push({ debit: A.payable, credit: A.vatIn, amount: Math.round((num(doc.amount) * rate) / 100), text: 'Giảm thuế GTGT đầu vào theo hoá đơn điều chỉnh giảm' });
    e.push({ debit: A.payable, credit: A.stock, amount: num(doc.amount), text: 'Thưởng / chiết khấu cuối kỳ giảm giá trị hàng nhập (giá vốn bình quân tháng tự chia cho hàng còn tồn và hàng đã bán)' });
  }
  return e;
}

/* ------------------------------------------------------------------ lịch trả nhiều đợt, tuổi nợ */

export interface InstallmentStatus { seq: number; dueDate: string; amount: number; paid: number; remaining: number; state: 'paid' | 'not_due' | 'due' | 'overdue'; daysOverdue: number }
/** Số đã trả rải vào các đợt theo thứ tự hạn (đợt sớm trả trước) → biết từng đợt đến hạn / quá hạn còn bao nhiêu. */
export function scheduleStatus(schedule: { seq: number; dueDate: string; amount: number }[], paidTotal: number, asOf: string): InstallmentStatus[] {
  let left = paidTotal;
  return [...schedule].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((s) => {
    const paid = Math.min(s.amount, Math.max(0, left));
    left -= paid;
    const remaining = s.amount - paid;
    const d = daysBetween(s.dueDate, asOf);
    const state = remaining <= 0 ? 'paid' : d < 0 ? 'not_due' : d === 0 ? 'due' : 'overdue';
    return { ...s, paid, remaining, state, daysOverdue: state === 'overdue' ? d : 0 };
  });
}
export const AGING_BUCKETS = ['Chưa đến hạn', 'Đến hạn', 'Quá hạn 1–7 ngày', 'Quá hạn 8–15 ngày', 'Quá hạn 16–30 ngày', 'Quá hạn > 30 ngày'] as const;
export function agingBucket(dueDate: string, asOf: string): number {
  const d = daysBetween(dueDate, asOf);
  return d < 0 ? 0 : d === 0 ? 1 : d <= 7 ? 2 : d <= 15 ? 3 : d <= 30 ? 4 : 5;
}

/* ------------------------------------------------------------------ lô / hạn dùng */

export interface LotStock { sku: string; lotNo: string; expDate: string; mfgDate?: string; branchCode: string; qty: number; unitCost: number; partnerCode: string; docNo: string; receivedAt: string }
export const EXPIRY_MARKS = [30, 15, 7];
export function expiryState(expDate: string, asOf: string): { days: number; level: 'ok' | 'm30' | 'm15' | 'm7' | 'expired' } {
  const days = daysBetween(asOf, expDate);
  return { days, level: days < 0 ? 'expired' : days <= 7 ? 'm7' : days <= 15 ? 'm15' : days <= 30 ? 'm30' : 'ok' };
}
/** FEFO: chọn xuất lô hạn xa hơn trong khi cùng chi nhánh còn lô hạn gần → cảnh báo. */
export function fefoCheck(lots: LotStock[], pick: { sku: string; lotNo: string; branchCode: string }): string | null {
  const same = lots.filter((l) => l.sku === pick.sku && l.branchCode === pick.branchCode && l.qty > 0).sort((a, b) => a.expDate.localeCompare(b.expDate));
  const chosen = same.find((l) => l.lotNo === pick.lotNo);
  const first = same[0];
  if (!chosen || !first || first.lotNo === chosen.lotNo || first.expDate === chosen.expDate) return null;
  return `Đang chọn lô ${chosen.lotNo} (hạn ${chosen.expDate}) trong khi còn ${first.qty} lô ${first.lotNo} hạn gần hơn (${first.expDate}) — nên xuất lô ${first.lotNo} trước (FEFO)`;
}

/* ------------------------------------------------------------------ đối chiếu 3 bên: đơn đặt ↔ phiếu nhập ↔ hoá đơn */

export interface MatchRow { sku: string; orderQty: number; receiptQty: number; orderPrice: number; receiptPrice: number; ok: boolean; text: string }
export function threeWayMatch(order: PDoc, receipt: PDoc): MatchRow[] {
  const skus = [...new Set([...order.lines, ...receipt.lines].filter((l) => l.lineType === 'buy').map((l) => l.sku))];
  return skus.map((sku) => {
    const o = order.lines.filter((l) => l.sku === sku && l.lineType === 'buy');
    const r = receipt.lines.filter((l) => l.sku === sku && l.lineType === 'buy');
    const oq = o.reduce((s, l) => s + l.qty, 0), rq = r.reduce((s, l) => s + l.qty, 0);
    const op = o[0]?.price ?? 0, rp = r[0]?.price ?? 0;
    const ok = oq === rq && op === rp;
    const text = ok ? 'Khớp' : [oq !== rq && `SL đặt ${oq} / nhận ${rq}`, op !== rp && `giá đặt ${op.toLocaleString('vi-VN')} / hoá đơn ${rp.toLocaleString('vi-VN')}`].filter(Boolean).join(' · ');
    return { sku, orderQty: oq, receiptQty: rq, orderPrice: op, receiptPrice: rp, ok, text };
  });
}

/* ------------------------------------------------------------------ thưởng giảm giá vốn: phần còn tồn / phần đã bán */

/** Thưởng phân bổ cho một mã: phần tương ứng hàng còn tồn giảm 1561 (giá vốn tồn), phần đã bán ghi giảm 632. */
export function splitStockSold(amount: number, purchasedQty: number, onHandQty: number): { stock: number; sold: number } {
  if (!purchasedQty) return { stock: 0, sold: amount };
  const stock = Math.round((amount * Math.min(onHandQty, purchasedQty)) / purchasedQty);
  return { stock, sold: amount - stock };
}

export const COST_TYPES: Record<NonNullable<PDoc['costType']>, string> = { van_chuyen: 'Vận chuyển', boc_xep: 'Bốc xếp', luu_kho: 'Lưu kho, thuê kho', bao_hiem: 'Bảo hiểm hàng hoá', kiem_dinh: 'Kiểm định, kiểm nghiệm', khac: 'Chi phí mua khác' };
/** Thuế của phiếu chỉ có số tiền (chi phí, thưởng). */
/** Mua dịch vụ có dòng dịch vụ (cách mới); không có = phiếu cũ một số tiền. */
export const coDongDichVu = (d: Pick<PDoc, 'kind' | 'lines'>) => d.kind === 'cost' && d.lines.some((l) => (l.name || l.sku) && l.qty > 0);
/** Tiền chưa thuế (sau chiết khấu) gộp theo TK chi phí của dòng. */
export function tienTheoTkChiPhi(lines: { account?: string; beforeTax?: number; net?: number; gross: number; lineDiscount?: number }[], macDinh: string): [string, number][] {
  const m = new Map<string, number>();
  for (const l of lines) { const t = roundMoney(l.beforeTax ?? l.net ?? (l.gross - (l.lineDiscount ?? 0))); if (t) m.set(l.account || macDinh, (m.get(l.account || macDinh) ?? 0) + t); }
  return [...m];
}
export const amountTax = (d: Pick<PDoc, 'amount' | 'taxCode'>) => Math.round((num(d.amount) * (TAX_RATE[d.taxCode ?? ''] ?? 0)) / 100);
