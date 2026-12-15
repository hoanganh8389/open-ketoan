// @bizcity-layer K kernel/intake
// [2026-11-01 12:16 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — documents.numbering (PHASES 2.7): một chỗ cấp số trên bộ đếm document_sequences; phiếu tay, quy, mua-hang, ctx.documents.nextNumber cùng dùng
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/documents/numbering.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
// [2026-12-07 08:49 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-2 đợt 0: bỏ bản chép, dùng defaultNumberer của lõi (cùng câu upsert, cùng KEY_RE, cùng kiểm năm 2000–2100); tệp chỉ còn keo giữ tên documentNumbers.next
/**
 * Bộ đếm số chứng từ (bizcity_document@1 §3, STD-DOC-6) — bản của lõi open-silk (`defaultNumberer`, `@bizcity/platform/core/documents`).
 * Một dãy = (đơn vị, khoá dãy, năm); lấy số kế tiếp trong giao dịch của người gọi — giao dịch huỷ thì số không bị dùng.
 * Khoá dãy: Kernel dùng loại phiếu (manual, receipt…); phân hệ cũ giữ khoá sẵn có (payment_request, mh:<loại>) để không
 * nhảy số; module mới đi qua ctx.documents.nextNumber, khoá là <module>:<dãy> (Platform tự gắn tiền tố).
 */
import { defaultNumberer } from '@bizcity/platform/core/documents';

export const documentNumbers = {
  /** Số kế tiếp của dãy (bắt đầu từ 1 mỗi năm). */
  next: defaultNumberer,
};
