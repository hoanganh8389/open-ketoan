// [2026-11-10 08:30 PM Nguyễn Văn Thủy] PHASE-026 — phiếu chuyển kho KHO01 chạy API thật /api/v1/kho/transfers (đóng góp)
/** Khuôn dữ liệu + gọi API phiếu chuyển kho (KHO01) — máy chủ: apps/api/src/phan-he/kho/phieu-chuyen-kho.ts. */
import { api } from '@/lib/api';
import type { TradeDoc } from '@/lib/tradeDocs';
import { num } from '@/lib/format';

export interface CkLine {
  lineKey: string;
  sku: string;
  name: string;
  unit: string;
  qty: number;
  /** [2026-12-11 Nguyễn Văn Thủy] HOADONZ — dòng hàng quà (tặng); chuyển kho Z chỉ chuyển quà (đóng góp) */
  isGift?: boolean;
  /** [2026-12-12 03:30 PM Nguyễn Văn Thủy] TACHZ — dòng không hoá đơn: ghi xong tách sang phiếu chuyển kho Z (số + "Z") (đóng góp)
   *  [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột Z đổi thành ô "Xuất VAT" — false = hàng không hoá đơn (tồn Z); thiếu / true = có hoá đơn (đóng góp) */
  xuatVat?: boolean;
  /** Số thực nhận; trống = nhận đủ. */
  receivedQty?: number;
  // [2027-01-02 02:45 PM Nguyễn Văn Thủy] CK-2DAU — thực nhận chỉ là ghi chú (duyệt nhận cộng đủ số trên phiếu); đơn giá vốn / thành tiền đầu xuất (đóng góp)
  /** Số bên nhận đếm được lúc duyệt nhận (ghi chú, không vào sổ). */
  actualQty?: number;
  /** Đơn giá vốn / thành tiền đầu xuất — máy chủ tính, tháng chưa tính giá vốn thì trống. */
  unitCost?: number;
  amount?: number;
  lotNo?: string;
  expDate?: string;
  note?: string;
  /** Chỉ ở giao diện: lô do phần mềm gợi ý (đổi số lượng thì gợi ý lại); gõ tay thì thôi. */
  lotAuto?: boolean;
}
// [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a (D048-8 = A1): receiving = đã nhận một phần, còn chờ; mỗi lần nhận một dòng trong receipts
export type CkStatus = 'draft' | 'shipped' | 'receiving' | 'received' | 'rejected' | 'cancelled';
export interface CkReceipt { n: number; kind: 'receipt' | 'settle'; docKeys: string[]; date: string; by: string; at: string; note: string; lines: { lineKey: string; qty: number; cause?: string; purposeCode?: string }[] }
// [2026-12-19 05:21 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4c: biên bản chênh lệch (POST /api/v1/kho/transfers/:id/settle)
export type CkSettleCause = 'sender_short' | 'returned' | 'transit_loss' | 'liable' | 'norm_loss';
export const SETTLE_CAUSE_TEXT: Record<CkSettleCause, string> = { transit_loss: 'Mất / hỏng trên đường', liable: 'Quy trách nhiệm', norm_loss: 'Hao hụt trong định mức', sender_short: 'Bên xuất giao thiếu', returned: 'Hàng quay về kho xuất' };
export interface CkSettleInput { date: string; note: string; lines: { lineKey: string; qty: number; cause: CkSettleCause; purposeCode?: string }[] }
export interface CkEInvoice { no: string; serial?: string; date?: string }
/** [2026-11-15 Nguyễn Văn Thủy] đang điều chỉnh phiếu đã duyệt xuất; both = phiếu đã nhận (điều chỉnh hai đầu, bên nhận xác nhận) (đóng góp) */
export interface CkAdjust { reason: string; by: string; at: string; both: boolean; confirmedBy?: string; confirmedAt?: string }
export interface CkHistory { kind: 'adjust' | 'chenh_lech' | 'tra_nhan_thieu' | 'tra_lai' | 'goi_y_bu'; ids?: { id: string; docNo: string; kind: 'thieu' | 'thua' }[]; reason: string; by: string; at: string; both?: boolean; confirmedBy?: string; approvedBy?: string; approvedAt?: string; changes: string[]; einvoiceOld?: CkEInvoice | null; einvoiceNew?: CkEInvoice | null }
export interface CkDoc {
  id: string;
  docNo: string;
  docDate: string;
  fromBranchCode: string;
  fromWarehouse: string;
  toBranchCode: string;
  toWarehouse: string;
  reasonCode?: string;
  note: string;
  status: CkStatus;
  /** [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a: số còn chờ (xuất − đã nhận − biên bản) và các lần nhận (0256). */
  pendingQty?: number;
  receipts?: CkReceipt[];
  lines: CkLine[];
  receivedDate?: string;
  receivedBy?: string;
  receivedNote?: string;
  outDocKey?: string;
  inDocKey?: string;
  createdBy?: string;
  updatedBy?: string;
  /** [2026-12-24 04:56 PM kiennt] BL-04 — vì sao người đang xem không duyệt xuất được phiếu nháp này (người lập, người sửa gần nhất, phiếu cũ thiếu mã người lập); trống = được (đóng góp) */
  khongDuyetXuat?: string;
  createdAt?: string;
  updatedAt?: string;
  totalQty: number;
  totalReceived: number;
  short: boolean;
  outLots?: Record<string, { lotNo: string; expDate: string | null; qty: number }[]>;
  ledger?: { out: { status: string; version: number } | null; in: { status: string; version: number } | null };
  adjust?: CkAdjust;
  adjustments?: CkHistory[];
  einvoice?: CkEInvoice;
  // [2026-12-10 kiennt] NT-KHO-014 — phiếu trả phần nhận thiếu của phiếu này / phiếu gốc của phiếu trả này (đóng góp)
  returns?: { id: string; docNo: string; status: CkStatus }[];
  returnOf?: { id: string; docNo: string };
  returnOfId?: string;
  /** [2026-12-22 11:37 AM Võ Hoàng] BL-24 — phiên bản phiếu (máy chủ tính): lần nhận / biên bản / điều chỉnh làm đổi; phiếu dở nhận hàng nhớ để biết gốc đã đổi (UAT71) (đóng góp) */
  rev?: string;
  /** [2027-01-02 02:45 PM Nguyễn Văn Thủy] CK-2DAU — gợi ý lập phiếu chuyển bù theo thực nhận; `dung` = còn dùng được (một lần, chung hai đầu) (đóng góp) */
  goiYBu?: { thieu: { lineKey: string; sku: string; qty: number }[]; thua: { lineKey: string; sku: string; qty: number }[]; daLap: { id: string; docNo: string; kind: 'thieu' | 'thua' }[]; dung: boolean };
}
export interface CkInput {
  docNo: string; docDate: string; fromBranchCode: string; fromWarehouse: string; toBranchCode: string; toWarehouse: string;
  reasonCode?: string; note: string; lines: CkLine[]; receiveNow?: boolean;
  /** draft = ghi nháp (chưa trừ tồn); ship = ghi và duyệt xuất. */
  mode?: 'draft' | 'ship';
  /** Chỉ ở giao diện: người dùng đồng ý tách hàng không xuất VAT sang phiếu chuyển kho số + "Z". */
  tachHangKhongXuatVat?: boolean;
}

