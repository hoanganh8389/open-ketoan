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
export * from './ban-dieu-tra.js'; // [2026-12-27 10:46 AM Johnny Chu - Chu Hoàng Anh] L1 nâng lõi 0.9.16 — Bàn điều tra (PHASE-019) rời @bizcity/contracts (lõi LANES 953), giữ ở đây; không dòng import nào của app đổi

// [2026-11-29 10:37 PM Johnny Chu - Chu Hoàng Anh] S004-W2-8 phần 2a — dời NGUYÊN từ @bizcity/contracts/enums.ts (B-12): danh sách vai tĩnh + nhãn của open-ketoan. Lõi không giữ vai cứng (R-VAI).
//   Đặt ở index (không thêm tệp vào khu chuyển tiếp — sổ nợ không tăng); 0.8 giao open-ketoan cùng gói.
/** Vai trò người dùng. Quyền chi tiết theo vai trò nằm ở API (core/auth). */
// [2026-12-26 02:52 PM Nguyễn Văn Thủy] HT12-CHUAN — vai trò hệ thống chỉ còn Chủ đơn vị và staff (tư cách thành viên); vị trí công việc là vai trò nền (modules/phan-quyen/vai-tro-nen.json) (đóng góp)
export const ROLES = {
  OWNER: 'owner',
  /** Tư cách thành viên của mọi tài khoản không phải chủ: chỉ xem danh mục. Quyền nghiệp vụ đến từ vai trò nền / biến thể gán tại nơi làm việc. */
  STAFF: 'staff',
} as const;
export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Chủ đơn vị',
  staff: 'Thành viên',
};
export * from './zod-patch.js'; // [2026-12-04 12:12 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — patchSchema (zod 4)
