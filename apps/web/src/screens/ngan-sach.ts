// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Ngân sách": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: NGÂN SÁCH
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const nganSach: AreaFile = {
  area: { key: 'ngan-sach', name: 'Ngân sách', icon: 'PiggyBank', order: 120, description: 'Kế hoạch ngân sách, định mức chi phí', color: '#6a1b9a', tabs: ['/ke-hoach/thu-chi', '/ke-hoach/dinh-muc'] },
  screens: [
    {
      id: 'ke-toan.ke-hoach-thu-chi', code: 'KH01', name: 'Kế hoạch ngân sách', menuKey: 'kh-thu-chi', kind: 'document', area: 'ngan-sach', section: '', order: 100, module: 'ke-toan', path: '/ke-hoach/thu-chi', status: 'active',
      actions: {
        read: { permission: 'ke-toan:cash-plan-read', label: 'Xem', kind: 'read' },
        create: { permission: 'ke-toan:cash-plan-create', label: 'Thêm / điền tự động', kind: 'write' },
        update: { permission: 'ke-toan:cash-plan-update', label: 'Sửa', kind: 'write' },
        delete: { permission: 'ke-toan:cash-plan-delete', label: 'Xoá', kind: 'cancel' },
      },
    },
    {
      id: 'ke-toan.dinh-muc', code: 'KH02', name: 'Định mức chi phí', menuKey: 'kh-dinh-muc', kind: 'document', area: 'ngan-sach', section: '', order: 101, module: 'ke-toan', path: '/ke-hoach/dinh-muc', status: 'active',
      actions: {
        read: { permission: 'ke-toan:cost-norm-read', label: 'Xem', kind: 'read' },
        update: { permission: 'ke-toan:cost-norm-update', label: 'Sửa / sao chép định mức', kind: 'write', base: 'catalog:write' },
      },
    },
  ],
};
