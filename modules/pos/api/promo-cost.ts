/**
 * Số liệu chi phí khuyến mại theo chương trình (phiếu NT-BH-068) và quyết toán quà (NT-BH-069). Đọc bảng của module (đơn máy bán, phiếu trả,
 * lượt dùng chương trình, voucher dùng ở đơn), khung nhìn Core đã khai (`monthly_unit_costs`, `branch_prices`, `products`, `partners`) và
 * module khác qua action ĐỌC (`phieu-ban.customer.docs`, `voucher.usage.list`) — không đọc bảng của module khác. Module chưa bật / người xem
 * thiếu quyền → phần đó bỏ (phiếu BH10) hoặc lấy bảng của module (voucher), meta báo 'unavailable'. Tính ở domain/promo-cost.ts.
 */
// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-068 / NT-BH-069: đọc dòng quà, giá vốn tháng, lượt dùng, voucher, đổi điểm (đóng góp)
import { roundMoney, sql, type ActionContext } from '@bizcity/module-sdk';
import type { CustomerFilter } from './customer-report.js';
import { isGiftLine } from './domain/customer-report.js';
import {
  SPECIAL_NAMES, costGifts, costLines, costLookup, giftProgramOf, pointVoucherAmount, voucherKey,
  type CostRow, type CostedGift, type DocRef, type GiftMove, type PointVoucherRow, type RowKind, type UseRow, type VoucherRow,
} from './domain/promo-cost.js';
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087 C12: quà tay (giftKey tay:…) gom một nhóm "Quà ngoài chương trình" ở chi phí KM / quyết toán quà (đóng góp)
import { isManualGift } from './domain/manual-promo.js';

/** Mã dòng đặc biệt của quà tay (NT-BH-087) — không phải mã chương trình BH18. */
export const MANUAL_GIFT = '@qua-tay';
const NAMES: Record<string, string> = { ...SPECIAL_NAMES, [MANUAL_GIFT]: 'Quà ngoài chương trình' };
/** Nhóm của dòng quà máy bán: quà tay → MANUAL_GIFT; còn lại theo chương trình / đổi điểm (giftProgramOf). */
const posProgramOf = (l: SnapLine) => (isManualGift(l) ? MANUAL_GIFT : giftProgramOf({ giftKey: l.giftKey ?? null, policyKey: l.policyRef?.key ?? null }));

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
export type Src = 'ok' | 'unavailable';
export type ReportFilter = CustomerFilter & { empty: boolean };

type SnapLine = {
  lineId: string; sku: string; name?: string; unitName?: string; unitQty: number; unitRatio?: number; unitPrice?: number; amount?: number; taxAmount?: number;
  itemId?: string; isGift?: boolean; giftKey?: string; policyRef?: { key?: string }; voucherDiscount?: number; promotionId?: number;
};
type Snap = {
  customer?: { id?: string; name?: string; phone?: string }; lines?: SnapLine[]; zBill?: { lines?: SnapLine[] };
  usedVouchers?: string[]; voucherUses?: { code?: string; campaignId?: string; campaignName?: string; issuer?: string; kind?: string; amount?: number }[];
};
type PbLine = { sku: string; name: string; unit: string; qty: number; unitPrice: number; amount: number; isGift: boolean; promo: string | null };
type PbDoc = {
  id: string; kind: 'sale' | 'sale_return'; docNo: string; docDate: string; branchCode: string; partnerCode: string; partnerName: string;
  originalDocNo: string | null; total: number; lines: PbLine[];
};
type VoucherUse = { code: string; campaignId: string; campaignName: string; issuer: string; source: string; refId: string; refCode: string; branchCode: string; usedOn: string; amount: number };

/** Gọi action đọc của module khác; module chưa bật / thiếu quyền đọc → null. */
// [2026-11-30 03:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-075: mở tryCall, costRows, unitRatios cho bảng điều hành theo kênh (BH16) dùng chung (đóng góp)
export async function tryCall<T>(ctx: ActionContext, id: string, input: Record<string, unknown>): Promise<T | null> {
  try {
    return await ctx.actions.call<T>(id, input);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code !== 'NOT_FOUND' && code !== 'FORBIDDEN') throw e;
    return null;
  }
}

const allLines = (s: Snap) => [...(s.lines ?? []), ...(s.zBill?.lines ?? [])];
const posGift = (l: SnapLine) => isGiftLine({ isGift: l.isGift, amount: roundMoney(Number(l.amount ?? 0) + Number(l.taxAmount ?? 0)), qty: Number(l.unitQty), unitPrice: Number(l.unitPrice ?? 0) });

