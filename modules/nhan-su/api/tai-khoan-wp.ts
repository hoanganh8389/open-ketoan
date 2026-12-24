/**
 * Tài khoản WordPress (POS) tạo từ hồ sơ (PHASE-044 B12 §9.4b, NT-NS-018). Tài khoản WordPress là gốc; open-ketoan chỉ ghi yêu cầu, cầu nối kéo về,
 * làm ở WordPress rồi báo lại (P-0 ý 4: open-ketoan không gọi vào WordPress, tắt kế toán thì POS vẫn chạy).
 *
 * - Chỉ khi đơn vị chọn "Tài khoản nhân viên tạo ở: WordPress (POS)" (NSU09, `bizcity.nhan_su.account_source`).
 * - Gửi yêu cầu: người có quyền phân quyền (users:write), như cấp tài khoản ERP (NT-NS-017).
 *   · tao: chưa có tài khoản POS → sinh mật khẩu tạm (hiện một lần), lưu bản băm WordPress; đã có → chỉ cập nhật vai / cửa hàng, không đổi mật khẩu.
 *   · dat-lai: mật khẩu tạm mới cho tài khoản đã có. · khoa: khoá trên POS (bỏ vai ở mọi cửa hàng của đơn vị, đăng xuất), không xoá.
 *   Nơi làm việc là vùng → mở ra mọi cửa hàng bên dưới theo cây đơn vị. Cầu nối bắt nhân viên đổi mật khẩu ở lần đăng nhập đầu.
 * - Kéo / báo kết quả: chỉ khoá API của cầu nối (phiên đăng nhập bị chặn). Báo xong thì bản băm bị xoá, hồ sơ gắn `wp:<ID>`, lượt chấm cũ tự ghép.
 */
// [2026-12-24 01:35 PM khanhtd] PHASE-044 — B12 (S044-38): tạo / đặt lại mật khẩu / khoá tài khoản POS từ hồ sơ qua cầu nối (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { KEY } from './cai-dat.js';
import { USERS_WRITE } from './chuc-vu.js';
import { tempPassword, wpHash } from './domain/mat-khau-wp.js';
import { assertBranch, oneBlock } from './service.js';
import { getEmployee, toEmployee } from './store.js';
import { positionById, setLocked } from './store-cv.js';
import { linkPunches, setWpSub } from './store-ccpos.js';
import { branchTree, closeRequest, lastRequestOf, pendingRequests, queueRequest, requestById, setWpState, type WpKind, type WpRequestRow } from './store-wp.js';

export type AccountSource = 'local' | 'wordpress';
export async function accountSource(ctx: ActionContext): Promise<AccountSource> {
  return (await ctx.settings.get<unknown>(KEY.accountSource)) === 'wordpress' ? 'wordpress' : 'local';
}

/** Mã nơi làm việc + mọi mã con cháu theo cây đơn vị (vùng → cửa hàng). Chỉ mã đang có ở danh mục. */
export function expandScope(tree: readonly { code: string; parent: string | null }[], codes: readonly string[]): string[] {
  const known = new Set(tree.map((b) => b.code));
  const kids = new Map<string, string[]>();
  for (const b of tree) if (b.parent) kids.set(b.parent, [...(kids.get(b.parent) ?? []), b.code]);
  const out = new Set<string>();
  const stack = codes.filter((c) => known.has(c));
  while (stack.length) {
    const c = stack.pop()!;
    if (out.has(c)) continue;
    out.add(c);
    stack.push(...(kids.get(c) ?? []));
  }
  return [...out].sort();
}

const publicRequest = (r: Omit<WpRequestRow, 'pass_hash'> | null) => r && ({
  id: r.id, kind: r.kind, status: r.status, branchCodes: r.branch_codes, posRole: r.pos_role, resultSub: r.result_sub, existed: r.existed,
  errorCode: r.error_code, createdBy: r.created_by, createdAt: new Date(r.created_at).toISOString(), doneAt: r.done_at ? new Date(r.done_at).toISOString() : null,
});

