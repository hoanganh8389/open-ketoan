// [2026-12-17 11:00 PM Nguyễn Văn Thủy] KHO13 — phân tích chuyển kho: cửa hàng thiếu hàng so với tồn max → chi tiết cửa hàng → tích mặt hàng → phiếu chuyển kho nháp (đóng góp)
/**
 * PHÂN TÍCH CHUYỂN KHO (KHO13). Số liệu: GET /api/v1/stock/transfer-analysis (apps/api/src/phan-he/mua-hang/phan-tich-chuyen-kho.ts).
 * Phiếu lập từ màn này là phiếu chuyển kho NHÁP của KHO01, mở ngay ở KHO01 để kiểm và duyệt xuất.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { errorText } from '@/lib/api';
import { useScreenActions } from '@/lib/screenActions';
import { workBranch } from '@/lib/workBranch';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { BangNho } from '@/components/khung/BangNho';
import { TheSo } from '@/components/bieu-do/nho';
import { TheDanhSach } from '@/components/khung/ThanhDanhSach';
import { ngayVN, so } from '@/components/bieu-do/dinh-dang';
import '@/components/bieu-do/bieu-do.css';
import { ChiTietCuaHang } from './ChiTietCuaHang';
import { LichTuan } from './LichTuan';
import { NutPhieu, ThanhTon } from './manh';
import { THU, gioLich, tenThu, useKhoTong, usePhanTich, type CuaHang, type PhanTich, type PhieuDangXuLy } from './api';
import './phan-tich.css';

const KHOA = 'ketoan.kho13.kho-tong';
const docNho = () => { try { return localStorage.getItem(KHOA) ?? ''; } catch { /* nuot-loi: trình duyệt chặn lưu — dùng mặc định */ return ''; } };
const ghiNho = (v: string) => { try { localStorage.setItem(KHOA, v); } catch { /* nuot-loi: trình duyệt chặn lưu — không nhớ lựa chọn */ } };

export function PhanTichChuyenKhoPage() {
  const kt = useKhoTong();
  const tt = useScreenActions('kho.chuyen-kho');
  const ttLich = useScreenActions('mua-hang.chuyen-shop');
  const navigate = useNavigate();
  const [chon, setChon] = useState(docNho);
  const [kho, setKho] = useState('');
  const [shop, setShop] = useState('');
  const [xemPhieu, setXemPhieu] = useState('');
  const [the, setThe] = useState<'ton' | 'lich'>('ton');
  const ds = kt.data?.khoTong ?? [];
  const theoLamViec = kt.data?.chaCua.get(workBranch.get() ?? '') ?? '';
  const cn = [chon, theoLamViec, ds[0]?.code ?? ''].find((c) => ds.some((b) => b.code === c)) ?? '';
  const q = usePhanTich(cn, kho, shop);
  const d = q.data;
  const dangXem = d?.cuaHang.find((c) => c.code === shop);
  const doiCn = (v: string) => { setChon(v); ghiNho(v); setKho(''); setShop(''); };
  const moPhieu = (id: string, sua: boolean) => navigate(`/kho/chuyen-kho?mo=${encodeURIComponent(id)}${sua ? '&sua=1' : ''}`);
  return (
    <>
      <PageHeader title="Phân tích chuyển kho" code="KHO13" helpKey="kho-phan-tich-chuyen-kho" />
      <div className="bd bd-trong ptck">
        <div className="ptck-loc">
          <label>Kho tổng
            <select className="select input" value={cn} onChange={(e) => doiCn(e.target.value)}>{ds.map((b) => <option key={b.code} value={b.code}>{b.code} · {b.name}</option>)}</select></label>
          <label>Kho xuất
            <select className="select input" value={d?.fromWarehouse ?? kho} onChange={(e) => setKho(e.target.value)}>{(d?.warehouses ?? []).map((w) => <option key={w.code} value={w.code}>{w.code} · {w.name}</option>)}</select></label>
        </div>
        <ErrorBox error={kt.error ?? q.error ? errorText(kt.error ?? q.error) : null} />
        {kt.data && !ds.length && <div className="card ptck-trong">Chưa có kho tổng. Khai ở Đơn vị mua hàng (MH15).</div>}
        {(kt.isLoading || q.isLoading) && <Loading />}
        {d && !shop && <TheDanhSach ds={[['ton', 'Tồn cửa hàng'], ['lich', 'Lịch chuyển kho']] as const} chon={the} onChon={setThe} />}
        {d && !shop && the === 'lich' && <LichTuan key={cn} d={d} duocSua={Boolean(ttLich.create)} />}
        {d && !shop && the === 'ton' && <TongQuan d={d} onShop={setShop} onPhieu={setXemPhieu} onLich={() => setThe('lich')} />}
        {d && dangXem && <ChiTietCuaHang key={`${cn}|${shop}`} d={d} shop={dangXem} duocLap={Boolean(tt.create)} onVe={() => setShop('')} onKho={setKho} onPhieu={() => setXemPhieu(shop)} onMoPhieu={moPhieu} />}
      </div>
      {xemPhieu && d && <PhieuCuaHang ds={d.phieu.filter((p) => xemPhieu === '*' || p.shopCode === xemPhieu)} ten={xemPhieu === '*' ? 'tất cả cửa hàng' : `${xemPhieu} ${d.cuaHang.find((c) => c.code === xemPhieu)?.name ?? ''}`} onMo={moPhieu} onClose={() => setXemPhieu('')} />}
    </>
  );
}

