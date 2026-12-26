// @bizcity-layer P permissions
// [2026-12-26 12:39 PM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt sửa tệp khung: không gian làm việc (thu hẹp quyền), việc theo khâu duyệt vào hàng việc, phạm vi bàn làm việc gọn (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-24 01:50 AM Johnny Chu - Chu Hoàng Anh] KHUNG-ERP — duyệt tệp khung phân quyền BL-25 bàn làm việc theo vai (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-23 09:30 PM Nguyễn Văn Thủy] BL-25 — bàn làm việc theo vai (W01, W05): việc gom theo ghế (FR64), số của phạm vi + độ đủ (FR65), mẫu bàn theo vai có phiên bản (FR77), mẫu không cấp quyền (FR78), cá nhân ẩn khối trừ hai khối bắt buộc (FR79) (đóng góp)
/**
 * ============================================================================================================================
 * BÀN LÀM VIỆC THEO VAI — lớp mỏng trên Workspace Framework của lõi (không có máy riêng)
 * ----------------------------------------------------------------------------------------------------------------------------
 *   GET /api/v1/ban-lam-viec?seat=        = GET /api/v1/workspace của lõi (ghế, khung bàn, quyền từng khối) rồi áp mẫu bàn của vai + khối cá nhân ẩn
 *   GET /api/v1/ban-lam-viec/viec         Việc của tôi ở MỌI ghế, gom theo ghế; việc của ghế khác kèm `switchTo` (đổi ghế ở lõi rồi mở) — FR64
 *   GET /api/v1/ban-lam-viec/pham-vi      chi nhánh của ghế được xem số (reports:read tại ghế) + số cửa hàng chưa gửi ca
 *   GET /api/v1/ban-lam-viec/so-pham-vi   bốn số M01 (tiền, hàng, hàng đi đường, nội bộ) của nơi ghế phụ trách + số cửa hàng chưa gửi — FR65
 *   GET /api/v1/ban-lam-viec/mau?role=    mẫu bàn của một vai: khối, bật / tắt, vai có quyền không, phiên bản, ai sửa lúc nào — FR77
 *   PUT /api/v1/ban-lam-viec/mau          lưu mẫu (settings:write — kế toán trưởng): khối vai không có quyền ⇒ 403 nêu quyền thiếu (FR78); thiếu khối bắt buộc ⇒ 400
 *   PUT /api/v1/ban-lam-viec/an           khối tôi ẩn khỏi bàn của tôi; ẩn khối bắt buộc ⇒ 400 (FR79)
 * Lưu: mẫu bàn ở cài đặt đơn vị (setting_values, khoá bizcity.desk.role_layouts — mỗi lần lưu là một phiên bản của lõi, ghi người + giờ);
 *      khối ẩn ở tuỳ chọn cá nhân (user-meta ketoan.desk.hidden). Không bảng mới.
 * Mẫu không cấp quyền: khi đọc, khối vẫn qua cổng quyền của lõi theo ghế (khối forbidden không có mặt) — vai bị bớt quyền sau khi lập mẫu thì khối tự mất.
 * ============================================================================================================================
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { sql } from 'kysely';
import { z } from 'zod';
import { callAction, defineAction, type AnyActionDef } from '@bizcity/platform/core/actions';
import { AppError, Errors } from '@bizcity/platform/core/errors';
import { getSetting, registerCoreSetting, setSetting } from '@bizcity/platform/core/settings';
import { registerUserMetaKeys } from '@bizcity/platform/core/user-meta';
import { impliersOf, requirePermission, type Permission } from '@bizcity/platform/core/auth';
import { ok } from '@bizcity/platform/core/http';
import { openWorkspace, requireSeatOf, seatScope, seatWhere } from '@bizcity/platform/core/workspace/seats';
import { WORKSPACE_SEAT_KEY, workspaceOpenAction, workspacePreviewAction } from '@bizcity/platform/entity/workspace';
import type { Db } from '../../db/client.js';
import { openTasks, seatOf, seatOfAuth, tasksOf } from '../system/queue.routes.js';
import { DESK_BLOCKS, deskForRoleCode, MONEY_BLOCKS, REQUIRED_BLOCKS } from './desks.js';
import { khongGianCua } from './quyen-chi-nhanh.js'; // [2026-12-26 11:54 AM Nguyễn Văn Thủy] HT12-CHUAN (đóng góp)

const tags = ['Bàn làm việc'];
const REQUIRED: readonly string[] = REQUIRED_BLOCKS;
const MONEY: readonly string[] = MONEY_BLOCKS;

// ─── Nơi lưu ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const LAYOUT_KEY = 'bizcity.desk.role_layouts';
registerCoreSetting({
  key: LAYOUT_KEY, label: 'Mẫu bàn làm việc theo vai (khối, thứ tự, phiên bản)', owner: 'core', class: 'C', scopes: ['tenant'],
  storage: 'setting_values', valueType: 'string', default: JSON.stringify(''), permission: 'settings:write',
});
export const HIDDEN_KEY = 'ketoan.desk.hidden';
registerUserMetaKeys('ketoan', [{ key: HIDDEN_KEY, label: 'Khối tôi ẩn khỏi bàn làm việc', type: 'string[]' }]);

interface Layout { blocks: string[]; version: number; by: string; at: string }
type Layouts = Record<string, Layout>;

async function readLayouts(tx: Db, tenantId: string): Promise<Layouts> {
  const raw = (await getSetting(tx, tenantId, LAYOUT_KEY)).value;
  try {
    const v = typeof raw === 'string' && raw ? JSON.parse(raw) as Layouts : {};
    return v && typeof v === 'object' ? v : {};
  } catch { return {}; } // nuot-loi: giá trị hỏng — coi như chưa có mẫu, lần lưu sau ghi lại
}
async function readHidden(get: (k: string) => Promise<unknown>): Promise<string[]> {
  const v = await get(HIDDEN_KEY);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !REQUIRED.includes(x)) : [];
}

type Ctx = Parameters<typeof workspaceOpenAction.handler>[0];
const tx = (ctx: Ctx) => ctx.data.tx as unknown as Db;

/** Khai bàn cho vai của đơn vị mà người này đang giữ (mã vai do đơn vị đặt). */
async function desksOfMine(ctx: Ctx) {
  const ws = await openWorkspace(ctx.data.tx, ctx.legacyAuth, {});
  for (const s of ws.seats) deskForRoleCode(s.roleCode);
}

