/**
 * Đổi số tài khoản nhận lương (PHASE-044 G03, tài liệu nghiệp vụ lương §5.1 bước 2; phiếu NT-NS-001).
 *
 * - Sửa số tài khoản / ngân hàng ở hồ sơ đã có không ghi thẳng: tạo yêu cầu chờ duyệt, hồ sơ giữ số cũ (chi lương vẫn vào số cũ đã kiểm).
 * - Duyệt / từ chối / huỷ đi Workflow lõi (`vòng đời nhan-su.doi-stk ở modules/phan-quyen/permissions/nhan-su.json`): lõi chặn sai trạng thái, thiếu quyền, người gửi tự duyệt (NS_STK_SOD).
 * - Duyệt xong mới ghi số mới vào hồ sơ và đặt `bank_changed_on` = ngày duyệt (giờ Việt Nam); chi chuyển khoản bị chặn trong số ngày cài đặt.
 * - Mỗi nhân viên một yêu cầu chờ duyệt (NS_STK_PENDING); không xoá yêu cầu (ECP-13) — bảng là lịch sử đổi số tài khoản.
 */
// [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03 (S044-16): yêu cầu đổi số tài khoản, duyệt qua Workflow lõi, chặn chi chuyển khoản sau khi đổi (đóng góp)
import { Errors, sql, type ActionContext } from '@bizcity/module-sdk';
import { BANK_FLOW, planStep } from './quy-trinh.js';
import { assertBranch, oneBlock, scopeOf, vnToday } from './service.js';
import type { EmployeeRow, Tx } from './store.js';

export type BankChangeStatus = 'submitted' | 'approved' | 'rejected' | 'cancelled';

export type BankChangeRow = {
  id: string; employee_id: string; employee_code: string; employee_name: string; branch_code: string;
  old_account: string | null; old_bank: string | null; new_account: string | null; new_bank: string | null;
  status: BankChangeStatus; note: string; decided_reason: string | null; decided_by: string | null; decided_at: Date | null;
  created_by: string; created_at: Date; row_version: number;
};
const COLS = sql`b.id::text, b.employee_id::text, e.code AS employee_code, e.full_name AS employee_name, e.branch_code,
  b.old_account, b.old_bank, b.new_account, b.new_bank, b.status, b.note, b.decided_reason, b.decided_by, b.decided_at,
  b.created_by, b.created_at, b.row_version`;

export const toBankChange = (r: BankChangeRow) => ({
  id: r.id, employeeId: r.employee_id, employeeCode: r.employee_code, employeeName: r.employee_name, branchCode: r.branch_code,
  oldAccount: r.old_account, oldBank: r.old_bank, newAccount: r.new_account, newBank: r.new_bank, status: r.status,
  statusLabel: BANK_FLOW.label(r.status), note: r.note, decidedReason: r.decided_reason, decidedBy: r.decided_by,
  decidedAt: r.decided_at ? new Date(r.decided_at).toISOString() : null, createdBy: r.created_by, createdAt: new Date(r.created_at).toISOString(),
  version: r.row_version,
});

async function getChange(tx: Tx, id: string, lock = false): Promise<BankChangeRow | null> {
  return (await sql<BankChangeRow>`
    SELECT ${COLS} FROM mod_nhan_su.employee_bank_changes b JOIN mod_nhan_su.employees e ON e.id = b.employee_id
     WHERE b.id = ${id}::bigint ${lock ? sql`FOR UPDATE OF b` : sql``}`.execute(tx)).rows[0] ?? null;
}

/** Yêu cầu đang chờ duyệt của nhân viên (null = không có). */
export async function pendingChangeOf(tx: Tx, employeeId: string): Promise<BankChangeRow | null> {
  return (await sql<BankChangeRow>`
    SELECT ${COLS} FROM mod_nhan_su.employee_bank_changes b JOIN mod_nhan_su.employees e ON e.id = b.employee_id
     WHERE b.employee_id = ${employeeId}::bigint AND b.status = 'submitted'`.execute(tx)).rows[0] ?? null;
}

const same = (a: string | null, b: string | null) => (a ?? '') === (b ?? '');

/**
 * Gọi từ lưu hồ sơ (cùng giao dịch): số tài khoản / ngân hàng gửi lên khác hồ sơ → tạo yêu cầu đổi, trả yêu cầu; không khác → null.
 * Đã có yêu cầu chờ duyệt → chặn (huỷ hoặc duyệt yêu cầu cũ trước).
 */
