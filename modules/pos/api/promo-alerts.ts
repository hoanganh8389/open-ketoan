/**
 * Cảnh báo khuyến mại của BH18 thẻ Kiểm soát (phiếu NT-BH-092) — lưu / đồng bộ / gắn trạng thái vào dòng của thẻ, đổi trạng thái, lịch sử.
 * - Theo đơn: ghi lúc máy chủ nhận đơn máy bán (order-service) / nhận sự kiện duyệt phiếu bán BH10 (subscriber); mở thẻ nạp bù đơn trong kỳ
 *   chưa có cảnh báo (đơn cũ trước ngày chạy, hoặc lúc nhận đơn không đọc được sổ chính sách). Không tự đóng — trừ cảnh báo nhầm
 *   "Không có bản hiệu lực" của chương trình BH12 (NT-BH-094 S2, `closeNoVersionAlerts`).
 * - Theo chương trình: tính lại khi mở thẻ trên cả chuỗi (không theo bộ lọc của người mở) — điều kiện mới → dòng Mới; điều kiện hết → tự Đã xử lý
 *   "Hết điều kiện" (đang mở) / kết thúc đợt (đã đóng); quay lại → dòng mới. Ngân sách chỉ tính khi người mở được xem giá vốn (pos:report).
 * Không cron, không gửi tin. Không lên sổ.
 */
// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092: lưu / đồng bộ cảnh báo khuyến mại, đổi trạng thái, lịch sử (đóng góp)
import { Errors, sql, type ActionContext } from '@bizcity/module-sdk';
import {
  AUTO_NOTE, OPEN_STATUSES, PROGRAM_KINDS, SYSTEM_ACTOR, SYSTEM_NAME, alertKey, canHandleIn, canSee, dedupe, findingAlert, giftAlert, manualAlert,
  GIFT_CHECK_KINDS, offlineAlert, orderAlertsOf, programAlertsOf, syncPlan, transition,
  type AlertCandidate, type AlertStatus, type LiveProgramAlert, type ProgramAlertKind, type TargetStatus,
} from './domain/promo-alerts.js';
import type { CtlOrder, CtlPolicy } from './domain/promo-control.js';
// [2026-12-05 08:39 AM Võ Hoàng] NGHIEM-THU — NT-BH-094 S2: tự đóng cảnh báo nhầm "Không có bản hiệu lực" của chương trình BH12 (đóng góp)
import { NO_VERSION_PREFIX, noVersionCleanup } from './domain/promo-control.js';
import { policyBook, promoControl, type ControlFilter, type ControlResult } from './promo-control.js';
import type { Tx } from './promo.js';

export const HANDLE_PERMISSION = 'pos:promo-alert-handle';
const COST_PERMISSION = 'pos:report';

/** Trạng thái gắn vào một dòng của thẻ Kiểm soát. */
export type AlertView = {
  id: number; kind: string; status: AlertStatus; note: string | null; handledBy: string | null; handledAt: string | null; closedReason: 'user' | 'auto' | null;
  createdAt: string; canHandle: boolean;
};
type AlertRow = {
  id: string; scope: 'order' | 'program'; kind: string; alert_key: string; branch_code: string; branches: string[]; policy_key: string; source: string | null;
  ref_id: string | null; ref_code: string | null; business_date: string | null; detail: Record<string, unknown>; status: AlertStatus; note: string | null;
  handled_by_name: string | null; handled_at: string | null; closed_reason: 'user' | 'auto' | null; created_at: string; cleared_at: string | null;
};
const COLS = sql`id::text AS id, scope, kind, alert_key, branch_code, branches, policy_key, source, ref_id, ref_code, business_date::text AS business_date, detail, status, note,
  handled_by_name, to_char(handled_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS handled_at, closed_reason,
  to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS created_at,
  to_char(cleared_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS cleared_at`;

