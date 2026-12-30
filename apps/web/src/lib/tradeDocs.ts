/**
 * PHIẾU HÀNG HOÁ nhập ngay trong phần mềm: bán hàng, hàng bán trả lại, mua hàng, trả hàng nhà cung cấp, chuyển kho.
 *
 * Khuôn dữ liệu theo đúng hợp đồng chứng từ ở docs/api (02-ban-hang, 03-tra-hang-ban, 04-nhap-mua, 05-tra-hang-ncc,
 * 06-chuyen-kho) + vài trường của màn nhập (id, trạng thái nháp / đã duyệt, ghi chú).
 *
 * NGUỒN DỮ LIỆU — mỗi loại phiếu chọn một trong hai (màn API → Nguồn dữ liệu màn hình, nhớ theo máy):
 *   mock  dữ liệu giả ở trình duyệt (lib/mockStore.ts), nạp từ tệp JSON mẫu của màn — dùng khi API chưa xong;
 *   api   API thật — endpoint ĐỀ XUẤT dưới đây (docs/api/13-phieu-nhap-tay.md), bạn phụ trách API viết rồi bật lên.
 * Màn hình chỉ gọi tradeApi(kind, seed): đổi nguồn không phải sửa màn.
 */
import { api } from './api';
import { createMockStore, type MockPage } from './mockStore';

export type TradeKind = 'sale' | 'sale_return' | 'purchase' | 'purchase_return' | 'transfer';
// [2026-12-16 11:30 PM Nguyễn Văn Thủy] DIEUCHINH — cancelled: đã huỷ / đã được điều chỉnh (phiếu bán module phieu-ban) (đóng góp)
export type TradeStatus = 'draft' | 'approved' | 'cancelled';

