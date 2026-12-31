/**
 * Màn danh sách phiếu hàng hoá dùng chung (bán hàng, hàng bán trả lại, mua hàng, trả hàng nhà cung cấp, chuyển kho).
 * Mỗi phân hệ chỉ cần: <PhieuHangPage kind="sale" code="BH10" seed={mau} helpKey="phieu-hang" />.
 *   - Lọc: khoảng ngày, chi nhánh, trạng thái, tìm nhanh (số phiếu, đối tượng, số hoá đơn, ghi chú).
 *   - Thanh nút như màn Kho (NT-BH-045): + Thêm · Sửa / Xem · In · Nạp · Xuất Excel — ẩn theo quyền thao tác của màn (HT12).
 *     Duyệt (ghi sổ) nằm trong phiếu (chân phiếu) như phiếu mua; đã Duyệt cuối là chốt (sai thì lập phiếu trả lại hàng).
 *   - Nhãn "DỮ LIỆU GIẢ" khi loại phiếu đang chạy dữ liệu mẫu (đổi ở API → Nguồn dữ liệu màn hình).
 */
import { useT } from '@bizcity/web-shell/i18n';
import { dongChungTu } from '@/lib/trangThai';
import { workBranch } from '@/lib/workBranch';
import { useThemTuDiaChi } from '@/lib/themNhanh';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMoLaiHopThoai } from '@/layout/WindowDock';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { defaultTo } from '@/lib/format';
import { KIND_INFO, emptyDoc, tradeApi, type TradeDoc, type TradeKind } from '@/lib/tradeDocs';
import { PageHeader } from '@/components/PageHeader';
// [2026-12-31 10:26 AM Nguyễn Văn Thủy] MAU-2 — Nhập ▾ có thêm mẫu nhập theo file báo cáo kế toán gửi (đóng góp)
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { nhapLoai } from '@/lib/nhapExcel';
// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: bố cục chung khuôn MH11 (ThanhDanhSach + DataGrid gọn trong một thẻ), bỏ FilterLayout / CatalogToolbar (đóng góp)
import { ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 §3g: Trạng thái / Tìm vào Bộ lọc, Sửa / In phiếu vào thanh "Đã chọn N" (đóng góp)
import { Pencil } from 'lucide-react';
import { DataGrid, type Column } from '@/components/DataGrid';
import { khoLabel, useKho } from './ChonKho';
import { ErrorBox, Loading } from '@/components/ui';
import { PhieuHangForm, type GiuPhieuHang } from './PhieuHangForm';
import type { NguonTrinhDuyet, QuyTrinhPhieu } from '@/components/khung/TrinhDuyet'; // [2026-12-30 01:55 PM Nguyễn Văn Thủy] VONG-DOI (đóng góp)
import { nhanPhieuBan, type DocDc } from './LichSuDieuChinhBan';
import { hoiNhap } from '@/components/khung/HopXacNhan';
import { TRADE_TEMPLATES } from './printTemplates';
import { PrintButton } from '@/components/print';
import { hoiXacNhan, thongBao } from '@/components/khung/HopXacNhan';
import { advisoryText, useDocumentGate } from '@/components/PostingGate';
// [2026-11-26 09:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-045: nút theo quyền thao tác của màn (như KHO01), Duyệt trong phiếu; NT-BH-047: cột người lập / duyệt, phiếu gốc, đã thu (đóng góp)
import { useScreenActions } from '@/lib/screenActions';
import { useAuth } from '@/lib/auth';
// [2026-12-07 05:30 PM Võ Hoàng] NGHIEM-THU — phiếu bán kế toán lập hiện ở Đơn hàng máy bán: cột Nguồn = nguồn thật của phiếu (đóng góp)
import { nguonPhieuBan, type KenhBan } from '@/lib/nguonChungTu';
// [2026-12-24 10:00 PM Nguyễn Văn Thủy] BAN-BUON — màn Bán buôn (BH32) dùng chung danh sách phiếu bán: lọc Loại bán = Bán buôn + Lý do, quyền màn ban-hang.ban-buon, phiếu mới điền sẵn lý do (đóng góp)
import { useLyDoBanBuon } from '@/phan-he/ban-hang/ban-buon/lyDoBanBuon';
// [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: bấm đúp phiếu đã duyệt mở chứng từ kế toán như BH01 (Chứng từ · Bút toán · Nhật ký định khoản) (đóng góp)

const STATUS: Record<string, string> = { draft: 'Nháp', approved: 'Đã duyệt', cancelled: 'Đã huỷ / đã được điều chỉnh' };
// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: ô Trạng thái dạng chip trên thanh (thay ô chọn ở bảng lọc trái); nhãn nút Sửa của thanh (đóng góp)
const NUT_SUA = { ten: 'Sửa', title: 'Sửa dòng đang chọn — mở thẳng chế độ sửa; bấm đúp dòng để xem' };

// [2026-12-29 08:25 PM Nguyễn Văn Thủy] POS-VAO-BAN-HANG — `the`: thẻ nguồn (Phiếu bán / Máy POS) đặt ngay dưới tiêu đề (đóng góp)
export function PhieuHangPage({ kind, code, seed, helpKey = 'phieu-hang', subtitle, banBuon = false, the }: { kind: TradeKind; code: string; seed: TradeDoc[]; helpKey?: string; subtitle?: string; the?: ReactNode;
  /** BAN-BUON: màn Bán buôn (BH32) — chỉ phiếu bán Loại bán = Bán buôn, có Lý do; phiếu mới mặc định Bán buôn + lý do đầu tiên. */
  banBuon?: boolean }) {
  // [2026-12-15 01:48 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: chữ màn qua t() (SC-UI-5) (đóng góp)
  const { t } = useT();
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const info = KIND_INFO[kind];
  const tenNguoi = useTenNguoi();
  const tt = useScreenActions(banBuon ? 'ban-hang.ban-buon' : kind === 'sale_return' ? 'ban-hang.tra-lai' : 'ban-hang.phieu-ban');
  const lyDo = useLyDoBanBuon();
  const dsLyDo = banBuon ? lyDo.data ?? [] : [];
  /** Phiếu mới của màn: Bán buôn + lý do đầu tiên (Bán buôn cho khách hàng). */
  const phieuMoi = (branch: string): TradeDoc => (banBuon ? { ...emptyDoc(kind, branch), saleType: 'wholesale', ...(dsLyDo.find((x) => x.isActive) ? { reasonCode: dsLyDo.find((x) => x.isActive)!.code } : {}) } as TradeDoc : emptyDoc(kind, branch));
  const khoAll = useKho();
  const qc = useQueryClient();
  const svc = useMemo(() => tradeApi(kind, seed), [kind, seed]);
  const [f, setF] = useState({ from: `${defaultTo().slice(0, 8)}01`, to: defaultTo(), branchCodes: '', status: '', search: '', reasonCode: '' });
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Trạng thái + ô tìm là trường của ngăn Bộ lọc (bản nháp, áp khi bấm Lọc) (đóng góp)
  const bl = useBoLoc({ status: f.status, search: f.search, reasonCode: f.reasonCode }, (v) => setF((x) => ({ ...x, status: v.status, search: v.search.trim(), reasonCode: v.reasonCode })), { status: '', search: '', reasonCode: '' });
  const [editing, setEditing] = useState<TradeDoc | null>(null);
  useThemTuDiaChi((p) => {
    const d = phieuMoi(workBranch.get() || '');
    const kh = p.get('kh');
    if (!kh) return setEditing(d);
    // Mở từ cột Chức năng của danh sách khách hàng: điền sẵn khách (tên, MST lấy từ danh mục).
    void api.get<{ code: string; name: string; taxCode?: string | null }[]>('/api/v1/partners', { search: kh, pageSize: 5 }).catch(() => [])
      .then((rows) => { const r = rows.find((x) => x.code === kh); setEditing({ ...d, partner: { code: kh, name: r?.name ?? kh, taxCode: r?.taxCode ?? undefined } }); });
  });
  const nb = useNutBang();
  // Danh mục kênh (loại online / offline) cho cột Nguồn — cùng khoá với ô Kênh bán của form; không đọc được thì để trống (luật dự phòng của hàm).
  const kenh = useQuery({
    queryKey: ['pos-channels'], enabled: kind === 'sale', staleTime: 300_000,
    queryFn: () => api.get<{ items: KenhBan[] }>('/api/v1/m/pos/channels').then((r) => r.items).catch(() => [] as KenhBan[]),
  }).data ?? [];
  const key = ['trade', kind, svc.source, banBuon, f];
  const q = useQuery({ queryKey: key, queryFn: () => svc.list({ ...f, status: f.status || undefined, search: f.search || undefined, ...(banBuon ? { saleType: 'wholesale' } : {}) } as Parameters<typeof svc.list>[0]) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['trade', kind] });
  // Sửa phiếu đã có rồi Ghi: ở lại, mở lại form bằng bản vừa lưu ở chế độ xem (đổi key để form dựng lại).
  const [formKey, setFormKey] = useState(0);
  // [2026-11-21 Võ Hoàng] NGHIEM-THU — NT-BH-036: form có khung riêng (cùng mẫu phiếu mua) — nút Sửa của danh sách mở thẳng chế độ sửa
  // bằng cờ startEdit (thay openNextInEdit của khung hộp thoại chung); ghi xong / bấm đúp thì mở ở chế độ xem như trước (đóng góp)
  const [startEdit, setStartEdit] = useState(false);
  const [mau2, setMau2] = useState(false);
  // [2026-11-26 06:10 PM Nguyễn Văn Thủy] DOCK — tải lại trang / mất điện: mở lại phiếu hàng đang dở đúng nội dung (đóng góp)
  const loc = useLocation();
  const [khoiPhuc, setKhoiPhuc] = useState<GiuPhieuHang | undefined>();
  useMoLaiHopThoai('phieu-hang', loc.pathname, (list) => {
    const g = list[list.length - 1]?.draft as GiuPhieuHang | null;
    if (g?.v) { setKhoiPhuc(g); setStartEdit(Boolean(g.startEdit)); setEditing(g.v); }
  });
  // [2026-12-12 Nguyễn Văn Thủy] TACHZ — phiếu bán có dòng tích Z: Ghi xong hỏi tách bill Z (số + "Z", cùng khách); Duyệt thì tách rồi duyệt cả hai (đóng góp)
  // [2026-12-15 01:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: theo ô Xuất VAT của dòng (thay cột Z) — "tách hàng không xuất VAT (phiếu số + Z)" (đóng góp)
  const soDongKhongVat = (d: TradeDoc) => d.lines.filter((l) => l.xuatVat === false).length;
  const coDongKhongVat = (d: TradeDoc) => kind === 'sale' && svc.source === 'api' && !/Z$/.test(d.docNo ?? '') && soDongKhongVat(d) > 0;
  const tachKhongVat = (id: string) => api.post<{ main: TradeDoc | null; z: TradeDoc }>(`/api/v1/m/phieu-ban/docs/${encodeURIComponent(id)}/split-z`, {});
  const baoTach = (r: { main: TradeDoc | null; z: TradeDoc }) => thongBao({ tieuDe: 'Đã tách hàng không xuất VAT', noiDung: r.main ? t('ketoan:vat.split_done', { main: r.main.docNo ?? '', z: r.z.docNo ?? '' }) : t('ketoan:vat.split_all', { z: r.z.docNo ?? '' }) });
  const luuRoiTach = async (d: TradeDoc) => {
    const saved = await svc.save(d);
    if (!coDongKhongVat(saved) || !(await hoiXacNhan({ tieuDe: 'Tách hàng không xuất VAT (phiếu số + Z)', dongY: 'Tách ngay', huy: 'Để sau', noiDung: <>{t('ketoan:vat.split_ask', { n: soDongKhongVat(saved), z: `${saved.docNo ?? ''}Z`, main: saved.docNo ?? '' })}<br /><span className="muted">{t('ketoan:vat.split_later_note')}</span></> }))) return saved;
    const r = await tachKhongVat(saved.id);
    await baoTach(r);
    vuaTach.current = true;
    return r.main ?? r.z;
  };
  // [2026-12-15 12:51 AM Võ Hoàng] NGHIEM-THU — NT-BH-124 (thử tay): phiếu mới Ghi rồi tách xong thì giữ form mở ở phiếu chính (trước: đóng form, phải mở lại phiếu mới Duyệt được) (đóng góp)
  const vuaTach = useRef(false);
  const save = useMutation({ mutationFn: (d: TradeDoc) => { vuaTach.current = false; return luuRoiTach(d); }, onSuccess: (saved, d) => { setKhoiPhuc(undefined); if (d.id || vuaTach.current) { setStartEdit(false); setEditing(saved); setFormKey((k) => k + 1); } else setEditing(null); void refresh(); } });
  // [2026-11-02 04:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — S020-21b: duyệt phiếu (nguồn API: vào sổ) khi còn cảnh báo kiểm chuẩn của ngày phiếu ⇒ một dòng bằng chứng; dữ liệu giả lập thì không ghi.
  // NT-BH-045: Duyệt / Bỏ duyệt gọi từ chân phiếu đang mở; cảnh báo kiểm chuẩn theo ngày của phiếu đang mở.
  const gate = useDocumentGate(editing?.docDate);
  const status = useMutation({
    /** Duyệt: phiếu mới / đang sửa chưa ghi → Ghi trước (bản đang thấy trên màn) rồi Duyệt. */
    mutationFn: async (p: { doc: TradeDoc; s: 'draft' | 'approved'; dirty?: boolean }) => {
      const doc = p.dirty || !p.doc.id ? await svc.save(p.doc) : p.doc;
      if (p.s === 'approved' && coDongKhongVat(doc)) {
        if (!(await hoiXacNhan({ tieuDe: 'Tách hàng không xuất VAT rồi duyệt', dongY: 'Tách và duyệt', huy: 'Thôi', noiDung: t('ketoan:vat.split_approve_ask', { z: `${doc.docNo ?? ''}Z` }) }))) throw new Error('Chưa tách hàng không xuất VAT: tích lại Xuất VAT hoặc tách sang phiếu số + Z rồi mới duyệt');
        const r = await tachKhongVat(doc.id);
        if (r.main) await svc.setStatus(r.z.id, 'approved');
        return svc.setStatus((r.main ?? r.z).id, 'approved');
      }
      const out = await svc.setStatus(doc.id, p.s);
      // [2026-12-15 01:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124 (thử tay): đã tách từ lần Ghi trước → duyệt phiếu chính xong, phiếu số + "Z" còn nháp thì hỏi duyệt luôn (đóng góp)
      if (p.s === 'approved' && kind === 'sale' && svc.source === 'api' && !/Z$/.test(out.docNo ?? '')) {
        const z = (await svc.list({ search: `${out.docNo}Z`, pageSize: 5 })).data.find((d) => d.docNo === `${out.docNo}Z` && d.status === 'draft');
        if (z && await hoiXacNhan({ tieuDe: 'Duyệt luôn phiếu hàng không xuất VAT', dongY: 'Duyệt cả phiếu Z', huy: 'Để sau',
          noiDung: t('ketoan:vat.approve_z_too', { z: z.docNo ?? '' }) })) await svc.setStatus(z.id, 'approved');
      }
      return out;
    },
    onSuccess: (d, p) => {
      if (p.s === 'approved' && svc.source === 'api') gate.acknowledge({ docType: kind, docDate: d.docDate, docNo: d.docNo });
      setKhoiPhuc(undefined); setStartEdit(false); setEditing(d); setFormKey((x) => x + 1); save.reset(); void refresh();
    },
  });
  const duyet = (doc: TradeDoc, dirty: boolean) => {
    if (gate.advisories.length && !window.confirm(`Duyệt phiếu ${doc.docNo || '(mới)'}?` + advisoryText(gate.advisories))) return;
    status.mutate({ doc, s: 'approved', dirty });
  };
  // [2026-12-16 11:30 PM Nguyễn Văn Thủy] DIEUCHINH — phiếu bán / trả (module phieu-ban): không Bỏ duyệt; Lập điều chỉnh (phiếu mới số tiếp theo) và Huỷ (đảo) (đóng góp)
  const dcBan = (kind === 'sale' || kind === 'sale_return') && svc.source === 'api';
  // [2026-12-30 03:29 PM Nguyễn Văn Thủy] APPROVAL-FLOW — đã Duyệt cuối là chốt: bỏ Bỏ duyệt, Lập điều chỉnh (đảo bút toán chỉ qua phiếu trả lại hàng) (đóng góp)
  const huy = useMutation({
    mutationFn: async (d: TradeDoc) => {
      const daGhi = d.status === 'approved';
      const lyDo = await hoiNhap({ tieuDe: `Huỷ ${info.label.toLowerCase()} ${d.docNo}`, nhan: 'Lý do huỷ', toiThieu: 1, dongY: 'Huỷ phiếu', nguyHiem: true,
        noiDung: daGhi ? 'Phiếu đã ghi sổ: huỷ sẽ đảo bút toán, kho, công nợ; phiếu giữ trong danh sách trạng thái Đã huỷ, không sửa lại được.' : 'Phiếu nháp chưa vào sổ — huỷ không sinh bút toán.' });
      if (lyDo === null) return null;
      return api.post<TradeDoc>(`/api/v1/m/phieu-ban/docs/${encodeURIComponent(d.id)}/cancel`, { reason: lyDo });
    },
    onSuccess: (d) => { if (!d) return; setEditing(null); void refresh(); },
  });
  const open = async (row: TradeDoc) => setEditing(await svc.get(row.id));
  // [2026-12-17 05:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-130 P5 (góp ý 17/12): một giao diện — bấm dòng nào cũng mở form phiếu; chứng từ kế toán
  // [2026-12-17 07:30 PM Võ Hoàng] góp ý tiếp: bỏ hẳn màn chứng từ riêng — Bút toán, Nhật ký định khoản là thẻ trong form (dinhKhoanKey = phieu-ban:<id>) (đóng góp)
  const moDong = (r: TradeDoc) => {
    setStartEdit(false);
    void open(r);
  };

  // [2026-12-25 12:45 AM Nguyễn Văn Thủy] BAN-BUON — lọc theo lý do làm ở giao diện (API danh sách phiếu đang thuộc dòng giữ chỗ khác) (đóng góp)
  const rows = (q.data?.data ?? []).filter((r) => !f.reasonCode || (r as TradeDoc & { reasonCode?: string }).reasonCode === f.reasonCode);
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: cột ô tích chọn dòng; việc trên dòng (Sửa, In phiếu) ở thanh "Đã chọn N" (đóng góp)
  const ch = useChonDong(rows, (r) => r.id);
  const columns: Column<TradeDoc>[] = [
    { key: 'docDate', header: 'Ngày chứng từ', type: 'date', width: 100 },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 120 },
    { key: 'branchCode', header: info.isTransfer ? 'Chi nhánh xuất' : 'Chi nhánh', type: 'code', width: 110 },
    { key: 'warehouseCode', header: info.isTransfer ? 'Kho xuất' : 'Kho', width: 150, title: 'Kho ở đầu phiếu (trống = kho mặc định của chi nhánh)', value: (r) => khoLabel(khoAll, r.warehouseCode) },
    ...(info.isTransfer ? [{ key: 'toBranchCode', header: 'Chi nhánh nhận', type: 'code', width: 110 } as Column<TradeDoc>, { key: 'toWarehouseCode', header: 'Kho nhận', width: 150, value: (r: TradeDoc) => khoLabel(khoAll, r.toWarehouseCode) } as Column<TradeDoc>] : []),
    ...(info.partner ? [{ key: 'partner', header: info.partnerLabel, width: 220, value: (r: TradeDoc) => (r.partner ? `${r.partner.code} — ${r.partner.name}` : info.partner === 'customer' ? 'Khách lẻ' : '') } as Column<TradeDoc>] : []),
    ...(info.hasInvoice ? [{ key: 'invoice', header: 'Số hoá đơn', type: 'code', width: 110, value: (r: TradeDoc) => r.invoice?.no ?? '' } as Column<TradeDoc>] : []),
    // [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: cột Loại bán của phiếu bán (lọc ở ô lọc cột) (đóng góp)
    ...(banBuon ? [{ key: 'reasonCode', header: 'Lý do', width: 200, title: 'Lý do xuất của chứng từ bán buôn', value: (r: TradeDoc) => { const c = (r as TradeDoc & { reasonCode?: string }).reasonCode ?? ''; return dsLyDo.find((x) => x.code === c)?.name ?? c; } } as Column<TradeDoc>] : []),
    ...(kind === 'sale' && !banBuon ? [{ key: 'saleType', header: 'Loại bán', width: 85, title: 'Bán lẻ / Bán buôn (phiếu cũ = Bán lẻ)', value: (r: TradeDoc) => ((r as TradeDoc & { saleType?: string }).saleType === 'wholesale' ? 'Bán buôn' : 'Bán lẻ') } as Column<TradeDoc>] : []),
    // Nguồn thật: lập ở kế toán → "Kế toán"; kênh online (Website, Shopee…) → tên kênh.
    ...(kind === 'sale' && !banBuon ? [{ key: 'nguon', header: 'Nguồn', width: 110, title: 'Nguồn thật của phiếu: Kế toán (lập ở kế toán) hoặc tên kênh online (Website, Shopee…)', value: (r: TradeDoc) => nguonPhieuBan(r as TradeDoc & { saleChannel?: string; saleChannelName?: string }, kenh) } as Column<TradeDoc>] : []),
    { key: 'lines', header: 'Số dòng', type: 'number', width: 70, value: (r) => r.lines.length },
    ...(!info.isTransfer ? [
      // DIEUCHINH: phiếu đã huỷ / đã được điều chỉnh không cộng vào dòng Cộng.
      { key: 'beforeTax', header: 'Tiền hàng', type: 'money', width: 120, sum: true, value: (r: TradeDoc) => (r.status === 'cancelled' ? 0 : r.totals.beforeTax) } as Column<TradeDoc>,
      { key: 'tax', header: 'Tiền thuế', type: 'money', width: 110, sum: true, value: (r: TradeDoc) => (r.status === 'cancelled' ? 0 : r.totals.tax) } as Column<TradeDoc>,
      { key: 'total', header: 'Tổng tiền', type: 'money', width: 130, sum: true, bold: true, title: 'Phiếu đã huỷ / đã được điều chỉnh tính 0', value: (r: TradeDoc) => (r.status === 'cancelled' ? 0 : r.totals.total) } as Column<TradeDoc>,
    ] : []),
    { key: 'status', header: 'Trạng thái', width: 130, value: (r) => (dcBan ? nhanPhieuBan(r as DocDc) : STATUS[r.status] ?? r.status) },
    ...(dcBan ? [{ key: 'adjustOf', header: 'Điều chỉnh cho', type: 'code', width: 120, hidden: true, title: 'Phiếu này là phiếu điều chỉnh của phiếu số…', value: (r: TradeDoc) => (r as DocDc).adjustOf?.docNo ?? '' } as Column<TradeDoc>] : []),
    // NT-BH-047: phiếu gốc (BH11), đã thu / còn nợ, người lập / người duyệt.
    ...(info.hasOriginal ? [{ key: 'originalDocNo', header: 'Phiếu gốc', type: 'code', width: 120, title: 'Số phiếu bán gốc mà phiếu trả này trả' } as Column<TradeDoc>] : []),
    ...(info.hasPayments ? [
      { key: 'paid', header: kind === 'sale_return' ? 'Đã trả' : 'Đã thu', type: 'money', width: 110, sum: true, title: kind === 'sale_return' ? 'Tiền đã trả khách trên phiếu' : 'Tiền đã thu trên phiếu (các hình thức không ghi nợ)', value: (r: TradeDoc) => (r.payments ?? []).reduce((x, p) => x + p.amount, 0) } as Column<TradeDoc>,
      { key: 'debt', header: kind === 'sale_return' ? 'Trừ công nợ' : 'Còn nợ', type: 'money', width: 110, sum: true, title: 'Tổng tiền − đã thu / đã trả: phần ghi công nợ khách', value: (r: TradeDoc) => Math.max(0, r.totals.total - (r.payments ?? []).reduce((x, p) => x + p.amount, 0)) } as Column<TradeDoc>,
    ] : []),
    { key: 'createdBy', header: 'Người lập', width: 130, title: 'Người ghi phiếu lần đầu', value: (r) => (r.createdBy ? tenNguoi(r.createdBy) : '') },
    { key: 'approvedBy', header: 'Người duyệt', width: 130, title: 'Người duyệt (ghi sổ) — trống khi phiếu còn nháp', value: (r) => (r.status === 'approved' && r.approvedBy ? tenNguoi(r.approvedBy) : '') },
    { key: 'approvedAt', header: 'Ngày duyệt', type: 'date', width: 100, title: 'Ngày duyệt (ghi sổ)', value: (r) => (r.status === 'approved' && r.approvedAt ? r.approvedAt.slice(0, 10) : '') },
    { key: 'note', header: 'Ghi chú', width: 200 },
  ];

  return (
    <>
      <PageHeader title={banBuon ? 'Bán buôn' : info.label} code={code} helpKey={helpKey}
        subtitle={subtitle ?? `Thêm, sửa, duyệt ${info.label.toLowerCase()}`} />
      {the}
      {mau2 && <NhapExcelWizard loai={nhapLoai('ban-hang-file-ke-toan')!} onClose={() => { setMau2(false); void q.refetch(); }} />}
      {svc.source === 'mock' && (
        <div className="alert alert-info" style={{ marginBottom: 8 }}>
          <b>DỮ LIỆU GIẢ</b> — màn đang chạy bằng dữ liệu mẫu lưu ở trình duyệt này (chưa vào sổ kế toán), chờ API thật.
          Đổi nguồn ở <Link to="/tich-hop/nguon-du-lieu">API → Nguồn dữ liệu màn hình</Link>.
        </div>
      )}
      {/* [2026-11-25 Nguyễn Văn Thủy] bộ lọc theo khung chung: thanh lọc chuẩn ngoài màn + Tất cả bộ lọc (đóng góp) */}
      <div className="card">
        {/* [2026-11-26 10:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-045: thanh nút chung CatalogToolbar như các màn danh mục (Thêm · Sửa · Nạp · Xuất,
            phím tắt Ctrl+N / Ctrl+E / F5 / Ctrl+F8), nằm sát bảng; In + ô Tìm ở phần mở rộng. Không truyền onDelete / trash: chứng từ không xoá (§7) (đóng góp) */}
        {/* [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: thanh ThanhDanhSach khuôn MH11 — Chi nhánh · Kỳ · Trạng thái · Tìm | Thêm · Sửa · In phiếu · Làm mới · Xuất Excel · In · Cột · Hướng dẫn;
            chi nhánh / kỳ / trạng thái áp ngay khi đổi. Vẫn không có Xoá: chứng từ không xoá (§7) (đóng góp) */}
        <ThanhDanhSach huongDan={helpKey} lamMoi={() => void q.refetch()} bang={tt.export ? nb : undefined}
          nhapThem={tt.create && kind === 'sale' && !banBuon && svc.source === 'api' ? [{ key: 'mau-2', label: t('ketoan:action.import_report_file'), onClick: () => setMau2(true) }] : undefined}
          chiNhanh={{ value: f.branchCodes, onChange: (v) => setF((x) => ({ ...x, branchCodes: v })) }}
          ky={{ from: f.from, to: f.to, onChange: (from, to) => setF((x) => ({ ...x, from, to })) }}
          /* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Trạng thái / Tìm → Bộ lọc; Sửa (chọn 1) / In phiếu (các dòng đã chọn) → thanh Đã chọn; bỏ nutRieng (đóng góp) */
          them={tt.create ? { chinh: { key: kind, label: banBuon ? 'Chứng từ bán buôn' : info.label, onClick: () => { save.reset(); setStartEdit(false); setEditing(phieuMoi(workBranch.get() || (f.branchCodes.split(',')[0] ?? ''))); setFormKey((x) => x + 1); } }, luaChon: [] } : undefined}
          boLoc={bl.boLoc(<>
            <div className="field"><label>{t('ketoan:status')}</label>
              <select className="select input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value)}><option value="">{t('ketoan:choice.any_status')}</option>{Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            {banBuon && <div className="field"><label>Lý do</label>
              <select className="select input" value={bl.nhap.reasonCode} onChange={(e) => bl.dat('reasonCode', e.target.value)}><option value="">Mọi lý do</option>{dsLyDo.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</select></div>}
            <div className="field"><label>{t('ketoan:action.search')}</label>
              <input className="input" value={bl.nhap.search} onChange={(e) => bl.dat('search', e.target.value)} placeholder="Tìm: số phiếu, đối tượng, hoá đơn" title="Tìm theo số phiếu, tên / mã đối tượng, số hoá đơn, ghi chú" /></div>
          </>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            {tt.update && <button type="button" className="btn btn-sm" disabled={ch.so !== 1} onClick={() => { const r = ch.daChon[0]; if (!r) return; setStartEdit(r.status !== 'approved'); void open(r); }} title={ch.so === 1 ? NUT_SUA.title : t('ketoan:hint.select_row')}><Pencil size={14} /> {NUT_SUA.ten}</button>}
            {/* NT-BH-099 B8 (16): "In phiếu" in các phiếu đã chọn theo mẫu in của màn; ▾ cạnh nút = chọn mẫu in khác (danh sách mẫu ở HT05, nhớ mặc định).
                In cả danh sách / màn đang xem là nút In chung của thanh. */}
            {TRADE_TEMPLATES[kind] && <PrintButton small screen={code} label={t('ketoan:action.print_voucher')} templates={TRADE_TEMPLATES[kind]!} getDocs={() => Promise.all(ch.daChon.map((r) => svc.get(r.id)))} />}
          </>}}
        />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (
          <DataGrid gon storageKey={`phieu-${banBuon ? 'ban-buon' : kind}-v1`} exportName={banBuon ? 'ban-buon' : `phieu-${kind}`} exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} rowKey={(r) => r.id}
            onRowDoubleClick={moDong} rowClassName={(r) => dongChungTu(r.status)} footerLabel="Cộng"
            emptyText={`Chưa có ${banBuon ? 'chứng từ bán buôn' : info.label.toLowerCase()} trong khoảng này — bấm "+ Thêm"`} columns={[ch.cot, ...columns]} />
        )}
      </div>
      {editing && <PhieuHangForm key={formKey} banBuon={banBuon} khoiPhuc={khoiPhuc} giuKey={`hang:${kind}:${editing.id || 'moi'}`} printScreen={code} helpKey={helpKey} startEdit={startEdit} value={editing} readOnly={editing.status !== 'draft'} saving={save.isPending}
        error={save.error ?? status.error ?? huy.error} onSave={(d) => save.mutate(d)} onClose={() => { setEditing(null); setKhoiPhuc(undefined); save.reset(); status.reset(); }}
        canApprove={tt.approve && svc.source === 'api'} approving={status.isPending} onApprove={duyet}
        {...(dcBan && (!banBuon || tt.adjust) ? { onHuy: () => huy.mutate(editing), onMoPhieu: (id: string) => { void svc.get(id).then((d) => { setStartEdit(false); setEditing(d); setFormKey((x) => x + 1); }); } } : {})}
        {...(svc.source === 'api' && editing.id ? { dinhKhoanKey: `phieu-ban:${editing.id}` } : {})}
        /* [2026-12-30 08:14 PM Nguyễn Văn Thủy] VONG-DOI — phiếu bán mới cũng theo quy trình trình duyệt: form không hiện Duyệt (ghi sổ), Ghi nháp rồi mới Trình duyệt (đóng góp) */
        {...(dcBan ? { trinhDuyet: trinhDuyetPhieuBan(editing.id ?? '', async () => { await q.refetch(); if (!editing.id) return; const d = await svc.get(editing.id); setEditing(d); setFormKey((x) => x + 1); }) } : {})} />}
    </>
  );
}

