// [2026-12-30 01:25 PM Nguyễn Văn Thủy] VONG-DOI — chương trình khuyến mại (chính sách bán) theo vòng đời chung (HT12 · Vòng đời chứng từ, loại `pos.promo`):
//   Gửi duyệt → các khâu bật thêm (mỗi lần bấm Duyệt làm đúng một khâu, kiểm mã quyền của khâu) → Duyệt cuối (pos:promo-approve) → phát hành.
//   Vết khâu ghi vào nhật ký nháp (promo_draft_log: action approve, ghi chú `khau:<mã> <tên>`); sửa nháp = chạy lại từ đầu. Không khâu nào ⇒ như cũ (đóng góp)
import { Errors, sql, type ActionContext } from '@bizcity/module-sdk';
import { APPROVAL, type VongDoiPhieu } from '@ketoan/ledger-port/approval';
import type { Tx } from './promo.js';

/** Mã loại chứng từ ở tệp quyền (pos.json · nhóm promo · vongDoi). */
export const LOAI_KM = 'pos.promo';

/** Vết của một bản nháp từ nhật ký: gửi duyệt = 'trinh', sửa = 'sua', khâu đã làm = mã khâu. */
async function vetNhap(tx: Tx, id: string) {
  const rows = (await sql<{ action: string; note: string | null; actor_name: string | null; at: Date }>`
    SELECT action, note, actor_name, at FROM mod_pos.promo_draft_log WHERE draft_id = ${id}::uuid ORDER BY at, id`.execute(tx)).rows;
  return rows.flatMap((r) => {
    const buoc = r.action === 'submit' ? 'trinh' : r.action === 'update' || r.action === 'reject' ? 'sua' : r.action === 'approve' ? (/^khau:([a-z0-9][a-z0-9-]*)/.exec(r.note ?? '')?.[1] ?? '') : '';
    return buoc ? [{ buoc, by: r.actor_name ?? '', at: r.at.toISOString() }] : [];
  });
}

export async function vongDoiKm(tx: Tx, ctx: ActionContext, r: { draft_id: string; branch_codes: string[] | null }): Promise<VongDoiPhieu> {
  const cn = r.branch_codes?.length === 1 ? r.branch_codes[0] : null;
  return ctx.port(APPROVAL).vongDoi(LOAI_KM, { amount: 0, branchCode: cn, vet: await vetNhap(tx, r.draft_id) });
}

/**
 * Trước Duyệt cuối: còn khâu đang chờ ⇒ trả khâu đó để lần bấm này chỉ làm khâu (người gọi ghi nhật ký approve, ghi chú `khau:<mã>`); hết khâu ⇒ null (Duyệt cuối).
 * Có khâu mà bản nháp chưa gửi duyệt ⇒ báo gửi duyệt trước.
 */
export async function khauKmDangCho(tx: Tx, ctx: ActionContext, r: { draft_id: string; policy_key: string; status: string; branch_codes: string[] | null }) {
  const v = await vongDoiKm(tx, ctx, r);
  if (!v.khau.length) return null;
  if (r.status !== 'pending' || !v.dangTrinh) throw Errors.conflict(`Chương trình ${r.policy_key} còn khâu "${v.khau[0]!.label}" — bấm Gửi duyệt trước`, { reason: 'POS_PROMO_DRAFT_STATE', status: r.status });
  if (!v.dangCho) return null;
  if (!ctx.can(v.dangCho.permission as `${string}:${string}`)) throw Errors.forbidden(`Khâu "${v.dangCho.label}" cần quyền ${v.dangCho.permission} — bạn chưa được giao`);
  return v.dangCho;
}
