/**
 * BH16 "Bán lẻ tại quầy" (thẻ của BH29) — số liệu do CSDL tự cộng (phương án A, Hoàng chốt 14/12): không nạp từng đơn vào bộ nhớ, kỳ dài bao
 * nhiêu cũng được. Cùng nguồn, cùng quy tắc với bản cũ (domain/shifts.ts `dashboard`, channel-dashboard.ts `posFacts`):
 *   - Tổng quan: số đơn / doanh thu / thuế / mặt hàng / giờ / hình thức thanh toán / kênh / chi nhánh cộng bằng GROUP BY trên bản chụp đơn
 *     (jsonb) — chỉ trả số tổng.
 *   - Theo kênh: thay mỗi đơn một "chứng từ" bằng các dòng gộp (ngày × cửa hàng × kênh; dòng hàng gộp tháng × cửa hàng × kênh × mã hàng
 *     — giá vốn bình quân tháng nên đủ để nhân), khách hàng gộp (kênh × khách). Hàm domain `channelDashboard` giữ nguyên, nhận `count`.
 * Làm tròn tiền: round(…, 2) của Postgres = roundMoney (nửa xa số 0, 2 chữ số lẻ).
 */
// [2026-12-14 03:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-123: BH16 Tổng quan / Theo kênh — CSDL tự cộng, bỏ trần 92 ngày (đóng góp)
import { roundMoney, sql, type ActionContext } from '@bizcity/module-sdk';
import { channelKey } from './domain/channels.js';
import { isOffsetMethod } from './domain/order.js';
import type { DashFact } from './domain/channel-dashboard.js';
import { methodsOf } from './shifts.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
type Range = { from: string; to: string };

const inB = (col: string, list: string[]) => (list.length ? sql`AND ${sql.ref(col)} IN (${sql.join(list)})` : sql``);
const n = (v: string | number | null | undefined) => Number(v ?? 0);
/** Mảng jsonb an toàn (trường vắng / không phải mảng → rỗng). */
const arr = (expr: ReturnType<typeof sql>) => sql`(CASE WHEN jsonb_typeof(${expr}) = 'array' THEN ${expr} ELSE '[]'::jsonb END)`;
const num = (expr: ReturnType<typeof sql>) => sql`coalesce(nullif(${expr}, '')::numeric, 0)`;