function TongQuan({ d, onShop, onPhieu, onLich }: { d: PhanTich; onShop: (c: string) => void; onPhieu: (c: string) => void; onLich: () => void }) {
  const xep = [...d.cuaHang].sort((a, b) => b.het - a.het || b.nhieu - a.nhieu || b.thieu - a.thieu || b.can - a.can);
  const thieu = xep.filter((c) => c.thieu > 0);
  const top = thieu.slice(0, 6), lonNhat = Math.max(1, ...top.map((c) => c.thieu));
  const lichCua = new Map(d.lich.map((l) => [l.code, l]));
  const denLich = d.lich.filter((l) => l.lich?.thu.includes(d.thu)).sort((a, b) => Number(a.daLap) - Number(b.daLap) || (a.lich!.tuGio || '99').localeCompare(b.lich!.tuGio || '99') || a.code.localeCompare(b.code));
  const chuaLap = denLich.filter((l) => !l.daLap).length;
  const nhap = d.phieu.filter((p) => p.status === 'draft').length;
  const phieuCua = (c: string) => d.phieu.filter((p) => p.shopCode === c);
  const cols: Column<CuaHang>[] = [
    { key: 'code', header: 'Cửa hàng', width: 260, value: (c) => `${c.code} ${c.name}`, render: (c) => <><b>{c.code}</b> {c.name}</> },
    { key: 'lich', header: 'Lịch chuyển', width: 110, value: (c) => (lichCua.get(c.code)?.lich?.thu ?? []).map((t) => THU[t - 1]).join(', '), render: (c) => { const l = lichCua.get(c.code), t = l?.lich?.thu ?? []; return t.length ? <span className={t.includes(d.thu) && !l!.daLap ? 'chip chip-warn' : undefined}>{t.map((x) => THU[x - 1]).join(', ')}</span> : ''; } },
    { key: 'dat', header: 'Tồn so với max', width: 190, noFilter: true, render: (c) => <ThanhTon pt={c.dat} chu={`${so(c.dat)}%`} /> },
    { key: 'thieu', header: 'Mặt hàng thiếu', type: 'number', width: 120, sum: true },
    { key: 'het', header: 'Hết hàng', type: 'number', width: 100, sum: true, render: (c) => (c.het ? <b className="neg">{so(c.het)}</b> : '') },
    { key: 'can', header: 'SL cần chuyển', type: 'qty', width: 120, sum: true, bold: true },
    { key: 'nhap', header: 'SL phiếu nháp', type: 'qty', width: 120, sum: true, title: 'Đã lên phiếu chuyển kho nháp, chưa duyệt xuất — đã trừ khỏi SL cần chuyển' },
    { key: 'phieu', header: 'Phiếu đang xử lý', width: 170, value: (c) => phieuCua(c.code).length, render: (c) => <NutPhieu ds={phieuCua(c.code)} onMo={() => onPhieu(c.code)} /> },
  ];
  return (
    <>
      <div className="hang-kpi ptck-kpi">
        <TheSo nhan="Cửa hàng thiếu hàng" so={so(thieu.length)} donVi={` / ${so(d.cuaHang.length)}`} duoi={<span className="muted">{thieu.filter((c) => c.het > 0).length} cửa hàng có mặt hàng hết</span>} />
        <TheSo nhan="SL cần chuyển" so={so(d.can)} duoi={<span className="muted">để đủ tồn max</span>} />
        <TheSo nhan="Kho xuất đáp ứng" so={`${so(d.can ? Math.floor((d.khoCo / d.can) * 100) : 100)}%`} duoi={<span className="muted">{so(d.khoCo)} có sẵn</span>} />
        <button type="button" className="card kpi ptck-bam" onClick={() => onPhieu('*')}>
          <div className="nhan-o">Phiếu đang xử lý</div><div className="mono kpi-so">{so(d.phieu.length)}</div>
          <div className="kpi-duoi"><span className="muted">{nhap} nháp · {d.phieu.length - nhap} chờ nhận</span></div>
        </button>
      </div>
      <div className="ptck-hai">
        <section className="card ptck-the">
          <div className="the-dau"><span className="tieu-de-the">Đến lịch hôm nay <small className="muted">{tenThu(d.thu)} {ngayVN(d.ngay)}</small></span>
            {denLich.length > 0 && <span className={`chip ${chuaLap ? 'chip-warn' : 'chip-ok'}`}>{chuaLap ? `${chuaLap} chưa lập phiếu` : 'Đã lập đủ phiếu'}</span>}</div>
          <div className="ptck-lich-ds">{denLich.map((l) => { const c = d.cuaHang.find((x) => x.code === l.code); return (
            <button key={l.code} type="button" className="ptck-den" disabled={!c} title={c ? 'Xem mặt hàng cần chuyển' : 'Cửa hàng chưa khai tồn max'} onClick={() => onShop(l.code)}>
              <span className="ten"><b>{l.code}</b> {l.name}</span>
              <span className="muted ten">{[gioLich(l.lich!), l.lich!.phuTrach, l.lich!.soXe].filter(Boolean).join(' · ')}</span>
              <span className="mono so">{c ? so(c.can) : '—'}</span>
              <span className={`chip ${l.daLap ? 'chip-ok' : 'chip-warn'}`}>{l.daLap ? 'Đã có phiếu' : 'Chưa lập'}</span>
            </button>); })}</div>
          {!denLich.length && <div className="ptck-trong">Hôm nay không có cửa hàng đến lịch. <button type="button" className="lk" onClick={onLich}>Xếp lịch</button></div>}
        </section>
        <section className="card ptck-the">
          <div className="the-dau"><span className="tieu-de-the">Cửa hàng thiếu nhiều nhất</span><span className="ptck-cg"><i className="h" />Hết hàng<i className="n" />Thiếu nhiều<i className="i" />Thiếu ít</span></div>
          {top.map((c) => (
            <button key={c.code} type="button" className="ptck-dong" onClick={() => onShop(c.code)} title={`${c.code} ${c.name}: ${c.het} hết hàng · ${c.nhieu} thiếu nhiều · ${c.it} thiếu ít`}>
              <span className="ten"><b>{c.code}</b> {c.name}</span>
              <span className="thanh"><span style={{ width: `${(c.thieu / lonNhat) * 100}%` }}>{([['h', c.het], ['n', c.nhieu], ['i', c.it]] as const).map(([k, n]) => n > 0 && <i key={k} className={k} style={{ flexGrow: n }} />)}</span></span>
              <span className="so mono">{so(c.thieu)}</span>
            </button>))}
          {!top.length && <div className="ptck-trong">Các cửa hàng đã đủ tồn max.</div>}
        </section>
      </div>
      <div className="card ptck-bang">
        <DataGrid gon rows={xep} columns={cols} rowKey={(c) => c.code} storageKey="kho13-cua-hang" onRowClick={(c) => onShop(c.code)} exportName={`phan-tich-chuyen-kho-${d.parent.code}`} emptyText="Chưa cửa hàng nào khai tồn max (MH16)." />
      </div>
      {d.chuaKhaiMax > 0 && <div className="muted ptck-ghi">{d.chuaKhaiMax} cửa hàng chưa khai tồn max nên không có trong bảng.</div>}
    </>
  );
}

