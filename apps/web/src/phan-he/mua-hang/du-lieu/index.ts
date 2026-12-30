/**
 * DỮ LIỆU PHÂN HỆ MUA HÀNG — gọi API thật (/api/v1/purchase/*, hợp đồng docs/api/14-mua-hang.md). Máy chủ lưu bảng
 * purchase_documents / purchase_policies, duyệt = ghi sổ thật, báo cáo đọc từ sổ. Bộ máy tính dùng chung
 * ('@bizcity/mua-hang-domain') chạy cả ở đây để tổng tiền hiện ngay khi gõ; cảnh báo, hạn mức, giá mua do máy chủ trả.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { num } from '@/lib/format';
import type { Accounts, Check, CreditStatus, DocCalc, Entry, PDoc, Policy, PriceRow, ProductUnit, ShelfLife, SupplierProduct } from '@bizcity/mua-hang-domain';

export interface StoredDoc extends PDoc {
  revision: number;
  links: { docKey: string; docNo: string; eventId: string; role: string }[];
  checks?: (Check & { blocking: boolean })[];
  /** Vết chính sách chốt lúc duyệt (chính sách nào áp, ra bao nhiêu). */
  policyTrace?: { policy: string; kind: string; text: string; amount?: number }[];
  totals: { beforeTax: number; tax: number; total: number };
  /** Công nợ NCC (TK 331) phiếu đã ghi sổ sinh ra: phải trả / đã trả; NCC nợ lại mình (ứng trước, trả hàng…) / đã đối trừ. */
  debt?: { owed: number; owedPaid: number; advance: number; advanceUsed: number };
  /** Trạng thái sổ do máy chủ gộp: none = loại không ghi sổ (đơn đặt). */
  ledger?: 'none' | 'not_sent' | 'pending' | 'posted' | 'error' | 'cancelled';
  /** Đang điều chỉnh phiếu đã ghi sổ: sổ còn theo bản đã duyệt cho tới khi duyệt bản này. */
  adjust?: { reason: string; by: string; at: string; fromRevision: number; fromDocNos: string[] };
  /** Các lần điều chỉnh đã duyệt. */
  adjustments?: { reason: string; by: string; at: string; fromRevision: number; fromDocNos: string[]; approvedBy: string; approvedAt: string; changes: string[] }[];
  /** [2026-12-13 Nguyễn Văn Thủy] MH — các lần Bỏ ghi sổ (đóng góp) */
  boGhiSo?: { reason: string; by: string; at: string; revision: number; docNos: string[]; ban: { docNo: string; docDate: string; totals: { beforeTax: number; tax: number; total: number }; invoices: unknown[]; lines: Record<string, unknown>[] } }[];
  /** [2026-12-13 Nguyễn Văn Thủy] UXMH — đã xoá (mềm): người, giờ (đóng góp) */
  daXoa?: { by: string; at: string };
  /** [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — phiếu điều chỉnh: phiếu trước + phiếu gốc; phiếu bị điều chỉnh: phiếu sau (posted = đã ghi sổ); huỷ (đóng góp) */
  adjustOf?: DieuChinhTruoc;
  adjustedBy?: { id: string; docNo: string; by: string; at: string; posted: boolean; postedAt?: string; docNos?: string[] };
  huy?: { by: string; at: string; reason: string; docNos?: string[] };
  dueDate?: string;
  isDemo: boolean;
  createdByName: string;
  approvedBy: string | null;
  approvedAt: string | null;
  updatedAt?: string;
  /** Người tạo / duyệt: mã tài khoản + nhãn "email đăng nhập (Họ tên)" (danh sách chứng từ). */
  createdBy?: string; createdAt?: string; approvedActor?: string; createdByLabel?: string; approvedByLabel?: string;
}
export interface DieuChinhTruoc { id: string; docNo: string; rootId?: string; rootDocNo?: string; reason: string }
/** Một phiếu trong chuỗi điều chỉnh (phiếu gốc → phiếu cuối). */
export interface DongLichSuDc {
  id: string; docNo: string; docDate: string; kind: string; status: string; trangThai: 'draft' | 'pending_approval' | 'approved' | 'adjusting' | 'adjusted' | 'cancelled'; total: number;
  createdByName: string; createdAt: string; approvedBy: string | null; approvedAt: string | null; truoc?: { id: string; docNo: string }; reason?: string; huy?: { by: string; at: string; reason: string };
  hoaDon: { no: string; serial?: string; date?: string; total?: number; note?: string }[]; soTep: number;
}
export interface Analysis {
  prices: SupplierProduct[];
  units: Record<string, ProductUnit[]>;
  calc: DocCalc; checks: Check[]; credit: CreditStatus[]; entries: Entry[]; blocking: Check[]; prepayment: number;
  refOrder?: StoredDoc; priceHistory: Record<string, (PriceRow & { discountPct?: number })[]>; accounts: Accounts; priceWarnPct?: number;
  /** Phiếu nhập: SL theo các hoá đơn của phiếu (MH22, ĐVT nhỏ nhất theo mã); missing = hoá đơn chưa đối soát được; shared = hoá đơn dùng chung phiếu khác. */
  invoiceQty?: { bySku: Record<string, number>; invoices: string[]; missing: string[]; shared: string[]; grossBySku?: Record<string, number> };
  /** Chính sách chưa đủ điều kiện kích hoạt trên phiếu này (docs/nghiep-vu/29). */
  blockedPolicies?: { code: string; name: string; reasons: string[]; wouldApply?: boolean }[];
  /** [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Xuất VAT mặc định của dòng chưa chọn (lineKey → có tích) — kế thừa đơn đặt / chính sách mua / ô Khai thuế (đóng góp) */
  xuatVatMacDinh?: Record<string, boolean>;
}
export interface LogRow { ts: string; event: string; docNo: string; user: string; data: Record<string, unknown> }
/** units: ĐVT của các mã trên đơn đặt (tỉ lệ về ĐVT nhỏ nhất). */
/** Phiếu nhập mua NGOÀI ĐƠN (không theo đơn đặt nào) — ngoại lệ được phép, lọc / rà soát riêng. */
export const nhapNgoaiDon = (d: { kind: string; refIds?: string[]; lines: { lineType: string }[] }) => d.kind === 'receipt' && !(d.refIds ?? []).length && d.lines.some((l) => l.lineType === 'buy');