// ── Tổng quan ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Như `adminDashboard` cũ (domain `dashboard` + byBranch) — cùng khuôn trả về. */
export async function adminDashboardSql(tx: Tx, f: Range & { branches: string[] }, saleSourceNames: Record<string, string>) {
  const done = sql`FROM mod_pos.orders o WHERE o.status = 'completed' AND o.business_date BETWEEN ${f.from}::date AND ${f.to}::date ${inB('o.branch_code', f.branches)}`;
  const total = sql`${num(sql`o.snapshot->>'total'`)}`;
  // Một lượt đơn: tổng, theo giờ Việt Nam (như vnHour: giờ UTC + 7, quay vòng 24), theo kênh, theo chi nhánh (GROUPING SETS).
  const g = (await sql<{ k: string; hour: number | null; src: string | null; code: string | null; orders: string; total: string | null }>`
    SELECT CASE WHEN grouping(h.hour) = 0 THEN 'h' WHEN grouping(h.src) = 0 THEN 's' WHEN grouping(h.code) = 0 THEN 'b' ELSE 't' END AS k,
           h.hour, h.src, h.code, count(*) AS orders, sum(h.total) AS total
      FROM (SELECT ((extract(hour FROM ((o.snapshot->>'createdAt')::timestamptz AT TIME ZONE 'UTC'))::int + 7) % 24) AS hour,
                   coalesce(o.snapshot->>'saleSource', '') AS src, o.branch_code AS code, ${total} AS total ${done}) h
     GROUP BY GROUPING SETS ((), (h.hour), (h.src), (h.code))`.execute(tx)).rows;
  const head = g.find((x) => x.k === 't') ?? { orders: '0', total: '0' };
  const hours = g.filter((x) => x.k === 'h').map((x) => ({ hour: Number(x.hour), orders: x.orders, total: x.total ?? '0' })).sort((a, b) => a.hour - b.hour);
  const src = g.filter((x) => x.k === 's').map((x) => ({ src: x.src ?? '', orders: x.orders, total: x.total ?? '0' }));
  const byBr = g.filter((x) => x.k === 'b').map((x) => ({ code: x.code ?? '', orders: x.orders, total: x.total ?? '0' }));
  // Một lượt dòng hàng (lines, đọc kiểu cột): top 10 mặt hàng theo tiền gồm thuế + tổng thuế của mọi dòng (cửa sổ trên mọi mã trước LIMIT).
  const top = (await sql<{ sku: string; name: string; qty: string; total: string; tax: string | null }>`
    SELECT x.sku, min(coalesce(x.name, '')) AS name, sum(coalesce(x."unitQty", 0) * coalesce(x."unitRatio", 1)) AS qty,
           sum(coalesce(x.amount, 0) + coalesce(x."taxAmount", 0)) AS total, sum(sum(coalesce(x."taxAmount", 0))) OVER () AS tax
      FROM mod_pos.orders o CROSS JOIN LATERAL jsonb_to_recordset(${arr(sql`o.snapshot->'lines'`)})
           AS x(sku text, name text, "unitQty" numeric, "unitRatio" numeric, amount numeric, "taxAmount" numeric)
     WHERE o.status = 'completed' AND o.business_date BETWEEN ${f.from}::date AND ${f.to}::date ${inB('o.branch_code', f.branches)}
     GROUP BY 1 ORDER BY 4 DESC, 1 LIMIT 10`.execute(tx)).rows;
  const tax = { tax: top[0]?.tax ?? '0' };
  // Hình thức thanh toán như orderPayments: nhiều hình thức → từng phần (> 0, bỏ đối trừ); tiền mặt → tổng + ship thu hộ − nợ; QR / khác → tổng.
  const mode = sql`coalesce(o.snapshot->'payment'->>'mode', '')`;
  const pays = (await sql<{ kind: string; method: string; amount: string }>`
    SELECT kind, method, sum(amt) AS amount FROM (
      SELECT 'part' AS kind, coalesce(p.v->>'method', '') AS method, ${num(sql`p.v->>'amount'`)} AS amt
        FROM mod_pos.orders o CROSS JOIN LATERAL jsonb_array_elements(${arr(sql`o.snapshot->'payment'->'parts'`)}) p(v)
       WHERE o.status = 'completed' AND o.business_date BETWEEN ${f.from}::date AND ${f.to}::date ${inB('o.branch_code', f.branches)} AND ${mode} = 'split'
      UNION ALL
      SELECT CASE ${mode} WHEN 'cash' THEN 'cash' WHEN 'qr' THEN 'qr' ELSE 'mode' END, ${mode},
             CASE WHEN ${mode} = 'cash' THEN ${total} + ${num(sql`o.snapshot->'shipCollect'->>'amount'`)} - ${num(sql`o.snapshot->'debt'->>'amount'`)} ELSE ${total} END
      ${done} AND ${mode} <> 'split'
    ) t WHERE amt > 0 GROUP BY 1, 2`.execute(tx)).rows;
  // Phiếu trả (ngày trả) — kênh của đơn gốc.
  const ret = (await sql<{ branch_code: string; src: string; refund_method: string; n: string; total: string }>`
    SELECT r.branch_code, coalesce(o.snapshot->>'saleSource', '') AS src, r.refund_method, count(*) AS n, sum(r.refund_total) AS total
      FROM mod_pos.returns r JOIN mod_pos.orders o ON o.order_id = r.order_id
     WHERE r.business_date BETWEEN ${f.from}::date AND ${f.to}::date ${inB('r.branch_code', f.branches)}
     GROUP BY 1, 2, 3`.execute(tx)).rows;

  const { cashCode, methodNames } = await methodsOf(tx);
  const pay = new Map<string, number>();
  for (const p of pays) {
    const method = p.kind === 'cash' ? cashCode : p.kind === 'qr' ? 'QR' : p.method;
    if (p.kind === 'part' && isOffsetMethod(method)) continue;
    pay.set(method, roundMoney((pay.get(method) ?? 0) + n(p.amount)));
  }
  const channels = new Map<string, { orders: number; total: number; returns: number }>();
  const ch = (raw: string) => { const k = channelKey(raw); const v = channels.get(k) ?? { orders: 0, total: 0, returns: 0 }; channels.set(k, v); return v; };
  for (const s of src) { const v = ch(s.src); v.orders += n(s.orders); v.total = roundMoney(v.total + n(s.total)); }
  for (const r of ret) { const v = ch(r.src); v.returns = roundMoney(v.returns + n(r.total)); }
  const branches = new Map<string, { orders: number; total: number; returnTotal: number }>();
  const br = (code: string) => { const v = branches.get(code) ?? { orders: 0, total: 0, returnTotal: 0 }; branches.set(code, v); return v; };
  for (const b of byBr) { const v = br(b.code); v.orders = n(b.orders); v.total = roundMoney(n(b.total)); }
  for (const r of ret) { const v = br(r.branch_code); v.returnTotal = roundMoney(v.returnTotal + n(r.total)); }
  const names = new Map((await sql<{ code: string; name: string }>`SELECT code, name FROM bizcity_read.branches`.execute(tx)).rows.map((b) => [b.code, b.name]));

  const sum = roundMoney(n(head.total));
  const returnTotal = roundMoney(ret.reduce((s, r) => s + n(r.total), 0));
  return {
    from: f.from, to: f.to, orderCount: n(head.orders), total: sum, taxTotal: roundMoney(n(tax.tax)), promoDiscount: 0,
    returnCount: ret.reduce((s, r) => s + n(r.n), 0), returnTotal, net: roundMoney(sum - returnTotal),
    byPayment: [...pay].map(([method, amount]) => ({ method, name: methodNames[method] ?? method, amount })).sort((a, b) => b.amount - a.amount || a.method.localeCompare(b.method)),
    bySaleSource: [...channels].map(([code, v]) => ({ code, name: saleSourceNames[code] ?? code, ...v, net: roundMoney(v.total - v.returns) })).sort((a, b) => b.total - a.total),
    byPromotion: [],
    topProducts: top.map((t) => ({ sku: t.sku, name: t.name, qty: n(t.qty), total: roundMoney(n(t.total)) })),
    byHour: hours.map((h) => ({ hour: Number(h.hour), orders: n(h.orders), total: roundMoney(n(h.total)) })),
    byBranch: [...branches].map(([code, v]) => ({ code, name: names.get(code) ?? code, ...v, net: roundMoney(v.total - v.returnTotal) })).sort((a, b) => b.total - a.total || a.code.localeCompare(b.code)),
  };
}

