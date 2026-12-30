// [2026-12-17 11:00 PM Nguyễn Văn Thủy] KHO13 — chi tiết một cửa hàng: tích mặt hàng cần về đủ tồn max, xem lại rồi lập phiếu chuyển kho nháp (đóng góp)
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { errorText } from '@/lib/api';
import { today } from '@/lib/format';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Modal } from '@/components/ui';
import { BangNho } from '@/components/khung/BangNho';
import { PhanDoan } from '@/components/bieu-do/nho';
import { so } from '@/components/bieu-do/dinh-dang';
import { ckApi } from '../chuyen-kho/api';
import { MUC, THU, gioLich, type CuaHang, type Dong, type PhanTich } from './api';
import { NhanMuc, NutPhieu, ThanhTon } from './manh';

/** Số gõ kiểu Việt Nam; chỉ nhận số dương. */
const docSo = (s: string) => { const n = Number(s.replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };

export function ChiTietCuaHang({ d, shop, duocLap, onVe, onKho, onPhieu, onMoPhieu }: {
  d: PhanTich; shop: CuaHang; duocLap: boolean; onVe: () => void; onKho: (w: string) => void; onPhieu: () => void; onMoPhieu: (id: string, sua: boolean) => void;
}) {
  const [tich, setTich] = useState<Set<string>>(new Set());
  const [sua, setSua] = useState<Record<string, number>>({});
  const [xem, setXem] = useState<'thieu' | 'tat'>('thieu');
  const [duyet, setDuyet] = useState(false);
  const phieu = d.phieu.filter((p) => p.shopCode === shop.code);
  const lich = d.lich.find((l) => l.code === shop.code)?.lich;
  const thieu = d.lines.filter((l) => l.can > 0);
  const rows = [...(xem === 'thieu' ? thieu : d.lines)].sort((a, b) => MUC[a.muc].thuTu - MUC[b.muc].thuTu || Number(b.capDuoc > 0) - Number(a.capDuoc > 0) || b.can - a.can || a.sku.localeCompare(b.sku));
  const sl = (l: Dong) => sua[l.sku] ?? l.capDuoc;
  const chon = d.lines.filter((l) => tich.has(l.sku) && sl(l) > 0);
  const tongSl = chon.reduce((s, l) => s + sl(l), 0);
  const capDuoc = thieu.filter((l) => sl(l) > 0), hetCap = capDuoc.filter((l) => l.muc === 'het');
  const tichNhanh = (ds: Dong[]) => setTich(new Set(ds.map((l) => l.sku)));
  const lyDo = (ds: Dong[]) => (ds.length ? 'Chọn các mặt hàng kho xuất còn hàng' : 'Kho xuất không còn hàng để chuyển');
  const doiTich = (sku: string) => setTich((o) => { const n = new Set(o); if (n.has(sku)) n.delete(sku); else n.add(sku); return n; });
  const goSl = (sku: string, n: number) => { setSua((o) => ({ ...o, [sku]: n })); setTich((o) => { const s = new Set(o); if (n > 0) s.add(sku); else s.delete(sku); return s; }); };
  const cols: Column<Dong>[] = [
    { key: 'pick', header: '', width: 36, noFilter: true, noSort: true, noExport: true, render: (l) => <input type="checkbox" aria-label={`Chọn ${l.sku}`} checked={tich.has(l.sku)} onClick={(e) => e.stopPropagation()} onChange={() => doiTich(l.sku)} /> },
    { key: 'muc', header: 'Tình trạng', width: 104, value: (l) => MUC[l.muc].ten, render: (l) => <NhanMuc muc={l.muc} /> },
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
    { key: 'name', header: 'Tên hàng', width: 205, render: (l) => <span className="ptck-ten" title={l.name}>{l.name}</span> },
    { key: 'max', header: 'Tồn max', type: 'qty', width: 84 },
    { key: 'ton', header: 'Tồn cửa hàng', width: 112, render: (l) => <ThanhTon pt={(Math.max(0, l.ton) / l.max) * 100} chu={so(l.ton, 3)} /> },
    { key: 'dangVe', header: 'Đang về', type: 'qty', width: 80, title: 'Đã xuất chưa nhận và đề nghị đã chốt' },
    { key: 'nhap', header: 'Phiếu nháp', type: 'qty', width: 90, title: 'Đã lên phiếu chuyển kho nháp — đã trừ khỏi số cần chuyển' },
    { key: 'can', header: 'Cần chuyển', type: 'qty', width: 94, sum: true, bold: true },
    { key: 'khoTon', header: 'Kho xuất còn', type: 'qty', width: 100, title: 'Đã trừ đề nghị đã chốt và phiếu nháp', render: (l) => <span className={l.khoTon < l.can ? 'neg' : undefined}>{so(l.khoTon, 3)}</span> },
    { key: 'sl', header: 'SL chuyển', type: 'qty', width: 96, ghim: 'phai', noFilter: true, value: sl, render: (l) => <input className="input ptck-sl" inputMode="decimal" aria-label={`Số lượng chuyển ${l.sku}`} value={sl(l) ? so(sl(l), 3) : ''} onClick={(e) => e.stopPropagation()} onChange={(e) => goSl(l.sku, docSo(e.target.value))} /> },
  ];
  return (
    <>
      <div className="ptck-dau">
        <button type="button" className="btn" onClick={onVe}>← Tất cả cửa hàng</button>
        <span className="tieu-de-the">{shop.code} · {shop.name}</span>
        <span className="muted">Tồn đạt {so(shop.dat)}% max · thiếu {so(shop.thieu)}/{so(shop.soMa)} mặt hàng · cần chuyển {so(shop.can)}</span>
        <NutPhieu ds={phieu} onMo={onPhieu} />
        {lich && <span className="muted">Lịch {lich.thu.map((t) => THU[t - 1]).join(', ')}{[gioLich(lich), lich.phuTrach, lich.soXe].filter(Boolean).map((x) => ` · ${x}`).join('')}</span>}
      </div>
      <div className="card ptck-bang">
        <div className="ptck-thanh">
          <PhanDoan ds={[{ ma: 'thieu', nhan: `Đang thiếu (${thieu.length})` }, { ma: 'tat', nhan: `Tất cả (${d.lines.length})` }]} chon={xem} onChon={setXem} />
          <button type="button" className="btn" disabled={!capDuoc.length} title={lyDo(capDuoc)} onClick={() => tichNhanh(capDuoc)}>Chọn tất cả ({capDuoc.length})</button>
          <button type="button" className="btn" disabled={!hetCap.length} title={lyDo(hetCap)} onClick={() => tichNhanh(hetCap)}>Chọn hết hàng ({hetCap.length})</button>
          {tich.size > 0 && <button type="button" className="btn" onClick={() => { setTich(new Set()); setSua({}); }}>Bỏ chọn</button>}
          <span className="ptck-phai">{chon.length > 0 && <span><b>{so(chon.length)}</b> mặt hàng · SL <b>{so(tongSl, 3)}</b></span>}
            <button type="button" className="btn btn-primary" disabled={!duocLap || !chon.length} title={!duocLap ? 'Chưa có quyền lập phiếu chuyển kho (KHO01)' : !chon.length ? 'Tích mặt hàng cần chuyển trước' : undefined} onClick={() => setDuyet(true)}>Tạo phiếu</button></span>
        </div>
        <DataGrid gon rows={rows} columns={cols} rowKey={(l) => l.sku} storageKey="kho13-chi-tiet" onRowClick={(l) => doiTich(l.sku)} rowClassName={(l) => (tich.has(l.sku) ? 'ptck-chon' : '')} exportName={`can-chuyen-${shop.code}`} emptyText="Cửa hàng đã đủ tồn max." />
      </div>
      {duyet && <XemLai d={d} shop={shop} dong={chon.map((l) => ({ ...l, sl: sl(l) }))} onKho={onKho} onClose={() => setDuyet(false)} onXong={(id) => { setDuyet(false); setTich(new Set()); setSua({}); onMoPhieu(id, true); }} />}
    </>
  );
}

function XemLai({ d, shop, dong, onKho, onClose, onXong }: { d: PhanTich; shop: CuaHang; dong: (Dong & { sl: number })[]; onKho: (w: string) => void; onClose: () => void; onXong: (id: string) => void }) {
  const qc = useQueryClient();
  const lich = d.lich.find((l) => l.code === shop.code)?.lich;
  const [ghiChu, setGhiChu] = useState(`Chuyển hàng đủ tồn max cho ${shop.code} ${shop.name}${lich ? [lich.phuTrach && ` · Phụ trách xe: ${lich.phuTrach}`, lich.soXe && ` · Xe ${lich.soXe}`].filter(Boolean).join('') : ''}`);
  const vuot = dong.filter((l) => l.sl > l.khoTon);
  const lap = useMutation({
    mutationFn: () => ckApi.create({ docNo: '', docDate: today(), fromBranchCode: d.parent.code, fromWarehouse: d.fromWarehouse, toBranchCode: shop.code, toWarehouse: shop.warehouse, note: ghiChu, mode: 'draft',
      lines: dong.map((l, i) => ({ lineKey: `pt${i + 1}`, sku: l.sku, name: l.name, unit: l.unit, qty: l.sl })) }),
    onSuccess: (p) => { void qc.invalidateQueries({ queryKey: ['kho', 'phan-tich-chuyen'] }); void qc.invalidateQueries({ queryKey: ['kho-transfers'] }); onXong(p.id); },
  });
  return (
    <Modal wide title="Xem lại phiếu chuyển kho" onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>Quay lại</button>
      <button className="btn btn-primary" disabled={lap.isPending || !dong.length} title={lap.isPending ? 'Đang tạo phiếu…' : !dong.length ? 'Chưa có mặt hàng' : 'Tạo phiếu nháp (chưa trừ tồn) và mở Phiếu chuyển kho'} onClick={() => lap.mutate()}>Tạo phiếu nháp</button></>}>
      <div className="field"><label>Kho xuất</label><select className="select input" value={d.fromWarehouse} onChange={(e) => onKho(e.target.value)}>{d.warehouses.map((w) => <option key={w.code} value={w.code}>{w.code} · {w.name}</option>)}</select></div>
      <div className="field"><label>Cửa hàng nhận</label><input className="input" readOnly value={`${shop.code} · ${shop.name}`} /></div>
      <div className="field full"><label>Diễn giải</label><input className="input" value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} /></div>
      {/* [2026-12-30 08:35 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc thuần (gây nhiễu), chỉ giữ báo lỗi / khoá / việc làm ngay (đóng góp) */}
      {vuot.length > 0 && <div className="full alert alert-warn">{vuot.length} mặt hàng vượt tồn kho xuất: {vuot.slice(0, 5).map((l) => l.sku).join(', ')}{vuot.length > 5 ? '…' : ''}</div>}
      <div className="full"><ErrorBox error={lap.error ? errorText(lap.error) : null} />
        <BangNho rows={dong} rowKey={(l) => l.sku} columns={[
          { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 }, { key: 'name', header: 'Tên hàng', width: 280 }, { key: 'unit', header: 'ĐVT', width: 60 },
          { key: 'max', header: 'Tồn max', type: 'qty', width: 84 }, { key: 'ton', header: 'Tồn cửa hàng', type: 'qty', width: 100, showZero: true },
          { key: 'khoTon', header: 'Kho xuất còn', type: 'qty', width: 100, showZero: true }, { key: 'sl', header: 'SL chuyển', type: 'qty', width: 94, sum: true, bold: true },
        ]} /></div>
    </Modal>
  );
}
