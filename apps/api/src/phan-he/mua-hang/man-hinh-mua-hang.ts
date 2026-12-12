// @bizcity-layer D modules/mua-hang
// [2026-11-13 08:00 PM kiennt] NT-HT-003 — phân hệ Mua hàng tự đăng ký màn hình + thao tác (thêm / sửa / huỷ / duyệt / bỏ duyệt / nút riêng); quyền khai ở permissions[] của manifest (đóng góp)
/**
 * Màn của phân hệ Mua hàng (đường dẫn = path mục menu ở apps/web/src/phan-he/mua-hang/menu.ts → menu tự ẩn theo quyền "xem").
 * - Lệnh do phân hệ sở hữu và đang gác bằng documents:read / documents:write: đổi quyền tại chỗ sang `quyenThaoTac(...)`
 *   (routes.ts, hoa-don-routes.ts, ton-max-routes.ts) — quyền Core cũ kéo theo nên không ai mất quyền.
 * - Lệnh đang gác bằng quyền chặt hơn (catalog:write, settings:write, payments:approve): GIỮ quyền cũ, gác THÊM quyền chi tiết qua `lenh`
 *   (người đang làm được vẫn làm được vì quyền chi tiết do documents:write kéo theo; muốn chặn thì Cấm quyền chi tiết).
 * - Màn cấu hình chỉ có "xem" để ẩn menu (lệnh đọc dùng chung nhiều màn, không gác riêng).
 */
import { dangKyManHinh, type LenhGac } from '../../modules/access/man-hinh.js';

const nhom = 'Mua hàng';
const L = (method: LenhGac['method'], url: string): LenhGac => ({ method, url });
const xem = (viec: string) => ({ quyen: `mua-hang:${viec}-xem`, nhan: 'Xem', loai: 'xem' as const });

// ---------------- Chứng từ mua hàng (đơn mua, phiếu nhập, trả lại, giảm giá, chi phí…) — MH11
dangKyManHinh({
  key: 'mua-hang.chung-tu', ma: 'MH11', nhom, nhan: 'Chứng từ mua hàng', duongDan: '/mua-hang/tong-hop',
  thaoTac: {
    xem: xem('chung-tu'),
    them: { quyen: 'mua-hang:chung-tu-lap', nhan: 'Thêm', loai: 'ghi' },
    sua: { quyen: 'mua-hang:chung-tu-sua', nhan: 'Sửa nháp / chờ duyệt', loai: 'ghi' },
    guiDuyet: { quyen: 'mua-hang:chung-tu-gui-duyet', nhan: 'Gửi duyệt', loai: 'ghi' },
    duyet: { quyen: 'mua-hang:chung-tu-duyet', nhan: 'Duyệt / ghi sổ', loai: 'ghi' },
    boDuyet: { quyen: 'mua-hang:chung-tu-bo-duyet', nhan: 'Bỏ duyệt', loai: 'huy' },
    huy: { quyen: 'mua-hang:chung-tu-huy', nhan: 'Huỷ', loai: 'huy' },
    // Lệnh vẫn đòi payments:approve như cũ; quyền chi tiết gác thêm
    duyetNgoaiLe: { quyen: 'mua-hang:chung-tu-duyet-ngoai-le', nhan: 'Duyệt ngoại lệ / rà soát nhập ngoài đơn', loai: 'ghi',
      lenh: [L('POST', '/api/v1/purchase/documents/:id/override'), L('POST', '/api/v1/purchase/documents/:id/review-outside')], goc: 'payments:approve' }, // [2026-11-14 07:30 PM kiennt] PHAN-QUYEN — goc (đóng góp)
  },
});

