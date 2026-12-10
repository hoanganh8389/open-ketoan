/**
 * Báo cáo khách hàng (phiếu NT-BH-034 §2 B) — lấy từng lần mua / trả của khách: đơn máy bán (bảng của module) + phiếu bán BH10, voucher,
 * điểm qua action ĐỌC của module phieu-ban / voucher / loyalty (không đọc bảng của module khác). Module chưa bật / người xem thiếu quyền
 * đọc → phần đó lấy theo bản chụp đơn (voucher, điểm) hoặc bỏ (phiếu BH10), meta báo 'unavailable'. Giá trị quà theo giá bán của cửa hàng
 * (`bizcity_read.branch_prices`). Chạy trong ctx.data.module (RLS lọc theo đơn vị).
 */
// [2026-11-19 Võ Hoàng] NGHIEM-THU — NT-BH-034: số liệu báo cáo khách hàng (đóng góp)
import { roundMoney, sql, z, type ActionContext } from '@bizcity/module-sdk';
import { branchList } from './admin.js';
import { listChannels, orderChannelSql } from './channels.js';
import { channelKey, orderDiscount } from './domain/channels.js';
import {
  customerTypeOf, giftKindOf, hasCustomerQuery, isGiftLine, purchaseMatches, withGiftValues, type CustomerInfo, type CustomerQuery, type Purchase, type PurchaseLine, type VoucherFact,
} from './domain/customer-report.js';
import { todayVn } from './read.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
type Src = 'ok' | 'unavailable';

type SnapLine = {
  sku: string; name?: string; unitName?: string; unitQty: number; unitPrice?: number; amount?: number; taxAmount?: number; isGift?: boolean;
  promoDiscount?: number; voucherDiscount?: number; policyRef?: { key: string };
  // [2026-11-29 11:54 PM Võ Hoàng] NGHIEM-THU — NT-BH-071: giftKey lp:… (quà đổi điểm), hạng lúc mua, voucher đổi điểm đã dùng (đóng góp)
  giftKey?: string;
};
type Snap = {
  customer?: { id?: string; name?: string; phone?: string }; saleSource?: string; lines?: SnapLine[]; zBill?: { lines?: SnapLine[] };
  voucherUses?: { code: string; campaignName?: string; amount: number; kind?: string }[]; loyalty?: { earned?: number; redeemed?: number; tierName?: string };
  usedVouchers?: string[];
};

export type CustomerFilter = { from: string; to: string; branches: string[]; channels: string[]; customer?: string };

/** Tham số chung của hai action báo cáo khách: khoảng ngày (mặc định hôm nay), chi nhánh trong phạm vi người xem, kênh. */
export function customerFilter(ctx: ActionContext, i: { from?: string; to?: string; branchCodes?: string; channels?: string }): CustomerFilter & { empty: boolean } {
  const from = i.from ?? todayVn();
  let branches = branchList(i.branchCodes);
  const scope = ctx.branchScope;
  if (scope) branches = branches.length ? branches.filter((b) => scope.includes(b)) : [...scope];
  return { from, to: i.to ?? from, branches, channels: branchList(i.channels).map((c) => c.toUpperCase()), empty: scope !== null && branches.length === 0 };
}

function posLine(l: SnapLine): PurchaseLine {
  const qty = Number(l.unitQty);
  const unitPrice = Number(l.unitPrice ?? 0);
  const amount = roundMoney(Number(l.amount ?? 0) + Number(l.taxAmount ?? 0));
  const gift = isGiftLine({ isGift: l.isGift, amount, qty, unitPrice });
  return {
    sku: l.sku, name: l.name ?? l.sku, unit: l.unitName ?? '', qty, unitPrice, discount: gift ? 0 : roundMoney(Math.max(0, unitPrice * qty - amount)),
    amount, isGift: gift, promo: l.policyRef?.key ?? null, ...(gift ? { giftKind: giftKindOf({ promo: l.policyRef?.key ?? null, giftKey: l.giftKey ?? null }) } : {}),
  };
}

