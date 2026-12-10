/**
 * Danh sách nhân viên máy bán được tặng quà / giảm ngoài chương trình khuyến mại (phiếu NT-BH-087 C1–C3): đọc / lưu mod_pos.manual_promo_staff,
 * người dùng chọn được = tài khoản đã dùng máy bán (đã lập đơn / phiếu trả / mở ca ở module — chỉ dữ liệu của module; module không đọc bảng
 * người dùng của Core nên chưa có email). Luật thuần ở domain/manual-promo.ts.
 */
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: đọc / lưu danh sách nhân viên quà tay / giảm tay (đóng góp)
import { Errors, sql, type ActionContext } from '@bizcity/module-sdk';
import { mergeCandidates, normalizeUserIds, unknownUserIds, type Candidate, type StaffRow } from './domain/manual-promo.js';
import type { Tx } from './promo.js';

/**
 * Người đang gửi được quà tay / giảm tay không (C3 — máy chủ kiểm lại khi nhận đơn): có tên trong danh sách, hoặc BH17 bật
 * "Mọi nhân viên máy bán được tặng quà / giảm ngoài CTKM" (NT-BH-106, chốt 09/12 — vẫn bắt lý do, vẫn lên báo cáo kiểm soát).
 */
// [2026-12-09 Võ Hoàng] NGHIEM-THU — NT-BH-106: công tắc quà tay / giảm tay cho mọi nhân viên máy bán (đóng góp)
// `all` = giá trị công tắc, đọc NGOÀI giao dịch của module (posSettings) — trong giao dịch module không đọc được cài đặt tenant.
export async function hasManualRight(tx: Tx, userId: string, all: boolean): Promise<boolean> {
  if (all) return true;
  return (await sql<{ n: number }>`SELECT 1 AS n FROM mod_pos.manual_promo_staff WHERE user_id = ${userId}`.execute(tx)).rows.length > 0;
}

/** Người dùng máy bán: người lập đơn / phiếu trả, người mở ca (định danh + tên ảnh chụp mới nhất). */
export async function candidatesOf(tx: Tx): Promise<Candidate[]> {
  const rows = (await sql<{ user_id: string; name: string | null; at: string | null }>`
    SELECT created_by AS user_id, cashier_name AS name, max(created_at)::text AS at FROM mod_pos.orders GROUP BY created_by, cashier_name
    UNION ALL
    SELECT created_by, cashier_name, max(created_at)::text FROM mod_pos.returns GROUP BY created_by, cashier_name
    UNION ALL
    SELECT opened_by, opened_by_name, max(opened_at)::text FROM mod_pos.shifts GROUP BY opened_by, opened_by_name`.execute(tx)).rows;
  return mergeCandidates(rows.map((r) => ({ userId: r.user_id, name: r.name, at: r.at })));
}

type StaffDb = { user_id: string; user_name: string | null; granted_by: string; granted_by_name: string | null; granted_at: Date };

/** Danh sách hiện tại + người chọn được (C2: ai có pos:promo-control xem; sửa cần pos:manual-promo-grant). */
export async function staffView(tx: Tx): Promise<{ staff: StaffRow[]; candidates: Candidate[] }> {
  const candidates = await candidatesOf(tx);
  const names = new Map(candidates.map((c) => [c.userId, c.name]));
  const rows = (await sql<StaffDb>`
    SELECT user_id, user_name, granted_by, granted_by_name, granted_at FROM mod_pos.manual_promo_staff ORDER BY granted_at, user_id`.execute(tx)).rows;
  const staff = rows.map((r) => ({
    userId: r.user_id, name: names.get(r.user_id) || r.user_name || r.user_id, email: null,
    grantedAt: new Date(r.granted_at).toISOString(), grantedBy: r.granted_by_name || r.granted_by,
  }));
  return { staff, candidates };
}

/**
 * Lưu cả danh sách (thay danh sách cũ): người còn giữ giữ nguyên lúc chọn / người chọn; người mới ghi người chọn là người lưu.
 * Mã không thuộc người dùng máy bán (và không có sẵn trong danh sách) → lỗi kiểm dữ liệu.
 */
export async function saveStaff(tx: Tx, ctx: Pick<ActionContext, 'tenant' | 'actor'>, ids0: readonly string[]) {
  const ids = normalizeUserIds(ids0);
  const view = await staffView(tx);
  const known = new Set([...view.candidates.map((c) => c.userId), ...view.staff.map((s) => s.userId)]);
  const bad = unknownUserIds(ids, known);
  if (bad.length) {
    throw Errors.validation(`Không phải tài khoản đã dùng máy bán: ${bad.join(', ')} — chọn trong danh sách người dùng máy bán`, { field: 'userIds', items: bad });
  }
  const keep = new Set(ids);
  const removed = view.staff.filter((s) => !keep.has(s.userId)).map((s) => s.userId);
  if (removed.length) await sql`DELETE FROM mod_pos.manual_promo_staff WHERE user_id IN (${sql.join(removed)})`.execute(tx);
  const have = new Set(view.staff.map((s) => s.userId));
  const names = new Map(view.candidates.map((c) => [c.userId, c.name]));
  const added = ids.filter((id) => !have.has(id));
  for (const id of added) {
    await sql`INSERT INTO mod_pos.manual_promo_staff (tenant_id, user_id, user_name, granted_by, granted_by_name)
      VALUES (${ctx.tenant.id}, ${id}, ${names.get(id) || null}, ${ctx.actor.id}, ${ctx.actor.name || null})`.execute(tx);
  }
  return { ...(await staffView(tx)), added, removed };
}
