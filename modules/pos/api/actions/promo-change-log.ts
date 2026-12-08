/**
 * GET /api/v1/m/pos/reports/promo-changes?from&to&branchCodes — BH18 › Báo cáo › "Nhật ký thay đổi CTKM" (phiếu NT-BH-100 D4).
 * Mỗi dòng = một lần đổi chương trình đang chạy: phát hành bản mới / dừng (sổ đăng ký chính sách Core — người, giờ, bản cũ → mới, số chứng từ đã chạy
 * theo bản cũ; trường đổi = so nội dung hai bản), sửa hạn mức / ngân sách (promo_limit_log cũ → mới). Danh sách chứng từ của bản cũ: màn gọi
 * GET /api/v1/policy-registry/:policyId/applications?version=. Chỉ đọc dữ liệu có sẵn — không thêm bảng, không ghi tệp.
 * Lọc chi nhánh: chương trình áp cho mọi cửa hàng luôn hiện; chương trình giới hạn cửa hàng chỉ hiện khi có cửa hàng trong bộ lọc / phạm vi quyền.
 * Người không có pos:report không thấy dòng / trường ngân sách.
 */
// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100 (D4): action nhật ký thay đổi chương trình khuyến mại (đóng góp)
import { defineAction, sql, z, type ActionContext } from '@bizcity/module-sdk';
import { customerFilter } from '../customer-report.js';
import { todayVn } from '../read.js';
import { checkRange } from '../sales-report.js';
import { inPeriod, limitChanges, versionChanges, type ChangeRow, type LimitLogRow, type RegPolicy } from '../domain/promo-change-log.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
type PolicyView = { policyKey: string; version: number; params: Record<string, unknown> | null };

async function changeLog(ctx: ActionContext, f: { from: string; to: string; branches: string[]; empty: boolean }): Promise<{ items: ChangeRow[] }> {
  if (f.empty) return { items: [] };
  const reg = (await ctx.actions.call<{ items: (RegPolicy & { ownerModule?: string })[] }>('core.policy.registry', {})).items
    .filter((p) => p.ruleContract.startsWith('sale.'));
  const local = await ctx.data.module(async (tx) => ({
    limits: (await sql<{ policy_key: string; source: string; old_value: unknown; new_value: unknown; note: string; actor: string; actor_name: string | null; at: Date }>`
      SELECT policy_key, source, old_value, new_value, note, actor, actor_name, at FROM mod_pos.promo_limit_log
       WHERE (at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN ${f.from} AND ${f.to} ORDER BY at DESC, id DESC LIMIT 1000`.execute(tx)).rows,
    names: (await sql<{ actor: string; actor_name: string | null }>`
      SELECT DISTINCT ON (actor) actor, actor_name FROM mod_pos.promo_draft_log WHERE actor_name IS NOT NULL ORDER BY actor, at DESC`.execute(tx)).rows,
  }));
  const who = new Map(local.names.map((n) => [n.actor, n.actor_name ?? n.actor]));
  // Chỉ đọc nội dung các bản cần so (bản đổi trong kỳ + bản ngay trước).
  const need: { key: string; version: number; at: string }[] = [];
  for (const p of reg) {
    const vs = [...p.versions].sort((a, b) => a.version - b.version);
    for (let i = 1; i < vs.length; i++) {
      const d = new Date(Date.parse(vs[i]!.publishedAt) + 7 * 3600_000).toISOString().slice(0, 10);
      if (d < f.from || d > f.to) continue;
      for (const v of [vs[i - 1]!, vs[i]!]) if (v.effectiveFrom) need.push({ key: p.policyKey, version: v.version, at: v.effectiveFrom });
    }
  }
  const params = new Map<string, Record<string, unknown> | null>();
  for (const n of need.slice(0, 400)) {
    const id = `${n.key}@${n.version}`;
    if (params.has(id)) continue;
    try {
      const got = (await ctx.actions.call<{ items: PolicyView[] }>('core.policy.list', { domain: 'sale', key: n.key, at: n.at })).items.find((x) => x.policyKey === n.key);
      params.set(id, got && got.version === n.version ? got.params : null);
    } catch { params.set(id, null); } // nuot-loi: không đọc được nội dung bản — vẫn hiện dòng, trường đổi để trống
  }
  const nameOf = (key: string) => {
    const vs = reg.find((p) => p.policyKey === key)?.versions ?? [];
    for (const v of [...vs].reverse()) { const n = params.get(`${key}@${v.version}`)?.name; if (typeof n === 'string' && n) return n; }
    return '';
  };
  const limitRows: LimitLogRow[] = local.limits.map((r) => ({ key: r.policy_key, source: r.source, old: r.old_value, new: r.new_value, note: r.note, actor: r.actor, actorName: r.actor_name, at: r.at.toISOString() }));
  let rows = [
    ...versionChanges(reg, (k, v) => params.get(`${k}@${v}`) ?? null, nameOf, (a) => (a ? who.get(a) ?? a : '')),
    ...limitChanges(limitRows, nameOf),
  ];
  // Phạm vi cửa hàng: chương trình giới hạn cửa hàng chỉ hiện khi có cửa hàng trong bộ lọc / phạm vi.
  if (f.branches.length) {
    const scopeOf = new Map(reg.map((p) => [p.policyKey, p.versions.at(-1)?.scope?.branchCodes ?? []]));
    rows = rows.filter((r) => { const b = scopeOf.get(r.key) ?? []; return !b.length || b.some((x) => f.branches.includes(x)); });
  }
  if (!ctx.can('pos:report')) {
    rows = rows.map((r) => ({ ...r, changes: r.changes.filter((c) => !/budget|Ngân sách/i.test(`${c.field} ${c.label}`)), reason: r.type === 'limit' ? r.reason.split('; ').filter((x) => !x.startsWith('Ngân sách')).join('; ') : r.reason }))
      .filter((r) => r.type !== 'limit' || r.changes.length);
  }
  return { items: inPeriod(rows, f.from, f.to).slice(0, 500) };
}

export default defineAction({
  id: 'pos.report.promo-changes', title: 'Nhật ký thay đổi chương trình khuyến mại', tags: ['Chương trình khuyến mại'],
  permission: 'pos:promo-control', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ from: day.optional(), to: day.optional(), branchCodes: z.string().max(4000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/reports/promo-changes' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => {
    const to = i.to ?? todayVn();
    const from = i.from ?? `${to.slice(0, 8)}01`;
    checkRange(from, to);
    const f = customerFilter(ctx, { from, to, branchCodes: i.branchCodes });
    ctx.meta('from', f.from);
    ctx.meta('to', f.to);
    return (await changeLog(ctx, f)) as unknown as Record<string, unknown>;
  },
});
