/**
 * Phần đọc cho bot bán online (phiếu NT-BH-109, chốt 10/12): danh sách shop, tìm hàng, tính thử đơn (giá bảng giá cửa hàng + CTKM do Core tính,
 * không ghi gì), kiểm voucher (module voucher, không tiêu mã), tra khách theo SĐT (trường tối thiểu). Bot tự chọn shop theo bản đồ của bot.
 */
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109 (chốt 10/12): cổng đọc cho bot — shop, tìm hàng, tính thử, voucher, khách (đóng góp)
import { Errors, roundMoney, sql, z, type ActionContext } from '@bizcity/module-sdk';
import { catalogSnapshot, saleWarehouseFilter, saleWarehouseOf, searchCatalog, stockOf } from './catalog.js';
import { customerByPhone } from './customers.js';
import { bomCountOf } from './online-orders.js';
import { resolveBranch, todayVn } from './read.js';
import type { PosProduct } from './domain/catalog.js';
import { LOT_STATE_LABEL, shelfLifeOf, summarizeLots, type LotQty } from './domain/expiry.js';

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
  const problems: { reason?: string; message: string; sku?: string }[] = [];
  const lines = input.lines.flatMap((l, i) => {
    const p = base.products.get(l.sku);
    if (!p) { problems.push({ reason: 'POS_UNKNOWN_SKU', sku: l.sku, message: `Mã ${l.sku} không bán ở shop ${base.code}` }); return []; }
    const unit = (l.unitName ? p.units.find((u) => u.unit.toLowerCase() === l.unitName!.toLowerCase()) : undefined) ?? p.units.find((u) => u.ratio === 1) ?? p.units[0];
    if (!unit || unit.price === null) { problems.push({ reason: 'POS_NO_PRICE', sku: l.sku, message: `Mã ${l.sku} chưa có giá ĐVT ${l.unitName ?? p.unitName}` }); return []; }
    const smallest = l.qty * unit.ratio;
    const available = base.stock.get(l.sku) ?? 0;
    if (available < smallest) problems.push({ reason: 'POS_STOCK_SHORT', sku: l.sku, message: `Mã ${l.sku} còn ${available} ${p.unitName} — đơn cần ${smallest}` });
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
      problems.push({ message: `Chưa tính được khuyến mại: ${(e as Error).message}` }); // nuot-loi: vẫn trả giá gốc cho bot
    }
  }
  for (const d of evaluated.discounts ?? []) {
    const l = lines.find((x) => x.lineKey === d.lineKey);
    if (l) l.discount += roundMoney(d.amount);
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
    throw Errors.conflict(`Chưa kiểm được voucher: ${(e as Error).message}`, { reason: 'VOUCHER_UNAVAILABLE' });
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

// [2026-12-11 11:42 AM Võ Hoàng] NGHIEM-THU — NT-BH-115: hạn dùng theo shop cho bot — tổng theo % thời hạn còn lại + danh sách lô của một mã (đóng góp)
/** Core chưa có khung nhìn 0231 / module chưa chạy lại "module migrate" (chưa được cấp) → không đọc lô, báo cho bot thay vì lỗi. */
async function canReadLots(tx: Tx): Promise<boolean> {
  return (await sql<{ ok: boolean }>`
    SELECT CASE WHEN to_regclass('bizcity_read.lot_on_hand') IS NULL THEN false ELSE has_table_privilege('bizcity_read.lot_on_hand', 'SELECT') END AS ok`.execute(tx)).rows[0]?.ok === true;
}

type ExpiryProduct = { sku: string; name: string; shelf_life_value: number | null; shelf_life_unit: string | null };

/**
 * Hạn dùng hàng ở kho bán của shop (cùng kho với tồn bot đọc). `skus` trống → mọi mã có lô ở shop (tối đa 500).
 * Mỗi mã: tổng lô, còn tốt / cần đẩy bán (theo % thời hạn còn lại, mốc `pushPct`), quá hạn, không hạn, hạn gần nhất, số ngày còn lại.
 */
export async function expiryForBot(tx: Tx, branch: string, skus: readonly string[], pushPct: number, detail = false) {
  const code = (await resolveBranch(tx, branch)).code;
  const today = todayVn();
  const base = { branch: code, date: today, pushPct, rule: `Cần đẩy bán = lô còn dưới ${pushPct}% thời hạn sử dụng của mặt hàng (1 tháng = 30 ngày, 1 năm = 365 ngày)` };
  if (!(await canReadLots(tx))) return { ...base, items: [], problems: [{ message: 'Kế toán chưa mở khung nhìn tồn theo lô (lõi 0231) — chưa đọc được hạn dùng' }] };
  const list = [...new Set(skus.map((x) => x.trim()).filter(Boolean))].slice(0, 500);
  const wh = await saleWarehouseOf(tx, code);
  const rows = (await sql<{ sku: string; lot_no: string; exp_date: string | null; qty: string }>`
    SELECT sku, lot_no, exp_date::text AS exp_date, sum(qty) AS qty FROM bizcity_read.lot_on_hand
     WHERE branch_code = ${code} ${list.length ? sql`AND sku IN (${sql.join(list)})` : sql``} ${saleWarehouseFilter(wh)}
     GROUP BY sku, lot_no, exp_date`.execute(tx)).rows;
  const bySku = new Map<string, LotQty[]>();
  for (const r of rows) bySku.set(r.sku, [...(bySku.get(r.sku) ?? []), { lotNo: r.lot_no, expDate: r.exp_date, qty: Number(r.qty) }]);
  const want = list.length ? list : [...bySku.keys()].sort().slice(0, 500);
  const products = want.length ? new Map((await sql<ExpiryProduct>`
    SELECT sku, name, shelf_life_value, shelf_life_unit FROM bizcity_read.products WHERE sku IN (${sql.join(want)})`.execute(tx)).rows.map((p) => [p.sku, p])) : new Map<string, ExpiryProduct>();
  const problems: { reason?: string; sku: string; message: string }[] = [];
  const items = want.flatMap((sku) => {
    const p = products.get(sku);
    if (!p) { problems.push({ reason: 'POS_UNKNOWN_SKU', sku, message: `Không có mã ${sku} trong danh mục` }); return []; }
    const shelfLife = shelfLifeOf(p.shelf_life_value, p.shelf_life_unit);
    const { summary, lots } = summarizeLots(bySku.get(sku) ?? [], shelfLife, today, pushPct);
    return [{
      sku, name: p.name, shelfLife, ...summary,
      ...(detail ? { lots: lots.map((l) => ({ ...l, stateLabel: LOT_STATE_LABEL[l.state] })) } : {}),
    }];
  });
  return { ...base, items, problems };
}
