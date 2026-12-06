// @bizcity-layer K kernel/intake
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/documents/receipt-confirmation.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
/**
 * Kế toán xác nhận đã nhận tiền của phiếu chuyển tiền (cột accounting_events.receipt_confirmation — 0211 thay bảng cash_transfer_confirmations của 0058).
 *
 * Phiếu chuyển tiền từ hệ thống bán hàng đến ở trạng thái "sent": chỉ ghi phía nơi chuyển (Nợ 11319 / Có tiền).
 * Kế toán đối chiếu quỹ / sao kê rồi xác nhận ở ACC14; khi định khoản, chứng từ được ghi như "received" (thêm bút toán
 * nơi nhận: Nợ tiền / Có 11319) — thay bước duyệt sp_ApproveCHUYENTIENSHOWROOM của HTsoft (nhân viên cửa hàng không
 * xác nhận). Như HTsoft: xác nhận chỉ còn hiệu lực khi số tiền, chi nhánh nhận, ngân hàng nhận không đổi so với lúc
 * xác nhận; nguồn gửi bản mới đổi một trong ba thứ đó thì định khoản lại sẽ đảo bút toán nơi nhận, kế toán xác nhận lại.
 */
import type { IngestDocument } from '@ketoan/contracts';
import type { Db } from '@bizcity/platform/db/client';
import { toNumber } from '@bizcity/platform/db/client';

export interface ReceiptConfirmation {
  amount: number;
  toBranchCode: string;
  toBankCode: string;
  note: string;
  confirmedBy: string;
  confirmedAt: string;
}

/** Thời điểm (timestamptz) → chuỗi ISO. */
export function isoTime(v: unknown): string {
  return v instanceof Date ? v.toISOString() : String(v);
}

export async function loadReceiptConfirmation(db: Db, eventId: string): Promise<ReceiptConfirmation | undefined> {
  const r = await db.selectFrom('accounting_events').select('receipt_confirmation').where('id', '=', eventId).executeTakeFirst();
  return toReceiptConfirmation(r?.receipt_confirmation);
}

/** Cột receipt_confirmation (jsonb) → xác nhận; null / sai khuôn = chưa xác nhận. */
export function toReceiptConfirmation(v: unknown): ReceiptConfirmation | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const c = v as Record<string, unknown>;
  if (!c.confirmedBy) return undefined;
  return { amount: toNumber((c.amount as string | number | undefined) ?? 0), toBranchCode: String(c.toBranchCode ?? ''), toBankCode: String(c.toBankCode ?? ''), note: String(c.note ?? ''), confirmedBy: String(c.confirmedBy), confirmedAt: String(c.confirmedAt ?? '') };
}

/** Xác nhận còn khớp nội dung chứng từ (số tiền, chi nhánh nhận, ngân hàng nhận). */
export function confirmationMatches(doc: IngestDocument, c: ReceiptConfirmation): boolean {
  if (doc.docType !== 'cash_transfer') return false;
  return Math.abs(doc.totals.total - c.amount) < 0.005 && doc.toBranchCode === c.toBranchCode && (doc.toBankCode ?? '') === c.toBankCode;
}

/** Chứng từ chuyển tiền "sent" đã được kế toán xác nhận (còn khớp) → ghi như "received". Loại khác: giữ nguyên. */
export function applyReceiptConfirmation(doc: IngestDocument, c?: ReceiptConfirmation): IngestDocument {
  if (!c || doc.docType !== 'cash_transfer' || doc.status !== 'sent' || !confirmationMatches(doc, c)) return doc;
  return { ...doc, status: 'received' };
}
