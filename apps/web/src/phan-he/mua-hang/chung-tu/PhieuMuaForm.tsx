/**
 * PHIẾU MUA HÀNG THÔNG MINH — một form cho mọi chứng từ phía mua (đơn đặt, nhập mua, trả / đổi hàng, nhận / xuất quà, chi phí,
 * ứng trước, trả tiền). Tổng tiền tính ngay khi gõ (bộ máy dùng chung); sau mỗi lần sửa, máy chủ phân tích bằng số liệu thật
 * và bảng "Trợ lý mua hàng" bên phải cập nhật:
 *   1. Kiểm tra: lệch giá, vượt hạn mức, thiếu / thừa quà, trùng / lệch hoá đơn, thiếu lô, cận date (bấm để nhảy tới dòng)
 *   2. Giá mua của dòng đang chọn: giá cố định + 5 lần nhập gần nhất (mọi nguồn nhập)
 *   3. Chính sách tự áp · 4. Công nợ & hạn mức (nợ thật theo sổ) · 5. Tổng tiền, hạn thanh toán, CKTT
 * Duyệt = ghi sổ thật (bút toán, công nợ, kho). Còn cảnh báo chặn thì không duyệt được; vượt hạn mức thì người có quyền
 * "Duyệt ngoại lệ" (ghi lý do vào nhật ký).
 */
import { NutMenu } from '@/components/NutMenu';
import { useT } from '@bizcity/web-shell/i18n';
import { hoiXacNhan, thongBao } from '@/components/khung/HopXacNhan';
import { ArrowDown, BookOpen, Bot, ChevronDown, Calculator, ChevronUp, History, Paperclip, Search, Settings2 } from 'lucide-react';
import { PhanBoChietKhau, chiaPhanBo } from './PhanBoChietKhau';
import { nhanBanPhieu, phieuDieuChinh } from '../du-lieu/nhan-ban';
import { LichSuDieuChinh, LuongHoaDon, MoPhieuMua } from '../thanh-phan/LichSuDieuChinh';
import { DongDichVu, dongDichVuMoi } from './DongDichVu';
import { ChiPhiMuaHang, chiPhiCuaPhieu } from './ChiPhiMuaHang';
import { DuoiBang } from './DuoiBang';
import { TraTienChung } from '@/features/vouchers/TraTienChung';
import { BangChungTuTra } from './BangChungTuTra';
import { HanhTrinhHoaDon, dungHanhTrinh, hdTruoc } from './HanhTrinhHoaDon';
import { NganTruot } from '@/components/NganTruot';
import { CuonNgangNoi } from '@/components/CuonNgangNoi';
import { chiPhiMuaTheoPhieu } from '../du-lieu/chi-phi-mua';
import { KhungHoaDonGoc } from '../hoa-don/KhungHoaDonGoc';
import { SuaHoaDon } from './SuaHoaDon';
import { ChonKho } from '@/components/phieu-hang/ChonKho';
import { NutSuaAcc41 } from '@/features/posting/QuyTacHachToanPage';
import { ChonHopDong } from '../hop-dong/ChonHopDong';
import { hopDongPath } from '../hop-dong/HopDongPage';
import { ChonNhieuChiNhanh } from '@/components/phieu-hang/ChonNhieuChiNhanh';
import { ChonNhieuKho } from '@/components/phieu-hang/ChonNhieuKho';
import { ChonPhieuNhapCho, dongTuPhieuNhap } from './NhapTruoc';
import { ThemBoPhanNhanh, ThemDanhMucNhanh, ThemKhoNhanh } from '@/components/phieu-hang/ThemDanhMucNhanh';
import { useKiemLoi } from '@/components/useKiemLoi';
import { bangDan, soDan } from '@/lib/danExcel';
import { readTable, phieuNhapZ, REBATE_AS_TEXT, khongGanHang, laCkTrenPhieu, type RebateAs } from '@bizcity/mua-hang-domain';
import { XuatVatO, useQuyenXuatVat, MSG_XUAT_VAT_KHONG_QUYEN } from '@/components/XuatVatO';
import { Link } from 'react-router-dom';
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { gridNav } from '@/lib/gridNav';
import { useDockWindow } from '@/layout/WindowDock';
// [2026-12-26 10:34 AM Võ Hoàng] S047-49 — lát 3: MH11 dựng trên khung chứng từ chung (vỏ, thẻ, khối ô, tổng) như BH10 / BH11 — giao diện, dữ liệu gửi đi không đổi (đóng góp)
import { ChungTuChan, ChungTuFieldGroup, ChungTuHeader, ChungTuNutDau, ChungTuTabs, ChungTuThan, ChungTuTong, KhungChungTuVo } from '@/components/chung-tu/KhungChungTu';
import { VungViec } from '@/components/chung-tu/VungViec'; // [2026-12-27 11:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lát 3: vùng việc của MH11 (docRef mua-hang.document:<id>, 0158)
import { ChuoiChungTu } from '../thanh-phan/ChuoiChungTu';
import { refOf } from '@ketoan/contracts';
import {
  COST_TYPES, TAX_RATE, amountTax, donQuaChinhSach, daysBetween, termBaseDate, ctkmCuaDong, autoLineType, baseUnitOf, brandMix, ckttFor, computeDoc, defaultUnitFor, invoiceFixTolerance, deliveryBranchOf, deliveryBranches, invoiceKey, invoicePlanText, invoicesOf, orderProgress, orderProgressByBranch, orderReconcile, priceFor, promoBoard, ratioOf, receiptFromOrder, skuInfo, syncGifts, termFromRule, termText,
  type DocInvoice, type InvoicePlan, type LineType, type PDoc, type PLine, type ProductUnit, type PromoRow, type SupplierProduct,
  type Check, type TraceItem, type Policy,
} from '@bizcity/mua-hang-domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText, type ApiError } from '@/lib/api';
import { useQuyenMan } from '@/lib/auth';
import { Modal, NumInput, openNextInEdit } from '@/components/ui';
import { roundPrice } from '@/lib/format';
import { HelpDrawer } from '@/components/HelpDrawer';
import { BranchPicker } from '@/components/filters';
import { useCayDonVi } from '@/lib/cayDonVi';
import { TheTaiSan, type AssetKind } from '../../the-tai-san';

const TEN_THE: Record<AssetKind, string> = { tool: 'Thẻ CCDC', fixed_asset: 'Thẻ TS', prepaid: 'Thẻ CPTT' };
import { useKhoanMucCay } from '@/lib/khoanMuc';
import { workBranch } from '@/lib/workBranch';
import { AccountPicker, ItemPicker, ListPicker, PartnerPicker, useAccountList } from '@/components/pickers';
import { useNhomHang } from '@/components/CayNhomHang';
import { GOODS_KINDS, KIND_LABEL, P, STATUS_LABEL, TAX_LABEL, contractFor, lastUsed, tinhTrangHd, today, purchaseApi, useBrands, useNames, useSupplierBrands, vnd, type Analysis, type Attachment, type MhData, type StoredDoc, type DongTon } from '../du-lieu';
import { CheckList, UsageBar, dmy, statusBadge } from '../chung';
import { ChonMatHang, type CatalogItem } from '../thanh-phan/ChonMatHang';
import { NhapExcelChung } from '../thanh-phan/NhapExcelChung';
import { nhapDongHang, xuatDongHang, type DongHangCot, type DongNhap } from './DongHangExcel';
import { BangKhuyenMai, KhuyenMaiBar, KhuyenMaiPanel } from '../thanh-phan/KhuyenMai';
import { hieuLucCua } from '../thanh-phan/hieuLuc';
import { useDimension } from '@/components/voucher/lookups';
import { TermEditor } from '../chinh-sach/quyTac';
import { TepDinhKem } from '../dinh-kem/TepDinhKem';
import { NccInfo } from '../thanh-phan/NccInfo';
import { LichSu } from '../thanh-phan/LichSu';
import { DienMatHang } from './DienMatHang';
import { nhapMuaCuaDon } from './nhapMuaCuaDon';
import { ProductEditor } from '../../../features/catalog/ProductsPage';
import { factsText, stockSnapshot, useHierarchy, useNeedOf } from '../ton-max/api';
import { XemMauNcc, xuatMauNcc, type MauNccInfo, type MauNccNhan, type MauNccPart } from './MauDonNcc';
import { PrintButton } from '@/components/print';
import { STATE_LABEL, invoiceApi, receiptPartsFromInvoice } from '../hoa-don/api';
import { CanhBaoNangCao, mucNangCao } from './CanhBaoNangCao';
import { invoiceLabel, sameInvoice, allocate as chiaPhan } from '@bizcity/mua-hang-domain';
import { ngayCT, autoExpDate, computeExpDate, isInboundLine, shelfLifeText, type ShelfLife } from '@bizcity/mua-hang-domain'; // [2026-11-30 11:17 AM kiennt] NT-DM-020 (đóng góp)
import { ChonChungTu } from '../thanh-phan/ChonChungTu';
// [2026-12-09 kiennt] NT-MH-052 — ô chọn chứng từ theo khung chung: bấm ô là chọn, bỏ nút "Chọn… (n)" trùng việc; nút bỏ chọn trong ô (đóng góp)
import { OChonChungTu } from '@/components/khung/ChonChungTu';
import { dongOGanThem, moOGanThem, useOGanThem } from '@/layout/rail/oGanThem';
import { HoaDonModal } from '../hoa-don/HoaDonModal';
import { nhapLoiDangMo } from './NhapLoi';
import type { InvoiceFileRef, InvoiceRow } from '../hoa-don/api';
import { XemTep } from '../dinh-kem/XemTep';
import { layPhieuIn, mauInCua } from './mauIn';
import { ChonThue, maThueMoi } from '@/lib/thueGtgt';
import { thueMacDinh } from '@/lib/tradeDocs';
import { NgayInput } from '@/components/NgayInput';
import { createPortal } from 'react-dom';
// [2026-12-09 kiennt] NT-MH-050 — nhóm ô đầu phiếu dùng chung khung (đóng góp)
import { NhomThongTin } from '@/components/khung/DauPhieu';
// [2026-12-14 02:10 PM Võ Hoàng] PHASE-047 — S047-4: bảng chỉ đọc (phân bổ, bỏ ghi sổ, điều chỉnh) vẽ bằng bảng nhỏ chung (R-VF-2, SC-UI-4) (đóng góp)
import { BangNho } from '@/components/khung';
import { NutTheoKhau } from './KhauDuyet'; // [2026-12-26 12:06 PM Nguyễn Văn Thủy] HT12-CHUAN — nút theo khâu duyệt (đóng góp)

/** Loại vết chốt hiện trên Bảng khuyến mại của phiếu đã duyệt. */
const CHOT_KINDS: string[] = ['item_discount', 'qty_tier', 'trade_discount', 'payment_discount', 'promo_gift', 'manual'];

/** Loại phiếu sửa sau duyệt bằng bản điều chỉnh (khớp ADJUST_KINDS phía máy chủ). */
const ADJUST_KINDS: string[] = ['receipt', 'return', 'exchange', 'gift_in', 'gift_out', 'cost', 'rebate'];

type Tab = 'hang' | 'tra' | 'chi' | 'tien-do' | 'thanh-toan' | 'hoa-don' | 'hach-toan' | 'gia-von' | 'tep' | 'tep-ncc' | 'lich-su' | 'chi-phi' | 'dieu-chinh';
// [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — thứ tự cột mặc định của bảng hàng (do code quy định) + tên cột ở hộp Sắp xếp cột (đóng góp)
// [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — mặc định Chi nhánh nhận, Phân kho, Phân tích tồn xuống cuối bảng; thêm cột đơn giá gồm thuế (quy đổi) cạnh đơn giá (đóng góp)
// [2026-12-09 11:45 AM Nguyễn Văn Thủy] MH — cột Phân kho (và Chi nhánh nhận của đơn) ngay sau Tên hàng, trước TK kho (đóng góp)
// [2026-12-13 Nguyễn Văn Thủy] UXMH — thứ tự cột như mẫu: Mã, Tên, Kho, TK kho, TK công nợ, ĐVT, SL, Đơn giá, CK, Thành tiền, Thuế, Tiền thuế, TK thuế, Chi phí mua hàng, Giá trị nhập kho, Số lô; cột đặc thù xếp sau (đóng góp)
const COT_MAC_DINH = ['#', 'chieu', 'xuatvat', 'ma', 'ten', 'cn', 'kho', 'tkno', 'tkco', 'dvt', 'sl', 'gia', 'giatheohd', 'chenhhd', 'ck', 'giack', 'tien', 'thue', 'vat', 'tkthue', 'cpmua', 'gtnk', 'lo', 'gom', 'tonkho', 'sldat', 'theohd', 'conlai', 'giagom', 'giahd', 'giadon', 'giahdon', 'loai', 'km', 'giasau', 'gv', 'ct', 'gc', 'ton', 'ctkm', 'xoa'];
const COT_NHAN: Record<string, string> = { chenhhd: 'Chênh lệch so giá hợp đồng', giack: 'Đơn giá chưa thuế, sau CK', chieu: 'Chiều', xuatvat: 'Xuất VAT', loai: 'Loại hàng', ma: 'Mã hàng', ten: 'Tên hàng', dvt: 'ĐVT', cn: 'Chi nhánh nhận', kho: 'Kho', km: 'Khoản mục', sl: 'SL', ton: 'Phân tích tồn',
  conlai: 'Còn phải nhập (đơn)', theohd: 'SL hoá đơn', gia: 'Đơn giá chưa thuế', giatheohd: 'Đơn giá theo hợp đồng', giagom: 'Đơn giá gồm thuế, trước CK (quy đổi)', tien: 'Thành tiền chưa thuế (sau CK)', sldat: 'SL đơn đặt', giahd: 'Giá hợp đồng chưa thuế', giadon: 'Giá đơn đặt', giahdon: 'Giá hoá đơn', ck: 'CK % · CK (đ)', ctkm: 'Mã CTKM', thue: 'Thuế suất', vat: 'Tiền thuế', gom: 'Thành tiền (gồm thuế)',
  giasau: 'Đơn giá sau CK, gồm VAT', gv: 'Giá vốn / ĐVT', ct: 'Chương trình', lo: 'Số lô · NSX · Hạn dùng', gc: 'Ghi chú', tkno: 'TK kho / TK chi phí', tkco: 'TK công nợ', tkthue: 'TK thuế GTGT' };

/** Mã máy (ngẫu nhiên, lưu ở máy) — phân biệt các máy trong lịch sử sắp xếp cột. */
const maMay = () => { try { let m = localStorage.getItem('mh.may'); if (!m) { m = `M${Math.random().toString(36).slice(2, 8).toUpperCase()}`; localStorage.setItem('mh.may', m); } return m; } catch { return ''; } };

/** Hộp sắp xếp cột: kéo thả (hoặc ↑ ↓) các cột đang hiện; lưu riêng trên máy này. Nút Lịch sử: các lần đổi thứ tự (mọi người, mọi máy). */
function SapXepCot({ cot, kind, onSave, onClose }: { cot: string[]; kind: string; onSave: (ds: string[]) => void; onClose: () => void }) {
  const [ds, setDs] = useState(cot);
  const [keo, setKeo] = useState<number | null>(null);
  const [xemLs, setXemLs] = useState(false);
  const ls = useQuery({ queryKey: ['mua-hang', 'logs', 'line_columns'], enabled: xemLs, queryFn: () => api.get<{ ts: string; user: string; data: { kind: string; order: string[]; before: string[]; machine?: string } }[]>(`${P}/logs`, { event: 'line_columns' }) });
  const doi = (i: number, j: number) => { if (j < 0 || j >= ds.length || i === j) return; const n = [...ds]; const [x] = n.splice(i, 1); n.splice(j, 0, x!); setDs(n); };
  return (
    <Modal title="Sắp xếp cột bảng hàng" onClose={onClose}
      footer={<><button className="btn btn-primary" onClick={() => { onSave(ds); onClose(); }}>Ghi</button><button className="btn" title="Về thứ tự mặc định của phần mềm" onClick={() => { onSave([]); onClose(); }}>Về mặc định</button><button className="btn" title="Các lần đổi thứ tự cột (mọi người, mọi máy) — tham khảo để chọn thứ tự mặc định" onClick={() => setXemLs(!xemLs)}>{xemLs ? 'Ẩn lịch sử' : 'Lịch sử'}</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      {xemLs && <div className="full" style={{ marginBottom: 8, maxHeight: 260, overflow: 'auto', border: '1px solid var(--line)', borderRadius: 4 }}>
        {ls.isLoading ? <div className="muted" style={{ padding: 6 }}>Đang tải…</div> : (() => { const rows = (ls.data ?? []).filter((r) => r.data.kind === kind); return rows.length ? (
          <table className="mh-mini" style={{ width: '100%' }}><thead><tr><th>Lúc</th><th>Người</th><th>Máy</th><th>Thứ tự sau khi đổi</th></tr></thead><tbody>
            {rows.slice(0, 200).map((r, i) => <tr key={i} title={`Trước: ${r.data.before.map((k) => COT_NHAN[k] ?? k).join(' · ')}`}><td style={{ whiteSpace: 'nowrap' }}>{new Date(r.ts).toLocaleString('vi-VN')}</td><td>{r.user}</td><td className="mono">{r.data.machine}</td><td style={{ fontSize: 11.5 }}>{r.data.order.map((k) => COT_NHAN[k] ?? k).join(' · ')}</td></tr>)}
          </tbody></table>) : <div className="muted" style={{ padding: 6 }}>Chưa có lần đổi thứ tự cột nào cho loại phiếu này.</div>; })()}
      </div>}
      <div className="muted full" style={{ fontSize: 12, marginBottom: 6 }}>Kéo thả dòng để đổi thứ tự cột (cột # luôn đầu). Thứ tự lưu riêng trên máy này.</div>
      <div className="full" style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 460, overflow: 'auto' }}>
        {ds.map((k, i) => (
          <div key={k} draggable onDragStart={() => setKeo(i)} onDragOver={(e) => { e.preventDefault(); if (keo !== null && keo !== i) { doi(keo, i); setKeo(i); } }} onDragEnd={() => setKeo(null)}
            style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', border: '1px solid var(--line)', borderRadius: 4, cursor: 'grab', background: keo === i ? 'var(--surface-2, #eef3fb)' : 'var(--surface, #fff)' }}>
            <span className="muted" style={{ width: 20 }}>⠿</span><span className="muted" style={{ width: 22 }}>{i + 1}</span><span style={{ flex: 1 }}>{COT_NHAN[k] ?? k}</span>
            <button type="button" className="btn btn-xs" disabled={i === 0} title="Lên" onClick={() => doi(i, i - 1)}>↑</button>
            <button type="button" className="btn btn-xs" disabled={i === ds.length - 1} title="Xuống" onClick={() => doi(i, i + 1)}>↓</button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

const LINE_TYPE: Record<LineType, string> = { buy: 'Hàng mua', gift_seller: 'KM người bán (chia giá)', gift_consumer: 'KM người tiêu dùng / quà' };
const num = (s: string) => { const n = Number(s.replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const fmtDate = (s?: string) => (s ? s.slice(0, 10).split('-').reverse().join('/') : ''); // [2026-12-13 Nguyễn Văn Thủy] MH (đóng góp)
const fmt = (n: number | undefined) => (n ? n.toLocaleString('vi-VN', { maximumFractionDigits: 4 }) : '');
// [2026-11-30 kiennt] NT-MH-030 — số của DÒNG HÀNG MUA luôn hiện, kể cả 0 (giá mua khai 0đ có chủ đích); dòng tặng / ô không áp dụng vẫn để trống (đóng góp)
const fmt0 = (n: number | undefined) => (n ?? 0).toLocaleString('vi-VN', { maximumFractionDigits: 4 });
/** Số lượng hiện cả số 0 (bảng đối soát). */
const sl = (n: number) => (Math.round(n * 10000) / 10000).toLocaleString('vi-VN');
let seq = 0;
const newKey = () => `L${Date.now().toString(36)}${(seq++).toString(36)}`;
interface CatalogProduct { sku: string; name: string; unit: string; taxInCode: string | null; brandCode?: string | null; variantCode?: string; typeCode?: string | null; sendToTax?: boolean; parentSku?: string | null; shelfLife?: ShelfLife | null }

/** Trạng thái phiếu đang mở để giữ qua tải lại trang (bản nháp ở bộ nhớ máy, xem WindowDock). */
export interface GiuPhieuMua { v: PDoc; dirty: boolean; viewing: boolean }
export function PhieuMuaForm({ value, data, onClose, onSaved, onOpen, khoiPhuc, ghepHoaDon: ghepVao }: { value: PDoc; data: MhData; onClose: () => void; onSaved: () => void; onOpen?: (d: PDoc) => void; khoiPhuc?: Omit<GiuPhieuMua, 'v'>;
  /** [2026-12-08 08:00 PM Nguyễn Văn Thủy] MH22 — phiếu lập thẳng từ hoá đơn: ghép mã dòng mã tạm ngay trên phiếu (tự duyệt, kiểm lại ở Hàng NCC chưa ghép mã) (đóng góp) */
  ghepHoaDon?: { id: string; lineNoOf: Record<string, number> } }) {
  const xuatDuoc = useQuyenMan('mua-hang.chung-tu').co('export'); // [2026-12-29 06:34 PM Nguyễn Văn Thủy] VFER-G4 — nút Xuất dòng hàng theo mã export của màn chủ MH11 (đóng góp)
  const { t } = useT();
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — phiếu mới mang chi nhánh đang làm việc của người lập (nơi lập) — có thể khác chi nhánh của phiếu (đóng góp)
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — phiếu cũ còn mã thuế dạng cũ (V08, V10, V13K…) → đổi sang loại đang dùng (8, 10, KCT…) lúc mở; cùng thuế suất nên tiền, bút toán không đổi (đóng góp)
  const [v, setV] = useState<PDoc>(() => {
    const goc = value.id.startsWith('new-') && !value.workBranchCode && workBranch.get() ? { ...value, workBranchCode: workBranch.get() } : value;
    return goc.lines.some((l) => l.taxCode && maThueMoi(l.taxCode) !== l.taxCode) ? { ...goc, lines: goc.lines.map((l) => (l.taxCode ? { ...l, taxCode: maThueMoi(l.taxCode) } : l)) } : goc;
  });
  const [stored, setStored] = useState<StoredDoc | undefined>(data.docs.find((d) => d.id === value.id));
  const [a, setA] = useState<Analysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [tab, setTab] = useState<Tab>(GOODS_KINDS.includes(value.kind) || value.kind === 'cost' ? 'hang' : value.kind === 'payment' ? 'tra' : 'hach-toan');
  // [2026-11-20 12:00 AM Nguyễn Văn Thủy] MH — thu gọn khung Trợ lý mua hàng để bảng hàng rộng hết màn khi đặt hàng; nhớ theo máy (đóng góp)
  // [2026-12-09 07:30 AM Nguyễn Văn Thủy] MH — mở phiếu thì Trợ lý luôn thu gọn; tự mở khi bấm Gửi duyệt / Duyệt mà còn cảnh báo, hoặc người dùng bấm "‹ Trợ lý" (đóng góp)
  // [2026-12-09 kiennt] NT-MH-052 — Trợ lý mua hàng nằm ở thanh công cụ mép phải (nút có số kiểm tra, như NT-MH-039), không chiếm cột bên phải phiếu;
  //   giữ luật 09/12: mở phiếu thì thu, Gửi duyệt / Duyệt còn cảnh báo thì tự mở (đóng góp)
  const idTroLy = `mh:${value.id}`;
  const doiTroLy = (an: boolean) => (an ? dongOGanThem(idTroLy) : moOGanThem(idTroLy));
  // Ẩn / hiện cột bảng hàng theo người dùng (nhớ theo loại phiếu).
  const [anCot, setAnCot] = useState<string[]>(() => {
    // [2026-11-26 12:25 AM Nguyễn Văn Thủy] MH-KM — Mã CTKM ẨN mặc định (người cần thì bật ở nút Cột); máy chủ vẫn lưu mã vào từng dòng (đóng góp)
    try {
      const ds = JSON.parse(localStorage.getItem(`mh.cot-an.${value.kind}`) ?? '["km","gv","giagom","giasau","giahd","ctkm"]') as string[];
      // [2026-11-25 11:15 PM Nguyễn Văn Thủy] MH-GIA — Giá hợp đồng chưa thuế ẩn mặc định (đơn luôn lấy giá hợp đồng; lệch thì Kiểm tra cảnh báo) (đóng góp)
      if (localStorage.getItem(`mh.giahd-an.${value.kind}`) !== '1') { localStorage.setItem(`mh.giahd-an.${value.kind}`, '1'); if (!ds.includes('giahd')) ds.push('giahd'); localStorage.setItem(`mh.cot-an.${value.kind}`, JSON.stringify(ds)); }
      if (localStorage.getItem(`mh.ctkm-an.${value.kind}`) !== '1') { localStorage.setItem(`mh.ctkm-an.${value.kind}`, '1'); const n = ds.includes('ctkm') ? ds : [...ds, 'ctkm']; localStorage.setItem(`mh.cot-an.${value.kind}`, JSON.stringify(n)); return n; }
      return ds;
    } catch { return ['km', 'gv', 'giagom', 'giasau', 'giahd', 'ctkm']; }
  });
  const [moCot, setMoCot] = useState<{ top: number; right: number } | null>(null);
  const [thuTuCot, setThuTuCot] = useState<string[]>(() => { try {
    // [2026-12-13 Nguyễn Văn Thủy] UXMH — một lần: bỏ thứ tự cột cũ đã lưu, ẩn Loại hàng / Thành tiền gồm thuế để bảng giống mẫu (bật lại ở nút Cột) (đóng góp)
    if (localStorage.getItem(`mh.uxc-cot.${value.kind}`) !== '1') {
      localStorage.setItem(`mh.uxc-cot.${value.kind}`, '1'); localStorage.removeItem(`mh.cot-thu-tu.${value.kind}`);
      const an = new Set([...anCot, 'loai', 'gom']); localStorage.setItem(`mh.cot-an.${value.kind}`, JSON.stringify([...an])); setTimeout(() => setAnCot([...an]), 0);
    }
    // [2026-12-13 Nguyễn Văn Thủy] UXMH — cột Giá hợp đồng ẩn mặc định (bật ở nút Cột); lệch giá hợp đồng Trợ lý vẫn cảnh báo (đóng góp)
    if (localStorage.getItem(`mh.uxc-cot2.${value.kind}`) !== '1') {
      localStorage.setItem(`mh.uxc-cot2.${value.kind}`, '1');
      const an = new Set([...(JSON.parse(localStorage.getItem(`mh.cot-an.${value.kind}`) ?? '[]') as string[]), 'giatheohd']); localStorage.setItem(`mh.cot-an.${value.kind}`, JSON.stringify([...an])); setTimeout(() => setAnCot([...an]), 0);
    }
    // [2026-12-16 Nguyễn Văn Thủy] GIAHD — một lần: hiện lại cột Giá hợp đồng (trước VAT, trước CK) ngay sau Đơn giá; chưa chọn hợp đồng thì đầu cột cảnh báo (đóng góp)
    if (localStorage.getItem(`mh.uxc-cot6.${value.kind}`) !== '1') {
      localStorage.setItem(`mh.uxc-cot6.${value.kind}`, '1');
      const an = (JSON.parse(localStorage.getItem(`mh.cot-an.${value.kind}`) ?? '[]') as string[]).filter((k) => k !== 'giatheohd'); localStorage.setItem(`mh.cot-an.${value.kind}`, JSON.stringify(an)); setTimeout(() => setAnCot(an), 0);
    }
    // [2026-12-13 Nguyễn Văn Thủy] UXMH — ẩn sẵn SL hoá đơn, Giá hoá đơn, Ghi chú, Ngày sản xuất; hiện Số lô, hạn dùng (đóng góp)
    if (localStorage.getItem(`mh.uxc-cot3.${value.kind}`) !== '1') {
      localStorage.setItem(`mh.uxc-cot3.${value.kind}`, '1');
      const an = new Set([...(JSON.parse(localStorage.getItem(`mh.cot-an.${value.kind}`) ?? '[]') as string[]), 'theohd', 'giahdon', 'gc', 'nsx']); an.delete('lo'); localStorage.setItem(`mh.cot-an.${value.kind}`, JSON.stringify([...an])); setTimeout(() => setAnCot([...an]), 0);
    }
    // [2026-12-13 Nguyễn Văn Thủy] UXMH — bỏ cột TK chiết khấu; thêm cột Đơn giá chưa thuế, sau CK — ẩn sẵn, bật ở nút Cột (đóng góp)
    if (localStorage.getItem(`mh.uxc-cot5.${value.kind}`) !== '1') {
      localStorage.setItem(`mh.uxc-cot5.${value.kind}`, '1');
      const an = new Set([...(JSON.parse(localStorage.getItem(`mh.cot-an.${value.kind}`) ?? '[]') as string[]), 'giack']); localStorage.setItem(`mh.cot-an.${value.kind}`, JSON.stringify([...an])); setTimeout(() => setAnCot([...an]), 0);
    }
    // [2026-12-13 Nguyễn Văn Thủy] UXMH — cột Chênh lệch so giá hợp đồng: ẩn sẵn, bật ở nút Cột (đóng góp)
    if (localStorage.getItem(`mh.uxc-cot4.${value.kind}`) !== '1') {
      localStorage.setItem(`mh.uxc-cot4.${value.kind}`, '1');
      const an = new Set([...(JSON.parse(localStorage.getItem(`mh.cot-an.${value.kind}`) ?? '[]') as string[]), 'chenhhd', 'tkck']); localStorage.setItem(`mh.cot-an.${value.kind}`, JSON.stringify([...an])); setTimeout(() => setAnCot([...an]), 0);
    }
    return JSON.parse(localStorage.getItem(`mh.cot-thu-tu.${value.kind}`) ?? '[]') as string[]; } catch { return []; } });
  const [xepMo, setXepMo] = useState(false);
  // Lưu ở máy; đổi thật (khác thứ tự đang dùng) thì ghi thêm một dòng lịch sử JSONL ở máy chủ để tham khảo chọn mặc định.
  const luuThuTu = (ds: string[], truoc: string[], sau: string[]) => {
    setThuTuCot(ds); baoDoiCot();
    try { if (ds.length) localStorage.setItem(`mh.cot-thu-tu.${value.kind}`, JSON.stringify(ds)); else localStorage.removeItem(`mh.cot-thu-tu.${value.kind}`); } catch { /* nuot-loi: trình duyệt chặn localStorage (chế độ riêng tư) — chỉ mất thứ tự cột đã nhớ */ }
    if (truoc.join(',') !== sau.join(',')) void api.post(`${P}/line-columns-log`, { kind: value.kind, order: sau, before: truoc, machine: maMay() }).catch(() => undefined); // nuot-loi: nhật ký đổi thứ tự cột chỉ để thống kê, lỗi mạng không ảnh hưởng phiếu
  };
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — đổi cột / bật tắt TK ở một phiếu thì mọi phiếu đang mở đổi ngay (không phải tải lại trang) (đóng góp)
  const baoDoiCot = () => setTimeout(() => window.dispatchEvent(new Event('mh-cot-doi')), 0);
  const doiCot = (k: string) => setAnCot((x) => { const n = x.includes(k) ? x.filter((y) => y !== k) : [...x, k]; try { localStorage.setItem(`mh.cot-an.${value.kind}`, JSON.stringify(n)); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ máy — chỉ không nhớ cột */ } baoDoiCot(); return n; });
  // [2026-12-07 Nguyễn Văn Thủy] VD — danh mục mục đích mua vào (Mục đích nhập xuất, ACC41) cho cột Mục đích từng dòng (đóng góp)
  const mdQ = useQuery({ queryKey: ['posting-purposes'], staleTime: 60_000, queryFn: () => api.get<{ code: string; name: string; direction: string; isActive: boolean; toStock?: boolean; followUp?: string | null; accountCode: string | null }[]>('/api/v1/posting/purposes') });
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — mục đích không qua kho, không theo dõi thẻ hiện tên chuẩn "Mua dịch vụ, chi phí" (gồm cả dịch vụ và chi phí) (đóng góp)
  const mdMua = (mdQ.data ?? []).filter((m) => m.direction === 'purchase' && m.isActive).map((m) => (m.toStock === false && (!m.followUp || m.followUp === 'none') ? { ...m, name: 'Mua dịch vụ, chi phí' } : m));
  // [2026-12-08 02:30 PM Nguyễn Văn Thủy] MH — MỘT MỤC ĐÍCH Ở ĐẦU PHIẾU (bỏ mục đích từng dòng), chia nhóm: Mua nhập kho (bắt buộc phân kho, theo dõi tồn) ·
  //   Mua không qua kho (CCDC dùng ngay, TSCĐ, chi phí chờ phân bổ) · Mua dịch vụ, chi phí — hai nhóm sau không phân kho, Nợ TK của mục đích là GỢI Ý,
  //   kế toán sửa TK Nợ từng dòng ở thẻ Hạch toán (đóng góp)
  const mdPhieu = mdMua.find((m) => m.code === (v.purposeCode || 'MUA-HH'));
  const khongQuaKho = v.kind === 'receipt' && Boolean(v.purposeCode) && mdPhieu?.toStock === false;
  /** TK Nợ của dòng không qua kho: TK sửa trên dòng, trống = TK của mục đích; undefined = vào kho. */
  /** Mục đích phải khai thẻ trên dòng (CCDC dùng ngay / TSCĐ / chờ phân bổ). */
  const loaiThe: AssetKind | null = khongQuaKho && mdPhieu?.followUp && ['tool', 'fixed_asset', 'prepaid'].includes(mdPhieu.followUp) ? mdPhieu.followUp as AssetKind : null;
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — chứng từ mua dịch vụ, chi phí = phiếu nhập mục đích chi phí (không qua kho, không thẻ); phân bổ vào phiếu nhập hàng không bắt buộc (đóng góp)
  const mdChiPhi = mdMua.filter((m) => m.toStock === false && (!m.followUp || m.followUp === 'none')).map((m) => m.code);
  const pbCp = khongQuaKho && !loaiThe;
  const pbRefs = pbCp ? v.phanBoVao ?? [] : v.refIds ?? [];
  const datPb = (ids: string[]) => set(pbCp ? { phanBoVao: ids.length ? ids : undefined, phanBoTay: undefined } : { refIds: ids, phanBoTay: undefined });
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH — mục đích Chi phí: chỉ tìm / ghép mã trong cây nhóm Dịch vụ (không lẫn hàng hoá) (đóng góp)
  const chiPhi = khongQuaKho && !loaiThe;
  const nhomDv = useNhomHang().data?.find((c) => c.role === 'service' && c.isActive)?.code;
  // [2026-12-09 kiennt] NT-MH-053 — CHỜ GHI TĂNG: mục đích theo dõi bằng thẻ chọn "Chờ ghi tăng" → dòng Nợ TK chờ ghi tăng (TK chi tiết đầu 2411 trong
  //   hệ thống tài khoản, như máy chủ chọn), không khai thẻ trên phiếu; người quản lý tài sản lập thẻ sau ở phân hệ Tài sản (Lập thẻ từ chứng từ) (đóng góp)
  const choGhiTang = Boolean(loaiThe && v.cachGhiTang === 'cho');
  /** Loại thẻ phải khai trên dòng trước khi duyệt (Ghi tăng ngay); null = không khai trên phiếu. */
  const theCanKhai: AssetKind | null = choGhiTang ? null : loaiThe;
  const dsTk = useAccountList().data;
  const tkCho = useMemo(() => { const ds = (dsTk ?? []).filter((a) => a.isPosting && a.code.startsWith('2411')).map((a) => a.code).sort(); return ds.includes('2411') ? '2411' : ds[0]; }, [dsTk]);
  const tkMd = (l: { account?: string }): string | undefined => (khongQuaKho ? l.account || (choGhiTang ? tkCho : mdPhieu?.accountCode) || undefined : undefined);
  const hien = (k: string) => !anCot.includes(k);
  // Đầu phiếu thu gọn được thành một dòng tóm tắt — nhường chỗ cho bảng hàng. Phiếu có từ 4 dòng hàng thì mở ra đã thu gọn.
  // [2026-11-25 11:35 PM Nguyễn Văn Thủy] MH-NHAN — đầu phiếu luôn mở; người dùng tự bấm "Thu gọn đầu phiếu" khi cần (đóng góp)
  const [headOpen, setHeadOpen] = useState(true);
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — khối đóng mở đầu phiếu: hợp đồng / đơn đặt / hoá đơn (mở sẵn khi phiếu đang có), điều khoản thanh toán (mở sẵn) (đóng góp)
  const [khoiMo, setKhoiMo] = useState(() => Boolean(value.contractCode || value.refIds?.length) || !['receipt', 'order'].includes(value.kind));
  const [dkMo, setDkMo] = useState(true);
  /** Thẻ đầu phiếu: Phiếu nhập (bố cục chuẩn) · Chi nhánh, kho (ô đặc thù của mình). */
  const [ckDong, setCkDong] = useState(false);
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — nút Trả tiền trong phiếu mở cùng màn Trả tiền theo hoá đơn như danh sách (đóng góp)
  const [traTien, setTraTien] = useState(false);
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — + Thêm dòng = thêm dòng trắng vào bảng (gõ mã ngay tại dòng), không mở hộp tìm hàng (đóng góp)
  const [themTrong, setThemTrong] = useState(0);
  const hopBang = useRef<HTMLDivElement>(null);
  const [hdChon, setHdChon] = useState('');
  const [dauTab, setDauTab] = useState<'phieu' | 'quan-tri' | 'hd-don'>('phieu');
  const coNguoiGiao = GOODS_KINDS.includes(value.kind);
  const autoFolded = useRef(value.lines.filter((l) => l.sku).length >= 4);
  void autoFolded;
  const [doiChieu, setDoiChieu] = useState<'chinh' | 'don' | 'hd' | 'hoa-don' | null>(null);
  const [suaHd, setSuaHd] = useState(false);
  const [selKey, setSelKey] = useState<string>(value.lines.find((l) => l.lineType === 'buy')?.lineKey ?? '');
  // Menu chuột phải trên dòng hàng: nhân đôi, thêm dòng ĐVT lẻ cùng mã, chèn dòng trống, xoá.
  const [ctx, setCtx] = useState<{ x: number; y: number; key: string } | null>(null);
  useEffect(() => {
    if (!ctx) return;
    const off = () => setCtx(null);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setCtx(null); };
    window.addEventListener('click', off); window.addEventListener('scroll', off, true); window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('click', off); window.removeEventListener('scroll', off, true); window.removeEventListener('keydown', esc); };
  }, [ctx]);
  const [payDate, setPayDate] = useState('');
  const [help, setHelp] = useState(false);
  const [fill, setFill] = useState(false);
  const [fillHd, setFillHd] = useState(false);
  // [2026-12-07 Nguyễn Văn Thủy] KHO — nhập trước, mua sau: hộp chọn phiếu nhập kho chờ chứng từ mua (đóng góp)
  const [chonNk, setChonNk] = useState(false);
  const [nkNo, setNkNo] = useState('');
  const [busy, setBusy] = useState(false);
  const [pickGoods, setPickGoods] = useState<{ text: string; lineType: LineType } | null>(null);
  const [promoOpen, setPromoOpen] = useState(false);
  const [excelLines, setExcelLines] = useState(false);
  const [promoNote, setPromoNote] = useState<string[]>([]);
  const [err, setErr] = useState('');
  // [2026-11-11 12:00 AM Nguyễn Văn Thủy] MH — dán từ Excel (Ctrl + V) vào bảng hàng: báo số dòng đưa vào / bỏ qua (đóng góp)
  const [danBao, setDanBao] = useState<{ ok: boolean; text: string } | null>(null);
  const [dirty, setDirty] = useState(Boolean(khoiPhuc?.dirty));
  const giuRef = useRef<GiuPhieuMua | null>(null);
  // Thu nhỏ xuống thanh dưới (giữ nguyên phiếu đang nhập); chấm cam ở ô = phiếu có thay đổi chưa lưu.
  // [2026-11-26 06:10 PM Nguyễn Văn Thủy] DOCK — phiếu đang mở giữ qua tải lại trang / mất điện: ghi bản nháp ở máy, mở lại đúng nội dung (đóng góp)
  const dock = useDockWindow(() => thoatRef.current(), dirty, `mh:${value.id}`, { kind: 'mh', draft: () => giuRef.current });
  const thoatRef = useRef<() => void>(onClose);
  const names = useNames();
  const brands = useBrands(data.policies);
  const costItems = useDimension('cost_item'); // [2026-11-20 khanhtd] MUA-HANG — Danh mục khoản mục cho phiếu chi phí (đóng góp)
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — khoản mục xếp cây cha – con (cha in đậm, con thụt vào), gõ tìm mã / tên (đóng góp)
  const kmCay = useKhoanMucCay();
  const kmItems = (cur?: string) => kmCay.items(cur);
  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — ô khoản mục có + / F9 thêm nhanh (hộp khai của Danh mục khoản mục), ghi xong tự chọn (đóng góp)
  const [themBp, setThemBp] = useState(false);
  const [themKho, setThemKho] = useState<{ branch: string; lineKey: string } | null>(null);
  const [themKm, setThemKm] = useState<{ text: string; chon: (c: string) => void } | null>(null);
  const chonKmDau = (c: string) => { const cu = v.costItem; set({ costItem: c || undefined, lines: v.lines.map((l) => (l.costItem && (!c || l.costItem === cu) ? { ...l, costItem: undefined } : l)) }); };
  const nccBrands = useSupplierBrands(v.partnerCode || undefined);
  // Phiếu đã duyệt / huỷ: chỉ xem. Phiếu đã ghi (nháp, chờ duyệt): mở ở chế độ xem, bấm "Sửa" mới sửa; Gửi duyệt / Duyệt
  // vẫn bấm được khi đang xem (không đổi nội dung phiếu).
  const frozen = v.status === 'approved' || v.status === 'cancelled';
  const [viewing, setViewing] = useState(khoiPhuc ? khoiPhuc.viewing && !frozen : !value.id.startsWith('new-') && !frozen);
  giuRef.current = { v, dirty, viewing };
  const readOnly = frozen || viewing;
  // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — phiếu điều chỉnh (phiếu trước, phiếu gốc) / phiếu bị điều chỉnh (phiếu sau) / huỷ (đóng góp)
  const dcTruoc = (v as Partial<StoredDoc>).adjustOf;
  const dcMoi = v.id.startsWith('new-') && Boolean(dcTruoc);
  // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô Xuất VAT đang hiện của dòng — đã chọn thì theo dòng; chưa chọn thì mặc định máy chủ tính (kế thừa
  //   đơn đặt / chính sách mua / ô Khai thuế của mặt hàng), chưa có thì có tích. Phiếu Z (ô Hoá đơn = Z) mọi dòng bỏ tích (đóng góp)
  const xuatVatCua = (l: PLine): boolean => (v.kind === 'receipt' && v.invoicePlan?.mode === 'none' ? false : l.xuatVat ?? a?.xuatVatMacDinh?.[l.lineKey] ?? true);
  useEffect(() => {
    if (!viewing || frozen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'F2') { e.preventDefault(); setViewing(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewing, frozen]);
  // Mặt hàng chưa thiết lập đủ ĐVT: mở form mặt hàng ngay trên phiếu, khai xong tải lại ĐVT của mã.
  const [productSku, setProductSku] = useState<string | null>(null);
  // [2026-12-08 10:00 PM Nguyễn Văn Thủy] TS — mục đích CCDC / TSCĐ / chờ phân bổ: khai thẻ ngay trên dòng (+ Khai thẻ), đủ thẻ mới duyệt (tài liệu 48) (đóng góp)
  /** Đang khai thẻ: một dòng (lineKey) hoặc '*' = mọi dòng chưa khai. */
  const [khaiThe, setKhaiThe] = useState<string | null>(null);
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — bấm mã thẻ trên dòng mở lại thẻ (xem, bấm Sửa để sửa) ngay trên phiếu (đóng góp)
  const [theMo, setTheMo] = useState<Record<string, unknown> | null>(null);
  const moThe = (code: string) => {
    if (!loaiThe) return;
    void api.get<Record<string, unknown>[]>('/api/v1/assets', { kind: loaiThe }).then((ds) => {
      const a = ds.find((x) => x.code === code);
      if (a) setTheMo(a); else window.alert(`Không tìm thấy thẻ ${code} — có thể đã bị xoá ở phân hệ`);
    }).catch((e: unknown) => window.alert(errorText(e)));
  };
  /** Vừa ghi xong thẻ của một dòng (modal tự đóng) — khai cả phiếu thì mở tiếp dòng sau. */
  const theVuaXong = useRef(false);
  const [mauNcc, setMauNcc] = useState(false);
  // [2026-11-25 10:50 PM Nguyễn Văn Thủy] MH-NHAN — đơn đặt giao nhiều chi nhánh: mỗi chi nhánh nhận một tab ('' = Tất cả); dòng thêm ở tab nào thuộc chi nhánh đó (đóng góp)
  const [tabCn, setTabCn] = useState('');
  const hier = useHierarchy();
  const cay = useCayDonVi();
  // [2026-12-07 Nguyễn Văn Thủy] bỏ ô Mục đích trên chứng từ mua (thay bằng Hình thức mua) — không tải danh sách mục đích ở đây nữa (đóng góp)
  // [2026-12-05 03:10 PM Nguyễn Văn Thủy] HD — MỤC ĐÍCH DO NGƯỜI DÙNG CHỌN: phần mềm không tự đổi mục đích theo loại hàng; mọi hạch toán đi theo mục đích đã chọn,
  // chọn lệch loại hàng / sai kho thì Trợ lý mua hàng (Kiểm tra) báo để người dùng tự sửa (đóng góp)
  // Bộ phận thuộc chi nhánh của phiếu: đổi chi nhánh mà bộ phận cũ không thuộc chi nhánh mới → bộ phận mặc định của chi nhánh.
  useEffect(() => {
    if (readOnly || !cay.ready || !v.branchCode) return;
    if (v.departmentCode && cay.deptOf(v.branchCode).some((d) => d.code === v.departmentCode)) return;
    const d = cay.defaultDept(v.branchCode);
    if ((v.departmentCode ?? '') !== d) setV((x) => ({ ...x, departmentCode: d || undefined }));
  }, [cay, v.branchCode, v.departmentCode, readOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  const branchWhs = hier.data?.branches.find((b) => b.code === v.branchCode)?.warehouses ?? [];
  // PHÂN KHO: phiếu có hàng ra / vào kho (trừ đơn đặt — đơn dùng "Giao tại kho") chọn MỘT phân kho ở đầu phiếu, mọi dòng đi theo.
  // Mặc định = kho mặc định của chi nhánh; đổi chi nhánh mà kho cũ không thuộc chi nhánh mới thì về kho mặc định của chi nhánh mới.
  const showKho = ['receipt', 'return', 'exchange', 'gift_in', 'gift_out'].includes(v.kind) && !khongQuaKho;
  // chỉ mục đích Hàng hoá bắt phân kho; CCDC nhập kho, NVL, tài sản, dịch vụ không bắt
  const laHangHoa = v.kind !== 'receipt' || !v.purposeCode || v.purposeCode === 'MUA-HH' || /hàng hoá|hàng hóa/i.test(mdPhieu?.name ?? '');
  const thieuKho = laHangHoa && showKho && v.kind !== 'gift_out' && v.status !== 'approved' && !v.warehouseCode && v.lines.some((l) => l.sku && !l.warehouseCode);
  const activeWhs = branchWhs.filter((w) => w.isActive || w.code === v.warehouseCode);
  const defaultWh = (branchWhs.find((w) => w.isDefault && w.isActive) ?? branchWhs.find((w) => w.isActive))?.code ?? '';
  useEffect(() => {
    // Đơn đặt: "Giao tại kho" điền sẵn kho mặc định THẬT của chi nhánh (ghi rõ mã · tên), không để chữ "Kho mặc định" chung chung.
    if (v.kind !== 'order' || readOnly || !hier.data || !v.branchCode) return;
    if (v.deliveryWarehouse && (v.deliveryBranch || branchWhs.some((w) => w.code === v.deliveryWarehouse))) return;
    if ((v.deliveryWarehouse ?? '') !== defaultWh) setV((x) => ({ ...x, deliveryWarehouse: defaultWh || undefined }));
  }, [v.kind, readOnly, hier.data, v.branchCode, v.deliveryWarehouse, defaultWh]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!showKho || readOnly || !hier.data || !v.branchCode) return;
    // [2026-11-26 06:10 PM Nguyễn Văn Thủy] MH — phân kho được là kho của chi nhánh con cháu (nhiều cấp): chi nhánh nhập kho = chi nhánh chủ kho (đóng góp)
    if (v.warehouseCode && (branchWhs.some((w) => w.code === v.warehouseCode) || cay.conCua(v.branchCode).includes(cay.khoChu(v.warehouseCode)))) return;
    if ((v.warehouseCode ?? '') !== defaultWh) setV((x) => ({ ...x, warehouseCode: defaultWh || undefined }));
  }, [showKho, readOnly, hier.data, v.branchCode, v.warehouseCode, defaultWh]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Thông tin NCC + nơi giao cho mẫu đơn gửi NCC. */
  const mauInfo = (): MauNccInfo => {
    const p = names.partner(v.partnerCode) as { name?: string; address?: string | null; phone?: string | null; taxCode?: string | null } | undefined;
    const ds = khoGiaoCua(v);
    const b = deliveryBranches(v).length === 1 ? deliveryBranches(v)[0]! : v.branchCode;
    return { code: v.partnerCode, name: p?.name ?? names.partnerName(v.partnerCode), address: p?.address ?? '', phone: p?.phone ?? '', taxCode: p?.taxCode ?? '', branchName: names.branchName(v.branchCode), warehouse: ds.length ? ds.map((c) => `${cay.khoTen(c) || c} (${c})`).join(', ') : undefined, nhan: benNhan(b, ds) };
  };
  /** Bên nhận của một chi nhánh: tên, tên trên HĐ, MST (kế thừa cấp trên), địa chỉ = địa chỉ các kho giao (nếu khai) — không thì của chi nhánh / cấp trên. */
  const benNhan = (b: string, khos: string[]): MauNccNhan => {
    const t = cay.thongTinIn(b);
    const dcKho = [...new Set(khos.map((c) => cay.khoDiaChi(c)).filter(Boolean))];
    return { donVi: `${t.name} (${b})`, tenHd: t.printName !== t.name ? t.printName : undefined, mst: t.taxCode, diaChi: dcKho.length ? dcKho.join('; ') : t.address, dienThoai: t.phone };
  };
  const closeProduct = async () => {
    const sku = productSku; setProductSku(null);
    if (!sku) return;
    const before = unitsOf(sku);
    const u = await purchaseApi.units([sku]).catch(() => ({} as Record<string, ProductUnit[]>));
    setExtra((x) => ({ ...x, units: { ...x.units, ...u } }));
    // Điền lại dòng của mã vừa sửa: ĐVT trên dòng đã bị xoá / đổi tên ở modal → lấy ĐVT mua mặc định mới (không có thì ĐVT nhỏ nhất),
    // số lượng và đơn giá quy đổi theo tỉ lệ cũ → mới để tổng tiền không đổi. ĐVT còn nguyên thì giữ, tỉ lệ mới áp ngay khi phân tích lại.
    const after = u[sku] ?? [];
    setV((x) => ({ ...x, lines: x.lines.map((l) => {
      if (l.sku !== sku || !after.length || after.some((a) => a.unit.toLowerCase() === l.unit.toLowerCase())) return l;
      const to = after.find((a) => a.isPurchaseDefault) ?? after.find((a) => Number(a.ratio) === 1) ?? after[0]!;
      const from = before.find((b) => b.unit.toLowerCase() === l.unit.toLowerCase())?.ratio;
      const k = from ? from / Number(to.ratio) : 1;
      return { ...l, unit: to.unit, qty: Math.round(l.qty * k * 10000) / 10000, price: roundPrice(l.price / k) };
    }) })); // phân tích lại với ĐVT mới
  };
  const isGoods = GOODS_KINDS.includes(v.kind);
  // [2026-11-18 12:00 AM Nguyễn Văn Thủy] MH — hợp đồng mua (0163): chọn NCC → tự gợi ý hợp đồng đang hiệu lực (mọi phiếu mới chưa gắn chứng từ, trừ xuất quà — 19/11 thêm ứng trước, trả tiền, chi phí, thưởng, trả hàng); phiếu lập từ phiếu khác kế thừa (đóng góp)
  const hdTouched = useRef(false);
  const hds = useQuery({ queryKey: ['mua-hang', 'contracts', v.partnerCode, 'purchase'], enabled: Boolean(v.partnerCode) && v.kind !== 'gift_out', staleTime: 60_000, queryFn: () => purchaseApi.contracts(v.partnerCode, 'purchase') }).data ?? [];
  const hd = hds.find((c) => c.code === v.contractCode);
  // [2026-12-10 kiennt] NT-MH-056 — phiếu theo hợp đồng có Phạm vi áp dụng: ô chi nhánh lập / nhận chỉ cho chọn đơn vị trong phạm vi (gồm đơn vị con) (đóng góp)
  const chiGomHd = useMemo(() => cay.phamVi(hd?.branchCodes), [cay, hd?.branchCodes]);
  // Ngày nghỉ lễ (MH12): hạn "N ngày làm việc" bỏ cả ngày lễ — trùng với hạn máy chủ tính (tab Hạn trả tiền, hạn lưu vào phiếu).
  const settings = useQuery({ queryKey: ['mua-hang', 'settings'], queryFn: () => api.get<{ holidays: string[]; simpleReceipt?: boolean; invoiceLater?: boolean; invoiceList?: boolean }>(`${P}/settings`), staleTime: 300_000 });
  // [2026-12-09 07:30 AM Nguyễn Văn Thủy] MH — NHẬP MUA TRỰC TIẾP (cấu hình đơn vị, bật / tắt ở phiếu nhập): không bắt hợp đồng, đơn đặt, lý do nhập ngoài đơn;
  //   phiếu mới tự chọn hồ sơ Mua hàng phát sinh của NCC (nếu có); ô hợp đồng / đơn đặt / lý do gom vào "Hợp đồng, đơn đặt ▾" — vẫn mở ra xem, chọn được (đóng góp)
  const nhapTT = v.kind === 'receipt' && Boolean(settings.data?.simpleReceipt);
  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — lựa chọn ô Hoá đơn theo Cài đặt mua hàng: đơn vị không chờ hoá đơn nhận sau / không dùng bảng kê thì ẩn (phiếu cũ đang chọn vẫn hiện) (đóng góp)
  const dungHdSau = settings.data?.invoiceLater !== false;
  const dungBangKe = settings.data?.invoiceList !== false;
  // [2026-12-09 08:30 AM Nguyễn Văn Thủy] MH — lỗi 08/12: phiếu chi PC… chọn chứng từ công nợ phiếu mua mà phiếu mua vẫn "Chưa thanh toán". Còn phải trả / tình trạng
  //   thanh toán lấy theo SỔ CÔNG NỢ của phiếu (khoản Có 331 mang số phiếu), kèm danh sách chứng từ đã trả đối trừ vào (đóng góp)
  //   Phiếu mua không qua kho (CCDC, dịch vụ…) ghi sổ bằng chứng từ kế toán số riêng (PK…) → tra theo mọi chứng từ kế toán phiếu đã sinh (links), không chỉ số NM.
  const soCongNo = [...new Set([...(stored?.links ?? []).map((l) => l.docNo).filter(Boolean), v.docNo].filter(Boolean))] as string[];
  const congNo = useQuery({
    queryKey: ['mua-hang', 'cong-no-phieu', v.partnerCode, soCongNo.join(',')],
    enabled: v.status === 'approved' && Boolean(v.docNo) && Boolean(v.partnerCode) && (v.kind === 'receipt' || v.kind === 'cost'),
    staleTime: 15_000,
    queryFn: async () => {
      const items = (await Promise.all(soCongNo.map((so) => api.get<{ id: string; docNo: string; side: string; amount: number; settled: number; remaining: number }[]>('/api/v1/debt-items', { partnerCode: v.partnerCode, status: 'all', side: 'credit', search: so })
        .then((rs) => rs.filter((i) => i.docNo === so))))).flat();
      if (!items.length) return null;
      const allocs = (await Promise.all(items.map((i) => api.get<{ docNo: string; amount: number; date: string }[]>(`/api/v1/debt-items/${i.id}/allocations`)))).flat();
      return { amount: items.reduce((t, i) => t + i.amount, 0), settled: items.reduce((t, i) => t + i.settled, 0), remaining: items.reduce((t, i) => t + i.remaining, 0), allocs };
    },
  });
  useEffect(() => {
    if (readOnly || hdTouched.current || v.contractCode || !v.id.startsWith('new-') || v.kind === 'gift_out' || v.refIds?.length) return;
    const c = nhapTT ? hds.find((x) => x.type === 'retail' && x.status === 'active') : contractFor(hds, v.docDate, v.branchCode);
    if (c) setV((x) => ({ ...x, contractCode: c.code }));
  }, [hds, v.branchCode, v.docDate, nhapTT]); // eslint-disable-line react-hooks/exhaustive-deps
  const isGiftDoc = v.kind === 'gift_in' || v.kind === 'gift_out';
  const holidays = settings.data?.holidays;
  const set = (p: Partial<PDoc>) => { setV((x) => ({ ...x, ...p })); setDirty(true); };
  // [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng theo mã (tra một lần cho các mã trên phiếu; chọn mã thì ghi ngay) → dòng nhập kho tự tính hạn dùng:
  // tính từ NSX thì gõ NSX là có HSD, tính từ ngày nhập thì theo ngày phiếu. Chỉ đổi ô HSD đang trống / đang là số máy tính — sửa tay thì giữ (đóng góp)
  const hsdMa = useRef<Record<string, ShelfLife | null>>({});
  const skusDong = [...new Set(v.lines.map((l) => l.sku).filter(Boolean))].sort();
  const hsdQ = useQuery({ queryKey: ['mua-hang', 'lookup-hsd', skusDong.join(',')], enabled: skusDong.length > 0 && v.kind !== 'order', staleTime: 60_000, queryFn: () => purchaseApi.lookupProducts(skusDong) });
  for (const p of hsdQ.data ?? []) if (!(p.sku in hsdMa.current)) hsdMa.current[p.sku] = p.shelfLife ?? null;
  const hsdDong = (doc: PDoc, truoc: PLine, sau: PLine, ngayTruoc = ngayCT(doc), ngaySau = ngayCT(doc)): PLine => {
    if (!sau.sku || !isInboundLine(doc.kind, sau)) return sau;
    const s = hsdMa.current[sau.sku];
    const r = autoExpDate(s, sau.expDate, { mfgDate: truoc.mfgDate, docDate: ngayTruoc, shelf: truoc.sku === sau.sku ? s : hsdMa.current[truoc.sku] }, { mfgDate: sau.mfgDate, docDate: ngaySau });
    return r === undefined ? sau : { ...sau, expDate: r ?? undefined };
  };
  /** Rê chuột ô HSD: HSD đang đúng bằng số máy tính → ghi cách tính. */
  const hsdGoiY = (l: PLine): string | undefined => {
    const s = hsdMa.current[l.sku];
    if (!s || !isInboundLine(v.kind, l)) return undefined;
    const d = computeExpDate(s, { mfgDate: l.mfgDate, docDate: ngayCT(v) });
    if (!d) return s.basis === 'mfg' ? `Mặt hàng khai thời hạn ${shelfLifeText(s)} — gõ NSX là tự tính hạn dùng` : undefined;
    const moc = s.basis === 'mfg' ? `NSX ${dmy(l.mfgDate ?? '')}` : `ngày nhập ${dmy(v.docDate)}`;
    return l.expDate === d ? `Tự tính: ${moc} + ${shelfLifeText(s, false)} — sửa tay được` : `Theo thời hạn khai ở mặt hàng sẽ là ${dmy(d)} (${moc} + ${shelfLifeText(s, false)}); đang ghi tay`;
  };
  /** Nhãn cạnh ô HSD: 'auto' = đúng số máy tính theo thời hạn của mặt hàng; 'tay' = có số máy tính nhưng HSD ghi khác (sửa tay). */
  const hsdNhan = (l: PLine): 'auto' | 'tay' | null => {
    const s = hsdMa.current[l.sku];
    if (!s || !l.expDate || !isInboundLine(v.kind, l)) return null;
    const d = computeExpDate(s, { mfgDate: l.mfgDate, docDate: ngayCT(v) });
    return !d ? null : d === l.expDate ? 'auto' : 'tay';
  };
  const setLine = (key: string, p: Partial<PLine>) => {
    const tinhHsd = ('sku' in p || 'mfgDate' in p) && !('expDate' in p);
    setV((x) => ({ ...x, lines: x.lines.map((l) => (l.lineKey === key ? (tinhHsd ? hsdDong(x, l, { ...l, ...p }) : { ...l, ...p }) : l)) })); setDirty(true);
  };

  // [2026-12-10 kiennt] NT-MH-055 — sửa tay Thành tiền chưa thuế / Tiền thuế cho khớp hoá đơn GTGT. Ghi kèm số phần mềm tính và thuế suất lúc sửa:
  // đổi SL / giá / CK / thuế suất thì bộ tính tự bỏ số sửa. Trống ô (hoặc gõ đúng số tính) = bỏ sửa ô đó (đóng góp)
  type DongTinh = (typeof calc)['lines'][number];
  const suaTienDong = (l: DongTinh, f: 'beforeTax' | 'tax', n: number | null) => {
    const base = l.fixed ? l.beforeTaxAuto! : l.beforeTax;
    const auto = f === 'beforeTax' ? base : l.fixed ? l.taxAuto! : l.tax;
    const cu = l.fixed ? l.invoiceFix : undefined;
    const fix = { ...(cu?.beforeTax !== undefined ? { beforeTax: cu.beforeTax } : {}), ...(cu?.tax !== undefined ? { tax: cu.tax } : {}), base, taxCode: l.taxCode };
    if (n === null || Math.round(n) === auto) delete fix[f]; else fix[f] = Math.round(n);
    setLine(l.lineKey, { invoiceFix: fix.beforeTax === undefined && fix.tax === undefined ? undefined : fix });
  };
  /** Ô tiền của dòng mua: chỉ xem → số; được sửa → ô nhập, đậm khi sửa tay, vàng khi lệch quá mức làm tròn (không chặn). */
  const oTienDong = (l: DongTinh, f: 'beforeTax' | 'tax') => {
    const val = f === 'beforeTax' ? l.beforeTax : l.tax;
    if (readOnly) return <span title={l.fixed && l.invoiceFix?.[f] !== undefined ? 'Số sửa tay theo hoá đơn GTGT' : undefined} style={l.fixed && l.invoiceFix?.[f] !== undefined ? { fontWeight: 700 } : undefined}>{fmt0(val)}</span>;
    const tay = Boolean(l.fixed && l.invoiceFix?.[f] !== undefined);
    const auto = !l.fixed ? val : f === 'beforeTax' ? l.beforeTaxAuto! : l.taxAuto!;
    const lech = val - auto;
    const vuot = tay && Math.abs(lech) > invoiceFixTolerance(l.qty);
    const ten = f === 'beforeTax' ? 'thành tiền chưa thuế' : 'tiền thuế';
    return <span className="row" style={{ gap: 2, justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
      <NumInput style={{ width: 100, ...(tay ? { fontWeight: 700 } : {}), ...(vuot ? { background: '#fef3c7', borderColor: '#f59e0b' } : {}) }} decimals={0} blankZero={false} value={val}
        title={tay ? `Đã sửa tay theo hoá đơn — phần mềm tính ${fmt0(auto)}, lệch ${lech > 0 ? '+' : ''}${fmt0(lech)}${vuot ? ' (quá mức làm tròn — kiểm lại số hoá đơn)' : ''}. Đổi SL / giá / CK / thuế suất thì về số tính`
          : `Sửa ${ten} cho khớp hoá đơn GTGT (lệch làm tròn) — xoá trống để về số phần mềm tính`}
        onChange={(n) => suaTienDong(l, f, n)} />
      {tay && <button type="button" className="btn btn-xs btn-ghost" title={`Về số tính ${fmt0(auto)}`} onClick={() => suaTienDong(l, f, null)}>↺</button>}
    </span>;
  };

  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — ngân sách mua của đơn đặt lấy theo hạn mức công nợ còn lại: của hợp đồng đã chọn, không thì hạn mức chung / ngoài hợp đồng (docs/nghiep-vu/28) (đóng góp)
  const hmCredit = (a?.credit ?? []).find((x) => x.scope.startsWith('Hợp đồng ')) ?? (a?.credit ?? []).find((x) => !x.scope.startsWith('Nhãn ') && !x.scope.startsWith('Chi nhánh'));
  const hmCon = hmCredit ? Math.max(0, Math.round(hmCredit.limit - hmCredit.current - hmCredit.openOrders)) : undefined;
  const hmNhan = !hmCredit ? '' : hmCredit.scope.startsWith('Hợp đồng ') ? `theo ${hmCredit.scope.toLowerCase()}` : v.contractCode ? `hạn mức chung của NCC (hợp đồng ${v.contractCode} chưa thiết lập hạn mức riêng)` : 'ngoài hợp đồng (hạn mức chung của NCC)';
  const budgetAuto = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (v.kind !== 'order' || readOnly || hmCon === undefined) return;
    if (v.budget !== undefined && v.budget !== budgetAuto.current) return; // người dùng đã tự ghi ngân sách — giữ nguyên
    budgetAuto.current = hmCon;
    if (v.budget !== hmCon) setV((x) => ({ ...x, budget: hmCon }));
  }, [hmCon, v.kind, readOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  // Máy chủ phân tích sau mỗi lần sửa (chờ 400 ms ngừng gõ); phiếu đã duyệt chỉ phân tích một lần.
  const seqRef = useRef(0);
  useEffect(() => {
    if (!v.partnerCode || !v.branchCode || !v.docDate) { setA(null); return; }
    const my = ++seqRef.current;
    const t = setTimeout(() => {
      setAnalyzing(true);
      purchaseApi.analyze(v).then((r) => { if (my === seqRef.current) { setA(r); setErr(''); } }).catch((e) => { if (my === seqRef.current) setErr(errorText(e)); }).finally(() => { if (my === seqRef.current) setAnalyzing(false); });
    }, 400);
    return () => clearTimeout(t);
  }, [v]);

  // Giá mua & ĐVT: lấy ngay khi chọn mã (chưa chờ phân tích) + bản máy chủ trả về trong phân tích.
  const [extra, setExtra] = useState<{ prices: SupplierProduct[]; units: Record<string, ProductUnit[]> }>({ prices: [], units: {} });
  const prices = useMemo(() => { const own = a?.prices ?? []; return [...own, ...extra.prices.filter((x) => !own.some((o) => o.id === x.id))]; }, [a, extra]);
  const unitsOf = (sku: string) => extra.units[sku] ?? a?.units[sku] ?? []; // extra = vừa tải lại (kể cả sau khi sửa ĐVT ở modal) nên mới hơn
  // ĐVT của các mã (giá vốn thực tế / ĐVT quy về ĐVT nhỏ nhất — mua Thùng + quà Lon vẫn đúng).
  const allUnits = useMemo(() => ({ ...extra.units, ...(a?.units ?? {}) }), [a, extra]);
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — chính sách chưa đủ điều kiện kích hoạt (máy chủ xét: doanh số, nợ quá hạn, hạn mức…) không áp trên phiếu (đóng góp)
  const policiesDung = useMemo(() => { const bl = new Set((a?.blockedPolicies ?? []).map((b) => b.code)); return bl.size ? data.policies.filter((p) => !bl.has(p.code)) : data.policies; }, [a, data.policies]);
  const calc = useMemo(() => computeDoc(v, policiesDung, { holidays: holidays ?? [], units: allUnits }), [v, policiesDung, holidays, allUnits]);
  // [2026-12-23 02:50 PM Nguyễn Văn Thủy] LOI-HDSD-#7 — tổng tiền đầu phiếu: phiếu tiền / giảm giá hàng mua (chỉ có số tiền, không dòng hàng) lấy số tiền của phiếu (đóng góp)
  const tongPhieu = v.kind === 'payment' || v.kind === 'prepayment' ? (v.amount ?? 0) + (v.ckttAmount ?? 0) : (v.kind === 'rebate' || v.kind === 'cost') && !calc.payable ? (v.amount ?? 0) : calc.payable;
  // Lấy dòng hàng từ hoá đơn NCC đã nhập ở MH22 (cùng NCC): thay dòng hàng hiện có (hỏi trước), ghi số / ngày hoá đơn, giá chưa thuế.
  const [xemHd, setXemHd] = useState<string | null>(null);
  const invQ = useQuery({ queryKey: ['mua-hang', 'invoices', v.partnerCode, 'for-receipt'], enabled: v.kind === 'receipt' && Boolean(v.partnerCode), staleTime: 30_000, queryFn: () => invoiceApi.list({ partnerCode: v.partnerCode, status: 'active' }) });
  const nccInvoices = (invQ.data ?? []).filter((x) => x.state !== 'da_huy');
  // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — xem hoá đơn gốc cạnh phiếu khi hạch toán: hoá đơn MH22 trùng số / ký hiệu với hoá đơn của phiếu (đóng góp)
  // [2026-12-09 07:30 AM Nguyễn Văn Thủy] MH — phiếu lấy từ hoá đơn đầu vào (MH22): link mở nhanh tệp PDF / XML / bản xem của hoá đơn ngay cạnh thẻ Hoá đơn;
  //   Đính kèm vẫn để bổ sung tệp khác (biên bản giao hàng…) (đóng góp)
  const [xemTepHd, setXemTepHd] = useState<InvoiceFileRef | null>(null);
  const [xemHdGoc, setXemHdGoc] = useState<string | null>(null);
  const [phanBoCk, setPhanBoCk] = useState(false);
  /** Form gọn: Hạch toán / Giá vốn / Đính kèm / Lịch sử mở ở hộp riêng (không chồng thẻ). */
  // [2026-12-07 Nguyễn Văn Thủy] VD — chiết khấu trên cả hoá đơn: tự rải xuống dòng hàng mua mỗi khi dòng đổi (đóng góp)
  useEffect(() => {
    const dm = v.discountMode;
    if (!dm || readOnly) return;
    const mua = v.lines.filter((l) => l.lineType === 'buy' && l.sku);
    let moi: Map<string, { discountPct?: number; discountAmt?: number }>;
    if (dm.mode === 'pct') moi = new Map(mua.map((l) => [l.lineKey, { discountPct: dm.value, discountAmt: undefined }]));
    else if (dm.basis === 'tu_nhap') return; // [2026-12-13 Nguyễn Văn Thủy] UXMH — tự nhập: số từng dòng do người dùng gõ ở ngăn Phân bổ (đóng góp)
    else {
      const chia = chiaPhanBo(dm.value, mua.map((l) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name || l.sku, unit: l.unit, qty: l.qty, qtyGoc: l.qty, gross: l.qty * l.price })), dm.basis === 'so_luong' ? 'so_luong' : 'gia_tri');
      moi = new Map(mua.map((l) => [l.lineKey, { discountPct: undefined, discountAmt: chia.get(l.lineKey) ?? 0 }]));
    }
    if (!mua.some((l) => { const n = moi.get(l.lineKey)!; return n.discountPct !== l.discountPct || n.discountAmt !== l.discountAmt; })) return;
    setV((x) => ({ ...x, lines: x.lines.map((l) => (moi.has(l.lineKey) ? { ...l, ...moi.get(l.lineKey)! } : l)) }));
  }, [v.discountMode, v.lines, readOnly]);
  // [2026-12-07 Nguyễn Văn Thủy] VD — phiếu Mua dịch vụ cũ (một ô số tiền) mở ra thành một dòng dịch vụ, tích sẵn "Là chi phí mua hàng" như bản chất cũ (đóng góp)
  useEffect(() => {
    if (v.kind !== 'cost' || v.lines.length || !v.amount) return;
    setV((x) => ({ ...x, purchaseCost: true, lines: [{ lineKey: 'dv-cu', sku: '', name: COST_TYPES[x.costType ?? 'van_chuyen'] ?? 'Chi phí mua hàng', unit: 'Lần', qty: 1, price: x.amount ?? 0, taxCode: x.taxCode || 'KCT', lineType: 'buy' }] }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [phu, setPhu] = useState<'hach-toan' | 'gia-von' | 'tep' | 'lich-su' | 'thanh-toan' | 'chi-phi' | null>(null);
  const [fromInv, setFromInv] = useState<{ busy: boolean; note: string }>({ busy: false, note: '' });
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — PHIẾU NHẬP NHIỀU HOÁ ĐƠN: danh sách hoá đơn là chuẩn, invoice = hoá đơn đầu (đóng góp)
  const invs = invoicesOf(v);
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — mở lại phiếu đã lưu còn dòng mã tạm: tìm lại dòng hoá đơn MH22 của từng mã tạm để ghép mã ngay trên phiếu (đóng góp)
  const idHdGhep = v.kind === 'receipt' && v.lines.some((l) => l.sku.startsWith('~')) ? invs.map((h) => h.supplierInvoiceId ?? nccInvoices.find((x) => sameInvoice(x, { no: h.no, series: h.serial }))?.id).find(Boolean) : undefined;
  const maTamQ = useQuery({ queryKey: ['mua-hang', 'ma-tam', idHdGhep], enabled: Boolean(idHdGhep) && !ghepVao, staleTime: 60_000, queryFn: () => invoiceApi.maTam(idHdGhep!) });
  const ghepHoaDon = ghepVao ?? (idHdGhep && maTamQ.data ? { id: idHdGhep, lineNoOf: Object.fromEntries(v.lines.flatMap((l) => { const no = Object.entries(maTamQ.data!).find(([, m]) => m === l.sku)?.[0]; return no ? [[l.lineKey, Number(no)]] : []; })) } : undefined);
  /** [2026-12-16 Nguyễn Văn Thủy] GHEP — dòng mã tạm khi không tìm ra hoá đơn gốc: ghép thẳng theo mã tạm (phiếu ghép mã đề nghị + duyệt), chuyển tồn mã tạm sang mã mình (đóng góp) */
  const ghepMaTam = async (l: PLine, sku: string) => {
    try {
      const PV = '/api/v1/purchase/provisional-items';
      const ds = await api.get<{ id: string; code: string; status: string }[]>(PV);
      const ma = l.sku.replace(/^~/, '');
      const t = ds.find((x) => x.code.replace(/^~/, '') === ma);
      if (t && t.status !== 'da_ghep') {
        const us = (await purchaseApi.units([sku]))[sku] ?? [];
        const unit = us.find((u) => u.unit.toLowerCase() === (l.unit || '').toLowerCase())?.unit ?? us.find((u) => Number(u.ratio) === 1)?.unit ?? (l.unit || 'Lần');
        if (t.status === 'cho_ghep') await api.post(`${PV}/${t.id}/propose`, { sku, unit, note: `Ghép trên phiếu mua ${v.docNo ?? ''}`.trim() });
        await api.post(`${PV}/${t.id}/approve`, {});
      }
      await pickSku(l.lineKey, sku);
    } catch (e) { setErr(errorText(e)); }
  };
  /** Bỏ ghép mã: xoá điều phần mềm đã học (tên hàng NCC → mã mình) để lần sau không tự nhận; dòng về chưa có mã để chọn lại. */
  const boGhep = async (l: PLine) => {
    if (!(await hoiXacNhan({ tieuDe: 'Bỏ ghép mã', noiDung: <>Bỏ ghép <b>{l.nccName || l.name}</b> với mã <b>{l.sku}</b>? Lần sau hoá đơn của NCC này không tự nhận mã đó nữa; dòng này về chưa có mã để chọn lại.</>, dongY: 'Bỏ ghép', huy: 'Thôi' }))) return;
    try {
      const ds = await invoiceApi.aliases(v.partnerCode);
      const trung = ds.filter((x) => x.sku === l.sku && ((l.nccName && x.nccName === l.nccName) || (l.nccSku && x.nccSku === l.nccSku)));
      for (const x of trung) if (x.id) await invoiceApi.deleteAlias(x.id);
      setLine(l.lineKey, { sku: '', name: l.nccName || l.name, brandCode: undefined });
      if (!trung.length) setErr(`Mã ${l.sku} chưa được ghi nhớ cho tên hàng này — dòng đã về chưa có mã, chọn lại mã đúng`);
    } catch (e) { setErr(errorText(e)); }
  };
  const hdCoTep = nccInvoices.filter((x) => (x.pdf || x.xml || x.viewHtml) && invs.some((h) => sameInvoice(x, { no: h.no, series: h.serial })));
  const tepHoaDon = hdCoTep.length ? <span className="row" data-view-ok style={{ gap: 8, alignItems: 'center', marginLeft: 12, fontSize: 12.5 }}>
    {hdCoTep.map((x) => <span key={x.id} className="row" style={{ gap: 6, alignItems: 'center' }}>
      <span className="muted">HĐ {x.no}:</span>
      {([['PDF', x.pdf], ['XML', x.xml], ['Bản xem', x.viewHtml]] as const).filter(([, f]) => f).map(([nhan, f]) =>
        <button key={nhan} type="button" className="hd-so-link" title={`Mở tệp ${f!.fileName} của hoá đơn ${invoiceLabel(x)} (tệp lấy từ Xử lý hoá đơn đầu vào)`} onClick={() => setXemTepHd(f!)}>{nhan}</button>)}
    </span>)}
  </span> : null;
  // Có hoá đơn đầu tiên mà chưa ghi ngày nhận hoá đơn → lấy hôm nay (sửa được ở đầu phiếu).
  const setInvs = (list: DocInvoice[]) => { const f = list[0]; set({ ...(list.length && !v.receivedDate && v.kind === 'receipt' ? { receivedDate: new Date().toLocaleDateString('sv-SE') } : {}), invoices: list, invoice: f ? { no: f.no, ...(f.serial ? { serial: f.serial } : {}), date: f.date, ...(f.total !== undefined ? { total: f.total } : {}) } : undefined }); };
  const doiHd = (i: number, p: Partial<DocInvoice>) => setInvs(invs.map((h, j) => (j === i ? { ...h, ...p } : h)));
  const [hdMoi, setHdMoi] = useState<{ serial: string; no: string; date: string; total?: number }>({ serial: '', no: '', date: '' });
  const [themHdTuMh22, setThemHdTuMh22] = useState(false);
  const [lsHd, setLsHd] = useState(false);
  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — Điều chỉnh hoá đơn chỉ hiện khi đang lập bản điều chỉnh phiếu đã duyệt (hoặc phiếu đã có dữ liệu điều chỉnh);
  // phiếu thường chỉ thêm / bỏ hoá đơn. Gợi ý hoá đơn NCC ở MH22 chưa gán phiếu nhập nào (đóng góp)
  const dangDieuChinhHd = Boolean(stored?.adjust) || invs.some((h) => h.adjusts) || Boolean(v.invoiceFix);
  // [2026-11-26 12:00 AM Nguyễn Văn Thủy] MH-HD — một ô thêm hoá đơn: gõ / bấm vào ô Số HĐ là hiện gợi ý hoá đơn NCC ở MH22 chưa gán phiếu nhập,
  // lọc theo chữ đang gõ (ký hiệu, số, ngày, tiền), bấm gợi ý là thêm; không có ở MH22 thì điền đủ rồi bấm Thêm (đóng góp)
  const [goiYHdMo, setGoiYHdMo] = useState(false);
  const tuHd = `${hdMoi.serial} ${hdMoi.no}`.toLowerCase().split(/s+/).filter(Boolean);
  const hdGoiY = nccInvoices.filter((x) => !x.receipts.length && !invs.some((h) => sameInvoice(x, { no: h.no, series: h.serial })))
    .filter((x) => { const t = `${x.series} ${x.no} ${x.date} ${dmy(x.date)} ${x.total}`.toLowerCase(); return tuHd.every((w) => t.includes(w)); });
  const themHdMh22 = (x: (typeof nccInvoices)[number]) => { themHd({ no: x.no, ...(x.series ? { serial: x.series } : {}), date: x.date, ...(x.total ? { total: x.total } : {}), ...(x.id ? { supplierInvoiceId: x.id } : {}) }); setHdMoi({ serial: '', no: '', date: '' }); setGoiYHdMo(false); };
  const themHd = (h: DocInvoice) => {
    if (!h.no.trim()) return;
    if (invs.some((x) => invoiceKey(x).toLowerCase() === invoiceKey(h).toLowerCase())) { window.alert(`Hoá đơn ${invoiceKey(h)} đã có trên phiếu`); return; }
    setInvs([...invs, h]);
  };
  /** Hộp chọn chứng từ đang mở: đơn đặt / hoá đơn NCC / phiếu nhập gốc. */
  const [chon, setChon] = useState<'don' | 'hoa-don' | 'phieu' | 'phan-bo' | null>(null);
  /** Hoá đơn còn dòng chưa nhận diện mã: mở hộp hoá đơn để chọn mã ngay (dứt điểm — phần mềm học), ghi xong mới điền phiếu. */
  const [hdFix, setHdFix] = useState<{ id: string; count: number } | null>(null);
  const takeInvoice = async (id: string, after?: 'fixed') => {
    if (!after && v.lines.some((l) => l.sku) && !window.confirm('Thay các dòng hàng đang có bằng dòng của hoá đơn NCC?')) return;
    setFromInv({ busy: true, note: '' });
    try {
      const r = await receiptPartsFromInvoice(id);
      if (r.unmatched && !after) { setFromInv({ busy: false, note: '' }); openNextInEdit(); setHdFix({ id, count: r.unmatched }); return; }
      set({ invoice: r.invoice, invoices: r.invoice ? [{ ...r.invoice, supplierInvoiceId: id }] : [], priceIncludesVat: false, lines: r.lines });
      setTab('hang');
      setFromInv({ busy: false, note: r.unmatched ? `${r.unmatched} dòng hoá đơn chưa nhận diện mã nên chưa đưa vào — chọn mã ở MH22 rồi lấy lại` : '' });
    } catch (e) { setFromInv({ busy: false, note: errorText(e) }); }
  };
  const fixedOf = (l: { sku: string; unit: string }) => priceFor(prices, { date: ngayCT(v), partnerCode: v.partnerCode || undefined, sku: l.sku, unit: l.unit, branchCodes: cay.upOf(v.workBranchCode || v.branchCode) }, unitsOf(l.sku));
  /** Đổi ĐVT của dòng: đơn giá quy đổi theo tỉ lệ (Thùng 48 hộp → Hộp chia 48). */
  /** Thao tác dòng (menu chuột phải, nút ⧉ ×, phím tắt). Dòng mới có lineKey mới, bỏ dấu quà tự sinh; giữ liên kết dòng đơn đặt
   *  (phiếu nhập theo đơn: dòng thùng + dòng hộp lẻ cùng cộng vào tiến độ của dòng đơn, quy về ĐVT nhỏ nhất). */
  const lineOps = {
    dup: (key: string, patch: Partial<PLine> = {}) => setV((x) => {
      const i = x.lines.findIndex((l) => l.lineKey === key);
      if (i < 0) return x;
      const k = newKey();
      const { autoGift: _a, ...src } = x.lines[i]!;
      setSelKey(k); setDirty(true);
      return { ...x, lines: [...x.lines.slice(0, i + 1), { ...src, lineKey: k, ...patch }, ...x.lines.slice(i + 1)] };
    }),
    /** Dòng cùng mã theo ĐVT nhỏ nhất (mua thùng + hộp lẻ): SL 1, đơn giá quy đổi về ĐVT nhỏ nhất. */
    loose: (key: string) => {
      const l = v.lines.find((x) => x.lineKey === key);
      if (!l) return;
      const us = unitsOf(l.sku), b = baseUnitOf(us), r = ratioOf(us, l.unit) || 1;
      lineOps.dup(key, { unit: b || l.unit, qty: 1, price: l.price ? roundPrice(l.price / r) : l.price, discountPct: undefined, discountAmt: undefined });
    },
    blank: (key: string) => setV((x) => {
      const i = x.lines.findIndex((l) => l.lineKey === key);
      const k = newKey();
      setSelKey(k); setDirty(true);
      return { ...x, lines: [...x.lines.slice(0, i + 1), { lineKey: k, sku: '', name: '', unit: '', qty: 1, price: 0, taxCode: thueMacDinh(v.docDate), lineType: 'buy', ...cnMoi() }, ...x.lines.slice(i + 1)] };
    }),
    del: (key: string) => { setV((x) => ({ ...x, lines: x.lines.filter((l) => l.lineKey !== key) })); setDirty(true); },
  };
  const changeUnit = (l: PLine, unit: string) => {
    const us = unitsOf(l.sku);
    // Dòng đang theo giá NCC (hoặc chưa có giá) → lấy đúng giá niêm yết của ĐVT mới (thùng thường rẻ hơn lẻ × tỉ lệ);
    // giá gõ tay → quy đổi theo tỉ lệ ĐVT.
    const was = fixedOf(l), next = fixedOf({ sku: l.sku, unit });
    const listOld = was ? toDocBasis(was.price, was.row.priceIncludesVat, l.taxCode) : undefined;
    const fromList = next && (!l.price || (listOld !== undefined && Math.abs(listOld - l.price) < 0.01));
    const price = fromList ? toDocBasis(next!.price, next!.row.priceIncludesVat, l.taxCode) : l.price > 0 && us.length ? roundPrice((l.price / ratioOf(us, l.unit)) * ratioOf(us, unit)) : undefined;
    setLine(l.lineKey, { unit, ...(price !== undefined ? { price } : {}) });
  };
  // Phiếu đã duyệt / đã huỷ: khung Kiểm tra hiện kết quả CHỐT lúc duyệt (không còn "chặn duyệt" — đã duyệt rồi, kể cả duyệt ngoại lệ).
  const closed = v.status === 'approved' || v.status === 'cancelled';
  const checks: Check[] = closed
    ? [...(stored?.override ? [{ level: 'info' as const, code: 'override', text: `Đã duyệt ngoại lệ bởi ${stored.override.by}: ${stored.override.reason}` }] : []), ...((stored?.checks ?? a?.checks ?? []) as Check[]).map((c) => ({ ...c, blocking: false,
      // Đã duyệt ngoại lệ: dòng chặn cũ (vượt hạn mức) không còn là lỗi — hạ về cảnh báo, ghi rõ, không hiện ⛔ nữa.
      ...(stored?.override && c.level === 'error' ? { level: 'warn' as const, text: `${c.text} (đã duyệt ngoại lệ)` } : {}) }))]
    : a?.checks ?? [];
  // TACHZ: dòng Z chưa tách không chặn nút Duyệt / Gửi duyệt ở màn — bấm là tự tách rồi xử lý cả hai phiếu (máy chủ vẫn chặn nếu gọi thẳng).
  // [2026-12-13 Nguyễn Văn Thủy] MH — bỏ duyệt ngoại lệ: vượt hạn mức / đổi mã / ngoài đơn / lệch SL hoá đơn chỉ cảnh báo, không chặn Ghi sổ (khớp máy chủ) (đóng góp)
  const blocking = closed ? [] : (a?.blocking ?? []).filter((c) => c.code !== 'z_chua_tach' && !['credit_exceeded', 'code_swap', 'po_none', 'inv_qty_diff'].includes(c.code));
  /** Bấm Gửi duyệt / Duyệt: còn lỗi hoặc cảnh báo thì mở Trợ lý cho thấy; trả true khi còn lỗi chặn (dừng duyệt). */
  const moTroLyNeuCanhBao = () => {
    if (blocking.length || checks.some((c) => c.level === 'error' || c.level === 'warn')) doiTroLy(false);
    return blocking.length > 0;
  };
  const sel = calc.lines.find((l) => l.lineKey === selKey);
  const lineLevel = (key: string) => (checks.some((c) => c.lineKey === key && c.level === 'error') ? 'bad' : checks.some((c) => c.lineKey === key && c.level === 'warn') ? 'warn' : '');
  const partnerDocs = data.docs.filter((d) => d.partnerCode === v.partnerCode && d.id !== v.id && d.status === 'approved');
  const orders = partnerDocs.filter((d) => d.kind === 'order');
  // [2026-12-07 Nguyễn Văn Thủy] VD 8b — trả lại hàng mua: số còn trả được của từng dòng phiếu nhập = SL nhập − SL các phiếu trả lại khác đã lập theo phiếu đó (đóng góp)
  const conTraDuoc = (d: StoredDoc) => {
    const da = new Map<string, number>();
    for (const t of data.docs) if (t.kind === 'return' && t.id !== v.id && t.status !== 'cancelled' && (t.refIds ?? []).includes(d.id))
      for (const l of t.lines) if (l.sku) da.set(`${l.sku}|${l.unit}`, (da.get(`${l.sku}|${l.unit}`) ?? 0) + l.qty);
    return d.lines.filter((l) => l.sku && l.lineType === 'buy').map((l) => {
      const k = `${l.sku}|${l.unit}`; const tru = Math.min(l.qty, da.get(k) ?? 0); da.set(k, (da.get(k) ?? 0) - tru);
      return { l, con: Math.round((l.qty - tru) * 10000) / 10000 };
    }).filter((x) => x.con > 0);
  };
  const phanBoDs = pbCp ? data.docs.filter((d) => d.kind === 'receipt' && d.status === 'approved' && d.id !== v.id && !(d.purposeCode && mdChiPhi.includes(d.purposeCode))) : v.kind === 'cost' ? data.docs.filter((d) => d.kind === 'receipt' && d.status === 'approved') : partnerDocs.filter((d) => d.kind === 'receipt');
  const receipts = partnerDocs.filter((d) => d.kind === 'receipt' && (v.kind !== 'return' || (v.refIds ?? []).includes(d.id) || conTraDuoc(d).length > 0));
  /** Trả lại hàng: chọn phiếu nhập gốc → tự điền phần còn trả được (giá, thuế, kho, lô theo phiếu nhập). */
  const layTuPhieuNhap = (d: StoredDoc) => {
    const ds = conTraDuoc(d);
    if (!linesBlank && !window.confirm(`Thay các dòng đang có bằng ${ds.length} dòng còn trả được của phiếu nhập ${d.docNo}?`)) { set({ refIds: [d.id] }); return; }
    // [2026-12-23 02:45 PM Nguyễn Văn Thủy] LOI-HDSD-#3 — trả lại hàng mua trừ chiết khấu trên đơn như phiếu gốc (CK % giữ %, CK bằng tiền quy ra % trên tiền hàng sau CK dòng) (đóng góp)
    const ckDon: PDoc['orderDiscount'] = (() => {
      const od = d.orderDiscount;
      if (od?.pct) return { pct: od.pct };
      if (!od?.amount) return {};
      try { const c = computeDoc(d, []); const net = c.lines.filter((l) => l.lineType === 'buy').reduce((t, l) => t + l.after + l.orderDiscount, 0); return net && c.orderDiscount ? { pct: Math.round((c.orderDiscount * 1e6) / net) / 1e4 } : {}; } catch { /* nuot-loi: phiếu gốc thiếu ĐVT — không chép CK đơn, người dùng nhập tay */ return {}; }
    })();
    set({ refIds: [d.id], priceIncludesVat: d.priceIncludesVat, orderDiscount: ckDon, ...(!v.branchCode ? { branchCode: d.branchCode, ...(d.departmentCode ? { departmentCode: d.departmentCode } : {}) } : {}), ...(d.warehouseCode ? { warehouseCode: d.warehouseCode } : {}), ...(d.contractCode ? { contractCode: d.contractCode } : {}),
      lines: ds.map(({ l, con }) => ({ lineKey: newKey(), sku: l.sku, name: l.name, unit: l.unit, qty: con, price: l.price, taxCode: l.taxCode, lineType: 'buy' as const, brandCode: l.brandCode,
        ...(l.discountPct !== undefined ? { discountPct: l.discountPct } : l.discountAmt ? { discountAmt: Math.round((l.discountAmt * con) / l.qty) } : {}),
        ...(l.warehouseCode ? { warehouseCode: l.warehouseCode } : {}), ...(l.lotNo ? { lotNo: l.lotNo } : {}), ...(l.expDate ? { expDate: l.expDate } : {}), ...(l.mfgDate ? { mfgDate: l.mfgDate } : {}) })) });
  };

  /** Chọn mã hàng → tên, ĐVT, thuế đầu vào từ danh mục; đơn giá gợi ý = giá cố định (quy về loại giá của phiếu). */
  const pickSku = async (key: string, sku: string, lt?: LineType, wantUnit?: string) => {
    setLine(key, { sku });
    setSelKey(key);
    if (!sku) return;
    try {
      const [p, sp] = await Promise.all([
        api.get<CatalogProduct>(`/api/v1/catalog/products/${encodeURIComponent(sku)}`),
        purchaseApi.supplierProducts({ sku, ...(v.partnerCode ? { partnerCode: v.partnerCode, withGeneral: true } : {}) }).catch(() => ({ rows: [] as SupplierProduct[], units: {} as Record<string, ProductUnit[]> })),
      ]);
      setExtra((x) => ({ prices: [...x.prices.filter((r) => r.sku !== sku), ...sp.rows], units: { ...x.units, ...sp.units } }));
      const us = sp.units[sku] ?? [];
      const unit = (wantUnit && us.find((u) => u.unit.toLowerCase() === wantUnit.toLowerCase())?.unit) || defaultUnitFor(us, sp.rows, v.partnerCode, sku, p.unit);
      const line = v.lines.find((l) => l.lineKey === key);
      const isBuy = (lt ?? line?.lineType) === 'buy';
      const fixed = priceFor(sp.rows, { date: ngayCT(v), partnerCode: v.partnerCode || undefined, sku, unit, branchCodes: cay.upOf(v.workBranchCode || v.branchCode) }, us);
      // [2026-11-30 04:20 PM kiennt] NT-DM-021 — hàng mua chưa khai thuế: để trống, chọn tay (không tự lấy 8% / 10%); quà / hàng tặng 0đ giữ mặc định (đóng góp)
      // [2026-12-01 09:44 AM kiennt] NT-MH-033 — hàng mua lấy giá theo dòng giá (hợp đồng / NCC) thì lấy luôn thuế của dòng giá đó (0195) → thuế mặt hàng → trống (đóng góp)
      // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — mã thuế cũ (V08, V13K…) của dòng giá / mặt hàng đổi sang loại đang dùng (8, KCT…) (đóng góp)
      const thueGia = isBuy && fixed ? maThueMoi(fixed.row.taxCode) : '';
      // [2026-12-09 10:30 AM Nguyễn Văn Thủy] MH22 — dòng mã tạm ~ lấy từ hoá đơn NCC khi ghép mã giữ thuế suất trên hoá đơn (căn cứ pháp lý), không lấy thuế khai ở danh mục (đóng góp)
      const thueHd = line?.sku?.startsWith('~') && line.taxCode ? line.taxCode : '';
      const taxCode = thueHd || thueGia || maThueMoi(p.taxInCode) || (isBuy ? '' : thueMacDinh(v.docDate));
      const rate = TAX_RATE[taxCode] ?? 0;
      const conv = (price: number, inc: boolean) => (inc === v.priceIncludesVat ? price : inc ? roundPrice(price / (1 + rate / 100)) : roundPrice(price * (1 + rate / 100)));
      const tuHoaDon = Boolean(line?.sku?.startsWith('~'));
      const price = isBuy && fixed && !tuHoaDon ? conv(fixed.price, fixed.row.priceIncludesVat) : line?.price ?? 0;
      // Tên, ĐVT, thuế suất, nhãn: theo danh mục mặt hàng (không sửa tay trên phiếu).
      // Mặt hàng của NCC: ghi chú khai sẵn tự điền vào ghi chú dòng (dòng chưa ghi), kèm mã / tên hàng bên NCC.
      const own = v.partnerCode ? sp.rows.find((r) => r.partnerCode === v.partnerCode && r.sku === sku && (r.note || r.nccSku || r.nccName)) : undefined;
      const meta = { sku, name: p.name, unit, taxCode, brandCode: p.brandCode ?? undefined, ...(own ? { nccSku: own.nccSku || line?.nccSku, nccName: own.nccName || line?.nccName, ...(!line?.note && own.note ? { note: own.note } : {}) } : {}) };
      // [2026-11-10 10:30 AM Nguyễn Văn Thủy] PHASE-026 — mua hàng đi đúng đường thuế theo mã (đóng góp): loại dòng theo ô của mặt hàng (Biến thể, Loại hàng, Gửi lên thuế), không theo chữ cuối mã.
      const item = { variantCode: p.variantCode, typeCode: p.typeCode, sendToTax: p.sendToTax, parentSku: p.parentSku };
      hsdMa.current[sku] = p.shelfLife ?? null; // NT-DM-020: thời hạn của mã vừa chọn — setLine(meta) bên dưới tự tính HSD
      const giftItem = p.variantCode === 'promo' || p.typeCode === 'QUA' || p.sendToTax === false;
      if (giftItem) setLine(key, { ...meta, price: 0, lineType: 'gift_consumer' });
      else setLine(key, { ...meta, price, lineType: isBuy || price > 0 || v.kind === 'order' ? 'buy' : autoLineType(sku, 0, { policies: data.policies, date: ngayCT(v), partnerCode: v.partnerCode, contractCode: v.contractCode || undefined, branchCode: v.branchCode }, undefined, item) });
    } catch { /* mã chưa có trong danh mục hàng */ }
  };
  /** Nhập dòng hàng từ Excel: thêm dòng, tên / thuế / nhãn / ĐVT mặc định / giá NCC lấy như khi chọn mã, rồi ghi đè các cột tệp có ghi. */
  const importLines = async (rows: DongNhap[]) => {
    setExcelLines(false);
    // Giá trong tệp ghi rõ gồm / chưa thuế khác loại giá của phiếu → quy đổi theo thuế suất mua vào của mặt hàng.
    const tax = new Map((rows.some((r) => r.priceIncludesVat !== undefined) ? await purchaseApi.lookupProducts([...new Set(rows.map((r) => r.sku))]) : []).map((p) => [p.sku, p.taxInCode ?? thueMacDinh(v.docDate)]));
    rows = rows.map((r) => (r.price !== undefined && r.priceIncludesVat !== undefined && r.priceIncludesVat !== v.priceIncludesVat ? { ...r, price: toDocBasis(r.price, r.priceIncludesVat, tax.get(r.sku) ?? thueMacDinh(v.docDate)) } : r));
    const made = rows.map((r) => ({ key: newKey(), r, type: (isGiftDoc || r.gift ? 'gift_consumer' : 'buy') as LineType }));
    setV((x) => ({ ...x, lines: [...x.lines.filter((l) => l.sku), ...made.map(({ key, r, type }) => ({ lineKey: key, sku: r.sku, name: '', unit: r.unit ?? '', qty: r.qty, price: r.price ?? 0, taxCode: thueMacDinh(v.docDate), lineType: type, ...cnMoi(), ...(v.kind === 'exchange' ? { dir: 'in' as const } : {}) }))] }));
    setDirty(true); setTab('hang');
    for (let i = 0; i < made.length; i += 8) {
      await Promise.all(made.slice(i, i + 8).map(async ({ key, r, type }) => {
        await pickSku(key, r.sku, type, r.unit);
        setLine(key, { qty: r.qty, ...(r.price !== undefined ? (r.price > 0 && !r.gift ? { price: r.price, lineType: 'buy' as const } : { price: r.price }) : {}), ...(r.pct !== undefined ? { discountPct: r.pct } : {}),
          ...(r.lotNo ? { lotNo: r.lotNo } : {}), ...(r.mfgDate ? { mfgDate: r.mfgDate } : {}), ...(r.expDate ? { expDate: r.expDate } : {}) });
      }));
    }
  };
  /**
   * Dán từ Excel (Ctrl + V) vào bảng hàng: có dòng tiêu đề thì ghép theo tên cột (như tệp nhập Excel); không có thì cột đầu
   * là Mã hàng, các ô số tiếp theo lần lượt là Số lượng, Đơn giá, CK % (ô chữ như Tên hàng bỏ qua; không có số lượng = 1).
   * Dòng qua cùng bộ kiểm với Nhập Excel (mã chưa có, ĐVT chưa thiết lập bỏ qua, báo rõ), rồi thêm vào cuối bảng.
   */
  const danDong = async (bang: string[][]) => {
    const spec = nhapDongHang(priceLabel, showKho ? v.warehouseCode || defaultWh : '');
    const t = readTable(bang, spec.spec, 'sku');
    const blank = Object.fromEntries(spec.spec.map(([k]) => [k, ''])) as Record<DongHangCot, string>;
    const raw: (Record<DongHangCot, string> & { row?: number })[] = t.rows.length && !t.missing.length
      ? t.rows as never
      : bang.map((cells, i) => {
        const so = cells.slice(1).map(soDan).filter((x) => Number.isFinite(x));
        return { ...blank, row: i + 1, sku: cells[0] ?? '', qty: String(so[0] ?? 1), price: so[1] === undefined ? '' : String(so[1]), pct: so[2] === undefined ? '' : String(so[2]) };
      });
    const mapped = raw.map((r, i) => ({ row: r.row ?? i + 1, sku: r.sku, ...spec.map(r) }));
    const ok = mapped.filter((m) => m.value);
    const checks = ok.length && spec.check ? await spec.check(ok.map((m) => m.value!)) : [];
    const bad = [...mapped.filter((m) => !m.value).map((m) => `${m.sku || `dòng ${m.row}`}: ${m.error}`), ...ok.flatMap((m, i) => (checks[i] ? [`${m.sku}: ${checks[i]}`] : []))];
    const good = ok.filter((_, i) => !checks[i]).map((m) => m.value!);
    if (good.length) await importLines(good);
    setDanBao({ ok: !bad.length, text: `Đã dán ${good.length} dòng hàng.${bad.length ? ` Bỏ qua ${bad.length} dòng — ${bad.slice(0, 4).join('; ')}${bad.length > 4 ? '…' : ''}` : ''}` });
  };
  /**
   * Thêm mặt hàng từ bộ chọn / ô gõ mã: mã đã có (cùng loại dòng) thì cộng 1, chưa có thì thêm dòng (giá, ĐVT tự lấy).
   * Phiếu đổi hàng: dòng thêm mới là chiều Nhận về — mã đang có ở chiều Trả đi (đổi cùng mã) thì thêm dòng riêng, không cộng dồn.
   */
  const addProduct = (p: CatalogItem, lineType: LineType = 'buy') => {
    const type: LineType = isGiftDoc ? 'gift_consumer' : lineType;
    const same = v.lines.find((l) => l.sku === p.sku && l.lineType === type && !l.autoGift && (v.kind !== 'exchange' || (l.dir ?? 'in') === 'in') && (!cnTab || branchOfLine(l) === cnTab));
    if (same) { setLine(same.lineKey, { qty: same.qty + 1 }); setSelKey(same.lineKey); return; }
    const key = newKey();
    setV((x) => ({ ...x, lines: [...x.lines.filter((l) => l.sku), { lineKey: key, sku: p.sku, name: p.name, unit: p.unit, qty: 1, price: 0, taxCode: maThueMoi(p.taxInCode) || (type === 'buy' ? '' : thueMacDinh(v.docDate)), lineType: type, brandCode: p.brandCode ?? undefined, ...cnMoi(), ...(v.kind === 'exchange' ? { dir: 'in' as const } : {}) }] }));
    setDirty(true); setSelKey(key);
    void pickSku(key, p.sku, type);
  };

  /**
   * Đổi "Đơn giá nhập vào là" khi đã có đơn giá: hỏi cách đổi — OK = quy đổi đơn giá theo thuế suất từng dòng, TỔNG GIỮ NGUYÊN
   * (đơn giá đã đúng, chỉ chọn nhầm loại); Huỷ = giữ nguyên số đơn giá đang gõ (số đó vốn là loại mới), tổng tính lại.
   */
  const [doiGia, setDoiGia] = useState<boolean | null>(null);
  const doiLoaiGia = (inc: boolean) => {
    if (inc === v.priceIncludesVat) return;
    if (!v.lines.some((l) => l.sku && l.price > 0)) { set({ priceIncludesVat: inc }); lastUsed.set({ priceIncludesVat: inc }); return; }
    setDoiGia(inc); // đã có đơn giá: hỏi cách đổi (hộp 3 lựa chọn bên dưới)
  };
  /** keep = quy đổi đơn giá để TỔNG GIỮ NGUYÊN; false = giữ số đơn giá đang gõ, tổng tính lại. */
  const apDoiGia = (keep: boolean) => {
    const inc = doiGia!;
    setDoiGia(null);
    lastUsed.set({ priceIncludesVat: inc });
    if (!keep) { set({ priceIncludesVat: inc }); return; }
    const conv = (x: number, taxCode: string) => { const r = TAX_RATE[taxCode] ?? 0; return inc ? Math.round(x * (1 + r / 100) * 100) / 100 : Math.round((x / (1 + r / 100)) * 100) / 100; };
    set({ priceIncludesVat: inc, lines: v.lines.map((l) => (l.price > 0 ? { ...l, price: conv(l.price, l.taxCode), ...(l.discountAmt ? { discountAmt: conv(l.discountAmt, l.taxCode) } : {}) } : l)) });
  };
  /** Quy một giá (gồm / chưa VAT) về loại đơn giá của phiếu. */
  const toDocBasis = (price: number, inc: boolean, taxCode: string) => { const r = TAX_RATE[taxCode] ?? 0; return inc === v.priceIncludesVat ? price : inc ? roundPrice(price / (1 + r / 100)) : roundPrice(price * (1 + r / 100)); };
  /** Gợi ý giá dưới ô đơn giá: giá cố định (theo ĐVT) và lần nhập gần nhất, chọn để áp dụng. */
  /**
   * Dòng chữ dưới ô đơn giá — so với GIÁ MUA ĐÃ THOẢ THUẬN với NCC (giá cố định khai ở Hợp đồng & giá → Mặt hàng & giá), không có thì so với
   * LẦN NHẬP GẦN NHẤT: "✓ đúng giá NCC" · "cao hơn giá NCC 3,2% (380.000) — chọn để dùng" · chưa nhập giá: "Dùng giá NCC 380.000".
   * Mục đích: hoá đơn ghi sai giá / NCC tăng giá là thấy ngay khi nhập, trước khi duyệt.
   */
  const priceHints = (l: PLine) => {
    if (!l.sku || l.lineType !== 'buy') return null;
    const f = fixedOf(l);
    const h = a?.priceHistory[l.sku]?.[0];
    const fp = f ? toDocBasis(f.price, f.row.priceIncludesVat, l.taxCode) : 0;
    // Lần nhập trước theo ĐVT khác (vd Hộp) → quy về ĐVT của dòng (vd Thùng ×48).
    const hus = unitsOf(l.sku);
    const hk = h?.unit && hus.length && h.unit.toLowerCase() !== l.unit.toLowerCase() ? ratioOf(hus, l.unit) / ratioOf(hus, h.unit) : 1;
    const lp = h ? roundPrice(toDocBasis(h.unitPrice, h.includesVat, l.taxCode) * hk) : 0;
    const ref = fp || lp;
    if (!ref) return null;
    const what = fp ? (f!.row.partnerCode ? 'giá NCC' : 'giá mua chung') : 'lần nhập trước';
    const tip = fp ? `Giá đã thoả thuận ${f!.row.partnerCode ? 'với NCC' : '(giá mua chung)'}: ${fmt(Number(f!.row.price))} / ${f!.row.unit}${f!.row.unit.toLowerCase() !== l.unit.toLowerCase() ? ` (quy về ${l.unit})` : ''}` : `Lần nhập trước: phiếu ${h!.docNo} ngày ${dmy(h!.date)}${hk !== 1 ? ` — ${fmt(toDocBasis(h!.unitPrice, h!.includesVat, l.taxCode))} / ${h!.unit}, quy về ${l.unit}` : ''}`;
    if (!l.price) return <div className="mh-price-hint"><button type="button" title={`${tip} — chọn để dùng`} onClick={() => setLine(l.lineKey, { price: ref })}>Dùng {what} {fmt(ref)}</button></div>;
    const diff = ((l.price - ref) / ref) * 100;
    const warn = a?.priceWarnPct ?? 2;
    if (Math.abs(diff) < 0.05) return <div className="mh-price-hint"><span className="ok" title={tip}>✓ đúng {what}</span></div>;
    return (
      <div className="mh-price-hint">
        <button type="button" className={Math.abs(diff) > warn ? 'bad' : 'warn'} title={`${tip} — chọn để dùng giá này`} onClick={() => setLine(l.lineKey, { price: ref })}>
          {diff > 0 ? 'cao' : 'thấp'} hơn {what} {Math.abs(diff).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}% ({fmt(ref)})
        </button>
      </div>
    );
  };
  const applyLastPrice = (key: string, sku: string) => {
    const h = a?.priceHistory[sku]?.[0];
    if (!h) return;
    const line = v.lines.find((l) => l.lineKey === key);
    const rate = TAX_RATE[line?.taxCode ?? ''] ?? 0;
    const p = h.includesVat === v.priceIncludesVat ? h.unitPrice : h.includesVat ? roundPrice(h.unitPrice / (1 + rate / 100)) : roundPrice(h.unitPrice * (1 + rate / 100));
    // Lần trước nhập khác ĐVT (Thùng ↔ Hộp): quy về ĐVT của dòng.
    const us = unitsOf(sku);
    setLine(key, { price: line && h.unit && us.length && h.unit.toLowerCase() !== line.unit.toLowerCase() ? roundPrice((p / ratioOf(us, h.unit)) * ratioOf(us, line.unit)) : p });
  };
  /** Đổi đơn giá: giá 0 = hàng tặng (chia giá hay không theo mã / chính sách KM của NCC), giá > 0 = hàng mua. */
  // [2026-12-01 10:19 AM kiennt] NT-MH-035 — đơn đặt: dòng hàng mua giá 0 / chưa có giá giữ là Hàng mua (NCC chưa báo giá), không tự thành hàng tặng (đóng góp)
  const setPrice = (l: PLine, price: number) => setLine(l.lineKey, price > 0 || (l.lineType === 'buy' && (giaKhai0(l) || v.kind === 'order')) ? { price, lineType: 'buy' } : { price: 0, lineType: l.lineType === 'buy' ? autoLineType(l.sku, 0, { contractCode: v.contractCode || undefined, policies: data.policies, date: ngayCT(v), partnerCode: v.partnerCode, branchCode: v.branchCode }) : l.lineType });
  const isOrder = v.kind === 'order';
  // Đơn đặt: chụp số liệu tồn (phân tích đặt hàng của chi nhánh cha) lúc lưu cho dòng chưa có — như thuế, lưu theo lúc đặt.
  const need = useNeedOf(v.branchCode, isOrder && v.status === 'draft');
  // force (lúc bấm Ghi đơn nháp): chụp lại số của ĐÚNG lúc lưu cho mọi dòng — lưu cùng đơn, mở lại / xuất mẫu NCC là số lúc lưu.
  // Đơn đã gửi duyệt / đã duyệt không chụp lại (giữ số lúc lưu cuối).
  const withSnapshot = (d: PDoc, force = false): PDoc => (d.kind !== 'order' || !need.rows.size || (force && d.status !== 'draft') ? d
    : { ...d, lines: d.lines.map((l) => { if (l.lineType !== 'buy' || !l.sku || (l.stockInfo && !force)) return l; const snap = stockSnapshot(need.rows, l.sku, d.docNo || undefined); return snap ? { ...l, ...snap } : l; }) });
  // Thêm hàng (chọn mã, điền từ NCC, nhập Excel…) là hiện ngay phân tích tồn trên dòng — không đợi bấm Ghi.
  useEffect(() => {
    if (!isOrder || v.status !== 'draft' || !need.rows.size || !v.lines.some((l) => l.lineType === 'buy' && l.sku && !l.stockInfo && (need.rows.has(l.sku) || [...need.rows.values()].some((r) => r.members?.some((m) => m.sku === l.sku))))) return;
    setV((x) => withSnapshot(x));
  }, [v.lines, need.rows, isOrder, v.status]); // eslint-disable-line react-hooks/exhaustive-deps
  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — ĐƠN ĐẶT theo hợp đồng: đơn giá lấy theo giá đã thoả thuận (hợp đồng / giá mua của NCC), chiết khấu theo chương trình,
  //   thuế theo danh mục mặt hàng — không sửa tay; chỉ sửa số lượng. Không có CK trên đơn tự nhập (đóng góp)
  const giaHd = (l: PLine) => { const f = l.sku && l.lineType === 'buy' ? fixedOf(l) : undefined; return f ? toDocBasis(f.price, f.row.priceIncludesVat, l.taxCode) : 0; };
  // [2026-12-12 10:20 PM Nguyễn Văn Thủy] BGM — chú thích ô CK đơn đặt hàng: tách CK dòng / CK trên đơn chia vào dòng (đóng góp)
  const ckDonTitle = (l: { lineType: string; gross: number; lineDiscount: number; orderDiscount?: number }) => l.lineType !== 'buy' ? 'Hàng tặng không chiết khấu'
    : `Đơn đặt hàng: chiết khấu tự áp theo chính sách hợp đồng (không gõ tay). CK dòng ${fmt(l.lineDiscount)}${l.orderDiscount ? ` + CK trên đơn chia vào dòng ${fmt(l.orderDiscount)}` : ''} = ${fmt(l.lineDiscount + (l.orderDiscount ?? 0))} trên tiền hàng ${fmt(l.gross)}`;
  // [2026-11-30 kiennt] NT-MH-030 — giá mua KHAI BẰNG 0 có chủ đích ở hợp đồng / giá mua NCC (khác chưa khai = trống): dòng mua giá 0 hợp lệ (đóng góp)
  const giaKhai0 = (l: { sku: string; unit: string }) => Boolean(l.sku) && fixedOf(l)?.price === 0;
  const coGia = (l: PLine) => l.price > 0 || (l.price === 0 && giaKhai0(l));
  useEffect(() => {
    if (!isOrder || readOnly) return;
    let doi = false;
    // [2026-11-25 11:20 PM Nguyễn Văn Thủy] MH-GIA — đơn đang sửa luôn theo giá hợp đồng; giá cũ khác giá hợp đồng (hợp đồng đổi giá) → báo rõ đã cập nhật (đóng góp)
    const capNhat: string[] = [];
    const lines = v.lines.map((l) => {
      if (!l.sku || l.lineType !== 'buy' || l.priceManual) return l; // NT-MH-037: dòng sửa giá tay thì giữ
      const g = giaHd(l);
      const x = { ...l };
      if (g && Math.abs(g - l.price) >= 0.005) { if (l.price > 0) capNhat.push(`${l.sku} ${fmt(l.price)} → ${fmt(g)}`); x.price = g; doi = true; }
      if (l.discountPct !== undefined || l.discountAmt !== undefined) { delete x.discountPct; delete x.discountAmt; doi = true; }
      return x;
    });
    if (doi || v.orderDiscount !== undefined) setV((y) => ({ ...y, lines, orderDiscount: undefined }));
    if (capNhat.length) setDanBao({ ok: false, text: `Đơn giá đã cập nhật theo giá hợp đồng chưa thuế (hợp đồng đổi giá): ${capNhat.join('; ')}. Muốn giá khác thì sửa hợp đồng.` });
  }, [isOrder, readOnly, v.lines, v.orderDiscount, prices, v.partnerCode, v.docDate, v.priceIncludesVat]); // eslint-disable-line react-hooks/exhaustive-deps
  const prog = isOrder && !v.id.startsWith('new-') ? orderProgress(v, data.docs, undefined, { ...data.units, ...(a?.units ?? {}) }) : null;
  // Theo vết đơn: từng mã đặt / đã nhận (phiếu đã duyệt) / đang chờ + mã NCC giao ngoài đơn, đổi mã (đủ chi tiết ở MH21).
  const recon = prog ? orderReconcile(v, data.docs, { ...data.units, ...(a?.units ?? {}) }) : null;
  /** Phiếu gần nhất của NCC này (đơn đặt / nhập mua) để chép dòng hàng — hàng mua lặp lại thì khỏi gõ lại. */
  // [2026-12-09 07:30 AM Nguyễn Văn Thủy] MH — bỏ chép dòng từ phiếu nhập trước (không ai nhập lại phiếu nhập cũ); chỉ đơn đặt chép từ đơn đặt trước (đóng góp)
  const lastOfPartner = v.partnerCode && v.kind === 'order' ? data.docs.filter((d) => d.partnerCode === v.partnerCode && d.id !== v.id && d.status !== 'cancelled' && d.kind === 'order' && d.lines.some((l) => l.sku)).sort((x, y) => y.docDate.localeCompare(x.docDate))[0] : undefined;
  // [2026-12-07 Nguyễn Văn Thủy] VD — nói rõ chép từ đâu: đơn đặt / phiếu nhập trước của NCC này (đóng góp)
  const tenPhieuTruoc = lastOfPartner?.kind === 'order' ? 'đơn đặt trước' : 'phiếu nhập trước';
  const linesBlank = v.lines.every((l) => !l.sku);
  /** Trả tiền NCC: nợ còn phải trả theo sổ để gợi ý số tiền (trả hết / trả phần đến hạn / trả phiếu đã chọn). */
  const due = useQuery({
    queryKey: ['mua-hang', 'due', v.partnerCode], enabled: v.kind === 'payment' && Boolean(v.partnerCode) && !readOnly,
    queryFn: () => api.get<{ rows: { docNo: string; purchaseDocId?: string; dueDate: string; remaining: number }[] }>(`${P}/due`, { partnerCode: v.partnerCode }),
  });
  const dueRows = due.data?.rows ?? [];
  const debtAll = dueRows.reduce((s, r) => s + r.remaining, 0);
  const debtDue = dueRows.filter((r) => r.dueDate && r.dueDate <= today()).reduce((s, r) => s + r.remaining, 0);
  const refDoc = data.docs.find((d) => d.id === v.refIds?.[0]);
  /** Nợ còn lại theo sổ của một phiếu nhập (0 = đã trả hết; phiếu chưa duyệt chưa vào sổ). */
  const debtOf = (d: Pick<StoredDoc, 'id' | 'docNo'>) => dueRows.filter((r) => r.purchaseDocId === d.id || r.docNo === d.docNo).reduce((s, r) => s + r.remaining, 0);
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — trả tiền NCC cho NHIỀU phiếu nhập (mỗi phiếu kèm chi nhánh nhận) — máy chủ ưu tiên trừ nợ các phiếu đã chọn (đóng góp)
  const refList = v.kind === 'payment' ? data.docs.filter((d) => (v.refIds ?? []).includes(d.id)) : refDoc ? [refDoc] : [];
  const debtRef = refList.reduce((t, d) => t + debtOf(d), 0);
  const copyLines = (d: StoredDoc) => {
    // Phiếu nhập chép từ ĐƠN ĐẶT: như "Lập phiếu nhập kho từ đơn" — phần còn lại của từng mã + hàng tặng trên đơn, gắn luôn với đơn
    // (trước đây chỉ chép dòng hàng mua → mất dòng quà, đơn 3 mặt hàng thành phiếu nhập 2).
    if (d.kind === 'order' && v.kind === 'receipt') {
      const r = receiptFromOrder(d, data.docs, v.docDate || today(), data.units);
      set({ priceIncludesVat: r.priceIncludesVat, refIds: [d.id], lines: r.lines, ...(r.warehouseCode && !v.warehouseCode ? { warehouseCode: r.warehouseCode } : {}), ...(d.contractCode ? { contractCode: d.contractCode } : {}), ...(d.invoicePlan ? { invoicePlan: d.invoicePlan } : {}) });
      return;
    }
    // Chép làm mẫu: hàng mua + hàng tặng (giữ loại dòng); phiếu đổi hàng chỉ chép hàng mua làm dòng trả đi.
    const keep = d.lines.filter((l) => l.sku && (l.lineType === 'buy' || v.kind !== 'exchange'));
    set({ priceIncludesVat: d.priceIncludesVat, lines: keep.map((l) => ({ lineKey: newKey(), sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, price: l.price, taxCode: l.taxCode, lineType: l.lineType, brandCode: l.brandCode, ...(v.kind === 'exchange' ? { dir: 'out' as const } : {}) })) });
  };
  /** Chọn NCC → nhớ cho phiếu sau. Nhãn không chọn ở phiếu: lấy theo mặt hàng từng dòng. */
  const pickPartner = (c: string) => {
    hdTouched.current = false;
    set({ partnerCode: c, contractCode: undefined });
    if (c) lastUsed.set({ partnerCode: c });
  };

  // KHUYẾN MẠI TỰ ÁP (như quầy bán hàng): bảng hàng / NCC / ngày / chi nhánh đổi → tự thêm, chỉnh, bỏ dòng quà theo chương trình.
  // Dòng quà người dùng sửa số lượng thì giữ nguyên (bảng khuyến mại báo thiếu / thừa để bấm sửa). Chiết khấu dòng / đơn tự áp
  // trong bộ máy tính khi ô CK để trống.
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — chỉ đơn đặt hàng tự áp quà theo chính sách; phiếu nhập hạch toán theo hoá đơn, Trợ lý chỉ cảnh báo lệch chính sách (đóng góp)
  const promoOn = !readOnly && v.kind === 'order';
  useEffect(() => {
    if (!promoOn) return;
    const r = syncGifts(v, data.policies);
    if (!r.changes.length) return;
    setV((x) => ({ ...x, lines: r.lines })); setDirty(true); setPromoNote(r.changes);
  }, [v.lines, v.partnerCode, v.docDate, v.branchCode, v.skipPolicies, promoOn, data.policies]); // eslint-disable-line react-hooks/exhaustive-deps
  // Dòng chưa có nhãn / tên (điền từ mặt hàng NCC, chép phiếu cũ, lập từ đơn, quà khác mã): tra danh mục một lần mỗi mã —
  // nhãn của dòng cần cho khuyến mại theo nhãn; quà tự thêm khác mã hàng mua lấy tên, ĐVT, thuế.
  const looked = useRef(new Set<string>());
  useEffect(() => {
    const miss = [...new Set(v.lines.filter((l) => l.sku && (l.brandCode === undefined || (l.autoGift && !l.name)) && !looked.current.has(l.sku)).map((l) => l.sku))];
    if (!miss.length || readOnly) return;
    miss.forEach((x) => looked.current.add(x));
    void purchaseApi.lookupProducts(miss).then((ps) => setV((x) => ({ ...x, lines: x.lines.map((l) => {
      const p = ps.find((q) => q.sku === l.sku);
      if (!p) return l;
      const named = l.autoGift && !l.name ? { name: p.name, unit: l.unit || p.unit, taxCode: maThueMoi(p.taxInCode ?? l.taxCode) } : {};
      return { ...l, ...named, ...(l.brandCode === undefined && p.brandCode ? { brandCode: p.brandCode } : {}) };
    }) }))).catch(() => undefined);
  }, [v.lines, readOnly]);
  // Phiếu nhập lập từ đơn đặt: thuế suất lấy lại theo MẶT HÀNG lúc nhập kho (đơn đặt lưu thuế lúc đặt; thuế đổi thì phiếu nhập theo
  // thuế mới), rồi lưu vào phiếu — sau này xem lại vẫn đúng thuế lúc nhập. Chạy một lần cho phiếu mới.
  const taxSynced = useRef('');
  useEffect(() => {
    if (readOnly || v.kind !== 'receipt' || !v.id.startsWith('new-') || !(v.refIds ?? []).length || taxSynced.current === v.id) return;
    taxSynced.current = v.id;
    const skus = [...new Set(v.lines.filter((l) => l.sku && l.lineType === 'buy').map((l) => l.sku))];
    if (!skus.length) return;
    void purchaseApi.lookupProducts(skus).then((ps) => setV((x) => ({ ...x, lines: x.lines.map((l) => {
      const p = ps.find((q) => q.sku === l.sku);
      return p?.taxInCode && l.lineType === 'buy' && maThueMoi(p.taxInCode) !== l.taxCode ? { ...l, taxCode: maThueMoi(p.taxInCode) } : l;
    }) }))).catch(() => undefined);
  }, [v.id, v.kind, readOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  // Quà tặng TGS tự mua: theo quy tắc mã hàng, quà khuyến mại có mã riêng bắt đầu bằng "Q" (Q + nhãn + nhóm + 4 số).
  // Phiếu nhập toàn mã quà → tự hiểu là mua quà để tặng (vào sổ quà tặng), không có ô đánh dấu tay.
  useEffect(() => {
    if (readOnly || v.kind !== 'receipt' || v.gift) return;
    const buy = v.lines.filter((l) => l.sku && l.lineType === 'buy');
    if (buy.length && buy.every((l) => skuInfo(l.sku).kind === 'gift')) setV((x) => ({ ...x, gift: { ...x.gift, source: 'self_buy', hasVat: x.gift?.hasVat ?? Boolean(x.invoice) } }));
  }, [v.lines, v.kind, readOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  // F3: mở danh mục mặt hàng để thêm (đang sửa phiếu có dòng hàng, chưa mở hộp chọn nào).
  useEffect(() => {
    if (readOnly || !isGoods) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'F3' && !pickGoods && !fill && !promoOpen && !productSku) { e.preventDefault(); setTab('hang'); setPickGoods({ text: '', lineType: 'buy' }); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [readOnly, isGoods, pickGoods, fill, promoOpen, productSku]);
  // Phiếu đã duyệt: bảng khuyến mại theo VẾT CHỐT lúc duyệt (mã chính sách, CK bậc, CK đơn…) — không tính lại theo số đã chốt
  // (số chốt được ghi vào dòng như CK tay, tính lại sẽ thành "ghi trên phiếu" và mất dòng CK bậc).
  const board = useMemo<PromoRow[]>(() => {
    const trace = (stored?.policyTrace ?? []) as TraceItem[];
    if (v.status !== 'approved' || !trace.length) return promoBoard(v, policiesDung, calc);
    const amt = (t: TraceItem) => (t.amount ? ` = ${t.kind === 'payment_discount' ? '' : '−'}${vnd(t.amount)}` : '');
    return [
      ...trace.filter((t) => CHOT_KINDS.includes(t.kind))
        // [2026-11-07 09:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W1 (S031-6): vết chốt có bản chính sách → ghi "bản N" (đối chiếu khối Phiên bản của chính sách); mã giữ nguyên làm khoá
        .map((t, i): PromoRow => ({ key: `chot|${i}`, status: 'applied', kind: t.kind, policy: t.policy, name: data.policies.find((p) => p.code === t.policy)?.name ?? t.policy, text: `${t.text}${amt(t)}${t.version ? ` · bản ${t.version}` : ''}` })),
      ...promoBoard(v, policiesDung, calc).filter((r) => r.kind === 'promo_gift' && r.status !== 'hint'),
    ];
  }, [v, data.policies, calc, stored]);
  // [2026-11-20 khanhtd] MH-KM — cột Hiệu lực của Bảng khuyến mại: phiếu đang lập theo bản áp ở ngày phiếu; phiếu đã duyệt theo đúng bản đã chốt (đóng góp)
  const hieuLuc = useMemo(() => {
    const byCode = new Map(data.policies.map((p) => [p.code, p]));
    const chot = new Map<string, number>();
    if (v.status === 'approved') ((stored?.policyTrace ?? []) as TraceItem[]).filter((t) => CHOT_KINDS.includes(t.kind)).forEach((t, i) => { if (t.version !== undefined) chot.set(`chot|${i}`, t.version); });
    return (r: PromoRow) => hieuLucCua(byCode.get(r.policy), ngayCT(v), chot.get(r.key));
  }, [data.policies, v.status, v.docDate, stored]);
  /** Bỏ tích / tích lại một chương trình trên phiếu này: CK, bậc, quà, CKTT của nó tự gỡ / tự áp lại. */
  const togglePromo = (code: string, on: boolean) => { const cur = v.skipPolicies ?? []; set({ skipPolicies: on ? cur.filter((x) => x !== code) : [...new Set([...cur, code])] }); };
  const promoAction = (r: PromoRow) => {
    if (!r.action) return;
    if (r.action.type === 'add_qty' && r.lineKey) setLine(r.lineKey, { qty: r.action.qty! });
    else if (r.action.type === 'use_policy' && r.lineKey) setLine(r.lineKey, { discountPct: undefined, discountAmt: undefined });
    else if (r.action.type === 'gift_fix' && r.giftSku && r.lineType) {
      // Sửa quà về đúng số chương trình: gộp các dòng quà cùng mã thành một dòng tự chạy theo hàng mua (chưa có dòng thì tự thêm).
      // Số quà theo ĐVT tặng của chương trình (vd 2 Hộp) — dòng quà đang ghi ĐVT khác thì đổi luôn về ĐVT đó.
      const same = v.lines.filter((l) => l.lineType === r.lineType && l.sku === r.giftSku && (!l.program || l.program === r.policy));
      const keep = same[0];
      if (!keep) return;
      set({ lines: v.lines.flatMap((l) => (l.lineKey === keep.lineKey ? [{ ...l, qty: r.action!.qty!, ...(r.giftUnit ? { unit: r.giftUnit } : {}), autoGift: true, program: r.policy }] : same.includes(l) ? [] : [l])) });
    }
  };

  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — NHÁP LỖI: bấm Ghi / Gửi duyệt / Duyệt mà máy chủ không lưu được phiếu (lỗi gì cũng vậy) → giữ nguyên nội
  // dung phiếu + lỗi vào "Nháp lỗi" (MH11) để mở lại, sửa và để dev truy vết theo mã lỗi / mã tra cứu. Ghi được phiếu thì nháp lỗi tự xong (đóng góp)
  const keyLoi = useRef(value.id.startsWith('new-') ? value.id : `doc-${value.id}`);
  const coLoiLuu = useRef(nhapLoiDangMo.has(keyLoi.current));
  const luuNhapLoi = async (e: unknown, action: string): Promise<boolean> => {
    const ae = e as Partial<ApiError>;
    try {
      await api.post(`${P}/save-failed`, { key: keyLoi.current, doc: withSnapshot(v, true), action, error: { code: String(ae?.code ?? ''), message: errorText(e).slice(0, 1900), ...(ae?.requestId ? { requestId: ae.requestId } : {}) } });
      coLoiLuu.current = true; return true;
    } catch { return false; }
  };
  const xongNhapLoi = (docNo?: string) => { if (!coLoiLuu.current) return; coLoiLuu.current = false; void api.post(`${P}/save-failed/done`, { key: keyLoi.current, how: 'saved', ...(docNo ? { docNo } : {}) }).catch(() => undefined); }; // nuot-loi: đánh dấu đã lưu lại phiếu lỗi; hỏng thì lần sau Nhập lỗi vẫn hiện, không mất dữ liệu
  /** Chạy một thao tác máy chủ; lưu trước nếu phiếu đang sửa dở. `laLuu`: chính thao tác là lưu phiếu. */
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — lưu nháp phiếu ngay (thẻ Chi phí dùng khi phiếu mới chưa ghi): lỗi thì hiện ở chân phiếu (đóng góp)
  const luuNhap = async (): Promise<PDoc | null> => {
    setErr('');
    try { const s = await purchaseApi.save(withSnapshot(v, true)); setV(s); setStored(s); setDirty(false); xongNhapLoi(s.docNo); return s; }
    catch (e) { setErr(errorText(e)); return null; }
  };
  const act = async (fn: (id: string) => Promise<StoredDoc>, needSave = true, laLuu = false): Promise<boolean> => {
    setBusy(true); setErr('');
    let canLuu = laLuu, daLuu = false;
    try {
      let id = v.id;
      if (needSave && (dirty || v.id.startsWith('new-'))) {
        canLuu = true;
        const saved = await purchaseApi.save(withSnapshot(v, true));
        id = saved.id; setV(saved); setStored(saved); setDirty(false); daLuu = true; xongNhapLoi(saved.docNo);
      }
      const out = await fn(id);
      setV(out); setStored(out); setDirty(false);
      if (laLuu) xongNhapLoi(out.docNo);
      onSaved();
      return true;
    } catch (e) {
      const loi = errorText(e);
      setErr(loi);
      if (!laLuu) doiTroLy(false); // máy chủ chặn gửi duyệt / duyệt: mở Trợ lý cho thấy kiểm tra
      if (canLuu && !daLuu && await luuNhapLoi(e, laLuu ? 'ghi' : 'thao tác')) setErr(`${loi} — đã giữ phiếu vào Nháp lỗi (Chứng từ mua hàng MH11) để sửa lại / truy vết`);
      return false;
    } finally { setBusy(false); }
  };
  // [2026-12-01 10:19 AM kiennt] NT-MH-035 — đơn đặt có dòng hàng mua chưa có giá (giá 0): hỏi xác nhận trước khi ghi / gửi duyệt / duyệt (đóng góp)
  const gia0 = v.kind === 'order' || v.kind === 'receipt' ? v.lines.filter((l) => l.sku && l.lineType === 'buy' && l.qty > 0 && !(l.price > 0) && !giaKhai0(l)) : [];
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — hỏi dòng giá 0 bằng hộp xác nhận chung (thay window.confirm) (đóng góp)
  const xacNhanGia0 = async (viec: string) => !gia0.length || hoiXacNhan({ tieuDe: 'Dòng hàng chưa có giá', dongY: `Vẫn ${viec}`, huy: 'Quay lại nhập giá',
    noiDung: <>{v.kind === 'order' ? 'Đơn đặt' : 'Phiếu nhập'} có <b>{gia0.length}</b> dòng hàng mua chưa có giá (đơn giá 0): {gia0.slice(0, 5).map((l) => l.sku).join(', ')}{gia0.length > 5 ? '…' : ''}.<br />{v.kind === 'order' ? `NCC chưa báo giá lúc lên đơn? Đơn vẫn ${viec} được — nhập giá khi NCC báo.` : `Phiếu vẫn ${viec} được với giá 0 — ghi sổ thì hàng vào kho giá trị 0, giá vốn thiếu tới khi sửa giá.`}</> });
  // [2026-12-12 02:00 PM Nguyễn Văn Thủy] TACHZ — ghi xong còn dòng không hoá đơn thì hỏi tách sang phiếu Z (số + "Z"); đồng ý → tách, mở phiếu chính (đóng góp)
  // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: dòng không hoá đơn = dòng bỏ tích Xuất VAT (thay cột Z); chữ hỏi "tách hàng không xuất VAT (phiếu số + Z)" (đóng góp)
  const hoiTachZ = async (s: StoredDoc): Promise<StoredDoc> => {
    const ds = s.kind === 'receipt' && s.invoicePlan?.mode !== 'none' ? s.lines.filter((l) => l.xuatVat === false && l.sku) : [];
    const ca = ds.length === s.lines.filter((l) => l.sku).length;
    if (!ds.length || !(await hoiXacNhan({ tieuDe: t('ketoan:vat.split_title'), dongY: t('ketoan:vat.split_now'), huy: t('ketoan:vat.later'),
      noiDung: <>{ca ? t('ketoan:vat.purchase_split_all', { z: `${s.docNo}Z` }) : t('ketoan:vat.purchase_split_ask', { n: ds.length, z: `${s.docNo}Z`, main: s.docNo })}<br /><span className="muted">{t('ketoan:vat.split_later_note')}</span></> }))) return s;
    const r = await purchaseApi.splitZ(s.id);
    await thongBao({ tieuDe: t('ketoan:vat.split_done_title'), noiDung: r.main ? t('ketoan:vat.purchase_split_done_draft', { main: r.main.docNo, z: r.z.docNo }) : t('ketoan:vat.purchase_became_z', { z: r.z.docNo }) });
    return r.main ?? r.z;
  };
  // [2026-12-12 Nguyễn Văn Thủy] TACHZ — Duyệt / Gửi duyệt phiếu còn dòng không hoá đơn: tách sang phiếu Z rồi làm cùng việc cho cả hai (hai phiếu cùng trạng thái) (đóng góp)
  const soDongKhongXuat = v.kind === 'receipt' && v.invoicePlan?.mode !== 'none' ? v.lines.filter((l) => l.sku && xuatVatCua(l) === false).length : 0;
  const coZChuaTach = soDongKhongXuat > 0;
  const hoiTachTruoc = async (viec: string) => !coZChuaTach || hoiXacNhan({ tieuDe: t('ketoan:vat.split_then_title', { action: viec }), dongY: t('ketoan:vat.split_and', { action: viec }), huy: t('ketoan:action.dismiss'),
    noiDung: t('ketoan:vat.purchase_split_then', { n: soDongKhongXuat, z: `${v.docNo || '(số phiếu)'}Z`, action: viec }) });
  // [2026-12-15 01:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124 (thử tay): đã tách từ lần Ghi trước (phiếu chính hết dòng bỏ tích) → ghi sổ phiếu chính xong,
  // phiếu anh em số + "Z" còn nháp thì hỏi ghi sổ luôn — trước đây phiếu Z bị bỏ quên ở nháp (kho, công nợ thiếu phần hàng không xuất VAT) (đóng góp)
  const ghiLuonPhieuZ = async (out: StoredDoc, fn: (id: string) => Promise<StoredDoc>) => {
    if (out.kind !== 'receipt' || /Z$/.test(out.docNo)) return;
    const z = (await api.get<StoredDoc[]>(`${P}/documents`)).find((d) => d.docNo === `${out.docNo}Z` && d.status === 'draft');
    if (z && await hoiXacNhan({ tieuDe: t('ketoan:vat.post_z_title'), dongY: t('ketoan:vat.post_z_ok'), huy: t('ketoan:vat.later'),
      noiDung: t('ketoan:vat.post_z_ask', { z: z.docNo }) })) await fn(z.id);
  };
  const quaZ = (fn: (id: string) => Promise<StoredDoc>) => async (id: string): Promise<StoredDoc> => {
    if (!coZChuaTach) { const out = await fn(id); await ghiLuonPhieuZ(out, fn); return out; }
    const r = await purchaseApi.splitZ(id);
    if (r.main) await fn(r.z.id);
    const out = await fn((r.main ?? r.z).id);
    await thongBao({ tieuDe: t('ketoan:vat.split_done_title'), noiDung: r.main ? t('ketoan:vat.purchase_split_done', { main: r.main.docNo, z: r.z.docNo }) : t('ketoan:vat.purchase_all_z', { z: r.z.docNo }) });
    return out;
  };
  // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — kiểm tồn âm (phiếu điều chỉnh: tồn đã bỏ phần phiếu cũ sẽ bị đảo); âm → hỏi vẫn làm hay quay lại sửa (đóng góp)
  const kiemTonAm = async (viec: string) => {
    if (!showKho) return true;
    try {
      const t = await purchaseApi.tonSauGhi({ ...v, id: v.id.startsWith('new-') ? undefined : v.id } as PDoc);
      const am = t.rows.filter((r) => r.am);
      return !am.length || await hoiXacNhan({ tieuDe: dcTruoc ? `Tồn âm sau khi ${viec} phiếu điều chỉnh` : `Tồn âm sau khi ${viec}`, dongY: `Vẫn ${viec}`, huy: 'Quay lại sửa', nguyHiem: true,
        noiDung: <>{dcTruoc && <p style={{ margin: '0 0 6px' }}>Đã tính phiếu <b>{dcTruoc.docNo}</b> bị đảo (trả lại số lượng cũ) rồi cộng số lượng của phiếu điều chỉnh.</p>}<BangTonAm rows={am} branch={v.branchCode} /></> });
    } catch { return true; /* nuot-loi: không lấy được tồn thì vẫn để kế toán làm — máy chủ vẫn kiểm phần chặn */ }
  };
  const save = async () => { if ((dirty || v.id.startsWith('new-')) && !(await xacNhanGia0('ghi'))) return false; if (dcTruoc && v.status !== 'approved' && !(await kiemTonAm('ghi'))) return false; return act(async () => { const s = await purchaseApi.save(withSnapshot(v, true)); return hoiTachZ(s); }, false, true); };
  // [2026-12-13 Nguyễn Văn Thủy] MH — LUỒNG NHÁP ⇄ GHI SỔ (đóng góp):
  //   Ghi sổ: kiểm tồn kho của chi nhánh phiếu sau khi ghi; mã nào âm (cuối kỳ hoặc từ ngày hạch toán) → hỏi, kế toán quyết vẫn ghi hay quay lại sửa.
  //   Bỏ ghi sổ: đảo bút toán + tồn, phiếu về nháp ở chế độ xem — bấm Sửa mới sửa được (đỡ bấm nhầm).
  const ghiSo = async () => {
    if (moTroLyNeuCanhBao()) return;
    if (!(await xacNhanGia0('ghi sổ')) || !(await hoiTachTruoc('ghi sổ'))) return;
    if (!(await kiemTonAm('ghi sổ'))) return;
    await act(quaZ((id) => purchaseApi.approve(id)));
  };
  // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — không còn Bỏ ghi sổ: Lập điều chỉnh (phiếu mới, số tiếp theo) hoặc Huỷ (đảo bút toán, khoá) (đóng góp)
  const lapDieuChinh = () => { if (onOpen && stored) onOpen(phieuDieuChinh(stored)); };
  const huyPhieu = async () => {
    const daGhi = v.status === 'approved';
    if (!(await hoiXacNhan({ tieuDe: `Huỷ chứng từ ${v.docNo || '(nháp)'}`, dongY: 'Huỷ chứng từ', huy: 'Thôi', nguyHiem: true,
      noiDung: daGhi ? <>Phần mềm <b>đảo toàn bộ bút toán, tồn kho, công nợ</b> của chứng từ <b>{v.docNo}</b> (ghi số âm, xem ở Hạch toán), chứng từ chuyển <b>Đã huỷ</b> và khoá — không sửa / ghi sổ lại được.<br />Muốn sửa số liệu thì bấm <b>Lập điều chỉnh</b> thay vì huỷ.</>
        : dcTruoc ? <>Huỷ phiếu điều chỉnh nháp — phiếu <b>{dcTruoc.docNo}</b> giữ nguyên như đã ghi sổ.</> : <>Chứng từ chưa ghi sổ chuyển <b>Đã huỷ</b> và khoá; vẫn giữ trong danh sách để tra lại.</> }))) return;
    await act((id) => purchaseApi.cancel(id, `Huỷ chứng từ ${v.docNo}`), false);
  };
  // Thoát khi phiếu đang sửa dở (hoặc vừa lỗi lưu): hỏi lưu nháp để theo dõi lại.
  const [hoiThoat, setHoiThoat] = useState(false);
  const thoat = () => { if (!readOnly && (dirty || coLoiLuu.current)) setHoiThoat(true); else onClose(); };
  thoatRef.current = thoat;
  const luuRoiThoat = async () => {
    setBusy(true);
    try { const s = await purchaseApi.save(withSnapshot(v, true)); xongNhapLoi(s.docNo); onSaved(); }
    catch (e) { await luuNhapLoi(e, 'thoát'); }
    finally { setBusy(false); setHoiThoat(false); onClose(); }
  };
  // Phiếu nhập NGOÀI ĐƠN (không theo đơn đặt nào): ngoại lệ được phép — bắt buộc lý do, đóng dấu khi duyệt, kế toán rà soát riêng.
  const outside = v.kind === 'receipt' && !(v.refIds ?? []).length;
  // [2026-12-08 10:00 AM Nguyễn Văn Thủy] MH — nhập ngoài đơn: điền sẵn lý do mặc định (bớt một bước), người dùng sửa / xoá được (đóng góp)
  // [2026-12-08 04:10 PM Nguyễn Văn Thủy] MH — lý do điền sẵn theo nhóm mục đích mua (vẫn sửa được); đổi mục đích mà lý do còn là câu mặc định thì đổi theo (đóng góp)
  // [2026-12-11 06:20 PM Nguyễn Văn Thủy] BANG-LOI — câu điền sẵn không dùng chữ 'Mua hàng phát sinh' (trùng tên hồ sơ ở ô Hợp đồng, kế toán tưởng hai thứ là một);
  //   câu cũ vẫn coi là câu mặc định để phiếu nháp cũ đổi theo mục đích như trước (đóng góp)
  const LY_DO_CU = ['Mua hàng phát sinh, không qua đơn đặt hàng'];
  const LY_DO_MAC_DINH = ['Mua hàng hoá không qua đơn đặt hàng', 'Mua dùng ngay (CCDC, tài sản…), không qua đơn đặt hàng', 'Mua dịch vụ, chi phí trực tiếp, không qua đơn đặt hàng'];
  const LY_DO_NGOAI_DON = !khongQuaKho ? LY_DO_MAC_DINH[0]! : mdPhieu?.followUp && mdPhieu.followUp !== 'none' ? LY_DO_MAC_DINH[1]! : LY_DO_MAC_DINH[2]!;
  useEffect(() => {
    if (!outside || readOnly) return;
    // [2026-12-13 Nguyễn Văn Thủy] lý do nhập ngoài đơn = Diễn giải (trống thì câu mặc định); không còn ô riêng (đóng góp)
    const ld = v.note?.trim() || LY_DO_NGOAI_DON;
    if ((v.outsideOrder?.reason ?? '') !== ld) setV((x) => ({ ...x, outsideOrder: { ...x.outsideOrder, reason: ld } }));
  }, [outside, readOnly, LY_DO_NGOAI_DON, v.note]); // eslint-disable-line react-hooks/exhaustive-deps
  // [2026-11-30 04:20 PM kiennt] NT-DM-021 — dòng hàng mua chưa có thuế (mặt hàng chưa khai thuế): phải chọn tay trước khi ghi (đóng góp)
  const thieuThue = isGoods ? v.lines.flatMap((l, i) => (l.sku && l.lineType === 'buy' && l.qty > 0 && !l.taxCode ? [`${i + 1} (${l.sku})`] : [])) : [];
  const problems = [
    !v.partnerCode && 'Chưa chọn nhà cung cấp',
    !v.branchCode && 'Chưa chọn chi nhánh',
    isGoods && !v.lines.length && 'Chưa có dòng hàng',
    // [2026-12-09 11:30 AM Nguyễn Văn Thủy] MH — hàng nhập / xuất kho bắt buộc phân kho thật; chi nhánh chưa có kho thì khai bằng + bên ô Phân kho (đóng góp)
    thieuKho && 'Chưa chọn phân kho — chi nhánh chưa có kho thì bấm + bên ô Phân kho để khai (kho của chi nhánh lập hoặc chi nhánh con)',
    isGoods && v.lines.some((l) => !l.sku || !(l.qty > 0)) && 'Có dòng thiếu mã hoặc số lượng',
    thieuThue.length > 0 && `Dòng ${thieuThue.join(', ')}: chưa chọn thuế suất — mặt hàng chưa khai thuế ở danh mục, chọn tay ở cột Thuế suất`,
    isGoods && !isGiftDoc && v.kind !== 'exchange' && calc.orderDiscount > calc.gross - calc.lineDiscount && 'Chiết khấu trên đơn lớn hơn tiền hàng',
    isGoods && v.lines.some((l) => l.price < 0 || (l.discountPct ?? 0) < 0 || (l.discountPct ?? 0) > 100 || (l.discountAmt ?? 0) < 0) && 'Đơn giá / chiết khấu không hợp lệ (CK tối đa 100%)',
    // [2026-12-01 10:19 AM kiennt] NT-MH-035 — đơn đặt: dòng hàng mua chưa có giá (NCC chưa báo giá) không khoá Ghi — hỏi xác nhận lúc ghi / duyệt (đóng góp)
    // NT-MH-035 (bổ sung): phiếu nhập mua cũng vậy — giá 0 không khoá Ghi, hỏi xác nhận; trả / đổi hàng vẫn khoá
    isGoods && !isGiftDoc && !isOrder && v.kind !== 'receipt' && v.lines.some((l) => l.lineType === 'buy' && l.qty > 0 && !coGia(l)) && 'Có dòng hàng mua chưa nhập đơn giá (hàng tặng thì chọn loại hàng tặng)',
    // [2026-12-12 12:30 PM Nguyễn Văn Thủy] RA25 — quà NCC tặng không hoá đơn: phiếu chỉ có quà hợp lệ khi ô Hoá đơn = Z (đã bỏ phiếu Nhận quà) (đóng góp)
    (v.kind === 'order' || v.kind === 'receipt') && !(v.kind === 'receipt' && v.invoicePlan?.mode === 'none') && !donQuaChinhSach(v) && v.lines.length > 0 && !v.lines.some((l) => l.lineType === 'buy' && l.qty > 0) && `${isOrder ? 'Đơn đặt' : 'Phiếu nhập'} chỉ có quà / hàng tặng — đổi loại dòng thành Hàng mua (chưa có giá vẫn lập được)${isOrder ? '' : '; quà NCC tặng không hoá đơn thì chọn ô Hoá đơn = Z — không hoá đơn'}`,
    !isGoods && v.kind !== 'payment' && !(v.kind === 'cost' ? calc.beforeTax > 0 : (v.amount && v.amount > 0)) && 'Chưa nhập số tiền',
    ((v.kind === 'cost' && v.purchaseCost) || (v.kind === 'rebate' && !v.rebate && !khongGanHang(v))) && !(v.refIds ?? []).length && 'Chưa chọn phiếu nhập',
    v.kind === 'payment' && !((v.amount ?? 0) + (v.ckttAmount ?? 0) > 0) && 'Chưa nhập số tiền',
  ].filter(Boolean) as string[];
  // [2026-11-11 12:00 AM Nguyễn Văn Thủy] MH — báo lỗi tại ô: bấm Ghi / Gửi duyệt / Duyệt mà thiếu → ô đầu phiếu viền đỏ, dòng hàng lỗi tô đỏ (đóng góp)
  const kl = useKiemLoi(readOnly || viewing, { lyDo: () => (problems.length ? `Chưa ghi được: ${problems.join(' · ')}` : null) });
  // [2026-12-16 Nguyễn Văn Thủy] KIEM — bấm Ghi mà thiếu chi nhánh / phân kho (hàng hoá nhập kho): mở thẻ Chi nhánh, kho ở đầu phiếu để chọn ngay (đóng góp)
  useEffect(() => { if (kl.daKiem && v.partnerCode && (!v.branchCode || thieuKho)) { setDauTab('quan-tri'); if (tab === 'hoa-don' || tab === 'chi') setTab('hang'); } }, [kl.daKiem, v.partnerCode, v.branchCode, thieuKho]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Ô dòng hàng đang lỗi (chỉ tô sau khi đã bấm Ghi): mã hàng, số lượng, đơn giá. */
  const oDong = (l: { sku: string; qty: number; price: number; lineType: string }, o: 'sku' | 'qty' | 'price') => {
    if (!kl.daKiem) return undefined;
    const sai = o === 'sku' ? !l.sku : o === 'qty' ? !(l.qty > 0) : !isGiftDoc && !isOrder && v.kind !== 'receipt' && l.lineType === 'buy' && l.qty > 0 && !(l.price > 0); // NT-MH-035: đơn đặt / phiếu nhập giá 0 không tô đỏ
    return sai ? 'o-loi' : undefined;
  };

  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — ĐƠN NHIỀU KHO / NHIỀU CHI NHÁNH + PHIẾU NHẬP ĐỐI SOÁT 3 BÊN THEO CHI NHÁNH NHẬN (docs/nghiep-vu/27) (đóng góp)
  const U = { ...data.units, ...(a?.units ?? {}) };
  /** Kho đã tích ở đầu đơn (tham chiếu) và kho đang dùng ở dòng (phân kho thật của dòng). */
  const khoGiao = isOrder ? (v.deliveryWarehouses?.length ? v.deliveryWarehouses : v.deliveryWarehouse ? [v.deliveryWarehouse] : []) : [];
  const khoTheoDong = isOrder ? [...new Set(v.lines.map((l) => l.warehouseCode ?? '').filter(Boolean))] : [];
  const khoGiaoCua = (d: PDoc) => [...new Set([...(d.deliveryWarehouses ?? []), d.deliveryWarehouse ?? '', ...d.lines.map((l) => l.warehouseCode ?? '')].filter(Boolean))];
  /** Kho gợi ý cho dòng giao chi nhánh b: kho đã tích ở đầu đơn thuộc b; không có thì kho mặc định của b. */
  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — kho của dòng phải thuộc chi nhánh nhận của dòng hoặc chi nhánh con (đệ quy) (đóng góp)
  /** Hợp đồng áp cho chi nhánh b: b có trong danh sách của hợp đồng, hoặc một cấp trên của b có. */
  const hdApCho = (ds: string[], b: string) => { let x: string | null | undefined = b; for (let n = 0; x && n < 30; n++) { if (ds.includes(x)) return true; x = cay.index.get(x)?.parentCode; } return false; };
  const trongNhanh = (kho: string, b: string) => [b, ...cay.conCua(b)].includes(cay.khoChu(kho));
  const goiY = (ds: string[], b: string) => ds.find((c) => cay.khoChu(c) === b) || ds.find((c) => trongNhanh(c, b)) || cay.khoMacDinh(b);
  const khoGoiY = (b: string) => goiY(khoGiao, b);
  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — bỏ tích kho (kể cả kho dòng đang dùng) được; bỏ hết thì dòng để trống phân kho, không tự điền lại (đóng góp)
  const tatTuDien = useRef(false);
  const doiKhoGiao = (ds: string[]) => {
    tatTuDien.current = ds.length === 0;
    const bo = new Set([...khoGiao, ...khoTheoDong].filter((c) => !ds.includes(c)));
    const goiYTrong = (b: string) => ds.find((c) => cay.khoChu(c) === b) || ds.find((c) => trongNhanh(c, b)) || undefined;
    set({
      deliveryWarehouses: ds.length ? ds : undefined, deliveryWarehouse: ds[0] || undefined,
      // Kho bỏ tích → dòng đang dùng kho đó lấy lại kho gợi ý; kho không thuộc chi nhánh nhận của dòng (kể cả con) cũng vậy.
      lines: v.lines.map((l) => { const b = branchOfLine(l); return l.warehouseCode && (bo.has(l.warehouseCode) || !trongNhanh(l.warehouseCode, b)) ? { ...l, warehouseCode: goiYTrong(b) } : l; }),
    });
  };
  /** Đổi danh sách chi nhánh nhận ở đầu đơn: chi nhánh đầu = nơi nhận chính; dòng / kho ngoài phạm vi mới về nơi nhận chính. */
  const doiNhan = (ds: string[]) => {
    if (!ds.length) {
      // Bỏ hết: nhận tại chi nhánh lập chứng từ; kho ngoài nhánh của chi nhánh lập bỏ đi.
      const khoMoi = khoGiao.filter((c) => trongNhanh(c, v.branchCode));
      set({ receiveBranches: undefined, deliveryBranch: undefined, deliveryWarehouses: khoMoi.length ? khoMoi : undefined, deliveryWarehouse: khoMoi[0] || undefined,
        lines: v.lines.map((l) => ({ ...l, branchCode: undefined, warehouseCode: l.warehouseCode && trongNhanh(l.warehouseCode, v.branchCode) ? l.warehouseCode : undefined })) });
      return;
    }
    const chinh = ds[0]!;
    const khoMoi = khoGiao.filter((c) => ds.some((b) => trongNhanh(c, b)));
    set({
      receiveBranches: ds, deliveryBranch: chinh !== v.branchCode ? chinh : undefined,
      deliveryWarehouses: khoMoi.length ? khoMoi : undefined, deliveryWarehouse: khoMoi[0] || undefined,
      lines: v.lines.map((l) => {
        const cu = branchOfLine(l);
        const b = ds.includes(cu) ? cu : chinh;
        const kho = l.warehouseCode && trongNhanh(l.warehouseCode, b) ? l.warehouseCode : undefined;
        return { ...l, branchCode: b !== chinh ? b : undefined, warehouseCode: kho };
      }),
    });
  };
  // Phiếu nhập theo đơn: SL đơn còn phải nhập của CHI NHÁNH phiếu (đơn giao nhiều nơi), trước phiếu này; SL theo các hoá đơn của phiếu (MH22).
  const donGoc = v.kind === 'receipt' ? (a?.refOrder ?? data.docs.find((d) => d.kind === 'order' && (v.refIds ?? []).includes(d.id))) : undefined;
  // Cùng quy tắc máy chủ: đơn giao nhiều nơi (hoặc giao chi nhánh con) và phiếu ở một chi nhánh nhận của đơn → đối chiếu phần chi nhánh đó.
  const donNhieuCN = donGoc ? (deliveryBranches(donGoc).length > 1 || Boolean(donGoc.deliveryBranch)) && deliveryBranches(donGoc).includes(v.branchCode) : false;
  const tienDoCN = donGoc ? orderProgress(donGoc, data.docs, v.id, U, donNhieuCN ? v.branchCode : undefined) : null;
  const hdBySku = new Map(Object.entries(a?.invoiceQty?.bySku ?? {}));
  const coSlHd = v.kind === 'receipt' && hdBySku.size > 0;
  const baseQ = (l: PLine) => l.qty * (ratioOf(unitsOf(l.sku), l.unit) || 1);
  const conLaiCua = (sku: string) => tienDoCN?.lines.find((x) => x.sku === sku) ?? tienDoCN?.lines.find((x) => skuInfo(x.sku).base === skuInfo(sku).base);
  const doiSoat3 = v.kind === 'receipt' && (donGoc || coSlHd)
    ? [...new Set([...(tienDoCN?.lines.map((x) => x.sku) ?? []), ...v.lines.filter((l) => l.sku && l.qty > 0).map((l) => l.sku), ...hdBySku.keys()])].map((sku) => {
      const pd = tienDoCN?.lines.find((x) => x.sku === sku);
      const nhanMua = v.lines.filter((l) => l.sku === sku && l.lineType === 'buy').reduce((t, l) => t + baseQ(l), 0);
      const nhanAll = v.lines.filter((l) => l.sku === sku).reduce((t, l) => t + baseQ(l), 0);
      const hd = coSlHd ? hdBySku.get(sku) ?? 0 : undefined;
      const loi: string[] = [], ghi: string[] = [];
      if (donGoc && nhanMua > 0 && !conLaiCua(sku)) loi.push('ngoài đơn');
      if (pd && nhanMua > pd.remainingBase + 1e-6) loi.push(`nhận vượt ${sl(nhanMua - pd.remainingBase)}`);
      if (pd && nhanMua < pd.remainingBase - 1e-6) ghi.push(`còn ${sl(pd.remainingBase - nhanMua)} giao sau`);
      if (hd !== undefined && Math.abs(hd - nhanAll) > 1e-6) loi.push(`lệch hoá đơn ${hd > nhanAll ? '+' : ''}${sl(hd - nhanAll)}`);
      const dong = v.lines.find((l) => l.sku === sku);
      return { sku, name: dong?.name ?? pd?.name ?? '', bu: baseUnitOf(unitsOf(sku)) || pd?.baseUnit || dong?.unit || '', p: pd, nhanMua, nhanAll, hd, loi, ghi };
    }) : [];
  const lech3 = doiSoat3.filter((x) => x.loi.length);
  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — CHUỖI GIÁ / SL: hợp đồng → đơn đặt → phiếu nhập → hoá đơn — mọi giá quy cùng loại giá của phiếu và ĐVT của dòng (đóng góp)
  /** Dòng đơn đặt ứng với dòng phiếu: theo liên kết dòng, không có thì cùng mã hàng mua. */
  const dongDon = (l: PLine) => donGoc?.lines.find((x) => (l.refLineKey && x.lineKey === l.refLineKey) || (x.sku === l.sku && x.lineType === 'buy'));
  const quyDvt = (gia: number, tuDvt: string, l: PLine) => { const us = unitsOf(l.sku); const a1 = ratioOf(us, tuDvt), b1 = ratioOf(us, l.unit); return a1 && b1 ? (gia / a1) * b1 : gia; };
  const giaDonOf = (l: PLine) => { if (l.lineType !== 'buy') return undefined; const ol = dongDon(l); if (!ol || !(ol.price > 0)) return undefined; return roundPrice(quyDvt(toDocBasis(ol.price, donGoc!.priceIncludesVat, l.taxCode), ol.unit, l)); };
  const slDatOf = (l: PLine) => { if (!donGoc || !l.sku) return undefined; const p = conLaiCua(l.sku); if (!p) return undefined; return Math.round((p.orderedBase / (ratioOf(unitsOf(l.sku), l.unit) || 1)) * 10000) / 10000; };
  const hdGross = new Map(Object.entries(a?.invoiceQty?.grossBySku ?? {}));
  const giaHdonOf = (l: PLine) => { if (l.lineType !== 'buy' || !l.sku) return undefined; const g = hdGross.get(l.sku), q = hdBySku.get(l.sku); if (g === undefined || !q) return undefined; return roundPrice(toDocBasis((g / q) * (ratioOf(unitsOf(l.sku), l.unit) || 1), false, l.taxCode)); };
  const lechGia = (x: number | undefined, y: number | undefined) => x !== undefined && y !== undefined && x > 0 && y > 0 && Math.abs(x - y) >= 0.5;
  // [2026-12-11 08:00 AM kiennt] NT-MH-059 — giá của ĐÚNG hợp đồng phiếu đang chọn (giá đơn vị lập → đơn vị cấp trên → giá Công ty của hợp đồng), theo ngày phiếu,
  //   quy ĐVT dòng và loại giá phiếu; không lấy giá mua chung NCC / hợp đồng khác. undefined = hợp đồng chưa khai giá mặt hàng (đóng góp)
  const giaTheoHd = (l: PLine): number | undefined => {
    if (!v.contractCode || !l.sku || l.lineType !== 'buy') return undefined;
    const f = priceFor(prices.filter((r) => r.contractCode === v.contractCode), { date: ngayCT(v), partnerCode: v.partnerCode || undefined, sku: l.sku, unit: l.unit, contractCode: v.contractCode, branchCodes: cay.upOf(v.workBranchCode || v.branchCode) }, unitsOf(l.sku));
    return f ? toDocBasis(f.price, f.row.priceIncludesVat, l.taxCode) : undefined;
  };
  const oGiaTheoHd = (l: PLine) => {
    if (l.lineType !== 'buy' || !l.sku) return null;
    if (!v.contractCode) return <span className="muted" title="Chưa chọn hợp đồng ở đầu phiếu — chọn hợp đồng để so giá">—</span>;
    const x = giaTheoHd(l);
    if (x === undefined) return <span className="muted" title="Hợp đồng chưa khai giá mặt hàng này">—</span>;
    const lech = lechGia(x, l.price);
    return <span className={lech ? 'mh-bad' : undefined} title={lech ? `${l.price > x ? 'Cao hơn' : 'Thấp hơn'} giá hợp đồng ${fmt0(roundPrice(Math.abs(l.price - x)))} đ / ${l.unit}` : 'Khớp giá hợp đồng'}>{fmt0(x)}</span>;
  };
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — chênh lệch đơn giá đang nhập (chưa thuế, trước CK) so giá hợp đồng — thấy ngay đang mua lệch bao nhiêu (đóng góp)
  /** Quy đơn giá của phiếu về chưa thuế (phiếu nhập giá gồm thuế thì tách thuế). */
  const truocVat = (p: number, taxCode: string) => (v.priceIncludesVat ? roundPrice(p / (1 + (TAX_RATE[taxCode] ?? 0) / 100)) : p);
  const chenhHd = (l: PLine) => { const x = giaTheoHd(l); if (x === undefined || !(l.price > 0) || l.lineType !== 'buy') return undefined; const a1 = truocVat(l.price, l.taxCode), b1 = truocVat(x, l.taxCode); return { phieu: a1, hd: b1, d: roundPrice(a1 - b1) }; };
  const oChenhHd = (l: PLine) => {
    if (l.lineType !== 'buy' || !l.sku) return null;
    const x = giaTheoHd(l);
    if (x === undefined || !(l.price > 0)) return <span className="muted" title="Hợp đồng chưa khai giá mặt hàng này">—</span>;
    const d = chenhHd(l)?.d ?? 0;
    if (!lechGia(x, l.price)) return <span className="muted" title="Khớp giá hợp đồng">0</span>;
    return <span className="mh-bad" title={`${d > 0 ? 'Đắt hơn' : 'Rẻ hơn'} hợp đồng ${fmt0(Math.abs(d))} đ / ${l.unit} · cả dòng ${fmt0(Math.round(Math.abs(d) * l.qty))} đ`}>{d > 0 ? '+' : '−'}{fmt0(Math.abs(d))}</span>;
  };
  /** Ô giá của một bên: lệch đơn giá đang lấy thì tô đỏ. */
  const giaO = (l: PLine, x: number | undefined, ten: string) => (x === undefined || l.lineType !== 'buy' ? null
    : <span className={lechGia(x, l.price) ? 'mh-bad' : 'mh-ok'} title={lechGia(x, l.price) ? `${ten} ${fmt0(x)} khác đơn giá đang lấy ${fmt0(l.price)}` : 'Khớp đơn giá đang lấy'}>{fmt0(x)}</span>);
  /** Cảnh báo ở khung Kiểm tra (Trợ lý): mỗi chỗ lệch trong chuỗi + nên sửa ở đâu. */
  const lechChuoi: Check[] = (v.kind !== 'receipt' && !isOrder) || closed ? [] : [
    ...v.lines.filter((l) => l.sku && l.lineType === 'buy' && l.qty > 0).flatMap((l): Check[] => {
      const hd = giaHd(l) || undefined, don = isOrder ? undefined : giaDonOf(l), hdon = isOrder ? undefined : giaHdonOf(l);
      const out: Check[] = [];
      const c = (text: string) => out.push({ level: 'warn', code: 'chuoi_gia', lineKey: l.lineKey, text: `${l.sku}: ${text}` });
      if (lechGia(hdon, l.price)) c(`giá hoá đơn ${fmt(hdon!)} ≠ giá phiếu nhập ${fmt(l.price)} → điều chỉnh phiếu nhập theo hoá đơn, hoặc đề nghị NCC xuất lại hoá đơn`);
      if (lechGia(hd, l.price)) c(`giá ${isOrder ? 'đơn đặt' : 'phiếu nhập'} ${fmt(l.price)} ≠ giá hợp đồng ${fmt(hd!)} → điều chỉnh giá hợp đồng (NCC đổi giá) hoặc sửa ${isOrder ? 'đơn đặt' : 'phiếu nhập'}`);
      if (lechGia(don, l.price)) c(`giá phiếu nhập ${fmt(l.price)} ≠ giá đơn đặt ${fmt(don!)} → kiểm tra đơn đặt / phiếu nhập`);
      if (lechGia(hd, don)) c(`giá đơn đặt ${fmt(don!)} ≠ giá hợp đồng ${fmt(hd!)} → điều chỉnh đơn đặt hoặc giá hợp đồng`);
      return out;
    }),
    ...lech3.map((x): Check => ({ level: 'warn', code: 'chuoi_sl', lineKey: v.lines.find((l) => l.sku === x.sku)?.lineKey, text: `${x.sku}: SL ${x.loi.join(', ')} (đơn đặt → phiếu nhập → hoá đơn) → điều chỉnh phiếu nhập, đơn đặt hoặc hoá đơn cho khớp` })),
  ];
  const checksXem = closed ? checks : [...checks, ...lechChuoi.filter((x) => !checks.some((c) => c.text === x.text))];
  // Khung Kiểm tra của Trợ lý: lệch giá / hoá đơn / hợp đồng đã ở thẻ đối chiếu nên không lặp (lỗi chặn ghi sổ vẫn luôn hiện).
  const MA_DOI_CHIEU = ['chuoi_gia', 'contract_order_mismatch', 'inv_match', 'inv_diff', 'inv_not_stored', 'inv_qty_diff', 'inv_qty_match', 'inv_split_unknown', 'simple_receipt', 'cost_unassigned'];
  const checksKiem = v.kind === 'receipt' || v.kind === 'cost' ? checksXem.filter((c) => c.blocking || !MA_DOI_CHIEU.includes(c.code)) : checksXem;
  /** Tiến độ đơn ở Trợ lý: đơn giao nhiều chi nhánh thì chia nhóm theo chi nhánh nhận. */
  const nhomTienDo = prog ? (deliveryBranches(v).length > 1 ? deliveryBranches(v).map((b) => ({ b, rc: orderReconcile(v, data.docs, U, b), p: orderProgress(v, data.docs, undefined, U, b) })) : [{ b: '', rc: recon ?? [], p: prog }]) : [];
  /** Hoá đơn có thể bị điều chỉnh: hoá đơn khác trên phiếu + hoá đơn của NCC ở MH22. Chuỗi điều chỉnh: gốc → … → hoá đơn này. */
  const hdDieuChinhDuoc = (k: string) => [...new Set([...invs.map(invoiceKey), ...nccInvoices.map((x) => invoiceKey({ no: x.no, serial: x.series || undefined }))])].filter((x) => x !== k);
  const chuoiDieuChinh = (h: DocInvoice) => { const out = [invoiceKey(h)]; const seen = new Set(out); let cur = h.adjusts; while (cur && !seen.has(cur)) { out.unshift(cur); seen.add(cur); cur = invs.find((x) => invoiceKey(x) === cur)?.adjusts; } return out; };
  // [2026-12-07 Nguyễn Văn Thủy] VD — form gọn như mẫu: thẻ trên cùng chỉ là chứng từ (Phiếu nhập · Phiếu chi · Hoá đơn); Hàng tiền / Hạch toán / Giá vốn / Đính kèm / Lịch sử là thẻ nhỏ của phần chứng từ (đóng góp)
  // [2026-12-07 Nguyễn Văn Thủy] VD 8a — mọi phiếu mua cùng một khuôn: thẻ là chứng từ, xem thêm là liên kết mở hộp (đóng góp)
  const gon = true;
  const coHang = isGoods || isGiftDoc;
  const hdMode = v.invoicePlan?.mode ?? (v.id.startsWith('new-') || v.receivedDate || invs.length ? 'with_goods' : 'later');
  const theXem: Tab = phu ?? tab;
  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — số chứng từ dự kiến hiện ngay trên form (số kế tiếp của dãy, chưa cấp): đổi ô Hoá đơn Z ↔ dải chính là đổi theo;
  //   phiếu đã có số tự cấp mà lượt này đổi dải thì báo số mới sẽ cấp khi ghi (đóng góp)
  const laZ = (d: Pick<PDoc, 'kind' | 'gift' | 'invoicePlan' | 'invoice' | 'invoices'>) => phieuNhapZ(d) || d.kind === 'gift_out' || ((d.kind === 'gift_in' || (d.kind === 'receipt' && Boolean(d.gift))) && !d.gift?.hasVat);
  const soTuCapDang = /^[A-Z]{2}\d{8,}Z?$/.test(v.docNo);
  const doiDai = Boolean(v.docNo) && soTuCapDang && v.docNo.endsWith('Z') !== laZ(v) && (!stored || laZ(stored) !== laZ(v));
  const soDuKienQ = useQuery({ queryKey: ['mua-hang', 'so-du-kien', v.kind, v.docDate, laZ(v)], enabled: Boolean(v.docDate) && (!v.docNo || doiDai), staleTime: 10_000,
    queryFn: () => api.get<{ docNo: string }>('/api/v1/purchase/so-du-kien', { kind: v.kind, docDate: v.docDate, z: laZ(v) ? '1' : '0' }) });
  const soDuKien = soDuKienQ.data?.docNo ?? '';
  const theTren = (k: Tab) => k;
  const tabsGon: [Tab, string][] = v.kind === 'order'
    ? [['hang', `Hàng đặt (${v.lines.filter((l) => l.sku).length} dòng)`], ...(v.id.startsWith('new-') ? [] : [['tien-do', `Tiến độ giao${deliveryBranches(v).length > 1 ? ` (${deliveryBranches(v).length} chi nhánh)` : ''}`] as [Tab, string]])]
    : isGiftDoc ? [['hang', `Quà (${v.lines.filter((l) => l.sku).length} dòng)`]]
    : v.kind === 'cost' ? [['hang', `Hàng tiền (${v.lines.filter((l) => l.name && l.qty > 0).length} dòng)`], ...(v.payNow ? [['chi', v.payNow.method === 'bank' ? 'Uỷ nhiệm chi' : 'Phiếu chi'] as [Tab, string]] : []), ...(hdMode === 'none' || hdMode === 'list' ? [] : [['hoa-don', 'Hoá đơn'] as [Tab, string]])]
    // [2026-12-14 09:30 PM Nguyễn Văn Thủy] UXMH — phiếu trả tiền NCC: thẻ Chứng từ trả thay bảng Hạch toán (hạch toán xem ở Tiện ích) (đóng góp)
    : v.kind === 'payment' ? [['tra', `Chứng từ trả (${(v.refIds ?? []).length})`]]
    : !coHang ? [['hach-toan', 'Hạch toán']]
    : [['hang', v.kind === 'receipt' ? `Phiếu nhập (${v.lines.filter((l) => l.sku).length} dòng)` : `${KIND_LABEL[v.kind]} (${v.lines.filter((l) => l.sku).length} dòng)`], ...(v.kind === 'receipt' && v.payNow ? [['chi', v.payNow.method === 'bank' ? 'Uỷ nhiệm chi' : 'Phiếu chi'] as [Tab, string]] : []), ...(v.kind === 'receipt' && (hdMode === 'none' || hdMode === 'list') ? [] : [['hoa-don', 'Hoá đơn'] as [Tab, string]])];
  const tabs0: [Tab, string][] = gon ? tabsGon : v.kind === 'order'
    ? [['hang', `Hàng đặt (${v.lines.length})`], ...(v.id.startsWith('new-') ? [] : [['tien-do', `Tiến độ giao${deliveryBranches(v).length > 1 ? ` (${deliveryBranches(v).length} chi nhánh)` : ''}`] as [Tab, string]]), ['tep', 'Tệp đính kèm'], ['tep-ncc', 'Tệp của NCC'], ['lich-su', 'Lịch sử']]
    : isGoods && !isGiftDoc
    ? [['hang', `Hàng hoá (${v.lines.length})`], ...(v.kind === 'receipt' && v.payNow ? [['chi', v.payNow.method === 'bank' ? 'Uỷ nhiệm chi' : 'Phiếu chi'] as [Tab, string]] : []), ['thanh-toan', 'Hạn trả tiền'], ['hoa-don', 'Hoá đơn & đối soát'], ['hach-toan', 'Hạch toán'], ['gia-von', 'Giá vốn thực tế'], ['tep', 'Tệp đính kèm'], ['tep-ncc', 'Tệp của NCC'], ['lich-su', 'Lịch sử']]
    : isGiftDoc ? [['hang', `Quà (${v.lines.length})`], ['hach-toan', 'Hạch toán'], ['tep', 'Tệp đính kèm'], ['lich-su', 'Lịch sử']] : v.kind === 'payment' ? [['tra', `Chứng từ trả (${(v.refIds ?? []).length})`], ['tep', 'Tệp đính kèm'], ['lich-su', 'Lịch sử']] : [['hach-toan', 'Hạch toán'], ['tep', 'Tệp đính kèm'], ['lich-su', 'Lịch sử']];
  // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — mọi chứng từ đã ghi có thẻ Lịch sử điều chỉnh (đóng góp)
  const tabs: [Tab, string][] = v.id.startsWith('new-') ? tabs0 : [...tabs0, ['dieu-chinh', 'Lịch sử điều chỉnh']];
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — thẻ dưới: Hàng tiền (+ Chi phí ở phiếu nhập); Hoá đơn, Phiếu chi lên thẻ trên (đóng góp)
  const tabsDuoi: [Tab, string][] = [...tabs.filter(([t]) => t !== 'hoa-don' && t !== 'chi').map(([t, l]): [Tab, string] => [t, t === 'hang' && coHang && !isGiftDoc && v.kind !== 'order' ? 'Hàng tiền' : l]),
    ...(v.kind === 'receipt' && !pbCp ? [['chi-phi', `Chi phí${(() => { const n = v.id.startsWith('new-') ? 0 : chiPhiCuaPhieu(data.docs, v.id).length; return n ? ` (${n})` : ''; })()}`] as [Tab, string]] : [])];
  const priceLabel = isGiftDoc ? 'Giá trị / ĐVT' : v.priceIncludesVat ? 'Đơn giá gồm thuế' : 'Đơn giá chưa thuế';
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — CỘT BẢNG HÀNG: cột tuỳ chọn ẩn / hiện theo người dùng; dòng có chi nhánh nhận (đơn), phân kho, khoản mục riêng (đóng góp)
  const coKhoDong = !isOrder && showKho;
  // [2026-12-12 02:00 PM Nguyễn Văn Thủy] TACHZ — cột dòng không hoá đơn, ghi xong tách sang phiếu Z (số + "Z") (đóng góp)
  // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột Z đổi thành cột "Xuất VAT" (mặc định tích) ở đơn đặt và phiếu mua — bỏ tích = không hoá đơn (phiếu mua: ghi xong tách sang
  //   phiếu số + "Z"; đơn đặt: phiếu nhập lập từ đơn kế thừa). Phiếu Z (ô Hoá đơn = Z) mọi dòng bỏ tích, khoá. Đổi ô cần quyền thue:vat-flag-clear (đóng góp)
  const coCotXuatVat = v.kind === 'receipt' || v.kind === 'order';
  const phieuZ = v.kind === 'receipt' && (v.invoicePlan?.mode ?? 'with_goods') === 'none';
  const quyenXuatVat = useQuyenXuatVat();
  const khoaXuatVat = Boolean(stored?.adjust) && (v.invoices?.length ?? 0) + (v.invoice?.no ? 1 : 0) > 0 ? 'Không thể thay đổi Xuất VAT do chứng từ đã xuất hóa đơn/kê khai thuế.' : undefined;
  const dongCoMa = v.lines.filter((l) => l.sku);
  const soDongBoTich = coCotXuatVat && !phieuZ ? dongCoMa.filter((l) => xuatVatCua(l) === false).length : 0;
  const coKmDong = isGoods && !isGiftDoc;
  const COT_TUY: [string, string, boolean][] = [
    ['loai', 'Loại hàng', !isGiftDoc], ['cn', 'Chi nhánh nhận', isOrder], ['kho', isOrder ? 'Giao tại kho' : 'Kho', coKhoDong], ['tonkho', 'Tồn kho (có HĐ / Z)', coKhoDong], ['km', 'Khoản mục', coKmDong], ['ton', 'Phân tích tồn', isOrder], ['conlai', 'Còn phải nhập theo đơn (chi nhánh này)', v.kind === 'receipt' && Boolean(donGoc)], ['theohd', 'SL theo hoá đơn', v.kind === 'receipt' && invs.length > 0],
    ['ck', 'Chiết khấu (% và đ)', !isGiftDoc], ['thue', 'Thuế suất', !isGiftDoc], ['tien', 'Thành tiền (sau CK)', !isGiftDoc], ['giatheohd', 'Giá hợp đồng', (isOrder || v.kind === 'receipt') && !isGiftDoc], ['chenhhd', 'Chênh lệch so giá hợp đồng', Boolean(v.contractCode) && (isOrder || v.kind === 'receipt') && !isGiftDoc], ['giack', 'Đơn giá chưa thuế, sau CK', !isGiftDoc], ['cpmua', 'Chi phí mua hàng', v.kind === 'receipt' && !pbCp], ['gtnk', 'Giá trị nhập kho', v.kind === 'receipt' && !khongQuaKho], ['vat', 'Tiền thuế', !isGiftDoc], ['gom', 'Thành tiền gồm thuế', !isGiftDoc],
    ['gv', 'Giá vốn / ĐVT', !isGiftDoc], ['lo', 'Số lô, hạn dùng', !isOrder && !khongQuaKho], ['nsx', 'Ngày sản xuất', !isOrder && !khongQuaKho], ['gc', 'Ghi chú', true],
    // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — #45 tab Test: mã chương trình KM áp vào dòng + đơn giá sau CK gồm VAT (đóng góp)
    ['ctkm', 'Mã CTKM của dòng', !isGiftDoc], ['giasau', 'Đơn giá sau CK, gồm VAT', !isGiftDoc],
    // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — chuỗi hợp đồng → đơn đặt → phiếu nhập → hoá đơn: SL và đơn giá từng bên đặt cạnh nhau (đóng góp)
    ['giagom', 'Đơn giá gồm thuế, trước CK (quy đổi)', !isGiftDoc && !v.priceIncludesVat],
    ['sldat', 'SL đơn đặt', v.kind === 'receipt' && Boolean(donGoc)], ['giahd', 'Giá hợp đồng chưa thuế', (isOrder || v.kind === 'receipt') && !v.contractCode], // [2026-12-11 08:00 AM kiennt] NT-MH-059 — phiếu theo hợp đồng dùng cột Đơn giá theo hợp đồng (đóng góp)
    ['giadon', 'Giá đơn đặt', v.kind === 'receipt' && Boolean(donGoc)], ['giahdon', 'Giá hoá đơn', v.kind === 'receipt' && invs.length > 0],
  ];
  const co = (k: string) => hien(k) && (COT_TUY.find((c) => c[0] === k)?.[2] ?? false);
  /** Chứng từ ghi sổ có dòng hàng: cột TK luôn hiện. */
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — công tắc "Hiển thị tài khoản" ở chân phiếu (mặc định bật, nhớ theo máy): ẩn / hiện các cột TK trên dòng (đóng góp)
  const [hienTk, setHienTk] = useState(() => { try { return localStorage.getItem('mh.hien-tk') !== '0'; } catch { return true; } });
  useEffect(() => {
    const nghe = () => { try {
      setAnCot(JSON.parse(localStorage.getItem(`mh.cot-an.${value.kind}`) ?? '[]') as string[]);
      setThuTuCot(JSON.parse(localStorage.getItem(`mh.cot-thu-tu.${value.kind}`) ?? '[]') as string[]);
      setHienTk(localStorage.getItem('mh.hien-tk') !== '0');
    } catch { /* nuot-loi: bộ nhớ trình duyệt hỏng — giữ cài đặt đang thấy */ } };
    window.addEventListener('mh-cot-doi', nghe); window.addEventListener('storage', nghe);
    return () => { window.removeEventListener('mh-cot-doi', nghe); window.removeEventListener('storage', nghe); };
  }, [value.kind]);
  const doiHienTk = (b: boolean) => { setHienTk(b); baoDoiCot(); try { localStorage.setItem('mh.hien-tk', b ? '1' : '0'); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — chỉ mất phần ghi nhớ */ } };
  const coCotTk = (v.kind === 'receipt' || v.kind === 'return') && hienTk;
  const AC = a?.accounts;
  /** TK Nợ của dòng: không qua kho → TK theo mục đích (sửa được); vào kho → TK kho (sửa được, trong 15…). */
  const tkNoDong = (l: { account?: string; accounts?: { payable?: string; tax?: string } }) => tkMd(l) ?? (l.account || AC?.stock || '');
  const tkCoDong = (l: { account?: string; accounts?: { payable?: string; tax?: string } }) => l.accounts?.payable || AC?.payable || '';
  const tkThueDong = (l: { account?: string; accounts?: { payable?: string; tax?: string } }) => l.accounts?.tax || AC?.vatIn || '';
  /** Đặt TK Có / thuế của dòng; chọn đúng TK gợi ý thì bỏ (để theo ACC41). */
  const datTk = (l: { lineKey: string; accounts?: { payable?: string; tax?: string } }, k: 'payable' | 'tax', c: string) => {
    const goiY = k === 'payable' ? AC?.payable : AC?.vatIn;
    const acc = { ...l.accounts, [k]: c && c !== goiY ? c : undefined };
    setLine(l.lineKey, { accounts: acc.payable || acc.tax ? acc : undefined });
  };
  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — THỨ TỰ CỘT bảng hàng: mặc định theo code (COT_MAC_DINH); người dùng kéo thả ở nút "Sắp xếp cột" — lưu riêng máy đó
  //   theo loại phiếu (localStorage). Cột # luôn đầu, cột nút dòng luôn cuối (đóng góp)
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — ô Chiết khấu như mẫu: Không chiết khấu (mặc định khi chưa có CK nào, ẩn hai cột CK) · Theo mặt hàng · Theo % hoá đơn · Theo số tiền trên tổng hoá đơn (đóng góp)
  const cachCk: 'khong' | 'dong' | 'pct' | 'amount' = v.discountMode?.mode ?? (ckDong || calc.lines.some((l) => l.lineType === 'buy' && (l.lineDiscount > 0 || (l.discountPct ?? 0) > 0 || (l.discountAmt ?? 0) > 0)) ? 'dong' : 'khong');
  const dongTrong = !readOnly && !isGiftDoc && (v.kind === 'order' || v.kind === 'receipt');
  const cotHien: Record<string, boolean> = { '#': true, chieu: v.kind === 'exchange', xuatvat: coCotXuatVat, loai: co('loai'), ma: true, ten: true, dvt: true, cn: co('cn'), kho: co('kho'), tonkho: co('tonkho'), km: co('km'), sl: true, ton: co('ton'), conlai: co('conlai'), theohd: co('theohd'),
    // [2026-12-11 08:00 AM kiennt] NT-MH-059 — cột Đơn giá theo hợp đồng: hiện khi phiếu (đơn đặt / phiếu nhập) tham chiếu hợp đồng, không thì ẩn; không ẩn tay (đóng góp)
    gia: true, giatheohd: co('giatheohd'), chenhhd: co('chenhhd') && Boolean(v.contractCode), giack: co('giack'), giagom: co('giagom'), sldat: co('sldat'), giahd: co('giahd'), giadon: co('giadon'), giahdon: co('giahdon'), ck: co('ck') && cachCk !== 'khong', ctkm: co('ctkm'), thue: co('thue'), tien: co('tien'), cpmua: co('cpmua'), gtnk: co('gtnk'), vat: co('vat'), gom: co('gom'), giasau: co('giasau'), gv: co('gv'), ct: isGiftDoc, lo: co('lo'), gc: co('gc'), xoa: true,
    // [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — cột TK trên lưới (như mẫu): luôn hiện, không ẩn được; kế toán sửa thẳng trên dòng (đóng góp)
    tkno: coCotTk, tkco: coCotTk, tkthue: coCotTk && !isGiftDoc };
  const cpPhieu = v.kind === 'receipt' && !v.id.startsWith('new-') ? chiPhiMuaTheoPhieu(data.docs).get(v.id) : undefined;
  const cpDong = cpPhieu?.dong ?? new Map<string, number>();
  const cpTong = cpPhieu?.tong ?? 0;
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — dòng ghi chú trên bảng hàng (chữ ở cột Tên hàng, không tính tiền); sau = dòng hàng đứng trước, trống / dòng đã xoá = cuối bảng (đóng góp)
  const dongGhiChu = (sau: string | undefined) => {
    const ds = (v.ghiChuDong ?? []).filter((g) => (sau === undefined ? !g.sau || !v.lines.some((l) => l.lineKey === g.sau) : g.sau === sau));
    if (!ds.length) return null;
    const nCot = cotTheoThuTu.filter((c) => cotHien[c]).reduce((n, c) => n + (c === 'ck' ? 2 : c === 'lo' ? (co('nsx') ? 3 : 2) : 1), 0);
    const truoc = cotTheoThuTu.filter((c) => cotHien[c]).indexOf('ten');
    const doi = (key: string, text: string | null) => set({ ghiChuDong: text === null ? (v.ghiChuDong ?? []).filter((g) => g.key !== key) : (v.ghiChuDong ?? []).map((g) => (g.key === key ? { ...g, text } : g)) });
    return ds.map((g) => <tr key={g.key} className="dong-ghi-chu">
      {truoc > 0 && <td colSpan={truoc} />}
      <td colSpan={Math.max(1, nCot - Math.max(0, truoc))}>{readOnly ? <i>{g.text}</i>
        : <span className="row" style={{ gap: 6, alignItems: 'center' }}><input className="input" value={g.text} placeholder="Nhập ghi chú…" autoFocus={!g.text} onChange={(e) => doi(g.key, e.target.value)} />
          <button type="button" className="ct-link" title="Xoá dòng ghi chú" onClick={() => doi(g.key, null)}>Xoá</button></span>}</td>
      <td />
    </tr>);
  };
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — mũi tên chép xuống trong ô (rê chuột vào ô thì hiện): chép giá trị ô này xuống mọi dòng hàng mua bên dưới (đóng góp)
  const chepNut = (l: { lineKey: string }, f: (x: PLine, d: PLine) => Partial<PLine>) => {
    if (readOnly || !l || !f || true) return null; // [2026-12-13 Nguyễn Văn Thủy] UXMH — thay bằng nút ▾ của dòng (menuDong) như mẫu (đóng góp)
    const i = v.lines.findIndex((d) => d.lineKey === l.lineKey);
    if (i < 0 || !v.lines.slice(i + 1).some((d) => d.lineType === 'buy' && d.sku)) return null;
    return <button type="button" className="o-chep" tabIndex={-1} title="Chép giá trị ô này xuống các dòng bên dưới"
      onClick={(e) => { e.stopPropagation(); setV((x) => { const k = x.lines.findIndex((d) => d.lineKey === l.lineKey); if (k < 0) return x; const goc = x.lines[k]!; return { ...x, lines: x.lines.map((d, j) => (j > k && d.lineType === 'buy' && d.sku ? { ...d, ...f(goc, d) } : d)) }; }); }}><ArrowDown size={12} /></button>;
  };
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — đơn giá mua gần nhất của từng mã (phiếu nhập đã ghi sổ mới nhất, giá chưa thuế theo ĐVT của dòng) cho hộp gợi ý mã (đóng góp)
  const giaGanNhatMap = (() => {
    const m = new Map<string, { ngay: string; gia: number }>();
    for (const d of data.docs) {
      if (d.kind !== 'receipt' || d.status !== 'approved') continue;
      for (const l of d.lines) if (l.sku && l.lineType === 'buy' && l.price > 0) { const c = m.get(l.sku); if (!c || d.docDate > c.ngay) m.set(l.sku, { ngay: d.docDate, gia: l.price }); }
    }
    return m;
  })();
  const giaGanNhat = (sku: string) => giaGanNhatMap.get(sku)?.gia;
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — nút ▾ ở góc ô Tên hàng (hiện khi rê / chọn dòng) như mẫu: sao chép dữ liệu cho các dòng dưới (kho, đơn giá, thuế, CK, TK),
  //   thêm dòng ngay bên dưới, thêm ghi chú ngay bên dưới (đóng góp)
  const menuDong = (l: { lineKey: string }) => readOnly ? null : <NutMenu className="o-dong" align="left" label={<ChevronDown size={12} />} title="Thao tác dòng" items={[
    { key: 'chep', label: 'Sao chép dữ liệu cho các dòng dưới', onClick: () => setV((x) => { const k = x.lines.findIndex((d) => d.lineKey === l.lineKey); if (k < 0) return x; const g = x.lines[k]!; setDirty(true);
      return { ...x, lines: x.lines.map((d, j) => (j > k && d.lineType === 'buy' && d.sku ? { ...d, warehouseCode: g.warehouseCode, price: g.price, taxCode: g.taxCode, discountPct: g.discountPct, discountAmt: undefined, account: g.account, accounts: g.accounts } : d)) }; }) },
    { key: 'dong', label: 'Thêm dòng ngay bên dưới', onClick: () => lineOps.blank(l.lineKey) },
    { key: 'gc', label: 'Thêm ghi chú ngay bên dưới', onClick: () => set({ ghiChuDong: [...(v.ghiChuDong ?? []), { key: newKey(), sau: l.lineKey, text: '' }] }) },
  ]} />;
  const thuTu = [...thuTuCot.filter((k) => COT_MAC_DINH.includes(k) && k !== '#' && k !== 'xoa'), ...COT_MAC_DINH.filter((k) => k !== '#' && k !== 'xoa' && !thuTuCot.includes(k))];
  // [2026-11-25 10:50 PM Nguyễn Văn Thủy] MH-KM — cột Mã CTKM luôn cuối bảng (người dùng chốt), kể cả khi đã kéo thả thứ tự cột (đóng góp)
  // [2026-12-11 08:00 AM kiennt] NT-MH-059 — Đơn giá theo hợp đồng luôn ngay sau Đơn giá (kể cả thứ tự cột đã kéo thả lưu ở máy) (đóng góp)
  const thuTuGia = thuTu.filter((k) => k !== 'ctkm' && k !== 'giatheohd' && k !== 'chenhhd').flatMap((k) => (k === 'gia' ? ['gia', 'giatheohd', 'chenhhd'] : [k]));
  const cotTheoThuTu = ['#', ...thuTuGia, 'ctkm', 'xoa'];
  /** Xếp các ô (tiêu đề / dòng) theo thứ tự cột đang dùng; ô false / null (cột không áp cho loại phiếu) bỏ qua. */
  const xepCot = (cells: [string, ReactNode][]) => cells.filter(([, n]) => n !== false && n !== null && n !== undefined)
    .sort((a, b) => cotTheoThuTu.indexOf(a[0]) - cotTheoThuTu.indexOf(b[0])).map(([k, n]) => <Fragment key={k}>{n}</Fragment>);
  /** Dòng Cộng: mỗi cột một ô (kẻ ô như thân bảng); cột số lượng / tiền ghi tổng, chữ "Cộng" ở ô Mã hàng, cột khác để trống. */
  // [2026-12-09 kiennt] NT-MH-054 — bỏ dòng chữ dài "Cộng — mua · KM người bán · KM NTD / quà · Tiền hàng − CK": tổng đặt đúng ô của cột (SL, CK, tiền, thuế) (đóng góp)
  const dongCong = (nhan: ReactNode) => {
    const ds = cotTheoThuTu.filter((k) => cotHien[k]);
    const slTong = tongTab.buy + tongTab.gs + tongTab.gc;
    const TONG: Record<string, ReactNode> = {
      sl: <span title={`Mua ${fmt(tongTab.buy)} · KM người bán ${fmt(tongTab.gs)} · KM NTD / quà ${fmt(tongTab.gc)}`}>{fmt(slTong)}</span>,
      tien: fmt(tongTab.beforeTax), cpmua: cpTong ? fmt(cpTong) : '', gtnk: fmt(tongTab.beforeTax + cpTong), vat: fmt(tongTab.tax), gom: <b>{fmt(tongTab.beforeTax + tongTab.tax)}</b>,
    };
    return <>{ds.map((k) => (k === 'ma' ? <td key={k}>{nhan}</td>
      : k === 'ck' ? <Fragment key={k}><td /><td className="num" title={`Tiền hàng ${fmt(tongTab.gross)} − chiết khấu`}>{tongTab.ck ? fmt(tongTab.ck) : ''}</td></Fragment>
      : k === 'lo' ? <Fragment key={k}><td />{co('nsx') && <td />}<td /></Fragment>
      : k in TONG ? <td key={k} className="num">{TONG[k]}</td> : <td key={k} />))}</>;
  };
  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — Chi nhánh nhận ở đầu đơn (chọn nhiều): đơn cũ chưa thiết lập thì suy từ chi nhánh nhận chính + các dòng (đóng góp)
  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — bỏ chọn hết chi nhánh nhận → danh sách rỗng, đơn nhận tại chi nhánh lập chứng từ (đóng góp)
  const nhanDs = !isOrder ? [v.branchCode] : v.receiveBranches?.length ? v.receiveBranches
    : [...new Set([v.deliveryBranch ?? '', ...v.lines.filter((l) => l.sku).map((l) => l.branchCode ?? '').filter(Boolean)])].filter(Boolean);
  const nhanMacDinh = isOrder ? nhanDs[0] || v.branchCode : v.branchCode;
  const branchOfLine = (l: PLine) => l.branchCode || nhanMacDinh;
  /** Tab chi nhánh nhận: chi nhánh đã chọn ở đầu đơn; chưa chọn thì một tab = nơi nhận mặc định. */
  // [2026-11-25 11:10 PM Nguyễn Văn Thủy] MH-NHAN — đơn mới chưa chọn chi nhánh nhận → phải chọn ở dưới mới mở bảng hàng; một chi nhánh thì không có tab Tất cả (đóng góp)
  // [2026-12-07 Nguyễn Văn Thủy] MH-NHAN — đơn chỉ MỘT chi nhánh nhận, mặc định = chi nhánh lập chứng từ (đóng góp)
  const chuaChonNhan = isOrder && !v.branchCode;
  const cnTabs = nhanDs.length ? nhanDs : chuaChonNhan ? [] : [nhanMacDinh];
  const cnTab = !isOrder ? '' : cnTabs.length > 1 ? '' : cnTabs[0] ?? '';
  /** Dòng mới thêm ở tab chi nhánh → thuộc chi nhánh đó (chi nhánh nhận chính thì để trống như cũ). */
  const cnMoi = (): Partial<PLine> => (cnTab && cnTab !== nhanMacDinh ? { branchCode: cnTab } : {});
  // [2026-11-25 11:05 PM Nguyễn Văn Thủy] MH-NHAN — đang ở tab chi nhánh: mọi dòng MỚI (thêm bằng bất kỳ nút nào) thuộc chi nhánh của tab + kho gợi ý của
  // chi nhánh đó; quà tự áp giữ chi nhánh của hàng mua (đóng góp)
  const dongDaCo = useRef<Set<string> | null>(null);
  useEffect(() => {
    const cu = dongDaCo.current;
    dongDaCo.current = new Set(v.lines.map((l) => l.lineKey));
    if (!cu || !isOrder || readOnly || !cnTab || cnTab === nhanMacDinh) return;
    const moi = new Set(v.lines.filter((l) => !cu.has(l.lineKey) && !l.autoGift && !l.branchCode).map((l) => l.lineKey));
    if (!moi.size) return;
    const kho = khoGoiY(cnTab) || undefined;
    setV((x) => ({ ...x, lines: x.lines.map((l) => (moi.has(l.lineKey) && !l.branchCode ? { ...l, branchCode: cnTab, warehouseCode: kho } : l)) }));
  }, [v.lines]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Chi nhánh thêm được làm nơi nhận: chi nhánh lập chứng từ và mọi chi nhánh con (đệ quy), chưa có tab. */
  const cnThemDuoc = (() => { const i = cay.list.findIndex((u) => u.code === v.branchCode); const ds = [v.branchCode]; if (i >= 0) for (let j = i + 1; j < cay.list.length && cay.list[j]!.depth > cay.list[i]!.depth; j++) ds.push(cay.list[j]!.code); return ds.filter((c) => c && !cnTabs.includes(c)); })();
  /** [2026-11-25 11:35 PM Nguyễn Văn Thủy] MH-NHAN — dòng Cộng của tab chi nhánh: chỉ các dòng của chi nhánh đó (đóng góp) */
  const tongTab = (() => {
    const ls = cnTab && cnTabs.length > 1 ? calc.lines.filter((l) => (l.branchCode || nhanMacDinh) === cnTab) : null;
    if (!ls) return { gross: calc.gross, ck: calc.lineDiscount + calc.orderDiscount, beforeTax: calc.beforeTax, tax: calc.tax, buy: calc.buyQty, gs: calc.giftSellerQty, gc: calc.giftConsumerQty };
    const t = (f: (l: (typeof calc.lines)[number]) => number) => ls!.reduce((a, l) => a + f(l), 0);
    return { gross: t((l) => l.gross), ck: t((l) => l.lineDiscount + l.orderDiscount), beforeTax: t((l) => l.beforeTax), tax: t((l) => l.tax),
      buy: t((l) => (l.lineType === 'buy' ? l.qty : 0)), gs: t((l) => (l.lineType === 'gift_seller' ? l.qty : 0)), gc: t((l) => (l.lineType === 'gift_consumer' ? l.qty : 0)) };
  })();
  /** Bỏ một chi nhánh nhận (tab): dòng của chi nhánh đó về nơi nhận chính — hỏi trước khi còn dòng hàng. */
  // [2026-11-25 11:45 PM Nguyễn Văn Thủy] MH-NHAN — đặt lại danh sách chi nhánh nhận (tab): chi nhánh bị bỏ thì bỏ HẲN cả dòng hàng của nó (hỏi trước);
  // bỏ hết → đơn về bước chọn chi nhánh nhận (đóng góp)
  const datNhan = (ds: string[]) => {
    if (isOrder) {
      const c = ds[0] || v.branchCode;
      set({ receiveBranches: c !== v.branchCode ? [c] : undefined, deliveryBranch: c !== v.branchCode ? c : undefined, deliveryWarehouses: undefined, deliveryWarehouse: cay.khoMacDinh(c) || undefined,
        lines: v.lines.map((l) => ({ ...l, branchCode: undefined, warehouseCode: undefined })) });
      setTabCn('');
      return;
    }
    const bo = cnTabs.filter((c) => !ds.includes(c));
    const xoa = v.lines.filter((l) => bo.includes(branchOfLine(l)));
    const coHang = xoa.filter((l) => l.sku);
    if (coHang.length && !window.confirm(`Bỏ chi nhánh nhận ${bo.join(', ')} — xoá luôn ${coHang.length} dòng hàng của ${bo.length > 1 ? 'các chi nhánh này' : 'chi nhánh này'}?`)) return;
    const cl = v.lines.filter((l) => !bo.includes(branchOfLine(l))).map((l) => ({ l, b: branchOfLine(l) }));
    if (!ds.length) { set({ receiveBranches: undefined, deliveryBranch: undefined, deliveryWarehouses: undefined, deliveryWarehouse: undefined, lines: cl.map((x) => x.l) }); setTabCn(''); return; }
    const chinh = ds[0]!;
    set({ receiveBranches: ds, deliveryBranch: chinh !== v.branchCode ? chinh : undefined, deliveryWarehouses: undefined, deliveryWarehouse: undefined,
      lines: cl.map(({ l, b }) => ({ ...l, branchCode: b !== chinh ? b : undefined })) });
    const moi = ds.find((c) => !cnTabs.includes(c));
    if (moi) setTabCn(moi); else if (bo.includes(tabCn)) setTabCn('');
  };
  const boCn = (b: string) => datNhan(cnTabs.filter((x) => x !== b));
  // Kho chọn được ở dòng: đơn đặt = kho của chi nhánh và mọi chi nhánh con (chọn kho chi nhánh con → dòng giao về chi nhánh đó); phiếu kho = kho của chi nhánh phiếu.
  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — cột Tồn theo phân kho của dòng, tách phần Z (chờ / không hoá đơn) theo cờ dòng sổ kho (đóng góp)
  const tonSkus = useMemo(() => [...new Set(v.lines.map((l) => l.sku).filter(Boolean))].sort().join(','), [v.lines]);
  const tonQ = useQuery({ queryKey: ['mua-hang', 'ton-hoa-don', v.docDate, tonSkus], enabled: !isOrder && Boolean(tonSkus && v.docDate), staleTime: 30_000,
    queryFn: () => api.get<{ sku: string; warehouseCode: string; ton: number; tonZ: number }[]>('/api/v1/purchase/ton-hoa-don', { date: v.docDate, skus: tonSkus }) });
  // [2026-12-13 Nguyễn Văn Thủy] MH — tồn sau khi ghi sổ (kho của chi nhánh phiếu, ĐVT gốc): hiện ngay ở cột Tồn khi sửa, đỏ nếu âm (đóng góp)
  const tsgKey = JSON.stringify([v.id, v.kind, v.branchCode, v.docDate, v.warehouseCode, v.lines.filter((l) => l.sku).map((l) => [l.sku, l.unit, l.qty, l.warehouseCode ?? '', l.dir ?? ''])]);
  const tsgQ = useQuery({ queryKey: ['mua-hang', 'ton-sau-ghi', tsgKey], enabled: showKho && v.status !== 'cancelled' && v.status !== 'approved' && v.lines.some((l) => l.sku), staleTime: 10_000,
    queryFn: () => purchaseApi.tonSauGhi({ ...v, id: v.id.startsWith('new-') ? undefined : v.id } as PDoc) });
  const tonCua = (sku: string, wh: string) => {
    const rs = (tonQ.data ?? []).filter((x) => x.sku === sku && (x.warehouseCode === wh || (!x.warehouseCode && wh === defaultWh)));
    return tonQ.data ? { ton: rs.reduce((s, x) => s + x.ton, 0), tonZ: rs.reduce((s, x) => s + x.tonZ, 0) } : undefined;
  };
  const khoDong = (() => { if (!isOrder) return cay.whOf(v.branchCode).map((w) => ({ ...w, branchCode: v.branchCode })); const i = cay.list.findIndex((u) => u.code === v.branchCode); const ds = [v.branchCode]; if (i >= 0) for (let j = i + 1; j < cay.list.length && cay.list[j]!.depth > cay.list[i]!.depth; j++) ds.push(cay.list[j]!.code); return ds.flatMap((b) => cay.whOf(b).map((w) => ({ ...w, branchCode: b }))); })();
  const refReceipt = receipts.find((r) => (v.refIds ?? []).includes(r.id));
  // Đơn đặt: dòng chưa có phân kho → điền kho gợi ý theo chi nhánh nhận của dòng (phân kho lưu ở từng dòng).
  useEffect(() => {
    if (true as boolean) return; // đơn một chi nhánh nhận: không phân kho từng dòng
    if (!isOrder || readOnly || !cay.ready || tatTuDien.current) return;
    const doi = new Map<string, string>();
    for (const l of v.lines) if (l.sku && !l.warehouseCode) { const c = khoGoiY(l.branchCode || nhanMacDinh); if (c) doi.set(l.lineKey, c); }
    if (doi.size) setV((x) => ({ ...x, lines: x.lines.map((l) => (doi.has(l.lineKey) && !l.warehouseCode ? { ...l, warehouseCode: doi.get(l.lineKey) } : l)) }));
  }, [v.lines, isOrder, readOnly, cay.ready, v.deliveryWarehouse, v.deliveryWarehouses, nhanMacDinh]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Mẫu gửi NCC: mỗi chi nhánh nhận một mẫu — dòng của chi nhánh đó, kho giao của chi nhánh đó, tiền tính trên các dòng đó. */
  const mauParts = (): MauNccPart[] => {
    const base = mauInfo();
    const bs = deliveryBranches(v);
    if (bs.length <= 1) return [{ key: bs[0] ?? v.branchCode, label: `${bs[0] ?? v.branchCode} · ${names.branchName(bs[0] ?? v.branchCode)}`, doc: v, info: base }];
    const gross = (ls: PLine[]) => ls.filter((l) => l.lineType === 'buy').reduce((t, l) => t + l.price * l.qty, 0);
    const tong = gross(v.lines);
    return bs.map((b) => {
      const ls = v.lines.filter((l) => deliveryBranchOf(v, l) === b);
      const khos = [...new Set([...ls.map((l) => l.warehouseCode ?? ''), ...khoGiao.filter((c) => cay.khoChu(c) === b)].filter(Boolean))];
      if (!khos.length && cay.khoMacDinh(b)) khos.push(cay.khoMacDinh(b));
      const od = v.orderDiscount?.amount && tong ? { ...v.orderDiscount, amount: Math.round((v.orderDiscount.amount * gross(ls)) / tong) } : v.orderDiscount;
      return { key: b, label: `${b} · ${names.branchName(b)}`, doc: { ...v, lines: ls, orderDiscount: od, budget: undefined }, info: { ...base, branchName: names.branchName(b), warehouse: khos.map((c) => `${cay.khoTen(c) || c} (${c})`).join(', ') || names.branchName(b), nhan: benNhan(b, khos) } };
    });
  };
  /** Tình trạng một mã của đơn: tính cả phiếu nhập chờ duyệt (nháp) — nhận vượt / thiếu sau khi các phiếu chờ duyệt được duyệt. */
  const ttRecon = (x: ReturnType<typeof orderReconcile>[number]) => {
    if (x.state === 'ngoai_don') return <span className="mh-bad">giao ngoài đơn</span>;
    if (x.state === 'doi_ma') return <span className="mh-bad">đổi mã → {x.swappedTo.join(', ')}</span>;
    const sau = Math.round((x.received + x.pending - x.ordered) * 10000) / 10000;
    const cho = x.pending ? `chờ duyệt ${sl(x.pending)} · ` : '';
    if (sau > 0) return <span className="mh-bad">{cho}thừa {sl(sau)}</span>;
    if (sau < 0) return <span className="mh-warn">{cho}thiếu {sl(-sau)}</span>;
    return x.pending ? <span className="muted">chờ duyệt {sl(x.pending)} — đủ khi duyệt</span> : 'đủ';
  };
  /** Tình trạng cả phần của một chi nhánh nhận: đủ (phiếu đã duyệt) / chờ duyệt phiếu nhập / còn thiếu / lệch. */
  const ttNhom = (rc: ReturnType<typeof orderReconcile>, giftShort: number, badge = false) => {
    const [t, c] = rc.some((x) => x.state === 'ngoai_don' || x.state === 'doi_ma' || x.received + x.pending > x.ordered + 1e-6) ? ['có lệch (thừa / ngoài đơn)', 'bad']
      : rc.every((x) => x.received >= x.ordered - 1e-6) ? (giftShort > 0 ? ['thiếu quà', 'warn'] : ['đã nhận đủ', 'ok'])
      : rc.every((x) => x.received + x.pending >= x.ordered - 1e-6) ? ['chờ duyệt phiếu nhập', 'info'] : ['còn thiếu', 'warn'];
    return badge ? <span className={`badge badge-${c}`}>{t[0]!.toUpperCase() + t.slice(1)}</span> : <span className={c === 'ok' ? 'mh-ok' : c === 'bad' ? 'mh-bad' : c === 'info' ? 'muted' : 'mh-warn'}>{t}</span>;
  };

  // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — khối Tổng tiền: phiếu có bảng hàng đặt ngay dưới bảng (góc phải) cho Trợ lý đỡ dài; phiếu tiền / chi phí vẫn ở Trợ lý (đóng góp)
  const tongTien = (
  <div className="mh-panel">
    <h4>Tổng tiền</h4>
    <div className="mh-kv">
      {isGoods && !isGiftDoc ? <>
        <span>Tiền hàng</span><span>{vnd(calc.gross)}</span>
        <span>Chiết khấu dòng</span><span>− {vnd(calc.lineDiscount)}</span>
        <span>Chiết khấu trên đơn</span><span>− {vnd(calc.orderDiscount)}</span>
        <span>Tiền trước thuế</span><span>{vnd(calc.beforeTax)}</span>
        {(() => {
          const by = new Map<string, number>();
          for (const l of calc.lines) if (l.tax) by.set(l.taxCode, (by.get(l.taxCode) ?? 0) + l.tax);
          return by.size > 1 ? [...by].map(([k, t]) => <Fragment key={k}><span>Thuế GTGT {TAX_LABEL[k] ?? k}</span><span>{vnd(t)}</span></Fragment>)
            : <><span>Thuế GTGT{by.size ? ` ${TAX_LABEL[[...by.keys()][0]!] ?? ''}` : ''}</span><span>{vnd(calc.tax)}</span></>;
        })()}
        {calc.exchange && <><span>Trả đi / nhận về</span><span>{vnd(calc.exchange.outBeforeTax + calc.exchange.outTax)} / {vnd(calc.exchange.inBeforeTax + calc.exchange.inTax)}</span></>}
        <span className="total">{v.kind === 'exchange' ? 'Chênh lệch' : v.kind === 'return' ? (v.settle === 'refund' ? 'Thu tiền' : 'Giảm công nợ') : 'Phải trả NCC'}</span><span className="total">{vnd(calc.payable)}</span>
        {calc.dueDate && <><span>Hạn thanh toán</span><span>{dmy(calc.dueDate)}</span></>}
        {calc.ckttExpected ? <><span>CKTT nếu trả đúng hạn</span><span className="mh-ok">{vnd(calc.ckttExpected)}</span></> : null}
        {(a?.prepayment ?? 0) > 0 && <><span>Đã ứng trước</span><span>− {vnd(a!.prepayment)}</span></>}
      </> : isGiftDoc ? <><span className="total">Giá trị quà</span><span className="total">{vnd(v.lines.reduce((s, l) => s + l.qty * l.price, 0))}</span></>
        : v.kind === 'cost' ? <><span>Tiền hàng</span><span>{vnd(calc.beforeTax)}</span><span>Thuế GTGT</span><span>{vnd(calc.tax)}</span><span className="total">Tổng tiền thanh toán</span><span className="total">{vnd(calc.payable)}</span></>
        : v.kind === 'rebate' ? <><span>Trước thuế</span><span>{vnd(v.amount)}</span><span>Thuế GTGT</span><span>{vnd(amountTax(v))}</span><span className="total">Giảm công nợ NCC</span><span className="total">{vnd((v.amount ?? 0) + amountTax(v))}</span></>
        : <><span className="total">Số tiền</span><span className="total">{vnd((v.amount ?? 0) + (v.ckttAmount ?? 0))}</span>{v.ckttAmount ? <><span>trong đó CKTT</span><span>{vnd(v.ckttAmount)}</span></> : null}</>}
    </div>
  </div>
  );

  // [2026-12-16 Nguyễn Văn Thủy] TROLY — Trợ lý 2 thẻ: Kiểm tra phiếu · Cảnh báo nâng cao (khai trương, trưng bày, chính sách chưa vào phiếu, sắp hết hạn…) (đóng góp)
  const [tlThe, setTlThe] = useState<'kt' | 'nc'>('kt');
  const nangCao = useMemo(() => ((v.kind === 'order' || v.kind === 'receipt') && !isGiftDoc ? mucNangCao({ policies: data.policies, partnerCode: v.partnerCode, branchCode: v.branchCode, date: ngayCT(v), contractCode: v.contractCode, daAp: board.map((b) => b.policy), coHopDong: hds.some((c) => c.status === 'active') }) : []),
    [v.kind, v.partnerCode, v.branchCode, v.docDate, v.contractCode, isGiftDoc, data.policies, board, hds]); // eslint-disable-line react-hooks/exhaustive-deps
  const soTroLy = checksXem.length + nangCao.length;
  // [2026-12-16 Nguyễn Văn Thủy] TROLY — phiếu nằm ở thẻ đang chạy ngầm (đã chuyển sang thẻ khác) thì gỡ tab Trợ lý khỏi mép phải (đóng góp)
  const gocSheet = useRef<HTMLDivElement>(null);
  const [khuat, setKhuat] = useState(false);
  useEffect(() => { const el = gocSheet.current; if (!el || typeof ResizeObserver === 'undefined') return undefined; const xem = () => setKhuat(el.getClientRects().length === 0); xem(); const ro = new ResizeObserver(xem); ro.observe(el); return () => ro.disconnect(); }, []);
  const choTroLy = useOGanThem(dock.minimized || khuat ? null : { id: idTroLy, nhan: 'Trợ lý thông minh',
    huy: soTroLy ? { text: String(soTroLy), tone: blocking.length ? 'bad' : checksXem.some((c) => c.level === 'warn') ? 'warn' : 'info' } : null });
  /** Nút ẩn / hiện, sắp xếp cột của bảng hàng — dùng cả lúc sửa (thanh công cụ bảng) lẫn lúc xem. */
  const nutCot = (
    <span style={{ position: 'relative' }}>
      <button type="button" className="btn btn-sm ct-link" data-view-ok onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMoCot(moCot ? null : { top: r.bottom + 4, right: window.innerWidth - r.right }); }} title="Ẩn / hiện, sắp xếp cột của bảng hàng (nhớ theo máy)" aria-label="Cột của bảng"><Settings2 size={14} />{anCot.length ? ` ${COT_TUY.filter((c) => c[2] && anCot.includes(c[0])).length} ẩn` : ''}</button>
      {moCot && <div className="mh-cot-pop" style={{ top: moCot.top, right: moCot.right }} onMouseLeave={() => setMoCot(null)}>
        {COT_TUY.filter((c) => c[2]).map(([k, l]) => <label key={k}><input type="checkbox" checked={hien(k)} onChange={() => doiCot(k)} /> {l}</label>)}
        {coHang && <label title="Cột Mã hàng / Tên hàng hiện theo NCC — chỉ là cách xem, không đổi mã hàng"><input type="checkbox" checked={v.tenHienThi === 'ncc'} onChange={(e) => set({ tenHienThi: e.target.checked ? 'ncc' : undefined })} /> Mã, tên hàng theo NCC</label>}
        <div className="row" style={{ gap: 6, marginTop: 6 }}>
          <button type="button" className="btn btn-xs" onClick={() => { setMoCot(null); setXepMo(true); }}>Sắp xếp cột…</button>
          {xuatDuoc && v.lines.some((l) => l.sku) && <button type="button" className="btn btn-xs" onClick={() => { setMoCot(null); void xuatDongHang(`${v.docNo || KIND_LABEL[v.kind]}-hang-hoa.xlsx`, calc.lines, priceLabel, showKho ? v.warehouseCode || defaultWh : ''); }} title="Xuất dòng hàng ra Excel — đúng bộ cột của mẫu nhập">Xuất Excel</button>}
          {anCot.length > 0 && <button type="button" className="btn btn-xs" onClick={() => { setAnCot([]); try { localStorage.setItem(`mh.cot-an.${value.kind}`, '[]'); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ máy — chỉ không nhớ cột */ } baoDoiCot(); }}>Hiện tất cả</button>}
        </div>
      </div>}
    </span>
  );
  return (
    <KhungChungTuVo sheetRef={gocSheet} lop="mh-sheet toan-trang" minimized={dock.minimized} onMaskDown={thoat}
      onDoubleClick={viewing && !frozen ? (e) => { if (!(e.target as HTMLElement).closest('button, a, .tab, .tabs')) setViewing(false); } : undefined}
      headRef={(el) => { dock.headRef.current = el; }}
      tieuDe={<>
          <h2>{v.kind === 'cost' ? (v.purchaseCost ? 'Chi phí mua hàng' : 'Mua hàng') : khongQuaKho ? `Chứng từ mua ${(mdPhieu?.name.replace(/^mua\s+/i, '') ?? 'dịch vụ').toLowerCase()}` : KIND_LABEL[v.kind]} {v.docNo || '(mới)'} {stored?.adjust ? <span className="badge badge-warn" title="Phiếu đã ghi sổ đang sửa; sổ còn theo bản đã duyệt">Đang điều chỉnh</span>
            : v.status === 'cancelled' && stored?.adjustedBy?.posted ? <span className="badge badge-warn" title={`Đã đảo bút toán — điều chỉnh bởi phiếu ${stored.adjustedBy.docNo}`}>Đã được điều chỉnh</span>
            : v.status === 'approved' && stored?.adjustedBy ? <span className="badge badge-warn" title={`Phiếu điều chỉnh ${stored.adjustedBy.docNo} còn nháp — phiếu này vẫn ghi sổ`}>Đang điều chỉnh</span>
            : <span className={`badge ${statusBadge(v.status)}`}>{v.kind === 'order' && v.status === 'approved' ? 'Đã duyệt' : STATUS_LABEL[v.status]}</span>}
            {dcTruoc && <span className="badge badge-info" style={{ marginLeft: 6 }} title={`Phiếu điều chỉnh cho ${dcTruoc.docNo}; phiếu gốc ${dcTruoc.rootDocNo || dcTruoc.docNo}`}>Điều chỉnh cho {dcTruoc.docNo}</span>}{(() => { const x = v.kind === 'order' && !v.id.startsWith('new-') ? nhapMuaCuaDon(v, data.docs) : null; return x && x.state !== 'chua' ? <span className={`badge ${x.cls}`} style={{ marginLeft: 6 }} title={`Phiếu nhập: ${x.docNos.join(', ')}`}>{x.text}</span> : null; })()}{v.override && <span className="badge badge-warn" style={{ marginLeft: 6 }}>Duyệt ngoại lệ: {v.override.by}</span>}{/* [2026-12-13 Nguyễn Văn Thủy] UXMH — bỏ nhãn Nhập ngoài đơn ở tiêu đề: đơn đặt không bắt buộc, nhãn gây rối (đóng góp) */}{dirty && !readOnly && <span className="badge badge-gray" style={{ marginLeft: 6 }}>chưa ghi</span>}{viewing && !frozen && <span className="badge badge-info" style={{ marginLeft: 6 }}>Chế độ xem — bấm Sửa để chỉnh sửa</span>}</h2>
          {/* [2026-11-11 12:00 AM Nguyễn Văn Thủy] tổng tiền chữ lớn ở đầu phiếu như các form chứng từ khác (đóng góp) */}
          {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — bỏ nút Xem hoá đơn gốc ở tiêu đề: bấm số hoá đơn ở ô Tham chiếu là mở (đóng góp) */}
          {xemHdGoc && <KhungHoaDonGoc id={xemHdGoc} onClose={() => setXemHdGoc(null)} />}
          {xemTepHd && <XemTep file={xemTepHd as unknown as Attachment} onClose={() => setXemTepHd(null)} />}
          <span className="ct-total"><small>{v.kind === 'exchange' ? 'Chênh lệch' : v.kind === 'return' ? (v.settle === 'refund' ? 'Thu tiền' : 'Giảm công nợ') : 'Tổng tiền thanh toán'}</small><b>{vnd(tongPhieu)}</b></span>
          {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — hàng tiêu đề như mẫu: ô loại (Mục đích mua) và ô hợp đồng mua hàng (đóng góp) */}
          {v.kind === 'receipt' && <select className="select input cx-loai" value={v.purposeCode ?? 'MUA-HH'} disabled={readOnly || (v.status !== 'draft' && Boolean(stored))}
            title={readOnly ? 'Phiếu đã ghi sổ: không đổi' : 'Mục đích mua — quyết tài khoản ngầm định, nhập kho / khai thẻ / chi phí'}
            onChange={(e) => { const c = e.target.value; set({ purposeCode: c === 'MUA-HH' ? undefined : c, cachGhiTang: undefined, lines: v.lines.map((l) => ({ ...l, account: undefined, assetCodes: undefined })) }); }}>
            {!mdMua.some((m) => m.code === (v.purposeCode ?? 'MUA-HH')) && <option value={v.purposeCode ?? 'MUA-HH'}>{(v.purposeCode ?? 'MUA-HH') === 'MUA-HH' ? 'Mua hàng hoá nhập kho' : v.purposeCode}</option>}
            {mdMua.map((m) => <option key={m.code} value={m.code}>{m.code === 'MUA-HH' ? 'Mua hàng hoá nhập kho' : m.name}</option>)}
          </select>}
          {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — tiêu đề hiện rõ chi nhánh lập chứng từ (đổi ở thẻ Chi nhánh, kho); hợp đồng, đơn đặt ở thẻ riêng (đóng góp) */}
          {!v.branchCode && !readOnly && <button type="button" className="cx-chi-nhanh" style={{ borderColor: 'var(--bad, #c0392b)', color: 'var(--bad, #c0392b)' }} data-view-ok onClick={() => { setDauTab('quan-tri'); if (tab === 'hoa-don' || tab === 'chi') setTab('hang'); }} title="Chứng từ chưa có chi nhánh — bấm để chọn">Chọn chi nhánh</button>}
          {v.branchCode && <button type="button" className="cx-chi-nhanh" data-view-ok onClick={() => { setDauTab('quan-tri'); if (tab === 'hoa-don' || tab === 'chi') setTab('hang'); }} title="Chi nhánh lập chứng từ — đổi ở thẻ Chi nhánh, kho"><span className="muted">Chi nhánh</span> <b>{v.branchCode}</b> {names.branchName(v.branchCode)}</button>}
          <span className="cx-gian" />
          <ChungTuNutDau onHelp={() => setHelp(true)} dock={dock} onClose={thoat} />
      </>}
      tuyChon={<>
        {/* [2026-12-07 Nguyễn Văn Thủy] VD bước 8 — dải 3 lựa chọn đầu chứng từ: mục đích · thanh toán · hoá đơn; chọn xong phiếu sinh chứng từ con (docs/nghiep-vu/42) (đóng góp) */}
        {/* [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước E — phiếu trả lại hàng mua: Giảm trừ công nợ / Thu tiền (NCC trả tiền → phiếu thu khi ghi sổ) (đóng góp) */}
        {v.kind === 'return' && (
          <div className="ct-chon">
            <span className="ct-chon-o" title="Giảm trừ công nợ: trừ vào số còn nợ NCC (phiếu nhập gốc trước). Thu tiền: NCC trả lại tiền — ghi sổ là phần mềm lập phiếu thu / báo có"><b>Xử lý</b>
              <label className="ct-radio"><input type="radio" checked={v.settle !== 'refund'} disabled={readOnly} title={readOnly ? 'Phiếu đã duyệt: không đổi' : undefined} onChange={() => set({ settle: undefined })} /> Giảm trừ công nợ</label>
              <label className="ct-radio"><input type="radio" checked={v.settle === 'refund'} disabled={readOnly} title={readOnly ? 'Phiếu đã duyệt: không đổi' : undefined} onChange={() => set({ settle: 'refund', method: v.method ?? 'cash' })} /> Thu tiền</label>
            </span>
          </div>
        )}
        {(v.kind === 'receipt' || v.kind === 'cost') && (() => {
          const khoa = readOnly ? 'Phiếu đã duyệt: không đổi' : undefined;
          // [2026-12-07 Nguyễn Văn Thủy] HÌNH THỨC MUA (thay ô Mục đích, theo mẫu): Mua hàng nhập kho · Mua hàng không qua kho · Mua dịch vụ, chi phí.
          //   Tính chất hàng (hàng hoá, vật tư, CCDC) theo danh mục mặt hàng; TK hạch toán ở từng dòng; xuất dùng / ghi tăng / phân bổ ở nghiệp vụ sau.
          //   Đổi hình thức chỉ khi chứng từ chưa lưu (bút toán khác nhau) (đóng góp)
          // [2026-12-08 11:40 AM Nguyễn Văn Thủy] MH — bỏ "Hình thức mua" (không qua kho / dịch vụ chi phí): mọi chứng từ mua là NHẬP KHO; chọn MỤC ĐÍCH MUA
          //   (hàng hoá, CCDC, TSCĐ, dịch vụ, chi phí…) — áp cho mọi dòng, sửa được từng dòng ở cột Mục đích. Dùng ngay thì lập phiếu xuất kho từ phiếu này (đóng góp)
          const laChiPhiMua = v.kind === 'cost';
          const mdDau = v.purposeCode ?? 'MUA-HH';
          const doiMd = (c: string) => set({ purposeCode: c === 'MUA-HH' ? undefined : c, cachGhiTang: undefined, lines: v.lines.map((l) => ({ ...l, account: undefined, assetCodes: undefined })) });
          // [2026-12-09 kiennt] NT-MH-053 — đổi cách ghi tăng: TK Nợ dòng về gợi ý của cách mới; dòng đã khai thẻ thì hỏi rồi bỏ thẻ khỏi dòng (thẻ giữ ở phân hệ) (đóng góp)
          const doiCach = (cho: boolean) => {
            const coThe = v.lines.some((l) => (l.assetCodes ?? []).length);
            if (cho && coThe && !window.confirm('Chờ ghi tăng thì thẻ lập sau ở phân hệ Tài sản. Bỏ các thẻ đã khai khỏi dòng (thẻ vẫn giữ ở phân hệ)?')) return;
            set({ cachGhiTang: cho ? 'cho' : undefined, lines: v.lines.map((l) => ({ ...l, account: undefined, ...(cho ? { assetCodes: undefined } : {}) })) });
          };
          return (
            <div className="ct-chon">
              {laChiPhiMua ? <span className="ct-chon-o"><b>{v.purchaseCost ? 'Chi phí mua hàng' : 'Chứng từ mua cũ (không qua kho)'}</b></span>
                : <span className="ct-chon-o cx-an" title="Mua để làm gì — gợi ý tài khoản ngầm định (ACC41). Nhóm nhập kho: bắt buộc phân kho, theo dõi tồn. Nhóm không qua kho, dịch vụ: không phân kho, Nợ TK theo mục đích (sửa được ở thẻ Hạch toán)"><b>Mục đích mua</b>
                <select className="select input" value={mdDau} disabled={readOnly || (v.status !== 'draft' && Boolean(stored))} title={readOnly ? khoa : v.status !== 'draft' && stored ? 'Phiếu đã ghi — đổi mục đích là đổi hạch toán' : 'Chọn một lần cho cả phiếu'} onChange={(e) => doiMd(e.target.value)}>
                  {/* [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH — mục đích mua = các mục đích ĐANG DÙNG ở ACC41 (một danh sách phẳng, ít mục: Hàng hoá · CCDC · TSCĐ · Chi phí);
                      thêm mục đích ở ACC41 là có ở đây, kiểu của mục đích quyết luồng (nhập kho / khai thẻ / chi phí); TK sửa trên dòng (đóng góp) */}
                  {!mdMua.some((m) => m.code === mdDau) && <option value={mdDau}>{mdDau === 'MUA-HH' ? 'Hàng hoá' : mdDau}</option>}
                  {mdMua.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}
                </select>
              </span>}
              {!laChiPhiMua && loaiThe && <span className="ct-chon-o" title={`Ghi tăng ngay: Nợ TK của mục đích, khai thẻ trên từng dòng, khai đủ thẻ mới duyệt. Chờ ghi tăng: Nợ ${tkCho ?? '2411'} (chờ ghi tăng), không khai thẻ trên phiếu — người quản lý tài sản lập thẻ sau ở phân hệ Tài sản (Lập thẻ từ chứng từ), mỗi thẻ ghi Nợ TK nguyên giá / Có ${tkCho ?? '2411'}`}><b>Cách ghi tăng</b>
                <label className="ct-radio"><input type="radio" checked={!choGhiTang} disabled={readOnly || (v.status !== 'draft' && Boolean(stored))} title={khoa} onChange={() => doiCach(false)} /> Ghi tăng ngay</label>
                <label className="ct-radio"><input type="radio" checked={choGhiTang} disabled={readOnly || (v.status !== 'draft' && Boolean(stored))} title={khoa} onChange={() => doiCach(true)} /> Chờ ghi tăng</label>
              </span>}
              <span className="ct-chon-o" title="Thanh toán ngay: ghi sổ phiếu nhập là phần mềm tự lập và ghi sổ phiếu chi / uỷ nhiệm chi (Nợ 331 / Có 111, 112) đúng số còn nợ — xem thẻ chứng từ con bên dưới"><b>Thanh toán</b>
                {/* [2026-12-09 08:30 AM Nguyễn Văn Thủy] MH — lỗi 08/12: phiếu đã ghi sổ hiện TÌNH TRẠNG thanh toán theo sổ công nợ (đã trả bằng phiếu chi / UNC nào),
                    không hiện lựa chọn "Chưa thanh toán / Thanh toán ngay" lúc lập (gây hiểu là phiếu chưa được trả) (đóng góp) */}
                {v.status === 'approved' && congNo.data ? (() => {
                  const con = Math.max(0, Math.round(congNo.data.remaining));
                  return <span className={`badge ${con <= 0 ? 'badge-ok' : congNo.data.settled > 0 ? 'badge-warn' : 'badge-gray'}`} title={congNo.data.allocs.length ? `Đã trả: ${congNo.data.allocs.map((x) => `${x.docNo} ${vnd(x.amount)} (${dmy(x.date)})`).join('; ')}` : 'Chưa có chứng từ trả tiền đối trừ vào phiếu này'}>
                    {con <= 0 ? 'Đã thanh toán' : congNo.data.settled > 0 ? `Đã trả một phần — còn ${vnd(con)}` : 'Chưa thanh toán'}{v.payNow ? ' (trả ngay khi ghi sổ)' : ''}</span>;
                })() : <>
                <label className="ct-radio"><input type="radio" checked={!v.payNow} disabled={readOnly} title={khoa} onChange={() => set({ payNow: undefined })} /> Chưa thanh toán</label>
                <label className="ct-radio"><input type="radio" checked={Boolean(v.payNow)} disabled={readOnly} title={khoa} onChange={() => set({ payNow: { method: 'cash' } })} /> Thanh toán ngay</label></>}
                {v.payNow && <select className="select input" value={v.payNow.method} disabled={readOnly} title={khoa ?? 'Hình thức thanh toán'} onChange={(e) => { set({ payNow: { method: e.target.value as 'bank' | 'cash' } }); setTab('chi'); }}>
                  <option value="cash">Tiền mặt</option><option value="bank">Uỷ nhiệm chi</option></select>}
              </span>
              {<span className="ct-chon-o" title={'Nhận kèm hoá đơn: số hoá đơn ghi ở thẻ Hoá đơn, số phiếu dải chính.\nNhận hoá đơn sau: phiếu mang số đuôi Z tới khi đánh dấu Đã nhận hoá đơn (số phiếu cấp lại, chạy nối tiếp dải chính).\nKèm bảng kê: tương đương có hoá đơn, không theo dõi hoá đơn — phải đính kèm tệp bảng kê mới duyệt.\nZ — không hoá đơn: số phiếu đuôi Z (dải riêng, đồng bộ thuế loại ra); có hoá đơn / bảng kê sau vẫn đánh dấu lại được.\nDòng hàng trong kho mang cùng cờ để tính tồn có hoá đơn / tồn Z.'}><b>Hoá đơn</b>
                <select className="select input" value={hdMode} disabled={readOnly} title={khoa ?? 'Hoá đơn đầu vào'} onChange={(e) => { const m = e.target.value as InvoicePlan['mode']; /* [2026-12-12 Nguyễn Văn Thủy] TACHZ — đổi sang Z / bảng kê giữ nguyên thuế suất của mặt hàng (không tự đổi về Không kê khai) (đóng góp) */ const khongTheoDoi = m === 'none' || m === 'list'; if (khongTheoDoi && tab === 'hoa-don') setTab('hang'); set({ invoicePlan: m === 'with_goods' ? undefined : { mode: m, ...(m === 'later' ? { days: v.invoicePlan?.days ?? 7 } : {}) }, receivedDate: m === 'with_goods' || m === 'list' ? v.receivedDate || v.docDate : m === 'none' ? undefined : v.receivedDate }); }}>
                  <option value="with_goods">Nhận kèm hoá đơn</option>{(dungHdSau || hdMode === 'later') && <option value="later">Nhận hoá đơn sau</option>}{(dungBangKe || hdMode === 'list') && <option value="list">Kèm bảng kê</option>}<option value="none">Z — không hoá đơn</option>
                </select>
                {v.kind === 'receipt' && hdMode === 'later' && <><small className="muted">hạn sau</small><input className="input num" style={{ width: 52 }} disabled={readOnly} inputMode="numeric" title={khoa ?? 'Số ngày chờ hoá đơn tính từ ngày nhập mua — quá hạn thì báo ở Đối chiếu hoá đơn'} value={v.invoicePlan?.days ?? 0}
                  onChange={(e) => set({ invoicePlan: { ...(v.invoicePlan ?? { mode: 'later' }), mode: 'later', days: Math.max(0, Math.min(365, Number(e.target.value.replace(/\D/g, '')) || 0)) } })} /><small className="muted">ngày</small></>}
                {/* [2026-12-11 Nguyễn Văn Thủy] HOADONZ — phiếu đã ghi sổ mang số Z: đánh dấu đã nhận hoá đơn / bảng kê → điều chỉnh + duyệt lại, số phiếu cấp lại ở dải chính (đóng góp) */}
                {v.kind === 'receipt' && stored?.status === 'approved' && !stored.adjust && (hdMode === 'none' || hdMode === 'later') && <>
                  {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — đơn vị không dùng chờ hoá đơn nhận sau (MH12) thì không có nút Đã nhận hoá đơn (đóng góp) */}
                  {dungHdSau && <button type="button" className="ct-link" data-view-ok disabled={busy} title="Hoá đơn đã về: phiếu chuyển sang Nhận kèm hoá đơn, số phiếu bỏ đuôi Z, cấp số mới nối tiếp dải chính (ghi số hoá đơn sau ở thẻ Hoá đơn hoặc MH22)"
                    onClick={() => { if (window.confirm(`Đánh dấu phiếu ${v.docNo} đã nhận hoá đơn? Phiếu được duyệt lại, số phiếu cấp mới ở dải chính.`)) void act((id) => purchaseApi.markInvoice(id, 'with_goods'), false); }}>Đã nhận hoá đơn</button>}
                  {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — đơn vị không dùng bảng kê thay hoá đơn (MH12) thì không hiện nút này (đóng góp) */}
                  {dungBangKe && <button type="button" className="ct-link" data-view-ok disabled={busy} title="Có bảng kê thay hoá đơn: đính kèm tệp bảng kê trước (nút Đính kèm), số phiếu cấp mới ở dải chính"
                    onClick={() => { if (window.confirm(`Đánh dấu phiếu ${v.docNo} kèm bảng kê? Cần đã đính kèm tệp bảng kê. Phiếu được duyệt lại, số phiếu cấp mới ở dải chính.`)) void act((id) => purchaseApi.markInvoice(id, 'list'), false); }}>Đã có bảng kê</button>}</>}
                {hdMode === 'list' && <small className="muted" title="Bảng kê tương đương có hoá đơn: bắt buộc tệp đính kèm khi duyệt">đính kèm tệp bảng kê</small>}
                {hdMode === 'later' && <><small className="muted">ngày nhận</small><NgayInput className="input" style={{ width: 140 }} value={v.receivedDate ?? ''} disabled={readOnly} title={khoa ?? "Ngày nhận được hoá đơn — để trống khi chưa nhận"} onChange={(e) => set({ receivedDate: e.target.value || undefined })} /></>}
              </span>}
              {/* [2026-12-13 Nguyễn Văn Thủy] bỏ ô Nhập mua trực tiếp — hợp đồng, đơn đặt ở thẻ riêng, không bắt buộc; lý do nhập ngoài đơn lấy theo Diễn giải (đóng góp) */}
            </div>
          );
        })()}
        {help && <HelpDrawer guideKey="mua-hang-chung-tu" onClose={() => setHelp(false)} />}
        {hoiThoat && <Modal title="Phiếu đang sửa dở" onClose={() => setHoiThoat(false)}
          footer={<><button className="btn btn-primary" disabled={busy} onClick={() => void luuRoiThoat()}>Lưu nháp rồi thoát</button><button className="btn" onClick={() => { setHoiThoat(false); onClose(); }}>Thoát không lưu</button><button className="btn" onClick={() => setHoiThoat(false)}>Ở lại</button></>}>
          <div className="full">{coLoiLuu.current ? 'Phiếu vừa lưu bị lỗi và còn thay đổi chưa ghi.' : 'Phiếu có thay đổi chưa lưu.'} Lưu nháp để theo dõi lại sau? Không lưu được vào sổ (lỗi) thì phiếu được giữ ở <b>Nháp lỗi</b> của Chứng từ mua hàng (MH11).</div>
        </Modal>}
        {mauNcc && <XemMauNcc doc={v} info={mauInfo()} parts={(() => { const ps = mauParts(); const mot = ps.filter((x) => x.key === cnTab); return cnTab && mot.length ? mot : ps; })()} onClose={() => setMauNcc(false)} onExport={() => void xuatMauNcc(v, mauInfo(), mauParts())} />}
        {lsHd && v.docNo && <LichSuHoaDon docNo={v.docNo} onClose={() => setLsHd(false)} />}
        {doiGia !== null && (
          <Modal title={`Đổi sang "${doiGia ? 'giá đã gồm thuế' : 'giá chưa thuế'}"`} onClose={() => setDoiGia(null)}
            footer={<><button className="btn btn-primary" onClick={() => apDoiGia(true)}>Quy đổi đơn giá, giữ tổng</button><button className="btn" onClick={() => apDoiGia(false)}>Giữ đơn giá, tính lại tổng</button><button className="btn" onClick={() => setDoiGia(null)}>Thôi, không đổi</button></>}>
            <div className="full" style={{ fontSize: 13, lineHeight: 1.6 }}>
              Phiếu đã có <b>{v.lines.filter((l) => l.sku && l.price > 0).length}</b> dòng có đơn giá. Chọn cách đổi:
              <ul style={{ margin: '6px 0 0 18px' }}>
                <li><b>Quy đổi đơn giá, giữ tổng</b>: đơn giá đã gõ đúng, chỉ chọn nhầm loại giá — phần mềm đổi đơn giá theo thuế suất từng dòng, tổng tiền giữ nguyên (có thể lệch vài đồng do làm tròn).</li>
                <li><b>Giữ đơn giá, tính lại tổng</b>: số đơn giá đang gõ vốn là {doiGia ? 'giá gồm thuế' : 'giá chưa thuế'} — tổng tiền tính lại.</li>
                <li><b>Thôi, không đổi</b>: giữ nguyên như cũ.</li>
              </ul>
            </div>
          </Modal>
        )}
        {excelLines && <NhapExcelChung<DongHangCot, DongNhap> s={nhapDongHang(priceLabel, showKho ? v.warehouseCode || defaultWh : '')} onClose={() => setExcelLines(false)} onAdd={(list) => void importLines(list)} />}
        {promoOpen && <BangKhuyenMai rows={board} hieuLuc={hieuLuc} onAction={promoAction} onToggle={readOnly ? undefined : togglePromo} onClose={() => setPromoOpen(false)} readOnly={readOnly} />}
        {phanBoCk && (() => {
          const goc = nccInvoices.filter((x) => invs.some((h) => sameInvoice(x, { no: h.no, series: h.serial })));
          const ck = goc.reduce((a, x) => a + (Number(x.totalDiscount) || 0), 0);
          return <PhanBoChietKhau dong={calc.lines.filter((l) => l.lineType === 'buy' && l.sku && l.qty > 0).map((l) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name || l.sku, unit: l.unit, qty: l.qty, qtyGoc: baseQ(l), gross: l.gross }))}
            goiY={v.discountMode?.mode === 'amount' ? { soTien: v.discountMode.value } : ck > 0 ? { soTien: ck, nguon: `chiết khấu trên hoá đơn ${goc.map((x) => invoiceLabel(x)).join(', ')}` } : undefined}
            cachBanDau={v.discountMode?.mode === 'amount' ? v.discountMode.basis ?? 'gia_tri' : 'so_luong'}
            dangCo={v.discountMode?.mode === 'amount' ? new Map(v.lines.filter((l) => l.discountAmt).map((l) => [l.lineKey, l.discountAmt!])) : undefined}
            onApply={(m, tong, cach) => { setDirty(true); setV((x) => ({ ...x, discountMode: { mode: 'amount', value: tong, basis: cach }, lines: x.lines.map((l) => (m.has(l.lineKey) ? { ...l, discountAmt: m.get(l.lineKey)!, discountPct: undefined } : l)) })); }}
            onClose={() => setPhanBoCk(false)} />;
        })()}
        {pickGoods && <ChonMatHang title={pickGoods.lineType === 'buy' ? 'Thêm hàng vào phiếu — bấm vào dòng để thêm (bấm lại = cộng 1)' : 'Thêm quà ngoài chương trình — bấm vào dòng để thêm'}
          initial={pickGoods.text} repeat prefer={nccBrands} group={chiPhi ? nhomDv : undefined} onClose={() => setPickGoods(null)}
          existing={new Map(v.lines.filter((l) => l.sku && l.lineType === (isGiftDoc ? 'gift_consumer' : pickGoods.lineType)).map((l) => [l.sku, `đang ${fmt(l.qty)} ${l.unit}`]))}
          onPick={(p) => addProduct(p, pickGoods.lineType)} />}
        {productSku && <ProductEditor sku={productSku} startTab="units" startEditing onClose={() => void closeProduct()} />}
        {/* [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — khai thẻ bằng MODAL ĐẦY ĐỦ của phân hệ (người dùng chốt 09/12), điền sẵn từ dòng mua; "Khai thẻ cả phiếu"
            mở lần lượt từng dòng chưa khai; tích "Mỗi chiếc một thẻ" ra N thẻ mã liên tiếp (đóng góp) */}
        {khaiThe && loaiThe && (() => {
          const l = v.lines.find((x) => x.lineType === 'buy' && x.qty > 0 && (khaiThe === '*' ? !(x.assetCodes ?? []).length : x.lineKey === khaiThe));
          if (!l) return null;
          const fa = loaiThe === 'fixed_asset';
          return <TheTaiSan key={l.lineKey} kind={loaiThe} printScreen=""
            value={{ isNew: true, kind: loaiThe, status: 'in_use', allocations: [], name: (l.name || l.nccName || '').slice(0, 200), unit: l.unit, quantity: l.qty,
              originalCost: Math.round(calc.lines.find((x) => x.lineKey === l.lineKey)?.beforeTax ?? l.qty * l.price), acquiredDate: v.docDate, startDate: v.docDate,
              branchCode: v.branchCode ?? '', departmentCode: v.departmentCode || (v.branchCode ? cay.defaultDept(v.branchCode) : '') || null, sku: null,
              ...(fa ? { assetAccount: tkMd(l) ?? null } : { depreciationAccount: tkMd(l) ?? '' }) }}
            dongMua={{ qty: l.qty, onXong: (codes) => { theVuaXong.current = true; setDirty(true); setV((x) => ({ ...x, lines: x.lines.map((y) => (y.lineKey === l.lineKey ? { ...y, assetCodes: codes } : y)) })); } }}
            onClose={() => { if (theVuaXong.current && khaiThe === '*') { theVuaXong.current = false; return; } theVuaXong.current = false; setKhaiThe(null); }} />;
        })()}
        {theMo && loaiThe && <TheTaiSan kind={loaiThe} printScreen="" value={theMo as never} onClose={() => setTheMo(null)} />}
        {ctx && (() => { const l = v.lines.find((x) => x.lineKey === ctx.key); if (!l) return null; const us = unitsOf(l.sku); const b = baseUnitOf(us);
          return <div className="ctx-menu" style={{ left: ctx.x, top: ctx.y }} onClick={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
            <div className="ctx-h">Dòng {v.lines.indexOf(l) + 1}{l.sku ? ` · ${l.sku}` : ''}</div>
            <button type="button" onClick={() => { lineOps.dup(l.lineKey); setCtx(null); }}>Nhân đôi dòng <kbd>Ctrl+D</kbd></button>
            {l.sku && b && l.unit.toLowerCase() !== b.toLowerCase() && <button type="button" title={`Thêm dòng cùng mã theo ${b} (mua lẻ), đơn giá quy về ${b}`} onClick={() => { lineOps.loose(l.lineKey); setCtx(null); }}>Thêm dòng mua lẻ theo {b}</button>}
            <button type="button" onClick={() => { lineOps.blank(l.lineKey); setCtx(null); }}>Chèn dòng trống bên dưới</button>
            {l.sku && <button type="button" onClick={() => { setProductSku(l.sku); setCtx(null); }}>Sửa ĐVT / tỉ lệ của mặt hàng</button>}
            <hr />
            <button type="button" className="danger" onClick={() => { lineOps.del(l.lineKey); setCtx(null); }}>Xoá dòng <kbd>Ctrl+Delete</kbd></button>
          </div>; })()}
        {/* [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — trả tiền dùng chung luồng Quỹ (tài liệu 57 bước 5) (đóng góp) */}
        {traTien && <TraTienChung ncc={v.partnerCode} chonSan={v.docNo ? [v.docNo] : []} onClose={() => setTraTien(false)} />}
        {xemHd && <HoaDonModal id={xemHd} partnerCode={v.partnerCode} lockPartner onClose={() => setXemHd(null)} onSaved={() => { setXemHd(null); void invQ.refetch(); }} />}
        {hdFix && <HoaDonModal id={hdFix.id} partnerCode={v.partnerCode} lockPartner onClose={() => setHdFix(null)}
          onSaved={() => { const id = hdFix.id; setHdFix(null); void takeInvoice(id, 'fixed'); }}
          note={<>Hoá đơn còn <b>{hdFix.count} dòng chưa biết là mã nào bên mình</b> — chọn mã (bấm gợi ý hoặc tìm) và ĐVT tương ứng rồi bấm <b>Ghi</b>. Phần mềm nhớ cách NCC ghi các dòng này (lần sau tự nhận) và điền đủ dòng vào phiếu nhập. Đóng hộp này thì phiếu chưa lấy hoá đơn.</>} />}
        {chon === 'don' && <ChonChungTu<StoredDoc> title={`Chọn đơn đặt hàng của ${names.partnerName(v.partnerCode) || v.partnerCode}`} storageKey="mh-chon-don" rows={orders} rowKey={(d) => d.id}
          dateOf={(d) => d.docDate} searchOf={(d) => [d.docNo, d.note, d.branchCode, ...d.lines.flatMap((l) => [l.sku, l.name])].join(' ')}
          chips={v.kind === 'receipt' ? [{ key: 'cho', label: 'Chỉ đơn còn chờ giao', on: true, test: (d) => !orderProgress(d, data.docs, v.id, data.units).done }] : []}
          noneLabel={v.kind === 'receipt' ? 'Không theo đơn (nhập ngoài đơn)' : 'Không chọn'} onNone={() => set({ refIds: [] })}
          onPick={(d) => {
            // [2026-12-07 Nguyễn Văn Thủy] VD — xuyên suốt: theo đơn đặt thì hợp đồng = hợp đồng của đơn (không chọn hai nơi); phiếu đang chọn hợp đồng khác → hỏi trước (đóng góp)
            if (v.contractCode && v.contractCode !== (d.contractCode ?? '') && !window.confirm(`Đơn ${d.docNo} ${d.contractCode ? `theo hợp đồng ${d.contractCode}` : 'không theo hợp đồng nào'} — phiếu đang chọn hợp đồng ${v.contractCode}.
Lấy theo đơn (bỏ hợp đồng đang chọn)?`)) return;
            set({ refIds: [d.id], contractCode: d.contractCode || undefined, ...(v.kind === 'receipt' && d.invoicePlan && !v.invoicePlan ? { invoicePlan: d.invoicePlan } : {}) });
          }} onClose={() => setChon(null)}
          note="Đơn đặt đã duyệt của NCC này. Tiến độ = SL đã nhận (phiếu nhập đã duyệt, quy ĐVT nhỏ nhất) / SL đặt."
          columns={[
            { key: 'docNo', header: 'Số đơn', type: 'code', width: 120 },
            { key: 'docDate', header: 'Ngày chứng từ', width: 104, value: (d) => dmy(ngayCT(d)) },
            { key: 'branchCode', header: 'Chi nhánh', width: 170, value: (d) => `${d.branchCode} · ${names.branchName(d.branchCode)}` },
            { key: 'contractCode', header: 'Hợp đồng', width: 120, value: (d) => d.contractCode || 'Không theo HĐ', render: (d) => (d.contractCode ? <span className="mono">{d.contractCode}</span> : <span className="muted">không theo HĐ</span>) },
            { key: 'nhan', header: 'Chi nhánh nhận', width: 200, value: (d) => deliveryBranches(d).map((b) => `${b} · ${names.branchName(b)}`).join('; '), render: (d) => { const bs = deliveryBranches(d); return <span title={bs.map((b) => `${b} · ${names.branchName(b)}`).join('\n')}>{bs.length > 1 ? <b>{bs.length} nơi: </b> : null}{bs.join(', ')}</span>; } },
            { key: 'lines', header: 'Số dòng', type: 'number', width: 70, value: (d) => d.lines.filter((l) => l.lineType === 'buy').length },
            { key: 'total', header: 'Tổng tiền', type: 'money', width: 120, value: (d) => d.totals.total },
            { key: 'prog', header: 'Đã nhận / đặt', width: 120, value: (d) => { const p = orderProgress(d, data.docs, v.id, data.units); return `${p.received.toLocaleString('vi-VN')} / ${p.ordered.toLocaleString('vi-VN')}`; } },
            { key: 'state', header: 'Tình trạng', width: 130, value: (d) => (orderProgress(d, data.docs, v.id, data.units).done ? 'Đã giao đủ' : 'Còn chờ giao'),
              render: (d) => (orderProgress(d, data.docs, v.id, data.units).done ? <span className="badge badge-ok">Đã giao đủ</span> : <span className="badge badge-info">Còn chờ giao</span>) },
            { key: 'items', header: 'Mặt hàng', width: 280, value: (d) => d.lines.filter((l) => l.lineType === 'buy').map((l) => `${l.sku} ${l.name}`).join('; ') },
            { key: 'note', header: 'Ghi chú', width: 200, value: (d) => d.note ?? '' },
          ]} />}
        {chon === 'hoa-don' && <ChonChungTu<InvoiceRow> title={`Chọn hoá đơn NCC (MH22) của ${names.partnerName(v.partnerCode) || v.partnerCode}`} storageKey="mh-chon-hoa-don" rows={nccInvoices} rowKey={(x) => x.id!}
          dateOf={(x) => x.date} searchOf={(x) => [x.series, x.no, invoiceLabel(x), x.sellerTaxCode, x.note, ...x.receipts.map((r) => r.docNo)].join(' ')}
          chips={[{ key: 'chua', label: 'Chỉ hoá đơn chưa có phiếu nhập', on: true, test: (x) => !x.receipts.length }]}
          onPick={(x) => { if (themHdTuMh22) { themHd({ no: x.no, ...(x.series ? { serial: x.series } : {}), date: x.date, ...(x.total ? { total: x.total } : {}), ...(x.id ? { supplierInvoiceId: x.id } : {}) }); setThemHdTuMh22(false); setChon(null); setTab('hoa-don'); } else void takeInvoice(x.id!); }} onClose={() => { setChon(null); setThemHdTuMh22(false); }}
          note="Chọn là điền dòng hàng (mã, ĐVT, SL, giá chưa thuế, CK, thuế suất) và số / ngày hoá đơn vào phiếu. Dòng hoá đơn chưa nhận diện mã thì chưa đưa vào — chọn mã ở MH22."
          columns={[
            { key: 'label', header: 'Ký hiệu - Số HĐ', type: 'code', width: 140, value: (x) => invoiceLabel(x) },
            { key: 'date', header: 'Ngày HĐ', width: 90, value: (x) => dmy(x.date) },
            { key: 'sellerTaxCode', header: 'MST người bán', type: 'code', width: 110 },
            { key: 'totalBeforeTax', header: 'Tiền hàng', type: 'money', width: 120 },
            { key: 'totalTax', header: 'Tiền thuế', type: 'money', width: 100 },
            { key: 'total', header: 'Tổng thanh toán', type: 'money', width: 130 },
            { key: 'lineCount', header: 'Số dòng', type: 'number', width: 70 },
            { key: 'unmatched', header: 'Chưa nhận diện', type: 'number', width: 90 },
            { key: 'state', header: 'Tình trạng', width: 150, value: (x) => STATE_LABEL[x.state][0], render: (x) => <span className={`badge ${STATE_LABEL[x.state][1]}`} title={x.issues.join('\n') || STATE_LABEL[x.state][2]}>{STATE_LABEL[x.state][0]}</span> },
            { key: 'receipts', header: 'Phiếu nhập đã gắn', width: 160, value: (x) => x.receipts.map((r) => r.docNo || '(nháp)').join(', ') },
          ]} />}
        {chon === 'phan-bo' && <ChonChungTu<StoredDoc> title={v.kind === 'cost' || pbCp ? 'Chọn phiếu nhập được phân bổ chi phí mua hàng' : `Chọn phiếu nhập được giảm giá của ${names.partnerName(v.partnerCode) || v.partnerCode}`} storageKey="mh-chon-phan-bo" rows={phanBoDs} rowKey={(d) => d.id}
          dateOf={(d) => d.docDate} searchOf={(d) => [d.docNo, d.note, d.invoice?.no, d.branchCode, names.partnerName(d.partnerCode), ...d.lines.map((l) => l.sku)].join(' ')}
          noneLabel="Không chọn" onNone={() => datPb([])} onPick={(d) => datPb([d.id])} onClose={() => setChon(null)}
          multi={{ value: pbRefs, onPickMany: (rs) => datPb(rs.map((r) => r.id)), summary: (rs) => `${rs.length} phiếu · tiền hàng ${vnd(rs.reduce((t, r) => t + r.totals.beforeTax, 0))}` }}
          columns={[
            { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 120 },
            { key: 'docDate', header: 'Ngày chứng từ', width: 104, value: (d) => dmy(ngayCT(d)) },
            { key: 'partner', header: 'Nhà cung cấp', width: 220, value: (d) => names.partnerName(d.partnerCode) || d.partnerCode },
            { key: 'branchCode', header: 'Chi nhánh', width: 150, value: (d) => `${d.branchCode} · ${names.branchName(d.branchCode)}` },
            { key: 'beforeTax', header: 'Tiền hàng (chưa thuế)', type: 'money', width: 140, value: (d) => d.totals.beforeTax },
          ]} />}
        {chon === 'phieu' && <ChonChungTu<StoredDoc> title={`Chọn phiếu nhập của ${names.partnerName(v.partnerCode) || v.partnerCode}`} storageKey="mh-chon-phieu-nhap" rows={receipts} rowKey={(d) => d.id}
          dateOf={(d) => d.docDate} searchOf={(d) => [d.docNo, d.note, d.invoice?.no, d.branchCode, ...d.lines.flatMap((l) => [l.sku, l.name, l.lotNo ?? ''])].join(' ')}
          noneLabel={v.kind === 'payment' ? 'Trừ theo hạn sớm trước' : 'Không chọn'} onNone={() => set({ refIds: [] })}
          onPick={(d) => (v.kind === 'return' ? layTuPhieuNhap(d) : set({ refIds: [d.id] }))} onClose={() => setChon(null)}
          multi={v.kind === 'payment' ? { value: v.refIds ?? [], onPickMany: (rs) => set({ refIds: rs.map((r) => r.id) }),
            summary: (rs) => `${rs.length} phiếu · ${[...new Set(rs.map((r) => r.branchCode))].length} chi nhánh · còn nợ ${vnd(rs.reduce((t, r) => t + (r.status === 'approved' ? debtOf(r) : 0), 0))}` } : undefined}
          columns={[
            { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 120 },
            { key: 'docDate', header: 'Ngày chứng từ', width: 104, value: (d) => dmy(ngayCT(d)) },
            { key: 'branchCode', header: 'Chi nhánh', width: 170, value: (d) => `${d.branchCode} · ${names.branchName(d.branchCode)}` },
            { key: 'contractCode', header: 'Hợp đồng', width: 120, value: (d) => d.contractCode || 'Không theo HĐ', render: (d) => (d.contractCode ? <span className="mono">{d.contractCode}</span> : <span className="muted">không theo HĐ</span>) },
            { key: 'invoice', header: 'Số HĐ', type: 'code', width: 110, value: (d) => (d.invoice ? `${d.invoice.serial ? `${d.invoice.serial}-` : ''}${d.invoice.no}` : '') },
            { key: 'total', header: 'Tổng tiền', type: 'money', width: 120, value: (d) => d.totals.total },
            // Trả tiền: thấy ngay phiếu còn nợ bao nhiêu trước khi chọn (theo sổ công nợ; trả nhiều lần thì đã trừ các lần trước).
            ...(v.kind === 'payment' ? [
              { key: 'paid', header: 'Đã trả', type: 'money' as const, width: 120, value: (d: StoredDoc) => (d.status === 'approved' ? d.totals.total - debtOf(d) : 0) },
              { key: 'debt', header: 'Công nợ phải trả', type: 'money' as const, width: 120, value: (d: StoredDoc) => (d.status === 'approved' ? debtOf(d) : 0),
                render: (d: StoredDoc) => (d.status !== 'approved' ? <span className="muted">chưa ghi sổ</span> : debtOf(d) > 0 ? <b>{vnd(debtOf(d))}</b> : <span className="badge badge-ok">Đã trả hết</span>) },
            ] : []),
            { key: 'dueDate', header: 'Hạn trả', width: 90, value: (d) => dmy(d.dueDate) },
            { key: 'items', header: 'Mặt hàng', width: 280, value: (d) => d.lines.filter((l) => l.sku).map((l) => `${l.sku} ${l.name}${l.lotNo ? ` (lô ${l.lotNo})` : ''}`).join('; ') },
            { key: 'note', header: 'Ghi chú', width: 200, value: (d) => d.note ?? '' },
          ]} />}
        {themKho && <ThemKhoNhanh branchCode={themKho.branch} onClose={() => setThemKho(null)} onSaved={(c) => setLine(themKho.lineKey, { warehouseCode: c })} />}
        {themBp && <ThemBoPhanNhanh donVi={v.branchCode} onClose={() => setThemBp(false)} onSaved={(c) => set({ departmentCode: c })} />}
        {themKm && <ThemDanhMucNhanh kind="cost_item" text={themKm.text} onClose={() => setThemKm(null)} onSaved={(c) => themKm.chon(c)} />}
        {xepMo && <SapXepCot cot={thuTu.filter((k) => cotHien[k])} onClose={() => setXepMo(false)} kind={v.kind} onSave={(ds) => { const moi = ds.length ? [...ds, ...thuTu.filter((k) => !ds.includes(k))] : []; const sau = moi.length ? moi : COT_MAC_DINH.filter((k) => k !== '#' && k !== 'xoa'); luuThuTu(moi, thuTu, sau); }} />}
        {fill && <DienMatHang doc={v} data={data} onClose={() => setFill(false)} onAdd={(ls) => { setFill(false); set({ lines: [...v.lines.filter((l) => l.sku), ...ls] }); setTab('hang'); }} />}
        {chonNk && <ChonPhieuNhapCho branchCode={v.branchCode} partnerCode={v.partnerCode || undefined} onClose={() => setChonNk(false)}
          onPick={(nk) => { setChonNk(false); void dongTuPhieuNhap(nk).then((ls) => { setNkNo(nk.docNo); set({ stockReceiptKey: nk.docKey, partnerCode: nk.partnerCode || v.partnerCode, branchCode: nk.branchCode, lines: ls }); setTab('hang'); }); }} />}
        {fillHd && hd && <DienMatHang doc={v} data={data} theoHopDong={{ code: hd.code, skus: hd.skus }} onClose={() => setFillHd(false)} onAdd={(ls) => { setFillHd(false); set({ lines: [...v.lines.filter((l) => l.sku), ...ls] }); setTab('hang'); }} />}
        {/* [2026-11-20 12:00 AM Nguyễn Văn Thủy] chuỗi chứng từ của phiếu: hợp đồng → đơn → phiếu nhập → hoá đơn → thanh toán, báo mắt xích thiếu / lệch (đóng góp) */}
      </>}
      vungViec={/^\d+$/.test(value.id) ? <VungViec docRef={`mua-hang.document:${value.id}`} /> : undefined}
      than={
        <ChungTuThan className={readOnly ? 'view-plain' : undefined} ref={kl.body} {...kl.bodyProps} style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
          {/* Thẻ Hàng hoá: khung trái không cuộn cả khối — bảng hàng chiếm phần còn lại và tự cuộn (thanh cuộn ngang luôn thấy, đầu phiếu đứng yên). */}
          <div className={`mh-main ${tab === 'hang' ? 'mh-main-hang' : ''}`}>
            {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — thẻ đầu phiếu như mẫu: Phiếu nhập · Hóa đơn · Chi nhánh, kho (ô đặc thù của mình để riêng, không chen vào bố cục) (đóng góp) */}
            {/* [2026-12-26 10:34 AM Võ Hoàng] S047-49 — lát 3: thẻ trên qua ChungTuTabs của khung chung; thẻ nào đang chọn, bấm làm gì giữ như cũ (đóng góp) */}
            {headOpen && <ChungTuTabs tabs={[
              { id: 'phieu', label: v.kind === 'receipt' ? 'Phiếu nhập' : KIND_LABEL[v.kind], active: dauTab === 'phieu' && tab !== 'hoa-don' && tab !== 'chi' },
              ...(tabs.some(([k]) => k === 'chi') ? [{ id: 'chi', label: v.payNow?.method === 'bank' ? 'Ủy nhiệm chi' : 'Phiếu chi', active: tab === 'chi' }] : []),
              ...(tabs.some(([k]) => k === 'hoa-don') ? [{ id: 'hoa-don', label: 'Hóa đơn', active: tab === 'hoa-don' }] : []),
              ...(v.kind === 'receipt' || v.kind === 'order' || v.kind === 'prepayment' ? [{ id: 'hd-don', label: v.kind === 'order' ? 'Hợp đồng' : 'Hợp đồng, đơn đặt hàng', active: dauTab === 'hd-don', cham: Boolean(v.contractCode || v.refIds?.length), title: 'Hợp đồng mua, đơn đặt hàng, lý do nhập ngoài đơn — không bắt buộc' }] : []),
              { id: 'quan-tri', label: 'Chi nhánh, kho', active: dauTab === 'quan-tri', title: 'Chi nhánh lập, phân kho, bộ phận, khoản mục, hợp đồng, đơn đặt, hoá đơn MH22, lý do nhập ngoài đơn…' },
            ]} onChange={(id) => {
              if (id === 'chi' || id === 'hoa-don') { setDauTab('phieu'); setTab(id); return; }
              setDauTab(id === 'phieu' || dauTab === id ? 'phieu' : id as typeof dauTab);
              if (tab === 'hoa-don' || tab === 'chi') setTab('hang');
            }} />}
            {!headOpen && (
              <div className="mh-head-mini" onClick={() => setHeadOpen(true)} title="Bấm để mở đầu phiếu">
                <span className="mono">{v.docNo || 'phiếu mới'}</span><span>{v.docDate.split('-').reverse().join('/')}</span>
                <span><b>{v.branchCode}</b> {names.branchName(v.branchCode)}</span><span><b>{v.partnerCode}</b> {names.partnerName(v.partnerCode)}</span>
                {v.note && <span className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, flex: 1 }}>{v.note}</span>}
              </div>
            )}
            {gon && headOpen && <button type="button" className="ct-thu-dau" data-view-ok onClick={() => setHeadOpen(false)} title="Thu gọn đầu phiếu thành một dòng — bảng hàng rộng chỗ hơn" aria-label="Thu gọn đầu phiếu"><ChevronUp size={16} /></button>}
            <fieldset disabled={readOnly} style={{ border: 0, padding: 0, margin: 0, display: headOpen ? undefined : 'none' }}>
              {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — đầu phiếu theo bố cục chuẩn: 3 cột ô + tổng tiền phải + điều khoản thanh toán; ô đặc thù của mình (chi nhánh, kho, bộ phận, khoản mục,
                  hợp đồng, đơn đặt, hoá đơn MH22, lý do ngoài đơn…) ở thẻ riêng "Chi nhánh, kho" (đóng góp) */}
              {/* [2026-12-26 10:34 AM Võ Hoàng] S047-49 — lát 3: khối ô, ba cột ô, tổng tiền qua khung chung (ChungTuHeader / ChungTuFieldGroup / ChungTuTong); lớp và thứ tự giữ như cũ (đóng góp) */}
              <ChungTuHeader lop={`${dauTab !== 'phieu' ? `cx-mo-qt cx-qt-${dauTab}` : ''}${tab === 'hoa-don' ? ' cx-dau-hd' : ''}`.trim()} an={tab === 'chi'}>
                {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — thẻ Hóa đơn cùng một mẫu cho mọi hoá đơn (gốc / thay thế / điều chỉnh): hành trình bước màu + lưới như mẫu (Mã NCC, MST, Tham chiếu · Tên NCC, Địa chỉ · Mẫu số, Ký hiệu, Số, Ngày hoá đơn); điều khoản, bảng hàng giữ bên dưới (đóng góp) */}
                {tab === 'hoa-don' && (() => {
                  const buoc = dungHanhTrinh(invs, (k) => { const x = nccInvoices.find((i) => invoiceKey({ no: i.no, serial: i.series || undefined }) === k); return x ? { ngay: x.date, tong: x.total } : undefined; });
                  const dang = invs.findIndex((x) => buoc.find((s) => s.key === invoiceKey(x))?.dangDung);
                  const iChon = hdChon ? invs.findIndex((x) => invoiceKey(x) === hdChon) : -1;
                  const i = iChon >= 0 ? iChon : dang >= 0 ? dang : invs.length ? 0 : -1;
                  const h = i >= 0 ? invs[i] : undefined;
                  const goc = h ? nccInvoices.find((x) => sameInvoice(x, { no: h.no, series: h.serial })) : undefined;
                  const pt = names.partner(v.partnerCode);
                  return <div className="cx-hd-o">
                    {(v.kind === 'receipt' || v.kind === 'cost') && <div className="row" style={{ gap: 8, marginBottom: 6 }}>
                      <button type="button" className="btn btn-sm" disabled={readOnly} title={readOnly ? (v.status === 'approved' ? 'Phiếu đã ghi sổ — bấm Lập điều chỉnh để đổi hoá đơn' : 'Đang xem — bấm Sửa để đổi hoá đơn') : 'Tìm hoá đơn ở Xử lý hoá đơn đầu vào: thêm hoá đơn gốc, thay thế hoặc điều chỉnh'} onClick={() => setSuaHd(true)}>{invs.length ? 'Sửa hoá đơn' : 'Chọn hoá đơn'}</button>
                      {!v.id.startsWith('new-') && <a href="#" role="button" className="ct-link" data-view-ok onClick={(e) => { e.preventDefault(); setLsHd(true); }} title="Ai thêm / bỏ hoá đơn nào, lúc nào">Lịch sử hoá đơn</a>}
                    </div>}
                    {suaHd && <SuaHoaDon invs={invs} ncc={nccInvoices as never} docId={v.id} onChon={(h) => { themHd(h); setHdChon(invoiceKey(h)); }} onBo={(i) => setInvs(invs.filter((_, j) => j !== i))} onClose={() => setSuaHd(false)} />}
                    {buoc.length > 0 && <HanhTrinhHoaDon buoc={buoc} chon={h ? invoiceKey(h) : undefined} onChon={setHdChon} ghiChu={buoc.length > 1 ? 'Ngày hạch toán giữ theo phiếu; ngày hoá đơn theo hoá đơn đang hạch toán' : undefined} />}
                    <div className="cx-hd-luoi">
                      <div className="cx-cot">
                        <div className="field"><label>Mã nhà cung cấp</label><input className="input mono" readOnly tabIndex={-1} value={v.partnerCode} /></div>
                        <div className="field"><label>Mã số thuế</label><input className="input mono" readOnly tabIndex={-1} value={pt?.taxCode ?? ''} /></div>
                        <div className="field"><label>Tham chiếu</label><span className="cx-tc">{goc?.id && <button type="button" className="lk" data-view-ok onClick={() => setXemHdGoc(goc.id!)}>Xem hoá đơn (PDF)</button>}{tepHoaDon}{!goc?.id && !hdCoTep.length && <span className="muted">…</span>}</span></div>
                      </div>
                      <div className="cx-cot">
                        <div className="field"><label>Tên nhà cung cấp</label><input className="input" readOnly tabIndex={-1} value={v.partnerCode ? names.partnerName(v.partnerCode) : ''} /></div>
                        <div className="field"><label>Địa chỉ</label><input className="input" readOnly tabIndex={-1} value={pt?.address ?? ''} /></div>
                      </div>
                      <div className="cx-cot cx-c3">
                        <div className="field"><label>Mẫu số hoá đơn</label><input className="input mono" readOnly tabIndex={-1} value={goc?.form ?? ''} placeholder="theo hoá đơn NCC" /></div>
                        <div className="field"><label>Ký hiệu hoá đơn</label><input className="input mono" value={h?.serial ?? ''} disabled={!h} title={h ? undefined : 'Phiếu chưa có hoá đơn — thêm ở khối Danh sách hoá đơn hoặc Lấy từ › Hoá đơn NCC'} onChange={(e) => i >= 0 && doiHd(i, { serial: e.target.value.trim() || undefined })} /></div>
                        <div className="field"><label>Số hoá đơn</label><input className="input mono" value={h?.no ?? ''} disabled={!h} title={h ? undefined : 'Phiếu chưa có hoá đơn — thêm ở khối Danh sách hoá đơn hoặc Lấy từ › Hoá đơn NCC'} onChange={(e) => { const x = e.target.value.trim(); if (x && i >= 0) doiHd(i, { no: x }); }} /></div>
                        <div className="field"><label>Ngày hoá đơn</label><NgayInput className="input" value={h?.date ?? ''} disabled={!h} title={h ? undefined : 'Phiếu chưa có hoá đơn — thêm ở khối Danh sách hoá đơn hoặc Lấy từ › Hoá đơn NCC'} onChange={(e) => { if (e.target.value && i >= 0) doiHd(i, { date: e.target.value }); }} /></div>
                      </div>
                    </div>
                    {!h && <div className="muted" style={{ marginTop: 6 }}>Phiếu chưa có hoá đơn — thêm ở khối Danh sách hoá đơn dưới bảng hàng, hoặc Lấy từ › Hoá đơn NCC.</div>}
                    {v.status === 'approved' && v.kind !== 'order' && !stored?.adjustedBy && <div className="muted" style={{ marginTop: 6 }}>Phiếu đã ghi sổ — muốn sửa / thay hoá đơn: bấm <b>Lập điều chỉnh</b> rồi chọn hoặc điền hoá đơn mới trên phiếu điều chỉnh.</div>}
                    {!v.id.startsWith('new-') && <LuongHoaDon id={v.id} onOpen={onOpen} />}
                  </div>;
                })()}
                <ChungTuFieldGroup cot={1}>
                <div className="field"><label>Nhà cung cấp (*)</label>
                  <PartnerPicker kind="supplier" value={v.partnerCode} onChange={pickPartner} activeOnly addKind="supplier" disabled={readOnly} />
                </div>
                  {coNguoiGiao && <div className="field"><label>Người giao hàng</label><input className="input" value={v.nguoiGiao ?? ''} onChange={(e) => set({ nguoiGiao: e.target.value || undefined })} /></div>}
                  <div className="field"><label>Nhân viên mua hàng</label><input className="input" list="mh-nv-mua" value={v.nvMua ?? ''} onChange={(e) => set({ nvMua: e.target.value || undefined })} /><datalist id="mh-nv-mua">{[...new Set(data.docs.map((d) => d.nvMua).filter(Boolean))].slice(0, 50).map((x) => <option key={x} value={x} />)}</datalist></div>
                  <div className="field cx-kem"><label>Kèm theo</label><span className="cx-kem-o"><NumInput className="input num" decimals={0} placeholder="Số lượng" value={v.kemTheo ?? null} onChange={(n) => set({ kemTheo: n ? Math.max(0, Math.round(n)) : undefined })} /><span>Chứng từ gốc</span></span></div>
                </ChungTuFieldGroup>
                <ChungTuFieldGroup cot={2}>
                {/* [2026-12-09 kiennt] NT-MH-052 — tên NCC thành một ô riêng cạnh mã (không hiện dòng chữ dưới ô mã nữa); MST, địa chỉ rê chuột hoặc bấm (i) cạnh nhãn xem hồ sơ (đóng góp) */}
                <div className="field">{/* [2026-12-09 kiennt] NT-MH-054 — nhãn có nút (i) giữ đúng một dòng như nhãn bên cạnh → ô Tên NCC thẳng hàng (đóng góp) */}<label className="nhan-co-nut" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>Tên nhà cung cấp{v.partnerCode && <NccInfo code={v.partnerCode} showName={false} />}</label>
                  <input className="input" readOnly tabIndex={-1} value={v.partnerCode ? names.partnerName(v.partnerCode) : ''} placeholder="Theo nhà cung cấp"
                    title={v.partnerCode ? [names.partnerName(v.partnerCode), names.partner(v.partnerCode)?.taxCode ? `MST ${names.partner(v.partnerCode)?.taxCode}` : '', names.partner(v.partnerCode)?.address ?? ''].filter(Boolean).join(' · ') : 'Chọn nhà cung cấp ở ô bên cạnh'} /></div>
                <div className="field"><label>Địa chỉ</label><input className="input" readOnly tabIndex={-1} value={v.partnerCode ? names.partner(v.partnerCode)?.address ?? '' : ''} /></div>
                <div className="field"><label title="Diễn giải chứng từ — ghi vào bút toán khi duyệt. Lập từ hoá đơn: tự điền theo Tuỳ chọn lập chứng từ">Diễn giải</label><input className="input" value={v.note ?? ''} onChange={(e) => set({ note: e.target.value })} /></div>
                  <div className="field cx-tham-chieu"><label>Tham chiếu</label><span className="cx-tc">
                    {(() => { const d = orders.find((x) => x.id === v.refIds?.[0]) ?? receipts.find((x) => x.id === v.refIds?.[0]); return d ? <a href="#" role="button" className="lk" data-view-ok onClick={(e) => { e.preventDefault(); onOpen?.(d); }} title="Mở chứng từ gốc">{d.docNo}</a> : null; })()}
                    {(() => { const ht = dungHanhTrinh(invs, () => undefined); const k = [...ht].reverse().find((b) => b.dangDung)?.key ?? ht[ht.length - 1]?.key; const h = invs.find((x) => invoiceKey(x) === k); if (!h) return null;
                      const goc = nccInvoices.find((x) => sameInvoice(x, { no: h.no, series: h.serial }));
                      return <a href="#" role="button" className="lk" data-view-ok onClick={(e) => { e.preventDefault(); if (goc?.id) setXemHdGoc(goc.id); else setTab('hoa-don'); }} title={`Hoá đơn đang hạch toán${ht.length > 1 ? ` (cuối hành trình ${ht.length} hoá đơn)` : ''}${goc ? ' — bấm mở bản PDF + dòng hàng' : ''}`}>HĐ {invoiceKey(h)}</a>; })()}
                    {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — tham chiếu hai chiều: chứng từ sinh ra từ phiếu này (phiếu Z tách ra, trả tiền, chi phí mua hàng…) bấm là mở (đóng góp) */}
                    {!v.id.startsWith('new-') && data.docs.filter((x) => x.id !== v.id && x.status !== 'cancelled' && (x.refIds ?? []).includes(v.id)).map((x) => (
                      <a key={x.id} href="#" role="button" className="lk" data-view-ok onClick={(e) => { e.preventDefault(); onOpen?.(x); }}
                        title={`${x.kind === 'receipt' ? (x.docNo.endsWith('Z') ? 'Phiếu Z (dòng không hoá đơn) tách từ phiếu này' : 'Phiếu nhập liên quan') : KIND_LABEL[x.kind]} — bấm để mở`}>{x.docNo || '(nháp)'}</a>))}
                    <a href="#" role="button" className="lk cx-ba-cham" data-view-ok onClick={(e) => { e.preventDefault(); setDauTab('hd-don'); }} title="Hợp đồng, đơn đặt hàng của phiếu">…</a></span></div>
                  {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — chi phí mua hàng: ô Phân bổ vào phiếu nhập đưa ra thẻ chính, không bắt buộc — ghi sổ trước, phân bổ sau (đóng góp) */}
                  {((v.kind === 'cost' && v.purchaseCost) || pbCp) && (
                    <div className="field"><label title="Không bắt buộc: chưa chọn thì vẫn ghi sổ như chi phí; chọn phiếu nhập để đưa chi phí vào giá vốn hàng nhập">Phân bổ vào phiếu nhập</label>
                      <OChonChungTu nutChon={false} disabled={readOnly} count={phanBoDs.length} onOpen={() => setChon('phan-bo')} onClear={() => datPb([])}
                        text={pbRefs.length ? (() => { const ds = phanBoDs.filter((d) => pbRefs.includes(d.id)); return `${ds.length} phiếu: ${ds.map((d) => d.docNo).join(', ')} · tiền hàng ${vnd(ds.reduce((t, d) => t + d.totals.beforeTax, 0))}`; })() : undefined}
                        placeholder={phanBoDs.length ? 'Chưa phân bổ — bấm chọn phiếu nhập (không bắt buộc)' : 'Chưa có phiếu nhập đã ghi sổ để phân bổ'} />
                      {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — phân bổ cho nhiều phiếu nhập: Tự chia theo giá trị, kế toán sửa tay cột Phân bổ lần này; tổng phải bằng thành tiền (đóng góp) */}
                      {(pbCp || (v.kind === 'cost' && v.purchaseCost)) && pbRefs.length > 1 && (() => {
                        const ds = pbRefs.map((id) => phanBoDs.find((d) => d.id === id)).filter((d): d is StoredDoc => Boolean(d));
                        const tien = Math.round(v.kind === 'cost' ? v.amount ?? calc.beforeTax : calc.beforeTax);
                        const tu = chiaPhan(tien, ds.map((d) => (v.basis === 'qty' ? d.lines.reduce((t, l) => t + (l.lineType === 'buy' ? l.qty : 0), 0) : d.totals.beforeTax)));
                        const so = (i: number) => (v.phanBoTay?.[ds[i]!.id] !== undefined ? Math.round(v.phanBoTay[ds[i]!.id]!) : tu[i] ?? 0);
                        const tong = ds.reduce((t, _, i) => t + so(i), 0);
                        return <table className="mh-mini" style={{ marginTop: 6 }}><thead><tr><th>Phiếu nhập</th><th className="num">Tiền hàng</th><th className="num" title="Chia theo giá trị tiền hàng của từng phiếu">Tự chia</th><th className="num" title="Sửa tay được; tổng phải bằng thành tiền chưa thuế của chứng từ">Phân bổ lần này</th></tr></thead><tbody>
                          {ds.map((d, i) => <tr key={d.id}><td className="mono">{d.docNo}</td><td className="num">{vnd(d.totals.beforeTax)}</td><td className="num">{vnd(tu[i] ?? 0)}</td>
                            <td className="num"><NumInput style={{ width: 120 }} decimals={0} blankZero={false} value={so(i)} disabled={readOnly} title={readOnly ? 'Đang xem — bấm Sửa để đổi' : undefined} onChange={(n) => set({ phanBoTay: Object.fromEntries(ds.map((x, j) => [x.id, j === i ? Math.max(0, n ?? 0) : so(j)])) })} /></td></tr>)}
                        </tbody><tfoot><tr><td colSpan={2}><b>Tổng</b>{!readOnly && v.phanBoTay && <a href="#" role="button" className="lk" style={{ marginLeft: 8 }} onClick={(e) => { e.preventDefault(); set({ phanBoTay: undefined }); }}>Tự chia lại</a>}</td><td className="num">{vnd(tien)}</td><td className={`num ${tong !== tien ? 'mh-bad' : ''}`} title={tong !== tien ? `Lệch ${vnd(tong - tien)} so với thành tiền — chưa ghi sổ được` : undefined}><b>{vnd(tong)}</b></td></tr></tfoot></table>;
                      })()}
                    </div>
                  )}
                </ChungTuFieldGroup>
                <ChungTuFieldGroup cot={3}>
                <div className="field"><label>Ngày hạch toán</label><NgayInput className="input" value={v.docDate} onChange={(e) => { const d = e.target.value; setV((x) => ({ ...x, docDate: d,
                  // Ngày nhận hoá đơn đang bằng ngày phiếu (hoá đơn giao kèm, chưa sửa riêng) thì chạy theo ngày phiếu — không để hạn thanh toán tính từ ngày cũ.
                  ...(x.receivedDate && x.receivedDate === x.docDate ? { receivedDate: d } : {}),
                  // NT-DM-020: mặt hàng tính HSD từ ngày nhập → HSD máy tính chạy theo ngày phiếu
                  // [2026-12-14 12:40 PM Nguyễn Văn Thủy] UXMH — HSD tính theo ngày chứng từ: có ngày chứng từ riêng thì đổi ngày hạch toán không đụng HSD (đóng góp)
                  lines: x.ngayChungTu ? x.lines : x.lines.map((l) => hsdDong(x, l, l, x.docDate, d)) })); setDirty(true); }} /></div>
                  <div className="field"><label>Ngày chứng từ</label><NgayInput className="input" value={v.ngayChungTu ?? v.docDate} title="Ngày giao dịch thật (đặt hàng, nhận hàng, hoá đơn). Chính sách, giá hợp đồng, khuyến mại, hạn dùng, hạn thanh toán áp theo ngày này; ngày hạch toán chỉ quyết định kỳ ghi sổ"
                    onChange={(e) => { const n = e.target.value && e.target.value !== v.docDate ? e.target.value : undefined; setV((x) => ({ ...x, ngayChungTu: n, lines: x.lines.map((l) => hsdDong(x, l, l, ngayCT(x), n || x.docDate)) })); setDirty(true); }} /></div>
                <div className="field"><label title="Số kế tiếp của dãy: đuôi Z = dải riêng (không hoá đơn / chờ hoá đơn). Số chính thức cấp lúc ghi — có người ghi trước thì nhảy số kế tiếp">{v.kind === 'receipt' ? 'Số phiếu nhập' : 'Số chứng từ'}{doiDai && soDuKien ? <small className="muted"> → {soDuKien} khi ghi</small> : null}</label><input className="input mono" value={v.docNo} placeholder={soDuKien} title={doiDai && soDuKien ? `Đổi ô Hoá đơn: số đổi thành ${soDuKien} khi ghi` : undefined} onChange={(e) => set({ docNo: e.target.value.trim() })} /></div>
                </ChungTuFieldGroup>
                {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — Diễn giải chuyển lên cột trái, dưới Địa chỉ (như mẫu); tổng tiền chữ lớn ở góc phải khối ô (đóng góp) */}
                {/* [2026-12-14 09:30 PM Nguyễn Văn Thủy] UXMH — phiếu trả / ứng trước: tổng = số tiền trả (+ chiết khấu thanh toán), không phải tiền hàng (đóng góp) */}<ChungTuTong label={v.kind === 'exchange' ? 'Chênh lệch' : v.kind === 'return' ? (v.settle === 'refund' ? 'Thu tiền' : 'Giảm công nợ') : 'Tổng tiền thanh toán'} value={vnd(tongPhieu)} />
                {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — Điều khoản thanh toán thành một hàng đóng mở dưới các ô (như mẫu) (đóng góp) */}
                <details className="uxc-dk" open={dkMo} onToggle={(e) => setDkMo((e.currentTarget as HTMLDetailsElement).open)}><summary>Điều khoản thanh toán</summary>
                <NhomThongTin ten="Thanh toán" className="nhom-ct">
                {/* [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước B — như mẫu: Điều khoản TT · Số ngày được nợ · Hạn thanh toán ngay đầu phiếu chưa thanh toán; sửa số ngày / hạn
                    là đặt điều khoản riêng phiếu này; chi tiết (CKTT, trả nhiều đợt) bấm ô Điều khoản (đóng góp) */}
                {(v.kind === 'receipt' || v.kind === 'cost') && !v.payNow && v.partnerCode && (() => {
                  const t = calc.term;
                  const khoaDau = readOnly ? 'Phiếu đã duyệt: không đổi' : undefined;
                  const mocNgay = (): NonNullable<PDoc['term']> => ({ basis: 'receipt_date', days: 0, workingDays: false, dayType: 'calendar' });
                  const dk = t ? termText(t) : 'Chưa có';
                  return <>
                    <div className="field span2"><label title={v.term ? 'Đặt riêng cho phiếu này' : 'Theo hợp đồng / nhà cung cấp'}>Điều khoản TT</label>
                      <NutKhiXem className="input" style={{ textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${dk}${v.term ? ' — riêng phiếu này' : ''} — bấm để xem chiết khấu thanh toán, trả nhiều đợt`} onClick={() => setPhu('thanh-toan')}>{dk}</NutKhiXem></div>
                    <div className="field"><label title="Số ngày được nợ theo điều khoản — sửa là đặt hạn riêng cho phiếu này">Số ngày được nợ</label>
                      <NumInput value={t && !t.monthDay && t.basis !== 'fixed' ? t.days : null} disabled={readOnly || t?.basis === 'fixed'} title={khoaDau ?? (t?.basis === 'fixed' ? 'Công nợ cố định: không tính hạn từng phiếu' : undefined)}
                        onChange={(n) => set({ term: { ...(t && t.basis !== 'immediate' && t.basis !== 'prepay' ? t : mocNgay()), days: Math.max(0, Math.min(3650, n ?? 0)), monthDay: undefined, payDays: undefined } })} /></div>
                    <div className="field"><label title="Hạn trả tiền nhà cung cấp — sửa ngày là đặt hạn riêng cho phiếu này">Hạn thanh toán</label>
                      <NgayInput className="input" value={calc.dueDate ?? ''} disabled={readOnly || t?.basis === 'fixed'} title={khoaDau ?? (t?.basis === 'fixed' ? 'Công nợ cố định: không tính hạn từng phiếu' : undefined)}
                        onChange={(e) => { const d = e.target.value; if (!d) { set({ term: undefined }); return; } const goc = termBaseDate(mocNgay(), v); set({ term: { ...mocNgay(), days: Math.max(0, daysBetween(goc, d)) } }); }} /></div>
                    {/* [2026-12-08 01:30 AM Nguyễn Văn Thủy] VD — THANH TOÁN SAU: phiếu đã ghi sổ còn nợ → lập phiếu Trả tiền NCC là chứng từ con ("Thanh toán cho" phiếu này), không phải lập điều chỉnh (đóng góp) */}
                    {v.status === 'approved' && onOpen && (() => {
                      const daTra = data.docs.filter((d) => d.kind === 'payment' && d.status !== 'cancelled' && (d.refIds ?? []).includes(v.id)).reduce((t, d) => t + (d.amount ?? 0) + (d.ckttAmount ?? 0), 0);
                      // Sổ công nợ là chuẩn: phiếu chi / UNC ở phân hệ Quỹ chọn chứng từ công nợ phiếu này cũng trừ vào đây.
                      const conLai = congNo.data ? Math.max(0, Math.round(congNo.data.remaining)) : Math.max(0, Math.round(calc.payable - daTra));
                      const tt = conLai <= 0 ? 'Đã thanh toán' : congNo.data && congNo.data.settled > 0 ? 'Thanh toán một phần' : 'Chưa thanh toán';
                      return <div className="field"><label title={`Còn phải trả theo sổ công nợ của phiếu này (đã trừ mọi phiếu chi, uỷ nhiệm chi, bù trừ đối trừ vào phiếu)${congNo.data?.allocs.length ? `\nĐã trả: ${congNo.data.allocs.map((x) => `${x.docNo} ${vnd(x.amount)} (${dmy(x.date)})`).join('; ')}` : ''}`}>
                        Còn phải trả <span className={`badge ${conLai <= 0 ? 'badge-ok' : congNo.data && congNo.data.settled > 0 ? 'badge-warn' : 'badge-gray'}`} style={{ marginLeft: 4 }}>{tt}</span></label>
                        {congNo.data?.allocs.length ? <small className="muted" style={{ display: 'block' }}>Đã trả: {congNo.data.allocs.map((x) => `${x.docNo} ${vnd(x.amount)}`).join(', ')}</small> : null}
                        {/* [2026-12-14 09:30 PM Nguyễn Văn Thủy] UXMH — phiếu trả tiền NCC là chứng từ con của phiếu này: liệt kê, bấm mở (cả phiếu nháp — tránh lập trùng) (đóng góp) */}
                        {(() => { const ps = data.docs.filter((d) => d.kind === 'payment' && d.status !== 'cancelled' && (d.refIds ?? []).includes(v.id)); return ps.length ? <small className="muted" style={{ display: 'block' }}>Phiếu trả tiền: {ps.map((p, i) => <Fragment key={p.id}>{i ? ', ' : ''}<a href="#" role="button" className="lk" data-view-ok title="Mở phiếu trả tiền" onClick={(e) => { e.preventDefault(); onOpen(p); }}>{p.docNo || 'chưa số'}</a>{p.status !== 'approved' ? <span className={ps.filter((x) => x.status !== 'approved').length > 1 ? 'mh-bad' : ''}> (nháp)</span> : null}</Fragment>)}</small> : null; })()}
                        <div className="row" style={{ gap: 4 }}><input className="input num" readOnly value={vnd(conLai)} style={{ flex: 1 }} />
                          {conLai > 0 && <NutKhiXem className="btn btn-sm btn-primary" title="Trả tiền nhà cung cấp theo hoá đơn — phiếu này tích sẵn, chọn thêm phiếu khác của NCC nếu cần"
                            onClick={() => setTraTien(true)}>Trả tiền</NutKhiXem>}</div></div>;
                    })()}
                  </>;
                })()}
                {(v.kind === 'payment' || v.kind === 'prepayment' || (v.kind === 'exchange' && v.settle && v.settle !== 'offset') || (v.kind === 'return' && v.settle === 'refund')) && (
                  <>
                    <div className="field"><label>Hình thức</label><select className="select input" value={v.method ?? 'bank'} onChange={(e) => set({ method: e.target.value as 'bank' | 'cash', moneyAccount: undefined })}><option value="bank">Chuyển khoản</option><option value="cash">Tiền mặt</option></select></div>
                    <TaiKhoanTien method={v.method ?? 'bank'} value={v.moneyAccount ?? ''} onChange={(x) => set({ moneyAccount: x || undefined })} />
                  </>
                )}
                {!isGoods && v.kind !== 'cost' && <div className="field"><label>Số tiền (*)</label><input className="input num" value={fmt(v.amount)} disabled={Boolean(v.rebate)} onChange={(e) => set({ amount: num(e.target.value) })} />{v.kind === 'rebate' && amountTax(v) > 0 && <span className="muted" style={{ fontSize: 11 }}>+ VAT {vnd(amountTax(v))} = {vnd((v.amount ?? 0) + amountTax(v))}</span>}</div>}
                {v.kind === 'payment' && v.partnerCode && !readOnly && (
                  <div className="field span2"><label>Gợi ý số tiền (nợ còn phải trả theo sổ)</label>
                    <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                      {due.isLoading ? <span className="muted">Đang lấy công nợ…</span> : debtAll ? <>
                        <button type="button" className="btn btn-xs" onClick={() => set({ amount: debtAll, ckttAmount: undefined })}>Trả hết {vnd(debtAll)}</button>
                        {debtDue > 0 && debtDue !== debtAll && <button type="button" className="btn btn-xs" onClick={() => set({ amount: debtDue, ckttAmount: undefined })}>Phần đến hạn / quá hạn {vnd(debtDue)}</button>}
                        {debtRef > 0 && <button type="button" className="btn btn-xs btn-primary" title={refList.map((d) => `${d.docNo} · CN ${d.branchCode} · còn nợ ${vnd(debtOf(d))}`).join('\n')} onClick={() => set({ amount: debtRef, ckttAmount: undefined })}>{refList.length > 1 ? `${refList.length} phiếu đã chọn` : `Phiếu ${refList[0]!.docNo}`}: {vnd(debtRef)}</button>}
                      </> : <span className="muted">NCC này không còn nợ</span>}
                    </div>
                  </div>
                )}
                {v.kind === 'payment' && (
                  <div className="field"><label>Chiết khấu thanh toán</label>
                    <div className="row" style={{ gap: 4 }}>
                      <input className="input num" style={{ width: 120 }} value={fmt(v.ckttAmount)} onChange={(e) => set({ ckttAmount: num(e.target.value) || undefined })} />
                      {refReceipt?.cktt?.pct && <button type="button" className="btn btn-xs" title="Tính CKTT của phiếu nhập được chọn" onClick={() => { const c = Math.round((refReceipt.totals.total * refReceipt.cktt!.pct) / 100); set({ ckttAmount: c, amount: refReceipt.totals.total - c }); }}>Tính {Number(refReceipt.cktt.pct).toLocaleString('vi-VN')}%</button>}
                    </div>
                  </div>
                )}
                </NhomThongTin>
                </details>
                <div className="cx-qt">
                <NhomThongTin ten="Chi nhánh, kho" className="nhom-noi">
                {/* [2026-11-21 12:00 AM Nguyễn Văn Thủy] đầu phiếu gọn: chi nhánh (cây cha – con) · nơi giao / phân kho · bộ phận cùng một hàng (đóng góp) */}
                <div className={`field span2${kl.daKiem && !v.branchCode ? ' o-loi' : ''}`}><label title="Chi nhánh của chứng từ (nhận hàng, ghi công nợ). Danh sách xếp theo cây cơ cấu: chi nhánh cha trước, con thụt vào. Đơn giao nhiều nơi: chọn chi nhánh nhận ở từng dòng">Chi nhánh lập chứng từ (*){v.workBranchCode && v.workBranchCode !== v.branchCode ? <span className="muted" style={{ fontWeight: 400 }} title="Chi nhánh đang làm việc của người lập phiếu (nút chi nhánh trên cùng)"> · người lập làm việc tại {v.workBranchCode}</span> : null}</label>{/* [2026-11-26 12:45 AM Nguyễn Văn Thủy] MH-NHAN — chi nhánh lập chứng từ chọn trên cây thu gọn / mở (như chi nhánh nhận) (đóng góp) */}<ChonNhieuChiNhanh mot goc="" chiGom={chiGomHd} value={v.branchCode ? [v.branchCode] : []} placeholder="Chọn chi nhánh lập chứng từ" disabled={readOnly} onChange={(ds) => { const c = ds[0] ?? ''; set({ branchCode: c, deliveryBranch: undefined, ...(isOrder ? { receiveBranches: undefined, deliveryWarehouse: undefined, deliveryWarehouses: undefined, lines: v.lines.map((l) => ({ ...l, branchCode: undefined, warehouseCode: undefined })) } : {}) }); if (c) lastUsed.set({ branchCode: c }); }} /></div>
                {/* [2026-11-21 12:00 AM Nguyễn Văn Thủy] Giao tại kho: tích NHIỀU kho (của chi nhánh + chi nhánh con) làm tham chiếu cho dòng; phân kho thật lưu ở từng dòng (đóng góp) */}
                {/* [2026-11-25 12:00 AM Nguyễn Văn Thủy] Bộ phận, Khoản mục lên hàng đầu cạnh chi nhánh lập chứng từ (đóng góp) */}
                <div className="field"><label title="Bộ phận thuộc chi nhánh của phiếu (DM16) — mặc định bộ phận mặc định của chi nhánh">Bộ phận</label>
                  <ListPicker items={cay.deptOf(v.branchCode).filter((d) => d.isActive || d.code === v.departmentCode).map((d) => ({ code: d.code, name: d.name }))} value={v.departmentCode ?? ''} onChange={(c) => set({ departmentCode: c || undefined })} nameOnly disabled={readOnly || !v.branchCode} placeholder={v.branchCode ? 'Bộ phận' : 'chọn chi nhánh trước'} emptyText="Chi nhánh chưa có bộ phận"  onAdd={readOnly || !v.branchCode ? undefined : () => setThemBp(true)} addLabel="Thêm bộ phận" /></div>
                {/* [2026-11-21 12:00 AM Nguyễn Văn Thủy] khoản mục đầu phiếu: mặc định cho mọi dòng (cột Khoản mục ở bảng hàng) — so định mức chi phí theo khoản mục (đóng góp) */}
                {isGoods && !isGiftDoc && <div className="field"><label title="Khoản mục chi phí (Danh mục khoản mục), vd Mua hàng thương mại. Mọi dòng theo khoản mục này, dòng khác thì chọn ở cột Khoản mục của dòng">Khoản mục</label>
                  <ListPicker items={kmItems(v.costItem)} value={v.costItem ?? ''} nameOnly disabled={readOnly} placeholder="Chọn khoản mục" emptyText="Chưa có khoản mục — bấm + để thêm"
                    onAdd={(t) => setThemKm({ text: t, chon: chonKmDau })} addLabel="Thêm khoản mục" onChange={chonKmDau} /></div>}
                {/* [2026-11-25 11:10 PM Nguyễn Văn Thủy] MH-NHAN — đơn đặt: bỏ ô Chi nhánh nhận / Giao tại kho ở đầu đơn; chọn chi nhánh nhận ở tab dưới bảng hàng (đóng góp) */}
                {showKho && <div className={`field${kl.daKiem && thieuKho ? ' o-loi' : ''}`}><label title="Phân kho của phiếu: kho của chi nhánh lập chứng từ hoặc của chi nhánh con cháu (nhiều cấp) — chọn kho chi nhánh con thì hàng nhập kho, ghi sổ ở chi nhánh đó. Dòng nào để trống cột Phân kho thì vào / ra kho này">Phân kho (*){v.warehouseCode && cay.khoChu(v.warehouseCode) && cay.khoChu(v.warehouseCode) !== v.branchCode ? <span className="muted" style={{ fontWeight: 400 }} title="Chi nhánh nhập kho = chi nhánh chủ phân kho; chi nhánh lập chứng từ giữ nguyên"> · nhập kho tại {cay.khoChu(v.warehouseCode)}</span> : null}</label>
                  {/* [2026-11-11 12:00 AM Nguyễn Văn Thủy] chọn phân kho của chi nhánh đang chọn, nút + thêm phân kho ngay trên phiếu (đóng góp) */}
                  <ChonKho branchCode={v.branchCode} conCua value={v.warehouseCode ?? ''} disabled={readOnly} op={({ receipt: 'purchase_in', return: 'purchase_return_out', gift_in: 'gift_in', gift_out: 'gift_out' } as Record<string, string>)[v.kind]} onChange={(c) => set({ warehouseCode: c || undefined })} /></div>}
                {/* [2026-11-20 12:00 AM Nguyễn Văn Thủy] kế hoạch hoá đơn đầu vào: khai ở đơn đặt, phiếu nhập kế thừa; quá hạn chưa nhận hoá đơn → Bàn làm việc báo (đóng góp) */}
                {v.kind === 'order' && (
                  <div className={`field${v.invoicePlan?.mode === 'later' ? ' span2' : ''}`}><label title="Hoá đơn đầu vào: giao kèm khi giao hàng; gửi sau N ngày (tính từ ngày nhận hàng hoặc từ ngày đặt đơn); hoặc hàng không có hoá đơn. Khai ở đơn đặt, phiếu nhập lập từ đơn tự kế thừa. Quá hạn chưa có hoá đơn → Bàn làm việc báo">Hoá đơn</label>
                    <div className="row" style={{ gap: 4 }}>
                      <select className="select input" disabled={readOnly} value={v.invoicePlan?.mode ?? 'with_goods'}
                        onChange={(e) => { const mode = e.target.value as InvoicePlan['mode']; set({ invoicePlan: mode === 'with_goods' ? undefined : { mode, ...(mode === 'later' ? { days: v.invoicePlan?.days ?? 7, ...(v.invoicePlan?.from ? { from: v.invoicePlan.from } : {}) } : {}) } }); }}>
                        <option value="with_goods">Giao kèm hàng</option>{(dungHdSau || v.invoicePlan?.mode === 'later') && <option value="later">Gửi sau</option>}{(dungBangKe || v.invoicePlan?.mode === 'list') && <option value="list">Kèm bảng kê</option>}<option value="none">Z — không hoá đơn</option>
                      </select>
                      {v.invoicePlan?.mode === 'later' && <><input className="input num" style={{ width: 56 }} disabled={readOnly} inputMode="numeric" value={v.invoicePlan.days ?? 0}
                        onChange={(e) => set({ invoicePlan: { ...v.invoicePlan!, mode: 'later', days: Math.max(0, Math.min(365, Number(e.target.value.replace(/\D/g, '')) || 0)) } })} /><span className="muted" style={{ alignSelf: 'center', whiteSpace: 'nowrap' }}>ngày, tính từ</span>
                        <select className="select input" disabled={readOnly} value={v.invoicePlan.from ?? 'receipt'} title="Hạn nhận hoá đơn tính từ ngày nhận hàng (ngày phiếu nhập) hay từ ngày đặt đơn"
                          onChange={(e) => set({ invoicePlan: { ...v.invoicePlan!, from: e.target.value as 'order' | 'receipt' } })}>
                          <option value="receipt">ngày nhận hàng</option><option value="order">ngày đặt đơn</option>
                        </select></>}
                    </div>
                  </div>
                )}
                {isGoods && !isGiftDoc && <>
                  {/* [2026-11-25 12:00 AM Nguyễn Văn Thủy] đơn giá chưa thuế là chuẩn (mọi cột giá, gợi ý, cảnh báo theo chưa thuế); giá gồm thuế chỉ là cột quy đổi phụ.
                      Phiếu cũ nhập theo giá gồm thuế: đổi về chưa thuế (giữ nguyên tổng tiền) (đóng góp) */}
                  {v.priceIncludesVat
                    ? <div className="field"><label title="Phiếu cũ nhập đơn giá đã gồm thuế. Chuẩn hiện nay: đơn giá chưa thuế — đổi để mọi cột giá, gợi ý tính cùng một chuẩn">Đơn giá</label><select className="select input" value="1" onChange={(e) => e.target.value === '0' && doiLoaiGia(false)}><option value="1">Đang nhập giá gồm thuế (phiếu cũ)</option><option value="0">Đổi về đơn giá chưa thuế (chuẩn)</option></select></div>
                    : null}
                  {/* [2026-11-25 12:00 AM Nguyễn Văn Thủy] phiếu nhập: CK trên đơn luôn theo chính sách (hợp đồng / NCC) — bỏ ô chọn; chỉ còn hiện ở phiếu cũ
                      đã ghi tay để đưa về "Theo chính sách". Phiếu trả hàng giữ ô này (đóng góp) */}
                  {(v.kind === 'return' || (v.kind === 'receipt' && v.orderDiscount !== undefined && !readOnly)) && (
                    <div className="field"><label title={v.kind === 'receipt' ? 'Phiếu cũ ghi tay CK trên đơn — chọn "Theo chính sách" để tính theo hợp đồng / chính sách NCC' : undefined}>Chiết khấu trên đơn</label>
                      <div className="row" style={{ gap: 4 }}>
                        <select className="select input" style={{ width: 120 }} value={v.orderDiscount === undefined ? 'policy' : v.orderDiscount.pct ? 'pct' : v.orderDiscount.amount ? 'amount' : 'none'}
                          onChange={(e) => set({ orderDiscount: e.target.value === 'policy' ? undefined : e.target.value === 'pct' ? { pct: v.orderDiscount?.pct || 5 } : e.target.value === 'amount' ? { amount: v.orderDiscount?.amount || 1_000_000 } : {} })}>
                          <option value="policy">Theo chính sách</option><option value="pct">%</option><option value="amount">Bằng tiền</option><option value="none">Không</option>
                        </select>
                        {v.orderDiscount?.pct !== undefined && <NumInput style={{ width: 60 }} value={v.orderDiscount.pct} blankZero={false} onChange={(n) => set({ orderDiscount: { pct: n ?? 0 } })} />}
                        {v.orderDiscount?.amount !== undefined && <input className="input num" style={{ width: 110 }} value={fmt(v.orderDiscount.amount)} onChange={(e) => set({ orderDiscount: { amount: num(e.target.value) } })} />}
                      </div>
                    </div>
                  )}
                  {v.kind === 'exchange' && <div className="field"><label>Xử lý chênh lệch</label><select className="select input" value={v.settle ?? 'offset'} onChange={(e) => set({ settle: e.target.value as PDoc['settle'] })}><option value="offset">Bù trừ công nợ</option><option value="pay">Thanh toán bổ sung</option><option value="refund">NCC hoàn tiền</option></select></div>}
                  {(v.kind === 'return' || v.kind === 'exchange') && <div className="field"><label>Lý do</label><input className="input" value={v.reason ?? ''} onChange={(e) => set({ reason: e.target.value })} placeholder="Lỗi, cận date, sai quy cách…" /></div>}
                </>}
                {(v.kind === 'gift_in' || (v.kind === 'receipt' && v.gift)) && (<>
                  <div className="field"><label>Chương trình quà</label><input className="input mono" value={v.gift?.program ?? ''} placeholder="Ví dụ TRI-AN-2026" onChange={(e) => set({ gift: { source: v.gift?.source ?? (v.kind === 'gift_in' ? 'ncc_extra' : 'self_buy'), program: e.target.value.trim() || undefined, hasVat: v.kind === 'receipt' ? (v.gift?.hasVat ?? Boolean(v.invoice)) : false } })} /></div>
                  {v.kind === 'receipt' && v.gift?.source === 'self_buy' && <div className="field"><label title="Quà đơn vị tự mua: có hoá đơn VAT (thuế được khấu trừ) hay không — chọn rõ, không phụ thuộc thứ tự nhập số hoá đơn">Quà mua có VAT?</label><select className="select input" value={v.gift.hasVat ? '1' : '0'} onChange={(e) => set({ gift: { ...v.gift!, hasVat: e.target.value === '1' } })}><option value="1">Có hoá đơn VAT</option><option value="0">Không VAT (không hoá đơn)</option></select></div>}
                </>)}
                {v.kind === 'gift_in' && (
                  <div className="field"><label>Nguồn quà</label><select className="select input" value={v.gift?.source ?? 'ncc_extra'} onChange={(e) => set({ gift: { source: e.target.value as 'ncc_extra', program: v.gift?.program, hasVat: false } })}><option value="ncc_extra">NCC tặng ngoài hợp đồng</option><option value="ncc_program">NCC tặng theo chương trình</option></select></div>
                )}
                {/* [2026-11-20 khanhtd] MUA-HANG — khoản mục chi phí từ Danh mục khoản mục, để theo dõi / cộng chi phí mua theo khoản mục ở MH11 (đóng góp) */}
                {v.kind === 'cost' && <div className="field"><label title="Khoản mục ở Danh mục khoản mục — lọc và cộng chi phí mua theo khoản mục ở Tổng hợp mua hàng (MH11, thẻ Chi phí / thưởng). Chưa ghi vào sổ cái">Khoản mục</label>
                  <ListPicker items={kmItems(v.costItem)} value={v.costItem ?? ''} onChange={(c) => set({ costItem: c || undefined })} onAdd={(t) => setThemKm({ text: t, chon: (c) => set({ costItem: c || undefined }) })} addLabel="Thêm khoản mục" disabled={readOnly} placeholder={costItems.length ? 'Chọn khoản mục' : 'Chưa có khoản mục — khai ở Danh mục khoản mục'} emptyText="Không có khoản mục khớp" /></div>}
                {/* [2026-12-07 Nguyễn Văn Thủy] VD — loại khoản NCC cho: giảm giá hàng mua (Có 156, phần đã bán sang 632 khi tính giá vốn) hay hỗ trợ không gắn hàng (Có 711) — theo tài liệu kế toán (đóng góp) */}
                {v.kind === 'rebate' && !v.rebate && <div className="field span2"><label title="Giảm giá hàng mua: thưởng doanh số, chiết khấu sau mua, NCC hỗ trợ cước — giảm giá trị hàng của phiếu nhập (hàng còn tồn giảm 156, hàng đã bán giảm 632 khi tính giá vốn tháng). Hỗ trợ không gắn hàng: trưng bày, marketing bằng tiền, không xuất hoá đơn — thu nhập khác 711. Hỗ trợ có xuất hoá đơn dịch vụ cho NCC: lập ở Bán hàng (bán dịch vụ).">Loại khoản</label>
                  {/* [2026-12-15 Nguyễn Văn Thủy] CSTM — đủ 5 cách ghi sổ theo nhóm KT của chính sách (KT01–KT05) (đóng góp) */}
                  <select className="select input" value={v.rebateAs ?? 'goods'} onChange={(e) => { const x = e.target.value as RebateAs; set(x === 'goods' ? { rebateAs: undefined } : { rebateAs: x, refIds: [], allocation: undefined, ...(x === 'service' ? {} : { taxCode: undefined, invoice: undefined }) }); }}>
                    {(Object.keys(REBATE_AS_TEXT) as RebateAs[]).map((k) => <option key={k} value={k}>{REBATE_AS_TEXT[k]}</option>)}
                  </select></div>}
                {v.kind === 'rebate' && !khongGanHang(v) && <>
                  <div className="field"><label>Hoá đơn điều chỉnh giảm</label><select className="select input" value={v.taxCode ?? ''} onChange={(e) => set({ taxCode: e.target.value || undefined })}><option value="">Không có (không giảm VAT)</option><option value="V05">Có — VAT 5%</option><option value="V08">Có — VAT 8%</option><option value="V10">Có — VAT 10%</option></select></div>
                  {v.taxCode && <div className="field"><label>Số hoá đơn điều chỉnh</label><input className="input mono" value={v.invoice?.no ?? ''} onChange={(e) => set({ invoice: e.target.value ? { no: e.target.value.trim(), date: v.invoice?.date || v.docDate } : undefined })} /></div>}
                  {!v.rebate && <div className="field"><label>Phân bổ theo</label><select className="select input" value={v.basis ?? 'value'} onChange={(e) => set({ basis: e.target.value as 'value' | 'qty' })}><option value="value">Giá trị hàng</option><option value="qty">Số lượng</option></select></div>}
                </>}
                {/* [2026-12-15 Nguyễn Văn Thủy] CSTM — KT03 dịch vụ cho NCC: thuế GTGT đầu ra theo hoá đơn bên mình xuất; đối soát dự kiến – NCC xác nhận – chênh (đóng góp) */}
                {v.kind === 'rebate' && v.rebateAs === 'service' && <div className="field"><label title="Hoá đơn dịch vụ bên mình xuất cho NCC — ghi Có 3331">Thuế GTGT đầu ra</label><select className="select input" value={v.taxCode ?? ''} disabled={readOnly} onChange={(e) => set({ taxCode: e.target.value || undefined })}><option value="">Không chịu thuế / chưa xuất hoá đơn</option><option value="V05">VAT 5%</option><option value="V08">VAT 8%</option><option value="V10">VAT 10%</option></select></div>}
                {v.kind === 'rebate' && v.rebate && <div className="field span2"><label title="Đối soát với NCC: dự kiến (phần mềm tính theo chính sách) − NCC xác nhận (số ghi sổ). Chênh khác 0 thì ghi lý do.">Đối soát với NCC</label>
                  <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center', fontSize: 12.5 }}>
                    <span>Dự kiến <b>{vnd(v.rebate.expected ?? v.rebate.base ?? 0)}</b></span>
                    <span>NCC xác nhận <b>{vnd(v.amount ?? 0)}</b></span>
                    {(() => { const c = Math.round((v.rebate.expected ?? v.amount ?? 0) - (v.amount ?? 0)); return <span className={c ? 'mh-bad' : 'mh-ok'}>Chênh <b>{vnd(c)}</b></span>; })()}
                    <input className="input" style={{ flex: 1, minWidth: 200 }} placeholder="Lý do chênh (nếu có)" maxLength={500} disabled={readOnly} value={v.rebate.diffReason ?? ''} onChange={(e) => set({ rebate: { ...v.rebate!, diffReason: e.target.value || undefined } })} />
                  </div></div>}
                {v.kind === 'cost' && v.purchaseCost && <div className="field"><label>Phân bổ theo</label><select className="select input" value={v.basis ?? 'value'} onChange={(e) => set({ basis: e.target.value as 'value' | 'qty' })}><option value="value">Giá trị hàng</option><option value="qty">Số lượng</option></select></div>}
                {isOrder && <>
                  <div className="field"><label>Ngày giao hàng</label><NgayInput className="input" value={v.deliveryDate ?? ''} onChange={(e) => set({ deliveryDate: e.target.value || undefined })} /></div>
                  <div className="field"><label title="Ngân sách mua của đơn — tự lấy theo hạn mức công nợ còn lại (của hợp đồng đã chọn; ngoài hợp đồng thì hạn mức chung của NCC), sửa tay được. Chỉ để ước lượng, không chặn (vượt hạn mức thì Kiểm tra báo)">Ngân sách mua</label><input className="input num" value={fmt(v.budget)} placeholder="vd 80.000.000" title={hmCredit ? `Hạn mức công nợ còn ${vnd(hmCon ?? 0)} — ${hmNhan}${v.budget ? ` · ${v.budget - calc.beforeTax >= 0 ? 'còn' : 'vượt'} ${vnd(Math.abs(v.budget - calc.beforeTax))} so tổng sau CK chưa thuế` : ''}` : undefined} onChange={(e) => set({ budget: num(e.target.value) || undefined })} />
                    {/* [2026-11-25 12:00 AM Nguyễn Văn Thủy] ngân sách gọn: đã có số thì chỉ ô số (chi tiết rê chuột), vượt thì báo đỏ; chưa có thì gợi ý hạn mức / khai hạn mức (đóng góp) */}
                    {v.budget ? (v.budget - calc.beforeTax < 0 && <span style={{ fontSize: 11.5, fontWeight: 700, color: '#dc2626' }} title="So tổng sau CK, chưa thuế">Vượt {vnd(calc.beforeTax - v.budget)}</span>)
                      : hmCredit ? <span className="muted" style={{ fontSize: 11 }} title={`Hạn mức ${vnd(hmCredit.limit)} − nợ đang có ${vnd(hmCredit.current)} − đơn / phiếu đang chờ ${vnd(hmCredit.openOrders)} — ${hmNhan}`}>Hạn mức còn <b>{vnd(hmCon ?? 0)}</b>{!readOnly && <button type="button" className="btn btn-xs" style={{ marginLeft: 4 }} onClick={() => { budgetAuto.current = hmCon; set({ budget: hmCon }); }}>Lấy</button>}</span>
                      : a && <span className="muted" style={{ fontSize: 11 }}>{v.contractCode
                        ? <>Chưa khai hạn mức — <Link to={hopDongPath(v.contractCode, 'dieu-khoan')} target="_blank" title="Mở hợp đồng, bước Điều khoản hợp đồng → Công nợ & điều khoản thanh toán → Hạn mức công nợ">khai ở hợp đồng</Link></>
                        : 'NCC chưa thiết lập hạn mức công nợ'}</span>}</div>
                </>}
                </NhomThongTin>
                <div className="uxc-khoi-o">
                {v.kind !== 'gift_out' && v.partnerCode && true && (
                  <div className="field span2"><label title="Hợp đồng mua ký với NCC: giá, chiết khấu, hạn thanh toán lấy theo hợp đồng; bút toán, công nợ mang số hợp đồng (xem Công nợ theo hợp đồng MH30). Đơn / phiếu mới tự gợi ý hợp đồng đang hiệu lực; phiếu lập từ đơn theo hợp đồng của đơn">Hợp đồng</label>
                    {/* [2026-11-25 12:00 AM Nguyễn Văn Thủy] ô chọn hợp đồng dùng chung, có nút + thêm hợp đồng ngay tại phiếu (đóng góp) */}
                    {(() => {
                      // [2026-12-07 Nguyễn Văn Thủy] VD — phiếu theo đơn đặt: hợp đồng lấy theo đơn, khoá ô (đổi ở đơn đặt, hoặc bỏ chọn đơn để mua lẻ theo hợp đồng) (đóng góp)
                      const don = (v.kind === 'receipt' || v.kind === 'prepayment') ? orders.find((x) => x.id === v.refIds?.[0]) : undefined;
                      return <>
                        <ChonHopDong partnerCode={v.partnerCode} value={v.contractCode ?? ''} docDate={v.docDate} branchCode={v.branchCode} legacy={!v.id.startsWith('new-') && !v.contractCode} disabled={readOnly} onChange={(c) => { hdTouched.current = true; set({ contractCode: c || undefined }); }} />
                        {don && !readOnly && <span className="muted" style={{ fontSize: 11 }} title="Gợi ý theo hợp đồng của đơn đặt — đổi sang hợp đồng khác được, chỉ để đối chiếu giá">{don.contractCode && don.contractCode !== v.contractCode ? `Đơn ${don.docNo} theo hợp đồng ${don.contractCode}` : `Theo đơn ${don.docNo}`}</span>}
                        {don && !don.contractCode && !readOnly && <span className="mh-warn" style={{ fontSize: 11 }} title="Đơn đặt nên theo hợp đồng: vào đơn đặt chọn hợp đồng rồi lập lại phiếu">Đơn {don.docNo} chưa có hợp đồng — vào đơn đặt chọn hợp đồng</span>}
                      </>;
                    })()}
                    {/* [2026-11-25 12:00 AM Nguyễn Văn Thủy] bỏ dòng Hạn thanh toán dưới ô hợp đồng (hạn thanh toán ở khối Tổng tiền, Trợ lý); nút Lấy từ hợp đồng ở thanh công cụ bảng hàng (đóng góp) */}
                    {/* [2026-12-22 04:10 PM Võ Hoàng] S047-19 — lát B: cảnh báo hợp đồng không còn hiệu lực theo mã tình trạng, không so chữ (đóng góp) */}
                    {hd && tinhTrangHd(hd) !== 'active' && !readOnly && <span className="mh-warn" style={{ fontSize: 11 }}>Hợp đồng {hd.statusText.toLowerCase()}{hd.endDate ? ` (đến ${dmy(hd.endDate)})` : ''}</span>}
                    {/* [2026-11-25 12:00 AM Nguyễn Văn Thủy] hợp đồng áp cho chi nhánh khai hoặc chi nhánh con của nó; đơn đặt xét các chi nhánh NHẬN (không xét chi nhánh lập chứng từ) (đóng góp) */}
                    {hd && hd.branchCodes.length > 0 && !readOnly && (() => { const ngoai = (isOrder ? nhanDs : [v.branchCode]).filter((b) => b && !hdApCho(hd.branchCodes, b));
                      return ngoai.length ? <span className="mh-warn" style={{ fontSize: 11 }} title={`Hợp đồng ${hd.code} khai ${hd.branchCodes.length} chi nhánh — sửa ở hợp đồng (bước Thông tin hợp đồng) nếu cần áp thêm`}>Hợp đồng không áp cho chi nhánh {isOrder ? 'nhận ' : ''}{ngoai.join(', ')}</span> : null; })()}
                  </div>
                )}
                                {(v.kind === 'receipt' || v.kind === 'prepayment') && true && (
                  <div className="field span2"><label>Theo đơn đặt hàng</label>
                    <OChonChungTu nutChon={false} disabled={readOnly} count={orders.length} onOpen={() => setChon('don')} onClear={() => set({ refIds: [] })}
                      text={(() => { const d = orders.find((x) => x.id === v.refIds?.[0]); return d ? `${d.docNo} · ${dmy(d.docDate)} · ${vnd(d.totals.total)}${d.note ? ` · ${d.note}` : ''}` : undefined; })()}
                      placeholder={v.kind === 'receipt' ? '— không theo đơn (nhập ngoài đơn) —' : '— không —'} />
                    {/* Chọn đơn chỉ gắn đơn; muốn lấy hàng thì bấm nút này: phần còn lại của đơn + hàng tặng (như lập từ màn đơn). */}
                    {v.kind === 'receipt' && !readOnly && (() => { const d = orders.find((x) => x.id === v.refIds?.[0]); return d ? (
                      <button type="button" className="btn btn-sm" style={{ marginTop: 4 }} title="Chép phần còn lại của đơn (gồm cả hàng tặng) vào phiếu — thay các dòng đang có"
                        onClick={() => { if (linesBlank || window.confirm(`Thay các dòng hàng đang có bằng phần còn lại của đơn ${d.docNo} (gồm cả hàng tặng)?`)) copyLines(d); }}>Chép hàng từ đơn {d.docNo}</button>
                    ) : null; })()}
                  </div>
                )}
                {/* [2026-12-13 Nguyễn Văn Thủy] bỏ ô Lý do nhập ngoài đơn — Diễn giải đã đủ ý; lý do tự lấy theo Diễn giải (đóng góp) */}
                {/* [2026-12-07 11:05 PM Nguyễn Văn Thủy] VD — TH2: quà không hoá đơn chọn phiếu nhập đi kèm → sổ chứng từ thụt dưới phiếu nhập (đóng góp) */}
                {(v.kind === 'return' || v.kind === 'exchange' || v.kind === 'payment' || v.kind === 'gift_in') && (
                  <div className="field span2"><label>{v.kind === 'payment' ? 'Trả cho phiếu nhập (chọn nhiều phiếu, ưu tiên trừ trước)' : v.kind === 'gift_in' ? 'Đi kèm phiếu nhập' : 'Phiếu nhập gốc'}</label>
                    <OChonChungTu nutChon={false} disabled={readOnly} count={receipts.length} onOpen={() => setChon('phieu')} onClear={() => set({ refIds: [] })}
                      text={(() => {
                        if (v.kind === 'payment') return refList.length ? `${refList.length} phiếu: ${refList.map((d) => `${d.docNo} (CN ${d.branchCode})`).join(', ')} · còn nợ ${vnd(debtRef)}` : undefined;
                        const d = receipts.find((x) => x.id === v.refIds?.[0]); return d ? `${d.docNo} · CN ${d.branchCode} · ${dmy(d.docDate)} · ${vnd(d.totals.total)}${d.invoice?.no ? ` · HĐ ${d.invoice.no}` : ''}` : undefined; })()}
                      placeholder={`— ${v.kind === 'payment' ? 'trừ theo hạn sớm trước' : 'không'} —`} />
                    {/* [2026-12-12 10:30 AM Nguyễn Văn Thủy] DOITRA — mức đổi trả đã dùng / còn được trả theo hợp đồng, thấy ngay khi lập phiếu trả (đóng góp) */}
                    {(v.kind === 'return' || v.kind === 'exchange') && (() => {
                      const u = checks.find((c) => c.code === 'return_usage');
                      if (!u) return null;
                      const vuot = checks.filter((c) => c.code === 'return_ratio');
                      return <div style={{ marginTop: 4, fontSize: 12, color: vuot.length ? '#9a4a00' : 'var(--ok)' }} title={vuot.map((c) => c.text).join('\n') || 'Trong mức đổi trả của hợp đồng'}>
                        {vuot.length ? '⚠ ' : '✓ '}{u.text}{vuot.length ? ` · ${vuot.length} điểm vượt điều kiện (xem Trợ lý)` : ''}</div>;
                    })()}
                  </div>
                )}
                {((v.kind === 'rebate' && !v.rebate && !khongGanHang(v))) && (
                  <div className="field span4"><label>Phiếu nhập được giảm giá (*) — chọn một hay nhiều phiếu</label>
                    {/* [2026-12-07 Nguyễn Văn Thủy] VD 8b — chọn phiếu nhập bằng hộp Chọn chứng từ (tìm, lọc ngày, tích nhiều) thay danh sách ô tích dài (đóng góp) */}
                    <OChonChungTu nutChon={false} disabled={readOnly} count={phanBoDs.length} onOpen={() => setChon('phan-bo')} onClear={() => set({ refIds: [] })}
                      text={(v.refIds ?? []).length ? (() => { const ds = phanBoDs.filter((d) => (v.refIds ?? []).includes(d.id)); return `${ds.length} phiếu: ${ds.map((d) => d.docNo).join(', ')} · tiền hàng ${vnd(ds.reduce((t, d) => t + d.totals.beforeTax, 0))}`; })() : undefined}
                      placeholder={phanBoDs.length ? '— chọn phiếu nhập —' : `Chưa có phiếu nhập đã duyệt${v.kind === 'rebate' ? ' của nhà cung cấp này' : ''}`} />
                  </div>
                )}
                </div>
                </div>
              </ChungTuHeader>
            </fieldset>

            {/* [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — dải chuỗi điều chỉnh: phiếu trước / phiếu gốc / phiếu sau, bấm để mở (đóng góp) */}
            {dcTruoc && <div className="alert alert-info" style={{ margin: '0 0 8px' }}>
              <b>{dcMoi ? 'Lập phiếu điều chỉnh' : 'Phiếu điều chỉnh'}</b> cho <MoPhieuMua id={dcTruoc.id} docNo={dcTruoc.docNo} onOpen={onOpen} />
              {dcTruoc.rootDocNo && dcTruoc.rootDocNo !== dcTruoc.docNo && <> · phiếu gốc <MoPhieuMua id={dcTruoc.rootId ?? ''} docNo={dcTruoc.rootDocNo} onOpen={onOpen} /></>}.{' '}
              {v.status === 'approved' ? <>Đã ghi sổ — phiếu {dcTruoc.docNo} đã đảo bút toán (số âm) và chuyển <b>Đã được điều chỉnh</b>.</>
                : v.status === 'cancelled' ? <>Phiếu điều chỉnh đã huỷ — phiếu {dcTruoc.docNo} giữ nguyên.</>
                : dcMoi ? <>Chưa bấm <b>Ghi</b> / <b>Ghi sổ điều chỉnh</b> thì chưa có gì; <b>Huỷ thao tác</b> để bỏ. Ghi sổ phiếu này: phiếu {dcTruoc.docNo} bị đảo bút toán (số âm), chuyển <b>Đã được điều chỉnh</b>; số phiếu mới cấp tiếp theo dải.</>
                : <>Còn nháp — phiếu {dcTruoc.docNo} vẫn ghi sổ như cũ tới khi bấm <b>Ghi sổ điều chỉnh</b>.</>}
              <div className="row" style={{ marginTop: 6, gap: 6, alignItems: 'center' }}><label style={{ whiteSpace: 'nowrap' }}>Lý do điều chỉnh</label>
                {dcMoi ? <input className="input" style={{ flex: 1 }} value={dcTruoc.reason} placeholder={`Điều chỉnh phiếu ${dcTruoc.docNo}`} onChange={(e) => set({ adjustOf: { ...dcTruoc, reason: e.target.value } } as Partial<PDoc>)} />
                  : <span>{dcTruoc.reason}</span>}</div>
            </div>}
            {stored?.adjustedBy && <div className="alert alert-warn" style={{ margin: '0 0 8px' }}>
              {stored.adjustedBy.posted
                ? <><b>Đã được điều chỉnh</b> bởi phiếu <MoPhieuMua id={stored.adjustedBy.id} docNo={stored.adjustedBy.docNo} onOpen={onOpen} /> ({stored.adjustedBy.by}, ghi sổ {new Date(stored.adjustedBy.postedAt ?? stored.adjustedBy.at).toLocaleString('vi-VN')}) — bút toán phiếu này đã đảo{stored.adjustedBy.docNos?.length ? ` (${stored.adjustedBy.docNos.join(', ')})` : ''}. Xem cả chuỗi ở thẻ <b>Lịch sử điều chỉnh</b>.</>
                : <><b>Đang điều chỉnh</b>: phiếu điều chỉnh <MoPhieuMua id={stored.adjustedBy.id} docNo={stored.adjustedBy.docNo} onOpen={onOpen} /> còn nháp ({stored.adjustedBy.by}) — phiếu này vẫn ghi sổ tới khi phiếu điều chỉnh ghi sổ.</>}
            </div>}
            {stored?.huy && <div className="alert alert-warn" style={{ margin: '0 0 8px' }}>
              <b>Đã huỷ</b> — {stored.huy.reason} · {stored.huy.by}, {new Date(stored.huy.at).toLocaleString('vi-VN')}{stored.huy.docNos?.length ? <> · đã đảo bút toán {stored.huy.docNos.join(', ')}</> : null}. Chứng từ đã khoá.
            </div>}
            {stored?.adjust && <div className="alert alert-warn" style={{ margin: '0 0 8px' }} title="Bút toán bản đã duyệt vẫn nằm trong sổ. Duyệt bản này: phần mềm đảo bút toán cũ (số âm) rồi ghi bút toán mới, cùng chứng từ kế toán">
              <b>Đang điều chỉnh phiếu đã ghi sổ</b> — sổ vẫn theo bản đã duyệt ({stored!.adjust!.fromDocNos.join(', ') || 'chứng từ cũ'}) cho tới khi duyệt bản này. Lý do: {stored!.adjust!.reason} · {stored!.adjust!.by}, {new Date(stored!.adjust!.at).toLocaleString('vi-VN')}
            </div>}
            {/* [2026-12-13 Nguyễn Văn Thủy] luồng Nháp ⇄ Ghi sổ: vượt hạn mức công nợ chỉ cảnh báo, không còn duyệt ngoại lệ — kế toán quyết ghi sổ (đóng góp) */}
            {!closed && checks.some((c) => c.code === 'credit_exceeded') && <div className="alert alert-warn mh-vuot-han-muc">
              <b>Vượt hạn mức công nợ NCC</b>
              <span>{checks.filter((c) => c.code === 'credit_exceeded').map((c) => c.text).join(' · ')}</span>
            </div>}
            {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — thẻ phần chi tiết như mẫu: Hàng tiền · Chi phí; bên phải biểu tượng Trợ lý + Chiết khấu. Hoá đơn / phiếu chi ở thẻ trên cùng (đóng góp) */}
            {/* [2026-12-26 10:34 AM Võ Hoàng] S047-49 — lát 3: thẻ dưới qua ChungTuTabs kieu="duoi" của khung chung; ô phải (Trợ lý, Chiết khấu) giữ nguyên (đóng góp) */}
            {tab !== 'chi' && <ChungTuTabs kieu="duoi" style={{ padding: 0, marginBottom: 0 }} tabs={tabsDuoi.map(([k, l]) => ({ id: k, label: l, active: tab === k || (k === 'hang' && tab === 'hoa-don') }))}
              onChange={(k) => setTab(k === 'hang' && tab === 'hoa-don' ? 'hoa-don' : k as Tab)} phai={<>
                {/* [2026-12-16 Nguyễn Văn Thủy] TROLY — giữ icon cảnh báo cạnh bảng cho người quen kiểu cũ; cùng mở Trợ lý thông minh ở mép phải (đóng góp) */}<button type="button" className="cx-robot" data-view-ok onClick={() => doiTroLy(false)} title="Trợ lý thông minh: kiểm tra phiếu, cảnh báo, gợi ý sửa" aria-label="Trợ lý thông minh"><Bot size={18} />{soTroLy > 0 && <i className={blocking.length ? 'bad' : ''}>{soTroLy}</i>}</button>
                    {isGoods && !isGiftDoc && v.kind !== 'order' && <span className="ct-ck cx-ck" title="Chiết khấu thương mại: theo từng mặt hàng (gõ ở cột CK của dòng); theo % trên cả hoá đơn (mọi dòng cùng %); hoặc một số tiền trên tổng hoá đơn (phần mềm rải xuống từng dòng theo giá trị). Thêm / sửa dòng thì tự tính lại">
                      <b>Chiết khấu</b>
                      <select className="select input" value={cachCk} disabled={readOnly} title={readOnly ? 'Phiếu đã ghi sổ: không đổi' : 'Cách tính chiết khấu'} onChange={(e) => { const m = e.target.value; setCkDong(m === 'dong'); set(m === 'dong' || m === 'khong' ? { discountMode: undefined, lines: v.lines.map((l) => (l.lineType === 'buy' ? { ...l, discountPct: m === 'khong' ? 0 : undefined, discountAmt: undefined } : l)) } : { discountMode: { mode: m as 'pct' | 'amount', value: v.discountMode?.value ?? 0 } }); }}>
                        <option value="khong">Không chiết khấu</option><option value="dong">Theo mặt hàng</option><option value="pct">Theo % hóa đơn</option><option value="amount">Theo số tiền trên tổng hóa đơn</option>
                      </select>
                      {v.discountMode && <><NumInput style={{ width: v.discountMode.mode === 'pct' ? 64 : 120 }} decimals={v.discountMode.mode === 'pct' ? 2 : 0} value={v.discountMode.value || null} disabled={readOnly} title={readOnly ? 'Phiếu đã duyệt: không đổi' : v.discountMode.mode === 'pct' ? 'Tỷ lệ % chiết khấu trên cả hoá đơn' : 'Số tiền chiết khấu (chưa thuế) trên tổng hoá đơn'}
                        onChange={(n) => set({ discountMode: { ...v.discountMode!, value: Math.max(0, v.discountMode!.mode === 'pct' ? Math.min(100, n ?? 0) : n ?? 0) } })} /><span>{v.discountMode.mode === 'pct' ? '%' : 'đ'}</span></>}
                      {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — theo số tiền trên tổng hoá đơn: ngăn Phân bổ chiết khấu chọn phương pháp (đóng góp) */}
                      {v.discountMode?.mode === 'amount' && <button type="button" className="btn btn-sm" data-view-ok onClick={() => setPhanBoCk(true)} title="Chia số tiền chiết khấu vào từng dòng theo số lượng, giá trị hoặc tự nhập">Phân bổ chiết khấu{v.discountMode.basis === 'so_luong' ? ' (số lượng)' : v.discountMode.basis === 'tu_nhap' ? ' (tự nhập)' : ''}</button>}
                    </span>}
              </>} />}

            {tab === 'chi-phi' && <ChiPhiMuaHang phieu={v} docs={data.docs} onOpen={onOpen} luuTruoc={luuNhap} mdChiPhi={mdChiPhi} />}
            {(tab === 'hang' || tab === 'hoa-don') && v.kind === 'cost' && <DongDichVu lines={v.lines.length ? v.lines : [dongDichVuMoi('dv1')]} calc={calc.lines} readOnly={readOnly} chiPhiMua={Boolean(v.purchaseCost)} ngayCt={v.docDate} newKey={newKey} goiY={AC ? { expense: AC.expense, payable: AC.payable, vatIn: AC.vatIn } : undefined} onChange={(ls) => set({ lines: ls })} />}
            {(tab === 'hang' || tab === 'hoa-don') && v.kind !== 'cost' && (<>
              {(v.kind === 'receipt' || v.kind === 'order') && <KhuyenMaiBar rows={board} note={promoOn ? promoNote : []} onOpen={() => setPromoOpen(true)} />}
              {v.kind === 'receipt' && v.stockReceiptKey && <div className="alert alert-info" data-view-ok style={{ margin: '0 0 6px', fontSize: 12.5, display: 'flex', gap: 8, alignItems: 'center' }}>
                <span>Hoàn thiện <b>phiếu nhập kho {nkNo || '(đã nhập trước)'}</b> — hàng đã vào kho ở phiếu đó. Chứng từ này ghi giá thực, hoá đơn, công nợ; duyệt thì phiếu nhập cập nhật giá, <b>không nhập kho lần hai</b>. Mã và số lượng phải đúng phiếu nhập.</span>
                {!readOnly && <button type="button" className="btn btn-xs" style={{ marginLeft: 'auto' }} title="Bỏ liên kết phiếu nhập kho — chứng từ trở thành mua hàng nhập kho bình thường" onClick={() => { setNkNo(''); set({ stockReceiptKey: undefined }); }}>Bỏ liên kết</button>}
              </div>}
              {isOrder && v.lines.length > 0 && <div className="row" data-view-ok style={{ gap: 6, marginBottom: 6, alignItems: 'center' }}>
                <button type="button" className="btn btn-sm" disabled={!v.partnerCode} onClick={() => setMauNcc(true)} title="Xem đơn theo mẫu Excel gửi NCC (màu, cột như mẫu quen dùng)">Xem mẫu đơn gửi NCC</button>
                <button type="button" className="btn btn-sm" disabled={!v.partnerCode} onClick={() => void xuatMauNcc(v, mauInfo(), mauParts())} title={deliveryBranches(v).length > 1 ? `Tải tệp Excel đúng mẫu gửi NCC — mỗi chi nhánh nhận một sheet (${deliveryBranches(v).length} sheet)` : 'Tải tệp Excel đúng mẫu để gửi NCC'}>Xuất Excel mẫu NCC</button>
                {v.lines.some((l) => !l.sku) && <span className="badge badge-warn">{v.lines.filter((l) => !l.sku).length} dòng hàng mới chưa có mã — gắn mã khi hàng về</span>}
              </div>}
              {isOrder && <>
                {/* [2026-11-25 10:50 PM Nguyễn Văn Thủy] MH-NHAN — tab chi nhánh nhận (như các hoá đơn ở màn bán hàng): một đơn, khuyến mại tính trên cả đơn; mỗi tab
                    xem / thêm dòng của chi nhánh đó, quà tự áp đi theo hàng mua về đúng chi nhánh (đóng góp) */}
                <div className="row" data-view-ok style={{ gap: 8, marginBottom: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span title="Một chi nhánh nhận hàng cho cả đơn: chi nhánh lập chứng từ hoặc chi nhánh con cháu của nó (nhiều cấp). Mọi dòng hàng giao về chi nhánh này" style={{ fontWeight: 600, fontSize: 13, color: 'var(--nav, #2457B3)', whiteSpace: 'nowrap' }}>Chi nhánh nhận hàng (*)</span>
                  {chuaChonNhan ? <span className="muted" style={{ fontSize: 13 }}>chọn Chi nhánh lập chứng từ ở đầu đơn trước</span>
                    : readOnly || !v.branchCode ? <span><span className="mono">{nhanMacDinh}</span> {names.branchName(nhanMacDinh)}</span>
                    : <span style={{ minWidth: 320 }}><ChonNhieuChiNhanh mot goc={v.branchCode} chiGom={chiGomHd} value={[nhanMacDinh]} placeholder="Chọn chi nhánh nhận hàng" onChange={datNhan} /></span>}
                  {cnTabs.length > 1 && <span className="badge badge-warn" title="Đơn lập trước khi đổi sang một chi nhánh nhận — chọn lại chi nhánh nhận để gộp mọi dòng về một nơi">đơn cũ {cnTabs.length} chi nhánh nhận: {cnTabs.join(', ')}</span>}
                </div>
                {cnTab && (() => {
                  const khos = [...new Set(v.lines.filter((l) => branchOfLine(l) === cnTab).map((l) => l.warehouseCode ?? '').filter(Boolean))];
                  const n = benNhan(cnTab, khos);
                  return <div className="muted" data-view-ok style={{ fontSize: 12.5, margin: '0 0 6px' }} title="Thông tin bên nhận in trên mẫu đơn gửi NCC của chi nhánh này">
                    Đơn vị nhận: <b>{n.donVi}</b>{n.mst ? <> · MST <b>{n.mst}</b></> : null}{n.diaChi ? <> · {n.diaChi}</> : null}{n.dienThoai ? <> · ĐT {n.dienThoai}</> : null}{khos.length ? <> · giao tại kho {khos.join(', ')}</> : null}
                  </div>;
                })()}
              </>}
              {chuaChonNhan ? <div className="empty" style={{ padding: 24 }}>Chọn <b>Chi nhánh lập chứng từ</b> ở đầu đơn — chi nhánh nhận hàng mặc định là chi nhánh đó, đổi được sang chi nhánh con cháu.</div> : <>
              {/* [2026-12-14 11:40 AM Nguyễn Văn Thủy] UXMH — chế độ xem / phiếu đã ghi sổ: vẫn có nút ẩn / hiện cột như lúc lập (thanh công cụ bảng chỉ hiện khi sửa) (đóng góp) */}
              {readOnly && isGoods && <div className="lines-bar" data-view-ok><span style={{ flex: 1 }} />{nutCot}</div>}
              <fieldset disabled={readOnly} className="mh-lines-wrap" style={{ border: 0, padding: 0, margin: 0 }}>
                {!readOnly && isOrder && !cnTab && <div className="muted" style={{ fontSize: 12.5, margin: '2px 0 6px' }}>Đơn cũ giao nhiều chi nhánh — chọn lại Chi nhánh nhận hàng ở trên để gộp về một nơi rồi mới thêm hàng.</div>}
                {!readOnly && (!isOrder || cnTab) && (
                  <div className="lines-bar">
                    <button className="btn btn-sm btn-primary" onClick={() => setPickGoods({ text: '', lineType: 'buy' })} title="Mở danh mục mặt hàng: gõ tên không dấu / mã hoặc quét mã, bấm vào dòng là thêm (phím tắt F3)">+ Thêm {isGiftDoc ? 'quà' : 'hàng'} <kbd>F3</kbd></button>
                    {(() => {
                      const lay = [
                        ...(hd && (v.kind === 'order' || v.kind === 'receipt') ? [{ key: 'hd', label: `Hợp đồng ${hd.code} (giá theo hợp đồng)`, onClick: () => setFillHd(true) }] : []),
                        ...(!isGiftDoc && v.partnerCode && (v.kind === 'order' || v.kind === 'receipt' || v.kind === 'return') ? [{ key: 'ncc', label: 'Mặt hàng của nhà cung cấp', onClick: () => setFill(true) }] : []),
                        ...(!isGiftDoc && lastOfPartner && linesBlank ? [{ key: 'truoc', label: `Chép dòng hàng của ${tenPhieuTruoc} ${lastOfPartner.docNo} (${dmy(lastOfPartner.docDate)})`, onClick: () => copyLines(lastOfPartner) }] : []),
                        ...(v.kind === 'receipt' && v.partnerCode && hdMode !== 'none' && nccInvoices.length ? [{ key: 'hdncc', label: (() => { const x = v.invoice?.no ? nccInvoices.find((i) => sameInvoice(i, { no: v.invoice!.no, series: v.invoice!.serial })) : undefined; return x ? `Hoá đơn NCC ${invoiceLabel(x)} (đang dùng) — chọn hoá đơn khác` : `Hoá đơn NCC (${nccInvoices.length})`; })(), onClick: () => setChon('hoa-don') }] : []),
                        ...(v.kind === 'receipt' && !v.refIds?.length ? [{ key: 'nk', label: 'Phiếu nhập kho đã nhập trước (hàng về trước chứng từ)', onClick: () => setChonNk(true) }] : []),
                        { key: 'excel', label: 'Tệp Excel', onClick: () => setExcelLines(true) },
                      ];
                      return <NutMenu className="btn btn-sm ct-link" align="left" label="Lấy từ" title="Đổ dòng hàng từ hợp đồng, mặt hàng của NCC, phiếu trước hoặc tệp Excel" items={lay} />;
                    })()}
                    {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — cách hiện cột Mã / Tên hàng: theo danh mục bên mình hay theo hoá đơn NCC (lập từ hoá đơn chọn "theo tên hàng trên hoá đơn" thì mặc định theo NCC) (đóng góp) */}
                    {coHang && <span className="ct-ten-hien" data-view-ok><span className="muted">Tên hàng</span><select className="select input" value={v.tenHienThi ?? 'minh'} title="Cột Mã hàng / Tên hàng hiện theo danh mục bên mình hay theo hoá đơn NCC — chỉ là cách xem, dòng luôn mang mã bên mình"
                      onChange={(e) => set({ tenHienThi: e.target.value === 'ncc' ? 'ncc' : undefined })}><option value="minh">Theo danh mục</option><option value="ncc">Theo hoá đơn NCC</option></select></span>}
                    {!isGiftDoc && v.kind !== 'return' && v.kind !== 'exchange' && <button className="btn btn-sm ct-link" onClick={() => setPickGoods({ text: '', lineType: 'gift_consumer' })} title="Quà NCC tặng thêm ngoài chương trình. Quà theo chương trình phần mềm tự thêm">+ Quà ngoài chương trình</button>}
                    {isGoods && (() => {
                      const i = v.lines.findIndex((l) => l.lineKey === selKey);
                      if (i < 0 || i >= v.lines.length - 1) return null;
                      const chep = (f: (l: PLine) => Partial<PLine>) => setV((x) => { const k = x.lines.findIndex((l) => l.lineKey === selKey); if (k < 0) return x; const goc = f(x.lines[k]!); return { ...x, lines: x.lines.map((l, j) => (j > k && l.lineType === 'buy' && l.sku ? { ...l, ...goc } : l)) }; });
                      return <NutMenu className="btn btn-sm ct-link" label="Chép xuống dòng dưới" title="Chép giá trị của dòng đang chọn xuống mọi dòng hàng mua bên dưới"
                        items={[{ key: 'thue', label: 'Thuế suất', onClick: () => chep((l) => ({ taxCode: l.taxCode })) }, { key: 'gia', label: 'Đơn giá', onClick: () => chep((l) => ({ price: l.price })) },
                          { key: 'ck', label: 'Chiết khấu %', onClick: () => chep((l) => ({ discountPct: l.discountPct, discountAmt: undefined })) }]} />;
                    })()}
                    <span style={{ flex: 1 }} />
                    {isGoods && nutCot}
                  </div>
                )}
                {/* Bảng hàng tự cuộn trong khung (cao theo màn hình): tiêu đề cột đứng yên, thanh cuộn ngang luôn thấy, phần đầu phiếu không bị cuộn mất. */}
                {choGhiTang && <div className="alert alert-info" style={{ margin: '4px 0' }}>
                  <b>Chờ ghi tăng:</b> các dòng ghi Nợ {tkCho ?? <span className="text-warn">TK đầu 2411 (hệ thống tài khoản chưa có — khai ở Danh mục tài khoản)</span>}, không khai thẻ trên phiếu.
                  Sau khi duyệt, người quản lý tài sản lập thẻ ở phân hệ Tài sản › Lập thẻ từ chứng từ; mỗi thẻ ghi Nợ TK nguyên giá / Có {tkCho ?? '2411'}. Cuối kỳ xem Số dư chờ ghi tăng.
                </div>}
                {theCanKhai && !readOnly && (() => { const n = v.lines.filter((l) => l.lineType === 'buy' && l.qty > 0 && !(l.assetCodes ?? []).length).length; return n > 0 && (
                  <div className="alert alert-warn" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0' }}>
                    <span style={{ flex: 1 }}>Còn <b>{n}</b> dòng chưa khai {loaiThe === 'fixed_asset' ? 'thẻ tài sản' : loaiThe === 'tool' ? 'thẻ CCDC' : 'thẻ chi phí trả trước'} — khai xong mới duyệt được phiếu.</span>
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => setKhaiThe('*')}>Khai thẻ cả phiếu</button>
                  </div>); })()}
                {danBao && <div className={`alert ${danBao.ok ? 'alert-ok' : 'alert-warn'}`} style={{ margin: '4px 0', cursor: 'pointer' }} title="Bấm để ẩn" onClick={() => setDanBao(null)}>{danBao.text}</div>}
                <div className="mh-lines-box" ref={hopBang}>
                  <table className="mh-lines" style={{ minWidth: 1100 }}>
                    <thead><tr>{xepCot([
                      ['#', <th data-minw="56">#</th>],
                      ['chieu', v.kind === 'exchange' && <th>Chiều</th>],
                      ['xuatvat', coCotXuatVat && <th className="center" style={{ width: 52 }} title={t('ketoan:vat.purchase_col_tip')}>{t('ketoan:vat.export')}{phieuZ ? <input type="checkbox" style={{ display: 'block', margin: '2px auto 0' }} checked={false} disabled title={t('ketoan:vat.z_doc_all')} /> : !readOnly && !khoaXuatVat && dongCoMa.length > 0 && <input type="checkbox" style={{ display: 'block', margin: '2px auto 0' }} title={t('ketoan:vat.toggle_all')} checked={soDongBoTich === 0} onChange={(e) => { if (!quyenXuatVat) { window.alert(MSG_XUAT_VAT_KHONG_QUYEN); return; } set({ lines: v.lines.map((l) => ({ ...l, xuatVat: e.target.checked })) }); }} />}</th>],
                      ['loai', co('loai') && <th title="Tự nhận theo mã hàng (quy tắc mã hàng) và đơn giá: giá 0 = hàng tặng">Loại hàng</th>],
                      ['ma', <th title="Mã hàng bên mình — hàng NCC chưa ghép mã phải ghép (huấn luyện) mới ghi sổ được; Ghi nháp thì thoải mái">Mã hàng</th>],
                      ['ten', <th>{v.tenHienThi === 'ncc' ? 'Tên hàng (theo hoá đơn NCC)' : 'Tên hàng'}</th>],
                      ['dvt', <th>ĐVT</th>],
                      ['cn', co('cn') && <th title="Chi nhánh nhận hàng của dòng — trống = chi nhánh đầu đơn. Đơn giao nhiều chi nhánh: mỗi chi nhánh nhận lập phiếu nhập riêng phần của mình">Chi nhánh nhận</th>],
                      ['kho', co('kho') && <th title="Kho của dòng — trống = theo đầu phiếu (Phân kho / Giao tại kho)">{isOrder ? 'Giao tại kho' : 'Kho'}</th>],
                      ['km', co('km') && <th title="Khoản mục chi phí của dòng — trống = theo khoản mục đầu phiếu">Khoản mục</th>],
                      ['sl', <th className="num" data-minw="104" style={{ minWidth: 104 }}>Số lượng</th>],
                      ['ton', co('ton') && <th title="Phân tích thông minh: số liệu tồn chụp lúc thêm hàng / lưu đơn (Phân tích đặt hàng MH02)">Phân tích tồn</th>],
                      ['conlai', co('conlai') && <th className="num" title={`SL đơn ${donGoc?.docNo ?? ''} còn phải nhập${donNhieuCN ? ` ở chi nhánh ${v.branchCode}` : ''} sau khi trừ SL đang nhập trên phiếu này, theo ĐVT của dòng (rê chuột từng ô xem trước / sau)`}>Còn phải nhập (đơn)</th>],
                      ['theohd', co('theohd') && <th className="num" title="Cộng dồn SL các hoá đơn của phiếu (hoá đơn đã lưu ở MH22), theo ĐVT của dòng">SL hoá đơn</th>],
                      ['gia', <th className="num" title={v.priceIncludesVat ? 'Đơn giá đã gồm thuế GTGT' : 'Đơn giá chưa thuế GTGT'}>{isGiftDoc ? 'Giá trị / ĐVT' : v.priceIncludesVat ? 'Đơn giá gồm thuế' : 'Đơn giá'}</th>],
                      ['chenhhd', cotHien.chenhhd && <th className="num" title="Đơn giá đang nhập (chưa thuế, trước chiết khấu) trừ giá hợp đồng cùng ĐVT. Dương: mua đắt hơn hợp đồng; âm: rẻ hơn. Rê chuột ô để xem tiền chênh cả dòng">Chênh lệch giá HĐ</th>],
                      ['giack', cotHien.giack && <th className="num" title="Thành tiền chưa thuế (sau mọi chiết khấu: dòng, trên đơn, phân bổ sau) ÷ số lượng">Đơn giá chưa thuế, sau CK</th>],
                      ['giatheohd', cotHien.giatheohd && <th className="num" title={v.contractCode ? `Giá đã ký trong hợp đồng ${v.contractCode} — trước VAT, trước chiết khấu (giá riêng đơn vị → đơn vị cấp trên → giá Công ty), quy cùng ĐVT của dòng. Lệch đơn giá thì ô đổi màu` : 'Chưa chọn hợp đồng ở đầu phiếu — chọn hợp đồng để so giá'}>{v.priceIncludesVat ? 'Giá hợp đồng (gồm thuế)' : 'Giá hợp đồng'}{!v.contractCode && <div className="badge badge-warn" style={{ display: 'table', margin: '2px 0 0 auto', fontSize: 10, fontWeight: 500 }}>chưa chọn HĐ</div>}</th>],
                      ['giagom', cotHien.giagom && <th className="num" title="Gõ đơn giá gồm thuế (theo bảng giá / phiếu giao hàng) — phần mềm quy ra đơn giá chưa thuế theo thuế suất của dòng">Đơn giá gồm thuế, trước CK (quy đổi)</th>],
                      ['sldat', co('sldat') && <th className="num" title={`SL đặt trên đơn ${donGoc?.docNo ?? ''}${donNhieuCN ? ` cho chi nhánh ${v.branchCode}` : ''}, quy theo ĐVT của dòng`}>SL đơn đặt</th>],
                      ['giahd', co('giahd') && <th className="num" title="Đơn giá đã thoả thuận (hợp đồng / giá mua của NCC), quy cùng loại giá và ĐVT của dòng — so với đơn giá đang lấy. Lệch thì khung Kiểm tra cảnh báo (cột ẩn vẫn cảnh báo)">{v.priceIncludesVat ? 'Giá hợp đồng gồm thuế' : 'Giá hợp đồng chưa thuế'}</th>],
                      ['giadon', co('giadon') && <th className="num" title={`Đơn giá trên đơn ${donGoc?.docNo ?? ''}, quy cùng loại giá và ĐVT của dòng`}>Giá đơn đặt</th>],
                      ['giahdon', co('giahdon') && <th className="num" title="Đơn giá trên hoá đơn NCC (MH22, trước CK), quy cùng loại giá và ĐVT của dòng">Giá hoá đơn</th>],
                      ['ck', cotHien.ck && <><th className="num" title="Chiết khấu dòng theo %, tối đa 100%. Gõ % thì cột CK (đ) tự tính; để trống cả hai = tự lấy theo chính sách">Tỷ lệ CK (%)</th><th className="num" title="Chiết khấu dòng bằng tiền (theo loại giá của phiếu), tối đa bằng tiền hàng của dòng. Gõ tiền thì cột CK % tự tính lại">Tiền chiết khấu</th></>],
                      ['ctkm', co('ctkm') && <th title="Chương trình khuyến mại / chiết khấu đang áp vào dòng (theo Bảng khuyến mại của phiếu)">Mã CTKM</th>],
                      ['thue', (co('thue') || thieuThue.length > 0) && <th>% thuế GTGT</th>],
                      ['tien', co('tien') && <th className="num" title="SL × đơn giá chưa thuế − chiết khấu: tiền hàng sau chiết khấu, chưa thuế">Thành tiền</th>],
                      ['cpmua', co('cpmua') && <th className="num" title="Chi phí mua hàng (cước, bốc xếp…) của các chứng từ chi phí phân bổ vào dòng này — xem thẻ Chi phí">Chi phí mua hàng</th>],
                      ['gtnk', co('gtnk') && <th className="num" title="Thành tiền sau chiết khấu + chi phí mua hàng phân bổ: giá trị ghi vào kho của dòng">Giá trị nhập kho</th>],
                      ['vat', co('vat') && <th className="num">Tiền thuế GTGT</th>],
                      ['gom', co('gom') && <th className="num" title="Thành tiền chưa thuế + tiền thuế (sau chiết khấu)">Thành tiền (gồm thuế)</th>],
                      ['tonkho', co('tonkho') && <th className="num" title="Tồn ở phân kho của dòng tại ngày phiếu (chưa tính phiếu này), đúng loại của dòng: dòng thường = tồn có hoá đơn, dòng Z = tồn không hoá đơn (chờ / không hoá đơn). Rê chuột xem tổng">Tồn</th>],
                      ['tkno', cotHien.tkno && <th title={khongQuaKho ? 'TK Nợ của dòng — gợi ý theo mục đích mua (ACC41), sửa thẳng trên dòng' : 'TK kho (Nợ) của dòng — gợi ý theo Quy tắc hạch toán (ACC41), sửa thẳng trên dòng'}>{khongQuaKho ? (loaiThe === 'fixed_asset' ? 'TK tài sản' : loaiThe ? 'TK chờ phân bổ' : 'TK chi phí') : v.kind === 'return' ? 'TK kho (Có)' : 'TK kho'}</th>],
                      ['tkco', cotHien.tkco && <th title="TK phải trả nhà cung cấp của dòng — gợi ý theo ACC41, sửa thẳng trên dòng">TK công nợ</th>],
                      ['tkthue', cotHien.tkthue && <th title="TK thuế GTGT đầu vào của dòng — gợi ý theo loại thuế / ACC41, sửa thẳng trên dòng">TK thuế GTGT</th>],
                      ['giasau', co('giasau') && <th className="num" title="Thành tiền gồm thuế ÷ SL: đơn giá thực trả sau chiết khấu, đã gồm VAT">Đơn giá sau CK, gồm VAT</th>],
                      ['gv', co('gv') && <th className="num" title="Giá vốn đơn vị thực tế: trước thuế, sau CK, đã chia quà người bán">Giá vốn / ĐVT</th>],
                      ['ct', isGiftDoc && <th>Chương trình</th>],
                      ['lo', co('lo') && <><th>Số lô</th>{co('nsx') && <th>NSX</th>}<th>Hạn dùng</th></>],
                      ['gc', co('gc') && <th>Ghi chú</th>],
                      ['xoa', <th data-minw="72" style={{ minWidth: 72 }} title="Nhân đôi / xoá dòng (cũng có ở cột # đầu dòng và khi bấm chuột phải)" />],
                     ])}</tr></thead>
                    <tbody onPaste={(e) => {
                      // Dán nhiều ô từ Excel: thêm dòng hàng; dán một ô thì ô đang gõ nhận như thường.
                      if (readOnly) return;
                      const bang = bangDan(e.clipboardData.getData('text/plain'));
                      if (!bang) return;
                      e.preventDefault();
                      void danDong(bang).catch((x) => setDanBao({ ok: false, text: errorText(x) }));
                    }} onKeyDown={(e) => {
                      // Phím tắt trên dòng đang chọn: Ctrl+D nhân đôi, Ctrl+Delete xoá dòng; mũi tên đi lại giữa các ô như Excel.
                      if (!readOnly && selKey && e.ctrlKey && (e.key === 'd' || e.key === 'D')) { e.preventDefault(); lineOps.dup(selKey); return; }
                      if (!readOnly && selKey && e.ctrlKey && e.key === 'Delete') { e.preventDefault(); lineOps.del(selKey); return; }
                      gridNav(e);
                    }}>
                      {calc.lines.filter((l) => !cnTab || (l.branchCode || nhanMacDinh) === cnTab).map((l, i) => (
                        <Fragment key={l.lineKey}><tr className={`${l.lineKey === selKey ? 'sel' : ''} ${lineLevel(l.lineKey)}`} onClick={() => setSelKey(l.lineKey)}
                          onContextMenu={(e) => { if (readOnly) return; e.preventDefault(); setSelKey(l.lineKey); setCtx({ x: Math.min(e.clientX, window.innerWidth - 250), y: Math.min(e.clientY, window.innerHeight - 220), key: l.lineKey }); }}
                          title={readOnly ? undefined : 'Chuột phải: nhân đôi dòng, thêm dòng ĐVT lẻ, chèn dòng, xoá dòng'}>
                          {xepCot([
                          ['#', <>
                          {/* STT + nút dòng ở cột đầu: luôn nhìn thấy, không bị khung cuộn ngang che như cột cuối. */}
                          {/* [2026-11-25 12:00 AM Nguyễn Văn Thủy] nút nhân đôi / xoá chỉ còn ở cuối dòng (và chuột phải, Ctrl + D / Ctrl + Delete) (đóng góp) */}
                          <td style={{ whiteSpace: 'nowrap' }}>{i + 1}</td>
                          </>],
                          ['chieu', <>
                          {v.kind === 'exchange' && <td><select className="select input" value={l.dir ?? 'in'} onChange={(e) => setLine(l.lineKey, { dir: e.target.value as 'in' | 'out' })}><option value="out">Trả đi</option><option value="in">Nhận về</option></select></td>}
                          </>],
                          ['xuatvat', coCotXuatVat && <td className="center" title={phieuZ ? t('ketoan:vat.z_line_fixed') : xuatVatCua(l) ? t('ketoan:vat.line_declared') : v.kind === 'receipt' ? t('ketoan:vat.line_no_vat_receipt') : t('ketoan:vat.line_no_vat_order')}><XuatVatO value={!phieuZ && xuatVatCua(l)} khoa={readOnly || phieuZ || !l.sku || Boolean(khoaXuatVat)} lyDoKhoa={phieuZ ? t('ketoan:vat.z_doc_all') : readOnly ? t('ketoan:vat.viewing_locked') : khoaXuatVat ?? (!l.sku ? t('ketoan:vat.pick_item_first') : undefined)} onChange={(c) => setLine(l.lineKey, { xuatVat: c })} /></td>],
                          ['loai', <>
                          {co('loai') && <td style={{ width: 150 }}>{(() => {
                            const info = skuInfo(l.sku);
                            const tag = l.sku && info.label && info.kind !== 'normal' ? <span className={`badge badge-${info.tone}`} title={info.hint}>{info.label}</span> : null;
                            // [2026-12-12 Nguyễn Văn Thủy] MH — hàng mua mà đơn giá 0 (thành tiền 0) là vô lý: nút đổi nhanh sang Hàng tặng ngay ở cột (đóng góp)
                            const gia0Dong = !readOnly && v.kind === 'receipt' && l.lineType === 'buy' && Boolean(l.sku) && !(l.price > 0) && !giaKhai0(l);
                            if (l.lineType === 'buy') return <div>{tag ?? <span className="muted" style={{ fontSize: 12 }}>Hàng mua</span>}
                              {gia0Dong && <div><button type="button" className="btn btn-xs" style={{ color: 'var(--ok, #15803d)' }} title="Dòng chưa có đơn giá (thành tiền 0) — bấm để chuyển thành hàng tặng. Hàng mua thật thì nhập đơn giá"
                                onClick={() => setLine(l.lineKey, { price: 0, lineType: autoLineType(l.sku, 0, { contractCode: v.contractCode || undefined, policies: data.policies, date: ngayCT(v), partnerCode: v.partnerCode, branchCode: v.branchCode }) })}>→ Hàng tặng</button></div>}
                            </div>;
                            return <div>
                              <span className="badge badge-ok" title="Đơn giá 0 = hàng tặng">Hàng tặng</span> {tag}
                              <label className="mh-share" title="Tích: giá trị hàng tặng chia vào giá vốn hàng mua cùng mã (hàng chia giá). Bỏ tích: quà cho người tiêu dùng, ghi 0 đồng, vào sổ quà"><input type="checkbox" checked={l.lineType === 'gift_seller'} disabled={info.kind === 'promo' || info.kind === 'gift'} onChange={(e) => setLine(l.lineKey, { lineType: e.target.checked ? 'gift_seller' : 'gift_consumer' })} /> chia vào giá vốn</label>
                            </div>;
                          })()}</td>}
                          </>],
                          // [2026-12-05 12:15 AM Nguyễn Văn Thủy] HD — dòng mã tạm hàng NCC (~): nhãn chưa ghép mã (docs/nghiep-vu/39 GĐ2) (đóng góp)
                          ['ma', <>
                          <td style={{ width: 130 }} className={oDong(l, 'sku')} title={oDong(l, 'sku') ? 'Dòng chưa có mã hàng' : undefined}>{loaiThe && l.sku.startsWith('~') ? <span className="mono muted" title="Mua công cụ, tài sản: không cần mã hàng bên mình — theo dõi bằng thẻ / TK trên dòng">{'—'}</span> : l.sku.startsWith('~') || readOnly ? <span className="mono">{l.sku.startsWith('~') ? <span className="badge badge-gray" style={{ fontSize: 10.5 }} title={`Mã tạm ${l.sku.slice(1)} — hàng NCC chưa ghép mã bên mình`}>mã tạm</span> : l.sku || <span className="badge badge-warn">Hàng mới</span>}{l.sku.startsWith('~') && (!readOnly && !loaiThe
                            ? <div title="Chọn mã mình (hoặc + tạo mã mới): phần mềm ghi nhớ cho NCC này, lần sau tự nhận"><ItemPicker canAdd groupRole={chiPhi ? 'service' : undefined} addInitial={{ khai: !khongQuaKho ? 'HH' : loaiThe ? undefined : 'DICH_VU', name: l.nccName || l.name || undefined, unit: l.unit || undefined }} value="" placeholder="Ghép mã…" hideName style={{ width: 125 }}
                                onChange={(c) => { if (!c) return; const no = ghepHoaDon?.lineNoOf[l.lineKey]; if (ghepHoaDon && no) void invoiceApi.ghepDong(ghepHoaDon.id, [{ lineNo: no, sku: c }]).then(() => pickSku(l.lineKey, c)).catch((e: unknown) => setErr(errorText(e))); else void ghepMaTam(l, c); }} /></div>
                            : loaiThe ? null : <div><span className="badge badge-warn" style={{ fontSize: 10 }} title={khongQuaKho ? 'Dịch vụ, chi phí: phải ghép vào mã dịch vụ bên mình (vd Dịch vụ điện, nước) mới duyệt được phiếu — bấm Ghép mã… hoặc + tạo nhanh' : 'Mã tạm hàng NCC: phải ghép vào mã mình mới duyệt được phiếu (bấm Ghép mã… hoặc + tạo mã)'}>{khongQuaKho ? 'chưa ghép mã dịch vụ' : 'chưa ghép mã'}</span></div>)}</span> : <>{/* [2026-12-23 03:25 PM Nguyễn Văn Thủy] LOI-HDSD-#11 — nhãn chỉ ở dòng hàng mới chưa có mã (dòng chép từ đơn đã có mã không gắn nhãn) (đóng góp) */}
                            {(l.newItem || l.refLineKey) && !l.sku && <span className="badge badge-warn" style={{ fontSize: 10 }} title="Chưa có mã: chọn mã đã tạo ở Danh mục mặt hàng để gắn">Hàng mới — gắn mã</span>}<ItemPicker canAdd groupRole={chiPhi ? 'service' : undefined} {...(chiPhi ? { addInitial: { khai: 'DICH_VU' } } : {})} {...(l.sku && (l.nccName || l.nccSku) ? { footExtra: { label: '⨯ Bỏ ghép mã', title: 'Bỏ ghép tên hàng NCC với mã này: lần sau không tự nhận nữa, chọn lại mã đúng', onClick: () => void boGhep(l) } } : {})} stockBranch={v.branchCode ?? ''} stockWarehouse={showKho ? v.warehouseCode || defaultWh : undefined} value={l.sku} onChange={(c) => void pickSku(l.lineKey, c)} hideName style={{ width: 125 }} /></>}{l.newItem && l.sku && <div className="muted" style={{ fontSize: 10.5 }}>đã gắn mã (hàng mới)</div>}</td>
                          </>],
                          ['ten', <>
                          <td className="co-dong" style={{ minWidth: 240 }} title={l.sku ? 'Tên theo danh mục mặt hàng — không sửa trên phiếu' : 'Hàng mới: ghi tên theo NCC'}>{menuDong(l)}{v.tenHienThi === 'ncc' && l.sku ? <>{l.nccName || l.name}<div className="muted" style={{ fontSize: 10.5 }}>{l.name}</div></> : !l.sku && !readOnly ? <div className="row" style={{ gap: 4 }}><input className="input" style={{ flex: 1 }} value={l.name} placeholder="Tên hàng (theo NCC)" onChange={(e) => setLine(l.lineKey, { name: e.target.value })} /><input className="input mono" style={{ width: 90 }} value={l.nccSku ?? ''} placeholder="Mã NCC" onChange={(e) => setLine(l.lineKey, { nccSku: e.target.value || undefined })} /></div> : l.name || <span className="muted">—</span>}{l.nccSku && l.sku && <div className="muted" style={{ fontSize: 10.5 }}>Mã NCC: {l.nccSku}</div>}{(l.program || l.autoGift) && <div className="muted" style={{ fontSize: 11 }}>{l.autoGift && <span className="badge badge-ok" title="Phần mềm tự thêm theo chương trình — số lượng tự chạy theo hàng mua; sửa số lượng thì thôi tự chạy">tự</span>} {l.program ? `CT: ${l.program}` : ''}</div>}
                            {theCanKhai && l.lineType === 'buy' && <div className="row" style={{ gap: 4, marginTop: 3, flexWrap: 'wrap' }}>
                              {(l.assetCodes ?? []).length ? <span className="badge badge-ok">{TEN_THE[theCanKhai]}:{(l.assetCodes ?? []).map((c) => <button key={c} type="button" className="mono" style={{ marginLeft: 4, background: 'none', border: 0, padding: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }} title={`Mở thẻ ${c}`} onClick={(e) => { e.stopPropagation(); moThe(c); }}>{c}</button>)}</span>
                                : <span className="badge badge-warn" title="Chưa khai thẻ thì chưa duyệt được phiếu">chưa khai {TEN_THE[theCanKhai]}</span>}
                              {/* [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — đã có thẻ thì không hiện nút khai (bấm lại sinh thêm thẻ trùng); sửa thẻ ở phân hệ CCDC / TSCĐ (đóng góp) */}
                              {!readOnly && !(l.assetCodes ?? []).length && <button type="button" className="btn btn-xs" title={(l.assetCodes ?? []).length ? 'Khai lại thẻ cho dòng này (thẻ cũ giữ ở phân hệ, bỏ khỏi dòng)' : `Khai ${TEN_THE[theCanKhai]} cho dòng này: tên, SL, nguyên giá điền sẵn`} disabled={!(l.qty > 0)} onClick={(e) => { e.stopPropagation(); setKhaiThe(l.lineKey); }}>{(l.assetCodes ?? []).length ? 'Khai lại' : '+ Khai thẻ'}</button>}
                            </div>}</td>
                          </>],
                          ['dvt', <>
                          <td style={{ whiteSpace: 'nowrap' }}>{khongQuaKho && (!loaiThe || l.sku.startsWith('~')) ? <span className="muted" title={loaiThe ? 'Công cụ, tài sản: ĐVT ghi trên thẻ (mỗi cái một thẻ)' : 'Chi phí, dịch vụ: không cần chọn ĐVT'}>{l.nccUnit || l.unit || '—'}</span> : <>{(() => { const us = unitsOf(l.sku); if (!l.sku && !readOnly) return l.newItem ? <input className="input" style={{ width: 70 }} value={l.unit} placeholder="Lon" onChange={(e) => setLine(l.lineKey, { unit: e.target.value })} /> : <span className="muted" style={{ fontSize: 11.5 }}>chọn mã trước</span>; return us.length && !readOnly ? (
                            <select className="select input" style={{ width: 112 }} value={us.find((u) => u.unit.toLowerCase() === l.unit.toLowerCase())?.unit ?? ''} onChange={(e) => changeUnit(l, e.target.value)} title="ĐVT khai ở Danh mục mặt hàng (×tỉ lệ về ĐVT nhỏ nhất) — đổi ĐVT thì đơn giá quy đổi theo">
                              {!us.some((u) => u.unit.toLowerCase() === l.unit.toLowerCase()) && <option value="">{l.unit || '—'}</option>}
                              {us.map((u) => <option key={u.unit} value={u.unit}>{u.unit}</option>)}
                            </select>) : <span title="ĐVT theo danh mục mặt hàng">{l.unit || '—'}</span>; })()}
                            {!readOnly && l.sku && <button type="button" className="btn btn-xs" style={{ marginLeft: 3, padding: '0 6px' }}
                              title={unitsOf(l.sku).length <= 1 ? 'Mặt hàng mới có 1 ĐVT — chọn để khai thêm ĐVT (Lốc, Thùng…) và tỉ lệ ngay tại đây' : 'Thêm / sửa ĐVT và tỉ lệ của mặt hàng ngay tại đây (vd sửa 1 Thùng = 24). Lưu xong dòng phiếu tự lấy ĐVT, tỉ lệ mới'}
                              onClick={(e) => { e.stopPropagation(); setProductSku(l.sku); }}>{unitsOf(l.sku).length <= 1 ? '＋' : '✎'}</button>}
                            {/* Quy cách nhìn ngay: 1 Thùng = 48 Hộp; có SL thì ra tổng ĐVT nhỏ nhất (16 Thùng = 768 Hộp). */}
                            {(() => { const us = unitsOf(l.sku); const r = l.sku ? ratioOf(us, l.unit) : 1; const b = baseUnitOf(us);
                              if (!r || r === 1 || !b) return null;
                              // Có ĐVT trung gian (Thùng 2 = 2 Thùng) thì ghi cả chuỗi về ĐVT nhỏ nhất; không thì một vế là đủ.
                              const ref = refOf(us, { unit: l.unit, ratio: r });
                              const mid = ref && ref.ratio > 1 ? `${(Math.round((r / ref.ratio) * 1e6) / 1e6).toLocaleString('vi-VN')} ${ref.unit} = ` : '';
                              const n = (x: number) => (Math.round(x * 10000) / 10000).toLocaleString('vi-VN');
                              return <div className="mh-unit-spec" title={`Tỉ lệ khai ở Danh mục mặt hàng — sửa bằng nút ✎. Kho, tồn, phân tích đặt hàng tính theo ${b}`}>
                                1 {l.unit} = {mid}<b>{n(r)} {b}</b>{l.qty && l.qty !== 1 ? <span className="muted"> · {n(l.qty)} {l.unit} = {n(l.qty * r)} {b}</span> : null}
                              </div>; })()}
                            {l.nccUnit && l.sku && (() => { const hd = l.nccUnit.trim().toLowerCase(); const co = unitsOf(l.sku).some((u) => u.unit.toLowerCase() === hd);
                              return !co ? <div className="badge badge-warn" style={{ display: 'table', marginTop: 3, fontSize: 10.5 }} title={`Hoá đơn ghi ĐVT "${l.nccUnit}" nhưng mã chưa khai ĐVT này — bấm + / ✎ để thêm ĐVT và quy đổi`}>HĐ: {l.nccUnit} · chưa khai</div>
                                : hd !== l.unit.trim().toLowerCase() ? <div className="badge badge-warn" style={{ display: 'table', marginTop: 3, fontSize: 10.5 }} title="ĐVT trên phiếu khác ĐVT trên hoá đơn">HĐ: {l.nccUnit}</div> : null; })()}</>}</td>
                          </>],
                          ['cn', <>
                          {co('cn') && <td style={{ minWidth: 130 }}><span className="mono" title="Theo Chi nhánh nhận hàng ở đầu bảng hàng — đổi ở đó">{branchOfLine(l)}</span></td>}
                          </>],
                          ['kho', <>
                          {co('kho') && <td className="co-chep" style={{ whiteSpace: 'nowrap' }}>{chepNut(l, (x) => ({ warehouseCode: x.warehouseCode }))}{(() => {
                            const b = branchOfLine(l);
                            const macDinh = isOrder ? khoGoiY(b) : v.warehouseCode;
                            if (readOnly) return <span className="mono" title={cay.khoTen(l.warehouseCode || macDinh || '')}>{l.warehouseCode || <span className="muted">{macDinh || 'chưa chọn'}</span>}</span>;
                            // Đơn: kho của chi nhánh nhận của dòng + chi nhánh con (đệ quy); phiếu kho: kho của chi nhánh phiếu.
                            const ds = isOrder ? [b, ...cay.conCua(b)].flatMap((x) => cay.whOf(x).map((w) => ({ ...w, branchCode: x }))) : khoDong;
                            return <ListPicker items={ds.filter((w) => w.isActive || w.code === l.warehouseCode).map((w) => ({ code: w.code, name: w.name, hint: w.branchCode, level: w.branchCode === b ? 1 : 2 }))}
                              value={l.warehouseCode ?? ''} style={{ width: 110 }} placeholder={macDinh ? `${macDinh}${isOrder ? '' : ' (đầu phiếu)'}` : 'chọn kho'} emptyText="Chi nhánh chưa có phân kho — bấm + để thêm" onAdd={() => setThemKho({ branch: b, lineKey: l.lineKey })} addLabel="Thêm kho"
                              onChange={(c) => { const w = (isOrder ? [b, ...cay.conCua(b)].flatMap((x) => cay.whOf(x).map((y) => ({ ...y, branchCode: x }))) : khoDong).find((x) => x.code === c); void w; setLine(l.lineKey, { warehouseCode: c || undefined }); }} />; })()}</td>}
                          </>],
                          ['tonkho', co('tonkho') && <td className="num" style={{ whiteSpace: 'nowrap' }}>{(() => {
                            if (!l.sku) return null;
                            const t = tonCua(l.sku, l.warehouseCode || v.warehouseCode || defaultWh);
                            if (!t) return tonQ.isFetching ? <span className="muted">…</span> : null;
                            // [2026-12-12 02:00 PM Nguyễn Văn Thủy] TACHZ — tồn đúng loại của dòng: dòng Z = tồn không hoá đơn, dòng thường = tồn có hoá đơn (đóng góp)
                            const laZ = xuatVatCua(l) === false || v.invoicePlan?.mode === 'none';
                            const so = laZ ? t.tonZ : t.ton - t.tonZ;
                            const sg = tsgQ.data?.rows.find((x) => x.sku === l.sku && x.warehouseCode === (l.warehouseCode || v.warehouseCode || defaultWh));
                            return <span title={`${laZ ? 'Tồn không hoá đơn (Z)' : 'Tồn có hoá đơn'} của mã ở kho này: ${so.toLocaleString('vi-VN')} — tổng tồn ${t.ton.toLocaleString('vi-VN')} = có HĐ ${(t.ton - t.tonZ).toLocaleString('vi-VN')} + Z ${t.tonZ.toLocaleString('vi-VN')}${sg ? `\nSau khi ghi sổ (${sg.unit}): ${sg.truoc.toLocaleString('vi-VN')} ${sg.phieu >= 0 ? '+' : '−'} ${Math.abs(sg.phieu).toLocaleString('vi-VN')} = ${sg.sau.toLocaleString('vi-VN')}; thấp nhất từ ngày hạch toán ${sg.thapNhat.toLocaleString('vi-VN')} (${fmtDate(sg.ngayThapNhat)})` : ''}`}>{so.toLocaleString('vi-VN')}</span>;
                          })()}</td>],
                          ['km', <>
                          {co('km') && <td>{readOnly || v.costItem ? <span title={v.costItem && !readOnly ? 'Theo khoản mục ở đầu phiếu — đổi ở đầu phiếu' : undefined}>{l.costItem || v.costItem || <span className="muted">—</span>}</span>
                            : <ListPicker items={kmItems(l.costItem)} value={l.costItem ?? ''} nameOnly style={{ width: 170 }} disabled={!v.costItem}
                              placeholder={v.costItem ? `${v.costItem} (đầu phiếu)` : 'chọn ở đầu phiếu trước'} emptyText="Không có khoản mục khớp" onChange={(c) => setLine(l.lineKey, { costItem: c || undefined })}
                              onAdd={(t) => setThemKm({ text: t, chon: (c) => setLine(l.lineKey, { costItem: c || undefined }) })} addLabel="Thêm khoản mục" />}</td>}
                          
                          </>],
                          ['sl', <>
                          <td style={{ minWidth: 104 }} className={oDong(l, 'qty')} title={oDong(l, 'qty') ? 'Số lượng phải lớn hơn 0' : undefined}><NumInput style={{ width: 82 }} step={1} blankZero={false} value={l.qty} title="Số lượng — bấm ▲▼ (hoặc Ctrl + ↑ ↓) để tăng giảm 1" onChange={(n) => setLine(l.lineKey, { qty: n ?? 0, ...(l.autoGift ? { autoGift: false } : {}) })} /></td>
                          </>],
                          ['ton', <>
                          {co('ton') && <>
                            <td style={{ fontSize: 10.5, minWidth: 230, lineHeight: 1.3, verticalAlign: 'top' }} title="Phân tích thông minh — số liệu chụp lúc thêm hàng / lưu đơn (ĐVT nhỏ nhất); mở lại đơn vẫn là số lúc đặt">{l.stockInfo ? <>
                              <div className="tm-facts2">
                                {([
                                  ['Cần nhập', l.stockInfo.need, 'need'], ['Tồn kho', l.stockInfo.tonKho, 'stock'], ['Chưa nhập kho', l.stockInfo.dangDat, ''],
                                  ['BH tháng trước', l.stockInfo.banThangTruoc, ''], ['Bán 1 tuần', l.stockInfo.banShop, ''], ['Max kho', l.stockInfo.maxKho, 'max'],
                                  ['Đi đường', l.stockInfo.diDuong, ''], ['Max shop', l.stockInfo.maxShop, 'max'], ['Tồn shop', l.stockInfo.tonShop, ''],
                                ] as [string, number | undefined, string][]).filter(([, n]) => n !== undefined).map(([k, n, cls]) => <span key={k} className={`tm-f2 ${cls ? `tm-f-${cls}` : ''}`}><span>{k}</span><b>{fmt(n) || 0}</b></span>)}
                              </div>
                              {l.family?.length ? <span className="tm-fam" title="Họ mã: số ở bảng trên đã cộng dồn mã chính + mã con">{l.family.map((m) => <span key={m.sku} className="tm-fam-row"><b className="mono">{m.sku}</b> {m.kind}: {factsText(m)}</span>)}</span> : null}</> : <span className="muted" style={{ whiteSpace: 'normal' }}>{v.status !== 'draft' ? '—' : !need.parent ? '— chi nhánh chưa gắn sơ đồ tổ chức (DM16) nên chưa có phân tích' : need.loading ? 'đang tải phân tích…' : '— mã chưa có trong phân tích (chưa có max, tồn, bán, đi đường, đơn đang đặt)'}</span>}</td>
                          </>}
                          </>],
                          ['conlai', <>
                          {co('conlai') && <td className="num" style={{ whiteSpace: 'nowrap' }}>{(() => { if (l.lineType !== 'buy' || !l.sku) return null; const x = conLaiCua(l.sku); if (!x) return <span className="mh-bad" title="Mã không có trên đơn đặt (phần chi nhánh này)">ngoài đơn</span>;
                            const r = ratioOf(unitsOf(l.sku), l.unit) || 1; const vuot = lech3.some((y) => y.sku === l.sku && y.loi.some((t) => t.startsWith('nhận vượt')));
                            // [2026-12-03 05:30 PM Nguyễn Văn Thủy] HD — #74 tab Test: còn phải nhập = còn lại của đơn (trước phiếu này) − SL mua đang nhập trên phiếu (mọi dòng cùng mã), tính lại khi gõ SL (đóng góp)
                            const phieuNay = v.lines.filter((y) => y.sku === l.sku && y.lineType === 'buy').reduce((s, y) => s + baseQ(y), 0);
                            const con = x.remainingBase - phieuNay;
                            return <span className={vuot || con < -1e-6 ? 'mh-bad' : ''} title={`Đặt ${sl(x.orderedBase)} · đã nhận phiếu khác ${sl(x.receivedBase)} · trước phiếu này còn ${sl(x.remainingBase)} · phiếu này nhập ${sl(phieuNay)} → còn ${sl(con)} ${x.baseUnit}`}>{sl(con / r)}</span>; })()}</td>}
                          </>],
                          ['theohd', <>
                          {co('theohd') && <td className="num">{(() => { if (!l.sku) return null; if (!coSlHd) return <span className="muted" title={a?.invoiceQty?.missing.join('; ') || 'Hoá đơn chưa có ở MH22'}>—</span>;
                            const r = ratioOf(unitsOf(l.sku), l.unit) || 1; const lech = lech3.some((y) => y.sku === l.sku && y.loi.some((t) => t.startsWith('lệch hoá đơn')));
                            return <span className={lech ? 'mh-bad' : ''} title={lech ? 'SL thực nhận (cả dòng tặng cùng mã) khác SL trên hoá đơn' : 'Khớp hoá đơn'}>{sl((hdBySku.get(l.sku) ?? 0) / r)}</span>; })()}</td>}
                          </>],
                          ['giagom', cotHien.giagom && <td className="num">{l.lineType !== 'buy' ? null : (() => { const r = TAX_RATE[l.taxCode] ?? 0; const g = roundPrice(l.price * (1 + r / 100));
                            return readOnly || isOrder ? <span title={`= ${fmt(l.price)} × (1 + ${r}%)`}>{l.lineType === 'buy' ? fmt0(g) : fmt(g)}</span>
                              : <NumInput style={{ width: 100 }} value={g} title={`Gõ đơn giá gồm thuế — quy ra chưa thuế: ÷ (1 + ${r}%)`} onChange={(n) => setPrice(l, roundPrice((n ?? 0) / (1 + r / 100)))} />; })()}</td>],
                          ['sldat', co('sldat') && <td className="num">{(() => { const x = slDatOf(l); if (x === undefined) return null; return <span className={l.lineType === 'buy' && Math.abs(x - l.qty) > 1e-6 ? 'mh-warn' : ''} title={`SL đặt ${sl(x)} ${l.unit} — phiếu đang nhận ${sl(l.qty)}`}>{sl(x)}</span>; })()}</td>],
                          ['giahd', co('giahd') && <td className="num">{giaO(l, giaHd(l) || (giaKhai0(l) ? 0 : undefined), 'giá hợp đồng')}</td>],
                          ['giatheohd', cotHien.giatheohd && <td className="num">{oGiaTheoHd(l)}</td>],
                          ['chenhhd', cotHien.chenhhd && <td className="num">{oChenhHd(l)}</td>],
                          ['giack', cotHien.giack && <td className="num">{l.lineType === 'buy' && l.qty ? fmt0(roundPrice(l.beforeTax / l.qty)) : ''}</td>],
                          ['giadon', co('giadon') && <td className="num">{giaO(l, giaDonOf(l), 'giá đơn đặt')}</td>],
                          ['giahdon', co('giahdon') && <td className="num">{giaO(l, giaHdonOf(l), 'giá hoá đơn')}</td>],
                          ['gia', <>
                          {/* [2026-12-01 11:15 AM kiennt] NT-MH-037 — đơn đặt: ô đơn giá sửa tay được (tự điền sẵn giá hợp đồng / giá NCC; lệch giá thoả thuận thì Trợ lý cảnh báo price_fixed) (đóng góp) */}
                          {<td className={`${oDong(l, 'price')} co-chep`} title={oDong(l, 'price') ? 'Dòng hàng mua chưa nhập đơn giá (hàng tặng thì chọn loại hàng tặng)' : undefined}>{chepNut(l, (x) => ({ price: x.price }))}<NumInput style={{ width: 95 }} value={l.price} blankZero={!(l.lineType === 'buy' && (readOnly || giaKhai0(l)))} placeholder={isGiftDoc ? '' : isOrder ? 'chưa có giá' : '0 = tặng'} title={isOrder ? 'Đơn giá tự điền theo hợp đồng / giá mua của NCC — sửa tay được; lệch giá thoả thuận thì Trợ lý cảnh báo. Có số lẻ: gõ dấu phẩy, vd 506.018,52' : 'Đơn giá có thể có số lẻ: gõ dấu phẩy, vd 506.018,52'} onChange={(n) => { if (isGiftDoc) { setLine(l.lineKey, { price: n ?? 0 }); return; } setPrice(l, n ?? 0); if (isOrder) { const g = giaHd(l); setLine(l.lineKey, { priceManual: !(g > 0 && Math.abs(g - (n ?? 0)) < 0.005) || undefined }); } }} />{!readOnly && !isGiftDoc && priceHints(l)}</td>}
                          </>],
                          ['ck', <>
                            {/* CK % ⇄ CK (đ): gõ một cột, cột kia tự tính theo tiền hàng của dòng. Trống cả hai = tự lấy theo chính sách. */}
                            {/* [2026-12-12 10:20 PM Nguyễn Văn Thủy] BGM — đơn đặt hàng: CK tự áp theo chính sách nên hai ô khoá; trước chỉ hiện CK dòng, CK trên đơn
                                (vd 7% trên đơn) đã chia vào dòng và trừ ở thành tiền nhưng ô CK để trống → nay hiện tổng CK dòng + phần CK trên đơn của dòng, % theo tiền hàng (đóng góp) */}
                            {cotHien.ck && <><td className="co-chep">{chepNut(l, (x) => ({ discountPct: x.discountPct, discountAmt: undefined }))}<NumInput style={{ width: 56 }} decimals={2} value={l.discountAmt !== undefined ? (l.gross ? Math.round((l.lineDiscount / l.gross) * 10000) / 100 : 0) : isOrder ? (l.lineType === 'buy' && l.gross ? Math.round(((l.lineDiscount + (l.orderDiscount ?? 0)) / l.gross) * 10000) / 100 : null) : l.discountPct} blankZero={false} disabled={isOrder || l.lineType !== 'buy' || Boolean(v.discountMode)} placeholder={isOrder ? '' : 'tự'}
                              title={isOrder ? ckDonTitle(l) : v.discountMode ? 'Chiết khấu đang tính trên cả hoá đơn (ô Chiết khấu trên lưới) — chọn "Theo mặt hàng" để gõ từng dòng' : l.discountAmt !== undefined ? 'Đang tính từ CK (đ) — gõ % để chiết khấu theo %. Tối đa 100%' : 'Để trống: tự lấy theo chính sách (bậc số lượng…). Có thể có số lẻ, vd 2,5. Tối đa 100%'}
                              onChange={(n) => setLine(l.lineKey, { discountPct: n === null ? undefined : Math.min(100, n), discountAmt: undefined })} /></td>
                            <td><NumInput style={{ width: 90 }} decimals={0} value={isOrder ? (l.lineType === 'buy' ? l.lineDiscount + (l.orderDiscount ?? 0) : null) : l.lineType === 'buy' && (l.discountAmt !== undefined || l.lineDiscount) ? l.lineDiscount : null} blankZero={!isOrder} disabled={isOrder || l.lineType !== 'buy' || Boolean(v.discountMode)} placeholder={isOrder ? '' : 'tự'}
                              title={isOrder ? ckDonTitle(l) : v.discountMode ? 'Chiết khấu đang tính trên cả hoá đơn — chọn "Theo mặt hàng" ở ô Chiết khấu để gõ từng dòng' : `Chiết khấu dòng bằng tiền, tối đa ${fmt(l.gross)} (tiền hàng của dòng). Gõ tiền thì CK % tự tính lại`}
                              onChange={(n) => setLine(l.lineKey, { discountAmt: n === null ? undefined : Math.min(l.gross, n), discountPct: undefined })} /></td></>}
                          </>],
                          ['ctkm', <>
                            {co('ctkm') && <td style={{ whiteSpace: 'nowrap' }}>{(() => {
                              // [2026-11-25 10:55 PM Nguyễn Văn Thủy] MH-KM — dòng quà mang mã chương trình của nó; dòng mua: mọi chương trình đang áp, mỗi mã một dòng (đóng góp)
                              // [2026-11-26 12:10 AM Nguyễn Văn Thủy] MH-KM — cùng luật với máy chủ (ctkmCuaDong); phiếu chỉ xem đọc mã đã lưu trong dòng (đóng góp)
                              const ds = readOnly && l.ctkm?.length ? l.ctkm : ctkmCuaDong(board, l);
                              return ds.length ? <span className="mono" title={ds.map((c) => `${c} — ${board.find((r) => r.policy === c)?.name ?? data.policies.find((p) => p.code === c)?.name ?? ''}`).join('\n')}>{ds.map((c) => <div key={c}>{c}</div>)}</span> : null;
                            })()}</td>}
                          </>],
                          ['thue', <>
                            {(co('thue') || thieuThue.length > 0) && <td className="co-chep">{chepNut(l, (x) => ({ taxCode: x.taxCode }))}<ChonThue value={l.taxCode} ngay={v.docDate} style={{ width: 92 }} title="Thuế suất GTGT — tự điền theo dòng giá (hợp đồng / NCC) rồi theo danh mục mặt hàng; sửa tay được (cả đơn đặt hàng — NT-MH-033)" onChange={(c) => setLine(l.lineKey, { taxCode: c })} /></td>}
                          </>],
                          ['tien', <>
                            {co('tien') && <td className="num">{l.lineType === 'buy' ? oTienDong(l, 'beforeTax') : <span className="muted">tặng</span>}</td>}
                          </>],
                          ['cpmua', co('cpmua') && <td className="num">{(cpDong.get(l.lineKey) ?? 0) ? fmt0(cpDong.get(l.lineKey) ?? 0) : ''}</td>],
                          ['gtnk', co('gtnk') && <td className="num">{l.lineType === 'buy' ? fmt0(l.beforeTax + (cpDong.get(l.lineKey) ?? 0)) : ''}</td>],
                          ['vat', <>
                            {co('vat') && <td className="num">{l.lineType === 'buy' ? oTienDong(l, 'tax') : fmt(l.tax)}</td>}
                          </>],
                          ['gom', <>
                            {co('gom') && <td className="num"><b>{l.lineType === 'buy' ? fmt0(l.beforeTax + l.tax) : ''}</b></td>}
                          </>],
                          ['tkno', cotHien.tkno && <td className="co-chep">{chepNut(l, (x) => ({ account: x.account }))}{readOnly
                            ? <span className="mono">{tkNoDong(l)}</span>
                            : <AccountPicker postingOnly value={tkNoDong(l)} style={{ width: 92 }}
                              onChange={(c) => setLine(l.lineKey, { account: !c || (!khongQuaKho && c === AC?.stock) || (khongQuaKho && c === mdPhieu?.accountCode) ? undefined : c })} />}</td>],
                          ['tkco', cotHien.tkco && <td className="co-chep">{chepNut(l, (x, d) => { const acc = { ...d.accounts, payable: x.accounts?.payable }; return { accounts: acc.payable || acc.tax ? acc : undefined }; })}{readOnly
                            ? <span className="mono">{tkCoDong(l)}</span>
                            : <AccountPicker postingOnly value={tkCoDong(l)} style={{ width: 92 }} onChange={(c) => datTk(l, 'payable', c)} />}</td>],
                          ['tkthue', cotHien.tkthue && <td className="co-chep">{chepNut(l, (x, d) => { const acc = { ...d.accounts, tax: x.accounts?.tax }; return { accounts: acc.payable || acc.tax ? acc : undefined }; })}{readOnly
                            ? <span className="mono">{tkThueDong(l)}</span>
                            : <AccountPicker postingOnly value={tkThueDong(l)} style={{ width: 92 }} onChange={(c) => datTk(l, 'tax', c)} />}</td>],
                          ['giasau', <>
                            {co('giasau') && <td className="num">{l.lineType === 'buy' && l.qty ? fmt(Math.round((l.beforeTax + l.tax) / l.qty)) : ''}</td>}
                          </>],
                          ['gv', <>
                            {co('gv') && <td className="num">{l.lineType === 'gift_consumer' ? <span className="muted">—</span> : fmt(l.realUnitCost)}</td>}
                          </>],
                          ['ct', <>
                          {isGiftDoc && <td><input className="input mono" style={{ width: 110 }} value={l.program ?? ''} placeholder={v.gift?.program ?? ''} onChange={(e) => setLine(l.lineKey, { program: e.target.value.trim() || undefined })} /></td>}
                          </>],
                          ['lo', <>
                          {co('lo') && <>
                            <td><input className="input mono" style={{ width: 80 }} value={l.lotNo ?? ''} onChange={(e) => setLine(l.lineKey, { lotNo: e.target.value || undefined })} /></td>
                            {co('nsx') && <td><NgayInput className="input" style={{ width: 125 }} value={l.mfgDate ?? ''} title="Ngày sản xuất (nếu có)" onChange={(e) => setLine(l.lineKey, { mfgDate: e.target.value || undefined })} /></td>}
                            <td><span style={{ display: 'inline-flex', gap: 4, alignItems: 'center', whiteSpace: 'nowrap' }}><NgayInput className="input" style={{ width: 125 }} value={l.expDate ?? ''} title={hsdGoiY(l)} onChange={(e) => setLine(l.lineKey, { expDate: e.target.value || undefined })} />
                              {/* NT-DM-020: nhãn cạnh ô HSD — máy tự tính (theo thời hạn của mặt hàng) / đã sửa tay khác số máy tính */}
                              {hsdNhan(l) === 'auto' && <span className="badge badge-info" style={{ fontSize: 10 }} title={hsdGoiY(l)}>tự tính</span>}
                              {hsdNhan(l) === 'tay' && <span className="badge badge-warn" style={{ fontSize: 10 }} title={hsdGoiY(l)}>sửa tay</span>}</span></td>
                          </>}
                          </>],
                          ['gc', <>
                          {co('gc') && <td><input className="input" style={{ width: 150 }} value={l.note ?? ''} placeholder="Ghi chú dòng" title="Ghi chú của dòng — in trên đơn gửi NCC" onChange={(e) => setLine(l.lineKey, { note: e.target.value || undefined })} /></td>}
                          </>],
                          ['xoa', <>
                          {/* Nút dòng ở cả cuối dòng (người quen kéo sang phải), cùng tác dụng với nút ở cột #. Đủ rộng để khung cuộn không che. */}
                          <td style={{ minWidth: 72, whiteSpace: 'nowrap', paddingRight: 10 }}>{!readOnly && <div className="mh-line-acts" style={{ marginTop: 0 }}>
                            <button type="button" className="btn btn-xs" title="Nhân đôi dòng (Ctrl + D)" onClick={(e) => { e.stopPropagation(); lineOps.dup(l.lineKey); }}>⧉</button>
                            <button type="button" className="btn btn-xs mh-del" title="Xoá dòng (Ctrl + Delete)" onClick={(e) => { e.stopPropagation(); lineOps.del(l.lineKey); }}>×</button>
                          </div>}</td>
                          </>],
                          ])}
                        </tr>{dongGhiChu(l.lineKey)}</Fragment>
                      ))}
                      {dongGhiChu(undefined)}
                      {/* [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH — đơn đặt / phiếu mua luôn có sẵn dòng trống (ít nhất 5 dòng, luôn còn 1 dòng cuối): gõ tìm mã ngay ở ô Mã hàng,
                          nút kính lúp mở hộp tìm, + thêm nhanh mã mới. Dòng trống chỉ là ô chờ (không lưu); chọn mã mới thành dòng thật, điền từ đơn / hoá đơn thì thay chỗ (đóng góp) */}
                      {dongTrong && Array.from({ length: Math.max(1, 2 - v.lines.length) + themTrong }, (_, i) => (
                        <tr key={`trong-${v.lines.length}-${i}`} className="mh-dong-trong">
                          {cotTheoThuTu.filter((k) => cotHien[k]).map((k) => (k === '#' ? <td key={k} className="muted">{v.lines.length + i + 1}</td>
                            : k === 'ma' ? <td key={k} style={{ whiteSpace: 'nowrap' }}><div className="row" style={{ gap: 2, flexWrap: 'nowrap' }}>
                              <ItemPicker canAdd groupRole={chiPhi ? 'service' : undefined} addInitial={{ khai: chiPhi ? 'DICH_VU' : 'HH' }} value="" placeholder={chiPhi ? 'Gõ tìm mã dịch vụ…' : 'Gõ mã, tên hàng…'} hideName style={{ width: 150 }} giaGanNhat={chiPhi ? undefined : giaGanNhat} onQuick={() => setPickGoods({ text: '', lineType: 'buy' })}
                                onChange={(c) => { if (c) { addProduct({ sku: c, name: '', unit: '' } as CatalogItem); setThemTrong((n) => Math.max(0, n - 1)); } }} />
                            </div></td>
                            : <td key={k} colSpan={k === 'ck' ? 2 : k === 'lo' ? (co('nsx') ? 3 : 2) : 1} />))}
                        </tr>))}
                      {/* [2026-12-09 kiennt] NT-MH-054 — bỏ nút "Điền mặt hàng của NCC" + chữ "hoặc Ctrl + V…" dưới dòng trống (đã có ở Lấy từ ▾; dán Excel vẫn dùng được) (đóng góp) */}
                      {dongTrong && !v.lines.length && !isGiftDoc && lastOfPartner && <tr><td colSpan={40} className="muted" style={{ fontSize: 12 }}>
                        <div className="row" style={{ gap: 8 }}>
                          {lastOfPartner && <button className="btn btn-sm" onClick={() => copyLines(lastOfPartner)} title={`Chép mã hàng, số lượng, giá của ${tenPhieuTruoc} gần nhất với nhà cung cấp này — sửa lại cho lần này`}>Chép dòng hàng của {tenPhieuTruoc} {lastOfPartner.docNo} ({dmy(lastOfPartner.docDate)})</button>}
                        </div></td></tr>}
                      {/* Ô trống nhận focus: bấm vào rồi Ctrl + V dán thẳng dòng hàng từ Excel (sự kiện dán đi lên tbody). */}
                      {!v.lines.length && !dongTrong && <tr><td colSpan={40} className="lines-empty" tabIndex={readOnly ? undefined : 0}>
                        {readOnly ? <span className="muted">Phiếu chưa có dòng hàng</span> : <>
                          <div className="muted">Phiếu chưa có hàng — bấm vào đây rồi Ctrl + V để dán dòng hàng chép từ Excel</div>
                          <div className="row" style={{ gap: 8, justifyContent: 'center', marginTop: 8 }}>
                            <button className="btn btn-primary" onClick={() => setPickGoods({ text: '', lineType: 'buy' })}>+ Thêm {isGiftDoc ? 'quà' : 'hàng'} từ danh mục</button>
                            {!isGiftDoc && v.partnerCode && (v.kind === 'order' || v.kind === 'receipt' || v.kind === 'return') && <button className="btn" onClick={() => setFill(true)}>Điền mặt hàng của NCC</button>}
                            {!isGiftDoc && lastOfPartner && <button className="btn" onClick={() => copyLines(lastOfPartner)} title={`Chép mã hàng, số lượng, giá của ${tenPhieuTruoc} gần nhất với nhà cung cấp này — sửa lại cho lần này`}>Chép dòng hàng của {tenPhieuTruoc} {lastOfPartner.docNo} ({dmy(lastOfPartner.docDate)})</button>}
                          </div>
                        </>}
                      </td></tr>}
                      {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — dòng diễn giải cuối bảng: chứng từ chi phí đã phân bổ vào phiếu (không phải dòng hàng; tiền đã rải vào cột Chi phí mua hàng từng dòng) (đóng góp) */}
                      {cpPhieu && [...cpPhieu.nguon].map(([id, tien]) => {
                        const c = data.docs.find((d) => d.id === id);
                        const ds = cotTheoThuTu.filter((k) => cotHien[k]);
                        const nCot = ds.reduce((n, k) => n + (k === 'ck' ? 2 : k === 'lo' ? (co('nsx') ? 3 : 2) : 1), 0);
                        const truoc = Math.max(0, ds.indexOf('ten'));
                        return <tr key={`cp-${id}`} className="dong-ghi-chu dong-chi-phi">
                          {truoc > 0 && <td colSpan={truoc} />}
                          <td colSpan={Math.max(1, nCot - truoc)}><i>Chi phí mua hàng: {c && onOpen ? <a href="#" role="button" className="lk" data-view-ok onClick={(e) => { e.preventDefault(); onOpen(c); }} title="Mở chứng từ chi phí">{c.docNo || '(nháp)'}</a> : c?.docNo}{c ? ` · ${names.partnerName(c.partnerCode)}` : ''} — <b>{vnd(tien)}</b> (đã rải vào cột Chi phí mua hàng của từng dòng)</i></td>
                          <td />
                        </tr>;
                      })}
                    </tbody>
                    {!isGiftDoc && (
                      <tfoot>
                        <tr>{dongCong(cnTab && cnTabs.length > 1 ? <b title={`Cộng các dòng giao cho ${names.branchName(cnTab)} — cả đơn (mọi chi nhánh): xem tab Tất cả / Phải trả NCC`}>Cộng {cnTab}</b> : 'Cộng')}</tr>
                      </tfoot>
                    )}
                  </table>
                </div>
                <CuonNgangNoi hop={hopBang} />
              </fieldset>
              </>}
              {/* [2026-11-25 12:00 AM Nguyễn Văn Thủy] bỏ khung Tổng tiền dưới bảng (dòng Cộng của bảng đã có tiền hàng, CK, thuế; Phải trả NCC ở góc trên):
                  chỉ một dòng mảnh những gì bảng không có — CK trên đơn, hạn thanh toán, CKTT, ứng trước, số phải trả; rê chuột xem bảng tính đủ (đóng góp) */}
              {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — phần dưới bảng như mẫu: nút dòng, tra cứu HĐĐT, đính kèm, khối tổng (đóng góp) */}
              {isGoods && !chuaChonNhan && <DuoiBang tep={v.id.startsWith('new-') ? undefined : <div data-view-ok><TepDinhKem ownerType="document" ownerId={v.id} simple compact /></div>} readOnly={readOnly}
                onThemDong={dongTrong && (!isOrder || cnTab) ? () => setThemTrong((n) => n + 1) : undefined}
                onThemGhiChu={() => set({ ghiChuDong: [...(v.ghiChuDong ?? []), { key: newKey(), sau: selKey && v.lines.some((l) => l.lineKey === selKey) ? selKey : v.lines[v.lines.length - 1]?.lineKey, text: '' }] })}
                onXoaHet={v.lines.length || v.ghiChuDong?.length ? () => void hoiXacNhan({ tieuDe: 'Xóa hết dòng', noiDung: 'Xóa mọi dòng hàng và dòng ghi chú của chứng từ này?', dongY: 'Có', huy: 'Không' }).then((ok) => { if (ok) set({ lines: [], ghiChuDong: undefined }); }) : undefined}
                coTraCuu={!isOrder && !isGiftDoc} maTraCuu={v.maTraCuu} linkTraCuu={v.linkTraCuu} onTraCuu={(x) => set({ maTraCuu: x.maTraCuu || undefined, linkTraCuu: x.linkTraCuu || undefined })}
                onDinhKem={() => setPhu('tep')} soTep={hdCoTep.length}
                tong={isGiftDoc ? [{ nhan: 'Giá trị quà', so: calc.payable, dam: true }] : [
                  { nhan: 'Tổng tiền hàng', so: calc.gross, title: 'SL × đơn giá chưa thuế, trước chiết khấu' },
                  { nhan: 'Tiền chiết khấu', so: calc.lineDiscount + calc.orderDiscount, title: `Chiết khấu dòng ${vnd(calc.lineDiscount)} · chiết khấu trên đơn ${vnd(calc.orderDiscount)}` },
                  { nhan: 'Thuế GTGT', so: calc.tax },
                  { nhan: v.kind === 'exchange' ? 'Chênh lệch' : v.kind === 'return' ? (v.settle === 'refund' ? 'Tổng tiền thu' : 'Tổng giảm công nợ') : 'Tổng tiền thanh toán', so: tongPhieu, dam: true },
                  { nhan: 'Chi phí mua hàng', so: cpTong, an: v.kind !== 'receipt', title: 'Chi phí mua hàng các chứng từ chi phí đã phân bổ vào phiếu — thẻ Chi phí' },
                  { nhan: 'Giá trị nhập kho', so: calc.beforeTax + cpTong, an: v.kind !== 'receipt', title: 'Tiền hàng sau chiết khấu (chưa thuế) + chi phí mua hàng' },
                ]}
                phu={isGiftDoc ? [] : [
                  calc.dueDate ? `Hạn thanh toán ${dmy(calc.dueDate)}` : '',
                  calc.ckttExpected ? `CKTT nếu trả đúng hạn ${vnd(calc.ckttExpected)}` : '',
                  (a?.prepayment ?? 0) > 0 ? `Đã ứng trước − ${vnd(a!.prepayment)} · còn phải trả ${vnd(calc.payable - a!.prepayment)}` : '',
                ].filter(Boolean)}
                nutThem={v.discountMode?.mode === 'amount' ? <button type="button" className="ct-link" data-view-ok onClick={() => setPhanBoCk(true)}>Phân bổ chiết khấu</button> : undefined} />}
            </>)}

            {/* [2026-12-07 Nguyễn Văn Thủy] VD bước 8 — thẻ chứng từ con: phiếu chi / uỷ nhiệm chi sinh khi ghi sổ phiếu nhập thanh toán ngay (đóng góp) */}
            {tab === 'chi' && (v.kind === 'receipt' || v.kind === 'cost') && v.payNow && (() => {
              const con = data.docs.find((d) => d.kind === 'payment' && d.status !== 'cancelled' && (d.refIds ?? []).includes(v.id));
              const ten = v.payNow.method === 'bank' ? 'Uỷ nhiệm chi' : 'Phiếu chi';
              const tk = con?.moneyAccount ?? v.payNow.moneyAccount;
              return (
                <div className="mh-panel">
                  <div className="mh-head">
                    <div className="field"><label>Số chứng từ</label><input className="input mono" readOnly value={con?.docNo ?? ''} placeholder="Tự cấp khi ghi sổ" /></div>
                    <div className="field"><label>Ngày hạch toán</label><input className="input" readOnly value={dmy(con?.docDate ?? v.docDate)} /></div>
                    <div className="field"><label>Số tiền</label><input className="input num" readOnly value={vnd(con?.amount ?? calc.payable)} title={con ? undefined : 'Dự kiến: số còn nợ của phiếu nhập (đã trừ ứng trước) tính lúc ghi sổ'} /></div>
                    <div className="field"><label>Trạng thái</label><span>{con ? <span className={`badge ${statusBadge(con.status)}`}>{STATUS_LABEL[con.status]}</span> : <span className="badge badge-gray">Tự lập khi ghi sổ</span>}</span></div>
                    {!readOnly ? <TaiKhoanTien method={v.payNow.method} value={v.payNow.moneyAccount ?? ''} onChange={(x) => set({ payNow: { ...v.payNow!, moneyAccount: x || undefined } })} />
                      : <div className="field"><label>{v.payNow.method === 'bank' ? 'Tài khoản chi' : 'Quỹ'}</label><input className="input" readOnly value={tk ?? 'Mặc định theo cài đặt'} /></div>}
                    {/* [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước B — khối thông tin của phiếu chi con như mẫu: Người nhận, Lý do chi (sửa được, in trên phiếu chi) (đóng góp) */}
                    <div className="field span2"><label title="Người nhận tiền — in trên phiếu chi / uỷ nhiệm chi">Người nhận</label>
                      <input className="input" value={(con ? con.receiver : v.payNow.receiver) ?? ''} placeholder={names.partnerName(v.partnerCode)} disabled={readOnly || Boolean(con)} title={con ? 'Phiếu chi đã lập — sửa ở phiếu chi' : readOnly ? 'Phiếu đã duyệt: không đổi' : undefined}
                        onChange={(e) => set({ payNow: { ...v.payNow!, receiver: e.target.value || undefined } })} /></div>
                    <div className="field span4"><label>Lý do chi</label>
                      <input className="input" value={con?.note ?? v.payNow.reason ?? `${v.kind === 'cost' ? 'Chi tiền mua dịch vụ theo chứng từ' : 'Trả tiền hàng theo phiếu nhập'} ${v.docNo || '(mới)'}${v.partnerCode ? ` cho ${names.partnerName(v.partnerCode)}` : ''}`}
                        disabled={readOnly || Boolean(con)} title={con ? 'Phiếu chi đã lập — sửa ở phiếu chi' : readOnly ? 'Phiếu đã duyệt: không đổi' : 'In trên phiếu chi'} onChange={(e) => set({ payNow: { ...v.payNow!, reason: e.target.value || undefined } })} /></div>
                  </div>
                  {con && onOpen && <button type="button" className="btn btn-sm" data-view-ok onClick={() => onOpen(con)}>Mở {ten.toLowerCase()} {con.docNo}</button>}
                </div>
              );
            })()}
            {tab === 'tien-do' && isOrder && (
              <div className="mh-panel">
                <h4>Tiến độ giao theo chi nhánh nhận <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>— mỗi chi nhánh nhận lập phiếu nhập phần của mình; một phiếu nhập có thể nhiều hoá đơn</span></h4>
                {orderProgressByBranch(v, data.docs, U).map(({ branch, progress: pg, receipts: rs }) => {
                  const rc = orderReconcile(v, data.docs, U, branch);
                  const khos = [...new Set(v.lines.filter((l) => deliveryBranchOf(v, l) === branch).map((l) => l.warehouseCode ?? '').filter(Boolean))];
                  return (
                    <div key={branch} style={{ borderTop: '1px solid var(--line)', paddingTop: 6, marginBottom: 10 }}>
                      <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                        <b>{branch} · {names.branchName(branch)}</b>
                        {khos.length > 0 && <span className="muted" style={{ fontSize: 12 }}>giao tại kho: {khos.map((c) => cay.khoTen(c) || c).join(', ')}</span>}
                        {ttNhom(rc, pg.giftShort, true)}
                        {!pg.done && v.status === 'approved' && onOpen && <button className="btn btn-xs btn-primary" style={{ marginLeft: 'auto' }} onClick={() => onOpen(receiptFromOrder(v, data.docs, today(), U, deliveryBranches(v).length > 1 ? branch : undefined))} title={`Lập phiếu nhập phần còn lại của chi nhánh ${branch}`}>Lập phiếu nhập {branch}</button>}
                      </div>
                      <table className="mh-mini"><thead><tr><th>Mã</th><th>Tên hàng</th><th>ĐVT</th><th className="num">Đặt</th><th className="num" title="Phiếu nhập đã duyệt">Đã nhận</th><th className="num" title="Phiếu nhập nháp / chờ duyệt">Chờ duyệt</th><th className="num">Còn</th><th>Tình trạng</th></tr></thead><tbody>
                        {rc.map((x) => <tr key={x.sku} className={x.state === 'ngoai_don' || x.state === 'thua' || x.state === 'doi_ma' ? 'mh-row-warn' : ''} title={x.receipts.map((r) => `${r.docNo || '(nháp)'} ${r.qty} ${r.unit}`).join(' · ')}>
                          <td className="mono">{x.sku}</td><td>{x.name}</td><td>{x.unit}</td><td className="num">{sl(x.ordered)}</td><td className="num">{sl(x.received)}</td><td className="num">{x.pending ? sl(x.pending) : ''}</td>
                          <td className="num" title="Còn phải giao = đặt − đã nhận − chờ duyệt">{x.ordered ? sl(Math.max(0, x.ordered - x.received - x.pending)) : ''}</td><td style={{ fontSize: 11 }}>{ttRecon(x)}</td></tr>)}
                        {pg.gifts.map((g) => <tr key={`qua-${g.sku}`} className={g.remaining > 0 ? 'mh-row-warn' : ''}>
                          <td className="mono">{g.sku} <span className="badge badge-ok" style={{ fontSize: 10, padding: '0 4px' }}>tặng</span></td><td>{g.name}</td><td>{g.unit}</td><td className="num">{sl(g.ordered)}</td><td className="num">{sl(g.received)}</td><td /><td className="num">{sl(g.remaining)}</td>
                          <td style={{ fontSize: 11 }}>{g.remaining > 0 ? <span className="mh-warn">thiếu quà {g.remaining}</span> : 'đủ'}</td></tr>)}
                      </tbody></table>
                      {rs.length ? <table className="mh-mini" style={{ marginTop: 4 }}><thead><tr><th>Phiếu nhập</th><th>Ngày</th><th>Tình trạng</th><th>Phân kho</th><th className="num">SL (ĐVT nhỏ nhất)</th><th>Hoá đơn</th></tr></thead><tbody>
                        {rs.map((r) => <tr key={r.id}>
                          <td>{onOpen ? <button type="button" className="btn btn-xs mono" data-view-ok onClick={() => onOpen(r)} title={`Mở phiếu ${r.docNo}`}>{r.docNo || '(nháp)'}</button> : <span className="mono">{r.docNo}</span>}</td>
                          <td>{dmy(r.docDate)}</td><td><span className={`badge ${statusBadge(r.status)}`}>{STATUS_LABEL[r.status]}</span></td><td>{cay.khoTen(r.warehouseCode ?? '') || r.warehouseCode || ''}</td>
                          <td className="num">{sl(r.lines.filter((l) => l.lineType === 'buy').reduce((t, l) => t + l.qty * (ratioOf(U[l.sku] ?? [], l.unit) || 1), 0))}</td>
                          <td>{invoicesOf(r).length ? invoicesOf(r).map(invoiceKey).join(', ') : <span className="muted">{r.invoicePlan?.mode === 'none' ? 'hàng không có hoá đơn' : 'chưa có'}</span>}</td></tr>)}
                      </tbody></table> : <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>Chưa có phiếu nhập.</div>}
                    </div>
                  );
                })}
              </div>
            )}
            {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — phiếu nhập: bỏ khối Danh sách hoá đơn, đối soát (rối) — thêm / thay / điều chỉnh qua nút Sửa hoá đơn, đối chiếu hoá đơn ở Trợ lý mua hàng (đóng góp) */}
            {tab === 'hoa-don' && (v.kind === 'receipt' || v.kind === 'cost') && dangDieuChinhHd && <fieldset disabled={readOnly} title={readOnly ? "Bấm Sửa để chỉnh" : undefined} style={{ border: 0, padding: 0, margin: 0 }}>
                {<div className="mh-head">
                  <div className="field"><label title="Hoá đơn sai phải điều chỉnh: hạn thanh toán lùi đúng số ngày NCC sửa hoá đơn">HĐ sai — ngày báo NCC</label><NgayInput className="input" value={v.invoiceFix?.from ?? ''} onChange={(e) => set({ invoiceFix: e.target.value ? { from: e.target.value, to: v.invoiceFix?.to ?? e.target.value } : undefined })} /></div>
                  <div className="field"><label>Ngày nhận HĐ điều chỉnh</label><NgayInput className="input" value={v.invoiceFix?.to ?? ''} disabled={!v.invoiceFix} onChange={(e) => v.invoiceFix && set({ invoiceFix: { ...v.invoiceFix, to: e.target.value || v.invoiceFix.from } })} /></div>
                </div>}
            </fieldset>}
            {tab === 'hoa-don' && (v.kind as string) !== 'receipt' && (v.kind as string) !== 'cost' && !(gon && (v.kind === 'receipt' || v.kind === 'cost') && (hdMode === 'none' || hdMode === 'list')) && (
              <fieldset disabled={readOnly} title={readOnly ? 'Đang xem — bấm Sửa để đổi' : undefined} style={{ border: 0, padding: 0, margin: 0 }}>
                <details className="hd-chi-tiet" open={!invs.length}><summary>Danh sách hoá đơn, đối soát</summary>
                {(v.kind === 'receipt' || v.kind === 'cost') && <div className="mh-panel">
                  <h4 style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>Hoá đơn của phiếu <span className={`badge ${invs.length ? 'badge-info' : 'badge-gray'}`}>{invs.length ? (invs.length > 1 ? `${invs.length} hoá đơn` : 'đã có') : 'chưa có'}</span>{invs.length > 1 && <span className="muted" style={{ fontWeight: 400, fontSize: 12 }} title="Dữ liệu cũ / hoá đơn điều chỉnh">gồm hoá đơn điều chỉnh</span>}
                    <button type="button" className="btn btn-xs" data-view-ok style={{ marginLeft: 'auto' }} disabled={!v.docNo || v.id.startsWith('new-')} onClick={() => setLsHd(true)} title="Ai thêm / bỏ hoá đơn nào, lúc nào; hoá đơn điều chỉnh cho hoá đơn nào">Lịch sử hoá đơn</button></h4>
                  <table className="mh-mini"><thead><tr><th>#</th><th>Ký hiệu</th><th>Số hoá đơn</th><th>Ngày HĐ</th><th className="num">Tổng tiền HĐ</th>{dangDieuChinhHd && <th title="Hoá đơn điều chỉnh / thay thế: chọn hoá đơn bị điều chỉnh — xem chuỗi gốc → điều chỉnh">Điều chỉnh cho HĐ</th>}<th>Ghi chú</th><th title="Hoá đơn đã lưu ở MH22 (có dòng hàng để đối soát SL)">MH22</th><th>Người thêm</th><th /></tr></thead><tbody>
                    {invs.map((h, i) => { const k = invoiceKey(h); const o22 = nccInvoices.some((x) => sameInvoice(x, { no: h.no, series: h.serial })); const chuoi = chuoiDieuChinh(h); const dc = hdDieuChinhDuoc(k); return (
                      <tr key={`${i}-${k}`}>
                        <td>{i + 1}{i === 0 && invs.length > 1 && <span className="badge badge-gray" style={{ fontSize: 10, marginLeft: 3 }} title="Hoá đơn đầu: dùng cho hạn thanh toán, số hoá đơn ở danh sách chứng từ">chính</span>}
                          {/* [2026-12-12 Nguyễn Văn Thủy] HDTT — nhãn màu loại hoá đơn: thay thế (tím) / điều chỉnh (cam) (đóng góp) */}
                          {h.adjusts ? <span className="badge" style={{ fontSize: 10, marginLeft: 3, background: '#ea580c', color: '#fff' }} title={`Hoá đơn điều chỉnh cho ${h.adjusts}`}>Điều chỉnh</span>
                            : /^Thay thế cho/.test(h.note ?? '') ? <span className="badge" style={{ fontSize: 10, marginLeft: 3, background: '#7c3aed', color: '#fff' }} title={h.note}>Thay thế</span> : null}</td>
                        <td><input className="input mono" style={{ width: 90 }} value={h.serial ?? ''} onChange={(e) => doiHd(i, { serial: e.target.value.trim() || undefined })} /></td>
                        <td><input className="input mono" style={{ width: 100 }} value={h.no} onChange={(e) => { const x = e.target.value.trim(); if (x) doiHd(i, { no: x }); }} /></td>
                        <td><NgayInput className="input" value={h.date} onChange={(e) => { if (e.target.value) doiHd(i, { date: e.target.value }); }} /></td>
                        <td><NumInput style={{ width: 110 }} value={h.total} onChange={(n) => doiHd(i, { total: n || undefined })} /></td>
                        {dangDieuChinhHd && <td><select className="select input" style={{ width: 150 }} value={h.adjusts ?? ''} onChange={(e) => doiHd(i, { adjusts: e.target.value || undefined })}><option value="">— hoá đơn gốc —</option>{dc.map((x) => <option key={x} value={x}>{x}</option>)}{h.adjusts && !dc.includes(h.adjusts) && <option value={h.adjusts}>{h.adjusts}</option>}</select>
                          {chuoi.length > 1 && <div className="muted" style={{ fontSize: 10.5 }} title="Chuỗi điều chỉnh: hoá đơn gốc → các lần điều chỉnh">{chuoi.join(' → ')}</div>}</td>}
                        <td><input className="input" style={{ width: 140 }} value={h.note ?? ''} onChange={(e) => doiHd(i, { note: e.target.value || undefined })} /></td>
                        <td>{o22 ? <span className="mh-ok" title="Có ở MH22">✓</span> : <span className="mh-warn" title="Chưa có ở MH22 — nhập / quét hoá đơn ở MH22 để đối soát SL từng dòng">chưa</span>}</td>
                        <td className="muted" style={{ fontSize: 11 }}>{h.by ? <>{h.by}{h.at ? <><br />{new Date(h.at).toLocaleString('vi-VN', { hour12: false })}</> : null}</> : 'chưa ghi'}</td>
                        <td>{!readOnly && <button type="button" className="btn btn-xs" title="Bỏ hoá đơn khỏi phiếu (ghi vào lịch sử)" onClick={() => setInvs(invs.filter((_, j) => j !== i))}>×</button>}</td>
                      </tr>); })}
                    {/* [2026-12-07 11:20 PM Nguyễn Văn Thủy] VD — MỘT phiếu nhập MỘT hoá đơn (hoá đơn = chứng từ con của phiếu ở HT18); thêm hoá đơn thứ hai chỉ khi lập điều chỉnh (đóng góp) */}
                    {!readOnly && (!invs.length || dangDieuChinhHd) && <tr>
                      <td className="muted">+</td>
                      <td><input className="input mono" style={{ width: 90 }} placeholder="Ký hiệu" value={hdMoi.serial} onChange={(e) => setHdMoi({ ...hdMoi, serial: e.target.value.trim() })} /></td>
                      <td style={{ position: 'relative' }}><input className="input mono" style={{ width: 160 }} placeholder="Gõ / chọn số HĐ" value={hdMoi.no}
                        onFocus={() => setGoiYHdMo(true)} onBlur={() => setTimeout(() => setGoiYHdMo(false), 150)}
                        onChange={(e) => { setHdMoi({ ...hdMoi, no: e.target.value.trim() }); setGoiYHdMo(true); }}
                        onKeyDown={(e) => { if (e.key === 'Escape') setGoiYHdMo(false); if (e.key === 'Enter') { e.preventDefault(); if (hdGoiY.length === 1) themHdMh22(hdGoiY[0]!); } }}
                        title="Gõ ký hiệu / số / ngày / tiền để tìm hoá đơn NCC đã có ở MH22 (chưa gán phiếu nhập nào) — chọn để thêm" />
                        {goiYHdMo && <div className="mh-col-pop" style={{ position: 'absolute', left: 0, top: '100%', zIndex: 30, width: 460, maxHeight: 260, overflow: 'auto', padding: 4, background: 'var(--surface, #fff)', border: '1px solid var(--line)', borderRadius: 6, boxShadow: '0 6px 24px rgba(15,34,61,.18)' }} onMouseDown={(e) => e.preventDefault()}>
                          <div className="muted" style={{ fontSize: 11.5, padding: '2px 4px' }}>{!v.partnerCode ? 'Chọn nhà cung cấp trước để hiện hoá đơn của NCC ở MH22' : invQ.isLoading ? 'đang tải…' : hdGoiY.length ? `Hoá đơn của NCC ở MH22 chưa gán phiếu nhập (${hdGoiY.length}) — chọn để thêm` : 'Không có hoá đơn MH22 khớp — điền ký hiệu, ngày, tiền rồi bấm Thêm'}</div>
                          {v.partnerCode && hdGoiY.slice(0, 50).map((x) => <button type="button" key={x.id} className="mh-goi-y-hd" style={{ display: 'flex', gap: 10, width: '100%', textAlign: 'left', padding: '4px 6px', border: 0, background: 'none', cursor: 'pointer', fontSize: 12.5 }} onClick={() => themHdMh22(x)}
                            title={x.unmatched ? `${x.unmatched} dòng chưa nhận diện mã — nhận diện ở MH22 để đối soát SL` : undefined}>
                            <span className="mono" style={{ minWidth: 130 }}>{invoiceLabel(x)}</span><span>{dmy(x.date)}</span><span className="num" style={{ marginLeft: 'auto' }}>{vnd(x.total)}</span><span className="muted">{x.lineCount} dòng{x.unmatched ? <span className="mh-warn"> ({x.unmatched} chưa mã)</span> : null}</span>
                          </button>)}
                        </div>}</td>
                      <td><NgayInput className="input" value={hdMoi.date || v.docDate} onChange={(e) => setHdMoi({ ...hdMoi, date: e.target.value })} /></td>
                      <td><NumInput style={{ width: 110 }} value={hdMoi.total} onChange={(n) => setHdMoi({ ...hdMoi, total: n || undefined })} /></td>
                      <td colSpan={dangDieuChinhHd ? 5 : 4}><button type="button" className="btn btn-xs btn-primary" disabled={!hdMoi.no} title="Thêm hoá đơn gõ tay (chưa có ở MH22)" onClick={() => { themHd({ no: hdMoi.no, ...(hdMoi.serial ? { serial: hdMoi.serial } : {}), date: hdMoi.date || v.docDate, ...(hdMoi.total ? { total: hdMoi.total } : {}) }); setHdMoi({ serial: '', no: '', date: '' }); }}>Thêm</button></td>
                    </tr>}
                    {!invs.length && readOnly && <tr><td colSpan={10} className="muted">Phiếu chưa có hoá đơn{v.invoicePlan?.mode === 'none' ? ' (hàng không có hoá đơn)' : ''}.</td></tr>}
                  </tbody></table>
                  {v.kind === 'receipt' && invs[0] && <div style={{ marginTop: 8 }}><DongHoaDon hd={invs[0]} mh22Id={invs[0].supplierInvoiceId ?? nccInvoices.find((x) => sameInvoice(x, { no: invs[0]!.no, series: invs[0]!.serial }))?.id}
                    phieu={v} dong={calc.lines} onOpen={(id) => setXemHd(id)} onCreated={() => void invQ.refetch()} /></div>}
                  {a?.invoiceQty?.missing.length ? <div className="mh-warn" style={{ fontSize: 12, marginTop: 4 }}>Chưa đối soát SL được: {a.invoiceQty.missing.join('; ')}</div> : null}
                  {v.status === 'approved' && !stored?.adjust && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Hoá đơn sai / NCC xuất hoá đơn thay thế, điều chỉnh: bấm <b>Lập điều chỉnh</b> rồi sửa hoá đơn trên phiếu điều chỉnh (hoặc xử lý từ Xử lý hoá đơn đầu vào MH22); mọi lần thêm / bỏ / thay hoá đơn xem ở <b>Lịch sử hoá đơn</b>.</div>}
                  {/* [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — luồng hoá đơn qua chuỗi điều chỉnh (đóng góp) */}
                  {!v.id.startsWith('new-') && <LuongHoaDon id={v.id} onOpen={onOpen} />}
                  {!readOnly && !invs.length && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Thêm hoá đơn: bấm vào ô <b>Số HĐ</b> ở dòng cuối — hiện hoá đơn của NCC đã có ở MH22 (chưa gán phiếu nhập), gõ để tìm, bấm là thêm. Hoá đơn chưa có ở MH22 thì điền đủ rồi bấm <b>Thêm</b>.</div>}
                  {a?.invoiceQty?.shared.length ? <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Hoá đơn dùng chung với phiếu nhập khác (NCC giao nhiều lần một hoá đơn): {a.invoiceQty.shared.join(', ')} — không so SL phiếu này với cả hoá đơn.</div> : null}
                </div>}
                {/* [2026-11-25 12:00 AM Nguyễn Văn Thủy] ngày báo HĐ sai / nhận HĐ điều chỉnh: chỉ khi đang lập bản điều chỉnh phiếu (Sửa sau duyệt) (đóng góp) */}
                {v.kind === 'receipt' && dangDieuChinhHd && <div className="mh-head">
                  <div className="field"><label title="Hoá đơn sai phải điều chỉnh: hạn thanh toán lùi đúng số ngày NCC sửa hoá đơn">HĐ sai — ngày báo NCC</label><NgayInput className="input" value={v.invoiceFix?.from ?? ''} onChange={(e) => set({ invoiceFix: e.target.value ? { from: e.target.value, to: v.invoiceFix?.to ?? e.target.value } : undefined })} /></div>
                  <div className="field"><label>Ngày nhận HĐ điều chỉnh</label><NgayInput className="input" value={v.invoiceFix?.to ?? ''} disabled={!v.invoiceFix} onChange={(e) => v.invoiceFix && set({ invoiceFix: { ...v.invoiceFix, to: e.target.value || v.invoiceFix.from } })} /></div>
                </div>}
                {v.kind !== 'receipt' && <div className="mh-head">
                  <div className="field"><label>Số hoá đơn</label><input className="input mono" value={v.invoice?.no ?? ''} onChange={(e) => set({ invoice: e.target.value ? { no: e.target.value.trim(), serial: v.invoice?.serial, date: v.invoice?.date || v.docDate, total: v.invoice?.total } : undefined })} /></div>
                  <div className="field"><label>Ký hiệu</label><input className="input mono" value={v.invoice?.serial ?? ''} disabled={!v.invoice} onChange={(e) => v.invoice && set({ invoice: { ...v.invoice, serial: e.target.value } })} /></div>
                  <div className="field"><label>Ngày hoá đơn</label><NgayInput className="input" value={v.invoice?.date ?? ''} disabled={!v.invoice} onChange={(e) => v.invoice && set({ invoice: { ...v.invoice, date: e.target.value } })} /></div>
                  <div className="field"><label>Tổng tiền trên hoá đơn</label><input className="input num" value={fmt(v.invoice?.total)} disabled={!v.invoice} onChange={(e) => v.invoice && set({ invoice: { ...v.invoice, total: num(e.target.value) || undefined } })} /></div>
                  {dangDieuChinhHd && <>
                  <div className="field"><label title="Hoá đơn sai phải điều chỉnh: hạn thanh toán lùi đúng số ngày NCC sửa hoá đơn">HĐ sai — ngày báo NCC</label><NgayInput className="input" value={v.invoiceFix?.from ?? ''} onChange={(e) => set({ invoiceFix: e.target.value ? { from: e.target.value, to: v.invoiceFix?.to ?? e.target.value } : undefined })} /></div>
                  <div className="field"><label>Ngày nhận HĐ điều chỉnh</label><NgayInput className="input" value={v.invoiceFix?.to ?? ''} disabled={!v.invoiceFix} onChange={(e) => v.invoiceFix && set({ invoiceFix: { ...v.invoiceFix, to: e.target.value || v.invoiceFix.from } })} /></div>
                  </>}
                </div>}
                <div className="mh-panel">
                  <h4>Đối soát tự động</h4>
                  <table className="mh-mini"><tbody>
                    <tr><td>Tổng tính từ dòng hàng (sau CK, gồm thuế)</td><td className="num">{vnd(calc.payable)}</td><td /></tr>
                    {(() => { const tong = v.kind === 'receipt' ? (invs.some((h) => h.total) ? invs.reduce((t, h) => t + (h.total ?? 0), 0) : 0) : v.invoice?.total ?? 0; return (
                    <tr><td>Tổng trên hoá đơn{invs.length > 1 ? ` (${invs.length} hoá đơn cộng lại)` : ''}</td><td className="num">{tong ? vnd(tong) : '—'}</td>
                      <td>{tong ? (Math.abs(tong - calc.payable) < 1 ? <span className="mh-ok">✓ khớp</span> : <span className="mh-bad">lệch {vnd(tong - calc.payable)}</span>) : <span className="muted">chưa nhập</span>}</td></tr>); })()}
                    <tr><td>Trùng số hoá đơn cùng NCC</td><td /><td>{checks.some((c) => c.code === 'invoice_dup') ? <span className="mh-bad">⛔ {checks.find((c) => c.code === 'invoice_dup')!.text}</span> : <span className="mh-ok">✓ không trùng</span>}</td></tr>
                    <tr><td>Tiền ứng trước chưa đối trừ</td><td className="num">{vnd(a?.prepayment)}</td><td>{a?.prepayment ? <span className="mh-ok">tự đối trừ khi duyệt</span> : <span className="muted">—</span>}</td></tr>
                  </tbody></table>
                </div>
                {v.kind === 'receipt' && (() => {
                  const cs = checks.filter((x) => ['inv_match', 'inv_diff', 'inv_not_stored', 'inv_qty_diff', 'inv_qty_match', 'inv_split_unknown'].includes(x.code));
                  return (
                    <div className="mh-panel">
                      <h4>Đối soát với hoá đơn NCC đã lưu (MH22) — từng dòng: số lượng, giá chưa thuế, thuế suất, tổng tiền</h4>
                      {!invs.length ? <div className="muted">Chưa có hoá đơn. Thêm ở bảng trên (gõ số, hoặc lấy từ MH22){v.invoicePlan?.mode === 'none' ? ' — đơn khai hàng không có hoá đơn' : ''}.</div>
                        : !a ? <div className="muted">Chọn đủ nhà cung cấp, chi nhánh, ngày phiếu là phần mềm đối soát ngay.</div>
                        : !cs.length ? <div className="muted">Hoá đơn chưa có ở MH22 — nhập Excel / quét hoá đơn ở <Link to="/mua-hang/hoa-don-ncc">MH22</Link> để đối soát từng dòng.</div>
                        : cs.map((c, i) => <div key={i} className={c.level === 'error' || c.code === 'inv_diff' ? 'mh-bad' : c.code === 'inv_match' || c.code === 'inv_qty_match' ? 'mh-ok' : 'muted'}>{c.code === 'inv_match' || c.code === 'inv_qty_match' ? '✓ ' : c.level === 'error' || c.code === 'inv_diff' ? '⚠ ' : ''}{c.text}</div>)}
                    </div>
                  );
                })()}
                {doiSoat3.length > 0 && (
                  <div className="mh-panel">
                    <h4>Đối soát 3 bên theo từng mã: {donGoc ? <>đơn đặt {donGoc.docNo}{donNhieuCN ? ` (phần chi nhánh ${v.branchCode})` : ''}</> : 'nhập ngoài đơn'} ↔ thực nhận ↔ hoá đơn{invs.length > 1 ? ` (${invs.length} hoá đơn cộng dồn)` : ''} <span className="muted" style={{ fontWeight: 400 }}>· theo ĐVT nhỏ nhất</span></h4>
                    <table className="mh-mini"><thead><tr><th>Mã hàng</th><th>Tên hàng</th><th>ĐVT</th>{donGoc && <><th className="num" title="SL đặt giao chi nhánh này">Đặt</th><th className="num" title="Phiếu nhập khác theo đơn (cùng chi nhánh, chưa huỷ)">Đã nhận phiếu khác</th><th className="num" title="SL đơn còn phải nhập sau khi trừ SL mua đang nhập trên phiếu này (tính lại khi gõ SL)">Còn phải nhập</th></>}<th className="num">Thực nhận (phiếu này)</th><th className="num" title="Cộng dồn SL các hoá đơn của phiếu (MH22)">Theo hoá đơn</th><th>Kết quả</th></tr></thead><tbody>
                      {doiSoat3.map((x) => <tr key={x.sku} className={x.loi.length ? 'mh-row-warn' : ''}>
                        <td className="mono">{x.sku}</td><td>{x.name}</td><td>{x.bu}</td>
                        {donGoc && <><td className="num">{x.p ? sl(x.p.orderedBase) : ''}</td><td className="num">{x.p ? sl(x.p.receivedBase) : ''}</td><td className="num" title={x.p ? `Trước phiếu này còn ${sl(x.p.remainingBase)} − phiếu này nhập ${sl(x.nhanMua)}` : undefined}>{x.p ? sl(x.p.remainingBase - x.nhanMua) : ''}</td></>}
                        <td className="num"><b>{sl(x.nhanAll)}</b></td><td className={`num ${x.hd !== undefined && Math.abs(x.hd - x.nhanAll) > 1e-6 ? 'mh-bad' : ''}`}>{x.hd === undefined ? <span className="muted">—</span> : sl(x.hd)}</td>
                        <td style={{ fontSize: 11.5 }}>{x.loi.length ? <span className="mh-bad">⚠ {x.loi.join(' · ')}</span> : <span className="mh-ok">✓ khớp</span>}{x.ghi.length ? <span className="muted"> · {x.ghi.join(' · ')}</span> : null}</td></tr>)}
                    </tbody></table>
                    {lech3.length > 0 && <div className="mh-warn" style={{ fontSize: 12, marginTop: 4 }}>{lech3.length} mã lệch — sửa SL / thêm hoá đơn; lệch SL với hoá đơn vẫn ghi sổ được, kế toán cân nhắc.</div>}
                  </div>
                )}
                </details>
              </fieldset>
            )}

            {(() => {
              const noiDung = (<>
            {((tab === 'thanh-toan' && !gon) || theXem === 'thanh-toan') && (() => {
              // Ba câu hỏi người dùng hay hỏi — trả lời thẳng bằng câu, chi tiết kỹ thuật để trong nút "đặt riêng".
              const due = a?.calc.dueDate ?? calc.dueDate;
              const termTrace = calc.trace.find((t) => t.kind === 'payment_term');
              const ckttPct = calc.ckttExpected && calc.payable ? Math.round((calc.ckttExpected / calc.payable) * 10000) / 100 : 0;
              const nccLink = v.partnerCode ? '/mua-hang/hop-dong' : '';
              const sum = (v.schedule ?? []).reduce((x, y) => x + y.amount, 0);
              return (
              <fieldset disabled={readOnly} title={readOnly ? 'Đang xem — bấm Sửa để đổi' : undefined} style={{ border: 0, padding: 0, margin: 0 }}>
                <div className="mh-grid2">
                  <div className="mh-panel mh-qa">
                    <h4>① Khi nào phải trả tiền cho nhà cung cấp?</h4>
                    {v.term ? <>
                      <div className="mh-qa-ans">Hạn trả: <b>{due ? dmy(due) : '—'}</b> <span className="badge badge-info">đặt riêng cho phiếu này</span></div>
                      <div style={{ marginTop: 6 }}><TermEditor rule={v.term as unknown as Record<string, unknown>} onChange={(r) => set({ term: r as unknown as PDoc['term'] })} /></div>
                      <div className="muted" style={{ fontSize: 12 }}>{termText(v.term)}</div>
                      {!readOnly && <button type="button" className="btn btn-xs" style={{ marginTop: 6 }} onClick={() => set({ term: undefined })}>Bỏ — dùng theo hợp đồng với NCC</button>}
                    </> : termTrace ? <>
                      <div className="mh-qa-ans">Hạn trả: <b>{due ? dmy(due) : '—'}</b></div>
                      <div className="muted" style={{ fontSize: 12.5 }}>Theo hợp đồng với NCC: {termTrace.text}</div>
                      {!readOnly && <button type="button" className="btn btn-xs" style={{ marginTop: 6 }} onClick={() => set({ term: { basis: 'receipt_date', days: 10, workingDays: true, dayType: 'working' } as PDoc['term'] })}>Phiếu này có hạn khác? Đặt hạn riêng</button>}
                    </> : <>
                      <div className="mh-qa-ans mh-warn">Chưa biết hạn trả</div>
                      <div className="muted" style={{ fontSize: 12.5 }}>Nhà cung cấp này chưa thiết lập điều khoản trả tiền (ví dụ "10 ngày làm việc kể từ ngày nhận hàng"). Khai một lần, các phiếu sau tự tính hạn.</div>
                      <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                        {nccLink && <a className="btn btn-xs btn-primary" href={nccLink} target="_blank" rel="noreferrer">Khai điều khoản cho NCC (mở hồ sơ NCC)</a>}
                        {!readOnly && <button type="button" className="btn btn-xs" onClick={() => set({ term: { basis: 'receipt_date', days: 10, workingDays: true, dayType: 'working' } as PDoc['term'] })}>Đặt hạn riêng cho phiếu này</button>}
                      </div>
                    </>}
                  </div>
                  <div className="mh-panel mh-qa">
                    <h4>② Trả đúng hạn có được giảm tiền không?</h4>
                    {calc.ckttExpected ? <>
                      <div className="mh-qa-ans mh-ok">Có — giảm {Number(ckttPct).toLocaleString('vi-VN')}% nếu trả trước {due ? dmy(due) : 'hạn'}</div>
                      <div style={{ fontSize: 13 }}>Được giảm <b>{vnd(calc.ckttExpected)}</b> → chỉ phải trả <b>{vnd(calc.payable - calc.ckttExpected)}</b>. Phần giảm ghi khi trả tiền ở <i>Tiền mặt / Tiền gửi → Trả tiền nhà cung cấp theo hoá đơn</i>.</div>{/* [2026-12-23 03:20 PM Nguyễn Văn Thủy] LOI-HDSD-#41 — trỏ đúng nơi trả tiền mới (đóng góp) */}
                      <div className="row" style={{ gap: 6, alignItems: 'center', marginTop: 6, fontSize: 12.5 }}>Dự kiến trả ngày <NgayInput className="input" style={{ width: 150 }} value={payDate} onChange={(e) => setPayDate(e.target.value)} />
                        {payDate && (() => { const r = ckttFor(calc.payable, ckttPct, calc.dueDate, payDate, calc.payable - calc.ckttExpected); return <span className={r.eligible ? 'mh-ok' : 'mh-bad'}>{r.eligible ? `kịp hạn — được giảm ${vnd(r.amount)}` : r.reason}</span>; })()}</div>
                    </> : <>
                      <div className="mh-qa-ans">Không</div>
                      <div className="muted" style={{ fontSize: 12.5 }}>Nhà cung cấp này không giảm tiền khi trả đúng hạn.</div>
                    </>}
                    {!readOnly && (v.cktt ? (
                      <div className="row" style={{ gap: 6, alignItems: 'center', marginTop: 6, fontSize: 12.5 }}>Phiếu này giảm <NumInput style={{ width: 64 }} value={v.cktt.pct} blankZero={false} onChange={(n) => set({ cktt: n === null ? undefined : { pct: n } })} /> % nếu trả đúng hạn <button type="button" className="btn btn-xs" onClick={() => set({ cktt: undefined })}>Bỏ — theo hợp đồng</button></div>
                    ) : <button type="button" className="btn btn-xs" style={{ marginTop: 6 }} onClick={() => set({ cktt: { pct: ckttPct || 1 } })}>Phiếu này có thoả thuận giảm riêng? Ghi %</button>)}
                  </div>
                </div>
                <div className="mh-panel mh-qa">
                  <h4>③ Trả một lần hay nhiều lần? {!readOnly && !(v.schedule ?? []).length && <button className="btn btn-xs" style={{ marginLeft: 'auto' }} onClick={() => { const n = 3; const each = Math.floor(calc.payable / n); set({ schedule: Array.from({ length: n }, (_, k) => ({ seq: k + 1, dueDate: due ?? v.docDate, amount: k === n - 1 ? calc.payable - each * (n - 1) : each })) }); }}>Chia 3 đợt</button>}</h4>
                  {(v.schedule ?? []).length ? (
                    <table className="mh-mini"><thead><tr><th>Đợt</th><th>Hạn trả đợt</th><th className="num">Số tiền</th><th /></tr></thead><tbody>
                      {(v.schedule ?? []).map((x, k) => (
                        <tr key={k}><td>{x.seq}</td>
                          <td><NgayInput className="input" value={x.dueDate} onChange={(e) => set({ schedule: v.schedule!.map((y, m) => (m === k ? { ...y, dueDate: e.target.value } : y)) })} /></td>
                          <td className="num"><input className="input num" value={fmt(x.amount)} onChange={(e) => set({ schedule: v.schedule!.map((y, m) => (m === k ? { ...y, amount: num(e.target.value) } : y)) })} /></td>
                          <td><button className="btn btn-xs" title="Bỏ đợt" onClick={() => set({ schedule: v.schedule!.filter((_, m) => m !== k) })}>×</button></td></tr>
                      ))}
                      <tr><td colSpan={2}>Cộng</td><td className={`num ${sum === calc.payable ? 'mh-ok' : 'mh-bad'}`}>{vnd(sum)} / {vnd(calc.payable)}</td><td>{!readOnly && <button className="btn btn-xs" onClick={() => set({ schedule: undefined })}>Trả một lần</button>}</td></tr>
                    </tbody></table>
                  ) : <div className="muted" style={{ fontSize: 12.5 }}>Trả một lần{due ? ` trước ${dmy(due)}` : ''}. NCC cho trả nhiều lần thì bấm "Chia 3 đợt" rồi sửa ngày, số tiền từng đợt — tiền trả sau này tự trừ vào đợt sớm trước.</div>}
                </div>
                {(a?.prepayment ?? 0) > 0 && <div className="alert alert-ok">Đã ứng trước {vnd(a!.prepayment)} theo đơn {a!.refOrder?.docNo} — khi duyệt tự trừ, còn phải trả {vnd(Math.max(0, calc.payable - a!.prepayment))}.</div>}
              </fieldset>
              );
            })()}
            {theXem === 'tra' && v.kind === 'payment' && <BangChungTuTra v={v} docs={data.docs} hienTk={hienTk} readOnly={readOnly}
              onBo={(id) => set({ refIds: (v.refIds ?? []).filter((x) => x !== id) })} onMo={(d) => onOpen?.(d)} />}
            {theXem === 'hach-toan' && (
              <>
                {stored?.links.length ? (
                  <div className="alert alert-ok" style={{ marginBottom: 8 }}>
                    {/* [2026-12-23 03:05 PM Nguyễn Văn Thủy] LOI-HDSD-#43 — tên màn ACC14 theo menu hiện tại (đóng góp) */}
                    Đã ghi sổ: {stored.links.map((l) => `${l.role} ${l.docNo}`).join(' · ')} — xem bút toán ở <b>Chứng từ chờ vào sổ</b> (ACC14) theo số chứng từ.
                  </div>
                ) : null}
                {/* [2026-12-07 10:50 PM Nguyễn Văn Thủy] HT — hạch toán TỪNG DÒNG: mỗi mã hàng một cặp Nợ / Có tiền hàng và một cặp thuế, kế toán soát được
                    dòng nào ghi TK nào (tài liệu 45). Cộng các dòng = bảng tổng hợp bên dưới (đóng góp) */}
                {a && ['receipt', 'return', 'cost'].includes(v.kind) && calc.lines.some((l) => l.beforeTax || l.tax) && (() => {
                  const A = a.accounts;
                  const tra = v.kind === 'return';
                  // [2026-12-23 03:00 PM Nguyễn Văn Thủy] LOI-HDSD-#8 — chứng từ chi phí phân bổ vào phiếu nhập: Nợ TK của phiếu nhập (kho) như bút toán thật (đóng góp)
                  const tkPb = khongQuaKho && (v.phanBoVao ?? []).length ? (a.entries.find((e) => e.debit !== A.vatIn)?.debit ?? A.stock) : undefined;
                  const tkHang = (l: (typeof calc.lines)[number]) => (v.kind === 'cost' ? (v.purchaseCost ? A.stock : (l as { account?: string }).account || A.expense) : tkPb ?? (tkNoDong(l) || A.stock));
                  const dong = calc.lines.filter((l) => l.beforeTax || l.tax);
                  return (
                    <div className="mh-panel">
                      <h4>Hạch toán từng dòng <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>— xem để đối chiếu; sửa TK ở các cột TK trên bảng hàng</span></h4>
                      <table className="mh-mini"><thead><tr><th>#</th><th>Mã hàng</th><th>Tên hàng</th><th>Diễn giải</th><th>TK Nợ</th><th>TK Có</th><th className="num">Số tiền</th></tr></thead><tbody>
                        {dong.flatMap((l, i) => [
                          l.beforeTax ? <tr key={`${l.lineKey}-h`}><td rowSpan={l.tax ? 2 : 1}>{i + 1}</td><td className="mono" rowSpan={l.tax ? 2 : 1}>{l.sku}</td><td rowSpan={l.tax ? 2 : 1}>{l.name}</td>
                            <td>{tra ? 'Trả hàng' : v.kind === 'cost' ? 'Chi phí' : 'Tiền hàng'}</td><td className="mono">{tra ? tkCoDong(l) || A.payable : tkHang(l)}</td><td className="mono">{tra ? tkNoDong(l) || A.stock : tkCoDong(l) || A.payable}</td><td className="num">{vnd(l.beforeTax)}</td></tr> : null,
                          l.tax ? <tr key={`${l.lineKey}-t`}>{!l.beforeTax && <><td>{i + 1}</td><td className="mono">{l.sku}</td><td>{l.name}</td></>}
                            <td>Thuế GTGT {l.taxCode ?? ''}</td><td className="mono">{tra ? tkCoDong(l) || A.payable : tkThueDong(l) || A.vatIn}</td><td className="mono">{tra ? tkThueDong(l) || A.vatIn : tkCoDong(l) || A.payable}</td><td className="num">{vnd(l.tax)}</td></tr> : null,
                        ])}
                        <tr><td colSpan={6}><b>Cộng</b></td><td className="num"><b>{vnd(dong.reduce((t, l) => t + l.beforeTax + l.tax, 0))}</b></td></tr>
                      </tbody></table>
                    </div>
                  );
                })()}
                <div className="mh-panel">
                  <h4>Tổng hợp bút toán {v.status === 'cancelled' ? 'của phiếu (đã huỷ — không ghi sổ, không tính vào công nợ, thưởng)' : `${stored?.links.length ? 'đã ghi' : 'sẽ ghi khi duyệt'} (tài khoản theo cấu hình của đơn vị)`}</h4>
                  <table className="mh-mini"><thead><tr><th>Nợ</th><th>Có</th><th className="num">Số tiền</th><th>Diễn giải</th></tr></thead><tbody>
                    {(a?.entries ?? []).map((e, i) => <tr key={i}><td className="mono">{e.debit}</td><td className="mono">{e.credit}</td><td className="num">{vnd(e.amount)}</td><td>{e.text}</td></tr>)}
                    {!(a?.entries ?? []).length && <tr><td colSpan={4} className="muted">{v.kind === 'order' ? 'Đơn đặt hàng không ghi sổ (chỉ giữ hạn mức).' : analyzing ? 'Đang tính…' : 'Chưa đủ thông tin.'}</td></tr>}
                    {(a?.prepayment ?? 0) > 0 && <tr><td colSpan={4} className="muted">Đối trừ ứng trước {vnd(a!.prepayment)}: cùng tài khoản phải trả nên không sinh bút toán — chỉ trừ khoản công nợ.</td></tr>}
                    {/* [2026-12-23 03:20 PM Nguyễn Văn Thủy] LOI-HDSD-#41 #42 — trả tiền NCC nay lập ở Tiền mặt / Tiền gửi → Trả tiền nhà cung cấp theo hoá đơn (đóng góp) */}
                    {calc.ckttExpected ? <tr><td colSpan={4} className="muted">CKTT {vnd(calc.ckttExpected)} chỉ ghi khi trả đúng hạn (Tiền mặt / Tiền gửi → Trả tiền nhà cung cấp theo hoá đơn): Nợ 331 / Có 515.</td></tr> : null}
                  </tbody></table>
                </div>
                {v.allocation?.length ? (
                  <div className="mh-panel">
                    <h4>Phân bổ theo mã hàng</h4>
                    {/* // [2026-12-14 02:10 PM Võ Hoàng] PHASE-047 — S047-4 (đóng góp) */}
                    <BangNho
                      rows={v.allocation}
                      rowKey={(x) => x.sku}
                      columns={[
                        { key: 'sku', header: 'Mã hàng', className: 'mono', value: (x) => x.sku },
                        { key: 'name', header: 'Tên', value: (x) => x.name },
                        { key: 'amount', header: 'Số tiền', type: 'money', value: (x) => x.amount, render: (x) => vnd(x.amount) },
                      ]}
                    />
                  </div>
                ) : null}
              </>
            )}

            {theXem === 'lich-su' && !!stored?.boGhiSo?.length && <div className="mh-panel" style={{ marginBottom: 8 }}>
              <b>Các lần bỏ ghi sổ</b> <span className="muted" style={{ fontSize: 12 }}>— bút toán đảo (số âm) xem ở tab Hạch toán / sổ chi tiết</span>
              {/* // [2026-12-14 02:10 PM Võ Hoàng] PHASE-047 — S047-4 (đóng góp) */}
              <div style={{ marginTop: 6 }}><BangNho
                rows={stored!.boGhiSo!}
                rowKey={(_x, i) => String(i)}
                columns={[
                  { key: 'at', header: 'Lúc', value: (x) => x.at, render: (x) => <span style={{ whiteSpace: 'nowrap' }}>{new Date(x.at).toLocaleString('vi-VN')}</span> },
                  { key: 'by', header: 'Người', value: (x) => x.by },
                  { key: 'reason', header: 'Lý do', value: (x) => x.reason },
                  { key: 'docNos', header: 'Chứng từ đã đảo', className: 'mono', value: (x) => x.docNos.join(', ') || '—' },
                  { key: 'docDate', header: 'Ngày hạch toán', title: 'Bản đã ghi sổ trước khi bỏ ghi sổ', value: (x) => x.ban.docDate, render: (x) => fmtDate(x.ban.docDate) },
                  { key: 'total', header: 'Tổng tiền', type: 'money', value: (x) => x.ban.totals.total, render: (x) => fmt(x.ban.totals.total) },
                  { key: 'invoices', header: 'Hoá đơn', value: (x) => (x.ban.invoices as DocInvoice[]).map((h) => invoiceKey(h)).join(', ') || '—' },
                ]}
              /></div>
            </div>}
            {theXem === 'lich-su' && !!stored?.adjustments?.length && <div className="mh-panel" style={{ marginBottom: 8 }}>
              <b>Các lần điều chỉnh sau khi ghi sổ</b>
              {/* // [2026-12-14 02:10 PM Võ Hoàng] PHASE-047 — S047-4 (đóng góp) */}
              <div style={{ marginTop: 6 }}><BangNho
                rows={stored!.adjustments!}
                rowKey={(_x, i) => String(i)}
                columns={[
                  { key: 'by', header: 'Lập', value: (x) => `${x.by} ${x.at}`, render: (x) => <>{x.by}<br /><small className="muted">{new Date(x.at).toLocaleString('vi-VN')}</small></> },
                  { key: 'reason', header: 'Lý do', value: (x) => x.reason },
                  { key: 'approvedBy', header: 'Duyệt', value: (x) => `${x.approvedBy} ${x.approvedAt}`, render: (x) => <>{x.approvedBy}<br /><small className="muted">{new Date(x.approvedAt).toLocaleString('vi-VN')}</small></> },
                  { key: 'changes', header: 'Thay đổi', value: (x) => x.changes.join('; '), render: (x) => (x.changes.length ? x.changes.join('; ') : <span className="muted">—</span>) },
                ]}
              /></div>
            </div>}
            {theXem === 'dieu-chinh' && !v.id.startsWith('new-') && <div className="mh-panel"><LichSuDieuChinh id={v.id} onOpen={onOpen} /></div>}
            {theXem === 'lich-su' && <div className="mh-panel">{v.docNo && !v.id.startsWith('new-') ? <LichSu docNo={v.docNo} title={`Lịch sử phiếu ${v.docNo}: ai tạo / sửa / duyệt, lúc nào, đổi gì`} /> : <div className="muted">Phiếu chưa ghi.</div>}</div>}
            {theXem === 'tep' && <div className="mh-panel"><h4>Tệp đính kèm của phiếu (hoá đơn, biên bản, CO / CQ, biên bản…)</h4><TepDinhKem ownerType="document" ownerId={v.id} defaultKind="hoa_don" /></div>}
            {(theXem === 'tep-ncc' || (gon && theXem === 'tep')) && <div className="mh-panel"><h4>Tệp của nhà cung cấp {v.partnerCode ? `${v.partnerCode} — ${names.partnerName(v.partnerCode)}` : ''} (hợp đồng, phụ lục, báo giá, CO / CQ… — dùng chung mọi phiếu của NCC, xem cả ở hồ sơ NCC)</h4>
              {v.partnerCode ? <TepDinhKem ownerType="partner" ownerId={v.partnerCode} defaultKind="hop_dong" /> : <div className="muted">Chọn nhà cung cấp trước.</div>}</div>}
            
            {phu === 'chi-phi' && <ChiPhiMuaHang phieu={v} docs={data.docs} mdChiPhi={mdChiPhi} onOpen={onOpen ? (d) => { setPhu(null); onOpen(d); } : undefined} />}
            {theXem === 'gia-von' && (
              <div className="mh-panel">
                <h4>Giá vốn thực tế từng dòng (trước thuế)</h4>
                <table className="mh-mini"><thead><tr><th>Mã</th><th>Loại dòng</th><th className="num">SL</th><th className="num">Đơn giá gốc</th><th className="num">CK dòng</th><th className="num">CK đơn phân bổ</th><th className="num">Sau CK trước thuế</th><th className="num">Giá vốn / ĐVT</th></tr></thead><tbody>
                  {calc.lines.map((l) => <tr key={l.lineKey}><td className="mono">{l.sku}</td><td>{LINE_TYPE[l.lineType]}</td><td className="num">{fmt(l.qty)}</td><td className="num">{fmt(l.price)}</td><td className="num">{fmt(l.lineDiscount)}</td><td className="num">{fmt(l.orderDiscount)}</td><td className="num">{fmt(l.beforeTax)}</td><td className="num"><b>{l.lineType === 'gift_consumer' ? '—' : fmt(l.realUnitCost)}</b></td></tr>)}
                </tbody></table>
                <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>KM người bán chia vào giá: SL tăng, giá trị không đổi → giá vốn đơn vị giảm. Chi phí mua hàng và thưởng cuối kỳ phân bổ thêm ở màn "Phân bổ & giá vốn thực tế" (MH07).</div>
              </div>
            )}
              </>);
              // [2026-12-13 Nguyễn Văn Thủy] UXMH — hộp phụ (nhật ký, hạch toán, giá vốn, đính kèm…) mở ở ngăn trượt nửa màn phải như mẫu (đóng góp)
              return phu ? <NganTruot title={({ 'hach-toan': 'Hạch toán', 'gia-von': 'Giá vốn thực tế', tep: 'Đính kèm', 'lich-su': 'Nhật ký', 'thanh-toan': 'Hạn thanh toán', 'chi-phi': 'Chi phí mua hàng' } as Record<string, string>)[phu] ?? ''} onClose={() => setPhu(null)} footer={<button className="btn" onClick={() => setPhu(null)}>Đóng</button>}><div className="full uxc">{noiDung}</div></NganTruot> : noiDung;
            })()}
          </div>

          {choTroLy && createPortal(<aside className="mh-side mh-side-rail">
            <div className="tl-the" role="tablist">
              <button type="button" role="tab" data-view-ok aria-selected={tlThe === 'kt'} className={tlThe === 'kt' ? 'on' : ''} onClick={() => setTlThe('kt')}>Kiểm tra phiếu{checksXem.length > 0 && <i className={blocking.length ? 'bad' : ''}>{checksXem.length}</i>}</button>
              <button type="button" role="tab" data-view-ok aria-selected={tlThe === 'nc'} className={tlThe === 'nc' ? 'on' : ''} onClick={() => setTlThe('nc')} title="Chính sách NCC cho chi nhánh này: khai trương, trưng bày, chưa vào phiếu, sắp hết hạn…">Cảnh báo nâng cao{nangCao.length > 0 && <i>{nangCao.length}</i>}</button>
            </div>
            {tlThe === 'nc' ? <CanhBaoNangCao ds={nangCao} /> : <>
            {analyzing && <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>đang kiểm tra…</div>}
            {/* [2026-11-25 12:00 AM Nguyễn Văn Thủy] bỏ khối Chuỗi chứng từ ở Trợ lý cho gọn — giá / SL từng bên đã có cột ở bảng hàng (đóng góp) */}
            {prog && (
              <div className="mh-panel">
                <h4>Tiến độ giao hàng của đơn {prog.done ? <span className="badge badge-ok">Đã nhận đủ</span> : prog.buyDone ? <span className="badge badge-warn">Thiếu quà</span> : (() => { /* [2026-11-25 12:00 AM Nguyễn Văn Thủy] đếm số mã còn thiếu (cùng ĐVT của bảng), không cộng SL ĐVT nhỏ nhất dễ hiểu nhầm (đóng góp) */ const n = nhomTienDo.reduce((t, nh) => t + nh.rc.filter((x) => x.received + x.pending < x.ordered - 1e-9).length, 0); return <span className="badge badge-warn" title={`Còn ${prog.remaining.toLocaleString('vi-VN')} theo ĐVT nhỏ nhất`}>Còn thiếu {n} mã</span>; })()}</h4>
                <table className="mh-mini"><thead><tr><th>Mã</th><th className="num">Đặt</th><th className="num" title="Phiếu nhập đã duyệt">Đã nhận</th><th className="num" title="Phiếu nhập nháp / chờ duyệt">Chờ</th><th>Tình trạng</th></tr></thead><tbody>
                  {nhomTienDo.map((nh) => <Fragment key={nh.b || 'all'}>{nh.b && <tr><td colSpan={5} style={{ background: '#f3f6fb', fontSize: 11.5 }}><b>{nh.b} · {names.branchName(nh.b)}</b> — {ttNhom(nh.rc, nh.p.giftShort)}</td></tr>}
                  {nh.rc.map((x) => <tr key={`${nh.b}-${x.sku}`} className={x.state === 'ngoai_don' || x.state === 'thua' || x.state === 'doi_ma' ? 'mh-row-warn' : ''} title={x.receipts.map((r) => `${r.docNo || '(nháp)'} ${r.qty} ${r.unit}`).join(' · ')}>
                    <td className="mono">{x.sku}</td><td className="num">{x.ordered || ''}</td><td className="num">{x.received || ''}</td><td className="num">{x.pending || ''}</td>
                    <td style={{ fontSize: 11 }}>{ttRecon(x)}{x.priceDiffPct !== null && Math.abs(x.priceDiffPct) >= 0.01 ? <span className="mh-warn"> · giá {x.priceDiffPct > 0 ? '+' : ''}{Number(x.priceDiffPct).toLocaleString('vi-VN')}%</span> : null}</td></tr>)}
                  {/* Hàng tặng trên đơn: đặt / đã nhận (mọi phiếu nhập theo đơn) — thiếu quà thì đơn chưa "đã nhận đủ". */}
                  {nh.p.gifts.map((g) => <tr key={`qua-${nh.b}-${g.sku}`} className={g.remaining > 0 ? 'mh-row-warn' : ''} title={`${g.name} — hàng tặng (${g.unit})`}>
                    <td className="mono">{g.sku} <span className="badge badge-ok" style={{ fontSize: 10, padding: '0 4px' }}>tặng</span></td><td className="num">{g.ordered || ''}</td><td className="num">{g.received || ''}</td><td className="num"></td>
                    <td style={{ fontSize: 11 }}>{g.remaining > 0 ? <span className="mh-warn">thiếu quà {g.remaining}</span> : g.received > g.ordered ? <span className="mh-bad">thừa {Math.round((g.received - g.ordered) * 100) / 100}</span> : 'đủ'}</td></tr>)}</Fragment>)}
                </tbody></table>
                {prog.receipts.length > 0 && <div className="muted" style={{ fontSize: 11 }}>Phiếu nhập: {prog.receipts.join(', ')} · <Link to={`/mua-hang/doi-chieu?ncc=${encodeURIComponent(v.partnerCode)}`} onClick={onClose}>đối chiếu chi tiết (MH21)</Link></div>}
                {/* [2026-11-26 kiennt] NT-MH-015 — nút lập phiếu nhập từ đơn bấm được khi đơn đã duyệt đang ở chế độ xem (data-view-ok) (đóng góp) */}
                {!prog.done && v.status !== 'draft' && v.status !== 'cancelled' && onOpen && (deliveryBranches(v).length > 1
                  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — đơn giao nhiều chi nhánh: mỗi chi nhánh nhận lập phiếu nhập phần của mình (đóng góp)
                  ? <div className="row" style={{ gap: 4, flexWrap: 'wrap', marginTop: 6 }}><span className="muted" style={{ width: '100%', fontSize: 12 }}>Đơn giao {deliveryBranches(v).length} chi nhánh — lập phiếu nhập cho từng nơi nhận:</span>
                    {deliveryBranches(v).map((b) => <button key={b} className="btn btn-sm btn-primary" data-view-ok onClick={() => onOpen(receiptFromOrder(v, data.docs, today(), { ...data.units, ...(a?.units ?? {}) }, b))} title={`Phiếu nhập của chi nhánh ${b} ${names.branchName(b)} — chỉ gồm dòng giao cho chi nhánh này`}>Phiếu nhập {b}</button>)}</div>
                  : <button className="btn btn-sm btn-primary" data-view-ok style={{ marginTop: 6 }} onClick={() => onOpen(receiptFromOrder(v, data.docs, today(), { ...data.units, ...(a?.units ?? {}) }))}>Lập phiếu nhập kho từ đơn (chép phần còn lại)</button>)}
                {!prog.done && v.status === 'draft' && <div className="muted" style={{ fontSize: 11 }}>Duyệt đơn rồi mới lập phiếu nhập từ đơn.</div>}
              </div>
            )}
            {v.kind === 'receipt' && doiSoat3.length > 0 && <div className="mh-panel">
              <h4>Đối soát đơn · nhận · hoá đơn {lech3.length ? <span className="badge badge-bad">{lech3.length} mã lệch</span> : <span className="badge badge-ok">khớp</span>}</h4>
              {donGoc && <div className="muted" style={{ fontSize: 11.5 }}>Đơn {donGoc.docNo}{donNhieuCN ? ` — phần chi nhánh ${v.branchCode}` : ''}{tienDoCN ? ` · còn phải nhập ${sl(tienDoCN.remaining - v.lines.filter((l) => l.lineType === 'buy' && l.sku && conLaiCua(l.sku)).reduce((t, l) => t + baseQ(l), 0))} (ĐVT nhỏ nhất, sau phiếu này)` : ''}</div>}
              <div className="muted" style={{ fontSize: 11.5 }}>Hoá đơn: {invs.length ? invs.map(invoiceKey).join(', ') : v.invoicePlan?.mode === 'none' ? 'hàng không có hoá đơn' : 'chưa có'}</div>
              {lech3.slice(0, 8).map((x) => <div key={x.sku} className="mh-bad" style={{ fontSize: 12 }}>⚠ <span className="mono">{x.sku}</span>: {x.loi.join(' · ')}</div>)}
              {lech3.length > 8 && <div className="muted" style={{ fontSize: 11 }}>… còn {lech3.length - 8} mã</div>}
              <button type="button" className="btn btn-xs" style={{ marginTop: 4 }} data-view-ok onClick={() => setTab('hoa-don')}>Xem bảng đối soát 3 bên</button>
            </div>}
            {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — phiếu nhập: Trợ lý chỉ cảnh báo; đối chiếu 2 thẻ — với đơn đặt hàng và với hợp đồng đang chọn (đều không bắt buộc) (đóng góp) */}
            {(v.kind === 'receipt' || v.kind === 'cost') && !isGiftDoc && (() => {
              const ds = v.lines.filter((l) => l.sku && l.lineType === 'buy');
              const the = doiChieu ?? 'chinh';
              const lechHd = ds.filter((l) => (chenhHd(l)?.d ?? 0) !== 0);
              const tongChenh = ds.reduce((t, l) => t + Math.round((chenhHd(l)?.d ?? 0) * l.qty), 0);
              const tongHdon = invs.length ? (() => { const c = [...invs].reverse().find((h) => !invs.some((x) => hdTruoc(x) === invoiceKey(h))); return c?.total; })() : undefined;
              const lechTong = tongHdon ? Math.abs(tongHdon - calc.payable) >= 1 : false;
              const csHd = checks.filter((x) => ['inv_diff', 'inv_not_stored', 'inv_qty_diff', 'inv_split_unknown', 'invoice_dup'].includes(x.code));
              const lechHdon = doiSoat3.filter((x) => x.hd !== undefined && Math.abs(x.hd - x.nhanAll) > 1e-6).length + (lechTong ? 1 : 0) + csHd.filter((c) => c.code !== 'inv_not_stored').length;
              const lechDon = ds.filter((l) => { const ol = dongDon(l); return ol && (lechGia(giaDonOf(l), l.price) || Math.abs(quyDvt(ol.qty, l.unit, l) - l.qty) > 0.0001); });
              return <div className="mh-panel">
                <div className="tabs" style={{ marginBottom: 6 }}>
                  <button type="button" className={`tab ${the === 'chinh' ? 'active' : ''}`} data-view-ok onClick={() => setDoiChieu('chinh')}>Chính</button>
                  {v.kind === 'receipt' && <button type="button" className={`tab ${the === 'don' ? 'active' : ''}`} data-view-ok onClick={() => setDoiChieu('don')}>Đơn đặt {donGoc ? (lechDon.length ? <span className="badge badge-warn">{lechDon.length}</span> : <span className="badge badge-ok">khớp</span>) : null}</button>}
                  <button type="button" className={`tab ${the === 'hoa-don' ? 'active' : ''}`} data-view-ok onClick={() => setDoiChieu('hoa-don')}>Hoá đơn {invs.length ? (lechHdon ? <span className="badge badge-warn">{lechHdon}</span> : tongHdon || coSlHd ? <span className="badge badge-ok">khớp</span> : null) : null}</button>
                  {v.kind === 'receipt' && <button type="button" className={`tab ${the === 'hd' ? 'active' : ''}`} data-view-ok onClick={() => setDoiChieu('hd')}>Hợp đồng {v.contractCode && ds.some((l) => chenhHd(l)) ? (lechHd.length ? <span className="badge badge-warn">{lechHd.length}</span> : <span className="badge badge-ok">khớp</span>) : null}</button>}
                </div>
                {the === 'chinh' ? (() => {
                  // [2026-12-13 Nguyễn Văn Thủy] UXMH — thẻ Chính: điều cốt yếu một nhìn — ghi sổ được chưa, hoá đơn, đơn đặt, hợp đồng (bấm dòng để xem chi tiết) (đóng góp)
                  const dong = (k: 'hoa-don' | 'don' | 'hd', nhan: string, nd: ReactNode, xau: boolean) => <a href="#" role="button" key={k} className="mh-tq-dong" data-view-ok onClick={(e) => { e.preventDefault(); setDoiChieu(k); }}><span>{nhan}</span><span className={xau ? 'mh-warn' : 'mh-ok'}>{nd}</span></a>;
                  return <div className="mh-tq">
                    <div className={blocking.length ? 'mh-bad' : 'mh-ok'} style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>{blocking.length ? `Còn ${blocking.length} lỗi phải sửa để ghi sổ — xem khung Kiểm tra` : '✓ Đủ điều kiện ghi sổ'}</div>
                    {dong('hoa-don', 'Hoá đơn', !invs.length ? (v.invoicePlan?.mode === 'none' ? 'không hoá đơn' : 'chưa có') : lechHdon ? `lệch ${lechHdon} điểm` : tongHdon || coSlHd ? 'khớp' : `${invoiceKey(invs[invs.length - 1]!)} · chưa đối soát dòng`, Boolean(lechHdon) || !(tongHdon || coSlHd) || (!invs.length && v.invoicePlan?.mode !== 'none'))}
                    {v.kind === 'receipt' && dong('don', 'Đơn đặt hàng', !donGoc ? 'không chọn (không bắt buộc)' : lechDon.length ? `${donGoc.docNo} · lệch ${lechDon.length} mã` : `${donGoc.docNo} · khớp`, lechDon.length > 0)}
                    {v.kind === 'receipt' && dong('hd', 'Hợp đồng', !v.contractCode ? 'không chọn (không bắt buộc)' : lechHd.length ? `${v.contractCode} · chênh ${tongChenh > 0 ? '+' : '−'}${fmt0(Math.abs(tongChenh))} đ` : ds.some((l) => chenhHd(l)) ? `${v.contractCode} · đúng giá` : `${v.contractCode} · hợp đồng chưa khai giá các mã này`, lechHd.length > 0 || !ds.some((l) => chenhHd(l)))}
                    {/* [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — Trợ lý chỉ đối chiếu: phiếu đang hưởng chính sách nào, của hợp đồng hay NGOÀI hợp đồng; chính sách nháp của NCC chưa áp (đóng góp) */}
                    {(() => {
                      // [2026-12-22 04:08 PM Võ Hoàng] S047-19 — lát C: bỏ CK ghi tay qua laCkTrenPhieu, không so chữ (đóng góp)
                      const ma = [...new Set(calc.trace.map((x) => x.policy).filter((c) => c && !laCkTrenPhieu({ policy: c })))];
                      const csAp = ma.map((c) => data.policies.find((p) => p.code === c)).filter((p): p is Policy => Boolean(p));
                      const ngoai = csAp.filter((p) => !p.scope.contractCode);
                      const nhap = data.policies.filter((p) => (String(p.docStatus) === 'draft' || String(p.docStatus) === 'pending') && (!p.scope.partnerCode || p.scope.partnerCode === v.partnerCode) && (!p.scope.contractCode || p.scope.contractCode === v.contractCode));
                      return <>
                        <div className="mh-tq-dong" title="Chính sách tự áp vào phiếu (chiết khấu, khuyến mại, CKTT…). Ngoài hợp đồng: chương trình NCC báo riêng, không nằm trong hợp đồng — áp cho mọi phiếu của NCC; cùng thứ tự áp thì chính sách hợp đồng được ưu tiên"><span>Chính sách</span>
                          <span className={v.contractCode && ngoai.length ? 'mh-warn' : 'mh-ok'}>{!csAp.length ? 'không áp chính sách nào' : [csAp.length - ngoai.length ? `${csAp.length - ngoai.length} theo hợp đồng` : '', ngoai.length ? `${ngoai.length} ngoài hợp đồng` : ''].filter(Boolean).join(' · ')}</span></div>
                        {csAp.slice(0, 6).map((p) => <div key={p.code} style={{ fontSize: 11.5, paddingLeft: 10 }} title={p.name}>• <span className="mono">{p.code}</span> {p.scope.contractCode ? <span className="muted">HĐ {p.scope.contractCode}</span> : <span className="mh-warn">ngoài hợp đồng</span>}</div>)}
                        {v.contractCode && ngoai.length > 0 && <div className="mh-warn" style={{ fontSize: 11.5, marginTop: 2 }}>Phiếu theo hợp đồng {v.contractCode} nhưng đang hưởng {ngoai.length} chính sách ngoài hợp đồng — kiểm lại với thông báo chương trình của NCC.</div>}
                        {nhap.length > 0 && <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>{nhap.length} chính sách nháp của NCC chưa duyệt nên chưa áp: {nhap.slice(0, 3).map((p) => p.code).join(', ')}{nhap.length > 3 ? '…' : ''}</div>}
                      </>;
                    })()}
                  </div>; })()
                  : the === 'hoa-don' ? (!invs.length
                  ? <div className="muted" style={{ fontSize: 12 }}>{v.invoicePlan?.mode === 'none' ? 'Phiếu khai hàng không có hoá đơn.' : <>Phiếu chưa có hoá đơn — thẻ <a href="#" role="button" className="lk" data-view-ok onClick={(e) => { e.preventDefault(); setTab('hoa-don'); }}>Hóa đơn</a> › Chọn hoá đơn.</>}</div>
                  : <>
                    <div className="mh-kv" style={{ fontSize: 12.5, marginBottom: 4 }}>
                      <span>Tổng phiếu (sau CK, gồm thuế)</span><span><b>{vnd(calc.payable)}</b></span>
                      <span>Tổng hoá đơn đang hạch toán</span><span>{tongHdon ? <b className={lechTong ? 'mh-bad' : 'mh-ok'}>{vnd(tongHdon)}{lechTong ? ` (lệch ${vnd(tongHdon - calc.payable)})` : ' ✓'}</b> : <span className="muted">chưa nhập tổng</span>}</span>
                    </div>
                    {doiSoat3.length > 0 && <table className="mh-mini"><thead><tr><th>Mã</th>{donGoc && <th className="num" title="Còn phải nhập theo đơn trước phiếu này">Đơn</th>}<th className="num">Phiếu</th><th className="num">Hoá đơn</th></tr></thead><tbody>
                      {doiSoat3.map((x) => <tr key={x.sku} className={x.loi.length ? 'mh-row-warn' : ''} title={x.loi.join(' · ') || 'Khớp'}>
                        <td className="mono">{x.sku}</td>{donGoc && <td className="num">{x.p ? sl(x.p.remainingBase) : <span className="mh-warn">ngoài</span>}</td>}
                        <td className="num">{sl(x.nhanAll)}</td><td className={`num ${x.hd !== undefined && Math.abs(x.hd - x.nhanAll) > 1e-6 ? 'mh-bad' : ''}`}>{x.hd === undefined ? '—' : sl(x.hd)}</td></tr>)}
                    </tbody></table>}
                    {!coSlHd && <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>Hoá đơn chưa có dòng hàng ở Xử lý hoá đơn đầu vào — nhập Excel / quét hoá đơn ở đó để đối soát từng dòng.</div>}
                    {csHd.filter((c) => c.code !== 'inv_not_stored').map((c, i) => <div key={i} className="mh-bad" style={{ fontSize: 12, marginTop: 3 }}>⚠ {c.text}</div>)}
                    <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>Lệch hoá đơn chỉ cảnh báo — phiếu hạch toán theo hoá đơn; sửa dòng phiếu hoặc bấm Sửa hoá đơn ở thẻ Hóa đơn.</div>
                  </>)
                  : the === 'don' ? (!donGoc
                  ? <div className="muted" style={{ fontSize: 12 }}>Chưa chọn đơn đặt hàng (không bắt buộc). <a href="#" role="button" className="lk" data-view-ok onClick={(e) => { e.preventDefault(); setDauTab('hd-don'); }}>Chọn đơn</a> để đối chiếu số lượng, giá — hợp đồng tự gợi ý theo đơn.</div>
                  : <><div className="muted" style={{ fontSize: 11.5, marginBottom: 4 }}>Đơn {donGoc.docNo}{donGoc.contractCode ? ` · hợp đồng ${donGoc.contractCode}` : ''} — giá {v.priceIncludesVat ? 'gồm thuế' : 'chưa thuế'}, trước chiết khấu, theo ĐVT của phiếu</div>
                    <table className="mh-mini"><thead><tr><th>Mã</th><th className="num">SL phiếu</th><th className="num">SL đơn</th><th className="num">Giá phiếu</th><th className="num">Giá đơn</th></tr></thead><tbody>
                      {ds.map((l) => { const ol = dongDon(l); const sld = ol ? Math.round(quyDvt(ol.qty, l.unit, l) * 10000) / 10000 : undefined; const gd = giaDonOf(l);
                        return <tr key={l.lineKey} className={!ol || lechGia(gd, l.price) || (sld !== undefined && Math.abs(sld - l.qty) > 0.0001) ? 'mh-row-warn' : ''} title={!ol ? 'Mã không có trên đơn' : undefined}>
                          <td className="mono">{l.sku}</td><td className="num">{fmt(l.qty)}</td><td className="num">{sld === undefined ? <span className="mh-warn">ngoài đơn</span> : fmt(sld)}</td>
                          <td className="num">{fmt0(l.price)}</td><td className="num">{gd === undefined ? '—' : <span className={lechGia(gd, l.price) ? 'mh-bad' : undefined}>{fmt0(gd)}</span>}</td></tr>; })}
                    </tbody></table></>)
                  : <>
                    <div className="field" style={{ marginBottom: 6 }}><label>Hợp đồng đối chiếu</label>
                      <ChonHopDong partnerCode={v.partnerCode} value={v.contractCode ?? ''} docDate={v.docDate} branchCode={v.branchCode} legacy={!v.id.startsWith('new-') && !v.contractCode} disabled={readOnly} onChange={(c) => { hdTouched.current = true; set({ contractCode: c || undefined }); }} />
                      {donGoc?.contractCode && donGoc.contractCode !== v.contractCode && <span className="muted" style={{ fontSize: 11 }}>Đơn {donGoc.docNo} theo hợp đồng {donGoc.contractCode}</span>}
                    </div>
                    {!v.contractCode ? <div className="muted" style={{ fontSize: 12 }}>Chưa chọn hợp đồng (không bắt buộc) — chọn để so đơn giá chưa thuế, trước chiết khấu với giá đã ký.</div>
                    : <><div className="muted" style={{ fontSize: 11.5, marginBottom: 4 }}>Đơn giá chưa thuế, trước chiết khấu, theo ĐVT của phiếu</div>
                      <table className="mh-mini"><thead><tr><th>Mã</th><th className="num">Giá phiếu</th><th className="num">Giá HĐ</th><th className="num">Chênh / ĐVT</th><th className="num">Chênh cả dòng</th></tr></thead><tbody>
                        {ds.map((l) => { const c = chenhHd(l);
                          return <tr key={l.lineKey} className={c && c.d !== 0 ? 'mh-row-warn' : ''} title={c ? undefined : 'Hợp đồng chưa khai giá mặt hàng này'}>
                            <td className="mono">{l.sku}</td><td className="num">{fmt0(truocVat(l.price, l.taxCode))}</td><td className="num">{c ? fmt0(c.hd) : '—'}</td>
                            <td className="num">{c ? <span className={c.d ? 'mh-bad' : undefined}>{c.d > 0 ? '+' : c.d < 0 ? '−' : ''}{fmt0(Math.abs(c.d))}</span> : ''}</td>
                            <td className="num">{c && c.d ? <span className="mh-bad">{c.d > 0 ? '+' : '−'}{fmt0(Math.abs(Math.round(c.d * l.qty)))}</span> : ''}</td></tr>; })}
                      </tbody><tfoot><tr><td colSpan={4}><b>Tổng chênh lệch</b></td><td className="num"><b className={tongChenh ? 'mh-bad' : undefined}>{tongChenh > 0 ? '+' : tongChenh < 0 ? '−' : ''}{fmt0(Math.abs(tongChenh))}</b></td></tr></tfoot></table></>}
                  </>}
              </div>;
            })()}
            <div className="mh-panel">
              <h4>Kiểm tra {!a ? <span className="badge badge-gray">…</span> : checksKiem.length ? <span className={`badge ${blocking.length ? 'badge-bad' : checksKiem.some((c) => c.level === 'warn') ? 'badge-warn' : 'badge-info'}`}>{checksKiem.length}</span> : <span className="badge badge-ok">ổn</span>}</h4>
              {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — Kiểm tra gọn: việc phải sửa để ghi sổ lên đầu; cảnh báo khác thu gọn; lệch giá / hoá đơn / hợp đồng đã ở thẻ đối chiếu nên không lặp (đóng góp) */}
              {a ? (() => { const chan = checksKiem.filter((c) => c.blocking), khac = checksKiem.filter((c) => !c.blocking);
                return <>{chan.length ? <><div className="mh-bad" style={{ fontSize: 12, fontWeight: 600, marginBottom: 2 }}>Cần sửa để ghi sổ</div><CheckList checks={chan} onPick={(k) => { setSelKey(k); setTab('hang'); }} empty="" /></> : <div className="mh-ok" style={{ fontSize: 12.5 }}>✓ Đủ điều kiện ghi sổ</div>}
                  {khac.length > 0 && <details style={{ marginTop: 6 }} open={!chan.length && khac.length <= 3}><summary style={{ cursor: 'pointer', fontSize: 12.5 }}>Cảnh báo, lưu ý ({khac.length})</summary><CheckList checks={khac} onPick={(k) => { setSelKey(k); setTab('hang'); }} empty="" /></details>}</>; })() : (
                <ol className="mh-guide">
                  <li className={v.partnerCode ? 'done' : ''}>Chọn <b>nhà cung cấp</b> — {v.kind === 'payment' ? 'phần mềm gợi ý số nợ còn phải trả (trả hết / phần đến hạn / theo phiếu)' : isGoods ? 'phần mềm tự áp chiết khấu, hạn thanh toán, CKTT theo chính sách của NCC' : 'phiếu gắn vào công nợ của NCC'}</li>
                  <li className={v.branchCode ? 'done' : ''}>Chọn <b>chi nhánh</b> nhận hàng — để kiểm hạn mức công nợ</li>
                  {isGoods && <li>Gõ <b>mã hàng</b>, số lượng, đơn giá — tên, ĐVT, thuế suất tự điền; giá lệch, thiếu lô, vượt hạn mức sẽ hiện ở đây</li>}
                  <li><b>Ghi</b> để lưu nháp, <b>Duyệt</b> để ghi sổ (bút toán, công nợ, kho)</li>
                </ol>
              )}
            </div>
            {isGoods && !isGiftDoc && sel && sel.sku && (
              <div className="mh-panel">
                <h4>Giá mua · {sel.sku}</h4>
                {(() => {
                  // Mọi giá quy về CÙNG LOẠI GIÁ CỦA PHIẾU (gồm / chưa VAT) và cùng ĐVT của dòng — so trực tiếp được với ô đơn giá.
                  const fixed = fixedOf(sel);
                  const hist = a?.priceHistory[sel.sku] ?? [];
                  const basis = v.priceIncludesVat ? 'gồm VAT' : 'chưa VAT';
                  const us = unitsOf(sel.sku);
                  const histPrice = (h: (typeof hist)[number]) => { const p = toDocBasis(h.unitPrice, h.includesVat, sel.taxCode); return h.unit && us.length && h.unit.toLowerCase() !== sel.unit.toLowerCase() ? roundPrice((p / ratioOf(us, h.unit)) * ratioOf(us, sel.unit)) : p; };
                  const fp = fixed ? toDocBasis(fixed.price, fixed.row.priceIncludesVat, sel.taxCode) : 0;
                  return <>
                    <div style={{ fontSize: 12, marginBottom: 4 }}>Mọi giá dưới đây: <b>{basis}</b>, theo {sel.unit || 'ĐVT của dòng'} (đúng loại giá của phiếu).</div>
                    <div className="mh-kv" style={{ fontSize: 12.5, marginBottom: 4 }}>
                      <span>Đơn giá phiếu này</span><span><b>{sel.lineType === 'buy' ? fmt0(sel.price) : fmt(sel.price)}</b></span>
                      {fixed && <><span>Giá đã thoả thuận {fixed.row.partnerCode ? 'với NCC' : '(giá mua chung)'}</span><span><b>{fmt0(fp)}</b>{sel.price && fp ? <small className={Math.abs(sel.price - fp) / fp * 100 > (a?.priceWarnPct ?? 2) ? 'mh-bad' : 'mh-ok'}> {sel.price === fp ? '✓' : `${sel.price > fp ? '+' : ''}${(((sel.price - fp) / fp) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`}</small> : null}</span></>}
                    </div>
                    {fixed && (fixed.row.priceIncludesVat !== v.priceIncludesVat || fixed.row.unit.toLowerCase() !== sel.unit.toLowerCase()) && <div className="muted" style={{ fontSize: 11 }}>Giá khai gốc: {fmt0(Number(fixed.row.price))} / {fixed.row.unit} ({fixed.row.priceIncludesVat ? 'gồm' : 'chưa'} VAT) — đã quy đổi.</div>}
                    <table className="mh-mini"><thead><tr><th>Ngày</th><th>Phiếu</th><th>NCC</th><th className="num">Đơn giá ({basis})</th><th className="num">CK%</th></tr></thead><tbody>
                      {hist.map((h, i) => <tr key={i}><td>{dmy(h.date)}</td><td className="mono">{h.docNo}</td><td>{names.partnerName(h.partnerCode).slice(0, 18)}</td><td className="num">{fmt0(histPrice(h))}</td><td className="num">{h.discountPct ?? ''}</td></tr>)}
                      {!hist.length && <tr><td colSpan={5} className="muted">Chưa có lần nhập nào trước ngày này</td></tr>}
                    </tbody></table>
                    <div className="row" style={{ justifyContent: 'space-between', marginTop: 2 }}>
                      <span className="muted" style={{ fontSize: 11 }}>5 lần nhập gần nhất (mọi nguồn), đã quy về {basis}</span>
                      {!readOnly && hist[0] && sel.lineType === 'buy' && <button className="btn btn-xs" onClick={() => applyLastPrice(sel.lineKey, sel.sku)}>Dùng giá lần gần nhất</button>}
                    </div>
                  </>;
                })()}
              </div>
            )}
            {(v.kind === 'receipt' || v.kind === 'order') && <KhuyenMaiPanel rows={board} onAction={promoAction} onToggle={readOnly ? undefined : togglePromo} onOpen={() => setPromoOpen(true)} readOnly={readOnly} chuaDuDieuKien={readOnly ? [] : a?.blockedPolicies ?? []} />}
            {(a?.credit.length ?? 0) > 0 && (
              <div className="mh-panel">
                <h4>Công nợ & hạn mức</h4>
                {a!.credit.map((s, i) => <UsageBar key={i} s={s} />)}
              </div>
            )}
            {!isGoods && tongTien}
          </>}</aside>, choTroLy)}
        </ChungTuThan>}
      chan={
        <ChungTuChan {...kl.footProps}>
          {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — chân phiếu như mẫu: trái công tắc Hiển thị tài khoản; phải In · Tiện ích · Sửa · Ghi sổ (đóng góp) */}
          {(v.kind === 'receipt' || v.kind === 'return' || v.kind === 'payment') && <label className="uxc-cong-tac" data-view-ok title={v.kind === 'payment' ? 'Hiện / ẩn cột TK Nợ (công nợ) / TK Có (tiền) trên các chứng từ trả' : 'Hiện / ẩn các cột tài khoản (TK kho, TK công nợ, TK thuế) trên dòng hàng'}>
            <input type="checkbox" checked={hienTk} onChange={(e) => doiHienTk(e.target.checked)} /><span className="uxc-cong-tac-nut" />Hiển thị tài khoản</label>}
          <span className="grow">{kl.banner ?? (err ? <span className="mh-bad">{err}<NutSuaAcc41 text={err} /></span> : problems.length && !readOnly ? <span className="muted">Chưa ghi được: {problems.join(' · ')}</span> : blocking.length && !readOnly ? <span className="mh-bad">Còn {blocking.length} lỗi chặn ghi sổ</span> : null)}</span>
          {/* In bản đã ghi (máy chủ trả số liệu) — có ở cả chế độ xem; phiếu mới phải Ghi trước. */}
          {!v.id.startsWith('new-') && <span data-view-ok><PrintButton screen="MH03" memoryKey={`MH03:${(stored ?? v).kind}`} templates={mauInCua(stored ?? v)} title={dirty ? 'In theo nội dung đã ghi (sửa xong bấm Ghi rồi mới in)' : 'In phiếu'}
            getDocs={() => layPhieuIn(v.id, { names, docs: data.docs }).then((p) => [p])} /></span>}
          {/* [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — nút: Ghi · Ghi và đóng · Sửa · Ghi sổ (điều chỉnh) · Lập điều chỉnh · Huỷ · Huỷ thao tác (không Bỏ ghi sổ / Xoá) (đóng góp) */}
          {!v.id.startsWith('new-') && <span data-view-ok><NutMenu className="btn" label="⋯ Tiện ích" title="Xem nhật ký, hạch toán, giá vốn; nhân bản; thêm phiếu mới"
            items={[
              { key: 'nk', label: 'Xem nhật ký', onClick: () => setPhu('lich-su') },
              ...((coHang || v.kind === 'cost' || v.kind === 'payment') && v.kind !== 'order' ? [{ key: 'ht', label: 'Xem hạch toán', onClick: () => setPhu('hach-toan') }] : []),
              ...(isGoods && !isGiftDoc && v.kind !== 'order' ? [{ key: 'gv', label: 'Giá vốn thực tế', onClick: () => setPhu('gia-von') }] : []),
              ...(onOpen && v.kind !== 'payment' && v.kind !== 'prepayment' ? [{ key: 'nb', label: 'Nhân bản', onClick: () => onOpen(nhanBanPhieu(v)) }] : []),
              ...(onOpen ? [{ key: 'them', label: 'Thêm', onClick: () => onOpen({ id: `new-${Date.now()}`, kind: v.kind, status: 'draft', docNo: '', docDate: today(), branchCode: v.branchCode, partnerCode: '', priceIncludesVat: false, lines: [] } as PDoc) }] : []),
            ]} /></span>}
          {!readOnly && <button className="btn" disabled={busy || problems.length > 0} title="Lưu nháp (chưa ghi sổ)" onClick={() => void save()}>Ghi</button>}
          {!readOnly && <button className="btn" disabled={busy || problems.length > 0} title="Lưu nháp rồi đóng phiếu" onClick={async () => { if (await save()) onClose(); }}>Ghi và đóng</button>}
          {viewing && !frozen && <button className="btn" onClick={() => setViewing(false)} title="Mở các ô để sửa (F2)">Sửa</button>}
          {dcMoi && <button className="btn" disabled={busy} title="Bỏ phiếu điều chỉnh đang lập — chưa ghi gì, phiếu cũ giữ nguyên" onClick={onClose}>Huỷ thao tác</button>}
          {/* [2026-12-26 12:06 PM Nguyễn Văn Thủy] HT12-CHUAN — nút chính đổi theo khâu duyệt (NutTheoKhau) (đóng góp) */}
          {!frozen && <NutTheoKhau id={v.id} status={v.status} onDone={() => void act(async (id) => (await purchaseApi.get(id)).doc, false)}><button className="btn btn-primary" disabled={busy || problems.length > 0 || !a}
            title={blocking.length ? `Còn lỗi phải sửa — bấm để xem ở Trợ lý:\n${blocking.map((c) => c.text).join('\n')}` : busy ? 'Đang xử lý — chờ xong' : problems.length ? `Chưa ghi được: ${problems.join(' · ')}` : !a ? 'Đang kiểm tra phiếu — chờ xong' : v.kind === 'order' ? 'Duyệt đơn đặt hàng' : 'Ghi sổ: hạch toán, công nợ, tồn kho theo ngày hạch toán của phiếu'}
            onClick={() => { if (v.kind === 'order') { if (!moTroLyNeuCanhBao()) void xacNhanGia0('duyệt').then((ok) => { if (ok) void act((id) => purchaseApi.approve(id)); }); } else void ghiSo(); }}>{v.kind === 'order' ? 'Duyệt đơn' : dcTruoc ? 'Ghi sổ điều chỉnh' : 'Ghi sổ'}</button></NutTheoKhau>}
          {v.status === 'approved' && v.kind !== 'order' && !stored?.adjustedBy && onOpen && <button className="btn" disabled={busy || dirty} title="Mở phiếu điều chỉnh (bản sao để sửa). Ghi → phiếu điều chỉnh nháp số mới; Ghi sổ → phiếu này đảo bút toán, chuyển Đã được điều chỉnh. Huỷ thao tác → không có gì" onClick={lapDieuChinh}>Lập điều chỉnh</button>}
          {/* [2026-11-15 12:00 AM Nguyễn Văn Thủy] nút sửa theo loại phiếu: đơn đặt (không ghi sổ) → Mở lại đơn; phiếu ghi sổ qua cổng chờ → Lập điều chỉnh; phiếu tiền → Huỷ ghi sổ (đóng góp) */}
          {v.status === 'approved' && v.kind === 'order' && (() => { const pn = data.docs.filter((d) => d.kind === 'receipt' && d.status !== 'cancelled' && (d.refIds ?? []).includes(v.id)); return <span title={pn.length ? `Đơn đã có ${pn.length} phiếu nhập theo đơn (${pn.map((d) => d.docNo || '(nháp)').join(', ')}) nên không mở lại để sửa được. Muốn sửa đơn: huỷ các phiếu nhập đó trước; NCC giao thiếu thì đóng phần còn lại` : 'Mở lại đơn về nháp để sửa (đơn đặt không phát sinh kế toán) — ghi lý do'}><button className="btn" disabled={busy || pn.length > 0} onClick={() => {
            const reason = window.prompt('Mở lại đơn để sửa — ghi lý do (vd NCC đổi số lượng giao):', '');
            if (reason && reason.trim().length >= 5) void act((id) => purchaseApi.unapprove(id, `Mở lại đơn: ${reason.trim()}`), false); else if (reason !== null) window.alert('Ghi lý do ít nhất 5 ký tự');
          }}>Mở lại đơn</button></span>; })()}
          {stored?.adjust && <button className="btn" disabled={busy} title="Bỏ các thay đổi đang sửa, phiếu về đúng bản đã duyệt; sổ không đổi" onClick={() => { if (window.confirm('Huỷ điều chỉnh: bỏ các thay đổi, phiếu về bản đã duyệt. Tiếp tục?')) void act((id) => purchaseApi.adjustCancel(id), false); }}>Huỷ điều chỉnh</button>}
          {v.status !== 'cancelled' && !v.id.startsWith('new-') && !stored?.adjust && !(stored?.adjustedBy && !stored.adjustedBy.posted) && <button className="btn" disabled={busy} style={{ color: '#d92d20' }} title={v.status === 'approved' ? 'Huỷ chứng từ đã ghi sổ: đảo bút toán (số âm) rồi khoá' : 'Huỷ chứng từ (khoá, vẫn giữ để tra lại)'} onClick={() => void huyPhieu()}>Huỷ</button>}
          {!dcMoi && <button className="btn" onClick={thoat}>Thoát</button>}
        </ChungTuChan>} />
  );
}

/**
 * Tài khoản tiền trả NCC: chọn ngân hàng / quỹ cụ thể (112* chuyển khoản, 111* tiền mặt). Trống = tài khoản mặc định theo cài đặt mua hàng
 * (MH12) / hình thức thanh toán — bút toán ở tab Hạch toán đổi theo ngay.
 */
function TaiKhoanTien({ method, value, onChange }: { method: 'bank' | 'cash'; value: string; onChange: (v: string) => void }) {
  const acc = useAccountList();
  const prefix = method === 'cash' ? '111' : '112';
  const items = (acc.data ?? []).filter((a) => a.isPosting && a.isActive !== false && a.code.startsWith(prefix)).map((a) => ({ code: a.code, name: a.name }));
  return (
    <div className="field">
      <label title="Trống = tài khoản mặc định theo cài đặt">{method === 'cash' ? 'Quỹ tiền mặt' : 'Tài khoản ngân hàng'}</label>
      <ListPicker items={items} value={value} onChange={onChange} placeholder="Mặc định theo cài đặt — gõ để chọn khác" emptyText={`Không có tài khoản ${prefix}* khớp`} />
    </div>
  );
}

/** Lịch sử hoá đơn của phiếu nhập: thêm / bỏ hoá đơn (hoá đơn điều chỉnh cho hoá đơn nào), lập / duyệt điều chỉnh. */
function LichSuHoaDon({ docNo, onClose }: { docNo: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['mua-hang', 'history', docNo, 'hoa-don'], queryFn: () => purchaseApi.history({ docNo }) });
  const rows = (q.data ?? []).filter((l) => l.event.startsWith('invoice_') || ['doc_adjust_started', 'doc_adjust_cancelled', 'doc_approved', 'approved', 'override_approved'].includes(l.event));
  return (
    <Modal title={`Lịch sử hoá đơn — phiếu ${docNo}`} onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full">{q.isLoading ? <div className="muted">Đang tải…</div> : <LichSu rows={rows} title="" empty="Chưa có lần thêm / bỏ hoá đơn nào." />}</div>
    </Modal>
  );
}

/**
 * [2026-12-07 11:20 PM Nguyễn Văn Thủy] VD — dòng hàng trên HOÁ ĐƠN của phiếu nhập (như hoá đơn đầu vào). Hoá đơn đã có ở MH22 thì hiện đúng dòng hoá đơn;
 * chưa có thì lập hoá đơn từ dòng phiếu → hoá đơn thành chứng từ (purchase.invoice) đính vào phiếu nhập ở HT18 (trigger 0179 tự nối) (đóng góp)
 */
function DongHoaDon({ hd, mh22Id, phieu, dong, onOpen, onCreated }: {
  hd: { no: string; serial?: string; date: string; total?: number }; mh22Id?: string; phieu: PDoc;
  dong: { lineKey: string; sku: string; name: string; unit: string; qty: number; price: number; lineDiscount: number; beforeTax: number; tax: number; taxCode: string; lineType: string }[];
  onOpen: (id: string) => void; onCreated: () => void;
}) {
  const q = useQuery({ queryKey: ['mua-hang', 'invoice', mh22Id], enabled: Boolean(mh22Id), queryFn: () => invoiceApi.get(mh22Id!) });
  const lap = useMutation({
    mutationFn: () => {
      const lines = dong.filter((l) => l.sku && l.qty).map((l, i) => ({
        lineNo: i + 1, nccSku: l.sku, nccName: l.name, nccUnit: l.unit, qty: l.qty, price: l.price, discountAmount: l.lineDiscount, amount: Math.round(l.beforeTax),
        taxRate: TAX_RATE[l.taxCode] ?? null, taxAmount: Math.round(l.tax), isGift: l.lineType !== 'buy', sku: l.sku, unit: l.unit, matchSource: 'own_sku' as const,
      }));
      const tb = lines.reduce((t, l) => t + l.amount, 0); const tt = lines.reduce((t, l) => t + l.taxAmount, 0);
      return invoiceApi.save({ partnerCode: phieu.partnerCode, form: '', series: hd.serial ?? '', no: hd.no, date: hd.date || phieu.docDate, sellerTaxCode: '', sellerName: '', buyerTaxCode: '',
        totalBeforeTax: tb, totalDiscount: 0, totalTax: tt, total: hd.total || tb + tt, source: 'manual', note: `Lập từ phiếu nhập ${phieu.docNo ?? ''}`.trim(), data: {}, lines } as Parameters<typeof invoiceApi.save>[0]);
    },
    onSuccess: () => onCreated(),
  });
  const lines = q.data?.invoice.lines ?? [];
  return (
    <div>
      <div className="row" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <h4 style={{ margin: 0 }}>Dòng hàng trên hoá đơn {hd.serial ? `${hd.serial}-` : ''}{hd.no}</h4>
        {mh22Id ? <a href="#" role="button" onClick={(e) => { e.preventDefault(); onOpen(mh22Id); }} title="Mở hoá đơn (MH22)">Mở hoá đơn ›</a>
          : <a href="#" role="button" aria-disabled={lap.isPending || !phieu.partnerCode} title={!phieu.partnerCode ? 'Chọn nhà cung cấp trước' : 'Lập hoá đơn đầu vào từ các dòng của phiếu (sửa lại theo hoá đơn giấy / XML ở MH22 nếu khác)'} onClick={(e) => { e.preventDefault(); if (!lap.isPending && phieu.partnerCode) lap.mutate(); }}>{lap.isPending ? 'Đang lập…' : 'Lập hoá đơn từ dòng phiếu'}</a>}
      </div>
      {lap.error ? <div className="mh-bad" style={{ fontSize: 12 }}>{errorText(lap.error)}</div> : null}
      {!mh22Id ? <div className="muted" style={{ fontSize: 12 }}>Hoá đơn chưa có ở MH22 — chưa có dòng hàng.</div>
        : q.isLoading ? <div className="muted">Đang tải…</div>
        : <table className="mh-mini"><thead><tr><th>#</th><th>Mã hàng</th><th>Tên hàng trên hoá đơn</th><th>ĐVT</th><th className="num">SL</th><th className="num">Đơn giá</th><th className="num">Thành tiền</th><th className="num">Thuế suất</th><th className="num">Tiền thuế</th></tr></thead><tbody>
            {lines.map((l) => <tr key={l.lineNo}><td>{l.lineNo}</td><td className="mono">{l.sku ?? <span className="mh-warn" title="Chưa nhận diện mã — ghép ở MH22">{l.nccSku || '—'}</span>}</td><td>{l.nccName}{l.isGift && <span className="badge badge-gray" style={{ marginLeft: 4 }}>KM</span>}</td>
              <td>{l.unit ?? l.nccUnit}</td><td className="num">{fmt(l.qty)}</td><td className="num">{fmt(l.price)}</td><td className="num">{fmt(l.amount)}</td><td className="num">{l.taxRate === null ? (l.kkknt ? 'KKKNT' : 'KCT') : `${l.taxRate}%`}</td><td className="num">{fmt(l.taxAmount)}</td></tr>)}
            <tr><td colSpan={6}><b>Cộng</b></td><td className="num"><b>{fmt(lines.reduce((t, l) => t + l.amount, 0))}</b></td><td /><td className="num"><b>{fmt(lines.reduce((t, l) => t + l.taxAmount, 0))}</b></td></tr>
          </tbody></table>}
    </div>
  );
}

/**
 * [2026-12-09 09:55 PM Johnny Chu - Chu Hoàng Anh] BAN-SOI-OKT — đổi lời chú thích dưới đây: chép nguyên văn thẻ fieldset khiến cổng SC-UI-1 (R-BLOCK) đọc nhầm là ô bị chặn; không đổi mã chạy
 * [2026-12-09 kiennt] MH — nút dùng được khi phiếu đang XEM (đã duyệt): đầu phiếu bọc trong thẻ fieldset có thuộc tính disabled theo readOnly, trình duyệt khoá MỌI <button> bên trong
 *   (data-view-ok chỉ bỏ kiểu mờ, không gỡ disabled) → nút Trả tiền, ô Điều khoản TT, ô Hợp đồng, đơn đặt bị khoá trên phiếu đã duyệt. Dùng span role=button:
 *   bấm chuột / Enter / Space như nút, không chịu khoá của fieldset (đóng góp)
 */
function NutKhiXem({ onClick, className, style, title, children }: { onClick: () => void; className?: string; style?: CSSProperties; title?: string; children?: ReactNode }) {
  const laO = (className ?? '').split(' ').includes('input');
  return <span role="button" tabIndex={0} data-view-ok className={className} title={title}
    style={{ cursor: 'pointer', ...(laO ? { display: 'block', lineHeight: '32px' } : {}), ...style }}
    onClick={onClick} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } }}>{children}</span>;
}

// [2026-12-13 Nguyễn Văn Thủy] MH — bảng mã âm tồn khi Ghi sổ (kho của chi nhánh phiếu, ĐVT gốc) (đóng góp)
function BangTonAm({ rows, branch }: { rows: DongTon[]; branch: string }) {
  const n = (x: number) => x.toLocaleString('vi-VN');
  return <>
    <div style={{ marginBottom: 6 }}><b className="mh-bad">{rows.length} mã âm tồn</b> ở chi nhánh <b>{branch}</b> nếu ghi sổ phiếu này. Kiểm tra lại hoặc vẫn ghi sổ rồi điều chỉnh sau.</div>
    <table className="mh-mini"><thead><tr><th>Mã hàng</th><th>Kho</th><th className="num">Tồn hiện có</th><th className="num">Phiếu</th><th className="num">Sau ghi sổ</th><th className="num" title="Tồn thấp nhất kể từ ngày hạch toán của phiếu">Thấp nhất</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.sku + r.warehouseCode}><td><b>{r.sku}</b> {r.name}</td><td>{r.warehouseCode}</td><td className="num">{n(r.truoc)}</td><td className="num">{r.phieu > 0 ? '+' : ''}{n(r.phieu)}</td>
        <td className={`num ${r.sau < 0 ? 'mh-bad' : ''}`}>{n(r.sau)} {r.unit}</td><td className={`num ${r.thapNhat < 0 ? 'mh-bad' : ''}`}>{n(r.thapNhat)}<br /><small className="muted">{r.ngayThapNhat.split('-').reverse().join('/')}</small></td></tr>)}</tbody></table>
  </>;
}