type PosOrder = { order_id: string; code: string; d: string; branch_code: string; customer_code: string | null; snapshot: Snap; total: string };
type PosReturnLine = { return_id: string; code: string; d: string; branch_code: string; order_code: string; customer_code: string | null; snapshot: Snap; line_key: string; unit_qty: string };

async function posOrders(tx: Tx, f: ReportFilter): Promise<PosOrder[]> {
  return (await sql<PosOrder>`
    SELECT o.order_id, o.code, o.business_date::text AS d, o.branch_code, o.customer_code, o.snapshot, o.total FROM mod_pos.orders o
     WHERE o.status = 'completed' AND o.business_date BETWEEN ${f.from}::date AND ${f.to}::date
       ${f.branches.length ? sql`AND o.branch_code IN (${sql.join(f.branches)})` : sql``}
     ORDER BY o.business_date, o.code`.execute(tx)).rows;
}

/** Dòng phiếu trả máy bán (theo dòng đơn gốc) — chỉ dòng quà được dùng. */
async function posReturnLines(tx: Tx, f: ReportFilter): Promise<PosReturnLine[]> {
  return (await sql<PosReturnLine>`
    SELECT r.return_id, r.code, r.business_date::text AS d, r.branch_code, o.code AS order_code, o.customer_code, o.snapshot, rl.line_key, rl.unit_qty
      FROM mod_pos.returns r
      JOIN mod_pos.return_lines rl ON rl.return_id = r.return_id
      JOIN mod_pos.orders o ON o.order_id = r.order_id
     WHERE r.business_date BETWEEN ${f.from}::date AND ${f.to}::date
       ${f.branches.length ? sql`AND r.branch_code IN (${sql.join(f.branches)})` : sql``}
     ORDER BY r.business_date, r.code, rl.line_key`.execute(tx)).rows;
}

function posMoves(orders: readonly PosOrder[], returns: readonly PosReturnLine[]): GiftMove[] {
  const out: GiftMove[] = [];
  for (const o of orders) {
    for (const l of allLines(o.snapshot)) {
      if (!posGift(l)) continue;
      const qty = Number(l.unitQty);
      out.push({
        source: 'pos', kind: 'sale', refId: o.order_id, refCode: o.code, originalCode: '', date: o.d, branchCode: o.branch_code,
        customerCode: o.customer_code ?? '', customerName: o.customer_code ? (o.snapshot.customer?.name ?? '') : '', phone: o.snapshot.customer?.phone ?? '',
        programKey: posProgramOf(l), sku: l.sku, itemId: l.itemId ?? null,
        name: l.name ?? l.sku, unit: l.unitName ?? '', qty, baseQty: Math.round(qty * Number(l.unitRatio ?? 1) * 10_000) / 10_000,
      });
    }
  }
  for (const r of returns) {
    const l = allLines(r.snapshot).find((x) => x.lineId === r.line_key);
    if (!l || !posGift(l)) continue;
    const qty = -Number(r.unit_qty);
    out.push({
      source: 'pos', kind: 'return', refId: r.return_id, refCode: r.code, originalCode: r.order_code, date: r.d, branchCode: r.branch_code,
      customerCode: r.customer_code ?? '', customerName: r.customer_code ? (r.snapshot.customer?.name ?? '') : '', phone: r.snapshot.customer?.phone ?? '',
      programKey: posProgramOf(l), sku: l.sku, itemId: l.itemId ?? null,
      name: l.name ?? l.sku, unit: l.unitName ?? '', qty, baseQty: Math.round(qty * Number(l.unitRatio ?? 1) * 10_000) / 10_000,
    });
  }
  return out;
}

function pbMoves(docs: readonly PbDoc[], ratioOf: (sku: string, unit: string) => number, phones: ReadonlyMap<string, string>): GiftMove[] {
  const out: GiftMove[] = [];
  for (const d of docs) {
    const sign = d.kind === 'sale_return' ? -1 : 1;
    for (const l of d.lines) {
      if (!isGiftLine({ isGift: l.isGift, amount: Number(l.amount), qty: Number(l.qty), unitPrice: Number(l.unitPrice) })) continue;
      const qty = sign * Number(l.qty);
      out.push({
        source: 'phieu-ban', kind: d.kind === 'sale_return' ? 'return' : 'sale', refId: d.id, refCode: d.docNo, originalCode: d.originalDocNo ?? '', date: d.docDate,
        branchCode: d.branchCode, customerCode: d.partnerCode, customerName: d.partnerName, phone: phones.get(d.partnerCode) ?? '',
        programKey: giftProgramOf({ policyKey: l.promo }), sku: l.sku, itemId: null, name: l.name || l.sku, unit: l.unit,
        qty, baseQty: Math.round(qty * ratioOf(l.sku, l.unit) * 10_000) / 10_000,
      });
    }
  }
  return out;
}