export async function requestBankChange(tx: Tx, tenantId: string, cur: EmployeeRow, want: { account: string | null; bank: string | null }, actor: string) {
  if (same(cur.bank_account, want.account) && same(cur.bank_name, want.bank)) return null;
  const open = await pendingChangeOf(tx, cur.id);
  if (open) {
    throw oneBlock('bankAccount', 'NS_STK_PENDING', `Hồ sơ ${cur.code} đang có yêu cầu đổi số tài khoản chờ duyệt — duyệt hoặc huỷ yêu cầu đó trước`);
  }
  const id = (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.employee_bank_changes (tenant_id, employee_id, old_account, old_bank, new_account, new_bank, created_by)
    VALUES (${tenantId}, ${cur.id}::bigint, ${cur.bank_account}, ${cur.bank_name}, ${want.account}, ${want.bank}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
  return toBankChange((await getChange(tx, id))!);
}

export async function dsDoiStk(ctx: ActionContext, i: { status?: BankChangeStatus; employeeId?: string; branchCodes?: string }) {
  const asked = i.branchCodes ? i.branchCodes.split(',').map((s) => s.trim()).filter(Boolean) : null;
  return ctx.data.module(async (tx) => {
    const branches = scopeOf(ctx, asked);
    if (branches && !branches.length) return { items: [], count: 0 };
    const rows = (await sql<BankChangeRow>`
      SELECT ${COLS} FROM mod_nhan_su.employee_bank_changes b JOIN mod_nhan_su.employees e ON e.id = b.employee_id
       WHERE ${branches ? sql`e.branch_code = ANY(${[...branches]})` : sql`true`}
         AND ${i.status ? sql`b.status = ${i.status}` : sql`true`}
         AND ${i.employeeId ? sql`b.employee_id = ${i.employeeId}::bigint` : sql`true`}
       ORDER BY b.created_at DESC, b.id DESC LIMIT 1000`.execute(tx)).rows;
    const items = rows.map(toBankChange);
    return { items, count: items.length };
  });
}

type VerbIn = { id: string; version: number; reason?: string };

/** Đọc + khoá yêu cầu; lõi quyết định chuyển (trạng thái, quyền, tách nhiệm NS_STK_SOD); rồi kiểm phiên bản. */
async function lockChange(ctx: ActionContext, tx: Tx, i: VerbIn, verb: 'duyet' | 'tu-choi' | 'huy'): Promise<BankChangeRow> {
  const r = await getChange(tx, i.id, true);
  if (!r) throw Errors.notFound(`yêu cầu đổi số tài khoản ${i.id}`);
  assertBranch(ctx, r.branch_code);
  planStep(ctx, BANK_FLOW, verb, { id: r.id, status: r.status, createdBy: r.created_by }, { subject: `Yêu cầu đổi số tài khoản của ${r.employee_code}`, reason: i.reason, sodCode: 'NS_STK_SOD' });
  if (r.row_version !== i.version) throw Errors.conflict(`Yêu cầu đổi số tài khoản của ${r.employee_code} vừa được người khác sửa — tải lại`, { cause: 'version' });
  return r;
}

async function decide(tx: Tx, id: string, to: BankChangeStatus, reason: string | null, actor: string) {
  await sql`
    UPDATE mod_nhan_su.employee_bank_changes SET status = ${to}, decided_reason = ${reason}, decided_by = ${actor}, decided_at = now(),
           row_version = row_version + 1
     WHERE id = ${id}::bigint AND status = 'submitted'`.execute(tx);
}

/** Duyệt: ghi số mới vào hồ sơ, ngày áp = hôm nay (giờ Việt Nam); tăng phiên bản hồ sơ để màn đang mở tải lại. */
export async function duyetDoiStk(ctx: ActionContext, i: VerbIn) {
  return ctx.data.module(async (tx) => {
    const r = await lockChange(ctx, tx, i, 'duyet');
    await decide(tx, r.id, 'approved', i.reason?.trim() || null, ctx.actor.id);
    await sql`
      UPDATE mod_nhan_su.employees SET bank_account = ${r.new_account}, bank_name = ${r.new_bank}, bank_changed_on = ${vnToday()}::date,
             row_version = row_version + 1, updated_by = ${ctx.actor.id}, updated_at = now()
       WHERE id = ${r.employee_id}::bigint`.execute(tx);
    return toBankChange((await getChange(tx, r.id))!);
  });
}

export async function tuChoiDoiStk(ctx: ActionContext, i: VerbIn & { reason: string }) {
  return ctx.data.module(async (tx) => {
    const r = await lockChange(ctx, tx, i, 'tu-choi');
    await decide(tx, r.id, 'rejected', i.reason.trim(), ctx.actor.id);
    return toBankChange((await getChange(tx, r.id))!);
  });
}

export async function huyDoiStk(ctx: ActionContext, i: VerbIn & { reason: string }) {
  return ctx.data.module(async (tx) => {
    const r = await lockChange(ctx, tx, i, 'huy');
    await decide(tx, r.id, 'cancelled', i.reason.trim(), ctx.actor.id);
    return toBankChange((await getChange(tx, r.id))!);
  });
}

/** Chi nhánh của yêu cầu cho `branchOf`. */
export async function branchOfBankChange(tx: Tx, id: string): Promise<string | undefined> {
  return (await getChange(tx, id))?.branch_code;
}
