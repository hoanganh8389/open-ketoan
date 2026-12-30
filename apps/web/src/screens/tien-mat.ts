// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Tiền mặt": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: TIỀN MẶT
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const tienMat: AreaFile = {
  area: { key: 'tien-mat', name: 'Tiền mặt', icon: 'Banknote', order: 20, description: 'Thu, chi tiền mặt, đề nghị chi, kiểm kê quỹ, sổ quỹ', color: '#0f9d58', module: 'quy', homeLabel: 'Quy trình', tabs: ['/quy/thu-chi', '/cong-no/yeu-cau-thanh-toan'], upcoming: [{ section: '', names: ['Kiểm kê quỹ'] }] },
  screens: [
    {
      id: 'quy.cn-thu-chi', code: 'ACC50', legacyCodes: ['ACC51'], name: 'Thu, chi tiền', menuKey: 'q-thu-chi', kind: 'document', area: 'tien-mat', section: '', order: 100, module: 'quy', path: '/quy/thu-chi', status: 'active',
      actions: {
        read: { permission: 'quy:cash-transaction-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'ke-toan.cn-cong-no-yeu-cau-thanh-toan', code: 'CN05', name: 'Yêu cầu thanh toán', menuKey: 'cn-yeu-cau-tt', kind: 'document', area: 'tien-mat', section: '', order: 101, module: 'ke-toan', path: '/cong-no/yeu-cau-thanh-toan', alsoIn: [{ area: 'tien-gui', section: '', order: 102 }, { area: 'mua-hang', section: 'Công nợ phải trả', order: 402 }, { area: 'tong-hop', section: 'Công nợ', order: 204 }, { area: 'phan-rieng', section: 'Công nợ', order: 405 }], status: 'active',
      actions: {
        read: { permission: 'ke-toan:payment-request-read', label: 'Xem', kind: 'read' },
        create: { permission: 'documents:write', label: 'Lập / gửi duyệt', kind: 'write' },
        cancel: { permission: 'documents:write', label: 'Huỷ yêu cầu', kind: 'cancel' },
        approve: { permission: 'payments:approve', label: 'Duyệt cấp 1', kind: 'write' },
        approveFinal: { permission: 'payments:approve-final', label: 'Duyệt cấp 2', kind: 'write' },
        pay: { permission: 'documents:write', label: 'Lập phiếu chi', kind: 'write' },
        threshold: { permission: 'settings:write', label: 'Cấp duyệt thứ hai', kind: 'write' },
      },
    },
    {
      id: 'quy.cn-so-quy-tien-mat', code: 'ACC55', name: 'Sổ quỹ tiền mặt', menuKey: 'so-quy', kind: 'report', area: 'tien-mat', section: 'Tiền mặt', order: 5100, zone: 'reports', module: 'quy', path: '/quy/so-quy-tien-mat', status: 'active',
      actions: {
        read: { permission: 'quy:report-cash-book-read', label: 'Xem', kind: 'export' },
        print: { permission: 'quy:report-cash-book-print', label: 'In', kind: 'export' },
        export: { permission: 'quy:report-cash-book-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'quy.cn-so-chi-tiet-quy', code: 'ACC76', name: 'Sổ kế toán chi tiết quỹ tiền mặt', menuKey: 'ct-quy', kind: 'report', area: 'tien-mat', section: 'Tiền mặt', order: 5101, zone: 'reports', module: 'quy', path: '/quy/so-chi-tiet-quy', status: 'active',
      actions: {
        read: { permission: 'quy:report-cash-detail-ledger-read', label: 'Xem', kind: 'export' },
        print: { permission: 'quy:report-cash-detail-ledger-print', label: 'In', kind: 'export' },
        export: { permission: 'quy:report-cash-detail-ledger-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'quy.cn-nhat-ky-thu-tien', code: 'ACC72', name: 'Sổ nhật ký thu tiền', menuKey: 'nk-thu-tien', kind: 'report', area: 'tien-mat', section: 'Tiền mặt', order: 5102, zone: 'reports', module: 'quy', path: '/quy/nhat-ky-thu-tien', status: 'active',
      actions: {
        read: { permission: 'quy:report-receipt-journal-read', label: 'Xem', kind: 'export' },
        print: { permission: 'quy:report-receipt-journal-print', label: 'In', kind: 'export' },
        export: { permission: 'quy:report-receipt-journal-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'quy.cn-nhat-ky-chi-tien', code: 'ACC73', name: 'Sổ nhật ký chi tiền', menuKey: 'nk-chi-tien', kind: 'report', area: 'tien-mat', section: 'Tiền mặt', order: 5103, zone: 'reports', module: 'quy', path: '/quy/nhat-ky-chi-tien', status: 'active',
      actions: {
        read: { permission: 'quy:report-payment-journal-read', label: 'Xem', kind: 'export' },
        print: { permission: 'quy:report-payment-journal-print', label: 'In', kind: 'export' },
        export: { permission: 'quy:report-payment-journal-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'quy.cn-so-du-tien', code: 'ACC80', name: 'Bảng kê số dư tiền theo ngày', menuKey: 'so-du-tien', kind: 'report', area: 'tien-mat', section: 'Tiền mặt', order: 5104, zone: 'reports', module: 'quy', path: '/quy/so-du-tien', status: 'active',
      actions: {
        read: { permission: 'quy:report-daily-balance-read', label: 'Xem', kind: 'export' },
        print: { permission: 'quy:report-daily-balance-print', label: 'In', kind: 'export' },
        export: { permission: 'quy:report-daily-balance-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'quy.cn-dong-tien', code: 'ACC98', name: 'Dòng tiền', menuKey: 'q-dong-tien', kind: 'report', area: 'tien-mat', section: 'Tiền mặt', order: 5105, zone: 'reports', module: 'quy', path: '/quy/dong-tien', status: 'active',
      actions: {
        read: { permission: 'quy:report-cash-flow-read', label: 'Xem', kind: 'export' },
        print: { permission: 'quy:report-cash-flow-print', label: 'In', kind: 'export' },
        export: { permission: 'quy:report-cash-flow-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
  ],
};
