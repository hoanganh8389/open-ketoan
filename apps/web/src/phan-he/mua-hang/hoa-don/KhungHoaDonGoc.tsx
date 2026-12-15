// [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — khung HOÁ ĐƠN GỐC nằm cạnh phiếu khi hạch toán (phiếu nhập, chứng từ mua dịch vụ / phiếu chi / UNC lập từ hoá đơn) để đối chiếu (đóng góp)
/**
 * KHUNG HOÁ ĐƠN GỐC: ngăn dính mép trái màn hình, hai thẻ
 *   Bản thể hiện  PDF / bản xem cổng thuế của hoá đơn (tệp đính kèm của hoá đơn ở MH22)
 *   Dòng hàng     tên / ĐVT / SL / đơn giá / thành tiền / thuế theo hoá đơn + mã bên mình đã nhận diện
 * Kéo mép phải để giãn / thu; bấm "Thu gọn" còn một dải mỏng. Không sửa gì — chỉ để nhìn đối chiếu.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { FileText, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { invoiceLabel, nhanThue } from '@bizcity/mua-hang-domain';
import { Loading } from '@/components/ui';
import { errorText } from '@/lib/api';
import { purchaseApi, vnd, type Attachment } from '../du-lieu';
import { dmy } from '../chung';
import { invoiceApi } from './api';
import { MauMacDinh } from './MauMacDinh';
import './xu-ly-hoa-don.css';
import { BangNho } from '@/components/khung';

/** Bản thể hiện của hoá đơn (PDF trước, không có thì bản xem HTML của cổng thuế). */
export function BanTheHienTheoId({ id, khiTrong, loai = 'pdf' }: { id: string; /** Hiện thay khi hoá đơn không có bản PDF / bản xem (vd mẫu dựng từ dữ liệu). */ khiTrong?: ReactNode; /** Bản muốn xem trước: PDF người bán hay bản xem cổng thuế; thiếu thì lấy bản còn lại. */ loai?: 'pdf' | 'html' }) {
  const att = useQuery({ queryKey: ['mua-hang', 'att', 'invoice', id], queryFn: () => purchaseApi.attachments('invoice', id) });
  const files = att.data?.files ?? [];
  const pdf = files.find((x) => x.fileName.toLowerCase().endsWith('.pdf') || x.mime.includes('pdf'));
  const html = files.find((x) => /\.html?$/i.test(x.fileName));
  const f = loai === 'html' ? html ?? pdf : pdf ?? html;
  const [v, setV] = useState<{ url?: string; html?: string; err?: string } | null>(null);
  useEffect(() => {
    let url = '';
    let huy = false;
    setV(null);
    if (!f) return;
    void (async () => {
      try {
        const blob = await purchaseApi.attachmentBlob(f as Attachment);
        if (huy) return;
        if (f.fileName.toLowerCase().endsWith('.pdf') || f.mime.includes('pdf')) { url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' })); setV({ url: `${url}#navpanes=0&view=FitH` }); /* ẩn dải ảnh trang nhỏ, vừa chiều ngang */ }
        else setV({ html: await blob.text() });
      } catch (e) { if (!huy) setV({ err: errorText(e) }); }
    })();
    return () => { huy = true; if (url) URL.revokeObjectURL(url); };
  }, [f?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (att.isLoading) return <div className="hd-ct-trong"><Loading /></div>;
  if (!f && khiTrong) return <>{khiTrong}</>;
  if (!f) return <div className="hd-ct-trong"><b>Chưa có bản thể hiện</b><span className="muted">Hoá đơn chưa đính kèm PDF — xem thẻ Dòng hàng, hoặc đính kèm PDF ở MH22.</span></div>;
  if (!v) return <div className="hd-ct-trong"><Loading /></div>;
  if (v.err) return <div className="hd-ct-trong"><div className="alert alert-bad">Không mở được tệp {f.fileName}: {v.err}</div></div>;
  return v.url ? <iframe className="hd-ct-khung" title="Bản thể hiện hoá đơn" src={v.url} /> : <iframe className="hd-ct-khung" title="Bản thể hiện hoá đơn" sandbox="" srcDoc={v.html} style={{ background: '#fff' }} />;
}

export function KhungHoaDonGoc({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['mua-hang', 'invoice', id], queryFn: () => invoiceApi.get(id) });
  const [the, setThe] = useState<'ban' | 'dong'>('ban');
  const [rong, setRong] = useState(() => Math.round(Math.min(760, window.innerWidth * 0.42)));
  const [gon, setGon] = useState(false);
  const keo = useRef<{ x: number; w: number } | null>(null);
  useEffect(() => {
    const move = (e: MouseEvent) => { if (keo.current) setRong(Math.max(320, Math.min(window.innerWidth - 300, keo.current.w + e.clientX - keo.current.x))); };
    const up = () => { keo.current = null; document.body.style.userSelect = ''; };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
  }, []);
  // Phiếu / hộp thoại đang mở lùi sang phải đúng bằng bề rộng khung (nhìn hoá đơn và phiếu cạnh nhau).
  useEffect(() => {
    document.body.classList.add('co-hdg');
    document.body.style.setProperty('--hdg-w', gon ? '0px' : `${rong}px`);
  }, [rong, gon]);
  useEffect(() => () => { document.body.classList.remove('co-hdg'); document.body.style.removeProperty('--hdg-w'); }, []);
  const inv = q.data?.invoice;
  const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 });
  if (gon) return createPortal(
    <button type="button" className="hdg-dai" title="Mở lại khung hoá đơn gốc" onClick={() => setGon(false)}><PanelLeftOpen size={16} /><span>Hoá đơn gốc</span></button>, document.body);
  return createPortal(
    <aside className="hdg" style={{ width: rong }} aria-label="Hoá đơn gốc">
      <div className="hdg-dau">
        <FileText size={15} />
        <div className="hdg-ten">
          <b>Hoá đơn gốc {inv ? invoiceLabel(inv) : ''}</b>
          {inv && <span className="muted">{dmy(inv.date)} · {inv.sellerName} · Tổng {vnd(inv.total)}</span>}
        </div>
        <button type="button" className="btn btn-xs btn-ghost" title="Thu gọn" onClick={() => setGon(true)}><PanelLeftClose size={15} /></button>
        <button type="button" className="btn btn-xs btn-ghost" title="Đóng khung hoá đơn gốc" onClick={onClose}><X size={15} /></button>
      </div>
      <div className="tabs hdg-tabs">
        <button type="button" className={`tab ${the === 'ban' ? 'active' : ''}`} onClick={() => setThe('ban')}>Bản thể hiện</button>
        <button type="button" className={`tab ${the === 'dong' ? 'active' : ''}`} onClick={() => setThe('dong')}>Dòng hàng ({inv?.lines.length ?? 0})</button>
      </div>
      <div className="hdg-than">
        {the === 'ban' ? <BanTheHienTheoId id={id} khiTrong={inv ? <MauMacDinh inv={inv} /> : undefined} /> : q.isLoading ? <Loading /> : q.isError ? <div className="alert alert-bad">{errorText(q.error)}</div> : (
          <div style={{ overflow: 'auto', height: '100%' }}>
            {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <BangNho rows={inv?.lines ?? []} rowKey={(l) => String(l.lineNo)} footerLabel={false} columns={[
              { key: 'lineNo', header: '#' },
              { key: 'nccName', header: 'Tên hàng (hoá đơn)', render: (l) => <>{l.nccName}{l.isGift && <span className="badge badge-info" style={{ marginLeft: 4 }}>Tặng</span>}</>, footer: () => inv && <><b>Cộng</b>{inv.totalDiscount ? <span className="muted"> · chiết khấu {vnd(inv.totalDiscount)}</span> : null}</> },
              { key: 'nccUnit', header: 'ĐVT' },
              { key: 'qty', header: 'SL', className: 'num', render: (l) => so(l.qty) },
              { key: 'price', header: 'Đơn giá', className: 'num', value: (l) => (l.isGift ? 0 : l.price), render: (l) => (l.isGift ? '0' : so(l.price)) },
              { key: 'amount', header: 'Thành tiền', className: 'num', render: (l) => vnd(l.amount), footer: () => inv && <b>{vnd(inv.totalBeforeTax)}</b> },
              { key: 'taxRate', header: 'Thuế', className: 'num', render: (l) => nhanThue(l.taxRate, l.kkknt), footer: () => inv && vnd(inv.totalTax) },
              { key: 'sku', header: 'Mã bên mình', className: 'mono', render: (l) => l.sku ?? <span className="mh-bad">chưa có</span> },
            ]} />
          </div>
        )}
      </div>
      <div className="hdg-keo" title="Kéo để giãn / thu khung" onMouseDown={(e) => { keo.current = { x: e.clientX, w: rong }; document.body.style.userSelect = 'none'; }} />
    </aside>,
    document.body,
  );
}
