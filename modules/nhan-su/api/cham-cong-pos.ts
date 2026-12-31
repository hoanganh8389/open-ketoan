/**
 * Chấm công POS (NT-NS-018, PHASE-044 B12): nhận lượt chấm từ cầu nối open-ketoan-bridge, ghép hồ sơ, cho nhân sự xem gần như ngay.
 * - Tài khoản WordPress là gốc tài khoản (bizcity_identity@1): lượt mang wp:<ID>. Ghép theo employees.wp_sub; chưa có thì email của tài khoản
 *   WordPress trùng email đăng nhập của hồ sơ → tự gắn; còn lại "Chưa ghép", nhân sự ghép tay một lần.
 * - open-ketoan là gốc bảng công: nhận lượt không đụng timesheet_days, không tạo bút toán.
 * - Chỉ khoá API (cầu nối) được gửi lượt; người dùng đăng nhập không gửi được dù có quyền ghi chứng từ.
 */
// [2026-12-24 10:30 AM khanhtd] PHASE-044 — B12 / NT-NS-018: nhận lượt chấm POS, danh sách, ghép tay (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { P, assertBranch, oneBlock, scopeOf } from './service.js';
import { getEmployee } from './store.js';
import {
  employeesBySub, knownBranches, linkPunches, listPunches, punchOfSub, setWpSub, toPunch, unmatchedByEmail, upsertPunch, type PunchIn,
} from './store-ccpos.js';
import { otWarnHours } from './cai-dat.js';
import { overOtWarn } from './domain/cham-cong.js';

/** Số lượt tối đa một lần gửi (hợp đồng §9.3). */
export const MAX_BATCH = 500;

/** Nhận một lô lượt chấm. Mỗi lượt idempotent theo (site, recordId); bản cũ hơn bản đang lưu bị bỏ qua. Chi nhánh lạ → cả lô bị từ chối. */
export async function nhanLuotCham(ctx: ActionContext, i: { punches: PunchIn[] }) {
  if (ctx.actor.kind !== 'apikey') throw Errors.forbidden('Lượt chấm công chỉ nhận từ cầu nối POS (khoá API), không nhập từ phiên đăng nhập');
  const seen = new Set<string>();
  for (const p of i.punches) {
    const k = `${p.site}#${p.recordId}`;
    if (seen.has(k)) throw oneBlock('punches', 'NS_CCPOS_DUP', `Lượt ${p.recordId} của site ${p.site} lặp trong cùng một lô`);
    seen.add(k);
    if (p.checkInAt && p.checkOutAt && p.checkOutAt < p.checkInAt) throw oneBlock('punches', 'NS_CCPOS_TIME', `Lượt ${p.recordId}: giờ ra trước giờ vào`);
  }
  return ctx.data.module(async (tx) => {
    const branches = [...new Set(i.punches.map((p) => p.branchCode))];
    const known = await knownBranches(tx, branches);
    const bad = branches.filter((b) => !known.has(b));
    if (bad.length) throw oneBlock('punches', 'NS_CCPOS_BRANCH', `Chi nhánh ${bad.join(', ')} chưa có ở danh mục chi nhánh — đồng bộ chi nhánh từ cầu nối trước`);
    for (const b of branches) assertBranch(ctx, b);

    const subs = [...new Set(i.punches.map((p) => p.wpSub))];
    const bySub = await employeesBySub(tx, subs);
    const emailOf = new Map<string, string>();
    for (const p of i.punches) if (!bySub.has(p.wpSub) && p.email) emailOf.set(p.wpSub, p.email.toLowerCase());
    const byEmail = await unmatchedByEmail(tx, [...new Set(emailOf.values())]);
    let autoLinked = 0;
    for (const [sub, email] of emailOf) {
      const emp = byEmail.get(email);
      if (emp && (await setWpSub(tx, emp, sub, ctx.actor.id))) {
        bySub.set(sub, emp);
        byEmail.delete(email);
        autoLinked++;
      }
    }

    const count = { create: 0, update: 0, stale: 0 };
    for (const p of i.punches) count[await upsertPunch(tx, ctx.tenant.id, p, bySub.get(p.wpSub) ?? null, ctx.actor.id)]++;
    for (const [sub, emp] of bySub) await linkPunches(tx, sub, emp);
    const unmatched = subs.filter((s) => !bySub.has(s)).length;
    return { received: i.punches.length, created: count.create, updated: count.update, skippedOlder: count.stale, autoLinked, unmatchedPeople: unmatched };
  });
}

export async function dsLuotCham(ctx: ActionContext, i: { from: string; to: string; branchCodes?: string[]; unmatched?: boolean; employeeId?: string; limit?: number }) {
  if (i.to < i.from) throw oneBlock('to', 'NS_CCPOS_RANGE', 'Đến ngày phải sau từ ngày');
  const branches = scopeOf(ctx, i.branchCodes?.length ? i.branchCodes : null);
  const warn = await otWarnHours(ctx); // [2026-12-29 02:10 PM khanhtd] PHASE-044 — mốc cảnh báo giờ làm thêm / tháng (NSU09) (đóng góp)
  return ctx.data.module(async (tx) => {
    const rows = await listPunches(tx, { from: i.from, to: i.to, branches, unmatched: !!i.unmatched, employeeId: i.employeeId ?? null, limit: i.limit ?? 500 });
    const items = rows.map((r) => { const x = toPunch(r); return { ...x, otOver: overOtWarn(x.monthOtHours, warn) }; });
    return { items, count: items.length, unmatched: items.filter((x) => !x.employeeId && !x.deleted).length, otWarnHours: warn, at: new Date().toISOString() };
  });
}

/** Ghép tay danh tính WordPress của lượt chấm với hồ sơ; mọi lượt chưa ghép của danh tính đó gắn vào hồ sơ. */
export async function ghepLuotCham(ctx: ActionContext, i: { wpSub: string; employeeId: string }) {
  if (!ctx.can(P.nvSua)) throw Errors.forbidden('Ghép lượt chấm công với hồ sơ cần quyền sửa hồ sơ nhân viên');
  return ctx.data.module(async (tx) => {
    const emp = await getEmployee(tx, i.employeeId, true);
    if (!emp) throw Errors.notFound(`hồ sơ nhân viên ${i.employeeId}`);
    assertBranch(ctx, emp.branch_code);
    if (!(await punchOfSub(tx, i.wpSub))) throw Errors.notFound(`lượt chấm của tài khoản ${i.wpSub}`);
    if (!(await setWpSub(tx, emp.id, i.wpSub, ctx.actor.id))) {
      throw oneBlock('employeeId', 'NS_CCPOS_LINKED', `Hồ sơ ${emp.code} đã ghép tài khoản WordPress khác, hoặc tài khoản này đã ghép hồ sơ khác`);
    }
    const linked = await linkPunches(tx, i.wpSub, emp.id);
    return { employeeId: emp.id, employeeCode: emp.code, wpSub: i.wpSub, linked };
  });
}
