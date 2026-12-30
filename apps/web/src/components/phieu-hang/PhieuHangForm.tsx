// [2026-11-02 04:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — S020-21b: dải cảnh báo kiểm chuẩn theo ngày phiếu (chỉ thông tin, không chặn Ghi).
/**
 * Form một phiếu hàng hoá (bán hàng, hàng bán trả lại, mua hàng, trả hàng nhà cung cấp, chuyển kho) — xem lib/tradeDocs.ts.
 *   Đầu phiếu: số phiếu (để trống = tự cấp), ngày, chi nhánh + KHO (chuyển kho: chi nhánh / kho xuất → nhận, cùng chi nhánh thì
 *   khác kho), đối tượng, hoá đơn, phiếu gốc. Mọi dòng đi theo kho ở đầu phiếu (cột Kho chỉ để xem).
 *   Dòng hàng: chọn mã hàng → tự điền tên, ĐVT, đơn giá trước thuế (bán: từ bảng giá công ty đã gồm thuế), loại thuế
 *   của mặt hàng; tiền tự tính.
 *   Thu tiền (bán / trả lại): các khoản theo hình thức thanh toán; để trống = ghi công nợ.
 *   Phiếu bán / trả (module phieu-ban, NT-BH-015 bước 2): đơn giá theo bảng giá CỦA CỬA HÀNG (như máy bán); dòng bán vượt tồn
 *   theo sổ của kho đã chọn hiện cảnh báo "tồn sổ còn X" (không chặn — giá vốn tính cuối tháng).
 *   Phiếu bán: khối Khuyến mại — Core tính như máy bán (POST /api/v1/policies/evaluate: chương trình BH12 + khuyến mại BH18 đang
 *   chạy ở cửa hàng tại ngày phiếu); người lập bỏ chọn được từng chương trình; tiền giảm gồm thuế quy về chiết khấu trước thuế.
 * Danh mục (mặt hàng, đối tượng, chi nhánh, hình thức thanh toán) đọc từ API thật; chỉ phần LƯU phiếu theo nguồn dữ liệu.
 * Giao diện (NT-BH-036): cùng mẫu phiếu mua — khung KhungPhieu (một nút Hướng dẫn ở tiêu đề), khối đầu phiếu thu gọn được,
 *   thẻ Hàng hoá / Thu tiền / Hoá đơn, cột phải "Trợ lý bán hàng" (Kiểm tra · Khuyến mại & voucher · Tổng tiền), chân Ghi / Thoát.
 *   Chỉ đổi chỗ đặt và kiểu hiện; lệnh gọi API, dữ liệu gửi đi, điều kiện chặn Ghi giữ nguyên.
 */
// [2026-11-21 Võ Hoàng] NGHIEM-THU — NT-BH-036: phiếu bán / trả bán cùng mẫu phiếu mua — chỉ giao diện, nghiệp vụ giữ nguyên (đóng góp)
import { DinhKhoanTheoKhoa } from '@/features/documents/DinhKhoanChungTu';
import { useT } from '@bizcity/web-shell/i18n';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { KIND_INFO, TAX_RATES, thueMacDinh, applyPromo, clearPromo, promoLines, recompute, type PromoGiftInfo, type PromoResult, type TradeDoc, type TradeLine } from '@/lib/tradeDocs';
import { CanhBao, Field, NumInput } from '@/components/ui';
import { ChonThue } from '@/lib/thueGtgt';
import { roundPrice } from '@/lib/format';
import { BranchPicker } from '@/components/filters';
import { AccountPicker, ItemPicker, ListPicker, PartnerPicker } from '@/components/pickers';
import { PrintButton } from '@/components/print';
// [2026-12-22 07:47 PM Võ Hoàng] S047-49 — khung chứng từ chung (bố cục MH11) + chân ChanChungTu + cột TK chỉ hiển thị (đóng góp)
import { ChungTuDuoiLuoi, ChungTuFieldGroup, ChungTuHeader, ChungTuOptions, ChungTuSummary, ChungTuTabs, KhungChungTu, OTaiKhoan, TuyChon, TuyChonNhom, moTroLy, useHienTaiKhoan, type TheChungTu } from '@/components/chung-tu/KhungChungTu';
import { ChanChungTu, trangThaiCua } from '@/components/chung-tu/ChanChungTu';
import { NutTrinhDuyet, type NguonTrinhDuyet } from '@/components/khung/TrinhDuyet'; // [2026-12-30 01:55 PM Nguyễn Văn Thủy] VONG-DOI (đóng góp)
import { thongBao } from '@/components/khung/HopXacNhan';
import { laMaZ } from '@ketoan/contracts';
import { Bot } from 'lucide-react';
import { useTaiKhoanDong } from './taiKhoanDong';
import { TRADE_TEMPLATES } from './printTemplates';
import { ChonKho, khoCodeOf, khoLabel, useKho } from './ChonKho';
import { DocumentGateBanner, useDocumentGate } from '@/components/PostingGate';
// [2026-11-26 08:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-045 / 046 / 047: Duyệt trong phiếu, trả theo phiếu gốc, đủ cột dòng hàng (đóng góp)
import { ChonPhieuGoc, returnSources, type PickedReturn } from './ChonPhieuGoc';
import { NgayInput } from '@/components/NgayInput';
// [2026-12-15 01:15 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột Xuất VAT trên dòng phiếu bán (thay cột Z) — ô dùng chung XuatVatO (đóng góp)
import { XuatVatO, MSG_XUAT_VAT_DA_KHOA } from '@/components/XuatVatO';
import { LichSuDieuChinhBan, nhanPhieuBan, type DocDc } from './LichSuDieuChinhBan';
// [2026-12-17 11:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-130 P4: BH10 đủ như máy bán — nhân viên, người mua, ship, điểm, phát hành hoá đơn (đóng góp)
import { KhungDiem, KhungNguoiMua, KhungShip, NhanVienBan, type BanThem } from './BanHangThem';
import { useQueryClient } from '@tanstack/react-query';
// [2026-12-24 09:55 PM Nguyễn Văn Thủy] BAN-BUON — chứng từ Bán buôn (BH32) cùng form phiếu bán: ô Lý do ở đầu phiếu thay ô Loại bán, MST khách (đóng góp)
import { OLyDoBanBuon, O_TK, dienTkLenDong, tkCuaDong, useLyDoBanBuon, type TkDong } from '@/phan-he/ban-hang/ban-buon/lyDoBanBuon';
/** NT-BH-124 AC5: câu của đặc tả khi mọi dòng bỏ tích Xuất VAT mà vẫn nhập hoá đơn (máy chủ báo cùng câu). */
const MSG_KHONG_CO_HANG_XUAT_HD = 'Đơn hàng không có mặt hàng cần xuất hóa đơn.';
// [2026-11-14 03:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-015 bước 2: giá theo cửa hàng, cảnh báo tồn cho phiếu bán / trả (đóng góp)

/** Giá theo cửa hàng + tồn sổ của module phieu-ban (GET /api/v1/m/phieu-ban/quote). */
interface Quote { sku: string; unit: string; ratio: number; price: number | null; taxCode: string | null; stock: number; stockZ?: number; declareTax?: boolean }

interface CatalogProduct { sku: string; name: string; unit: string; taxOutCode: string | null; taxInCode: string | null; units: { unit: string; ratio?: number; isDefault: boolean }[]; prices: { unit: string; price: number | null }[] }
/** NT-BH-047: phân lô của chứng từ đã ghi sổ (GET /api/v1/lots/document) — chỉ xem. */
interface DocLots { lines: { lineNo: number; sku: string; lots: { lotNo: string; expDate: string | null; qty: number; warehouse: string }[] }[] }
/** NT-BH-047: cột tuỳ chọn của bảng dòng hàng (nút Chọn cột, nhớ theo máy). */
const COT_TUY_CHON: [string, string][] = [['kho', 'Phân kho'], ['ckpct', 'CK %'], ['thue', 'Thuế suất'], ['tienThue', 'Tiền thuế'], ['gomThue', 'Thành tiền gồm thuế'], ['lo', 'Số lô'], ['hsd', 'Hạn dùng'], ['ghiChu', 'Ghi chú']];
const COT_KEY = 'ph.cot-dong.v1';
const docCot = (): Record<string, boolean> => { try { return JSON.parse(localStorage.getItem(COT_KEY) ?? '{}') as Record<string, boolean>; } catch { return {}; } };
// [2026-12-29 03:27 PM Johnny Chu - Chu Hoàng Anh] S047-49 — NT-BH-136 Q2: tài khoản của hình thức (danh mục) để hiện "Nộp vào TK" chỉ đọc
interface PaymentMethod { code: string; name: string; isActive?: boolean; accountCode?: string | null; bankAccountCode?: string | null }
// [2026-11-21 Võ Hoàng] NGHIEM-THU — NT-BH-035 §3.1: BH10 có ô Kênh bán (danh mục Kênh bán hàng của module pos) và ô Mã voucher (đóng góp)
/** Kênh bán hàng (GET /api/v1/m/pos/channels). */
// [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (C1): loại kênh (online / offline) — gửi kèm khi tính khuyến mại cho chương trình theo kênh bán (đóng góp)
interface SaleChannel { code: string; name: string; active: boolean; kind?: 'online' | 'offline' }
/** Voucher đã áp (phiếu đã duyệt) / kết quả kiểm (POST /api/v1/m/phieu-ban/vouchers/check). */
interface AppliedVoucher { code: string; campaignName: string; issuer: 'tgs' | 'brand'; kind: 'discount' | 'payment'; amount: number }
interface VoucherCheck { vouchers: AppliedVoucher[]; before: { total: number }; after: { total: number }; discount: number; payment: number }
/** Phần riêng của phiếu bán module phieu-ban: kênh (NT-BH-031), mã voucher của nháp + voucher đã áp lúc duyệt (NT-BH-026). */
// [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: Loại bán (Bán lẻ / Bán buôn) — gửi loại đơn khi Áp khuyến mại; chọn Bán buôn cần quyền phieu-ban:wholesale (đóng góp)
type SaleExtra = { saleChannel?: string; saleChannelName?: string; voucherCodes?: string[]; vouchers?: AppliedVoucher[] | string[]; saleType?: 'wholesale' };
const voucherCodesOf = (s: string) => [...new Set(s.split(/[\s,;]+/).map((x) => x.trim().toUpperCase()).filter(Boolean))];

