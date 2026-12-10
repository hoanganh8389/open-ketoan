// @bizcity-layer C contracts
// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-11-29 02:00 PM Johnny Chu - Chu Hoàng Anh] S004-W2-8 (B-12, Q-P4-6 / 7 / 8) — @bizcity/accounting-contracts = TOÀN BỘ @bizcity/contracts + phần riêng của kế toán.
//   open-ketoan khi đổi nguồn: alias `@ketoan/contracts` → gói này (không đổi dòng import nào). Nạp gói ⇒ dang-ky.ts đưa nội dung VN vào sổ của lõi.
//   Chuyển tiếp: open-core phát hành cùng 0.7; giao open-ketoan ở 0.8 (Q-P4-7).
import './dang-ky.js';
export * from '@bizcity/contracts';
export * from './ingest-result.js'; // [2026-12-06 01:49 AM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — IngestResult (lõi 0.8.0-beta.4 bỏ khỏi @bizcity/contracts)
export * from './vouchers.js';
export * from './invoices.js';
export * from './costing-formula.js';
export * from './intake-findings.js';
export * from './print-profile.js';
export * from './print-templates.js';
export * from './quy-tac/doi-tuong.js';
export * from './quy-tac/nhom-hang.js';
export * from './quy-tac/to-chuc-ngan-hang.js';
export * from './quy-tac/chi-tiet-tai-khoan.js';
export * from './goi-y-danh-muc.js';
export * from './can-cu-vn.js';

// [2026-11-29 10:37 PM Johnny Chu - Chu Hoàng Anh] S004-W2-8 phần 2a — dời NGUYÊN từ @bizcity/contracts/enums.ts (B-12): danh sách vai tĩnh + nhãn của open-ketoan. Lõi không giữ vai cứng (R-VAI).
//   Đặt ở index (không thêm tệp vào khu chuyển tiếp — sổ nợ không tăng); 0.8 giao open-ketoan cùng gói.
/** Vai trò người dùng. Quyền chi tiết theo vai trò nằm ở API (core/auth). */
export const ROLES = {
  OWNER: 'owner',
  CHIEF_ACCOUNTANT: 'chief_accountant',
  ACCOUNTANT: 'accountant',
  VIEWER: 'viewer',
  // [2026-11-01 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-019 — W2: vai trò developer (Q019-1 = b) = chỉ xem + Bàn điều tra (devtools:read).
  /** Nhà phát triển: chỉ xem như viewer + Bàn điều tra (devtools:read). Không ghi chứng từ (PHASE-019 Q019-1). */
  DEVELOPER: 'developer',
  // [2026-11-02 10:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — W4: vai trò auditor (Q022-1) = chỉ xem + Bàn đánh giá (review:read).
  /** Kiểm soát / ban kiểm soát: chỉ xem như viewer + Bàn đánh giá (review:read). Không ghi, không cấu hình. */
  AUDITOR: 'auditor',
  // [2026-11-17 02:25 PM khanhtd] NT-HT-003 — vai trò staff (Nhân viên): không quyền đọc toàn đơn vị; quyền nghiệp vụ chỉ đến từ lần gán tại chi nhánh / kho (chờ chủ dự án chốt, migration 0149)
  /** Nhân viên (thu ngân, bán hàng, thủ kho cửa hàng): chỉ xem danh mục. Mọi quyền nghiệp vụ do vai trò gán TẠI chi nhánh / kho (bật `bizcity.authz.branch_scope`). */
  STAFF: 'staff',
} as const;
export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Chủ sở hữu',
  chief_accountant: 'Kế toán trưởng',
  accountant: 'Kế toán',
  viewer: 'Chỉ xem',
  developer: 'Nhà phát triển',
  auditor: 'Kiểm soát (ban kiểm soát)',
  staff: 'Nhân viên (theo chi nhánh)', // [2026-11-17 02:25 PM khanhtd] NT-HT-003 — nhãn vai trò staff
};
export * from './zod-patch.js'; // [2026-12-04 12:12 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — patchSchema (zod 4)