/** Mã vai của đơn vị từ khoá `tenant:<id>`; vai hệ thống giữ nguyên. */
async function roleCodeOf(ctx: Ctx, role: string): Promise<string> {
  const m = /^tenant:(\d{1,18})$/.exec(role);
  if (!m) return role;
  const r = (await sql<{ code: string }>`SELECT code FROM tenant_roles WHERE tenant_id = ${ctx.tenant.id} AND id = ${m[1]}`.execute(tx(ctx))).rows[0];
  if (!r) throw Errors.validation(`Không có vai trò "${role}" trong đơn vị`, { field: 'role' });
  return r.code;
}

/** Khối của bàn mẫu cho một vai, lõi xét quyền theo định nghĩa vai (core.workspace.preview): ok = vai có quyền. */
async function previewOf(ctx: Ctx, role: string) {
  deskForRoleCode(await roleCodeOf(ctx, role));
  const p = await workspacePreviewAction.handler(ctx as never, { role, placeType: 'branch' });
  if (p.desk.state !== 'ok') throw Errors.validation(`Vai "${role}" chưa có bàn làm việc mẫu`, { field: 'role', reason: p.desk.reason });
  return p.desk.blocks;
}

// ─── Bàn của tôi ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const open = defineAction({
  id: 'ke-toan.desk.open', title: 'Mở bàn làm việc theo mẫu của vai', tags,
  description: 'Như core.workspace.open (ghế, ghế đang chọn, khung bàn và trạng thái quyền từng khối), rồi áp mẫu bàn của vai (khối và thứ tự do kế toán trưởng chọn) '
    + 'và khối người dùng tự ẩn. Hai khối bắt buộc (my-tasks, my-drafts) luôn có. Khối ghế không có quyền thì không có mặt. `desk.version` = phiên bản mẫu của vai.',
  permission: 'catalog:read', effect: 'read', idempotency: 'natural',
  input: z.object({ seat: z.string().min(1).max(120).optional() }),
  output: z.custom<object>((v) => typeof v === 'object' && v !== null),
  expose: { http: { method: 'GET', path: '/api/v1/ban-lam-viec' }, mcp: true, ai: 'read' },
  async handler(ctx, { seat }) {
    const c = ctx as unknown as Ctx;
    await desksOfMine(c);
    const out = await workspaceOpenAction.handler(c, { seat });
    const hidden = await readHidden((k) => ctx.userMeta.get(k));
    const cur = out.seats.find((s) => s.id === out.current);
    if (out.desk.state !== 'ok' || !cur) return { ...out, layout: null, hidden };
    const layout = (await readLayouts(tx(c), ctx.tenant.id))[cur.role] ?? null;
    const byKey = new Map(out.desk.blocks.map((b) => [b.key, b]));
    const on = layout ? layout.blocks : out.desk.blocks.filter((b) => b.state === 'ok').map((b) => b.key);
    const order = [...REQUIRED, ...on.filter((k) => !REQUIRED.includes(k) && !hidden.includes(k))];
    // [2026-12-26 12:20 PM Nguyễn Văn Thủy] HT12-CHUAN — đang chọn không gian làm việc: chỉ khối mà quyền của không gian có (đóng góp)
    const kg = khongGianCua(ctx.legacyAuth);
    const quyenKhoi = new Map(DESK_BLOCKS.map((b) => [b.key, b.permission]));
    const trongKg = (k: string) => { const p = quyenKhoi.get(k); return !kg || !p || kg.has(p as Permission) || impliersOf(p as Permission).some((x) => kg.has(x as Permission)); };
    const blocks = order.map((k) => byKey.get(k)).filter((b): b is NonNullable<typeof b> => !!b && (REQUIRED.includes(b.key) || (b.state === 'ok' && trongKg(b.key))))
      .map((b) => ({ ...b, required: REQUIRED.includes(b.key), money: MONEY.includes(b.key) }));
    const version = layout?.version ?? out.desk.version ?? 1;
    return { ...out, desk: { ...out.desk, version, blocks }, layout: { role: cur.role, version, by: layout?.by ?? null, at: layout?.at ?? null }, hidden };
  },
});

