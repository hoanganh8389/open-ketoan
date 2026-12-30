/**
 * Công nợ khách ở máy bán (phiếu NT-BH-108, chốt 08/12/2026 mục 1; công tắc BH17 "Bán ghi nợ tại máy bán").
 *
 * - Bán nợ: đơn hoàn tất, phiếu bán ghi doanh thu; phần khách nợ (`snapshot.debt.amount`) không có dòng thu tiền → công nợ 131 của
 *   phiếu bán còn mở, đối tượng = khách của đơn (bắt tên + SĐT).
 * - Số nợ của khách = số dư Nợ TK 131 theo đối tượng trên sổ (ctx.port(LEDGER).query) — kế toán thu nợ ở open-ketoan (phiếu thu)
 *   cũng trừ ngay. Danh sách đơn còn nợ = đơn máy bán có nợ trừ phần thu tại quầy đã đối trừ (thu ở kế toán không chia về đơn).
 * - Thu nợ tại quầy: MỘT phiếu thu tiền khách (customer_payment, chiều in) — Nợ TK của hình thức thu / Có 131, đối trừ các phiếu bán
 *   còn nợ của khách, cũ trước (`lines[].invoiceDocKey`). Không thu quá số dư sổ. docKey cố định theo id lần thu → máy gửi lại không
 *   ghi hai lần. Lần thu ghi vào mod_pos.debt_collections để chốt ca tách "Thu nợ".
 * - NT-BH-119 thu nợ từng đơn: gửi kèm `orderId` → cùng phiếu thu tiền khách, cùng tài khoản, nhưng chỉ một dòng đối trừ phiếu bán của
 *   đơn đó; thu quá phần đơn còn nợ bị từ chối (POS_PAYMENT_MISMATCH). Đơn nằm trong `allocations` của dòng mod_pos.debt_collections.
 * - NT-BH-137 đơn ship ghi nợ: `snapshot.debt.ship` = phần nợ là tiền ship (nằm trên 1311 của khách qua phiếu kế toán `-SHK`). Tiền thu vào
 *   một đơn trả phần ship TRƯỚC (dòng đối trừ trỏ `-SHK`), còn lại mới trả phiếu bán (chốt 24/12 câu 2b). Đơn cũ không có `ship` → như trước.
 */
// [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-137: thu nợ trả ship trước (dòng đối trừ trỏ phiếu kế toán -SHK), rồi tiền hàng (đóng góp)
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: công nợ khách ở máy bán — xem nợ, thu nợ tại quầy (đóng góp)
import { Errors, roundMoney, sql, type ActionContext } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { soPos } from './ghi-so.js'; // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — nộp / huỷ qua cổng ghi sổ theo chế độ (đóng góp)
import { paymentKind } from './domain/order.js';
import { lockKey } from './order-service.js';
import { activePaymentMethods, todayVn } from './read.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];

const RECEIVABLE = ['131'];

export type DebtOrder = {
  orderId: string; code: string; businessDate: string; branchCode: string; saleDocKey: string; debt: number; collected: number; remaining: number;
  /** NT-BH-137: phần nợ là tiền ship lúc bán / còn lại (thu nợ trả ship trước), docKey phiếu kế toán -SHK. Đơn không nợ ship: 0, không có docKey. */
  ship?: number; shipRemaining?: number; shipDocKey?: string;
  /** NT-BH-137: phần còn nợ theo từng chứng từ, theo thứ tự đối trừ (-SHK trước, phiếu bán sau). */
  parts?: { docKey: string; amount: number }[];
};
export type CustomerDebt = { partnerCode: string; balance: number; orders: DebtOrder[] };

/** Số dư Nợ TK 131 của khách trên sổ tới hôm nay (âm = khách trả trước → coi như 0 nợ). */
export async function ledgerBalance(ctx: Pick<ActionContext, 'port'>, partnerCode: string): Promise<number> {
  const rows = await ctx.port(LEDGER).query({ to: todayVn(), accounts: RECEIVABLE, partnerCode, groupBy: ['partner'] });
  return roundMoney(rows.reduce((s, r) => s + Number(r.closing ?? 0), 0));
}

