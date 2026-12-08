/** Gọi API Hoá đơn NCC (MH22) — hợp đồng: docs/api/14-mua-hang.md § Hoá đơn NCC. */
import type { InvoiceLine, ItemAlias, ParsedInvoice, ReconcileResult, SupplierInvoice } from '@bizcity/mua-hang-domain';
import { api } from '@/lib/api';
import { P } from '../du-lieu';

export type InvoiceState = 'chua_nhan_dien' | 'chua_co_phieu' | 'lech' | 'khop' | 'da_huy';
export const STATE_LABEL: Record<InvoiceState, [string, string, string]> = {
  chua_nhan_dien: ['Chưa nhận diện mã', 'badge-bad', 'Còn dòng hàng chưa biết là mã nào bên mình — mở hoá đơn, chọn mã (phần mềm nhớ cho lần sau)'],
  chua_co_phieu: ['Chưa có phiếu nhập', 'badge-info', 'Chưa có phiếu nhập nào ghi số hoá đơn này — bấm "Lập phiếu nhập từ hoá đơn"'],
  lech: ['Lệch phiếu nhập', 'badge-warn', 'Phiếu nhập cùng số hoá đơn lệch số lượng / giá / thuế / tổng tiền'],
  khop: ['Khớp phiếu nhập', 'badge-ok', 'Từng dòng khớp phiếu nhập'],
  da_huy: ['Đã huỷ', 'badge-gray', 'Hoá đơn đã huỷ'],
};
export const SOURCE_LABEL: Record<SupplierInvoice['source'], string> = { manual: 'Nhập thủ công', excel: 'Excel', ai: 'AI đọc PDF / ảnh', api: 'Cơ quan thuế / XML' };
export const MATCH_LABEL: Record<InvoiceLine['matchSource'], string> = { alias: 'Đã học', declared: 'Khai mặt hàng NCC', own_sku: 'NCC ghi mã mình', manual: 'Chọn tay', none: 'Chưa nhận diện' };

// [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — xử lý hoá đơn đầu vào: kiểm tra hợp lệ, phân loại, chứng từ hạch toán, tuỳ chọn lập chứng từ (đóng góp)
export type TrangThaiKiem = 'hop_le' | 'khong_hop_le' | 'can_xem';
export type KetQuaKiem = 'dat' | 'loi' | 'canh_bao' | 'chua_kiem';
export interface NhomKiem { nhom: string; kq: KetQuaKiem; muc: { muc: string; kq: KetQuaKiem; ghiChu?: string }[] }
export type PhanLoai = 'hang' | 'dich_vu';
export interface ChungTuGan { id: string; docType: string; docNo: string; docDate: string; status: string; total: number }
export const KIEM_LABEL: Record<TrangThaiKiem, [string, string]> = { hop_le: ['Hợp lệ', 'badge-ok'], khong_hop_le: ['Không hợp lệ', 'badge-bad'], can_xem: ['Cần xem lại', 'badge-warn'] };
export const PHAN_LOAI_LABEL: Record<PhanLoai, string> = { hang: 'Mua hàng', dich_vu: 'Mua dịch vụ' };
export const LOAI_CHUNG_TU: Record<string, string> = { manual: 'Chứng từ nghiệp vụ khác', payment: 'Phiếu chi', bank_payment: 'Uỷ nhiệm chi', receipt_doc: 'Phiếu nhập' };
export interface TuyChonLapChungTu {
  tenDong: 'hoa_don' | 'danh_muc'; gopHoaDon: 'gop' | 'tach'; gopDong: 'tong' | 'tung_dong'; thue: 'khau_tru' | 'vao_chi_phi'; thueTheo: 'hoa_don' | 'danh_muc';
  tkChiPhi: string; tkCongNo: string; tkThue: string; thanhToan: 'chua' | 'tien_mat' | 'chuyen_khoan'; dienGiai: string; hoiLai: boolean;
}