/** Giá vốn tháng (mọi tháng có tính) của các mã (quà, hoặc mọi dòng hàng — NT-BH-075) ở các cửa hàng. */
export async function costRows(tx: Tx, moves: readonly Pick<GiftMove, 'sku' | 'itemId' | 'branchCode'>[]): Promise<CostRow[]> {
  const skus = [...new Set(moves.map((m) => m.sku))];
  const ids = [...new Set(moves.map((m) => m.itemId).filter((x): x is string => Boolean(x)))];
  const branches = [...new Set(moves.map((m) => m.branchCode))];
  if (!skus.length) return [];
  return (await sql<{ branch_code: string; year: number; month: number; sku: string; item_id: string | null; wh_type: string | null; unit_cost: string }>`
    SELECT branch_code, year, month, sku, item_id, wh_type, unit_cost FROM bizcity_read.monthly_unit_costs
     WHERE branch_code IN (${sql.join(branches)}) AND (sku IN (${sql.join(skus)}) ${ids.length ? sql`OR item_id IN (${sql.join(ids)})` : sql``})`.execute(tx)).rows
    .map((r) => ({ branchCode: r.branch_code, year: Number(r.year), month: Number(r.month), sku: r.sku, itemId: r.item_id, whType: r.wh_type ?? '', unitCost: Number(r.unit_cost) }));
}

/** Tỉ lệ ĐVT → ĐVT nhỏ nhất (phiếu BH10 chỉ ghi tên ĐVT): ĐVT gốc của mặt hàng = 1; ĐVT khác theo bảng giá; không thấy = 1. */
export async function unitRatios(tx: Tx, skus: readonly string[]) {
  const ratio = new Map<string, number>();
  if (skus.length) {
    for (const r of (await sql<{ sku: string; unit: string | null }>`SELECT sku, unit FROM bizcity_read.products WHERE sku IN (${sql.join([...skus])})`.execute(tx)).rows) {
      if (r.unit) ratio.set(`${r.sku}|${r.unit}`, 1);
    }
    for (const r of (await sql<{ sku: string; unit: string; ratio: string }>`
      SELECT DISTINCT sku, unit, ratio FROM bizcity_read.branch_prices WHERE sku IN (${sql.join([...skus])})`.execute(tx)).rows) {
      if (!ratio.has(`${r.sku}|${r.unit}`)) ratio.set(`${r.sku}|${r.unit}`, Number(r.ratio) || 1);
    }
  }
  return (sku: string, unit: string) => ratio.get(`${sku}|${unit}`) ?? 1;
}

async function partnerPhones(tx: Tx, codes: readonly string[]) {
  const out = new Map<string, string>();
  const list = [...new Set(codes.filter(Boolean))];
  for (let i = 0; i < list.length; i += 1000) {
    const part = list.slice(i, i + 1000);
    for (const r of (await sql<{ code: string; phone: string | null; mobile: string | null }>`
      SELECT code, phone, mobile FROM bizcity_read.partners WHERE code IN (${sql.join(part)})`.execute(tx)).rows) out.set(r.code, r.mobile || r.phone || '');
  }
  return out;
}

/** Giá bán lẻ hiện hành của cửa hàng theo ĐVT (gồm thuế) — như báo cáo khách BH23. */
async function retailPrices(tx: Tx, skus: readonly string[]) {
  const prices = new Map<string, number>();
  if (skus.length) {
    for (const r of (await sql<{ branch_code: string; sku: string; unit: string; ratio: string; price: string | null }>`
      SELECT branch_code, sku, unit, ratio, price FROM bizcity_read.branch_prices WHERE sku IN (${sql.join([...skus])}) AND price IS NOT NULL`.execute(tx)).rows) {
      prices.set(`${r.branch_code}|${r.sku}|${r.unit}`, Number(r.price));
      if (Number(r.ratio) === 1 && !prices.has(`${r.branch_code}|${r.sku}|`)) prices.set(`${r.branch_code}|${r.sku}|`, Number(r.price));
    }
  }
  return (branch: string, sku: string, unit: string) => prices.get(`${branch}|${sku}|${unit}`) ?? prices.get(`${branch}|${sku}|`) ?? null;
}