/** NT-BH-071 KH3: voucher đổi điểm đã dùng ở đơn (mã trên đơn; tiền = tiền voucher chia vào dòng − voucher module Voucher loại giảm giá). */
function pointVoucherUses(snap: Snap): { code: string; campaignName: string; amount: number }[] {
  const codes = snap.usedVouchers ?? [];
  if (!codes.length) return [];
  const all = [...(snap.lines ?? []), ...(snap.zBill?.lines ?? [])].reduce((t, l) => t + Number(l.voucherDiscount ?? 0), 0);
  const tgs = (snap.voucherUses ?? []).filter((v) => (v.kind ?? 'discount') === 'discount').reduce((t, v) => t + Number(v.amount), 0);
  const amount = roundMoney(Math.max(0, all - tgs));
  return codes.map((code, i) => ({ code, campaignName: 'Voucher đổi điểm', amount: i === 0 ? amount : 0 }));
}

// [2026-12-08 01:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: khách lẻ — đơn máy bán / phiếu BH10 không chọn khách lưu mã khách TRỐNG (mod_pos.orders.customer_code,
// phieu-ban partner_code), sổ kế toán ghi đối tượng KHACH-LE. Hồ sơ KHACH-LE ở DM12 (hoặc lọc khách = KHACH-LE) phải thấy các đơn đó: mã trống và
// KHACH-LE coi là một (đóng góp)
export const KHACH_LE = 'KHACH-LE';
const maKhachLoc = (c: string | undefined): string[] | undefined => (c === undefined ? undefined : c === '' || c.toUpperCase() === KHACH_LE ? ['', KHACH_LE] : [c]);

/** Đơn máy bán đã hoàn tất (ngày bán) + phiếu trả (ngày trả; khách, kênh của đơn gốc). */
async function posPurchases(tx: Tx, f: CustomerFilter): Promise<Purchase[]> {
  const inB = (col: string) => (f.branches.length ? sql`AND ${sql.ref(col)} IN (${sql.join(f.branches)})` : sql``);
  const ma = maKhachLoc(f.customer);
  const byCust = (col: string) => (ma ? sql`AND coalesce(${sql.ref(col)}, '') IN (${sql.join(ma)})` : sql``);
  const orders = (await sql<{ order_id: string; code: string; d: string; branch_code: string; customer_code: string | null; snapshot: Snap; total: string }>`
    SELECT o.order_id, o.code, o.business_date::text AS d, o.branch_code, o.customer_code, o.snapshot, o.total FROM mod_pos.orders o
     WHERE o.status = 'completed' AND o.business_date BETWEEN ${f.from}::date AND ${f.to}::date ${inB('o.branch_code')} ${byCust('o.customer_code')}
     ORDER BY o.business_date, o.code`.execute(tx)).rows;
  const returns = (await sql<{ return_id: string; code: string; d: string; branch_code: string; customer_code: string | null; customer: Snap['customer'] | null; order_code: string; refund_total: string; channel: string }>`
    SELECT r.return_id, r.code, r.business_date::text AS d, r.branch_code, o.customer_code, o.snapshot->'customer' AS customer, o.code AS order_code, r.refund_total,
           ${orderChannelSql('o.snapshot')} AS channel
      FROM mod_pos.returns r JOIN mod_pos.orders o ON o.order_id = r.order_id
     WHERE r.business_date BETWEEN ${f.from}::date AND ${f.to}::date ${inB('r.branch_code')} ${byCust('o.customer_code')}
     ORDER BY r.business_date, r.code`.execute(tx)).rows;
  return [
    ...orders.map((o): Purchase => {
      const lines = [...(o.snapshot.lines ?? []), ...(o.snapshot.zBill?.lines ?? [])].map(posLine);
      const goods = roundMoney(lines.filter((l) => !l.isGift).reduce((s, l) => s + l.unitPrice * l.qty, 0));
      const paid = roundMoney(lines.filter((l) => !l.isGift).reduce((s, l) => s + l.amount, 0));
      return {
        source: 'pos', kind: 'sale', refId: o.order_id, refCode: o.code, date: o.d, branchCode: o.branch_code, channel: channelKey(o.snapshot.saleSource),
        customerCode: o.customer_code ?? '', customerName: o.customer_code ? (o.snapshot.customer?.name ?? '') : '', phone: o.snapshot.customer?.phone ?? '',
        goods, discount: roundMoney(Math.max(0, goods - paid)), total: Number(o.total), returns: 0,
        vouchers: (o.snapshot.voucherUses ?? []).map((v) => ({ code: v.code, campaignName: v.campaignName ?? '', amount: Number(v.amount) })),
        pointsEarned: Number(o.snapshot.loyalty?.earned ?? 0), pointsRedeemed: Number(o.snapshot.loyalty?.redeemed ?? 0), lines,
        tier: o.customer_code ? (o.snapshot.loyalty?.tierName ?? '') : '', channelDiscount: orderDiscount(o.snapshot),
        pointVouchers: pointVoucherUses(o.snapshot),
      };
    }),
    ...returns.map((r): Purchase => ({
      source: 'pos', kind: 'return', refId: r.return_id, refCode: r.code, date: r.d, branchCode: r.branch_code, channel: r.channel,
      customerCode: r.customer_code ?? '', customerName: r.customer_code ? (r.customer?.name ?? '') : '', phone: r.customer?.phone ?? '',
      goods: 0, discount: 0, total: 0, returns: Number(r.refund_total), originalCode: r.order_code, vouchers: [], pointsEarned: 0, pointsRedeemed: 0, lines: [],
    })),
  ];
}

