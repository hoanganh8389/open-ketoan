// [2026-12-13 Nguyễn Văn Thủy] UXMH — nút Sửa hoá đơn ở thẻ Hóa đơn: tìm hoá đơn ở màn Xử lý hoá đơn đầu vào (MH22), chọn là hoá đơn gốc /
//   thay thế / điều chỉnh cho hoá đơn nào → hành trình hoá đơn tự nối, hoá đơn cuối là hoá đơn đang hạch toán; tệp đi theo từng bước (đóng góp)
import { useState } from 'react';
import type { DocInvoice } from '@bizcity/mua-hang-domain';
import { invoiceKey, invoiceLabel } from '@bizcity/mua-hang-domain';
import { NganTruot } from '@/components/NganTruot';
import { NgayInput } from '@/components/NgayInput';
import { NumInput } from '@/components/ui';
import { vnd } from '../du-lieu';
import { dmy } from '../chung';
import { hdTruoc, loaiHd } from './HanhTrinhHoaDon';
import { BangNho } from '@/components/khung';

export interface HdNcc { id?: string; no: string; series?: string | null; date: string; total?: number; receipts: { id: string; docNo?: string }[] }
type Loai = 'goc' | 'thay-the' | 'dieu-chinh';
const TEN: Record<Loai, string> = { goc: 'Hoá đơn gốc', 'thay-the': 'Hoá đơn thay thế', 'dieu-chinh': 'Hoá đơn điều chỉnh' };