export interface TradeLine {
  lineKey: string;
  sku: string;
  name: string;
  unit: string;
  qty: number;
  unitPrice?: number;
  discount?: number;
  /** Tiền hàng trước thuế, đã trừ chiết khấu (chuyển kho: 0). */
  amountBeforeTax: number;
  taxCode?: string;
  taxAmount?: number;
  isGift?: boolean;
  // [2026-12-15 01:15 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô Xuất VAT của dòng (thay cột Z của phiếu bán) (đóng góp)
  /** Xuất VAT: false = dòng không hoá đơn, không kê khai GTGT (phiếu bán: Ghi / Duyệt tách sang phiếu số + "Z"); thiếu = máy chủ điền giá trị
   *  đáng lẽ (đã lưu / kế thừa chính sách / ô Khai thuế của mặt hàng); true = có hoá đơn. */
  xuatVat?: boolean | null;
  /** NT-BH-125: máy chủ gắn cho dòng không thuế (phiếu Z / tích Z) — đơn giá, chiết khấu đang là gồm thuế. */
  giaGomThue?: boolean;
  /** Chuyển kho: số lô, hạn dùng, số thực nhận (in phiếu). */
  lotNo?: string;
  expDate?: string;
  receivedQty?: number;
  /** Phiếu bán (module phieu-ban): dòng quà / dòng được giảm theo chương trình khuyến mại Core tính (NT-BH-015 §5 dòng 4). */
  policyRef?: { key: string; version: number; line?: 'gift' | 'discount' };
  // [2026-11-26 08:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-046: dòng trả nối dòng phiếu gốc; NT-BH-047: ghi chú dòng, kho riêng của dòng (đóng góp)
  /** Phiếu trả (BH11): khoá dòng của phiếu bán gốc mà dòng này trả. */
  originalLineKey?: string;
  /** Ghi chú của dòng. */
  note?: string;
  /** Kho riêng của dòng (máy chủ gán, vd dòng quà ở kho quà KKM); trống = kho của phiếu. */
  warehouseCode?: string;
  // [2026-12-17 11:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-130 P4: lý do giảm tay, dòng quà đổi điểm của phiếu bán (đóng góp)
  /** Phiếu bán: lý do giảm tay (dòng có chiết khấu không theo chương trình). */
  manualReason?: string;
  /** Phiếu bán: dòng quà đổi điểm (mã phần thưởng) — máy chủ thêm / bỏ lúc Ghi. */
  loyaltyReward?: string;
}
export interface TradePayment { methodCode: string; amount: number; reference?: string }
export interface TradeDoc {
  id: string;
  docType: TradeKind;
  status: TradeStatus;
  docNo: string;
  docDate: string;
  // [2026-12-29 03:27 PM Johnny Chu - Chu Hoàng Anh] S047-49 — NT-BH-136 Q1 (chủ duyệt 29/12)
  /** Phiếu bán: ngày chứng từ khi khác ngày hạch toán (`docDate`) — khuyến mại, chính sách, voucher áp theo ngày này; vắng = bằng ngày hạch toán. */
  ngayChungTu?: string;
  branchCode: string;
  /** Chuyển kho: chi nhánh / kho nhận. */
  toBranchCode?: string;
  /** Kho của phiếu (chọn ở đầu phiếu, mọi dòng đi theo): bán = kho xuất hàng, trả lại = kho nhận hàng trả, mua = kho nhập,
   *  chuyển kho = kho XUẤT. Trống = kho mặc định của chi nhánh. API ghi xuống từng dòng (line.warehouseCode). */
  warehouseCode?: string;
  /** Chuyển kho: kho NHẬN của chi nhánh nhận (line.toWarehouseCode). Cùng chi nhánh thì bắt buộc khác kho xuất. */
  toWarehouseCode?: string;
  partner?: { code: string; name: string; taxCode?: string };
  invoice?: { no: string; serial?: string; date: string };
  /** Trả lại: số phiếu gốc (tham khảo). */
  originalDocNo?: string;
  dueDate?: string;
  lines: TradeLine[];
  payments?: TradePayment[];
  totals: { beforeTax: number; tax: number; total: number };
  note?: string;
  /** Bản chính sách đã áp — đúng mảng `policyRefs` của POST /api/v1/policies/evaluate. */
  policyRefs?: { key: string; version: number; hash: string }[];
  /** NT-BH-124: chứng từ đã xuất hoá đơn — máy chủ khoá ô Xuất VAT (chỉ đọc). */
  xuatVatKhoa?: boolean;
  createdAt?: string;
  updatedAt?: string;
  // [2026-11-26 08:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-047: người lập / người duyệt (mã người dùng), ngày duyệt cho danh sách BH10 / BH11 (đóng góp)
  approvedAt?: string;
  createdBy?: string;
  approvedBy?: string | null;
}
export interface TradeQuery { from?: string; to?: string; branchCodes?: string; status?: string; search?: string; page?: number; pageSize?: number }

/** Thông tin từng loại phiếu (nhãn, đầu số, đối tượng, loại thuế). */
export const KIND_INFO: Record<TradeKind, {
  label: string; noPrefix: string; partner: 'customer' | 'supplier' | null; partnerLabel: string; taxDir: 'output' | 'input' | null;
  hasInvoice: boolean; hasPayments: boolean; hasOriginal: boolean; isTransfer: boolean;
}> = {
  sale: { label: 'Phiếu bán hàng', noPrefix: 'BH', partner: 'customer', partnerLabel: 'Khách hàng', taxDir: 'output', hasInvoice: true, hasPayments: true, hasOriginal: false, isTransfer: false },
  sale_return: { label: 'Hàng bán trả lại', noPrefix: 'TL', partner: 'customer', partnerLabel: 'Khách hàng', taxDir: 'output', hasInvoice: true, hasPayments: true, hasOriginal: true, isTransfer: false },
  purchase: { label: 'Phiếu mua hàng', noPrefix: 'MH', partner: 'supplier', partnerLabel: 'Nhà cung cấp', taxDir: 'input', hasInvoice: true, hasPayments: false, hasOriginal: false, isTransfer: false },
  purchase_return: { label: 'Trả hàng nhà cung cấp', noPrefix: 'TN', partner: 'supplier', partnerLabel: 'Nhà cung cấp', taxDir: 'input', hasInvoice: true, hasPayments: false, hasOriginal: true, isTransfer: false },
  transfer: { label: 'Phiếu chuyển kho', noPrefix: 'CK', partner: null, partnerLabel: '', taxDir: null, hasInvoice: false, hasPayments: false, hasOriginal: false, isTransfer: true },
};
export const TRADE_KINDS = Object.keys(KIND_INFO) as TradeKind[];

