/**
 * XỬ LÝ HOÁ ĐƠN ĐẦU VÀO (MH22) — hoá đơn NCC (cầu nối cơ quan thuế, XML, Excel, quét AI, gõ tay) → kiểm tra hợp lệ → một nút lập chứng từ
 * (mua hàng nhập kho / mua dịch vụ / phiếu chi / uỷ nhiệm chi) → hoá đơn thành "Đã lập", có link sang chứng từ. Tài liệu: docs/nghiep-vu/35-xu-ly-hoa-don-dau-vao.md.
 * Dùng ở menu (mọi NCC) và trong hồ sơ NCC (khoá theo NCC). Bảng nhận diện mã = các cách ghi tên / mã hàng của NCC phần mềm đã học.
 */
// [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — làm lại màn: một hàng công cụ, thẻ kết nối cơ quan thuế, một hàng thẻ trạng thái, cột theo việc cần làm, nút Lập chứng từ ▾ từng dòng, khung chi tiết dòng hàng dưới lưới (đóng góp)
import { useEffect, useMemo, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { GDT_STATUS, invoiceNoShown, nhanThue } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { NutMenu } from '@/components/NutMenu';
import { NccInfo } from '../thanh-phan/NccInfo';
import { today, vnd, type Attachment } from '../du-lieu';
import { dmy } from '../chung';
import '../mua-hang.css';
import './xu-ly-hoa-don.css';
import { HoaDonModal } from './HoaDonModal';
import { NhapHoaDon } from './NhapHoaDon';
import { NhapXmlHoaDon } from './NhapXmlHoaDon';
import { DocHoaDonAi } from './DocHoaDonAi';
import { KIEM_LABEL, LOAI_CHUNG_TU, PHAN_LOAI_LABEL, SOURCE_LABEL, STATE_LABEL, invoiceApi, type InvoiceFileRef, type InvoiceRow } from './api';
import { XemTep } from '../dinh-kem/XemTep';
import { LichSuNhanHoaDon, TheKetNoiThue } from './TinhTrangCauNoi';
import { MstNhanHoaDon } from './MstNhanHoaDon';
import { HoaDonLienQuan } from './HoaDonLienQuan';
import { ChiTietHoaDon } from './ChiTietHoaDon';
import { BO_LOC_TRONG, NutBoLoc, nhoKy, hopBoLoc, kyDaNho, thangCua, type BoLoc, type Ky } from './BoLocHoaDon';
import { MenuLapChungTu, type ViecHoaDon } from './MenuLapChungTu';
import { LapTheoMucDich } from './LapTheoMucDich';
import { NhanHoaDon } from './NhanHoaDon';
import { HangChuaGhep } from './HangChuaGhep';
import { CanhBaoThayThe } from './HoaDonThayThe';
import { LapChungTuHoaDon, TuyChonLapChungTuHop, XemChungTuGan, type KieuLap } from './LapChungTuHoaDon';
// [2026-12-15 01:25 AM Võ Hoàng] PHASE-047 S047-32 — bố cục chung như MH11: thanh ThanhDanhSach (Kỳ · Bộ lọc | Lấy hoá đơn · Thiết lập · Làm mới · Xuất Excel · Cột), bảng gọn (đóng góp)
import { BangNho, ThanhDanhSach, useNutBang } from '@/components/khung';

const gdtOf = (r: InvoiceRow) => (r.data?.gdt ?? {}) as { tthai?: unknown; maTraCuu?: string; linkTraCuu?: string };
const gdtStatusOf = (r: InvoiceRow) => GDT_STATUS[Number(gdtOf(r).tthai)];
// [2026-12-02 04:20 PM Nguyễn Văn Thủy] MH22 — hoá đơn bị thay thế / bị huỷ trên cổng thuế chỉ để theo dõi: không vào đối soát phiếu nhập (đóng góp)
const khongDung = (r: InvoiceRow) => [4, 6].includes(Number(gdtOf(r).tthai)) || r.status === 'cancelled';
const relatedOf = (r: InvoiceRow) => ((r.data?.related ?? null) as { kind?: string; series?: string; no?: string } | null);
const TRANG_THAI_HD: Record<number, string> = { 1: 'Hoá đơn mới', 2: 'Hoá đơn thay thế', 3: 'Hoá đơn điều chỉnh', 4: 'Bị thay thế', 5: 'Bị điều chỉnh', 6: 'Bị huỷ' };
const trangThaiHd = (r: InvoiceRow) => TRANG_THAI_HD[Number(gdtOf(r).tthai)] ?? (r.status === 'cancelled' ? 'Đã huỷ' : 'Hoá đơn mới');

/** Thẻ trạng thái (một hàng): việc cần làm trước. */
type Loc = 'tat_ca' | 'chua_lap' | 'da_lap' | 'can_xu_ly' | 'khong_hop_le' | 'khong_dung';
const LOC: { k: Loc; ten: string; goi: string; co: (r: InvoiceRow) => boolean }[] = [
  { k: 'tat_ca', ten: 'Tất cả', goi: 'Mọi hoá đơn trong kỳ', co: () => true },
  { k: 'chua_lap', ten: 'Chưa lập chứng từ', goi: 'Hoá đơn còn hiệu lực chưa có chứng từ hạch toán — việc cần làm', co: (r) => !r.daLap && !khongDung(r) },
  { k: 'da_lap', ten: 'Đã lập chứng từ', goi: 'Đã có phiếu nhập / chứng từ dịch vụ / phiếu chi / UNC ghi số hoá đơn này, hoặc đã đánh dấu hạch toán', co: (r) => r.daLap && !khongDung(r) },
  { k: 'can_xu_ly', ten: 'Cần xử lý', goi: 'Hàng hoá còn dòng chưa nhận diện mã, hoặc lệch phiếu nhập', co: (r) => !khongDung(r) && ((r.state === 'chua_nhan_dien' && r.phanLoai === 'hang') || r.state === 'lech') },
  { k: 'khong_hop_le', ten: 'Không hợp lệ', goi: 'Kiểm tra phát hiện lỗi (người mua, người bán, tính toán, thuế suất…) — mở để xem', co: (r) => !khongDung(r) && r.kiemTra === 'khong_hop_le' },
  { k: 'khong_dung', ten: 'Bị thay thế / huỷ', goi: 'Chỉ lưu để theo dõi: không hạch toán', co: (r) => khongDung(r) },
];
const TU_TINH_TRANG: Record<string, Loc> = { chua_nhan_dien: 'can_xu_ly', lech: 'can_xu_ly', chua_co_phieu: 'chua_lap', khop: 'da_lap', da_huy: 'khong_dung' };

const boDau = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export function HoaDonNccPage({ embedPartner }: { embedPartner?: string } = {}) {
  const navigate = useNavigate();
  const embedded = Boolean(embedPartner);
  const [params] = useSearchParams();
  const tinhTrang = params.get('tinh-trang');
  // Mở theo tình trạng (việc cần làm) thì xem mọi ngày — hoá đơn tồn đọng từ tháng trước vẫn hiện.
  // Kỳ: đã chọn lần trước (nhớ ở trình duyệt); chưa từng chọn → đợi ngày hoá đơn mới nhất rồi lấy tháng đó (không mở ra bảng trống).
  const nb = useNutBang();
  const [ky, setKy] = useState<Ky | null>(() => (embedded || tinhTrang ? { from: '', to: '' } : kyDaNho()));
  const moiNhat = useQuery({ queryKey: ['mua-hang', 'invoice-latest-date'], staleTime: 60_000, enabled: !embedded, queryFn: () => invoiceApi.latestDate() });
  useEffect(() => {
    if (ky || !moiNhat.data && !moiNhat.isError) return;
    const d = moiNhat.data?.date;
    setKy(thangCua(d ?? today()));
  }, [ky, moiNhat.data, moiNhat.isError]);
  const from = ky?.from ?? '';
  const to = ky?.to ?? '';
  const [boLoc, setBoLoc] = useState<BoLoc>(BO_LOC_TRONG);
  const partner = embedPartner ?? '';
  const tim = '';
  const [loc, setLoc] = useState<Loc>(embedded ? 'tat_ca' : TU_TINH_TRANG[tinhTrang ?? ''] ?? 'tat_ca');
  const [open, setOpen] = useState<{ id?: string } | null>(null);
  const [chiTiet, setChiTiet] = useState<string | null>(null);
  const [chon, setChon] = useState<string | null>(null);
  const [lap, setLap] = useState<{ id: string; kieu: KieuLap } | null>(null);
  const [nhan, setNhan] = useState<{ id?: string; no: string; series?: string; date: string; partnerCode: string; total: number } | null>(null);
  const [xemCt, setXemCt] = useState<string | null>(null);
  const [tuyChon, setTuyChon] = useState(false);
  const [lichSu, setLichSu] = useState(false);
  const [importMode, setImportMode] = useState<'excel' | null>(null);
  const [docAi, setDocAi] = useState<File[] | null>(null);
  const [aliases, setAliases] = useState(false);
  const [mstNhan, setMstNhan] = useState(false);
  const [xmlOpen, setXmlOpen] = useState(false);
  const [xemTep, setXemTep] = useState<InvoiceFileRef | null>(null);
  const [lienQuan, setLienQuan] = useState<string | null>(null);
  const [bao, setBao] = useState('');
  const pc = embedPartner ?? partner;
  const q = useQuery({ queryKey: ['mua-hang', 'invoices', pc, from, to], enabled: ky !== null, queryFn: () => invoiceApi.list({ partnerCode: pc || undefined, from: from || undefined, to: to || undefined }) });
  // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — lập chứng từ mua hàng cũng hỏi Tuỳ chọn lập chứng từ (khi bật Hỏi lại) như chứng từ dịch vụ (đóng góp)
  const tcQ = useQuery({ queryKey: ['mua-hang', 'invoice-posting-options'], staleTime: 60_000, queryFn: () => invoiceApi.tuyChon() });
  const [hoiMuaHang, setHoiMuaHang] = useState<string | null>(null);
  const [lapMd, setLapMd] = useState<{ id: string; md?: string } | null>(null);
  const [chuaGhep, setChuaGhep] = useState(false);
  const scan = useQuery({ queryKey: ['mua-hang', 'invoice-scan-config'], staleTime: 300_000, queryFn: () => invoiceApi.scanConfig() });
  const all = useMemo(() => q.data ?? [], [q.data]);
  const timDuoc = useMemo(() => {
    const s = boDau(tim.trim());
    const loc1 = all.filter((r) => hopBoLoc(r, boLoc));
    if (!s) return loc1;
    return loc1.filter((r) => boDau(`${r.no} ${invoiceNoShown(r.no)} ${r.series} ${r.sellerName} ${r.sellerTaxCode} ${r.partnerCode}`).includes(s));
  }, [all, tim, boLoc]);
  const locCua = LOC.find((x) => x.k === loc)!;
  const rows = timDuoc.filter(locCua.co);

  // Kỳ đang xem không có hoá đơn mà có hoá đơn ở ngày khác → gợi ý nhảy tới tháng có hoá đơn mới nhất.
  const ngayMoi = moiNhat.data?.date ?? null;
  const goiYKy = !embedded && ky && !q.isLoading && !all.length && ngayMoi && (ngayMoi < from || (to && ngayMoi > to)) ? thangCua(ngayMoi) : null;
  const viec = (v: ViecHoaDon, r: InvoiceRow, md?: string) => {
    setBao('');
    if (v === 'lap') { setChiTiet(null); setLapMd({ id: r.id!, ...(md ? { md } : {}) }); return; }
    if (v === 'mua-hang') {
      if (r.unmatched) { setBao(`Hoá đơn ${invoiceNoShown(r.no)} còn ${r.unmatched} dòng chưa nhận diện mã hàng — bấm Sửa, chọn mã (phần mềm nhớ cho lần sau) rồi lập lại. Hoá đơn dịch vụ thì chọn "Lập chứng từ mua dịch vụ".`); setChiTiet(null); setOpen({ id: r.id }); return; }
      if (tcQ.data?.hoiLai !== false) { setChiTiet(null); setHoiMuaHang(r.id!); return; }
      navigate(`/mua-hang/chung-tu?tu-hoa-don=${r.id}`); return;
    }
    if (v === 'dich_vu' || v === 'chi' || v === 'unc') { setChiTiet(null); setLap({ id: r.id!, kieu: v }); return; }
    if (v === 'danh-dau' || v === 'bo-danh-dau' || v === 'doi-dich-vu' || v === 'doi-hang') {
      void invoiceApi.mark(r.id!, v === 'danh-dau' ? { hachToan: true } : v === 'bo-danh-dau' ? { hachToan: false } : { phanLoai: v === 'doi-dich-vu' ? 'dich_vu' : 'hang' })
        .then(() => q.refetch()).catch((e) => setBao(errorText(e)));
      return;
    }
    if (v === 'xem') { if (r.receipts[0]) navigate(`/mua-hang/chung-tu?mo=${encodeURIComponent(r.receipts[0].id)}`); else if (r.chungTu[0]) setXemCt(r.chungTu[0].id); else setChiTiet(r.id!); return; }
    if (v === 'xem-chung-tu') { if (r.chungTu[0]) setXemCt(r.chungTu[0].id); return; }
    if (v === 'lien-quan') { setLienQuan(r.id!); return; }
    if (v === 'nhan-hoa-don') { setChiTiet(null); setNhan(r); return; }
    if (v === 'sua') { setChiTiet(null); setOpen({ id: r.id }); }
  };

  const columns: Column<InvoiceRow>[] = [
    { key: 'kiemTra', header: 'Kiểm tra', width: 105, value: (r) => KIEM_LABEL[r.kiemTra][0],
      render: (r) => <span className={`badge ${KIEM_LABEL[r.kiemTra][1]}`} title={r.loiKiem.length ? r.loiKiem.join('\n') : 'Mở hoá đơn để xem kết quả kiểm tra'}>{KIEM_LABEL[r.kiemTra][0]}</span> },
    // [2026-12-04 03:00 PM Nguyễn Văn Thủy] MH22 — góp ý kế toán: mặc định ít cột (Kiểm tra · Ngày · Số · NCC · MST · tiền · Trạng thái HĐ · Chức năng); đã lập / chứng từ thể hiện ở cột Chức năng (đóng góp)
    { key: 'mauKh', header: 'Mẫu số - Ký hiệu', type: 'code', width: 120, hidden: true, value: (r) => [r.form, r.series].filter(Boolean).join(' - ') },
    { key: 'date', header: 'Ngày HĐ', width: 92, value: (r) => dmy(r.date) },
    { key: 'no', header: 'Số HĐ', type: 'code', width: 100, value: (r) => invoiceNoShown(r.no), render: (r) => <button type="button" className="hd-so-link" title="Xem chi tiết hoá đơn" onClick={() => setChiTiet(r.id!)}>{invoiceNoShown(r.no)}</button> },
    ...(embedded ? [] : [
      { key: 'partnerName', header: 'Nhà cung cấp', width: 280, value: (r: InvoiceRow) => r.sellerName || r.partnerCode },
      { key: 'partner', header: 'Mã nhà cung cấp', type: 'code', width: 120, hidden: true, value: (r: InvoiceRow) => r.partnerCode, render: (r: InvoiceRow) => <span className="row" style={{ gap: 4, alignItems: 'center' }}>{r.partnerCode}<NccInfo code={r.partnerCode} showName={false} /></span> },
    ] as Column<InvoiceRow>[]),
    { key: 'sellerTaxCode', header: 'Mã số thuế', type: 'code', width: 125 },
    { key: 'totalBeforeTax', header: 'Tiền hàng', type: 'money', width: 120, sum: true },
    { key: 'totalTax', header: 'Thuế GTGT', type: 'money', width: 110, sum: true },
    { key: 'total', header: 'Tổng thanh toán', type: 'money', width: 130, sum: true },
    { key: 'phanLoai', header: 'Phân loại', width: 105, hidden: true, value: (r) => PHAN_LOAI_LABEL[r.phanLoai] },
    { key: 'trangThaiHd', header: 'Trạng thái HĐ', width: 125, value: trangThaiHd,
      render: (r) => { const t = Number(gdtOf(r).tthai); const lq = relatedOf(r)?.no || t === 4 || t === 5;
        return lq ? <button type="button" className="hd-so-link" title="Xem chuỗi hoá đơn gốc → thay thế / điều chỉnh" onClick={() => setLienQuan(r.id!)}>{trangThaiHd(r)}</button> : <span className={khongDung(r) ? 'muted' : ''}>{trangThaiHd(r)}</span>; } },
    { key: 'daLap', header: 'Lập chứng từ', width: 105, value: (r) => (khongDung(r) ? 'Không lập' : r.daLap ? 'Đã lập' : 'Chưa lập'),
      render: (r) => (khongDung(r) ? <span className="muted">Không lập</span> : <span className={`badge ${r.daLap ? 'badge-ok' : 'badge-info'}`}>{r.daLap ? 'Đã lập' : 'Chưa lập'}</span>) },
    { key: 'chungTu', header: 'Chứng từ hạch toán', width: 170, hidden: true, value: (r) => [...r.receipts.map((x) => x.docNo), ...r.chungTu.map((x) => x.docNo), r.hachToan ? 'Đã đánh dấu' : ''].filter(Boolean).join(', '),
      render: (r) => <span className="hd-ct-links">
        {r.receipts.map((x) => <a key={x.id} href={`/mua-hang/chung-tu?mo=${encodeURIComponent(x.id)}`} title={`Phiếu nhập · ${dmy(x.docDate)}`}>{x.docNo || '(nháp)'}</a>)}
        {r.chungTu.map((x) => <button key={x.id} type="button" className="hd-so-link" title={`${LOAI_CHUNG_TU[x.docType] ?? x.docType} · ${dmy(x.docDate)}`} onClick={() => setXemCt(x.id)}>{x.docNo}</button>)}
        {r.hachToan && !r.receipts.length && !r.chungTu.length && <span className="muted" title={`Đánh dấu bởi ${r.hachToan.by}`}>Đã đánh dấu</span>}
      </span> },
    { key: 'chucNang', header: 'Chức năng', width: 165, ghim: 'phai', noFilter: true, value: (r) => (khongDung(r) ? 'Không hạch toán' : r.daLap ? `Đã lập ${[...r.receipts.map((x) => x.docNo), ...r.chungTu.map((x) => x.docNo)].filter(Boolean).join(', ') || '(đánh dấu)'}` : 'Chưa lập'), render: (r) => <MenuLapChungTu row={r} onViec={viec} /> },
    // Cột phụ: bật ở nút Cột.
    { key: 'buyerTaxCode', header: 'MST người mua', type: 'code', width: 130, hidden: true },
    { key: 'gdtStatus', header: 'Trên cổng thuế', width: 105, hidden: true, value: (r) => gdtStatusOf(r)?.label ?? '' },
    { key: 'state', header: 'Đối soát phiếu nhập', width: 150, hidden: true, value: (r) => STATE_LABEL[r.state][0],
      render: (r) => <span className={`badge ${STATE_LABEL[r.state][1]}`} title={r.issues.length ? r.issues.join('\n') : STATE_LABEL[r.state][2]}>{STATE_LABEL[r.state][0]}</span> },
    { key: 'unmatched', header: 'Chưa nhận diện', type: 'number', width: 90, hidden: true, render: (r) => (r.unmatched ? <span className="mh-bad">{r.unmatched}</span> : '') },
    { key: 'issues', header: 'Chỗ lệch', width: 260, hidden: true, value: (r) => r.issues.join('; ') },
    { key: 'pdfFile', header: 'PDF', width: 62, hidden: true, value: (r) => (r.pdf ? 'PDF' : r.viewHtml ? 'Bản xem' : ''), render: (r) => { const f = r.pdf ?? r.viewHtml; return f ? <button type="button" className="hd-so-link" onClick={() => setXemTep(f)}>{r.pdf ? 'PDF' : 'Xem'}</button> : ''; } },
    { key: 'xmlFile', header: 'XML', width: 62, hidden: true, value: (r) => (r.xml ? 'XML' : ''), render: (r) => (r.xml ? <button type="button" className="hd-so-link" onClick={() => setXemTep(r.xml!)}>XML</button> : '') },
    { key: 'maTraCuu', header: 'Mã tra cứu', type: 'code', width: 150, hidden: true, value: (r) => gdtOf(r).maTraCuu ?? '' },
    { key: 'lineCount', header: 'Số dòng', type: 'number', width: 70, hidden: true },
    { key: 'source', header: 'Nguồn', width: 80, hidden: true, value: (r) => SOURCE_LABEL[r.source] },
    { key: 'attachments', header: 'Tệp', type: 'number', width: 55, hidden: true },
    { key: 'createdBy', header: 'Người tạo', width: 160, hidden: true },
    { key: 'createdAt', header: 'Ngày giờ tạo', width: 140, hidden: true, value: (r) => (r.createdAt ? new Date(r.createdAt).toLocaleString('vi-VN', { hour12: false }) : '') },
    { key: 'updatedBy', header: 'Người sửa', width: 160, hidden: true },
    { key: 'updatedAt', header: 'Ngày giờ sửa', width: 140, hidden: true, value: (r) => (r.updatedAt ? new Date(r.updatedAt).toLocaleString('vi-VN', { hour12: false }) : '') },
  ];
  const chonId = chon && rows.some((r) => r.id === chon) ? chon : null;
  // [2026-12-03 08:30 PM Nguyễn Văn Thủy] MH22 — trang cuộn tự do (Chi tiết hiện đủ dòng, không cuộn trong ô nhỏ); bảng hoá đơn cao cố định
  // (mặc định ~28% màn hình, kéo thanh giữa để đổi, nhớ ở trình duyệt) — không tự tính lại chiều cao nên không giật (đóng góp)
  const [caoBang, setCaoBang] = useState<number>(() => { try { const n = Number(localStorage.getItem(KHOA_CAO_BANG)); if (n >= 120) return n; } catch { /* nuot-loi: không đọc được bộ nhớ trình duyệt → mặc định */ } return caoMacDinh(); });
  const keoVach = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const y0 = e.clientY, c0 = caoBang; let f = 0; let moi = c0;
    const toiDa = 4000; // trang cuộn tự do: kéo cao bao nhiêu cũng được
    const move = (ev: MouseEvent) => { cancelAnimationFrame(f); f = requestAnimationFrame(() => { moi = Math.min(toiDa, Math.max(120, c0 + ev.clientY - y0)); setCaoBang(moi); }); };
    const up = () => { cancelAnimationFrame(f); document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('dang-keo-doc'); try { localStorage.setItem(KHOA_CAO_BANG, String(moi)); } catch { /* nuot-loi: không lưu được → lần sau mặc định */ } };
    document.body.classList.add('dang-keo-doc');
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  };
  return (
    <>
      {!embedded && <PageHeader title="Xử lý hoá đơn đầu vào" code="MH22" helpKey="mua-hang-hoa-don-ncc"
        subtitle="Hoá đơn nhận từ cơ quan thuế và nhà cung cấp: kiểm tra hợp lệ, lập chứng từ mua hàng / mua dịch vụ bằng một nút" />}
      <div className={embedded ? 'hd-xl' : 'card hd-xl'}>
        {/* [2026-12-03 07:50 PM Nguyễn Văn Thủy] MH22 — một hàng: lọc bên trái · Thiết lập + Lấy hoá đơn bên phải; Tuỳ chọn lập chứng từ vào Thiết lập; Xuất Excel ở thanh bảng (cạnh Cột) (đóng góp) */}
        <ThanhDanhSach huongDan="mua-hang-hoa-don-ncc" thayDauTrang={!embedded} lamMoi={() => void q.refetch()} bang={nb} inDs={false}
          ky={{ from: ky?.from ?? '', to: ky?.to ?? '', onChange: (from, to) => { nhoKy({ from, to }); setKy({ from, to }); } }}
          trai={<NutBoLoc value={boLoc} onChange={setBoLoc} />}
          nutChinh={<NutMenu className="btn btn-sm btn-primary" label="Lấy hoá đơn" items={[
              // [2026-12-03 06:40 PM Nguyễn Văn Thủy] MH22 — PDF / ảnh NCC gửi email (cổng thuế chưa có): AI đọc, điền sẵn, xem lại rồi ghi; dùng chung khoá AI ở HT21 (đóng góp)
              { key: 'xml', label: 'Nhập hoá đơn điện tử (XML)', onClick: () => setXmlOpen(true), title: 'Chọn tệp XML, kèm PDF / ZIP cùng tên. Phần mềm tự đọc và tìm NCC theo MST. PDF / ảnh không có XML thì AI đọc' },
              { key: 'ai', label: 'Đọc PDF / ảnh hoá đơn (AI)', onClick: () => setDocAi([]), disabled: !scan.data?.configured, title: scan.data?.configured ? 'Hoá đơn NCC gửi qua email, cổng thuế chưa có: AI đọc và điền sẵn, bạn xem lại rồi ghi' : scan.data?.lyDo || 'Chưa bật AI ở Hệ thống › Cấu hình AI (HT21)' },
              { key: 'excel', label: 'Nhập từ Excel', onClick: () => setImportMode('excel') },
              { key: 'tay', label: 'Nhập thủ công', onClick: () => setOpen({}), tach: true },
            ]} />}
          nutRieng={<NutMenu label="Thiết lập" items={[
              { key: 'tuy-chon', label: 'Tuỳ chọn lập chứng từ', onClick: () => setTuyChon(true), title: 'Cách lập chứng từ từ hoá đơn: tài khoản, gộp dòng, thuế, thanh toán, diễn giải' },
              { key: 'nhan-dien', label: 'Bảng nhận diện mã hàng NCC', onClick: () => setAliases(true), title: 'Các cách NCC ghi tên / mã hàng mà phần mềm đã học' },
              // [2026-12-04 11:55 PM Nguyễn Văn Thủy] HD — hàng nhập theo mã tạm: đề nghị ghép mã mình → người khác duyệt (đóng góp)
              { key: 'chua-ghep', label: 'Hàng NCC chưa ghép mã', onClick: () => setChuaGhep(true), title: 'Hàng đã nhập kho theo mã tạm: đề nghị ghép vào mã mình, người khác duyệt' },
              ...(embedded ? [] : [{ key: 'mst', label: 'MST nhận hoá đơn', onClick: () => setMstNhan(true), title: 'Trang này nhận hoá đơn có MST người mua nào: nhiều công ty, chi nhánh' }]),
              { key: 'lich-su', label: 'Lịch sử nhận hoá đơn theo ngày', onClick: () => setLichSu(true) },
            ]} />} />
        {!embedded && <TheKetNoiThue rows={all} onLichSu={() => setLichSu(true)} />}
        {loc !== 'tat_ca' && <div className="row" style={{ gap: 6, margin: '4px 0', alignItems: 'center' }}><span className="badge badge-info" title={locCua.goi}>Đang lọc: {locCua.ten} ({rows.length})</span>
          <button type="button" className="btn btn-xs" onClick={() => setLoc('tat_ca')} title="Bỏ lọc, xem mọi hoá đơn trong kỳ">Bỏ lọc</button></div>}
        {bao && <div className="alert alert-warn" style={{ margin: '6px 0' }}>{bao}</div>}
        {/* [2026-12-12 Nguyễn Văn Thủy] HDTT — cảnh báo hoá đơn thay thế / điều chỉnh chưa xử lý (đóng góp) */}
        {!embedded && <CanhBaoThayThe />}
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {goiYKy && <div className="hd-goi-y-ky">Kỳ này chưa có hoá đơn. Hoá đơn mới nhất ngày <b>{dmy(ngayMoi!)}</b>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setKy(goiYKy)}>Xem tháng {ngayMoi!.slice(5, 7)}/{ngayMoi!.slice(0, 4)}</button></div>}
        {q.isLoading || ky === null ? <Loading /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="mh-xu-ly-hoa-don-3" exportName="xu-ly-hoa-don-dau-vao" maxHeight={`${caoBang}px`} rows={rows} rowKey={(r) => r.id!} columns={columns}
            onRowClick={(r) => setChon(r.id!)} onRowDoubleClick={(r) => setChiTiet(r.id!)}
            emptyText={loc === 'chua_lap' && all.length ? 'Mọi hoá đơn trong kỳ đã lập chứng từ.' : 'Chưa có hoá đơn trong kỳ — bấm Lấy hoá đơn'} />
        )}
        <div className="hd-vach-doc" role="separator" aria-orientation="horizontal" title="Kéo lên / xuống để đổi chiều cao bảng hoá đơn · bấm đúp: trả mặc định"
          onMouseDown={keoVach} onDoubleClick={() => { const n = caoMacDinh(); setCaoBang(n); try { localStorage.removeItem(KHOA_CAO_BANG); } catch { /* nuot-loi: như trên */ } }}><span /></div>
        <ChiTietDong id={chonId} />
      </div>
      {chiTiet && <ChiTietHoaDon rows={rows} all={all} id={chiTiet} onMove={setChiTiet} onClose={() => setChiTiet(null)} onViec={viec} onSua={(id) => { setChiTiet(null); setOpen({ id }); }} />}
      {chuaGhep && <HangChuaGhep onClose={() => setChuaGhep(false)} />}
      {lapMd && <LapTheoMucDich id={lapMd.id} mucDich={lapMd.md} onClose={() => setLapMd(null)} onSaved={() => void q.refetch()} onSua={(id) => { setLapMd(null); setOpen({ id }); }}
        onNhan={(r) => { setLapMd(null); setNhan(r); }} />}
      {nhan && <NhanHoaDon inv={{ id: nhan.id!, no: nhan.no, series: nhan.series, date: nhan.date, partnerCode: nhan.partnerCode, total: nhan.total }} onClose={() => setNhan(null)} onSaved={() => void q.refetch()} />}
      {lap && <LapChungTuHoaDon id={lap.id} kieu={lap.kieu} onClose={() => setLap(null)} onSaved={() => void q.refetch()} />}
      {xemCt && <XemChungTuGan id={xemCt} onClose={() => { setXemCt(null); void q.refetch(); }} />}
      {tuyChon && <TuyChonLapChungTuHop onClose={() => setTuyChon(false)} nutDongY="Lưu" />}
      {hoiMuaHang && <TuyChonLapChungTuHop onClose={() => setHoiMuaHang(null)} nutDongY="Đồng ý, lập chứng từ" onDone={() => { const id = hoiMuaHang; setHoiMuaHang(null); navigate(`/mua-hang/chung-tu?tu-hoa-don=${id}`); }} />}
      {lichSu && <LichSuNhanHoaDon rows={all} from={from} to={to} onClose={() => setLichSu(false)} />}
      {open && <HoaDonModal id={open.id} partnerCode={pc} lockPartner={embedded} onClose={() => setOpen(null)} onSaved={() => void q.refetch()} onMoHoaDon={(id) => { setOpen(null); setChiTiet(id); }} />}
      {importMode && <NhapHoaDon mode={importMode} partnerCode={pc} lockPartner={embedded} onClose={() => setImportMode(null)} onDone={() => void q.refetch()} />}
      {lienQuan && <HoaDonLienQuan id={lienQuan} onOpen={(id) => { setLienQuan(null); setChiTiet(id); }} onClose={() => setLienQuan(null)} />}
      {xemTep && <XemTep file={xemTep as unknown as Attachment} onClose={() => setXemTep(null)} />}
      {xmlOpen && <NhapXmlHoaDon aiDung={Boolean(scan.data?.configured)} onDocAi={(files) => { setXmlOpen(false); setDocAi(files); }} onClose={() => setXmlOpen(false)} onDone={() => { void q.refetch(); void moiNhat.refetch(); }} />}
      {docAi && <DocHoaDonAi tepBanDau={docAi} onClose={() => setDocAi(null)} onDone={() => { void q.refetch(); void moiNhat.refetch(); }} onMoHoaDon={(id) => { setDocAi(null); setChiTiet(id); }} />}
      {aliases && <BangNhanDien partnerCode={pc} onClose={() => setAliases(false)} />}
      {mstNhan && <MstNhanHoaDon onClose={() => setMstNhan(false)} />}
    </>
  );
}