async function log(tx: Tx, tenantId: string | number, alertId: string | number, from: AlertStatus | null, to: AlertStatus, note: string | null, actor: string, actorName: string | null) {
  await sql`INSERT INTO mod_pos.promo_alert_log (tenant_id, alert_id, from_status, to_status, note, actor, actor_name)
    VALUES (${tenantId}, ${alertId}, ${from}, ${to}, ${note}, ${actor}, ${actorName})`.execute(tx);
}

/** Ghi cảnh báo còn thiếu (đã có cùng khoá — theo đơn: mọi lúc; theo chương trình: đợt chưa kết thúc — thì bỏ qua). Trả số dòng mới. */
export async function recordAlerts(tx: Tx, tenantId: string | number, cands: readonly AlertCandidate[]): Promise<number> {
  let added = 0;
  for (const c of dedupe(cands)) {
    const values = sql`(${tenantId}, ${c.scope}, ${c.kind}, ${c.key}, ${c.branchCode}, ${c.branches}::text[], ${c.policyKey}, ${c.source}, ${c.refId}, ${c.refCode},
      ${c.date}::date, ${JSON.stringify(c.detail)}::jsonb)`;
    const head = sql`INSERT INTO mod_pos.promo_alerts (tenant_id, scope, kind, alert_key, branch_code, branches, policy_key, source, ref_id, ref_code, business_date, detail) VALUES`;
    const r = c.scope === 'order'
      ? await sql<{ id: string }>`${head} ${values} ON CONFLICT (tenant_id, alert_key) WHERE scope = 'order' DO NOTHING RETURNING id`.execute(tx)
      : await sql<{ id: string }>`${head} ${values} ON CONFLICT (tenant_id, alert_key) WHERE scope = 'program' AND cleared_at IS NULL DO NOTHING RETURNING id`.execute(tx);
    const id = r.rows[0]?.id;
    if (id) {
      added += 1;
      await log(tx, tenantId, id, null, 'new', 'Phát sinh', SYSTEM_ACTOR, null);
    }
  }
  return added;
}

/** Đồng bộ cảnh báo theo chương trình (E5) cho các loại `kinds` đã tính được ở lần này. */
export async function syncProgramAlerts(tx: Tx, tenantId: string | number, cands: readonly AlertCandidate[], kinds: readonly ProgramAlertKind[]) {
  if (!kinds.length) return { added: 0, autoClosed: 0 };
  const live = (await sql<{ id: string; alert_key: string; kind: ProgramAlertKind; status: AlertStatus }>`
    SELECT id::text AS id, alert_key, kind, status FROM mod_pos.promo_alerts
     WHERE scope = 'program' AND cleared_at IS NULL AND kind IN (${sql.join([...kinds])})`.execute(tx)).rows
    .map((r): LiveProgramAlert => ({ id: Number(r.id), key: r.alert_key, kind: r.kind, status: r.status }));
  const plan = syncPlan(live, cands, kinds);
  for (const x of plan.refresh) {
    await sql`UPDATE mod_pos.promo_alerts SET detail = ${JSON.stringify(x.detail)}::jsonb
      WHERE id = ${x.id} AND cleared_at IS NULL AND detail IS DISTINCT FROM ${JSON.stringify(x.detail)}::jsonb`.execute(tx);
  }
  let autoClosed = 0;
  if (plan.autoClose.length) {
    const closed = (await sql<{ id: string; old: AlertStatus }>`
      UPDATE mod_pos.promo_alerts a SET status = 'done', note = ${AUTO_NOTE}, handled_by = ${SYSTEM_ACTOR}, handled_by_name = ${SYSTEM_NAME}, handled_at = now(),
             closed_reason = 'auto', cleared_at = now()
        FROM (SELECT id, status AS old FROM mod_pos.promo_alerts WHERE id IN (${sql.join(plan.autoClose)}) AND cleared_at IS NULL AND status IN ('new', 'seen') FOR UPDATE) o
       WHERE a.id = o.id
      RETURNING a.id::text AS id, o.old`.execute(tx)).rows;
    for (const c of closed) await log(tx, tenantId, c.id, c.old, 'done', AUTO_NOTE, SYSTEM_ACTOR, SYSTEM_NAME);
    autoClosed = closed.length;
  }
  if (plan.clear.length) {
    await sql`UPDATE mod_pos.promo_alerts SET cleared_at = now() WHERE id IN (${sql.join(plan.clear)}) AND cleared_at IS NULL`.execute(tx);
  }
  const added = await recordAlerts(tx, tenantId, plan.insert);
  return { added, autoClosed };
}