type PbDoc = {
  id: string; kind: 'sale' | 'sale_return'; docNo: string; docDate: string; branchCode: string; partnerCode: string; partnerName: string; channel: string;
  originalDocNo: string | null; total: number; goods: number; discount: number; lines: PurchaseLine[]; vouchers: { code: string; campaignName: string; amount: number }[];
  channelDiscount?: number;
};
type VoucherUse = { code: string; campaignName: string; source: string; refId: string; amount: number };
type PointRow = { refId: string; earned: number; redeemed: number };

/** Gọi action đọc của module khác; module chưa bật / thiếu quyền đọc → null. */
async function tryCall<T>(ctx: ActionContext, id: string, input: Record<string, unknown>): Promise<T | null> {
  try {
    return await ctx.actions.call<T>(id, input);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code !== 'NOT_FOUND' && code !== 'FORBIDDEN') throw e;
    return null;
  }
}

/**
 * Mọi lần mua / trả của khách trong bộ lọc (đã gắn voucher, điểm, giá trị quà). `meta`: nguồn phieu-ban / voucher / loyalty có đọc được
 * không (unavailable → voucher, điểm của đơn máy bán lấy theo bản chụp đơn lúc bán).
 */
export async function customerPurchases(ctx: ActionContext, f: CustomerFilter & { empty: boolean }): Promise<{ purchases: Purchase[]; meta: { phieuBan: Src; voucher: Src; loyalty: Src } }> {
  if (f.empty) return { purchases: [], meta: { phieuBan: 'ok', voucher: 'ok', loyalty: 'ok' } };
  const branchCodes = f.branches.length ? { branchCodes: f.branches.join(',') } : {};
  const pos = await ctx.data.module((tx) => posPurchases(tx, f));
  // Khách lẻ: hỏi phiếu bán cả mã trống lẫn KHACH-LE (action của phieu-ban lọc đúng một mã).
  const ma = maKhachLoc(f.customer);
  const pbs = await Promise.all((ma ?? [undefined]).map((c) => tryCall<{ docs: PbDoc[] }>(ctx, 'phieu-ban.customer.docs', { from: f.from, to: f.to, ...branchCodes, ...(c !== undefined ? { partnerCode: c } : {}) })));
  const pb = pbs.every((x) => x) ? { docs: pbs.flatMap((x) => x!.docs) } : null;
  const docs: Purchase[] = (pb?.docs ?? []).map((d) => ({
    source: 'phieu-ban', kind: d.kind === 'sale_return' ? 'return' : 'sale', refId: d.id, refCode: d.docNo, date: d.docDate, branchCode: d.branchCode, channel: d.channel,
    customerCode: d.partnerCode, customerName: d.partnerName, phone: '', goods: d.kind === 'sale' ? d.goods : 0, discount: d.kind === 'sale' ? d.discount : 0,
    total: d.kind === 'sale' ? d.total : 0, returns: d.kind === 'sale_return' ? d.total : 0, originalCode: d.originalDocNo,
    vouchers: d.kind === 'sale' ? d.vouchers.map((v) => ({ code: v.code, campaignName: v.campaignName, amount: v.amount })) : [],
    pointsEarned: 0, pointsRedeemed: 0,
    lines: d.kind === 'sale' ? d.lines.map((l) => (l.isGift ? { ...l, giftKind: giftKindOf({ promo: l.promo }) } : l)) : [],
    channelDiscount: d.kind === 'sale' ? Number(d.channelDiscount ?? d.discount) : 0,
  }));
  let all = [...pos, ...docs];
  if (f.channels.length) all = all.filter((p) => f.channels.includes(p.channel));

  // Voucher: theo module voucher (mã đã dùng, tiền thực trừ) — thay bản chụp đơn / phiếu.
  const vu = await tryCall<{ uses: VoucherUse[] }>(ctx, 'voucher.usage.list', { from: f.from, to: f.to, ...branchCodes });
  if (vu) {
    const by = new Map<string, VoucherUse[]>();
    for (const u of vu.uses) by.set(`${u.source}:${u.refId}`, [...(by.get(`${u.source}:${u.refId}`) ?? []), u]);
    all = all.map((p) => (p.kind === 'sale' ? { ...p, vouchers: (by.get(`${p.source}:${p.refId}`) ?? []).map((u) => ({ code: u.code, campaignName: u.campaignName, amount: u.amount })) } : p));
  }
  // NT-BH-071 KH3: voucher đổi điểm đã dùng (module Điểm thành viên) — cộng vào cột voucher đã dùng.
  all = all.map(({ pointVouchers, ...p }) => (pointVouchers?.length ? { ...p, vouchers: [...p.vouchers, ...pointVouchers] } : p));
  // Điểm: theo sổ điểm (module loyalty) — thay bản chụp đơn.
  const lp = await tryCall<{ items: PointRow[] }>(ctx, 'loyalty.order.points', { from: f.from, to: f.to, ...branchCodes, ...(f.customer ? { partnerCode: f.customer } : {}) });
  if (lp) {
    const by = new Map(lp.items.map((x) => [x.refId, x]));
    all = all.map((p) => (p.source === 'pos' && p.kind === 'sale' ? { ...p, pointsEarned: by.get(p.refId)?.earned ?? 0, pointsRedeemed: by.get(p.refId)?.redeemed ?? 0 } : p));
  }

  // Giá trị quà theo giá bán của cửa hàng.
  const giftSkus = [...new Set(all.flatMap((p) => p.lines.filter((l) => l.isGift).map((l) => l.sku)))];
  const prices = new Map<string, number>();
  if (giftSkus.length) {
    const rows = await ctx.data.module(async (tx) => (await sql<{ branch_code: string; sku: string; unit: string; ratio: string; price: string | null }>`
      SELECT branch_code, sku, unit, ratio, price FROM bizcity_read.branch_prices WHERE sku IN (${sql.join(giftSkus)}) AND price IS NOT NULL`.execute(tx)).rows);
    for (const r of rows) {
      prices.set(`${r.branch_code}|${r.sku}|${r.unit}`, Number(r.price));
      if (Number(r.ratio) === 1 && !prices.has(`${r.branch_code}|${r.sku}|`)) prices.set(`${r.branch_code}|${r.sku}|`, Number(r.price));
    }
  }
  all = all.map((p) => ({ ...p, lines: withGiftValues(p.lines, (sku, unit) => prices.get(`${p.branchCode}|${sku}|${unit}`) ?? prices.get(`${p.branchCode}|${sku}|`) ?? null) }));
  all.sort((a, b) => a.date.localeCompare(b.date) || a.refCode.localeCompare(b.refCode));
  return { purchases: all, meta: { phieuBan: pb ? 'ok' : 'unavailable', voucher: vu ? 'ok' : 'unavailable', loyalty: lp ? 'ok' : 'unavailable' } };
}

