/**
 * Số liệu bảng điều hành theo kênh (phiếu NT-BH-075, BH16 thẻ "Theo kênh"). Đọc bảng của module (đơn máy bán, phiếu trả + dòng trả), khung
 * nhìn Core đã khai (`monthly_unit_costs`, `branch_prices`, `products`) và module phiếu bán qua action ĐỌC (`phieu-ban.customer.docs`,
 * `phieu-ban.customer.first-last`) — không đọc bảng của module khác. Giá vốn tháng / tạm tính dùng lại hàm của NT-BH-068. Tính ở
 * domain/channel-dashboard.ts. Chỉ ở open-ketoan (quyền pos:report) — máy bán không có giá vốn.
 */
// [2026-11-30 03:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-075: đọc đơn máy bán, phiếu trả, phiếu BH10, giá vốn tháng cho bảng điều hành theo kênh (đóng góp)
import { roundMoney, sql, type ActionContext } from '@bizcity/module-sdk';
import { listChannels } from './channels.js';
import { channelKey, orderDiscount, type ChannelKind } from './domain/channels.js';
import { channelDashboard, compareRange, type CompareMode, type DashFact, type DashLine } from './domain/channel-dashboard.js';
import { isGiftLine } from './domain/customer-report.js';
import { costLookup } from './domain/promo-cost.js';
import { costRows, tryCall, unitRatios } from './promo-cost.js';
// [2026-12-14 03:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-123: đơn máy bán / phiếu trả gộp sẵn trong CSDL (posFactsSql) — kỳ dài không nạp từng đơn (đóng góp)
import { posFactsSql } from './dashboard-sql.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
type Range = { from: string; to: string };
export type DashFilter = Range & { branches: string[]; empty: boolean };

type SnapLine = {
  lineId: string; sku: string; name?: string; itemId?: string; unitQty: number; unitRatio?: number; unitPrice?: number; amount?: number; taxAmount?: number; isGift?: boolean; promoDiscount?: number; voucherDiscount?: number;
};
type Snap = { saleSource?: string; lines?: SnapLine[]; zBill?: { lines?: SnapLine[] } };
type PbLine = { sku: string; name: string; unit: string; qty: number; unitPrice: number; amount: number; amountBeforeTax?: number; isGift: boolean };
type PbDoc = { id: string; kind: 'sale' | 'sale_return'; docDate: string; branchCode: string; partnerCode: string; channel: string; total: number; channelDiscount?: number; lines: PbLine[] };

const allLines = (s: Snap) => [...(s.lines ?? []), ...(s.zBill?.lines ?? [])];
const qty4 = (n: number) => Math.round(n * 10_000) / 10_000;
const inB = (col: string, list: string[]) => (list.length ? sql`AND ${sql.ref(col)} IN (${sql.join(list)})` : sql``);

function posLine(l: SnapLine, sign: 1 | -1, unitQty = Number(l.unitQty)): DashLine {
  const net = Number(l.amount ?? 0);
  const amount = roundMoney(net + Number(l.taxAmount ?? 0));
  return {
    sku: l.sku, name: l.name ?? l.sku, itemId: l.itemId ?? null, baseQty: sign * qty4(unitQty * Number(l.unitRatio ?? 1)), amount: sign * amount, net: sign * net,
    isGift: isGiftLine({ isGift: l.isGift, amount, qty: Number(l.unitQty), unitPrice: Number(l.unitPrice ?? 0) }),
  };
}