export interface MhData { docs: StoredDoc[]; policies: Policy[]; units: Record<string, ProductUnit[]> }

export const P = '/api/v1/purchase';
/** Ngày hôm nay theo giờ máy (không theo UTC — trước 7 giờ sáng UTC còn là hôm qua). */
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const monthStart = () => `${today().slice(0, 8)}01`;
/** Thuế suất GTGT đầu vào hiển thị cho người dùng (mã thuế → nhãn). */
/** Thuế suất trên dòng phiếu mua: KCT = hàng không chịu thuế GTGT (V13K); KKKN = không kê khai (quà / hàng không hoá đơn). */
// [2026-11-19 kiennt] NT-DM-012 — nhãn 6 loại thuế cố định + mã cũ (chỉ để hiện chứng từ cũ) (đóng góp)
export const TAX_LABEL: Record<string, string> = { KCT: 'KCT (không chịu thuế)', '0': '0%', '5': '5%', '8': '8%', '10': '10%', KKKN: 'Không kê khai', V00: '0%', V05: '5%', V08: '8%', V10: '10%', V13K: 'KCT (không chịu thuế)' };

/** Lựa chọn gần nhất của người dùng (chi nhánh, NCC, loại đơn giá) để phiếu mới điền sẵn; chỉ là tiện ích, mất cũng không sao. */
export interface LastUsed { branchCode?: string; partnerCode?: string; priceIncludesVat?: boolean }
export const lastUsed = {
  get(): LastUsed { try { return JSON.parse(localStorage.getItem('mh-last') ?? '{}') as LastUsed; } catch { return {}; } },
  set(p: LastUsed) { try { localStorage.setItem('mh-last', JSON.stringify({ ...lastUsed.get(), ...p })); } catch { /* trình duyệt chặn lưu */ } },
};

