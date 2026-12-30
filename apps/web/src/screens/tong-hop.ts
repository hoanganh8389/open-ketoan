// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Tổng hợp": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: TỔNG HỢP
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const tongHop: AreaFile = {
  area: { key: 'tong-hop', name: 'Tổng hợp', icon: 'Network', order: 110, description: 'Phiếu điều chỉnh kế toán, kết chuyển lãi lỗ, khóa sổ, báo cáo tài chính', color: '#1f66a3', module: 'ke-toan', homeLabel: 'Quy trình', tabs: ['/chung-tu', '/nghiep-vu/phieu-ke-toan', '/nghiep-vu/ket-chuyen', '/tong-hop/lap-bctc', '/cau-hinh/ky-ke-toan'], upcoming: [{ section: '', names: ['Đề nghị quyết toán tạm ứng'] }] },
  screens: [
    {
      id: 'ke-toan.cn-chung-tu', code: 'ACC14', name: 'Chứng từ chờ vào sổ', menuKey: 'ds-chung-tu', kind: 'document', area: 'tong-hop', section: '', order: 100, module: 'ke-toan', path: '/chung-tu', status: 'active',
      actions: {
        read: { permission: 'ke-toan:pending-document-read', label: 'Xem', kind: 'read' },
        post: { permission: 'documents:write', label: 'Định khoản / kéo chứng từ', kind: 'write' },
        settings: { permission: 'settings:write', label: 'Kết nối, chế độ định khoản', kind: 'write' },
        // [2026-12-30 06:38 AM Nguyễn Văn Thủy] VFER-D2 — danh sách kết nối máy chủ gác documents:read (khác quyền xem màn): khai thành thao tác để nút khoá có tên + lý do (đóng góp)
        connections: { permission: 'documents:read', label: 'Xem kết nối hệ thống khác', kind: 'read' },
        reviewAll: { permission: 'documents:edit-all', label: 'Xử lý mục bể chờ của người khác', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.phieu-ke-toan', code: 'ACC16', name: 'Phiếu điều chỉnh kế toán', menuKey: 'phieu-ke-toan', kind: 'document', area: 'tong-hop', section: '', order: 101, module: 'ke-toan', path: '/nghiep-vu/phieu-ke-toan', status: 'active',
      actions: {
        read: { permission: 'ke-toan:journal-voucher-read', label: 'Xem', kind: 'read' },
        create: { permission: 'ke-toan:journal-voucher-create', label: 'Thêm', kind: 'write', base: 'documents:write' },
        update: { permission: 'ke-toan:journal-voucher-update', label: 'Sửa', kind: 'write', base: 'documents:write' },
        cancel: { permission: 'ke-toan:journal-voucher-cancel', label: 'Huỷ', kind: 'cancel', base: 'documents:write' },
        approve: { permission: 'ke-toan:journal-voucher-approve', label: 'Duyệt / ghi sổ', kind: 'write', base: 'documents:write' },
      },
    },
    {
      id: 'ke-toan.phan-bo-chi-phi', code: 'ACC11', name: 'Phân bổ chi phí chung', menuKey: 'phan-bo-chi-phi-chung', kind: 'document', area: 'tong-hop', section: '', order: 102, module: 'ke-toan', path: '/nghiep-vu/phan-bo-chi-phi-chung', status: 'active',
      actions: {
        read: { permission: 'ke-toan:allocation-read', label: 'Xem lần chạy, bảng kê, chi phí chưa gắn đơn vị, báo cáo P&L shop', kind: 'read' },
        run: { permission: 'ke-toan:allocation-run', label: 'Chạy thử, giải trình, gửi duyệt, huỷ (đảo) lần chạy', kind: 'write' },
        approve: { permission: 'ke-toan:allocation-approve', label: 'Duyệt / trả lại, ghi sổ lần chạy; chấp nhận dòng chi phí sai quy tắc; ngưỡng biến động', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.ket-chuyen', code: 'ACC6', name: 'Kết chuyển lãi lỗ', menuKey: 'ket-chuyen', kind: 'document', area: 'tong-hop', section: '', order: 103, module: 'ke-toan', path: '/nghiep-vu/ket-chuyen', status: 'active',
      actions: {
        read: { permission: 'ke-toan:closing-read', label: 'Xem', kind: 'read' },
        run: { permission: 'ke-toan:closing-run', label: 'Kết chuyển', kind: 'write' },
        priorYear: { permission: 'ke-toan:closing-prior-year', label: 'Chuyển lợi nhuận năm trước', kind: 'write' },
        cancel: { permission: 'ke-toan:closing-cancel', label: 'Huỷ kết chuyển', kind: 'cancel', base: 'documents:write' },
        configUpdate: { permission: 'ke-toan:closing-config-update', label: 'Sửa thứ tự / quy tắc kết chuyển', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.lap-bctc', code: 'ACC99', name: 'Lập báo cáo tài chính', menuKey: 'lap-bctc', kind: 'document', area: 'tong-hop', section: '', order: 104, module: 'ke-toan', path: '/tong-hop/lap-bctc', status: 'active',
      actions: {
        read: { permission: 'ke-toan:financial-statement-read', label: 'Xem', kind: 'read' },
        save: { permission: 'ke-toan:financial-statement-save', label: 'Lưu bộ báo cáo', kind: 'write' },
        delete: { permission: 'ke-toan:financial-statement-delete', label: 'Xoá bộ báo cáo', kind: 'cancel' },
        consolidate: { permission: 'ke-toan:financial-statement-consolidate', label: 'Lập / gửi bộ tổng hợp', kind: 'write' },
        consolidateApprove: { permission: 'ke-toan:financial-statement-consolidate-approve', label: 'Duyệt / trả lại bộ tổng hợp', kind: 'write' },
      },
    },
    // [2026-12-24 05:40 PM Nguyễn Văn Thủy] LOAI-TRU — màn Bảng loại trừ nội bộ: ma trận đơn vị × đơn vị, lập bảng theo tháng, gửi duyệt / duyệt (đóng góp)
    {
      id: 'ke-toan.loai-tru-noi-bo', code: 'ACC99L', name: 'Bảng loại trừ nội bộ', menuKey: 'loai-tru-noi-bo', kind: 'document', area: 'tong-hop', section: '', order: 104.5, module: 'ke-toan', path: '/tong-hop/loai-tru-noi-bo', status: 'active',
      actions: {
        read: { permission: 'ke-toan:internal-elimination-read', label: 'Xem', kind: 'read' },
        create: { permission: 'ke-toan:internal-elimination-create', label: 'Lập bảng / gửi duyệt', kind: 'write' },
        approve: { permission: 'ke-toan:internal-elimination-approve', label: 'Duyệt / trả lại', kind: 'write' },
      },
    },
    // [2026-12-24 10:30 PM Nguyễn Văn Thủy] HOP-NHAT — màn Lần hợp nhất: cấu hình loại trừ cho báo cáo hợp nhất theo kỳ, lập / gửi / duyệt (đóng góp)
    {
      id: 'ke-toan.hop-nhat', code: 'ACC99H', name: 'Lần hợp nhất', menuKey: 'hop-nhat', kind: 'document', area: 'tong-hop', section: '', order: 104.6, module: 'ke-toan', path: '/tong-hop/hop-nhat', status: 'active',
      actions: {
        read: { permission: 'ke-toan:consolidation-run-read', label: 'Xem', kind: 'read' },
        create: { permission: 'ke-toan:consolidation-run-create', label: 'Lập / tính lại / gửi duyệt', kind: 'write' },
        approve: { permission: 'ke-toan:consolidation-run-approve', label: 'Duyệt / trả lại', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.ky-ke-toan', code: 'ACC2', name: 'Khóa sổ kỳ kế toán', menuKey: 'ky-khoa-so', kind: 'document', area: 'tong-hop', section: '', order: 105, module: 'ke-toan', path: '/cau-hinh/ky-ke-toan', status: 'active',
      actions: {
        read: { permission: 'ke-toan:period-read', label: 'Xem', kind: 'read' },
        define: { permission: 'ke-toan:period-define', label: 'Khai kỳ (năm)', kind: 'write' },
        lock: { permission: 'ke-toan:period-lock', label: 'Khoá kỳ', kind: 'write' },
        unlock: { permission: 'ke-toan:period-unlock', label: 'Mở khoá kỳ', kind: 'cancel' },
        write: { permission: 'periods:lock', label: 'Khoá / mở kỳ', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.cn-cong-no-chung-tu-nguon', code: 'CN06', name: 'Chứng từ nguồn', menuKey: 'cn-chung-tu-nguon', kind: 'document', area: 'tong-hop', section: 'Công nợ', order: 206, module: 'ke-toan', path: '/cong-no/chung-tu-nguon', alsoIn: [{ area: 'phan-rieng', section: 'Công nợ', order: 406 }], status: 'active',
      actions: {
        read: { permission: 'ke-toan:debt-source-document-read', label: 'Xem', kind: 'read' },
        update: { permission: 'documents:write', label: 'Đóng / mở lại', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-so-chi-tiet', code: 'ACC12', name: 'Sổ chi tiết các tài khoản', menuKey: 'so-chi-tiet', kind: 'report', area: 'tong-hop', section: 'Sổ kế toán', order: 5100, zone: 'reports', module: 'ke-toan', path: '/bao-cao/so-chi-tiet', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-account-ledger-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-account-ledger-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-account-ledger-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-nhat-ky-chung', code: 'ACC89', name: 'Sổ nhật ký chung', menuKey: 'nhat-ky-chung', kind: 'report', area: 'tong-hop', section: 'Sổ kế toán', order: 5101, zone: 'reports', module: 'ke-toan', path: '/bao-cao/nhat-ky-chung', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-general-journal-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-general-journal-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-general-journal-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-so-cai', code: 'ACC88', name: 'Sổ cái', menuKey: 'so-cai', kind: 'report', area: 'tong-hop', section: 'Sổ kế toán', order: 5102, zone: 'reports', module: 'ke-toan', path: '/bao-cao/so-cai', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-general-ledger-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-general-ledger-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-general-ledger-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-bang-ke-chung-tu', code: 'ACC60', name: 'Bảng kê chi tiết chứng từ', menuKey: 'bang-ke-ct', kind: 'report', area: 'tong-hop', section: 'Sổ kế toán', order: 5103, zone: 'reports', module: 'ke-toan', path: '/bao-cao/bang-ke-chung-tu', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-document-listing-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-document-listing-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-document-listing-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-tong-hop-chung-tu', code: 'ACC63', name: 'Bảng tổng hợp chứng từ', menuKey: 'th-chung-tu', kind: 'report', area: 'tong-hop', section: 'Sổ kế toán', order: 5104, zone: 'reports', module: 'ke-toan', path: '/bao-cao/tong-hop-chung-tu', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-document-summary-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-document-summary-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-document-summary-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-can-doi-ke-toan', code: 'ACC8', name: 'Báo cáo tình hình tài chính', menuKey: 'cdkt', kind: 'report', area: 'tong-hop', section: 'Báo cáo tài chính', order: 5200, zone: 'reports', module: 'ke-toan', path: '/bao-cao/can-doi-ke-toan', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-balance-sheet-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-balance-sheet-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-balance-sheet-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-ket-qua-kinh-doanh', code: 'ACC9', name: 'Báo cáo kết quả hoạt động KD', menuKey: 'kqkd', kind: 'report', area: 'tong-hop', section: 'Báo cáo tài chính', order: 5201, zone: 'reports', module: 'ke-toan', path: '/bao-cao/ket-qua-kinh-doanh', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-income-statement-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-income-statement-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-income-statement-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-luu-chuyen-tien-te', code: 'ACC13', name: 'Báo cáo lưu chuyển tiền tệ', menuKey: 'lctt', kind: 'report', area: 'tong-hop', section: 'Báo cáo tài chính', order: 5202, zone: 'reports', module: 'ke-toan', path: '/bao-cao/luu-chuyen-tien-te', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-cash-flow-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-cash-flow-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-cash-flow-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-thuyet-minh', code: 'B09', name: 'Thuyết minh báo cáo tài chính', menuKey: 'thuyet-minh', kind: 'report', area: 'tong-hop', section: 'Báo cáo tài chính', order: 5203, zone: 'reports', module: 'ke-toan', path: '/bao-cao/thuyet-minh', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-financial-notes-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-financial-notes-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-financial-notes-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-can-doi-phat-sinh', code: 'ACC10', name: 'Bảng cân đối tài khoản', menuKey: 'can-doi', kind: 'report', area: 'tong-hop', section: 'Báo cáo tài chính', order: 5204, zone: 'reports', module: 'ke-toan', path: '/bao-cao/can-doi-phat-sinh', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-trial-balance-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-trial-balance-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-trial-balance-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-cong-no-theo-nhan-vien', code: 'ACC48', name: 'Tổng hợp công nợ nhân viên', menuKey: 'cn-nv', kind: 'report', area: 'tong-hop', section: 'Công nợ', order: 5300, zone: 'reports', module: 'ke-toan', path: '/bao-cao/cong-no-theo-nhan-vien', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-debt-by-employee-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-debt-by-employee-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-debt-by-employee-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-cong-no', code: 'ACC38', name: 'Tổng hợp công nợ theo đối tượng', menuKey: 'th-cong-no', kind: 'report', area: 'tong-hop', section: 'Công nợ', order: 5301, zone: 'reports', module: 'ke-toan', path: '/bao-cao/cong-no', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-debt-by-partner-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-debt-by-partner-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-debt-by-partner-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-so-chi-tiet-cong-no', code: 'ACC40', name: 'Chi tiết công nợ theo đối tượng', menuKey: 'ct-cong-no', kind: 'report', area: 'tong-hop', section: 'Công nợ', order: 5302, zone: 'reports', module: 'ke-toan', path: '/bao-cao/so-chi-tiet-cong-no', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-debt-ledger-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-debt-ledger-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-debt-ledger-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-lich-thanh-toan-hop-dong', code: 'HD01', name: 'Lịch thanh toán hợp đồng', menuKey: 'lich-tt-hd', kind: 'report', area: 'tong-hop', section: 'Công nợ', order: 5304, zone: 'reports', module: 'ke-toan', path: '/bao-cao/lich-thanh-toan-hop-dong', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-contract-payment-schedule-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-contract-payment-schedule-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-contract-payment-schedule-export', label: 'Xuất Excel', kind: 'export' },
        markPaid: { permission: 'catalog:write', label: 'Đánh dấu đã trả', kind: 'write' },
        paymentRequest: { permission: 'documents:write', label: 'Lập yêu cầu TT', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-chi-phi-khoan-muc', code: 'ACC44', name: 'Tổng hợp chi phí theo khoản mục, đơn vị', menuKey: 'cp-khoan-muc', kind: 'report', area: 'tong-hop', section: 'Chi phí, hợp đồng', order: 5400, zone: 'reports', module: 'ke-toan', path: '/bao-cao/chi-phi-khoan-muc', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-cost-by-item-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-cost-by-item-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-cost-by-item-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-chi-tiet-chi-phi-khoan-muc', code: 'ACC47', name: 'Chi tiết chi phí theo khoản mục, đơn vị', menuKey: 'ct-khoan-muc', kind: 'report', area: 'tong-hop', section: 'Chi phí, hợp đồng', order: 5401, zone: 'reports', module: 'ke-toan', path: '/bao-cao/chi-tiet-chi-phi-khoan-muc', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-cost-by-item-detail-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-cost-by-item-detail-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-cost-by-item-detail-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-tk-chi-phi-khoan-muc', code: 'ACC90', name: 'Chi tiết phát sinh tài khoản theo khoản mục', menuKey: 'tk-cp-km', kind: 'report', area: 'tong-hop', section: 'Chi phí, hợp đồng', order: 5402, zone: 'reports', module: 'ke-toan', path: '/bao-cao/tk-chi-phi-khoan-muc', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-account-by-cost-item-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-account-by-cost-item-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-account-by-cost-item-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-tong-hop-nv-hd-pb', code: 'ACC69', name: 'Tổng hợp theo nhân viên, hợp đồng, đơn vị', menuKey: 'th-nv-hd-pb', kind: 'report', area: 'tong-hop', section: 'Chi phí, hợp đồng', order: 5403, zone: 'reports', module: 'ke-toan', path: '/bao-cao/tong-hop-nv-hd-pb', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-employee-contract-unit-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-employee-contract-unit-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-employee-contract-unit-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-lai-lo-hop-dong', code: 'ACC70', name: 'Tổng hợp lãi lỗ theo hợp đồng', menuKey: 'lai-lo-hd', kind: 'report', area: 'tong-hop', section: 'Chi phí, hợp đồng', order: 5404, zone: 'reports', module: 'ke-toan', path: '/bao-cao/lai-lo-hop-dong', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-contract-profit-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-contract-profit-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-contract-profit-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-lai-lo-hop-dong-chi-tiet', code: 'ACC71', name: 'Chi tiết lãi lỗ theo hợp đồng', menuKey: 'lai-lo-hd-ct', kind: 'report', area: 'tong-hop', section: 'Chi phí, hợp đồng', order: 5405, zone: 'reports', module: 'ke-toan', path: '/bao-cao/lai-lo-hop-dong-chi-tiet', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-contract-profit-detail-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-contract-profit-detail-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-contract-profit-detail-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-nguon-von', code: 'ACC86', name: 'Sổ theo dõi chi tiết nguồn vốn chủ sở hữu', menuKey: 'nguon-von', kind: 'report', area: 'tong-hop', section: 'Vốn chủ sở hữu', order: 5500, zone: 'reports', module: 'ke-toan', path: '/bao-cao/nguon-von', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-equity-detail-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-equity-detail-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-equity-detail-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
  ],
};