const money = (n: number | undefined) => (n ? n.toLocaleString('vi-VN') : '');
const num = (s: string) => { const n = Number(s.replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
let seq = 0;
const lineKey = () => `L${Date.now().toString(36)}${(seq++).toString(36)}`;

// [2026-12-22 07:47 PM Võ Hoàng] S047-49 — tách thành hàm thuần để test "dữ liệu gửi đi không đổi" khi đổi khung (đóng góp)
/** Đầu vào gửi API của phiếu bán: mã voucher là mảng mã (không gửi lại voucher đã áp), kênh theo mã. Phiếu khác: gửi nguyên. */
export function duLieuGuiPhieuBan(d: TradeDoc, voucherCodes: string[]): TradeDoc {
  if (d.docType !== 'sale') return d;
  const { voucherCodes: _c, vouchers: _v, ...rest } = d as TradeDoc & SaleExtra;
  return { ...rest, ...(voucherCodes.length ? { vouchers: voucherCodes } : {}) } as TradeDoc;
}

/** Phiếu hàng đang mở giữ qua tải lại trang (bản nháp ở máy). */
export interface GiuPhieuHang { v: TradeDoc; viewing: boolean; startEdit?: boolean }
export function PhieuHangForm({ value, readOnly, saving, error, onSave, onClose, printScreen, helpKey = 'phieu-hang', startEdit, khoiPhuc, giuKey, canApprove = false, approving = false, onApprove, onUnapprove, onLapDieuChinh, onHuy, onMoPhieu, dinhKhoanKey, banBuon = false, trinhDuyet }: {
  khoiPhuc?: GiuPhieuHang;
  /** BAN-BUON: mở từ màn Bán buôn (BH32) — tiêu đề "Chứng từ bán buôn", ô Lý do (*), Loại bán cố định Bán buôn. */
  banBuon?: boolean;
  /** Khoá giữ hộp thoại (màn chủ đặt); có thì phiếu được giữ qua tải lại trang. */
  giuKey?: string;
  /** Mã màn (BH10, BH11, KHO01…) để nhớ mẫu in mặc định; không truyền thì không có nút In. */
  printScreen?: string;
  value: TradeDoc; readOnly: boolean; saving: boolean; error: unknown;
  onSave: (doc: TradeDoc) => void; onClose: () => void;
  /** Hướng dẫn của nút "? Hướng dẫn" ở tiêu đề (mặc định hướng dẫn phiếu hàng). */
  helpKey?: string;
  /** Mở bằng nút Sửa của danh sách: phiếu đã ghi vào thẳng chế độ sửa (không qua chế độ xem). */
  startEdit?: boolean;
  /** NT-BH-045: người dùng có quyền thao tác Duyệt / bỏ duyệt của màn. */
  canApprove?: boolean;
  /** Đang gửi lệnh duyệt / bỏ duyệt. */
  approving?: boolean;
  /** Duyệt (ghi sổ) từ chân phiếu — `dirty`: phiếu mới / đang sửa chưa ghi → trang Ghi trước rồi Duyệt. */
  onApprove?: (doc: TradeDoc, dirty: boolean) => void;
  // [2026-12-30 01:55 PM Nguyễn Văn Thủy] VONG-DOI — chứng từ theo vòng đời chung: không Ghi sổ thẳng; nháp đã ghi → Trình duyệt · x/y, Duyệt cuối trong hộp (đóng góp)
  trinhDuyet?: { nguon: NguonTrinhDuyet; trinh: () => Promise<unknown>; onDone: () => void };
  /** Bỏ duyệt từ chân phiếu (phiếu đã duyệt). */
  onUnapprove?: () => void;
  /** [2026-12-16 11:30 PM Nguyễn Văn Thủy] DIEUCHINH — phiếu bán: Lập điều chỉnh (phiếu đã ghi sổ), Huỷ (nháp / đã ghi sổ), mở phiếu khác trong chuỗi (đóng góp) */
  onLapDieuChinh?: () => void;
  onHuy?: () => void;
  onMoPhieu?: (id: string) => void;
  /** NT-BH-130 P5: mã chứng từ nguồn (vd phieu-ban:<id>) — phiếu đã ghi sổ có thêm thẻ Bút toán + Nhật ký định khoản ngay trong form (một màn). */
  dinhKhoanKey?: string;
}) {
  // [2026-12-15 01:48 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: chữ màn qua t() (SC-UI-5) (đóng góp)
  const { t } = useT();
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const info = KIND_INFO[value.docType];
  const [v, setV] = useState<TradeDoc>(khoiPhuc?.v ?? value);
  const gate = useDocumentGate(readOnly ? undefined : v.docDate);
  // NT-BH-036: phiếu đã ghi (chưa duyệt) mở ở chế độ XEM như trước (khung hộp thoại chung viewFirst) — bấm Sửa / F2 mới sửa.
  const [viewing, setViewing] = useState(() => (khoiPhuc ? khoiPhuc.viewing && !readOnly : Boolean(value.docNo) && !readOnly && !startEdit));
  /** Ô nhập khoá: phiếu đã duyệt, hoặc đang xem. */
  const ro = readOnly || viewing;
  /** Vì sao ô đang khoá + cách gỡ (R-BLOCK-1). */
  const dcV = v as DocDc;
  const khoaTitle = !ro ? undefined : readOnly ? (value.status === 'cancelled' ? 'Phiếu đã huỷ / đã được điều chỉnh — chỉ xem' : 'Phiếu đã duyệt cuối — chỉ xem') : 'Đang xem — bấm Sửa (F2) để thay đổi';
  const [headOpen, setHeadOpen] = useState(() => value.lines.filter((l) => l.sku).length < 4);
  const [tab, setTab] = useState<'hang' | 'thu' | 'hoa-don' | 'ship' | 'diem' | 'but-toan' | 'nhat-ky'>('hang');
  const set = (p: Partial<TradeDoc>) => setV((x) => recompute({ ...x, ...p }));
  // NT-BH-130 P4: cập nhật theo bản mới nhất (thêm dòng phí ship rồi điền mã ngay trong cùng lượt).
  const setLine = (i: number, p: Partial<TradeLine>) => setV((x) => recompute({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) }));
  // [2026-11-11 Nguyễn Văn Thủy] Chưa thu / Thu tiền ngay ở đầu phiếu (đóng góp): chọn Thu ngay = một khoản thu đủ tổng phiếu,
  // số tiền tự theo tổng khi sửa dòng hàng cho tới khi người dùng tự gõ số tiền khác.
  const autoPay = useRef(false);
  const giaGom = useRef<Record<string, number>>({}); // [2026-11-30 04:20 PM kiennt] NT-DM-021 — giá gồm thuế chờ chọn thuế (đóng góp)
  const chonThue = (i: number, c: string) => {
    const l = v.lines[i];
    const g = l ? giaGom.current[l.lineKey] : undefined;
    if (l && g !== undefined && c) { delete giaGom.current[l.lineKey]; setLine(i, { taxCode: c, unitPrice: roundPrice(g / (1 + (TAX_RATES[c] ?? 0) / 100)) }); }
    else setLine(i, { taxCode: c });
  };
  useEffect(() => {
    const ps = v.payments ?? [];
    if (!autoPay.current || ps.length !== 1 || ps[0]!.amount === v.totals.total) return;
    setV((x) => ({ ...x, payments: [{ ...ps[0]!, amount: x.totals.total }] }));
  }, [v.totals.total]); // eslint-disable-line react-hooks/exhaustive-deps
  const thuNgay = (v.payments ?? []).length > 0;
  const setThuNgay = (on: boolean, method = 'TM') => {
    autoPay.current = on;
    set({ payments: on ? [{ methodCode: method, amount: v.totals.total }] : [] });
  };
  const methods = useQuery({ queryKey: ['payment-methods'], queryFn: () => api.get<PaymentMethod[]>('/api/v1/posting/payment-methods'), staleTime: 300_000, enabled: info.hasPayments }).data ?? [];
  const khoAll = useKho();
  const khoName = info.isTransfer ? `${khoLabel(khoAll, v.warehouseCode)} → ${khoLabel(khoAll, v.toWarehouseCode)}` : khoLabel(khoAll, v.warehouseCode);
  /** Phiếu bán / trả: giá theo cửa hàng + tồn sổ (theo kho đã chọn) — các loại phiếu khác không dùng. */
  const useQuote = v.docType === 'sale' || v.docType === 'sale_return';
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const fetchQuote = async (skus: string[]): Promise<Quote[]> => {
    if (!useQuote || !v.branchCode || !skus.length) return [];
    return api.get<Quote[]>('/api/v1/m/phieu-ban/quote', { branch: v.branchCode, warehouse: v.warehouseCode ?? '', skus: skus.join(',') }).catch(() => []);
  };
  // Đổi cửa hàng / kho → đọc lại tồn của mọi dòng (giá đã điền giữ nguyên, người lập tự sửa nếu cần).
  useEffect(() => {
    // NT-BH-036: đang xem thì chưa đọc; bấm Sửa thì đọc (trước đây form không biết chế độ xem nên đọc ngay khi mở).
    if (ro || !useQuote) return;
    const skus = [...new Set(v.lines.map((l) => l.sku).filter(Boolean))];
    void fetchQuote(skus).then((rows) => setQuotes(Object.fromEntries(rows.map((q) => [q.sku, q]))));
  }, [v.branchCode, v.warehouseCode, ro]); // eslint-disable-line react-hooks/exhaustive-deps

  // [2026-11-14 11:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-015 §5 dòng 4: khuyến mại trên phiếu bán nhập tay (đóng góp)
  const usePromo = v.docType === 'sale';
  const [promo, setPromo] = useState<{ result: PromoResult; keys: Set<string>; sig: string; gifts: Record<string, PromoGiftInfo> } | null>(null);
  const [coupon, setCoupon] = useState('');
  const [promoErr, setPromoErr] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);
  /** Dấu của giỏ (mã, SL, giá, cửa hàng, ngày) — đổi sau khi áp thì nhắc áp lại. */
  // NT-BH-067 (C1): đổi kênh bán sau khi áp cũng nhắc áp lại (chương trình theo kênh).
  // NT-BH-079: đổi Loại bán sau khi áp cũng nhắc áp lại (chương trình "chỉ đơn bán sỉ").
  // [2026-12-29 03:27 PM Johnny Chu - Chu Hoàng Anh] S047-49 — NT-BH-136 Q1: khuyến mại / quà / voucher tính theo ngày chứng từ (vắng = ngày hạch toán); thuế mặc định, khoá kỳ theo ngày hạch toán như MH11
  const ngayAp = v.ngayChungTu || v.docDate;
  const sigOf = (d: TradeDoc) => JSON.stringify([d.branchCode, d.ngayChungTu || d.docDate, (d as TradeDoc & SaleExtra).saleChannel ?? '', (d as TradeDoc & SaleExtra).saleType ?? '', d.lines.filter((l) => !(l.isGift && l.policyRef)).map((l) => [l.sku, l.qty, l.unitPrice, l.unit])]);
  const ratioOf = (l: TradeLine) => (quotes[l.sku] && quotes[l.sku]!.unit === l.unit ? quotes[l.sku]!.ratio : 1);
  const giftOf = (gifts: Record<string, PromoGiftInfo>) => (sku: string) => gifts[sku] ?? { name: sku, unit: '' };
  const runPromo = async () => {
    setPromoErr('');
    const lines = promoLines(v, ratioOf);
    if (!v.branchCode || !lines.length) { setPromoErr('Chọn cửa hàng và ít nhất một dòng hàng có số lượng trước'); return; }
    setPromoBusy(true);
    try {
      const coupons = coupon.split(/[\s,;]+/).filter(Boolean);
      // [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (C1): gửi kênh của phiếu (trống = kênh mặc định Gần shop) + loại kênh theo danh mục — như máy bán (NT-BH-065) (đóng góp)
      const chCode = ((v as TradeDoc & SaleExtra).saleChannel || 'GAN_SHOP').toUpperCase();
      const chKind = channels.find((c) => c.code.toUpperCase() === chCode)?.kind;
      const result = await api.post<PromoResult>('/api/v1/policies/evaluate', { docDate: ngayAp, branchCode: v.branchCode, lines, ...(coupons.length ? { coupons } : {}),
        channel: chCode, ...(chKind ? { channelKind: chKind } : {}),
        // NT-BH-079 §2.2: loại đơn theo Loại bán — trước đây không gửi nên chương trình "chỉ đơn bán sỉ" không bao giờ áp.
        orderType: (v as TradeDoc & SaleExtra).saleType === 'wholesale' ? 'wholesale' : 'retail' });
      // Tên, ĐVT nhỏ nhất, thuế của hàng tặng: theo danh mục (Core tính quà theo đơn vị nhỏ nhất).
      const gifts: Record<string, PromoGiftInfo> = {};
      for (const sku of [...new Set(result.gifts.map((g) => g.sku))]) {
        const p = await api.get<CatalogProduct>(`/api/v1/catalog/products/${encodeURIComponent(sku)}`).catch(() => null);
        gifts[sku] = { name: p?.name ?? sku, unit: p?.unit ?? '', taxCode: p?.taxOutCode ?? undefined }; // [2026-11-30 04:20 PM kiennt] NT-DM-021 — hàng tặng chưa khai thuế: để trống, chọn tay (đóng góp)
      }
      const keys = new Set(result.applied.map((a) => a.policyRef.key));
      setPromo({ result, keys, sig: sigOf(v), gifts });
      setV(applyPromo(v, result, keys, giftOf(gifts), lineKey));
    } catch (e) { setPromoErr(errorText(e)); } finally { setPromoBusy(false); }
  };
  const togglePromo = (key: string, on: boolean) => {
    if (!promo) return;
    const keys = new Set(promo.keys);
    if (on) keys.add(key); else keys.delete(key);
    setPromo({ ...promo, keys, sig: sigOf(v) });
    setV(applyPromo(v, promo.result, keys, giftOf(promo.gifts), lineKey));
  };
  const promoStale = promo !== null && promo.sig !== sigOf(v);
  // [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100 (D2, D3): cảnh báo tặng thừa (máy chủ tính lại quà theo đúng bản chương trình) và dòng giá 0 /
  // dòng quà không gắn chương trình — chỉ cảnh báo, vẫn Ghi / Duyệt được (đóng góp)
  const giftSig = JSON.stringify([v.branchCode, ngayAp, (v as TradeDoc & SaleExtra).saleChannel ?? '', (v as TradeDoc & SaleExtra).saleType ?? '', (v.policyRefs ?? []).map((r) => `${r.key}@${r.version}`),
    v.lines.map((l) => [l.lineKey, l.sku, l.unit, l.qty, l.unitPrice, Boolean(l.isGift), l.policyRef?.key ?? ''])]);
  const giftCheck = useQuery({
    queryKey: ['phieu-ban', 'gift-check', giftSig],
    enabled: usePromo && !ro && Boolean(v.branchCode) && v.lines.some((l) => l.sku && l.qty > 0 && (l.isGift || !l.unitPrice)),
    staleTime: 30_000,
    queryFn: () => api.get<{ warnings: string[] }>('/api/v1/m/pos/promo/gift-check', {
      date: ngayAp, branch: v.branchCode, ...((v as TradeDoc & SaleExtra).saleChannel ? { channel: (v as TradeDoc & SaleExtra).saleChannel } : {}), orderType: (v as TradeDoc & SaleExtra).saleType === 'wholesale' ? 'wholesale' : 'retail',
      ...((v.policyRefs ?? []).length ? { versions: (v.policyRefs ?? []).map((r) => `${r.key}@${r.version}`).join(',') } : {}),
      lines: JSON.stringify(v.lines.filter((l) => l.sku && l.qty > 0).map((l) => ({ lineKey: l.lineKey, sku: l.sku, unit: l.unit ?? '', qty: l.qty, price: l.unitPrice || 0, ...(l.isGift ? { isGift: true } : {}), ...(l.policyRef?.key ? { key: l.policyRef.key } : {}) }))),
    }).catch(() => ({ warnings: [] as string[] })),
  });
  const giftWarnings = usePromo && !ro ? giftCheck.data?.warnings ?? [] : [];
  const promoReady = Boolean(v.branchCode) && v.lines.some((l) => l.sku && !l.isGift && l.qty > 0);

  // NT-BH-035 §3.1: kênh bán + mã voucher (chỉ phiếu bán của module phieu-ban). Voucher trừ lúc duyệt; nút Kiểm voucher hỏi trước số được giảm.
  const isSale = v.docType === 'sale';
  const sx = v as TradeDoc & SaleExtra;
  const auth = useAuth();
  const canWholesale = auth.can('phieu-ban:wholesale');
  // NT-BH-130 P5: phiếu bán mới — Nhân viên bán điền sẵn tài khoản đang đăng nhập (đổi được); máy chủ cũng mặc định người lập.
  useEffect(() => {
    if (!isSale || value.id || readOnly || (v as TradeDoc & BanThem).employee || !auth.user) return;
    setV((x) => ({ ...x, employee: { code: auth.user!.id, name: auth.user!.fullName } } as TradeDoc));
  }, [auth.user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const channels = useQuery({
    queryKey: ['pos-channels'], enabled: isSale, staleTime: 300_000,
    queryFn: () => api.get<{ items: SaleChannel[] }>('/api/v1/m/pos/channels').then((r) => r.items).catch(() => [] as SaleChannel[]),
  }).data ?? [];
  const [voucherText, setVoucherText] = useState(() => (sx.voucherCodes ?? []).join(' '));
  const [vCheck, setVCheck] = useState<{ sig: string; result?: VoucherCheck; error?: string } | null>(null);
  const [vBusy, setVBusy] = useState(false);
  const voucherCodes = voucherCodesOf(voucherText);
  const vSig = JSON.stringify([voucherCodes, v.partner?.code, v.branchCode, ngayAp, v.totals.total]);
  const appliedVouchers = Array.isArray(sx.vouchers) ? (sx.vouchers as unknown[]).filter((x): x is AppliedVoucher => typeof x === 'object' && x !== null) : [];
  /** Đầu vào gửi API của phiếu bán — xem duLieuGuiPhieuBan. */
  // [2026-12-24 10:45 PM Nguyễn Văn Thủy] BAN-BUON — chứng từ Bán buôn: TK ngầm định của lý do (ACC41) điền sẵn lên dòng, sửa từng dòng; Ghi gửi đủ TK đang hiện (đóng góp)
  const bbQ = useLyDoBanBuon();
  const ldBb = banBuon ? bbQ.data?.find((x) => x.code === (v as TradeDoc & { reasonCode?: string }).reasonCode) : undefined;
  const saleInput = (d: TradeDoc): TradeDoc => (banBuon ? dienTkLenDong(duLieuGuiPhieuBan(d, voucherCodes), bbQ.data ?? []) : duLieuGuiPhieuBan(d, voucherCodes));
  const checkVoucher = async () => {
    setVBusy(true);
    try {
      const result = await api.post<VoucherCheck>('/api/v1/m/phieu-ban/vouchers/check', { ...saleInput(v), ...(v.id ? { id: v.id } : {}) });
      setVCheck({ sig: vSig, result });
    } catch (e) { setVCheck({ sig: vSig, error: errorText(e) }); } finally { setVBusy(false); }
  };

  /** Chọn mã hàng → điền tên, ĐVT bán chính, đơn giá bảng giá công ty, loại thuế của mặt hàng. */
  const pickItem = async (i: number, sku: string) => {
    setLine(i, { sku });
    if (!sku) return;
    try {
      const p = await api.get<CatalogProduct>(`/api/v1/catalog/products/${encodeURIComponent(sku)}`);
      setUnits((x) => ({ ...x, [sku]: p.units }));
      const unit = p.units.find((u) => u.isDefault)?.unit ?? p.unit;
      const price = p.prices.find((x) => x.unit === unit)?.price ?? undefined;
      // [2026-11-30 04:20 PM kiennt] NT-DM-021 — mặt hàng chưa khai thuế: không tự lấy 8% / 10%, để trống bắt chọn tay (đóng góp)
      const taxCode = info.taxDir === 'input' ? p.taxInCode ?? p.taxOutCode ?? undefined : info.taxDir === 'output' ? p.taxOutCode ?? undefined : undefined;
      // Bảng giá bán là giá ĐÃ gồm thuế → quy về đơn giá trước thuế (phiếu tính thuế trên tiền trước thuế). Mua hàng: chưa có
      // giá nhập trong danh mục → để 0 cho người nhập gõ theo hoá đơn.
      const rate = TAX_RATES[taxCode ?? ''] ?? 0;
      // Phiếu bán / trả: giá theo bảng giá của cửa hàng (đã gồm thuế, ĐVT mặc định); cửa hàng chưa có giá → giá công ty như cũ.
      const q = (await fetchQuote([sku]))[0];
      if (q) setQuotes((x) => ({ ...x, [sku]: q }));
      const shopPrice = q?.price ?? null;
      const unitPrice = info.isTransfer ? undefined : info.taxDir === 'output' && (shopPrice ?? price) ? roundPrice((shopPrice ?? price)! / (1 + rate / 100)) : 0;
      // Chưa có thuế: nhớ giá gồm thuế của bảng giá, chọn thuế xong mới quy về đơn giá trước thuế.
      const lk = v.lines[i]?.lineKey;
      if (lk) { if (!taxCode && info.taxDir === 'output' && (shopPrice ?? price)) giaGom.current[lk] = (shopPrice ?? price)!; else delete giaGom.current[lk]; }
      setLine(i, { sku, name: p.name, unit: shopPrice !== null && q?.unit ? q.unit : unit, unitPrice, taxCode });
    } catch { /* mã chỉ có ở kho, chưa có trong danh mục hàng: giữ mã, nhập tay tên */ }
  };
  // NT-BH-047: đơn vị tính theo danh mục (ĐVT xổ xuống + quy cách), CK %, cột tuỳ chọn, phân lô của phiếu đã duyệt.
  const [units, setUnits] = useState<Record<string, CatalogProduct['units']>>({});
  useEffect(() => {
    if (ro || info.isTransfer) return;
    const need = [...new Set(v.lines.map((l) => l.sku).filter((x) => x && !units[x]))];
    for (const sku of need) void api.get<CatalogProduct>(`/api/v1/catalog/products/${encodeURIComponent(sku)}`).then((p) => setUnits((x) => ({ ...x, [sku]: p.units }))).catch(() => undefined); // nuot-loi: mã chưa có trong danh mục — ô ĐVT gõ tay như cũ
  }, [ro, v.lines.map((l) => l.sku).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const ratioOfUnit = (sku: string, unit: string) => units[sku]?.find((u) => u.unit === unit)?.ratio ?? 1;
  const baseUnit = (sku: string) => units[sku]?.find((u) => Number(u.ratio) === 1)?.unit ?? '';
  const quyCach = (l: TradeLine) => { const r = ratioOfUnit(l.sku, l.unit); const b = baseUnit(l.sku); return r > 1 && b ? `1 ${l.unit} = ${r.toLocaleString('vi-VN')} ${b}` : ''; };
  /** Đổi ĐVT: đơn giá quy theo tỉ lệ (giá theo ĐVT nhỏ nhất × tỉ lệ mới) — người lập sửa tay nếu bảng giá khác. */
  const setUnit = (i: number, l: TradeLine, unit: string) => {
    const from = ratioOfUnit(l.sku, l.unit) || 1;
    const to = ratioOfUnit(l.sku, unit) || 1;
    setLine(i, { unit, ...(l.unitPrice && !l.isGift ? { unitPrice: roundPrice((l.unitPrice / from) * to) } : {}) });
  };
  const ckPct = (l: TradeLine) => { const g = (l.qty || 0) * (l.unitPrice || 0); return g > 0 && l.discount ? Math.round((l.discount / g) * 10_000) / 100 : 0; };
  const [cot, setCot] = useState<Record<string, boolean>>(docCot);
  const [moCot, setMoCot] = useState(false);
  const thieuThue = Boolean(info.taxDir) && v.lines.some((l) => l.sku && !l.taxCode);
  const hien = (k: string) => cot[k] !== false || (k === 'thue' && thieuThue); // [2026-11-30 04:20 PM kiennt] NT-DM-021 — còn dòng chưa có thuế thì luôn hiện cột Thuế (đóng góp)
  const doiCot = (k: string, on: boolean) => { const n = { ...cot, [k]: on }; setCot(n); try { localStorage.setItem(COT_KEY, JSON.stringify(n)); } catch { /* máy chặn lưu: chỉ nhớ phiên này */ } }; // nuot-loi: trình duyệt chặn bộ nhớ — chỉ nhớ trong phiên
  const lots = useQuery({
    queryKey: ['lots', 'document', value.id], enabled: readOnly && Boolean(value.id) && (v.docType === 'sale' || v.docType === 'sale_return'),
    queryFn: () => api.get<DocLots>('/api/v1/lots/document', { docKey: `phieu-ban:${value.id}` }).catch(() => null), staleTime: 60_000, // nuot-loi: không có quyền xem sổ / chưa ghi sổ — cột lô để trống
  }).data;
  const lotOf = (l: TradeLine, i: number) => (lots?.lines.find((x) => x.lineNo === i + 1 && x.sku === l.sku) ?? lots?.lines.find((x) => x.sku === l.sku))?.lots ?? [];

  // NT-BH-046: phiếu trả — chọn phiếu gốc, dòng khoá theo dòng gốc, SL ≤ còn trả.
  const isRet = v.docType === 'sale_return';
  // NT-BH-124: cột Xuất VAT có ở mọi phiếu bán (mặc định tích). Phiếu số đuôi Z (phiếu không hoá đơn): mọi dòng bỏ tích, khoá. Dòng chưa đặt ô:
  // hiện theo ô Khai thuế của mặt hàng (máy chủ điền lúc Ghi, kể cả kế thừa chính sách). Chứng từ đã xuất hoá đơn: khoá ô (BR-07).
  const laPhieuKhongHd = /Z$/.test(v.docNo ?? '');
  const coCotXuatVat = isSale;
  // [2026-12-30 09:12 PM Nguyễn Văn Thủy] MA-Z — mã đuôi Z là hàng không hoá đơn: ô Xuất VAT luôn bỏ tích và khoá (máy chủ cũng lưu xuatVat=false) (đóng góp)
  const xuatVatCua = (l: TradeLine) => !laPhieuKhongHd && !laMaZ(l.sku) && (l.xuatVat ?? quotes[l.sku]?.declareTax ?? true) !== false;
  const khongHangXuatHd = coCotXuatVat && v.lines.some((l) => l.sku) && v.lines.filter((l) => l.sku).every((l) => !xuatVatCua(l));
  const tonLoai = (l: TradeLine) => { const q = quotes[l.sku]; if (!q) return 0; const z = q.stockZ ?? 0; return xuatVatCua(l) ? q.stock - z : z; };
  const [chonGoc, setChonGoc] = useState<string | null>(null);
  const [gocText, setGocText] = useState(value.originalDocNo ?? '');
  const [retInfo, setRetInfo] = useState<Record<string, { qty: number; discount: number; returnable: number }>>({});
  useEffect(() => {
    if (!isRet || ro || !v.originalDocNo || !v.branchCode) return;
    void returnSources({ branch: v.branchCode, search: v.originalDocNo }).then((rows) => {
      const d = rows.find((x) => x.docNo === v.originalDocNo);
      if (d) setRetInfo(Object.fromEntries(d.lines.map((l) => [l.lineKey, { qty: l.qty, discount: l.discount, returnable: l.returnable }])));
    }).catch(() => undefined); // nuot-loi: không đọc được còn trả — máy chủ vẫn kiểm lúc Ghi / Duyệt
  }, [isRet, ro, v.originalDocNo, v.branchCode]); // eslint-disable-line react-hooks/exhaustive-deps
  const retDiscount = (g: { qty: number; discount: number } | undefined, qty: number) => (g && g.qty > 0 ? Math.round((g.discount * qty) / g.qty) : 0);
  const pickReturn = (p: PickedReturn) => {
    setRetInfo(Object.fromEntries(p.source.lines.map((l) => [l.lineKey, { qty: l.qty, discount: l.discount, returnable: l.returnable }])));
    const same = v.originalDocNo === p.source.docNo;
    const keep = same ? v.lines.filter((l) => !p.lines.some((x) => x.line.lineKey === l.originalLineKey)) : [];
    const add: TradeLine[] = p.lines.map(({ line, qty }) => ({
      lineKey: lineKey(), sku: line.sku, name: line.name, unit: line.unit, qty, unitPrice: line.unitPrice, discount: line.isGift ? 0 : retDiscount(line, qty),
      amountBeforeTax: 0, taxCode: line.taxCode, isGift: line.isGift || undefined, originalLineKey: line.lineKey,
    }));
    set({
      originalDocNo: p.source.docNo, lines: [...keep, ...add],
      ...(!v.partner?.code && p.source.partner ? { partner: p.source.partner } : {}),
      ...(!same ? { warehouseCode: p.source.warehouseCode ?? v.warehouseCode } : {}),
    });
    setGocText(p.source.docNo);
    setChonGoc(null);
  };
  const setRetQty = (i: number, l: TradeLine, qty: number) => setLine(i, { qty, ...(l.isGift ? {} : { discount: retDiscount(l.originalLineKey ? retInfo[l.originalLineKey] : undefined, qty) }) });
  const addLine = () => set({ lines: [...v.lines, { lineKey: lineKey(), sku: '', name: '', unit: '', qty: 1, unitPrice: 0, amountBeforeTax: 0, taxCode: info.taxDir ? thueMacDinh(v.docDate) : undefined }] });
  const paid = (v.payments ?? []).reduce((s, p) => s + p.amount, 0);
  const problems = [
    !v.docDate && 'Chưa nhập ngày',
    // [2026-12-29 03:27 PM Johnny Chu - Chu Hoàng Anh] S047-49 — NT-BH-136 Q1: như MH11 (ngay_ct_sau_ht) — chặn Ghi khi ngày chứng từ sau ngày hạch toán; máy chủ chặn lại lần nữa
    isSale && v.ngayChungTu && v.docDate && v.ngayChungTu > v.docDate && t('chungtu:ngay_ct_sau_ht', { ct: v.ngayChungTu.split('-').reverse().join('/'), ht: v.docDate.split('-').reverse().join('/') }),
    !v.branchCode && 'Chưa chọn chi nhánh',
    info.isTransfer && !v.toBranchCode && 'Chưa chọn chi nhánh nhận',
    info.isTransfer && v.toBranchCode === v.branchCode && (v.warehouseCode ?? '') === (v.toWarehouseCode ?? '') && 'Cùng chi nhánh thì kho xuất và kho nhận phải khác nhau',
    info.partner === 'supplier' && !v.partner?.code && 'Chưa chọn nhà cung cấp',
    banBuon && !(v as TradeDoc & { reasonCode?: string }).reasonCode && 'Chưa chọn lý do bán buôn',
    banBuon && !v.partner?.code && 'Chứng từ bán buôn phải chọn khách hàng',
    !v.lines.length && 'Chưa có dòng hàng',
    v.lines.some((l) => !l.sku || !(l.qty > 0)) && 'Có dòng thiếu mã hàng hoặc số lượng',
    // [2026-11-30 04:20 PM kiennt] NT-DM-021 — mặt hàng chưa khai thuế: phải chọn thuế tay trên dòng (đóng góp)
    thieuThue && `Dòng ${v.lines.flatMap((l, i) => (l.sku && !l.taxCode ? [`${i + 1} (${l.sku})`] : [])).join(', ')}: chưa chọn thuế suất — mặt hàng chưa khai thuế ở danh mục, chọn tay ở cột Thuế`,
    info.hasPayments && paid > v.totals.total && 'Tiền thu lớn hơn tổng phiếu',
    // NT-BH-124 AC5: mọi dòng bỏ tích Xuất VAT thì không có hoá đơn.
    khongHangXuatHd && Boolean(v.invoice?.no) && MSG_KHONG_CO_HANG_XUAT_HD,
    // [2026-11-21 Võ Hoàng] NGHIEM-THU — NT-BH-036: báo trước luật máy chủ "còn ghi nợ phải chọn khách" (domain/doc.ts) — không đợi bấm Ghi mới bị từ chối (đóng góp)
    // [2026-11-26 08:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-046: phiếu trả theo phiếu gốc — báo trước luật máy chủ (đóng góp)
    v.docType === 'sale_return' && !v.originalDocNo && 'Chưa chọn phiếu gốc — bấm Chọn phiếu gốc',
    v.docType === 'sale_return' && v.lines.some((l) => !l.originalLineKey) && 'Có dòng không lấy từ phiếu gốc — bỏ dòng đó, chọn lại từ phiếu gốc',
    ...(v.docType === 'sale_return' ? v.lines.map((l, i) => {
      const g = l.originalLineKey ? retInfo[l.originalLineKey] : undefined;
      const want = v.lines.filter((x) => x.originalLineKey === l.originalLineKey).reduce((s2, x) => s2 + (x.qty || 0), 0);
      return g && want > g.returnable + 1e-9 ? `Dòng ${i + 1} (${l.sku}): trả ${want}, còn trả được ${g.returnable}` : false;
    }) : []),
    info.partner === 'customer' && v.lines.length > 0 && !v.partner?.code && paid < v.totals.total && `Còn ghi nợ (${v.docType === 'sale_return' ? 'trả' : 'thu'} chưa đủ) — chọn khách hàng hoặc ${v.docType === 'sale_return' ? 'trả' : 'thu'} đủ tiền`,
  ].filter(Boolean) as string[];

  // [2026-11-21 Võ Hoàng] NGHIEM-THU — NT-BH-036: số cho khối Tổng tiền của Trợ lý (chỉ hiện, cùng cách tính với recompute) (đóng góp)
  const gross = v.lines.reduce((s, l) => s + (l.isGift ? 0 : Math.round((l.qty || 0) * (l.unitPrice || 0))), 0);
  const lineDiscount = v.lines.reduce((s, l) => s + (l.isGift ? 0 : l.discount || 0), 0);
  const vOk = vCheck?.result && vCheck.sig === vSig ? vCheck.result : null;
  const voucherDiscount = vOk ? vOk.discount : appliedVouchers.filter((x) => x.kind === 'discount').reduce((s, x) => s + x.amount, 0);
  const voucherPayment = vOk ? vOk.payment : appliedVouchers.filter((x) => x.kind === 'payment').reduce((s, x) => s + x.amount, 0);
  const isReturn = v.docType === 'sale_return';
  const totalLabel = v.docType === 'sale' ? 'Phải thu khách' : isReturn ? 'Phải trả khách' : 'Tổng tiền thanh toán';
  const showPromo = usePromo && (!ro || (v.policyRefs ?? []).length > 0);
  const showVoucher = isSale && (!ro || voucherCodes.length > 0 || appliedVouchers.length > 0);
  const lineCount = v.lines.filter((l) => l.sku).length;
  type Tab = 'hang' | 'thu' | 'hoa-don' | 'ship' | 'diem' | 'but-toan' | 'nhat-ky';
  const coDinhKhoan = Boolean(dinhKhoanKey && value.id && value.status !== 'draft');
  const tabs: [Tab, string][] = [
    ['hang', `Hàng hoá (${lineCount})`],
    ...(info.hasPayments ? [['thu', isReturn ? 'Trả tiền khách' : 'Thu tiền'] as [Tab, string]] : []),
    // NT-BH-130 P4: phiếu bán có thẻ Giao hàng – ship và Điểm thành viên như máy bán.
    ...(isSale ? [['ship', t('ketoan:sale.ship.tab')] as [Tab, string], ['diem', t('ketoan:sale.loyalty.tab')] as [Tab, string]] : []),
    ...(info.hasInvoice ? [['hoa-don', 'Hoá đơn'] as [Tab, string]] : []),
    // [2026-12-17 07:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-130 P5 (góp ý thử tay): bỏ màn chứng từ kế toán riêng — Bút toán, Nhật ký định khoản thành thẻ của form (đóng góp)
    ...(coDinhKhoan ? [['but-toan', t('ketoan:sale.tab_entries')] as [Tab, string], ['nhat-ky', t('ketoan:sale.tab_posting_log')] as [Tab, string]] : []),
  ];
  const bt = v as TradeDoc & BanThem;
  /** Người mua không vào sổ: sửa không tính lại tiền (phiếu đã ghi sổ vẫn sửa được trước khi phát hành). */
  const setNguoiMua = (p: Partial<TradeDoc & BanThem>) => setV((x) => ({ ...x, ...p }));
  const qc = useQueryClient();
  const [phBusy, setPhBusy] = useState(false);
  const [phErr, setPhErr] = useState('');
  const phatHanh = async () => {
    if (!value.id) return;
    setPhBusy(true); setPhErr('');
    try {
      const d = await api.post<TradeDoc>(`/api/v1/m/phieu-ban/docs/${value.id}/einvoice`, { buyer: bt.buyer ?? {} });
      setV((x) => ({ ...x, ...(d as TradeDoc & BanThem) }));
      void qc.invalidateQueries({ queryKey: ['trade', 'sale'] });
    } catch (e) { setPhErr(errorText(e)); } finally { setPhBusy(false); }
  };
  /** Thêm dòng phí ship (mã dịch vụ ở BH17): điền tên, giá theo bảng giá như chọn mã. */
  const themPhiShip = (sku: string) => {
    const i = v.lines.length;
    setV((x) => recompute({ ...x, lines: [...x.lines, { lineKey: lineKey(), sku, name: '', unit: '', qty: 1, unitPrice: 0, amountBeforeTax: 0, taxCode: thueMacDinh(x.docDate) }] }));
    setTab('hang');
    void pickItem(i, sku);
  };
  const curTab: Tab = tabs.some((t) => t[0] === tab) ? tab : 'hang';
  const methodItems = methods.filter((m) => m.isActive !== false).map((m) => ({ code: m.code, name: m.name }));
  const dmy = (d?: string) => (d ? d.split('-').reverse().join('/') : '');
  // [2026-12-29 03:27 PM Johnny Chu - Chu Hoàng Anh] S047-49 — NT-BH-136 Q1: ngày chứng từ lùi xa ngày hạch toán (như MH11 ngay_ct_lui_xa: > 30 ngày thì nhắc, không chặn)
  const luiXa = v.ngayChungTu && v.docDate && v.ngayChungTu < v.docDate ? Math.round((Date.parse(v.docDate) - Date.parse(v.ngayChungTu)) / 86_400_000) : 0;
  // [2026-12-29 03:27 PM Johnny Chu - Chu Hoàng Anh] S047-49 — NT-BH-136 Q2: Nộp vào TK theo hình thức thanh toán (tài khoản ngân hàng, TK kế toán khai ở danh mục) — chỉ hiển thị, không chọn trên phiếu
  const nopVaoTk = (code: string) => {
    const m = methods.find((x) => x.code === code);
    const tk = m ? [m.bankAccountCode, m.accountCode].filter(Boolean).join(' · ') : '';
    return <span className="muted" data-nop-vao-tk={code} style={{ fontSize: 12, whiteSpace: 'nowrap' }} title={t('chungtu:nop_vao_tk_tip')}>{t('chungtu:nop_vao_tk')}: <span className="mono">{tk || t('chungtu:nop_vao_tk_trong')}</span></span>;
  };

  // [2026-12-22 07:47 PM Võ Hoàng] S047-49 — phiếu bán / trả bán theo khung chứng từ chung (bố cục MH11): tuỳ chọn, thẻ trên, ba cột ô + tổng chữ lớn, thẻ dưới,
  //   dưới lưới, chân ChanChungTu; Trợ lý gắn thanh mép phải; cột TK chỉ hiển thị từ bút toán Kernel. Chỉ đổi chỗ đặt — lệnh gọi API, dữ liệu gửi đi
  //   (saleInput), điều kiện chặn Ghi (problems), quyền giữ nguyên (đóng góp)
  const hienTk = useHienTaiKhoan(v.docType);
  const coCotTk = hienTk.value && !info.isTransfer;
  const tkDong = useTaiKhoanDong(dinhKhoanKey, coCotTk && coDinhKhoan);
  /** Thẻ trên (đầu chứng từ) — thẻ dưới vẫn là `tab` (Hàng tiền, Giao hàng, Điểm, Bút toán, Nhật ký). */
  const [dauTab, setDauTab] = useState<'phieu' | 'thu' | 'hoa-don' | 'cn-kho'>('phieu');
  /** "Lập kèm hoá đơn": chỉ bật / tắt thẻ Hoá đơn (không đổi dữ liệu); phiếu đã có số hoá đơn / đã phát hành thì không tắt được. */
  const [kemHd, setKemHd] = useState(() => Boolean(v.invoice || bt.einvoice || bt.buyer));
  const kemHdKhoa = Boolean(v.invoice?.no || bt.einvoice);
  const coTheHd = info.hasInvoice && (!isSale || kemHd);
  const theTren: TheChungTu[] = [
    { id: 'phieu', label: info.label },
    ...(info.hasPayments && thuNgay ? [{ id: 'thu', label: isReturn ? 'Trả tiền khách' : 'Thu tiền' }] : []),
    ...(coTheHd ? [{ id: 'hoa-don', label: 'Hoá đơn', cham: Boolean(v.invoice?.no || bt.einvoice) }] : []),
    ...(!info.isTransfer ? [{ id: 'cn-kho', label: t('chungtu:the_chi_nhanh_kho'), title: t('chungtu:the_chi_nhanh_kho_tip') }] : []),
  ];
  const curDau = theTren.some((x) => x.id === dauTab) ? dauTab : 'phieu';
  const theDuoi: TheChungTu[] = tabs.filter(([k]) => k !== 'thu' && k !== 'hoa-don').map(([k, l]) => ({ id: k, label: k === 'hang' ? t('chungtu:the_hang_tien') : l }));
  const curDuoi: Tab = theDuoi.some((x) => x.id === curTab) ? curTab : 'hang';
  const tongLabel = isSale ? t('chungtu:tong_thanh_toan') : totalLabel;
  const ttCt = !value.id ? 'moi' : trangThaiCua(value.status);
  const troLyId = `ph:${v.docType}:${value.id || 'moi'}`;
  const soTroLy = (ro ? 0 : problems.length) + giftWarnings.length;
  const hddt = isSale ? bt.einvoice : undefined;

  return (
    <KhungChungTu className="kcc-sheet"
      giu={giuKey ? { key: giuKey, kind: 'phieu-hang', draft: (): GiuPhieuHang => ({ v, viewing, startEdit }) } : undefined}
      title={`${banBuon ? 'Chứng từ bán buôn' : info.label}${v.docNo ? ` ${v.docNo}` : dcV.adjustOf ? ` ${t('chungtu:dc_cho', { so: dcV.adjustOf.docNo })}` : ' (mới)'}`}
      badges={<><span className={`badge ${v.status === 'approved' && !dcV.adjustedBy ? 'badge-ok' : v.status === 'draft' ? 'badge-gray' : 'badge-warn'}`}>{onLapDieuChinh || onHuy ? nhanPhieuBan(dcV) : v.status === 'approved' ? 'Đã duyệt' : 'Nháp'}</span>
        {dcV.adjustOf && <span className="badge badge-info" style={{ marginLeft: 4 }} title={dcV.adjustOf.reason}>{t('chungtu:dc_cho_nhan', { so: dcV.adjustOf.docNo })}</span>}</>}
      dauPhai={info.isTransfer ? undefined : v.branchCode
        ? <button type="button" className="cx-chi-nhanh" data-view-ok onClick={() => setDauTab('cn-kho')} title={t('chungtu:chi_nhanh_tip')}><span className="muted">{t('ketoan:org.branch')}</span> <b>{v.branchCode}</b> · {khoName}</button>
        : <button type="button" className="cx-chi-nhanh" data-view-ok style={{ borderColor: 'var(--bad, #c0392b)', color: 'var(--bad, #c0392b)' }} onClick={() => setDauTab('cn-kho')} title={t('chungtu:chon_chi_nhanh_tip')}>{t('chungtu:chon_chi_nhanh')}</button>}
      helpKey={helpKey}
      viewing={viewing && !readOnly} readOnly={readOnly} onEdit={() => setViewing(false)} onClose={onClose}
      keys="F9 - Thêm nhanh khách hàng, mặt hàng (khi đang ở ô chọn) · Ctrl + S - Ghi · Esc - Thoát"
      lyDo={() => (problems.length ? `Chưa ghi được: ${problems.join(' · ')}` : null)}
      onLuu={() => { if (!ro && !saving && !problems.length) onSave(saleInput(v)); }}
      footNote={error ? <span className="mh-bad">{errorText(error)}</span> : problems.length > 0 && !ro ? <span className="muted">Chưa ghi được: {problems.join(' · ')}</span> : null}
      tuyChon={info.hasPayments ? (
        <ChungTuOptions>
          <TuyChonNhom>
            <TuyChon loai="radio" khoa={ro ? khoaTitle : false} checked={!thuNgay} onChange={() => setThuNgay(false)} label={isReturn ? 'Chưa trả tiền (trừ công nợ)' : 'Chưa thu tiền (ghi công nợ)'} />
            <TuyChon loai="radio" khoa={ro ? khoaTitle : false} checked={thuNgay} onChange={() => setThuNgay(true)} label={isReturn ? 'Trả tiền ngay' : 'Thu tiền ngay'} />
            {thuNgay && (v.payments ?? []).length === 1 && (
              <span style={{ width: 180 }}><ListPicker disabled={ro} items={methodItems} value={v.payments![0]!.methodCode} onChange={(c) => set({ payments: [{ ...v.payments![0]!, methodCode: c }] })} placeholder={t('ketoan:field.form')} /></span>
            )}
            {thuNgay && isSale && (v.payments ?? []).length === 1 && nopVaoTk(v.payments![0]!.methodCode)}
          </TuyChonNhom>
          {isSale && <TuyChon checked khoa={t('chungtu:kiem_xuat_khoa')} label={t('chungtu:kiem_xuat')} />}
          {isSale && info.hasInvoice && <TuyChon checked={kemHd} title={t('chungtu:kem_hd_tip')} khoa={kemHd && kemHdKhoa ? t('chungtu:kem_hd_khoa') : false}
            onChange={(x) => { setKemHd(x); if (x) setDauTab('hoa-don'); }} label={t('chungtu:kem_hd')} />}
        </ChungTuOptions>
      ) : undefined}
      troLy={{ id: troLyId, so: soTroLy, tone: !ro && problems.length ? 'bad' : giftWarnings.length ? 'warn' : 'info', content: <>
        {(onLapDieuChinh || onHuy) && (dcV.adjustOf || value.id) && <div className="mh-panel">
          <h4>{t('chungtu:dc_tieu_de')}</h4>
          {dcV.adjustOf && <div style={{ fontSize: 12, marginBottom: 6 }}>{t('chungtu:dc_cho_phieu')} {onMoPhieu ? <button type="button" className="lk mono" title={t('chungtu:mo_phieu_truoc')} onClick={() => onMoPhieu(dcV.adjustOf!.id)}>{dcV.adjustOf.docNo}</button> : <b className="mono">{dcV.adjustOf.docNo}</b>}{value.id ? '' : t('chungtu:dc_so_moi')}
            {!value.id ? <div className="field" style={{ marginTop: 4 }}><label>{t('chungtu:dc_ly_do')}</label><input className="input" value={dcV.adjustOf.reason} placeholder={t('chungtu:dc_ly_do_goi_y', { so: dcV.adjustOf.docNo })} onChange={(e) => setV({ ...v, adjustOf: { ...dcV.adjustOf!, reason: e.target.value } } as TradeDoc)} /></div>
              : dcV.adjustOf.reason ? <div className="muted">{t('chungtu:dc_ly_do_xem', { ly_do: dcV.adjustOf.reason })}</div> : null}</div>}
          {value.id && <LichSuDieuChinhBan id={value.id} {...(onMoPhieu ? { onOpen: onMoPhieu } : {})} />}
        </div>}
        <div className="mh-panel">
          <h4>Kiểm tra {ro ? null : problems.length ? <span className="badge badge-warn">{problems.length}</span> : <span className="badge badge-ok">ổn</span>}</h4>
          {ro ? <div className="mh-check ok">✓ {v.status === 'cancelled' ? (dcV.adjustedBy ? t('chungtu:xem_da_dc', { so: dcV.adjustedBy.docNo }) : `${t('chungtu:xem_da_huy')}${dcV.huy?.reason ? `: ${dcV.huy.reason}` : ''}`) : v.status === 'approved' ? (onLapDieuChinh ? t('chungtu:xem_da_ghi_dc') : 'Phiếu đã duyệt (đã ghi sổ) — chỉ xem; Bỏ duyệt ở chân phiếu để sửa') : 'Phiếu đã ghi nháp — bấm Sửa để thay đổi; Duyệt (ghi sổ) ở chân phiếu'}</div>
            : problems.length ? problems.map((p) => <div key={p} className="mh-check warn">⚠ {p}</div>)
            : <div className="mh-check ok">✓ Đủ thông tin — bấm Ghi để lưu phiếu</div>}
          {giftWarnings.map((w) => <div key={w} className="mh-check warn" title="Chỉ cảnh báo — vẫn Ghi / Duyệt được; phiếu duyệt sẽ có dòng ở BH18 Tổng quan">⚠ {w}</div>)}
          {!ro && (
            <ol className="mh-guide" style={{ marginTop: 6 }}>
              <li className={v.branchCode ? 'done' : ''}>Chọn <b>chi nhánh</b> và <b>kho</b> {info.isTransfer ? 'xuất / nhận' : v.docType === 'sale' ? 'xuất hàng' : 'nhận hàng'}</li>
              {info.partner && <li className={v.partner?.code ? 'done' : ''}>Chọn <b>{info.partnerLabel.toLowerCase()}</b>{info.partner === 'customer' ? ` (để trống = khách lẻ, chỉ khi ${isReturn ? 'trả' : 'thu'} đủ tiền)` : ''}</li>}
              {isRet
                ? <li className={v.originalDocNo && v.lines.length > 0 ? 'done' : ''}>Bấm <b>Chọn phiếu gốc</b>, tích dòng khách trả, gõ SL — giá, thuế theo phiếu gốc</li>
                : <li className={v.lines.length > 0 && v.lines.every((l) => l.sku && l.qty > 0) ? 'done' : ''}>Thêm <b>dòng hàng</b>: mã, số lượng — tên, ĐVT, giá, thuế tự điền</li>}
              {usePromo && <li className={promo || (v.policyRefs ?? []).length ? 'done' : ''}>Bấm <b>Áp khuyến mại</b> (nếu có chương trình đang chạy)</li>}
              <li><b>{t('ketoan:action.save')}</b> để lưu nháp; <b>Duyệt (ghi sổ)</b> ở chân phiếu để ghi sổ (bút toán, công nợ, kho)</li>
            </ol>
          )}
        </div>
      </> }}
      footer={(bao) => (
        <ChanChungTu lop="kinh-te" tt={ttCt} dangXem={viewing && !readOnly} loi={bao}
          ban={saving || approving || (readOnly && Boolean(dcV.adjustedBy))}
          chanGhi={problems.length ? `Chưa ghi được: ${problems.join('; ')}` : null}
          hienTk={!info.isTransfer ? hienTk : undefined}
          inSlot={printScreen && TRADE_TEMPLATES[v.docType] && value.id ? <PrintButton screen={printScreen} templates={TRADE_TEMPLATES[v.docType]!} title="In phiếu theo nội dung đã ghi (sửa xong bấm Ghi rồi mới in)" getDocs={() => [value]} /> : undefined}
          onGhi={() => onSave(saleInput(v))}
          onSua={() => setViewing(false)}
          /* [2026-12-30 08:14 PM Nguyễn Văn Thủy] VONG-DOI — phiếu mới có quy trình trình duyệt: không hiện Duyệt (ghi sổ) (máy chủ trả 409); Ghi nháp rồi Trình duyệt (đóng góp) */
          {...(canApprove && onApprove && !readOnly && v.status !== 'approved' && !trinhDuyet ? { onGhiSo: () => onApprove(saleInput(v), !value.id || (!viewing && v !== value)) } : {})}
          nhanGhiSo={approving ? 'Đang duyệt…' : dcV.adjustOf ? t('chungtu:ghi_so_dc') : 'Duyệt (ghi sổ)'}
          /* [2026-12-30 02:49 PM Nguyễn Văn Thủy] APPROVAL-FLOW — phiếu bán đã Duyệt cuối là chốt: không Lập điều chỉnh, chỉ Huỷ nháp (đóng góp) */
          {...(onHuy && value.id && value.status === 'draft' ? { onHuy } : {})}
          {...(dcV.adjustOf && !value.id ? { onHuyThaoTac: onClose } : {})}
          onThoat={onClose}
          phai={trinhDuyet && value.id && value.status === 'draft' && viewing && !readOnly
            ? <NutTrinhDuyet nguon={trinhDuyet.nguon} moi={false} nhap onTrinh={async () => { try { await trinhDuyet.trinh(); return true; } catch (e) { void thongBao({ tieuDe: 'Chưa trình duyệt được', noiDung: errorText(e) }); return false; } }} onDone={trinhDuyet.onDone} /> : undefined} />
      )}>
      <DocumentGateBanner advisories={gate.advisories} />
      {!headOpen && (
        <div className="mh-head-mini" data-view-ok onClick={() => setHeadOpen(true)} title="Bấm để mở đầu phiếu">
          <span className="mono">{v.docNo || 'phiếu mới'}</span><span>{dmy(v.docDate)}</span>
          <span><b>{v.branchCode}</b> · kho {khoName}</span>
          {info.partner && <span>{v.partner ? <><b>{v.partner.code}</b> {v.partner.name}</> : info.partner === 'customer' ? 'Khách lẻ' : ''}</span>}
          {v.note && <span className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, flex: 1 }}>{v.note}</span>}
        </div>
      )}
      {headOpen && <ChungTuTabs tabs={theTren} value={curDau} onChange={(x) => setDauTab(x as typeof dauTab)}
        phai={<button type="button" className="btn btn-xs" data-view-ok onClick={() => setHeadOpen(false)} title="Thu gọn đầu phiếu thành một dòng — bảng hàng rộng chỗ hơn">Thu gọn đầu phiếu ▴</button>} />}
      <fieldset disabled={ro} title={khoaTitle} style={{ border: 0, padding: 0, margin: 0, display: headOpen ? undefined : 'none' }}>
        <ChungTuHeader an={curDau !== 'phieu'} tong={{ label: tongLabel, value: money(v.totals.total) || 0 }}
          phai={isSale ? <span className="kcc-hddt"><small className="muted">{t('chungtu:hddt')}</small>{hddt
            ? <span className={`badge ${hddt.status === 'issued' ? 'badge-ok' : hddt.status === 'error' ? 'badge-warn' : 'badge-info'}`}>{hddt.status === 'issued' ? t('ketoan:sale.einvoice.issued', { no: hddt.invoiceNo ?? '' }) : hddt.status === 'issuing' ? t('ketoan:sale.einvoice.issuing') : t('ketoan:sale.einvoice.error')}</span>
            : <span className="muted">{t('chungtu:hddt_chua')}</span>}</span> : undefined}>
          <ChungTuFieldGroup cot={1}>
          {banBuon && <OLyDoBanBuon v={v} ro={ro} onChange={setV} />}
          {info.partner && (
            <Field label={`${info.partnerLabel}${info.partner === 'supplier' ? ' (*)' : ''}`} hint={info.partner === 'customer' ? 'Để trống = Khách lẻ' : undefined}>
              <PartnerPicker value={v.partner?.code ?? ''} activeOnly kind={banBuon ? undefined : info.partner ?? undefined} addKind={info.partner ?? 'customer'} onChange={async (c) => {
                if (!c) return set({ partner: undefined });
                const row = (await api.get<{ code: string; name: string; taxCode?: string | null }[]>('/api/v1/partners', { search: c, pageSize: 5 }).catch(() => [])).find((x) => x.code === c);
                set({ partner: { code: c, name: row?.name ?? c, taxCode: row?.taxCode ?? undefined } });
              }} />
            </Field>
          )}
            {isSale && <Field label={t('ketoan:sale.employee.label')}><NhanVienBan v={bt} set={set} ro={ro} /></Field>}
          </ChungTuFieldGroup>
          <ChungTuFieldGroup cot={2}>
            {info.partner && <Field label={t('chungtu:ten_khach')}><input className="input" readOnly tabIndex={-1} value={v.partner?.name ?? ''} placeholder={info.partner === 'customer' ? t('chungtu:khach_le') : undefined} /></Field>}
            {banBuon && <Field label="MST"><input className="input mono" readOnly tabIndex={-1} value={v.partner?.taxCode ?? ''} /></Field>}
            <Field label={t('ketoan:voucher.description')}><input className="input" value={v.note ?? ''} onChange={(e) => set({ note: e.target.value })} /></Field>
          {info.hasOriginal && (isRet ? (
            <Field label="Phiếu gốc (*)" hint="Phiếu bán đã duyệt của cửa hàng. Khách lẻ: gõ số phiếu rồi bấm Chọn">
              <div className="row" style={{ gap: 4 }}>
                <input className="input mono" style={{ flex: 1 }} value={gocText} placeholder="Số phiếu bán gốc" onChange={(e) => setGocText(e.target.value.toUpperCase())}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (v.branchCode) setChonGoc(gocText.trim()); } }} />
                <button type="button" className="btn btn-sm" disabled={!v.branchCode || (!v.partner?.code && !gocText.trim())}
                  title={!v.branchCode ? 'Chọn cửa hàng trước' : !v.partner?.code && !gocText.trim() ? 'Chọn khách, hoặc gõ số phiếu gốc (khách lẻ)' : 'Mở danh sách phiếu bán đã duyệt để chọn dòng trả'}
                  onClick={() => setChonGoc(gocText.trim())}>Chọn phiếu gốc</button>
              </div>
            </Field>
          ) : <Field label="Phiếu gốc" hint="Số phiếu bán / mua gốc (tham khảo, không bắt buộc)"><input className="input mono" value={v.originalDocNo ?? ''} onChange={(e) => set({ originalDocNo: e.target.value.trim() || undefined })} /></Field>)}
          </ChungTuFieldGroup>
          <ChungTuFieldGroup cot={3}>
            {/* [2026-12-29 03:27 PM Johnny Chu - Chu Hoàng Anh] S047-49 — NT-BH-136 Q1: phiếu bán tách Ngày hạch toán (kỳ ghi sổ, số phiếu) và Ngày chứng từ (khuyến mại, chính sách, voucher) như MH11 */}
            {isSale ? <>
              <Field label={`${t('ketoan:voucher.posting_date')} (*)`}><NgayInput className="input" value={v.docDate} onChange={(e) => set({ docDate: e.target.value })} /></Field>
              <Field label={t('ketoan:voucher.date')} tip={t('chungtu:ngay_ct_tip')}>
                <span className="row" style={{ gap: 4, alignItems: 'center' }}>
                  <NgayInput className="input" value={v.ngayChungTu ?? v.docDate} title={t('chungtu:ngay_ct_tip')}
                    onChange={(e) => { const n = e.target.value; set({ ngayChungTu: n && n !== v.docDate ? n : undefined }); }} />
                  {luiXa > 30 && <CanhBao text={t('chungtu:ngay_ct_lui_xa', { n: luiXa })} />}
                </span>
              </Field>
            </> : <Field label="Ngày (*)"><NgayInput className="input" value={v.docDate} onChange={(e) => set({ docDate: e.target.value })} /></Field>}
            <Field label={t('ketoan:voucher.number')} hint="Để trống: tự cấp khi ghi"><input className="input mono" value={v.docNo} placeholder="Tự cấp khi ghi" onChange={(e) => set({ docNo: e.target.value.trim() })} /></Field>
          {info.partner === 'supplier' && <Field label={t('ketoan:payment.due')}><NgayInput className="input" value={v.dueDate ?? ''} onChange={(e) => set({ dueDate: e.target.value || undefined })} /></Field>}
          </ChungTuFieldGroup>
        </ChungTuHeader>
        {curDau === 'cn-kho' && (
          <div className="kcc-qt">
            <div className="span2"><Field label={info.isTransfer ? 'Chi nhánh xuất (*)' : 'Chi nhánh lập chứng từ (*)'}><BranchPicker value={v.branchCode} onChange={(c) => set({ branchCode: c })} activeOnly /></Field></div>
          <div className="span2"><Field label={info.isTransfer ? 'Kho xuất (*)' : v.docType === 'sale' ? 'Kho xuất hàng (*)' : v.docType === 'sale_return' || v.docType === 'purchase' ? 'Kho nhận hàng (*)' : 'Kho (*)'} hint="Mọi dòng hàng đi theo kho này">
            <ChonKho branchCode={v.branchCode} value={v.warehouseCode ?? ''} disabled={ro} onChange={(c) => set({ warehouseCode: c || undefined })} />
          </Field></div>
          {info.isTransfer && <div className="span2"><Field label="Chi nhánh nhận (*)" hint="Chọn đúng chi nhánh xuất để chuyển giữa hai kho trong cùng chi nhánh"><BranchPicker value={v.toBranchCode ?? ''} onChange={(c) => set({ toBranchCode: c })} activeOnly /></Field></div>}
          {info.isTransfer && <div className="span2"><Field label="Kho nhận (*)">
            <ChonKho branchCode={v.toBranchCode ?? ''} value={v.toWarehouseCode ?? ''} disabled={ro} avoid={v.toBranchCode === v.branchCode ? v.warehouseCode : undefined} onChange={(c) => set({ toWarehouseCode: c || undefined })} />
          </Field></div>}
          {isSale && (
            <Field label={t('ketoan:trade.channel')} hint="Trống = kênh mặc định (Gần shop). Danh mục ở Kênh bán hàng (máy bán POS)">
              <select className="input" value={sx.saleChannel ?? ''} onChange={(e) => {
                const c = channels.find((x) => x.code === e.target.value);
                set({ saleChannel: c?.code, saleChannelName: c?.name } as Partial<TradeDoc>);
              }}>
                <option value="">— kênh mặc định —</option>
                {channels.filter((c) => c.active || c.code === sx.saleChannel).map((c) => <option key={c.code} value={c.code}>{c.name}{c.active ? '' : ' (đã ngừng)'}</option>)}
                {sx.saleChannel && !channels.some((c) => c.code === sx.saleChannel) && <option value={sx.saleChannel}>{sx.saleChannelName ?? sx.saleChannel}</option>}
              </select>
            </Field>
          )}
          {isSale && !banBuon && (
            <Field label="Loại bán" hint={sx.saleType === 'wholesale' ? 'Khuyến mại "chỉ đơn bán sỉ"; ghi sổ mang Lý do xuất bán buôn (BH20 › Cài đặt)' : 'Bán lẻ: khuyến mại theo loại đơn "bán lẻ"'}>
              <select className="input" value={sx.saleType ?? 'retail'} disabled={ro || !canWholesale}
                title={ro ? khoaTitle : !canWholesale ? 'Cần quyền Lập phiếu bán buôn (phieu-ban:wholesale) — nhờ quản trị gán ở HT12' : 'Bán lẻ / Bán buôn: khuyến mại theo loại đơn, lý do xuất bán buôn, ký hiệu hoá đơn bán buôn'}
                onChange={(e) => set({ saleType: e.target.value === 'wholesale' ? 'wholesale' : undefined } as Partial<TradeDoc>)}>
                <option value="retail">Bán lẻ</option><option value="wholesale">Bán buôn</option>
              </select>
            </Field>
          )}
          </div>
        )}
      </fieldset>
      {headOpen && curDau === 'thu' && info.hasPayments && (
        <fieldset className="fgroup" disabled={ro} title={khoaTitle}>
          <legend>{isReturn ? 'Trả tiền khách' : 'Thu tiền'} — để trống = ghi công nợ</legend>
          <div className="full">
            {(v.payments ?? []).map((p, i) => (
              <div key={i} className="row" style={{ gap: 6, marginBottom: 4 }}>
                <div style={{ width: 240 }}><ListPicker items={methodItems} value={p.methodCode} onChange={(c) => set({ payments: (v.payments ?? []).map((x, j) => (j === i ? { ...x, methodCode: c } : x)) })} placeholder={t('ketoan:field.form')} /></div>
                {isSale && nopVaoTk(p.methodCode)}
                <input className="input num" style={{ width: 160 }} value={money(p.amount)} onChange={(e) => { autoPay.current = false; set({ payments: (v.payments ?? []).map((x, j) => (j === i ? { ...x, amount: num(e.target.value) } : x)) }); }} />
                <input className="input" style={{ flex: 1 }} placeholder="Mã giao dịch (nếu có)" value={p.reference ?? ''} onChange={(e) => set({ payments: (v.payments ?? []).map((x, j) => (j === i ? { ...x, reference: e.target.value || undefined } : x)) })} />
                {!ro && <button type="button" className="btn btn-xs" onClick={() => set({ payments: (v.payments ?? []).filter((_, j) => j !== i) })}>×</button>}
              </div>
            ))}
            {!(v.payments ?? []).length && <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Chưa có khoản {isReturn ? 'trả' : 'thu'} — phiếu ghi công nợ.</div>}
            {!ro && <button type="button" className="btn btn-sm" onClick={() => set({ payments: [...(v.payments ?? []), { methodCode: 'TM', amount: Math.max(0, v.totals.total - paid) }] })}>+ Thêm khoản {isReturn ? 'trả' : 'thu'}</button>}
            <span className="muted" style={{ marginLeft: 10, fontSize: 12 }}>Đã {isReturn ? 'trả' : 'thu'} {money(paid) || 0} · còn công nợ {money(Math.max(0, v.totals.total - paid)) || 0}</span>
          </div>
        </fieldset>
      )}
      {headOpen && curDau === 'hoa-don' && isSale && (<>
        <KhungNguoiMua v={bt} set={setNguoiMua} ro={ro} phatHanhBusy={phBusy} {...(readOnly && value.id ? { onPhatHanh: () => void phatHanh() } : {})} />
        {phErr && <div className="mh-bad" style={{ margin: '4px 0' }}>{phErr}</div>}
      </>)}
      {headOpen && curDau === 'hoa-don' && info.hasInvoice && (
        <fieldset className="fgroup" disabled={ro || Boolean(bt.einvoice)} title={khoaTitle}>
          <legend>Hoá đơn (nếu có)</legend>
          {khongHangXuatHd && <div className="full mh-check warn">⚠ {MSG_KHONG_CO_HANG_XUAT_HD} {t('ketoan:vat.no_invoice_all_lines')}</div>}
          <Field label={t('ketoan:invoice.number')}><input className="input mono" value={v.invoice?.no ?? ''} disabled={khongHangXuatHd && !v.invoice?.no} title={khongHangXuatHd ? MSG_KHONG_CO_HANG_XUAT_HD : undefined} onChange={(e) => set({ invoice: e.target.value ? { no: e.target.value.trim(), serial: v.invoice?.serial, date: v.invoice?.date || v.docDate } : undefined })} /></Field>
          <Field label={t('ketoan:invoice.series')}><input className="input mono" value={v.invoice?.serial ?? ''} disabled={!v.invoice} onChange={(e) => v.invoice && set({ invoice: { ...v.invoice, serial: e.target.value.trim() } })} /></Field>
          <Field label={t('ketoan:invoice.date')}><NgayInput className="input" value={v.invoice?.date ?? ''} disabled={!v.invoice} onChange={(e) => v.invoice && set({ invoice: { ...v.invoice, date: e.target.value } })} /></Field>
        </fieldset>
      )}

      <ChungTuTabs kieu="duoi" tabs={theDuoi} value={curDuoi} onChange={(x) => setTab(x as Tab)}
        phai={<button type="button" className="cx-robot" data-view-ok onClick={() => moTroLy(troLyId)} title={t('chungtu:tro_ly_tip')} aria-label={t('chungtu:tro_ly')}><Bot size={18} />{soTroLy > 0 && <i className={!ro && problems.length ? 'bad' : ''}>{soTroLy}</i>}</button>} />

      {curDuoi === 'hang' && (<>
        <div className="mh-lines-wrap">
        <div className="lines-bar" data-view-ok>
          {!ro && <span className="muted" style={{ fontSize: 12 }}>{isRet ? 'Dòng trả lấy từ phiếu gốc: chỉ sửa số lượng (không quá còn trả); giá, chiết khấu, thuế theo phiếu gốc' : 'Gõ mã hoặc tên ở ô Mã hàng (F9: thêm nhanh mặt hàng mới) — tên, ĐVT, giá, thuế tự điền'}</span>}
          {ro && readOnly && <span className="muted" style={{ fontSize: 12 }}>Số lô, hạn dùng do phần mềm cấp lúc ghi sổ (lô hạn gần trước)</span>}
          <span style={{ position: 'relative', marginLeft: 'auto' }}>
            <button type="button" className="btn btn-xs" title="Ẩn / hiện cột của bảng dòng hàng (nhớ theo máy)" onClick={() => setMoCot(!moCot)}>Chọn cột ▾</button>
            {moCot && (
              <div className="card" style={{ position: 'absolute', right: 0, top: '100%', zIndex: 20, padding: 8, minWidth: 190, boxShadow: '0 4px 14px rgba(0,0,0,.15)' }}>
                {COT_TUY_CHON.filter(([k]) => !info.isTransfer || k === 'kho' || k === 'lo' || k === 'hsd' || k === 'ghiChu').map(([k, l]) => (
                  <label key={k} className="checkbox" style={{ display: 'flex', gap: 6 }}><input type="checkbox" checked={hien(k)} onChange={(e) => doiCot(k, e.target.checked)} /> {l}</label>
                ))}
              </div>
            )}
          </span>
        </div>
        <div className="kp-lines-box mh-lines-box">
          {(() => {
            type Cot = { k: string; th: ReactNode; w?: number; title?: string; td: (l: TradeLine, i: number) => ReactNode; foot?: () => ReactNode };
            const money0 = (n: number) => money(n) || (n === 0 ? '' : String(n));
            const locked = (l: TradeLine) => ro || l.isGift || isRet;
            const cots: Cot[] = [
              // [2026-12-12 Nguyễn Văn Thủy] TACHZ — cột Z: dòng không xuất hoá đơn, Ghi xong hỏi tách bill Z (đóng góp)
              // [2026-12-15 01:15 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột "Xuất VAT" (mặc định tích) thay cột Z — bỏ tích = dòng không hoá đơn, Ghi xong hỏi
              // tách sang phiếu số + "Z"; đổi ô cần quyền Bỏ tích Xuất VAT (đóng góp)
              ...(coCotXuatVat ? [{
                // [2026-12-23 03:25 PM Nguyễn Văn Thủy] LOI-HDSD-#45 — nới cột Xuất VAT, Mã hàng (mã 9 số), Thành tiền gồm thuế; tiêu đề được xuống dòng, không cắt chữ (đóng góp)
                k: 'xuatVat', w: 72, title: 'Xuất VAT — tích (mặc định): dòng có hoá đơn, kê khai GTGT. Bỏ tích: không hoá đơn — Ghi xong tách sang phiếu số + "Z" (cùng khách); vẫn ghi doanh thu, giá vốn, tồn kho',
                th: <span style={{ display: 'block', textAlign: 'center' }}>{t('ketoan:vat.export')}</span>,
                td: (l: TradeLine, i: number) => <XuatVatO value={xuatVatCua(l)} khoa={ro || laPhieuKhongHd || laMaZ(l.sku) || Boolean(v.xuatVatKhoa)}
                  lyDoKhoa={laPhieuKhongHd ? t('ketoan:vat.z_doc_locked') : laMaZ(l.sku) ? t('ketoan:vat.z_item_locked') : v.xuatVatKhoa ? MSG_XUAT_VAT_DA_KHOA : undefined}
                  onChange={(x) => setLine(i, { xuatVat: x })} />,
              }] : []),
              { k: 'stt', th: '#', w: 34, td: (_l, i) => <span style={{ display: 'block', textAlign: 'center' }}>{i + 1}</span> },
              { k: 'ma', th: 'Mã hàng', w: 140, td: (l, i) => (ro || isRet ? <span className="mono" title={l.originalLineKey ? 'Dòng lấy từ phiếu gốc' : undefined}>{l.sku}</span> : <ItemPicker value={l.sku} onChange={(c) => void pickItem(i, c)} hideName canAdd stockBranch={v.branchCode ?? ''} stockWarehouse={khoCodeOf(khoAll, v.branchCode, v.warehouseCode)} />) },
              { k: 'ten', th: 'Tên hàng', td: (l, i) => <input className="input" value={l.name} disabled={ro || isRet} title={isRet ? 'Theo phiếu gốc' : khoaTitle} onChange={(e) => setLine(i, { name: e.target.value })} /> },
              {
                k: 'dvt', th: 'ĐVT', w: 90, title: 'Đơn vị tính theo danh mục mặt hàng; dưới ô là quy cách quy đổi', td: (l, i) => (<>
                  {ro || isRet || !(units[l.sku]?.length) ? <input className="input" value={l.unit} disabled={ro || isRet} title={isRet ? 'Theo phiếu gốc' : khoaTitle} onChange={(e) => setLine(i, { unit: e.target.value })} />
                    : <select className="input" value={l.unit} onChange={(e) => setUnit(i, l, e.target.value)} title="Đổi ĐVT: đơn giá quy theo tỉ lệ quy đổi">
                      {!units[l.sku]!.some((u) => u.unit === l.unit) && <option value={l.unit}>{l.unit || '—'}</option>}
                      {units[l.sku]!.map((u) => <option key={u.unit} value={u.unit}>{u.unit}</option>)}
                    </select>}
                  {quyCach(l) && <div className="muted" style={{ fontSize: 10.5, whiteSpace: 'nowrap' }}>{quyCach(l)}</div>}
                </>),
              },
              ...(hien('kho') ? [{
                k: 'kho', th: 'Phân kho', w: info.isTransfer ? 200 : 110, title: 'Kho xuất / nhận của dòng (trống = kho ở đầu phiếu); phiếu đã duyệt: kho theo phân lô thực tế',
                td: (l: TradeLine, i: number) => { const w = [...new Set(lotOf(l, i).map((x) => x.warehouse).filter(Boolean))]; return <span className="muted" style={{ fontSize: 12 }}>{w.length ? w.join(', ') : l.warehouseCode ? khoLabel(khoAll, l.warehouseCode) : khoName}</span>; },
              }] : []),
              {
                k: 'sl', th: 'SL', w: 80, title: isRet ? 'Số lượng khách trả — không quá Còn trả của dòng gốc' : 'Số lượng theo ĐVT của dòng', td: (l, i) => (<>
                  <NumInput value={l.qty} disabled={ro} title={khoaTitle} onChange={(n) => (isRet ? setRetQty(i, l, n ?? 0) : setLine(i, { qty: n ?? 0 }))} />
                  {!ro && isRet && l.originalLineKey && retInfo[l.originalLineKey] && <div className="muted" style={{ fontSize: 11 }} title="SL bán − đã trả ở các phiếu trả đã duyệt">còn trả {retInfo[l.originalLineKey]!.returnable.toLocaleString('vi-VN')}</div>}
                  {/* Bán vượt tồn theo sổ của kho đã chọn: chỉ cảnh báo (máy bán cũng không chặn). */}
                  {/* NT-BH-124: dòng bỏ tích Xuất VAT so tồn không hoá đơn, dòng có Xuất VAT so tồn có hoá đơn. */}
                  {!ro && v.docType === 'sale' && quotes[l.sku] && l.qty * (quotes[l.sku]!.ratio || 1) > tonLoai(l) && (
                    <div className="muted" style={{ color: 'var(--warn, #b45309)', fontSize: 11 }} title={xuatVatCua(l) ? 'Tồn có hoá đơn của kho đã chọn (ĐVT nhỏ nhất)' : 'Tồn không hoá đơn (Z) của kho đã chọn (ĐVT nhỏ nhất)'}>tồn còn {tonLoai(l).toLocaleString('vi-VN')}</div>
                  )}
                </>),
              },
              ...(!info.isTransfer ? [
                { k: 'gia', th: 'Đơn giá', w: 105, title: 'Đơn giá trước thuế (có thể có số lẻ)', td: (l: TradeLine, i: number) => <NumInput value={l.unitPrice} disabled={locked(l)} title={isRet ? 'Theo phiếu gốc' : 'Đơn giá có thể có số lẻ: gõ dấu phẩy, vd 506.018,52'} onChange={(n) => setLine(i, { unitPrice: n ?? 0 })} /> },
                ...(hien('ckpct') ? [{
                  k: 'ckpct', th: 'CK %', w: 64, title: 'Tỉ lệ chiết khấu trên (SL × đơn giá); gõ % thì ô Chiết khấu tự tính, gõ Chiết khấu thì % tính lại',
                  td: (l: TradeLine, i: number) => <NumInput value={ckPct(l) || undefined} disabled={locked(l) || Boolean(l.policyRef)} title={l.policyRef ? 'Giảm theo chương trình — đổi ở khối Khuyến mại' : isRet ? 'Theo phiếu gốc' : '0 – 100'}
                    onChange={(n) => { const p = Math.min(100, Math.max(0, n ?? 0)); setLine(i, { discount: Math.round(((l.qty || 0) * (l.unitPrice || 0) * p) / 100) }); }} />,
                }] : []),
                {
                  k: 'ck', th: 'Chiết khấu', w: 95, title: 'Tiền chiết khấu trước thuế của dòng', td: (l: TradeLine, i: number) => (<>
                    <input className="input num" value={money(l.discount)} disabled={locked(l) || Boolean(l.policyRef)} title={l.policyRef ? `Giảm theo chương trình ${l.policyRef.key} (bản ${l.policyRef.version}) — đổi ở khối Khuyến mại & voucher (Trợ lý)` : isRet ? 'Theo tỉ lệ chiết khấu dòng gốc' : undefined} onChange={(e) => setLine(i, { discount: num(e.target.value) })} />
                    {l.policyRef && <div className="muted mono" style={{ fontSize: 11 }} title={`Chương trình ${l.policyRef.key} bản ${l.policyRef.version}`}>KM {l.policyRef.key}</div>}
                    {/* NT-BH-130 P4: giảm tay (không theo chương trình) ghi lý do như máy bán — sổ mang lý do ở ghi chú dòng. */}
                    {isSale && !l.policyRef && !l.isGift && (l.discount ?? 0) > 0 && (
                      <input className="input" style={{ marginTop: 2, fontSize: 11 }} value={l.manualReason ?? ''} disabled={ro} placeholder={t('ketoan:sale.line.manual_reason')} title={t('ketoan:sale.line.manual_reason_hint')}
                        onChange={(e) => setLine(i, { manualReason: e.target.value || undefined })} />
                    )}
                    {l.isGift && l.loyaltyReward && <div className="muted" style={{ fontSize: 11 }}>{t('ketoan:sale.line.loyalty_gift')}</div>}
                  </>),
                },
                { k: 'tien', th: 'Tiền hàng', w: 105, title: 'SL × đơn giá − chiết khấu (trước thuế)', td: (l: TradeLine) => <span className="num" style={{ display: 'block' }}>{l.isGift ? <span className="muted">tặng</span> : money(l.amountBeforeTax)}</span>, foot: () => <b>{money(v.totals.beforeTax)}</b> },
                ...(hien('thue') ? [{ k: 'thue', th: 'Thuế', w: 90, title: 'Loại thuế GTGT của dòng', td: (l: TradeLine, i: number) => <ChonThue value={l.taxCode} ngay={v.docDate} disabled={ro || isRet} title={ro ? 'Phiếu đang ở chế độ xem — không đổi được loại thuế' : isRet ? 'Theo phiếu gốc' : undefined} onChange={(c) => chonThue(i, c)} /> }] : []),
                ...(hien('tienThue') ? [{ k: 'tienThue', th: 'Tiền thuế', w: 90, title: 'Tiền hàng × thuế suất', td: (l: TradeLine) => <span className="num" style={{ display: 'block' }}>{money(l.taxAmount)}</span>, foot: () => <b>{money(v.totals.tax)}</b> }] : []),
                ...(hien('gomThue') ? [{ k: 'gomThue', th: 'Thành tiền gồm thuế', w: 130, title: 'Tiền hàng + tiền thuế của dòng', td: (l: TradeLine) => <span className="num" style={{ display: 'block' }}>{l.isGift ? '' : money0(l.amountBeforeTax + (l.taxAmount ?? 0))}</span>, foot: () => <b>{money(v.totals.total)}</b> }] : []),
                // [2026-12-22 07:47 PM Võ Hoàng] S047-49 — cột TK Nợ / TK Có CHỈ HIỂN THỊ (bút toán Kernel đã ghi), bật / tắt bằng "Hiển thị tài khoản" ở chân (đóng góp)
                // BAN-BUON: chứng từ Bán buôn — ba cột TK sửa được trên dòng (ngầm định theo lý do ở ACC41); sổ theo TK trên dòng
                ...(coCotTk && banBuon ? O_TK.map((o) => ({ k: `tk-${o.k}`, th: o.th, w: 110, title: o.tip, td: (l: TradeLine, i: number) => (ro
                  ? <span className="mono">{tkCuaDong(l, ldBb, o.k)}</span>
                  : <AccountPicker postingOnly value={tkCuaDong(l, ldBb, o.k)} onChange={(c) => setLine(i, { accounts: { ...((l as TradeLine & { accounts?: TkDong }).accounts ?? {}), [o.k]: c || undefined } } as Partial<TradeLine>)} />) })) : []),
                ...(coCotTk && !banBuon ? [
                  { k: 'tkNo', th: t('ketoan:account.debit'), w: 90, title: t('chungtu:hien_tk_tip'), td: (l: TradeLine) => <OTaiKhoan ma={tkDong(l.sku)?.no} /> },
                  { k: 'tkCo', th: t('ketoan:account.credit'), w: 90, title: t('chungtu:hien_tk_tip'), td: (l: TradeLine) => <OTaiKhoan ma={tkDong(l.sku)?.co} /> },
                ] : []),
              ] : []),
              ...(hien('lo') ? [{ k: 'lo', th: 'Số lô', w: 120, title: 'Lô phần mềm cấp lúc ghi sổ (hạn gần trước) — chỉ xem; phiếu nháp để trống', td: (l: TradeLine, i: number) => { const x = lotOf(l, i); return <span className="mono" style={{ fontSize: 12 }} title={readOnly ? undefined : 'Lô cấp lúc duyệt (hạn gần trước)'}>{x.length === 1 ? x[0]!.lotNo : x.map((y) => `${y.lotNo} (${y.qty.toLocaleString('vi-VN')})`).join(', ')}</span>; } }] : []),
              ...(hien('hsd') ? [{ k: 'hsd', th: 'Hạn dùng', w: 90, title: 'Hạn dùng sớm nhất của các lô của dòng — chỉ xem', td: (l: TradeLine, i: number) => { const d = lotOf(l, i).map((x) => x.expDate).filter((x): x is string => Boolean(x)).sort()[0]; return <span style={{ fontSize: 12 }}>{d ? dmy(d) : ''}</span>; } }] : []),
              ...(hien('ghiChu') ? [{ k: 'ghiChu', th: 'Ghi chú', w: 150, title: 'Ghi chú của dòng', td: (l: TradeLine, i: number) => <input className="input" value={l.note ?? ''} disabled={ro} title={khoaTitle} onChange={(e) => setLine(i, { note: e.target.value || undefined })} /> }] : []),
              { k: 'bo', th: '', w: 34, td: (_l: TradeLine, i: number) => (!ro ? <button type="button" className="btn btn-xs" title={t('ketoan:action.remove_line')} onClick={() => set({ lines: v.lines.filter((_, j) => j !== i) })}>×</button> : null) },
            ];
            const minWidth = cots.reduce((s2, c) => s2 + (c.w ?? 220), 0);
            const firstFoot = cots.findIndex((c) => c.foot);
            return (
              <table className="mh-lines" style={{ width: '100%', minWidth }}>
                <thead><tr>{cots.map((c) => <th key={c.k} style={c.w ? { width: c.w, whiteSpace: 'normal', overflow: 'visible', textOverflow: 'clip' } : undefined} title={c.title}>{c.th}</th>)}</tr></thead>
                <tbody>
                  {v.lines.map((l, i) => <tr key={l.lineKey}>{cots.map((c) => <td key={c.k}>{c.td(l, i)}</td>)}</tr>)}
                  {!v.lines.length && <tr><td colSpan={cots.length} className="muted" style={{ textAlign: 'center', padding: 12 }}>Chưa có dòng hàng{ro ? '' : isRet ? ' — bấm "Chọn phiếu gốc"' : ' — bấm "+ Thêm dòng"'}</td></tr>}
                </tbody>
                {!info.isTransfer && firstFoot > 0 && (
                  <tfoot><tr>
                    <td colSpan={firstFoot} style={{ textAlign: 'right' }}><b>{t('grid.sum')}</b></td>
                    {cots.slice(firstFoot).map((c) => <td key={c.k} className="num">{c.foot?.()}</td>)}
                  </tr></tfoot>
                )}
              </table>
            );
          })()}
        </div>
        </div>
        <ChungTuDuoiLuoi
          trai={<>
            {!ro && (
              <div className="db-nut" data-view-ok>
                {!isRet && <button type="button" className="ct-link" onClick={addLine}>{t('ketoan:action.add_line_plus')}</button>}
                {isRet && (
                  <button type="button" className="ct-link" disabled={!v.branchCode || (!v.partner?.code && !gocText.trim() && !v.originalDocNo)}
                    title={!v.branchCode ? 'Chọn cửa hàng trước' : 'Chọn phiếu bán gốc, tích dòng khách trả — không gõ mã hàng tay'}
                    onClick={() => setChonGoc(v.originalDocNo ?? gocText.trim())}>{v.lines.length ? 'Thêm dòng từ phiếu gốc' : 'Chọn phiếu gốc'}</button>
                )}
                {v.lines.length > 0 && <button type="button" className="ct-link" title={t('chungtu:xoa_het_dong_tip')} onClick={() => set({ lines: [] })}>{t('chungtu:xoa_het_dong')}</button>}
              </div>
            )}
        {(showPromo || showVoucher) && (
          <div className="mh-panel">
            <h4>Khuyến mại & voucher</h4>
            {showPromo && (<>
              <div className="muted" style={{ fontSize: 11.5, marginBottom: 4 }}>Khuyến mại — Core tính như máy bán</div>
              {!ro && (
                <div className="kp-km-row">
                  <button type="button" className="btn btn-sm" disabled={promoBusy || !promoReady}
                    title={!v.branchCode ? 'Chọn cửa hàng trước' : !promoReady ? 'Thêm ít nhất một dòng hàng có số lượng' : promoBusy ? 'Đang tính, chờ kết quả' : 'Tính chương trình bán (BH12) + khuyến mại (BH18) đang chạy ở cửa hàng tại ngày phiếu'}
                    onClick={() => void runPromo()}>{promoBusy ? 'Đang tính…' : promo ? 'Áp khuyến mại lại' : 'Áp khuyến mại'}</button>
                  <input className="input mono" placeholder="Mã giảm giá (nếu có)" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} />
                  {(promo || (v.policyRefs ?? []).length > 0) && <button type="button" className="btn btn-sm" title="Bỏ mọi khuyến mại đã áp (dòng quà, tiền giảm)" onClick={() => { setPromo(null); setV(clearPromo(v)); }}>Bỏ khuyến mại</button>}
                </div>
              )}
              {!ro && promoStale && <div style={{ color: 'var(--warn, #b45309)', fontSize: 12, marginTop: 4 }}>Đã đổi dòng hàng / cửa hàng / ngày sau khi áp — bấm Áp khuyến mại lại</div>}
              {promoErr && <div className="alert alert-bad" style={{ marginTop: 6 }}>{promoErr}</div>}
              {promo && (
                <table className="grid-table" style={{ width: '100%', marginTop: 6 }}>
                  <thead><tr><th style={{ width: 30 }} title="Bỏ chọn = không áp chương trình này" /><th style={{ width: 110 }}>{t('ketoan:trade.program')}</th><th>{t('ketoan:field.result')}</th></tr></thead>
                  <tbody>
                    {promo.result.applied.map((a) => (
                      <tr key={a.policyRef.key}>
                        <td style={{ textAlign: 'center' }}><input type="checkbox" checked={promo.keys.has(a.policyRef.key)} title="Bỏ chọn = không áp chương trình này" onChange={(e) => togglePromo(a.policyRef.key, e.target.checked)} /></td>
                        <td className="mono" title={`${a.ruleContract} · bản ${a.policyRef.version}`}>{a.policyRef.key}</td>
                        <td>{a.explain}</td>
                      </tr>
                    ))}
                    {promo.result.skipped.map((x) => (
                      <tr key={`s-${x.key}`} className="muted"><td /><td className="mono">{x.key}</td><td>Không áp: {x.reason}</td></tr>
                    ))}
                    {!promo.result.applied.length && !promo.result.skipped.length && <tr><td colSpan={3} className="muted">Không có chương trình nào đang chạy ở cửa hàng này tại ngày phiếu</td></tr>}
                  </tbody>
                </table>
              )}
              {!promo && (v.policyRefs ?? []).length > 0 && (
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Đã áp: {(v.policyRefs ?? []).map((p) => `${p.key} (bản ${p.version})`).join(', ')}</div>
              )}
            </>)}
            {showVoucher && (
              <div style={showPromo ? { borderTop: '1px solid var(--line-soft)', marginTop: 8, paddingTop: 6 } : undefined}>
                <div className="muted" style={{ fontSize: 11.5, marginBottom: 4 }}>Voucher — trừ lúc duyệt</div>
                {!ro && (
                  <div className="kp-km-row">
                    <input className="input mono" placeholder="Mã voucher (nhiều mã: cách nhau dấu cách)" value={voucherText}
                      onChange={(e) => setVoucherText(e.target.value.toUpperCase())} />
                    <button type="button" className="btn btn-sm" disabled={vBusy || !voucherCodes.length || !v.branchCode}
                      title={!voucherCodes.length ? 'Nhập mã voucher trước' : !v.partner?.code ? 'Voucher gắn SĐT khách — chọn khách trước' : 'Kiểm mã và tính số được giảm (chưa ghi, chưa giữ mã)'}
                      onClick={() => void checkVoucher()}>{vBusy ? 'Đang kiểm…' : 'Kiểm voucher'}</button>
                  </div>
                )}
                {!ro && vCheck && vCheck.sig !== vSig && <div style={{ color: 'var(--warn, #b45309)', fontSize: 12, marginTop: 4 }}>Đã đổi mã / khách / dòng hàng sau khi kiểm — bấm Kiểm voucher lại</div>}
                {vCheck?.error && vCheck.sig === vSig && <div className="alert alert-bad" style={{ marginTop: 6 }}>{vCheck.error}</div>}
                {vCheck?.result && vCheck.sig === vSig && (
                  <div className="alert alert-ok" style={{ marginTop: 6 }}>
                    {vCheck.result.vouchers.map((x) => `${x.code} (${x.campaignName}): ${x.kind === 'discount' ? 'giảm' : 'thanh toán'} ${money(x.amount) || 0}`).join(' · ')}
                    {' — '}tổng phiếu {money(vCheck.result.before.total) || 0} → <b>{money(vCheck.result.after.total) || 0}</b>
                    {vCheck.result.payment > 0 && <> · voucher hãng trả {money(vCheck.result.payment)}</>}
                  </div>
                )}
                {ro && appliedVouchers.length > 0 && (
                  <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Đã áp: {appliedVouchers.map((x) => `${x.code} ${x.kind === 'discount' ? 'giảm' : 'thanh toán'} ${money(x.amount) || 0}`).join(' · ')}</div>
                )}
                {ro && !appliedVouchers.length && voucherCodes.length > 0 && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Mã: {voucherCodes.join(', ')}</div>}
              </div>
            )}
          </div>
        )}
          </>}
          phai={!info.isTransfer ? <ChungTuSummary lines={[
            { key: 'hang', label: t('chungtu:tong_tien_hang'), value: money(gross) || 0 },
            ...(lineDiscount ? [{ key: 'ck', label: t('ketoan:amount.discount'), value: `− ${money(lineDiscount)}` }] : []),
            { key: 'truoc-thue', label: 'Tiền trước thuế', value: money(v.totals.beforeTax) || 0 },
            { key: 'thue', label: t('ketoan:tax.vat'), value: money(v.totals.tax) || 0 },
            { key: 'tong', label: tongLabel, value: money(v.totals.total) || 0, strong: true },
            ...(voucherDiscount > 0 ? [{ key: 'vc-giam', label: 'Giảm voucher (lúc duyệt)', title: 'Voucher trừ lúc duyệt', value: `− ${money(voucherDiscount)}` }] : []),
            ...(voucherPayment > 0 ? [{ key: 'vc-tra', label: 'Voucher hãng trả', value: money(voucherPayment) }] : []),
            ...(info.hasPayments ? [
              { key: 'da-thu', label: isReturn ? t('chungtu:da_tra') : t('chungtu:da_thu'), value: money(paid) || 0 },
              { key: 'con-no', label: 'Còn công nợ', value: money(Math.max(0, v.totals.total - paid)) || 0 },
            ] : []),
          ]} /> : undefined} />
      </>)}

      {curDuoi === 'ship' && isSale && <div className="kcc-the-noi"><KhungShip v={bt} set={set} ro={ro} methods={methodItems} onThemPhiShip={themPhiShip} /></div>}
      {curDuoi === 'diem' && isSale && <div className="kcc-the-noi"><KhungDiem v={bt} set={set} ro={ro} /></div>}
      {(curDuoi === 'but-toan' || curDuoi === 'nhat-ky') && dinhKhoanKey && <div className="kcc-the-noi" data-view-ok><DinhKhoanTheoKhoa docKey={dinhKhoanKey} phan={curDuoi} /></div>}
      {chonGoc !== null && v.branchCode && (
        <ChonPhieuGoc branchCode={v.branchCode} partnerCode={v.partner?.code} search={chonGoc || undefined} onPick={pickReturn} onClose={() => setChonGoc(null)} />
      )}
    </KhungChungTu>
  );
}