/** Nhãn hàng để gợi ý: danh mục nhãn + nhãn đã dùng ở chính sách. */
export function useBrands(policies: Policy[] = []) {
  const q = useQuery({ queryKey: ['item-classes', 'brand'], queryFn: () => api.get<{ code: string; name: string }[]>('/api/v1/item-classes/brand'), staleTime: 300_000 });
  const map = new Map((q.data ?? []).map((b) => [b.code, b.name]));
  for (const p of policies) if (p.scope.brandCode && !map.has(p.scope.brandCode)) map.set(p.scope.brandCode, p.scope.brandCode);
  return [...map].map(([code, name]) => ({ code, name }));
}
/**
 * Các nhãn NCC đang bán — suy từ mặt hàng NCC bán / đã nhập (nhãn khai ở danh mục mặt hàng, không khai riêng ở NCC).
 * Dùng gợi ý nhãn khi lập chính sách cho NCC và hiện ở hồ sơ NCC.
 */
export function useSupplierBrands(code: string | undefined) {
  const q = useQuery({ queryKey: ['mua-hang', 'ncc-brands', code], enabled: Boolean(code), staleTime: 60_000,
    queryFn: () => api.get<{ brandCode: string; name: string; skus: number }[]>(`${P}/suppliers/${encodeURIComponent(code!)}/brands`) });
  return q.data ?? [];
}
// [2026-12-27 06:28 PM Võ Hoàng] PHASE-047 — VFER-017 lát 3: tiền tròn đồng theo ngôn ngữ đang chọn (`num` của lib/format); `docVnd` đọc lại ô đang hiện bằng `vnd` (đóng góp)
export const vnd = (n: number | undefined | null) => (n ? num(Math.round(n), 0) : '0');
/**
 * Đọc lại ô tiền đang hiện bằng `vnd` (tròn đồng) theo ngôn ngữ đang chọn: bỏ dấu nhóm nghìn (vi `.`, en `,`), dấu thập phân
 * của ngôn ngữ đó vẫn đọc rồi làm tròn đồng. Ô tự định dạng lại sau mỗi phím nên "1.2345" (gõ thêm chữ số vào "1.234") là 12345.
 * Trống / không phải số → 0.
 */
export const docVnd = (s: string): number => {
  const chamThapPhan = num(1.5, 1).includes('.');
  const t = (chamThapPhan ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.')).replace(/[^\d.-]/g, '');
  const n = Number(t);
  return t && Number.isFinite(n) ? Math.round(n) : 0;
};

export const KIND_LABEL: Record<PDoc['kind'], string> = {
  order: 'Đơn đặt hàng', receipt: 'Mua hàng', return: 'Trả lại hàng mua', exchange: 'Đổi hàng mua', gift_in: 'Nhận hàng khuyến mại ngoài hợp đồng', gift_out: 'Xuất hàng khuyến mại',
  cost: 'Mua dịch vụ', rebate: 'Giảm giá hàng mua', prepayment: 'Ứng trước cho nhà cung cấp', payment: 'Trả tiền nhà cung cấp',
};
// [2026-12-13 Nguyễn Văn Thủy] MH — luồng Nháp ⇄ Ghi sổ: phiếu ghi sổ hiện "Đã ghi sổ" (đơn đặt không ghi sổ: form tự hiện "Đã duyệt") (đóng góp)
export const STATUS_LABEL: Record<PDoc['status'], string> = { draft: 'Nháp', pending_approval: 'Chờ duyệt', approved: 'Đã ghi sổ', cancelled: 'Đã huỷ' };
/** Tồn một mã × kho của chi nhánh phiếu khi ghi sổ (POST /purchase/ton-sau-ghi). */
export interface DongTon { sku: string; name: string; unit: string; warehouseCode: string; truoc: number; phieu: number; sau: number; thapNhat: number; ngayThapNhat: string; am: boolean }
export const GOODS_KINDS: PDoc['kind'][] = ['order', 'receipt', 'return', 'exchange', 'gift_in', 'gift_out'];
export const GIFT_SOURCE: Record<string, string> = { ncc_program: 'NCC tặng theo chương trình', ncc_extra: 'NCC tặng ngoài hợp đồng', self_buy: 'Đơn vị tự mua', promo_consumer: 'KM người tiêu dùng (kèm HĐ mua)' };

/** Chứng từ + chính sách (mọi màn dùng chung, nạp lại sau mỗi lần ghi). */
export function useMuaHang() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['mua-hang', 'all'],
    queryFn: async (): Promise<MhData> => {
      const [docs, policies] = await Promise.all([api.get<StoredDoc[]>(`${P}/documents`), api.get<Policy[]>(`${P}/policies`)]);
      // ĐVT của mọi mã trên đơn đặt: tiến độ đơn ↔ phiếu nhập so theo ĐVT nhỏ nhất (đặt Thùng, nhận Hộp vẫn trừ đúng).
      const skus = [...new Set(docs.filter((d) => d.kind === 'order' && d.status !== 'cancelled').flatMap((d) => d.lines.map((l) => l.sku)).filter(Boolean))];
      const units = skus.length ? await api.post<Record<string, ProductUnit[]>>(`${P}/units`, { skus }) : {};
      return { docs, policies, units };
    },
  });
  return { ...q, refresh: () => qc.invalidateQueries({ queryKey: ['mua-hang'] }) };
}

