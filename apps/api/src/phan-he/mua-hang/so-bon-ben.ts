// @bizcity-layer D modules/mua-hang
// [2026-12-23 11:45 PM Nguyễn Văn Thủy] BL-09 — so bốn bên của đơn mua (MH21): đặt, nhận, hoá đơn, trả tiền; phần khớp, phần chờ chốt; nơi ghi tồn (FR38–40, M06) (đóng góp)
/**
 * SO BỐN BÊN của đơn đặt (MH21, thẻ "So bốn bên") — mua ở HO, giao thẳng cửa hàng:
 *   - Đặt: dòng đơn. Nhận: phiếu nhập ĐÃ GHI SỔ theo đơn (bản còn hiệu lực) — căn cứ ghi kho duy nhất. Hoá đơn: SL trên hoá đơn NCC (MH22)
 *     gắn ở các phiếu nhập của đơn. Trả tiền: phiếu trả tiền đã ghi sổ gắn đơn hoặc phiếu nhập của đơn.
 *   - Phần khớp = min(nhận, hoá đơn) × đơn giá gồm thuế của phiếu nhập; nợ phần khớp = phần khớp − đã trả.
 *     Phần chờ chốt = hoá đơn vượt thực nhận × đơn giá gồm thuế — không trả tiền phần chưa nhận; chốt (NCC điều chỉnh giảm / giao bù)
 *     thì phần chờ về 0, nợ phần khớp không đổi.
 *   - Nơi ghi tồn: theo chi nhánh của phiếu nhập (HO đứng tên mua không có hàng). Giá nhập = (tiền hàng chưa thuế + cước phân bổ) / SL,
 *     cước phân bổ theo phiếu chi phí gắn phiếu nhập (Q-03 đề xuất: theo thực nhận).
 * Chốt phần chờ ghi trên dữ liệu đơn (data.chotPhanCho), không thêm bảng, không ghi sổ.
 */
import { sql } from 'kysely';
import { TAX_RATE, computeDoc, deliveryBranchOf, invoiceQtyBySku, ratioIn, receiptsOfOrder } from '@bizcity/mua-hang-domain';
import type { Db } from '../../db/client.js';
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import type { Ctx } from './analysis.js';
import { invoiceQtyForReceipt } from './hoa-don.js';
import { unitsOf } from './gia-mua.js';
import { logEvents } from './log.js';
import { realCost } from './reports.js';
import { getDoc, type StoredDoc } from './store.js';

/** Cách chốt phần hoá đơn vượt thực nhận. */
export const CACH_CHOT = { ncc_giam: 'NCC điều chỉnh giảm', ncc_giao_bu: 'NCC giao bù' } as const;
export type CachChot = keyof typeof CACH_CHOT;
export interface ChotPhanCho { method: CachChot; label: string; note: string; by: string; at: string }

/** Cột tiền / giá bị che khi thiếu quyền xem giá kho (vai kho thấy số lượng, không thấy giá). */
export const COT_GIA_BON_BEN = [
  'orders.*.paid', 'orders.*.matchedValue', 'orders.*.pendingValue', 'orders.*.debt', 'orders.*.freight',
  'orders.*.lines.*.price', 'orders.*.lines.*.unitCost', 'orders.*.lines.*.freight', 'orders.*.lines.*.matchedValue', 'orders.*.lines.*.pendingValue',
];

const r2 = (x: number) => Math.round(x * 100) / 100;
const r4 = (x: number) => Math.round(x * 10000) / 10000;

