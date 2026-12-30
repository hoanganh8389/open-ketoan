// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Hệ thống": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: HỆ THỐNG
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const heThong: AreaFile = {
  area: { key: 'he-thong', name: 'Hệ thống', icon: 'Settings', order: 170, description: 'Thông tin công ty, quản lý người dùng, thiết lập', color: '#546e7a', module: 'he-thong' },
  screens: [
    {
      id: 'he-thong.don-vi', code: 'HT03', name: 'Thông tin đơn vị', menuKey: 'don-vi', kind: 'setting', area: 'he-thong', section: 'Thông tin công ty', order: 100, module: 'he-thong', path: '/cau-hinh/don-vi', status: 'active', public: true,
      actions: {
        update: { permission: 'he-thong:company-update', label: 'Sửa thông tin / cài đặt', kind: 'write' },
        snapshot: { permission: 'he-thong:company-snapshot', label: 'Khối ảnh', kind: 'write' },
      },
    },
    {
      id: 'he-thong.cn-cau-hinh-mau-in', code: 'HT05', name: 'Mẫu in', menuKey: 'mau-in', kind: 'catalog', area: 'he-thong', section: 'Thông tin công ty', order: 101, module: 'he-thong', path: '/cau-hinh/mau-in', status: 'active',
      actions: {
        read: { permission: 'he-thong:setting-print-template-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.cn-cau-hinh-bao-cao-chung-tu', code: 'HT16', name: 'Báo cáo, chứng từ', menuKey: 'bao-cao-chung-tu', kind: 'report', area: 'he-thong', section: 'Thông tin công ty', order: 102, module: 'he-thong', path: '/cau-hinh/bao-cao-chung-tu', status: 'active',
      actions: {
        read: { permission: 'he-thong:setting-report-document-read', label: 'Xem', kind: 'export' },
        print: { permission: 'he-thong:setting-report-document-print', label: 'In', kind: 'export' },
        export: { permission: 'he-thong:setting-report-document-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'he-thong.khoi-anh', code: 'HT11', name: 'Khối ảnh', menuKey: 'khoi-anh', kind: 'setting', area: 'he-thong', section: 'Thông tin công ty', order: 103, module: 'he-thong', path: '/cau-hinh/khoi-anh', status: 'active',
      actions: {
        read: { permission: 'settings:write', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'phan-quyen.vai-tro', code: 'HT12', name: 'Quản lý người dùng', i18nKey: 'phan-quyen:menu.editor', kind: 'document', area: 'he-thong', section: 'Quản lý người dùng', order: 200, module: 'phan-quyen', path: '/app/phan-quyen/vai-tro', status: 'active',
      actions: {
        read: { permission: 'users:write', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.khoa-api', code: 'HT02', name: 'Khoá API', menuKey: 'api-khoa-api', kind: 'setting', area: 'he-thong', section: 'Quản lý người dùng', order: 201, module: 'he-thong', path: '/cau-hinh/khoa-api', status: 'active',
      actions: {
        read: { permission: 'users:write', label: 'Xem', kind: 'read' },
        create: { permission: 'he-thong:api-key-create', label: 'Cấp khoá', kind: 'write' },
        revoke: { permission: 'he-thong:api-key-revoke', label: 'Thu hồi khoá', kind: 'cancel' },
      },
    },
    {
      id: 'he-thong.cn-cau-hinh', code: 'HT13', name: 'Cấu hình hệ thống', menuKey: 'cau-hinh-he-thong', kind: 'setting', area: 'he-thong', section: 'Thiết lập', order: 300, module: 'he-thong', path: '/he-thong/cau-hinh', status: 'active',
      actions: {
        read: { permission: 'he-thong:setting-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'mua-hang.cai-dat', code: 'MH12', name: 'Cài đặt mua hàng', menuKey: 'mh-cai-dat', kind: 'setting', area: 'he-thong', section: 'Thiết lập', order: 301, module: 'mua-hang', path: '/mua-hang/cai-dat', status: 'active',
      actions: {
        read: { permission: 'mua-hang:setting-read', label: 'Xem', kind: 'read' },
        update: { permission: 'mua-hang:setting-update', label: 'Lưu cài đặt', kind: 'write' },
      },
    },
    {
      id: 'he-thong.ho-so-ke-toan', code: 'HT07', name: 'Hồ sơ kế toán', menuKey: 'ho-so-ke-toan', kind: 'setting', area: 'he-thong', section: 'Thiết lập', order: 302, module: 'he-thong', path: '/he-thong/ho-so-ke-toan', status: 'active',
      actions: {
        read: { permission: 'ledger:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'thiet-lap.thiet-lap', code: 'TI15', name: 'Thiết lập nhanh', i18nKey: 'thiet-lap:menu.nhanh', kind: 'setting', area: 'he-thong', section: 'Thiết lập', order: 303, module: 'thiet-lap', path: '/app/thiet-lap', status: 'active',
      actions: {
        read: { permission: 'settings:write', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.cn-huong-dan', code: 'HT17', name: 'Thẻ hướng dẫn', menuKey: 'the-huong-dan', kind: 'setting', area: 'he-thong', section: 'Thiết lập', order: 304, module: 'he-thong', path: '/he-thong/huong-dan', status: 'active',
      actions: {
        read: { permission: 'he-thong:guide-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.cn-loi', code: 'HT20', name: 'Lỗi hệ thống', menuKey: 'loi-he-thong', kind: 'setting', area: 'he-thong', section: 'Thiết lập', order: 305, module: 'he-thong', path: '/he-thong/loi', status: 'active',
      actions: {
        read: { permission: 'he-thong:system-error-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'mua-hang.ai', code: 'HT21', name: 'Cấu hình AI', menuKey: 'cau-hinh-ai', kind: 'setting', area: 'he-thong', section: 'Thiết lập', order: 306, module: 'mua-hang', path: '/he-thong/ai', status: 'active',
      actions: {
        read: { permission: 'mua-hang:ai-read', label: 'Xem cấu hình, lịch sử nhận diện, mẫu học', kind: 'read' },
        configUpdate: { permission: 'mua-hang:ai-config-update', label: 'Sửa cấu hình, đặt khoá API, thử kết nối, mẫu học', kind: 'write' },
        recognize: { permission: 'mua-hang:ai-recognize', label: 'Nhận diện văn bản từ bản scan', kind: 'write' },
      },
    },
    {
      id: 'he-thong.chinh-sach', code: 'HT15', name: 'Chính sách', menuKey: 'chinh-sach', kind: 'setting', area: 'he-thong', section: 'Thiết lập', order: 307, module: 'he-thong', path: '/he-thong/chinh-sach', status: 'active',
      actions: {
        // [2026-12-26 05:55 PM Nguyễn Văn Thủy] PHAN-QUYEN — màn xem theo khoá riêng, không theo quyền tra danh mục nền (đóng góp)
        read: { permission: 'he-thong:setting-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.quy-dinh-du-lieu-danh-muc', code: 'HT09', name: 'Quy định dữ liệu danh mục', menuKey: 'quy-dinh-danh-muc', kind: 'setting', area: 'he-thong', section: 'Thiết lập', order: 308, module: 'he-thong', path: '/he-thong/quy-dinh-danh-muc', status: 'active',
      actions: {
        // [2026-12-26 05:55 PM Nguyễn Văn Thủy] PHAN-QUYEN — màn xem theo khoá riêng, không theo quyền tra danh mục nền (đóng góp)
        read: { permission: 'he-thong:setting-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.nhat-ky-kiem-khai-bao', code: 'HT19', name: 'Nhật ký kiểm khai báo', menuKey: 'nhat-ky-kiem', kind: 'setting', area: 'he-thong', section: 'Thiết lập', order: 309, module: 'he-thong', path: '/he-thong/nhat-ky-kiem', status: 'active',
      actions: {
        // [2026-12-26 05:55 PM Nguyễn Văn Thủy] PHAN-QUYEN — màn xem theo khoá riêng, không theo quyền tra danh mục nền (đóng góp)
        read: { permission: 'he-thong:setting-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'mua-hang.bien-the', code: 'MH26', name: 'Tách / gộp mã con khi đặt hàng', menuKey: 'mh-bien-the', kind: 'catalog', area: 'he-thong', section: 'Thiết lập', order: 310, module: 'mua-hang', path: '/mua-hang/bien-the', status: 'active',
      actions: {
        read: { permission: 'mua-hang:variant-read', label: 'Xem', kind: 'read' },
        update: { permission: 'mua-hang:variant-update', label: 'Lưu đuôi mã tách riêng', kind: 'write' },
      },
    },
    {
      id: 'he-thong.nhap-du-lieu-tu-excel', code: 'TI14', name: 'Nhập dữ liệu từ Excel', menuKey: 'nhap-excel', kind: 'report', area: 'he-thong', section: 'Thiết lập', order: 311, module: 'he-thong', path: '/tien-ich/nhap-excel', status: 'active',
      actions: {
        read: { permission: 'he-thong:data-import', label: 'Xem', kind: 'read' }, // [2026-12-29 03:20 PM Nguyễn Văn Thủy] QUYEN-TI14 — mã quyền riêng thay catalog:write: IT, KT tổng hợp, KTT mở được (đóng góp)
      },
    },
    {
      id: 'ke-toan.cn-tien-ich-du-lieu-goc', code: 'TI08', name: 'Dữ liệu gốc', menuKey: 'du-lieu-goc', kind: 'utility', area: 'he-thong', section: 'Thiết lập', order: 312, module: 'ke-toan', path: '/tien-ich/du-lieu-goc', status: 'active',
      actions: {
        read: { permission: 'ke-toan:source-data-read', label: 'Xem', kind: 'read' },
        restore: { permission: 'settings:write', label: 'Quay về dữ liệu gốc', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.cn-tien-ich-add-in', code: 'TI00', name: 'Add-in đang bật', menuKey: 'add-in', kind: 'utility', area: 'he-thong', section: 'Thiết lập', order: 313, module: 'ke-toan', path: '/tien-ich/add-in', status: 'active',
      actions: {
        read: { permission: 'ke-toan:addin-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      // [2026-12-26 02:42 PM Nguyễn Văn Thủy] HT12-CHUAN — màn quản trị / tài liệu kỹ thuật không hiện cho mọi thành viên (đóng góp)
      id: 'thu-vien.kho', code: 'HT14', name: 'Kho thư viện', i18nKey: 'thu-vien:menu.kho_thu_vien', kind: 'document', area: 'he-thong', section: 'Thiết lập', order: 314, module: 'thu-vien', path: '/app/thu-vien/kho', status: 'active',
      actions: {
        read: { permission: 'catalog:write', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.kiem-chuan', code: 'HT06', name: 'Kiểm chuẩn', menuKey: 'kiem-chuan', kind: 'setting', area: 'he-thong', section: 'Kiểm tra dữ liệu', order: 400, module: 'he-thong', path: '/he-thong/kiem-chuan', status: 'active',
      actions: {
        read: { permission: 'conformance:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.ban-lam-viec-ke-toan', code: 'HT08', name: 'Bàn làm việc kế toán', menuKey: 'ban-danh-gia', kind: 'setting', area: 'he-thong', section: 'Kiểm tra dữ liệu', order: 401, module: 'he-thong', path: '/he-thong/ban-danh-gia', status: 'active',
      actions: {
        read: { permission: 'review:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.cn-tru-cot', code: 'HT10', name: 'Trụ cột & mức đạt', menuKey: 'tru-cot', kind: 'setting', area: 'he-thong', section: 'Kiểm tra dữ liệu', order: 402, module: 'he-thong', path: '/he-thong/tru-cot', status: 'active',
      actions: {
        read: { permission: 'he-thong:pillar-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.so-chung-tu', code: 'HT18', name: 'Sổ chứng từ', menuKey: 'so-chung-tu', kind: 'setting', area: 'he-thong', section: 'Kiểm tra dữ liệu', order: 403, module: 'he-thong', path: '/he-thong/so-chung-tu', status: 'active',
      actions: {
        read: { permission: 'documents:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'ke-toan.cn-bao-cao-kiem-tra-chung-tu', code: 'ACC93', name: 'BC kiểm tra chứng từ, hoá đơn', menuKey: 'kiem-tra', kind: 'report', area: 'he-thong', section: 'Kiểm tra dữ liệu', order: 404, module: 'ke-toan', path: '/bao-cao/kiem-tra-chung-tu', status: 'active',
      actions: {
        read: { permission: 'ke-toan:report-document-check-read', label: 'Xem', kind: 'export' },
        print: { permission: 'ke-toan:report-document-check-print', label: 'In', kind: 'export' },
        export: { permission: 'ke-toan:report-document-check-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'ke-toan.cn-tien-ich-ct-mat-lien-ket', code: 'ACC3A', name: 'CT kế toán bị mất liên kết phiếu gốc', menuKey: 'mat-lien-ket', kind: 'utility', area: 'he-thong', section: 'Kiểm tra dữ liệu', order: 405, module: 'ke-toan', path: '/tien-ich/ct-mat-lien-ket', status: 'active',
      actions: {
        read: { permission: 'ke-toan:check-entry-orphan-read', label: 'Xem', kind: 'read' },
        unpost: { permission: 'documents:write', label: 'Bỏ định khoản', kind: 'cancel' },
      },
    },
    {
      id: 'ke-toan.cn-tien-ich-ct-lech-than-chi-tiet', code: 'ACC3B', name: 'CT kế toán lệch giữa thân và chi tiết', menuKey: 'lech-than', kind: 'utility', area: 'he-thong', section: 'Kiểm tra dữ liệu', order: 406, module: 'ke-toan', path: '/tien-ich/ct-lech-than-chi-tiet', status: 'active',
      actions: {
        read: { permission: 'ke-toan:check-entry-line-mismatch-read', label: 'Xem', kind: 'read' },
        unpost: { permission: 'documents:write', label: 'Bỏ định khoản', kind: 'cancel' },
      },
    },
    {
      id: 'ke-toan.cn-tien-ich-ct-lech-phieu-goc', code: 'ACC3C', name: 'CT kế toán lệch so với phiếu gốc', menuKey: 'lech-goc', kind: 'utility', area: 'he-thong', section: 'Kiểm tra dữ liệu', order: 407, module: 'ke-toan', path: '/tien-ich/ct-lech-phieu-goc', status: 'active',
      actions: {
        read: { permission: 'ke-toan:check-entry-source-mismatch-read', label: 'Xem', kind: 'read' },
        unpost: { permission: 'documents:write', label: 'Bỏ định khoản', kind: 'cancel' },
      },
    },
    {
      id: 'ke-toan.cn-so-cai-but-toan', code: 'SC01', name: 'Bút toán sổ cái', menuKey: 'but-toan', kind: 'document', area: 'he-thong', section: 'Kiểm tra dữ liệu', order: 408, module: 'ke-toan', path: '/so-cai/but-toan', status: 'active',
      actions: {
        read: { permission: 'ke-toan:ledger-entry-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.sua-dau-but-toan', code: 'SC02', name: 'Sửa đầu bút toán', menuKey: 'sua-dau-but-toan', kind: 'report', area: 'he-thong', section: 'Kiểm tra dữ liệu', order: 409, module: 'he-thong', path: '/so-cai/sua-dau-but-toan', status: 'active',
      actions: {
        read: { permission: 'ledger:read', label: 'Xem', kind: 'read' },
        ack: { permission: 'periods:lock', label: 'Xác nhận sửa đầu bút toán', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.cn-nghiep-vu-but-toan-mau', code: 'BT01', name: 'Bút toán mẫu', menuKey: 'but-toan-mau', kind: 'document', area: 'he-thong', section: 'Kiểm tra dữ liệu', order: 410, module: 'ke-toan', path: '/nghiep-vu/but-toan-mau', status: 'active',
      actions: {
        read: { permission: 'ke-toan:entry-template-read', label: 'Xem', kind: 'read' },
        update: { permission: 'documents:write', label: 'Thêm / sửa mẫu', kind: 'write' },
      },
    },
    {
      id: 'ke-toan.cn-nghiep-vu-but-toan-lap', code: 'BT02', name: 'Bút toán lặp', menuKey: 'but-toan-lap', kind: 'document', area: 'he-thong', section: 'Kiểm tra dữ liệu', order: 411, module: 'ke-toan', path: '/nghiep-vu/but-toan-lap', status: 'active',
      actions: {
        read: { permission: 'ke-toan:recurring-entry-read', label: 'Xem', kind: 'read' },
        update: { permission: 'documents:write', label: 'Thêm / sửa lịch lặp', kind: 'write' },
        generate: { permission: 'documents:write', label: 'Lập chứng từ đến hạn', kind: 'write' },
      },
    },
    {
      id: 'he-thong.huong-dan-su-dung', code: 'TI09', name: 'Hướng dẫn sử dụng', menuKey: 'tai-lieu', kind: 'utility', area: 'he-thong', section: 'Tài liệu', order: 500, module: 'he-thong', path: '/tien-ich/huong-dan', status: 'exception',
      actions: {},
    },
    {
      id: 'ke-toan.cn-yeu-cau-tai-chinh-ke-toan', code: 'YC01', name: 'Yêu cầu nghiệp vụ Tài chính – Kế toán', menuKey: 'yc-tai-chinh', kind: 'utility', area: 'he-thong', section: 'Tài liệu', order: 501, module: 'ke-toan', path: '/yeu-cau/tai-chinh-ke-toan', status: 'active',
      actions: {
        read: { permission: 'ke-toan:finance-requirement-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.kien-truc-nghiep-vu', code: 'TI10', name: 'Kiến trúc & Nghiệp vụ', menuKey: 'kien-truc', kind: 'utility', area: 'he-thong', section: 'Tài liệu', order: 502, module: 'he-thong', path: '/tien-ich/kien-truc', status: 'exception',
      actions: {},
    },
    {
      id: 'he-thong.can-cu-phap-ly', code: 'TI11', name: 'Căn cứ pháp lý', menuKey: 'can-cu', kind: 'utility', area: 'he-thong', section: 'Tài liệu', order: 503, module: 'he-thong', path: '/tien-ich/can-cu', status: 'exception',
      actions: {},
    },
    {
      id: 'mua-hang.cn-hieu-nghiep-vu', code: 'MH28', name: 'Phân tích hàng hoá và giá vốn', menuKey: 'mh-hieu-nghiep-vu', kind: 'report', area: 'he-thong', section: 'Tài liệu', order: 504, module: 'mua-hang', path: '/mua-hang/hieu-nghiep-vu', status: 'active',
      actions: {
        read: { permission: 'mua-hang:report-item-cost-analysis-read', label: 'Xem', kind: 'export' },
        print: { permission: 'mua-hang:report-item-cost-analysis-print', label: 'In', kind: 'export' },
        export: { permission: 'mua-hang:report-item-cost-analysis-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'mua-hang.cn-tong-quan', code: 'MH00', name: 'Tổng quan và dữ liệu mẫu', menuKey: 'mh-tong-quan', kind: 'utility', area: 'he-thong', section: 'Tài liệu', order: 505, module: 'mua-hang', path: '/mua-hang/tong-quan', status: 'active',
      actions: {
        read: { permission: 'mua-hang:overview-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      // [2026-12-26 02:42 PM Nguyễn Văn Thủy] HT12-CHUAN — màn quản trị / tài liệu kỹ thuật không hiện cho mọi thành viên (đóng góp)
      id: 'he-thong.tai-lieu-thiet-ke-du-lieu-mua-hang', code: 'MH13', name: 'Tài liệu thiết kế dữ liệu mua hàng', menuKey: 'mh-csdl', kind: 'document', area: 'he-thong', section: 'Tài liệu', order: 506, module: 'he-thong', path: '/mua-hang/csdl', status: 'exception',
      actions: { read: { permission: 'settings:write', label: 'Xem', kind: 'read' } },
    },
    {
      id: 'he-thong.cn-tich-hop-thu-api', code: 'API01', name: 'Thử API', menuKey: 'api-thu-api', kind: 'utility', area: 'he-thong', section: 'API', order: 600, module: 'he-thong', path: '/tich-hop/thu-api', status: 'active',
      actions: {
        read: { permission: 'he-thong:integration-api-tester-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.huong-dan-api', code: 'API02', name: 'Hướng dẫn API', menuKey: 'api-huong-dan', kind: 'setting', area: 'he-thong', section: 'API', order: 601, module: 'he-thong', path: '/tich-hop/huong-dan', status: 'exception',
      actions: {},
    },
    {
      id: 'he-thong.cn-tich-hop-nguon-du-lieu', code: 'API03', name: 'Nguồn dữ liệu màn hình', menuKey: 'api-nguon-du-lieu', kind: 'utility', area: 'he-thong', section: 'API', order: 602, module: 'he-thong', path: '/tich-hop/nguon-du-lieu', status: 'active',
      actions: {
        read: { permission: 'he-thong:integration-data-source-read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.tong-quan', code: 'DEV01', name: 'Tổng quan', menuKey: 'dev-tong-quan', kind: 'setting', area: 'he-thong', section: 'Nhà phát triển', order: 700, module: 'he-thong', path: '/dev/tong-quan', status: 'active',
      actions: {
        read: { permission: 'devtools:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.tra-ma', code: 'DEV02', name: 'Tra mã', menuKey: 'dev-tra-ma', kind: 'setting', area: 'he-thong', section: 'Nhà phát triển', order: 701, module: 'he-thong', path: '/dev/tra-ma', status: 'active',
      actions: {
        read: { permission: 'devtools:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.nhat-ky', code: 'DEV03', name: 'Nhật ký', menuKey: 'dev-nhat-ky', kind: 'setting', area: 'he-thong', section: 'Nhà phát triển', order: 702, module: 'he-thong', path: '/dev/nhat-ky', status: 'active',
      actions: {
        read: { permission: 'devtools:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.loi-theo-module', code: 'DEV04', name: 'Lỗi theo module', menuKey: 'dev-loi-theo-module', kind: 'setting', area: 'he-thong', section: 'Nhà phát triển', order: 703, module: 'he-thong', path: '/dev/loi-theo-module', status: 'active',
      actions: {
        read: { permission: 'devtools:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.ghi-so', code: 'DEV05', name: 'Ghi sổ', menuKey: 'dev-ghi-so', kind: 'setting', area: 'he-thong', section: 'Nhà phát triển', order: 704, module: 'he-thong', path: '/dev/ghi-so', status: 'active',
      actions: {
        read: { permission: 'devtools:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.su-kien', code: 'DEV06', name: 'Sự kiện', menuKey: 'dev-su-kien', kind: 'setting', area: 'he-thong', section: 'Nhà phát triển', order: 705, module: 'he-thong', path: '/dev/su-kien', status: 'active',
      actions: {
        read: { permission: 'devtools:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.toan-ven', code: 'DEV07', name: 'Toàn vẹn', menuKey: 'dev-toan-ven', kind: 'setting', area: 'he-thong', section: 'Nhà phát triển', order: 706, module: 'he-thong', path: '/dev/toan-ven', status: 'active',
      actions: {
        read: { permission: 'devtools:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.van-hanh', code: 'DEV09', name: 'Vận hành', menuKey: 'dev-van-hanh', kind: 'setting', area: 'he-thong', section: 'Nhà phát triển', order: 707, module: 'he-thong', path: '/dev/van-hanh', status: 'active',
      actions: {
        read: { permission: 'devtools:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'he-thong.kich-ban', code: 'DEV08', name: 'Kịch bản', menuKey: 'dev-kich-ban', kind: 'setting', area: 'he-thong', section: 'Nhà phát triển', order: 708, module: 'he-thong', path: '/dev/kich-ban', status: 'active',
      actions: {
        read: { permission: 'devtools:read', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'ban-hang.chuong-trinh', code: 'BH12', name: 'Chương trình bán', kind: 'document', area: 'he-thong', section: 'Khác', order: 9000, module: 'ban-hang', path: '/ban-hang/chuong-trinh', status: 'off-menu',
      actions: {
        read: { permission: 'ban-hang:sales-program-read', label: 'Xem', kind: 'read' },
        create: { permission: 'ban-hang:sales-program-create', label: 'Thêm', kind: 'write', base: 'catalog:write' },
        update: { permission: 'ban-hang:sales-program-update', label: 'Sửa / ngừng', kind: 'write', base: 'catalog:write' },
        limitUpdate: { permission: 'ban-hang:sales-program-limit-update', label: 'Đổi hạn mức cửa hàng', kind: 'write', base: 'catalog:write' },
      },
    },
    {
      id: 'he-thong.chi-nhanh', code: 'DM02', name: 'Chi nhánh', kind: 'catalog', area: 'he-thong', section: 'Khác', order: 9001, module: 'he-thong', path: '/danh-muc/chi-nhanh', status: 'off-menu',
      actions: {
        read: { permission: 'catalog:read', label: 'Xem', kind: 'read' },
        create: { permission: 'he-thong:branch-create', label: 'Thêm', kind: 'write', base: 'catalog:write' },
        update: { permission: 'he-thong:branch-update', label: 'Sửa', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'he-thong:branch-delete', label: 'Xoá', kind: 'cancel', base: 'catalog:write' },
      },
    },
    {
      id: 'he-thong.kho', code: 'DM20', name: 'Danh mục kho', kind: 'catalog', area: 'he-thong', section: 'Khác', order: 9002, module: 'he-thong', path: '/danh-muc/kho', status: 'off-menu',
      actions: {
        read: { permission: 'catalog:read', label: 'Xem', kind: 'read' },
        create: { permission: 'he-thong:warehouse-create', label: 'Thêm', kind: 'write', base: 'catalog:write' },
        update: { permission: 'he-thong:warehouse-update', label: 'Sửa', kind: 'write', base: 'catalog:write' },
        delete: { permission: 'he-thong:warehouse-delete', label: 'Xoá', kind: 'cancel', base: 'catalog:write' },
      },
    },
    {
      id: 'he-thong.nguoi-dung', code: 'HT01', name: 'Người dùng', kind: 'setting', area: 'he-thong', section: 'Khác', order: 9003, module: 'he-thong', path: '/cau-hinh/nguoi-dung', status: 'off-menu',
      actions: {
        create: { permission: 'he-thong:user-create', label: 'Thêm', kind: 'write' },
        update: { permission: 'he-thong:user-update', label: 'Sửa / khoá / đặt lại mật khẩu', kind: 'write' },
        roleAssign: { permission: 'he-thong:user-role-assign', label: 'Gán / thu hồi vai trò', kind: 'write' },
      },
    },
    {
      id: 'thiet-lap.don-vi-cong-no', code: 'TI16', name: 'Đơn vị công nợ nội bộ', i18nKey: 'thiet-lap:menu.cong_no', kind: 'document', area: 'he-thong', section: 'Khác', order: 9004, module: 'thiet-lap', path: '/app/thiet-lap/don-vi-cong-no', status: 'active',
      actions: {
        read: { permission: 'settings:write', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'kho.cn-cho-nhap-xuat', code: 'KHO10', name: 'Chờ nhập / chờ xuất', menuKey: 'kho-cho-nhap-xuat', kind: 'report', area: 'he-thong', section: 'Khác', order: 9005, module: 'kho', path: '/kho/cho-nhap-xuat', status: 'active',
      actions: {
        read: { permission: 'kho:report-pending-stock-move-read', label: 'Xem', kind: 'export' },
        print: { permission: 'kho:report-pending-stock-move-print', label: 'In', kind: 'export' },
        export: { permission: 'kho:report-pending-stock-move-export', label: 'Xuất Excel', kind: 'export' },
      },
    },
    {
      id: 'nhap-ton-khoi-dau.nhap-ton-khoi-dau', code: 'TI17', name: 'Nhập tồn khởi đầu', i18nKey: 'nhap-ton-khoi-dau:menu.nhap', kind: 'document', area: 'he-thong', section: 'Khác', order: 9006, module: 'nhap-ton-khoi-dau', path: '/app/nhap-ton-khoi-dau', status: 'active',
      actions: {
        read: { permission: 'catalog:write', label: 'Xem', kind: 'read' },
      },
    },
    {
      id: 'mua-hang.hoa-don-thay-the', code: 'MH40', name: 'Hoá đơn thay thế, điều chỉnh', menuKey: 'mh-hoa-don-thay-the', kind: 'document', area: 'he-thong', section: 'Khác', order: 9007, module: 'mua-hang', path: '/mua-hang/hoa-don-thay-the', status: 'active',
      actions: {
        read: { permission: 'mua-hang:supplier-invoice-read', label: 'Xem', kind: 'read' },
        update: { permission: 'mua-hang:supplier-invoice-update', label: 'Xử lý (bỏ ghi sổ phiếu, thay hoá đơn)', kind: 'write' },
      },
    },
    {
      id: 'mua-hang.hop-dong-chi-nhanh', code: 'MH37', name: 'Hợp đồng theo đơn vị', kind: 'document', area: 'he-thong', section: 'Khác', order: 9008, module: 'mua-hang', path: '/mua-hang/hop-dong-chi-nhanh', status: 'off-menu',
      actions: {
        read: { permission: 'mua-hang:contract-read', label: 'Xem', kind: 'read' },
        update: { permission: 'mua-hang:contract-update', label: 'Áp chung / sao chép chính sách chi nhánh khác', kind: 'write' },
      },
    },
    {
      id: 'nhan-su.chi-ctv', code: 'NSU19', name: 'Chi cộng tác viên, thuê ngoài', i18nKey: 'nhan-su:menu.chi_ctv', kind: 'document', area: 'he-thong', section: 'Khác', order: 9009, module: 'nhan-su', path: '/app/nhan-su/chi-ctv', status: 'active',
      actions: {
        read: { permission: 'nhan-su:payroll-read', label: 'Xem bảng chi cộng tác viên', kind: 'read' },
        create: { permission: 'nhan-su:payroll-create', label: 'Lập, tính lại, gửi duyệt bảng chi', kind: 'write' },
        approve: { permission: 'nhan-su:payroll-approve', label: 'Duyệt, trả lại, ghi sổ', kind: 'write' },
        unapprove: { permission: 'nhan-su:payroll-unapprove', label: 'Bỏ ghi sổ', kind: 'cancel' },
        cancel: { permission: 'nhan-su:payroll-cancel', label: 'Huỷ bảng nháp', kind: 'cancel' },
      },
    },
    {
      id: 'quy.phieu-thu', code: 'ACC51', name: 'Thu tiền', menuKey: 'phieu-thu', kind: 'document', area: 'he-thong', section: 'Khác', order: 9010, module: 'quy', path: '/nghiep-vu/phieu-thu', hidden: true, status: 'active',
      actions: {
        read: { permission: 'quy:receipt-voucher-read', label: 'Xem', kind: 'read' },
        create: { permission: 'quy:receipt-voucher-create', label: 'Thêm', kind: 'write', base: 'documents:write' },
        update: { permission: 'quy:receipt-voucher-update', label: 'Sửa', kind: 'write', base: 'documents:write' },
        cancel: { permission: 'quy:receipt-voucher-cancel', label: 'Huỷ', kind: 'cancel', base: 'documents:write' },
        approve: { permission: 'quy:receipt-voucher-approve', label: 'Duyệt / ghi sổ', kind: 'write', base: 'documents:write' },
      },
    },
    {
      id: 'quy.phieu-chi', code: 'ACC52', name: 'Chi tiền', menuKey: 'phieu-chi', kind: 'document', area: 'he-thong', section: 'Khác', order: 9011, module: 'quy', path: '/nghiep-vu/phieu-chi', hidden: true, status: 'active',
      actions: {
        read: { permission: 'quy:payment-voucher-read', label: 'Xem', kind: 'read' },
        create: { permission: 'quy:payment-voucher-create', label: 'Thêm', kind: 'write', base: 'documents:write' },
        update: { permission: 'quy:payment-voucher-update', label: 'Sửa', kind: 'write', base: 'documents:write' },
        cancel: { permission: 'quy:payment-voucher-cancel', label: 'Huỷ', kind: 'cancel', base: 'documents:write' },
        approve: { permission: 'quy:payment-voucher-approve', label: 'Duyệt / ghi sổ', kind: 'write', base: 'documents:write' },
      },
    },
    {
      id: 'quy.bao-co', code: 'ACC54', name: 'Thu tiền gửi', menuKey: 'phieu-bao-co', kind: 'document', area: 'he-thong', section: 'Khác', order: 9012, module: 'quy', path: '/nghiep-vu/phieu-bao-co', hidden: true, status: 'active',
      actions: {
        read: { permission: 'quy:bank-credit-read', label: 'Xem', kind: 'read' },
        create: { permission: 'quy:bank-credit-create', label: 'Thêm', kind: 'write', base: 'documents:write' },
        update: { permission: 'quy:bank-credit-update', label: 'Sửa', kind: 'write', base: 'documents:write' },
        cancel: { permission: 'quy:bank-credit-cancel', label: 'Huỷ', kind: 'cancel', base: 'documents:write' },
        approve: { permission: 'quy:bank-credit-approve', label: 'Duyệt / ghi sổ', kind: 'write', base: 'documents:write' },
      },
    },
    {
      id: 'quy.bao-no', code: 'ACC53', name: 'Uỷ nhiệm chi', menuKey: 'phieu-bao-no', kind: 'document', area: 'he-thong', section: 'Khác', order: 9013, module: 'quy', path: '/nghiep-vu/phieu-bao-no', hidden: true, status: 'active',
      actions: {
        read: { permission: 'quy:bank-debit-read', label: 'Xem', kind: 'read' },
        create: { permission: 'quy:bank-debit-create', label: 'Thêm', kind: 'write', base: 'documents:write' },
        update: { permission: 'quy:bank-debit-update', label: 'Sửa', kind: 'write', base: 'documents:write' },
        cancel: { permission: 'quy:bank-debit-cancel', label: 'Huỷ', kind: 'cancel', base: 'documents:write' },
        approve: { permission: 'quy:bank-debit-approve', label: 'Duyệt / ghi sổ', kind: 'write', base: 'documents:write' },
      },
    },
    {
      id: 'doi-soat-qr.batch', code: 'QUY20', name: 'Đối soát bill QR', i18nKey: 'doi-soat-qr:menu.bill', kind: 'document', area: 'he-thong', section: 'Khác', order: 9014, module: 'doi-soat-qr', path: '/app/doi-soat-qr', status: 'active',
      actions: {
        read: { permission: 'doi-soat-qr:reconcile-read', label: 'Xem', kind: 'read' },
        create: { permission: 'doi-soat-qr:reconcile-create', label: 'Lập, bỏ lần tiền về', kind: 'write' },
      },
    },
  ],
};