// [2026-11-29 11:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-071: thông tin mức khách (nhóm, loại, lần mua đầu / gần nhất, điểm cuối kỳ, hạng, voucher) và lọc nhóm / loại khách dùng chung cho BH23, BH22 (đóng góp)

/** Tham số lọc nhóm / loại khách (NK1, NK3, NK4) — dùng chung cho các action báo cáo. Danh sách cách nhau dấu phẩy. */
export const customerQueryInput = {
  groups: z.string().max(2000).optional(), member: z.enum(['member', 'guest']).optional(), ctype: z.enum(['personal', 'business']).optional(),
  newOld: z.enum(['new', 'old']).optional(), tiers: z.string().max(1000).optional(), q: z.string().trim().max(100).optional(),
};
type QueryIn = { groups?: string; member?: 'member' | 'guest'; ctype?: 'personal' | 'business'; newOld?: 'new' | 'old'; tiers?: string; q?: string };
const csv = (s: string | undefined) => [...new Set((s ?? '').split(',').map((x) => x.trim()).filter(Boolean))];
export function customerQueryOf(i: QueryIn): CustomerQuery {
  return {
    ...(csv(i.groups).length ? { groups: csv(i.groups) } : {}), ...(i.member ? { member: i.member } : {}), ...(i.ctype ? { ctype: i.ctype } : {}),
    ...(i.newOld ? { newOld: i.newOld } : {}), ...(csv(i.tiers).length ? { tiers: csv(i.tiers) } : {}), ...(i.q ? { q: i.q } : {}),
  };
}