/**
 * NT-BH-094 S2: trước bản này thẻ Kiểm soát không đọc chương trình bán BH12 (`sale.program.*`) nên mỗi đơn dùng chương trình đó có cảnh báo
 * "Không có bản hiệu lực". Mở thẻ (kỳ `f`, đúng các đơn máy bán vừa tính lại) → cảnh báo nhầm đang mở mà lần tính lại không còn thì tự
 * Đã xử lý "Hết điều kiện" (ghi lịch sử); còn khoá mà câu khác thì cập nhật ảnh chụp; vẫn không có bản thật thì giữ. Đơn đã huỷ không xét.
 */
export async function closeNoVersionAlerts(tx: Tx, tenantId: string | number, cands: readonly AlertCandidate[], f: ControlFilter) {
  if (f.empty) return { autoClosed: 0, refreshed: 0 };
  const bf = f.branches.length ? sql`AND a.branch_code = ANY(${f.branches}::text[])` : sql``;
  const live = (await sql<{ id: string; alert_key: string; message: string | null }>`
    SELECT a.id::text AS id, a.alert_key, a.detail->>'message' AS message FROM mod_pos.promo_alerts a
     WHERE a.scope = 'order' AND a.source = 'pos' AND a.kind = 'date' AND a.status IN ('new', 'seen')
       AND a.business_date BETWEEN ${f.from} AND ${f.to} ${bf}
       AND a.detail->>'message' LIKE ${`${NO_VERSION_PREFIX}%`}
       AND EXISTS (SELECT 1 FROM mod_pos.orders o WHERE o.order_id = a.ref_id AND o.status <> 'cancelled')`.execute(tx)).rows;
  if (!live.length) return { autoClosed: 0, refreshed: 0 };
  const plan = noVersionCleanup(live.map((r) => ({ id: Number(r.id), key: r.alert_key, message: r.message ?? '' })), cands.filter((c) => c.scope === 'order'));
  for (const x of plan.refresh) {
    await sql`UPDATE mod_pos.promo_alerts SET detail = ${JSON.stringify(x.detail)}::jsonb WHERE id = ${x.id}`.execute(tx);
  }
  let autoClosed = 0;
  if (plan.autoClose.length) {
    const closed = (await sql<{ id: string; old: AlertStatus }>`
      UPDATE mod_pos.promo_alerts a SET status = 'done', note = ${AUTO_NOTE}, handled_by = ${SYSTEM_ACTOR}, handled_by_name = ${SYSTEM_NAME}, handled_at = now(),
             closed_reason = 'auto'
        FROM (SELECT id, status AS old FROM mod_pos.promo_alerts WHERE id IN (${sql.join(plan.autoClose)}) AND status IN ('new', 'seen') FOR UPDATE) o
       WHERE a.id = o.id
      RETURNING a.id::text AS id, o.old`.execute(tx)).rows;
    for (const c of closed) await log(tx, tenantId, c.id, c.old, 'done', AUTO_NOTE, SYSTEM_ACTOR, SYSTEM_NAME);
    autoClosed = closed.length;
  }
  return { autoClosed, refreshed: plan.refresh.length };
}

/**
 * Cảnh báo theo đơn lúc máy chủ nhận đơn máy bán (E6): đọc bản chương trình ngày bán; không đọc được → chỉ ghi phần không cần chính sách
 * (giảm tay, quà tay, vượt hạn mức khi mất mạng); mở thẻ sẽ nạp bù phần còn lại.
 */
