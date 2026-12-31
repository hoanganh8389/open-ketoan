/**
 * Đọc / ghi CSDL của module kiem-ke-ksnb: bảng mod_kiem_ke_ksnb.*, danh mục / tồn / giá vốn qua bizcity_read.*.
 * Chạy trong ctx.data.module (RLS lọc theo đơn vị). Không chạm bảng của Core.
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — kho dữ liệu nhiệm vụ kiểm kê, dòng, nhật ký, cảnh báo (đóng góp)
// [2026-12-22 03:20 PM kiennt] NT-KHO-020 — đổi theo tên bảng tiếng Anh (CH-11) (đóng góp)
import { Errors, roundMoney, sql, type ActionContext } from '@bizcity/module-sdk';
import type { AlertKind, AlertLevel, AlertStatus, Conclusion, ReportRow, TaskKind, TaskStatus } from './domain/rules.js';

export type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
export type Person = { id: string; name: string };

const n = (v: string | number | null | undefined) => (v == null ? null : Number(v));
const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

// ------------------------------------------------------------------ nhiệm vụ

export type TaskRow = {
  id: string; code: string; branch_code: string; warehouse_code: string; kind: TaskKind; count_date: string; due_at: Date; note: string;
  counters: Person[]; counter2: Person | null; status: TaskStatus; started_at: Date | null; submitted_at: Date | null; submitted2_at: Date | null;
  closed_at: Date | null; cancel_reason: string | null; report: { rows?: Record<string, ReportRow> }; report_sent_at: Date | null;
  proposal: { id: string; docNo: string } | null; row_version: number; created_by: string; created_by_name: string; created_at: Date; updated_at: Date;
};
const TASK_COLS = sql`id::text, code, branch_code, warehouse_code, kind, count_date::text, due_at, note, counters, counter2, status, started_at, submitted_at,
  submitted2_at, closed_at, cancel_reason, report, report_sent_at, proposal, row_version, created_by, created_by_name, created_at, updated_at`;

export function toTask(r: TaskRow) {
  return {
    id: r.id, code: r.code, branchCode: r.branch_code, warehouseCode: r.warehouse_code, kind: r.kind, countDate: r.count_date, dueAt: iso(r.due_at)!,
    note: r.note, counters: r.counters ?? [], counter2: r.counter2, status: r.status, startedAt: iso(r.started_at), submittedAt: iso(r.submitted_at),
    submitted2At: iso(r.submitted2_at), closedAt: iso(r.closed_at), cancelReason: r.cancel_reason, reportSentAt: iso(r.report_sent_at),
    forShop: forShop(r), proposal: r.proposal, version: r.row_version, createdBy: r.created_by, createdByName: r.created_by_name, createdAt: iso(r.created_at)!,
  };
}
export type Task = ReturnType<typeof toTask>;

export async function getTask(tx: Tx, code: string, lock = false): Promise<TaskRow> {
  const r = (await sql<TaskRow>`SELECT ${TASK_COLS} FROM mod_kiem_ke_ksnb.count_tasks WHERE code = ${code} ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0];
  if (!r) throw Errors.notFound(`nhiệm vụ kiểm kê ${code}`);
  return r;
}
export async function branchOfTask(tx: Tx, code: string): Promise<string | null> {
  return (await sql<{ b: string }>`SELECT branch_code AS b FROM mod_kiem_ke_ksnb.count_tasks WHERE code = ${code}`.execute(tx)).rows[0]?.b ?? null;
}

/** Nhiệm vụ khác đã gắn biên bản KHO02 này; null = chưa. */
export async function taskByProposal(tx: Tx, id: string, exceptCode: string): Promise<string | null> {
  return (await sql<{ code: string }>`SELECT code FROM mod_kiem_ke_ksnb.count_tasks WHERE proposal->>'id' = ${id} AND code <> ${exceptCode} LIMIT 1`.execute(tx)).rows[0]?.code ?? null;
}

export type TaskFilter = { from?: string; to?: string; branches: readonly string[] | null; status?: TaskStatus };
/** Trần số nhiệm vụ của một lần đọc danh sách. */
export const TOI_DA_NHIEM_VU = 2000;
export async function listTasks(tx: Tx, f: TaskFilter): Promise<TaskRow[]> {
  const scope = f.branches ? (f.branches.length ? sql`AND branch_code IN (${sql.join(f.branches)})` : sql`AND false`) : sql``;
  return (await sql<TaskRow>`SELECT ${TASK_COLS} FROM mod_kiem_ke_ksnb.count_tasks WHERE true
    ${f.from ? sql`AND count_date >= ${f.from}::date` : sql``} ${f.to ? sql`AND count_date <= ${f.to}::date` : sql``}
    ${scope} ${f.status ? sql`AND status = ${f.status}` : sql``}
    ORDER BY count_date DESC, code DESC LIMIT ${TOI_DA_NHIEM_VU}`.execute(tx)).rows;
}

// [2026-12-23 09:36 AM kiennt] NT-KHO-020 — nhiệm vụ giao cho cửa hàng (không ghi tên người đếm): cả cửa hàng thấy và đếm được (đóng góp)
/** Giao cho cửa hàng = đã giao mà không ghi tên người đếm nào. */
export const forShop = (r: Pick<TaskRow, 'status' | 'counters'>) => r.status !== 'nhap' && !(r.counters ?? []).length;
/** Nhiệm vụ giao cho cửa hàng còn đang làm (kể cả đã nộp, chờ chốt) của các chi nhánh. */
export async function tasksOfShops(tx: Tx, branches: readonly string[]): Promise<TaskRow[]> {
  if (!branches.length) return [];
  return (await sql<TaskRow>`SELECT ${TASK_COLS} FROM mod_kiem_ke_ksnb.count_tasks
    WHERE status IN ('da-giao', 'dang-dem', 'cho-dem-2', 'cho-chot') AND counters = '[]'::jsonb AND branch_code IN (${sql.join([...branches])})
    ORDER BY due_at, code LIMIT 200`.execute(tx)).rows;
}
/** Nhiệm vụ của người đếm: lần một (có trong counters) hoặc lần hai (counter2). */
export async function tasksOfCounter(tx: Tx, actorId: string): Promise<TaskRow[]> {
  return (await sql<TaskRow>`SELECT ${TASK_COLS} FROM mod_kiem_ke_ksnb.count_tasks
    WHERE (status IN ('da-giao', 'dang-dem') AND counters @> ${JSON.stringify([{ id: actorId }])}::jsonb)
       OR (status = 'cho-dem-2' AND counter2->>'id' = ${actorId})
    ORDER BY due_at, code LIMIT 200`.execute(tx)).rows;
}

// [2026-12-31 02:27 PM kiennt] NT-HT-007 — phiếu đã nộp của người đếm, cho thẻ Đã kiểm ở app /m (đóng góp)
export const DA_NOP: TaskStatus[] = ['cho-dem-2', 'cho-chot', 'da-chot', 'da-lap-bb', 'hoan-thanh'];
/** Nhiệm vụ đã nộp trong `days` ngày: giao đích danh, đếm lần hai, hoặc giao chung cho một trong các cửa hàng. */
export async function submittedTasks(tx: Tx, actorId: string, branches: readonly string[], days: number, limit: number): Promise<TaskRow[]> {
  return (await sql<TaskRow>`SELECT ${TASK_COLS} FROM mod_kiem_ke_ksnb.count_tasks
    WHERE status IN (${sql.join(DA_NOP)}) AND submitted_at >= now() - make_interval(days => ${days}::int)
      AND (counters @> ${JSON.stringify([{ id: actorId }])}::jsonb OR counter2->>'id' = ${actorId} ${branches.length ? sql`OR (counters = '[]'::jsonb AND branch_code IN (${sql.join([...branches])}))` : sql``})
      ${branches.length ? sql`AND branch_code IN (${sql.join([...branches])})` : sql``}
    ORDER BY greatest(submitted_at, submitted2_at) DESC, code DESC LIMIT ${limit}`.execute(tx)).rows;
}
/** Lần nộp gần nhất và tên những người đếm lần một, lần hai của mỗi nhiệm vụ. */
export async function submitInfo(tx: Tx, taskIds: readonly string[]): Promise<Map<string, { at: string; by: string; first: string[]; second: string[] }>> {
  if (!taskIds.length) return new Map();
  const rows = (await sql<{ task_id: string; at: Date; by: string; first: string[] | null; second: string[] | null }>`
    SELECT g.task_id::text, (array_agg(g.at ORDER BY g.id DESC) FILTER (WHERE g.action LIKE 'Nộp kết quả%'))[1] AS at,
           (array_agg(g.actor_name ORDER BY g.id DESC) FILTER (WHERE g.action LIKE 'Nộp kết quả%'))[1] AS by,
           array_agg(DISTINCT g.actor_name) FILTER (WHERE g.action IN (${sql.join(DEM_LAN_1)})) AS first,
           array_agg(DISTINCT g.actor_name) FILTER (WHERE g.action LIKE 'Đếm lần hai — %') AS second
      FROM mod_kiem_ke_ksnb.count_logs g WHERE g.task_id IN (${sql.join(taskIds.map((id) => sql`${id}::bigint`))}) GROUP BY g.task_id`.execute(tx)).rows;
  return new Map(rows.filter((r) => r.at).map((r) => [r.task_id, { at: iso(r.at)!, by: r.by, first: r.first ?? [], second: r.second ?? [] }]));
}

