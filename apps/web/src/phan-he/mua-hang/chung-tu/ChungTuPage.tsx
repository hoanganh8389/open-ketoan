/**
 * CHỨNG TỪ MUA HÀNG (màn MH11 Tổng hợp mua hàng; trước là MH03) — một danh sách cho mọi chứng từ phía mua (bảng purchase_documents, phân biệt bằng loại).
 * Lọc theo loại, trạng thái, nhà cung cấp, khoảng ngày; cột "Cần xử lý" ghi bằng chữ việc cần xử lý của phiếu chưa duyệt
 * (kết quả kiểm tra lúc lưu, rê chuột xem đủ). Bấm đúp mở phiếu.
 * Liên kết: ?mo=<id | số phiếu> mở phiếu · ?moi=<loại> phiếu mới · ?ncc=<mã NCC> lọc + điền sẵn NCC (mở từ hồ sơ NCC) ·
 * ?nhan-tu=<id đơn đặt> lập phiếu nhập từ đơn (chép phần còn lại) · ?tu-hoa-don=<id hoá đơn NCC> lập phiếu nhập từ hoá đơn NCC (MH22) · ?nhap-excel=1 mở hộp nhập Excel.
 * Nút In (mẫu theo loại phiếu, mauIn.tsx): bảng chưa chọn được nhiều dòng nên in phiếu đang chọn.
 */
import { dongTuPhieuNhap, dsPhieuNhapCho } from './NhapTruoc';
import { dongChungTu } from '@/lib/trangThai';
import { RefreshCw } from 'lucide-react';
import { chiPhiMuaTheoPhieu } from '../du-lieu/chi-phi-mua';
import { nhanBanPhieu, phieuDieuChinh } from '../du-lieu/nhan-ban';
import { laCongNo } from './TraTienTheoHoaDon';
import { TraTienChung } from '@/features/vouchers/TraTienChung';
import { hoiXacNhan, thongBao } from '@/components/khung/HopXacNhan';
// [2026-12-02 11:06 AM kiennt] NT-MH-039 — MH11 kiểu gọn (đóng góp)
import { ChucNangDong, type LuaChonThem } from '@/components/khung/NutMenu';
import { useBoLoc } from '@/components/khung/LocGon';
import { useNutBang } from '@/components/khung/HopThoaiChung';
import { TheDanhSach, ThanhDanhSach } from '@/components/khung/ThanhDanhSach';
import { BoLocCuaToi } from '@/components/khung/BoLocCuaToi';
import { boLocTuUrl, chuoiBoLoc, coBoLocTrenUrl, ganBoLoc, MH11_META, type BoLocMH11 } from './mh11Url';
// [2026-12-14 02:10 PM Võ Hoàng] PHASE-047 — S047-4: bảng xem nhanh vẽ bằng bảng nhỏ chung (R-VF-2, SC-UI-4) (đóng góp)
import { BangNho } from '@/components/khung';
import { HelpDrawer } from '@/components/HelpDrawer';
import { workBranch } from '@/lib/workBranch';
import { restoreDock, useMoLaiHopThoai } from '@/layout/WindowDock';
import { cloneElement, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { COST_TYPES, ORDER_INVOICE_LABEL, invoiceDueDate, invoiceKey, invoiceLabel, invoicesOf, invoicePlanText, deliveryBranches, orderInvoice, orderProgress, orderProgressByBranch, receiptFromOrder, type InvoicePlan, type OrderInvoice, type PDoc } from '@bizcity/mua-hang-domain';
import { nhapMuaCuaDon } from './nhapMuaCuaDon';
import { useDimension } from '@/components/voucher/lookups';
import { PageHeader } from '@/components/PageHeader';
import { NutTao } from '@/components/NutTao';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading } from '@/components/ui';
import { PartnerPicker } from '@/components/pickers';
import { ALL_ROWS, api, errorText } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import { trangThaiVung } from './trangThaiVung';
import type { Policy } from '@bizcity/mua-hang-domain';
import { donTuChinhSach } from '../chinh-sach/don-dat';
import { GOODS_KINDS, KIND_LABEL, P, STATUS_LABEL, TAX_LABEL, lastUsed, nhapNgoaiDon, purchaseApi, today, useMuaHang, useNames, vnd, type StoredDoc } from '../du-lieu';
import { dmy } from '../chung';
import { KhungXemNhanh, useCaoBangKeo } from '@/components/BangXemNhanh';
import { NhapLoi } from './NhapLoi';
import { DANG_DUYET, KhauDuyet, nhanTrangThaiKhau } from './KhauDuyet'; // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — khâu duyệt QT.KS.02 (đóng góp)
import { PhieuMuaForm, type GiuPhieuMua } from './PhieuMuaForm';
import { NhapExcel } from './NhapExcel';
import { receiptPartsFromInvoice } from '../hoa-don/api';
import { XemTheoMaHang } from './XemTheoMaHang';
import { congNo, tienPhieu } from './tienPhieu';
import { TongHopTheoNhom } from '../tong-hop/TongHopMuaPage';
import { LocKho, matchKho, useKhoOf, type KhoFilter } from '../thanh-phan/LocKho';
import { FilterLayout } from '@/components/ReportPanel';
import { BranchSelect, DateRange } from '@/components/filters';
import { ChonNhomHang, useLocNhomHang } from '@/components/CayNhomHang';
import { NccInfo } from '../thanh-phan/NccInfo';
import { PrintButton } from '@/components/print';
import { layPhieuIn, mauInCua } from './mauIn';
import { useScreenActions } from '@/lib/screenActions';
import { nutChinh, nutPhu, type QuyenMH11 } from './quyenDong';
import { HopDongMuaPage, hopDongMoiPath } from '../hop-dong/HopDongPage';
import { NgayInput } from '@/components/NgayInput';

/** Hoá đơn của phiếu nhập theo kế hoạch của đơn. */
// [2026-12-11 Nguyễn Văn Thủy] HOADONZ — thêm Bảng kê; không hoá đơn gọi là Z (đóng góp)
type HdPhieu = 'co' | 'bang-ke' | 'thieu' | 'cho' | 'qua-han' | 'khong';
const HD_PHIEU: Record<HdPhieu, string> = { co: 'Đã có HĐ', 'bang-ke': 'Bảng kê', thieu: 'Thiếu HĐ', cho: 'Chờ HĐ (Z)', 'qua-han': 'Quá hạn HĐ (Z)', khong: 'Z — không HĐ' };
// [2026-12-07 Nguyễn Văn Thủy] gọn theo mẫu: chỉ lập 5 loại chứng từ mua (đổi hàng = trả lại + mua; quà ngoài HĐ = mua hàng; ứng trước / trả tiền NCC ở Quỹ;
//   xuất quà sau này là chuyển kho theo mục đích). Chứng từ cũ các loại đã bỏ vẫn xem ở Tất cả / thẻ gần nghĩa (đóng góp)
const GROUPS: [string, string, PDoc['kind'][]][] = [
  ['all', 'Tất cả', []], ['hop-dong', 'Hợp đồng', []], ['order', 'Đơn đặt hàng', ['order']], ['receipt', 'Mua hàng', ['receipt', 'cost', 'gift_in', 'exchange']],
  ['return', 'Trả lại hàng mua', ['return']], ['rebate', 'Giảm giá hàng mua', ['rebate']], ['payment', 'Trả tiền NCC', ['payment', 'prepayment']],
];
// [2026-11-15 Nguyễn Văn Thủy] cột mặc định theo loại phiếu — chỉ cột có nghĩa với loại đó; cột khác bật ở nút "Cột" (đóng góp)
const COT_MAC_DINH: Record<string, string[]> = {
  all: ['docDate', 'docNo', 'status', 'ledgerState', 'kind', 'partnerFull', 'contract', 'branch', 'nhan', 'total', 'checks'],
  order: ['docDate', 'docNo', 'status', 'receiptState', 'progress', 'invoiceState', 'invPlan', 'partnerFull', 'contract', 'branch', 'nhan', 'workBranch', 'kho', 'total', 'checks'],
  receipt: ['docDate', 'docNo', 'status', 'ledgerState', 'kind', 'partnerFull', 'contract', 'branch', 'nhan', 'ref', 'invPlan', 'invoice', 'beforeTax', 'tax', 'total', 'due', 'debtLeft', 'checks'],
  return: ['docDate', 'docNo', 'status', 'ledgerState', 'kind', 'partnerFull', 'contract', 'branch', 'ref', 'total', 'checks'],
  payment: ['docDate', 'docNo', 'status', 'ledgerState', 'kind', 'partnerFull', 'contract', 'branch', 'ref', 'total', 'checks'],
  cost: ['docDate', 'docNo', 'status', 'ledgerState', 'costItem', 'partnerFull', 'contract', 'branch', 'ref', 'beforeTax', 'tax', 'total', 'due', 'debtLeft'],
  rebate: ['docDate', 'docNo', 'status', 'ledgerState', 'partnerFull', 'contract', 'branch', 'ref', 'total'],
};
/** Cột theo loại phiếu: cột mặc định đứng trước theo đúng thứ tự khai, cột khác ẩn (bật ở nút "Cột"). */
function cotTheoLoai<T extends { key: string; hidden?: boolean }>(cols: T[], group: string): T[] {
  const want = COT_MAC_DINH[group] ?? COT_MAC_DINH.all!;
  const pos = (k: string) => { const i = want.indexOf(k); return i < 0 ? 999 : i; };
  return [...cols].sort((a, b) => pos(a.key) - pos(b.key)).map((c) => ({ ...c, hidden: !want.includes(c.key) }));
}
// [2026-12-02 11:06 AM kiennt] NT-MH-039 — MH11 gọn: ít cột mặc định (Trạng thái gộp cột Phiếu + Sổ; cột Chức năng cuối); cột khác bật ở nút Cột (đóng góp)
const COT_GON: Record<string, string[]> = {
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — thứ tự cột chuẩn: ô chọn · ngày hạch toán · số CT · số HĐ · NCC · tổng TT · chi phí mua · giá trị nhập kho · TT nhận HĐ · TT thanh toán · loại · trạng thái · chức năng (đóng góp)
  all: ['chon', 'docDate', 'docNo', 'invoice', 'partnerFull', 'total', 'chiPhi', 'giaTriKho', 'invPlan', 'debtState', 'kind', 'trangThai', 'action'],
  order: ['chon', 'docDate', 'docNo', 'partnerFull', 'total', 'trangThai', 'receiptState', 'action'],
  receipt: ['chon', 'docDate', 'docNo', 'invoice', 'partnerFull', 'total', 'chiPhi', 'giaTriKho', 'invPlan', 'debtState', 'kind', 'trangThai', 'action'],
  return: ['chon', 'docDate', 'docNo', 'invoice', 'partnerFull', 'total', 'debtState', 'kind', 'trangThai', 'action'],
  money: ['chon', 'docDate', 'docNo', 'kind', 'partnerFull', 'total', 'trangThai', 'action'],
  gift: ['chon', 'docDate', 'docNo', 'kind', 'partnerFull', 'total', 'trangThai', 'action'],
  adjust: ['chon', 'docDate', 'docNo', 'invoice', 'kind', 'partnerFull', 'total', 'trangThai', 'action'],
};
function cotGon<T extends { key: string; hidden?: boolean }>(cols: T[], group: string): T[] {
  const want = COT_GON[group] ?? COT_GON.all!;
  const pos = (k: string) => { const i = want.indexOf(k); return i < 0 ? 999 : i; };
  return [...cols].sort((a, b) => pos(a.key) - pos(b.key)).map((c) => ({ ...c, hidden: !want.includes(c.key) }));
}
/** Ngày giờ như màn chính sách: 10:44:18 24/10/2026. */
// Trong hồ sơ NCC mọi phiếu cùng một NCC → ẩn các cột thông tin NCC cho rộng chỗ.
const NCC_COLS = ['partner', 'partnerFull', 'partnerTax', 'partnerPhone', 'partnerAddress'];
const dt = (iso: string) => { const d = new Date(iso); return `${d.toLocaleTimeString('vi-VN', { hour12: false })} ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}`; };
// [2026-12-08 12:10 AM Nguyễn Văn Thủy] VD — trả lại lối 'Trả tiền nhà cung cấp' ở Mua hàng (trả theo công nợ từng phiếu, như mẫu); phiếu chi lẻ vẫn ở Quỹ (đóng góp)
export const NEW_KINDS: PDoc['kind'][] = ['order', 'receipt', 'return', 'rebate', 'payment'];
// [2026-12-11 Nguyễn Văn Thủy] HOADONZ — bỏ lập Mua dịch vụ / Nhận hàng khuyến mại ngoài hợp đồng / Đổi hàng mua: phiếu nhập mua đã đủ
//   (mục đích Chi phí, dòng quà, ô Hoá đơn "Không có hoá đơn"; đổi hàng = trả lại + nhập mới). Phiếu cũ các loại này vẫn hiện ở thẻ Mua hàng để xem (đóng góp)
const lapDuoc = (ks: PDoc['kind'][]) => ks.filter((k) => NEW_KINDS.includes(k));