export interface InvoiceRow extends Omit<SupplierInvoice, 'lines'> {
  lineCount: number; unmatched: number; receipts: { id: string; docNo: string; status: string; docDate: string }[]; state: InvoiceState; issues: string[]; attachments: number;
  pdf?: InvoiceFileRef; xml?: InvoiceFileRef; viewHtml?: InvoiceFileRef;
  kiemTra: TrangThaiKiem; loiKiem: string[]; phanLoai: PhanLoai; chungTu: ChungTuGan[]; hachToan: { by: string; at: string } | null; daLap: boolean;
}
export interface HoaDonAiDoc {
  parsed: ParsedInvoice; nguoiBan: { ten: string; mst: string; diaChi: string }; nguoiMua: { ten: string; mst: string };
  maCqt: string; tienTe: string; hinhThucTt: string; doTinCay: 'cao' | 'trung_binh' | 'thap'; ghiChu: string[]; kkknt: number[];
  chietKhau: { ten: string; tien: number; thueSuat: number | null }[];
}
export interface DeXuatHoaDonAi {
  doc: HoaDonAiDoc; ncc: { code: string; name: string } | null; nccUngVien: { code: string; name: string }[];
  daCo: { id: string; label: string; total: number; source: string; partnerCode: string; lech: string[] } | null;
  nguoiMuaSai: string | null; prepared: Prepared;
}
export type PreparedMst = Prepared & { nccTen: string; nccMoi: { mst: string; ten: string } | null };
export interface KetQuaDocAi { ref: string; bam: string; tuBoNho: boolean; moHinh: string; hoaDon: DeXuatHoaDonAi[] }
export interface InvoiceFileRef { id: string; kind: string; fileName: string; mime: string; size: number }
export interface InvoiceDetail { /** Tên / ĐVT / loại hàng bên mình của mã đã ghép. */ tenMinh?: Record<string, { name: string; unit: string; loai: string }>; /** Gợi ý mục đích từng dòng (máy chủ). */ goiYDong?: { lineNo: number; code: string; why: string; chuaChac?: boolean }[]; /** Mục đích mua vào theo loại hàng của mọi dòng đã ghép (cùng một mục đích), null khi lẫn / chưa ghép. */ mucDichHang?: string | null; /** Chứng từ chi phí gần nhất của cùng NCC (học khoản mục, bộ phận, TK). */ lanTruoc?: { docNo: string; debitAccount: string; costItem: string | null; department: string | null } | null; invoice: SupplierInvoice; receipts: { id: string; docNo: string; status: string; docDate: string; total: number }[]; reconcile: ReconcileResult | null; kiemTra: { trangThai: TrangThaiKiem; nhom: NhomKiem[]; loi: string[] }; chungTu: ChungTuGan[]; phanLoai: { phanLoai: PhanLoai; tuChon: boolean } }
export type Prepared = Omit<SupplierInvoice, 'source' | 'status' | 'note'> & { duplicateOf?: string; warnings: string[] };
export type InvoiceInput = Omit<SupplierInvoice, 'id' | 'status' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt' | 'cancelledBy' | 'cancelledAt' | 'cancelReason'>;
export type IngestStatus = 'saved' | 'duplicate' | 'replaced_or_cancelled' | 'previously_cancelled' | 'wrong_buyer' | 'partner_ambiguous';
export interface IngestResult { status: IngestStatus; message: string; label: string; invoiceId?: string; partnerCode?: string; partnerCreated?: boolean; lines?: number; unmatched?: number; attached: number; warnings: string[] }

/** Bỏ trường chỉ để hiện (gợi ý) trước khi gửi máy chủ. */
const clean = (x: InvoiceInput): InvoiceInput => ({ ...x, lines: x.lines.map(({ candidates: _c, ...l }) => l) });

