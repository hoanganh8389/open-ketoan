// [2026-12-20 12:40 AM Võ Hoàng] PHASE-047 — I18N đợt 3: chữ của module phan-quyen (VFER-019), app gom vào bộ chữ, vùng = khoá module (đóng góp)
/**
 * Chữ của module `phan-quyen`, khoá dùng ở `labelKey` của menu (`phan-quyen:menu.<…>`) và `useT()` của `@ketoan/ui-kit`.
 * `menu.group`: tên nhóm menu của module. `vi` phải đúng tên đang hiện (apps/web/src/i18n/man.test.ts so). Bản `en` là nháp, CHƯA soát.
 * Chỉ dữ liệu: module không import bộ dịch (SC-MOD-1). App gom ở apps/web/src/i18n/chu.ts.
 */
export const messages = {
  vi: {
    // [2026-12-31 06:54 PM Johnny Chu - Chu Hoàng Anh] VAI-TRO-NEN-DUYET — chữ của phần cập nhật vai trò nền
    'nen.co_ban_moi': 'Có bản cập nhật vai trò nền: {so} vai trò sẽ đổi. Quyền hiện tại giữ nguyên cho tới khi áp dụng.',
    'nen.xem': 'Xem và áp dụng',
    'nen.tieu_de': 'Cập nhật vai trò nền',
    'nen.ap_dung': 'Áp dụng',
    'nen.vai_moi': 'vai trò mới',
    'nen.nguoi_giu': '{so} người đang giữ',
    'nen.doi_ten': 'Đổi tên từ {cu}',
    'nen.them': 'Thêm {so} quyền',
    'nen.bot': 'Bớt {so} quyền',
    'nen.rui_ro': 'rủi ro cao',
    'nen.ghi_chu': 'Người đang giữ vai trò được thêm hoặc mất quyền ngay khi áp dụng. Vai trò biến thể và luật Cấm không đổi.',
    'menu.group': 'Phân quyền',
    // [2026-12-31 10:20 PM Johnny Chu - Chu Hoàng Anh] NGUOI-LAP-KHONG-DUYET — công tắc cho người lập tự duyệt
    'tu_duyet.nhan': 'Người lập được tự duyệt',
    'tu_duyet.goi_y': 'Tắt: người lập và người sửa cuối phải nhờ người khác duyệt. Chỉ bật khi đơn vị có một người vừa lập vừa duyệt',
    'tu_duyet.bat': 'Cho người lập tự duyệt: {loai}',
    'tu_duyet.tat': 'Chặn người lập tự duyệt: {loai}',
    'menu.editor': 'Quản lý người dùng',
    // [2026-12-30 10:51 PM Johnny Chu - Chu Hoàng Anh] HT12-NHAP-COT
    'nhap.nut_goi_y': 'Chọn tệp Xuất Excel đã tích: điền tick theo cột của vai trò này, tệp nhiều vai trò thì hỏi lấy cột nào. Xem lại rồi Lưu',
    'nhap.khong_doc_duoc': 'Tệp không có ô nào đọc được',
    'nhap.chon_cot': 'Lấy quyền của vai trò nào?',
    'nhap.chon_cot_goi_y': 'Tệp có nhiều vai trò. Chọn một: hệ thống chỉ điền tick lên màn, bấm Lưu mới ghi.',
    'nhap.ngoai_tep': 'Tệp không có dòng cho {so} quyền, giữ như đang tích trên màn ({bat} đang bật). Xem lại trước khi Lưu.',
    'nhap.dang_bat': 'đang bật',
    'nhap.dang_tat': 'đang tắt',
  },
  en: {
    'nen.co_ban_moi': 'Base role update available: {so} roles will change. Current permissions stay as they are until it is applied.',
    'nen.xem': 'Review and apply',
    'nen.tieu_de': 'Update base roles',
    'nen.ap_dung': 'Apply',
    'nen.vai_moi': 'new role',
    'nen.nguoi_giu': '{so} holders',
    'nen.doi_ten': 'Renamed from {cu}',
    'nen.them': 'Adds {so} permissions',
    'nen.bot': 'Removes {so} permissions',
    'nen.rui_ro': 'high risk',
    'nen.ghi_chu': 'Holders gain or lose these permissions as soon as you apply. Custom roles and Deny rules do not change.',
    'menu.group': 'Permissions',
    'tu_duyet.nhan': 'Creator may approve',
    'tu_duyet.goi_y': 'Off: the creator and the last editor need someone else to approve. Turn on only when one person both creates and approves',
    'tu_duyet.bat': 'Let creators approve their own: {loai}',
    'tu_duyet.tat': 'Stop creators approving their own: {loai}',
    'menu.editor': 'User management',
    'nhap.nut_goi_y': 'Choose a ticked Excel export: fills the ticks from this role’s column, or asks which column when the file has several roles. Review, then Save',
    'nhap.khong_doc_duoc': 'No readable cell in the file',
    'nhap.chon_cot': 'Which role should the permissions come from?',
    'nhap.chon_cot_goi_y': 'The file has several roles. Choose one: this only fills the ticks on screen, nothing is written until you Save.',
    'nhap.ngoai_tep': 'The file has no row for {so} permissions; they stay as ticked on screen ({bat} on). Review before saving.',
    'nhap.dang_bat': 'on',
    'nhap.dang_tat': 'off',
  },
} as const;
