// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Bán hàng": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
// [2026-12-26 03:53 PM Nguyễn Văn Thủy] PHAN-QUYEN — nút xem của màn POS đặt tên read (trước là report / einvoiceIssue) để menu gác đúng quyền: trước đây ai đăng nhập cũng thấy màn POS (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: BÁN HÀNG
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const banHang: AreaFile = {
  area: { key: 'ban-hang', name: 'Bán hàng', icon: 'ShoppingCart', order: 50, description: 'Bán hàng, trả lại hàng bán, công nợ phải thu', color: '#d93025', module: 'ban-hang', homeLabel: 'Quy trình', tabs: ['/ban-hang/phieu-ban', '/ban-hang/tra-lai', '/app/pos/khuyen-mai', '/danh-muc/khach-hang'], upcoming: [{ section: '', names: ['Giảm giá hàng bán'] }, { section: 'Chính sách bán', names: ['Hạn mức nợ khách'] }] },
  screens: [
    {
      id: 'phieu-ban.don-dat-hang', code: 'BH20', name: 'Đơn đặt hàng', i18nKey: 'phieu-ban:menu.don_dat_hang', kind: 'document', area: 'ban-hang', section: '', order: 100, module: 'phieu-ban', path: '/app/phieu-ban/don-dat-hang', status: 'active',
      actions: {
        read: { permission: 'phieu-ban:read', label: 'Xem', kind: 'read' },
        write: { permission: 'phieu-ban:write', label: 'Lập / sửa', kind: 'write' },
        wholesale: { permission: 'phieu-ban:wholesale', label: 'Bán buôn', kind: 'write' },
        orderApprove: { permission: 'phieu-ban:order-approve', label: 'Duyệt đơn', kind: 'write' },
        create: { permission: 'phieu-ban:delivery-create', label: 'Lập chuyến giao', kind: 'write' },
        update: { permission: 'phieu-ban:delivery-update', label: 'Cập nhật chuyến giao', kind: 'write' },
      },
    },
    {
      id: 'ban-hang.phieu-ban', code: 'BH10', name: 'Bán hàng', menuKey: 'bh-phieu-ban', kind: 'document', area: 'ban-hang', section: '', order: 101, module: 'ban-hang', path: '/ban-hang/phieu-ban', status: 'active',
      actions: {
        read: { permission: 'ban-hang:invoice-read', label: 'Xem', kind: 'read' },
        create: { permission: 'ban-hang:invoice-create', label: 'Thêm', kind: 'write' },
        update: { permission: 'ban-hang:invoice-update', label: 'Sửa', kind: 'write' },
        cancel: { permission: 'ban-hang:invoice-cancel', label: 'Huỷ / xoá', kind: 'cancel', base: 'documents:write' },
        approve: { permission: 'ban-hang:invoice-approve', label: 'Duyệt / bỏ duyệt', kind: 'write' },
        export: { permission: 'ban-hang:invoice-export', label: 'Xuất Excel', kind: 'export' },
        // [2026-12-29 08:25 PM Nguyễn Văn Thủy] POS-VAO-BAN-HANG — thẻ Máy POS (trước là BH13): quyền POS khai cùng màn Bán hàng (đóng góp)
        posRead: { permission: 'pos:report', label: 'Xem đơn máy POS', kind: 'read' },
        posSell: { permission: 'pos:sell', label: 'Bán tại máy POS', kind: 'write' },
        posCancel: { permission: 'pos:cancel', label: 'Huỷ đơn chờ máy POS', kind: 'cancel' },
        posOfflineApprove: { permission: 'pos:offline-approve', label: 'Duyệt đơn mất mạng', kind: 'write' },
      },
    },
    // [2026-12-24 10:05 PM Nguyễn Văn Thủy] BAN-BUON — BH32 Bán buôn: chứng từ bán buôn kiêm xuất kho (phiếu bán Loại bán = Bán buôn, có Lý do) (đóng góp)
    {
      id: 'ban-hang.ban-buon', code: 'BH32', name: 'Bán buôn', kind: 'document', area: 'ban-hang', section: '', order: 101.5, module: 'phieu-ban', path: '/ban-hang/ban-buon', status: 'active',
      actions: {
        read: { permission: 'phieu-ban:read', label: 'Xem', kind: 'read' },
        create: { permission: 'phieu-ban:wholesale', label: 'Thêm', kind: 'write' },
        update: { permission: 'phieu-ban:wholesale', label: 'Sửa', kind: 'write' },
        approve: { permission: 'phieu-ban:wholesale-approve', label: 'Ghi sổ', kind: 'write' },
        adjust: { permission: 'phieu-ban:wholesale-adjust', label: 'Lập điều chỉnh / huỷ', kind: 'cancel' },
        export: { permission: 'ban-hang:invoice-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ban-hang.tra-lai', code: 'BH11', name: 'Trả lại hàng bán', menuKey: 'bh-tra-lai', kind: 'document', area: 'ban-hang', section: '', order: 102, module: 'ban-hang', path: '/ban-hang/tra-lai', status: 'active',
      actions: {
        read: { permission: 'ban-hang:return-read', label: 'Xem', kind: 'read' },
        create: { permission: 'ban-hang:return-create', label: 'Thêm', kind: 'write' },
        update: { permission: 'ban-hang:return-update', label: 'Sửa', kind: 'write' },
        cancel: { permission: 'ban-hang:return-cancel', label: 'Huỷ / xoá', kind: 'cancel', base: 'documents:write' },
        approve: { permission: 'ban-hang:return-approve', label: 'Duyệt / bỏ duyệt', kind: 'write' },
        export: { permission: 'ban-hang:return-export', label: 'Xuất Excel', kind: 'export' },
        // [2026-12-29 08:25 PM Nguyễn Văn Thủy] POS-VAO-BAN-HANG — thẻ Máy POS (trước là BH14) (đóng góp)
        posRead: { permission: 'pos:report', label: 'Xem phiếu trả máy POS', kind: 'read' },
        posReturn: { permission: 'pos:return', label: 'Trả / đổi hàng tại máy POS', kind: 'write' },
        posReturnApprove: { permission: 'pos:return-approve', label: 'Duyệt trả quá hạn', kind: 'write' },
      },
    },
    {
      id: 'ban-hang.cn-thu-tien', code: 'BH03', name: 'Thu tiền theo hình thức thanh toán', menuKey: 'thu-tien', kind: 'report', area: 'ban-hang', section: '', order: 103, module: 'ban-hang', path: '/ban-hang/thu-tien', alsoIn: [{ area: 'phan-rieng', section: 'Bán lẻ, giá vốn', order: 300 }], status: 'active',
      actions: {
        read: { permission: 'ban-hang:report-collection-by-method-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ban-hang:report-collection-by-method-print', label: 'In', kind: 'export' },
        export: { permission: 'ban-hang:report-collection-by-method-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      // [2026-12-25 10:04 AM Võ Hoàng] NGHIEM-THU — NT-BH-147: BH30 ẩn khi BH17 tắt "Đơn online (bot / lập tay) chờ ở máy bán" (đóng góp)
      id: 'pos.don-online', code: 'BH30', name: 'Đơn online', i18nKey: 'pos:menu.don_online', kind: 'document', area: 'ban-hang', section: 'Bán lẻ máy POS', order: 201, module: 'pos', path: '/app/pos/don-online', status: 'active',
      feature: 'bizcity.pos.feature_online_orders',
      actions: {
        read: { permission: 'pos:report', label: 'Xem', kind: 'read' },
        online: { permission: 'pos:online', label: 'Bot bán online', kind: 'write' },
        // [2026-12-25 11:41 AM Võ Hoàng] NGHIEM-THU — NT-BH-147: nút Chia / Chuyển cửa hàng, thẻ Chờ chia (đóng góp)
        assign: { permission: 'pos:online-order-assign', label: 'Chia đơn cho cửa hàng', kind: 'write' },
      },
    },
    {
      id: 'pos.ca-ban', code: 'BH15', name: 'Sổ ca bán', i18nKey: 'pos:menu.ca_ban', kind: 'report', area: 'ban-hang', section: 'Bán lẻ máy POS', order: 203, module: 'pos', path: '/app/pos/ca-ban', alsoIn: [{ area: 'phan-rieng', section: 'Bán lẻ máy POS', order: 203 }], status: 'active',
      actions: {
        read: { permission: 'pos:report', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'pos.chot-ngay', code: 'BH31', name: 'Chốt ngày', i18nKey: 'man:pos.chot_ngay', kind: 'document', area: 'ban-hang', section: 'Bán lẻ máy POS', order: 204, module: 'pos', path: '/app/pos/chot-ngay', status: 'active',
      actions: {
        read: { permission: 'pos:report', label: 'Xem', kind: 'read' },
        closeDay: { permission: 'pos:close-day', label: 'chot', kind: 'write' },
      },
    },
    {
      id: 'pos.kenh-ban', code: 'BH22', name: 'Kênh bán hàng', i18nKey: 'pos:menu.kenh_ban', kind: 'catalog', area: 'ban-hang', section: 'Bán lẻ máy POS', order: 205, module: 'pos', path: '/app/pos/kenh-ban', status: 'active',
      actions: {
        read: { permission: 'catalog:read', label: 'Xem', kind: 'read' },
        create: { permission: 'pos:sales-channel-create', label: 'Thêm kênh', kind: 'write' },
        update: { permission: 'pos:sales-channel-update', label: 'Sửa kênh', kind: 'write' },
        delete: { permission: 'pos:sales-channel-delete', label: 'Ngừng kênh', kind: 'cancel' },
      },
    },
    {
      id: 'pos.khuyen-mai', code: 'BH18', name: 'Chương trình khuyến mại', i18nKey: 'pos:menu.khuyen_mai', kind: 'document', area: 'ban-hang', section: 'Chính sách bán', order: 300, module: 'pos', path: '/app/pos/khuyen-mai', alsoIn: [{ area: 'phan-rieng', section: 'Bán lẻ máy POS', order: 200 }], status: 'active',
      actions: {
        read: { permission: 'catalog:read', label: 'Xem', kind: 'read' },
        approve: { permission: 'pos:promo-approve', label: 'Duyệt chương trình', kind: 'write' },
        control: { permission: 'pos:promo-control', label: 'Xem kiểm soát', kind: 'read' },
        alertHandle: { permission: 'pos:promo-alert-handle', label: 'Xử lý cảnh báo', kind: 'write' },
        manualPromoGrant: { permission: 'pos:manual-promo-grant', label: 'Chọn người tặng / giảm tay', kind: 'write' },
      },
    },
    {
      id: 'pos.chi-phi-km', code: 'BH24', name: 'Chi phí khuyến mại', i18nKey: 'pos:menu.chi_phi_km', kind: 'report', area: 'ban-hang', section: 'Chính sách bán', order: 301, module: 'pos', path: '/app/pos/chi-phi-km', status: 'active',
      actions: {
        read: { permission: 'pos:report', label: 'Xem', kind: 'read' },
      },
    },
    {
      // [2026-12-25 10:30 AM Nguyễn Văn Thủy] DANH-MUC — vị trí trong menu Danh mục theo quy trình khai báo 1 → 8 (Tổ chức · Kế toán và thuế · Tiền và ngân hàng · Hàng hoá và kho · Tài sản và CCDC · Mua hàng · Bán hàng · Theo dõi chi tiết) (đóng góp)
      id: 'he-thong.bang-gia', code: 'DM14', name: 'Bảng giá bán', menuKey: 'bang-gia', kind: 'catalog', area: 'ban-hang', section: 'Chính sách bán', order: 302, module: 'he-thong', path: '/danh-muc/bang-gia', alsoIn: [{ area: 'danh-muc', section: 'Bán hàng', order: 712 }], status: 'active',
      actions: {
        read: { permission: 'catalog:read', label: 'Xem', kind: 'read' },
        update: { permission: 'he-thong:price-list-update', label: 'Thêm / sửa', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'he-thong:price-list-delete', label: 'Xoá', kind: 'cancel', base: 'catalog:write' },
      },
    },
    {
      id: 'voucher.voucher', code: 'BH21', name: 'Voucher', i18nKey: 'voucher:menu.main', kind: 'document', area: 'ban-hang', section: 'Chính sách bán', order: 303, module: 'voucher', path: '/app/voucher', status: 'active',
      actions: {
        read: { permission: 'voucher:read', label: 'Xem', kind: 'read' },
        write: { permission: 'voucher:write', label: 'Lập / sửa đợt phát', kind: 'write' },
        use: { permission: 'voucher:use', label: 'Dùng voucher khi bán', kind: 'write' },
      },
    },
    {
      id: 'loyalty.diem', code: 'BH19', name: 'Điểm thành viên', i18nKey: 'loyalty:menu.diem', kind: 'document', area: 'ban-hang', section: 'Chính sách bán', order: 304, module: 'loyalty', path: '/app/loyalty/diem', status: 'active',
      actions: {
        read: { permission: 'loyalty:read', label: 'Xem', kind: 'read' },
        create: { permission: 'loyalty:policy-create', label: 'Lập nháp chính sách', kind: 'write' },
        update: { permission: 'loyalty:policy-update', label: 'Sửa / gửi duyệt chính sách', kind: 'write' },
        approve: { permission: 'loyalty:policy-approve', label: 'Duyệt chính sách', kind: 'write' },
        adjustmentCreate: { permission: 'loyalty:adjustment-create', label: 'Lập điều chỉnh điểm', kind: 'write' },
        adjustmentApprove: { permission: 'loyalty:adjustment-approve', label: 'Duyệt điều chỉnh điểm', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.doi-tru-cong-no', code: 'CN01', name: 'Khoản công nợ và đối trừ', menuKey: 'khoan-cong-no', kind: 'document', area: 'ban-hang', section: 'Công nợ phải thu', order: 400, module: 'ke-toan', path: '/cong-no/khoan-cong-no', alsoIn: [{ area: 'tong-hop', section: 'Công nợ', order: 200 }, { area: 'phan-rieng', section: 'Công nợ', order: 400 }], status: 'active',
      actions: {
        read: { permission: 'ke-toan:debt-matching-read', label: 'Xem', kind: 'read' },
        create: { permission: 'ke-toan:debt-matching-create', label: 'Đối trừ / tự đối trừ', kind: 'write', base: 'documents:write' },
        undo: { permission: 'ke-toan:debt-matching-undo', label: 'Gỡ đối trừ', kind: 'cancel', base: 'documents:write' },
      },
    },
    {
      id: 'ke-toan.cn-cong-no-phai-thu', code: 'CN02', name: 'Ghi tăng, giảm công nợ phải thu', menuKey: 'cn-phai-thu', kind: 'document', area: 'ban-hang', section: 'Công nợ phải thu', order: 401, module: 'ke-toan', path: '/cong-no/phai-thu', alsoIn: [{ area: 'tong-hop', section: 'Công nợ', order: 201 }, { area: 'phan-rieng', section: 'Công nợ', order: 401 }], status: 'active',
      actions: {
        read: { permission: 'ke-toan:receivable-adjustment-read', label: 'Xem', kind: 'read' },
        // [2026-12-29 06:17 PM Nguyễn Văn Thủy] VFER-G4 — nút Thêm khai ở màn (phiếu ghi tăng / giảm nợ = phiếu kế toán manual, máy chủ chặn bằng mã này) (đóng góp)
        create: { permission: 'ke-toan:journal-voucher-create', label: 'Thêm', kind: 'write', base: 'documents:write' },
      },
    },
    {
      id: 'he-thong.doi-tuong', code: 'DM12', name: 'Khách hàng', menuKey: 'khach-hang', kind: 'catalog', area: 'ban-hang', section: 'Danh mục', order: 500, module: 'he-thong', path: '/danh-muc/khach-hang', alsoIn: [{ area: 'danh-muc', section: 'Bán hàng', order: 711 }], status: 'active',
      actions: {
        read: { permission: 'catalog:read', label: 'Xem', kind: 'read' },
        create: { permission: 'he-thong:partner-create', label: 'Thêm', kind: 'write', base: 'catalog:write' },
        update: { permission: 'he-thong:partner-update', label: 'Sửa', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'he-thong:partner-delete', label: 'Xoá', kind: 'cancel', base: 'catalog:write' },
        import: { permission: 'he-thong:partner-import', label: 'Nhập Excel', kind: 'write', base: 'catalog:write' },
      },
    },
    {
      id: 'he-thong.mat-hang', code: 'DM10', name: 'Danh sách hàng hoá, dịch vụ', menuKey: 'mat-hang', kind: 'catalog', area: 'ban-hang', section: 'Danh mục', order: 501, module: 'he-thong', path: '/danh-muc/mat-hang', alsoIn: [{ area: 'kho', section: 'Danh mục', order: 200 }, { area: 'danh-muc', section: 'Hàng hoá và kho', order: 413 }], status: 'active',
      actions: {
        read: { permission: 'catalog:read', label: 'Xem', kind: 'read' },
        update: { permission: 'he-thong:item-update', label: 'Thêm / sửa', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'he-thong:item-delete', label: 'Xoá', kind: 'cancel', base: 'catalog:write' },
        import: { permission: 'he-thong:item-import', label: 'Nhập Excel', kind: 'write', base: 'catalog:write' },
      },
    },
    {
      id: 'he-thong.cn-cau-hinh-hinh-thuc-thanh-toan', code: 'DM05', name: 'Hình thức thanh toán', menuKey: 'hinh-thuc-tt', kind: 'catalog', area: 'ban-hang', section: 'Danh mục', order: 502, module: 'he-thong', path: '/cau-hinh/hinh-thuc-thanh-toan', alsoIn: [{ area: 'danh-muc', section: 'Tiền và ngân hàng', order: 311 }, { area: 'phan-rieng', section: 'Bán lẻ, giá vốn', order: 301 }], status: 'active',
      actions: {
        read: { permission: 'he-thong:setting-payment-method-read', label: 'Xem', kind: 'read' },
        update: { permission: 'settings:write', label: 'Thêm / sửa hình thức thanh toán', kind: 'write' },
      },
    },
    {
      id: 'ban-hang.cn-bieu-do', code: 'BH29', name: 'Biểu đồ bán hàng', menuKey: 'bh-bieu-do', kind: 'chart', area: 'ban-hang', section: 'Bán hàng', order: 5100, zone: 'reports', module: 'ban-hang', path: '/ban-hang/bieu-do', alsoIn: [{ area: 'phan-rieng', section: 'Bán lẻ máy POS', order: 204 }], status: 'active',
      actions: {
        read: { permission: 'ban-hang:sales-chart-read', label: 'Sử dụng', kind: 'export' },
      },
    },
    {
      id: 'ban-hang.cn-bao-cao', code: 'BH01', name: 'Sổ chi tiết bán hàng', menuKey: 'bc-ban-hang', kind: 'report', area: 'ban-hang', section: 'Bán hàng', order: 5101, zone: 'reports', module: 'ban-hang', path: '/ban-hang/bao-cao', status: 'active',
      actions: {
        read: { permission: 'ban-hang:report-sales-detail-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ban-hang:report-sales-detail-print', label: 'In', kind: 'export' },
        export: { permission: 'ban-hang:report-sales-detail-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ban-hang.cn-tong-hop', code: 'BH02', name: 'Tổng hợp bán hàng', menuKey: 'th-ban-hang', kind: 'report', area: 'ban-hang', section: 'Bán hàng', order: 5102, zone: 'reports', module: 'ban-hang', path: '/ban-hang/tong-hop', status: 'active',
      actions: {
        read: { permission: 'ban-hang:report-sales-summary-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ban-hang:report-sales-summary-print', label: 'In', kind: 'export' },
        export: { permission: 'ban-hang:report-sales-summary-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-cong-no-nhat-ky-ban-hang', code: 'ACC84', name: 'Sổ nhật ký bán hàng', menuKey: 'nk-ban-hang', kind: 'report', area: 'ban-hang', section: 'Bán hàng', order: 5103, zone: 'reports', module: 'ke-toan', path: '/cong-no/nhat-ky-ban-hang', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-sales-journal-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-sales-journal-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-sales-journal-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ban-hang.cn-lai-gop', code: 'BH04', name: 'Lãi gộp theo mặt hàng', menuKey: 'lai-gop', kind: 'report', area: 'ban-hang', section: 'Bán hàng', order: 5104, zone: 'reports', module: 'ban-hang', path: '/ban-hang/lai-gop', status: 'active',
      actions: {
        read: { permission: 'ban-hang:report-gross-profit-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ban-hang:report-gross-profit-print', label: 'In', kind: 'export' },
        export: { permission: 'ban-hang:report-gross-profit-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ban-hang.cn-thu-tien-ban-hang', code: 'BH05', name: 'Đối chiếu chứng từ bán hàng và thu tiền', menuKey: 'thu-tien-ban-hang', kind: 'report', area: 'ban-hang', section: 'Bán hàng', order: 5105, zone: 'reports', module: 'ban-hang', path: '/ban-hang/thu-tien-ban-hang', status: 'active',
      actions: {
        read: { permission: 'ban-hang:report-sales-collection-reconcile-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ban-hang:report-sales-collection-reconcile-print', label: 'In', kind: 'export' },
        export: { permission: 'ban-hang:report-sales-collection-reconcile-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'pos.bao-cao-khach', code: 'BH23', name: 'Báo cáo khách hàng', i18nKey: 'pos:menu.bao_cao_khach', kind: 'report', area: 'ban-hang', section: 'Bán hàng', order: 5106, zone: 'reports', module: 'pos', path: '/app/pos/bao-cao-khach', status: 'active',
      actions: {
        read: { permission: 'pos:report', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'pos.quyet-toan-qua', code: 'BH25', name: 'Quyết toán quà', i18nKey: 'pos:menu.quyet_toan_qua', kind: 'report', area: 'ban-hang', section: 'Bán hàng', order: 5107, zone: 'reports', module: 'pos', path: '/app/pos/quyet-toan-qua', status: 'active',
      actions: {
        read: { permission: 'pos:report', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'pos.canh-bao', code: 'BH26', name: 'Cảnh báo cửa hàng', i18nKey: 'pos:menu.canh_bao', kind: 'report', area: 'ban-hang', section: 'Bán hàng', order: 5108, zone: 'reports', module: 'pos', path: '/app/pos/canh-bao', status: 'active',
      actions: {
        read: { permission: 'pos:report', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'pos.hoa-don-cho', code: 'BH27', name: 'Hoá đơn chờ phát hành', i18nKey: 'pos:menu.hoa_don_cho', kind: 'document', area: 'ban-hang', section: 'Bán hàng', order: 5109, zone: 'reports', module: 'pos', path: '/app/pos/hoa-don-cho', status: 'active',
      actions: {
        read: { permission: 'pos:einvoice-issue', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'pos.dieu-chuyen-don-tam', code: 'BH28', name: 'Điều chuyển cho đơn tạm', i18nKey: 'pos:menu.dieu_chuyen_don_tam', kind: 'document', area: 'ban-hang', section: 'Bán hàng', order: 5110, zone: 'reports', module: 'pos', path: '/app/pos/dieu-chuyen-don-tam', status: 'active',
      actions: {
        read: { permission: 'pos:report', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-cong-no-phai-thu', code: 'ACC38A', name: 'Tổng hợp công nợ phải thu khách hàng', menuKey: 'th-phai-thu', kind: 'report', area: 'ban-hang', section: 'Công nợ phải thu', order: 5200, zone: 'reports', module: 'ke-toan', path: '/bao-cao/cong-no-phai-thu', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-receivable-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-receivable-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-receivable-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-chi-tiet-cong-no-phai-thu', code: 'ACC40A', name: 'Chi tiết công nợ phải thu khách hàng', menuKey: 'ct-phai-thu', kind: 'report', area: 'ban-hang', section: 'Công nợ phải thu', order: 5201, zone: 'reports', module: 'ke-toan', path: '/bao-cao/chi-tiet-cong-no-phai-thu', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-receivable-detail-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-receivable-detail-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-receivable-detail-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-cong-no-theo-han', code: 'ACC39', name: 'Sổ công nợ theo hạn thanh toán', menuKey: 'cn-han-tt', kind: 'report', area: 'ban-hang', section: 'Công nợ phải thu', order: 5202, zone: 'reports', module: 'ke-toan', path: '/bao-cao/cong-no-theo-han', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-debt-by-due-date-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-debt-by-due-date-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-debt-by-due-date-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-tuoi-no-trong-han', code: 'ACC67A', name: 'Công nợ theo tuổi nợ trong hạn', menuKey: 'tuoi-no-th', kind: 'report', area: 'ban-hang', section: 'Công nợ phải thu', order: 5204, zone: 'reports', module: 'ke-toan', path: '/bao-cao/tuoi-no-trong-han', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-debt-aging-current-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-debt-aging-current-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-debt-aging-current-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-tuoi-no-qua-han', code: 'ACC67B', name: 'Công nợ theo tuổi nợ quá hạn', menuKey: 'tuoi-no-qh', kind: 'report', area: 'ban-hang', section: 'Công nợ phải thu', order: 5205, zone: 'reports', module: 'ke-toan', path: '/bao-cao/tuoi-no-qua-han', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-debt-aging-overdue-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-debt-aging-overdue-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-debt-aging-overdue-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-cong-no-theo-mat-hang', code: 'ACC68', name: 'Công nợ theo mặt hàng', menuKey: 'cn-mh', kind: 'report', area: 'ban-hang', section: 'Công nợ phải thu', order: 5206, zone: 'reports', module: 'ke-toan', path: '/bao-cao/cong-no-theo-mat-hang', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-debt-by-item-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-debt-by-item-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-debt-by-item-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
  ],
};
