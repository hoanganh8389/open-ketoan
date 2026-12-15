/**
 * Hoá đơn POS chờ kế toán phát hành (NT-BH-110) — phần tính thuần (không CSDL): dựng lại chứng từ bán khi kế toán sửa đơn ở BH27.
 *
 * Sửa tự do (Hoàng chốt 11/12 — Ớt Chuông coi đơn chờ là "đơn nháp về kế toán"): đổi số lượng, đơn giá, đổi hàng, thêm / bỏ dòng, dòng quà,
 * dòng bill Z. Gốc là chứng từ bán đã nộp sổ (lưu ở hàng chờ):
 *   - dòng KHÔNG đổi (cùng mã dòng, mã hàng, ĐVT, số lượng, đơn giá, cờ quà) → giữ nguyên các dòng phiếu cũ (lô, chương trình, giảm);
 *   - dòng đổi / dòng mới → dựng lại theo danh mục: thuế suất của mặt hàng, tỉ lệ ĐVT theo bảng giá cửa hàng; quà = 0đ; ghi chú "Kế toán sửa".
 * Tổng mới − tổng cũ = phần chênh: tăng → phiếu thu thêm (Nợ tiền / Có 131), giảm → phiếu chi trả lại khách (Nợ 131 / Có tiền).
 */
// [2026-12-11 04:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: dựng lại chứng từ bán khi kế toán sửa đơn chờ phát hành (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';
import { lenHoaDon, lineMoney, splitBillZ, type CatalogItem, type LineWarehouses } from './order.js';

/** Dòng phiếu bán (khuôn bizcity_ledger_intake@1) như order.ts toSaleDocument dựng. */
export type DocLine = Record<string, unknown> & {
  lineKey: string; sku: string; name?: string; unit?: string; qty: number; unitQty: number; unitRatio: number; unitPrice: number;
  amountBeforeTax: number; discount: number; taxCode?: string; taxAmount: number; isGift?: boolean; itemId?: string; warehouseCode?: string;
  policyRef?: { key: string };
};
export type SaleDoc = Record<string, unknown> & {
  docKey: string; docType: string; version: number; branchCode: string; docNo: string; docDate: string; lines: DocLine[];
  policyRefs?: { key: string }[]; totals: { beforeTax: number; tax: number; total: number };
};

/** Một dòng như kế toán thấy / gửi lên: đơn giá GỒM THUẾ sau giảm (= thành tiền ÷ số lượng). */
export type HoldLine = { lineKey: string; sku: string; name: string; unitName: string; unitQty: number; unitPrice: number; amount: number; isGift: boolean; sendTax?: boolean };
export type EditLineInput = { lineKey?: string | undefined; sku: string; unitName: string; unitQty: number; unitPrice: number; isGift?: boolean | undefined };

/** Mã dòng gốc của dòng phiếu (lô tách thành `<mã>~2`, `<mã>~3`…). */
export const baseKey = (k: string) => k.split('~')[0]!;
const gross = (l: DocLine) => roundMoney(Number(l.amountBeforeTax) + Number(l.taxAmount));

/** Dòng phiếu gom theo mã dòng gốc → dòng kế toán thấy. */
export function holdLines(doc: Pick<SaleDoc, 'lines'>): HoldLine[] {
  const by = new Map<string, DocLine[]>();
  for (const l of doc.lines) by.set(baseKey(l.lineKey), [...(by.get(baseKey(l.lineKey)) ?? []), l]);
  return [...by].map(([key, ls]) => {
    const f = ls[0]!;
    const amount = roundMoney(ls.reduce((t, l) => t + gross(l), 0));
    const unitQty = ls.reduce((t, l) => t + Number(l.unitQty), 0);
    return { lineKey: key, sku: f.sku, name: String(f.name ?? f.sku), unitName: String(f.unit ?? ''), unitQty, unitPrice: unitQty ? roundMoney(amount / unitQty) : 0, amount, isGift: Boolean(f.isGift) };
  });
}

const same = (a: HoldLine, b: EditLineInput) =>
  a.sku === b.sku && a.unitName.trim().toLowerCase() === b.unitName.trim().toLowerCase() && a.unitQty === b.unitQty
  && roundMoney(a.unitPrice) === roundMoney(b.unitPrice) && a.isGift === Boolean(b.isGift);

export type RebuildInput = {
  doc: SaleDoc;
  lines: readonly EditLineInput[];
  catalog: ReadonlyMap<string, CatalogItem>;
  /** `sku|đvt viết thường` → tỉ lệ quy ĐVT nhỏ nhất (bảng giá cửa hàng). */
  ratios: ReadonlyMap<string, number>;
  warehouses?: LineWarehouses | undefined;
  note: string;
};
export type RebuildProblem = { reason?: string; field?: string; message: string; details?: unknown };