// ─── Việc của tôi ở mọi ghế (FR64) ─────────────────────────────────────────────────────────────────────────────────────────
const viec = defineAction({
  id: 'ke-toan.desk.my-tasks', title: 'Việc của tôi ở mọi ghế, gom theo ghế', tags,
  description: 'Cùng tập việc với GET /api/v1/queue/mine (không lọc chi nhánh): tổng `total` bằng `counts.total` ở đó. Mỗi việc xếp vào ghế đang giữ phủ chi nhánh phải làm '
    + '(ưu tiên ghế đang ngồi); việc của ghế khác có `switchTo` = ghế cần đổi sang (POST /api/v1/workspace/switch) trước khi mở. Việc không ghế nào phủ (phiếu tự lập) ở `unseated`.',
  permission: 'catalog:read', effect: 'read', idempotency: 'natural',
  input: z.object({}),
  output: z.custom<object>((v) => typeof v === 'object' && v !== null),
  expose: { http: { method: 'GET', path: '/api/v1/ban-lam-viec/viec' }, mcp: true, ai: 'read' },
  async handler(ctx) {
    const auth = ctx.legacyAuth;
    const uid = auth.kind === 'user' && auth.actor.startsWith('user:') ? auth.actor.slice(5) : null;
    const goc = (uid ? await seatOf(ctx.tenant.id, uid) : null) ?? seatOfAuth(auth);
    // [2026-12-26 11:54 AM Nguyễn Văn Thủy] HT12-CHUAN — đang chọn không gian làm việc: chỉ việc mà quyền của không gian làm được (đóng góp)
    const kg = khongGianCua(auth);
    const seat = kg ? { ...goc, owner: false, can: (b: string, p: Permission) => goc.can(b, p) && (kg.has(p) || impliersOf(p).some((x) => kg.has(x as Permission))) } : goc;
    const { tasks, counts } = tasksOf(await openTasks(ctx.tenant.id), seat);
    const saved = await ctx.userMeta.get(WORKSPACE_SEAT_KEY);
    const ws = await openWorkspace(ctx.data.tx, auth, { seat: typeof saved === 'string' ? saved : undefined });
    const usable = ws.seats.filter((s) => s.selectable);
    const current = ws.current ?? (usable.length === 1 ? usable[0]! : null);
    const covers = (s: (typeof usable)[number], b: string) => s.branchCodes === null || s.branchCodes.includes(b);
    // [2026-12-26 03:51 PM Nguyễn Văn Thủy] HT12-CHUAN — tên ghế: Chủ đơn vị thay mã owner; đang chọn không gian thì ghi rõ việc đã lọc theo không gian (đóng góp)
    const tenGhe = (s: (typeof usable)[number]) => (kg ? 'Theo không gian làm việc' : s.role === 'owner' ? 'Chủ đơn vị' : s.roleLabel);
    const groups = new Map(usable.map((s) => [s.id, { id: s.id, role: s.role, roleLabel: tenGhe(s), placeCode: s.placeCode, current: s.id === current?.id, items: [] as unknown[] }]));
    const unseated: unknown[] = [];
    for (const g of ['todo', 'approve', 'waiting', 'returned'] as const) {
      for (const t of tasks[g]) {
        const s = current && covers(current, t.branchCode) ? current : usable.find((x) => covers(x, t.branchCode));
        const item = { ...t, group: g, seat: s?.id ?? null, switchTo: s && s.id !== current?.id ? s.id : null };
        if (s) groups.get(s.id)!.items.push(item); else unseated.push(item);
      }
    }
    return { current: current?.id ?? null, total: counts.total, seats: [...groups.values()], unseated };
  },
});

