// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Danh mục": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: DANH MỤC
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const danhMuc: AreaFile = {
  area: { key: 'danh-muc', name: 'Danh mục', icon: 'List', order: 140, description: 'Đối tượng, vật tư hàng hóa, tổ chức, tài khoản, chi phí, tài sản', color: '#0d7a6f', module: 'danh-muc', homeLabel: 'Quy trình' },
  screens: [
    {
      // [2026-12-25 10:30 AM Nguyễn Văn Thủy] DANH-MUC — vị trí trong menu Danh mục theo quy trình khai báo 1 → 8 (Tổ chức · Kế toán và thuế · Tiền và ngân hàng · Hàng hoá và kho · Tài sản và CCDC · Mua hàng · Bán hàng · Theo dõi chi tiết) (đóng góp)
      id: 'he-thong.cn-danh-muc-nha-cung-cap', code: 'DM13', name: 'Nhà cung cấp', menuKey: 'nha-cung-cap', kind: 'catalog', area: 'danh-muc', section: 'Mua hàng', order: 611, module: 'he-thong', path: '/danh-muc/nha-cung-cap', status: 'active',
      actions: {
        read: { permission: 'he-thong:catalog-supplier-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.cn-danh-muc-nhan-vien', code: 'DM04', name: 'Nhân viên', menuKey: 'nhan-vien', kind: 'catalog', area: 'danh-muc', section: 'Tổ chức', order: 111, module: 'he-thong', path: '/danh-muc/nhan-vien', status: 'active',
      actions: {
        read: { permission: 'he-thong:catalog-employee-read', label: 'Xem', kind: 'read' },
        update: { permission: 'catalog:write', label: 'Thêm / sửa', kind: 'write' },
        import: { permission: 'catalog:write', label: 'Nhập Excel', kind: 'write' },
      },
    },
    {
      id: 'he-thong.nhom-doi-tuong', code: 'DM08', name: 'Nhóm khách hàng, nhà cung cấp', menuKey: 'nhom-doi-tuong', kind: 'catalog', area: 'danh-muc', section: 'Mua hàng', order: 610, module: 'he-thong', path: '/danh-muc/nhom-doi-tuong', status: 'active',
      actions: {
        read: { permission: 'catalog:read', label: 'Xem', kind: 'read' },
        create: { permission: 'he-thong:partner-group-update', label: 'Thêm', kind: 'write', base: 'catalog:write' },
        update: { permission: 'he-thong:partner-group-update', label: 'Thêm / sửa', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'he-thong:partner-group-delete', label: 'Xoá', kind: 'cancel', base: 'catalog:write' },
      },
    },
    {
      id: 'he-thong.nhom-hang', code: 'DM11', name: 'Danh mục hàng hoá, dịch vụ', menuKey: 'phan-loai-hang', kind: 'catalog', area: 'danh-muc', section: 'Hàng hoá và kho', order: 412, module: 'he-thong', path: '/danh-muc/phan-loai-hang', status: 'active',
      actions: {
        read: { permission: 'catalog:read', label: 'Xem', kind: 'read' },
        update: { permission: 'he-thong:item-group-update', label: 'Thêm / sửa', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'he-thong:item-group-delete', label: 'Xoá', kind: 'cancel', base: 'catalog:write' },
      },
    },
    {
      id: 'ke-toan.hang-shop', code: 'DM21', name: 'Hạng shop', menuKey: 'hang-shop', kind: 'catalog', area: 'danh-muc', section: 'Bán hàng', order: 710, module: 'ke-toan', path: '/danh-muc/hang-shop', status: 'active',
      actions: {
        read: { permission: 'ke-toan:store-tier-read', label: 'Xem hạng, trọng số, báo cáo shop theo hạng', kind: 'read' },
        update: { permission: 'ke-toan:store-tier-update', label: 'Thêm / sửa / xoá hạng, đổi hạng của shop', kind: 'write' },
      },
    },
    {
      id: 'he-thong.tai-khoan', code: 'ACC1', name: 'Hệ thống tài khoản', menuKey: 'tai-khoan', kind: 'catalog', area: 'danh-muc', section: 'Kế toán và thuế', order: 210, module: 'he-thong', path: '/danh-muc/tai-khoan', status: 'active',
      actions: {
        // [2026-12-26 05:55 PM Nguyễn Văn Thủy] PHAN-QUYEN — màn xem theo khoá riêng, không theo quyền tra danh mục nền (đóng góp)
        read: { permission: 'he-thong:account-read', label: 'Xem', kind: 'read' },
        create: { permission: 'he-thong:account-create', label: 'Thêm', kind: 'write', base: 'catalog:write' },
        update: { permission: 'he-thong:account-update', label: 'Sửa', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'he-thong:account-delete', label: 'Xoá', kind: 'cancel', base: 'catalog:write' },
      },
    },
    {
      id: 'he-thong.cn-cau-hinh-quy-tac-hach-toan', code: 'ACC41', name: 'Tài khoản ngầm định', menuKey: 'tk-ngam-dinh', kind: 'catalog', area: 'danh-muc', section: 'Kế toán và thuế', order: 211, module: 'he-thong', path: '/cau-hinh/quy-tac-hach-toan', status: 'active',
      actions: {
        read: { permission: 'he-thong:setting-posting-rule-read', label: 'Xem', kind: 'read' },
        update: { permission: 'settings:write', label: 'Sửa tài khoản ngầm định', kind: 'write' },
      },
    },
    {
      id: 'he-thong.tai-khoan-ket-chuyen', code: 'ACC41A', name: 'Tài khoản kết chuyển', menuKey: 'tk-ket-chuyen', kind: 'catalog', area: 'danh-muc', section: 'Kế toán và thuế', order: 212, module: 'he-thong', path: '/cau-hinh/tai-khoan-ket-chuyen', status: 'active',
      actions: {
        read: { permission: 'ke-toan:closing-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.tk-ngan-hang', code: 'DM09', name: 'Tài khoản ngân hàng', menuKey: 'ngan-hang', kind: 'catalog', area: 'danh-muc', section: 'Tiền và ngân hàng', order: 310, module: 'he-thong', path: '/danh-muc/ngan-hang', status: 'active',
      actions: {
        // [2026-12-26 05:55 PM Nguyễn Văn Thủy] PHAN-QUYEN — màn xem theo khoá riêng, không theo quyền tra danh mục nền (đóng góp)
        read: { permission: 'he-thong:bank-account-read', label: 'Xem', kind: 'read' },
        update: { permission: 'he-thong:bank-account-update', label: 'Thêm / sửa', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'he-thong:bank-account-delete', label: 'Xoá', kind: 'cancel', base: 'catalog:write' },
      },
    },
    {
      id: 'he-thong.cn-danh-muc-loai-thue', code: 'ACC43', name: 'Biểu thuế', menuKey: 'loai-thue', kind: 'catalog', area: 'danh-muc', section: 'Kế toán và thuế', order: 213, module: 'he-thong', path: '/danh-muc/loai-thue', status: 'active',
      actions: {
        read: { permission: 'he-thong:catalog-tax-rate-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.cn-danh-muc-hop-dong', code: 'ACC25', name: 'Hợp đồng', menuKey: 'hop-dong', kind: 'catalog', area: 'danh-muc', section: 'Mua hàng', order: 613, module: 'he-thong', path: '/danh-muc/hop-dong', status: 'active',
      actions: {
        read: { permission: 'he-thong:catalog-contract-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.cn-danh-muc-loai-hop-dong', code: 'DM19', name: 'Loại hợp đồng', menuKey: 'loai-hop-dong', kind: 'catalog', area: 'danh-muc', section: 'Mua hàng', order: 612, module: 'he-thong', path: '/danh-muc/loai-hop-dong', status: 'active',
      actions: {
        read: { permission: 'he-thong:catalog-contract-type-read', label: 'Xem', kind: 'read' },
        update: { permission: 'catalog:write', label: 'Thêm / sửa', kind: 'write' },
      },
    },
    {
      id: 'he-thong.cn-danh-muc-khoan-muc', code: 'ACC24', name: 'Khoản mục chi phí', menuKey: 'khoan-muc', kind: 'catalog', area: 'danh-muc', section: 'Kế toán và thuế', order: 214, module: 'he-thong', path: '/danh-muc/khoan-muc', status: 'active',
      actions: {
        read: { permission: 'he-thong:catalog-cost-item-read', label: 'Xem', kind: 'read' },
        update: { permission: 'catalog:write', label: 'Thêm / sửa', kind: 'write' },
      },
    },
    {
      id: 'he-thong.cn-danh-muc-muc-thu-chi', code: 'DM17', name: 'Mục thu/chi', menuKey: 'muc-thu-chi', kind: 'catalog', area: 'danh-muc', section: 'Kế toán và thuế', order: 215, module: 'he-thong', path: '/danh-muc/muc-thu-chi', status: 'active',
      actions: {
        read: { permission: 'he-thong:catalog-cash-category-read', label: 'Xem', kind: 'read' },
        update: { permission: 'catalog:write', label: 'Thêm / sửa', kind: 'write' },
      },
    },
    {
      id: 'he-thong.cn-danh-muc-vu-viec', code: 'DM06', name: 'Vụ việc', menuKey: 'vu-viec', kind: 'catalog', area: 'danh-muc', section: 'Theo dõi chi tiết', order: 810, module: 'he-thong', path: '/danh-muc/vu-viec', status: 'active',
      actions: {
        read: { permission: 'he-thong:catalog-case-read', label: 'Xem', kind: 'read' },
        update: { permission: 'catalog:write', label: 'Thêm / sửa', kind: 'write' },
      },
    },
    {
      id: 'he-thong.cn-danh-muc-du-an', code: 'DM07', name: 'Công trình, dự án', menuKey: 'du-an', kind: 'catalog', area: 'danh-muc', section: 'Theo dõi chi tiết', order: 811, module: 'he-thong', path: '/danh-muc/du-an', status: 'active',
      actions: {
        read: { permission: 'he-thong:catalog-project-read', label: 'Xem', kind: 'read' },
        update: { permission: 'catalog:write', label: 'Thêm / sửa', kind: 'write' },
      },
    },
    {
      id: 'tai-san.loai-tai-san', code: 'ACC37', name: 'Nhóm, loại tài sản', menuKey: 'loai-ts', kind: 'catalog', area: 'danh-muc', section: 'Tài sản và CCDC', order: 512, module: 'tai-san', path: '/danh-muc/loai-tai-san', status: 'active',
      actions: {
        read: { permission: 'tai-san:asset-type-read', label: 'Xem', kind: 'read' },
        create: { permission: 'tai-san:asset-type-create', label: 'Thêm', kind: 'write', base: 'catalog:write' },
        update: { permission: 'tai-san:asset-type-update', label: 'Sửa', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'tai-san:asset-type-delete', label: 'Xoá', kind: 'cancel', base: 'catalog:write' },
      },
    },
    {
      id: 'he-thong.cn-danh-muc-nhom-ccdc', code: 'ACC19', name: 'Loại công cụ dụng cụ', menuKey: 'nhom-ccdc', kind: 'catalog', area: 'danh-muc', section: 'Tài sản và CCDC', order: 513, module: 'he-thong', path: '/danh-muc/nhom-ccdc', status: 'active',
      actions: {
        read: { permission: 'he-thong:catalog-tool-group-read', label: 'Xem', kind: 'read' },
        update: { permission: 'catalog:write', label: 'Thêm / sửa', kind: 'write' },
      },
    },
    {
      id: 'he-thong.cn-danh-muc-nguon-von', code: 'ACC20', name: 'Nguồn vốn', menuKey: 'dm-nguon-von', kind: 'catalog', area: 'danh-muc', section: 'Tài sản và CCDC', order: 510, module: 'he-thong', path: '/danh-muc/nguon-von', status: 'active',
      actions: {
        read: { permission: 'he-thong:catalog-capital-source-read', label: 'Xem', kind: 'read' },
        update: { permission: 'catalog:write', label: 'Thêm / sửa', kind: 'write' },
      },
    },
    {
      id: 'he-thong.cn-danh-muc-muc-dich-su-dung', code: 'ACC21', name: 'Mục đích sử dụng', menuKey: 'muc-dich', kind: 'catalog', area: 'danh-muc', section: 'Tài sản và CCDC', order: 511, module: 'he-thong', path: '/danh-muc/muc-dich-su-dung', status: 'active',
      actions: {
        read: { permission: 'he-thong:catalog-usage-purpose-read', label: 'Xem', kind: 'read' },
        update: { permission: 'catalog:write', label: 'Thêm / sửa', kind: 'write' },
      },
    },
    {
      id: 'mua-hang.hop-dong', code: 'MH29', name: 'Hợp đồng mua hàng', menuKey: 'mh-hop-dong', kind: 'catalog', area: 'danh-muc', section: 'Mua hàng', order: 614, module: 'mua-hang', path: '/mua-hang/hop-dong', status: 'active',
      actions: {
        purchasePriceUpdate: { permission: 'mua-hang:purchase-price-update', label: 'Thêm / sửa / xoá mặt hàng & giá mua NCC', kind: 'write', base: 'catalog:write' },
        read: { permission: 'mua-hang:contract-read', label: 'Xem', kind: 'read' },
        update: { permission: 'mua-hang:contract-update', label: 'Thêm / sửa / gửi duyệt / huỷ / thanh lý', kind: 'write' },
        approve: { permission: 'mua-hang:contract-approve', label: 'Duyệt / từ chối hợp đồng', kind: 'write' },
        // [2026-12-29 05:51 PM Nguyễn Văn Thủy] VFER-G4 — mẫu điều khoản bổ sung: máy chủ gác bằng settings:write (action contract-term-template-save); khai ở màn thay can() gắn cứng (đóng góp)
        termTemplate: { permission: 'settings:write', label: 'Quản lý mẫu điều khoản bổ sung', kind: 'write' },
        // [2026-12-29 06:05 PM Nguyễn Văn Thủy] VFER-G4 — kỳ thanh toán hợp đồng: máy chủ (contract-schedules, danh mục chung) gác bằng catalog:write — trước chỉ xét contract-update nên bấm Lưu mới bị từ chối (đóng góp)
        paymentSchedule: { permission: 'catalog:write', label: 'Sửa kỳ thanh toán hợp đồng', kind: 'write' },
      },
    },
    {
      id: 'mua-hang.chinh-sach', code: 'MH04', name: 'Quản lý chính sách thương mại nhà cung cấp', menuKey: 'mh-chinh-sach', kind: 'catalog', area: 'danh-muc', section: 'Mua hàng', order: 615, module: 'mua-hang', path: '/mua-hang/chinh-sach', status: 'active',
      actions: {
        read: { permission: 'mua-hang:policy-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:41 PM Nguyễn Văn Thủy] VFER-G4 — Xuất Excel chính sách theo mã riêng (mặc định theo quyền xem) (đóng góp)
        export: { permission: 'mua-hang:policy-export', label: 'Xuất Excel', kind: 'export' },
        create: { permission: 'mua-hang:policy-create', label: 'Thêm', kind: 'write' },
        update: { permission: 'mua-hang:policy-update', label: 'Sửa', kind: 'write' },
        delete: { permission: 'mua-hang:policy-delete', label: 'Xoá nháp', kind: 'cancel', base: 'catalog:write' },
        // [2026-12-30 07:23 PM Nguyễn Văn Thủy] VFER-V6 — nút Duyệt theo đúng quyền máy chủ đòi (mua-hang:policy-approve); quyền nền catalog:write làm người lập thấy nút Duyệt rồi bị 403 (đóng góp)
        approve: { permission: 'mua-hang:policy-approve', label: 'Duyệt', kind: 'write' },
      },
    },
  ],
};
