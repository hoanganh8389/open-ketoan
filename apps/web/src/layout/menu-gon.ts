// [2026-11-05 11:50 PM Nguyễn Văn Thủy] MENU — bố trí gọn: nhóm theo việc, thẻ đầu trang, báo cáo gom một trang (đóng góp)
// [2026-11-11 12:00 AM Nguyễn Văn Thủy] MENU — xếp lại theo phân hệ kế toán chuẩn (Tiền mặt … Số dư ban đầu), việc chưa có ghi "đang phát triển", nhóm Phần riêng gắn thêm, Thiết lập ra khỏi menu trái (đóng góp)
/**
 * BỐ TRÍ MENU GỌN: chỉ quyết định màn nằm ở đâu, không khai màn mới.
 * Tên, mã, quyền của từng màn lấy từ menu.ts của phân hệ; tên hiển thị đặt ở ten-man.ts.
 *  - sections: các mục bung ra khi bấm nhóm ở menu trái; `soon` = việc chưa có màn, hiện mờ "đang phát triển".
 *  - the: các mục hiện thành thẻ đầu trang khi đang ở trong nhóm (thẻ "Báo cáo" tự thêm cuối nếu nhóm có báo cáo).
 *  - reports: báo cáo của nhóm, nằm ở trang /bao-cao, không nằm trong menu trái.
 *  - rieng: nhóm Phần riêng (lớp gắn thêm cho chuỗi cửa hàng) — ẩn khi đơn vị tắt khoá bizcity.ui.phan_rieng.
 *  - an: không hiện ở menu trái / Tổng quan (Thiết lập mở bằng nút bánh răng); màn vẫn tìm được bằng Ctrl + K.
 * Màn có trong menu.ts mà chưa xếp ở đây thì tự vào mục "Khác" của Thiết lập, nên không bao giờ bị mất lối vào.
 */
import type { MenuItem } from '@ketoan/contracts';
import { isSection } from './menu-helpers';

export interface GonSection { label?: string; paths: string[]; soon?: string[] }
export interface GonDef {
  key: string;
  label: string;
  icon: string;
  /** Mô tả và màu của ô trên trang Tổng quan. */
  description: string;
  color: string;
  /** Phân hệ ứng với nhóm: lấy sơ đồ quy trình chi tiết và thẻ Trụ cột ở trang chủ nhóm. */
  module?: string;
  homeLabel?: string;
  the?: string[];
  sections: GonSection[];
  reports?: GonSection[];
  rieng?: boolean;
  an?: boolean;
}
export interface GonResolvedSection { label?: string; items: MenuItem[]; soon?: string[] }
export interface GonGroup extends Omit<GonDef, 'sections' | 'reports' | 'the'> {
  home: string;
  the: MenuItem[];
  sections: GonResolvedSection[];
  reports: GonResolvedSection[];
}

export const REPORT_PAGE = '/bao-cao';
export const groupHome = (key: string) => `/nhom/${key}`;
/** Nhóm Hệ thống: ở menu trái và nút bánh răng; màn chưa xếp nhóm nào cũng vào đây. */
export const THIET_LAP = 'he-thong';
export const DANG_PHAT_TRIEN = 'đang phát triển';
// [2026-11-26 04:10 PM Nguyễn Văn Thủy] HT — 'Đang phát triển' chỉ giữ việc THẬT chưa có màn; việc đã có ở chỗ khác bỏ khỏi soon: Nhập / Xuất kho (phiếu nhập ở Mua hàng, xuất ở BH06), Thẻ TSCĐ (ACC28), Bảng tính khấu hao (ACC31, ACC29), Điều khoản thanh toán (Giới hạn ngày nợ ở đối tượng + hình thức TT), số dư ngân hàng / công nợ (ACC15 theo tài khoản + đối tượng), TSCĐ / CCDC / chờ phân bổ đầu kỳ (khai luỹ kế ở thẻ) (đóng góp)
// [2026-11-25 12:00 AM Nguyễn Văn Thủy] việc chưa có màn (`soon`) không hiện ở menu / trang nhóm nữa — gom ở trang /dang-phat-trien (đóng góp)
/** true: ẩn mọi mục "đang phát triển" khỏi menu, trang nhóm, sơ đồ; xem đủ ở trang DANG_PHAT_TRIEN_PAGE. */
export const AN_DANG_PHAT_TRIEN = true;
export const DANG_PHAT_TRIEN_PAGE = '/dang-phat-trien';


