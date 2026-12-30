// @bizcity-layer C contracts
// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-11-29 02:00 PM Johnny Chu - Chu Hoàng Anh] S004-W2-8 — danh mục văn bản căn cứ (LEGAL_BASES) + căn cứ từng mã phát hiện (FINDING_BASIS) dời từ @bizcity/contracts/legal-basis.ts (R-GATE-11, ADR-0020).
//   SC-FIND-1 của open-ketoan đọc tệp này: mọi mã có dòng ở FINDING_BASIS, khoá có trong LEGAL_BASES. Đăng ký vào lõi ở dang-ky.ts.
import type { LegalBasis } from '@bizcity/contracts';

// prettier-ignore
export const LEGAL_BASES = {
  'LKT': { title: 'Luật Kế toán số 88/2015/QH13', page: 'docs/can-cu/03-so-ke-toan.md' },
  'TT99': { title: 'Thông tư 99/2025/TT-BTC', page: 'docs/can-cu/06-tai-khoan-bao-cao-tai-chinh.md' },
  'VAS02': { title: 'Chuẩn mực kế toán số 02 — Hàng tồn kho', page: 'docs/can-cu/04-hang-ton-kho-gia-von.md' },
  'ND123': { title: 'Nghị định 123/2020/NĐ-CP', page: 'docs/can-cu/05-hoa-don-thue-gtgt.md' },
  'TT32': { title: 'Thông tư 32/2025/TT-BTC', page: 'docs/can-cu/05-hoa-don-thue-gtgt.md' },
  'LGTGT': { title: 'Luật Thuế GTGT số 48/2024/QH15', page: 'docs/can-cu/05-hoa-don-thue-gtgt.md' },
  'LQLT': { title: 'Luật Quản lý thuế số 108/2025/QH15', page: 'docs/can-cu/01-danh-muc-van-ban.md' },
  'NQ204': { title: 'Nghị quyết 204/2025/QH15', page: 'docs/can-cu/05-hoa-don-thue-gtgt.md' },
  'NOI-BO': { title: 'Quy ước phần mềm', page: 'docs/can-cu/02-chuc-nang-va-can-cu.md' },
} as const satisfies Record<string, LegalBasis>;

export type BasisKey = keyof typeof LEGAL_BASES;