export async function receiveAlerts(ctx: ActionContext, o: CtlOrder, offlineOver: readonly string[]): Promise<AlertCandidate[]> {
  const keys = new Set([...o.lines.map((l) => l.policyRef?.key), ...(o.gifts ?? []).map((g) => g.policyKey), ...offlineOver].filter((k): k is string => Boolean(k)));
  let policyAt: ((date: string, key: string) => CtlPolicy | undefined) | undefined = () => undefined;
  if (keys.size) {
    try {
      const m = await policyBook(ctx).at(o.date);
      policyAt = (_d, k) => m.get(k);
    } catch {
      policyAt = undefined; // nuot-loi: sổ chính sách không trả lời → bỏ phần cần chính sách, mở thẻ Kiểm soát nạp bù (không chặn bán)
    }
  }
  return orderAlertsOf(o, policyAt, { offlineOver });
}

function toView(a: AlertRow, canHandle: boolean, scope: readonly string[] | null): AlertView {
  return {
    id: Number(a.id), kind: a.kind, status: a.status, note: a.note, handledBy: a.handled_by_name, handledAt: a.handled_at, closedReason: a.closed_reason,
    createdAt: a.created_at, canHandle: canHandle && canHandleIn(a.branches, scope),
  };
}

type WithAlert<T> = T & { alert: AlertView | null };
export type ControlWithAlerts = Omit<ControlResult, 'findings' | 'manual' | 'manualGifts' | 'quotas' | 'limits' | 'budgets' | 'expiring' | 'offlineOver'> & {
  findings: WithAlert<ControlResult['findings'][number]>[];
  manual: WithAlert<ControlResult['manual'][number]>[];
  manualGifts: WithAlert<ControlResult['manualGifts'][number]>[];
  quotas: WithAlert<ControlResult['quotas'][number]>[];
  limits: WithAlert<ControlResult['limits'][number]>[];
  budgets: WithAlert<ControlResult['budgets'][number]>[];
  expiring: WithAlert<ControlResult['expiring'][number]>[];
  offlineOver: WithAlert<ControlResult['offlineOver'][number]>[];
  /** Dòng lệch phạm vi / chồng áp riêng của phiếu bán BH10 (ghi lúc duyệt phiếu) trong kỳ. */
  docFindings: (Record<string, unknown> & { source: 'phieu-ban'; alert: AlertView })[];
  /** NT-BH-100: tặng thừa / dòng giá 0 không có chương trình (đơn máy bán + phiếu BH10) trong kỳ — đọc thẳng từ cảnh báo đã ghi lúc nhận đơn / duyệt phiếu. */
  giftIssues: (Record<string, unknown> & { kind: 'gift-over' | 'zero-price'; source: string; alert: AlertView })[];
  /** Cảnh báo theo chương trình đã kết thúc đợt (hết điều kiện) trong kỳ — để xem lại khi lọc Đã xử lý / Tất cả. */
  closedAlerts: { expiring: Record<string, unknown>[]; quotas: Record<string, unknown>[]; limits: Record<string, unknown>[]; budgets: Record<string, unknown>[] };
  canHandleAlerts: boolean;
};

/**
 * Mở thẻ Kiểm soát: nạp bù cảnh báo theo đơn của kỳ đang xem, đồng bộ cảnh báo theo chương trình (cả chuỗi), gắn trạng thái vào từng dòng,
 * thêm dòng BH10 và đợt chương trình đã kết thúc trong kỳ, đếm cảnh báo chưa xử lý (Mới + Đã xem) người mở thấy được.
 */