export const GON_DEFS: GonDef[] = [
  // [2026-11-20 khanhtd] TRA-CUU — nhóm Tra cứu đứng đầu menu: các màn chỉ đọc của module modules/tra-cuu (TC01 Tra chính sách theo mã hàng) (đóng góp)
  {
    key: 'tra-cuu', label: 'Tra cứu', icon: 'Search', description: 'Tra nhanh: chính sách mua nào áp cho một mã hàng; hàng chuyển kho còn chờ, công nợ nội bộ chưa khớp', color: '#1a73e8',
    // [2026-12-19 11:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-14: màn TC02 Trung tâm kiểm soát nội bộ
    the: ['/app/tra-cuu/chinh-sach', '/app/tra-cuu/kiem-soat-noi-bo'],
    sections: [{ paths: ['/app/tra-cuu/chinh-sach', '/app/tra-cuu/kiem-soat-noi-bo'] }],
  },
  // [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — tách lại hai phân hệ Tiền mặt / Tiền gửi theo mẫu (tài liệu 57): mỗi phân hệ một thẻ "Thu, chi tiền"
  // là nơi mọi thu, chi đi qua; Tiền gửi sau có đối chiếu ngân hàng, báo cáo khác hẳn (đóng góp)
  {
    key: 'tien-mat', label: 'Tiền mặt', icon: 'Banknote', description: 'Thu, chi tiền mặt, đề nghị chi, kiểm kê quỹ, sổ quỹ', color: '#0f9d58', module: 'quy', homeLabel: 'Quy trình',
    the: ['/quy/thu-chi', '/cong-no/yeu-cau-thanh-toan'],
    sections: [{ paths: ['/quy/thu-chi', '/cong-no/yeu-cau-thanh-toan'], soon: ['Kiểm kê quỹ'] }],
    reports: [{ label: 'Tiền mặt', paths: ['/quy/so-quy-tien-mat', '/quy/so-chi-tiet-quy', '/quy/nhat-ky-thu-tien', '/quy/nhat-ky-chi-tien', '/quy/so-du-tien', '/quy/dong-tien'] }],
  },
  {
    key: 'tien-gui', label: 'Tiền gửi', icon: 'Landmark', description: 'Thu tiền gửi, uỷ nhiệm chi, chuyển tiền nội bộ, đối chiếu ngân hàng, sổ tiền gửi', color: '#1a73e8', module: 'quy', homeLabel: 'Quy trình',
    the: ['/quy/thu-chi-tien-gui', '/quy/phieu-chuyen-tien'],
    sections: [{ paths: ['/quy/thu-chi-tien-gui', '/quy/phieu-chuyen-tien', '/cong-no/yeu-cau-thanh-toan'], soon: ['Đối chiếu ngân hàng'] }],
    reports: [{ label: 'Tiền gửi', paths: ['/quy/so-tien-gui', '/quy/so-du-ngan-hang', '/quy/chuyen-tien-noi-bo', '/bao-cao/tien-vay'] }],
  },
  {
    key: 'mua-hang', label: 'Mua hàng', icon: 'ShoppingBag', description: 'Đơn đặt, nhập hàng, hoá đơn NCC, trả hàng, công nợ và thanh toán NCC', color: '#e8710a', module: 'mua-hang', homeLabel: 'Bàn làm việc',
    // [2026-11-20 12:00 AM Nguyễn Văn Thủy] UX MUA HÀNG GỌN — bấm Mua hàng ở menu trái vào thẳng Bàn làm việc (việc cần làm + lập nhanh);
    // thẻ đầu trang chỉ 5 màn làm hằng ngày; danh sách theo việc: Hằng ngày / Định kỳ / Danh mục. Mỗi việc một lối vào (đóng góp)
    // [2026-11-25 12:00 AM Nguyễn Văn Thủy] khai báo (NCC, mặt hàng, hợp đồng, chính sách, cài đặt) về phân hệ Danh mục — Mua hàng chỉ còn nghiệp vụ (đóng góp)
    the: ['/mua-hang/tong-hop', '/mua-hang/hoa-don-ncc', '/mua-hang/dat-hang', '/mua-hang/han-muc'],
    sections: [
      // [2026-12-08 09:10 AM Nguyễn Văn Thủy] VD — thêm lối Trả tiền nhà cung cấp (phiếu mua thanh toán sau) vào Hằng ngày (đóng góp)
      { label: 'Hằng ngày', paths: ['/mua-hang/tong-hop', '/mua-hang/hoa-don-ncc', '/mua-hang/doi-chieu-hoa-don', '/mua-hang/han-muc', '/mua-hang/tong-hop?loai=payment'] },
      { label: 'Đặt hàng', paths: ['/mua-hang/dang-ky-max', '/mua-hang/ton-max', '/mua-hang/cong-thuc', '/mua-hang/dat-hang', '/mua-hang/bang-gia-mua', '/mua-hang/chuyen-shop'] }, // [2026-12-11 08:30 PM Nguyễn Văn Thủy] BGM (đóng góp)
      { label: 'Định kỳ', paths: ['/mua-hang/thuong', '/mua-hang/phan-bo', '/mua-hang/lo-han', '/mua-hang/qua-tang'] },
      { label: 'Công nợ phải trả', paths: ['/cong-no/phai-tra', '/cong-no/dat-coc', '/cong-no/yeu-cau-thanh-toan', '/nghiep-vu/can-tru-cong-no'] },
      // [2026-11-21 kiennt] NT-MH-005 — nhóm Khai báo của Mua hàng đổi tên thành Danh mục (đóng góp)
      // [2026-11-21 kiennt] NT-MH-005 — Cài đặt mua hàng (MH12) chuyển sang Phần riêng → Cấu hình (đóng góp)
      // [2026-11-21 kiennt] NT-MH-005 — MH01 bỏ khỏi menu, thay bằng Nhà cung cấp của Danh mục (DM13); hồ sơ NCC mở từ mã NCC (đóng góp)
      // [2026-11-25 12:00 AM Nguyễn Văn Thủy] #26 tab Test: khai báo đối tượng / mặt hàng dùng đúng màn của Danh mục tổng (DM13, DM10) — một nơi khai, cùng dữ liệu (đóng góp)
    ],
    reports: [
      { label: 'Mua hàng', paths: ['/mua-hang/bao-cao', '/mua-hang/tong-hop-mat-hang', '/mua-hang/tong-hop-chi-nhanh', '/mua-hang/tong-hop-nhom-hang', '/kho/ton-theo-lo', '/mua-hang/doi-chieu', '/bao-cao/nhat-ky-mua-hang', '/mua-hang/nhat-ky'] },
      // [2026-11-21 12:00 AM Nguyễn Văn Thủy] nhóm báo cáo theo hợp đồng / chính sách (đóng góp)
      { label: 'Hợp đồng & chính sách', paths: ['/mua-hang/thuc-hien-chinh-sach', '/mua-hang/thuc-hien-hop-dong', '/mua-hang/ra-soat-hop-dong', '/mua-hang/chinh-sach-theo-hop-dong', '/mua-hang/chi-tiet-chinh-sach', '/mua-hang/doi-chieu-gia-hop-dong', '/mua-hang/so-sanh-chinh-sach'] }, // [2026-12-12 01:30 AM Nguyễn Văn Thủy] SSCS — + MH39 (đóng góp)
      { label: 'Công nợ phải trả', paths: ['/bao-cao/cong-no-phai-tra', '/bao-cao/chi-tiet-thanh-toan', '/mua-hang/cong-no-hop-dong', '/cong-no/doi-chieu', '/bao-cao/tuoi-no'] },
    ],
  },
  {
    key: 'ban-hang', label: 'Bán hàng', icon: 'ShoppingCart', description: 'Bán hàng, trả lại hàng bán, công nợ phải thu', color: '#d93025', module: 'ban-hang', homeLabel: 'Quy trình',
    // [2026-11-13 04:00 PM Võ Hoàng] UX-14 — nhóm Bán hàng theo mẫu Mua hàng: máy POS (BH13–BH17) và chương trình bán BH12 vào nhóm; Phần riêng giữ lối tắt (NT-BH-013 §5 dòng 5) (đóng góp)
    // [2026-11-15 10:15 AM Võ Hoàng] NGHIEM-THU — NT-BH-018: BH12 gộp vào BH18 Chương trình khuyến mại — mọi lối tắt trỏ màn mới (đóng góp)
    the: ['/ban-hang/phieu-ban', '/ban-hang/tra-lai', '/app/pos/don-ban', '/app/pos/khuyen-mai', '/danh-muc/khach-hang'],
    sections: [
      // [2026-11-26 12:50 PM Nguyễn Văn Thủy] HT — dọn mục "Khác" của Thiết lập: xếp màn về đúng nhóm, màn lập phiếu đã mở từ danh sách thì không liệt kê lại (đóng góp)
      { paths: ['/app/phieu-ban/don-dat-hang', '/ban-hang/phieu-ban', '/ban-hang/tra-lai', '/ban-hang/thu-tien'], soon: ['Giảm giá hàng bán'] },
      // [2026-12-14 09:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: BH16 Tổng quan bán lẻ thành thẻ "Bán lẻ tại quầy" của BH29 — bỏ mục menu riêng (đóng góp)
      // [2026-12-21 05:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-134: BH30 Đơn online (mọi cửa hàng, chỉ xem) cạnh đơn bán máy POS (đóng góp)
      { label: 'Bán lẻ máy POS', paths: ['/app/pos/don-ban', '/app/pos/don-online', '/app/pos/tra-hang', '/app/pos/ca-ban', '/app/pos/kenh-ban'] },
      // [2026-11-14 01:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-016: Khuyến mại hết mờ, mở BH18 (đóng góp)
      { label: 'Chính sách bán', paths: ['/app/pos/khuyen-mai', '/app/pos/chi-phi-km', '/danh-muc/bang-gia', '/app/voucher', '/app/loyalty/diem'], soon: ['Hạn mức nợ khách'] }, // [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-068: BH24 Chi phí khuyến mại cạnh BH18 (đóng góp)
      { label: 'Công nợ phải thu', paths: ['/cong-no/khoan-cong-no', '/cong-no/phai-thu', '/cong-no/dat-coc', '/nghiep-vu/can-tru-cong-no'] }, // [2026-11-30 09:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-072: lối vào CN01 cạnh BT03 — công nợ bán lẻ xử lý ở kế toán, máy bán không có nợ (đóng góp)
      { label: 'Danh mục', paths: ['/danh-muc/khach-hang', '/danh-muc/mat-hang', '/cau-hinh/hinh-thuc-thanh-toan'] },
      // [2026-11-13 09:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-014: bỏ mục mờ "Định khoản bán hàng" — tài khoản bán hàng xem ở khối ④ của BH17, sửa ở ACC41 (đóng góp)
      // [2026-11-21 kiennt] NT-MH-005 — bỏ mục Cài đặt: Cài đặt bán hàng (BH17) chuyển sang Phần riêng → Cấu hình (đóng góp)
    ],
    reports: [
      { label: 'Bán hàng', paths: ['/ban-hang/bieu-do', '/ban-hang/bao-cao', '/ban-hang/tong-hop', '/cong-no/nhat-ky-ban-hang', '/ban-hang/lai-gop', '/ban-hang/thu-tien-ban-hang', '/app/pos/bao-cao-khach', '/app/pos/quyet-toan-qua', '/app/pos/canh-bao', '/app/pos/hoa-don-cho', '/app/pos/dieu-chuyen-don-tam'] }, // [2026-12-11 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-116: BH28 Điều chuyển cho đơn tạm (đóng góp) · [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-069: BH25 Quyết toán quà (đóng góp) · [2026-11-30 03:39 PM Võ Hoàng] NGHIEM-THU — NT-BH-076: BH26 Cảnh báo cửa hàng (đóng góp) · [2026-12-11 05:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: BH27 Hoá đơn chờ phát hành (đóng góp)
      { label: 'Công nợ phải thu', paths: ['/bao-cao/cong-no-phai-thu', '/bao-cao/chi-tiet-cong-no-phai-thu', '/bao-cao/cong-no-theo-han', '/bao-cao/tuoi-no', '/bao-cao/tuoi-no-trong-han', '/bao-cao/tuoi-no-qua-han', '/bao-cao/cong-no-theo-mat-hang', '/cong-no/doi-chieu'] },
    ],
  },
  {
    key: 'kho', label: 'Kho', icon: 'Warehouse', description: 'Nhập kho, xuất kho, chuyển kho, tính giá xuất kho', color: '#7b1fa2', module: 'kho', homeLabel: 'Quy trình',
    // [2026-11-26 03:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-044: BH06 nay ở /app/xuat-dieu-chinh (module) (đóng góp)
    // [2026-11-28 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-056: KHO04 Đề nghị điều chuyển (module de-nghi-dieu-chuyen) cạnh Chuyển kho (đóng góp)
    // [2026-12-07 Nguyễn Văn Thủy] Nhập kho / Xuất kho chung đứng đầu; BH06 là cách lập phiếu xuất khác (đóng góp)
    // [2026-12-17 10:50 PM Nguyễn Văn Thủy] KHO13 — Phân tích chuyển kho đứng ngay trước Chuyển kho ở menu, hàng thẻ và sơ đồ quy trình (đóng góp)
    the: ['/kho/phieu-nhap', '/kho/phieu-xuat', '/kho/phan-tich-chuyen-kho', '/kho/chuyen-kho', '/app/de-nghi-dieu-chuyen', '/nghiep-vu/tinh-gia-von'],
    sections: [
      { paths: ['/kho/phieu-nhap', '/kho/phieu-xuat', '/app/xuat-dieu-chinh', '/kho/phan-tich-chuyen-kho', '/kho/chuyen-kho', '/app/de-nghi-dieu-chuyen', '/kho/kiem-ke', '/nghiep-vu/tinh-gia-von'] },
      { label: 'Danh mục', paths: ['/danh-muc/mat-hang', '/danh-muc/so-do-to-chuc', '/danh-muc/loai-kho', '/danh-muc/don-vi-tinh'] },
    ],
    // [2026-11-25 12:00 AM Nguyễn Văn Thủy] #56 tab Test: Sổ kho (MH24) và Tồn kho theo mặt hàng (MH25) về báo cáo của Kho — đủ mọi luồng nhập / xuất, không riêng mua hàng (đóng góp)
    reports: [{ label: 'Kho', paths: ['/mua-hang/so-kho', '/mua-hang/ton-kho', '/bao-cao/so-chi-tiet-hang-hoa', '/bao-cao/nhap-xuat-ton', '/bao-cao/ton-nhieu-kho', '/kho/the-kho', '/kho/ton-theo-lo', '/kho/ton-theo-hoa-don', '/kho/kiem-soat-noi-bo', '/bao-cao/chuyen-kho', '/kho/doi-chieu-so-cai'] }],
  },
  {
    key: 'ccdc', label: 'Công cụ dụng cụ', icon: 'Hammer', description: 'Ghi tăng, phân bổ công cụ dụng cụ, chi phí chờ phân bổ', color: '#00838f', module: 'tai-san', homeLabel: 'Quy trình',
    // [2026-11-26 01:05 PM Nguyễn Văn Thủy] TSCD — #63 tab Test: nhóm CCDC có lối vào Tính khấu hao, phân bổ (ACC31) — trước chỉ ở nhóm TSCĐ nên tưởng chưa có chức năng (đóng góp)
    the: ['/tai-san/cong-cu', '/tai-san/chi-phi-tra-truoc', '/tai-san/khau-hao', '/tai-san/dieu-chuyen', '/tai-san/ghi-giam-ccdc'],
    sections: [{ paths: ['/tai-san/cong-cu', '/tai-san/chi-phi-tra-truoc', '/tai-san/khau-hao', '/tai-san/dieu-chuyen', '/tai-san/ghi-giam-ccdc', '/tai-san/ghi-giam-tra-truoc', '/tai-san/kiem-ke'] }],
    reports: [{ label: 'Công cụ dụng cụ', paths: ['/bao-cao/phan-bo-chi-phi', '/bao-cao/theo-doi-tscd-ccdc'] }],
  },
  {
    key: 'tscd', label: 'Tài sản cố định', icon: 'Building2', description: 'Ghi tăng, khấu hao, đánh giá lại, điều chuyển, ghi giảm, kiểm kê', color: '#00695c', module: 'tai-san', homeLabel: 'Quy trình',
    the: ['/tai-san/tscd', '/tai-san/khau-hao', '/tai-san/danh-gia-lai', '/tai-san/dieu-chuyen', '/tai-san/ghi-giam', '/tai-san/kiem-ke'],
    sections: [{ paths: ['/tai-san/tscd', '/tai-san/khau-hao', '/tai-san/danh-gia-lai', '/tai-san/dieu-chuyen', '/tai-san/ghi-giam', '/tai-san/kiem-ke'] }],
    reports: [{ label: 'Tài sản cố định', paths: ['/bao-cao/so-tai-san', '/bao-cao/tai-san', '/bao-cao/theo-doi-tscd-ccdc'] }],
  },
  // [2026-12-16 10:29 AM khanhtd] PHASE-044 — nhóm Nhân sự ở menu trái (trước đây màn module nhan-su rơi vào Thiết lập → Khác) (đóng góp)
  {
    key: 'nhan-su', label: 'Nhân sự', icon: 'Users', description: 'Hồ sơ nhân viên, hợp đồng, bảng công, bảng lương, tạm ứng, chi lương, thuế TNCN', color: '#6a1b9a',
    // [2026-12-16 02:19 PM khanhtd] PHASE-044 — NSU02 đổi sang /app/nhan-su/nhan-vien (thẻ không còn tô nhầm ở màn con); thêm NSU16 duyệt lệnh chi vào mục Lương (đóng góp)
    // [2026-12-16 03:28 PM khanhtd] PHASE-044 — G05: thêm NSU17 nộp BH theo đơn vị BHXH vào mục Lương (đóng góp)
    // [2026-12-17 09:30 AM khanhtd] PHASE-044 — G15: NSU18 báo cáo nhân sự – lương vào mục Lương, sau thuế TNCN (đóng góp)
    the: ['/app/nhan-su/nhan-vien', '/app/nhan-su/cham-cong', '/app/nhan-su/bang-luong', '/app/nhan-su/chi-luong'],
    sections: [
      { label: 'Nhân viên', paths: ['/app/nhan-su/nhan-vien', '/app/nhan-su/so-tai-khoan', '/app/nhan-su/hop-dong', '/app/nhan-su/nghi-viec'] },
      { label: 'Chấm công', paths: ['/app/nhan-su/cham-cong', '/app/nhan-su/don-tu', '/app/nhan-su/phep-nam'] },
      { label: 'Lương', paths: ['/app/nhan-su/bang-luong', '/app/nhan-su/nang-suat', '/app/nhan-su/thuong', '/app/nhan-su/tam-ung', '/app/nhan-su/chi-luong', '/app/nhan-su/lenh-chi', '/app/nhan-su/nop-bh', '/app/nhan-su/thue-tncn', '/app/nhan-su/bao-cao'] },
      { label: 'Cài đặt', paths: ['/app/nhan-su/cai-dat'] },
    ],
  },
  {
    key: 'thue', label: 'Thuế', icon: 'Percent', description: 'Khai thuế GTGT, quyết toán TNDN, bảng kê hoá đơn', color: '#5d4037', module: 'thue',
    the: ['/thue/to-khai-gtgt', '/thue/quyet-toan-tndn', '/thue/hoa-don-rui-ro'],
    sections: [
      { label: 'Khai thuế', paths: ['/thue/to-khai-gtgt', '/thue/quyet-toan-tndn', '/thue/bo-sung-thong-tin', '/thue/nguoi-nop-thue'], soon: ['Giấy nộp tiền vào ngân sách'] },
      // [2026-11-26 09:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-048: THUE03 Hoá đơn điện tử (module hoa-don-dien-tu) vào nhóm Hoá đơn (đóng góp)
      { label: 'Hoá đơn', paths: ['/thue/hoa-don-co-quan-thue', '/thue/hoa-don-rui-ro', '/app/hoa-don-dien-tu'] },
    ],
    // [2026-12-15 12:03 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Báo cáo hàng không xuất VAT (THUE05) vào nhóm báo cáo Thuế (đóng góp)
    reports: [{ label: 'Thuế', paths: ['/thue/bang-ke-ban-ra', '/thue/bang-ke-mua-vao', '/thue/tong-hop', '/thue/bao-cao-khong-xuat-vat'] }],
  },
  {
    key: 'tong-hop', label: 'Tổng hợp', icon: 'Network', description: 'Phiếu điều chỉnh kế toán, kết chuyển lãi lỗ, khóa sổ, báo cáo tài chính', color: '#1f66a3', module: 'ke-toan', homeLabel: 'Quy trình',
    // [2026-11-15 12:00 AM Nguyễn Văn Thủy] cổng chờ vào sổ (ACC14) về nhóm kế toán: kế toán nhìn một chỗ biết cái gì chưa vào sổ (đóng góp)
    the: ['/chung-tu', '/nghiep-vu/phieu-ke-toan', '/nghiep-vu/ket-chuyen', '/tong-hop/lap-bctc', '/cau-hinh/ky-ke-toan'],
    sections: [
      // [2026-12-15 06:00 PM kiennt] NT-KT-001 — Phân bổ chi phí chung (ACC11) đứng trước Kết chuyển: chạy sau phân bổ TK 242, trước kết chuyển, khoá sổ (đóng góp)
      { paths: ['/chung-tu', '/nghiep-vu/phieu-ke-toan', '/nghiep-vu/phan-bo-chi-phi-chung', '/nghiep-vu/ket-chuyen', '/tong-hop/lap-bctc', '/cau-hinh/ky-ke-toan'], soon: ['Đề nghị quyết toán tạm ứng'] },
      { label: 'Công nợ', paths: ['/cong-no/khoan-cong-no', '/cong-no/phai-thu', '/cong-no/phai-tra', '/cong-no/dat-coc', '/cong-no/yeu-cau-thanh-toan', '/nghiep-vu/can-tru-cong-no', '/cong-no/chung-tu-nguon', '/cong-no/doi-chieu'] },
    ],
    reports: [
      { label: 'Sổ kế toán', paths: ['/bao-cao/so-chi-tiet', '/bao-cao/nhat-ky-chung', '/bao-cao/so-cai', '/bao-cao/bang-ke-chung-tu', '/bao-cao/tong-hop-chung-tu'] },
      { label: 'Báo cáo tài chính', paths: ['/bao-cao/can-doi-ke-toan', '/bao-cao/ket-qua-kinh-doanh', '/bao-cao/luu-chuyen-tien-te', '/bao-cao/thuyet-minh', '/bao-cao/can-doi-phat-sinh'] },
      { label: 'Công nợ', paths: ['/bao-cao/cong-no-theo-nhan-vien', '/bao-cao/cong-no', '/bao-cao/so-chi-tiet-cong-no', '/bao-cao/tien-vay', '/bao-cao/lich-thanh-toan-hop-dong'] },
      { label: 'Chi phí, hợp đồng', paths: ['/bao-cao/chi-phi-khoan-muc', '/bao-cao/chi-tiet-chi-phi-khoan-muc', '/bao-cao/tk-chi-phi-khoan-muc', '/bao-cao/tong-hop-nv-hd-pb', '/bao-cao/lai-lo-hop-dong', '/bao-cao/lai-lo-hop-dong-chi-tiet'] },
      { label: 'Vốn chủ sở hữu', paths: ['/bao-cao/nguon-von'] },
    ],
  },
  {
    key: 'ngan-sach', label: 'Ngân sách', icon: 'PiggyBank', description: 'Kế hoạch ngân sách, định mức chi phí', color: '#6a1b9a',
    the: ['/ke-hoach/thu-chi', '/ke-hoach/dinh-muc'],
    sections: [{ paths: ['/ke-hoach/thu-chi', '/ke-hoach/dinh-muc'] }],
    reports: [{ label: 'Ngân sách', paths: ['/ke-hoach/thu-chi'] }],
  },
  {
    key: 'phan-tich', label: 'Phân tích tài chính', icon: 'ChartLine', description: 'Doanh thu, chi phí, lợi nhuận, chỉ số tài chính', color: '#283593',
    sections: [{ paths: ['/bang-dieu-khien'] }],
    reports: [{ label: 'Theo nhiều chi nhánh', paths: ['/bao-cao/ket-qua-nhieu-chi-nhanh', '/bao-cao/can-doi-tk-nhieu-chi-nhanh', '/bao-cao/ton-nhieu-kho', '/bao-cao/ket-qua-theo-cua-hang'] }],
  },
  {
    key: 'danh-muc', label: 'Danh mục', icon: 'List', description: 'Đối tượng, vật tư hàng hóa, tổ chức, tài khoản, chi phí, tài sản', color: '#0d7a6f', module: 'danh-muc', homeLabel: 'Quy trình',
    sections: [
      { label: 'Đối tượng', paths: ['/danh-muc/khach-hang', '/danh-muc/nha-cung-cap', '/danh-muc/nhan-vien', '/danh-muc/nhom-doi-tuong'] },
      { label: 'Mặt hàng', paths: ['/danh-muc/mat-hang', '/danh-muc/phan-loai-hang', '/danh-muc/loai-kho', '/danh-muc/don-vi-tinh', '/danh-muc/bang-gia'] },
      // [2026-11-13 12:00 AM Nguyễn Văn Thủy] chi nhánh, kho, phòng ban khai chung ở Cơ cấu tổ chức (đóng góp)
      // [2026-12-11 08:00 AM kiennt] NT-DM-023 — Hạng shop (DM21) cạnh Cơ cấu tổ chức (đóng góp)
      { label: 'Tổ chức', paths: ['/danh-muc/so-do-to-chuc', '/danh-muc/hang-shop'] },
      { label: 'Tài khoản, ngân hàng', paths: ['/danh-muc/tai-khoan', '/cau-hinh/quy-tac-hach-toan', '/cau-hinh/tai-khoan-ket-chuyen', '/danh-muc/ngan-hang', '/cau-hinh/hinh-thuc-thanh-toan'] },
      // [2026-11-16 kiennt] Biểu thuế tách thành nhóm Thuế suất riêng, ngay dưới Tài khoản, ngân hàng (đóng góp)
      { label: 'Thuế suất', paths: ['/danh-muc/loai-thue'] },
      // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ1 tài liệu 30: nhóm Hợp đồng riêng ở Danh mục (hợp đồng rộng hơn chi phí), có Loại hợp đồng (đóng góp)
      { label: 'Hợp đồng', paths: ['/danh-muc/hop-dong', '/danh-muc/loai-hop-dong'] },
      { label: 'Chi phí', paths: ['/danh-muc/khoan-muc', '/danh-muc/muc-thu-chi', '/danh-muc/vu-viec', '/danh-muc/du-an'] },
      { label: 'Tài sản', paths: ['/danh-muc/loai-tai-san', '/danh-muc/nhom-ccdc', '/danh-muc/nguon-von', '/danh-muc/muc-dich-su-dung'] },
      // [2026-11-25 12:00 AM Nguyễn Văn Thủy] khai báo của Mua hàng ở Danh mục: hợp đồng mua, chính sách mua, cài đặt mua hàng (NCC, mặt hàng ở nhóm Đối tượng / Mặt hàng) (đóng góp)
      // [2026-12-02 10:45 PM Nguyễn Văn Thủy] HD — KHAI MỘT CHỖ: chính sách mua khai trong hợp đồng có NCC — bỏ MH04 khỏi menu khai báo (đóng góp)
      // [2026-12-11 Nguyễn Văn Thủy] MENU — Cài đặt mua hàng (MH12) không hiện ở Danh mục / phân hệ: chuyển vào Thiết lập › Cấu hình (đóng góp)
      // [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — thêm Chính sách mua hàng (MH04) cạnh Hợp đồng mua (đóng góp)
      { label: 'Mua hàng', paths: ['/mua-hang/hop-dong', '/mua-hang/chinh-sach'] },
    ],
  },
  {
    key: 'so-du', label: 'Số dư ban đầu', icon: 'ListEnd', description: 'Số dư tài khoản, công nợ, tồn kho, tài sản đầu kỳ', color: '#6d4c41',
    // [2026-11-26 08:40 PM Nguyễn Văn Thủy] SO-DU — chỉ ACC15 (tiền, ngân hàng, công nợ là thẻ trong màn); TSCĐ / CCDC / tồn kho đầu kỳ mở bằng liên kết
    // trong hướng dẫn của ACC15, không xếp màn của nhóm khác vào đây; bỏ "Tồn kho vật tư" khỏi đang phát triển (nhập được ở Nhập Excel) (đóng góp)
    sections: [{ paths: ['/nghiep-vu/so-du-tai-khoan'] }],
  },
  {
    key: 'phan-rieng', label: 'Phần riêng', icon: 'Puzzle', rieng: true, color: '#455a64',
    description: 'Chức năng gắn thêm cho chuỗi cửa hàng: nạp chứng từ từ máy bán hàng, máy POS, công nợ nội bộ',
    sections: [
      { label: 'Nạp chứng từ', paths: ['/chung-tu/bang-diem', '/he-thong/chi-nhanh-lam-viec', '/mua-hang/khoi-dau'] },
      // [2026-11-12 10:10 PM Võ Hoàng] POS-UIKIT — mục Bán lẻ máy POS: màn quản trị của module pos (NT-BH-008) + Chương trình bán (BH12) cùng một chỗ (đóng góp)
      { label: 'Bán lẻ máy POS', paths: ['/app/pos/khuyen-mai', '/app/pos/don-ban', '/app/pos/tra-hang', '/app/pos/ca-ban', '/ban-hang/bieu-do'] }, // NT-BH-123: BH16 → BH29
      { label: 'Bán lẻ, giá vốn', paths: ['/ban-hang/thu-tien', '/cau-hinh/hinh-thuc-thanh-toan', '/nghiep-vu/cong-thuc-gia-von', '/tai-san/ke-hoach-khau-hao'] },
      { label: 'Công nợ', paths: ['/cong-no/khoan-cong-no', '/cong-no/phai-thu', '/cong-no/phai-tra', '/nghiep-vu/can-tru-cong-no', '/cong-no/dat-coc', '/cong-no/yeu-cau-thanh-toan', '/cong-no/chung-tu-nguon', '/cong-no/doi-chieu'] },
      // [2026-11-21 kiennt] NT-MH-005 — cài đặt của Mua hàng (MH12) và Bán hàng (BH17) gom một chỗ (đóng góp)
      { label: 'Cấu hình', paths: ['/app/pos/cai-dat'] },
    ],
    reports: [
      { label: 'Phần riêng', paths: ['/bao-cao/hanh-trinh-mat-hang', '/bao-cao/ket-qua-theo-cua-hang', '/bao-cao/phan-loai-dai-han', '/bao-cao/cong-no-noi-bo', '/bao-cao/cong-no-noi-bo-chi-tiet', '/quy/nhat-ky-chi-tien-khoan-muc'] },
    ],
  },
  // [2026-12-22 04:00 PM Nguyễn Văn Thủy] HT12-CHUAN — Hệ thống hiện ở menu trái như mẫu tham khảo: Thông tin công ty · Quản lý người dùng · Thiết lập (không chỉ ở nút bánh răng) (đóng góp)
  {
    key: THIET_LAP, label: 'Hệ thống', icon: 'Settings', description: 'Thông tin công ty, quản lý người dùng, thiết lập', color: '#546e7a', module: 'he-thong',
    sections: [
      { label: 'Thông tin công ty', paths: ['/cau-hinh/don-vi', '/cau-hinh/mau-in', '/cau-hinh/bao-cao-chung-tu', '/cau-hinh/khoi-anh'] },
      { label: 'Quản lý người dùng', paths: ['/app/phan-quyen/vai-tro', '/cau-hinh/khoa-api'] },
      // [2026-11-15 12:00 AM Nguyễn Văn Thủy] MH26 tách / gộp mã con chuyển từ Mua hàng sang Thiết lập (người quản trị đặt một lần) (đóng góp)
      { label: 'Thiết lập', paths: ['/he-thong/cau-hinh', '/mua-hang/cai-dat', '/he-thong/ho-so-ke-toan', '/app/thiet-lap', '/he-thong/huong-dan', '/he-thong/loi', '/he-thong/ai', '/he-thong/chinh-sach', '/he-thong/quy-dinh-danh-muc', '/he-thong/nhat-ky-kiem', '/mua-hang/bien-the', '/tien-ich/nhap-excel', '/tien-ich/du-lieu-goc', '/tien-ich/add-in', '/app/thu-vien/kho', '/addins/spreadsheet-ai', '/addins/tro-ly'] },
      { label: 'Kiểm tra dữ liệu', paths: ['/he-thong/kiem-chuan', '/he-thong/ban-danh-gia', '/he-thong/tru-cot', '/he-thong/so-chung-tu', '/bao-cao/kiem-tra-chung-tu', '/tien-ich/ct-mat-lien-ket', '/tien-ich/ct-lech-than-chi-tiet', '/tien-ich/ct-lech-phieu-goc', '/so-cai/but-toan', '/so-cai/sua-dau-but-toan', '/nghiep-vu/but-toan-mau', '/nghiep-vu/but-toan-lap'] },
      { label: 'Tài liệu', paths: ['/tien-ich/huong-dan', '/yeu-cau/tai-chinh-ke-toan', '/tien-ich/kien-truc', '/tien-ich/can-cu', '/mua-hang/hieu-nghiep-vu', '/mua-hang/tong-quan', '/mua-hang/csdl'] },
      { label: 'API', paths: ['/tich-hop/thu-api', '/tich-hop/huong-dan', '/tich-hop/nguon-du-lieu', '/tien-ich/ung-dung'] },
      { label: 'Nhà phát triển', paths: ['/dev/tong-quan', '/dev/tra-ma', '/dev/nhat-ky', '/dev/loi-theo-module', '/dev/ghi-so', '/dev/su-kien', '/dev/toan-ven', '/dev/van-hanh', '/dev/kich-ban'] },
    ],
  },
];