const phoneKey = (raw: string | null | undefined) => {
  const d = String(raw ?? '').replace(/\D/g, '');
  const p = d.startsWith('84') && d.length === 11 ? `0${d.slice(2)}` : d;
  return /^0\d{9}$/.test(p) ? p : '';
};

/** Gọi action đọc theo từng phần 500 mã khách; một phần không đọc được (module chưa bật / thiếu quyền) → null. */
async function callChunks<T, R>(ctx: ActionContext, id: string, codes: readonly string[], input: (part: string[]) => Record<string, unknown>, pick: (r: T) => R[]): Promise<R[] | null> {
  const out: R[] = [];
  for (let i = 0; i < codes.length; i += 500) {
    const r = await tryCall<T>(ctx, id, input(codes.slice(i, i + 500)));
    if (r === null) return null;
    out.push(...pick(r));
  }
  return out;
}

export type InfoMeta = { firstLast: Src; points: Src; vouchers: Src };

/**
 * Thông tin mức khách của các khách có trong `purchases` (không theo bộ lọc cửa hàng / kênh): hồ sơ (nhóm DM08, loại, MST — danh mục đối tượng),
 * lần mua đầu / gần nhất trên toàn hệ thống (đơn máy bán + phiếu BH10), số dư điểm + hạng cuối ngày `to`, hạng hiện tại, voucher (module Voucher
 * theo mã khách / SĐT; voucher đổi điểm). Phần nào module chưa bật / người xem thiếu quyền đọc → bỏ trống, meta báo 'unavailable'.
 */
