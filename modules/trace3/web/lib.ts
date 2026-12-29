/** Kiểu và tiện ích dùng chung của ba màn Trace 3 (NT-KHO-019). Chỉ gọi API của module `/api/v1/m/trace3/…`. */
// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: kiểu và tiện ích của phần giao diện (đóng góp)
import { useRef } from 'react';

export const M = '/api/v1/m/trace3';
export const P_READ = 'trace3:uid-read', P_CREATE = 'trace3:uid-create', P_SCAN = 'trace3:uid-scan', P_CANCEL = 'trace3:uid-cancel';

export type Scope = 'lot' | 'receipt' | 'item';
export type Status = 'in_stock' | 'out' | 'opened' | 'cancelled';
export type Warehouse = { code: string; name: string; isDefault: boolean };
export type ScopeLine = { itemId: string; sku: string; name: string; baseUnit: string; lotNo: string; expDate: string | null; stock: number; tagged: number; available: number; tracksLot: boolean; units: { unit: string; ratio: number; max: number }[] };
export type Batch = { id: string; scope: Scope; branchCode: string; warehouseCode: string; sku: string; itemName: string; baseUnit: string; lotNo: string; expDate: string | null; receiptDocKey: string | null; receiptDocNo: string | null;
  supplierName: string | null; unit: string; ratio: number; qty: number; baseQty: number; createdByName: string; createdAt: string; printed: number; inStock: number; out: number };
export type Uid = { uidId: string; code: string; status: Status; branchCode: string; warehouseCode: string; sku: string; itemName: string; unit: string; baseUnit: string; ratio: number; remaining: number; scannedQty: number | null; lotNo: string; expDate: string | null;
  batchId: string; receiptDocKey: string | null; receiptDocNo: string | null; supplierName: string | null; printCount: number; createdAt: string; docGone: boolean; doc: { docKey: string; docNo: string; docDate: string; partnerName: string | null } | null; goneDocNo: string | null };
export type UidEvent = { kind: string; at: string; qty: number | null; docKey: string | null; docNo: string | null; partnerName: string | null; reason: string | null; fromWarehouse: string | null; toWarehouse: string | null; voided: 'removed' | 'doc_gone' | null; actorName: string };
export type UidDetail = Uid & { holdings: { branchCode: string; warehouseCode: string; qty: number }[]; history: UidEvent[] };
export type DocRow = { docKey: string; docNo: string; docDate: string; docType: string; partnerName: string | null; branchCode: string; warehouseCode: string; items: number; inQty: number; outQty: number; scanned: number };
export type DocLine = { warehouseCode: string; itemId: string; sku: string; name: string; unit: string; qty: number; direction: 'in' | 'out'; lots: { lotNo: string; expDate: string | null; qty: number }[]; scannedQty: number; scannedUids: number };
export type DocDetail = { docKey: string; docNo: string; docDate: string; docType: string; partnerName: string | null; lines: DocLine[] };
export type LotTrace = { sku: string; itemName: string; baseUnit: string; lotNo: string; uids: number; docs: { docKey: string; docNo: string; docDate: string; docType: string; partnerName: string | null; branchCode: string; qty: number; movedQty: number | null; uids: number }[] };
export type Mismatch = { level: 'item' | 'lot'; branchCode: string; warehouseCode: string; sku: string; itemName: string; baseUnit: string; lotNo: string; expDate: string | null; stock: number; tagged: number; uids: number; excess: number };

type T = (key: string, params?: Record<string, string | number>) => string;
/** Chữ của một mã (loại phiếu, trạng thái…); mã lạ thì hiện chính mã. */
export function labelOf(t: T, group: string, code: string): string {
  const key = `trace3:${group}.${code}`, s = t(key);
  return s === key ? code : s;
}

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const daysAgo = (n: number) => { const d = new Date(`${today()}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
export const monthStart = () => `${today().slice(0, 8)}01`;
export const dateText = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');
const qtyFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });
export const qtyText = (n: number) => qtyFormat.format(n);

/** Trường máy chủ báo sai (`details.field`) để tô ô. */
export const errorField = (err: unknown): string | null => (err as { details?: { field?: string } } | null)?.details?.field ?? null;

/** Một mã cho một ý định tạo: bấm lại cùng nội dung giữ mã cũ (máy chủ trả lần tạo cũ), đổi nội dung thì mã mới. */
export function useRequestId(): (content: string) => string {
  const ref = useRef({ content: '', id: '' });
  return (content) => {
    if (ref.current.content !== content || !ref.current.id) {
      ref.current = { content, id: [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('') };
    }
    return ref.current.id;
  };
}
