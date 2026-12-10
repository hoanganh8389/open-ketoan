/**
 * Phần đọc cho bot bán online (phiếu NT-BH-109, chốt 10/12): danh sách shop, tìm hàng, tính thử đơn (giá bảng giá cửa hàng + CTKM do Core tính,
 * không ghi gì), kiểm voucher (module voucher, không tiêu mã), tra khách theo SĐT (trường tối thiểu). Bot tự chọn shop theo bản đồ của bot.
 */
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109 (chốt 10/12): cổng đọc cho bot — shop, tìm hàng, tính thử, voucher, khách (đóng góp)
import { Errors, sql, z, type ActionContext } from '@bizcity/module-sdk';
import { catalogSnapshot, searchCatalog, stockOf } from './catalog.js';
import { customerByPhone } from './customers.js';
import { bomCountOf } from './online-orders.js';
import { resolveBranch, todayVn } from './read.js';
import type { PosProduct } from './domain/catalog.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];

export async function shopList(tx: Tx) {
  return (await sql<{ code: string; name: string; address: string | null; phone: string | null }>`
    SELECT code, name, address, NULL::text AS phone FROM bizcity_read.branches WHERE is_active IS NOT FALSE ORDER BY code`.execute(tx)).rows
    .map((b) => ({ code: b.code, name: b.name, address: b.address ?? '' }));
}

const toBotItem = (p: PosProduct, available: number) => ({
  sku: p.sku, name: p.name, barcode: p.barcode, unitName: p.unitName, price: p.price, available,
  units: p.units.map((u) => ({ unitName: u.unit, ratio: u.ratio, price: u.price })),
});

export async function searchForBot(tx: Tx, branch: string, q: string, limit: number) {
  const code = (await resolveBranch(tx, branch)).code;
  const items = await searchCatalog(tx, code, q, limit);
  const stock = new Map((await stockOf(tx, code, items.map((p) => p.sku))).map((s) => [s.sku, s.available]));
  return items.map((p) => toBotItem(p, stock.get(p.sku) ?? 0));
}

export const quoteSchema = z.object({
  branch: z.string().trim().min(1).max(32),
  channel: z.string().trim().max(32).optional(),
  phone: z.string().trim().max(20).optional(),
  lines: z.array(z.object({ sku: z.string().trim().min(1).max(64), unitName: z.string().trim().max(40).optional(), qty: z.number().positive().max(100000) })).min(1).max(200),
  vouchers: z.array(z.string().trim().min(1).max(64)).max(10).default([]),
  coupons: z.array(z.string().trim().min(1).max(64)).max(20).default([]),
});
export type QuoteInput = z.infer<typeof quoteSchema>;

type Evaluated = {
  applied?: { policyRef: { key: string; version: number }; explain?: string }[];
  gifts?: { sku: string; qty: number; policyRef?: { key: string } }[];
  discounts?: { lineKey: string; sku: string; amount: number; policyRef?: { key: string } }[];
  pendingChoices?: unknown[];
};

/**
 * Tính thử đơn cho bot: giá từng dòng theo bảng giá cửa hàng (ĐVT gửi lên, không gửi = ĐVT nhỏ nhất), tồn, CTKM Core tự tìm theo ngày / shop /
 * kênh (loại kênh online), quà gợi ý, tiền giảm, voucher (nếu gửi). Chỉ là tạm tính — tiền thật tính lúc thu ngân hoàn tất đơn.
 * Core chính sách / voucher không trả lời → vẫn trả giá, kèm `problems`.
 */