export async function customerInfo(ctx: ActionContext, purchases: readonly Purchase[], to: string): Promise<{ info: Map<string, CustomerInfo>; tiers: string[]; meta: InfoMeta }> {
  const codes = [...new Set(purchases.map((p) => p.customerCode).filter(Boolean))];
  const info = new Map<string, CustomerInfo>();
  if (!codes.length) return { info, tiers: [], meta: { firstLast: 'ok', points: 'ok', vouchers: 'ok' } };
  const phones = new Map<string, Set<string>>();
  const addPhone = (code: string, raw: string | null | undefined) => { const k = phoneKey(raw); if (k) phones.set(code, (phones.get(code) ?? new Set()).add(k)); };
  for (const p of purchases) if (p.customerCode) addPhone(p.customerCode, p.phone);

  const { partners, posFl } = await ctx.data.module(async (tx) => {
    const partners = new Map<string, { name: string; group_code: string | null; customer_type: string | null; tax_code: string | null; phone: string | null; mobile: string | null }>();
    const posFl = new Map<string, { first: string; last: string | null }>();
    for (let i = 0; i < codes.length; i += 1000) {
      const part = codes.slice(i, i + 1000);
      for (const r of (await sql<{ code: string; name: string; group_code: string | null; customer_type: string | null; tax_code: string | null; phone: string | null; mobile: string | null }>`
        SELECT code, name, group_code, customer_type, tax_code, phone, mobile FROM bizcity_read.partners WHERE code IN (${sql.join(part)})`.execute(tx)).rows) partners.set(r.code, r);
      // KH2: toàn hệ thống — mọi cửa hàng, mọi kênh, không theo phạm vi người xem (chỉ lấy ngày).
      for (const r of (await sql<{ c: string; first: string; last: string | null }>`
        SELECT customer_code AS c, min(business_date)::text AS first, max(business_date) FILTER (WHERE business_date <= ${to}::date)::text AS last
          FROM mod_pos.orders WHERE status = 'completed' AND customer_code IN (${sql.join(part)}) GROUP BY customer_code`.execute(tx)).rows) posFl.set(r.c, { first: r.first, last: r.last });
    }
    return { partners, posFl };
  });
  for (const [code, p] of partners) { addPhone(code, p.mobile); addPhone(code, p.phone); }

  const pbFl = await callChunks<{ items: { partnerCode: string; first: string; last: string | null }[] }, { partnerCode: string; first: string; last: string | null }>(
    ctx, 'phieu-ban.customer.first-last', codes, (part) => ({ partnerCodes: part.join(','), to }), (r) => r.items);
  type LoyItem = { partnerCode: string; balanceEnd: number; tierEnd: string; tierNow: string };
  type LoyVoucher = { code: string; partnerCode: string; issuedOn: string; expiresOn: string | null; usedOn: string | null; value: number };
  let tiers: string[] = [];
  const loy = await callChunks<{ items: LoyItem[]; vouchers: LoyVoucher[]; tiers: { name: string }[] }, { items: LoyItem[]; vouchers: LoyVoucher[] }>(
    ctx, 'loyalty.customer.summary', codes, (part) => ({ partnerCodes: part.join(','), to }), (r) => { tiers = r.tiers.map((t) => t.name); return [{ items: r.items, vouchers: r.vouchers }]; });
  type VcRow = { code: string; partnerCode: string; phone: string; issuedOn: string; expiresOn: string | null; usedOn: string | null; revokedOn: string | null; value: number };
  const vc = await callChunks<{ codes: VcRow[] }, VcRow>(ctx, 'voucher.customer.codes', codes, (part) => ({
    partnerCodes: part.join(','), phones: part.flatMap((c) => [...(phones.get(c) ?? [])]).join(','), to,
  }), (r) => r.codes);

  const loyItems = new Map((loy ?? []).flatMap((x) => x.items).map((x) => [x.partnerCode, x]));
  const facts = new Map<string, Map<string, VoucherFact>>();
  const addFact = (code: string, v: VoucherFact) => { const m = facts.get(code) ?? new Map<string, VoucherFact>(); m.set(`${v.source}:${v.code}`, v); facts.set(code, m); };
  for (const v of (loy ?? []).flatMap((x) => x.vouchers)) addFact(v.partnerCode, { code: v.code, source: 'loyalty', issuedOn: v.issuedOn, expiresOn: v.expiresOn, usedOn: v.usedOn, closedOn: null, value: v.value });
  const byPhone = new Map<string, string[]>();
  for (const [code, set] of phones) for (const ph of set) byPhone.set(ph, [...(byPhone.get(ph) ?? []), code]);
  for (const v of vc ?? []) {
    const fact: VoucherFact = { code: v.code, source: 'voucher', issuedOn: v.issuedOn, expiresOn: v.expiresOn, usedOn: v.usedOn, closedOn: v.revokedOn, value: v.value };
    const owners = new Set<string>();
    if (v.partnerCode && codes.includes(v.partnerCode)) owners.add(v.partnerCode);
    else for (const c of byPhone.get(phoneKey(v.phone)) ?? []) owners.add(c);
    for (const c of owners) addFact(c, fact);
  }
  const pbMap = new Map((pbFl ?? []).map((x) => [x.partnerCode, x]));
  const minD = (a: string | null | undefined, b: string | null | undefined) => (!a ? b ?? null : !b ? a : a < b ? a : b);
  const maxD = (a: string | null | undefined, b: string | null | undefined) => (!a ? b ?? null : !b ? a : a > b ? a : b);
  for (const code of codes) {
    const p = partners.get(code);
    const l = loyItems.get(code);
    info.set(code, {
      name: p?.name ?? '', groupCode: p?.group_code ?? '', customerType: customerTypeOf({ customerType: p?.customer_type, taxCode: p?.tax_code }),
      firstDate: minD(posFl.get(code)?.first, pbMap.get(code)?.first), lastDate: maxD(posFl.get(code)?.last, pbMap.get(code)?.last),
      tierEnd: l?.tierEnd ?? '', tierNow: l?.tierNow ?? '', pointsEnd: l ? l.balanceEnd : null, vouchers: [...(facts.get(code)?.values() ?? [])],
    });
  }
  return { info, tiers, meta: { firstLast: pbFl ? 'ok' : 'unavailable', points: loy ? 'ok' : 'unavailable', vouchers: vc ? 'ok' : 'unavailable' } };
}