/** Chứng từ bán mới (phiên bản + 1) từ dòng kế toán sửa. Lỗi danh mục (mã lạ, chưa có thuế, ĐVT lạ) → problem. */
export function rebuildSaleDoc(i: RebuildInput): { doc: SaleDoc; changed: boolean } | { problem: RebuildProblem } {
  if (!i.lines.length) return { problem: { field: 'lines', message: 'Đơn phải còn ít nhất một dòng hàng' } };
  const old = holdLines(i.doc);
  const oldByKey = new Map(old.map((l) => [l.lineKey, l]));
  const keys = new Set<string>();
  const out: DocLine[] = [];
  let changed = i.lines.length !== old.length;
  let n = 0;
  for (const e of i.lines) {
    const prev = e.lineKey ? oldByKey.get(e.lineKey) : undefined;
    if (prev && same(prev, e)) {
      keys.add(prev.lineKey);
      out.push(...i.doc.lines.filter((l) => baseKey(l.lineKey) === prev.lineKey));
      continue;
    }
    changed = true;
    const item = i.catalog.get(e.sku);
    if (!item) return { problem: { reason: 'POS_UNKNOWN_SKU', message: `Không có mặt hàng ${e.sku} trong danh mục`, details: { sku: e.sku } } };
    if (item.taxCode === null || item.taxRate === null) return { problem: { reason: 'POS_UNKNOWN_SKU', message: `Mặt hàng ${e.sku} chưa khai thuế suất đầu ra`, details: { sku: e.sku } } };
    const unit = e.unitName.trim();
    const ratio = unit.toLowerCase() === item.unit.trim().toLowerCase() ? (i.ratios.get(`${e.sku}|${unit.toLowerCase()}`) ?? 1) : i.ratios.get(`${e.sku}|${unit.toLowerCase()}`);
    if (!ratio) return { problem: { reason: 'POS_UNKNOWN_SKU', message: `Mặt hàng ${e.sku} không có ĐVT "${unit}" ở bảng giá cửa hàng`, details: { sku: e.sku, unitName: unit } } };
    let key = e.lineKey && !keys.has(e.lineKey) ? e.lineKey : '';
    while (!key || keys.has(key)) key = `e${++n}`;
    keys.add(key);
    const gift = Boolean(e.isGift);
    const m = lineMoney(gift ? 0 : e.unitPrice, e.unitQty, item.taxRate);
    const wh = i.warehouses ? (gift ? i.warehouses.gift : i.warehouses.sale) : undefined;
    out.push({
      lineKey: key, sku: item.sku, ...(item.itemId ? { itemId: item.itemId } : {}), name: item.name, unit,
      qty: e.unitQty * ratio, unitQty: e.unitQty, unitRatio: ratio,
      unitPrice: roundMoney(m.net / e.unitQty), amountBeforeTax: m.net, discount: 0, taxCode: item.taxCode, taxAmount: m.tax,
      ...(gift || (!item.sendTax && m.gross === 0) ? { isGift: true } : {}),
      ...(wh ? { warehouseCode: wh } : {}),
      note: i.note.slice(0, 500),
    });
  }
  const beforeTax = roundMoney(out.reduce((t, l) => t + Number(l.amountBeforeTax), 0));
  const tax = roundMoney(out.reduce((t, l) => t + Number(l.taxAmount), 0));
  const used = new Set(out.map((l) => l.policyRef?.key).filter(Boolean));
  const { policyRefs, ...rest } = i.doc;
  const refs = (policyRefs ?? []).filter((r) => used.has(r.key));
  return {
    changed,
    doc: { ...rest, ...(refs.length ? { policyRefs: refs } : {}), version: i.doc.version + 1, lines: out, totals: { beforeTax, tax, total: roundMoney(beforeTax + tax) } },
  };
}

/** Dòng bản chụp đơn (máy bán / bản sao website đọc) từ chứng từ mới: dòng không đổi giữ dòng bản chụp cũ, dòng đổi dựng lại. */
export function snapshotLines(doc: Pick<SaleDoc, 'lines'>, oldLines: readonly Record<string, unknown>[], catalog: ReadonlyMap<string, CatalogItem>) {
  const byId = new Map(oldLines.map((l) => [String(l.lineId), l]));
  const all = holdLines(doc).map((h) => {
    const ls = doc.lines.filter((l) => baseKey(l.lineKey) === h.lineKey);
    const f = ls[0]!;
    const prev = byId.get(h.lineKey);
    const net = roundMoney(ls.reduce((t, l) => t + Number(l.amountBeforeTax), 0));
    const tax = roundMoney(ls.reduce((t, l) => t + Number(l.taxAmount), 0));
    if (prev && Number(prev.unitQty) === h.unitQty && prev.sku === h.sku && roundMoney(Number(prev.amount) + Number(prev.taxAmount)) === h.amount) return prev;
    const item = catalog.get(h.sku);
    return {
      lineId: h.lineKey, sku: h.sku, name: h.name, unitName: h.unitName, unitQty: h.unitQty, unitRatio: Number(f.unitRatio) || 1,
      clientUnitPrice: h.unitPrice, unitPrice: h.unitPrice, taxRate: item?.taxRate ?? 0, amount: net, taxAmount: tax, promoDiscount: 0, promotions: [],
      ...(f.itemId ? { itemId: f.itemId } : {}), sendTax: item ? lenHoaDon(item) : true, ...(h.isGift ? { isGift: true } : {}),
      ...(f.warehouseCode ? { warehouseCode: f.warehouseCode } : {}), editedBy: 'BH27',
    } as Record<string, unknown>;
  });
  return splitBillZ(all as (Record<string, unknown> & { sendTax: boolean; amount: number; taxAmount: number })[]);
}
