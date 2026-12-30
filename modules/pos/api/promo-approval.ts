// [2026-12-30 01:25 PM Nguyễn Văn Thủy] VONG-DOI — chương trình khuyến mại (chính sách bán) theo quy trình duyệt chung, loại `pos.promo` (đóng góp)
// [2026-12-30 02:37 PM Nguyễn Văn Thủy] APPROVAL-FLOW — đổi tên tiếng Anh; hỏi qua ctx.port(APPROVAL).flow. Cấp khai ở pos.json, đơn vị bật / tắt ở HT12.
//   Vết cấp ghi vào nhật ký nháp (promo_draft_log: action approve, ghi chú `khau:<mã> <tên>`); sửa nháp = chạy lại từ đầu. Không cấp nào ⇒ như cũ (đóng góp)
import { Errors, sql, type ActionContext } from '@bizcity/module-sdk';
import { APPROVAL, type FlowState } from '@ketoan/ledger-port/approval';
import type { Tx } from './promo.js';

/** Mã loại chứng từ ở tệp quyền (pos.json · nhóm promo · approvalFlows). */
export const PROMO_TYPE = 'pos.promo';

/** Vết của một bản nháp từ nhật ký: gửi duyệt = 'submit', sửa = 'edit', cấp đã duyệt = mã cấp. */
async function draftTrail(tx: Tx, id: string) {
  const rows = (await sql<{ action: string; note: string | null; actor_name: string | null; at: Date }>`
    SELECT action, note, actor_name, at FROM mod_pos.promo_draft_log WHERE draft_id = ${id}::uuid ORDER BY at, id`.execute(tx)).rows;
  return rows.flatMap((r) => {
    const step = r.action === 'submit' ? 'submit' : r.action === 'update' || r.action === 'reject' ? 'edit' : r.action === 'approve' ? (/^khau:([a-z0-9][a-z0-9-]*)/.exec(r.note ?? '')?.[1] ?? '') : '';
    return step ? [{ step, by: r.actor_name ?? '', at: r.at.toISOString() }] : [];
  });
}

export async function promoFlow(tx: Tx, ctx: ActionContext, r: { draft_id: string }): Promise<FlowState> {
  return ctx.port(APPROVAL).flow(PROMO_TYPE, { amount: 0, trail: await draftTrail(tx, r.draft_id) });
}

/**
 * Trước Duyệt cuối: còn cấp đang chờ ⇒ trả cấp đó để lần bấm này chỉ duyệt cấp (người gọi ghi nhật ký approve, ghi chú `khau:<mã>`); hết cấp ⇒ null (Duyệt cuối).
 * Có cấp mà bản nháp chưa gửi duyệt ⇒ báo gửi duyệt trước.
 */
export async function pendingPromoLevel(tx: Tx, ctx: ActionContext, r: { draft_id: string; policy_key: string; status: string }) {
  const f = await promoFlow(tx, ctx, r);
  if (!f.levels.length) return null;
  if (r.status !== 'pending' || !f.submitted) throw Errors.conflict(`Chương trình ${r.policy_key} còn "${f.levels[0]!.label}" — bấm Gửi duyệt trước`, { reason: 'POS_PROMO_DRAFT_STATE', status: r.status });
  if (!f.pending) return null;
  if (!ctx.can(f.pending.permission as `${string}:${string}`)) throw Errors.forbidden(`Bạn chưa được giao "${f.pending.label}"`);
  return f.pending;
}