/** Đơn máy bán của khách còn nợ (nợ ở đơn − phần thu tại quầy đã đối trừ), cũ trước. */
export async function debtOrders(tx: Tx, partnerCode: string): Promise<DebtOrder[]> {
  const rows = (await sql<{ order_id: string; code: string; business_date: string; branch_code: string; doc_key: string; debt: string; ship: string | null; ship_doc_key: string | null }>`
    SELECT order_id, code, business_date::text, branch_code, doc_key, (snapshot->'debt'->>'amount') AS debt, (snapshot->'debt'->>'ship') AS ship,
           (SELECT d->>'docKey' FROM jsonb_array_elements(COALESCE(snapshot->'shipCollect'->'docs', '[]'::jsonb)) d
             WHERE d->>'kind' = 'journal' AND d->>'status' <> 'not_created' LIMIT 1) AS ship_doc_key
      FROM mod_pos.orders
     WHERE customer_code = ${partnerCode} AND status = 'completed' AND COALESCE((snapshot->'debt'->>'amount')::numeric, 0) > 0
     ORDER BY business_date, created_at`.execute(tx)).rows;
  if (!rows.length) return [];
  const paid = new Map<string, number>();
  const coll = (await sql<{ allocations: { orderId: string; amount: number }[] }>`
    SELECT allocations FROM mod_pos.debt_collections WHERE partner_code = ${partnerCode}`.execute(tx)).rows;
  for (const c of coll) for (const a of c.allocations ?? []) paid.set(a.orderId, roundMoney((paid.get(a.orderId) ?? 0) + Number(a.amount)));
  return rows.map((r) => {
    const debt = Number(r.debt);
    const collected = paid.get(r.order_id) ?? 0;
    const remaining = roundMoney(Math.max(0, debt - collected));
    const ship = Math.min(debt, Number(r.ship ?? 0) || 0);
    const shipRemaining = roundMoney(Math.min(remaining, Math.max(0, ship - collected)));
    const shipDocKey = r.ship_doc_key ?? undefined;
    const parts = [
      ...(shipRemaining > 0 && shipDocKey ? [{ docKey: shipDocKey, amount: shipRemaining }] : []),
      ...(remaining - (shipDocKey ? shipRemaining : 0) > 0 ? [{ docKey: r.doc_key, amount: roundMoney(remaining - (shipDocKey ? shipRemaining : 0)) }] : []),
    ];
    return {
      orderId: r.order_id, code: r.code, businessDate: r.business_date, branchCode: r.branch_code, saleDocKey: r.doc_key, debt, collected, remaining,
      ship, shipRemaining, ...(shipDocKey ? { shipDocKey } : {}), parts,
    };
  });
}

/**
 * Gắn tình trạng nợ vào bản chụp đơn trả cho máy bán (danh sách / chi tiết đơn): `debt = { amount, collected, remaining }` —
 * amount = nợ lúc bán, collected = phần thu nợ tại quầy đã đối trừ vào đơn (mod_pos.debt_collections), remaining = còn nợ.
 * Màn Đơn hàng đọc số này, không tự suy từ hình thức thanh toán. Thu ở kế toán (không chia về đơn) chỉ trừ ở số dư 131 của khách.
 */
export async function withDebtState<T extends Record<string, unknown>>(tx: Tx, items: T[]): Promise<T[]> {
  const ids = items.filter((o) => Number((o.debt as { amount?: number } | undefined)?.amount ?? 0) > 0).map((o) => String(o.id));
  if (!ids.length) return items;
  const rows = (await sql<{ order_id: string; collected: string }>`
    SELECT a->>'orderId' AS order_id, sum((a->>'amount')::numeric) AS collected
      FROM mod_pos.debt_collections c, jsonb_array_elements(c.allocations) a
     WHERE a->>'orderId' = ANY(${ids}::text[])
     GROUP BY 1`.execute(tx)).rows;
  const got = new Map(rows.map((r) => [r.order_id, Number(r.collected)]));
  return items.map((o) => {
    const amount = Number((o.debt as { amount?: number } | undefined)?.amount ?? 0);
    if (amount <= 0) return o;
    const collected = roundMoney(Math.min(amount, got.get(String(o.id)) ?? 0));
    // NT-BH-137: phần ship trả trước — còn nợ ship = ship − đã thu (không âm). Bill in lại lấy `remaining` làm số tiền QR.
    const ship = Number((o.debt as { ship?: number } | undefined)?.ship ?? 0);
    return { ...o, debt: { amount, collected, remaining: roundMoney(amount - collected), ...(ship > 0 ? { ship, shipRemaining: roundMoney(Math.max(0, ship - collected)) } : {}) } };
  });
}

