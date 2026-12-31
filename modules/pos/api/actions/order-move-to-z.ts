// [2026-11-15 01:45 PM Võ Hoàng] POS-BILLZ — NT-BH-019 bước 2: chuyển dòng 0đ của đơn đã xong sang bill Z (đóng góp)
// [2026-12-12 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-120: chuyển Z sau bán gửi phiên bản mới của chứng từ bán (extra.zLines) → dòng sổ kho của
// quà mang cờ không hoá đơn (0233), tồn Z / tồn có hoá đơn đúng; đơn trước NT-BH-120 (chưa lưu chứng từ) chỉ đổi bản chụp như cũ (đóng góp)
/**
 * POST /api/v1/m/pos/orders/:id/lines/:lineId/move-to-z — chuyển một dòng 0đ của bill chính sang bill Z (như nút "Chuyển sang bill Z"
 * của POS cũ): dòng không lên hoá đơn điện tử, bản sao website ghi lại phiên bản mới (zsale / zexport). Dòng 0đ không có doanh thu / thuế
 * nên bút toán tiền không đổi; NT-BH-120: chứng từ bán gửi phiên bản mới chỉ thêm dòng vào `extra.zLines` để sổ kho ghi cờ không hoá đơn.
 * Bản gốc để gửi: chứng từ trong hàng chờ BH27 (đơn đã sửa ở đó) nếu có, không thì `orders.sale_doc`; không có cả hai (đơn cũ) → chỉ đổi
 * bản chụp, trả `ledgerSynced: false` để máy bán nhắc báo kế toán. Gọi lại khi dòng đã ở bill Z → trả đơn như đã chuyển.
 * Chặn: dòng có tiền (đã thu tiền phải lên hoá đơn), đơn chưa hoàn tất, đơn đã huỷ.
 */
import { Errors, defineAction, docRef, sql, z } from '@bizcity/module-sdk';
import { kiemMaZ } from '@ketoan/contracts'; // [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — quy tắc mã đuôi Z dùng chung (đóng góp)
import { withSourceVersion } from '../domain/einvoice-hold.js';
import { soPos } from '../ghi-so.js'; // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — nộp / huỷ qua cổng ghi sổ theo chế độ (đóng góp)
import { lockKey } from '../order-service.js';
import { emitOrderChange, saveOrderChange, type OrderChange } from '../order-update.js';
import { findOrder } from '../return-service.js';
import { orderBranchOf } from '../read.js';

type Line = { lineId: string; amount: number; taxAmount: number; sendTax?: boolean } & Record<string, unknown>;
type Snap = { lines?: Line[]; zBill?: { code: string; lines: Line[] } } & Record<string, unknown>;
/** Chứng từ bán đã gửi sổ (khuôn toSaleDocument / BH27). */
export type SaleDocZ = Record<string, unknown> & { docKey: string; docType: string; version: number; extra?: Record<string, unknown> & { zLines?: string[] } };

/** Bản chụp mới sau khi chuyển dòng; null = dòng đã ở bill Z (gọi lại). Ném lỗi nghiệp vụ khi không chuyển được. */
export function moveLineToZ(snap: Snap, orderCode: string, lineId: string): Snap | null {
  if (snap.zBill?.lines.some((l) => l.lineId === lineId)) return null;
  const line = (snap.lines ?? []).find((l) => l.lineId === lineId);
  if (!line) throw Errors.notFound(`Không có dòng ${lineId} ở bill chính của đơn ${orderCode}`);
  if (Number(line.amount) + Number(line.taxAmount) !== 0) {
    throw Errors.conflict('Chỉ chuyển được dòng 0đ sang bill Z (dòng đã thu tiền phải lên hoá đơn)', { lineId });
  }
  // [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — bill Z chỉ chứa mã đuôi Z: chuyển dòng mã thường sang bill Z bị chặn (docs/nghiep-vu/72) (đóng góp)
  const loiZ = kiemMaZ([String(line.sku ?? '')], true);
  // [2026-12-31 08:09 AM Nguyễn Văn Thủy] MA-Z — bỏ details.reason chưa khai ở danh mục mã lỗi lõi (SC-ERR-2): nhận diện bằng lời báo 'chỉ được chứa mã hàng đuôi Z' + lineId (đóng góp)
  if (loiZ) throw Errors.conflict(loiZ, { lineId });
  return {
    ...snap,
    lines: (snap.lines ?? []).filter((l) => l !== line),
    zBill: { code: snap.zBill?.code ?? `${orderCode}Z`, lines: [...(snap.zBill?.lines ?? []), { ...line, sendTax: false }] },
  };
}

/** NT-BH-120: phiên bản kế tiếp của chứng từ bán có thêm dòng `lineId` trong `extra.zLines`; null = dòng đã có (không cần gửi lại). */
export function withZLine(doc: SaleDocZ, lineId: string): SaleDocZ | null {
  const cur = Array.isArray(doc.extra?.zLines) ? doc.extra.zLines : [];
  if (cur.includes(lineId)) return null;
  return { ...doc, version: Number(doc.version) + 1, extra: { ...(doc.extra ?? {}), zLines: [...cur, lineId] } };
}