export function SuaHoaDon({ invs, ncc, docId, onChon, onBo, onClose }: {
  invs: DocInvoice[];
  /** Hoá đơn của NCC đã có ở Xử lý hoá đơn đầu vào. */
  ncc: HdNcc[];
  docId: string;
  onChon: (h: DocInvoice) => void;
  onBo: (i: number) => void;
  onClose: () => void;
}) {
  // Hoá đơn cuối hành trình (chưa bị hoá đơn nào thay / điều chỉnh) — mặc định nối tiếp vào đây.
  const cuoi = [...invs].reverse().find((h) => !invs.some((x) => hdTruoc(x) === invoiceKey(h)));
  const [loai, setLoai] = useState<Loai>(invs.length ? 'thay-the' : 'goc');
  const [cho, setCho] = useState(cuoi ? invoiceKey(cuoi) : '');
  const [q, setQ] = useState('');
  const [tay, setTay] = useState<{ serial: string; no: string; date: string; total?: number }>({ serial: '', no: '', date: '' });
  const tu = q.toLowerCase().split(/\s+/).filter(Boolean);
  const daCo = (x: HdNcc) => invs.some((h) => h.no === x.no && (h.serial ?? '') === (x.series ?? ''));
  const ds = ncc.filter((x) => !daCo(x) && (!x.receipts.length || x.receipts.some((r) => r.id === docId)))
    .filter((x) => { const t = `${x.series ?? ''} ${x.no} ${x.date} ${dmy(x.date)} ${x.total ?? ''}`.toLowerCase(); return tu.every((w) => t.includes(w)); });
  const gan = (h: DocInvoice) => {
    const truoc = loai === 'goc' ? {} : loai === 'dieu-chinh' ? { adjusts: cho } : { note: `Thay thế cho ${cho}` };
    onChon({ ...h, ...truoc });
    onClose();
  };
  const canCho = loai !== 'goc' && !cho;
  return (
    <NganTruot title="Sửa hoá đơn" rong="hep" onClose={onClose}
      help="Chọn hoá đơn ở màn Xử lý hoá đơn đầu vào. Hoá đơn thay thế / điều chỉnh nối vào hành trình; hoá đơn cuối là hoá đơn đang hạch toán, ngày hạch toán của phiếu giữ nguyên."
      footer={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      {invs.length > 0 && <div className="mh-panel">
        <h4>Hành trình hoá đơn của phiếu</h4>
        {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
        <BangNho rows={invs} rowKey={(h) => invoiceKey(h)} columns={[
          { key: 'loai', header: 'Loại', value: (h) => TEN[loaiHd(h)], render: (h) => <>{TEN[loaiHd(h)]}{hdTruoc(h) ? <span className="muted"> cho {hdTruoc(h)}</span> : null}</> },
          { key: 'key', header: 'Ký hiệu · Số', className: 'mono', value: (h) => invoiceKey(h) },
          { key: 'date', header: 'Ngày', value: (h) => dmy(h.date) },
          { key: 'total', header: 'Tổng tiền', className: 'num', value: (h) => h.total ?? 0, render: (h) => (h.total ? vnd(h.total) : '') },
          { key: 'nut', header: '', noFilter: true, noSort: true, noExport: true, render: (h) => <button type="button" className="btn btn-xs" title="Bỏ hoá đơn này khỏi phiếu (ghi vào lịch sử hoá đơn)" onClick={() => onBo(invs.indexOf(h))}>×</button> },
        ]} />
      </div>}
      <div className="mh-panel">
        <h4>Thêm hoá đơn</h4>
        <div className="row" style={{ gap: 14, flexWrap: 'wrap', marginBottom: 8 }}>
          {(invs.length ? (['thay-the', 'dieu-chinh', 'goc'] as Loai[]) : (['goc'] as Loai[])).map((x) => (
            <label key={x} className="row" style={{ gap: 4 }}><input type="radio" checked={loai === x} onChange={() => setLoai(x)} />{TEN[x]}</label>))}
        </div>
        {loai !== 'goc' && <div className="field" style={{ marginBottom: 8 }}><label>Cho hoá đơn</label>
          <select className="select input" value={cho} onChange={(e) => setCho(e.target.value)}>
            {invs.map((h) => <option key={invoiceKey(h)} value={invoiceKey(h)}>{invoiceKey(h)} · {dmy(h.date)}</option>)}
          </select></div>}
        <input className="input" style={{ width: '100%' }} autoFocus placeholder="Tìm hoá đơn: ký hiệu, số, ngày, số tiền…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ marginTop: 6 }}>
        {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
        <BangNho rows={ds.slice(0, 100)} rowKey={(x) => String(x.id ?? `${x.series}-${x.no}`)} emptyText="Không có hoá đơn khớp ở Xử lý hoá đơn đầu vào (đã trừ hoá đơn gán phiếu khác) — nhập tay bên dưới." columns={[
          { key: 'no', header: 'Ký hiệu · Số', className: 'mono', value: (x) => invoiceLabel({ no: x.no, series: x.series ?? '' } as never) },
          { key: 'date', header: 'Ngày', value: (x) => dmy(x.date) },
          { key: 'total', header: 'Tổng tiền', className: 'num', value: (x) => x.total ?? 0, render: (x) => (x.total ? vnd(x.total) : '') },
          { key: 'nut', header: '', noFilter: true, noSort: true, noExport: true, render: (x) => <button type="button" className="btn btn-xs btn-primary" disabled={canCho} title={canCho ? 'Chọn hoá đơn được thay / điều chỉnh ở ô Cho hoá đơn' : `Chọn làm ${TEN[loai].toLowerCase()}`}
              onClick={() => gan({ no: x.no, ...(x.series ? { serial: x.series } : {}), date: x.date, ...(x.total ? { total: x.total } : {}), ...(x.id ? { supplierInvoiceId: x.id } : {}) })}>Chọn</button> },
        ]} />
        </div>
        <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="muted" style={{ fontSize: 12 }}>Nhập tay:</span>
          <input className="input mono" style={{ width: 90 }} placeholder="Ký hiệu" value={tay.serial} onChange={(e) => setTay({ ...tay, serial: e.target.value.trim() })} />
          <input className="input mono" style={{ width: 110 }} placeholder="Số HĐ" value={tay.no} onChange={(e) => setTay({ ...tay, no: e.target.value.trim() })} />
          <NgayInput className="input" style={{ width: 130 }} value={tay.date} onChange={(e) => setTay({ ...tay, date: e.target.value })} />
          <NumInput style={{ width: 110 }} value={tay.total} placeholder="Tổng tiền" onChange={(n) => setTay({ ...tay, total: n || undefined })} />
          <button type="button" className="btn btn-xs btn-primary" disabled={!tay.no || !tay.date || canCho} title={!tay.no || !tay.date ? 'Nhập số và ngày hoá đơn' : canCho ? 'Chọn hoá đơn được thay / điều chỉnh' : 'Thêm hoá đơn gõ tay'}
            onClick={() => gan({ no: tay.no, ...(tay.serial ? { serial: tay.serial } : {}), date: tay.date, ...(tay.total ? { total: tay.total } : {}) })}>Thêm</button>
        </div>
      </div>
    </NganTruot>
  );
}