/** Tên chương trình (lý do / tên ở bản nháp BH18 mới nhất) + tên dòng đặc biệt. */
async function programNames(tx: Tx): Promise<Map<string, string>> {
  const m = new Map<string, string>(Object.entries(NAMES));
  for (const r of (await sql<{ policy_key: string; reason: string | null }>`
    SELECT DISTINCT ON (policy_key) policy_key, reason FROM mod_pos.promo_drafts ORDER BY policy_key, updated_at DESC`.execute(tx)).rows) {
    if (r.reason) m.set(r.policy_key, r.reason);
  }
  return m;
}

type Base = { orders: PosOrder[]; gifts: CostedGift[]; pbDocs: PbDoc[]; names: Map<string, string>; phieuBan: Src };

/** Dòng quà (đã gắn giá vốn tháng / tạm tính, và giá bán lẻ khi `retail`) + đơn máy bán + phiếu BH10 trong kỳ. */
async function baseData(ctx: ActionContext, f: ReportFilter, retail: boolean): Promise<Base> {
  const branchCodes = f.branches.length ? { branchCodes: f.branches.join(',') } : {};
  const pb = await tryCall<{ docs: PbDoc[] }>(ctx, 'phieu-ban.customer.docs', { from: f.from, to: f.to, ...branchCodes });
  const pbDocs = pb?.docs ?? [];
  return ctx.data.module(async (tx) => {
    const orders = await posOrders(tx, f);
    const returns = await posReturnLines(tx, f);
    const pbSkus = [...new Set(pbDocs.flatMap((d) => d.lines.filter((l) => l.isGift || Number(l.amount) === 0).map((l) => l.sku)))];
    const ratioOf = await unitRatios(tx, pbSkus);
    const phones = await partnerPhones(tx, pbDocs.map((d) => d.partnerCode));
    let moves = [...posMoves(orders, returns), ...pbMoves(pbDocs, ratioOf, phones)];
    if (retail) {
      const priceOf = await retailPrices(tx, [...new Set(moves.map((m) => m.sku))]);
      moves = moves.map((m) => ({ ...m, retailPrice: priceOf(m.branchCode, m.sku, m.unit) }));
    }
    const gifts = costGifts(moves, costLookup(await costRows(tx, moves)));
    gifts.sort((a, b) => a.date.localeCompare(b.date) || a.refCode.localeCompare(b.refCode) || a.sku.localeCompare(b.sku));
    return { orders, gifts, pbDocs, names: await programNames(tx), phieuBan: pb ? 'ok' : 'unavailable' };
  });
}

export const nameFrom = (names: ReadonlyMap<string, string>) => (key: string) => names.get(key) ?? (key.startsWith('V:') ? key.slice(2) : key);

/** NT-BH-069: dòng quà quyết toán (chi tiết) trong kỳ. */
export async function giftSettlementData(ctx: ActionContext, f: ReportFilter) {
  if (f.empty) return { gifts: [] as CostedGift[], names: new Map(Object.entries(NAMES)), meta: { phieuBan: 'ok' as Src } };
  const b = await baseData(ctx, f, true);
  return { gifts: b.gifts, names: b.names, meta: { phieuBan: b.phieuBan } };
}

/**
 * NT-BH-068: dòng đóng góp chi phí (chương trình × chứng từ) trong kỳ. `kinds` lọc loại dòng; `program` lọc mã / tên (gõ một phần).
 */