// ─── Số của phạm vi (FR65) ─────────────────────────────────────────────────────────────────────────────────────────────────
const FIGURES = ['tien', 'hang', 'diDuong', 'noiBo'] as const;
const vnDay = (ms = Date.now()) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const phamVi = defineAction({
  id: 'ke-toan.desk.scope', title: 'Phạm vi ghế cho số của bàn: chi nhánh và độ đủ dữ liệu', tags,
  description: 'Chi nhánh mà ghế đang ngồi được xem số (quyền reports:read tại ghế; không có ⇒ 403), kỳ mặc định (đầu tháng → hôm nay) '
    + 'và độ đủ: số cửa hàng phải gửi / chưa gửi ca hôm qua (pos.report.data-completeness), không đo được thì `state: unknown` và lý do. '
    + 'Bốn số M01 của phạm vi này đọc ở GET /api/v1/ban-lam-viec/so-pham-vi.',
  permission: 'catalog:read', effect: 'read', idempotency: 'natural',
  input: z.object({ seat: z.string().min(1).max(120).optional(), from: day.optional(), to: day.optional() }),
  output: z.custom<object>((v) => typeof v === 'object' && v !== null),
  expose: { http: { method: 'GET', path: '/api/v1/ban-lam-viec/pham-vi' }, mcp: true, ai: 'read' },
  async handler(ctx, i) {
    const saved = i.seat ?? await ctx.userMeta.get(WORKSPACE_SEAT_KEY);
    const ws0 = await openWorkspace(ctx.data.tx, ctx.legacyAuth, { seat: typeof saved === 'string' ? saved : undefined });
    const usable = ws0.seats.filter((s) => s.selectable);
    const ws = ws0.current || usable.length !== 1 ? ws0 : { ...ws0, current: usable[0]! };
    const cur = requireSeatOf(ws);
    const scope = await seatScope(ws, cur, 'reports:read', 'operate');
    if (scope.kind === 'empty') {
      throw new AppError('FORBIDDEN', `Ghế ${cur.roleLabel}${cur.placeCode ? ` @ ${cur.placeCode}` : ''} không có quyền reports:read (xem báo cáo) — không có số của phạm vi`, 403, { missing: ['reports:read'], seat: cur.id });
    }
    if (scope.kind === 'unknown') throw Errors.conflict('Chưa đọc được phạm vi của ghế — thử lại sau', { reason: scope.reason });
    const branches = (await sql<{ id: string; code: string }>`
      SELECT b.id::text AS id, b.code FROM branches b WHERE b.tenant_id = ${ctx.tenant.id} AND ${seatWhere(scope, { branch: 'b.id' })} ORDER BY b.code`.execute(tx(ctx as unknown as Ctx))).rows;
    const to = i.to ?? vnDay(), from = i.from ?? `${to.slice(0, 7)}-01`;
    // Độ đủ: ca hôm qua của các cửa hàng trong phạm vi (BL-08). Đọc bằng quyền của chính người hỏi.
    const date = vnDay(Date.now() - 86_400_000);
    let completeness: Record<string, unknown>;
    try {
      const d = await callAction<{ date: string; expected: number; sent: number; missingCount: number; missing: { code: string; name: string }[] }>(
        // [2026-12-26 11:54 AM Nguyễn Văn Thủy] HT12-CHUAN — ghế cả đơn vị: không gửi danh sách mã (hàng nghìn mã vượt giới hạn ô lọc, khối báo lỗi thô) (đóng góp)
        'pos.report.data-completeness', { date, ...(scope.kind === 'all' ? {} : { branches: branches.map((b) => b.code).join(',') }) }, ctx.legacyAuth);
      completeness = { state: 'known', date: d.date, expected: d.expected, sent: d.sent, missingCount: d.missingCount, missing: d.missing,
        note: d.missingCount ? `Số trên chưa gồm ${d.missingCount} / ${d.expected} cửa hàng chưa gửi ca ${d.date}` : `Đủ ${d.sent} / ${d.expected} cửa hàng đã gửi ca ${d.date}` };
    } catch (e) {
      completeness = { state: 'unknown', date, missingCount: null, note: `Chưa đo được số cửa hàng chưa gửi ca ${date}: ${e instanceof Error ? e.message : 'không đọc được nguồn ca bán'}` };
    }
    return { seat: cur.id, from, to, branches: branches.map((b) => b.code), toanDonVi: scope.kind === 'all', completeness };
  },
});