/** Khung chi tiết dưới lưới: dòng hàng của hoá đơn đang chọn (bấm một dòng). */
// [2026-12-05 02:00 AM Nguyễn Văn Thủy] MH22 — lúc mở bảng cao vừa (~28% màn hình, tối thiểu 220px ≈ 7 dòng) để thấy luôn Chi tiết, không phải cuộn; đổi khoá để bỏ độ cao đã kéo to trước đây (đóng góp)
const KHOA_CAO_BANG = 'ketoan.mh22.cao-bang-2';
const caoMacDinh = () => Math.max(220, Math.round(window.innerHeight * 0.28));
function ChiTietDong({ id }: { id: string | null }) {
  const q = useQuery({ queryKey: ['mua-hang', 'invoice', id], enabled: Boolean(id), queryFn: () => invoiceApi.get(id!) });
  const ls = q.data?.invoice.lines ?? [];
  const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 });
  return (
    <div className="hd-chi-tiet-duoi">
      <div className="hd-chi-tiet-tieu-de">Chi tiết <span className="muted">· hoá đơn {q.data ? invoiceNoShown(q.data.invoice.no) : ''} · {ls.length} dòng</span></div>
      {!id ? <div className="muted hd-chi-tiet-trong">Chọn một hoá đơn ở bảng trên để xem dòng hàng.</div> : q.isLoading ? <Loading /> : (
        <div className="hd-chi-tiet-cuon">
          {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <BangNho rows={ls} rowKey={(l) => String(l.lineNo)} emptyText="Hoá đơn không có chi tiết dòng." columns={[
            { key: 'lineNo', header: '#' },
            { key: 'sku', header: 'Mã hàng', className: 'mono', value: (l) => l.sku || l.nccSku || '', render: (l) => (l.sku ? <b>{l.sku}</b> : <span className="muted" title="Chưa nhận diện mã bên mình">{l.nccSku || '—'}</span>) },
            { key: 'nccName', header: 'Tên hàng', render: (l) => <>{l.nccName}{l.isGift && <span className="badge badge-info" style={{ marginLeft: 4 }}>Tặng</span>}</> },
            { key: 'nccUnit', header: 'ĐVT' },
            { key: 'qty', header: 'Số lượng', className: 'num', render: (l) => so(l.qty) },
            { key: 'price', header: 'Đơn giá', className: 'num', value: (l) => (l.isGift ? 0 : l.price), render: (l) => (l.isGift ? '0' : so(l.price)) },
            { key: 'amount', header: 'Thành tiền', className: 'num', render: (l) => vnd(l.amount) },
            { key: 'discountAmount', header: 'Chiết khấu', className: 'num', render: (l) => (l.discountAmount ? vnd(l.discountAmount) : '') },
            { key: 'taxRate', header: '% thuế', className: 'num', render: (l) => nhanThue(l.taxRate, l.kkknt) },
            { key: 'taxAmount', header: 'Tiền thuế', className: 'num', render: (l) => vnd(l.taxAmount) },
          ]} />
        </div>
      )}
    </div>
  );
}

