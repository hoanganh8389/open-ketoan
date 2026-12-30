// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Thuế": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: THUẾ
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const thue: AreaFile = {
  area: { key: 'thue', name: 'Thuế', icon: 'Percent', order: 100, description: 'Khai thuế GTGT, quyết toán TNDN, bảng kê hoá đơn', color: '#5d4037', module: 'thue', tabs: ['/thue/to-khai-gtgt', '/thue/quyet-toan-tndn', '/thue/hoa-don-rui-ro'], upcoming: [{ section: 'Khai thuế', names: ['Giấy nộp tiền vào ngân sách'] }] },
  screens: [
    {
      id: 'thue.to-khai-gtgt', code: 'ACC66', name: 'Khai thuế', menuKey: 'to-khai', kind: 'document', area: 'thue', section: 'Khai thuế', order: 100, module: 'thue', path: '/thue/to-khai-gtgt', status: 'active',
      actions: {
        read: { permission: 'thue:vat-return-read', label: 'Xem', kind: 'read' },
        save: { permission: 'thue:vat-return-save', label: 'Lưu tờ khai', kind: 'write' },
        supplement: { permission: 'thue:vat-return-supplement', label: 'Lập tờ khai bổ sung', kind: 'write' },
        accept: { permission: 'thue:vat-return-accept', label: 'Đánh dấu cơ quan thuế chấp nhận', kind: 'write' },
        delete: { permission: 'thue:vat-return-delete', label: 'Xoá lần khai chưa chấp nhận', kind: 'cancel' },
      },
    },
    {
      id: 'thue.quyet-toan-tndn', code: 'TNDN03', name: 'Quyết toán thuế TNDN', menuKey: 'quyet-toan-tndn', kind: 'document', area: 'thue', section: 'Khai thuế', order: 101, module: 'thue', path: '/thue/quyet-toan-tndn', status: 'active',
      actions: {
        read: { permission: 'thue:cit-finalization-read', label: 'Xem', kind: 'read' },
        save: { permission: 'thue:cit-finalization-save', label: 'Lưu tờ khai', kind: 'write' },
      },
    },
    {
      id: 'thue.bo-sung-thong-tin', code: 'ACC78', name: 'Bổ sung thông tin thuế', menuKey: 'bo-sung-thue', kind: 'document', area: 'thue', section: 'Khai thuế', order: 102, module: 'thue', path: '/thue/bo-sung-thong-tin', status: 'active',
      actions: {
        read: { permission: 'thue:tax-info-read', label: 'Xem', kind: 'read' },
        update: { permission: 'thue:tax-info-update', label: 'Ghi thông tin thuế', kind: 'write', base: 'documents:write' },
        delete: { permission: 'thue:tax-info-delete', label: 'Xoá thông tin thuế', kind: 'cancel', base: 'documents:write' },
      },
    },
    {
      id: 'thue.nguoi-nop-thue', code: 'TT01', name: 'Thông tin người nộp thuế', menuKey: 'nguoi-nop-thue', kind: 'document', area: 'thue', section: 'Khai thuế', order: 103, module: 'thue', path: '/thue/nguoi-nop-thue', status: 'active',
      actions: {
        read: { permission: 'thue:taxpayer-read', label: 'Xem', kind: 'read' },
        update: { permission: 'thue:taxpayer-update', label: 'Sửa', kind: 'write', base: 'catalog:write' },
      },
    },
    {
      id: 'thue.hoa-don-co-quan-thue', code: 'THUE01', name: 'Hoá đơn từ cơ quan thuế', kind: 'document', area: 'thue', section: 'Hoá đơn', order: 200, module: 'thue', path: '/thue/hoa-don-co-quan-thue', status: 'off-menu',
      actions: {
        read: { permission: 'thue:authority-invoice-read', label: 'Xem', kind: 'read' },
        import: { permission: 'thue:authority-invoice-import', label: 'Nhập hoá đơn từ cổng', kind: 'write' },
        reference: { permission: 'thue:authority-invoice-reference', label: 'Chuyển thành chứng từ tham chiếu', kind: 'write' },
        delete: { permission: 'thue:authority-invoice-delete', label: 'Xoá hoá đơn đã nhập', kind: 'cancel' },
      },
    },
    {
      id: 'thue.hoa-don-rui-ro', code: 'THUE02', name: 'Danh sách hoá đơn, NCC có rủi ro', menuKey: 'hd-rui-ro', kind: 'document', area: 'thue', section: 'Hoá đơn', order: 201, module: 'thue', path: '/thue/hoa-don-rui-ro', status: 'active',
      actions: {
        read: { permission: 'thue:risky-invoice-read', label: 'Xem', kind: 'read' },
        update: { permission: 'thue:risky-invoice-update', label: 'Thêm / sửa người nộp thuế rủi ro', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'thue:risky-invoice-delete', label: 'Xoá người nộp thuế rủi ro', kind: 'cancel', base: 'catalog:write' },
      },
    },
    {
      id: 'hoa-don-dien-tu.cai-dat', code: 'THUE03', name: 'Hoá đơn điện tử', i18nKey: 'hoa-don-dien-tu:menu.cai_dat', kind: 'document', area: 'thue', section: 'Hoá đơn', order: 202, module: 'hoa-don-dien-tu', path: '/app/hoa-don-dien-tu', status: 'active',
      actions: {
        read: { permission: 'hoa-don-dien-tu:setting-read', label: 'Xem cài đặt, nhật ký', kind: 'read' },
        update: { permission: 'hoa-don-dien-tu:setting-update', label: 'Sửa cài đặt, đặt mật khẩu, thử kết nối', kind: 'write' },
      },
    },
    {
      id: 'thue.cn-bang-ke-ban-ra', code: 'ACC65', name: 'Bảng kê hoá đơn, chứng từ bán ra', menuKey: 'bang-ke-ban-ra', kind: 'report', area: 'thue', section: 'Thuế', order: 5100, zone: 'reports', module: 'thue', path: '/thue/bang-ke-ban-ra', status: 'active',
      actions: {
        read: { permission: 'thue:report-output-invoices-read', label: 'Xem', kind: 'export' },
        print: { permission: 'thue:report-output-invoices-print', label: 'In', kind: 'export' },
        export: { permission: 'thue:report-output-invoices-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'thue.cn-bang-ke-mua-vao', code: 'ACC64', name: 'Bảng kê hoá đơn, chứng từ mua vào', menuKey: 'bang-ke-mua-vao', kind: 'report', area: 'thue', section: 'Thuế', order: 5101, zone: 'reports', module: 'thue', path: '/thue/bang-ke-mua-vao', status: 'active',
      actions: {
        read: { permission: 'thue:report-input-invoices-read', label: 'Xem', kind: 'export' },
        print: { permission: 'thue:report-input-invoices-print', label: 'In', kind: 'export' },
        export: { permission: 'thue:report-input-invoices-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'thue.cn-tong-hop', code: 'ACC91', name: 'Bảng tổng hợp quyết toán thuế GTGT năm', menuKey: 'th-thue', kind: 'report', area: 'thue', section: 'Thuế', order: 5102, zone: 'reports', module: 'thue', path: '/thue/tong-hop', status: 'active',
      actions: {
        read: { permission: 'thue:report-vat-annual-summary-read', label: 'Xem', kind: 'export' },
        print: { permission: 'thue:report-vat-annual-summary-print', label: 'In', kind: 'export' },
        export: { permission: 'thue:report-vat-annual-summary-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'thue.bao-cao-khong-xuat-vat', code: 'THUE05', name: 'Báo cáo hàng không xuất VAT', menuKey: 'hang-khong-xuat-vat', kind: 'report', area: 'thue', section: 'Thuế', order: 5103, zone: 'reports', module: 'thue', path: '/thue/bao-cao-khong-xuat-vat', status: 'active',
      actions: {
        read: { permission: 'thue:report-non-vat-sales-read', label: 'Xem', kind: 'read' },
      },
    },
  ],
};
