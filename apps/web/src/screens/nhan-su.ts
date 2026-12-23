// [2026-12-22 07:10 PM Nguyễn Văn Thủy] KHUNG-ERP — màn của nhóm menu "Nhân sự": đường dẫn, mã màn, chỗ trên menu, nút × mã quyền (code giao diện, không ở tệp quyền) (đóng góp)
/**
 * ============================================================================================================================
 * NHÓM MENU: NHÂN SỰ
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mỗi màn: id (bất biến — ghim, bản dịch bám theo), code (mã màn, Ctrl+K), path, chỗ trên menu (section, order, zone),
 * actions = nút của màn → mã quyền gác nút. Mã quyền khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { AreaFile } from './types';

export const nhanSu: AreaFile = {
  area: { key: 'nhan-su', name: 'Nhân sự', icon: 'Users', order: 90, description: 'Hồ sơ nhân viên, hợp đồng, bảng công, bảng lương, tạm ứng, chi lương, thuế TNCN', color: '#6a1b9a', tabs: ['/app/nhan-su/nhan-vien', '/app/nhan-su/cham-cong', '/app/nhan-su/bang-luong', '/app/nhan-su/chi-luong'] },
  screens: [
    {
      id: 'nhan-su.nhan-vien', code: 'NSU02', name: 'Hồ sơ nhân viên', i18nKey: 'nhan-su:menu.nhan_vien', kind: 'document', area: 'nhan-su', section: 'Nhân viên', order: 100, module: 'nhan-su', path: '/app/nhan-su/nhan-vien', status: 'active',
      actions: {
        read: { permission: 'nhan-su:employee-read', label: 'Xem', kind: 'read' },
        create: { permission: 'nhan-su:employee-create', label: 'Thêm', kind: 'write' },
        update: { permission: 'nhan-su:employee-update', label: 'Sửa, ngừng dùng, gửi đổi số tài khoản; chọn chức vụ, nơi làm việc, email đăng nhập (tạo tài khoản, gán vai cần thêm quyền phân quyền users:write)', kind: 'write' },
      },
    },
    {
      id: 'nhan-su.so-tai-khoan', code: 'NSU14', name: 'Đổi số tài khoản nhận lương', i18nKey: 'nhan-su:menu.so_tai_khoan', kind: 'document', area: 'nhan-su', section: 'Nhân viên', order: 101, module: 'nhan-su', path: '/app/nhan-su/so-tai-khoan', status: 'active',
      actions: {
        read: { permission: 'nhan-su:employee-read', label: 'Xem, lịch sử đổi', kind: 'read' },
        bankAccountApprove: { permission: 'nhan-su:bank-account-approve', label: 'Duyệt, từ chối', kind: 'write' },
        update: { permission: 'nhan-su:employee-update', label: 'Huỷ yêu cầu', kind: 'cancel' },
      },
    },
    {
      id: 'nhan-su.hop-dong', code: 'NSU03', name: 'Hợp đồng lao động', i18nKey: 'nhan-su:menu.hop_dong', kind: 'document', area: 'nhan-su', section: 'Nhân viên', order: 102, module: 'nhan-su', path: '/app/nhan-su/hop-dong', status: 'active',
      actions: {
        read: { permission: 'nhan-su:labor-contract-read', label: 'Xem', kind: 'read' },
        create: { permission: 'nhan-su:labor-contract-create', label: 'Thêm, sửa bản nháp', kind: 'write' },
        approve: { permission: 'nhan-su:labor-contract-approve', label: 'Duyệt', kind: 'write' },
        cancel: { permission: 'nhan-su:labor-contract-cancel', label: 'Huỷ, chấm dứt', kind: 'cancel' },
      },
    },
    {
      id: 'nhan-su.nghi-viec', code: 'NSU12', name: 'Nghỉ việc, quyết toán nghỉ việc', i18nKey: 'nhan-su:menu.nghi_viec', kind: 'document', area: 'nhan-su', section: 'Nhân viên', order: 103, module: 'nhan-su', path: '/app/nhan-su/nghi-viec', status: 'active',
      actions: {
        read: { permission: 'nhan-su:termination-read', label: 'Xem hồ sơ nghỉ việc, hạn thanh toán, bảng quyết toán', kind: 'read' },
        create: { permission: 'nhan-su:termination-create', label: 'Lập / sửa hồ sơ, cập nhật bàn giao, lập / tính / gửi duyệt bảng quyết toán', kind: 'write' },
        approve: { permission: 'nhan-su:termination-approve', label: 'Duyệt / đóng hồ sơ; duyệt, ghi sổ, bỏ ghi sổ bảng quyết toán', kind: 'write' },
      },
    },
    {
      id: 'nhan-su.cham-cong', code: 'NSU06', name: 'Bảng công, ca làm việc', i18nKey: 'nhan-su:menu.cham_cong', kind: 'document', area: 'nhan-su', section: 'Chấm công', order: 200, module: 'nhan-su', path: '/app/nhan-su/cham-cong', status: 'active',
      actions: {
        read: { permission: 'nhan-su:timesheet-read', label: 'Xem', kind: 'read' },
        create: { permission: 'nhan-su:timesheet-create', label: 'Lập bảng công, sửa ngày công, khai ca', kind: 'write' },
        approve: { permission: 'nhan-su:timesheet-approve', label: 'Chốt, mở lại công', kind: 'write' },
        approve2: { permission: 'nhan-su:timesheet-approve', label: 'Huỷ bảng công', kind: 'cancel' },
      },
    },
    {
      id: 'nhan-su.don-tu', code: 'NSU07', name: 'Đơn từ (nghỉ, làm thêm)', i18nKey: 'nhan-su:menu.don_tu', kind: 'document', area: 'nhan-su', section: 'Chấm công', order: 201, module: 'nhan-su', path: '/app/nhan-su/don-tu', status: 'active',
      actions: {
        read: { permission: 'nhan-su:timesheet-read', label: 'Xem', kind: 'read' },
        create: { permission: 'nhan-su:timesheet-create', label: 'Lập đơn, huỷ đơn', kind: 'write' },
        approve: { permission: 'nhan-su:timesheet-approve', label: 'Duyệt, từ chối đơn', kind: 'write' },
      },
    },
    {
      id: 'nhan-su.phep-nam', code: 'NSU08', name: 'Phép năm', i18nKey: 'nhan-su:menu.phep_nam', kind: 'document', area: 'nhan-su', section: 'Chấm công', order: 202, module: 'nhan-su', path: '/app/nhan-su/phep-nam', status: 'active',
      actions: {
        read: { permission: 'nhan-su:annual-leave-read', label: 'Xem sổ phép', kind: 'read' },
        create: { permission: 'nhan-su:annual-leave-create', label: 'Lập phiếu điều chỉnh phép', kind: 'write' },
        approve: { permission: 'nhan-su:annual-leave-approve', label: 'Duyệt phiếu, chốt / mở lại phép năm', kind: 'write' },
      },
    },
    {
      id: 'nhan-su.bang-luong', code: 'NSU04', name: 'Bảng lương', i18nKey: 'nhan-su:menu.bang_luong', kind: 'document', area: 'nhan-su', section: 'Lương', order: 300, module: 'nhan-su', path: '/app/nhan-su/bang-luong', status: 'active',
      actions: {
        read: { permission: 'nhan-su:payroll-read', label: 'Xem', kind: 'read' },
        create: { permission: 'nhan-su:payroll-create', label: 'Lập, nhập công, tính lại, gửi duyệt', kind: 'write' },
        approve: { permission: 'nhan-su:payroll-approve', label: 'Duyệt, trả lại, ghi sổ', kind: 'write' },
        unapprove: { permission: 'nhan-su:payroll-unapprove', label: 'Bỏ ghi sổ', kind: 'cancel' },
        confidentialSalaryRead: { permission: 'nhan-su:confidential-salary-read', label: 'Xem lương nhóm bảo mật', kind: 'read' },
        cancel: { permission: 'nhan-su:payroll-cancel', label: 'Huỷ bảng nháp', kind: 'cancel' },
      },
    },
    {
      id: 'nhan-su.nang-suat', code: 'NSU13', name: 'Lương năng suất cửa hàng', i18nKey: 'nhan-su:menu.nang_suat', kind: 'document', area: 'nhan-su', section: 'Lương', order: 301, module: 'nhan-su', path: '/app/nhan-su/nang-suat', status: 'active',
      actions: {
        read: { permission: 'nhan-su:productivity-pay-read', label: 'Xem quỹ năng suất, % đạt chỉ tiêu, số chia từng người', kind: 'read' },
        create: { permission: 'nhan-su:productivity-pay-create', label: 'Lập / sửa / huỷ quỹ nháp', kind: 'write' },
        approve: { permission: 'nhan-su:productivity-pay-approve', label: 'Duyệt / bỏ duyệt quỹ', kind: 'write' },
      },
    },
    {
      id: 'nhan-su.thuong', code: 'NSU10', name: 'Thưởng, lương tháng 13', i18nKey: 'nhan-su:menu.thuong', kind: 'document', area: 'nhan-su', section: 'Lương', order: 302, module: 'nhan-su', path: '/app/nhan-su/thuong', status: 'active',
      actions: {
        read: { permission: 'nhan-su:bonus-read', label: 'Xem đợt thưởng, trích trước', kind: 'read' },
        create: { permission: 'nhan-su:bonus-create', label: 'Lập / tính / gửi duyệt đợt thưởng, lập phiếu trích trước', kind: 'write' },
        approve: { permission: 'nhan-su:bonus-approve', label: 'Duyệt, ghi sổ, bỏ ghi sổ đợt thưởng; huỷ trích trước', kind: 'write' },
      },
    },
    {
      id: 'nhan-su.tam-ung', code: 'NSU15', name: 'Tạm ứng lương', i18nKey: 'nhan-su:menu.tam_ung', kind: 'document', area: 'nhan-su', section: 'Lương', order: 303, module: 'nhan-su', path: '/app/nhan-su/tam-ung', status: 'active',
      actions: {
        read: { permission: 'nhan-su:salary-payment-read', label: 'Xem', kind: 'read' },
        create: { permission: 'nhan-su:salary-payment-create', label: 'Tạm ứng nhiều người', kind: 'write' },
        cancel: { permission: 'nhan-su:salary-payment-cancel', label: 'Huỷ phiếu', kind: 'cancel' },
      },
    },
    {
      id: 'nhan-su.chi-luong', code: 'NSU05', name: 'Chi lương, nộp BH / thuế', i18nKey: 'nhan-su:menu.chi_luong', kind: 'document', area: 'nhan-su', section: 'Lương', order: 304, module: 'nhan-su', path: '/app/nhan-su/chi-luong', status: 'active',
      actions: {
        read: { permission: 'nhan-su:salary-payment-read', label: 'Xem, đối chiếu', kind: 'read' },
        create: { permission: 'nhan-su:salary-payment-create', label: 'Lập lệnh chi, ghi đã chuyển, nộp', kind: 'write' },
        cancel: { permission: 'nhan-su:salary-payment-cancel', label: 'Huỷ phiếu', kind: 'cancel' },
      },
    },
    {
      id: 'nhan-su.lenh-chi', code: 'NSU16', name: 'Duyệt lệnh chi lương', i18nKey: 'nhan-su:menu.lenh_chi', kind: 'document', area: 'nhan-su', section: 'Lương', order: 305, module: 'nhan-su', path: '/app/nhan-su/lenh-chi', status: 'active',
      actions: {
        read: { permission: 'nhan-su:salary-payment-read', label: 'Xem', kind: 'read' },
        paymentOrderApprove: { permission: 'nhan-su:payment-order-approve', label: 'Duyệt cấp 1, trả lại', kind: 'write' },
        paymentOrderApproveFinal: { permission: 'nhan-su:payment-order-approve-final', label: 'Duyệt cấp 2', kind: 'write' },
        create: { permission: 'nhan-su:salary-payment-create', label: 'Gửi duyệt, ghi đã chuyển, huỷ lệnh nháp', kind: 'write' },
        cancel: { permission: 'nhan-su:salary-payment-cancel', label: 'Ghi ngân hàng trả về (huỷ cả lệnh)', kind: 'cancel' },
      },
    },
    {
      id: 'nhan-su.nop-bh', code: 'NSU17', name: 'Nộp BH theo đơn vị BHXH, D02-LT', i18nKey: 'nhan-su:menu.nop_bh', kind: 'document', area: 'nhan-su', section: 'Lương', order: 306, module: 'nhan-su', path: '/app/nhan-su/nop-bh', status: 'active',
      actions: {
        read: { permission: 'nhan-su:salary-payment-read', label: 'Xem số phải nộp, hạn nộp, phiếu nộp', kind: 'read' },
        create: { permission: 'nhan-su:salary-payment-create', label: 'Nộp BH gộp theo đơn vị', kind: 'write' },
        cancel: { permission: 'nhan-su:salary-payment-cancel', label: 'Huỷ phiếu nộp', kind: 'cancel' },
        create2: { permission: 'nhan-su:salary-payment-create', label: 'Nhập số C12-TS của cơ quan BHXH (G11), nhập Excel số C12-TS và trợ cấp C70a-HD', kind: 'write' },
        cancel2: { permission: 'nhan-su:salary-payment-cancel', label: 'Chấp nhận lệch C12-TS để nộp BH', kind: 'write' },
        create3: { permission: 'nhan-su:salary-payment-create', label: 'Nhập / huỷ trợ cấp BHXH trả thay lương (G12)', kind: 'write' },
        payrollRead: { permission: 'nhan-su:payroll-read', label: 'Xem, xuất D02-LT', kind: 'read' },
      },
    },
    {
      id: 'nhan-su.thue-tncn', code: 'NSU11', name: 'Thuế TNCN, tờ khai, quyết toán năm', i18nKey: 'nhan-su:menu.thue_tncn', kind: 'document', area: 'nhan-su', section: 'Lương', order: 307, module: 'nhan-su', path: '/app/nhan-su/thue-tncn', status: 'active',
      actions: {
        read: { permission: 'nhan-su:personal-income-tax-read', label: 'Xem bảng kê đã khấu trừ, tờ khai 05/KK-TNCN, cam kết / uỷ quyền, quyết toán năm', kind: 'read' },
        create: { permission: 'nhan-su:personal-income-tax-create', label: 'Lưu cam kết / uỷ quyền, lập / tính lại / huỷ quyết toán nháp', kind: 'write' },
        approve: { permission: 'nhan-su:personal-income-tax-approve', label: 'Ghi sổ, bỏ ghi sổ quyết toán năm; ghi nhận / huỷ lần nộp tờ khai 05/KK-TNCN', kind: 'write' },
        approve2: { permission: 'nhan-su:personal-income-tax-approve', label: 'Mở / đóng khai bổ sung tờ khai 05/KK-TNCN (G10)', kind: 'write' },
        create2: { permission: 'nhan-su:personal-income-tax-create', label: 'Lập / huỷ chứng từ khấu trừ thuế TNCN (G16)', kind: 'write' },
      },
    },
    {
      id: 'nhan-su.bao-cao', code: 'NSU18', name: 'Báo cáo nhân sự – lương', i18nKey: 'nhan-su:menu.bao_cao', kind: 'document', area: 'nhan-su', section: 'Lương', order: 308, module: 'nhan-su', path: '/app/nhan-su/bao-cao', status: 'active',
      actions: {
        payrollRead: { permission: 'nhan-su:payroll-read', label: 'Xem bảng trích bảo hiểm', kind: 'read' },
        confidentialSalaryRead: { permission: 'nhan-su:confidential-salary-read', label: 'Xem số của nhóm lương bảo mật', kind: 'read' },
        read: { permission: 'nhan-su:personal-income-tax-read', label: 'Xem danh sách người phụ thuộc', kind: 'read' },
        create: { permission: 'nhan-su:personal-income-tax-create', label: 'Bảng kê người phụ thuộc mẫu 20-ĐKT-TH (có số định danh)', kind: 'read' },
      },
    },
    {
      id: 'nhan-su.cai-dat', code: 'NSU09', name: 'Cài đặt nhân sự – lương', i18nKey: 'nhan-su:menu.cai_dat', kind: 'setting', area: 'nhan-su', section: 'Cài đặt', order: 400, module: 'nhan-su', path: '/app/nhan-su/cai-dat', status: 'active',
      actions: {
        read: { permission: 'nhan-su:payroll-read', label: 'Xem cài đặt (ghi cần settings:write)', kind: 'read' },
        insuranceUnitUpdate: { permission: 'nhan-su:insurance-unit-update', label: 'Thêm / sửa đơn vị BHXH', kind: 'write' },
        settingUpdate: { permission: 'nhan-su:setting-update', label: 'Khai danh mục vùng lương, đợt trả lương; cấp cơ cấu và cách chọn nơi làm việc của chức vụ (đồng bộ chức vụ từ vai trò cần thêm users:write)', kind: 'write' },
      },
    },
  ],
};