export async function withAlerts(ctx: ActionContext, r: ControlResult, f: ControlFilter): Promise<ControlWithAlerts> {
  const scope = ctx.branchScope;
  const canCost = ctx.can(COST_PERMISSION);
  const canHandle = ctx.can(HANDLE_PERMISSION);
  const orderCands = dedupe([
    ...r.findings.map((x) => findingAlert(x)), ...r.manual.map(manualAlert), ...r.manualGifts.map(giftAlert), ...r.offlineOver.map(offlineAlert),
  ]);
  // Chương trình: tính trên cả chuỗi để tự đóng không phụ thuộc bộ lọc / phạm vi cửa hàng của người mở.
  const full = f.branches.length || f.empty ? await promoControl(ctx, { ...f, branches: [], empty: false }, { programOnly: true, canCost }) : r;
  const policyBranches = new Map<string, string[]>();
  for (const p of [...full.expired, ...full.running, ...full.expiring]) policyBranches.set(p.key, p.branches);
  const progCands = programAlertsOf({ expiring: full.expiring, quotas: full.quotas, limits: full.limits, budgets: full.budgets }, (k) => policyBranches.get(k) ?? []);
  const kinds = PROGRAM_KINDS.filter((k) => k !== 'budget' || canCost);
  const fromTo = { from: f.from, to: f.to };
  const loaded = await ctx.data.module(async (tx: Tx) => {
    const tenantId = ctx.tenant.id;
    const added = await recordAlerts(tx, tenantId, orderCands);
    const stale = await closeNoVersionAlerts(tx, tenantId, orderCands, f);
    const sync = await syncProgramAlerts(tx, tenantId, progCands, kinds);
    const keys = [...orderCands.map((c) => c.key), ...progCands.map((c) => c.key)];
    const byKey = keys.length ? (await sql<AlertRow>`SELECT ${COLS} FROM mod_pos.promo_alerts
      WHERE alert_key = ANY(${keys}::text[]) AND (scope = 'order' OR cleared_at IS NULL)`.execute(tx)).rows : [];
    const bf = f.branches.length ? sql`AND branch_code = ANY(${f.branches}::text[])` : sql``;
    const docs = f.empty ? [] : (await sql<AlertRow>`SELECT ${COLS} FROM mod_pos.promo_alerts
      WHERE scope = 'order' AND source = 'phieu-ban' AND kind <> ALL(${[...GIFT_CHECK_KINDS]}::text[]) AND business_date BETWEEN ${fromTo.from} AND ${fromTo.to} ${bf}
      ORDER BY business_date, ref_code, id`.execute(tx)).rows;
    // NT-BH-100: tặng thừa / dòng giá 0 của kỳ (cả máy bán và BH10).
    const gifts = f.empty ? [] : (await sql<AlertRow>`SELECT ${COLS} FROM mod_pos.promo_alerts
      WHERE scope = 'order' AND kind = ANY(${[...GIFT_CHECK_KINDS]}::text[]) AND business_date BETWEEN ${fromTo.from} AND ${fromTo.to} ${bf}
      ORDER BY business_date, ref_code, id`.execute(tx)).rows;
    const closed = (await sql<AlertRow>`SELECT ${COLS} FROM mod_pos.promo_alerts
      WHERE scope = 'program' AND cleared_at IS NOT NULL AND kind IN (${sql.join([...kinds])})
        AND (cleared_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN ${fromTo.from} AND ${fromTo.to}
      ORDER BY cleared_at DESC, id DESC LIMIT 500`.execute(tx)).rows;
    return { added, sync, stale, byKey, docs, gifts, closed };
  });
  ctx.meta('alertsAdded', loaded.added + loaded.sync.added);
  ctx.meta('alertsAutoClosed', loaded.sync.autoClosed + loaded.stale.autoClosed);
  const view = new Map(loaded.byKey.map((a) => [a.alert_key, toView(a, canHandle, scope)]));
  const at = <T>(row: T, key: string): WithAlert<T> => ({ ...row, alert: view.get(key) ?? null });
  const seeIn = f.branches.length ? f.branches : scope;
  const docFindings = loaded.docs.filter((a) => canSee(a.branches, scope))
    .map((a) => ({ ...a.detail, source: 'phieu-ban' as const, alert: toView(a, canHandle, scope) }));
  const giftIssues = loaded.gifts.filter((a) => canSee(a.branches, scope))
    .map((a) => ({ ...a.detail, kind: a.kind as 'gift-over' | 'zero-price', source: a.source ?? 'pos', alert: toView(a, canHandle, scope) }));
  const closedOf = (kind: ProgramAlertKind) => loaded.closed.filter((a) => a.kind === kind && canSee(a.branches, seeIn))
    .map((a) => ({ ...a.detail, alert: toView(a, canHandle, scope), clearedAt: a.cleared_at }));
  const out: ControlWithAlerts = {
    ...r,
    findings: r.findings.map((x) => at(x, alertKey.finding(x))),
    manual: r.manual.map((x) => at(x, alertKey.manual(x))),
    manualGifts: r.manualGifts.map((x) => at(x, alertKey.gift(x))),
    offlineOver: r.offlineOver.map((x) => at(x, alertKey.offline(x))),
    quotas: r.quotas.map((x) => at(x, alertKey.quota(x))),
    limits: r.limits.map((x) => at(x, alertKey.limit(x))),
    budgets: r.budgets.map((x) => at(x, alertKey.budget(x))),
    expiring: r.expiring.map((x) => at(x, alertKey.expiring(x))),
    docFindings,
    giftIssues,
    closedAlerts: { expiring: closedOf('expiring'), quotas: closedOf('quota'), limits: closedOf('limit'), budgets: closedOf('budget') },
    canHandleAlerts: canHandle,
  };
  const live = [
    ...out.findings, ...out.manual, ...out.manualGifts, ...out.offlineOver, ...out.quotas, ...out.limits, ...out.budgets.filter((b) => b.level), ...out.expiring, ...out.docFindings, ...out.giftIssues,
  ].map((x) => x.alert).filter((a): a is AlertView => a !== null);
  const uniq = new Map(live.map((a) => [a.id, a]));
  out.summary = {
    ...r.summary, alertsOpen: [...uniq.values()].filter((a) => OPEN_STATUSES.includes(a.status)).length,
    // NT-BH-100: số dòng tặng thừa / dòng giá 0 không có chương trình trong kỳ.
    giftOver: giftIssues.filter((x) => x.kind === 'gift-over').length, zeroPrice: giftIssues.filter((x) => x.kind === 'zero-price').length,
  } as ControlResult['summary'] & { alertsOpen: number; giftOver: number; zeroPrice: number };
  return out;
}