// ---------------- Hoá đơn đầu vào — MH22
dangKyManHinh({
  key: 'mua-hang.hoa-don-ncc', ma: 'MH22', nhom, nhan: 'Hoá đơn đầu vào', duongDan: '/mua-hang/hoa-don-ncc',
  thaoTac: {
    xem: xem('hoa-don-ncc'),
    them: { quyen: 'mua-hang:hoa-don-ncc-lap', nhan: 'Thêm / nhập / đọc hoá đơn', loai: 'ghi' },
    sua: { quyen: 'mua-hang:hoa-don-ncc-sua', nhan: 'Sửa', loai: 'ghi' },
    huy: { quyen: 'mua-hang:hoa-don-ncc-huy', nhan: 'Huỷ', loai: 'huy' },
  },
});
// [2026-12-12 Nguyễn Văn Thủy] HDTT — MH40 báo cáo hoá đơn thay thế / điều chỉnh: chuỗi HĐ gốc → phiếu nhập → HĐ mới, xử lý một bấm (đóng góp)
dangKyManHinh({ key: 'mua-hang.hoa-don-thay-the', ma: 'MH40', nhom, nhan: 'Hoá đơn thay thế, điều chỉnh', duongDan: '/mua-hang/hoa-don-thay-the', thaoTac: {
  xem: { quyen: 'mua-hang:hoa-don-ncc-xem', nhan: 'Xem', loai: 'xem', lenh: [L('GET', '/api/v1/purchase/invoices/thay-the')] },
  xuLy: { quyen: 'mua-hang:hoa-don-ncc-sua', nhan: 'Xử lý (bỏ ghi sổ phiếu, thay hoá đơn)', loai: 'ghi', lenh: [L('POST', '/api/v1/purchase/invoices/:id/xu-ly-thay-the')] },
} });

// ---------------- Tồn max & đặt hàng — MH16, MH17, MH19, MH18
dangKyManHinh({
  key: 'mua-hang.ton-max', ma: 'MH16', nhom, nhan: 'Tồn max', duongDan: '/mua-hang/ton-max',
  thaoTac: {
    xem: xem('ton-max'),
    sua: { quyen: 'mua-hang:ton-max-sua', nhan: 'Ghi tồn max / cài riêng từng mã', loai: 'ghi' },
  },
});
dangKyManHinh({
  key: 'mua-hang.dang-ky-max', ma: 'MH17', nhom, nhan: 'Phiếu đăng ký tồn max', duongDan: '/mua-hang/dang-ky-max',
  thaoTac: {
    xem: xem('dang-ky-max'),
    them: { quyen: 'mua-hang:dang-ky-max-lap', nhan: 'Thêm', loai: 'ghi' },
    sua: { quyen: 'mua-hang:dang-ky-max-sua', nhan: 'Sửa', loai: 'ghi' },
    duyet: { quyen: 'mua-hang:dang-ky-max-duyet', nhan: 'Duyệt (ghi tồn max)', loai: 'ghi' },
    huy: { quyen: 'mua-hang:dang-ky-max-huy', nhan: 'Huỷ', loai: 'huy' },
  },
});
dangKyManHinh({
  key: 'mua-hang.chuyen-shop', ma: 'MH19', nhom, nhan: 'Điều chuyển hàng về cửa hàng', duongDan: '/mua-hang/chuyen-shop',
  thaoTac: {
    xem: xem('chuyen-shop'),
    them: { quyen: 'mua-hang:chuyen-shop-lap', nhan: 'Chốt đề nghị chuyển', loai: 'ghi' },
    xong: { quyen: 'mua-hang:chuyen-shop-xong', nhan: 'Đánh dấu đã lên phiếu / mở lại', loai: 'ghi' },
    huy: { quyen: 'mua-hang:chuyen-shop-huy', nhan: 'Huỷ đề nghị', loai: 'huy' },
  },
});
dangKyManHinh({
  key: 'mua-hang.cong-thuc', ma: 'MH18', nhom, nhan: 'Công thức đặt hàng', duongDan: '/mua-hang/cong-thuc',
  thaoTac: {
    xem: xem('cong-thuc'),
    sua: { quyen: 'mua-hang:cong-thuc-sua', nhan: 'Lưu công thức', loai: 'ghi', lenh: [L('PUT', '/api/v1/stock/formulas/:branchCode')] },
  },
});