export async function customerDebt(ctx: ActionContext, partnerCode: string): Promise<CustomerDebt> {
  const balance = Math.max(0, await ledgerBalance(ctx, partnerCode));
  const orders = await ctx.data.module((tx) => debtOrders(tx, partnerCode));
  return { partnerCode, balance, orders: orders.filter((o) => o.remaining > 0) };
}

/** Phần chia vào một đơn; `ship` = phần trả tiền ship (đối trừ `-SHK`, NT-BH-137), còn lại trả phiếu bán. */
export type Allocation = { orderId: string; code: string; saleDocKey: string; amount: number; ship?: number; shipDocKey?: string };

/** Phần `take` thu vào đơn `o`: trả ship trước (tới hết nợ ship còn lại), còn lại trả hàng (NT-BH-137). */
export function allocationOf(o: DebtOrder, take: number): Allocation {
  const ship = o.shipDocKey ? roundMoney(Math.min(take, o.shipRemaining ?? 0)) : 0;
  return { orderId: o.orderId, code: o.code, saleDocKey: o.saleDocKey, amount: roundMoney(take), ...(ship > 0 ? { ship, shipDocKey: o.shipDocKey } : {}) };
}

/** Dòng phiếu thu tiền khách của các phần chia: phần ship trỏ `-SHK`, phần hàng trỏ phiếu bán; phần dư không gắn chứng từ. */
export function receiptLines(parts: readonly Allocation[], rest: number): { lineKey: string; amount: number; invoiceDocKey?: string }[] {
  const out: { lineKey: string; amount: number; invoiceDocKey?: string }[] = [];
  for (const p of parts) {
    const ship = p.ship ?? 0;
    if (ship > 0 && p.shipDocKey) out.push({ lineKey: String(out.length + 1), amount: ship, invoiceDocKey: p.shipDocKey });
    const goods = roundMoney(p.amount - (p.shipDocKey ? ship : 0));
    if (goods > 0) out.push({ lineKey: String(out.length + 1), amount: goods, invoiceDocKey: p.saleDocKey });
  }
  if (rest > 0) out.push({ lineKey: String(out.length + 1), amount: rest });
  return out;
}

/** Chia số thu vào các đơn còn nợ, cũ trước; phần dư (nợ kế toán ghi ngoài máy bán) không chia về đơn. */
export function allocate(orders: readonly DebtOrder[], amount: number): Allocation[] {
  let left = roundMoney(amount);
  const out: Allocation[] = [];
  for (const o of orders) {
    if (left <= 0) break;
    const take = roundMoney(Math.min(left, o.remaining));
    if (take <= 0) continue;
    out.push(allocationOf(o, take));
    left = roundMoney(left - take);
  }
  return out;
}

export const debtReceiptDocKey = (branchCode: string, id: string) => `pos:${branchCode}:debt-receipt:${id}`;

// [2026-12-11 Võ Hoàng] NGHIEM-THU — NT-BH-119: thu nợ từng đơn — `orderId` có thì chỉ đối trừ phiếu bán của đơn đó, không quá nợ còn lại của đơn (đóng góp)
export type CollectInput = { id: string; branchCode: string; partnerCode: string; partnerName?: string; amount: number; method: string; orderId?: string };