/** Tên ngắn của từng loại kiểm tra (cột "Cần xử lý" — thay ký hiệu ⛔ / ⚠ bằng chữ). */
const CHECK_SHORT: Record<string, string> = {
  credit_exceeded: 'vượt hạn mức', credit_near: 'sắp hết hạn mức', price_fixed: 'lệch giá cố định', price_last: 'giá khác lần nhập trước',
  gift_qty: 'thiếu / thừa quà', lot_missing: 'thiếu số lô, hạn dùng', expired: 'hàng đã hết hạn', near_expiry: 'hàng cận date',
  invoice_dup: 'trùng số hoá đơn', invoice_total: 'lệch tổng hoá đơn', inv_diff: 'lệch hoá đơn NCC (MH22)', po_mismatch: 'lệch đơn đặt', po_over: 'nhận nhiều hơn đơn', po_price: 'lệch giá so với đơn',
  code_swap: 'đổi mã so với đơn', discount_over: 'chiết khấu lớn hơn tiền hàng', cktt_invalid: 'chiết khấu thanh toán sai', amount_missing: 'chưa nhập số tiền',
  cost_unassigned: 'chưa gắn phiếu nhập', rebate_unassigned: 'chưa gắn phiếu nhập',
  credit_overdue: 'NCC đang có nợ quá hạn', gift_over: 'xuất quà vượt tồn', gift_program: 'quà chưa gắn chương trình', gift_value: 'chưa có giá trị quà', return_over: 'trả nhiều hơn đã nhập',
  po_none_reason: 'nhập ngoài đơn — chưa ghi lý do', po_none: 'nhập ngoài đơn', po_not_approved: 'đơn đặt chưa duyệt', po_partial: 'giao thiếu so với đơn',
  price_missing: 'chưa có đơn giá', no_invoice: 'chưa có hoá đơn', no_buy_line: 'chưa có dòng hàng', new_item: 'mã hàng mới', new_item_unlinked: 'mã hàng mới chưa gắn NCC', prepayment: 'có tiền ứng trước', qty_zero: 'số lượng bằng 0', unit_unknown: 'ĐVT chưa thiết lập', sku_unknown: 'mã chưa có trong danh mục', paid_already: 'phiếu nhập đã trả hết',
};
/** Loại kiểm tra chưa có tên ngắn: lấy vế đầu của câu (trước dấu — / :), không cắt giữa chừng. */
const shortOf = (c: { code: string; text: string }) => CHECK_SHORT[c.code] ?? c.text.split(/ — |: /)[0]!;
/**
 * Cột "Cần xử lý": phiếu chưa duyệt → việc cần xử lý đầu tiên bằng chữ ("Chặn duyệt: vượt hạn mức", "Lưu ý: lệch giá cố định
 * +1 việc khác"), rê chuột xem đủ; ổn thì "Ổn". Phiếu đã duyệt / đã huỷ không còn việc gì (duyệt ngoại lệ thì ghi rõ).
 */
/** Cảnh báo lệch đơn đặt lưu trên phiếu lúc duyệt: giao thiếu, giao thừa / mã ngoài đơn, lệch giá, đổi mã — giữ dấu sau khi duyệt để theo vết. */
const LECH_DON: Record<string, string> = { po_partial: 'giao thiếu', po_over: 'thừa / mã ngoài đơn', po_price: 'lệch giá', code_swap: 'đổi mã' };
const lechDon = (r: StoredDoc) => (r.kind === 'receipt' ? (r.checks ?? []).filter((c) => LECH_DON[c.code]) : []);

function canXuLy(r: StoredDoc): { text: string; cls: string; all: string } {
  if (r.status === 'cancelled') return { text: '', cls: '', all: '' };
  // [2026-12-13 Nguyễn Văn Thủy] luồng Nháp ⇄ Ghi sổ: bỏ nhãn 'chờ rà soát' của phiếu nhập ngoài đơn (không còn đánh dấu rà soát) (đóng góp)
  if (r.status === 'approved' && lechDon(r).length) { const l = lechDon(r); return { text: `Lệch đơn: ${[...new Set(l.map((c) => LECH_DON[c.code]))].join(', ')}`, cls: 'badge-info', all: [...l.map((c) => `• ${c.text}`), ...(r.override ? [`Duyệt ngoại lệ bởi ${r.override.by}: ${r.override.reason}`] : [])].join('\n') }; }
  if (r.status === 'approved') return r.override ? { text: 'Duyệt ngoại lệ', cls: 'badge-warn', all: `Duyệt ngoại lệ bởi ${r.override.by}: ${r.override.reason}` } : { text: '', cls: '', all: '' };
  const list = (r.checks ?? []).filter((c) => c.level === 'error' || c.level === 'warn').sort((a, b) => Number(b.level === 'error') - Number(a.level === 'error'));
  if (!list.length) return { text: 'Ổn', cls: 'badge-ok', all: 'Không có cảnh báo — duyệt được' };
  const f = list[0]!;
  const block = list.some((c) => (c as { blocking?: boolean }).blocking);
  const more = list.length > 1 ? ` +${list.length - 1} việc khác` : '';
  return { text: `${block ? 'Chặn phê duyệt' : 'Lưu ý'}: ${shortOf(f)}${more}`, cls: block ? 'badge-bad' : 'badge-warn', all: list.map((c) => `• ${c.text}`).join('\n') };
}

/**
 * Nhúng trong hồ sơ NCC (thẻ Chứng từ): cùng màn này, khoá NCC (embedPartner), không tiêu đề trang; lệnh "lập mới / mở / lập phiếu
 * nhập từ đơn" truyền qua command (thay cho tham số trên địa chỉ) — người dùng vẫn ở hồ sơ NCC.
 */
/** formsOnly: chỉ chạy lệnh + hộp phiếu / nhập Excel, không vẽ danh sách (hồ sơ NCC lập / mở phiếu tại chỗ; xem danh sách thì mở MH11 / MH23). */
export interface ChungTuEmbed { embedPartner?: string; embedGroup?: string; command?: { q: string; n: number }; report?: Report; formsOnly?: boolean; /** MH23A Tổng hợp mua hàng theo mặt hàng: thân MH23, mở sẵn kiểu cộng dồn theo mã, thẻ Tất cả. */ theoMa?: boolean }
/**
 * Hai màn dùng thân màn này (bộ lọc trái, tab loại chứng từ phải — theo thói quen màn cũ):
 *   tong-hop  MH11 Tổng hợp mua hàng — MÀN LÀM VIỆC CHÍNH (thay MH03 cũ, /mua-hang/chung-tu chuyển về đây): danh sách PHIẾU
 *             (mỗi phiếu một dòng: tiền trước CK, CK, thuế, tổng, công nợ), lập / sửa / duyệt / in / nhập Excel phiếu,
 *             + kiểu "Gom theo NCC / chi nhánh / mã / nhóm / ngành / nhãn" (TongHopTheoNhom). Mặc định kỳ = đầu tháng → hôm nay
 *             (trừ khi mở bằng liên kết có lọc sẵn), mọi trạng thái, thẻ Tất cả.
 *   bao-cao   MH23 Báo cáo mua hàng — CHI TIẾT DÒNG HÀNG (mỗi dòng hàng một dòng) + kiểu cộng dồn theo mã hàng; chỉ xem
 *             (lập phiếu ở MH11), mặc định kỳ = đầu tháng → hôm nay, trạng thái Đã duyệt, thẻ Nhập mua.
 */
type Report = 'tong-hop' | 'bao-cao';
type View = 'phieu' | 'dong' | 'ma' | 'nhom';
const VIEWS: Record<'' | Report, [View, string][]> = {
  '': [['phieu', 'Theo phiếu'], ['dong', 'Chi tiết dòng hàng'], ['ma', 'Tổng hợp theo mã hàng']],
  'tong-hop': [['phieu', 'Danh sách phiếu'], ['nhom', 'Gom theo NCC / chi nhánh / mã / nhóm…']],
  'bao-cao': [['dong', 'Chi tiết dòng hàng'], ['ma', 'Cộng dồn theo mã hàng']],
};