// ---------------- Danh mục / cấu hình mua hàng (lệnh giữ catalog:write / settings:write, gác thêm qua lenh)
// [2026-11-30 06:00 AM Nguyễn Văn Thủy] bỏ màn Hồ sơ nhà cung cấp (MH01); quyền sửa giá mua chuyển sang Hợp đồng mua hàng (MH29) (đóng góp)
dangKyManHinh({
  key: 'mua-hang.chinh-sach', ma: 'MH04', nhom, nhan: 'Chính sách mua hàng', duongDan: '/mua-hang/chinh-sach',
  thaoTac: {
    xem: xem('chinh-sach'),
    them: { quyen: 'mua-hang:chinh-sach-lap', nhan: 'Thêm', loai: 'ghi', lenh: [L('POST', '/api/v1/purchase/policies')] },
    sua: { quyen: 'mua-hang:chinh-sach-sua', nhan: 'Sửa', loai: 'ghi',
      lenh: [L('PUT', '/api/v1/purchase/policies/:id')] }, // HMTUAN: điều chuyển hạn mức chuyển sang quyền Điều chỉnh hạn mức (MH05)
    huy: { quyen: 'mua-hang:chinh-sach-xoa', nhan: 'Xoá', loai: 'huy', lenh: [L('DELETE', '/api/v1/purchase/policies/:id')] },
  },
});
// [2026-11-18 12:00 AM Nguyễn Văn Thủy] Hợp đồng mua hàng (MH29) + Công nợ theo hợp đồng (MH30) (đóng góp)
dangKyManHinh({
  key: 'mua-hang.hop-dong', ma: 'MH29', nhom, nhan: 'Hợp đồng mua hàng', duongDan: '/mua-hang/hop-dong',
  thaoTac: {
    giaMua: { quyen: 'mua-hang:gia-mua-sua', nhan: 'Thêm / sửa / xoá mặt hàng & giá mua NCC', loai: 'ghi',
      lenh: [L('POST', '/api/v1/purchase/supplier-products'), L('POST', '/api/v1/purchase/contracts/adopt-prices'), L('DELETE', '/api/v1/purchase/supplier-products/:id')] }, xem: xem('hop-dong'), sua: { quyen: 'mua-hang:hop-dong-sua', nhan: 'Thêm / sửa / gửi duyệt / huỷ / thanh lý', loai: 'ghi', lenh: [L('PUT', '/api/v1/purchase/contracts'), L('POST', '/api/v1/purchase/contracts/import'), L('POST', '/api/v1/purchase/contracts/submit'), L('POST', '/api/v1/purchase/contracts/cancel'), L('PUT', '/api/v1/purchase/contracts/appendices'), L('POST', '/api/v1/purchase/contracts/appendices/submit'), L('POST', '/api/v1/purchase/contracts/appendices/cancel'), L('PUT', '/api/v1/purchase/contract-applications'), L('POST', '/api/v1/purchase/contract-applications/:id/submit'), L('POST', '/api/v1/purchase/contract-applications/:id/cancel'), L('POST', '/api/v1/purchase/contract-applications/cancel-drafts')] },
    // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ3 tài liệu 30: duyệt / từ chối hợp đồng (đóng góp)
    duyet: { quyen: 'mua-hang:hop-dong-duyet', nhan: 'Duyệt / từ chối hợp đồng', loai: 'ghi', lenh: [L('POST', '/api/v1/purchase/contracts/approve'), L('POST', '/api/v1/purchase/contracts/reject'), L('POST', '/api/v1/purchase/contracts/appendices/approve'), L('POST', '/api/v1/purchase/contracts/appendices/reject'), L('POST', '/api/v1/purchase/contract-applications/:id/approve'), L('POST', '/api/v1/purchase/contract-applications/:id/reject')] } },
});
dangKyManHinh({
  key: 'mua-hang.cong-no-hop-dong', ma: 'MH30', nhom, nhan: 'Công nợ phải trả theo hợp đồng', duongDan: '/mua-hang/cong-no-hop-dong',
  thaoTac: { xem: { quyen: 'mua-hang:hop-dong-xem', nhan: 'Xem', loai: 'xem' } },
});
// [2026-11-21 12:00 AM Nguyễn Văn Thủy] báo cáo theo hợp đồng / chính sách (MH32–MH35) (đóng góp)
dangKyManHinh({ key: 'mua-hang.thuc-hien-chinh-sach', ma: 'MH32', nhom, nhan: 'Tình hình thực hiện chính sách mua hàng', duongDan: '/mua-hang/thuc-hien-chinh-sach', thaoTac: { xem: { quyen: 'mua-hang:hop-dong-xem', nhan: 'Xem', loai: 'xem', lenh: [L('GET', '/api/v1/purchase/policy-execution')] } } });
// [2026-12-12 12:30 AM Nguyễn Văn Thủy] SSCS — MH39 so sánh chính sách giữa các chi nhánh (đóng góp)
dangKyManHinh({ key: 'mua-hang.so-sanh-chinh-sach', ma: 'MH39', nhom, nhan: 'So sánh chính sách giữa các chi nhánh', duongDan: '/mua-hang/so-sanh-chinh-sach', thaoTac: { xem: { quyen: 'mua-hang:chinh-sach-xem', nhan: 'Xem', loai: 'xem' } } });
dangKyManHinh({ key: 'mua-hang.chinh-sach-hop-dong', ma: 'MH33', nhom, nhan: 'Tổng hợp chính sách theo hợp đồng', duongDan: '/mua-hang/chinh-sach-theo-hop-dong', thaoTac: { xem: { quyen: 'mua-hang:hop-dong-xem', nhan: 'Xem', loai: 'xem' } } });
dangKyManHinh({ key: 'mua-hang.doi-chieu-gia-hop-dong', ma: 'MH34', nhom, nhan: 'Đối chiếu giá mua theo hợp đồng', duongDan: '/mua-hang/doi-chieu-gia-hop-dong', thaoTac: { xem: { quyen: 'mua-hang:hop-dong-xem', nhan: 'Xem', loai: 'xem', lenh: [L('GET', '/api/v1/purchase/contract-prices')] } } });
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.3: rà soát trước chuyển đổi hợp đồng (đóng góp)
// [2026-11-30 01:30 AM Nguyễn Văn Thủy] HD — GĐ12: màn của CHI NHÁNH — hợp đồng HO áp cho chi nhánh, đăng ký, chính sách của chi nhánh (đóng góp)
dangKyManHinh({ key: 'mua-hang.hop-dong-chi-nhanh', ma: 'MH37', nhom, nhan: 'Hợp đồng theo đơn vị', duongDan: '/mua-hang/hop-dong-chi-nhanh', thaoTac: {
  xem: { quyen: 'mua-hang:hop-dong-xem', nhan: 'Xem', loai: 'xem', lenh: [L('GET', '/api/v1/purchase/branch-contracts')] },
  dungLai: { quyen: 'mua-hang:hop-dong-sua', nhan: 'Áp chung / sao chép chính sách chi nhánh khác', loai: 'ghi', lenh: [L('POST', '/api/v1/purchase/policies/branch-share')] },
} });
// [2026-12-11 08:30 PM Nguyễn Văn Thủy] BGM — Bảng giá mua: so sánh giá NCC theo hợp đồng, tạo đơn đặt nháp (lập đơn theo quyền chứng từ MH11) (đóng góp)
dangKyManHinh({ key: 'mua-hang.bang-gia-mua', ma: 'MH38', nhom, nhan: 'Bảng giá mua', duongDan: '/mua-hang/bang-gia-mua', thaoTac: { xem: { quyen: 'mua-hang:hop-dong-xem', nhan: 'Xem', loai: 'xem' } } });
dangKyManHinh({ key: 'mua-hang.ra-soat-hop-dong', ma: 'MH36', nhom, nhan: 'Rà soát chứng từ không đáp ứng điều kiện hợp đồng', duongDan: '/mua-hang/ra-soat-hop-dong', thaoTac: { xem: { quyen: 'mua-hang:hop-dong-xem', nhan: 'Xem', loai: 'xem', lenh: [L('GET', '/api/v1/purchase/contract-audit')] } } });
dangKyManHinh({ key: 'mua-hang.thuc-hien-hop-dong', ma: 'MH35', nhom, nhan: 'Tình hình thực hiện hợp đồng mua hàng', duongDan: '/mua-hang/thuc-hien-hop-dong', thaoTac: { xem: { quyen: 'mua-hang:hop-dong-xem', nhan: 'Xem', loai: 'xem', lenh: [L('GET', '/api/v1/purchase/contract-execution'), L('GET', '/api/v1/purchase/contract-execution-units'), L('GET', '/api/v1/purchase/contract-progress'), L('GET', '/api/v1/purchase/contract-pending')] } } });
dangKyManHinh({
  key: 'mua-hang.cai-dat', ma: 'MH12', nhom, nhan: 'Cài đặt mua hàng', duongDan: '/mua-hang/cai-dat',
  thaoTac: { xem: xem('cai-dat'), sua: { quyen: 'mua-hang:cai-dat-sua', nhan: 'Lưu cài đặt', loai: 'ghi', lenh: [L('PUT', '/api/v1/purchase/settings')], goc: 'settings:write' } }, // [2026-11-14 07:30 PM kiennt] PHAN-QUYEN — goc (đóng góp)
});
dangKyManHinh({
  key: 'mua-hang.bien-the', ma: 'MH26', nhom, nhan: 'Tách / gộp mã con khi đặt hàng', duongDan: '/mua-hang/bien-the',
  thaoTac: { xem: { ...xem('bien-the'), lenh: [L('GET', '/api/v1/purchase/variants')] }, sua: { quyen: 'mua-hang:bien-the-sua', nhan: 'Lưu đuôi mã tách riêng', loai: 'ghi', lenh: [L('PUT', '/api/v1/purchase/variants')] } },
});
dangKyManHinh({
  key: 'mua-hang.khoi-dau', ma: 'MH20', nhom, nhan: 'Nhập dữ liệu khởi đầu', duongDan: '/mua-hang/khoi-dau',
  thaoTac: {
    xem: xem('khoi-dau'),
    nhap: { quyen: 'mua-hang:khoi-dau-nhap', nhan: 'Ghi dữ liệu khởi đầu (giá mua, cân tồn, tồn max)', loai: 'ghi',
      lenh: [L('POST', '/api/v1/stock/init/prices/import'), L('POST', '/api/v1/stock/init/reconcile/import'), L('POST', '/api/v1/stock/init/max/import')] },
  },
});