/** Thuế suất theo mã thuế (đầu ra R.., đầu vào V..). */
// [2026-11-19 kiennt] NT-DM-012 — thêm 6 loại thuế cố định (KCT, 0, 5, 8, 10, KKKN); mã cũ giữ để tính chứng từ cũ; bỏ TAX_OPTIONS (ô chọn dùng <ChonThue>)
export const TAX_RATES: Record<string, number> = { KCT: 0, '0': 0, '5': 5, '8': 8, '10': 10, KKKN: 0, R00: 0, R05: 5, R08: 8, R10: 10, V00: 0, V05: 5, V08: 8, V10: 10 };
/** Loại thuế mặc định khi mặt hàng chưa khai (NT-DM-012: một loại cho mua và bán): 8% đến hết 31/12/2026 (NQ 204/2025/QH15), sau đó 10%. */
export const thueMacDinh = (ngay?: string | null): string => (!ngay || ngay <= '2026-12-31' ? '8' : '10');

// [2026-12-15 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-125: cùng phép tính máy chủ (modules/phieu-ban computeDoc / tienDong) (đóng góp)
/**
 * Tính lại tiền dòng + tổng phiếu như máy chủ: gồm thuế = làm tròn(tiền chưa thuế × (1 + thuế suất)); chưa thuế = làm tròn(gồm thuế ÷ (1 + thuế
 * suất)); thuế = gồm thuế − chưa thuế (giá 250.000 gồm thuế 8% ra đúng 250.000). Phiếu số đuôi Z / dòng tích Z: thuế 0, cả tiền vào doanh thu.
 */
export function recompute(doc: TradeDoc): TradeDoc {
  const transfer = KIND_INFO[doc.docType].isTransfer;
  const laZ = Boolean(doc.docNo?.endsWith('Z'));
  const lines = doc.lines.map((l) => {
    if (transfer) return { ...l, amountBeforeTax: 0, taxAmount: 0 };
    const r = TAX_RATES[l.taxCode ?? ''] ?? 0;
    // Dòng máy chủ đã gắn giaGomThue: đơn giá / chiết khấu đang gồm thuế — quy về chưa thuế trước (như computeDoc).
    const net = Math.max(0, (l.qty || 0) * (l.unitPrice || 0) - (l.discount || 0)) / (l.giaGomThue ? 1 + r / 100 : 1);
    const gom = l.isGift ? 0 : Math.round(net * (1 + r / 100));
    if (laZ || l.xuatVat === false) return { ...l, amountBeforeTax: gom, taxAmount: 0 };
    const before = Math.round(gom / (1 + r / 100));
    return { ...l, amountBeforeTax: before, taxAmount: gom - before };
  });
  const beforeTax = lines.reduce((s, l) => s + l.amountBeforeTax, 0);
  const tax = lines.reduce((s, l) => s + (l.taxAmount ?? 0), 0);
  return { ...doc, lines, totals: { beforeTax, tax, total: beforeTax + tax } };
}

/* ------------------------------------------------------------------ khuyến mại (phiếu bán nhập tay) */
// [2026-11-14 11:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-015 §5 dòng 4: khuyến mại trên phiếu bán nhập tay — cùng bộ tính máy bán (đóng góp)

