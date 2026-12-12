// @bizcity-layer D modules/mua-hang
// [2026-12-13 Nguyễn Văn Thủy] MH22 — HOÁ ĐƠN THAY THẾ / ĐIỀU CHỈNH đưa về đúng phiếu nhập cũ (luồng Nháp ⇄ Ghi sổ / Bỏ ghi sổ) (đóng góp)
/**
 * NCC phát hiện sai (tên hàng, ĐVT, số lượng, đơn giá…) xuất hoá đơn THAY THẾ hoặc ĐIỀU CHỈNH cho hoá đơn gốc. Hoá đơn gốc đã lập phiếu nhập
 * (đã ghi sổ hoặc nháp). Ở đây:
 *   dsHoaDonThayThe  mọi hoá đơn thay thế / điều chỉnh: hoá đơn gốc → phiếu nhập đang giữ hoá đơn gốc → đã đưa vào phiếu chưa (chưa xử lý / đã xử lý)
 *   xuLyThayThe      bấm Xử lý = phiếu đã ghi sổ thì BỎ GHI SỔ (đảo bút toán + tồn), tab Hoá đơn của phiếu: thay thế → thay hoá đơn gốc bằng hoá
 *                    đơn mới; điều chỉnh → thêm hoá đơn điều chỉnh (adjusts = hoá đơn gốc). Ngày hạch toán GIỮ ngày cũ của phiếu, ngày hoá đơn = ngày
 *                    hoá đơn mới. Phiếu ở Nháp: kế toán Sửa theo gợi ý thay đổi (đối soát hoá đơn mới với dòng phiếu) rồi Ghi sổ lại — không tự sửa dòng.
 */
import type { Db } from '../../db/client.js';
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { invoiceKey, invoicesOf, sameInvoice, type DocInvoice, type ReconcileResult } from '@bizcity/mua-hang-domain';
import { getDoc, listDocs, type StoredDoc } from './store.js';
import { loadInvoices, reconcileWith } from './hoa-don.js';
import { logEvents } from './log.js';

type QuanHe = 'thay_the' | 'dieu_chinh';
export interface DongThayThe {
  id: string; label: string; date: string; total: number; partnerCode: string; quanHe: QuanHe;
  goc: { id: string | null; label: string; series: string; no: string; date: string; total: number | null };
  /** Phiếu nhập đang giữ hoá đơn gốc (đã lập từ hoá đơn gốc). */
  phieuGoc: { id: string; docNo: string; docDate: string; status: string }[];
  /** Phiếu nhập đã có hoá đơn mới này. */
  phieuMoi: { id: string; docNo: string; docDate: string; status: string }[];
  /** chua_xu_ly = hoá đơn gốc đã có phiếu, hoá đơn mới chưa vào phiếu nào; da_xu_ly; chua_co_phieu = hoá đơn gốc chưa lập phiếu; chua_ro_goc = không đọc được hoá đơn gốc. */
  trangThai: 'chua_xu_ly' | 'da_xu_ly' | 'chua_co_phieu' | 'chua_ro_goc';
}

const nhan = (series: string, no: string) => (series ? `${series}-${no}` : no);
const quanHeCua = (kind: unknown, tthai: unknown): QuanHe => (String(kind) === '2' || Number(tthai) === 3 ? 'dieu_chinh' : 'thay_the');
const gonPhieu = (d: StoredDoc) => ({ id: d.id, docNo: d.docNo, docDate: d.docDate, status: d.status });
const khop = (d: StoredDoc, inv: { no: string; series: string }) => d.kind === 'receipt' && d.status !== 'cancelled'
  && invoicesOf(d).some((x) => sameInvoice({ no: x.no, series: x.serial }, inv));

/** Mọi hoá đơn thay thế / điều chỉnh (còn hiệu lực) cùng hoá đơn gốc và phiếu nhập liên quan. */
export async function dsHoaDonThayThe(trx: Db, tenantId: string, f: { from?: string; to?: string } = {}): Promise<DongThayThe[]> {
  const invs = (await loadInvoices(trx, tenantId, { from: f.from, to: f.to, status: 'active' }))
    .filter((x) => { const rel = x.data.related as { no?: string } | undefined; const t = Number((x.data.gdt as { tthai?: unknown } | undefined)?.tthai); return Boolean(rel?.no) || t === 2 || t === 3; });
  if (!invs.length) return [];
  const docs = (await listDocs(trx, tenantId, { kind: 'receipt' })).filter((d) => d.status !== 'cancelled');
  const tatCa = await loadInvoices(trx, tenantId, { status: 'active' });
  const out: DongThayThe[] = [];
  for (const x of invs) {
    const rel = (x.data.related ?? {}) as { kind?: string; series?: string; no?: string; date?: string };
    const quanHe = quanHeCua(rel.kind, (x.data.gdt as { tthai?: unknown } | undefined)?.tthai);
    const mst = x.sellerTaxCode.split('-')[0] ?? '';
    const gocInv = rel.no ? tatCa.find((g) => g.id !== x.id && (g.partnerCode === x.partnerCode || (mst && g.sellerTaxCode.split('-')[0] === mst)) && sameInvoice(g, { no: rel.no!, series: rel.series ?? '' })) : undefined;
    const goc = { id: gocInv?.id ?? null, label: rel.no ? nhan(rel.series ?? '', rel.no) : '', series: rel.series ?? '', no: rel.no ?? '', date: gocInv?.date ?? String(rel.date ?? '').slice(0, 10), total: gocInv?.total ?? null };
    const phieuGoc = rel.no ? docs.filter((d) => (d.partnerCode === x.partnerCode || d.partnerCode === gocInv?.partnerCode) && khop(d, { no: rel.no!, series: rel.series ?? '' })) : [];
    const phieuMoi = docs.filter((d) => (d.partnerCode === x.partnerCode) && khop(d, { no: x.no, series: x.series }));
    const trangThai = phieuMoi.length ? 'da_xu_ly' : !rel.no ? 'chua_ro_goc' : phieuGoc.length ? 'chua_xu_ly' : 'chua_co_phieu';
    out.push({ id: String(x.id), label: nhan(x.series, x.no), date: x.date, total: x.total, partnerCode: x.partnerCode, quanHe, goc, phieuGoc: phieuGoc.map(gonPhieu), phieuMoi: phieuMoi.map(gonPhieu), trangThai });
  }
  return out.sort((a, b) => (a.trangThai === 'chua_xu_ly' ? 0 : 1) - (b.trangThai === 'chua_xu_ly' ? 0 : 1) || b.date.localeCompare(a.date));
}

