// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Phân tích tài chính": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: PHÂN TÍCH TÀI CHÍNH
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const phanTich: AreaFile = {
  area: { key: 'phan-tich', name: 'Phân tích tài chính', icon: 'ChartLine', order: 130, description: 'Doanh thu, chi phí, lợi nhuận, chỉ số tài chính', color: '#283593' },
  screens: [
    {
      id: 'ke-toan.bang-dieu-khien', code: 'PT01', name: 'Phân tích tài chính', menuKey: 'tong-quan', kind: 'chart', area: 'phan-tich', section: '', order: 5000, module: 'ke-toan', path: '/bang-dieu-khien', status: 'active',
      actions: {
        read: { permission: 'reports:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-ket-qua-nhieu-chi-nhanh', code: 'ACC9N', name: 'Kết quả hoạt động kinh doanh theo nhiều chi nhánh', menuKey: 'kq-nhieu-cn', kind: 'report', area: 'phan-tich', section: 'Theo nhiều chi nhánh', order: 5100, zone: 'reports', module: 'ke-toan', path: '/bao-cao/ket-qua-nhieu-chi-nhanh', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-income-by-branch-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-income-by-branch-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-income-by-branch-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-can-doi-tk-nhieu-chi-nhanh', code: 'ACC10N', name: 'Bảng cân đối tài khoản theo nhiều chi nhánh', menuKey: 'cd-nhieu-cn', kind: 'report', area: 'phan-tich', section: 'Theo nhiều chi nhánh', order: 5101, zone: 'reports', module: 'ke-toan', path: '/bao-cao/can-doi-tk-nhieu-chi-nhanh', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-trial-balance-by-branch-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-trial-balance-by-branch-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-trial-balance-by-branch-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-ket-qua-theo-cua-hang', code: 'KQ01', name: 'Kết quả kinh doanh theo cửa hàng', menuKey: 'kq-cua-hang', kind: 'report', area: 'phan-tich', section: 'Theo nhiều chi nhánh', order: 5103, zone: 'reports', module: 'ke-toan', path: '/bao-cao/ket-qua-theo-cua-hang', alsoIn: [{ area: 'phan-rieng', section: 'Phần riêng', order: 5101, zone: 'reports' }], status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-income-by-store-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-income-by-store-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-income-by-store-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
  ],
};