export default defineAction({
  id: 'pos.order.move-to-z', title: 'Chuyển dòng 0đ của đơn máy POS sang bill Z', tags: ['Máy bán POS'],
  permission: 'pos:sell', effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND'],
  input: z.object({ id: z.string().trim().min(1).max(64), lineId: z.string().trim().min(1).max(64) }).passthrough(),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/orders/:id/lines/:lineId/move-to-z' }, mcp: false, ai: 'deny' },
  // [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — đơn của chi nhánh ngoài phạm vi phiên → 403 BRANCH_OUT_OF_SCOPE (lõi kiểm trước handler) (đóng góp)
  branchOf: async (ctx, i) => orderBranchOf(ctx, i.id),
  evidence: { objectType: 'pos.order', objectId: (input) => input.id },
  handler: async (ctx, { id, lineId }) => {
    // Bước 1 (module): kiểm, dựng bản chụp mới + phiên bản chứng từ kế tiếp. Khoá đơn giữ tới hết giao dịch của action.
    const plan = await ctx.data.module(async (tx) => {
      const order = await findOrder(tx, id);
      await lockKey(tx, `pos:order:${order.order_id}`);
      const fresh = await findOrder(tx, order.order_id);
      if (fresh.status === 'cancelled') throw Errors.conflict(`Đơn ${fresh.code} đã huỷ`, { reason: 'POS_ORDER_CANCELLED', code: fresh.code });
      if (fresh.status !== 'completed') throw Errors.conflict(`Chỉ chuyển dòng của đơn đã hoàn tất (đơn ${fresh.code} đang chờ thanh toán)`, { status: fresh.status });
      const snapshot = moveLineToZ(fresh.snapshot as Snap, fresh.code, lineId);
      if (!snapshot) return { fresh, snapshot: null, next: null, held: false } as const;
      const held = (await sql<{ sale_doc: SaleDocZ }>`SELECT sale_doc FROM mod_pos.einvoice_holds WHERE order_id = ${fresh.order_id}`.execute(tx)).rows[0]?.sale_doc ?? null;
      const stored = held ? null : (await sql<{ sale_doc: SaleDocZ | null }>`SELECT sale_doc FROM mod_pos.orders WHERE order_id = ${fresh.order_id}`.execute(tx)).rows[0]?.sale_doc ?? null;
      const base = held ?? stored;
      return { fresh, snapshot, next: base ? withZLine(base, lineId) : null, held: Boolean(held), synced: Boolean(base) } as const;
    });
    if (!plan.snapshot) return plan.fresh.snapshot;

    // Bước 2 (sổ): phiên bản mới của chứng từ bán — lõi đảo bút toán cũ, ghi lại; dòng sổ kho của dòng Z cờ không hoá đơn. Lỗi sổ → huỷ cả lần chuyển.
    // [2026-12-20 09:58 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-8: ghi lại chứng từ bán thì mang số bản đang có của đơn
    const next = plan.next ? withSourceVersion(plan.next, (await ctx.documents.get(docRef('pos.order', plan.fresh.order_id))).version) : null;
    if (next) {
      const r = await soPos(ctx).submit(next);
      if (r.status === 'error') throw Errors.validation(`Sổ không ghi được chứng từ bán sau khi chuyển sang bill Z: ${'error' in r && r.error ? r.error.message : 'lỗi định khoản'}`, { docKey: next!.docKey });
    }

    // Bước 3 (module): lưu chứng từ mới + bản chụp, phát lại bản sao website.
    let change: OrderChange | null = null;
    await ctx.data.module(async (tx) => {
      if (next) {
        const doc = JSON.stringify(next);
        if (plan.held) await sql`UPDATE mod_pos.einvoice_holds SET sale_doc = ${doc}::jsonb, ledger_version = ${next!.version}, updated_at = now() WHERE order_id = ${plan.fresh.order_id}`.execute(tx);
        else await sql`UPDATE mod_pos.orders SET sale_doc = ${doc}::jsonb WHERE order_id = ${plan.fresh.order_id}`.execute(tx);
      }
      change = await saveOrderChange(tx, plan.fresh, plan.snapshot);
      ctx.evidence.note('pos.order.move-to-z', { code: plan.fresh.code, lineId, ...(next ? { ledgerVersion: next.version } : {}), ledgerSynced: plan.synced });
    });
    if (change) await emitOrderChange(ctx, change);
    // ledgerSynced = false: đơn bán trước NT-BH-120 — sổ kho của dòng vẫn cờ có hoá đơn, máy bán nhắc báo kế toán.
    return { ...plan.snapshot, ledgerSynced: plan.synced };
  },
});