/** Gợi ý thay đổi: đối soát hoá đơn mới với dòng phiếu nhập (SL, đơn giá, thuế, mã chưa nhận diện). Chỉ đọc. */
export async function goiYThayDoi(trx: Db, tenantId: string, invoiceId: string, receiptId: string): Promise<ReconcileResult | null> {
  const inv = (await loadInvoices(trx, tenantId, { id: invoiceId, withLines: true }))[0];
  if (!inv) return null;
  const d = await getDoc(trx, tenantId, receiptId);
  return reconcileWith(trx, tenantId, inv, [{ ...d, status: 'draft' }], []);
}

/**
 * Xử lý hoá đơn thay thế / điều chỉnh vào phiếu nhập: bỏ ghi sổ (nếu đã ghi sổ) + thay / thêm hoá đơn ở tab Hoá đơn; phiếu ở Nháp chờ kế toán sửa và ghi sổ.
 * deps: hàm bỏ ghi sổ và lưu phiếu của service (tránh vòng phụ thuộc).
 */
export async function xuLyThayThe(trx: Db, auth: AuthContext, invoiceId: string, receiptId: string,
  deps: { boGhiSo: (id: string, reason: string) => Promise<StoredDoc>; luu: (doc: StoredDoc, id: string) => Promise<StoredDoc> }): Promise<{ doc: StoredDoc; goiY: ReconcileResult | null; quanHe: QuanHe; goc: string }> {
  const row = (await dsHoaDonThayThe(trx, auth.tenantId)).find((x) => x.id === invoiceId);
  if (!row) throw Errors.notFound('hoá đơn thay thế / điều chỉnh');
  const inv = (await loadInvoices(trx, auth.tenantId, { id: invoiceId }))[0]!;
  let d = await getDoc(trx, auth.tenantId, receiptId);
  if (d.kind !== 'receipt' || d.status === 'cancelled') throw Errors.conflict('Chỉ xử lý vào phiếu nhập mua chưa huỷ');
  const hds = invoicesOf(d);
  const gocTren = hds.find((h) => row.goc.no && sameInvoice({ no: h.no, series: h.serial }, { no: row.goc.no, series: row.goc.series }));
  if (!gocTren) throw Errors.conflict(`Phiếu ${d.docNo} không có hoá đơn gốc ${row.goc.label}`);
  if (hds.some((h) => sameInvoice({ no: h.no, series: h.serial }, inv))) throw Errors.conflict(`Hoá đơn ${row.label} đã có trên phiếu ${d.docNo}`);
  const ten = row.quanHe === 'thay_the' ? 'thay thế' : 'điều chỉnh';
  const lyDo = `Hoá đơn ${ten} ${row.label} (ngày ${row.date.split('-').reverse().join('/')}) cho hoá đơn ${row.goc.label}`;
  if (d.status === 'approved') d = await deps.boGhiSo(receiptId, lyDo);
  const moi: DocInvoice = { no: inv.no, ...(inv.series ? { serial: inv.series } : {}), date: inv.date, total: inv.total, supplierInvoiceId: String(inv.id),
    note: `${row.quanHe === 'thay_the' ? 'Thay thế' : 'Điều chỉnh'} cho HĐ ${invoiceKey(gocTren)}`, by: auth.actorName, at: new Date().toISOString(),
    ...(row.quanHe === 'dieu_chinh' ? { adjusts: invoiceKey(gocTren) } : {}) };
  // Thay thế: hoá đơn mới đứng chỗ hoá đơn gốc (hoá đơn gốc còn trong lịch sử bỏ ghi sổ / lịch sử hoá đơn). Điều chỉnh: giữ gốc, thêm hoá đơn điều chỉnh.
  const invoices = row.quanHe === 'thay_the' ? hds.map((h) => (h === gocTren ? moi : h)) : [...hds, moi];
  // Ngày hạch toán giữ nguyên (docDate của phiếu); ngày hoá đơn theo hoá đơn mới.
  const saved = await deps.luu({ ...d, invoices, invoice: undefined } as StoredDoc, receiptId);
  await logEvents(auth.tenantId, [{ event: 'invoice_replaced', docNo: saved.docNo, user: auth.actorName, data: { quanHe: row.quanHe, invoice: row.label, invoiceDate: row.date, goc: row.goc.label, docDate: saved.docDate } }]);
  return { doc: saved, goiY: await goiYThayDoi(trx, auth.tenantId, invoiceId, receiptId).catch(() => null), quanHe: row.quanHe, goc: row.goc.label }; // nuot-loi: gợi ý chỉ tham khảo, đối soát lỗi vẫn trả phiếu đã xử lý
}
