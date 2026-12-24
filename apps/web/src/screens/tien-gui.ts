// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Tiền gửi": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: TIỀN GỬI
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const tienGui: AreaFile = {
  area: { key: 'tien-gui', name: 'Tiền gửi', icon: 'Landmark', order: 30, description: 'Thu tiền gửi, uỷ nhiệm chi, chuyển tiền nội bộ, đối chiếu ngân hàng, sổ tiền gửi', color: '#1a73e8', module: 'quy', homeLabel: 'Quy trình', tabs: ['/quy/thu-chi-tien-gui', '/quy/phieu-chuyen-tien'], upcoming: [{ section: '', names: ['Đối chiếu ngân hàng'] }] },
  screens: [
    {
      id: 'quy.cn-thu-chi-tien-gui', code: 'ACC57', legacyCodes: ['ACC54'], name: 'Thu, chi tiền gửi', menuKey: 'q-thu-chi-tg', kind: 'document', area: 'tien-gui', section: '', order: 100, module: 'quy', path: '/quy/thu-chi-tien-gui', status: 'active',
      actions: {
        read: { permission: 'quy:bank-transaction-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'quy.cn-phieu-chuyen-tien', code: 'Q2', name: 'Chuyển tiền nội bộ', menuKey: 'q-chuyen-tien', kind: 'document', area: 'tien-gui', section: '', order: 101, module: 'quy', path: '/quy/phieu-chuyen-tien', status: 'active',
      actions: {
        read: { permission: 'quy:internal-transfer-read', label: 'Xem', kind: 'read' },
        // [2026-12-24 06:55 AM Nguyễn Văn Thủy] S048-20 — nút + Thêm lập phiếu chuyển tiền nội bộ (cấp vốn / trả nợ nội bộ) (đóng góp)
        create: { permission: 'quy:internal-transfer-create', label: 'Thêm', kind: 'write' },
      },
    },
    {
      id: 'quy.cn-so-tien-gui', code: 'ACC56', name: 'Sổ tiền gửi ngân hàng', menuKey: 'so-tien-gui', kind: 'report', area: 'tien-gui', section: 'Tiền gửi', order: 5100, zone: 'reports', module: 'quy', path: '/quy/so-tien-gui', status: 'active',
      actions: {
        read: { permission: 'quy:report-bank-book-read', label: 'Xem', kind: 'export' },
        print: { permission: 'quy:report-bank-book-print', label: 'In', kind: 'export' },
        export: { permission: 'quy:report-bank-book-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'quy.cn-so-du-ngan-hang', code: 'ACC96', name: 'Bảng kê số dư ngân hàng', menuKey: 'q-so-du-ngan-hang', kind: 'report', area: 'tien-gui', section: 'Tiền gửi', order: 5101, zone: 'reports', module: 'quy', path: '/quy/so-du-ngan-hang', status: 'active',
      actions: {
        read: { permission: 'quy:report-bank-balance-read', label: 'Xem', kind: 'export' },
        print: { permission: 'quy:report-bank-balance-print', label: 'In', kind: 'export' },
        export: { permission: 'quy:report-bank-balance-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'quy.cn-chuyen-tien-noi-bo', code: 'ACC97', name: 'Sổ chi tiết chuyển tiền nội bộ', menuKey: 'q-chuyen-tien-noi-bo', kind: 'report', area: 'tien-gui', section: 'Tiền gửi', order: 5102, zone: 'reports', module: 'quy', path: '/quy/chuyen-tien-noi-bo', status: 'active',
      actions: {
        read: { permission: 'quy:report-internal-transfer-read', label: 'Xem', kind: 'export' },
        print: { permission: 'quy:report-internal-transfer-print', label: 'In', kind: 'export' },
        export: { permission: 'quy:report-internal-transfer-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-tien-vay', code: 'ACC87', name: 'Sổ chi tiết tiền vay', menuKey: 'tien-vay', kind: 'report', area: 'tien-gui', section: 'Tiền gửi', order: 5103, zone: 'reports', module: 'ke-toan', path: '/bao-cao/tien-vay', alsoIn: [{ area: 'tong-hop', section: 'Công nợ', order: 5303, zone: 'reports' }], status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-loan-ledger-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-loan-ledger-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-loan-ledger-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
  ],
};