export const invoiceApi = {
  list: (q: { partnerCode?: string; from?: string; to?: string; status?: string }) => api.get<InvoiceRow[]>(`${P}/invoices`, q),
  latestDate: () => api.get<{ date: string | null }>(`${P}/invoices/latest-date`),
  get: (id: string) => api.get<InvoiceDetail>(`${P}/invoices/${id}`),
  save: (x: InvoiceInput, id?: string) => (id ? api.put<SupplierInvoice>(`${P}/invoices/${id}`, clean(x)) : api.post<SupplierInvoice>(`${P}/invoices`, clean(x))),
  cancel: (id: string, reason: string) => api.post(`${P}/invoices/${id}/cancel`, { reason }),
  prepare: (partnerCode: string, invoices: ParsedInvoice[]) => api.post<Prepared[]>(`${P}/invoices/prepare`, { partnerCode, invoices }),
  import: (invoices: InvoiceInput[]) => api.post<{ saved: { id: string; label: string }[]; skipped: { label: string; reason: string }[] }>(`${P}/invoices/import`, { invoices: invoices.map(clean) }),
  scanConfig: () => api.get<{ configured: boolean; lyDo: string }>(`${P}/invoices/scan/config`),
  // [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — đọc PDF / ảnh hoá đơn bằng AI (Cấu hình AI HT21) → xem lại → ghi / đính tệp (đóng góp)
  // [2026-12-03 07:30 PM Nguyễn Văn Thủy] MH22 — Excel không chọn NCC: tìm / tạo NCC theo MST người bán từng hoá đơn (đóng góp)
  prepareMst: (invoices: ParsedInvoice[]) => api.post<PreparedMst[]>(`${P}/invoices/prepare-mst`, { invoices }),
  importMst: (list: { invoice: InvoiceInput; nccMoi: { mst: string; ten: string } | null }[]) => api.post<{ saved: { id: string; label: string }[]; skipped: { label: string; reason: string }[]; nccTao: string[] }>(`${P}/invoices/import-mst`, { list }),
  aiDoc: (b: { ten: string; mime: string; base64: string; lamLai?: boolean }) => api.post<KetQuaDocAi>(`${P}/invoices/ai/doc`, b),
  aiGhi: (b: { ref: string; bam: string; invoice: InvoiceInput; nccMoi: { ten: string; mst: string; diaChi: string } | null; tep: { ten: string; mime: string; base64: string }; banAiDoc: Record<string, unknown>; suaLai: { truong: string; aiDoc: string; dungLa: string }[] }) =>
    api.post<{ id: string; label: string; partnerCode: string; nccMoi: boolean }>(`${P}/invoices/ai/ghi`, b),
  aiGanTep: (b: { invoiceId: string; ref: string; tep: { ten: string; mime: string; base64: string } }) => api.post<{ id: string; label: string }>(`${P}/invoices/ai/gan-tep`, b),
  ingestXml: (b: { fileName: string; xmlBase64: string; files: { fileName: string; mime: string; kind: 'hoa_don' | 'khac'; dataBase64: string }[] }) => api.post<IngestResult>(`${P}/invoices/ingest-xml`, b),
  aliases: (partnerCode?: string) => api.get<(ItemAlias & { productName: string })[]>(`${P}/invoice-aliases`, { partnerCode }),
  deleteAlias: (id: string) => api.delete(`${P}/invoice-aliases/${id}`),
  mark: (id: string, b: { hachToan?: boolean; phanLoai?: PhanLoai | null }) => api.post(`${P}/invoices/${id}/mark`, b),
  tuyChon: () => api.get<TuyChonLapChungTu>(`${P}/invoices/posting-options`),
  // [2026-12-04 07:45 PM Nguyễn Văn Thủy] HD — mã tạm hàng NCC cho dòng chưa ghép mã (docs/nghiep-vu/39) (đóng góp)
  maTam: (id: string) => api.post<Record<number, string>>(`${P}/invoices/${id}/ma-tam`, {}),
  // [2026-12-07 Nguyễn Văn Thủy] VD — ghép mã các dòng ở màn rà soát (phiếu ghép mã, tạm tự duyệt) (đóng góp)
  ghepDong: (id: string, lines: { lineNo: number; sku: string; unit?: string }[]) => api.post<{ lines: { lineNo: number; sku: string; phieu: string }[] }>(`${P}/invoices/${id}/ghep-dong`, { lines }),
  luuTuyChon: (b: TuyChonLapChungTu) => api.put<TuyChonLapChungTu>(`${P}/invoices/posting-options`, b),
};

/**
 * Dòng + thông tin hoá đơn cho phiếu nhập lập từ hoá đơn NCC (MH11 ?tu-hoa-don, ô "Lấy từ hoá đơn NCC" trên phiếu):
 * giá CHƯA thuế, thuế suất theo hoá đơn, hàng tặng → dòng quà; chỉ lấy dòng đã nhận diện mã (unmatched = số dòng bỏ qua).
 */