export type TaskHeader = { branchCode: string; warehouseCode: string; kind: TaskKind; countDate: string; dueAt: string; note: string; counters: Person[] };
export async function insertTask(tx: Tx, tenantId: string, code: string, h: TaskHeader, status: TaskStatus, actor: Person): Promise<string> {
  return (await sql<{ id: string }>`INSERT INTO mod_kiem_ke_ksnb.count_tasks (tenant_id, code, branch_code, warehouse_code, kind, count_date, due_at, note, counters, status,
      created_by, created_by_name, updated_by)
    VALUES (${tenantId}, ${code}, ${h.branchCode}, ${h.warehouseCode}, ${h.kind}, ${h.countDate}::date, ${h.dueAt}::timestamptz, ${h.note},
      ${JSON.stringify(h.counters)}::jsonb, ${status}, ${actor.id}, ${actor.name}, ${actor.id}) RETURNING id::text`.execute(tx)).rows[0]!.id;
}
export async function updateTaskHeader(tx: Tx, id: string, h: TaskHeader, status: TaskStatus, actor: Person): Promise<void> {
  await sql`UPDATE mod_kiem_ke_ksnb.count_tasks SET warehouse_code = ${h.warehouseCode}, kind = ${h.kind}, count_date = ${h.countDate}::date, due_at = ${h.dueAt}::timestamptz,
    note = ${h.note}, counters = ${JSON.stringify(h.counters)}::jsonb, status = ${status}, row_version = row_version + 1, updated_by = ${actor.id}, updated_at = now()
    WHERE id = ${id}::bigint`.execute(tx);
}
/** Đổi trạng thái + cột kèm theo (đặt bằng sql). */
export async function setTask(tx: Tx, id: string, set: Record<string, unknown>, actor: Person): Promise<void> {
  const parts = Object.entries(set).map(([k, v]) => sql`${sql.ref(k)} = ${v === 'now()' ? sql`now()` : typeof v === 'object' && v !== null && !(v instanceof Date) ? sql`${JSON.stringify(v)}::jsonb` : v}`);
  await sql`UPDATE mod_kiem_ke_ksnb.count_tasks SET ${sql.join([...parts, sql`row_version = row_version + 1`, sql`updated_by = ${actor.id}`, sql`updated_at = now()`])}
    WHERE id = ${id}::bigint`.execute(tx);
}

// ------------------------------------------------------------------ dòng

export type LineRow = {
  id: string; sku: string; name: string; base_unit: string; outer_unit: string; outer_ratio: string; group_code: string; risk: 'A' | 'B' | 'C'; reason: string;
  book_qty: string | null; book_at: Date | null; unit_cost: string; c1: string | null; c1_by: string | null; c1_at: Date | null;
  c2: string | null; c2_by: string | null; c2_at: Date | null; over: boolean; not_found: boolean; photos: number; note: string;
  area_by: string[]; add_by: string[];
};
export function toLine(r: LineRow) {
  return {
    sku: r.sku, name: r.name, baseUnit: r.base_unit, outerUnit: r.outer_unit, outerRatio: Number(r.outer_ratio) || 1, group: r.group_code, risk: r.risk,
    reason: r.reason, book: n(r.book_qty), bookAt: iso(r.book_at), cost: Number(r.unit_cost), c1: n(r.c1), c1By: r.c1_by, c1At: iso(r.c1_at),
    c2: n(r.c2), c2By: r.c2_by, c2At: iso(r.c2_at), over: r.over, notFound: r.not_found, photos: r.photos, note: r.note, areaBy: r.area_by ?? [], addBy: r.add_by ?? [],
  };
}
export type Line = ReturnType<typeof toLine>;
// [2026-12-31 02:27 PM kiennt] NT-HT-007 — nhớ mọi người đã góp vào số lần một, kể cả khi người sau bấm Cộng thêm: họ không được đếm lần hai (đóng góp)
/** Tên việc ghi ở nhật ký khi đếm lần một; `THAY_SO` là các việc thay số cũ, `Cộng thêm` thì giữ số người trước. */
export const HOW_TEXT = { dem: 'Đếm', cong: 'Cộng thêm', lai: 'Đếm lại', 'khong-thay': 'Không tìm thấy hàng' } as const;
const DEM_LAN_1 = Object.values(HOW_TEXT);
const THAY_SO = [HOW_TEXT.dem, HOW_TEXT.lai, HOW_TEXT['khong-thay']];
export const TRA_LAI = 'Trả lại đếm bổ sung';
/** `add_by`: người góp vào số lần một hiện tại (từ lần thay số gần nhất), chỉ tính cho dòng phải đếm lần hai. */
const LINE_COLS = sql`id::text, sku, name, base_unit, outer_unit, outer_ratio::text, group_code, risk, reason, book_qty::text, book_at, unit_cost::text,
  c1::text, c1_by, c1_at, c2::text, c2_by, c2_at, over, not_found, photos, note,
  ARRAY(SELECT DISTINCT x FROM mod_kiem_ke_ksnb.count_areas a, unnest(a.counters) x WHERE a.task_id = count_lines.task_id AND a.sku = count_lines.sku) AS area_by,
  CASE WHEN over THEN ARRAY(SELECT DISTINCT g.actor_id FROM mod_kiem_ke_ksnb.count_logs g WHERE g.task_id = count_lines.task_id AND g.sku = count_lines.sku AND g.action IN (${sql.join(DEM_LAN_1)})
    AND g.id >= COALESCE((SELECT max(x.id) FROM mod_kiem_ke_ksnb.count_logs x WHERE x.task_id = count_lines.task_id AND x.sku = count_lines.sku AND x.action IN (${sql.join([...THAY_SO, TRA_LAI])})), 0))
    ELSE '{}'::text[] END AS add_by`;
