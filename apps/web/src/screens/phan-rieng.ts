// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Phần riêng": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
// [2026-12-26 03:53 PM Nguyễn Văn Thủy] PHAN-QUYEN — nút xem của màn POS đặt tên read (trước là report / einvoiceIssue) để menu gác đúng quyền: trước đây ai đăng nhập cũng thấy màn POS (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: PHẦN RIÊNG
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const phanRieng: AreaFile = {
  area: { key: 'phan-rieng', name: 'Phần riêng', icon: 'Puzzle', order: 160, description: 'Chức năng gắn thêm cho chuỗi cửa hàng: nạp chứng từ từ máy bán hàng, máy POS, công nợ nội bộ', color: '#455a64', private: true },
  screens: [
    {
      id: 'ke-toan.cn-chung-tu-bang-diem', code: 'ACC94', name: 'Bảng điểm đầu vào', menuKey: 'bang-diem-dau-vao', kind: 'document', area: 'phan-rieng', section: 'Nạp chứng từ', order: 100, module: 'ke-toan', path: '/chung-tu/bang-diem', status: 'active',
      actions: {
        read: { permission: 'ke-toan:input-scoreboard-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.chuyen-chi-nhanh-lam-viec', code: 'HT04', name: 'Chuyển chi nhánh làm việc', menuKey: 'chi-nhanh-lam-viec', kind: 'setting', area: 'phan-rieng', section: 'Nạp chứng từ', order: 101, module: 'he-thong', path: '/he-thong/chi-nhanh-lam-viec', status: 'exception',
      actions: {},
    },
    {
      id: 'mua-hang.khoi-dau', code: 'MH20', name: 'Nhập dữ liệu khởi đầu', menuKey: 'mh-khoi-dau', kind: 'document', area: 'phan-rieng', section: 'Nạp chứng từ', order: 102, module: 'mua-hang', path: '/mua-hang/khoi-dau', status: 'active',
      actions: {
        read: { permission: 'mua-hang:opening-data-read', label: 'Xem', kind: 'read' },
        import: { permission: 'mua-hang:opening-data-import', label: 'Ghi dữ liệu khởi đầu (giá mua, cân tồn, tồn max)', kind: 'write', base: 'catalog:write' },
      },
    },
    {
      id: 'ke-toan.cn-nghiep-vu-cong-thuc-gia-von', code: 'ACC49A', name: 'Công thức giá vốn', menuKey: 'cong-thuc-gia-von', kind: 'document', area: 'phan-rieng', section: 'Bán lẻ, giá vốn', order: 302, module: 'ke-toan', path: '/nghiep-vu/cong-thuc-gia-von', status: 'active',
      actions: {
        read: { permission: 'ke-toan:cogs-formula-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'tai-san.cn-ke-hoach-khau-hao', code: 'TS01', name: 'Kế hoạch khấu hao, phân bổ', menuKey: 'ke-hoach-kh', kind: 'document', area: 'phan-rieng', section: 'Bán lẻ, giá vốn', order: 303, module: 'tai-san', path: '/tai-san/ke-hoach-khau-hao', status: 'active',
      actions: {
        read: { permission: 'tai-san:depreciation-plan-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'pos.cai-dat', code: 'BH17', name: 'Cài đặt bán hàng', i18nKey: 'pos:menu.cai_dat', kind: 'setting', area: 'phan-rieng', section: 'Cấu hình', order: 500, module: 'pos', path: '/app/pos/cai-dat', status: 'active',
      actions: {
        read: { permission: 'pos:report', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.hanh-trinh-mat-hang', code: 'ACC95', name: 'Hành trình mặt hàng', menuKey: 'hanh-trinh-mat-hang', kind: 'report', area: 'phan-rieng', section: 'Phần riêng', order: 5100, zone: 'reports', module: 'he-thong', path: '/bao-cao/hanh-trinh-mat-hang', status: 'active',
      actions: {
        read: { permission: 'ledger:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'thue.phan-loai-dai-han', code: 'B01D', name: 'Phân loại dài hạn (B01)', menuKey: 'dai-han', kind: 'document', area: 'phan-rieng', section: 'Phần riêng', order: 5102, zone: 'reports', module: 'thue', path: '/bao-cao/phan-loai-dai-han', status: 'active',
      actions: {
        read: { permission: 'thue:long-term-classification-read', label: 'Xem', kind: 'read' },
        save: { permission: 'thue:long-term-classification-save', label: 'Lưu phần dài hạn', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-cong-no-noi-bo', code: 'ACC61', name: 'Tổng hợp công nợ nội bộ', menuKey: 'cn-nb', kind: 'report', area: 'phan-rieng', section: 'Phần riêng', order: 5103, zone: 'reports', module: 'ke-toan', path: '/bao-cao/cong-no-noi-bo', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-internal-debt-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-internal-debt-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-internal-debt-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-cong-no-noi-bo-chi-tiet', code: 'ACC62', name: 'Chi tiết công nợ nội bộ', menuKey: 'cn-nb-ct', kind: 'report', area: 'phan-rieng', section: 'Phần riêng', order: 5104, zone: 'reports', module: 'ke-toan', path: '/bao-cao/cong-no-noi-bo-chi-tiet', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-internal-debt-detail-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-internal-debt-detail-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-internal-debt-detail-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'quy.cn-nhat-ky-chi-tien-khoan-muc', code: 'ACC75', name: 'Sổ nhật ký chi tiền theo khoản mục', menuKey: 'nk-chi-km', kind: 'report', area: 'phan-rieng', section: 'Phần riêng', order: 5105, zone: 'reports', module: 'quy', path: '/quy/nhat-ky-chi-tien-khoan-muc', status: 'active',
      actions: {
        read: { permission: 'quy:report-payment-journal-by-item-read', label: 'Xem', kind: 'export' },
        print: { permission: 'quy:report-payment-journal-by-item-print', label: 'In', kind: 'export' },
        export: { permission: 'quy:report-payment-journal-by-item-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
  ],
};