/** Đơn máy bán hoàn tất (ngày bán) + phiếu trả (ngày trả; kênh, khách, dòng của đơn gốc) — bản nạp từng đơn, giữ để test so số với posFactsSql. */
export async function posFacts(tx: Tx, r: Range, branches: string[]): Promise<DashFact[]> {
  const orders = (await sql<{ order_id: string; d: string; branch_code: string; customer_code: string | null; snapshot: Snap; total: string }>`
    SELECT o.order_id, o.business_date::text AS d, o.branch_code, o.customer_code, o.snapshot, o.total FROM mod_pos.orders o
     WHERE o.status = 'completed' AND o.business_date BETWEEN ${r.from}::date AND ${r.to}::date ${inB('o.branch_code', branches)}`.execute(tx)).rows;
  const returns = (await sql<{ return_id: string; d: string; branch_code: string; customer_code: string | null; snapshot: Snap; refund_total: string }>`
    SELECT r.return_id, r.business_date::text AS d, r.branch_code, o.customer_code, o.snapshot, r.refund_total
      FROM mod_pos.returns r JOIN mod_pos.orders o ON o.order_id = r.order_id
     WHERE r.business_date BETWEEN ${r.from}::date AND ${r.to}::date ${inB('r.branch_code', branches)}`.execute(tx)).rows;
  const ids = returns.map((x) => x.return_id);
  const retLines = new Map<string, { line_key: string; unit_qty: string; refund_net: string }[]>();
  for (let i = 0; i < ids.length; i += 1000) {
    for (const l of (await sql<{ return_id: string; line_key: string; unit_qty: string; refund_net: string }>`
      SELECT return_id, line_key, unit_qty, refund_net FROM mod_pos.return_lines WHERE return_id IN (${sql.join(ids.slice(i, i + 1000))})`.execute(tx)).rows) {
      retLines.set(l.return_id, [...(retLines.get(l.return_id) ?? []), l]);
    }
  }
  return [
    ...orders.map((o): DashFact => {
      const lines = allLines(o.snapshot).map((l) => posLine(l, 1));
      return {
        source: 'pos', kind: 'sale', refId: o.order_id, date: o.d, branchCode: o.branch_code, channel: channelKey(o.snapshot.saleSource), customerCode: o.customer_code ?? '',
        revenue: Number(o.total), discount: orderDiscount(o.snapshot), returns: 0, netBeforeTax: roundMoney(lines.reduce((s, l) => s + l.net, 0)), lines,
      };
    }),
    ...returns.map((x): DashFact => {
      const src = allLines(x.snapshot);
      const lines: DashLine[] = [];
      let net = 0;
      for (const rl of retLines.get(x.return_id) ?? []) {
        net = roundMoney(net + Number(rl.refund_net));
        const l = src.find((s) => s.lineId === rl.line_key);
        if (l) lines.push({ ...posLine(l, -1, Number(rl.unit_qty)), net: -Number(rl.refund_net) });
      }
      return {
        source: 'pos', kind: 'return', refId: x.return_id, date: x.d, branchCode: x.branch_code, channel: channelKey(x.snapshot.saleSource), customerCode: x.customer_code ?? '',
        revenue: 0, discount: 0, returns: Number(x.refund_total), netBeforeTax: -net, lines,
      };
    }),
  ];
}

/** Phiếu bán / trả BH10, BH11 đã duyệt (action đọc của phieu-ban); module chưa bật / thiếu quyền → null. */
async function pbDocs(ctx: ActionContext, r: Range, branches: string[]): Promise<PbDoc[] | null> {
  const res = await tryCall<{ docs: PbDoc[] }>(ctx, 'phieu-ban.customer.docs', { from: r.from, to: r.to, ...(branches.length ? { branchCodes: branches.join(',') } : {}) });
  return res?.docs ?? null;
}

