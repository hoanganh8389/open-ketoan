// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Kho": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: KHO
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const kho: AreaFile = {
  area: { key: 'kho', name: 'Kho', icon: 'Warehouse', order: 60, description: 'Nhập kho, xuất kho, chuyển kho, tính giá xuất kho', color: '#7b1fa2', module: 'kho', homeLabel: 'Quy trình', tabs: ['/kho/phieu-nhap', '/kho/phieu-xuat', '/kho/phan-tich-chuyen-kho', '/kho/chuyen-kho', '/app/de-nghi-dieu-chuyen', '/nghiep-vu/tinh-gia-von'] },
  screens: [
    {
      id: 'kho.cn-phieu-nhap', code: 'KHO08', name: 'Phiếu nhập kho', menuKey: 'kho-phieu-nhap', kind: 'document', area: 'kho', section: '', order: 100, module: 'kho', path: '/kho/phieu-nhap', status: 'active',
      actions: {
        read: { permission: 'kho:receipt-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:51 PM Nguyễn Văn Thủy] VFER-G4 — thao tác phiếu kho lập ở Kho khai ở màn (trước gắn cứng can() trong trang); máy chủ chặn bằng đúng các mã này (đóng góp)
        create: { permission: 'kho:adjustment-create', label: 'Lập / sửa / điều chỉnh phiếu', kind: 'write' },
        cancel: { permission: 'kho:adjustment-cancel', label: 'Huỷ phiếu', kind: 'cancel' },
        approve: { permission: 'kho:adjustment-approve', label: 'Duyệt (ghi sổ)', kind: 'write' },
      },
    },
    {
      id: 'kho.cn-phieu-xuat', code: 'KHO09', name: 'Phiếu xuất kho', menuKey: 'kho-phieu-xuat', kind: 'document', area: 'kho', section: '', order: 101, module: 'kho', path: '/kho/phieu-xuat', status: 'active',
      actions: {
        read: { permission: 'kho:issue-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:51 PM Nguyễn Văn Thủy] VFER-G4 — thao tác phiếu kho lập ở Kho khai ở màn (trước gắn cứng can() trong trang); máy chủ chặn bằng đúng các mã này (đóng góp)
        create: { permission: 'kho:adjustment-create', label: 'Lập / sửa / điều chỉnh phiếu', kind: 'write' },
        cancel: { permission: 'kho:adjustment-cancel', label: 'Huỷ phiếu', kind: 'cancel' },
        approve: { permission: 'kho:adjustment-approve', label: 'Duyệt (ghi sổ)', kind: 'write' },
      },
    },
    {
      id: 'xuat-dieu-chinh.phieu', code: 'BH06', name: 'Xuất kho điều chỉnh', i18nKey: 'xuat-dieu-chinh:menu.phieu', kind: 'document', area: 'kho', section: '', order: 102, module: 'xuat-dieu-chinh', path: '/app/xuat-dieu-chinh', status: 'active',
      actions: {
        read: { permission: 'xuat-dieu-chinh:voucher-read', label: 'Xem, in', kind: 'read' },
        create: { permission: 'xuat-dieu-chinh:voucher-create', label: 'Thêm, lưu nháp, ghi sổ', kind: 'write' },
        cancel: { permission: 'xuat-dieu-chinh:voucher-cancel', label: 'Huỷ phiếu', kind: 'cancel' },
      },
    },
    {
      id: 'kho.cn-phan-tich-chuyen-kho', code: 'KHO13', name: 'Phân tích chuyển kho', menuKey: 'kho-phan-tich-chuyen-kho', kind: 'report', area: 'kho', section: '', order: 103, module: 'kho', path: '/kho/phan-tich-chuyen-kho', status: 'active',
      actions: {
        read: { permission: 'kho:report-transfer-analysis-read', label: 'Xem', kind: 'export' },
        print: { permission: 'kho:report-transfer-analysis-print', label: 'In', kind: 'export' },
        export: { permission: 'kho:report-transfer-analysis-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'kho.chuyen-kho', code: 'KHO01', name: 'Chuyển kho', menuKey: 'kho-chuyen-kho', kind: 'document', area: 'kho', section: '', order: 104, module: 'kho', path: '/kho/chuyen-kho', status: 'active',
      actions: {
        read: { permission: 'kho:transfer-read', label: 'Xem', kind: 'read' },
        create: { permission: 'kho:transfer-create', label: 'Thêm', kind: 'write' },
        update: { permission: 'kho:transfer-update', label: 'Sửa', kind: 'write' },
        receive: { permission: 'kho:transfer-receive', label: 'Nhận hàng / bỏ nhận', kind: 'write' },
        approveIssue: { permission: 'kho:transfer-approve-issue', label: 'Duyệt xuất', kind: 'write' },
        adjust: { permission: 'kho:transfer-adjust', label: 'Mở / huỷ điều chỉnh', kind: 'write' },
        adjustApprove: { permission: 'kho:transfer-adjust-approve', label: 'Duyệt điều chỉnh', kind: 'write' },
        cancel: { permission: 'kho:transfer-cancel', label: 'Huỷ', kind: 'cancel' },
        reject: { permission: 'kho:transfer-reject', label: 'Từ chối nhận (bên nhận)', kind: 'cancel' },
        // [2026-12-29 05:08 PM Nguyễn Văn Thủy] THANH-NUT-CHUNG — In / Xuất Excel của KHO01 khai ở màn (PrintButton, NutBang gác theo đây) (đóng góp)
        print: { permission: 'kho:transfer-print', label: 'In phiếu', kind: 'export' },
        export: { permission: 'kho:transfer-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'de-nghi-dieu-chuyen.phieu', code: 'KHO04', name: 'Đề nghị điều chuyển', i18nKey: 'de-nghi-dieu-chuyen:menu.phieu', kind: 'document', area: 'kho', section: '', order: 105, module: 'de-nghi-dieu-chuyen', path: '/app/de-nghi-dieu-chuyen', status: 'active',
      actions: {
        read: { permission: 'de-nghi-dieu-chuyen:request-read', label: 'Xem, in', kind: 'read' },
        create: { permission: 'de-nghi-dieu-chuyen:request-create', label: 'Lập, sửa, huỷ đề nghị đang chờ', kind: 'write' },
        approve: { permission: 'de-nghi-dieu-chuyen:request-approve', label: 'Duyệt, lập phiếu chuyển kho KHO01 nháp, từ chối', kind: 'write' },
        receiverApprove: { permission: 'de-nghi-dieu-chuyen:request-receiver-approve', label: 'Shop nhận duyệt / từ chối đề nghị chuyển về mình', kind: 'write' },
      },
    },
    // [2026-12-27 08:13 PM khanhtd] NGHIEM-THU — NT-KHO-019: ba màn Trace 3 (đóng góp)
    {
      id: 'trace3.tao-uid', code: 'KHO17', name: 'Tạo VnUid và in tem', i18nKey: 'trace3:menu.create', kind: 'document', area: 'kho', section: 'Truy xuất nguồn gốc', order: 120, module: 'trace3', path: '/app/trace3/tao-uid', status: 'active',
      actions: {
        read: { permission: 'trace3:uid-create', label: 'Xem, tạo VnUid, in tem', kind: 'write' },
        cancel: { permission: 'trace3:uid-cancel', label: 'Huỷ VnUid', kind: 'cancel' },
      },
    },
    {
      id: 'trace3.quet', code: 'KHO18', name: 'Quét VnUid theo phiếu', i18nKey: 'trace3:menu.scan', kind: 'document', area: 'kho', section: 'Truy xuất nguồn gốc', order: 121, module: 'trace3', path: '/app/trace3/quet', status: 'active',
      actions: {
        read: { permission: 'trace3:uid-scan', label: 'Quét, bỏ quét nhầm, mở thùng', kind: 'write' },
      },
    },
    {
      id: 'trace3.tra-cuu', code: 'KHO19', name: 'Tra cứu nguồn gốc', i18nKey: 'trace3:menu.lookup', kind: 'document', area: 'kho', section: 'Truy xuất nguồn gốc', order: 122, module: 'trace3', path: '/app/trace3/tra-cuu', status: 'active',
      actions: {
        read: { permission: 'trace3:uid-read', label: 'Xem', kind: 'read' },
        print: { permission: 'trace3:uid-create', label: 'In lại tem', kind: 'write' },
        cancel: { permission: 'trace3:uid-cancel', label: 'Huỷ VnUid', kind: 'cancel' },
      },
    },
    {
      id: 'kho.kiem-ke', code: 'KHO02', name: 'Kiểm kê kho', menuKey: 'kiem-ke-kho', kind: 'document', area: 'kho', section: '', order: 106, module: 'kho', path: '/kho/kiem-ke', status: 'active',
      actions: {
        read: { permission: 'kho:stock-count-read', label: 'Xem', kind: 'read' },
        create: { permission: 'kho:stock-count-create', label: 'Thêm', kind: 'write' },
        update: { permission: 'kho:stock-count-update', label: 'Sửa nháp', kind: 'write' },
        record: { permission: 'kho:stock-count-record', label: 'Ghi nhận chênh lệch', kind: 'write' },
        unrecord: { permission: 'kho:stock-count-unrecord', label: 'Bỏ ghi nhận', kind: 'cancel' },
        verify: { permission: 'kho:stock-count-verify', label: 'Xác minh', kind: 'write' },
        decide: { permission: 'kho:stock-count-decide', label: 'Quyết định xử lý', kind: 'write' },
        decideCancel: { permission: 'kho:stock-count-decide-cancel', label: 'Huỷ quyết định', kind: 'cancel' },
      },
    },
    // [2026-12-23 08:19 AM kiennt] NT-KHO-020 — KK01, KK03 của module kiem-ke-ksnb cạnh Kiểm kê kho (đóng góp)
    {
      id: 'kiem-ke-ksnb.ke-hoach', code: 'KK01', name: 'Kế hoạch kiểm kê', i18nKey: 'kiem-ke-ksnb:menu.ke_hoach', kind: 'document', area: 'kho', section: '', order: 106.1, module: 'kiem-ke-ksnb', path: '/app/kiem-ke-ksnb/ke-hoach', status: 'active',
      actions: {
        read: { permission: 'kiem-ke-ksnb:count-task-read', label: 'Xem nhiệm vụ, đối chiếu, biên bản', kind: 'read' },
        manage: { permission: 'kiem-ke-ksnb:count-task-manage', label: 'Tạo / giao / huỷ nhiệm vụ, chốt, lập và gửi biên bản', kind: 'write' },
      },
    },
    {
      id: 'kiem-ke-ksnb.dem', code: 'KK03', name: 'Đếm kiểm kê', i18nKey: 'kiem-ke-ksnb:menu.dem', kind: 'document', area: 'kho', section: '', order: 106.2, module: 'kiem-ke-ksnb', path: '/app/kiem-ke-ksnb/dem', status: 'active',
      actions: {
        read: { permission: 'kiem-ke-ksnb:count-entry-create', label: 'Mở nhiệm vụ được giao', kind: 'read' },
        create: { permission: 'kiem-ke-ksnb:count-entry-create', label: 'Đếm, nộp kết quả nhiệm vụ được giao', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.gia-von', code: 'ACC49', name: 'Tính giá vốn', menuKey: 'gia-von', kind: 'document', area: 'kho', section: '', order: 107, module: 'ke-toan', path: '/nghiep-vu/tinh-gia-von', status: 'active',
      actions: {
        read: { permission: 'ke-toan:cogs-read', label: 'Xem', kind: 'read' },
        calculate: { permission: 'ke-toan:cogs-calculate', label: 'Tính giá vốn', kind: 'write' },
      },
    },
    {
      // [2026-12-25 10:30 AM Nguyễn Văn Thủy] DANH-MUC — vị trí trong menu Danh mục theo quy trình khai báo 1 → 8 (Tổ chức · Kế toán và thuế · Tiền và ngân hàng · Hàng hoá và kho · Tài sản và CCDC · Mua hàng · Bán hàng · Theo dõi chi tiết) (đóng góp)
      id: 'he-thong.cn-danh-muc-so-do-to-chuc', code: 'DM16', name: 'Cơ cấu tổ chức', menuKey: 'so-do-to-chuc', kind: 'catalog', area: 'kho', section: 'Danh mục', order: 201, module: 'he-thong', path: '/danh-muc/so-do-to-chuc', alsoIn: [{ area: 'danh-muc', section: 'Tổ chức', order: 110 }], status: 'active',
      actions: {
        read: { permission: 'he-thong:catalog-org-chart-read', label: 'Xem', kind: 'read' },
        update: { permission: 'catalog:write', label: 'Thêm / sửa đơn vị', kind: 'write' },
      },
    },
    {
      id: 'he-thong.loai-kho', code: 'DM18', name: 'Loại kho', menuKey: 'loai-kho', kind: 'catalog', area: 'kho', section: 'Danh mục', order: 202, module: 'he-thong', path: '/danh-muc/loai-kho', alsoIn: [{ area: 'danh-muc', section: 'Hàng hoá và kho', order: 411 }], status: 'active',
      actions: {
        read: { permission: 'catalog:read', label: 'Xem', kind: 'read' },
        update: { permission: 'he-thong:warehouse-type-update', label: 'Thêm / sửa', kind: 'write', base: 'catalog:write' },
      },
    },
    {
      id: 'he-thong.don-vi-tinh', code: 'DM15', name: 'Đơn vị tính', menuKey: 'don-vi-tinh', kind: 'catalog', area: 'kho', section: 'Danh mục', order: 203, module: 'he-thong', path: '/danh-muc/don-vi-tinh', alsoIn: [{ area: 'danh-muc', section: 'Hàng hoá và kho', order: 410 }], status: 'active',
      actions: {
        read: { permission: 'catalog:read', label: 'Xem', kind: 'read' },
        create: { permission: 'he-thong:unit-create', label: 'Thêm', kind: 'write', base: 'catalog:write' },
        update: { permission: 'he-thong:unit-update', label: 'Sửa', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'he-thong:unit-delete', label: 'Xoá', kind: 'cancel', base: 'catalog:write' },
      },
    },
    {
      id: 'mua-hang.so-kho', code: 'MH24', name: 'Sổ kho theo mặt hàng', menuKey: 'mh-so-kho', kind: 'report', area: 'kho', section: 'Kho', order: 5100, zone: 'reports', module: 'mua-hang', path: '/mua-hang/so-kho', status: 'active',
      actions: {
        read: { permission: 'mua-hang:stock-ledger-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'mua-hang.ton-kho', code: 'MH25', name: 'Tồn kho theo mặt hàng', menuKey: 'mh-ton-kho', kind: 'report', area: 'kho', section: 'Kho', order: 5101, zone: 'reports', module: 'mua-hang', path: '/mua-hang/ton-kho', status: 'active',
      actions: {
        read: { permission: 'mua-hang:stock-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-so-chi-tiet-hang-hoa', code: 'ACC82', name: 'Sổ chi tiết vật tư hàng hóa', menuKey: 'ct-hang-hoa', kind: 'report', area: 'kho', section: 'Kho', order: 5102, zone: 'reports', module: 'ke-toan', path: '/bao-cao/so-chi-tiet-hang-hoa', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-item-ledger-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-item-ledger-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-item-ledger-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-nhap-xuat-ton', code: 'ACC83', name: 'Tổng hợp tồn kho', menuKey: 'nxt', kind: 'report', area: 'kho', section: 'Kho', order: 5103, zone: 'reports', module: 'ke-toan', path: '/bao-cao/nhap-xuat-ton', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-inventory-summary-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-inventory-summary-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-inventory-summary-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-ton-nhieu-kho', code: 'ACC83N', name: 'Tổng hợp tồn trên nhiều kho', menuKey: 'ton-nhieu-kho', kind: 'report', area: 'kho', section: 'Kho', order: 5104, zone: 'reports', module: 'ke-toan', path: '/bao-cao/ton-nhieu-kho', alsoIn: [{ area: 'phan-tich', section: 'Theo nhiều chi nhánh', order: 5102, zone: 'reports' }], status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-stock-multi-warehouse-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-stock-multi-warehouse-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-stock-multi-warehouse-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'kho.cn-the-kho', code: 'KHO06', name: 'Thẻ kho', menuKey: 'kho-the-kho', kind: 'report', area: 'kho', section: 'Kho', order: 5105, zone: 'reports', module: 'kho', path: '/kho/the-kho', status: 'active',
      actions: {
        read: { permission: 'kho:report-stock-card-read', label: 'Xem', kind: 'export' },
        print: { permission: 'kho:report-stock-card-print', label: 'In', kind: 'export' },
        export: { permission: 'kho:report-stock-card-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'kho.cn-ton-theo-hoa-don', code: 'KHO11', name: 'Tồn có hoá đơn / không hoá đơn', menuKey: 'kho-ton-theo-hoa-don', kind: 'report', area: 'kho', section: 'Kho', order: 5107, zone: 'reports', module: 'kho', path: '/kho/ton-theo-hoa-don', status: 'active',
      actions: {
        read: { permission: 'kho:report-stock-by-invoice-read', label: 'Xem', kind: 'export' },
        print: { permission: 'kho:report-stock-by-invoice-print', label: 'In', kind: 'export' },
        export: { permission: 'kho:report-stock-by-invoice-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'kho.cn-kiem-soat-noi-bo', code: 'KHO12', name: 'Kiểm soát vận hành kho', menuKey: 'kho-kiem-soat-noi-bo', kind: 'report', area: 'kho', section: 'Kiểm soát nội bộ', order: 5203, zone: 'reports', module: 'kho', path: '/kho/kiem-soat-noi-bo', status: 'active',
      actions: {
        read: { permission: 'kho:report-internal-control-read', label: 'Xem', kind: 'export' },
        print: { permission: 'kho:report-internal-control-print', label: 'In', kind: 'export' },
        export: { permission: 'kho:report-internal-control-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-chuyen-kho', code: 'HH01', name: 'Sổ chuyển kho nội bộ', menuKey: 'chuyen-kho', kind: 'report', area: 'kho', section: 'Kho', order: 5109, zone: 'reports', module: 'ke-toan', path: '/bao-cao/chuyen-kho', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-stock-transfer-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-stock-transfer-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-stock-transfer-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'kho.cn-doi-chieu-so-cai', code: 'KHO07', name: 'Đối chiếu kho và sổ cái', menuKey: 'kho-doi-chieu', kind: 'report', area: 'kho', section: 'Kho', order: 5110, zone: 'reports', module: 'kho', path: '/kho/doi-chieu-so-cai', status: 'active',
      actions: {
        read: { permission: 'kho:report-ledger-reconcile-read', label: 'Xem', kind: 'export' },
        print: { permission: 'kho:report-ledger-reconcile-print', label: 'In', kind: 'export' },
        export: { permission: 'kho:report-ledger-reconcile-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    // [2026-12-23 08:19 AM kiennt] NT-KHO-020 — nhóm báo cáo Kiểm soát nội bộ: KSNB01, KSNB05, KSNB06, KHO12 (đóng góp)
    {
      id: 'kiem-ke-ksnb.ksnb', code: 'KSNB01', name: 'Tổng quan kiểm soát nội bộ', i18nKey: 'kiem-ke-ksnb:menu.tong_quan', kind: 'report', area: 'kho', section: 'Kiểm soát nội bộ', order: 5200, zone: 'reports', module: 'kiem-ke-ksnb', path: '/app/kiem-ke-ksnb/ksnb', status: 'active',
      actions: {
        read: { permission: 'kiem-ke-ksnb:control-read', label: 'Xem chỉ số, cửa hàng, giao dịch, chứng từ', kind: 'read' },
      },
    },
    {
      id: 'kiem-ke-ksnb.canh-bao', code: 'KSNB05', name: 'Xử lý cảnh báo kiểm soát', i18nKey: 'kiem-ke-ksnb:menu.canh_bao', kind: 'report', area: 'kho', section: 'Kiểm soát nội bộ', order: 5201, zone: 'reports', module: 'kiem-ke-ksnb', path: '/app/kiem-ke-ksnb/canh-bao', status: 'active',
      actions: {
        read: { permission: 'kiem-ke-ksnb:control-read', label: 'Xem cảnh báo', kind: 'read' },
        handle: { permission: 'kiem-ke-ksnb:alert-handle', label: 'Nhận xử lý, yêu cầu giải trình, kết luận, tạo / quét', kind: 'write' },
      },
    },
    {
      id: 'kiem-ke-ksnb.giai-trinh', code: 'KSNB06', name: 'Giải trình cảnh báo', i18nKey: 'kiem-ke-ksnb:menu.giai_trinh', kind: 'report', area: 'kho', section: 'Kiểm soát nội bộ', order: 5202, zone: 'reports', module: 'kiem-ke-ksnb', path: '/app/kiem-ke-ksnb/giai-trinh', status: 'active',
      actions: {
        read: { permission: 'kiem-ke-ksnb:alert-explain', label: 'Xem cảnh báo cần giải trình của chi nhánh mình', kind: 'read' },
        explain: { permission: 'kiem-ke-ksnb:alert-explain', label: 'Gửi giải trình', kind: 'write' },
      },
    },
  ],
};