export async function quoteForBot(ctx: ActionContext, input: QuoteInput) {
  const date = todayVn();
  const base = await ctx.data.module(async (tx) => {
    const code = (await resolveBranch(tx, input.branch)).code;
    const want = new Set(input.lines.map((l) => l.sku));
    const products = new Map((await catalogSnapshot(tx, code)).items.filter((p) => want.has(p.sku)).map((p) => [p.sku, p]));
    const stock = new Map((await stockOf(tx, code, [...want])).map((s) => [s.sku, s.available]));
    return { code, products, stock };
  });
  const problems: { reason: string; message: string; sku?: string }[] = [];
  const lines = input.lines.flatMap((l, i) => {
    const p = base.products.get(l.sku);
    if (!p) { problems.push({ reason: 'UNKNOWN_SKU', sku: l.sku, message: `Mã ${l.sku} không bán ở shop ${base.code}` }); return []; }
    const unit = (l.unitName ? p.units.find((u) => u.unit.toLowerCase() === l.unitName!.toLowerCase()) : undefined) ?? p.units.find((u) => u.ratio === 1) ?? p.units[0];
    if (!unit || unit.price === null) { problems.push({ reason: 'NO_PRICE', sku: l.sku, message: `Mã ${l.sku} chưa có giá ĐVT ${l.unitName ?? p.unitName}` }); return []; }
    const smallest = l.qty * unit.ratio;
    const available = base.stock.get(l.sku) ?? 0;
    if (available < smallest) problems.push({ reason: 'LOW_STOCK', sku: l.sku, message: `Mã ${l.sku} còn ${available} ${p.unitName} — đơn cần ${smallest}` });
    return [{ lineKey: `l${i + 1}`, sku: p.sku, name: p.name, unitName: unit.unit, ratio: unit.ratio, qty: l.qty, unitPrice: unit.price, amount: unit.price * l.qty, available, discount: 0 }];
  });
  let evaluated: Evaluated = {};
  if (lines.length) {
    try {
      evaluated = await ctx.actions.call<Evaluated>('core.policy.evaluate', {
        docDate: date, branchCode: base.code, ...(input.channel ? { channel: input.channel } : {}), channelKind: 'online', orderType: 'retail',
        lines: lines.map((l) => ({ lineKey: l.lineKey, sku: l.sku, qty: l.qty * l.ratio, price: l.unitPrice / l.ratio })),
        ...(input.coupons.length ? { coupons: input.coupons } : {}),
      });
    } catch (e) {
      problems.push({ reason: 'PROMO_UNAVAILABLE', message: `Chưa tính được khuyến mại: ${(e as Error).message}` }); // nuot-loi: vẫn trả giá gốc cho bot
    }
  }
  for (const d of evaluated.discounts ?? []) {
    const l = lines.find((x) => x.lineKey === d.lineKey);
    if (l) l.discount += Math.round(d.amount);
  }
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const discount = lines.reduce((s, l) => s + l.discount, 0);
  let voucher: { codes: unknown[]; amount: number } | null = null;
  if (input.vouchers.length) {
    const v = await checkVouchers(ctx, { branch: base.code, phone: input.phone, codes: input.vouchers, total: subtotal - discount, lines: lines.map((l) => ({ sku: l.sku, qty: l.qty * l.ratio, amount: l.amount - l.discount })) });
    voucher = { codes: v.vouchers, amount: Math.min(subtotal - discount, v.vouchers.reduce<number>((s, x) => s + Number((x as { faceValue?: number }).faceValue ?? 0), 0)) };
    problems.push(...v.problems.map((p) => ({ reason: String((p as { reason?: string }).reason ?? 'VOUCHER'), message: String((p as { message?: string }).message ?? '') })));
  }
  return {
    branch: base.code, date, estimate: true,
    lines: lines.map(({ lineKey, ratio, ...l }) => ({ ...l, total: l.amount - l.discount })),
    gifts: (evaluated.gifts ?? []).map((g) => ({ sku: g.sku, qty: g.qty, policyKey: g.policyRef?.key ?? null })),
    promotions: (evaluated.applied ?? []).map((a) => ({ key: a.policyRef.key, version: a.policyRef.version, explain: a.explain ?? '' })),
    pendingChoices: evaluated.pendingChoices ?? [],
    subtotal, discount, voucher: voucher?.amount ?? 0, total: subtotal - discount - (voucher?.amount ?? 0),
    vouchers: voucher?.codes ?? [], problems,
  };
}

/** Kiểm voucher qua module voucher (`voucher.order.quote`, issue = false — không tiêu mã, không phát mã). */
export async function checkVouchers(ctx: ActionContext, v: { branch: string; phone?: string | undefined; codes: string[]; total: number; lines: { sku: string; qty: number; amount: number }[] }) {
  try {
    const r = await ctx.actions.call<{ vouchers: unknown[]; problems: unknown[] }>('voucher.order.quote', {
      ...(v.phone ? { phone: v.phone } : {}), branch: v.branch, refId: `bot-quote-${crypto.randomUUID()}`, date: todayVn(), orderTotal: v.total,
      codes: v.codes, items: v.lines, issue: false,
    });
    return { vouchers: r.vouchers ?? [], problems: r.problems ?? [] };
  } catch (e) {
    throw Errors.conflict(`Chưa kiểm được voucher: ${(e as Error).message}`, { reason: 'POS_ONLINE_VOUCHER_UNAVAILABLE' });
  }
}

/** Khách theo SĐT — trường tối thiểu cho bot: có hồ sơ chưa, tên, số đơn online, số lần bom. */
export async function customerForBot(tx: Tx, phone: string) {
  const c = await customerByPhone(tx, phone);
  const stats = (await sql<{ total: string; done: string; last_at: Date | null }>`
    SELECT count(*) AS total, count(*) FILTER (WHERE status = 'done') AS done, max(created_at) AS last_at FROM mod_pos.online_orders WHERE phone = ${phone}`.execute(tx)).rows[0]!;
  return {
    phone, exists: !!c, name: c?.name ?? '',
    onlineOrders: Number(stats.total), onlineDone: Number(stats.done), lastOnlineAt: stats.last_at ? new Date(stats.last_at).toISOString() : null,
    bomCount: await bomCountOf(tx, phone),
  };
}