export const STATUS_TEXT: Record<CkStatus, string> = { draft: 'Nháp', shipped: 'Đã xuất, chờ nhận', receiving: 'Đang nhận, còn chờ', received: 'Đã nhận', rejected: 'Bên nhận từ chối', cancelled: 'Đã huỷ' };
/** Số đã nhận + đã lập biên bản theo dòng (các lần trong receipts). */
export const daXuLy = (d: Pick<CkDoc, 'receipts'>) => { const m = new Map<string, number>(); for (const x of d.receipts ?? []) for (const l of x.lines) m.set(l.lineKey, Math.round(((m.get(l.lineKey) ?? 0) + l.qty) * 10000) / 10000); return m; };
/** Số còn chờ nhận theo dòng (số xuất − đã nhận − đã lập biên bản). */
export const conCho = (d: Pick<CkDoc, 'receipts' | 'lines'>): Record<string, number> => { const x = daXuLy(d); return Object.fromEntries(d.lines.map((l) => [l.lineKey, Math.max(0, Math.round((l.qty - (x.get(l.lineKey) ?? 0)) * 10000) / 10000)])); };

// [2026-12-22 11:37 AM Võ Hoàng] BL-24 — UAT71 (FR71): phiếu dở nhận hàng nhớ phiên bản gốc và số còn chờ lúc lưu; mở lại mà gốc đã đổi thì so sánh, khoá ghi (đóng góp)
/** Phần lưu dở của hộp nhận hàng chuyển kho (bản giữ loại `ck-nhan`). */
export interface NhanHangDo { docId: string; baseRev: string; cho: Record<string, number>; rec: Record<string, number>; note: string; date: string }
export interface DongGocDoi { lineKey: string; sku: string; name: string; choLucLuu: number; choBayGio: number; nhapDo: number }
/** So phiếu dở với phiếu hiện tại: `doi` = phiên bản khác lúc lưu (khoá ghi); `dong` = các dòng có số còn chờ khác lúc lưu. */
export function soSanhNhanHang(luu: Pick<NhanHangDo, 'baseRev' | 'cho' | 'rec'>, cur: CkDoc): { doi: boolean; dong: DongGocDoi[] } {
  if (!cur.rev || cur.rev === luu.baseRev) return { doi: false, dong: [] };
  const bayGio = conCho(cur);
  const dong = cur.lines.filter((l) => (luu.cho[l.lineKey] ?? 0) !== bayGio[l.lineKey])
    .map((l) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name, choLucLuu: luu.cho[l.lineKey] ?? 0, choBayGio: bayGio[l.lineKey] ?? 0, nhapDo: luu.rec[l.lineKey] ?? 0 }));
  return { doi: true, dong };
}
export const statusText = (d: Pick<CkDoc, 'status' | 'short'> & { adjust?: CkAdjust }) => (d.adjust ? (d.adjust.both && !d.adjust.confirmedBy ? 'Điều chỉnh — chờ bên nhận xác nhận' : 'Đang điều chỉnh') : d.status === 'received' && d.short ? 'Nhận thiếu' : STATUS_TEXT[d.status] ?? d.status);
export const statusClass = (d: Pick<CkDoc, 'status' | 'short'> & { adjust?: CkAdjust }) => (d.adjust ? 'badge-warn' : d.status === 'draft' ? 'badge-gray' : d.status === 'shipped' || d.status === 'receiving' ? 'badge-warn' : d.status === 'received' ? (d.short ? 'badge-warn' : 'badge-ok') : 'badge-bad');