/** Màn lập phiếu mở từ danh sách (Thu, chi tiền mặt và tiền gửi ở Quỹ) — không liệt kê lại ở mục Khác. */
const KHONG_LIET_KE = ['/nghiep-vu/phieu-thu', '/nghiep-vu/phieu-chi', '/nghiep-vu/phieu-bao-co', '/nghiep-vu/phieu-bao-no'];

// [2026-11-26 07:55 PM Nguyễn Văn Thủy] HT — sơ đồ Tiền mặt / Tiền gửi mất nút Thu / Chi: màn lập phiếu không liệt kê ở menu vẫn mở được nếu có quyền (đóng góp)
/** Màn lập phiếu không liệt kê ở menu nhưng người dùng có quyền mở — sơ đồ quy trình (Thu tiền, Chi tiền, Thu tiền gửi / Uỷ nhiệm chi) vẫn hiện nút. */
export const moDuocNgoaiMenu = (menu: MenuItem[]): string[] => { const flat = flatten(menu); return KHONG_LIET_KE.filter((p) => flat.has(p)); };

/** Mọi màn người dùng được thấy, theo đường dẫn (một màn khai ở nhiều phân hệ thì lấy lần đầu). */
function flatten(menu: MenuItem[]): Map<string, MenuItem> {
  const flat = new Map<string, MenuItem>();
  const add = (m: MenuItem) => { if (m.path && !isSection(m) && !flat.has(m.path)) flat.set(m.path, m); };
  for (const g of menu) { add(g); g.children?.forEach(add); }
  return flat;
}

