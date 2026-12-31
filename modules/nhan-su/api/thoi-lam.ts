/**
 * Tài khoản của hồ sơ khi thôi làm / dùng lại (NT-NS-017). Gọi trong giao dịch của lệnh duyệt nghỉ việc, ngừng / dùng lại hồ sơ.
 * Module không gọi lệnh của lõi: chỉ đặt trạng thái chờ khoá; người có users:write thu hồi vai, khoá người dùng ở màn rồi ghi kết quả.
 * Mã nhân viên và người dùng đã gắn (user_id) không bao giờ bị xoá hay gỡ — dùng để truy vết.
 */
// [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: nghỉ việc / ngừng dùng hồ sơ thì chờ thu hồi vai và khoá người dùng (đóng góp)
import { exitState, reopenState } from './domain/chuc-vu.js';
import { getEmployee, type Tx } from './store.js';
import { setExitState } from './store-cv.js';

/**
 * Hồ sơ thôi làm (duyệt nghỉ việc, ngừng dùng hồ sơ): có người dùng → chờ thu hồi vai và khoá từ `revokeFrom`; chưa có → bỏ email nháp khỏi
 * hàng chờ cấp. Chạy trong giao dịch của lệnh gọi.
 */
export async function khiThoiLam(tx: Tx, employeeId: string, revokeFrom: string, actor: string) {
  const cur = await getEmployee(tx, employeeId, true);
  if (!cur) return;
  // [2026-12-24 05:45 PM khanhtd] PHASE-044 — B12 §9.4b: tính cả tài khoản POS của hồ sơ (đóng góp)
  const state = exitState({ userId: cur.user_id, state: cur.account_state, wpSub: cur.wp_sub, wpState: cur.wp_account_state });
  if (state === cur.account_state && (state !== 'revoke' || (cur.account_revoke_from && cur.account_revoke_from <= revokeFrom))) return;
  await setExitState(tx, cur.id, state, state === 'revoke' ? revokeFrom : null, actor);
}

/** Dùng lại hồ sơ đã ngừng: đã khoá → chờ cấp lại (mở khoá người dùng cũ, gán vai theo chức vụ); chưa kịp khoá → tính lại trạng thái. */
export async function khiDungLai(tx: Tx, employeeId: string, actor: string) {
  const cur = await getEmployee(tx, employeeId, true);
  if (!cur || (cur.account_state !== 'revoke' && cur.account_state !== 'locked')) return;
  const state = reopenState({ state: cur.account_state, loginEmail: cur.login_email, userId: cur.user_id, roleKey: cur.position_role, scopeCodes: cur.scope_codes, accountRole: cur.account_role, accountScope: cur.account_scope });
  await setExitState(tx, cur.id, state, null, actor);
}