const strip = (l: CkLine) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, receivedQty: l.receivedQty, lotNo: l.lotNo || undefined, expDate: l.expDate || undefined, note: l.note || undefined, isGift: l.isGift || undefined, xuatVat: l.xuatVat === false ? false : undefined });
// [2026-12-24 04:56 PM kiennt] BL-04 — nút Duyệt xuất của phiếu nháp chỉ duyệt đúng bản đã ghi: có thay đổi chưa lưu thì khoá (đóng góp)
/** Nội dung trên form khác bản đã ghi (bỏ qua ô trống và nhãn gợi ý lô của giao diện). */
export function coSuaChuaLuu(daGhi: CkDoc, dangSua: CkDoc): boolean {
  const goc = (d: CkDoc) => JSON.stringify([d.docNo, d.docDate, d.fromBranchCode, d.fromWarehouse, d.toBranchCode, d.toWarehouse, d.reasonCode || '', d.note, d.lines.map(strip)]);
  return goc(daGhi) !== goc(dangSua);
}
const body = ({ tachHangKhongXuatVat: _t, ...d }: CkInput) => ({ ...d, reasonCode: d.reasonCode || undefined, lines: d.lines.map(strip) });

// [2026-12-20 11:40 PM Nguyễn Văn Thủy] BL-19 — hành trình phiếu (nét liền sinh ra / nét đứt cùng giao dịch) và việc làm được kèm lý do (đóng góp)
export interface CkBuoc { key: string; loai: 'phieu' | 'xuat' | 'nhan' | 'bien_ban' | 'dieu_chinh' | 'tra' | 'gia_von' | 'cung_nhom'; soCt: string; ngay: string; docKey?: string; ghiChu: string; daHuy?: boolean }
export interface CkNoi { tu: string; den: string; quanHe: 'sinh_ra' | 'cung_giao_dich'; viSao: string }
export interface CkViec { ma: 'nhan' | 'bien_ban' | 'bo_nhan' | 'huy' | 'tinh_gia'; ten: string; duoc: boolean; lyDo?: string; conCho?: number; ngay?: string }
export const ckApi = {
  hanhTrinh: (id: string) => api.get<{ buoc: CkBuoc[]; noi: CkNoi[] }>(`/api/v1/kho/transfers/${id}/hanh-trinh`),
  viec: (id: string) => api.get<CkViec[]>(`/api/v1/kho/transfers/${id}/viec`),
  list: (q: Record<string, string>) => api.get<CkDoc[]>('/api/v1/kho/transfers', q),
  get: (id: string) => api.get<CkDoc>(`/api/v1/kho/transfers/${id}`),
  /** Lập và xuất luôn có hàng không xuất VAT: máy chủ tách và xuất cả hai phiếu trong một lần (BL-04). */
  create: (d: CkInput) => api.post<CkDoc>('/api/v1/kho/transfers', { ...body(d), ...(d.tachHangKhongXuatVat && d.mode === 'ship' ? { tachKhongXuatVat: true } : {}) }),
  update: (id: string, d: CkInput) => api.put<CkDoc>(`/api/v1/kho/transfers/${id}`, body(d)),
  /** BL-24: `expectedRev` = phiên bản phiếu lúc mở / lưu dở hộp nhận; phiếu đã đổi thì máy chủ từ chối (CONFLICT), không ghi gì. */
  receive: (id: string, b: { receivedDate: string; lines: { lineKey: string; receivedQty: number }[]; note: string; expectedRev?: string }) => api.post<CkDoc>(`/api/v1/kho/transfers/${id}/receive`, b),
  goiYBu: (id: string, docDate?: string) => api.post<CkDoc>(`/api/v1/kho/transfers/${id}/goi-y-bu`, docDate ? { docDate } : {}),
  unreceive: (id: string) => api.post<CkDoc>(`/api/v1/kho/transfers/${id}/unreceive`, {}),
  settle: (id: string, b: CkSettleInput) => api.post<CkDoc>(`/api/v1/kho/transfers/${id}/settle`, b),
  reject: (id: string, reason: string) => api.post<CkDoc>(`/api/v1/kho/transfers/${id}/reject`, { reason }),
  cancel: (id: string, reason: string) => api.post<CkDoc>(`/api/v1/kho/transfers/${id}/cancel`, { reason }),
  splitZ: (id: string) => api.post<{ main: CkDoc | null; z: CkDoc }>(`/api/v1/kho/transfers/${id}/split-z`, {}),
  ship: (id: string, receiveNow?: boolean) => api.post<CkDoc>(`/api/v1/kho/transfers/${id}/ship`, receiveNow === undefined ? {} : { receiveNow }),
  adjustConfirm: (id: string) => api.post<CkDoc>(`/api/v1/kho/transfers/${id}/adjust-confirm`, {}),
  adjustApprove: (id: string, einvoiceReplacement?: CkEInvoice) => api.post<CkDoc>(`/api/v1/kho/transfers/${id}/adjust-approve`, einvoiceReplacement ? { einvoiceReplacement } : {}),
  adjustCancel: (id: string) => api.post<CkDoc>(`/api/v1/kho/transfers/${id}/adjust-cancel`, {}),
  einvoice: (id: string, e: CkEInvoice) => api.put<CkDoc>(`/api/v1/kho/transfers/${id}/einvoice`, e),
  stock: (q: { branchCode: string; warehouse?: string; date: string; skus: string[]; exceptId?: string }) =>
    api.get<{ warehouse: string; stock: Record<string, number>; stockZ?: Record<string, number> }>('/api/v1/kho/transfers/stock', { branchCode: q.branchCode, warehouse: q.warehouse ?? '', date: q.date, skus: q.skus.join(','), ...(q.exceptId ? { exceptId: q.exceptId } : {}) }),
  suggest: (q: { branchCode: string; warehouse: string; date: string; items: { sku: string; qty: number }[]; except?: string[] }) =>
    api.get<{ sku: string; qty: number; lots: { lotNo: string; expDate: string | null; purchaseName: string; warehouse: string; available: number; take: number }[]; shortage: number }[]>('/api/v1/lots/suggest', {
      branchCode: q.branchCode, warehouse: q.warehouse, date: q.date, items: q.items.map((x) => `${x.sku}*${x.qty}`).join(','), ...(q.except?.length ? { except: q.except.join(',') } : {}),
    }),
};

/** Đổi sang khuôn phiếu hàng để dùng chung mẫu in (Phiếu chuyển kho A4 / A5, Phiếu xuất kho kiêm vận chuyển nội bộ). */
export const toPrintDoc = (d: CkDoc): TradeDoc => ({
  id: d.id, docType: 'transfer', status: 'approved', docNo: d.docNo, docDate: d.docDate, branchCode: d.fromBranchCode, toBranchCode: d.toBranchCode,
  warehouseCode: d.fromWarehouse, toWarehouseCode: d.toWarehouse, note: d.note,
  lines: d.lines.map((l) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, amountBeforeTax: 0, lotNo: l.lotNo, expDate: l.expDate, receivedQty: d.status === 'received' ? l.receivedQty ?? l.qty : undefined })),
  totals: { beforeTax: 0, tax: 0, total: 0 },
});

let seq = 0;
export const newLineKey = () => `L${Date.now().toString(36)}${(seq++).toString(36)}`;
export const viDate = (d?: string | null) => (d ? d.split('-').reverse().join('/') : '');
export const qtyText = (n?: number | null) => (n === undefined || n === null ? '' : num(n, 4));