/**
 * Ghép bố trí với menu người dùng được thấy: bỏ màn không có quyền, màn chưa xếp vào mục Khác của Thiết lập.
 * Nhóm không có màn nào người dùng mở được thì bỏ. `phanRieng` = false: bỏ nhóm Phần riêng (đơn vị không dùng lớp gắn thêm).
 */
export function buildGon(menu: MenuItem[], phanRieng = true): GonGroup[] {
  const flat = flatten(menu);
  const placed = new Set<string>();
  const pick = (paths: string[]) => paths.flatMap((p) => { placed.add(p); const it = flat.get(p); return it ? [it] : []; });
  const resolve = (list: GonSection[] = []) => list.map((s) => ({ label: s.label, items: pick(s.paths), soon: AN_DANG_PHAT_TRIEN ? undefined : s.soon })).filter((s) => s.items.length || s.soon?.length);
  const groups: GonGroup[] = GON_DEFS.map(({ the, sections, reports, ...d }) => ({
    ...d,
    home: groupHome(d.key),
    the: pick(the ?? []),
    sections: resolve(sections),
    reports: resolve(reports),
  }));
  // [2026-11-26 12:50 PM Nguyễn Văn Thủy] HT — dọn mục "Khác" của Thiết lập: xếp màn về đúng nhóm, màn lập phiếu đã mở từ danh sách thì không liệt kê lại (đóng góp)
  for (const p of KHONG_LIET_KE) placed.add(p);
  const khac = [...flat.values()].filter((m) => !placed.has(m.path!) && m.path !== '/');
  if (khac.length) groups.find((g) => g.key === THIET_LAP)!.sections.push({ label: 'Khác', items: khac });
  const coMan = (g: GonGroup) => [...g.sections, ...g.reports].some((s) => s.items.length);
  return groups.filter((g) => coMan(g) && (phanRieng || !g.rieng));
}