export async function soBonBen(trx: Db, tenantId: string, ctx: Ctx, f: { orderId?: string; from?: string; to?: string; partnerCode?: string; branchCode?: string }) {
  const orders = ctx.docs.filter((d) => d.kind === 'order' && d.status === 'approved' && (f.orderId ? d.id === f.orderId
    : (!f.from || d.docDate >= f.from) && (!f.to || d.docDate <= f.to) && (!f.partnerCode || d.partnerCode === f.partnerCode)
      && (!f.branchCode || d.branchCode === f.branchCode || d.lines.some((l) => deliveryBranchOf(d, l) === f.branchCode))));
  const chot = new Map<string, ChotPhanCho>();
  if (orders.length) {
    const rows = (await sql<{ id: string; c: ChotPhanCho | null }>`SELECT id::text AS id, data->'chotPhanCho' AS c FROM purchase_documents
      WHERE tenant_id = ${tenantId} AND id::text IN (${sql.join(orders.map((o) => sql`${o.id}`))})`.execute(trx)).rows;
    for (const r of rows) if (r.c) chot.set(r.id, r.c);
  }
  const out = [];
  for (const o of orders) {
    const recs = receiptsOfOrder(o, ctx.docs).filter((d) => d.status === 'approved') as StoredDoc[];
    const units = await unitsOf(trx, tenantId, [...o.lines, ...recs.flatMap((r) => r.lines)].map((l) => l.sku));
    const ratio = (sku: string, unit: string) => ratioIn(units, sku, unit) || 1;
    type Acc = { sku: string; name: string; unit: string; ordBase: number; price: number; taxCode: string; recvBase: number; money: number; invBase: number | null;
      places: Map<string, number>; costBefore: number; freight: number; costQty: number };
    const by = new Map<string, Acc>();
    const acc = (sku: string, name: string, unit: string, price: number, taxCode: string) => {
      let a = by.get(sku);
      if (!a) by.set(sku, (a = { sku, name, unit, ordBase: 0, price, taxCode, recvBase: 0, money: 0, invBase: null, places: new Map(), costBefore: 0, freight: 0, costQty: 0 }));
      return a;
    };
    for (const l of o.lines.filter((x) => x.lineType === 'buy' && x.sku)) acc(l.sku, l.name, l.unit, l.price, l.taxCode).ordBase += l.qty * ratio(l.sku, l.unit);
    for (const r of recs) {
      for (const l of computeDoc(r, [], { units }).lines.filter((x) => x.lineType === 'buy' && x.sku)) {
        const a = acc(l.sku, l.name, l.unit, l.price, l.taxCode);
        const q = l.qty * ratio(l.sku, l.unit);
        a.recvBase += q; a.money += l.beforeTax + l.tax;
        a.places.set(r.branchCode, (a.places.get(r.branchCode) ?? 0) + q);
      }
      // Hoá đơn NCC của phiếu (MH22, dòng đã nhận diện mã): SL theo ĐVT nhỏ nhất.
      const q = await invoiceQtyForReceipt(trx, tenantId, r, ctx.docs);
      if (q.list.length) for (const [sku, n] of invoiceQtyBySku(q.list, units)) { const a = by.get(sku); if (a) a.invBase = (a.invBase ?? 0) + n; }
      // Giá nhập gồm cước: tiền hàng chưa thuế + chi phí phân bổ (phiếu chi phí gắn phiếu nhập).
      for (const c of (await realCost(trx, tenantId, ctx, r.id)).rows) { const a = by.get(c.sku); if (a) { a.costBefore += c.before; a.freight += c.cost; a.costQty += c.qty + c.giftQty; } }
    }
    const c = chot.get(o.id) ?? null;
    const lines = [...by.values()].map((a) => {
      const k = ratio(a.sku, a.unit);
      const gomThue = a.recvBase ? a.money / a.recvBase : (a.price / k) * (1 + (TAX_RATE[a.taxCode] ?? 0) / 100);
      const matchedBase = a.invBase === null ? a.recvBase : Math.min(a.recvBase, a.invBase);
      const overBase = a.invBase === null ? 0 : Math.max(0, a.invBase - a.recvBase);
      const pendingBase = c ? 0 : overBase;
      return {
        sku: a.sku, name: a.name, unit: a.unit, price: a.price,
        ordered: r4(a.ordBase / k), received: r4(a.recvBase / k), invoiced: a.invBase === null ? null : r4(a.invBase / k),
        matchedQty: r4(matchedBase / k), overQty: r4(overBase / k), pendingQty: r4(pendingBase / k),
        matchedValue: Math.round(matchedBase * gomThue), pendingValue: Math.round(pendingBase * gomThue),
        stockQty: r4(a.recvBase / k), stockPlaces: [...a.places].map(([branchCode, q]) => ({ branchCode, qty: r4(q / k) })),
        freight: r2(a.freight), unitCost: a.costQty ? r2(((a.costBefore + a.freight) / a.costQty) * k) : null,
      };
    });
    const ids = new Set([o.id, ...recs.map((r) => r.id)]);
    const pays = ctx.docs.filter((d) => d.kind === 'payment' && d.status === 'approved' && (d.refIds ?? []).some((x) => ids.has(x)));
    const paid = pays.reduce((s, d) => s + (d.amount ?? 0), 0);
    const matchedValue = lines.reduce((s, l) => s + l.matchedValue, 0);
    out.push({
      orderId: o.id, orderNo: o.docNo, orderDate: o.docDate, partnerCode: o.partnerCode,
      buyerBranch: o.branchCode, receiveBranches: [...new Set(o.lines.map((l) => deliveryBranchOf(o, l)))],
      receipts: recs.map((r) => ({ id: r.id, docNo: r.docNo, docDate: r.docDate, branchCode: r.branchCode })),
      payments: pays.map((d) => ({ id: d.id, docNo: d.docNo, docDate: d.docDate })),
      paid, matchedValue, pendingValue: lines.reduce((s, l) => s + l.pendingValue, 0), debt: matchedValue - paid,
      freight: r2(lines.reduce((s, l) => s + l.freight, 0)), stockQty: r4(lines.reduce((s, l) => s + l.stockQty, 0)),
      close: c, lines,
    });
  }
  return { orders: out };
}

/** Chốt phần hoá đơn vượt thực nhận của đơn (không ghi sổ): phần chờ về 0, nợ phần khớp giữ nguyên. */
export async function chotPhanCho(trx: Db, auth: AuthContext, orderId: string, method: CachChot, note: string) {
  const o = await getDoc(trx, auth.tenantId, orderId);
  if (o.kind !== 'order' || o.status !== 'approved') throw Errors.conflict('Chỉ chốt phần chờ của đơn đặt đã duyệt');
  const value: ChotPhanCho = { method, label: CACH_CHOT[method], note: note.trim(), by: auth.actorName || auth.actor, at: new Date().toISOString() };
  const row = await trx.selectFrom('purchase_documents').select('data').where('tenant_id', '=', auth.tenantId).where('id', '=', orderId).executeTakeFirstOrThrow();
  await trx.updateTable('purchase_documents').set({ data: JSON.stringify({ ...(row.data as Record<string, unknown>), chotPhanCho: value }), updated_at: new Date() })
    .where('tenant_id', '=', auth.tenantId).where('id', '=', orderId).execute();
  await logEvents(auth.tenantId, [{ event: 'order_pending_closed', docNo: o.docNo, user: auth.actorName, data: { method, note: value.note } }]);
  return { orderId, close: value };
}
