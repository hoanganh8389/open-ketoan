// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Tra cứu": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: TRA CỨU
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const traCuu: AreaFile = {
  area: { key: 'tra-cuu', name: 'Tra cứu', icon: 'Search', order: 10, description: 'Tra nhanh: chính sách mua nào áp cho một mã hàng; hàng chuyển kho còn chờ, công nợ nội bộ chưa khớp', color: '#1a73e8', tabs: ['/app/tra-cuu/chinh-sach', '/app/tra-cuu/kiem-soat-noi-bo'] },
  screens: [
    {
      id: 'tra-cuu.chinh-sach', code: 'TC01', name: 'Tra chính sách theo mã hàng', kind: 'utility', area: 'tra-cuu', section: '', order: 100, module: 'tra-cuu', path: '/app/tra-cuu/chinh-sach', status: 'active',
      actions: {
        read: { permission: 'mua-hang:policy-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'tra-cuu.kiem-soat-noi-bo', code: 'TC02', name: 'Trung tâm kiểm soát nội bộ', kind: 'document', area: 'tra-cuu', section: '', order: 101, module: 'tra-cuu', path: '/app/tra-cuu/kiem-soat-noi-bo', status: 'active',
      actions: {
        read: { permission: 'reports:read', label: 'Xem', kind: 'read' },
        // [2026-12-24 05:40 AM Nguyễn Văn Thủy] BL-10 L3-01 — thẻ C vốn, chi phí nội bộ; bù trừ hai chiều theo biên bản (đóng góp)
        capital: { permission: 'ke-toan:internal-capital-read', label: 'Xem vốn, chi phí nội bộ', kind: 'read' },
        offset: { permission: 'ke-toan:internal-offset-create', label: 'Bù trừ theo biên bản', kind: 'write' },
      },
    },
  ],
};