/** Nhóm hiện ở menu trái và trang Tổng quan (bỏ nhóm ẩn như Thiết lập). */
export const nhomHien = (groups: GonGroup[]) => groups.filter((g) => !g.an);

const bare = (path: string) => path.split('?')[0]!;
/** Độ khớp của một đường dẫn mục với màn đang mở: dài hơn là khớp sát hơn, 0 là không khớp. */
export const matchLen = (path: string | undefined, pathname: string) => {
  if (!path) return 0;
  const p = bare(path);
  return pathname === p || pathname.startsWith(`${p}/`) ? p.length : 0;
};

// [2026-11-11 12:00 AM Nguyễn Văn Thủy] khớp cả tham số trên địa chỉ: các mục cùng màn khác ?loai= không sáng cùng lúc (đóng góp)
/** Như matchLen nhưng xét cả tham số của mục (vd ?loai=order): mục có tham số chỉ khớp khi địa chỉ có đúng tham số đó và khớp sát hơn mục không tham số. */
export const matchHere = (path: string | undefined, pathname: string, search: string) => {
  const n = matchLen(path, pathname);
  const q = n && path ? path.split('?')[1] : undefined;
  if (!q) return n;
  const cur = new URLSearchParams(search);
  for (const [k, v] of new URLSearchParams(q)) if (cur.get(k) !== v) return 0;
  return n + 1;
};