// ---------------- Báo cáo chỉ xem (lệnh đọc riêng của màn đổi quyền tại chỗ sang "xem")
const baoCao = (key: string, ma: string, nhan: string, duongDan: string) =>
  dangKyManHinh({ key: `mua-hang.${key}`, ma, nhom, nhan, duongDan, thaoTac: { xem: xem(key) } });
// [2026-12-11 04:00 PM Nguyễn Văn Thủy] HMTUAN — MH05 thêm thao tác Điều chỉnh hạn mức (quyền riêng): phân bổ tuần, điều chuyển (đóng góp)
dangKyManHinh({ key: 'mua-hang.han-muc', ma: 'MH05', nhom, nhan: 'Hạn mức & công nợ đến hạn', duongDan: '/mua-hang/han-muc', thaoTac: { xem: xem('han-muc'),
  dieuChinh: { quyen: 'mua-hang:han-muc-dieu-chinh', nhan: 'Điều chỉnh hạn mức (phân bổ tuần, điều chuyển)', loai: 'ghi', lenh: [L('PUT', '/api/v1/purchase/policies/:id/week-limit'), L('POST', '/api/v1/purchase/policies/:id/transfer-limit')] } } });
baoCao('thuong', 'MH06', 'Tính chiết khấu, thưởng cuối kỳ', '/mua-hang/thuong');
baoCao('lo-han', 'MH08', 'Lô và hạn sử dụng', '/mua-hang/lo-han');
baoCao('qua-tang', 'MH09', 'Quà tặng', '/mua-hang/qua-tang');
baoCao('doi-chieu', 'MH21', 'Đối chiếu đơn đặt hàng và phiếu nhập kho', '/mua-hang/doi-chieu');
baoCao('doi-chieu-hoa-don', 'MH31', 'Đối chiếu hoá đơn', '/mua-hang/doi-chieu-hoa-don'); // [2026-11-21 12:00 AM Nguyễn Văn Thủy] phiếu nhập theo tình trạng hoá đơn, gắn hoá đơn NCC nhận sau (đóng góp)
baoCao('so-kho', 'MH24', 'Sổ kho theo mặt hàng', '/mua-hang/so-kho');
baoCao('ton-kho', 'MH25', 'Tồn kho theo mặt hàng', '/mua-hang/ton-kho');