// ─── Mẫu bàn theo vai (FR77, FR78) ─────────────────────────────────────────────────────────────────────────────────────────
const Role = z.string().min(1).max(60).regex(/^([a-z][a-z0-9_]*|tenant:\d{1,18})$/, 'mã vai hệ thống hoặc tenant:<id>');

const mauXem = defineAction({
  id: 'ke-toan.desk.layout-get', title: 'Mẫu bàn làm việc của một vai', tags,
  description: 'Khối của bàn mẫu theo vai: bật / tắt theo thứ tự của mẫu, khối bắt buộc, vai có quyền của khối không (`allowed`, xét theo định nghĩa vai của đơn vị), '
    + 'phiên bản và người sửa gần nhất. Chưa có mẫu ⇒ phiên bản 1 = mọi khối vai có quyền.',
  permission: 'settings:write', effect: 'read', idempotency: 'natural',
  input: z.object({ role: Role }),
  output: z.custom<object>((v) => typeof v === 'object' && v !== null),
  expose: { http: { method: 'GET', path: '/api/v1/ban-lam-viec/mau' }, mcp: false, ai: 'deny' },
  async handler(ctx, { role }) {
    const c = ctx as unknown as Ctx;
    const frame = await previewOf(c, role);
    const layout = (await readLayouts(tx(c), ctx.tenant.id))[role] ?? null;
    const on = layout ? [...REQUIRED, ...layout.blocks.filter((k) => !REQUIRED.includes(k))] : frame.filter((b) => b.state === 'ok' || REQUIRED.includes(b.key)).map((b) => b.key);
    const def = new Map(DESK_BLOCKS.map((b) => [b.key, b]));
    const rows = [...on.map((k) => frame.find((b) => b.key === k)).filter((b): b is NonNullable<typeof b> => !!b), ...frame.filter((b) => !on.includes(b.key))]
      .map((b) => ({ key: b.key, titleKey: b.titleKey, permission: def.get(b.key)?.permission ?? null, required: REQUIRED.includes(b.key),
        on: on.includes(b.key), allowed: REQUIRED.includes(b.key) || b.state === 'ok' }));
    return { role, version: layout?.version ?? 1, by: layout?.by ?? null, at: layout?.at ?? null, blocks: rows };
  },
});

