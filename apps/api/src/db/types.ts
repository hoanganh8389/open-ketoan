// @bizcity-layer P data
// [2026-11-01 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — chuyển tiếp: mã đã dời sang packages/platform/src/db/types.ts (@bizcity/platform/db/types); tệp này giữ đường import cũ cho phân hệ / nhánh đang mở
/** Tệp chuyển tiếp (PHASE-010 D010-7 chặng 2). Mã mới import thẳng '@bizcity/platform/db/types'. Gỡ khi mọi nơi đã đổi import. */
export * from '@bizcity/platform/db/types';
export * from '@bizcity/platform/ketoan-legacy/db-types'; // đổi nguồn lõi 0.7 (S004-W2-2): kiểu bảng kế toán ở khu cách ly