/** Tên cửa hàng, tên kênh (KH4). */
export async function reportNames(ctx: ActionContext): Promise<{ branches: Map<string, string>; channels: Map<string, string> }> {
  return ctx.data.module(async (tx) => ({
    branches: new Map((await sql<{ code: string; name: string | null }>`SELECT code, name FROM bizcity_read.branches`.execute(tx)).rows.map((r) => [r.code, r.name ?? ''])),
    channels: new Map((await listChannels(tx, ctx.tenant.id)).map((c) => [c.code, c.name])),
  }));
}

/**
 * Lần mua / trả trong bộ lọc + thông tin mức khách, đã gắn hạng lúc mua (đơn không ghi hạng → hạng hiện tại, NK3) và đã lọc nhóm / loại khách.
 * `asOf` = ngày chốt (cuối kỳ, kỳ chưa hết thì hôm nay).
 */
export async function filteredPurchases(ctx: ActionContext, f: CustomerFilter & { empty: boolean }, q: CustomerQuery, groupBy: 'range' | 'month') {
  const { purchases, meta } = await customerPurchases(ctx, f);
  const { info, tiers, meta: infoMeta } = await customerInfo(ctx, purchases, f.to);
  const withTier = purchases.map((p) => (p.customerCode && !p.tier ? { ...p, tier: info.get(p.customerCode)?.tierNow ?? '' } : p));
  const list = hasCustomerQuery(q) ? withTier.filter((p) => purchaseMatches(p, info.get(p.customerCode), q, { groupBy, from: f.from, to: f.to })) : withTier;
  const today = todayVn();
  return { purchases: list, info, tiers, meta: { ...meta, ...infoMeta }, asOf: f.to < today ? f.to : today };
}
