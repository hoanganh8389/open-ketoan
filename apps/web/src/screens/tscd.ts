// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Tài sản cố định": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: TÀI SẢN CỐ ĐỊNH
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const tscd: AreaFile = {
  area: { key: 'tscd', name: 'Tài sản cố định', icon: 'Building2', order: 80, description: 'Ghi tăng, khấu hao, đánh giá lại, điều chuyển, ghi giảm, kiểm kê', color: '#00695c', module: 'tai-san', homeLabel: 'Quy trình', tabs: ['/tai-san/tscd', '/tai-san/khau-hao', '/tai-san/danh-gia-lai', '/tai-san/dieu-chuyen', '/tai-san/ghi-giam', '/tai-san/kiem-ke'] },
  screens: [
    {
      id: 'tai-san.the-tai-san', code: 'ACC28', name: 'Ghi tăng tài sản cố định', menuKey: 'tang-ts', kind: 'document', area: 'tscd', section: '', order: 100, module: 'tai-san', path: '/tai-san/tscd', status: 'active',
      actions: {
        read: { permission: 'tai-san:asset-card-read', label: 'Xem', kind: 'read' },
        create: { permission: 'tai-san:asset-card-create', label: 'Thêm / nhập Excel', kind: 'write', base: 'catalog:write' },
        update: { permission: 'tai-san:asset-card-update', label: 'Sửa (cả ghi giảm, tạm ngừng, ảnh)', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'tai-san:asset-card-delete', label: 'Xoá thẻ chưa trích', kind: 'cancel', base: 'catalog:write' },
        post: { permission: 'tai-san:asset-card-post', label: 'Lập chứng từ ghi tăng / điều chuyển', kind: 'write', base: 'documents:write' },
      },
    },
    {
      id: 'tai-san.bien-dong', code: 'ACC32', name: 'Đánh giá lại tài sản', menuKey: 'danh-gia-ts', kind: 'document', area: 'tscd', section: '', order: 102, module: 'tai-san', path: '/tai-san/danh-gia-lai', status: 'active',
      actions: {
        read: { permission: 'tai-san:asset-event-read', label: 'Xem', kind: 'read' },
        create: { permission: 'tai-san:asset-event-create', label: 'Thêm sự kiện', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'tai-san:asset-event-delete', label: 'Xoá sự kiện', kind: 'cancel', base: 'catalog:write' },
      },
    },
    {
      id: 'tai-san.cn-ghi-giam', code: 'ACC30', name: 'Ghi giảm tài sản cố định', menuKey: 'giam-ts', kind: 'document', area: 'tscd', section: '', order: 104, module: 'tai-san', path: '/tai-san/ghi-giam', status: 'active',
      actions: {
        read: { permission: 'tai-san:asset-disposal-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-so-tai-san', code: 'ACC29', name: 'Sổ tài sản cố định', menuKey: 'so-ts', kind: 'report', area: 'tscd', section: 'Tài sản cố định', order: 5100, zone: 'reports', module: 'ke-toan', path: '/bao-cao/so-tai-san', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-fixed-asset-register-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-fixed-asset-register-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-fixed-asset-register-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-tai-san', code: 'ACC42', name: 'Tổng hợp tài sản cố định', menuKey: 'bc-ts', kind: 'report', area: 'tscd', section: 'Tài sản cố định', order: 5101, zone: 'reports', module: 'ke-toan', path: '/bao-cao/tai-san', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-fixed-asset-summary-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-fixed-asset-summary-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-fixed-asset-summary-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
  ],
};
