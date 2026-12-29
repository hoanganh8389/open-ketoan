// @bizcity-layer P permissions
// [2026-12-06 02:07 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt C bước 1: bản sao NGUYÊN của open-silk v0.8.0-beta.5 packages/platform/src/core/authz-ketoan-legacy.ts — app kế toán tự giữ preset vai / quyền; lõi xoá tệp gốc ở 0.8.0-beta.6. Chỉ đổi import sang API công khai của @bizcity/platform.
// [2026-12-26 02:33 PM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt bỏ vai trò hệ thống đời đầu, quyền theo vai trò nền (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-11-24 06:20 PM Johnny Chu - Chu Hoàng Anh] P2b-3 — bộ cấu hình vai / quyền / phạm vi khoá RIÊNG của open-ketoan, giữ NGUYÊN bảng ROLE_PERMISSIONS,
//   SCOPE_PERMISSIONS và siêu dữ liệu 6 quyền kế toán như open-ketoan 6ad77b6. App khác KHÔNG gọi. open-ketoan gọi ketoanAuthzPreset() lúc khởi động
//   khi chuyển sang gói (P6), rồi tệp này về lại open-ketoan.
// [2026-11-29 10:37 PM Johnny Chu - Chu Hoàng Anh] S004-W2-8 phần 2a — nhãn vai ghi thẳng (đúng chuỗi ROLE_LABELS cũ — vai đã sang gói kế toán, lõi không import gói đó: R-IMPORT)
import { registerModulePermissions } from '@bizcity/platform/core/auth';
import { registerApiScopes, registerRoles } from '@bizcity/platform/core/roles';

let done = false;

export function ketoanAuthzPreset(): void {
  if (done) return;
  done = true;
  // 6 quyền trước là Core, nay là quyền module (tiền tố = khoá module). Chuỗi quyền GIỮ NGUYÊN (D-AUTH-02).
  registerModulePermissions('catalog', [
    { key: 'catalog:read', label: 'Xem danh mục', risk: 'low', resource: 'catalog', operation: 'read' },
    { key: 'catalog:write', label: 'Thêm / sửa danh mục', risk: 'low', resource: 'catalog', operation: 'update' },
  ]);
  registerModulePermissions('ledger', [{ key: 'ledger:read', label: 'Xem sổ cái', risk: 'low', resource: 'ledger', operation: 'read', aliases: ['tgs:ACC3', 'tgs:ACC88'] }]);
  registerModulePermissions('payments', [
    { key: 'payments:approve', label: 'Duyệt yêu cầu thanh toán cấp 1', risk: 'high', resource: 'payment_request', operation: 'approve', scopeKinds: ['branch'] },
    { key: 'payments:approve-final', label: 'Duyệt yêu cầu thanh toán cấp 2 (vượt ngưỡng)', risk: 'high', resource: 'payment_request', operation: 'approve', scopeKinds: ['branch'] },
  ]);
  registerModulePermissions('periods', [{ key: 'periods:lock', label: 'Khoá / mở kỳ kế toán', risk: 'high', resource: 'period', operation: 'manage' }]);

  // [2026-12-26 02:20 PM Nguyễn Văn Thủy] HT12-CHUAN — bỏ 5 vai trò hệ thống đời đầu (Kế toán trưởng, Kế toán, Chỉ xem, Nhà phát triển, Kiểm soát): mọi vị trí giao bằng vai trò nền
  //   (modules/phan-quyen/vai-tro-nen.json). Còn Chủ đơn vị (lõi) + staff = tư cách thành viên, chỉ xem danh mục; tài khoản cũ chuyển ở migration 0276 (đóng góp)
  registerRoles('ketoan', [
    { key: 'staff', label: 'Thành viên (chưa giao vai trò)', permissions: ['catalog:read'] },
  ]);
  registerApiScopes('ketoan', {
    // [2026-12-11 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: khoá cài đặt website (documents:write) báo kết quả phát hành hoá đơn đơn chờ (đóng góp)
    // [2026-12-17 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-130 P3: website báo kết quả phát hành hoá đơn phiếu bán BH10 (đóng góp)
    // [2026-12-23 11:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-139: khoá cài đặt website đọc cài đặt bán hàng an toàn cho cầu nối (pos:settings-read) (đóng góp)
    'documents:write': ['catalog:read', 'pos:einvoice-result', 'phieu-ban:einvoice-result', 'pos:settings-read'],
    'reports:read': ['ledger:read', 'catalog:read'],
    'catalog:write': ['catalog:write', 'catalog:read'],
    // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109: khoá riêng của bot Facebook — đọc tồn / giá / CTKM (catalog:read cho core.policy.evaluate), kiểm voucher (voucher:use), đẩy / cập nhật đơn online (đóng góp)
    'pos:online': ['pos:online', 'catalog:read', 'voucher:use'],
  });
}