// ── Theo kênh: chứng từ gộp cho domain channelDashboard ─────────────────────────────────────────────────────────────────

/**
 * Đơn máy bán hoàn tất + phiếu trả của kỳ, gộp sẵn trong CSDL (thay `posFacts` nạp từng đơn):
 *   - chứng từ đầu (ngày × cửa hàng × kênh): `count` đơn / phiếu, doanh thu, khuyến mại, trả, doanh thu chưa thuế — không có dòng hàng;
 *   - chứng từ dòng hàng (tháng × cửa hàng × kênh, ngày = ngày sớm nhất có bán trong tháng): dòng gộp theo mã hàng (+ định danh, cờ quà),
 *     `count` = 0, mọi tiền = 0 — chỉ để nhân giá vốn tháng và xếp mặt hàng bán chạy; `n` = số dòng gốc (đếm dòng tạm tính / chưa giá vốn);
 *   - chứng từ khách (kênh × khách có mã): `count` = 0, để đếm số khách / khách mới như cũ.
 */
export async function posFactsSql(tx: Tx, r: Range, branches: string[]): Promise<DashFact[]> {
  const ord = sql`FROM mod_pos.orders o WHERE o.status = 'completed' AND o.business_date BETWEEN ${r.from}::date AND ${r.to}::date ${inB('o.branch_code', branches)}`;
  const all = sql`(${arr(sql`o.snapshot->'lines'`)} || ${arr(sql`o.snapshot->'zBill'->'lines'`)})`;
  // Một lượt đọc dòng (bản chụp đơn: lines + zBill.lines, đọc kiểu cột bằng jsonb_to_recordset), hai kết quả:
  //   'h' = chứng từ đầu theo ngày × cửa hàng × kênh (khuyến mại, doanh thu chưa thuế làm tròn từng đơn như orderDiscount / posLine);
  //   'l' = dòng gộp theo tháng × cửa hàng × kênh × mã hàng × định danh × quà (SL quy ĐVT nhỏ nhất 4 lẻ từng dòng, tiền gồm thuế tròn từng dòng;
  //         quà = cờ quà hoặc dòng 0 đồng không đơn giá như isGiftLine).
  const rows = (await sql<{ t: 'h' | 'l'; m: string; d: string; branch_code: string; src: string; n: string; revenue: string | null; discount: string | null; net: string | null;
    sku: string | null; item_id: string | null; gift: boolean | null; name: string | null; qty: string | null; amount: string | null }>`
    WITH o AS MATERIALIZED (
      SELECT o.order_id, o.business_date, o.branch_code, coalesce(o.snapshot->>'saleSource', '') AS src, o.total,
             ${arr(sql`o.snapshot->'lines'`)} || ${arr(sql`o.snapshot->'zBill'->'lines'`)} AS lines
        ${ord}),
    l AS MATERIALIZED (
      SELECT o.order_id, o.business_date, o.branch_code, o.src, x.sku, nullif(x."itemId", '') AS item_id, coalesce(x.name, x.sku) AS name,
             round(coalesce(x."unitQty", 0) * coalesce(x."unitRatio", 1), 4) AS qty, round(coalesce(x.amount, 0) + coalesce(x."taxAmount", 0), 2) AS amt,
             coalesce(x.amount, 0) AS net, coalesce(x."promoDiscount", 0) + coalesce(x."voucherDiscount", 0) AS disc,
             (coalesce(x."isGift", false) OR (round(coalesce(x.amount, 0) + coalesce(x."taxAmount", 0), 2) = 0 AND coalesce(x."unitPrice", 0) * coalesce(x."unitQty", 0) = 0)) AS gift
        FROM o CROSS JOIN LATERAL jsonb_to_recordset(o.lines) AS x(sku text, name text, "itemId" text, "unitQty" numeric, "unitRatio" numeric, "unitPrice" numeric,
             amount numeric, "taxAmount" numeric, "isGift" boolean, "promoDiscount" numeric, "voucherDiscount" numeric)),
    per AS (SELECT order_id, round(sum(disc), 2) AS disc, round(sum(net), 2) AS net FROM l GROUP BY order_id)
    SELECT 'h' AS t, '' AS m, o.business_date::text AS d, o.branch_code, o.src, count(*) AS n, sum(o.total) AS revenue, sum(coalesce(p.disc, 0)) AS discount,
           sum(coalesce(p.net, 0)) AS net, NULL AS sku, NULL AS item_id, NULL::boolean AS gift, NULL AS name, NULL AS qty, NULL AS amount
      FROM o LEFT JOIN per p ON p.order_id = o.order_id GROUP BY 3, 4, 5
    UNION ALL
    SELECT 'l', to_char(business_date, 'YYYY-MM'), min(business_date)::text, branch_code, src, count(*), NULL, NULL, sum(net), sku, item_id, gift, min(name), sum(qty), sum(amt)
      FROM l GROUP BY 2, 4, 5, 10, 11, 12`.execute(tx)).rows;
  const heads = rows.filter((x) => x.t === 'h');
  const saleLines = rows.filter((x) => x.t === 'l').map((x) => ({ ...x, sku: x.sku ?? '', name: x.name ?? '', gift: Boolean(x.gift), qty: x.qty ?? '0', amount: x.amount ?? '0', net: x.net ?? '0' }));
  const customers = (await sql<{ src: string; code: string; d: string; branch_code: string }>`
    SELECT coalesce(o.snapshot->>'saleSource', '') AS src, o.customer_code AS code, min(o.business_date)::text AS d, min(o.branch_code) AS branch_code
    ${ord} AND coalesce(o.customer_code, '') <> '' GROUP BY 1, 2`.execute(tx)).rows;
  // Phiếu trả (ngày trả, cửa hàng nhận trả, kênh của đơn gốc): tiền hoàn, doanh thu chưa thuế hoàn (âm).
  const ret = sql`FROM mod_pos.returns r JOIN mod_pos.orders o ON o.order_id = r.order_id
     WHERE r.business_date BETWEEN ${r.from}::date AND ${r.to}::date ${inB('r.branch_code', branches)}`;
  const retHeads = (await sql<{ d: string; branch_code: string; src: string; n: string; returns: string; net: string }>`
    SELECT r.business_date::text AS d, r.branch_code, coalesce(o.snapshot->>'saleSource', '') AS src, count(*) AS n, sum(r.refund_total) AS returns,
           sum((SELECT coalesce(sum(rl.refund_net), 0) FROM mod_pos.return_lines rl WHERE rl.return_id = r.return_id)) AS net
    ${ret} GROUP BY 1, 2, 3`.execute(tx)).rows;
  // Dòng trả: dòng gốc của đơn (khớp lineId, dòng đầu tiên khớp), SL trả quy ĐVT nhỏ nhất; dòng không khớp không tính giá vốn (như cũ).
  const retLines = (await sql<{ m: string; d: string; branch_code: string; src: string; sku: string; item_id: string | null; name: string; n: string; qty: string; net: string }>`
    SELECT to_char(r.business_date, 'YYYY-MM') AS m, min(r.business_date)::text AS d, r.branch_code, coalesce(o.snapshot->>'saleSource', '') AS src,
           s.v->>'sku' AS sku, nullif(s.v->>'itemId', '') AS item_id, min(coalesce(s.v->>'name', s.v->>'sku')) AS name, count(*) AS n,
           sum(round(rl.unit_qty * coalesce(nullif(s.v->>'unitRatio', '')::numeric, 1), 4)) AS qty, sum(rl.refund_net) AS net
      FROM mod_pos.returns r JOIN mod_pos.orders o ON o.order_id = r.order_id JOIN mod_pos.return_lines rl ON rl.return_id = r.return_id
      CROSS JOIN LATERAL (SELECT l.v FROM jsonb_array_elements(${all}) WITH ORDINALITY l(v, i) WHERE l.v->>'lineId' = rl.line_key ORDER BY l.i LIMIT 1) s
     WHERE r.business_date BETWEEN ${r.from}::date AND ${r.to}::date ${inB('r.branch_code', branches)}
     GROUP BY 1, 3, 4, 5, 6`.execute(tx)).rows;

  const facts: DashFact[] = [];
  const base = { source: 'pos' as const, refId: '', customerCode: '', revenue: 0, discount: 0, returns: 0, netBeforeTax: 0, lines: [] };
  for (const h of heads) {
    facts.push({ ...base, kind: 'sale', refId: `pos:${h.d}:${h.branch_code}:${h.src}`, date: h.d, branchCode: h.branch_code, channel: channelKey(h.src),
      count: n(h.n), revenue: roundMoney(n(h.revenue)), discount: roundMoney(n(h.discount)), netBeforeTax: roundMoney(n(h.net)) });
  }
  for (const h of retHeads) {
    facts.push({ ...base, kind: 'return', refId: `pos-tra:${h.d}:${h.branch_code}:${h.src}`, date: h.d, branchCode: h.branch_code, channel: channelKey(h.src),
      count: n(h.n), returns: roundMoney(n(h.returns)), netBeforeTax: -roundMoney(n(h.net)) });
  }
  const group = <T extends { m: string; d: string; branch_code: string; src: string }>(rows: T[]) => {
    const g = new Map<string, { d: string; branch: string; src: string; rows: T[] }>();
    for (const x of rows) {
      const k = `${x.m}|${x.branch_code}|${x.src}`;
      const v = g.get(k) ?? { d: x.d, branch: x.branch_code, src: x.src, rows: [] };
      if (x.d < v.d) v.d = x.d;
      v.rows.push(x);
      g.set(k, v);
    }
    return g;
  };
  for (const [k, v] of group(saleLines)) {
    facts.push({ ...base, kind: 'sale', refId: `pos-dong:${k}`, date: v.d, branchCode: v.branch, channel: channelKey(v.src), count: 0,
      lines: v.rows.map((x) => ({ sku: x.sku, name: x.name, itemId: x.item_id, baseQty: n(x.qty), amount: roundMoney(n(x.amount)), net: roundMoney(n(x.net)), isGift: x.gift, n: n(x.n) })) });
  }
  for (const [k, v] of group(retLines)) {
    facts.push({ ...base, kind: 'return', refId: `pos-tra-dong:${k}`, date: v.d, branchCode: v.branch, channel: channelKey(v.src), count: 0,
      lines: v.rows.map((x) => ({ sku: x.sku, name: x.name, itemId: x.item_id, baseQty: -n(x.qty), amount: 0, net: -roundMoney(n(x.net)), isGift: false, n: n(x.n) })) });
  }
  for (const c of customers) {
    facts.push({ ...base, kind: 'sale', refId: `pos-khach:${c.src}:${c.code}`, date: c.d, branchCode: c.branch_code, channel: channelKey(c.src), customerCode: c.code, count: 0 });
  }
  return facts;
}
