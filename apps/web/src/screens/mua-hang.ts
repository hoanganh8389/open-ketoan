// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Mua hàng": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: MUA HÀNG
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const muaHang: AreaFile = {
  area: { key: 'mua-hang', name: 'Mua hàng', icon: 'ShoppingBag', order: 40, description: 'Đơn đặt, nhập hàng, hoá đơn NCC, trả hàng, công nợ và thanh toán NCC', color: '#e8710a', module: 'mua-hang', homeLabel: 'Bàn làm việc', tabs: ['/mua-hang/tong-hop', '/mua-hang/hoa-don-ncc', '/mua-hang/dat-hang', '/mua-hang/han-muc'] },
  screens: [
    {
      id: 'mua-hang.chung-tu', code: 'MH11', name: 'Chứng từ mua hàng', menuKey: 'mh-tong-hop', kind: 'document', area: 'mua-hang', section: 'Hằng ngày', order: 100, module: 'mua-hang', path: '/mua-hang/tong-hop', alsoIn: [{ area: 'mua-hang', section: 'Hằng ngày', order: 104, path: '/mua-hang/tong-hop?loai=payment', name: 'Trả tiền nhà cung cấp', menuKey: 'mh-tra-tien' }], status: 'active',
      actions: {
        read: { permission: 'mua-hang:document-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:20 PM Nguyễn Văn Thủy] VFER-G4 — In / Xuất Excel theo mã riêng (mặc định theo quyền xem) (đóng góp)
        print: { permission: 'mua-hang:document-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:document-export', label: 'Xuất Excel', kind: 'export' },
        create: { permission: 'mua-hang:document-create', label: 'Thêm', kind: 'write' },
        update: { permission: 'mua-hang:document-update', label: 'Sửa nháp / chờ duyệt', kind: 'write' },
        submit: { permission: 'mua-hang:document-submit', label: 'Gửi duyệt', kind: 'write' },
        approve: { permission: 'mua-hang:document-approve', label: 'Duyệt / ghi sổ', kind: 'write' },
        unapprove: { permission: 'mua-hang:document-unapprove', label: 'Bỏ duyệt', kind: 'cancel' },
        cancel: { permission: 'mua-hang:document-cancel', label: 'Huỷ', kind: 'cancel' },
        approveException: { permission: 'mua-hang:document-approve-exception', label: 'Duyệt ngoại lệ / rà soát nhập ngoài đơn', kind: 'write' },
        // [2026-12-29 04:46 PM Nguyễn Văn Thủy] THANH-NUT-CHUNG — các khâu duyệt nhiều cấp (hộp Khâu duyệt) khai ở màn: bảng phân quyền, kiểm kê nút thấy đủ (đóng góp)
        orderCheck: { permission: 'mua-hang:order-check', label: 'Kiểm đơn', kind: 'write' },
        orderApprove: { permission: 'mua-hang:order-approve', label: 'Duyệt đơn', kind: 'write' },
        orderApproveFinal: { permission: 'mua-hang:order-approve-final', label: 'GĐCN duyệt đơn vượt ngưỡng', kind: 'write' },
        receiptConfirm: { permission: 'mua-hang:receipt-confirm', label: 'Xác nhận nhận hàng', kind: 'write' },
        receiptInvoiceCheck: { permission: 'mua-hang:receipt-invoice-check', label: 'Kiểm hoá đơn', kind: 'write' },
        receiptPost: { permission: 'mua-hang:receipt-post', label: 'Ghi sổ phiếu nhập', kind: 'write' },
      },
    },
    {
      id: 'mua-hang.hoa-don-ncc', code: 'MH22', name: 'Xử lý hoá đơn đầu vào', menuKey: 'mh-hoa-don-ncc', kind: 'document', area: 'mua-hang', section: 'Hằng ngày', order: 101, module: 'mua-hang', path: '/mua-hang/hoa-don-ncc', status: 'active',
      actions: {
        read: { permission: 'mua-hang:supplier-invoice-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:20 PM Nguyễn Văn Thủy] VFER-G4 — In / Xuất Excel theo mã riêng (mặc định theo quyền xem) (đóng góp)
        print: { permission: 'mua-hang:supplier-invoice-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:supplier-invoice-export', label: 'Xuất Excel', kind: 'export' },
        create: { permission: 'mua-hang:supplier-invoice-create', label: 'Thêm / nhập / đọc hoá đơn', kind: 'write' },
        update: { permission: 'mua-hang:supplier-invoice-update', label: 'Sửa', kind: 'write' },
        cancel: { permission: 'mua-hang:supplier-invoice-cancel', label: 'Huỷ', kind: 'cancel' },
        // [2026-12-29 06:02 PM Nguyễn Văn Thủy] VFER-G4 — Nhận hoá đơn vào phiếu nhập: máy chủ gác documents/:id/attach-invoice bằng document-approve (đóng góp)
        attachInvoice: { permission: 'mua-hang:document-approve', label: 'Nhận hoá đơn vào phiếu nhập', kind: 'write' },
      },
    },
    {
      id: 'mua-hang.doi-chieu-hoa-don', code: 'MH31', name: 'Nhận hoá đơn', menuKey: 'mh-doi-chieu-hoa-don', kind: 'report', area: 'mua-hang', section: 'Hằng ngày', order: 102, module: 'mua-hang', path: '/mua-hang/doi-chieu-hoa-don', status: 'active',
      actions: {
        read: { permission: 'mua-hang:invoice-match-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:20 PM Nguyễn Văn Thủy] VFER-G4 — In / Xuất Excel theo mã riêng (mặc định theo quyền xem) (đóng góp)
        print: { permission: 'mua-hang:invoice-match-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:invoice-match-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'mua-hang.han-muc', code: 'MH05', name: 'Công nợ phải trả nhà cung cấp', menuKey: 'mh-han-muc', kind: 'document', area: 'mua-hang', section: 'Hằng ngày', order: 103, module: 'mua-hang', path: '/mua-hang/han-muc', status: 'active',
      actions: {
        read: { permission: 'mua-hang:credit-limit-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:20 PM Nguyễn Văn Thủy] VFER-G4 — In / Xuất Excel theo mã riêng (mặc định theo quyền xem) (đóng góp)
        print: { permission: 'mua-hang:credit-limit-print', label: 'In', kind: 'export' },
        adjust: { permission: 'mua-hang:credit-limit-adjust', label: 'Điều chỉnh hạn mức (phân bổ tuần, điều chuyển)', kind: 'write' },
      },
    },
    {
      id: 'mua-hang.dang-ky-max', code: 'MH17', name: 'Phiếu đăng ký định mức tồn kho tối đa', menuKey: 'mh-dang-ky-max', kind: 'document', area: 'mua-hang', section: 'Đặt hàng', order: 200, module: 'mua-hang', path: '/mua-hang/dang-ky-max', status: 'active',
      actions: {
        read: { permission: 'mua-hang:max-stock-request-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:20 PM Nguyễn Văn Thủy] VFER-G4 — In / Xuất Excel theo mã riêng (mặc định theo quyền xem) (đóng góp)
        print: { permission: 'mua-hang:max-stock-request-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:max-stock-request-export', label: 'Xuất Excel', kind: 'export' },
        create: { permission: 'mua-hang:max-stock-request-create', label: 'Thêm', kind: 'write' },
        update: { permission: 'mua-hang:max-stock-request-update', label: 'Sửa', kind: 'write' },
        approve: { permission: 'mua-hang:max-stock-request-approve', label: 'Duyệt (ghi tồn max)', kind: 'write' },
        cancel: { permission: 'mua-hang:max-stock-request-cancel', label: 'Huỷ', kind: 'cancel' },
      },
    },
    {
      id: 'mua-hang.ton-max', code: 'MH16', name: 'Định mức tồn kho tối đa', menuKey: 'mh-ton-max', kind: 'document', area: 'mua-hang', section: 'Đặt hàng', order: 201, module: 'mua-hang', path: '/mua-hang/ton-max', status: 'active',
      actions: {
        read: { permission: 'mua-hang:max-stock-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:20 PM Nguyễn Văn Thủy] VFER-G4 — In / Xuất Excel theo mã riêng (mặc định theo quyền xem) (đóng góp)
        print: { permission: 'mua-hang:max-stock-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:max-stock-export', label: 'Xuất Excel', kind: 'export' },
        update: { permission: 'mua-hang:max-stock-update', label: 'Ghi tồn max / cài riêng từng mã', kind: 'write' },
      },
    },
    {
      id: 'mua-hang.cong-thuc', code: 'MH18', name: 'Công thức đặt hàng', menuKey: 'mh-cong-thuc', kind: 'document', area: 'mua-hang', section: 'Đặt hàng', order: 202, module: 'mua-hang', path: '/mua-hang/cong-thuc', status: 'active',
      actions: {
        read: { permission: 'mua-hang:order-formula-read', label: 'Xem', kind: 'read' },
        update: { permission: 'mua-hang:order-formula-update', label: 'Lưu công thức', kind: 'write' },
      },
    },
    {
      id: 'mua-hang.cn-dat-hang', code: 'MH02', name: 'Phân tích đặt hàng', menuKey: 'mh-dat-hang', kind: 'report', area: 'mua-hang', section: 'Đặt hàng', order: 203, module: 'mua-hang', path: '/mua-hang/dat-hang', status: 'active',
      actions: {
        read: { permission: 'mua-hang:report-order-analysis-read', label: 'Xem', kind: 'export' },
        print: { permission: 'mua-hang:report-order-analysis-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:report-order-analysis-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'mua-hang.bang-gia-mua', code: 'MH38', name: 'Bảng giá mua', menuKey: 'mh-bang-gia-mua', kind: 'report', area: 'mua-hang', section: 'Đặt hàng', order: 204, module: 'mua-hang', path: '/mua-hang/bang-gia-mua', status: 'active',
      actions: {
        read: { permission: 'mua-hang:contract-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:20 PM Nguyễn Văn Thủy] VFER-G4 — In / Xuất Excel theo mã riêng (mặc định theo quyền xem) (đóng góp)
        print: { permission: 'mua-hang:purchase-price-list-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:purchase-price-list-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'mua-hang.chuyen-shop', code: 'MH19', name: 'Điều chuyển hàng về cửa hàng', menuKey: 'mh-chuyen-shop', kind: 'document', area: 'mua-hang', section: 'Đặt hàng', order: 205, module: 'mua-hang', path: '/mua-hang/chuyen-shop', status: 'active',
      actions: {
        read: { permission: 'mua-hang:store-transfer-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:20 PM Nguyễn Văn Thủy] VFER-G4 — In / Xuất Excel theo mã riêng (mặc định theo quyền xem) (đóng góp)
        print: { permission: 'mua-hang:store-transfer-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:store-transfer-export', label: 'Xuất Excel', kind: 'export' },
        create: { permission: 'mua-hang:store-transfer-create', label: 'Chốt đề nghị chuyển', kind: 'write' },
        complete: { permission: 'mua-hang:store-transfer-complete', label: 'Đánh dấu đã lên phiếu / mở lại', kind: 'write' },
        cancel: { permission: 'mua-hang:store-transfer-cancel', label: 'Huỷ đề nghị', kind: 'cancel' },
      },
    },
    {
      id: 'mua-hang.thuong', code: 'MH06', name: 'Tính chiết khấu, thưởng cuối kỳ', menuKey: 'mh-thuong', kind: 'report', area: 'mua-hang', section: 'Định kỳ', order: 300, module: 'mua-hang', path: '/mua-hang/thuong', status: 'active',
      actions: {
        read: { permission: 'mua-hang:rebate-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'mua-hang.cn-phan-bo', code: 'MH07', name: 'Phân bổ & giá vốn thực tế', menuKey: 'mh-phan-bo', kind: 'document', area: 'mua-hang', section: 'Định kỳ', order: 301, module: 'mua-hang', path: '/mua-hang/phan-bo', status: 'active',
      actions: {
        read: { permission: 'mua-hang:cost-allocation-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'mua-hang.lo-han', code: 'MH08', name: 'Lô và hạn sử dụng', menuKey: 'mh-lo-han', kind: 'report', area: 'mua-hang', section: 'Định kỳ', order: 302, module: 'mua-hang', path: '/mua-hang/lo-han', status: 'active',
      actions: {
        read: { permission: 'mua-hang:lot-expiry-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:20 PM Nguyễn Văn Thủy] VFER-G4 — In / Xuất Excel theo mã riêng (mặc định theo quyền xem) (đóng góp)
        print: { permission: 'mua-hang:lot-expiry-print', label: 'In', kind: 'export' },
      },
    },
    {
      id: 'mua-hang.qua-tang', code: 'MH09', name: 'Quà tặng', menuKey: 'mh-qua-tang', kind: 'report', area: 'mua-hang', section: 'Định kỳ', order: 303, module: 'mua-hang', path: '/mua-hang/qua-tang', status: 'active',
      actions: {
        read: { permission: 'mua-hang:gift-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'ke-toan.cn-cong-no-phai-tra', code: 'CN03', name: 'Ghi tăng, giảm công nợ phải trả', menuKey: 'cn-phai-tra', kind: 'document', area: 'mua-hang', section: 'Công nợ phải trả', order: 400, module: 'ke-toan', path: '/cong-no/phai-tra', alsoIn: [{ area: 'tong-hop', section: 'Công nợ', order: 202 }, { area: 'phan-rieng', section: 'Công nợ', order: 402 }], status: 'active',
      actions: {
        read: { permission: 'ke-toan:payable-adjustment-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 05:47 PM Nguyễn Văn Thủy] VFER-G4 — nút Thêm khai ở màn (trước gắn cứng documents:write trong trang): phiếu ghi tăng / giảm nợ = phiếu kế toán (manual), máy chủ chặn bằng mã này (đóng góp)
        create: { permission: 'ke-toan:journal-voucher-create', label: 'Thêm', kind: 'write', base: 'documents:write' },
      },
    },
    {
      id: 'ke-toan.cn-cong-no-dat-coc', code: 'CN04', name: 'Đặt cọc, trả trước', menuKey: 'cn-dat-coc', kind: 'document', area: 'mua-hang', section: 'Công nợ phải trả', order: 401, module: 'ke-toan', path: '/cong-no/dat-coc', alsoIn: [{ area: 'ban-hang', section: 'Công nợ phải thu', order: 402 }, { area: 'tong-hop', section: 'Công nợ', order: 203 }, { area: 'phan-rieng', section: 'Công nợ', order: 404 }], status: 'active',
      actions: {
        read: { permission: 'ke-toan:debt-deposit-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 05:47 PM Nguyễn Văn Thủy] VFER-G4 — tạm giữ mã chung như trước (phiếu sinh ra là thu / chi / báo có / báo nợ tuỳ lựa chọn trong form — việc kế: nút Thêm chọn loại, mỗi loại một mã quyền quy:*) (đóng góp)
        create: { permission: 'documents:write', label: 'Thêm', kind: 'write' },
        // [2026-12-29 06:17 PM Nguyễn Văn Thủy] VFER-G4 — Ghi sổ phiếu đặt cọc: loại phiếu sinh ra theo mục đích + TK tiền (111 / 112), máy chủ chặn từng loại bằng mã quy:* (đóng góp)
        depositReceipt: { permission: 'quy:receipt-voucher-create', label: 'Ghi phiếu thu tiền mặt', kind: 'write', base: 'documents:write' },
        depositPayment: { permission: 'quy:payment-voucher-create', label: 'Ghi phiếu chi tiền mặt', kind: 'write', base: 'documents:write' },
        depositBankReceipt: { permission: 'quy:bank-credit-create', label: 'Ghi báo có', kind: 'write', base: 'documents:write' },
        depositBankPayment: { permission: 'quy:bank-debit-create', label: 'Ghi báo nợ', kind: 'write', base: 'documents:write' },
      },
    },
    {
      id: 'ke-toan.cn-nghiep-vu-can-tru-cong-no', code: 'BT03', name: 'Cấn trừ công nợ', menuKey: 'can-tru-cong-no', kind: 'document', area: 'mua-hang', section: 'Công nợ phải trả', order: 403, module: 'ke-toan', path: '/nghiep-vu/can-tru-cong-no', alsoIn: [{ area: 'ban-hang', section: 'Công nợ phải thu', order: 403 }, { area: 'tong-hop', section: 'Công nợ', order: 205 }, { area: 'phan-rieng', section: 'Công nợ', order: 403 }], status: 'active',
      actions: {
        read: { permission: 'ke-toan:debt-offset-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'mua-hang.cn-bao-cao', code: 'MH23', name: 'Sổ chi tiết mua hàng', menuKey: 'mh-bao-cao', kind: 'report', area: 'mua-hang', section: 'Mua hàng', order: 5100, zone: 'reports', module: 'mua-hang', path: '/mua-hang/bao-cao', status: 'active',
      actions: {
        read: { permission: 'mua-hang:report-purchase-detail-read', label: 'Xem', kind: 'export' },
        print: { permission: 'mua-hang:report-purchase-detail-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:report-purchase-detail-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'mua-hang.cn-tong-hop-mat-hang', code: 'MH23A', name: 'Tổng hợp mua hàng theo mặt hàng', menuKey: 'mh-th-mat-hang', kind: 'report', area: 'mua-hang', section: 'Mua hàng', order: 5101, zone: 'reports', module: 'mua-hang', path: '/mua-hang/tong-hop-mat-hang', status: 'active',
      actions: {
        read: { permission: 'mua-hang:report-summary-by-item-read', label: 'Xem', kind: 'export' },
        print: { permission: 'mua-hang:report-summary-by-item-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:report-summary-by-item-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'mua-hang.cn-tong-hop-chi-nhanh', code: 'MH23B', name: 'Tổng hợp mua hàng theo chi nhánh', menuKey: 'mh-th-chi-nhanh', kind: 'report', area: 'mua-hang', section: 'Mua hàng', order: 5102, zone: 'reports', module: 'mua-hang', path: '/mua-hang/tong-hop-chi-nhanh', status: 'active',
      actions: {
        read: { permission: 'mua-hang:report-summary-by-branch-read', label: 'Xem', kind: 'export' },
        print: { permission: 'mua-hang:report-summary-by-branch-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:report-summary-by-branch-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'mua-hang.cn-tong-hop-nhom-hang', code: 'MH23C', name: 'Tổng hợp mua hàng theo ngành, nhãn, nhóm hàng', menuKey: 'mh-th-nhom-hang', kind: 'report', area: 'mua-hang', section: 'Mua hàng', order: 5103, zone: 'reports', module: 'mua-hang', path: '/mua-hang/tong-hop-nhom-hang', status: 'active',
      actions: {
        read: { permission: 'mua-hang:report-summary-by-group-read', label: 'Xem', kind: 'export' },
        print: { permission: 'mua-hang:report-summary-by-group-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:report-summary-by-group-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'kho.cn-ton-theo-lo', code: 'KHO05', name: 'Tổng hợp tồn kho theo lô, hạn dùng', menuKey: 'mh-bao-cao-lo-han', kind: 'report', area: 'mua-hang', section: 'Mua hàng', order: 5104, zone: 'reports', module: 'kho', path: '/kho/ton-theo-lo', alsoIn: [{ area: 'kho', section: 'Kho', order: 5106, zone: 'reports' }], status: 'active',
      actions: {
        read: { permission: 'kho:report-stock-by-lot-read', label: 'Xem', kind: 'export' },
        print: { permission: 'kho:report-stock-by-lot-print', label: 'In', kind: 'export' },
        export: { permission: 'kho:report-stock-by-lot-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'mua-hang.doi-chieu', code: 'MH21', name: 'Tình hình thực hiện đơn mua hàng', menuKey: 'mh-doi-chieu', kind: 'report', area: 'mua-hang', section: 'Mua hàng', order: 5105, zone: 'reports', module: 'mua-hang', path: '/mua-hang/doi-chieu', status: 'active',
      actions: {
        read: { permission: 'mua-hang:order-match-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:20 PM Nguyễn Văn Thủy] VFER-G4 — In / Xuất Excel theo mã riêng (mặc định theo quyền xem) (đóng góp)
        print: { permission: 'mua-hang:order-match-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:order-match-export', label: 'Xuất Excel', kind: 'export' },
        // [2026-12-29 06:02 PM Nguyễn Văn Thủy] VFER-G4 — nút Chốt đơn ở sổ bốn bên: máy chủ gác order-four-way/:id/close bằng document-approve (đóng góp)
        orderClose: { permission: 'mua-hang:document-approve', label: 'Chốt đơn thiếu / thừa hàng', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-nhat-ky-mua-hang', code: 'ACC77', name: 'Sổ nhật ký mua hàng', menuKey: 'nk-mua-hang', kind: 'report', area: 'mua-hang', section: 'Mua hàng', order: 5106, zone: 'reports', module: 'ke-toan', path: '/bao-cao/nhat-ky-mua-hang', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-purchase-journal-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-purchase-journal-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-purchase-journal-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'mua-hang.cn-nhat-ky', code: 'MH10', name: 'Nhật ký thao tác mua hàng', menuKey: 'mh-nhat-ky', kind: 'report', area: 'mua-hang', section: 'Mua hàng', order: 5107, zone: 'reports', module: 'mua-hang', path: '/mua-hang/nhat-ky', status: 'active',
      actions: {
        read: { permission: 'mua-hang:report-activity-log-read', label: 'Xem', kind: 'export' },
        print: { permission: 'mua-hang:report-activity-log-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:report-activity-log-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'mua-hang.thuc-hien-chinh-sach', code: 'MH32', name: 'Tình hình thực hiện chính sách mua hàng', menuKey: 'mh-thuc-hien-chinh-sach', kind: 'report', area: 'mua-hang', section: 'Hợp đồng & chính sách', order: 5200, zone: 'reports', module: 'mua-hang', path: '/mua-hang/thuc-hien-chinh-sach', status: 'active',
      actions: {
        read: { permission: 'mua-hang:contract-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'mua-hang.thuc-hien-hop-dong', code: 'MH35', name: 'Tình hình thực hiện hợp đồng mua hàng', menuKey: 'mh-thuc-hien-hop-dong', kind: 'report', area: 'mua-hang', section: 'Hợp đồng & chính sách', order: 5201, zone: 'reports', module: 'mua-hang', path: '/mua-hang/thuc-hien-hop-dong', status: 'active',
      actions: {
        read: { permission: 'mua-hang:contract-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'mua-hang.ra-soat-hop-dong', code: 'MH36', name: 'Rà soát chứng từ không đáp ứng điều kiện hợp đồng', menuKey: 'mh-ra-soat-hop-dong', kind: 'report', area: 'mua-hang', section: 'Hợp đồng & chính sách', order: 5202, zone: 'reports', module: 'mua-hang', path: '/mua-hang/ra-soat-hop-dong', status: 'active',
      actions: {
        read: { permission: 'mua-hang:contract-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'mua-hang.chinh-sach-hop-dong', code: 'MH33', name: 'Tổng hợp chính sách theo hợp đồng', menuKey: 'mh-chinh-sach-hop-dong', kind: 'report', area: 'mua-hang', section: 'Hợp đồng & chính sách', order: 5203, zone: 'reports', module: 'mua-hang', path: '/mua-hang/chinh-sach-theo-hop-dong', status: 'active',
      actions: {
        read: { permission: 'mua-hang:contract-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'mua-hang.cn-chi-tiet-chinh-sach', code: 'MH14', name: 'Chi tiết chính sách mua hàng', menuKey: 'mh-bc-chinh-sach', kind: 'report', area: 'mua-hang', section: 'Hợp đồng & chính sách', order: 5204, zone: 'reports', module: 'mua-hang', path: '/mua-hang/chi-tiet-chinh-sach', status: 'active',
      actions: {
        read: { permission: 'mua-hang:report-policy-detail-read', label: 'Xem', kind: 'export' },
        print: { permission: 'mua-hang:report-policy-detail-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:report-policy-detail-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'mua-hang.doi-chieu-gia-hop-dong', code: 'MH34', name: 'Đối chiếu giá mua theo hợp đồng', menuKey: 'mh-doi-chieu-gia-hop-dong', kind: 'report', area: 'mua-hang', section: 'Hợp đồng & chính sách', order: 5205, zone: 'reports', module: 'mua-hang', path: '/mua-hang/doi-chieu-gia-hop-dong', status: 'active',
      actions: {
        read: { permission: 'mua-hang:contract-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'mua-hang.so-sanh-chinh-sach', code: 'MH39', name: 'So sánh chính sách giữa các chi nhánh', menuKey: 'mh-so-sanh-chinh-sach', kind: 'report', area: 'mua-hang', section: 'Hợp đồng & chính sách', order: 5206, zone: 'reports', module: 'mua-hang', path: '/mua-hang/so-sanh-chinh-sach', status: 'active',
      actions: {
        read: { permission: 'mua-hang:policy-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-cong-no-phai-tra', code: 'ACC38B', name: 'Tổng hợp công nợ phải trả nhà cung cấp', menuKey: 'th-phai-tra', kind: 'report', area: 'mua-hang', section: 'Công nợ phải trả', order: 5300, zone: 'reports', module: 'ke-toan', path: '/bao-cao/cong-no-phai-tra', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-payable-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-payable-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-payable-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-chi-tiet-thanh-toan', code: 'ACC81', name: 'Chi tiết công nợ phải trả nhà cung cấp', menuKey: 'ct-thanh-toan', kind: 'report', area: 'mua-hang', section: 'Công nợ phải trả', order: 5301, zone: 'reports', module: 'ke-toan', path: '/bao-cao/chi-tiet-thanh-toan', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-payable-detail-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-payable-detail-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-payable-detail-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'mua-hang.cong-no-hop-dong', code: 'MH30', name: 'Công nợ phải trả theo hợp đồng', menuKey: 'mh-cong-no-hop-dong', kind: 'report', area: 'mua-hang', section: 'Công nợ phải trả', order: 5302, zone: 'reports', module: 'mua-hang', path: '/mua-hang/cong-no-hop-dong', status: 'active',
      actions: {
        read: { permission: 'mua-hang:contract-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'ke-toan.cn-cong-no-doi-chieu', code: 'CN07', name: 'Biên bản đối chiếu công nợ', menuKey: 'cn-doi-chieu', kind: 'document', area: 'mua-hang', section: 'Công nợ phải trả', order: 5303, zone: 'reports', module: 'ke-toan', path: '/cong-no/doi-chieu', alsoIn: [{ area: 'ban-hang', section: 'Công nợ phải thu', order: 5207, zone: 'reports' }, { area: 'tong-hop', section: 'Công nợ', order: 207 }, { area: 'phan-rieng', section: 'Công nợ', order: 407 }], status: 'active',
      actions: {
        read: { permission: 'ke-toan:debt-confirmation-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-tuoi-no', code: 'ACC67', name: 'Phân tích công nợ theo tuổi nợ', menuKey: 'tuoi-no', kind: 'report', area: 'mua-hang', section: 'Công nợ phải trả', order: 5304, zone: 'reports', module: 'ke-toan', path: '/bao-cao/tuoi-no', alsoIn: [{ area: 'ban-hang', section: 'Công nợ phải thu', order: 5203, zone: 'reports' }], status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-debt-aging-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-debt-aging-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-debt-aging-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
  ],
};
