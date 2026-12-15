/**
 * GET /api/v1/m/pos/promo/limits/log?key=&keys= — hạn mức số lượng / ngân sách của chương trình khuyến mại cho BH18 (phiếu NT-BH-088):
 *   items: mức đang đặt, số lượng đã dùng (tổng + từng cửa hàng, kèm chi nhánh), ngân sách đã dùng (BH24 tổng chi phí, % — chỉ người có pos:report,
 *          meta.cost); `key` → thêm `log` (nhật ký sửa: ai, giờ, cũ → mới).
 *   groups: cửa hàng theo chi nhánh (đơn vị cấp trên theo cơ cấu tổ chức DM16) cho nút "Chọn cả chi nhánh" (D9).
 * Không truyền key / keys = mọi chương trình đã khai hạn mức (cột % ngân sách ở danh sách BH18). `only=groups` = chỉ nhóm chi nhánh.
 */
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: action xem hạn mức số lượng / ngân sách + nhật ký sửa (đóng góp)
import { defineAction, z, type ActionContext } from '@bizcity/module-sdk';
import { limitsOf, nhomTrongPhamVi, r4, unitOf } from '../domain/promo-limits.js';
import { customerFilter } from '../customer-report.js';
import { branchGroupsOf, budgetUsage, budgetsOf, limitLog, limitRowsOf, usedByShop } from '../promo-limits.js';

async function limitsView(ctx: ActionContext, i: { key?: string | undefined; keys?: string | undefined; only?: 'groups' | undefined; branchCodes?: string | undefined }) {
  const canCost = ctx.can('pos:report');
  ctx.meta('cost', canCost);
  // [2026-12-07 06:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (13): cửa hàng xem được = branchCodes ∩ phạm vi quyền (customerFilter — cùng nguồn các báo cáo đã cắt phạm vi);
  // null = mọi cửa hàng (quản trị không lọc) (đóng góp)
  const f = customerFilter(ctx, { branchCodes: i.branchCodes });
  const scope: readonly string[] | null = f.empty ? [] : f.branches.length ? f.branches : null;
  if (i.only === 'groups') return { items: [], groups: nhomTrongPhamVi(await ctx.data.module((tx) => branchGroupsOf(tx)), scope) };
  const asked = i.key ? [i.key] : (i.keys ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 500);
  const base = await ctx.data.module(async (tx) => {
    const rowsBy = await limitRowsOf(tx, asked.length ? asked : undefined);
    const keys = asked.length ? asked : [...rowsBy.keys()];
    const groups = await branchGroupsOf(tx);
    return { rowsBy, keys, groups, used: await usedByShop(tx, keys), log: i.key ? await limitLog(tx, i.key) : null };
  });
  const budgets = canCost ? new Map((await budgetUsage(ctx, budgetsOf(base.rowsBy))).map((b) => [b.key, b])) : new Map();
  // [2026-12-07 06:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (13): chỉ cửa hàng trong phạm vi (scope ở trên): số đã dùng từng cửa hàng, ngân sách từng cửa hàng, nhóm cửa hàng. Số tổng của chương trình giữ nguyên (so với hạn mức tổng của cả chương trình) (đóng góp)
  const trong = (b: string) => !scope || scope.includes(b);
  const unit = unitOf(base.groups);
  const items = base.keys.map((key) => {
    const limits = limitsOf(base.rowsBy.get(key) ?? []);
    const shops = base.used.filter((u) => u.key === key && trong(u.branch)).map((u) => ({ branch: u.branch, unit: unit(u.branch), gift: u.gift, discountQty: u.discountQty }));
    const total = base.used.filter((u) => u.key === key).reduce((t, s) => ({ gift: t.gift + s.gift, discountQty: t.discountQty + s.discountQty }), { gift: 0, discountQty: 0 });
    if (!canCost) delete limits.budget;
    const b = budgets.get(key);
    return {
      key, limits, used: { total: { gift: r4(total.gift), discountQty: r4(total.discountQty) }, shops },
      ...(b ? { budget: { budget: b.budget, used: b.used, pct: b.pct, level: b.level, shops: b.shops.filter((s: { branch: string }) => trong(s.branch)).map((s: { branch: string; used: number }) => ({ ...s, unit: unit(s.branch) })) } } : {}),
    };
  });
  const log = base.log && !canCost ? base.log.map((l) => {
    const { budget: _a, ...before } = l.before;
    const { budget: _b, ...after } = l.after;
    return { ...l, before, after, note: l.note.split('; ').filter((x) => !x.startsWith('Ngân sách')).join('; ') };
  }).filter((l) => l.note) : base.log;
  return { items, groups: nhomTrongPhamVi(base.groups, scope), ...(log ? { log } : {}) };
}

export default defineAction({
  id: 'pos.promo.limits.log', title: 'Hạn mức số lượng / ngân sách chương trình khuyến mại', tags: ['Chương trình khuyến mại'],
  permission: 'catalog:read', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ key: z.string().trim().min(1).max(64).optional(), keys: z.string().trim().max(20_000).optional(),
    /** `groups` = chỉ nhóm cửa hàng theo chi nhánh (lọc chi nhánh ở báo cáo). */
    only: z.enum(['groups']).optional(),
    /** Lọc cửa hàng (tham số chi nhánh chuẩn — cửa phạm vi ép về phạm vi quyền; xin ngoài phạm vi → 403). */
    branchCodes: z.string().max(4000).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/promo/limits/log' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => (await limitsView(ctx, i)) as unknown as Record<string, unknown>,
});
