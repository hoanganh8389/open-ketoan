// @bizcity-layer C contracts
// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-06 01:49 AM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt B (lõi open-silk 0.8.0-beta.4): IngestResult do app kế toán giữ — dời NGUYÊN từ @bizcity/contracts/documents.ts. Nguồn duy nhất: Kernel (document.service.ts) và @ketoan/ledger-port cùng dùng.
/** Kết quả xử lý một chứng từ. */
export interface IngestResult {
  docKey: string;
  version: number;
  /** pending: chứng từ đã lưu, đang chờ định khoản ở trạm ACC14. */
  status: 'posted' | 'unchanged' | 'error' | 'pending';
  /** Mã bút toán đã ghi. */
  entryIds?: string[];
  /** Định khoản lại: số bút toán giữ nguyên (không đổi) và số bút toán bị đảo. */
  kept?: number;
  /** Trong số bút toán giữ: số bút toán chỉ cập nhật thông tin đầu tại chỗ (số hoá đơn, diễn giải…). */
  updated?: number;
  reversed?: number;
  error?: { code: string; message: string };
  /** Lô: chứng từ bị cửa nạp từ chối đã giữ ở bể chờ (GET /api/v1/intake/:id, PHASE-021). */
  intakeId?: string;
}