const groupPaths = (g: GonGroup) => [g.home, ...[...g.sections, ...g.reports].flatMap((s) => s.items.map((i) => i.path))];

/** Nhóm chứa màn đang mở; nhóm đang chọn được ưu tiên nếu cũng chứa màn đó (một màn có thể ở nhiều nhóm). */
export function groupOfPath(groups: GonGroup[], pathname: string, search: string, current?: string): GonGroup | undefined {
  if (pathname === REPORT_PAGE) {
    const nhom = new URLSearchParams(search).get('nhom');
    return groups.find((g) => g.key === nhom);
  }
  const best = (g: GonGroup) => Math.max(0, ...groupPaths(g).map((p) => matchLen(p, pathname)));
  const cur = groups.find((g) => g.key === current);
  if (cur && best(cur) > 0) return cur;
  let found: GonGroup | undefined;
  for (const g of groups) if (best(g) > (found ? best(found) : 0)) found = g;
  return found;
}

/** Số màn của nhóm (nghiệp vụ và báo cáo), màn lặp tính một lần. */
export const groupCount = (g: GonGroup) => new Set([...g.sections, ...g.reports].flatMap((s) => s.items.map((i) => i.path))).size;

/** Trang chủ phân hệ cũ / nhóm cũ chuyển sang trang chủ nhóm mới (liên kết cũ, thẻ còn nhớ trong phiên). */
export const OLD_HOME_ALIASES: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries({ 'ke-toan': 'tong-hop', quy: 'tien-mat', 'mua-hang': 'mua-hang', 'ban-hang': 'ban-hang', kho: 'kho', 'danh-muc': 'danh-muc', 'tai-san': 'tscd', thue: 'thue', 'he-thong': THIET_LAP, api: THIET_LAP, dev: THIET_LAP })
      .map(([mod, nhom]) => [`/app/${mod}`, groupHome(nhom)]),
  ),
  ...Object.fromEntries(Object.entries({ tien: 'tien-mat', quy: 'tien-mat', 'tai-san': 'tscd', 'cong-no': 'phan-rieng', 'tien-ich': THIET_LAP }).map(([cu, moi]) => [groupHome(cu), groupHome(moi)])),
};
