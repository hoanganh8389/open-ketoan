/**
 * GET /api/v1/m/pos/reports/promo-cost — chi phí khuyến mại theo chương trình (phiếu NT-BH-068, BH24). Mỗi dòng một chương trình (BH18),
 * một đợt voucher (BH21) hoặc đổi điểm (quà / voucher): số đơn, doanh thu đơn có áp, tiền giảm, số quà, giá vốn quà (bình quân tháng /
 * tạm tính), voucher, đổi điểm, tổng chi phí, chi phí / doanh thu. `view`:
 *   program (mặc định) · shop (một chương trình theo cửa hàng, cần `key`) · doc (theo chứng từ, cần `key`, `branch`)
 *   · period (chương trình × cửa hàng × tháng / quý, chỉ tiêu `metric`) · compare (kỳ 1 = from..to, kỳ 2 = from2..to2).
 * `giftAccounts` / `discountAccounts` (đầu số TK, cách nhau dấu phẩy): đối chiếu tổng với phát sinh sổ trong kỳ (ctx.port(LEDGER).query) — tham khảo.
 * Giá vốn chỉ ở open-ketoan (quyền pos:report; vé máy bán không có quyền này).
 */
// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-068: báo cáo chi phí khuyến mại theo chương trình (đóng góp)
import { Errors, defineAction, roundMoney, z, type ActionContext } from '@bizcity/module-sdk';
import { customerFilter } from '../customer-report.js';
import {
  LOYALTY_GIFT, LOYALTY_VOUCHER, METRICS, promoCostByProgram, promoCostByShop, promoCostCompare, promoCostPivot, promoCostTotals, type CostLine, type RowKind,
} from '../domain/promo-cost.js';
import { nameFrom, promoCostData } from '../promo-cost.js';
import { LEDGER } from '@ketoan/ledger-port';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const KINDS: readonly RowKind[] = ['promo', 'voucher', 'loyalty'];
const accountList = (s?: string) => [...new Set((s ?? '').split(',').map((x) => x.trim()).filter(Boolean))];

/** Đối chiếu tổng với phát sinh sổ trong kỳ của các TK người dùng gõ (đầu số) — chỉ tham khảo (NT-BH-068 A8, T6). */
async function reconcile(ctx: ActionContext, f: { from: string; to: string; branches: string[] }, lines: readonly CostLine[], acc: { gift: string[]; discount: string[] }) {
  const t = promoCostTotals(lines);
  const loyaltyGift = lines.filter((l) => l.rowKey === LOYALTY_GIFT).reduce((s, l) => roundMoney(s + l.pointsValue), 0);
  const loyaltyVoucher = lines.filter((l) => l.rowKey === LOYALTY_VOUCHER).reduce((s, l) => roundMoney(s + l.pointsValue), 0);
  const tgsVoucher = lines.filter((l) => !l.brandVoucher).reduce((s, l) => roundMoney(s + l.voucherAmount), 0);
  const part = async (accounts: string[], report: number) => {
    if (!accounts.length) return null;
    try {
      const rows = (await ctx.port(LEDGER).query({ from: f.from, to: f.to, accounts, ...(f.branches.length ? { branchCodes: f.branches } : {}), groupBy: ['account'] }))
        .map((r) => ({ account: r.accountCode ?? '', debit: r.debit, credit: r.credit, net: roundMoney(r.debit - r.credit) }));
      const net = rows.reduce((s, r) => roundMoney(s + r.net), 0);
      return { accounts, rows, debit: rows.reduce((s, r) => roundMoney(s + r.debit), 0), credit: rows.reduce((s, r) => roundMoney(s + r.credit), 0), net, report, diff: roundMoney(report - net) };
    } catch (e) {
      return { accounts, rows: [], debit: 0, credit: 0, net: 0, report, diff: report, error: (e as Error).message };
    }
  };
  return {
    gift: await part(acc.gift, roundMoney(t.giftCost + loyaltyGift)),
    discount: await part(acc.discount, roundMoney(t.discount + tgsVoucher + loyaltyVoucher)),
  };
}

