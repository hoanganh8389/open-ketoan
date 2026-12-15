// [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — chi tiết hoá đơn đầu vào hai cột: bản thể hiện bên trái, kết quả kiểm tra + hàng hoá bên phải, ‹ › chuyển hoá đơn (đóng góp)
/**
 * CHI TIẾT HOÁ ĐƠN ĐẦU VÀO (docs/nghiep-vu/35-xu-ly-hoa-don-dau-vao.md § B).
 *   Trái   bản thể hiện: PDF / bản xem cổng thuế; chưa có → Tải lên + mã / trang tra cứu
 *   Phải   thẻ Kết quả kiểm tra (✓ đạt · ⚠ cần xem · ✗ lỗi · – chưa kiểm) · Hàng hoá (bảng dùng chung, ẩn / hiện cột) · Đối soát phiếu nhập (khi có phiếu) · Tệp
 *   Vạch giữa kéo được: giãn / thu khung bản thể hiện, thu hết còn dải mỏng (nhớ theo máy). Nhận diện mã làm ở bước lập chứng từ, không nhấn ở đây.
 *   Chân   ‹ › hoá đơn trước / sau theo danh sách đang lọc · Sửa · Đóng · Lập chứng từ ▾
 * Sửa hoá đơn / chọn mã hàng vẫn dùng hộp cũ (HoaDonModal) — mở bằng nút Sửa.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Minus, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { DataGrid, type Column } from '@/components/DataGrid';
import { GDT_STATUS, invoiceLabel, RECONCILE_LABEL, nhanThue } from '@bizcity/mua-hang-domain';
import { Loading } from '@/components/ui';
import { errorText } from '@/lib/api';
import { purchaseApi, vnd, type Attachment } from '../du-lieu';
import { dmy } from '../chung';
import { TepDinhKem } from '../dinh-kem/TepDinhKem';
import { KIEM_LABEL, PHAN_LOAI_LABEL, invoiceApi, type InvoiceFileRef, type InvoiceRow, type KetQuaKiem } from './api';
import { MenuLapChungTu, type ViecHoaDon } from './MenuLapChungTu';
import { quanHeVoi, useHoaDonLienQuan } from './HoaDonLienQuan';
import { BanTheHienTheoId } from './KhungHoaDonGoc';
import { MauMacDinh } from './MauMacDinh';
import { BangNho } from '@/components/khung';

const ICON: Record<KetQuaKiem, ReactNode> = {
  dat: <Check size={14} className="kq-dat" />, loi: <X size={14} className="kq-loi" />, canh_bao: <AlertTriangle size={14} className="kq-canh-bao" />, chua_kiem: <Minus size={14} className="kq-chua" />,
};
const CHU_KQ: Record<KetQuaKiem, string> = { dat: 'Đạt', loi: 'Lỗi', canh_bao: 'Cần xem', chua_kiem: 'Chưa kiểm' };

/** Bản thể hiện nhúng trong cột trái. */
function BanTheHien({ row }: { row: InvoiceRow }) {
  const f: InvoiceFileRef | undefined = row.pdf ?? row.viewHtml;
  const [v, setV] = useState<{ url?: string; html?: string; err?: string } | null>(null);
  useEffect(() => {
    let url = '';
    let huy = false;
    setV(null);
    if (!f) return;
    void (async () => {
      try {
        const blob = await purchaseApi.attachmentBlob(f as unknown as Attachment);
        if (huy) return;
        if (f.fileName.toLowerCase().endsWith('.pdf') || f.mime.includes('pdf')) { url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' })); setV({ url: `${url}#navpanes=0&view=FitH` }); /* ẩn dải ảnh trang nhỏ, vừa chiều ngang */ }
        else setV({ html: await blob.text() });
      } catch (e) { if (!huy) setV({ err: errorText(e) }); }
    })();
    return () => { huy = true; if (url) URL.revokeObjectURL(url); };
  }, [f?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const gdt = (row.data?.gdt ?? {}) as { maTraCuu?: string; linkTraCuu?: string };
  if (!f) return (
    <div className="hd-ct-trong">
      <div style={{ fontWeight: 600 }}>Chưa có bản thể hiện hoá đơn</div>
      <div className="muted">Đính kèm PDF ở thẻ Tệp đính kèm, hoặc tra cứu trực tiếp ở trang của nhà cung cấp hoá đơn.</div>
      {(gdt.maTraCuu || gdt.linkTraCuu) && <div className="hd-ct-tra-cuu">
        {gdt.linkTraCuu && /^https?:\/\//i.test(gdt.linkTraCuu) && <div>Trang tra cứu: <a href={gdt.linkTraCuu} target="_blank" rel="noopener noreferrer">{gdt.linkTraCuu}</a></div>}
        {gdt.maTraCuu && <div>Mã tra cứu: <b className="mono">{gdt.maTraCuu}</b> <button type="button" className="btn btn-xs" onClick={() => void navigator.clipboard?.writeText(gdt.maTraCuu!)}>Chép</button></div>}
      </div>}
    </div>
  );
  if (!v) return <div className="hd-ct-trong"><Loading /></div>;
  if (v.err) return <div className="hd-ct-trong"><div className="alert alert-bad">{v.err}</div></div>;
  return v.url ? <iframe className="hd-ct-khung" title="Bản thể hiện hoá đơn" src={v.url} /> : <iframe className="hd-ct-khung" title="Bản thể hiện hoá đơn" sandbox="" srcDoc={v.html} style={{ background: '#fff' }} />;
}

type The = 'kiem' | 'hang' | 'doi-soat' | 'tep';
type DongHd = NonNullable<Awaited<ReturnType<typeof invoiceApi.get>>>['invoice']['lines'][number];

// [2026-12-04 05:00 PM Nguyễn Văn Thủy] MH22 — dòng hàng của hoá đơn: bảng dùng chung (cuộn ngang ngay đáy khung, nút Cột ẩn / hiện) (đóng góp)
const COT_DONG: Column<DongHd>[] = [
  { key: 'lineNo', header: '#', type: 'number', width: 44 },
  { key: 'nccSku', header: 'Mã nhà cung cấp', type: 'code', width: 100, hidden: true },
  { key: 'nccName', header: 'Tên hàng', width: 300, render: (l) => <>{l.nccName}{l.isGift && <span className="badge badge-info" style={{ marginLeft: 4 }}>Tặng</span>}</> },
  { key: 'nccUnit', header: 'ĐVT', width: 70 },
  { key: 'qty', header: 'Số lượng', type: 'qty', width: 90 },
  { key: 'price', header: 'Đơn giá', type: 'price', width: 110 },
  { key: 'amount', header: 'Thành tiền', type: 'money', width: 120, sum: true },
  { key: 'discountAmount', header: 'Chiết khấu', type: 'money', width: 100, hidden: true },
  { key: 'taxRate', header: '% thuế', width: 70, value: (l) => nhanThue(l.taxRate, l.kkknt) },
  { key: 'taxAmount', header: 'Tiền thuế', type: 'money', width: 110, sum: true },
  { key: 'sku', header: 'Mã bên mình', type: 'code', width: 110, hidden: true },
];
const KHOA_TRAI = 'ketoan.mh22.ct.trai2'; // đổi khoá: mặc định mới 40/60, bỏ độ rộng đã lưu theo kiểu chia đôi cũ

export function ChiTietHoaDon({ rows, all, id, onMove, onClose, onViec, onSua }: {
  rows: InvoiceRow[]; /** Mọi hoá đơn đã tải (không lọc) — mở hoá đơn liên quan nằm ngoài bộ lọc đang chọn. */ all?: InvoiceRow[];
  id: string; onMove: (id: string) => void; onClose: () => void; onViec: (v: ViecHoaDon, row: InvoiceRow, mucDich?: string) => void; onSua: (id: string) => void;
}) {
  const i = rows.findIndex((r) => r.id === id);
  const q = useQuery({ queryKey: ['mua-hang', 'invoice', id], queryFn: () => invoiceApi.get(id) });
  // [2026-12-04 04:20 PM Nguyễn Văn Thủy] MH22 — hoá đơn ngoài danh sách đang lọc (mở từ hoá đơn liên quan) vẫn hiện: tìm trong mọi hoá đơn đã tải, không có thì dựng từ chi tiết máy chủ (đóng góp)
  const row: InvoiceRow | undefined = rows[i] ?? all?.find((r) => r.id === id) ?? (q.data ? (() => {
    const v = q.data; const { lines, ...head } = v.invoice;
    const hachToan = ((head.data ?? {}) as { hachToan?: InvoiceRow['hachToan'] }).hachToan ?? null;
    return { ...head, lineCount: lines.length, unmatched: lines.filter((l) => !l.sku).length, receipts: v.receipts, state: 'chua_co_phieu', issues: [], attachments: 0,
      kiemTra: v.kiemTra.trangThai, loiKiem: v.kiemTra.loi, phanLoai: v.phanLoai.phanLoai, chungTu: v.chungTu, hachToan, daLap: v.receipts.length > 0 || v.chungTu.length > 0 || Boolean(hachToan) } as InvoiceRow;
  })() : undefined);
  const lq = useHoaDonLienQuan(id);
  // Tệp của hoá đơn: có PDF người bán / bản xem cổng thuế không (cho hai thẻ mẫu).
  const att = useQuery({ queryKey: ['mua-hang', 'att', 'invoice', id], queryFn: () => purchaseApi.attachments('invoice', id) });
  const tepHd = att.data?.files ?? [];
  const coPdf = tepHd.some((x) => x.fileName.toLowerCase().endsWith('.pdf') || x.mime.includes('pdf'));
  const coHtml = tepHd.some((x) => /\.html?$/i.test(x.fileName));
  // [2026-12-03 05:50 PM Nguyễn Văn Thủy] MH22 — có XML gốc (đã ký số) mà chưa có bản xem của cổng thuế: dựng bản xem từ chính XML,
  // như cổng thuế dựng từ XML; chỉ khi không có cả PDF lẫn XML mới là bản tạm có cảnh báo (đóng góp)
  const coXml = tepHd.some((x) => /\.xml$/i.test(x.fileName));
  const coThue = coHtml || coXml;
  const [chonXem, setLoaiXem] = useState<'pdf' | 'html'>('pdf');
  const loaiXem: 'pdf' | 'html' = chonXem === 'pdf' ? (coPdf || !coThue ? 'pdf' : 'html') : (coThue || !coPdf ? 'html' : 'pdf');
  const lienQuan = (lq.data?.nodes ?? []).filter((n) => n.id !== id);
  const [the, setThe] = useState<The>('kiem');
  // Khung bản thể hiện: kéo vạch giữa để giãn / thu; 0 = thu gọn còn dải mỏng. Nhớ theo máy.
  const [trai, setTrai] = useState<number>(() => { try { const n = Number(localStorage.getItem(KHOA_TRAI)); return Number.isFinite(n) && localStorage.getItem(KHOA_TRAI) !== null ? n : -1; } catch { return -1; } }); // nuot-loi: không đọc được bộ nhớ trình duyệt thì chia đôi
  const than = useRef<HTMLDivElement>(null);
  const keo = useRef<{ x: number; w: number } | null>(null);
  const luuTrai = (n: number) => { setTrai(n); try { localStorage.setItem(KHOA_TRAI, String(n)); } catch { /* nuot-loi: không lưu được độ rộng thì lần sau chia đôi lại */ } };
  useEffect(() => {
    // [2026-12-04 08:00 PM Nguyễn Văn Thủy] MH22 — kéo mượt: cập nhật mỗi khung hình, khung PDF không bắt chuột lúc kéo, thả dưới 200px mới thu gọn (đóng góp)
    let khung = 0;
    const move = (e: MouseEvent) => {
      if (!keo.current || !than.current) return;
      const x = e.clientX;
      cancelAnimationFrame(khung);
      khung = requestAnimationFrame(() => {
        if (!keo.current || !than.current) return;
        const max = than.current.clientWidth - 380;
        setTrai(Math.min(max, Math.max(120, keo.current.w + x - keo.current.x)));
      });
    };
    const up = () => {
      if (!keo.current) return;
      keo.current = null; cancelAnimationFrame(khung);
      document.body.style.userSelect = ''; document.body.classList.remove('dang-keo-khung');
      setTrai((w) => { const n = w > 0 && w < 200 ? 0 : w; try { localStorage.setItem(KHOA_TRAI, String(n)); } catch { /* nuot-loi: như trên */ } return n; });
    };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
  }, []);
  useEffect(() => {
    const phim = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if ((e.target as HTMLElement)?.closest?.('input,textarea,select')) return;
      if (e.key === 'ArrowLeft' && i > 0) onMove(rows[i - 1]!.id!);
      if (e.key === 'ArrowRight' && i >= 0 && i < rows.length - 1) onMove(rows[i + 1]!.id!);
    };
    document.addEventListener('keydown', phim);
    return () => document.removeEventListener('keydown', phim);
  }, [i, rows, onMove, onClose]);
  // vf-ngoai-le: trình xem hoá đơn toàn màn — chia đôi kéo giãn, phím ← / → chuyển hoá đơn, mở hoá đơn liên quan tại chỗ; Modal chung chưa có khung xem chia đôi (đề xuất kèm VFER-007) — [2026-12-14 07:35 PM Võ Hoàng] PHASE-047 S047-15 (đóng góp)
  if (!row) return createPortal(<div className="modal-mask hd-ct-mask" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div className="modal" style={{ padding: 24 }}>{q.isError ? <div className="alert alert-bad">{errorText(q.error)}</div> : <Loading />}</div></div>, document.body);
  const d = q.data;
  // Nút mở một hoá đơn liên quan (thay thế / bị thay thế / điều chỉnh); hoá đơn chưa có trên phần mềm thì chỉ hiện số.
  const moHd = (n: (typeof lienQuan)[number], kem = true) => (n.id
    ? <button key={n.id} type="button" className="hd-so-link mono" title={`${quanHeVoi(lq.data!.nodes, id, n)} — bấm để mở`} onClick={() => onMove(n.id!)}>{n.label}{kem ? ` (${quanHeVoi(lq.data!.nodes, id, n).toLowerCase()})` : ''}</button>
    : <span key={n.label} className="mono" title="Hoá đơn ghi trong XML nhưng chưa có trên phần mềm">{n.label} <span className="mh-bad">(chưa có trên phần mềm)</span></span>);
  const thayBang = lienQuan.filter((n) => n.choNut === id);
  const inv = d?.invoice;
  const tthai = Number(((row.data?.gdt ?? {}) as { tthai?: number }).tthai);
  const kt = d?.kiemTra;
  const nhanKt = KIEM_LABEL[kt?.trangThai ?? row.kiemTra];
  return createPortal(
    <div className="modal-mask hd-ct-mask" onMouseDown={(e) => e.target === e.currentTarget && onClose()} /* vf-ngoai-le: trình xem hoá đơn toàn màn — chia đôi kéo giãn, phím ← / → chuyển hoá đơn, mở hoá đơn liên quan tại chỗ; Modal chung chưa có khung xem chia đôi (đề xuất kèm VFER-007) — [2026-12-14 07:35 PM Võ Hoàng] PHASE-047 S047-15 (đóng góp) */>
      <div className="modal hd-ct" role="dialog" aria-modal="true" aria-label="Chi tiết hoá đơn đầu vào">
        <div className="modal-head">
          <b>Chi tiết hoá đơn đầu vào</b>
          <span className="hd-ct-so">{invoiceLabel(row)} · {dmy(row.date)}</span>
          <span className={`badge ${nhanKt[1]}`}>{nhanKt[0]}</span>
          {Number.isFinite(tthai) && GDT_STATUS[tthai] && <span className={`badge ${GDT_STATUS[tthai]!.warn ? 'badge-warn' : 'badge-gray'}`}>{GDT_STATUS[tthai]!.label}</span>}
          <span className={`badge ${row.daLap ? 'badge-ok' : 'badge-info'}`}>{row.daLap ? 'Đã lập chứng từ' : 'Chưa lập chứng từ'}</span>
          {lienQuan.length > 0 && <span className="hd-ct-lq">Liên quan: {lienQuan.map((n) => moHd(n))}</span>}
          <button type="button" className="modal-x" onClick={onClose} aria-label="Đóng">✕</button>
        </div>
        <div className="hd-ct-than" ref={than} style={{ gridTemplateColumns: trai === 0 ? '30px 6px minmax(0, 1fr)' : trai > 0 ? `${trai}px 6px minmax(0, 1fr)` : 'minmax(0, 2fr) 6px minmax(0, 3fr)' }}>
          {trai === 0
            ? <button type="button" className="hd-ct-mo-trai" title="Hiện lại bản thể hiện hoá đơn" onClick={() => luuTrai(Math.round((than.current?.clientWidth ?? 1200) * 0.4))}><PanelLeftOpen size={16} /><span>Bản hoá đơn</span></button>
            : <div className="hd-ct-trai">
              {/* [2026-12-04 06:40 PM Nguyễn Văn Thủy] MH22 — bỏ chọn mẫu: hiện thẳng bản có sẵn (PDF → bản xem cổng thuế); chỉ khi không có bản nào mới tự dựng từ dữ liệu (đóng góp) */}
              {/* [2026-12-04 08:00 PM Nguyễn Văn Thủy] MH22 — hai thẻ: Mẫu người bán (PDF, mở trước) · Mẫu cơ quan thuế (bản xem cổng thuế); thiếu bản nào thẻ đó mờ; không có cả hai mới hiện bản tạm (đóng góp) */}
              {(coPdf || coThue) && <div className="hd-ct-mau" role="tablist">
                <button type="button" role="tab" aria-selected={loaiXem === 'pdf'} className={loaiXem === 'pdf' ? 'dang' : ''} disabled={!coPdf} title={coPdf ? 'Bản gốc bên bán phát hành (PDF, có chữ ký số)' : 'Hoá đơn chưa có PDF của người bán'} onClick={() => setLoaiXem('pdf')}>Mẫu người bán</button>
                <button type="button" role="tab" aria-selected={loaiXem === 'html'} className={loaiXem === 'html' ? 'dang' : ''} disabled={!coThue} title={coHtml ? 'Bản xem hoá đơn trên cổng của cơ quan thuế' : coXml ? 'Bản xem dựng từ tệp XML gốc (có chữ ký số)' : 'Chưa có XML / bản xem của cổng thuế'} onClick={() => setLoaiXem('html')}>Mẫu cơ quan thuế</button>
              </div>}
              <div className="hd-ct-mau-than">
                {att.isLoading ? <div className="hd-ct-trong"><Loading /></div>
                  : (loaiXem === 'pdf' && coPdf) || (loaiXem === 'html' && coHtml) ? <BanTheHienTheoId key={`${id}-${loaiXem}`} id={id} loai={loaiXem} />
                    : inv ? <MauMacDinh inv={inv} tuXml={coXml} lienQuan={lienQuan.length ? <>{lienQuan.map((n) => moHd(n, false))}</> : undefined} /> : <div className="hd-ct-trong"><Loading /></div>}
              </div>
              <button type="button" className="hd-ct-thu-trai" title="Thu gọn bản hoá đơn — dành chỗ cho phần thông tin" onClick={() => luuTrai(0)}><PanelLeftClose size={15} /></button></div>}
          <div className="hd-ct-vach" title="Kéo để giãn / thu khung bản hoá đơn" onMouseDown={(e) => { const w = than.current?.querySelector('.hd-ct-trai, .hd-ct-mo-trai')?.getBoundingClientRect().width ?? 0; keo.current = { x: e.clientX, w }; document.body.style.userSelect = 'none'; document.body.classList.add('dang-keo-khung'); e.preventDefault(); }}
            onDoubleClick={() => luuTrai(-1)} />
          <div className="hd-ct-phai">
            <div className="hd-ct-dau">
              <div className="hd-ct-ncc">{row.sellerName || row.partnerCode}</div>
              <div className="muted">MST {row.sellerTaxCode} · Mã NCC <span className="mono">{row.partnerCode}</span> · {PHAN_LOAI_LABEL[row.phanLoai]}</div>
              <div className="hd-ct-tien">
                <span><span className="muted">Tiền hàng</span><b>{vnd(row.totalBeforeTax)}</b></span>
                <span><span className="muted">Thuế GTGT</span><b>{vnd(row.totalTax)}</b></span>
                <span><span className="muted">Tổng thanh toán</span><b className="hd-ct-tong">{vnd(row.total)}</b></span>
              </div>
            </div>
            {tthai === 4 && <div className="alert alert-warn">Hoá đơn đã bị thay thế trên cổng thuế — chỉ lưu để theo dõi, lập chứng từ từ hoá đơn thay thế{thayBang.length ? <>: {thayBang.map((n) => moHd(n, false))}</> : '.'}</div>}
            {tthai === 5 && thayBang.length > 0 && <div className="alert alert-warn">Hoá đơn đã bị điều chỉnh — xem hoá đơn điều chỉnh: {thayBang.map((n) => moHd(n, false))}</div>}
            {tthai === 6 && <div className="alert alert-warn">Hoá đơn đã bị huỷ trên cổng thuế — không dùng để hạch toán.</div>}
            <div className="tabs hd-ct-tabs">
              <button type="button" className={`tab ${the === 'kiem' ? 'active' : ''}`} onClick={() => setThe('kiem')}>Kết quả kiểm tra</button>
              <button type="button" className={`tab ${the === 'hang' ? 'active' : ''}`} onClick={() => setThe('hang')}>Hàng hoá ({row.lineCount})</button>
              {(d?.receipts.length ?? row.receipts.length) > 0 && <button type="button" className={`tab ${the === 'doi-soat' ? 'active' : ''}`} onClick={() => setThe('doi-soat')}>Đối soát phiếu nhập</button>}
              <button type="button" className={`tab ${the === 'tep' ? 'active' : ''}`} onClick={() => setThe('tep')}>Tệp ({row.attachments})</button>
            </div>
            <div className={`hd-ct-noi-dung${the === 'hang' ? ' co-luoi' : ''}`}>
              {q.isLoading ? <Loading /> : q.isError ? <div className="alert alert-bad">{errorText(q.error)}</div> : <>
                {the === 'kiem' && kt && (
                  <div className="kq-luoi">
                    {kt.nhom.map((n) => (
                      <div key={n.nhom} className={`kq-the kq-the-${n.kq}`}>
                        <div className="kq-tieu-de">{ICON[n.kq]} {n.nhom}<span className="muted" style={{ marginLeft: 'auto', fontSize: 11.5 }}>{CHU_KQ[n.kq]}</span></div>
                        {n.muc.map((m) => (
                          <div key={m.muc} className="kq-muc" title={m.kq === 'chua_kiem' ? 'Phần mềm chưa có dữ liệu để kiểm mục này' : undefined}>
                            {ICON[m.kq]}<span>{m.muc}{m.ghiChu ? <span className="muted"> — {m.ghiChu}</span> : null}</span>
                          </div>
                        ))}
                      </div>
                    ))}
                    {(lienQuan.length > 0 || Boolean(row.data?.related)) && <div className="kq-the">
                      <div className="kq-tieu-de">Hoá đơn liên quan</div>
                      {lienQuan.length ? lienQuan.map((n) => <div key={n.id ?? n.label} className="kq-muc"><span>{quanHeVoi(lq.data!.nodes, id, n)}: {moHd(n, false)}{n.date ? <span className="muted"> · {dmy(n.date)}</span> : null}</span></div>)
                        : <div className="kq-muc"><span>{tthai === 3 ? 'Điều chỉnh cho' : 'Thay thế cho'} hoá đơn {(() => { const x = row.data.related as { form?: string; series?: string; no?: string }; return `${x.form ? `mẫu ${x.form} ` : ''}${x.series ? `ký hiệu ${x.series} ` : ''}số ${x.no ?? ''}`; })()}</span></div>}
                    </div>}
                  </div>
                )}
                {the === 'hang' && inv && <DataGrid storageKey="mh22-ct-dong-1" exportName={`hoa-don-${invoiceLabel(row)}`} rows={inv.lines} rowKey={(l) => String(l.lineNo)} columns={COT_DONG} maxHeight="none" compact={false} />}
                {the === 'doi-soat' && d && (!d.receipts.length ? <div className="muted" style={{ padding: 8 }}>Chưa có phiếu nhập nào ghi số hoá đơn này. Hàng hoá thì bấm Lập chứng từ mua hàng; dịch vụ thì không cần phiếu nhập.</div> : d.reconcile && <>
                  <div className={`alert ${d.reconcile.ok ? 'alert-ok' : 'alert-warn'}`}>{d.reconcile.ok ? 'Khớp từng dòng: số lượng, giá chưa thuế, thuế suất, tổng tiền.' : <>Lệch:<ul style={{ margin: '4px 0 0 18px' }}>{d.reconcile.issues.map((x, k) => <li key={k}>{x}</li>)}</ul></>}</div>
                  {/* // [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
                  <BangNho rows={d.reconcile.rows} rowKey={(r) => r.sku} columns={[
                    { key: 'sku', header: 'Mã', className: 'mono' },
                    { key: 'name', header: 'Tên hàng' },
                    { key: 'invQty', header: 'SL HĐ', className: 'num', render: (r) => r.invQty ?? '' },
                    { key: 'rcptQty', header: 'SL phiếu', className: 'num', render: (r) => r.rcptQty ?? '' },
                    { key: 'invPrice', header: 'Giá HĐ', className: 'num', render: (r) => r.invPrice ?? '' },
                    { key: 'rcptPrice', header: 'Giá phiếu', className: 'num', render: (r) => r.rcptPrice ?? '' },
                    { key: 'states', header: 'Tình trạng', value: (r) => r.states.map((s) => RECONCILE_LABEL[s]).join(', '), render: (r) => r.states.map((s) => <span key={s} className={`badge ${s === 'khop' ? 'badge-ok' : 'badge-warn'}`} style={{ marginRight: 4 }}>{RECONCILE_LABEL[s]}</span>) },
                  ]} />
                </>)}
                {the === 'tep' && <TepDinhKem ownerType="invoice" ownerId={row.id!} defaultKind="hoa_don" />}
              </>}
            </div>
          </div>
        </div>
        <div className="modal-foot hd-ct-chan">
          <button type="button" className="btn btn-sm" disabled={i <= 0} title="Hoá đơn trước (phím ←)" onClick={() => onMove(rows[i - 1]!.id!)}><ChevronLeft size={15} /></button>
          <span className="muted" style={{ fontSize: 12.5 }}>{i >= 0 ? `${i + 1} / ${rows.length}` : 'ngoài danh sách đang lọc'}</span>
          <button type="button" className="btn btn-sm" disabled={i < 0 || i >= rows.length - 1} title="Hoá đơn sau (phím →)" onClick={() => onMove(rows[i + 1]!.id!)}><ChevronRight size={15} /></button>
          <span style={{ flex: 1 }} />
          {row.status !== 'cancelled' && tthai !== 4 && tthai !== 6 && <button type="button" className="btn" onClick={() => onSua(row.id!)} title="Sửa hoá đơn; dòng chưa nhận diện thì ghép mã">Sửa</button>}
          <button type="button" className="btn" onClick={onClose}>Đóng</button>
          {(tthai === 4 || tthai === 6) && thayBang.some((n) => n.id)
            ? <button type="button" className="btn btn-primary" onClick={() => onMove(thayBang.find((n) => n.id)!.id!)}>Mở hoá đơn thay thế {thayBang.find((n) => n.id)!.label}</button>
            : <MenuLapChungTu row={row} onViec={onViec} primary />}
        </div>
      </div>
    </div>,
    document.body,
  );
}