export type WpAsk = { id: string; version: number; kind: 'tao' | 'dat-lai' | 'khoa' };

export async function yeuCauTaiKhoanWp(ctx: ActionContext, i: WpAsk) {
  if (!ctx.can(USERS_WRITE)) throw Errors.forbidden('Tạo / khoá tài khoản POS cần quyền phân quyền (users:write)');
  if ((await accountSource(ctx)) !== 'wordpress') {
    throw Errors.conflict('Đơn vị chưa chọn tạo tài khoản nhân viên ở WordPress (POS) — đổi ở Cài đặt nhân sự – lương (NSU09)', { cause: 'NS_TKWP_OFF' });
  }
  return ctx.data.module(async (tx) => {
    const cur = await getEmployee(tx, i.id, true);
    if (!cur) throw Errors.notFound(`hồ sơ nhân viên ${i.id}`);
    assertBranch(ctx, cur.branch_code);
    if (i.version !== cur.row_version) throw Errors.conflict(`Hồ sơ ${cur.code} vừa được người khác sửa — tải lại rồi làm tiếp`, { cause: 'version' });
    if (!cur.login_email) throw oneBlock('loginEmail', 'NS_TKWP_EMAIL', `Hồ sơ ${cur.code} chưa có email đăng nhập — nhập email ở khối Tài khoản trước`);
    const leaving = cur.account_state === 'revoke' || cur.account_state === 'locked' || !cur.is_active;
    let kind: WpKind;
    let password: string | null = null;
    let posRole: string | null = null;
    let codes: string[] = [];
    const tree = await branchTree(tx);
    if (i.kind === 'khoa') {
      if (!cur.wp_sub) throw Errors.conflict(`Hồ sơ ${cur.code} chưa có tài khoản POS để khoá`, { cause: 'NS_TKWP_NONE' });
      kind = 'lock';
    } else {
      if (leaving) throw oneBlock('positionId', 'NS_TK_LEAVING', `Hồ sơ ${cur.code} đã nghỉ việc / ngừng dùng — dùng lại hồ sơ rồi mới tạo, cập nhật tài khoản POS`);
      const pos = cur.position_id ? await positionById(tx, cur.position_id) : null;
      if (!pos || !pos.is_active) throw oneBlock('positionId', 'NS_TKWP_POSITION', `Hồ sơ ${cur.code} chưa có chức vụ đang dùng — chọn chức vụ để biết vai trò trên POS`);
      codes = expandScope(tree, cur.scope_codes ?? []);
      if (!codes.length) throw oneBlock('scopeCodes', 'NS_TKWP_SCOPE', `Hồ sơ ${cur.code} chưa có nơi làm việc — chọn cửa hàng / vùng để biết site POS nào`);
      posRole = pos.pos_role;
      if (i.kind === 'dat-lai') {
        if (!cur.wp_sub) throw Errors.conflict(`Hồ sơ ${cur.code} chưa có tài khoản POS — bấm Tạo tài khoản POS`, { cause: 'NS_TKWP_NONE' });
        kind = 'reset';
        password = tempPassword();
      } else {
        kind = 'sync';
        if (!cur.wp_sub) password = tempPassword();
      }
    }
    const requestId = await queueRequest(tx, ctx.tenant.id, {
      employeeId: cur.id, kind, email: cur.login_email.toLowerCase(), fullName: cur.full_name, wpSub: cur.wp_sub, posRole,
      branchCodes: codes, tenantBranches: tree.map((b) => b.code).sort(), passHash: password ? wpHash(password) : null,
    }, ctx.actor.id);
    await setWpState(tx, cur.id, 'queued', null);
    return { employee: toEmployee((await getEmployee(tx, cur.id))!), request: publicRequest(await requestById(tx, requestId)), temporaryPassword: password };
  });
}