/** Kết quả POST /api/v1/policies/evaluate (phần màn dùng). Tiền giảm `discounts[].amount` GỒM thuế, của cả dòng. */
export interface PromoResult {
  applied: { policyRef: { key: string; version: number; hash: string }; ruleContract: string; explain: string }[];
  skipped: { key: string; version?: number; reason: string }[];
  /** NT-BH-124: `xuatVat: false` = dòng bỏ tích Xuất VAT ở chương trình — dòng trên phiếu kế thừa. */
  gifts: { sku: string; qty: number; xuatVat?: false; policyRef: { key: string; version: number; line: 'gift' } }[];
  discounts: { lineKey: string; sku: string; qty: number; amount: number; xuatVat?: false; policyRef: { key: string; version: number; line: 'discount' } }[];
}
export type PromoGiftInfo = { name: string; unit: string; taxCode?: string };

/** Dòng gửi Core tính: SL và đơn giá GỒM thuế theo đơn vị nhỏ nhất (`ratio` = tỉ lệ ĐVT của dòng; quà / dòng chưa có mã bỏ qua). */
export function promoLines(doc: TradeDoc, ratioOf: (l: TradeLine) => number = () => 1) {
  return doc.lines.filter((l) => l.sku && !l.isGift && l.qty > 0).map((l) => {
    const r = ratioOf(l) || 1;
    const gross = (l.unitPrice ?? 0) * (1 + (TAX_RATES[l.taxCode ?? ''] ?? 0) / 100);
    return { lineKey: l.lineKey, sku: l.sku, qty: l.qty * r, price: gross / r };
  });
}

/** Bỏ tác động khuyến mại đã áp: dòng quà theo chương trình bỏ, dòng được giảm trả chiết khấu về 0. */
export function clearPromo(doc: TradeDoc): TradeDoc {
  // NT-BH-124: dòng bỏ chương trình thôi kế thừa ô Xuất VAT — máy chủ điền lại theo Khai thuế.
  const lines = doc.lines.filter((l) => !(l.isGift && l.policyRef)).map((l) => (l.policyRef ? { ...l, discount: 0, policyRef: undefined, xuatVat: undefined } : l));
  return recompute({ ...doc, lines, policyRefs: undefined });
}

/**
 * Áp các chương trình được chọn (`keys`) từ kết quả Core lên phiếu (đã bỏ khuyến mại cũ). Tiền giảm gồm thuế quy về chiết khấu
 * TRƯỚC thuế của dòng = làm tròn(tiền giảm / (1 + thuế suất)) — phiếu tính thuế trên tiền trước thuế, nên tổng thanh toán lệch
 * tối đa vài đồng so với máy bán (làm tròn). Dòng được nhiều chương trình giảm: cộng dồn, mang mã chương trình đầu. Quà: thêm dòng 0đ.
 */
export function applyPromo(doc: TradeDoc, r: PromoResult, keys: ReadonlySet<string>, gift: (sku: string) => PromoGiftInfo, newKey: () => string): TradeDoc {
  const base = clearPromo(doc);
  const disc = new Map<string, { amount: number; ref: PromoResult['discounts'][number]['policyRef']; noVat: boolean }>();
  for (const d of r.discounts) {
    if (!keys.has(d.policyRef.key)) continue;
    const cur = disc.get(d.lineKey);
    disc.set(d.lineKey, { amount: (cur?.amount ?? 0) + d.amount, ref: cur?.ref ?? d.policyRef, noVat: cur ? cur.noVat : d.xuatVat === false });
  }
  const lines: TradeLine[] = base.lines.map((l) => {
    const d = disc.get(l.lineKey);
    if (!d || l.isGift) return l;
    const rate = TAX_RATES[l.taxCode ?? ''] ?? 0;
    const max = Math.round(l.qty * (l.unitPrice ?? 0));
    // NT-BH-124: dòng vừa áp chương trình kế thừa ô Xuất VAT của chương trình (bỏ tích → false; còn lại để máy chủ điền theo Khai thuế).
    return { ...l, discount: Math.min(max, Math.round(d.amount / (1 + rate / 100))), policyRef: { key: d.ref.key, version: d.ref.version, line: 'discount' }, xuatVat: d.noVat ? false : undefined };
  });
  for (const g of r.gifts) {
    if (!keys.has(g.policyRef.key)) continue;
    const info = gift(g.sku);
    lines.push({ lineKey: newKey(), sku: g.sku, name: info.name, unit: info.unit, qty: g.qty, unitPrice: 0, discount: 0, amountBeforeTax: 0, taxCode: info.taxCode, isGift: true, policyRef: { key: g.policyRef.key, version: g.policyRef.version, line: 'gift' }, ...(g.xuatVat === false ? { xuatVat: false } : {}) });
  }
  const policyRefs = r.applied.map((a) => a.policyRef).filter((p) => keys.has(p.key)).map((p) => ({ key: p.key, version: p.version, hash: p.hash }));
  return recompute({ ...base, lines, ...(policyRefs.length ? { policyRefs } : {}) });
}