// [2026-12-30 01:55 PM Nguyễn Văn Thủy] VONG-DOI — phiếu bán / trả nhập tay (module phieu-ban) theo vòng đời chung: Trình duyệt, làm khâu, Duyệt cuối (= ghi sổ) (đóng góp)
const trinhDuyetPhieuBan = (id: string, onDone: () => void): { nguon: NguonTrinhDuyet; trinh: () => Promise<unknown>; onDone: () => void } => ({
  nguon: {
    key: ['phieu-ban', 'trinh-duyet', id],
    xem: () => api.get<QuyTrinhPhieu>(`/api/v1/m/phieu-ban/docs/${id}/approval`),
    lam: (b) => api.post(`/api/v1/m/phieu-ban/docs/${id}/${b.hanhDong === 'approve' ? 'approve' : 'approve-step'}`, {}),
    nhanTrangThai: (s) => ({ draft: 'Nháp', approved: 'Đã duyệt (đã ghi sổ)', cancelled: 'Đã huỷ' } as Record<string, string>)[s] ?? s,
  },
  trinh: () => api.post(`/api/v1/m/phieu-ban/docs/${id}/submit`, {}),
  onDone,
});

/** Tên người theo mã (người lập / người duyệt): chính mình; danh sách người dùng khi có quyền quản lý người dùng; còn lại "Người dùng #id". */
function useTenNguoi() {
  const { user, can } = useAuth();
  const users = useQuery({ queryKey: ['users', 'ten'], queryFn: () => api.get<{ id: string; fullName: string }[]>('/api/v1/users'), enabled: can('users:write'), retry: false, staleTime: 10 * 60_000 });
  return (actor: string) => {
    const id = actor.startsWith('user:') ? actor.slice(5) : actor;
    if (user && String(user.id) === id) return user.fullName;
    return users.data?.find((x) => String(x.id) === id)?.fullName ?? (/^\d+$/.test(id) ? `Người dùng #${id}` : actor);
  };
}