/** Trạng thái tài khoản POS của hồ sơ + yêu cầu gần nhất (không có bản băm). */
export async function trangThaiTaiKhoanWp(ctx: ActionContext, id: string) {
  const source = await accountSource(ctx);
  return ctx.data.module(async (tx) => {
    const cur = await getEmployee(tx, id);
    if (!cur) throw Errors.notFound(`hồ sơ nhân viên ${id}`);
    assertBranch(ctx, cur.branch_code);
    return { source, state: cur.wp_account_state, error: cur.wp_account_error, wpSub: cur.wp_sub, request: publicRequest(await lastRequestOf(tx, cur.id)) };
  });
}

function bridgeOnly(ctx: ActionContext) {
  if (ctx.actor.kind !== 'apikey') throw Errors.forbidden('Chỉ cầu nối POS (khoá API) kéo / báo yêu cầu tài khoản POS');
}

/** Cầu nối kéo yêu cầu đang chờ (kèm bản băm mật khẩu tạm). */
export async function keoYeuCauWp(ctx: ActionContext, i: { limit?: number }) {
  bridgeOnly(ctx);
  return ctx.data.module(async (tx) => ({
    items: (await pendingRequests(tx, Math.min(Math.max(i.limit ?? 50, 1), 200))).map((r) => ({
      id: r.id, kind: r.kind, email: r.email, fullName: r.full_name, wpSub: r.wp_sub, posRole: r.pos_role, branchCodes: r.branch_codes,
      tenantBranches: r.tenant_branches, passHash: r.pass_hash,
    })),
  }));
}

export type WpResult = { id: string; ok: boolean; wpSub?: string | null; existed?: boolean; error?: string | null };

/** Cầu nối báo kết quả. Gửi lặp: yêu cầu đã đóng thì bỏ qua. */
export async function baoKetQuaWp(ctx: ActionContext, i: { results: WpResult[] }) {
  bridgeOnly(ctx);
  return ctx.data.module(async (tx) => {
    const out = { done: 0, failed: 0, skipped: 0 };
    for (const x of i.results) {
      const req = await requestById(tx, x.id, true);
      if (!req || req.status !== 'pending') { out.skipped++; continue; }
      let ok = x.ok;
      let error = ok ? null : (x.error || 'WP_ERROR');
      const sub = x.wpSub ?? null;
      if (ok && !sub) { ok = false; error = 'WP_NO_SUB'; }
      if (ok && sub && req.wp_sub && req.wp_sub !== sub) { ok = false; error = 'WP_SUB_MISMATCH'; }
      if (ok && sub && !req.wp_sub && !(await setWpSub(tx, req.employee_id, sub, ctx.actor.id))) { ok = false; error = 'WP_SUB_TAKEN'; }
      await closeRequest(tx, req.id, { ok, resultSub: ok ? sub : null, existed: ok && !!x.existed, errorCode: error }, ctx.actor.id);
      if (ok) {
        if (sub) await linkPunches(tx, sub, req.employee_id);
        await setWpState(tx, req.employee_id, req.kind === 'lock' ? 'locked' : 'ready', null);
        // [2026-12-24 05:30 PM khanhtd] PHASE-044 — B12 §9.4b: nghỉ việc ở đơn vị dùng tài khoản POS — khoá POS xong mà hồ sơ không có người dùng của open-ketoan thì hồ sơ đã khoá (hết nhắc "chưa khoá", R34) (đóng góp)
        if (req.kind === 'lock') {
          const emp = await getEmployee(tx, req.employee_id, true);
          if (emp && emp.account_state === 'revoke' && !emp.user_id) await setLocked(tx, emp.id, emp.row_version, ctx.actor.id);
        }
        out.done++;
      } else {
        await setWpState(tx, req.employee_id, 'failed', error);
        out.failed++;
      }
    }
    return out;
  });
}