function pbFacts(docs: readonly PbDoc[], ratioOf: (sku: string, unit: string) => number): DashFact[] {
  return docs.map((d) => {
    const sign = d.kind === 'sale_return' ? -1 : 1;
    const lines = d.lines.map((l): DashLine => {
      const net = l.amountBeforeTax ?? Number(l.amount);
      return {
        sku: l.sku, name: l.name || l.sku, itemId: null, baseQty: sign * qty4(Number(l.qty) * ratioOf(l.sku, l.unit)), amount: sign * Number(l.amount), net: sign * net,
        isGift: isGiftLine({ isGift: l.isGift, amount: Number(l.amount), qty: Number(l.qty), unitPrice: Number(l.unitPrice) }),
      };
    });
    return {
      source: 'phieu-ban', kind: sign < 0 ? 'return' : 'sale', refId: d.id, date: d.docDate, branchCode: d.branchCode, channel: channelKey(d.channel),
      customerCode: d.partnerCode ?? '', revenue: sign > 0 ? Number(d.total) : 0, discount: sign > 0 ? Number(d.channelDiscount ?? 0) : 0,
      returns: sign < 0 ? Number(d.total) : 0, netBeforeTax: roundMoney(lines.reduce((s, l) => s + l.net, 0)), lines,
    };
  });
}

/** Ngày mua đầu tiên trên toàn hệ thống (mọi cửa hàng, mọi kênh — KH2): đơn máy bán + phiếu bán BH10. */
async function firstDates(ctx: ActionContext, codes: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!codes.length) return out;
  const keep = (c: string, d: string) => { const old = out.get(c); if (!old || d < old) out.set(c, d); };
  await ctx.data.module(async (tx) => {
    for (let i = 0; i < codes.length; i += 1000) {
      for (const r of (await sql<{ c: string; first: string }>`
        SELECT customer_code AS c, min(business_date)::text AS first FROM mod_pos.orders
         WHERE status = 'completed' AND customer_code IN (${sql.join(codes.slice(i, i + 1000))}) GROUP BY customer_code`.execute(tx)).rows) keep(r.c, r.first);
    }
  });
  const to = '9999-12-31';
  for (let i = 0; i < codes.length; i += 500) {
    const r = await tryCall<{ items: { partnerCode: string; first: string }[] }>(ctx, 'phieu-ban.customer.first-last', { partnerCodes: codes.slice(i, i + 500).join(','), to });
    for (const x of r?.items ?? []) keep(x.partnerCode, x.first);
  }
  return out;
}

/** Bảng điều hành theo kênh của kỳ + kỳ so sánh. `kind` = chỉ kênh online / offline. */
export async function channelDashboardData(ctx: ActionContext, f: DashFilter, mode: CompareMode, kind?: ChannelKind) {
  const prevRange = compareRange(f.from, f.to, mode);
  const cur = f.empty ? [] : await pbDocs(ctx, f, f.branches);
  const prev = f.empty ? [] : await pbDocs(ctx, prevRange, f.branches);
  const pb = [...(cur ?? []), ...(prev ?? [])];
  const base = await ctx.data.module(async (tx) => {
    const pos = f.empty ? [] : await posFactsSql(tx, f, f.branches);
    const posPrev = f.empty ? [] : await posFactsSql(tx, prevRange, f.branches);
    const ratioOf = await unitRatios(tx, [...new Set(pb.flatMap((d) => d.lines.map((l) => l.sku)))]);
    const facts = [...pos, ...pbFacts(cur ?? [], ratioOf)];
    const prevFacts = [...posPrev, ...pbFacts(prev ?? [], ratioOf)];
    const lines = [...facts, ...prevFacts].flatMap((x) => x.lines.map((l) => ({ sku: l.sku, itemId: l.itemId, branchCode: x.branchCode })));
    const costOf = costLookup(await costRows(tx, lines));
    return { facts, prevFacts, costOf, channels: await listChannels(tx, ctx.tenant.id) };
  });
  const codes = [...new Set([...base.facts, ...base.prevFacts].map((x) => x.customerCode).filter(Boolean))];
  const d = channelDashboard({ ...base, firstDates: await firstDates(ctx, codes), range: { from: f.from, to: f.to }, prevRange, ...(kind ? { kind } : {}) });
  return { ...d, range: { from: f.from, to: f.to }, compare: { mode, ...prevRange }, phieuBan: (cur === null ? 'unavailable' : 'ok') as 'ok' | 'unavailable' };
}