/** Đọc một cảnh báo người dùng được thấy; không thấy (cửa hàng khác, ngân sách khi không được xem giá vốn) → không có. */
async function visibleAlert(tx: Tx, ctx: ActionContext, id: number, lock = false): Promise<AlertRow | null> {
  const a = (await sql<AlertRow>`SELECT ${COLS} FROM mod_pos.promo_alerts WHERE id = ${id} ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0];
  if (!a || !canSee(a.branches, ctx.branchScope)) return null;
  if (a.kind === 'budget' && !ctx.can(COST_PERMISSION)) return null;
  return a;
}

/**
 * Đổi trạng thái nhiều cảnh báo (E2, E4): Đã xem / Đã xử lý / Bỏ qua (hai trạng thái sau bắt ghi chú). Cả lô hoặc không: một cảnh báo không thấy
 * → không có; ngoài cửa hàng được xử lý → cấm; sai bước → lỗi kiểm có `field`. Mỗi lần đổi ghi lịch sử.
 */
export async function updateAlerts(ctx: ActionContext, ids: readonly number[], status: TargetStatus, note: string | undefined) {
  return ctx.data.module(async (tx: Tx) => {
    const rows: AlertRow[] = [];
    for (const id of [...new Set(ids)].sort((a, b) => a - b)) {
      const a = await visibleAlert(tx, ctx, id, true);
      if (!a) throw Errors.notFound(`cảnh báo ${id}`);
      if (!canHandleIn(a.branches, ctx.branchScope)) {
        throw Errors.forbidden(`Cảnh báo ${id} thuộc cả chuỗi / cửa hàng ngoài phạm vi của bạn — nhờ người không giới hạn cửa hàng xử lý`);
      }
      rows.push(a);
    }
    const plan = rows.map((a) => ({ a, t: transition(a.status, status, note) }));
    const bad = plan.find((p) => !p.t.ok);
    if (bad && !bad.t.ok) throw Errors.validation(bad.t.message, { field: bad.t.field, items: plan.filter((p) => !p.t.ok).map((p) => Number(p.a.id)) });
    let changed = 0;
    for (const { a, t } of plan) {
      if (!t.ok || !t.changed) continue;
      const closing = status !== 'seen';
      await sql`UPDATE mod_pos.promo_alerts SET status = ${status}, handled_by = ${ctx.actor.id}, handled_by_name = ${ctx.actor.name || null}, handled_at = now(),
        ${closing ? sql`note = ${t.note}, closed_reason = 'user'` : sql`note = note`} WHERE id = ${a.id}`.execute(tx);
      await log(tx, ctx.tenant.id, a.id, a.status, status, t.note, ctx.actor.id, ctx.actor.name || null);
      changed += 1;
    }
    const after = (await sql<AlertRow>`SELECT ${COLS} FROM mod_pos.promo_alerts WHERE id IN (${sql.join(rows.map((a) => Number(a.id)))}) ORDER BY id`.execute(tx)).rows;
    return { changed, items: after.map((a) => toView(a, true, ctx.branchScope)) };
  });
}

/** Một cảnh báo + lịch sử đổi trạng thái (E2). */
export async function alertLog(ctx: ActionContext, id: number) {
  return ctx.data.module(async (tx: Tx) => {
    const a = await visibleAlert(tx, ctx, id);
    if (!a) return null;
    const history = (await sql<{ from_status: AlertStatus | null; to_status: AlertStatus; note: string | null; actor_name: string | null; actor: string; at: string }>`
      SELECT from_status, to_status, note, actor, actor_name, to_char(at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI:SS') AS at
        FROM mod_pos.promo_alert_log WHERE alert_id = ${id} ORDER BY at, id`.execute(tx)).rows;
    return {
      alert: {
        ...toView(a, ctx.can(HANDLE_PERMISSION), ctx.branchScope), scope: a.scope, branch: a.branch_code, policyKey: a.policy_key, source: a.source,
        refId: a.ref_id, refCode: a.ref_code, date: a.business_date, clearedAt: a.cleared_at, detail: a.detail,
      },
      history: history.map((h) => ({ from: h.from_status, to: h.to_status, note: h.note, actor: h.actor === SYSTEM_ACTOR ? (h.actor_name ?? 'Phần mềm') : (h.actor_name || h.actor), at: h.at })),
    };
  });
}

/** Không chọn cảnh báo: 100 lần đổi trạng thái gần nhất người xem thấy được (cửa hàng, ngân sách theo quyền giá vốn). */
export async function recentAlertLog(ctx: ActionContext) {
  const canCost = ctx.can(COST_PERMISSION);
  const rows = await ctx.data.module(async (tx: Tx) => (await sql<{ alert_id: string; kind: string; branches: string[]; policy_key: string; ref_code: string | null;
    from_status: AlertStatus | null; to_status: AlertStatus; note: string | null; actor: string; actor_name: string | null; at: string }>`
    SELECT l.alert_id::text AS alert_id, a.kind, a.branches, a.policy_key, a.ref_code, l.from_status, l.to_status, l.note, l.actor, l.actor_name,
           to_char(l.at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI:SS') AS at
      FROM mod_pos.promo_alert_log l JOIN mod_pos.promo_alerts a ON a.tenant_id = l.tenant_id AND a.id = l.alert_id
     ORDER BY l.at DESC, l.id DESC LIMIT 500`.execute(tx)).rows);
  return {
    items: rows.filter((r) => canSee(r.branches, ctx.branchScope) && (r.kind !== 'budget' || canCost)).slice(0, 100).map((r) => ({
      alertId: Number(r.alert_id), kind: r.kind, policyKey: r.policy_key, refCode: r.ref_code, from: r.from_status, to: r.to_status, note: r.note,
      actor: r.actor === SYSTEM_ACTOR ? (r.actor_name ?? 'Phần mềm') : (r.actor_name || r.actor), at: r.at,
    })),
  };
}