/** Tên chi nhánh đã tải (useNames ghi vào) — cho hàm thuần như câu tóm tắt chính sách (ruleText) hiện tên thay mã. */
export const tenChiNhanh = new Map<string, string>();

/** Tên đối tượng / chi nhánh để hiện trong bảng (danh mục thật). */
export function useNames() {
  // NCC là doanh nghiệp: tên / địa chỉ trên hoá đơn = khối công ty (chưa có thì tên / địa chỉ chung) — phiếu mua lấy đúng bộ này.
  const partners = useQuery({ queryKey: ['mua-hang', 'partners'], staleTime: 300_000, queryFn: async () => (await api.get<{ code: string; name: string; companyName?: string; taxCode?: string | null; address?: string | null; companyAddress?: string; phone?: string | null }[]>('/api/v1/partners', { pageSize: 5000, status: 'all' }))
    .map((p) => ({ ...p, name: p.companyName || p.name, address: p.companyAddress || p.address })) });
  const branches = useQuery({ queryKey: ['mua-hang', 'branches'], queryFn: () => api.get<{ code: string; name: string }[]>('/api/v1/branches'), staleTime: 300_000 });
  for (const b of branches.data ?? []) tenChiNhanh.set(b.code, b.name);
  return {
    partnerName: (c: string) => partners.data?.find((x) => x.code === c)?.name ?? c,
    partner: (c: string) => partners.data?.find((x) => x.code === c),
    branchName: (c: string) => branches.data?.find((x) => x.code === c)?.name ?? c,
    branches: branches.data ?? [],
  };
}