export function ChungTuPage({ embedPartner, embedGroup, command, report, formsOnly, theoMa }: ChungTuEmbed = {}) {
  const { data, isLoading, error, refresh } = useMuaHang();
  // [2026-12-16 12:28 AM Võ Hoàng] PHASE-047 MH-16 — lỗi khi chưa có dữ liệu: chỉ hộp lỗi, không vòng tải quay mãi (đóng góp)
  const vung = trangThaiVung({ isLoading, coDuLieu: !!data, loi: error });
  const tt = useScreenActions('mua-hang.chung-tu'); // [2026-11-13 08:00 PM kiennt] NT-HT-003 — Thêm chứng từ / Nhập từ Excel theo thao tác "them" của màn MH11 (đóng góp)
  // [2026-12-16 09:05 AM Võ Hoàng] PHASE-047 MH-12 — thao tác dòng / hàng loạt hiện theo đúng quyền máy chủ chặn; trả tiền theo quyền Thêm của Phiếu chi / Báo nợ (đóng góp)
  const ttChi = useScreenActions('quy.phieu-chi');
  const ttBaoNo = useScreenActions('quy.bao-no');
  const quyen: QuyenMH11 = { them: !!tt.create, sua: !!tt.update, duyet: !!tt.approve, boDuyet: !!tt.unapprove, huy: !!tt.cancel, traTien: !!(ttChi.create || ttBaoNo.create) };
  const names = useNames();
  const [urlParams] = useSearchParams();
  const embedded = Boolean(embedPartner);
  // [2026-12-02 11:06 AM kiennt] NT-MH-039 — MH11 (màn riêng) kiểu gọn; MH23 / MH23A / danh sách trong hồ sơ NCC giữ như cũ (đóng góp)
  const gon = report === 'tong-hop' && !embedded;
  const nb = useNutBang(); // [2026-12-02 07:08 PM kiennt] NT-MH-039 — nối Xuất Excel / Thiết lập cột của thanh nút với bảng (đóng góp)
  // [2026-12-02 11:40 AM kiennt] NT-MH-039 — ngăn Bộ lọc chọn trên bản nháp, bấm Lọc mới áp (đóng góp)
  // Nhúng: tham số lấy từ command (lệnh của hồ sơ NCC); màn riêng: từ địa chỉ.
  const params = useMemo(() => (embedded ? new URLSearchParams(command?.q ?? '') : urlParams), [embedded, command, urlParams]);
  const opened = useRef<string | null>(null);
  // Phiếu mở bằng liên kết từ màn khác (?mo / ?moi / ?nhan-tu, vd Tổng quan MH00): Thoát thì quay lại màn đó, không ở lại MH11.
  const navigate = useNavigate();
  const location = useLocation();
  // [2026-12-16 10:19 AM Võ Hoàng] PHASE-047 MH-17 — bộ lọc MH11 đọc từ URL một lần lúc mở (khoá lõi ?q=&f.*; liên kết cũ ?trang-thai / ?ncc vẫn nhận) (đóng góp)
  const [dauUrl] = useState<Partial<BoLocMH11>>(() => (gon ? boLocTuUrl(location.search) : {}));
  const [coUrl] = useState(() => gon && coBoLocTrenUrl(location.search));
  const backOnClose = useRef(false);
  const fromLink = () => { backOnClose.current = !embedded && location.key !== 'default'; };
  // Khoá lệnh theo từng lần (màn riêng: mỗi lần chuyển trang; nhúng: mỗi lần hồ sơ NCC gửi lệnh).
  const navKey = embedded ? `cmd-${command?.n ?? 0}` : location.key;
  // [2026-12-14 11:40 AM Nguyễn Văn Thủy] UXMH — phiếu mở từ trong phiếu khác (vd + Lập chứng từ chi phí từ phiếu nhập): đóng / ghi xong thì mở lại phiếu đã gọi nó, không để người dùng tưởng đóng hết (đóng góp)
  const chaCua = useRef(new Map<string, string>());
  const closeForm = (id: string) => {
    setForms((fs) => fs.filter((f) => f.id !== id));
    const cha = chaCua.current.get(id);
    if (cha) { chaCua.current.delete(id); setTimeout(() => restoreDock(`mh:${cha}`), 0); }
    if (backOnClose.current) { backOnClose.current = false; navigate(-1); }
  };
  // Mở từ sơ đồ Quy trình: ?loai=<nhóm | loại phiếu> · ?trang-thai=draft|pending_approval · ?loi=1 · ?moi=<loại phiếu>
  const kindParam = embedGroup ?? params.get('loai') ?? '';
  const [group, setGroup] = useState(GROUPS.find((g) => g[0] === kindParam || g[2].includes(kindParam as PDoc['kind']))?.[0] ?? (report === 'bao-cao' && !theoMa ? 'receipt' : 'all'));
  // Nhúng: hồ sơ NCC đổi nhóm (menu "Xem danh sách …") → đổi thẻ loại phiếu; lệnh nhập Excel → mở hộp nhập.
  useEffect(() => { if (embedded && embedGroup) setGroup(GROUPS.find((g) => g[0] === embedGroup || g[2].includes(embedGroup as PDoc['kind']))?.[0] ?? 'all'); }, [embedded, embedGroup]);
  useEffect(() => { if (embedded && params.get('nhap-excel') === '1') setExcel(true); }, [embedded, params, navKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // [2026-11-25 Nguyễn Văn Thủy] #53 tab Test: MH23A mặc định mọi trạng thái (trừ huỷ) — phiếu nhập vừa lập chưa duyệt vẫn lên, chữ cam = chưa duyệt (đóng góp)
  const [status, setStatus] = useState(dauUrl.status ?? params.get('trang-thai') ?? (report === 'bao-cao' && !theoMa ? 'approved' : ''));
  const [onlyErr, setOnlyErr] = useState(params.get('loi') === '1');
  // [2026-11-20 khanhtd] MUA-HANG — lọc đơn đặt theo tình trạng hoá đơn (?hoa-don=chua_co|mot_phan|du|chua_nhap|chua_du) và phiếu chi phí theo khoản mục (?khoan-muc=<mã>, "-" = chưa chọn) (đóng góp)
  const [hd, setHd] = useState(params.get('hoa-don') ?? '');
  const [km, setKm] = useState(params.get('khoan-muc') ?? '');
  const costItems = useDimension('cost_item');
  const kmName = useMemo(() => new Map(costItems.map((c) => [c.code, c.name])), [costItems]);
  // Lọc phiếu nhập ngoài đơn: '' = không lọc, 'all' = mọi phiếu ngoài đơn, 'cho' = đã duyệt, chờ rà soát (?ngoai-don=cho).
  const [outside, setOutside] = useState(params.get('ngoai-don') ?? '');
  const [partner, setPartner] = useState(embedPartner ?? dauUrl.partner ?? params.get('ncc') ?? '');
  // [2026-12-02 09:05 PM kiennt] NT-MH-039 — ngăn Bộ lọc dùng useBoLoc (bản nháp, đếm số lọc, Lọc / Bộ lọc mặc định) (đóng góp)
  const bl = useBoLoc({ partner, status, outside, hd, km, onlyErr },
    (v) => { setPartner(v.partner); setStatus(v.status); setOutside(v.outside); setHd(v.hd); setKm(v.km); setOnlyErr(v.onlyErr); },
    { partner: '', status: '', outside: '', hd: '', km: '', onlyErr: false });
  const [excel, setExcel] = useState(params.get('nhap-excel') === '1');
  const [notice, setNotice] = useState('');
  // Mở bằng liên kết có lọc / mở phiếu sẵn (sơ đồ quy trình, việc cần làm, màn khác) → không giới hạn kỳ để không lọt phiếu cũ.
  const linked = ['loai', 'trang-thai', 'loi', 'ngoai-don', 'ncc', 'mo', 'moi', 'nhan-tu', 'tu-hoa-don', 'tu-phieu-nhap', 'hoa-don', 'khoan-muc'].some((k) => params.has(k));
  const [from, setFrom] = useState(coUrl ? dauUrl.from ?? '' : report && !linked ? `${today().slice(0, 7)}-01` : '');
  const [to, setTo] = useState(coUrl ? dauUrl.to ?? '' : report && !linked ? today() : '');
  const [search, setSearch] = useState(dauUrl.search ?? '');
  // Màn riêng: lọc chi nhánh → mã kho ở bảng lọc bên trái (giống ACC82 / ACC83), áp dụng khi bấm Tìm kiếm.
  // Kiểu xem: theo phiếu · chi tiết theo dòng hàng (như BH01) · tổng hợp theo mã hàng (như BH02) — cùng bộ lọc, cùng thẻ loại phiếu.
  // [2026-11-20 Nguyễn Văn Thủy] ?xem=nhom mở sẵn kiểu gom (báo cáo Tổng hợp mua hàng theo chi nhánh từ Bàn làm việc) (đóng góp)
  const [view, setView] = useState<View>(theoMa ? 'ma' : VIEWS[report ?? ''].find(([k]) => k === params.get('xem'))?.[0] ?? VIEWS[report ?? ''][0]![0]);
  // [2026-12-02 11:36 AM kiennt] NT-MH-039 — MH11 gọn bỏ kiểu gom nhóm: luôn danh sách phiếu (liên kết cũ ?xem=nhom cũng về danh sách) (đóng góp)
  useEffect(() => { if (gon && view !== 'phieu') setView('phieu'); }, [gon, view]);
  const [branchCodes, setBranchCodes] = useState(dauUrl.branchCodes ?? '');
  const [whCodes, setWhCodes] = useState(dauUrl.whCodes ?? '');
  // [2026-12-16 10:19 AM Võ Hoàng] PHASE-047 MH-17 — bộ lọc đang xem ghi lên URL (replace: thẻ giữ khoá, lệnh ?mo / ?moi không chạy lại; F5, quay lại thẻ, gửi link về đúng chỗ) (đóng góp)
  const boLocNay: BoLocMH11 = { search, from, to, branchCodes, whCodes, status, partner };
  useEffect(() => {
    if (!gon) return;
    const next = ganBoLoc(location.search, boLocNay);
    if (next !== location.search) navigate({ search: next }, { replace: true });
  }, [gon, location.search, search, from, to, branchCodes, whCodes, status, partner]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Áp "Bộ lọc của tôi": trường không có trong bộ lọc đã lưu thì về trống (không giữ lọc cũ lẫn vào). */
  const apBoLoc = (s: string) => { const b = boLocTuUrl(s); setSearch(b.search ?? ''); setFrom(b.from ?? ''); setTo(b.to ?? ''); setBranchCodes(b.branchCodes ?? ''); setWhCodes(b.whCodes ?? ''); setStatus(b.status ?? ''); setPartner(b.partner ?? ''); };
  // [2026-11-03 04:30 PM Nguyễn Văn Thủy] NHOM — Báo cáo mua hàng (xem theo dòng / mã): lọc theo nhóm hàng
  const [nhom, setNhom] = useState('');
  const ln = useLocNhomHang(nhom);
  const khoFilter: KhoFilter = { branches: branchCodes ? branchCodes.split(',').filter(Boolean) : [], warehouses: whCodes ? whCodes.split(',').filter(Boolean) : [] };
  const { khoOf } = useKhoOf();
  const [sel, setSel] = useState<StoredDoc | null>(null);
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — tích chọn nhiều phiếu: Ghi sổ / Bỏ ghi / Xoá hàng loạt; phiếu đã xoá (mềm) ẩn trừ khi bật xem (đóng góp)
  const [chon, setChon] = useState<Set<string>>(() => new Set());
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — Trả tiền nhà cung cấp theo hoá đơn (ngăn toàn màn như mẫu); phiếu đã ghi sổ còn nợ: nút chính Trả tiền (đóng góp)
  const [traTien, setTraTien] = useState<{ ncc: string; chon: string[] } | null>(null);
  const [khau, setKhau] = useState<string | null>(null); // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — hộp Khâu duyệt của một phiếu (đóng góp)
  const [hienXoa, setHienXoa] = useState(false);
  const [dangLam, setDangLam] = useState(false);
  const xemRef = useRef<StoredDoc[]>([]);
  // [2026-12-09 11:00 AM Nguyễn Văn Thủy] MH11 — như MH22: bấm một lần xem nhanh dòng chứng từ ở khung dưới, bấm hai lần mở; kéo thanh giữa đổi chiều cao bảng (đóng góp)
  const xemNhanh = useCaoBangKeo(embedded ? 'mh11-ncc' : 'mh11');
  // Nhiều phiếu mở cùng lúc (thu nhỏ xuống thanh dưới để làm việc khác rồi mở lại). Mở lại phiếu đang mở thì đưa nó lên, không mở trùng.
  const [forms, setForms] = useState<PDoc[]>([]);
  const setEditing = (d: PDoc | null) => {
    if (!d) return;
    if (forms.some((f) => f.id === d.id)) { restoreDock(`mh:${d.id}`); return; }
    setForms((fs) => [...fs, d]);
  };
  // [2026-11-26 06:10 PM Nguyễn Văn Thủy] DOCK — tải lại trang / mất điện: mở lại mọi phiếu đang dở của màn này, đúng nội dung đã nhập (đóng góp)
  const khoiPhuc = useRef(new Map<string, { dirty: boolean; viewing: boolean }>());
  useMoLaiHopThoai('mh', location.pathname, (list) => {
    const ds = list.map((r) => r.draft as GiuPhieuMua | null).filter((g): g is GiuPhieuMua => Boolean(g?.v?.id));
    ds.forEach((g) => khoiPhuc.current.set(g.v.id, { dirty: g.dirty, viewing: g.viewing }));
    setForms((fs) => [...fs, ...ds.map((g) => g.v).filter((d) => !fs.some((f) => f.id === d.id))]);
  }, Boolean(data));

  /** Tình trạng hoá đơn của từng đơn đặt (gom phiếu nhập của đơn). */
  const invOf = useMemo(() => new Map<string, OrderInvoice>((data?.docs ?? []).filter((d) => d.kind === 'order').map((o) => [o.id, orderInvoice(o, data!.docs)!])), [data]);
  // [2026-11-20 Nguyễn Văn Thủy] hoá đơn của phiếu nhập theo kế hoạch của đơn (cùng hàng / sau N ngày / không lấy): có · thiếu · chờ · quá hạn · không lấy (đóng góp)
  const hdPhieu = useMemo(() => {
    const byId = new Map((data?.docs ?? []).map((d) => [d.id, d]));
    const homNay = today();
    return (d: PDoc): { state: HdPhieu; han: string; plan?: InvoicePlan } | null => {
      if (d.kind !== 'receipt') return null;
      const don = d.refIds?.[0] ? byId.get(d.refIds[0]) : undefined;
      const plan = d.invoicePlan ?? don?.invoicePlan;
      const han = invoiceDueDate(plan, d.docDate, don?.docDate);
      if (plan?.mode === 'list') return { state: 'bang-ke', han, plan };
      if (invoicesOf(d).length) return { state: 'co', han, plan };
      if (plan?.mode === 'none') return { state: 'khong', han, plan };
      if (plan?.mode === 'later') return { state: han < homNay ? 'qua-han' : 'cho', han, plan };
      return { state: 'thieu', han, plan };
    };
  }, [data]);
  const hdMatch = (d: PDoc) => {
    if (HD_PHIEU[hd as HdPhieu]) return hdPhieu(d)?.state === hd;
    const x = invOf.get(d.id); return Boolean(x) && (hd === 'chua_du' ? x!.state === 'chua_co' || x!.state === 'mot_phan' : x!.state === hd);
  };
  /** Chi nhánh nhận của chứng từ: đơn đặt = chi nhánh nhận ở đầu đơn (đơn cũ nhiều nơi: cả các chi nhánh dòng); còn lại = chi nhánh của phiếu. */
  const nhanCua = (d: PDoc) => (d.kind === 'order' ? [...new Set([d.deliveryBranch || d.branchCode, ...d.lines.map((l) => l.branchCode ?? '')].filter(Boolean))] : [d.branchCode]);
  // [2026-12-13 Nguyễn Văn Thủy] MH — phiếu SỬA trong kỳ đang xem (bỏ ghi sổ, sửa, ghi sổ lại, huỷ…) mà ngày hạch toán ở kỳ trước vẫn hiện trong danh sách,
  //   gắn nhãn "Sửa dd/mm" — NCC phát hiện sai, xuất hoá đơn thay thế / điều chỉnh hôm nay thì kế toán thấy ngay phiếu vừa sửa (đóng góp)
  const ngayCua = (iso?: string) => { if (!iso) return ''; const t = new Date(iso); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
  const suaTrongKy = (d: StoredDoc) => Boolean(from || to) && !((!from || d.docDate >= from) && (!to || d.docDate <= to))
    && ((n) => Boolean(n) && (!from || n >= from) && (!to || n <= to))(ngayCua(d.updatedAt)) && ngayCua(d.updatedAt) !== ngayCua(d.createdAt);
  const rows = useMemo(() => {
    if (!data) return [];
    const kinds = GROUPS.find((g) => g[0] === group)?.[2] ?? [];
    const s = search.trim().toLowerCase();
    return data.docs.filter((d) => (hienXoa || !d.daXoa) && (!kinds.length || kinds.includes(d.kind)) && (!status || d.status === status) && (!partner || d.partnerCode === partner)
      && (!hd || hdMatch(d)) && (!km || (d.kind === 'cost' && (km === '-' ? !d.costItem : d.costItem === km)))
      && (!outside || (outside === 'lech' ? lechDon(d).length > 0 : nhapNgoaiDon(d) && (outside !== 'cho' || (d.status === 'approved' && !d.outsideOrder?.reviewedBy))))
      && (!onlyErr || ((d.status === 'draft' || d.status === 'pending_approval') && (d.checks ?? []).some((c) => c.level === 'error')))
      && ((!from || d.docDate >= from) && (!to || d.docDate <= to) || suaTrongKy(d))
      && (matchKho(khoFilter, d.branchCode, khoOf(d.branchCode, d.kind === 'order' ? d.deliveryWarehouse : d.warehouseCode)) || (!whCodes && nhanCua(d).some((b) => b !== d.branchCode && matchKho(khoFilter, b, khoOf(b, d.deliveryWarehouse)))))
      && (!s || [d.docNo, d.note, ...invoicesOf(d).map(invoiceKey), d.partnerCode, names.partnerName(d.partnerCode), names.partner(d.partnerCode)?.taxCode, names.partner(d.partnerCode)?.phone, names.partner(d.partnerCode)?.address].some((x) => x?.toLowerCase().includes(s))));
  }, [data, group, status, onlyErr, outside, partner, from, to, search, names, khoOf, branchCodes, whCodes, hd, km, invOf, hienXoa]); // eslint-disable-line react-hooks/exhaustive-deps
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — chi phí mua đã phân bổ vào từng phiếu nhập (cột Chi phí mua hàng, Giá trị nhập kho) (đóng góp)
  const cpMua = useMemo(() => (data ? chiPhiMuaTheoPhieu(data.docs) : new Map<string, { tong: number }>()), [data]);
  // [2026-12-14 11:00 AM Nguyễn Văn Thủy] UXMH — loại chứng từ và giá trị nhập kho theo mục đích mua của phiếu: chỉ mục đích nhập kho (Hàng hoá…) mới có giá trị nhập kho; CCDC, TSCĐ, dịch vụ – chi phí thì không (đóng góp)
  const mdQ = useQuery({ queryKey: ['posting-purposes'], staleTime: 60_000, queryFn: () => api.get<{ code: string; name: string; direction: string; isActive: boolean; toStock?: boolean; followUp?: string | null }[]>('/api/v1/posting/purposes') });
  const mdCua = (r: StoredDoc) => (mdQ.data ?? []).find((m) => m.direction === 'purchase' && m.code === (r.purposeCode || 'MUA-HH'));
  const nhapKho = (r: StoredDoc) => r.kind === 'receipt' && mdCua(r)?.toStock !== false;
  const loaiNhap = (r: StoredDoc) => {
    const md = mdCua(r);
    if (!md || md.toStock !== false) return 'Mua hàng nhập kho';
    if (!md.followUp || md.followUp === 'none') return 'Mua dịch vụ, chi phí';
    return `Mua ${md.name.charAt(0).toLowerCase()}${md.name.slice(1)}`;
  };
  const giaTriKho = (r: StoredDoc) => (nhapKho(r) ? r.totals.beforeTax + (cpMua.get(r.id)?.tong ?? 0) : null);
  /** Thao tác hàng loạt trên các phiếu đã tích: chạy lần lượt, gom lỗi. */
  const lamHangLoat = async (ten: string, ds: StoredDoc[], fn: (d: StoredDoc) => Promise<unknown>) => {
    if (!ds.length) { setNotice(`Không có chứng từ nào ${ten} được trong các dòng đã chọn`); return; }
    setDangLam(true);
    const loi: string[] = []; let dat = 0;
    for (const d of ds) { try { await fn(d); dat++; } catch (e) { loi.push(`${d.docNo || '(nháp)'}: ${errorText(e)}`); } }
    setDangLam(false); setChon(new Set());
    setNotice(`${ten[0]!.toUpperCase()}${ten.slice(1)} ${dat}/${ds.length} chứng từ${loi.length ? ` — chưa được: ${loi.join(' · ')}` : ''}`);
    void refresh();
  };
  const chonDs = () => (data?.docs ?? []).filter((d) => chon.has(d.id));
  // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — không xoá, không bỏ ghi sổ: Huỷ (phiếu đã ghi sổ: đảo bút toán rồi khoá) (đóng góp)
  const huyPhieu = async (r: StoredDoc) => {
    const ok = await hoiXacNhan({ tieuDe: `Huỷ chứng từ ${r.docNo || '(nháp)'}`, dongY: 'Huỷ chứng từ', huy: 'Thôi', nguyHiem: true,
      noiDung: r.status === 'approved'
        ? <>Phần mềm <b>đảo toàn bộ bút toán, tồn kho, công nợ</b> của chứng từ (ghi số âm, xem ở Hạch toán), chứng từ chuyển <b>Đã huỷ</b> và khoá — không sửa / ghi sổ lại được.<br />Muốn sửa số liệu thì bấm <b>Lập điều chỉnh</b> thay vì huỷ.</>
        : <>Chứng từ chưa ghi sổ chuyển <b>Đã huỷ</b> và khoá; vẫn giữ trong danh sách để tra lại.</> });
    if (ok) await lamHangLoat('huỷ', [r], (d) => purchaseApi.cancel(d.id, `Huỷ chứng từ ${d.docNo}`));
  };

  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH — chứng từ LẬP trong kỳ đang lọc nhưng ngày hạch toán ngoài kỳ (lập từ hoá đơn tháng trước ở MH22: ngày hạch toán =
  //   ngày hoá đơn) → không lọt mất: báo + nút mở rộng khoảng ngày. Danh sách vẫn lọc theo ngày hạch toán (đúng sổ) (đóng góp)
  const ngoaiKy = useMemo(() => {
    if (!data || (!from && !to)) return [];
    const kinds = GROUPS.find((g) => g[0] === group)?.[2] ?? [];
    const ngayLap = (iso?: string) => { if (!iso) return ''; const t = new Date(iso); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
    return data.docs.filter((d) => (!kinds.length || kinds.includes(d.kind)) && d.status !== 'cancelled' && !((!from || d.docDate >= from) && (!to || d.docDate <= to))
      && ((n) => Boolean(n) && (!from || n >= from) && (!to || n <= to))(ngayLap(d.createdAt)));
  }, [data, group, from, to]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Khoá theo từng lần chuyển trang (location.key): thẻ MH11 đang mở sẵn, bấm lại liên kết vẫn mở phiếu (không bị bỏ qua).
    const id = params.get('mo');
    if (!id || !data || opened.current === `mo-${id}-${navKey}`) return;
    opened.current = `mo-${id}-${navKey}`;
    const d = data.docs.find((x) => x.id === id || x.docNo === id); // ?mo=<id hoặc số phiếu>
    if (d) { fromLink(); setEditing(d); }
  }, [params, data, navKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Lập phiếu nhập từ đơn đặt: chép phần còn lại của đơn (giao nhiều lần không lập trùng).
    const id = params.get('nhan-tu');
    if (!id || !data || opened.current === `nhan-${id}-${navKey}`) return;
    opened.current = `nhan-${id}-${navKey}`;
    const o = data.docs.find((x) => x.id === id && x.kind === 'order');
    if (o) { fromLink(); setEditing(receiptFromOrder(o, data.docs, today(), data.units)); }
  }, [params, data, navKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Lập phiếu nhập từ hoá đơn NCC (MH22): dòng hàng đã nhận diện mã, giá chưa thuế, thuế suất + số / ngày hoá đơn theo hoá đơn.
    const id = params.get('tu-hoa-don');
    if (!id || opened.current === `hd-${id}-${navKey}`) return;
    opened.current = `hd-${id}-${navKey}`;
    void (async () => {
      try {
        const { inv, unmatched, invoice, lines } = await receiptPartsFromInvoice(id);
        fromLink();
        setPartner(inv.partnerCode);
        setEditing({ ...newDoc('receipt', inv.partnerCode), priceIncludesVat: false, invoice, lines });
        if (unmatched) setNotice(`Hoá đơn ${invoiceLabel(inv)} còn dòng chưa nhận diện mã — phiếu chỉ lấy các dòng đã có mã. Mở hoá đơn ở MH22 để chọn mã còn thiếu.`);
      } catch (e) { setNotice(errorText(e)); }
    })();
  }, [params, navKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // [2026-12-07 Nguyễn Văn Thủy] KHO — nhập trước, mua sau: từ Phiếu nhập kho (KHO08) bấm "Lập chứng từ mua" → chứng từ mua điền sẵn dòng phiếu nhập (đóng góp)
    const key = params.get('tu-phieu-nhap');
    if (!key || opened.current === `nk-${key}-${navKey}`) return;
    opened.current = `nk-${key}-${navKey}`;
    void (async () => {
      try {
        const nk = (await dsPhieuNhapCho({})).find((x) => x.docKey === key);
        if (!nk) { setNotice('Phiếu nhập kho này không còn chờ chứng từ mua (đã có chứng từ mua hoặc đã huỷ).'); return; }
        fromLink();
        setPartner(nk.partnerCode);
        setEditing({ ...newDoc('receipt', nk.partnerCode), branchCode: nk.branchCode, priceIncludesVat: false, stockReceiptKey: nk.docKey, lines: await dongTuPhieuNhap(nk) });
      } catch (e) { setNotice(errorText(e)); }
    })();
  }, [params, navKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = params.get('moi') as PDoc['kind'] | null;
    if (!k || !NEW_KINDS.includes(k) || opened.current === `moi-${k}-${navKey}`) return;
    opened.current = `moi-${k}-${navKey}`;
    fromLink();
    // NCC theo liên kết vừa bấm (?ncc=) — thẻ đang mở sẵn thì ô lọc NCC cũng đổi theo.
    const ncc = params.get('ncc');
    if (ncc) setPartner(ncc);
    // [2026-11-18 Nguyễn Văn Thủy] ?hd=<số hợp đồng>: lập phiếu theo hợp đồng (từ màn Hợp đồng mua hàng) (đóng góp)
    const hd = params.get('hd');
    // [2026-12-13 Nguyễn Văn Thủy] UXMH — Trả tiền NCC mọi lối đều mở màn Trả tiền theo hoá đơn (một màn, đồng nhất) (đóng góp)
    if (k === 'payment') { setTraTien({ ncc: ncc ?? '', chon: [] }); return; }
    // [2026-12-16 Nguyễn Văn Thủy] CSTM — ?cs=<id chính sách>: đơn đặt điền sẵn hàng tặng / hàng mua, chi nhánh, ngày giao, ghi chú theo chính sách (khai trương, mua X tặng Y…) (đóng góp)
    const cs = params.get('cs'); const cn = params.get('cn') ?? '';
    const moi = { ...newDoc(k, ncc ?? undefined), ...(hd ? { contractCode: hd } : {}) };
    if (cs) void (async () => {
      try { const p = (await api.get<Policy[]>(`${P}/policies`)).find((x) => x.id === cs); setEditing(p ? { ...moi, ...(await donTuChinhSach(p, cn)) } : moi); } catch (e) { setNotice(errorText(e)); setEditing(moi); }
    })(); else setEditing(moi);
    // [2026-11-25 Nguyễn Văn Thủy] lệnh ?moi đã chạy: bỏ khỏi địa chỉ (replace) — quay lại thẻ / bấm lại menu không mở phiếu mới đè phiếu đang dở (đóng góp)
    if (!embedded) { const p = new URLSearchParams(params); p.delete('moi'); p.delete('hd'); p.delete('cs'); p.delete('cn'); const q = p.toString(); navigate({ search: q ? `?${q}` : '' }, { replace: true }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, navKey]);

  /** Phiếu mới điền sẵn: hôm nay, CHI NHÁNH ĐANG LÀM VIỆC (thanh trên cùng) — chưa chọn thì chi nhánh dòng đang chọn / lần gần nhất; NCC đang chọn hoặc lần gần nhất, loại đơn giá lần gần nhất. */
  const newDoc = (kind: PDoc['kind'], nccOverride?: string): PDoc => {
    const last = lastUsed.get();
    const pc = nccOverride || partner || sel?.partnerCode || last.partnerCode || '';
    return {
      id: `new-${Date.now()}`, kind, status: 'draft', docNo: '', docDate: today(), branchCode: workBranch.get() || sel?.branchCode || last.branchCode || (names.branches.length === 1 ? names.branches[0]!.code : ''),
      // [2026-11-25 Nguyễn Văn Thủy] đơn giá CHƯA THUẾ là chuẩn cho mọi phiếu mới; giá gồm thuế chỉ là cột quy đổi phụ trên phiếu (đóng góp)
      partnerCode: pc, priceIncludesVat: false,
      // Không tạo sẵn dòng trống: thêm hàng bằng ô gõ / quét mã hoặc bộ chọn mặt hàng (tên, ĐVT, thuế theo danh mục).
      lines: [],
      method: kind === 'payment' || kind === 'prepayment' ? 'bank' : undefined,
      gift: kind === 'gift_in' ? { source: 'ncc_extra', hasVat: false } : undefined,
    };
  };

  const asOf = today();
  const LEDGER_LABEL: Record<string, string> = { none: 'Không ghi sổ', not_sent: 'Chưa vào sổ', pending: 'Chờ định khoản', posted: 'Đã ghi sổ', error: 'Lỗi định khoản', cancelled: 'Đã đảo' };
  const LEDGER_CLS: Record<string, string> = { not_sent: 'badge-gray', pending: 'badge-warn', posted: 'badge-ok', error: 'badge-bad', cancelled: 'badge-gray' };
  const columns: Column<StoredDoc>[] = [
    // [2026-12-13 Nguyễn Văn Thủy] UXMH — ô tích chọn nhiều dòng; ô tiêu đề chọn / bỏ chọn mọi dòng đang hiện (đóng góp)
    { key: 'chon', width: 34, noFilter: true, noSort: true, noExport: true, value: () => '',
      header: <input type="checkbox" className="uxc-o-chon" title="Chọn / bỏ chọn mọi dòng đang hiện" checked={xemRef.current.length > 0 && xemRef.current.every((r) => chon.has(r.id))}
        onChange={(e) => setChon(e.target.checked ? new Set(xemRef.current.map((r) => r.id)) : new Set())} onClick={(e) => e.stopPropagation()} />,
      render: (r: StoredDoc) => <input type="checkbox" className="uxc-o-chon" checked={chon.has(r.id)} onClick={(e) => e.stopPropagation()}
        onChange={(e) => setChon((x) => { const n = new Set(x); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })} /> },
    { key: 'docDate', header: 'Ngày hạch toán', width: 104, value: (r) => dmy(r.docDate) },
    // [2026-12-02 11:06 AM kiennt] NT-MH-039 — MH11 gọn: số phiếu bấm là mở phiếu (đóng góp)
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 110, ...(gon ? { render: (r: StoredDoc) => <button type="button" className="ct-so" onClick={(e) => { e.stopPropagation(); setEditing(r); }} title="Mở phiếu">{r.docNo}</button> } : {}) },
    { key: 'kind', header: 'Loại chứng từ', width: 150, value: (r) => (r.kind === 'cost' ? (r.purchaseCost ? 'Chi phí mua hàng' : r.buyMode === 'goods' ? 'Mua hàng không qua kho' : 'Mua dịch vụ, chi phí') : r.kind === 'receipt' ? loaiNhap(r) : KIND_LABEL[r.kind]) },
    { key: 'partner', header: 'Mã NCC', type: 'code', width: 120, value: (r) => r.partnerCode, render: (r) => <span className="row" style={{ gap: 4, alignItems: 'center' }}>{r.partnerCode}<NccInfo code={r.partnerCode} showName={false} /></span> },
    { key: 'partnerFull', header: 'Nhà cung cấp', width: 240, value: (r) => names.partnerName(r.partnerCode), render: (r) => <span title={names.partnerName(r.partnerCode)}>{names.partnerName(r.partnerCode)}</span> },
    { key: 'partnerTax', header: 'MST NCC', type: 'code', width: 110, value: (r) => names.partner(r.partnerCode)?.taxCode ?? '' },
    { key: 'partnerPhone', header: 'SĐT NCC', type: 'code', width: 110, value: (r) => names.partner(r.partnerCode)?.phone ?? '' },
    { key: 'partnerAddress', header: 'Địa chỉ NCC', width: 260, value: (r) => names.partner(r.partnerCode)?.address ?? '', render: (r) => <span title={names.partner(r.partnerCode)?.address ?? ''}>{names.partner(r.partnerCode)?.address}</span> },
    { key: 'branch', header: 'Chi nhánh lập chứng từ', width: 170, title: 'Mã · tên chi nhánh (có chi nhánh trùng tên, vd chi nhánh mẫu CN-PT và chi nhánh thật 08000 cùng tên CN Phú Thọ)', value: (r) => `${r.branchCode} · ${names.branchName(r.branchCode)}` },
    // [2026-12-07 Nguyễn Văn Thủy] MH-NHAN — cột Chi nhánh nhận: đơn đặt = chi nhánh nhận ở đầu đơn (mặc định chi nhánh lập); phiếu hàng = chi nhánh nhập kho (đóng góp)
    { key: 'nhan', header: 'Chi nhánh nhận', width: 170, title: 'Chi nhánh nhận hàng — đơn đặt: chi nhánh lập hoặc chi nhánh con cháu chọn ở đơn; phiếu nhập: chi nhánh nhập kho', value: (r) => nhanCua(r).map((b) => `${b} · ${names.branchName(b)}`).join('; ') },
    // [2026-11-21 Nguyễn Văn Thủy] nơi lập = chi nhánh đang làm việc của người lập (lập hộ chi nhánh khác thì khác cột Chi nhánh) (đóng góp)
    { key: 'workBranch', header: 'Chi nhánh đang làm việc', width: 150, title: 'Chi nhánh đang làm việc của người lập phiếu (chọn ở nút chi nhánh trên cùng). Phiếu cũ: bằng chi nhánh của phiếu', value: (r) => { const w = r.workBranchCode ?? r.branchCode; return `${w} · ${names.branchName(w)}`; },
      render: (r) => { const w = r.workBranchCode ?? r.branchCode; return <span className={w === r.branchCode ? 'muted' : ''} title={names.branchName(w)}>{w} · {names.branchName(w)}</span>; } },
    { key: 'kho', header: 'Phân kho', width: 130, title: 'Mã phân kho của phiếu hàng (chưa ghi kho = kho mặc định của chi nhánh; "mặc định" = chi nhánh chưa thiết lập kho); đơn đặt: kho giao', value: (r) => { const k = r.kind === 'order' ? khoOf(r.branchCode, r.deliveryWarehouse) : GOODS_KINDS.includes(r.kind) ? khoOf(r.branchCode, r.warehouseCode) : ''; return k || (GOODS_KINDS.includes(r.kind) ? 'mặc định' : ''); } },
    { key: 'contract', header: 'Hợp đồng', type: 'code', width: 150, title: 'Số hợp đồng mua của phiếu (MH29) — bút toán, công nợ mang số này', value: (r) => r.contractCode || 'Không theo HĐ', render: (r) => (r.contractCode ? <span className="mono">{r.contractCode}</span> : <span className="muted">không theo HĐ</span>) },
    { key: 'ref', header: 'Theo đơn / phiếu', width: 120, title: 'Chứng từ gốc (đơn đặt của phiếu nhập…); phiếu nhập không theo đơn ghi "Nhập ngoài đơn"', value: (r) => (nhapNgoaiDon(r) ? 'Nhập ngoài đơn' : (r.refIds ?? []).map((x) => data?.docs.find((d) => d.id === x)?.docNo ?? '').filter(Boolean).join(', ')),
      render: (r) => (nhapNgoaiDon(r) ? <span className="badge badge-warn" title={r.outsideOrder?.reason ? `Lý do: ${r.outsideOrder.reason}${r.outsideOrder.by ? `
Duyệt: ${r.outsideOrder.by}` : ''}${r.outsideOrder.reviewedBy ? `
Rà soát: ${r.outsideOrder.reviewedBy}` : ''}` : 'Chưa ghi lý do nhập ngoài đơn'}>Ngoài đơn{r.outsideOrder?.reviewedBy ? ' ✓' : ''}</span> : (r.refIds ?? []).map((x) => data?.docs.find((d) => d.id === x)?.docNo ?? '').filter(Boolean).join(', ')) },
    { key: 'invoiceSerial', header: 'Ký hiệu HĐ', type: 'code', width: 90, value: (r) => [...new Set(invoicesOf(r).map((i) => i.serial ?? ''))].filter(Boolean).join(', ') },
    { key: 'invoice', header: 'Số hóa đơn', type: 'code', width: 100, title: 'Số hoá đơn của phiếu — phiếu nhập nhiều hoá đơn thì ghi đủ các số', value: (r) => invoicesOf(r).map((i) => i.no).join(', ') },
    { key: 'invPlan', header: 'TT nhận hóa đơn', width: 140, title: 'Kế hoạch hoá đơn đầu vào khai ở đơn đặt (cùng hàng / nhận sau N ngày / không lấy) và tình trạng của phiếu nhập',
      value: (r) => { const x = hdPhieu(r); return x ? `${HD_PHIEU[x.state]}${x.state === 'cho' || x.state === 'qua-han' ? ` ${dmy(x.han)}` : ''}` : r.kind === 'order' ? invoicePlanText(r.invoicePlan) : ''; },
      render: (r) => { const x = hdPhieu(r); if (!x) return r.kind === 'order' ? <span className="muted">{invoicePlanText(r.invoicePlan)}</span> : null;
        const cls = { co: 'badge-ok', 'bang-ke': 'badge-ok', khong: 'badge-gray', cho: 'badge-info', 'qua-han': 'badge-bad', thieu: 'badge-warn' }[x.state];
        return <span className={`badge ${cls}`} title={x.plan ? invoicePlanText(x.plan) : 'HĐ giao kèm hàng'}>{HD_PHIEU[x.state]}{x.state === 'cho' || x.state === 'qua-han' ? ` ${dmy(x.han)}` : ''}</span>; } },
    { key: 'invoiceDate', header: 'Ngày HĐ', width: 90, value: (r) => (r.invoice ? dmy(r.invoice.date) : '') },
    { key: 'grossEx', header: 'Tiền hàng trước CK (chưa thuế)', type: 'money', width: 150, sum: true, title: 'Σ SL × đơn giá dòng hàng mua, chưa trừ chiết khấu, chưa thuế (phiếu giá gồm thuế đã quy về chưa thuế). Chỉ đơn đặt / nhập mua / trả NCC', value: (r) => tienPhieu(r)?.grossEx ?? null },
    { key: 'disc', header: 'Chiết khấu (chưa thuế)', type: 'money', width: 120, sum: true, title: 'CK dòng + CK trên đơn = trước CK − sau CK', value: (r) => tienPhieu(r)?.disc ?? null },
    { key: 'beforeTax', header: 'Tiền hàng sau CK (chưa thuế)', type: 'money', width: 150, sum: true, title: 'Tiền hàng ghi sổ của phiếu (sau mọi chiết khấu, chưa thuế)', value: (r) => r.totals.beforeTax },
    { key: 'tax', header: 'Tiền thuế GTGT', type: 'money', width: 110, sum: true, value: (r) => r.totals.tax },
    { key: 'total', header: 'Tổng tiền thanh toán', type: 'money', width: 140, bold: true, sum: true, title: '= Tiền hàng sau CK + thuế — số phải trả NCC của phiếu (phiếu tiền: số tiền)', value: (r) => r.totals.total },
    { key: 'due', header: 'Hạn TT', width: 90, value: (r) => dmy(r.dueDate) },
    // [2026-12-13 Nguyễn Văn Thủy] UXMH — chi phí mua hàng đã phân bổ vào phiếu nhập và giá trị nhập kho = tiền hàng sau CK chưa thuế + chi phí mua (đóng góp)
    // [2026-12-23 02:10 PM Nguyễn Văn Thủy] LOI-HDSD-#9 — cột ghi "đã phân bổ", chỉ chứng từ chi phí đã ghi sổ (đóng góp)
    { key: 'chiPhi', header: 'Chi phí mua hàng đã phân bổ', type: 'money', width: 150, sum: true, title: 'Chi phí mua hàng (vận chuyển, bốc xếp…) các chứng từ chi phí đã ghi sổ phân bổ vào phiếu nhập này (chứng từ nháp chưa tính)', value: (r) => (r.kind === 'receipt' ? cpMua.get(r.id)?.tong ?? 0 : null) },
    { key: 'giaTriKho', header: 'Giá trị nhập kho', type: 'money', width: 140, sum: true, title: 'Tiền hàng sau chiết khấu (chưa thuế) + chi phí mua hàng đã phân bổ', value: giaTriKho },
    { key: 'debtAmt', header: 'Công nợ phát sinh', type: 'money', width: 120, sum: true, title: 'Số ghi vào công nợ NCC (TK 331) khi duyệt: phải trả NCC, hoặc NCC nợ lại mình (ứng trước, trả hàng, thưởng)', value: (r) => congNo(r, asOf)?.amount ?? null },
    { key: 'debtPaid', header: 'Đã trả / đã đối trừ', type: 'money', width: 120, sum: true, title: 'Phiếu trả tiền, ứng trước, trả hàng… đã đối trừ vào phiếu này', value: (r) => congNo(r, asOf)?.paid ?? null },
    { key: 'debtLeft', header: 'Còn lại', type: 'money', width: 110, sum: true, bold: true, value: (r) => congNo(r, asOf)?.left ?? null },
    { key: 'debtState', header: 'TT thanh toán', width: 150, title: 'Phiếu chưa duyệt chưa ghi sổ nên chưa có công nợ', value: (r) => congNo(r, asOf)?.text ?? '', render: (r) => { const c = congNo(r, asOf); return c ? (c.cls ? <span className={`badge ${c.cls}`}>{c.text}</span> : <span className="muted">{c.text}</span>) : null; } },
    // [2026-11-15 Nguyễn Văn Thủy] tách trạng thái PHIẾU (nghiệp vụ) và trạng thái SỔ (kế toán); đơn đặt không ghi sổ (đóng góp)
    { key: 'status', header: 'Phiếu', width: 90, title: 'Trạng thái phiếu ở phân hệ: nháp, chờ duyệt, đã duyệt, đã huỷ; "Đang điều chỉnh" = phiếu đã ghi sổ đang sửa (sổ còn theo bản cũ)', value: (r) => (r.adjust ? 'Đang điều chỉnh' : STATUS_LABEL[r.status]), render: (r) => (r.adjust ? <span className="badge badge-warn" title={`Lý do: ${r.adjust.reason}`}>Đang điều chỉnh</span> : <>{STATUS_LABEL[r.status]}</>) },
    { key: 'ledgerState', header: 'Sổ', width: 120, title: 'Trạng thái vào sổ kế toán. Đơn đặt hàng không phát sinh kế toán nên không ghi sổ. Phiếu chưa duyệt chưa gửi vào cổng chờ', value: (r) => LEDGER_LABEL[r.ledger ?? 'not_sent'],
      render: (r) => { const s = r.ledger ?? 'not_sent'; return s === 'none' ? <span className="muted">Không ghi sổ</span> : <span className={`badge ${LEDGER_CLS[s]}`}>{LEDGER_LABEL[s]}</span>; } }, // [2026-11-20 Nguyễn Văn Thủy] chỉ để xem, không mở trang khác (đóng góp)
    // [2026-12-01 11:09 AM kiennt] NT-MH-036 — đơn đặt: đã lập phiếu nhập mua chưa (kể cả phiếu nháp), số phiếu nhập; lọc theo cột được (đóng góp)
    { key: 'receiptState', header: 'Đơn: nhập mua', width: 200, title: 'Đơn đặt đã lập phiếu nhập mua chưa: Chưa lập nhập mua · Đã lập nhập mua — chưa duyệt (phiếu nhập còn nháp / chờ duyệt) · Đã lập nhập mua (có phiếu nhập đã duyệt). Phiếu nhập đã huỷ không tính',
      value: (r) => (data ? nhapMuaCuaDon(r, data.docs)?.text ?? '' : ''),
      render: (r) => { const x = data ? nhapMuaCuaDon(r, data.docs) : null; return x ? <span className={`badge ${x.cls}`} title={x.docNos.length ? `Phiếu nhập: ${x.docNos.join(', ')}` : 'Chưa có phiếu nhập nào theo đơn này'}>{x.text}</span> : null; } },
    { key: 'progress', header: 'Đơn: đã nhận', width: 110, value: (r) => { if (r.kind !== 'order' || !data) return ''; const p = orderProgress(r, data.docs, undefined, data.units); const one = p.lines.length === 1 ? p.lines[0]! : null; return p.done ? 'Đủ' : p.buyDone ? 'Thiếu quà' : one ? `${one.received}/${one.ordered} ${one.unit}` : `${p.received}/${p.ordered} (ĐVT nhỏ nhất)`; } },
    // [2026-11-20 khanhtd] MUA-HANG — cột Hoá đơn của đơn đặt (từ phiếu nhập của đơn) và Khoản mục của phiếu chi phí (đóng góp)
    { key: 'invoiceState', header: 'Đơn: hoá đơn', width: 190, title: 'Hoá đơn NCC của đơn đặt, gom từ các phiếu nhập theo đơn (hoá đơn ghi trên phiếu nhập / lập từ MH22): Chưa nhập hàng · Chưa có HĐ · Có HĐ một phần · Đủ HĐ (cho phần hàng đã nhận)',
      value: (r) => invOf.get(r.id)?.text ?? '',
      render: (r) => { const x = invOf.get(r.id); if (!x) return null; const cls = { chua_nhap: 'badge-gray', chua_co: 'badge-bad', mot_phan: 'badge-warn', du: 'badge-ok' }[x.state];
        return <span className={`badge ${cls}`} title={[x.invoices.length ? `Hoá đơn: ${x.invoices.join(', ')}` : '', x.missing.length ? `Phiếu nhập chưa có hoá đơn: ${x.missing.join(', ')}` : ''].filter(Boolean).join('\n') || undefined}>{x.text}</span>; } },
    { key: 'costItem', header: 'Khoản mục', width: 190, title: 'Khoản mục chi phí của phiếu chi phí mua (Danh mục khoản mục). Phiếu cũ chưa chọn khoản mục: hiện loại chi phí cũ',
      value: (r) => (r.kind !== 'cost' ? '' : r.costItem ? `${r.costItem} · ${kmName.get(r.costItem) ?? ''}` : `(chưa chọn) ${r.costType ? COST_TYPES[r.costType] : ''}`),
      render: (r) => (r.kind !== 'cost' ? null : r.costItem ? <span><b className="mono">{r.costItem}</b> {kmName.get(r.costItem)}</span> : <span className="muted">chưa chọn{r.costType ? ` · ${COST_TYPES[r.costType]}` : ''}</span>) },
    { key: 'ledger', header: 'Chứng từ kế toán', width: 140, value: (r) => r.links.map((l) => l.docNo).join(', ') },
    { key: 'checks', header: 'Cần xử lý', width: 230, value: (r) => canXuLy(r).text, render: (r) => { const x = canXuLy(r); return x.text ? <span className={`badge ${x.cls}`} title={x.all}>{x.text}</span> : null; } },
    { key: 'note', header: 'Ghi chú', width: 320 },
    // Ai tạo, ai duyệt, lúc nào — "email đăng nhập (Họ tên)".
    { key: 'createdByLabel', header: 'Người tạo', width: 200, value: (r) => r.createdByLabel ?? r.createdByName ?? '' },
    { key: 'createdAt', header: 'Ngày giờ tạo', width: 140, value: (r) => (r.createdAt ? dt(r.createdAt) : '') },
    { key: 'approvedByLabel', header: 'Người duyệt', width: 200, value: (r) => r.approvedByLabel ?? '' },
    { key: 'approvedAt', header: 'Ngày giờ duyệt', width: 140, value: (r) => (r.approvedAt ? dt(r.approvedAt) : '') },
    { key: 'updatedAt', header: 'Sửa lần cuối', width: 140, hidden: true, value: (r) => (r.updatedAt ? dt(r.updatedAt) : '') },
    // [2026-12-02 11:06 AM kiennt] NT-MH-039 — MH11 gọn: Trạng thái = cột Phiếu + Sổ gộp một ô có màu; Chức năng: Xem / Sửa + In phiếu (thay nút Mở / sửa, In trên thanh) (đóng góp)
    ...(gon ? [
      { key: 'trangThai', header: 'Trạng thái', width: 130, title: 'Nháp · Chờ duyệt · Đã duyệt (đơn đặt không ghi sổ) · Đã ghi sổ / Chờ định khoản / Lỗi định khoản · Đã huỷ · Đang điều chỉnh',
        value: (r: StoredDoc) => trangThaiGon(r).text, render: (r: StoredDoc) => { const x = trangThaiGon(r); return <><span className={`badge ${x.cls}`} title={x.title}>{x.text}</span>{suaTrongKy(r) && <span className="badge badge-warn" style={{ marginLeft: 4 }} title={`Ngày hạch toán ${dmy(r.docDate)} (ngoài kỳ đang xem) — phiếu sửa lúc ${new Date(r.updatedAt ?? '').toLocaleString('vi-VN')}${r.boGhiSo?.length ? `; đã bỏ ghi sổ ${r.boGhiSo.length} lần: ${r.boGhiSo[r.boGhiSo.length - 1]!.reason}` : ''}`}>Sửa {dmy(ngayCua(r.updatedAt)).slice(0, 5)}</span>}</>; } },
      // [2026-12-04 kiennt] NT-MH-048 — thao tác chính theo trạng thái: đơn đặt đã duyệt còn hàng chưa nhập → "Lập phiếu nhập" (chép phần còn lại của đơn),
      //   Xem đơn chuyển vào ▾; đơn còn nhiều chi nhánh chưa nhận đủ: bấm mở menu chọn chi nhánh (mỗi chi nhánh một phiếu nhập);
      //   nháp / chờ duyệt / đang điều chỉnh → Sửa; còn lại → Xem (đóng góp)
      { key: 'action', header: 'Chức năng', width: 130, noFilter: true, noSort: true, noExport: true, value: () => '',
        render: (r: StoredDoc) => {
          // Đơn đặt đã duyệt: các chi nhánh nhận còn hàng chưa nhập. Đơn nhiều chi nhánh: mỗi chi nhánh lập phiếu nhập riêng phần của mình.
          const cnCho = r.kind === 'order' && r.status === 'approved' && !r.adjust && data ? orderProgressByBranch(r, data.docs, data.units).filter((x) => !x.progress.done).map((x) => x.branch) : [];
          const nhieuCN = r.kind === 'order' && deliveryBranches(r).length > 1;
          const lapNhap = cnCho.length > 0;
          const lap = (b: string) => setEditing(receiptFromOrder(r, data!.docs, today(), data!.units, nhieuCN ? b : undefined));
          const chonCN = lapNhap && cnCho.length > 1;
          const traDuoc = laCongNo(r);
          const nut = nutChinh({ kind: r.kind, status: r.status, lapNhap, traDuoc }, quyen);
          const phu = nutPhu(r, quyen);
          // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — phiếu đang ở khâu duyệt: nút chính mở hộp Khâu duyệt (đang chờ ai, nút đúng khâu, vết) (đóng góp)
          const oKhau = DANG_DUYET.has(r.status);
          const chinh = oKhau ? 'Khâu duyệt' : ({ 'lap-nhap': 'Lập phiếu nhập', 'tra-tien': 'Trả tiền', sua: 'Sửa', xem: 'Xem' } as const)[nut];
          return (
            <ChucNangDong chinh={chinh} chinhMoMenu={!oKhau && nut === 'lap-nhap' && chonCN} onChinh={() => (oKhau ? setKhau(r.id) : nut === 'lap-nhap' ? lap(cnCho[0]!) : nut === 'tra-tien' ? setTraTien({ ncc: r.partnerCode, chon: [r.id] }) : setEditing(r))}
              phu={<>
                {oKhau && <button type="button" className="ct-dong-muc" onClick={() => setEditing(r)}>Xem</button>}
                {r.status === 'pending_approval' && <button type="button" className="ct-dong-muc" onClick={() => setKhau(r.id)}>Khâu duyệt</button>}
                {nut === 'tra-tien' && <button type="button" className="ct-dong-muc" onClick={() => setEditing(r)}>Xem</button>}
                {nut === 'lap-nhap' && chonCN && cnCho.map((b) => <button key={b} type="button" className="ct-dong-muc" onClick={() => lap(b)} title={`Lập phiếu nhập phần còn lại của chi nhánh ${b}`}>Lập phiếu nhập {b} · {names.branchName(b)}</button>)}
                {nut === 'lap-nhap' && <button type="button" className="ct-dong-muc" onClick={() => setEditing(r)}>Xem đơn</button>}
                {/* [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — mũi tên Chức năng: Nhân bản · Ghi sổ · Lập điều chỉnh · Huỷ (không Bỏ ghi sổ / Xoá) (đóng góp) */}
                {phu.nhanBan && <button type="button" className="ct-dong-muc" onClick={() => setEditing(nhanBanPhieu(r))}>Nhân bản</button>}
                {phu.ghiSo && <button type="button" className="ct-dong-muc" onClick={() => void lamHangLoat(r.kind === 'order' ? 'duyệt' : 'ghi sổ', [r], (d) => purchaseApi.approve(d.id))}>{r.kind === 'order' ? 'Duyệt đơn' : 'Ghi sổ'}</button>}
                {phu.dieuChinh && <button type="button" className="ct-dong-muc" title="Lập phiếu điều chỉnh (số mới) sao từ phiếu này — chưa Ghi / Ghi sổ thì phiếu này giữ nguyên" onClick={() => setEditing(phieuDieuChinh(r))}>Lập điều chỉnh</button>}
                {r.adjustedBy && data?.docs.some((d) => d.id === r.adjustedBy!.id) && <button type="button" className="ct-dong-muc" onClick={() => setEditing(data.docs.find((d) => d.id === r.adjustedBy!.id)!)}>Mở phiếu điều chỉnh {r.adjustedBy.docNo}</button>}
                {phu.huy && <button type="button" className="ct-dong-muc" style={{ color: '#d92d20' }} onClick={() => void huyPhieu(r)}>Huỷ</button>}
                <PrintButton bare label="In phiếu" screen="MH03" memoryKey={`MH03:${r.kind}`} templates={mauInCua(r)} title={`In ${KIND_LABEL[r.kind].toLowerCase()} ${r.docNo}`}
                  getDocs={async () => [await layPhieuIn(r.id, { names, docs: data?.docs ?? [] })]} />
              </>} />
          );
        } },
    ] as Column<StoredDoc>[] : []),
  ];
  /** Trạng thái gộp (MH11 gọn): phiếu chưa duyệt theo trạng thái phiếu; đã duyệt theo trạng thái sổ. */
  function trangThaiGon(r: StoredDoc): { text: string; cls: string; title?: string } {
    if (r.adjust) return { text: 'Đang điều chỉnh', cls: 'badge-warn', title: `Lý do: ${r.adjust.reason}` };
    // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — chuỗi điều chỉnh (đóng góp)
    if (r.status === 'cancelled' && r.adjustedBy?.posted) return { text: 'Đã được điều chỉnh', cls: 'badge-warn', title: `Đã đảo bút toán — điều chỉnh bởi phiếu ${r.adjustedBy.docNo}${r.adjustOf ? `; phiếu gốc ${r.adjustOf.rootDocNo}` : ''}` };
    if (r.status === 'approved' && r.adjustedBy) return { text: 'Đang điều chỉnh', cls: 'badge-warn', title: `Phiếu điều chỉnh ${r.adjustedBy.docNo} còn nháp — phiếu này vẫn ghi sổ tới khi phiếu điều chỉnh ghi sổ` };
    if (r.status === 'draft') return { text: 'Nháp', cls: 'ct-tt-nhap' };
    if (r.status === 'pending_approval') return { text: 'Chờ duyệt', cls: 'badge-warn' };
    if (DANG_DUYET.has(r.status)) return { text: nhanTrangThaiKhau(r.status), cls: 'badge-warn', title: 'Đang trong các khâu duyệt — bấm Khâu duyệt để xem đang chờ ai' }; // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN (đóng góp)
    if (r.status === 'cancelled') return { text: 'Đã huỷ', cls: 'badge-gray', title: r.huy ? `${r.huy.reason} — ${r.huy.by}${r.huy.docNos?.length ? ` (đã đảo ${r.huy.docNos.join(', ')})` : ''}` : undefined };
    const l = r.ledger ?? 'not_sent';
    if (l === 'none' || l === 'not_sent') return { text: 'Đã duyệt', cls: 'ct-tt-duyet', title: l === 'none' ? 'Đơn đặt hàng không ghi sổ' : 'Đã duyệt, chưa vào sổ' };
    return { text: LEDGER_LABEL[l] ?? 'Đã duyệt', cls: LEDGER_CLS[l] ?? 'badge-gray' };
  }

  return (
    <>
      {/* [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — trả tiền dùng chung luồng Quỹ: một chứng từ UNC / PC, không lập UC (tài liệu 57 bước 5) (đóng góp) */}
      {khau && <KhauDuyet id={khau} onClose={() => setKhau(null)} onDone={() => void refresh()} />}
      {traTien && data && <TraTienChung ncc={traTien.ncc} chonSan={traTien.chon.map((id) => data.docs.find((d) => d.id === id)?.docNo ?? '').filter(Boolean)} onClose={() => setTraTien(null)} onDone={() => void refresh()} />}
      {!formsOnly && <>
      {/* [2026-12-02 11:06 AM kiennt] NT-MH-039 — MH11 gọn: không dòng tiêu đề (tên màn đã sáng ở thanh chức năng); Hướng dẫn là nút ? trên thanh nút (đóng góp) */}
      {gon ? null : report === 'tong-hop' ? <PageHeader title="Chứng từ mua hàng" code="MH11" helpKey="mua-hang-chung-tu"
        subtitle="Đơn đặt → phiếu nhập kho → trả tiền: lập, sửa, duyệt phiếu; mỗi phiếu một dòng với tiền trước / sau chiết khấu, thuế, đã trả / còn nợ; gom theo NCC, chi nhánh, mã hàng…" />
        : report === 'bao-cao' && theoMa ? <PageHeader title="Tổng hợp mua hàng theo mặt hàng" code="MH23A" helpKey="mua-hang-bao-cao"
          subtitle="Số lượng, giá trị mua, chiết khấu, trả lại và tổng giá trị mua của từng mặt hàng trong kỳ" />
        : report === 'bao-cao' ? <PageHeader title="Sổ chi tiết mua hàng" code="MH23" helpKey="mua-hang-bao-cao"
          subtitle="Chi tiết từng dòng hàng của các phiếu mua hàng theo kỳ: SL, đơn giá, tiền hàng trước / sau chiết khấu, thuế, tổng thanh toán, ký hiệu / số hoá đơn" />
        : !embedded && <PageHeader title="Chứng từ mua hàng" code="MH03" helpKey="mua-hang-chung-tu"
        subtitle="Đơn đặt → phiếu nhập kho → trả tiền, theo từng nhà cung cấp — phiếu tự áp chính sách của NCC, tự cảnh báo; duyệt là ghi sổ" />}
      {/* [2026-11-25 Nguyễn Văn Thủy] phiếu lưu bị lỗi (Nháp lỗi) — mở lại để sửa / truy vết (đóng góp) */}
      {!embedded && report !== 'bao-cao' && <NhapLoi onOpen={(d) => setEditing(d)} />}
      {(() => {
        const statusSel = <select className="select input" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Mọi trạng thái</option>{Object.entries(STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>;
        const outsideSel = <select className="select input" value={outside} onChange={(e) => setOutside(e.target.value)} title="Phiếu nhập không theo đơn đặt nào (ngoại lệ) — rà soát riêng"><option value="">Theo đơn / ngoài đơn: tất cả</option><option value="all">Chỉ phiếu nhập ngoài đơn</option><option value="lech">Phiếu nhập lệch đơn đặt (thiếu, thừa, mã ngoài đơn, lệch giá, đổi mã)</option></select>;
        const searchBox = <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm: số phiếu, NCC, MST, SĐT, địa chỉ, số HĐ, ghi chú" />;
        // [2026-12-02 11:06 AM kiennt] NT-MH-039 — MH11 gọn: MỘT thanh nút — ô tìm · kỳ (chữ bấm được) ‖ Làm mới · Nhập Excel · Xuất Excel · Cột · Bộ lọc (phễu) · Kiểu xem · Hướng dẫn · Thêm ▾ (đóng góp)
        // [2026-12-02 07:08 PM kiennt] NT-MH-039 — thanh nút danh sách dùng thành phần chung ThanhDanhSach (bố cục, thứ tự nút ở một chỗ) (đóng góp)
        const moNgoaiKy = () => { const min = ngoaiKy.reduce((m, d) => (d.docDate < m ? d.docDate : m), from || ngoaiKy[0]!.docDate); const max = ngoaiKy.reduce((m, d) => (d.docDate > m ? d.docDate : m), to || ngoaiKy[0]!.docDate); setFrom(min); setTo(max); };
        const thanhNutGon = gon ? (
          <ThanhDanhSach huongDan="mua-hang-chung-tu"
            boLocDaLuu={<BoLocCuaToi meta={MH11_META} search={chuoiBoLoc(boLocNay)} onSearch={apBoLoc} />}
            chiNhanh={{ value: branchCodes, onChange: setBranchCodes, kho: { value: whCodes, onChange: setWhCodes } }}
            ky={view !== 'nhom' ? { from, to, onChange: (a, b) => { setFrom(a); setTo(b); } } : undefined}
            trai={ngoaiKy.length > 0 ? <button type="button" className="btn btn-sm" style={{ color: 'var(--warn, #b45309)' }}
              title={`Bấm để hiện ${ngoaiKy.length} chứng từ lập trong khoảng ngày đang xem nhưng ngày hạch toán ngoài kỳ (thường là lập từ hoá đơn tháng trước): ${ngoaiKy.slice(0, 8).map((d) => `${d.docNo || '(nháp)'} ${dmy(d.docDate)}`).join(', ')}${ngoaiKy.length > 8 ? '…' : ''}`}
              onClick={moNgoaiKy}>+ {ngoaiKy.length} hạch toán ngoài kỳ</button> : undefined}
            them={tt.create ? (() => {
              const hdMoi: LuaChonThem = { key: 'hop-dong', label: 'Hợp đồng mua hàng', onClick: () => navigate(hopDongMoiPath(partner || undefined)) };
              const tenLoai = (k: PDoc['kind']) => (k === 'rebate' ? 'Chiết khấu / giảm giá sau mua' : KIND_LABEL[k]);
              const cuaThe = GROUPS.find((g) => g[0] === group)?.[2] ?? [];
              // [2026-12-09 kiennt] NT-MH-051 — giữ luật 09/12: mũi tên mỗi thẻ chỉ có nghiệp vụ con của thẻ đó; thẻ Tất cả đủ danh sách + Hợp đồng; thẻ Hợp đồng: nút chính lập hợp đồng (đóng góp)
              if (group === 'hop-dong') return { chinh: hdMoi, luaChon: [] };
              const loai: LuaChonThem[] = (cuaThe.length ? lapDuoc(cuaThe) : NEW_KINDS).filter((k) => k !== 'payment' || quyen.traTien).map((k) => ({ key: k, label: k === 'payment' ? 'Trả tiền theo hoá đơn' : tenLoai(k), onClick: () => (k === 'payment' ? setTraTien({ ncc: partner, chon: [] }) : setEditing(newDoc(k))) }));
              // thẻ chỉ có loại không được lập (vd thẻ Trả tiền khi thiếu quyền Quỹ): không hiện nút Thêm rỗng
              if (cuaThe.length && !loai.length) return undefined;
              return cuaThe.length ? { chinh: loai[0], luaChon: loai.slice(1) } : { luaChon: [hdMoi, ...loai] };
            })() : undefined}
            lamMoi={() => void refresh()}
            nhapExcel={tt.create ? () => setExcel(true) : undefined}
            bang={view === 'phieu' ? nb : undefined}
            boLoc={bl.boLoc(<>
                <div className="field"><label>Nhà cung cấp</label><PartnerPicker kind="supplier" value={bl.nhap.partner} onChange={(v) => bl.dat('partner', v)} placeholder="Tất cả" /></div>
                <div className="field"><label>Trạng thái</label>
                  <select className="select input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value)}><option value="">Tất cả</option>{Object.entries(STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
                {(group === 'all' || group === 'receipt') && <div className="field"><label>Theo đơn / ngoài đơn</label>
                  <select className="select input" value={bl.nhap.outside} onChange={(e) => bl.dat('outside', e.target.value)}><option value="">Tất cả</option><option value="all">Chỉ phiếu nhập ngoài đơn</option><option value="lech">Phiếu nhập lệch đơn đặt (thiếu, thừa, mã ngoài đơn, lệch giá, đổi mã)</option></select></div>}
                {group === 'receipt' && <div className="field"><label title="Hoá đơn NCC của phiếu nhập theo kế hoạch khai ở đơn đặt">Hoá đơn của phiếu nhập</label>
                  <select className="select input" value={bl.nhap.hd} onChange={(e) => bl.dat('hd', e.target.value)}><option value="">Tất cả</option>{Object.entries(HD_PHIEU).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>}
                {(group === 'all' || group === 'order') && <div className="field"><label title="Hoá đơn NCC của đơn đặt, gom từ các phiếu nhập theo đơn">Hoá đơn của đơn đặt</label>
                  <select className="select input" value={bl.nhap.hd} onChange={(e) => bl.dat('hd', e.target.value)}><option value="">Tất cả</option><option value="chua_du">Chưa đủ hoá đơn (chưa có + một phần)</option>{Object.entries(ORDER_INVOICE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>}
                {(group === 'all' || group === 'adjust') && <div className="field"><label title="Khoản mục của phiếu chi phí mua">Khoản mục chi phí</label>
                  <select className="select input" value={bl.nhap.km} onChange={(e) => bl.dat('km', e.target.value)}><option value="">Tất cả</option><option value="-">Chưa chọn khoản mục</option>{costItems.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}</select></div>}
                <label className="checkbox"><input type="checkbox" checked={bl.nhap.onlyErr} onChange={(e) => bl.dat('onlyErr', e.target.checked)} /> Chỉ phiếu còn lỗi (chặn duyệt)</label>
                {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — phiếu đã xoá (mềm) ẩn mặc định (đóng góp) */}
                <label className="checkbox"><input type="checkbox" checked={hienXoa} onChange={(e) => setHienXoa(e.target.checked)} /> Hiện cả phiếu đã xoá</label>
              </>)} />
        ) : null;
        const daChon = chonDs();
        const thanhChon = (
          <div className="row thanh-nut uxc-chon-bar" style={{ padding: '6px 12px', flexWrap: 'wrap' }}>
            <span>Đã chọn <b>{daChon.length}</b></span>
            <button type="button" className="lk" onClick={() => setChon(new Set())}>Bỏ chọn</button>
            {quyen.duyet && <button type="button" className="btn btn-sm" disabled={dangLam} title="Ghi sổ các phiếu nháp đã chọn (đơn đặt: duyệt)"
              onClick={() => void lamHangLoat('ghi sổ', daChon.filter((d) => d.status === 'draft' || d.status === 'pending_approval'), (d) => purchaseApi.approve(d.id))}>Ghi sổ</button>}
            {/* [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — hàng loạt chỉ Ghi sổ; điều chỉnh / huỷ làm từng phiếu (đóng góp) */}
            <span className="muted" title="Theo quy định: chứng từ đã ghi sổ không bỏ ghi sổ, không xoá — mở từng phiếu để Lập điều chỉnh hoặc Huỷ">Lập điều chỉnh / Huỷ hàng loạt: đang phát triển theo nghiệp vụ</span>
            {dangLam && <span className="muted">Đang làm…</span>}
          </div>
        );
        const body = (
          <div className={embedded ? 'uxc' : 'card uxc'}>
        {/* [2026-12-02 06:00 PM kiennt] NT-MH-039 — giữ thẻ Hợp đồng trong MH11 như trước (người dùng: "màn hợp đồng đâu rồi") (đóng góp) */}
        {/* [2026-12-02 10:10 PM kiennt] NT-MH-039 — hàng thẻ nhóm chứng từ dùng thành phần chung TheDanhSach (đóng góp) */}
        {view !== 'nhom' && <TheDanhSach ds={GROUPS.filter(([k]) => k !== 'hop-dong' || (!embedded && report !== 'bao-cao')).map(([k, l]) => [k, l] as const)} chon={group} onChon={setGroup} />}
            {/* [2026-11-19 Nguyễn Văn Thủy] thẻ Hợp đồng: danh sách hợp đồng mua (MH29) ngay trong MH11 — không ghi sổ (đóng góp) */}
            {group === 'hop-dong' && !embedded ? <HopDongMuaPage embedded partner={partner} /> : <>
            {/* Nhúng trong hồ sơ NCC (chỗ hẹp): bộ lọc gọn trên một hàng thay cho bảng lọc bên trái. */}
            {embedded && <div className="filters" style={{ paddingBottom: 0 }}>
              <NgayInput className="input" style={{ width: 140 }} value={from} onChange={(e) => setFrom(e.target.value)} title="Từ ngày" />
              <NgayInput className="input" style={{ width: 140 }} value={to} onChange={(e) => setTo(e.target.value)} title="Đến ngày" />
              <LocKho value={khoFilter} onChange={(v) => { setBranchCodes(v.branches.join(',')); setWhCodes(v.warehouses.join(',')); }} />
              {cloneElement(statusSel, { style: { width: 150 } })}
              {cloneElement(outsideSel, { style: { width: 210 } })}
              {cloneElement(searchBox, { style: { flex: 1, minWidth: 220 } })}
            </div>}
            {((!embedded && partner) || onlyErr || (!embedded && outside)) && <div className="filters" style={{ paddingBottom: 0 }}>
              {!embedded && outside && <button className="btn btn-sm" onClick={() => setOutside('')} title="Bỏ lọc">{outside === 'cho' ? 'Nhập ngoài đơn — chờ rà soát' : outside === 'lech' ? 'Phiếu nhập lệch đơn đặt' : 'Chỉ phiếu nhập ngoài đơn'} ✕</button>}
              {onlyErr && <button className="btn btn-sm" onClick={() => setOnlyErr(false)} title="Bỏ lọc">Chỉ phiếu còn lỗi ✕</button>}
            </div>}
        {gon ? (chon.size > 0 ? thanhChon : thanhNutGon) : <div className="row thanh-nut" style={{ gap: 6, padding: '6px 12px', flexWrap: 'wrap' }}>
          {/* [2026-11-20 Nguyễn Văn Thủy] UX MUA HÀNG GỌN — đang ở thẻ nào thì có sẵn nút lập đúng loại của thẻ; loại khác chọn ở hộp bên cạnh (đóng góp) */}
          {/* [2026-12-07 Nguyễn Văn Thủy] VD — nút tạo chung NutTao: loại của thẻ đang mở là nút chính, loại khác ở mũi tên liền nút (thay hộp chọn) (đóng góp) */}
          {report !== 'bao-cao' && tt.create && (() => {
            const ten = (k: PDoc['kind']) => KIND_LABEL[k];
            const cuaThe = lapDuoc(GROUPS.find((g) => g[0] === group)?.[2] ?? []);
            const chinh = group === 'hop-dong' && !embedded ? 'hop-dong' : cuaThe[0];
            const moHopDong = () => navigate(hopDongMoiPath(partner || undefined));
            // [2026-12-09 08:30 AM Nguyễn Văn Thủy] MH — lỗi 08/12: mũi tên của mỗi thẻ chỉ có nghiệp vụ con của thẻ đó (Mua hàng: Mua dịch vụ, Nhận hàng khuyến mại,
            //   [11/12 bỏ: phiếu nhập mua đủ]); chức năng chính khác (Hợp đồng, Trả lại, Giảm giá, Trả tiền) mở ở thẻ riêng. Thẻ Tất cả giữ đủ danh sách (đóng góp)
            const thuTu = chinh ? cuaThe : NEW_KINDS;
            const menu = [
              ...(!embedded && !chinh ? [{ key: 'hop-dong', label: 'Hợp đồng mua hàng', onClick: moHopDong }] : []),
              ...thuTu.filter((k) => k !== chinh).map((k) => ({ key: k, label: ten(k), onClick: () => setEditing(newDoc(k)) })),
            ];
            return !chinh ? <NutTao menu={menu}>Thêm chứng từ</NutTao>
              : chinh === 'hop-dong' ? <NutTao onClick={moHopDong} menu={menu}>Hợp đồng mua hàng</NutTao>
              : <NutTao onClick={() => setEditing(newDoc(chinh))} menu={menu}>{ten(chinh)}</NutTao>;
          })()}
          <button className="btn btn-sm" disabled={!sel} onClick={() => sel && setEditing(sel)}>{sel?.status === 'approved' ? 'Xem' : 'Mở / sửa'}</button>
          {/* In phiếu đang chọn; mẫu theo loại phiếu (đơn đặt, nhập kho, trả hàng, phiếu chi…), số liệu nạp lại từ máy chủ. */}
          <PrintButton small screen="MH03" memoryKey={`MH03:${sel?.kind ?? ''}`} templates={mauInCua(sel ?? { kind: 'receipt' })} disabled={!sel} title={sel ? `In ${KIND_LABEL[sel.kind].toLowerCase()} ${sel.docNo}` : 'Chọn một chứng từ để in'}
            getDocs={async () => (sel ? [await layPhieuIn(sel.id, { names, docs: data?.docs ?? [] })] : [])} />
          {report !== 'bao-cao' && tt.create && <button className="btn btn-sm" onClick={() => setExcel(true)}>Nhập từ Excel</button>}
          {report === 'bao-cao' && <Link className="btn btn-sm" to="/mua-hang/tong-hop" title="Lập / sửa / duyệt phiếu ở Chứng từ mua hàng (MH11)">Lập phiếu ở MH11 →</Link>}
          <button className="btn btn-sm btn-nap" onClick={() => void refresh()} title="Làm mới dữ liệu từ máy chủ"><RefreshCw size={14} /> Làm mới</button>
          <span className="row" style={{ gap: 0, marginLeft: 8 }} title="Xem cùng các phiếu đang lọc theo phiếu, theo từng dòng hàng (như BH01 Báo cáo bán hàng) hoặc cộng dồn theo mã hàng (như BH02 Tổng hợp bán hàng)">
            {VIEWS[report ?? ''].map(([k, l]) => <button key={k} type="button" className={`btn btn-sm ${view === k ? 'btn-primary' : ''}`} onClick={() => setView(k)}>{l}</button>)}
          </span>
          {view !== 'nhom' && <span className="muted" style={{ fontSize: 12, alignSelf: 'center' }}>{rows.length} chứng từ · <span className="ct-cho-chu">chữ cam = chưa duyệt</span></span>}
          {view !== 'nhom' && ngoaiKy.length > 0 && <button type="button" className="btn btn-sm" style={{ color: 'var(--warn, #b45309)' }}
            title={`Bấm để hiện ${ngoaiKy.length} chứng từ lập trong khoảng ngày đang xem nhưng ngày hạch toán ngoài kỳ (thường là lập từ hoá đơn tháng trước): ${ngoaiKy.slice(0, 8).map((d) => `${d.docNo || '(nháp)'} ${dmy(d.docDate)}`).join(', ')}${ngoaiKy.length > 8 ? '…' : ''}`}
            onClick={moNgoaiKy}>
            {/* [2026-12-09 kiennt] NT-MH-051 — chữ ngắn cho thanh nút không xuống dòng; giải thích đủ ở chú thích khi trỏ chuột (đóng góp) */}
            + {ngoaiKy.length} hạch toán ngoài kỳ</button>}
        </div>}
        {notice && <div className="alert alert-ok" style={{ margin: '0 12px 6px' }}>{notice}</div>}
        {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — bỏ thanh cộng chi phí theo khoản mục (chưa chọn khoản mục…) ở danh sách: ít quan trọng, gây rối (đóng góp) */}
        <ErrorBox error={error ? errorText(error) : null} />
        {/* [2026-11-25 Nguyễn Văn Thủy] mở từ liên kết chưa có kỳ: gom theo nhóm vẫn cần kỳ → mặc định đầu tháng đến hôm nay (đóng góp) */}
        {view === 'nhom' ? <TongHopTheoNhom from={from || `${today().slice(0, 7)}-01`} to={to || today()} />
        : !isLoading && data && view !== 'phieu' ? (
          <XemTheoMaHang docs={rows} data={data} mode={view} partnerName={names.partnerName} onOpen={(d) => setEditing(d)} locDong={ln.coLoc ? ln.loc : undefined}
            khoText={(d) => { const k = d.kind === 'order' ? khoOf(d.branchCode, d.deliveryWarehouse) : khoOf(d.branchCode, d.warehouseCode); return k; }} />
        ) : vung === 'loi' ? null : vung === 'tai' || !data ? <Loading /> : (<>
          <DataGrid storageKey={embedded ? "mh-chung-tu-ncc" : report === 'bao-cao' ? 'mh-bao-cao-phieu' : gon ? `mh-ct-gon-${group}` : `mh-ct-v5-${group}`} exportName="chung-tu-mua-hang" rows={rows} rowKey={(r) => r.id} onSelect={setSel} onRowClick={setSel} onRowDoubleClick={(r) => setEditing(r)}
            maxHeight={xemNhanh.maxHeight}
            viewRef={xemRef} rowClassName={(r) => `${dongChungTu(r.status)}${chon.has(r.id) ? ' uxc-chon' : ''}`} columns={embedded ? columns.filter((c) => !NCC_COLS.includes(c.key)) : report === 'bao-cao' ? columns : gon ? cotGon(columns, group) : cotTheoLoai(columns, group)} footerLabel="Cộng"
            emptyText={gon ? 'Chưa có chứng từ — bấm “Thêm” để lập' : 'Chưa có chứng từ — chọn “+ Thêm chứng từ…”'} {...(gon ? { gon: true, exportRef: nb.xuat, columnsRef: nb.cot } : {})} />
          {xemNhanh.vach}
          <XemNhanhPhieu doc={sel && rows.some((r) => r.id === sel.id) ? sel : null} docs={data.docs} />
          {/* [2026-12-23 03:15 PM Nguyễn Văn Thủy] LOI-HDSD-#18 — thẻ Trả tiền NCC hiện cả chứng từ trả tiền lập ở Tiền mặt / Tiền gửi (phiếu chi, uỷ nhiệm chi) (đóng góp) */}
          {group === 'payment' && <TraTienQuy docs={data.docs} from={from} to={to} partner={partner} />}
        </>)}
            </>}
          </div>
        );
        if (embedded || gon) return body;
        return (
          <FilterLayout filters={<>
            {!embedded && <div className="field"><label>Nhà cung cấp</label><PartnerPicker kind="supplier" value={partner} onChange={setPartner} placeholder="Mọi nhà cung cấp" /></div>}
            <DateRange from={from} to={to} remember={false} onChange={(a, b) => { setFrom(a); setTo(b); }} />
            <BranchSelect value={branchCodes} onChange={setBranchCodes} warehouses={{ value: whCodes, onChange: setWhCodes }} />
            {view !== 'phieu' && view !== 'nhom' && <ChonNhomHang value={nhom} onChange={setNhom} />}
            <div className="field"><label>Trạng thái</label>{statusSel}</div>
            {/* [2026-11-20 khanhtd] MUA-HANG — lọc đơn đặt theo hoá đơn, phiếu chi phí theo khoản mục (đóng góp) */}
            {group === 'receipt' && <div className="field"><label title="Hoá đơn NCC của phiếu nhập theo kế hoạch khai ở đơn đặt">Hoá đơn của phiếu nhập</label>
              <select className="select input" value={hd} onChange={(e) => setHd(e.target.value)}><option value="">Tất cả</option>
                {Object.entries(HD_PHIEU).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>}
            {(group === 'all' || group === 'order') && <div className="field"><label title="Hoá đơn NCC của đơn đặt, gom từ các phiếu nhập theo đơn">Hoá đơn của đơn đặt</label>
              <select className="select input" value={hd} onChange={(e) => setHd(e.target.value)}><option value="">Tất cả</option><option value="chua_du">Chưa đủ hoá đơn (chưa có + một phần)</option>
                {Object.entries(ORDER_INVOICE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>}
            {(group === 'all' || group === 'receipt') && <div className="field"><label title="Khoản mục của phiếu chi phí mua (Danh mục khoản mục)">Khoản mục chi phí</label>
              <select className="select input" value={km} onChange={(e) => setKm(e.target.value)}><option value="">Tất cả</option><option value="-">Chưa chọn khoản mục</option>
                {costItems.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}</select></div>}
          </>}>{body}</FilterLayout>
        );
      })()}
      </>}
      {data && forms.map((f) => <PhieuMuaForm key={f.id} value={f} khoiPhuc={khoiPhuc.current.get(f.id)} data={data} onClose={() => closeForm(f.id)} onSaved={() => void refresh()} onOpen={(d) => { if (!forms.some((x) => x.id === d.id)) chaCua.current.set(d.id, f.id); setEditing(d); }} />)}
      {excel && data && <NhapExcel data={data} partnerCode={partner} onClose={() => setExcel(false)} onDone={(n) => { setExcel(false); if (formsOnly) { navigate(`/mua-hang/tong-hop?ncc=${encodeURIComponent(partner)}&trang-thai=draft`); return; } setStatus('draft'); setNotice(`Đã tạo ${n} phiếu nháp từ Excel — kiểm lại từng phiếu rồi gửi duyệt / duyệt.`); void refresh(); }} />}
    </>
  );
}

// [2026-12-23 03:15 PM Nguyễn Văn Thủy] LOI-HDSD-#18 — trả tiền NCC nay lập ở Tiền mặt / Tiền gửi (Trả tiền nhà cung cấp theo hoá đơn): thẻ Trả tiền NCC
//   liệt kê phiếu chi / uỷ nhiệm chi trả cho các NCC của Mua hàng trong kỳ đang xem; bấm số để mở ở màn gốc (đóng góp)
interface PhieuTien { id: string; docNo: string; docDate: string; total: number; partnerCode: string | null; description: string; status: string; docType: 'payment' | 'bank_payment' }
function TraTienQuy({ docs, from, to, partner }: { docs: StoredDoc[]; from: string; to: string; partner: string }) {
  const names = useNames();
  const ncc = useMemo(() => new Set(docs.map((d) => d.partnerCode).filter(Boolean)), [docs]);
  const q = useQuery({
    queryKey: ['mua-hang', 'tra-tien-quy', from, to], staleTime: 30_000,
    queryFn: async () => (await Promise.all((['payment', 'bank_payment'] as const).map((t) => api.getPage<PhieuTien[]>('/api/v1/documents', { from: from || undefined, to: to || undefined, docType: t, pageSize: ALL_ROWS })
      .then((r) => r.data.map((x) => ({ ...x, docType: t })))))).flat(),
  });
  const ds = (q.data ?? []).filter((x) => x.status !== 'cancelled' && x.partnerCode && (partner ? x.partnerCode === partner : ncc.has(x.partnerCode)));
  return (
    <div style={{ padding: '8px 12px' }}>
      <h4 style={{ margin: '4px 0' }}>Chứng từ trả tiền lập ở Tiền mặt / Tiền gửi</h4>
      {q.isLoading ? <Loading /> : <BangNho rows={ds} rowKey={(x) => `${x.docType}-${x.id}`} columns={[
        { key: 'docDate', header: 'Ngày', render: (x) => dmy(x.docDate) },
        { key: 'docNo', header: 'Số chứng từ', className: 'mono', render: (x) => <Link to={x.docType === 'bank_payment' ? '/nghiep-vu/phieu-bao-no' : '/nghiep-vu/phieu-chi'} title="Mở ở màn Uỷ nhiệm chi / Phiếu chi">{x.docNo}</Link> },
        { key: 'docType', header: 'Loại', value: (x) => (x.docType === 'bank_payment' ? 'Uỷ nhiệm chi' : 'Phiếu chi') },
        { key: 'partnerCode', header: 'Nhà cung cấp', value: (x) => names.partnerName(x.partnerCode ?? '') },
        { key: 'total', header: 'Số tiền', className: 'num', value: (x) => x.total, render: (x) => vnd(x.total) },
        { key: 'description', header: 'Diễn giải', value: (x) => x.description ?? '' },
      ]} />}
    </div>
  );
}

/** [2026-12-09 11:00 AM Nguyễn Văn Thủy] MH11 — khung xem nhanh dưới bảng: dòng hàng của chứng từ đang chọn (phiếu trả tiền: các phiếu được trả) (đóng góp) */
function XemNhanhPhieu({ doc, docs }: { doc: StoredDoc | null; docs: StoredDoc[] }) {
  if (!doc) return <KhungXemNhanh tieuDe="Xem nhanh" />;
  const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 });
  const tien = (n: number) => Math.round(n).toLocaleString('vi-VN');
  const phu = `${KIND_LABEL[doc.kind]} ${doc.docNo || '(nháp)'} · ${dmy(doc.docDate)} · ${STATUS_LABEL[doc.status]} — bấm hai lần để mở`;
  if (doc.kind === 'payment' || doc.kind === 'prepayment') {
    const refs = docs.filter((d) => (doc.refIds ?? []).includes(d.id));
    return <KhungXemNhanh tieuDe="Xem nhanh" phu={phu}>
      {/* // [2026-12-14 02:10 PM Võ Hoàng] PHASE-047 — S047-4: bảng thô → BangNho; dòng tổng giữ số tiền trả của phiếu (đóng góp) */}
      <div className="xn-cuon"><BangNho
        rows={refs}
        rowKey={(d) => String(d.id)}
        emptyText="Không gắn chứng từ cụ thể — trừ theo hạn sớm trước"
        columns={[
          { key: 'docNo', header: 'Trả cho chứng từ', className: 'mono', value: (d) => d.docNo, footer: <b>Số tiền trả</b> },
          { key: 'docDate', header: 'Ngày', value: (d) => d.docDate, render: (d) => dmy(d.docDate), footer: '' },
          { key: 'kind', header: 'Loại', value: (d) => KIND_LABEL[d.kind], footer: '' },
          { key: 'total', header: 'Tổng tiền chứng từ', type: 'money', value: (d) => d.totals?.total ?? 0, render: (d) => tien(d.totals?.total ?? 0), footer: <b>{tien((doc.amount ?? 0) + (doc.ckttAmount ?? 0))}</b> },
        ]}
      /></div>
    </KhungXemNhanh>;
  }
  const ls = doc.lines ?? [];
  const thanhTien = (l: StoredDoc['lines'][number]) => { const g = (l.qty || 0) * (l.price || 0); return g - (l.discountAmt ?? g * ((l.discountPct ?? 0) / 100)); };
  return <KhungXemNhanh tieuDe="Xem nhanh" phu={`${phu} · ${ls.length} dòng`}>
    {/* // [2026-12-14 02:10 PM Võ Hoàng] PHASE-047 — S047-4: bảng thô → BangNho; dòng tổng giữ tổng tiền thanh toán của chứng từ (không cộng lại từ dòng) (đóng góp) */}
    <div className="xn-cuon"><BangNho
      rows={ls}
      rowKey={(l, i) => l.lineKey ?? String(i)}
      emptyText="Chứng từ không có dòng hàng."
      columns={[
        { key: 'stt', header: '#', noFilter: true, noSort: true, render: (l) => ls.indexOf(l) + 1, footer: '' },
        { key: 'sku', header: 'Mã hàng', className: 'mono', value: (l) => l.sku, footer: <b>Tổng tiền thanh toán</b> },
        { key: 'name', header: 'Tên hàng', value: (l) => l.name, footer: '' },
        { key: 'unit', header: 'ĐVT', value: (l) => l.unit, footer: '' },
        { key: 'qty', header: 'Số lượng', type: 'qty', value: (l) => l.qty || 0, render: (l) => so(l.qty || 0), footer: '' },
        { key: 'price', header: `Đơn giá ${doc.priceIncludesVat ? '(gồm thuế)' : '(chưa thuế)'}`, type: 'money', value: (l) => l.price || 0, render: (l) => tien(l.price || 0), footer: '' },
        { key: 'ck', header: 'Chiết khấu', className: 'num', noFilter: true, value: (l) => l.discountAmt || l.discountPct || 0, render: (l) => (l.discountAmt ? tien(l.discountAmt) : l.discountPct ? `${l.discountPct}%` : ''), footer: '' },
        { key: 'amount', header: 'Thành tiền', type: 'money', value: (l) => thanhTien(l), render: (l) => tien(thanhTien(l)), footer: <b>{tien(doc.totals?.total ?? 0)}</b> },
        { key: 'tax', header: 'Thuế suất', value: (l) => TAX_LABEL[l.taxCode] ?? l.taxCode ?? '', footer: '' },
        { key: 'lineType', header: 'Loại', value: (l) => (l.lineType === 'buy' ? 'Hàng mua' : 'Hàng tặng'), footer: '' },
      ]}
    /></div>
  </KhungXemNhanh>;
}