/** Bảng nhận diện mã: NCC ghi (mã / tên / ĐVT) → mã + ĐVT bên mình, số lần gặp, ai dạy, lúc nào. Xoá = quên cách ghi đó. */
function BangNhanDien({ partnerCode, onClose }: { partnerCode: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['mua-hang', 'invoice-aliases', partnerCode], queryFn: () => invoiceApi.aliases(partnerCode || undefined) });
  const [err, setErr] = useState('');
  const del = async (id: string, label: string) => {
    if (!window.confirm(`Quên cách ghi "${label}"? Lần sau gặp lại phải chọn mã lại.`)) return;
    try { await api.delete(`/api/v1/purchase/invoice-aliases/${id}`); await q.refetch(); } catch (e) { setErr(errorText(e)); }
  };
  void del;
  return (
    <Modal wide title={`Bảng nhận diện mã hàng NCC${partnerCode ? ` — ${partnerCode}` : ''}`} onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full">
      <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Mỗi dòng là một cách NCC ghi trên hoá đơn mà phần mềm đã học (khi bạn chọn mã cho dòng hoá đơn). Hoá đơn sau ghi y như vậy thì tự nhận đúng mã. NCC đổi tên hàng: chọn mã một lần là phần mềm nhớ thêm cách ghi mới.</div>
      {err && <div className="alert alert-bad">{err}</div>}
      {q.isLoading ? <Loading /> : (
        <>
        {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
        <BangNho rows={q.data ?? []} rowKey={(a) => String(a.id)} emptyText={!q.isLoading ? 'Chưa học cách ghi nào — chọn mã cho dòng hoá đơn chưa nhận diện rồi Ghi.' : ''} columns={[
          ...(partnerCode ? [] : [{ key: 'partnerCode', header: 'NCC', className: 'mono' }]),
          { key: 'nccSku', header: 'Mã nhà cung cấp', className: 'mono' },
          { key: 'nccName', header: 'Tên NCC ghi' },
          { key: 'nccUnit', header: 'ĐVT NCC' },
          { key: 'sku', header: '→ Mã bên mình', className: 'mono', render: (a) => <b>{a.sku}</b> },
          { key: 'productName', header: 'Tên hàng' },
          { key: 'unit', header: 'ĐVT' },
          { key: 'hits', header: 'Số lần gặp', className: 'num' },
          { key: 'source', header: 'Nguồn', value: (a) => (a.source === 'ai' ? 'AI' : a.source === 'auto' ? 'Tự động' : 'Chọn tay') },
          { key: 'updatedBy', header: 'Người dạy', value: (a) => a.updatedBy || a.createdBy },
          { key: 'lastSeenAt', header: 'Lần gặp gần nhất', value: (a) => (a.lastSeenAt ? new Date(a.lastSeenAt).toLocaleString('vi-VN', { hour12: false }) : '') },
        ]} />
        </>
      )}
      </div>
    </Modal>
  );
}