export const purchaseApi = {
  analyze: (d: PDoc) => api.post<Analysis>(`${P}/analyze`, d),
  get: (id: string) => api.get<{ doc: StoredDoc; analysis: Analysis }>(`${P}/documents/${id}`),
  save: (d: PDoc) => (d.id && !d.id.startsWith('new-') ? api.put<StoredDoc>(`${P}/documents/${d.id}`, d) : api.post<StoredDoc>(`${P}/documents`, { ...d, id: undefined })),
  submit: (id: string) => api.post<StoredDoc>(`${P}/documents/${id}/submit`),
  /** [2026-12-12 02:00 PM Nguyễn Văn Thủy] TACHZ — tách hàng không xuất VAT sang phiếu số + "Z"; main = null khi mọi dòng đều không xuất VAT (đóng góp) */
  splitZ: (id: string) => api.post<{ main: StoredDoc | null; z: StoredDoc }>(`${P}/documents/${id}/split-z`),
  approve: (id: string) => api.post<StoredDoc>(`${P}/documents/${id}/approve`),
  override: (id: string, reason: string) => api.post<StoredDoc>(`${P}/documents/${id}/override`, { reason }),
  /** Rà soát phiếu nhập ngoài đơn đã duyệt. */
  reviewOutside: (id: string, note: string) => api.post<StoredDoc>(`${P}/documents/${id}/review-outside`, { note }),
  unapprove: (id: string, reason?: string) => api.post<StoredDoc>(`${P}/documents/${id}/unapprove`, reason ? { reason } : {}),
  /** [2026-12-13 Nguyễn Văn Thủy] UXMH — xoá mềm phiếu chưa ghi sổ (đóng góp) */
  xoa: (id: string) => api.post<StoredDoc>(`${P}/documents/${id}/xoa`),
  /** [2026-12-13 Nguyễn Văn Thủy] MH — tồn trước / sau khi ghi sổ (kho của chi nhánh phiếu) (đóng góp) */
  tonSauGhi: (d: PDoc) => api.post<{ branchCode: string; rows: DongTon[] }>(`${P}/ton-sau-ghi`, d),
  /** Lập bản điều chỉnh cho phiếu đã ghi sổ (sổ giữ bản cũ tới khi duyệt bản điều chỉnh). */
  adjust: (id: string, reason: string) => api.post<StoredDoc>(`${P}/documents/${id}/adjust`, { reason }),
  adjustCancel: (id: string) => api.post<StoredDoc>(`${P}/documents/${id}/adjust-cancel`),
  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — đánh dấu lại ô Hoá đơn phiếu nhập (Z ↔ đã nhận hoá đơn / bảng kê): số cấp lại đúng dải (đóng góp)
  markInvoice: (id: string, mode: 'with_goods' | 'later' | 'list' | 'none', receivedDate?: string) => api.post<StoredDoc>(`${P}/documents/${id}/mark-invoice`, { mode, ...(receivedDate ? { receivedDate } : {}) }),
  /** [2026-12-30 10:52 AM Nguyễn Văn Thủy] VFER-D1 — sửa ghi chú (được cả khi đã ghi sổ) (đóng góp) */
  ghiChu: (id: string, note: string) => api.post<StoredDoc>(`${P}/documents/${id}/ghi-chu`, { note }),
  /** Lệnh cũ: nay làm như Xoá (chỉ chứng từ chưa duyệt cuối). */
  cancel: (id: string, reason?: string) => api.post<StoredDoc>(`${P}/documents/${id}/cancel`, reason ? { reason } : {}),
  /** [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — lịch sử điều chỉnh (phiếu gốc → phiếu cuối) (đóng góp) */
  lichSuDieuChinh: (id: string) => api.get<{ rootId: string; rows: DongLichSuDc[] }>(`${P}/documents/${id}/lich-su-dieu-chinh`),
  deletePolicy: (id: string) => api.delete(`${P}/policies/${id}`),
  deleteSupplierProduct: (id: string) => api.delete(`${P}/supplier-products/${id}`),
  savePolicy: (p: Policy) => (p.id && !p.id.startsWith('new-') ? api.put<{ id: string }>(`${P}/policies/${p.id}`, p) : api.post<{ id: string }>(`${P}/policies`, p)),
  // [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — vòng đời chính sách: duyệt / bỏ duyệt / ngừng / áp lại (đóng góp)
  policyComment: (id: string, text: string) => api.post<{ ok: boolean }>(`${P}/policies/${id}/comment`, { text }),
  policyLifecycle: (id: string, action: 'submit' | 'recall' | 'reject' | 'approve' | 'unapprove' | 'stop' | 'resume', o: { effectiveFrom?: string; reason?: string } = {}) => api.post<Policy>(`${P}/policies/${id}/lifecycle`, { action, ...o }),
  transferLimit: (id: string, b: { from: string; to: string; amount: number }) => api.post(`${P}/policies/${id}/transfer-limit`, b),
  seedDemo: (password: string, reset = false) => api.post<{ documents: number; errors: { docNo: string; error?: string }[]; skipped?: { docNo: string; error?: string }[]; report: { docNo: string; status: string; error?: string }[] }>(`${P}/demo/seed`, { password, reset }),
  demoWarehouses: (password: string) => api.post<{ created: string[]; branches: string[] }>(`${P}/demo/warehouses`, { password }),
  clearDemo: (password: string) => api.post<{ documents: number }>(`${P}/demo/clear`, { password }),
  suppliers: (scope: 'active' | 'all') => api.get<SupplierRow[]>(`${P}/suppliers`, { scope }),
  supplier: (code: string) => api.get<SupplierProfile>(`${P}/suppliers/${encodeURIComponent(code)}`),
  attachments: (ownerType: OwnerType, ownerId: string) => api.get<{ files: Attachment[]; kinds: Record<string, string> }>(`${P}/attachments`, { ownerType, ownerId }),
  addAttachment: (b: { ownerType: OwnerType; ownerId: string; kind: string; fileName: string; mime: string; dataBase64: string; note?: string }) => api.post<{ id: string }>(`${P}/attachments`, b),
  deleteAttachment: (id: string) => api.delete(`${P}/attachments/${id}`),
  lookupProducts: (skus: string[]) => api.post<{ sku: string; name: string; unit: string; taxInCode: string | null; brandCode: string | null; shelfLife?: ShelfLife | null }[]>(`${P}/products-lookup`, { skus }),
  /** Mặt hàng & giá mua của NCC (kèm ĐVT các mã): theo NCC (withGeneral = cả giá chung) hoặc theo mã. */
  supplierProducts: (q: { partnerCode?: string; sku?: string; withGeneral?: boolean; all?: boolean }) => api.get<{ rows: SupplierProduct[]; units: Record<string, ProductUnit[]> }>(`${P}/supplier-products`, q),
  /** Giá vốn theo ĐVT nhỏ nhất: bình quân tháng gần nhất + tạm tính theo tồn hiện tại. */
  productCost: (sku: string) => api.get<{ monthly: { period: string; unitCost: number } | null; current: { qty: number; value: number; unitCost: number } | null }>(`${P}/product-cost/${encodeURIComponent(sku)}`),
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ2 tài liệu 30: type 'all' = mọi loại hợp đồng (Danh mục › Hợp đồng); không truyền = hợp đồng mua (đóng góp)
  contracts: (partnerCode?: string, type?: string) => api.get<ContractRow[]>(`${P}/contracts`, { ...(partnerCode ? { partnerCode } : {}), ...(type ? { type } : {}) }),
  contract: (code: string) => api.get<ContractDetail>(`${P}/contracts/detail`, { code }),
  saveContract: (code: string, isNew: boolean, contract: ContractInput) => api.put<{ code: string }>(`${P}/contracts`, { code, isNew, contract }),
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ3 tài liệu 30: Gửi duyệt · Duyệt · Từ chối · Huỷ hợp đồng (đóng góp)
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6: hồ sơ mua hàng phát sinh của NCC trong năm (tự lập lần đầu) (đóng góp)
  retailRecord: (partnerCode: string, docDate: string, branchCode = '') => api.post<{ code: string; created: boolean; status: string }>(`${P}/contracts/retail`, { partnerCode, docDate, branchCode }),
  contractAction: (code: string, act: 'submit' | 'approve' | 'reject' | 'cancel', reason = '') => api.post<{ code: string; to: string; khau?: string }>(`${P}/contracts/${act}`, { code, reason }),
  contractDebts: (q: { from: string; to: string; partnerCode?: string; contractCode?: string; detail?: boolean }) => api.get<{ rows: ContractDebtRow[]; lines: ContractDebtLine[] }>(`${P}/contract-debts`, { ...q, detail: q.detail ? 1 : undefined }),
  units: (skus: string[]) => api.get<Record<string, ProductUnit[]>>(`${P}/units`, { skus: skus.join(',') }),
  saveSupplierProducts: (rows: Partial<SupplierProduct>[]) => api.post<{ added: number; updated: number }>(`${P}/supplier-products`, { rows }),
  history: (q: { docNo?: string; partnerCode?: string; event?: string; sku?: string; contractCode?: string }) => api.get<LogRow[]>(`${P}/logs`, q),
  openAttachment: (a: Attachment) => api.download(`${P}/attachments/${a.id}/file`, {}, a.fileName),
  attachmentBlob: (a: Attachment) => api.blob(`${P}/attachments/${a.id}/file`),
};