/* ------------------------------------------------------------------ nguồn dữ liệu */

export type DataSource = 'mock' | 'api';
const SRC_KEY = 'ketoan.datasource.';
export function getSource(kind: TradeKind): DataSource {
  if (MODULE_ENDPOINT[kind]) return 'api';
  try { return localStorage.getItem(SRC_KEY + kind) === 'api' ? 'api' : 'mock'; } catch { return 'mock'; }
}
export function setSource(kind: TradeKind, s: DataSource) {
  try { localStorage.setItem(SRC_KEY + kind, s); } catch { /* bỏ qua */ }
}

/** Endpoint ĐỀ XUẤT cho API thật (một tài nguyên chung, lọc theo docType) — xem docs/api/13-phieu-nhap-tay.md. */
export const TRADE_ENDPOINT = '/api/v1/trade-documents';

// [2026-11-13 11:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-015: phiếu bán / trả nhập tay chạy API thật của module phieu-ban, thôi dữ liệu giả (đóng góp)
/** Loại phiếu đã có API thật ở module (luôn chạy API, không còn chọn dữ liệu giả): phiếu bán, hàng bán trả lại — module phieu-ban (NT-BH-015). */
export const MODULE_ENDPOINT: Partial<Record<TradeKind, string>> = { sale: '/api/v1/m/phieu-ban/docs', sale_return: '/api/v1/m/phieu-ban/docs' };

export interface TradeApi {
  source: DataSource;
  list(q: TradeQuery): Promise<MockPage<TradeDoc>>;
  get(id: string): Promise<TradeDoc>;
  save(doc: TradeDoc): Promise<TradeDoc>;
  remove(id: string): Promise<void>;
  setStatus(id: string, status: TradeStatus): Promise<TradeDoc>;
  resetMock(): void;
  mockCount(): number;
}

/** Ngày trong JSON mẫu viết tương đối: "@-2" = 2 ngày trước hôm nay, "@0" = hôm nay → mẫu luôn là phiếu gần đây. */
const relDate = (d: string | undefined) => {
  const m = /^@(-?\d+)$/.exec(d ?? '');
  if (!m) return d;
  const t = new Date(Date.now() + 7 * 3600_000 + Number(m[1]) * 86_400_000);
  return t.toISOString().slice(0, 10);
};
function storeOf(kind: TradeKind, seed: TradeDoc[]) {
  const fixed = seed.map((r) => ({ ...r, docDate: relDate(r.docDate)!, dueDate: relDate(r.dueDate), invoice: r.invoice ? { ...r.invoice, date: relDate(r.invoice.date)! } : undefined }));
  return createMockStore<TradeDoc>(`trade.${kind}`, fixed);
}

/** Loại phiếu này đã có dữ liệu giả lưu ở máy chưa (chưa = đang hiện mẫu ban đầu). */
export function hasMockChanges(kind: TradeKind): boolean {
  try { return localStorage.getItem(`ketoan.mock.trade.${kind}`) !== null; } catch { return false; }
}