function PhieuCuaHang({ ds, ten, onMo, onClose }: { ds: PhieuDangXuLy[]; ten: string; onMo: (id: string, sua: boolean) => void; onClose: () => void }) {
  const mo = (p: PhieuDangXuLy) => onMo(p.id, p.status === 'draft');
  return (
    <Modal wide title={`Phiếu chuyển đang xử lý — ${ten}`} onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full"><BangNho rows={ds} rowKey={(p) => p.id} emptyText="Không có phiếu nháp hoặc chờ nhận." onRowClick={mo} columns={[
        { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 130 },
        { key: 'docDate', header: 'Ngày', type: 'date', width: 100 },
        { key: 'shopCode', header: 'Cửa hàng', type: 'code', width: 120 },
        { key: 'status', header: 'Trạng thái', width: 140, value: (p) => (p.status === 'draft' ? 'Nháp' : 'Đã xuất, chờ nhận') },
        { key: 'soDong', header: 'Mặt hàng', type: 'number', width: 80 },
        { key: 'sl', header: 'Số lượng', type: 'qty', width: 90 },
        { key: 'createdBy', header: 'Người lập', width: 140 },
        { key: 'mo', header: '', width: 70, noFilter: true, noSort: true, render: (p) => <button type="button" className="btn btn-xs" onClick={(e) => { e.stopPropagation(); mo(p); }}>Mở</button> },
      ]} /></div>
    </Modal>
  );
}