export async function collectDebt(ctx: ActionContext, i: CollectInput) {
  const docKey = debtReceiptDocKey(i.branchCode, i.id);
  // Gửi lại cùng lần thu → trả kết quả cũ, không ghi thêm.
  const old = await ctx.data.module(async (tx) => (await sql<{ amount: string; allocations: unknown }>`
    SELECT amount, allocations FROM mod_pos.debt_collections WHERE collection_id = ${i.id}`.execute(tx)).rows[0]);
  if (old) return { id: i.id, docKey, amount: Number(old.amount), allocations: old.allocations, replayed: true, balance: Math.max(0, await ledgerBalance(ctx, i.partnerCode)) };

  const balance = Math.max(0, await ledgerBalance(ctx, i.partnerCode));
  if (balance <= 0) throw Errors.conflict(`Khách ${i.partnerCode} không còn nợ trên sổ`, { balance });
  if (i.amount > balance) throw Errors.validation(`Thu ${i.amount} lớn hơn số khách còn nợ ${balance}`, { reason: 'POS_PAYMENT_MISMATCH', expected: balance, balance, amount: i.amount });

  const prep = await ctx.data.module(async (tx) => {
    const methods = await activePaymentMethods(tx);
    const m = methods.find((x) => x.code === i.method);
    if (!m) throw Errors.validation(`Hình thức thu ${i.method} không có trong danh mục`, { reason: 'POS_UNKNOWN_METHOD', method: i.method });
    const kind = paymentKind(m.code);
    if (kind !== 'cash' && kind !== 'transfer' && kind !== 'card') throw Errors.validation(`Thu nợ chỉ bằng tiền mặt / chuyển khoản / thẻ (không ${m.code})`, { reason: 'POS_UNKNOWN_METHOD', method: i.method });
    return { orders: await debtOrders(tx, i.partnerCode) };
  });
  // NT-BH-119: thu nợ một đơn — chỉ đơn đó, tối đa phần còn nợ của đơn; không có orderId thì như cũ (chia đơn cũ trước).
  let parts: ReturnType<typeof allocate>;
  if (i.orderId) {
    const target = prep.orders.find((o) => o.orderId === i.orderId);
    if (!target || target.remaining <= 0) {
      throw Errors.validation(`Đơn ${target?.code ?? i.orderId} không còn nợ của khách ${i.partnerCode}`, { reason: 'POS_PAYMENT_MISMATCH', expected: 0, remaining: 0, amount: i.amount, orderId: i.orderId });
    }
    if (i.amount > target.remaining) {
      throw Errors.validation(`Thu ${i.amount} lớn hơn số đơn ${target.code} còn nợ ${target.remaining}`, {
        reason: 'POS_PAYMENT_MISMATCH', expected: target.remaining, remaining: target.remaining, amount: i.amount, orderId: i.orderId,
      });
    }
    parts = [allocationOf(target, i.amount)];
  } else {
    parts = allocate(prep.orders, i.amount);
  }
  const rest = roundMoney(i.amount - parts.reduce((s, p) => s + p.amount, 0));
  const doc = {
    docType: 'customer_payment' as const,
    docKey,
    version: 1,
    branchCode: i.branchCode,
    docNo: `TN-${i.id.slice(0, 8)}`,
    docDate: todayVn(),
    description: `Thu nợ khách tại máy bán${parts.length ? ` (${parts.map((p) => p.code).join(', ')})` : ''}`,
    sourceRef: { type: 'pos.debt-collection', id: i.id, label: i.partnerCode },
    partner: { code: i.partnerCode, name: i.partnerName ?? '' },
    methodCode: i.method,
    direction: 'in' as const,
    lines: receiptLines(parts, rest), // NT-BH-137: phần ship trỏ -SHK trước, phần hàng trỏ phiếu bán
    totals: { total: i.amount },
  };
  await soPos(ctx).submit(doc, { ngay: true }); // KHUNG-ERP: thu nợ luôn ghi sổ ngay
  await ctx.data.module(async (tx) => {
    await lockKey(tx, `pos:debt:${i.id}`);
    await sql`
      INSERT INTO mod_pos.debt_collections (tenant_id, collection_id, branch_code, partner_code, partner_name, method_code, amount, allocations, doc_key, created_by, created_by_name)
      VALUES (${ctx.tenant.id}, ${i.id}, ${i.branchCode}, ${i.partnerCode}, ${i.partnerName ?? null}, ${i.method}, ${i.amount}, ${JSON.stringify(parts)}::jsonb, ${docKey},
              ${ctx.actor.id}, ${ctx.actor.name ?? null})
      ON CONFLICT (tenant_id, collection_id) DO NOTHING`.execute(tx);
  });
  ctx.evidence.note('pos.debt.collect', { partnerCode: i.partnerCode, amount: i.amount, method: i.method, orders: parts.map((p) => p.code) });
  return { id: i.id, docKey, amount: i.amount, allocations: parts, replayed: false, balance: roundMoney(balance - i.amount) };
}