export async function linesOf(tx: Tx, taskId: string): Promise<LineRow[]> {
  // [2026-12-22 04:31 PM kiennt] NT-KHO-020 — sắp theo id số của bảng, không theo cột id::text (chữ: '100' đứng trước '98') (đóng góp)
  return (await sql<LineRow>`SELECT ${LINE_COLS} FROM mod_kiem_ke_ksnb.count_lines WHERE task_id = ${taskId}::bigint ORDER BY count_lines.id`.execute(tx)).rows;
}
export async function lineOf(tx: Tx, taskId: string, sku: string, lock = false): Promise<LineRow | undefined> {
  return (await sql<LineRow>`SELECT ${LINE_COLS} FROM mod_kiem_ke_ksnb.count_lines WHERE task_id = ${taskId}::bigint AND sku = ${sku} ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0];
}
export type NewLine = { sku: string; name: string; baseUnit: string; outerUnit: string; outerRatio: number; group: string; risk: 'A' | 'B' | 'C'; reason: string };
/** Đặt lại danh sách SKU của nhiệm vụ nháp: giữ dòng cũ còn trong danh sách, thêm dòng mới, bỏ dòng không còn. */
export async function replaceLines(tx: Tx, tenantId: string, taskId: string, lines: NewLine[]): Promise<void> {
  const keep = lines.map((l) => l.sku);
  await sql`DELETE FROM mod_kiem_ke_ksnb.count_lines WHERE task_id = ${taskId}::bigint ${keep.length ? sql`AND sku NOT IN (${sql.join(keep)})` : sql``}`.execute(tx);
  for (const l of lines) {
    await sql`INSERT INTO mod_kiem_ke_ksnb.count_lines (tenant_id, task_id, sku, name, base_unit, outer_unit, outer_ratio, group_code, risk, reason)
      VALUES (${tenantId}, ${taskId}::bigint, ${l.sku}, ${l.name}, ${l.baseUnit}, ${l.outerUnit}, ${l.outerRatio}, ${l.group}, ${l.risk}, ${l.reason})
      ON CONFLICT (task_id, sku) DO NOTHING`.execute(tx);
  }
}
export async function setLine(tx: Tx, id: string, set: Record<string, unknown>): Promise<void> {
  const parts = Object.entries(set).map(([k, v]) => sql`${sql.ref(k)} = ${v === 'now()' ? sql`now()` : v}`);
  await sql`UPDATE mod_kiem_ke_ksnb.count_lines SET ${sql.join(parts)} WHERE id = ${id}::bigint`.execute(tx);
}

// ------------------------------------------------------------------ số đếm theo khu vực

// [2026-12-31 11:05 AM kiennt] NT-HT-007 — đếm theo khu vực: mỗi mã một số ở mỗi khu vực, tổng nằm ở count_lines.c1 (đóng góp)
export type AreaRow = { area: string; sku: string; qty: number; byId: string; byName: string; at: string };
export async function areasOf(tx: Tx, taskId: string): Promise<AreaRow[]> {
  return (await sql<{ area: string; sku: string; qty: string; by_id: string; by_name: string; at: Date }>`SELECT area, sku, qty::text, by_id, by_name, at
    FROM mod_kiem_ke_ksnb.count_areas WHERE task_id = ${taskId}::bigint ORDER BY count_areas.id`.execute(tx)).rows
    .map((r) => ({ area: r.area, sku: r.sku, qty: Number(r.qty), byId: r.by_id, byName: r.by_name, at: iso(r.at)! }));
}
/** Tên khu vực đã dùng trong nhiệm vụ, không phân biệt hoa thường: "quầy sữa" và "Quầy sữa" là một. */
export async function areaName(tx: Tx, taskId: string, name: string): Promise<string> {
  const r = (await sql<{ area: string }>`SELECT area FROM mod_kiem_ke_ksnb.count_areas WHERE task_id = ${taskId}::bigint AND lower(area) = lower(${name}) ORDER BY id LIMIT 1`.execute(tx)).rows[0];
  return r?.area ?? name;
}
export async function areaOf(tx: Tx, taskId: string, sku: string, area: string): Promise<{ qty: number; byId: string } | null> {
  const r = (await sql<{ qty: string; by_id: string }>`SELECT qty::text, by_id FROM mod_kiem_ke_ksnb.count_areas WHERE task_id = ${taskId}::bigint AND sku = ${sku} AND area = ${area}`.execute(tx)).rows[0];
  return r ? { qty: Number(r.qty), byId: r.by_id } : null;
}
/** `add`: cộng thêm vào số người khác đã đếm nên giữ tên họ trong `counters`; không thì số cũ bị thay, chỉ còn người vừa đếm. */
export async function setArea(tx: Tx, tenantId: string, taskId: string, sku: string, area: string, qty: number, who: Person, add: boolean): Promise<void> {
  await sql`INSERT INTO mod_kiem_ke_ksnb.count_areas AS a (tenant_id, task_id, area, sku, qty, by_id, by_name, counters)
    VALUES (${tenantId}, ${taskId}::bigint, ${area}, ${sku}, ${qty}, ${who.id}, ${who.name}, ${[who.id]}::text[])
    ON CONFLICT (task_id, sku, area) DO UPDATE SET qty = EXCLUDED.qty, by_id = EXCLUDED.by_id, by_name = EXCLUDED.by_name, at = now(),
      counters = ${add ? sql`(SELECT array_agg(DISTINCT x) FROM unnest(a.counters || EXCLUDED.counters) x)` : sql`EXCLUDED.counters`}`.execute(tx);
}
export async function clearAreas(tx: Tx, taskId: string, sku: string): Promise<void> {
  await sql`DELETE FROM mod_kiem_ke_ksnb.count_areas WHERE task_id = ${taskId}::bigint AND sku = ${sku}`.execute(tx);
}

// ------------------------------------------------------------------ nhật ký, ảnh, hàng ngoài

export type LogIn = { sku?: string | null; actor: Person; action: string; value?: string; device?: string; clientId?: string | null; at?: string | null };
/** Ghi nhật ký; clientId đã có → không ghi, trả false (lần đếm gửi lặp). */
export async function log(tx: Tx, tenantId: string, taskId: string, e: LogIn): Promise<boolean> {
  const r = await sql<{ id: string }>`INSERT INTO mod_kiem_ke_ksnb.count_logs (tenant_id, task_id, sku, at, actor_id, actor_name, action, value, device, client_id)
    VALUES (${tenantId}, ${taskId}::bigint, ${e.sku ?? null}, ${e.at ? sql`${e.at}::timestamptz` : sql`now()`}, ${e.actor.id}, ${e.actor.name}, ${e.action},
      ${e.value ?? ''}, ${e.device ?? 'Web'}, ${e.clientId ?? null})
    ON CONFLICT (tenant_id, client_id) WHERE client_id IS NOT NULL DO NOTHING RETURNING id::text`.execute(tx);
  return r.rows.length > 0;
}
export async function clientSeen(tx: Tx, clientId: string): Promise<boolean> {
  return (await sql<{ x: number }>`SELECT 1 AS x FROM mod_kiem_ke_ksnb.count_logs WHERE client_id = ${clientId}`.execute(tx)).rows.length > 0;
}
export type LogRow = { at: Date; sku: string | null; actor_name: string; action: string; value: string; device: string };
export async function logsOf(tx: Tx, taskId: string, sku?: string): Promise<LogRow[]> {
  return (await sql<LogRow>`SELECT at, sku, actor_name, action, value, device FROM mod_kiem_ke_ksnb.count_logs WHERE task_id = ${taskId}::bigint
    ${sku ? sql`AND (sku = ${sku} OR sku IS NULL)` : sql``} ORDER BY at, id LIMIT 3000`.execute(tx)).rows;
}
// [2026-12-23 09:26 AM kiennt] NT-KHO-020 — lý do trả lại cho người đếm: chỉ lấy lý do, không lấy số cũ (giữ kiểm kê mù) (đóng góp)
const TRA_LAI_MOC = ' → (đếm lại) · ';
export const traLaiValue = (before: string, reason: string) => `${before}${TRA_LAI_MOC}${reason}`;
/** Các mã bị trả lại kể từ lần nộp gần nhất của mỗi nhiệm vụ — nộp lại là hết. */
export async function returnedOf(tx: Tx, taskIds: readonly string[]): Promise<Map<string, { sku: string; reason: string; by: string }[]>> {
  const out = new Map<string, { sku: string; reason: string; by: string }[]>();
  if (!taskIds.length) return out;
  const rows = (await sql<{ task_id: string; sku: string; value: string; actor_name: string }>`
    SELECT g.task_id::text, g.sku, g.value, g.actor_name FROM mod_kiem_ke_ksnb.count_logs g
     WHERE g.task_id IN (${sql.join(taskIds.map((id) => sql`${id}::bigint`))}) AND g.action = ${TRA_LAI} AND g.sku IS NOT NULL
       AND g.id > COALESCE((SELECT max(x.id) FROM mod_kiem_ke_ksnb.count_logs x WHERE x.task_id = g.task_id AND x.action LIKE 'Nộp kết quả%'), 0)
     ORDER BY g.id`.execute(tx)).rows;
  for (const r of rows) {
    const at = r.value.indexOf(TRA_LAI_MOC);
    out.set(r.task_id, [...(out.get(r.task_id) ?? []), { sku: r.sku, reason: at < 0 ? '' : r.value.slice(at + TRA_LAI_MOC.length), by: r.actor_name }]);
  }
  return out;
}
export const toLog = (r: LogRow) => ({ at: iso(r.at)!, sku: r.sku, who: r.actor_name, action: r.action, value: r.value, device: r.device });

export async function addPhoto(tx: Tx, tenantId: string, taskId: string, sku: string, data: string, by: string): Promise<void> {
  await sql`INSERT INTO mod_kiem_ke_ksnb.count_photos (tenant_id, task_id, sku, data, by_id) VALUES (${tenantId}, ${taskId}::bigint, ${sku}, ${data}, ${by})`.execute(tx);
}
export async function photosOf(tx: Tx, taskId: string, sku: string): Promise<{ data: string; at: string }[]> {
  return (await sql<{ data: string; at: Date }>`SELECT data, at FROM mod_kiem_ke_ksnb.count_photos WHERE task_id = ${taskId}::bigint AND sku = ${sku} ORDER BY id LIMIT 20`.execute(tx)).rows
    .map((r) => ({ data: r.data, at: iso(r.at)! }));
}
export async function addOutside(tx: Tx, tenantId: string, taskId: string, x: { code: string; name: string; qty: number | null; note: string; photos: number }, by: Person): Promise<void> {
  await sql`INSERT INTO mod_kiem_ke_ksnb.outside_items (tenant_id, task_id, code, name, qty, note, photos, by_id, by_name)
    VALUES (${tenantId}, ${taskId}::bigint, ${x.code}, ${x.name}, ${x.qty}, ${x.note}, ${x.photos}, ${by.id}, ${by.name})`.execute(tx);
}
export async function outsideOf(tx: Tx, taskId: string) {
  return (await sql<{ code: string; name: string; qty: string | null; note: string; photos: number; by_name: string; at: Date }>`
    SELECT code, name, qty::text, note, photos, by_name, at FROM mod_kiem_ke_ksnb.outside_items WHERE task_id = ${taskId}::bigint ORDER BY id`.execute(tx)).rows
    .map((r) => ({ code: r.code, name: r.name, qty: n(r.qty), note: r.note, photos: r.photos, by: r.by_name, at: iso(r.at)! }));
}

// ------------------------------------------------------------------ người đếm

export async function touchCounter(tx: Tx, tenantId: string, p: Person, branches: readonly string[] | null): Promise<void> {
  await sql`INSERT INTO mod_kiem_ke_ksnb.counters (tenant_id, actor_id, name, branch_codes, last_seen) VALUES (${tenantId}, ${p.id}, ${p.name}, ${[...(branches ?? [])]}::text[], now())
    ON CONFLICT (tenant_id, actor_id) DO UPDATE SET name = EXCLUDED.name, branch_codes = EXCLUDED.branch_codes, last_seen = now()`.execute(tx);
}
/** Mở màn Đếm từ máy bán: cộng cửa hàng đang đứng vào danh sách của người đó (người đã đếm được mọi chi nhánh thì giữ nguyên). */
export async function touchShopCounter(tx: Tx, tenantId: string, p: Person, branches: readonly string[]): Promise<void> {
  await sql`INSERT INTO mod_kiem_ke_ksnb.counters AS c (tenant_id, actor_id, name, branch_codes, last_seen) VALUES (${tenantId}, ${p.id}, ${p.name}, ${[...branches]}::text[], now())
    ON CONFLICT (tenant_id, actor_id) DO UPDATE SET name = EXCLUDED.name, last_seen = now(),
      branch_codes = CASE WHEN cardinality(c.branch_codes) = 0 THEN c.branch_codes
        ELSE (SELECT array_agg(DISTINCT b ORDER BY b) FROM unnest(c.branch_codes || EXCLUDED.branch_codes) b) END`.execute(tx);
}
export async function countersOf(tx: Tx, branch: string): Promise<Person[]> {
  return (await sql<{ actor_id: string; name: string }>`SELECT actor_id, name FROM mod_kiem_ke_ksnb.counters
    WHERE cardinality(branch_codes) = 0 OR ${branch} = ANY(branch_codes) ORDER BY name, actor_id LIMIT 500`.execute(tx)).rows.map((r) => ({ id: r.actor_id, name: r.name }));
}

// ------------------------------------------------------------------ mã số

export async function takeNo(tx: Tx, tenantId: string, series: string): Promise<number> {
  return (await sql<{ last_no: number }>`INSERT INTO mod_kiem_ke_ksnb.code_counters (tenant_id, series, last_no) VALUES (${tenantId}, ${series}, 1)
    ON CONFLICT (tenant_id, series) DO UPDATE SET last_no = mod_kiem_ke_ksnb.code_counters.last_no + 1, updated_at = now() RETURNING last_no`.execute(tx)).rows[0]!.last_no;
}

// ------------------------------------------------------------------ danh mục / tồn / giá vốn (bizcity_read)

export type Product = { sku: string; name: string; unit: string; group: string; barcode: string; active: boolean };
export async function products(tx: Tx, skus: readonly string[]): Promise<Map<string, Product>> {
  const uniq = [...new Set(skus.map((s) => s.trim()).filter(Boolean))];
  if (!uniq.length) return new Map();
  const rows = (await sql<{ sku: string; name: string; unit: string; group_code: string | null; barcode: string | null; is_active: boolean | null; no_sale: boolean | null }>`
    SELECT sku, name, unit, group_code, barcode, is_active, no_sale FROM bizcity_read.products WHERE sku IN (${sql.join(uniq)})`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.sku, { sku: r.sku, name: r.name, unit: r.unit ?? '', group: r.group_code ?? '', barcode: r.barcode ?? '', active: r.is_active !== false }]));
}
/** Tra mã: mã hàng, một trong các mã vạch (ô barcode nhiều mã cách "/"), hoặc mã vạch / mã phụ đang hiệu lực ở item_codes. */
export async function findSku(tx: Tx, code: string): Promise<string | null> {
  const c = code.trim();
  if (!c) return null;
  const r = (await sql<{ sku: string }>`
    SELECT sku FROM bizcity_read.products WHERE lower(sku) = lower(${c})
    UNION ALL
    SELECT sku FROM bizcity_read.products WHERE barcode IS NOT NULL AND ${c} = ANY(string_to_array(replace(barcode, ' ', ''), '/'))
    UNION ALL
    SELECT p.sku FROM bizcity_read.item_codes ic JOIN bizcity_read.products p ON p.item_id = ic.item_id
     WHERE ic.kind IN ('barcode', 'alias', 'sku') AND ic.code = ${c} AND (ic.valid_to IS NULL OR ic.valid_to > current_date)
    LIMIT 1`.execute(tx)).rows[0];
  return r?.sku ?? null;
}
// [2026-12-31 11:05 AM kiennt] NT-HT-007 — mã vạch theo mã hàng, để màn đếm tra được mã vạch và 6 số cuối cả khi mất mạng (đóng góp)
export async function barcodesOf(tx: Tx, skus: readonly string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!skus.length) return out;
  const list = sql.join([...new Set(skus)]);
  const rows = (await sql<{ sku: string; code: string }>`
    SELECT sku, unnest(string_to_array(replace(barcode, ' ', ''), '/')) AS code FROM bizcity_read.products WHERE barcode IS NOT NULL AND sku IN (${list})
    UNION
    SELECT p.sku, ic.code FROM bizcity_read.item_codes ic JOIN bizcity_read.products p ON p.item_id = ic.item_id
     WHERE p.sku IN (${list}) AND ic.kind IN ('barcode', 'alias') AND (ic.valid_to IS NULL OR ic.valid_to > current_date)`.execute(tx)).rows;
  for (const r of rows) if (r.code && r.code !== r.sku) out.set(r.sku, [...(out.get(r.sku) ?? []), r.code]);
  return out;
}
// [2026-12-22 04:31 PM kiennt] NT-KHO-020 — so tỉ lệ theo số, không theo cột ratio::text (chữ: '6' lớn hơn '24' → lấy nhầm quy cách nhỏ) (đóng góp)
/** ĐVT quy cách lớn nhất (đếm thùng + lẻ) của từng mã — theo bảng giá chi nhánh (có đủ ĐVT × tỉ lệ). */
export async function outerUnits(tx: Tx, branch: string, skus: readonly string[]): Promise<Map<string, { unit: string; ratio: number }>> {
  if (!skus.length) return new Map();
  const rows = (await sql<{ sku: string; unit: string; ratio: string }>`
    SELECT DISTINCT ON (sku) sku, unit, ratio::text FROM bizcity_read.branch_prices
     WHERE branch_code = ${branch} AND sku IN (${sql.join([...new Set(skus)])}) AND ratio > 1
     ORDER BY sku, branch_prices.ratio DESC, unit`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.sku, { unit: r.unit, ratio: Number(r.ratio) }]));
}
/** Tồn hiện có theo mã ở chi nhánh (phân kho trống = mọi kho của chi nhánh). */
export async function stockOf(tx: Tx, branch: string, warehouse: string, skus: readonly string[]): Promise<Map<string, number>> {
  if (!skus.length) return new Map();
  const rows = (await sql<{ sku: string; q: string }>`SELECT sku, sum(qty)::text AS q FROM bizcity_read.stock_on_hand
    WHERE branch_code = ${branch} ${warehouse ? sql`AND warehouse_code = ${warehouse}` : sql``} AND sku IN (${sql.join([...new Set(skus)])})
    GROUP BY sku`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.sku, Math.round(Number(r.q) * 10_000) / 10_000]));
}
// [2026-12-30 09:34 AM kiennt] NT-KHO-020 — tồn ở một thời điểm đã qua, cho đơn vị không dùng máy bán (đóng góp)
/** Hàng ra / vào sổ kho của một mã sau thời điểm `at` (phân kho trống = mọi kho; dòng không ghi kho không tính vào phân kho nào). */
export async function movedAfter(tx: Tx, branch: string, warehouse: string, sku: string, at: string): Promise<number> {
  const r = (await sql<{ q: string | null }>`SELECT sum(qty)::text AS q FROM bizcity_read.stock_moves WHERE branch_code = ${branch} AND sku = ${sku}
    AND received_at > ${at}::timestamptz ${warehouse ? sql`AND warehouse_code = ${warehouse}` : sql``}`.execute(tx)).rows[0];
  return Number(r?.q ?? 0);
}
/** Giá vốn đơn vị gần nhất của chi nhánh (lần tính giá vốn mới nhất); không có thì 0. */
export async function costOf(tx: Tx, branch: string, skus: readonly string[]): Promise<Map<string, number>> {
  if (!skus.length) return new Map();
  const rows = (await sql<{ sku: string; c: string }>`SELECT DISTINCT ON (sku) sku, unit_cost::text AS c FROM bizcity_read.monthly_unit_costs
    WHERE branch_code = ${branch} AND sku IN (${sql.join([...new Set(skus)])}) AND coalesce(wh_type, '') = '' AND unit_cost > 0
    ORDER BY sku, year DESC, month DESC`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.sku, Number(r.c)]));
}
/** Các mã còn tồn ở chi nhánh kèm giá trị (tồn × giá vốn) — đầu vào xếp nhóm rủi ro. */
export async function stockValues(tx: Tx, branch: string, warehouse: string): Promise<{ sku: string; qty: number; cost: number }[]> {
  const rows = (await sql<{ sku: string; q: string; c: string | null }>`
    WITH t AS (SELECT sku, sum(qty) AS q FROM bizcity_read.stock_on_hand WHERE branch_code = ${branch} ${warehouse ? sql`AND warehouse_code = ${warehouse}` : sql``}
                GROUP BY sku HAVING sum(qty) > 0),
         c AS (SELECT DISTINCT ON (sku) sku, unit_cost FROM bizcity_read.monthly_unit_costs WHERE branch_code = ${branch} AND coalesce(wh_type, '') = '' AND unit_cost > 0
                ORDER BY sku, year DESC, month DESC)
    SELECT t.sku, t.q::text, c.unit_cost::text AS c FROM t LEFT JOIN c ON c.sku = t.sku
      JOIN bizcity_read.products p ON p.sku = t.sku AND p.is_active IS DISTINCT FROM false LIMIT 20000`.execute(tx)).rows;
  return rows.map((r) => ({ sku: r.sku, qty: Number(r.q), cost: Number(r.c ?? 0) }));
}
/** Mã từng lệch (dòng đếm có kết quả ≠ sổ) ở chi nhánh trong 90 ngày, và lần kiểm gần nhất của từng mã. */
export async function countHistory(tx: Tx, branch: string): Promise<{ diff90: Set<string>; last: Map<string, string> }> {
  const rows = (await sql<{ sku: string; last: string; diff: boolean }>`
    SELECT d.sku, max(t.count_date)::text AS last,
           bool_or(t.count_date >= current_date - 90 AND coalesce(d.c2, d.c1) IS NOT NULL AND coalesce(d.c2, d.c1) <> coalesce(d.book_qty, 0)) AS diff
      FROM mod_kiem_ke_ksnb.count_lines d JOIN mod_kiem_ke_ksnb.count_tasks t ON t.id = d.task_id
     WHERE t.branch_code = ${branch} AND t.status IN ('da-chot', 'da-lap-bb', 'hoan-thanh') GROUP BY d.sku`.execute(tx)).rows;
  return { diff90: new Set(rows.filter((r) => r.diff).map((r) => r.sku)), last: new Map(rows.map((r) => [r.sku, r.last])) };
}
/** SKU đang nằm trong nhiệm vụ mở khác của chi nhánh: sku → mã nhiệm vụ. */
export async function skusInOpenTasks(tx: Tx, branch: string, exceptCode: string | null): Promise<Map<string, string>> {
  const rows = (await sql<{ sku: string; code: string }>`SELECT d.sku, t.code FROM mod_kiem_ke_ksnb.count_lines d JOIN mod_kiem_ke_ksnb.count_tasks t ON t.id = d.task_id
    WHERE t.branch_code = ${branch} AND t.status IN ('nhap', 'da-giao', 'dang-dem', 'cho-dem-2', 'cho-chot', 'da-chot', 'da-lap-bb')
      ${exceptCode ? sql`AND t.code <> ${exceptCode}` : sql``}`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.sku, r.code]));
}
export async function branchName(tx: Tx, code: string): Promise<string> {
  return (await sql<{ name: string }>`SELECT name FROM bizcity_read.branches WHERE code = ${code}`.execute(tx)).rows[0]?.name ?? code;
}
/** Chi nhánh đang dùng trong phạm vi; khu vực = đơn vị cấp trên trực tiếp theo cơ cấu tổ chức (DM16). */
export async function branchList(tx: Tx, scope: readonly string[] | null): Promise<{ code: string; name: string; area: string; areaName: string }[]> {
  return (await sql<{ code: string; name: string; area: string; areaName: string }>`
    SELECT b.code, b.name, coalesce(b.unit_parent_code, '') AS area, coalesce(u.name, b.unit_parent_code, '') AS "areaName"
      FROM bizcity_read.branches b LEFT JOIN bizcity_read.branches u ON u.code = b.unit_parent_code WHERE b.is_active IS DISTINCT FROM false
    ${scope ? (scope.length ? sql`AND b.code IN (${sql.join(scope)})` : sql`AND false`) : sql``} ORDER BY b.code`.execute(tx)).rows;
}

// ------------------------------------------------------------------ cảnh báo

export type AlertRow = {
  id: string; code: string; kind: AlertKind; branch_code: string; object: string; level: AlertLevel; raised_at: Date; due_at: Date;
  assignee_id: string | null; assignee_name: string | null; status: AlertStatus; rule: string; task_id: string | null; task_code: string | null; sku: string | null;
  doc_ref: string | null; conclusion: Conclusion | null; reason: string | null; concluded_at: Date | null; notes: string; explanation: string; value: string;
  created_by: string; row_version: number;
};
const ALERT_COLS = sql`a.id::text, a.code, a.kind, a.branch_code, a.object, a.level, a.raised_at, a.due_at, a.assignee_id, a.assignee_name, a.status, a.rule,
  a.task_id::text, t.code AS task_code, a.sku, a.doc_ref, a.conclusion, a.reason, a.concluded_at, a.notes, a.explanation, a.value::text, a.created_by, a.row_version`;
export function toAlert(r: AlertRow, now = new Date()) {
  const leftH = Math.floor((new Date(r.due_at).getTime() - now.getTime()) / 3_600_000);
  return {
    id: r.id, code: r.code, kind: r.kind, branchCode: r.branch_code, object: r.object, level: r.level, raisedAt: iso(r.raised_at)!, dueAt: iso(r.due_at)!,
    leftHours: r.status === 'da-ket-luan' ? null : leftH, overdue: r.status !== 'da-ket-luan' && leftH < 0, assignee: r.assignee_id ? { id: r.assignee_id, name: r.assignee_name ?? '' } : null,
    status: r.status, rule: r.rule, taskCode: r.task_code, sku: r.sku, docRef: r.doc_ref, conclusion: r.conclusion, reason: r.reason, concludedAt: iso(r.concluded_at),
    notes: r.notes, explanation: r.explanation, value: Number(r.value), createdBy: r.created_by, version: r.row_version,
  };
}
export type Alert = ReturnType<typeof toAlert>;
export async function getAlert(tx: Tx, code: string, lock = false): Promise<AlertRow> {
  const r = (await sql<AlertRow>`SELECT ${ALERT_COLS} FROM mod_kiem_ke_ksnb.alerts a LEFT JOIN mod_kiem_ke_ksnb.count_tasks t ON t.id = a.task_id WHERE a.code = ${code}
    ${lock ? sql`FOR UPDATE OF a` : sql``}`.execute(tx)).rows[0];
  if (!r) throw Errors.notFound(`cảnh báo ${code}`);
  return r;
}
export async function branchOfAlert(tx: Tx, code: string): Promise<string | null> {
  return (await sql<{ b: string }>`SELECT branch_code AS b FROM mod_kiem_ke_ksnb.alerts WHERE code = ${code}`.execute(tx)).rows[0]?.b ?? null;
}
export type AlertFilter = { branches: readonly string[] | null; status?: AlertStatus; level?: AlertLevel; kind?: AlertKind; from?: string; to?: string; forStore?: boolean };
export async function listAlerts(tx: Tx, f: AlertFilter): Promise<AlertRow[]> {
  const scope = f.branches ? (f.branches.length ? sql`AND a.branch_code IN (${sql.join(f.branches)})` : sql`AND false`) : sql``;
  // [2026-12-22 04:29 PM kiennt] NT-KHO-020 — KSNB06: cảnh báo cửa hàng phải / đã giải trình, việc đang chờ xếp trước (đóng góp)
  const store = f.forStore ? sql`AND (a.status = 'cho-giai-trinh' OR a.explanation <> '')` : sql``;
  return (await sql<AlertRow>`SELECT ${ALERT_COLS} FROM mod_kiem_ke_ksnb.alerts a LEFT JOIN mod_kiem_ke_ksnb.count_tasks t ON t.id = a.task_id WHERE true ${scope} ${store}
    ${f.status ? sql`AND a.status = ${f.status}` : sql``} ${f.level ? sql`AND a.level = ${f.level}` : sql``} ${f.kind ? sql`AND a.kind = ${f.kind}` : sql``}
    ${f.from ? sql`AND a.raised_at >= ${f.from}::date` : sql``} ${f.to ? sql`AND a.raised_at < ${f.to}::date + 1` : sql``}
    ORDER BY ${f.forStore ? sql`(a.status = 'cho-giai-trinh') DESC,` : sql``} a.raised_at DESC, a.id DESC LIMIT 2000`.execute(tx)).rows;
}
export type NewAlert = { kind: AlertKind; branchCode: string; object: string; level: AlertLevel; dueAt: Date; rule: string; taskId?: string | null; sku?: string | null;
  docRef?: string | null; value?: number; dedupeKey?: string | null; createdBy?: string; assignee?: Person | null; status?: AlertStatus };
/** Thêm cảnh báo; cùng khoá nguồn đang mở → không thêm, trả null. */
export async function insertAlert(tx: Tx, tenantId: string, code: string, a: NewAlert): Promise<string | null> {
  const r = await sql<{ id: string }>`INSERT INTO mod_kiem_ke_ksnb.alerts (tenant_id, code, kind, branch_code, object, level, due_at, rule, task_id, sku, doc_ref, value,
      dedupe_key, created_by, assignee_id, assignee_name, status)
    VALUES (${tenantId}, ${code}, ${a.kind}, ${a.branchCode}, ${a.object}, ${a.level}, ${a.dueAt.toISOString()}::timestamptz, ${a.rule}, ${a.taskId ?? null}::bigint,
      ${a.sku ?? null}, ${a.docRef ?? null}, ${roundMoney(a.value ?? 0)}, ${a.dedupeKey ?? null}, ${a.createdBy ?? 'he-thong'}, ${a.assignee?.id ?? null},
      ${a.assignee?.name ?? null}, ${a.status ?? 'moi'})
    ON CONFLICT (tenant_id, dedupe_key) WHERE dedupe_key IS NOT NULL AND status <> 'da-ket-luan' DO NOTHING RETURNING id::text`.execute(tx);
  return r.rows[0]?.id ?? null;
}
export async function setAlert(tx: Tx, id: string, set: Record<string, unknown>): Promise<void> {
  const parts = Object.entries(set).map(([k, v]) => sql`${sql.ref(k)} = ${v === 'now()' ? sql`now()` : v}`);
  await sql`UPDATE mod_kiem_ke_ksnb.alerts SET ${sql.join([...parts, sql`row_version = row_version + 1`])} WHERE id = ${id}::bigint`.execute(tx);
}
export async function alertLog(tx: Tx, tenantId: string, alertId: string, action: string, actorName: string): Promise<void> {
  await sql`INSERT INTO mod_kiem_ke_ksnb.alert_history (tenant_id, alert_id, action, actor_name) VALUES (${tenantId}, ${alertId}::bigint, ${action}, ${actorName})`.execute(tx);
}
export async function alertHistory(tx: Tx, alertId: string) {
  return (await sql<{ at: Date; action: string; actor_name: string }>`SELECT at, action, actor_name FROM mod_kiem_ke_ksnb.alert_history WHERE alert_id = ${alertId}::bigint ORDER BY at, id`.execute(tx)).rows
    .map((r) => ({ at: iso(r.at)!, action: r.action, who: r.actor_name }));
}

// ------------------------------------------------------------------ tổng hợp (danh sách nhiệm vụ, KSNB)

const scopeOf = (col: string, b: readonly string[] | null) => (b ? (b.length ? sql`AND ${sql.ref(col)} IN (${sql.join([...b])})` : sql`AND false`) : sql``);
const DONE = sql`('da-chot', 'da-lap-bb', 'hoan-thanh')`;
const RESULT = sql`coalesce(d.c2, d.c1)`;

export type TaskStat = { total: number; counted: number; over: number; diff: number; diffValue: number };
/** Tiến độ / chênh lệch từng nhiệm vụ cho danh sách KK01. */
export async function taskStats(tx: Tx, ids: readonly string[]): Promise<Map<string, TaskStat>> {
  if (!ids.length) return new Map();
  const rows = (await sql<{ task_id: string; total: string; counted: string; over_n: string; diff_n: string; diff_value: string }>`
    SELECT d.task_id::text, count(*) AS total, count(${RESULT}) AS counted, count(*) FILTER (WHERE d.over) AS over_n,
           count(*) FILTER (WHERE ${RESULT} IS NOT NULL AND ${RESULT} <> coalesce(d.book_qty, 0)) AS diff_n,
           coalesce(round(sum(CASE WHEN ${RESULT} IS NULL THEN 0 ELSE (${RESULT} - coalesce(d.book_qty, 0)) * d.unit_cost END), 2), 0)::text AS diff_value
      FROM mod_kiem_ke_ksnb.count_lines d WHERE d.task_id IN (${sql.join(ids.map((i) => sql`${i}::bigint`))}) GROUP BY d.task_id`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.task_id, { total: Number(r.total), counted: Number(r.counted), over: Number(r.over_n), diff: Number(r.diff_n), diffValue: Number(r.diff_value) }]));
}

// [2026-12-30 03:43 PM kiennt] NT-KHO-020 — KSNB01 lọc theo nhóm hàng (đóng góp)
/** `group`: chỉ tính dòng hàng của một nhóm (mã nhóm hàng). */
export type Period = { from: string; to: string; branches: readonly string[] | null; group?: string };
const lineGroup = (g?: string) => (g ? sql`AND d.group_code = ${g}` : sql``);
const skuGroup = (g?: string) => (g ? sql`AND sku IN (SELECT p.sku FROM bizcity_read.products p WHERE p.group_code = ${g})` : sql``);
/** Các nhóm hàng có dòng đã kiểm trong kỳ — lựa chọn của ô lọc. */
export async function countedGroups(tx: Tx, p: Period): Promise<{ code: string; name: string }[]> {
  return (await sql<{ code: string; name: string }>`
    SELECT x.code, coalesce(g.name, x.code) AS name FROM (
      SELECT DISTINCT d.group_code AS code FROM mod_kiem_ke_ksnb.count_lines d JOIN mod_kiem_ke_ksnb.count_tasks t ON t.id = d.task_id
       WHERE t.status IN ${DONE} AND d.group_code <> '' AND t.count_date BETWEEN ${p.from}::date AND ${p.to}::date ${scopeOf('t.branch_code', p.branches)}) x
      LEFT JOIN bizcity_read.item_groups g ON g.code = x.code ORDER BY 2, 1`.execute(tx)).rows;
}
/** Dòng đã kiểm của nhiệm vụ đã chốt trong kỳ (theo ngày kiểm), gộp theo chi nhánh. */
export async function aggLines(tx: Tx, p: Period) {
  return (await sql<{ branch_code: string; counted: string; matched: string; over_n: string; book_value: string; abs_diff_value: string }>`
    SELECT t.branch_code, count(${RESULT}) AS counted, count(*) FILTER (WHERE ${RESULT} = coalesce(d.book_qty, 0)) AS matched,
           count(*) FILTER (WHERE d.over) AS over_n,
           coalesce(round(sum(greatest(coalesce(d.book_qty, 0), 0) * d.unit_cost), 2), 0)::text AS book_value,
           coalesce(round(sum(abs(coalesce(${RESULT}, 0) - coalesce(d.book_qty, 0)) * d.unit_cost) FILTER (WHERE ${RESULT} IS NOT NULL), 2), 0)::text AS abs_diff_value
      FROM mod_kiem_ke_ksnb.count_lines d JOIN mod_kiem_ke_ksnb.count_tasks t ON t.id = d.task_id
     WHERE t.status IN ${DONE} AND t.count_date BETWEEN ${p.from}::date AND ${p.to}::date ${scopeOf('t.branch_code', p.branches)} ${lineGroup(p.group)}
     GROUP BY t.branch_code`.execute(tx)).rows;
}
// [2026-12-30 09:34 AM kiennt] NT-KHO-020 — KPI-08 bỏ nhiệm vụ nháp và nhiệm vụ chưa tới hạn mà chưa chốt (đóng góp)
/** Nhiệm vụ đã đến hạn (hoặc đã chốt) trong kỳ / chốt đúng hạn; biên bản đã gửi đề xuất trong kỳ. */
export async function aggTasks(tx: Tx, p: Period) {
  return (await sql<{ branch_code: string; due_n: string; on_time: string; proposals: string }>`
    SELECT branch_code,
           count(*) FILTER (WHERE due_at::date BETWEEN ${p.from}::date AND ${p.to}::date AND status NOT IN ('nhap', 'da-huy') AND (due_at < now() OR closed_at IS NOT NULL)) AS due_n,
           count(*) FILTER (WHERE due_at::date BETWEEN ${p.from}::date AND ${p.to}::date AND status <> 'da-huy' AND closed_at IS NOT NULL AND closed_at <= due_at) AS on_time,
           count(*) FILTER (WHERE report_sent_at IS NOT NULL AND report_sent_at::date BETWEEN ${p.from}::date AND ${p.to}::date) AS proposals
      FROM mod_kiem_ke_ksnb.count_tasks WHERE true ${scopeOf('branch_code', p.branches)} GROUP BY branch_code`.execute(tx)).rows;
}
/** Cảnh báo: đã kết luận trong kỳ / đúng hạn, giá trị thất thoát kết luận vi phạm (từ biên bản), đang mở theo mức. */
export async function aggAlerts(tx: Tx, p: Period) {
  return (await sql<{ branch_code: string; concluded: string; on_time: string; loss_value: string; open_n: string; open_high: string; overdue: string }>`
    SELECT branch_code,
           count(*) FILTER (WHERE status = 'da-ket-luan' AND concluded_at::date BETWEEN ${p.from}::date AND ${p.to}::date) AS concluded,
           count(*) FILTER (WHERE status = 'da-ket-luan' AND concluded_at::date BETWEEN ${p.from}::date AND ${p.to}::date AND concluded_at <= due_at) AS on_time,
           coalesce(sum(value) FILTER (WHERE kind = 'nghi-that-thoat' AND conclusion = 'vi-pham' AND raised_at::date BETWEEN ${p.from}::date AND ${p.to}::date ${skuGroup(p.group)}), 0)::text AS loss_value,
           count(*) FILTER (WHERE status <> 'da-ket-luan') AS open_n,
           count(*) FILTER (WHERE status <> 'da-ket-luan' AND level = 'cao') AS open_high,
           count(*) FILTER (WHERE status <> 'da-ket-luan' AND due_at < now()) AS overdue
      FROM mod_kiem_ke_ksnb.alerts WHERE true ${scopeOf('branch_code', p.branches)} GROUP BY branch_code`.execute(tx)).rows;
}
// [2026-12-30 02:37 PM kiennt] NT-KHO-020 — số đếm của nhiều phiếu cho kiểm soát nội bộ xem lại (đóng góp)
export type CountedLine = {
  taskCode: string; branchCode: string; warehouseCode: string; countDate: string; status: TaskStatus; outside: boolean; sku: string; name: string; unit: string;
  book: number | null; c1: number | null; c1By: string; c1At: string | null; c1Device: string; c2: number | null; c2By: string; c2At: string | null; c2Device: string;
  result: number | null; diff: number | null; diffValue: number | null; over: boolean; notFound: boolean; photos: number; note: string;
};
/** Mọi dòng đã có số đếm và hàng ngoài danh sách của các nhiệm vụ, nhiệm vụ mới nhất trước. Người, lúc và thiết bị lấy từ lần gửi cuối của mỗi lượt đếm. */
export async function countedLines(tx: Tx, taskIds: readonly string[], limit: number): Promise<CountedLine[]> {
  if (!taskIds.length) return [];
  const ids = sql.join(taskIds.map((id) => sql`${id}::bigint`));
  const rows = (await sql<{
    code: string; branch_code: string; warehouse_code: string; count_date: string; status: TaskStatus; outside: boolean; sku: string; name: string; base_unit: string;
    book: string | null; c1: string | null; c1_name: string | null; c1_time: Date | null; c1_device: string | null; c2: string | null; c2_name: string | null; c2_time: Date | null;
    c2_device: string | null; diff_value: string | null; is_over: boolean; not_found: boolean; photos: number; note: string;
  }>`
    WITH last_log AS (
      SELECT DISTINCT ON (g.task_id, g.sku, g.action LIKE 'Đếm lần hai%') g.task_id, g.sku, g.action LIKE 'Đếm lần hai%' AS second, g.actor_name, g.at, g.device
        FROM mod_kiem_ke_ksnb.count_logs g WHERE g.task_id IN (${ids}) AND g.sku IS NOT NULL AND g.client_id IS NOT NULL
       ORDER BY g.task_id, g.sku, g.action LIKE 'Đếm lần hai%', g.id DESC
    ), r AS (
      SELECT d.task_id, d.id, false AS outside, d.sku, d.name, d.base_unit, d.book_qty::text AS book, d.c1::text AS c1, a.actor_name AS c1_name, coalesce(a.at, d.c1_at) AS c1_time,
             a.device AS c1_device, d.c2::text AS c2, b.actor_name AS c2_name, coalesce(b.at, d.c2_at) AS c2_time, b.device AS c2_device,
             round((${RESULT} - coalesce(d.book_qty, 0)) * d.unit_cost, 2)::text AS diff_value, d.over AS is_over, d.not_found, d.photos, d.note
        FROM mod_kiem_ke_ksnb.count_lines d
        LEFT JOIN last_log a ON a.task_id = d.task_id AND a.sku = d.sku AND NOT a.second
        LEFT JOIN last_log b ON b.task_id = d.task_id AND b.sku = d.sku AND b.second AND d.c2 IS NOT NULL
       WHERE d.task_id IN (${ids}) AND ${RESULT} IS NOT NULL
      UNION ALL
      SELECT o.task_id, o.id, true, o.code, o.name, '', NULL, o.qty::text, o.by_name, o.at, NULL, NULL, NULL, NULL, NULL, NULL, false, false, o.photos, o.note
        FROM mod_kiem_ke_ksnb.outside_items o WHERE o.task_id IN (${ids})
    )
    SELECT t.code, t.branch_code, t.warehouse_code, t.count_date::text, t.status, r.* FROM r JOIN mod_kiem_ke_ksnb.count_tasks t ON t.id = r.task_id
     ORDER BY t.count_date DESC, t.code DESC, r.outside, r.id LIMIT ${limit}`.execute(tx)).rows;
  return rows.map((r) => {
    const result = n(r.c2 ?? r.c1);
    return {
      taskCode: r.code, branchCode: r.branch_code, warehouseCode: r.warehouse_code, countDate: r.count_date, status: r.status, outside: r.outside, sku: r.sku, name: r.name, unit: r.base_unit,
      book: n(r.book), c1: n(r.c1), c1By: r.c1_name ?? '', c1At: iso(r.c1_time), c1Device: r.c1_device ?? '', c2: n(r.c2), c2By: r.c2_name ?? '', c2At: iso(r.c2_time), c2Device: r.c2_device ?? '',
      result, diff: r.outside || result == null ? null : Math.round((result - Number(r.book ?? 0)) * 10_000) / 10_000, diffValue: n(r.diff_value),
      over: r.is_over, notFound: r.not_found, photos: r.photos, note: r.note,
    };
  });
}
export type NearLot = { branchCode: string; warehouseCode: string; sku: string; lotNo: string; expDate: string; qty: number };
/** Lô còn tồn, hạn dùng ≤ hôm nay + n ngày (đã quá hạn cũng tính). */
export async function nearLots(tx: Tx, branches: readonly string[] | null, days: number, group?: string, limit = 5000): Promise<NearLot[]> {
  return (await sql<{ branch_code: string; warehouse_code: string; sku: string; lot_no: string; exp_date: string; qty: string }>`
    SELECT branch_code, warehouse_code, sku, lot_no, exp_date::text, qty::text FROM bizcity_read.lot_on_hand
     WHERE qty > 0 AND exp_date IS NOT NULL AND exp_date <= current_date + ${days}::int ${scopeOf('branch_code', branches)} ${skuGroup(group)}
     ORDER BY exp_date, branch_code, sku LIMIT ${limit}`.execute(tx)).rows
    .map((r) => ({ branchCode: r.branch_code, warehouseCode: r.warehouse_code, sku: r.sku, lotNo: r.lot_no, expDate: r.exp_date, qty: Number(r.qty) }));
}
export type DiffLine = { taskCode: string; branchCode: string; countDate: string; sku: string; name: string; book: number; result: number; diff: number; cost: number; diffValue: number };
/** Dòng lệch của nhiệm vụ đã chốt trong kỳ, xếp theo |giá trị lệch| giảm dần. */
export async function diffLines(tx: Tx, p: Period, limit = 200, sku?: string): Promise<DiffLine[]> {
  return (await sql<{ code: string; branch_code: string; count_date: string; sku: string; name: string; book: string; result: string; cost: string; diff_value: string }>`
    SELECT t.code, t.branch_code, t.count_date::text, d.sku, d.name, coalesce(d.book_qty, 0)::text AS book, ${RESULT}::text AS result, d.unit_cost::text AS cost,
           round((${RESULT} - coalesce(d.book_qty, 0)) * d.unit_cost, 2)::text AS diff_value
      FROM mod_kiem_ke_ksnb.count_lines d JOIN mod_kiem_ke_ksnb.count_tasks t ON t.id = d.task_id
     WHERE t.status IN ${DONE} AND t.count_date BETWEEN ${p.from}::date AND ${p.to}::date ${scopeOf('t.branch_code', p.branches)}
       AND ${RESULT} IS NOT NULL AND ${RESULT} <> coalesce(d.book_qty, 0) ${sku ? sql`AND d.sku = ${sku}` : sql``} ${lineGroup(p.group)}
     ORDER BY abs((${RESULT} - coalesce(d.book_qty, 0)) * d.unit_cost) DESC, t.code, d.sku LIMIT ${limit}`.execute(tx)).rows
    .map((r) => ({ taskCode: r.code, branchCode: r.branch_code, countDate: r.count_date, sku: r.sku, name: r.name, book: Number(r.book), result: Number(r.result),
      diff: Number(r.result) - Number(r.book), cost: Number(r.cost), diffValue: Number(r.diff_value) }));
}
/** Tỷ lệ chênh lệch kiểm kê của chi nhánh trong tháng (GĐ-08 nguồn 1): Σ|giá trị lệch| và Σ giá trị sổ của nhiệm vụ đã chốt. */
export async function monthRate(tx: Tx, branch: string, month: string): Promise<{ absDiff: number; book: number }> {
  const r = (await sql<{ a: string; b: string }>`
    SELECT coalesce(round(sum(abs(coalesce(${RESULT}, 0) - coalesce(d.book_qty, 0)) * d.unit_cost) FILTER (WHERE ${RESULT} IS NOT NULL), 2), 0)::text AS a,
           coalesce(round(sum(greatest(coalesce(d.book_qty, 0), 0) * d.unit_cost), 2), 0)::text AS b
      FROM mod_kiem_ke_ksnb.count_lines d JOIN mod_kiem_ke_ksnb.count_tasks t ON t.id = d.task_id
     WHERE t.branch_code = ${branch} AND t.status IN ${DONE} AND to_char(t.count_date, 'YYYY-MM') = ${month}`.execute(tx)).rows[0];
  return { absDiff: Number(r?.a ?? 0), book: Number(r?.b ?? 0) };
}
export type Move = { docKey: string; docNo: string; docType: string; docDate: string; receivedAt: string | null; kind: string; warehouseCode: string; qty: number; partner: string };
/** Dòng sổ kho của một mã ở chi nhánh trong khoảng ngày (thẻ kho). */
export async function movesOf(tx: Tx, branch: string, sku: string, from: string, to: string): Promise<Move[]> {
  return (await sql<{ doc_key: string; doc_no: string; doc_type: string; doc_date: string; received_at: Date | null; kind: string; warehouse_code: string; qty: string; partner_name: string | null }>`
    SELECT doc_key, doc_no, doc_type, doc_date::text, received_at, kind, warehouse_code, qty::text, partner_name FROM bizcity_read.stock_moves
     WHERE branch_code = ${branch} AND sku = ${sku} AND doc_date BETWEEN ${from}::date AND ${to}::date
     ORDER BY doc_date, received_at NULLS FIRST, doc_key, line_no LIMIT 3000`.execute(tx)).rows
    .map((r) => ({ docKey: r.doc_key, docNo: r.doc_no, docType: r.doc_type, docDate: r.doc_date, receivedAt: iso(r.received_at), kind: r.kind, warehouseCode: r.warehouse_code,
      qty: Number(r.qty), partner: r.partner_name ?? '' }));
}
/** Tổng phát sinh của mã từ một ngày trở đi (để lùi ra số đầu kỳ từ tồn hiện có). */
export async function movedSince(tx: Tx, branch: string, sku: string, from: string): Promise<number> {
  const r = (await sql<{ q: string | null }>`SELECT sum(qty)::text AS q FROM bizcity_read.stock_moves WHERE branch_code = ${branch} AND sku = ${sku} AND doc_date >= ${from}::date`.execute(tx)).rows[0];
  return Number(r?.q ?? 0);
}
/** Các dòng sổ kho của một chứng từ. */
export async function docLines(tx: Tx, docKey: string) {
  return (await sql<{ branch_code: string; warehouse_code: string; doc_no: string; doc_type: string; doc_date: string; received_at: Date | null; kind: string; sku: string; name: string; unit: string; qty: string; partner_code: string | null; partner_name: string | null }>`
    SELECT branch_code, warehouse_code, doc_no, doc_type, doc_date::text, received_at, kind, sku, name, unit, qty::text, partner_code, partner_name
      FROM bizcity_read.stock_moves WHERE doc_key = ${docKey} ORDER BY line_no LIMIT 2000`.execute(tx)).rows;
}
/** Tìm mặt hàng theo tên / mã (gõ tay ở KK02). */
export async function searchProducts(tx: Tx, q: string, limit = 20): Promise<Product[]> {
  const like = `%${q.trim().replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  return (await sql<{ sku: string; name: string; unit: string; group_code: string | null; barcode: string | null }>`
    SELECT sku, name, unit, group_code, barcode FROM bizcity_read.products WHERE is_active IS DISTINCT FROM false AND (sku ILIKE ${like} OR name ILIKE ${like})
     ORDER BY (sku ILIKE ${q.trim()}) DESC, sku LIMIT ${limit}`.execute(tx)).rows
    .map((r) => ({ sku: r.sku, name: r.name, unit: r.unit ?? '', group: r.group_code ?? '', barcode: r.barcode ?? '', active: true }));
}
export async function openAlertByKey(tx: Tx, key: string): Promise<string | null> {
  return (await sql<{ code: string }>`SELECT code FROM mod_kiem_ke_ksnb.alerts WHERE dedupe_key = ${key} AND status <> 'da-ket-luan' LIMIT 1`.execute(tx)).rows[0]?.code ?? null;
}