/** Số phiếu kế tiếp (dữ liệu giả): <đầu số><năm 2 số><số thứ tự 5 chữ số>. */
function nextNo(kind: TradeKind, rows: TradeDoc[], date: string) {
  const p = `${KIND_INFO[kind].noPrefix}${date.slice(2, 4)}`;
  const max = rows.filter((r) => r.docNo.startsWith(p)).map((r) => Number(r.docNo.slice(p.length)) || 0).reduce((a, b) => Math.max(a, b), 0);
  return p + String(max + 1).padStart(5, '0');
}

export function tradeApi(kind: TradeKind, seed: TradeDoc[] = []): TradeApi {
  const source = getSource(kind);
  const store = storeOf(kind, seed);
  if (source === 'api') {
    const endpoint = MODULE_ENDPOINT[kind] ?? TRADE_ENDPOINT;
    return {
      source,
      list: (q) => api.getPage<TradeDoc[]>(endpoint, { ...q, docType: kind }).then((r) => ({ data: r.data, meta: { total: Number(r.meta?.total ?? r.data.length), page: q.page ?? 1, pageSize: q.pageSize ?? r.data.length } })),
      get: (id) => api.get<TradeDoc>(`${endpoint}/${encodeURIComponent(id)}`),
      save: (doc) => (doc.id ? api.put<TradeDoc>(`${endpoint}/${encodeURIComponent(doc.id)}`, doc) : api.post<TradeDoc>(endpoint, { ...doc, docType: kind })),
      remove: (id) => api.delete<void>(`${endpoint}/${encodeURIComponent(id)}`),
      setStatus: (id, status) => api.post<TradeDoc>(`${endpoint}/${encodeURIComponent(id)}/${status === 'approved' ? 'approve' : 'unapprove'}`),
      resetMock: () => store.reset(),
      mockCount: () => store.count(),
    };
  }
  return {
    source,
    list: (q) => {
      const s = (q.search ?? '').trim().toLowerCase();
      const branches = q.branchCodes ? q.branchCodes.split(',') : [];
      return store.list(q, (r) => (!q.from || r.docDate >= q.from) && (!q.to || r.docDate <= q.to) && (!branches.length || branches.includes(r.branchCode))
        && (!q.status || r.status === q.status)
        && (!s || [r.docNo, r.partner?.name, r.partner?.code, r.invoice?.no, r.note].some((x) => (x ?? '').toLowerCase().includes(s))),
      (a, b) => (b.docDate.localeCompare(a.docDate) || b.docNo.localeCompare(a.docNo)));
    },
    get: (id) => store.get(id),
    async save(doc) {
      const now = new Date().toISOString();
      const full = recompute({ ...doc, docType: kind });
      if (full.id) {
        const cur = await store.get(full.id);
        if (cur.status === 'approved') throw new Error('Phiếu đã duyệt: bỏ duyệt rồi mới sửa được');
        return store.update(full.id, { ...full, updatedAt: now });
      }
      const all = (await store.list()).data;
      const { id: _id, ...rest } = full;
      return store.create({ ...rest, docNo: full.docNo || nextNo(kind, all, full.docDate), status: 'draft', createdAt: now, updatedAt: now });
    },
    async remove(id) {
      const cur = await store.get(id);
      if (cur.status === 'approved') throw new Error('Phiếu đã duyệt: bỏ duyệt rồi mới xoá được');
      return store.remove(id);
    },
    setStatus: (id, status) => store.update(id, { status, updatedAt: new Date().toISOString() }),
    resetMock: () => store.reset(),
    mockCount: () => store.count(),
  };
}

/** Phiếu trống của một loại. */
export function emptyDoc(kind: TradeKind, branchCode = '', today = new Date().toISOString().slice(0, 10)): TradeDoc {
  return {
    id: '', docType: kind, status: 'draft', docNo: '', docDate: today, branchCode,
    lines: [], payments: KIND_INFO[kind].hasPayments ? [] : undefined, totals: { beforeTax: 0, tax: 0, total: 0 }, note: '',
  };
}
