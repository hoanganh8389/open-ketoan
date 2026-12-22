// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Công cụ dụng cụ": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: CÔNG CỤ DỤNG CỤ
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const ccdc: AreaFile = {
  area: { key: 'ccdc', name: 'Công cụ dụng cụ', icon: 'Hammer', order: 70, description: 'Ghi tăng, phân bổ công cụ dụng cụ, chi phí chờ phân bổ', color: '#00838f', module: 'tai-san', homeLabel: 'Quy trình', tabs: ['/tai-san/cong-cu', '/tai-san/chi-phi-tra-truoc', '/tai-san/khau-hao', '/tai-san/dieu-chuyen', '/tai-san/ghi-giam-ccdc'] },
  screens: [
    {
      id: 'tai-san.cn-cong-cu', code: 'ACC22', name: 'Quản lý công cụ dụng cụ', menuKey: 'ccdc', kind: 'document', area: 'ccdc', section: '', order: 100, module: 'tai-san', path: '/tai-san/cong-cu', status: 'active',
      actions: {
        read: { permission: 'tai-san:tool-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'tai-san.cn-chi-phi-tra-truoc', code: 'ACC23', name: 'Chi phí chờ phân bổ', menuKey: 'phan-bo', kind: 'document', area: 'ccdc', section: '', order: 101, module: 'tai-san', path: '/tai-san/chi-phi-tra-truoc', status: 'active',
      actions: {
        read: { permission: 'tai-san:prepaid-expense-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'tai-san.khau-hao', code: 'ACC31', name: 'Tính khấu hao', menuKey: 'khau-hao', kind: 'document', area: 'ccdc', section: '', order: 102, module: 'tai-san', path: '/tai-san/khau-hao', alsoIn: [{ area: 'tscd', section: '', order: 101 }], status: 'active',
      actions: {
        read: { permission: 'tai-san:depreciation-read', label: 'Xem', kind: 'read' },
        calculate: { permission: 'tai-san:depreciation-calculate', label: 'Tính khấu hao và ghi sổ', kind: 'write' },
        manualUpdate: { permission: 'tai-san:depreciation-manual-update', label: 'Sửa tay số trích', kind: 'write' },
      },
    },
    {
      id: 'tai-san.cn-dieu-chuyen', code: 'ACC33', name: 'Điều chuyển tài sản', menuKey: 'dieu-chuyen-ts', kind: 'document', area: 'ccdc', section: '', order: 103, module: 'tai-san', path: '/tai-san/dieu-chuyen', alsoIn: [{ area: 'tscd', section: '', order: 103 }], status: 'active',
      actions: {
        read: { permission: 'tai-san:asset-transfer-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'tai-san.cn-ghi-giam-ccdc', code: 'ACC30C', legacyCodes: ['ACC30'], name: 'Ghi giảm công cụ dụng cụ', menuKey: 'ghi-giam-ccdc', kind: 'document', area: 'ccdc', section: '', order: 104, module: 'tai-san', path: '/tai-san/ghi-giam-ccdc', status: 'active',
      actions: {
        read: { permission: 'tai-san:tool-disposal-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'tai-san.cn-ghi-giam-tra-truoc', code: 'ACC30T', legacyCodes: ['ACC30'], name: 'Ghi giảm chi phí chờ phân bổ', menuKey: 'ghi-giam-tra-truoc', kind: 'document', area: 'ccdc', section: '', order: 105, module: 'tai-san', path: '/tai-san/ghi-giam-tra-truoc', status: 'active',
      actions: {
        read: { permission: 'tai-san:prepaid-disposal-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'tai-san.cn-kiem-ke', code: 'ACC35', name: 'Kiểm kê tài sản', menuKey: 'kiem-ke-ts', kind: 'document', area: 'ccdc', section: '', order: 106, module: 'tai-san', path: '/tai-san/kiem-ke', alsoIn: [{ area: 'tscd', section: '', order: 105 }], status: 'active',
      actions: {
        read: { permission: 'tai-san:asset-count-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-phan-bo-chi-phi', code: 'ACC27', name: 'Bảng tính phân bổ chi phí chờ phân bổ', menuKey: 'bc-phan-bo', kind: 'report', area: 'ccdc', section: 'Công cụ dụng cụ', order: 5100, zone: 'reports', module: 'ke-toan', path: '/bao-cao/phan-bo-chi-phi', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-prepaid-allocation-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-prepaid-allocation-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-prepaid-allocation-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-theo-doi-tscd-ccdc', code: 'ACC85', name: 'Sổ theo dõi tài sản, công cụ dụng cụ', menuKey: 'theo-doi-ts', kind: 'report', area: 'ccdc', section: 'Công cụ dụng cụ', order: 5101, zone: 'reports', module: 'ke-toan', path: '/bao-cao/theo-doi-tscd-ccdc', alsoIn: [{ area: 'tscd', section: 'Tài sản cố định', order: 5102, zone: 'reports' }], status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-asset-tool-tracking-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-asset-tool-tracking-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-asset-tool-tracking-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
  ],
};
