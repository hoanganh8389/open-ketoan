// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Số dư ban đầu": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: SỐ DƯ BAN ĐẦU
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const soDu: AreaFile = {
  area: { key: 'so-du', name: 'Số dư ban đầu', icon: 'ListEnd', order: 150, description: 'Số dư tài khoản, công nợ, tồn kho, tài sản đầu kỳ', color: '#6d4c41' },
  screens: [
    {
      id: 'ke-toan.so-du-dau-ky', code: 'ACC15', name: 'Số dư tài khoản', menuKey: 'so-du', kind: 'document', area: 'so-du', section: '', order: 100, module: 'ke-toan', path: '/nghiep-vu/so-du-tai-khoan', status: 'active',
      actions: {
        read: { permission: 'ke-toan:opening-balance-read', label: 'Xem', kind: 'read' },
        create: { permission: 'ke-toan:opening-balance-create', label: 'Nhập số dư', kind: 'write', base: 'documents:write' },
        update: { permission: 'ke-toan:opening-balance-update', label: 'Sửa', kind: 'write', base: 'documents:write' },
        cancel: { permission: 'ke-toan:opening-balance-cancel', label: 'Huỷ', kind: 'cancel', base: 'documents:write' },
      },
    },
  ],
};
