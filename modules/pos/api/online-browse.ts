/**
 * BH30 Đơn online ở kế toán (phiếu NT-BH-134, Hoàng chốt 21/12): xem đơn online của MỌI cửa hàng (máy bán chỉ thấy cửa hàng mình) và đối chiếu
 * danh sách mã bên bot gửi về. Chỉ đọc — đổi trạng thái / huỷ vẫn ở máy bán (một nơi sửa một đơn).
 * Phạm vi: quyền pos:report; người bị giới hạn chi nhánh (ctx.branchScope) chỉ thấy cửa hàng trong phạm vi — lõi ép tham số `branchCodes`
 * (apps/api/src/modules/access/quyen-chi-nhanh.ts, THAM_SO_CHI_NHANH); ở đây chỉ lọc thêm khi không gửi tham số và kiểm đơn mở theo mã.
 */
// [2026-12-25 09:25 AM Võ Hoàng] NGHIEM-THU — NT-BH-146 / 147: lọc "Chờ chia" (branch_code rỗng), đếm đơn chờ chia; tìm theo fanpage / nhân viên trực page (đóng góp)
// [2026-12-21 04:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-134: dịch vụ đọc danh sách đơn online mọi cửa hàng + đối chiếu mã bot (đóng góp)
import { Errors, sql, type ActionContext } from '@bizcity/module-sdk';
import { ONLINE_STATUSES, SELECT, STATUS_LABEL, WAITING_BRANCH, getOnline, onlineDetail, toOnline, type OnlineOrder, type OnlineStatus, type Row } from './online-orders.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];

export const BROWSE_MAX_DAYS = 31;
export const BROWSE_MAX_SIZE = 1000;
export const RECONCILE_MAX = 500;
export type BrowseStatus = OnlineStatus | 'open' | 'waiting' | 'any';

export type BrowseFilter = {
  from: string; to: string; status: BrowseStatus; source?: string; q?: string; page: number; size: number;
};

/** Tiền hàng của đơn = Σ SL × giá trên dòng (giá bot gửi; máy bán tính lại lúc Hoàn tất). */
export const goodsTotal = (o: Pick<OnlineOrder, 'lines'>) => o.lines.reduce((s, l) => s + Number(l.qty) * Number(l.price ?? 0), 0);

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export function checkBrowseRange(from: string, to: string): void {
  if (from > to) throw Errors.validation('Từ ngày phải trước hoặc bằng Đến ngày', { field: 'from' });
  if (daysBetween(from, to) + 1 > BROWSE_MAX_DAYS) throw Errors.validation(`Xem tối đa ${BROWSE_MAX_DAYS} ngày một lần`, { field: 'to' });
}

export const splitCodes = (v?: string) => [...new Set((v ?? '').split(',').map((x) => x.trim()).filter(Boolean))];

/** Cửa hàng người xem được thấy: null = mọi cửa hàng; xin một cửa hàng ngoài phạm vi → 403. */
export function scopeOf(ctx: Pick<ActionContext, 'branchScope'>, asked?: string): readonly string[] | null {
  const scope = ctx.branchScope ?? null;
  if (asked) {
    if (scope && !scope.includes(asked)) throw Errors.forbidden(`Bạn chỉ xem được cửa hàng ${scope.join(', ')} — không xem được ${asked}`);
    return [asked];
  }
  return scope ? [...scope] : null;
}