export default defineAction({
  id: 'pos.report.promo-cost', title: 'Chi phí khuyến mại theo chương trình', tags: ['Báo cáo bán lẻ'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({
    from: day.optional(), to: day.optional(), branchCodes: z.string().max(4000).optional(),
    kinds: z.string().max(100).optional(), program: z.string().trim().max(100).optional(),
    view: z.enum(['program', 'shop', 'doc', 'period', 'compare']).optional(),
    key: z.string().trim().max(100).optional(), branch: z.string().trim().max(32).optional(),
    period: z.enum(['month', 'quarter']).optional(), metric: z.enum(METRICS).optional(),
    from2: day.optional(), to2: day.optional(),
    giftAccounts: z.string().max(200).optional(), discountAccounts: z.string().max(200).optional(),
  }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/reports/promo-cost' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => {
    const f = customerFilter(ctx, { from: i.from, to: i.to, branchCodes: i.branchCodes });
    if (f.from > f.to) throw Errors.validation('Từ ngày phải trước đến ngày', { field: 'from' });
    const kinds = accountList(i.kinds).filter((k): k is RowKind => (KINDS as readonly string[]).includes(k));
    const acc = { gift: accountList(i.giftAccounts), discount: accountList(i.discountAccounts) };
    for (const a of [...acc.gift, ...acc.discount]) if (!/^\d{1,10}$/.test(a)) throw Errors.validation(`Tài khoản "${a}" không hợp lệ — gõ đầu số tài khoản (chữ số), cách nhau dấu phẩy`, { field: 'accounts' });
    const view = i.view ?? 'program';
    const opt = { kinds, program: i.program ?? '' };
    const { lines, names, meta } = await promoCostData(ctx, f, opt);
    const nameOf = nameFrom(names);
    ctx.meta('from', f.from);
    ctx.meta('to', f.to);
    ctx.meta('view', view);
    ctx.meta('phieuBan', meta.phieuBan);
    ctx.meta('voucher', meta.voucher);
    if (view === 'compare') {
      if (!i.from2 || !i.to2) throw Errors.validation('So hai giai đoạn: chọn kỳ 2 (từ ngày – đến ngày)', { field: 'from2' });
      if (i.from2 > i.to2) throw Errors.validation('Kỳ 2: từ ngày phải trước đến ngày', { field: 'from2' });
      const f2 = { ...f, from: i.from2, to: i.to2 };
      const b = await promoCostData(ctx, f2, opt);
      const nameOf2 = nameFrom(new Map([...names, ...b.names]));
      ctx.meta('totals', { first: promoCostTotals(lines), second: promoCostTotals(b.lines) });
      ctx.meta('from2', f2.from);
      ctx.meta('to2', f2.to);
      return promoCostCompare(lines, b.lines, nameOf2);
    }
    ctx.meta('totals', promoCostTotals(lines));
    if (view === 'period') {
      const p = promoCostPivot(lines, { by: i.period ?? 'month', metric: i.metric ?? 'cost', from: f.from, to: f.to, nameOf });
      ctx.meta('periods', p.periods);
      return p.rows;
    }
    if (view === 'shop') {
      if (!i.key) throw Errors.validation('Chọn một chương trình để xem theo cửa hàng', { field: 'key' });
      return promoCostByShop(lines, i.key).map((r) => ({ ...r, name: nameOf(r.key) }));
    }
    if (view === 'doc') {
      if (!i.key) throw Errors.validation('Chọn một chương trình để xem theo chứng từ', { field: 'key' });
      return lines.filter((l) => l.rowKey === i.key && (!i.branch || l.branchCode === i.branch));
    }
    if (acc.gift.length || acc.discount.length) ctx.meta('reconcile', await reconcile(ctx, f, lines, acc));
    return promoCostByProgram(lines, nameOf);
  },
});