// prettier-ignore
export const FINDING_BASIS: Record<string, readonly BasisKey[]> = {
  // ── Gate A — danh mục ──
  'ACC-HINT-001': ['TT99'],
  'ACC-HINT-002': ['TT99'],
  'ACC-HINT-003': ['TT99'],
  'ACC-HINT-004': ['TT99'],
  'ACC-HINT-005': ['TT99'],
  'ACC-HINT-006': ['TT99', 'LKT'],
  'ACC-HINT-007': ['TT99'],
  'ACC-BLOCK-001': ['TT99'],
  'ITEM-BLOCK-001': ['VAS02'],
  'ITEM-BLOCK-002': ['TT99', 'VAS02'],
  'ITEM-HINT-001': ['TT99', 'VAS02'],
  'ITEM-HINT-002': ['VAS02', 'TT99'],
  'ITEM-HINT-003': ['VAS02'],
  'ITEM-BLOCK-003': ['ND123'], 'ITEM-BLOCK-004': ['ND123'], 'ITEM-BLOCK-005': ['VAS02'], 'ITEM-BLOCK-006': ['VAS02'], 'ITEM-BLOCK-007': ['NOI-BO'],
  'ITEM-BLOCK-008': ['NOI-BO'], 'ITEM-BLOCK-009': ['NOI-BO'], 'ITEM-BLOCK-011': ['NOI-BO'], 'ITEM-BLOCK-013': ['LKT', 'VAS02'],
  'ITEM-BLOCK-014': ['VAS02'], 'ITEM-BLOCK-015': ['VAS02'], 'ITEM-BLOCK-016': ['VAS02'], 'ITEM-BLOCK-017': ['NOI-BO'], 'ITEM-BLOCK-018': ['NOI-BO'],
  'ITEM-HINT-004': ['LGTGT', 'ND123'], 'ITEM-HINT-005': ['NOI-BO'],
  'ITEM-BLOCK-010': ['NOI-BO'], 'ITEM-BLOCK-019': ['VAS02'], 'ITEM-BLOCK-020': ['NOI-BO'], 'ITEM-BLOCK-021': ['NOI-BO'], 'ITEM-BLOCK-022': ['NOI-BO'], 'ITEM-BLOCK-023': ['NOI-BO'],
  'PART-BLOCK-001': ['NOI-BO'], 'PART-BLOCK-002': ['LQLT', 'ND123'], 'PART-BLOCK-003': ['NOI-BO'], 'PART-BLOCK-004': ['LKT'], 'PART-BLOCK-005': ['LKT'], 'PART-BLOCK-006': ['NOI-BO'], 'PART-BLOCK-007': ['NOI-BO'], 'PART-BLOCK-008': ['NOI-BO'],
  'UNIT-BLOCK-001': ['VAS02'], 'UNIT-BLOCK-002': ['VAS02'],
  'BANK-BLOCK-001': ['TT99'], 'BANK-BLOCK-002': ['NOI-BO'], 'BANK-BLOCK-003': ['NOI-BO'],
  'GRP-BLOCK-001': ['NOI-BO'], 'GRP-BLOCK-002': ['TT99'], 'GRP-BLOCK-003': ['LGTGT'], 'GRP-BLOCK-004': ['NOI-BO'], 'GRP-BLOCK-005': ['NOI-BO'], 'GRP-BLOCK-006': ['NOI-BO'], 'GRP-BLOCK-007': ['NOI-BO'], 'GRP-BLOCK-008': ['NOI-BO'],
  'BR-BLOCK-001': ['NOI-BO'], 'BR-BLOCK-002': ['LKT'], 'BR-BLOCK-003': ['NOI-BO'], 'BR-BLOCK-004': ['NOI-BO'],
  'PART-HINT-001': ['ND123', 'LGTGT'],
  'PART-HINT-005': ['ND123', 'LGTGT'], // [2026-11-19 11:52 AM khanhtd] NT-DM-011
  'PART-HINT-002': ['ND123', 'LGTGT'],
  'PART-HINT-003': ['NOI-BO'],
  'PART-HINT-004': ['LQLT'],
  // ── Gate B — trạm tiền kiểm ──
  'IN-SHAPE-001': ['LKT'],
  'IN-SHAPE-002': ['NOI-BO'],
  'IN-SHAPE-003': ['LKT'],
  'IN-SHAPE-004': ['NOI-BO'],
  'IN-SHAPE-005': ['NOI-BO'],
  'IN-SHAPE-006': ['NOI-BO'],
  'IN-SUM-001': ['ND123'],
  'IN-SUM-002': ['LKT'],
  'IN-SUM-005': ['ND123'],
  'IN-SUM-006': ['ND123', 'LGTGT'],
  'IN-SUM-007': ['LKT'], // [2026-12-09 02:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3: IN-SUM-007 thực lĩnh dòng bảng lương khác lương gộp − khấu trừ
  'IN-SUM-003': ['LGTGT'],
  'IN-SUM-004': ['ND123'],
  'IN-MD-001': ['NOI-BO'],
  'IN-MD-004': ['NOI-BO'],
  'IN-ITEM-001': ['VAS02', 'TT99'],
  'IN-ITEM-009': ['VAS02'],
  'IN-MD-005': ['LQLT'],
  'IN-GUARD-001': ['NOI-BO'],
  'IN-BIZ-003': ['NOI-BO'],
  'IN-BIZ-004': ['NOI-BO'],
  'IN-BIZ-005': ['NOI-BO'],
  // [2026-11-07 11:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W2a (S031-8/10, bizcity_intake_findings@1 0.9.0-draft)
  'IN-POL-001': ['NOI-BO'],
  'IN-POL-002': ['NOI-BO'],
  'IN-POL-003': ['NOI-BO'],
  'IN-POL-004': ['NOI-BO'],
  'IN-BIZ-006': ['ND123', 'LGTGT'],
  'IN-BIZ-007': ['ND123'],
  // [2026-12-21 09:30 AM Johnny Chu - Chu Hoàng Anh] BL-03 — ba mã lần thu là quy ước phần mềm, không có văn bản pháp luật riêng
  'IN-BIZ-008': ['NOI-BO'],
  'IN-BIZ-009': ['NOI-BO'],
  'IN-BIZ-010': ['NOI-BO'],
  // [2026-11-03 08:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — căn cứ cho 10 mã PHASE-021 W5 (gộp từ main), MỨC VĂN BẢN theo R-GATE-11, lấy từ docs/can-cu; chưa đối chiếu điều khoản ở văn bản gốc.
  // IN-VAT-001 khớp nguồn của rulepack vat-vn (NQ204). IN-CFG-001: hồ sơ còn cho chọn TT200 / TT133 / TT152 nhưng danh mục căn cứ chưa có các văn bản này — bổ sung vào docs/can-cu/01 rồi thêm khoá.
  'IN-BIZ-001': ['LKT'],
  'IN-POST-001': ['NOI-BO'],
  'IN-POST-002': ['NOI-BO'],
  'IN-POST-003': ['NOI-BO'],
  'IN-POST-004': ['TT99'],
  'IN-POST-005': ['NOI-BO'],
  'IN-VAT-001': ['NQ204'],
  'IN-INV-001': ['ND123', 'LGTGT'],
  'IN-INV-002': ['ND123'],
  'IN-CFG-001': ['TT99'],
  // ── Cổng L — thư viện dùng chung (ADR-0032) ── [2026-11-07 10:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-45: mã LIB-* là quy ước phần mềm
  'LIB-UNKNOWN-001': ['NOI-BO'],
  'LIB-DEPRECATED-001': ['NOI-BO'],
  'LIB-REMOVED-001': ['NOI-BO'],
  'LIB-EFFECTIVE-001': ['NOI-BO'],
  'LIB-SCHEMA-001': ['NOI-BO'],
  'LIB-VALUE-001': ['NOI-BO'],
  'LIB-UNVERIFIED-001': ['NOI-BO'],
};