const mauLuu = defineAction({
  id: 'ke-toan.desk.layout-save', title: 'Lưu mẫu bàn làm việc của một vai', tags,
  description: 'Kế toán trưởng chọn khối và thứ tự cho một vai; mỗi lần lưu lên một phiên bản (ghi người, giờ). Bật khối mà vai không có quyền ⇒ 403, `details.missing` '
    + 'nêu khối và quyền còn thiếu — mẫu không cấp quyền. Thiếu khối bắt buộc (my-tasks, my-drafts) hoặc khối lạ ⇒ 400.',
  permission: 'settings:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
  input: z.object({ role: Role, blocks: z.array(z.string().regex(/^[a-z][a-z0-9-]*$/)).min(1).max(24), reason: z.string().trim().min(3).max(500) }),
  output: z.custom<object>((v) => typeof v === 'object' && v !== null),
  expose: { http: { method: 'PUT', path: '/api/v1/ban-lam-viec/mau' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'desk_layout', objectId: (i) => i.role },
  async handler(ctx, { role, blocks, reason }) {
    const c = ctx as unknown as Ctx;
    const want = [...new Set(blocks)];
    const thieu = REQUIRED.filter((k) => !want.includes(k));
    if (thieu.length) throw Errors.validation(`Không bỏ được khối bắt buộc: ${thieu.join(', ')}`, { field: 'blocks', required: thieu });
    const frame = await previewOf(c, role);
    const la = want.filter((k) => !frame.some((b) => b.key === k));
    if (la.length) throw Errors.validation(`Bàn không có khối: ${la.join(', ')}`, { field: 'blocks', unknown: la });
    const def = new Map(DESK_BLOCKS.map((b) => [b.key, b]));
    const missing = want.filter((k) => !REQUIRED.includes(k) && frame.find((b) => b.key === k)!.state === 'forbidden')
      .map((k) => ({ block: k, permission: def.get(k)!.permission }));
    if (missing.length) {
      throw new AppError('FORBIDDEN', `Vai ${role} chưa có quyền ${missing.map((m) => `${m.permission} (khối ${m.block})`).join(', ')}: mẫu bàn không cấp quyền — cấp quyền cho vai ở Phân quyền trước`, 403, { missing });
    }
    const all = await readLayouts(tx(c), ctx.tenant.id);
    const next: Layout = { blocks: want, version: (all[role]?.version ?? 1) + 1, by: ctx.legacyAuth.actor, at: new Date().toISOString() };
    const auth = ctx.legacyAuth;
    await setSetting(tx(c), { tenantId: ctx.tenant.id, actor: auth.actor, can: (p) => (auth.permissions as ReadonlySet<string>).has(p) },
      LAYOUT_KEY, { value: JSON.stringify({ ...all, [role]: next }), reason: `${role}: ${reason}` });
    return { role, ...next };
  },
});

// ─── Khối tôi ẩn (FR79) ────────────────────────────────────────────────────────────────────────────────────────────────────
const an = defineAction({
  id: 'ke-toan.desk.hide', title: 'Ẩn khối khỏi bàn làm việc của tôi', tags,
  description: 'Danh sách khối người dùng ẩn khỏi bàn của chính mình (thay cả danh sách; [] = hiện lại hết). Hai khối bắt buộc (my-tasks, my-drafts) không ẩn được ⇒ 400.',
  permission: 'catalog:read', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
  input: z.object({ hidden: z.array(z.string().regex(/^[a-z][a-z0-9-]*$/)).max(24) }),
  output: z.custom<object>((v) => typeof v === 'object' && v !== null),
  expose: { http: { method: 'PUT', path: '/api/v1/ban-lam-viec/an' }, mcp: false, ai: 'deny' },
  async handler(ctx, { hidden }) {
    const bat = hidden.filter((k) => REQUIRED.includes(k));
    if (bat.length) throw Errors.validation(`Không ẩn được khối bắt buộc: ${bat.join(', ')}`, { field: 'hidden', required: bat });
    const la = hidden.filter((k) => !DESK_BLOCKS.some((b) => b.key === k));
    if (la.length) throw Errors.validation(`Bàn không có khối: ${la.join(', ')}`, { field: 'hidden', unknown: la });
    const v = [...new Set(hidden)];
    await ctx.userMeta.set(HIDDEN_KEY, v);
    return { hidden: v };
  },
});

// [2026-12-23 10:40 PM Nguyễn Văn Thủy] BL-25 — bốn số đọc qua HTTP của báo cáo M01 (cùng phiên), không import dịch vụ phân hệ kế toán (SC-LAYER-2) (đóng góp)
/** Gọi một route GET của chính máy chủ bằng phiên của người hỏi (khuôn add-in excel-export): lỗi giữ nguyên mã và chi tiết. */
async function getAs<T>(req: FastifyRequest, url: string): Promise<T> {
  const headers: Record<string, string> = {};
  for (const h of ['authorization', 'x-api-key', 'cookie']) if (typeof req.headers[h] === 'string') headers[h] = req.headers[h] as string;
  const res = await req.server.inject({ method: 'GET', url, headers });
  const body = res.json() as { data?: T; error?: { code: string; message: string; details?: unknown } };
  if (res.statusCode >= 400) throw new AppError((body.error?.code ?? 'INTERNAL_ERROR') as never, body.error?.message ?? `${url} lỗi`, res.statusCode, body.error?.details);
  return body.data as T;
}

/** GET /api/v1/ban-lam-viec/so-pham-vi — phạm vi của ghế (ke-toan.desk.scope) rồi bốn số của GET /api/v1/reports/chain-control trên đúng các chi nhánh đó (FR65). */
export function banLamViecRoutes(app: FastifyInstance): void {
  app.get('/api/v1/ban-lam-viec/so-pham-vi', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags: [...tags], summary: 'Số của phạm vi ghế: bốn số M01 (tiền, hàng, hàng đi đường, nội bộ) nơi ghế phụ trách + số cửa hàng chưa gửi ca' },
    handler: async (req) => {
      const q = new URLSearchParams();
      for (const k of ['seat', 'from', 'to'] as const) { const v = (req.query as Record<string, unknown>)[k]; if (typeof v === 'string' && v) q.set(k, v); }
      const pv = await getAs<{ seat: string; from: string; to: string; branches: string[]; toanDonVi?: boolean; completeness: Record<string, unknown> }>(req, `/api/v1/ban-lam-viec/pham-vi?${q}`);
      let figures: { key: string; label: string; value: number | null; denied: boolean }[];
      if (!pv.branches.length) figures = FIGURES.map((k) => ({ key: k, label: k, value: 0, denied: false }));
      else {
        const cc = await getAs<{ kpis: { key: string; label: string; value: number | null; denied: boolean }[] }>(req,
          `/api/v1/reports/chain-control?${new URLSearchParams({ from: pv.from, to: pv.to, ...(pv.toanDonVi ? {} : { branchCodes: pv.branches.join(',') }) })}`); // [2026-12-26 11:54 AM Nguyễn Văn Thủy] HT12-CHUAN — cả đơn vị: không gửi hàng nghìn mã (đóng góp)
        figures = FIGURES.map((k) => { const x = cc.kpis.find((p) => p.key === k)!; return { key: k, label: x.label, value: x.value, denied: x.denied }; });
      }
      return ok({ ...pv, figures });
    },
  });
}

export const banLamViecActions: AnyActionDef[] = [open, viec, phamVi, mauXem, mauLuu, an] as AnyActionDef[];