export async function promoCostData(ctx: ActionContext, f: ReportFilter, o: { kinds?: readonly RowKind[]; program?: string } = {}) {
  const none = { lines: [] as ReturnType<typeof costLines>, names: new Map(Object.entries(NAMES)), meta: { phieuBan: 'ok' as Src, voucher: 'ok' as Src } };
  if (f.empty) return none;
  const b = await baseData(ctx, f, false);
  const docs = new Map<string, DocRef>();
  for (const o2 of b.orders) docs.set(`pos:${o2.order_id}`, { source: 'pos', refId: o2.order_id, refCode: o2.code, date: o2.d, branchCode: o2.branch_code, total: Number(o2.total) });
  for (const d of b.pbDocs) if (d.kind === 'sale') docs.set(`phieu-ban:${d.id}`, { source: 'phieu-ban', refId: d.id, refCode: d.docNo, date: d.docDate, branchCode: d.branchCode, total: Number(d.total) });

  const useRows = await ctx.data.module(async (tx) => (await sql<{ policy_key: string; source: 'pos' | 'phieu-ban'; ref_id: string; discount: string; released: boolean }>`
    SELECT policy_key, source, ref_id, discount, released_at IS NOT NULL AS released FROM mod_pos.promo_uses
     WHERE business_date BETWEEN ${f.from}::date AND ${f.to}::date
       ${f.branches.length ? sql`AND branch_code IN (${sql.join(f.branches)})` : sql``}`.execute(tx)).rows);
  const uses = useRows.filter((r) => !r.released).map((r): UseRow => ({ key: r.policy_key, source: r.source, refId: r.ref_id, discount: Number(r.discount) }));
  const released = new Set(useRows.filter((r) => r.released).map((r) => `${r.policy_key}|${r.source}:${r.ref_id}`));

  // Voucher theo module voucher (mã đã dùng, tiền thực trừ, đợt); chưa đọc được → voucher dùng ở đơn máy bán (bảng của module).
  const branchCodes = f.branches.length ? { branchCodes: f.branches.join(',') } : {};
  const vu = await tryCall<{ uses: VoucherUse[] }>(ctx, 'voucher.usage.list', { from: f.from, to: f.to, ...branchCodes });
  let vouchers: VoucherRow[];
  if (vu) {
    vouchers = vu.uses.filter((u) => u.source === 'pos' || u.source === 'phieu-ban').map((u) => ({
      campaignId: u.campaignId, campaignName: u.campaignName, issuer: u.issuer === 'brand' ? 'brand' : 'tgs', source: u.source as 'pos' | 'phieu-ban',
      refId: u.refId, refCode: u.refCode, date: u.usedOn, branchCode: u.branchCode, amount: Number(u.amount),
    }));
  } else {
    const names = new Map(b.orders.flatMap((o2) => (o2.snapshot.voucherUses ?? []).map((v) => [`${o2.order_id}|${v.code ?? ''}`, v.campaignName ?? ''] as const)));
    vouchers = await ctx.data.module(async (tx) => (await sql<{ code: string; order_id: string; order_code: string; branch_code: string; d: string; kind: string; amount: string; campaign_id: string }>`
      SELECT code, order_id, order_code, branch_code, business_date::text AS d, kind, amount, campaign_id FROM mod_pos.voucher_uses
       WHERE released_at IS NULL AND business_date BETWEEN ${f.from}::date AND ${f.to}::date
         ${f.branches.length ? sql`AND branch_code IN (${sql.join(f.branches)})` : sql``}`.execute(tx)).rows
      .map((r): VoucherRow => ({
        campaignId: r.campaign_id, campaignName: names.get(`${r.order_id}|${r.code}`) ?? '', issuer: r.kind === 'payment' ? 'brand' : 'tgs', source: 'pos',
        refId: r.order_id, refCode: r.order_code, date: r.d, branchCode: r.branch_code, amount: Number(r.amount),
      })));
  }
  // Voucher của chứng từ không còn tính (đơn chờ thanh toán / đã huỷ, phiếu bỏ duyệt) thì bỏ; phiếu BH10 chưa đọc được thì giữ.
  vouchers = vouchers.filter((v) => docs.has(`${v.source}:${v.refId}`) || (v.source === 'phieu-ban' && b.phieuBan === 'unavailable'));
  for (const v of vouchers) if (v.campaignName && !b.names.has(voucherKey(v.campaignId))) b.names.set(voucherKey(v.campaignId), v.campaignName);

  const pointVouchers: PointVoucherRow[] = b.orders.map((o2) => ({ refId: o2.order_id, amount: pointVoucherAmount(o2.snapshot) })).filter((p) => p.amount > 0);
  const nameOf = nameFrom(b.names);
  let lines = costLines({ uses, gifts: b.gifts, vouchers, pointVouchers, docs, released });
  if (o.kinds?.length) lines = lines.filter((l) => o.kinds!.includes(l.rowKind));
  if (o.program?.trim()) {
    const q = o.program.trim().toLowerCase();
    lines = lines.filter((l) => `${l.rowKey} ${nameOf(l.rowKey)}`.toLowerCase().includes(q));
  }
  return { lines, names: b.names, meta: { phieuBan: b.phieuBan, voucher: (vu ? 'ok' : 'unavailable') as Src } };
}