/** [2026-12-07 Nguyễn Văn Thủy] VD — `dong`: TK Nợ của từng dòng hoá đơn (mục đích không qua kho) (theo số dòng), chọn ở màn rà soát lập chứng từ (đóng góp) */
export async function receiptPartsFromInvoice(id: string, maTam: Record<number, string> = {}, chon: Partial<Pick<TuyChonLapChungTu, 'tenDong' | 'gopDong' | 'thueTheo'>> = {}, dong: Record<number, { account?: string }> = {}) {
  const { linesFromInvoice } = await import('@bizcity/mua-hang-domain');
  const { purchaseApi } = await import('../du-lieu');
  const { invoice: inv } = await invoiceApi.get(id);
  // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — theo Tuỳ chọn lập chứng từ: tên dòng theo hoá đơn / danh mục; gộp các dòng cùng mã, ĐVT, giá, thuế (đóng góp)
  const tc0 = await invoiceApi.tuyChon().catch(() => null); // nuot-loi: không đọc được tuỳ chọn thì lập phiếu theo mặc định (tên danh mục, từng dòng)
  // Dòng chưa ghép mã có mã tạm hàng NCC: nhập theo mã tạm, ĐVT / tên của NCC.
  const coTam = Object.keys(maTam).length ? { ...inv, lines: inv.lines.map((l) => (!l.sku && maTam[l.lineNo] ? { ...l, sku: maTam[l.lineNo]!, unit: l.nccUnit } : l)) } : inv;
  const tc = tc0 ? { ...tc0, ...chon } : { ...chon };
  let ls = linesFromInvoice(coTam);
  if (tc?.gopDong === 'tong') {
    const m = new Map<string, (typeof ls)[number]>();
    for (const l of ls) {
      // Chỉ gộp dòng giống hệt: cùng mã, tên trên hoá đơn, ĐVT, đơn giá, thuế suất (cùng hàng khác ĐVT vẫn tách dòng).
      const k = [l.sku, l.nccName, l.unit, l.price, l.taxCode, l.gift].join('|');
      const c = m.get(k);
      if (c) { c.qty += l.qty; if (l.discountAmt) c.discountAmt = (c.discountAmt ?? 0) + l.discountAmt; } else m.set(k, { ...l });
    }
    ls = [...m.values()];
  }
  const prods = ls.length ? await purchaseApi.lookupProducts(ls.map((l) => l.sku)) : [];
  const nameOf = new Map(prods.map((p) => [p.sku, p.name]));
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH22 — thuế suất theo danh mục mặt hàng khi tuỳ chọn chọn vậy; mặt hàng chưa khai thuế thì giữ theo hoá đơn (đóng góp)
  const thueDm = new Map(prods.filter((p) => p.taxInCode).map((p) => [p.sku, p.taxInCode!]));
  const thueTheoDm = tc?.thueTheo === 'danh_muc';
  const tenTheoHd = tc?.tenDong === 'hoa_don';
  const t = Date.now();
  // [2026-12-08 08:00 PM Nguyễn Văn Thủy] MH22 — dòng phiếu ↔ dòng hoá đơn: ghép mã ngay trên phiếu nhập (không qua màn rà soát) (đóng góp)
  const dvtHd = new Map(coTam.lines.map((l) => [l.lineNo, l.nccUnit]));
  const lineNoOf: Record<string, number> = Object.fromEntries(ls.map((l, i) => [`hd-${t}-${i + 1}`, l.lineNo]));
  return {
    inv, lineNoOf,
    unmatched: coTam.lines.filter((l) => !l.sku).length,
    invoice: { no: inv.no, serial: inv.series || undefined, date: inv.date, total: inv.total },
    lines: ls.map((l, i) => ({ lineKey: `hd-${t}-${i + 1}`, sku: l.sku, name: (tenTheoHd && l.nccName) || nameOf.get(l.sku) || l.name, unit: l.unit, qty: l.qty, price: l.price, ...(l.discountAmt ? { discountAmt: l.discountAmt } : {}), taxCode: (thueTheoDm && thueDm.get(l.sku)) || l.taxCode, lineType: (l.gift ? 'gift_seller' : 'buy') as 'buy' | 'gift_seller', nccSku: l.nccSku, nccName: l.nccName, ...(dvtHd.get(l.lineNo) ? { nccUnit: dvtHd.get(l.lineNo) } : {}), ...(dong[l.lineNo]?.account ? { account: dong[l.lineNo]!.account } : {}) })),
  };
}