export type OwnerType = 'partner' | 'document' | 'policy' | 'invoice' | 'contract';

// [2026-11-18 12:00 AM Nguyễn Văn Thủy] Hợp đồng mua hàng (Danh mục hợp đồng, 0163) (đóng góp)
export type ContractStatus = 'draft' | 'pending' | 'active' | 'liquidated' | 'cancelled';
export const CONTRACT_STATUS_LABEL: Record<ContractStatus, string> = { draft: 'Nháp', pending: 'Chờ duyệt', active: 'Đang hiệu lực', liquidated: 'Đã thanh lý', cancelled: 'Đã huỷ' };
export interface ContractRow {
  appApproved: number; appPending: number; appScope: number;
  /** Loại hợp đồng (mã khoá ở Danh mục › Loại hợp đồng). */
  type: string;
  submittedBy: string; submittedAt: string | null; approvedBy: string; approvedAt: string | null; rejectReason: string; cancelReason: string;
  signingUnit: string; owner: string; valueMode: 'estimate' | 'cap'; otherTerms: { title: string; content: string }[]; returnPct: number | null; returnDays: number | null; returnDateMin: number | null; returnDateMax: number | null; returnBrandPct: Record<string, number>; returnQtyPct: number | null;
  deposit: number | null; branchCreditMax: number | null; txLimit: number | null; autoRenew: boolean; renewNoticeDays: number | null; custom: Record<string, string>;
  /** [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — kế hoạch giá trị: '' chia đều theo tháng, 'month' tháng có sửa tay, 'quarter' theo quý; kỳ sửa tay (đóng góp) */
  planMode?: '' | 'month' | 'quarter'; planValues?: Record<string, number>;
  code: string; name: string; partnerCode: string; partnerName: string; signedDate: string | null; startDate: string | null; endDate: string | null;
  status: ContractStatus; statusText: string;
  /** Mã tình trạng tại ngày xem (máy chủ gửi từ S047-19); đọc qua `tinhTrangHd` để dữ liệu cũ thiếu mã vẫn đúng. */
  statusKey?: ContractStatusKey; branchCodes: string[]; brandCodes: string[]; skus: string[]; value: number | null; paymentTermDays: number | null;
  /** Giá ghi trên văn bản hợp đồng gồm thuế (chỉ để nhập / đối chiếu); giá trị + bảng giá lưu chưa thuế. */
  pricesIncludeVat: boolean; vatRate: number | null;
  note: string; createdBy: string; createdAt: string | null; updatedAt: string | null; updatedBy: string; prices: number; policies: number; documents: number; debt: number; purchased: number; pricedItems: number;
  signerSeller: string; signerBuyer: string; deliveryPlace: string; freightBy: string; returnTerms: string;
  penaltyPct: number | null; lateInterestPct: number | null; liquidatedDate: string | null; liquidationNote: string;
}
// [2026-12-22 04:08 PM Võ Hoàng] S047-19 — lát B: tình trạng hợp đồng theo mã; thiếu `statusKey` (bản máy chủ cũ) thì tính lại từ trạng thái + ngày kết thúc như máy chủ, không đọc chữ (đóng góp)
export type ContractStatusKey = 'draft' | 'pending' | 'cancelled' | 'liquidated' | 'expired' | 'active';
/** Mã tình trạng của hợp đồng: `statusKey` máy chủ gửi, thiếu thì tính như `statusKey()` của apps/api/src/phan-he/mua-hang/hop-dong.ts. */
export function tinhTrangHd(c: Pick<ContractRow, 'status' | 'endDate' | 'statusKey'>, homNay: string = today()): ContractStatusKey {
  if (c.statusKey) return c.statusKey;
  if (c.status === 'draft' || c.status === 'pending' || c.status === 'cancelled' || c.status === 'liquidated') return c.status;
  return c.endDate && c.endDate < homNay ? 'expired' : 'active';
}
/** Lớp nhãn tình trạng hợp đồng (MH11 › Hợp đồng). */
export const lopBadgeHd = (k: ContractStatusKey) => (k === 'active' ? 'badge-ok' : k === 'expired' || k === 'pending' ? 'badge-warn' : k === 'cancelled' ? 'badge-bad' : 'badge-gray');
export type ContractInput = Pick<ContractRow, 'type' | 'name' | 'partnerCode' | 'status' | 'branchCodes' | 'brandCodes' | 'skus' | 'note' | 'signerSeller' | 'signerBuyer' | 'deliveryPlace' | 'returnTerms' | 'liquidationNote'
  | 'signingUnit' | 'owner' | 'valueMode' | 'otherTerms' | 'autoRenew' | 'custom' | 'planMode' | 'planValues'> & {
  returnPct?: number | null; returnDays?: number | null; returnDateMin?: number | null; returnDateMax?: number | null; returnBrandPct?: Record<string, number>; returnQtyPct?: number | null; deposit?: number | null; branchCreditMax?: number | null; txLimit?: number | null; renewNoticeDays?: number | null;
  signedDate?: string | null; startDate?: string | null; endDate?: string | null; value?: number | null; paymentTermDays?: number | null; pricesIncludeVat?: boolean; vatRate?: number | null;
  freightBy: '' | 'seller' | 'buyer'; penaltyPct?: number | null; lateInterestPct?: number | null; liquidatedDate?: string | null;
  /** JSON nhận diện từ bản scan (tài liệu 32). */ aiScan?: { id: string; luc: string; ketQua: Record<string, unknown> } | null;
};
export interface ContractDetail { contract: ContractRow; aiScan?: { id: string; luc: string; ketQua: Record<string, unknown> } | null; aiPhuLuc?: import('@/lib/ai').VanBanGan[]; items: { sku: string; name: string; brandCode: string }[]; prices: (SupplierProduct & { name: string })[]; policies: Policy[]; documents: StoredDoc[] }
export interface ContractDebtRow { contractCode: string; contractName: string; partnerCode: string; partnerName: string; openDebit: number; openCredit: number; debit: number; credit: number; closeDebit: number; closeCredit: number }
export interface ContractDebtLine { contractCode: string; contractName: string; partnerCode: string; partnerName: string; date: string; docNo: string; docType: string; description: string; account: string; debit: number; credit: number; balance: number }
/** Hợp đồng gợi ý cho phiếu: đang hiệu lực ở ngày phiếu, áp cho chi nhánh của phiếu (không chọn chi nhánh = mọi chi nhánh). */
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6: ưu tiên hợp đồng khung, hồ sơ mua hàng phát sinh chỉ khi không có (đóng góp)
export const contractFor = (list: ContractRow[], date: string, branch: string) => [...list].sort((a, b) => Number(a.type === 'retail') - Number(b.type === 'retail')).find((c) => c.status === 'active' && (!c.startDate || c.startDate <= date) && (!c.endDate || c.endDate >= date) && (!c.branchCodes.length || c.branchCodes.includes(branch)));
export interface Attachment { id: string; kind: string; kindLabel: string; fileName: string; mime: string; size: number; note: string; uploadedBy: string; createdAt: string }
export interface SupplierRow {
  createdBy?: string; createdAt?: string | null;
  code: string; name: string; taxCode: string | null; groupCode: string | null; phone: string | null; address: string | null; isActive: boolean;
  debt: number; overdue: number; dueSoon: number; /** Ứng / trả trước NCC chưa đối trừ (đã trừ trong debt). */ advance: number; creditLimit: number | null; creditUsed: number; creditPolicy?: string;
  term: string; policies: number; items: number; contractTo?: string; contractNo?: string; lastReceipt?: string; monthPurchase: number; documents: number; attachments: number; openOrders: number;
  /** Cha – con: đơn vị cha, gốc nhóm; creditPool = đơn vị mẹ khai hạn mức dùng chung cả nhóm. */
  parentCode?: string | null; rootCode?: string; creditPool?: string;
}
export interface SupplierProfile {
  partner: { code: string; name: string; taxCode: string | null; address: string | null; phone: string | null; email: string | null; contactName: string; bankAccount: string; bankName: string; groupCode: string | null; kind: string; isActive: boolean };
  summary?: SupplierRow; credit?: CreditStatus; months: { month: string; amount: number }[]; logs: LogRow[];
}

export const toJsonl = (rows: LogRow[]) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