export async function browseOnline(tx: Tx, branches: readonly string[] | null, f: BrowseFilter) {
  // [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 3: tìm đơn online theo cả tên / mã hàng trên dòng đơn (đóng góp)
  const like = f.q?.trim() ? `%${f.q.trim()}%` : null;
  // Bộ lọc chung (không gồm trạng thái) — dải số đếm theo trạng thái dùng bộ lọc này để luôn thấy đủ các trạng thái.
  const base = sql`
    WHERE (o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN ${f.from}::date AND ${f.to}::date
      ${branches ? (branches.length ? sql`AND o.branch_code IN (${sql.join(branches.map((b) => sql`${b}`))})` : sql`AND false`) : sql``}
      ${f.source ? sql`AND o.source = ${f.source}` : sql``}
      ${like ? sql`AND (o.code ILIKE ${like} OR o.phone ILIKE ${like} OR o.customer_name ILIKE ${like} OR o.external_ref ILIKE ${like}
        OR o.page_name ILIKE ${like} OR o.agent_name ILIKE ${like}
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(o.lines, '[]'::jsonb)) l WHERE l->>'sku' ILIKE ${like} OR l->>'name' ILIKE ${like}))` : sql``}`;
  const st = f.status === 'any' ? sql``
    : f.status === 'open' ? sql`AND o.status IN ('new', 'confirmed', 'shipping')`
      : f.status === 'waiting' ? sql`AND o.branch_code = ${WAITING_BRANCH} AND o.status IN ('new', 'confirmed')`
        : sql`AND o.status = ${f.status}`;
  const rows = (await sql<Row>`${SELECT} ${base} ${st}
    ORDER BY o.created_at DESC, o.code DESC LIMIT ${f.size} OFFSET ${(f.page - 1) * f.size}`.execute(tx)).rows;
  const groups = (await sql<{ branch_code: string; status: OnlineStatus; source: string; n: string }>`
    SELECT o.branch_code, o.status, o.source, count(*) AS n FROM mod_pos.online_orders o ${base}
     GROUP BY 1, 2, 3`.execute(tx)).rows;
  const byStatus = Object.fromEntries(ONLINE_STATUSES.map((s) => [s, 0])) as Record<OnlineStatus, number>;
  const byBranch: Record<string, number> = {};
  const sources = new Set<string>();
  let total = 0;
  let listed = 0;
  let waiting = 0;
  for (const g of groups) {
    const n = Number(g.n);
    byStatus[g.status] += n;
    total += n;
    sources.add(g.source);
    const isWaiting = g.branch_code === WAITING_BRANCH && (g.status === 'new' || g.status === 'confirmed');
    if (isWaiting) waiting += n;
    const inStatus = f.status === 'any' || (f.status === 'open' ? ['new', 'confirmed', 'shipping'].includes(g.status) : f.status === 'waiting' ? isWaiting : g.status === f.status);
    if (inStatus) { listed += n; byBranch[g.branch_code] = (byBranch[g.branch_code] ?? 0) + n; }
  }
  const items = rows.map(toOnline).map((o) => ({ ...o, itemCount: o.lines.length, goodsTotal: goodsTotal(o) }));
  return { items, meta: { total, listed, waiting, byStatus, byBranch, sources: [...sources].sort(), page: f.page, size: f.size } };
}

export type ReconcileItem = {
  ref: string; found: boolean; outOfScope?: boolean;
  code?: string; externalRef?: string | null; branchCode?: string; status?: OnlineStatus; statusLabel?: string; createdAt?: string;
};

/** Đối chiếu mã bên bot gửi về (mã OL hoặc mã bên bot) với đơn trong kế toán. Mã lặp chỉ tính một lần. */
export async function reconcileOnline(tx: Tx, scope: readonly string[] | null, refs: readonly string[]) {
  const uniq = [...new Set(refs.map((r) => r.trim()).filter(Boolean))];
  const found = uniq.length ? (await sql<{ code: string; external_ref: string | null; branch_code: string; status: OnlineStatus; created_at: Date }>`
    SELECT code, external_ref, branch_code, status, created_at FROM mod_pos.online_orders
     WHERE code IN (${sql.join(uniq.map((r) => sql`${r}`))}) OR external_ref IN (${sql.join(uniq.map((r) => sql`${r}`))})`.execute(tx)).rows : [];
  const items: ReconcileItem[] = uniq.map((ref) => {
    const o = found.find((x) => x.code === ref) ?? found.find((x) => x.external_ref === ref);
    if (!o) return { ref, found: false };
    if (scope && !scope.includes(o.branch_code)) return { ref, found: true, outOfScope: true };
    return { ref, found: true, code: o.code, externalRef: o.external_ref, branchCode: o.branch_code, status: o.status, statusLabel: STATUS_LABEL[o.status], createdAt: new Date(o.created_at).toISOString() };
  });
  const byBranch: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  for (const i of items) {
    if (i.branchCode) byBranch[i.branchCode] = (byBranch[i.branchCode] ?? 0) + 1;
    if (i.status) byStatus[i.status] = (byStatus[i.status] ?? 0) + 1;
  }
  return {
    items,
    summary: { asked: uniq.length, found: items.filter((i) => i.found).length, missing: items.filter((i) => !i.found).map((i) => i.ref), byBranch, byStatus },
  };
}

/** Chi tiết một đơn cho BH30 — như màn máy bán (dòng hàng, nhật ký, hội thoại, khiếu nại, yêu cầu), kiểm phạm vi chi nhánh. */
export async function viewOnline(ctx: Pick<ActionContext, 'branchScope'>, tx: Tx, ref: string) {
  const o = await getOnline(tx, ref);
  scopeOf(ctx, o.branchCode);
  const d = await onlineDetail(tx, o.id);
  return { ...d, itemCount: d.lines.length, goodsTotal: goodsTotal(d) };
}
