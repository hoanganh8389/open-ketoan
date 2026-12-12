// [2026-12-10 kiennt] NT-KHO-015 — KHO12 Kiểm soát nội bộ (trước là KHO11 Vận hành kho): cận date theo lô, điều chuyển trong kỳ, lệch điều chuyển; khung như KHO10 (đóng góp)
/**
 * Ba thẻ (TheDanhSach), mỗi thẻ một DataGrid gọn; thanh nút một hàng (ThanhDanhSach): Chi nhánh (kèm phân kho) · Kỳ · chip lọc ‖ Làm mới · Xuất Excel · In ·
 * Thiết lập cột · Hướng dẫn. Chỉ đọc.
 *  - Cận date            — GET /api/v1/lots?split=1&stock=1&expWithin=30 (lô còn tồn ở chi nhánh · phân kho, hạn ≤ 30 ngày hoặc đã hết hạn)
 *  - Điều chuyển trong kỳ — GET /api/v1/kho/van-hanh/dieu-chuyen (mặc định hôm nay)
 *  - Lệch điều chuyển    — GET /api/v1/kho/van-hanh/lech (nhận thiếu / từ chối theo kỳ, mặc định đầu tháng → hôm nay; đi đường quá N ngày)
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { today } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading } from '@/components/ui';
import { ThanhDanhSach, TheDanhSach } from '@/components/khung/ThanhDanhSach';
import { ChipTrangThai } from '@/components/khung/ChipTrangThai';
import { useNutBang } from '@/components/khung/HopThoaiChung';
import { ChucNangDong } from '@/components/khung/NutMenu';
import { useWorkBranch } from '@/lib/workBranch';

type The = 'date' | 'dc' | 'lech';
interface LoTon { id: string; sku: string; name: string; lotNo: string; expDate: string | null; daysLeft: number | null; stock: number; branch: string; branchName: string; warehouse: string; warehouseName: string }
interface Lo { lotNo: string; expDate: string | null; qty: number }
interface DongDc {
  id: string; docNo: string; docDate: string; status: string; returnOfId?: string;
  fromBranchCode: string; fromWarehouse: string; toBranchCode: string; toWarehouse: string;
  lineKey: string; sku: string; name: string; unit: string; qty: number; receivedQty: number | null; lots: Lo[];
}
interface DongLech extends DongDc { kind: 'thieu' | 'tu-choi' | 'treo'; lech: number; days?: number; returns: { id: string; docNo: string; status: string; qty: number }[] }

type Muc = 'expired' | 'm7' | 'm15' | 'm30';
const MUC: Record<Muc, { ten: string; title: string; cls: string }> = {
  expired: { ten: 'Đã hết hạn', title: 'Hạn dùng đã qua: không xuất bán — trả NCC hoặc huỷ có biên bản', cls: 'badge-bad' },
  m7: { ten: 'Còn ≤ 7 ngày', title: 'Còn từ 0 đến 7 ngày', cls: 'badge-bad' },
  m15: { ten: 'Còn ≤ 15 ngày', title: 'Còn từ 8 đến 15 ngày', cls: 'badge-warn' },
  m30: { ten: 'Còn ≤ 30 ngày', title: 'Còn từ 16 đến 30 ngày', cls: 'badge-warn' },
};
const mucOf = (d: number | null): Muc | null => (d === null ? null : d < 0 ? 'expired' : d <= 7 ? 'm7' : d <= 15 ? 'm15' : d <= 30 ? 'm30' : null);
const TT: Record<string, string> = { draft: 'Nháp', shipped: 'Đã xuất, chờ nhận', received: 'Đã nhận', rejected: 'Từ chối nhận', cancelled: 'Đã huỷ' };
const LECH: Record<DongLech['kind'], { ten: string; title: string }> = {
  thieu: { ten: 'Nhận thiếu', title: 'Phiếu đã nhận, số nhận ít hơn số xuất' },
  'tu-choi': { ten: 'Từ chối nhận', title: 'Bên nhận từ chối — hàng về lại bên chuyển' },
  treo: { ten: 'Đi đường quá hạn', title: 'Đã xuất, bên nhận chưa nhận quá số ngày chọn' },
};

const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 });
const dmy = (d?: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
const dauThang = () => `${today().slice(0, 8)}01`;
const noi = (cn: string, kho: string) => [cn, kho].filter(Boolean).join(' · ');
const loTom = (ls: Lo[]) => ls.map((l) => `${l.lotNo || '(không số lô)'}${l.expDate ? ` · HSD ${dmy(l.expDate)}` : ''}${ls.length > 1 ? ` × ${so(l.qty)}` : ''}`).join('; ');

export function VanHanhKhoPage() {
  const nav = useNavigate();
  const moPhieu = (id: string) => nav(`/kho/chuyen-kho?mo=${id}`);
  const [the, setThe] = useState<The>('date');
  const wb = useWorkBranch();
  const [cnChon, setCnChon] = useState<string | null>(null);
  const cn = cnChon ?? (wb || '');
  const [kho, setKho] = useState('');
  const [kyDc, setKyDc] = useState({ from: today(), to: today() });
  const [kyLech, setKyLech] = useState({ from: dauThang(), to: today() });
  const [muc, setMuc] = useState<'' | Muc>('');
  const [tt, setTt] = useState('');
  const [loai, setLoai] = useState<'' | DongLech['kind']>('');
  const [quaNgay, setQuaNgay] = useState<'1' | '2' | '3' | '7'>('1');
  const loc = { ...(cn && cn !== '-' ? { branchCodes: cn } : {}), ...(kho ? { warehouses: kho } : {}) };
  const khongCn = cn === '-';

  const qDate = useQuery({ queryKey: ['kho11', 'date', loc], enabled: !khongCn, queryFn: () => api.get<LoTon[]>('/api/v1/lots', { split: '1', stock: '1', expWithin: '30', ...loc }) });
  const qDc = useQuery({ queryKey: ['kho11', 'dc', loc, kyDc], enabled: !khongCn, queryFn: () => api.get<DongDc[]>('/api/v1/kho/van-hanh/dieu-chuyen', { ...kyDc, ...loc }) });
  const qLech = useQuery({ queryKey: ['kho11', 'lech', loc, kyLech, quaNgay], enabled: !khongCn, queryFn: () => api.get<DongLech[]>('/api/v1/kho/van-hanh/lech', { ...kyLech, quaNgay, ...loc }) });
  const lamMoi = () => { void qDate.refetch(); void qDc.refetch(); void qLech.refetch(); };

  const dsDate = (khongCn ? [] : qDate.data ?? []).filter((l) => l.stock > 0 && mucOf(l.daysLeft)).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
  const dsDc = khongCn ? [] : qDc.data ?? [];
  const dsLech = khongCn ? [] : qLech.data ?? [];
  const rowsDate = muc ? dsDate.filter((l) => mucOf(l.daysLeft) === muc) : dsDate;
  const rowsDc = tt ? dsDc.filter((d) => d.status === tt) : dsDc;
  const rowsLech = loai ? dsLech.filter((d) => d.kind === loai) : dsLech;
  const soPhieu = (ds: { id: string }[]) => new Set(ds.map((d) => d.id)).size;

  const nb = useNutBang();
  const chung = { gon: true, exportRef: nb.xuat, columnsRef: nb.cot } as const;
  const cotXem = <T extends { id: string }>(): Column<T> => ({ key: 'cn', header: 'Chức năng', width: 80, ghim: 'phai', noFilter: true, noSort: true, noExport: true, value: () => '', render: (r) => <ChucNangDong chinh="Xem" onChinh={() => moPhieu(r.id)} /> });

  const cotDate: Column<LoTon>[] = [
    { key: 'muc', header: 'Mức hạn', width: 120, value: (l) => MUC[mucOf(l.daysLeft)!].ten, render: (l) => { const m = MUC[mucOf(l.daysLeft)!]; return <span className={`badge ${m.cls}`} title={m.title}>{m.ten}</span>; } },
    { key: 'branch', header: 'Chi nhánh', type: 'code', width: 90 },
    { key: 'warehouse', header: 'Phân kho', type: 'code', width: 110, value: (l) => l.warehouse, render: (l) => <span title={l.warehouseName}>{l.warehouse}</span> },
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
    { key: 'name', header: 'Tên hàng', width: 240 },
    { key: 'lotNo', header: 'Số lô', type: 'code', width: 110, value: (l) => l.lotNo || '(không số lô)' },
    { key: 'expDate', header: 'Hạn dùng', type: 'date', width: 95, value: (l) => l.expDate ?? '' },
    { key: 'daysLeft', header: 'Còn (ngày)', type: 'number', width: 80, title: 'Âm = đã quá hạn', value: (l) => l.daysLeft ?? 0 },
    { key: 'stock', header: 'Tồn', title: 'ĐVT nhỏ nhất', type: 'number', width: 90, sum: true },
  ];
  const cotDc: Column<DongDc>[] = [
    { key: 'docDate', header: 'Ngày chứng từ', type: 'date', width: 100, value: (r) => r.docDate.slice(0, 10) },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 110, value: (r) => r.docNo, render: (r) => <span title={r.returnOfId ? 'Phiếu trả phần nhận thiếu' : undefined}>{r.docNo}{r.returnOfId ? ' ↩' : ''}</span> },
    { key: 'from', header: 'Xuất từ', title: 'Chi nhánh · phân kho xuất', type: 'code', width: 140, value: (r) => noi(r.fromBranchCode, r.fromWarehouse) },
    { key: 'to', header: 'Nhận tại', title: 'Chi nhánh · phân kho nhận', type: 'code', width: 140, value: (r) => noi(r.toBranchCode, r.toWarehouse) },
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
    { key: 'name', header: 'Tên hàng', width: 220 },
    { key: 'unit', header: 'ĐVT', width: 60 },
    { key: 'lo', header: 'Lô · hạn dùng', width: 220, value: (r) => loTom(r.lots), render: (r) => <span title={loTom(r.lots)}>{loTom(r.lots) || <span className="muted">chưa phân lô</span>}</span> },
    { key: 'qty', header: 'SL xuất', type: 'number', width: 80, sum: true },
    { key: 'receivedQty', header: 'SL nhận', type: 'number', width: 80, sum: true, value: (r) => r.receivedQty ?? 0, render: (r) => (r.receivedQty === null ? <span className="muted">—</span> : <span className={r.receivedQty < r.qty ? 'text-bad' : undefined}>{so(r.receivedQty)}</span>) },
    { key: 'status', header: 'Trạng thái', width: 130, value: (r) => TT[r.status] ?? r.status },
    cotXem<DongDc>(),
  ];
  const cotLech: Column<DongLech>[] = [
    { key: 'kind', header: 'Loại lệch', width: 130, value: (r) => LECH[r.kind].ten, render: (r) => <span className={`badge ${r.kind === 'treo' ? 'badge-warn' : 'badge-bad'}`} title={LECH[r.kind].title}>{LECH[r.kind].ten}</span> },
    { key: 'docDate', header: 'Ngày chứng từ', type: 'date', width: 100, value: (r) => r.docDate.slice(0, 10) },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 110 },
    { key: 'from', header: 'Xuất từ', type: 'code', width: 140, value: (r) => noi(r.fromBranchCode, r.fromWarehouse) },
    { key: 'to', header: 'Nhận tại', type: 'code', width: 140, value: (r) => noi(r.toBranchCode, r.toWarehouse) },
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
    { key: 'name', header: 'Tên hàng', width: 200 },
    { key: 'lo', header: 'Lô · hạn dùng', width: 200, value: (r) => loTom(r.lots), render: (r) => <span title={loTom(r.lots)}>{loTom(r.lots) || <span className="muted">chưa phân lô</span>}</span> },
    { key: 'qty', header: 'SL xuất', type: 'number', width: 75, sum: true },
    { key: 'receivedQty', header: 'SL nhận', type: 'number', width: 75, sum: true, value: (r) => r.receivedQty ?? 0, render: (r) => (r.receivedQty === null ? <span className="muted">—</span> : so(r.receivedQty)) },
    { key: 'lech', header: 'Lệch', type: 'number', width: 70, sum: true, render: (r) => <b className="text-bad">{so(r.lech)}</b> },
    { key: 'xuLy', header: 'Xử lý', width: 230, value: (r) => (r.kind === 'treo' ? `Đi đường ${r.days} ngày` : r.kind === 'tu-choi' ? 'Hàng về lại bên chuyển' : r.returns.length ? r.returns.map((t) => `${t.docNo} · ${TT[t.status] ?? t.status}`).join('; ') : 'Chưa có phiếu trả'),
      render: (r) => r.kind === 'treo' ? <span>Đi đường <b>{r.days}</b> ngày, chưa nhận</span>
        : r.kind === 'tu-choi' ? <span className="muted">Hàng về lại bên chuyển</span>
        : r.returns.length ? <span>{r.returns.map((t) => <button key={t.id} type="button" className="ct-link" title={`Phiếu trả ${so(t.qty)} ${r.unit} — bấm để mở`} onClick={() => moPhieu(t.id)} style={{ marginRight: 6 }}>{t.docNo} · {TT[t.status] ?? t.status}</button>)}</span>
        : <span className="text-bad" title="Nhận thiếu theo cách cũ: phần lệch chưa có phiếu trả">Chưa có phiếu trả</span> },
    cotXem<DongLech>(),
  ];

  const q = { date: qDate, dc: qDc, lech: qLech }[the];
  const trai = the === 'date'
    ? <ChipTrangThai nhan="Mức hạn" chon={muc} onChon={setMuc} ds={[{ key: '' as const, ten: 'Tất cả', so: dsDate.length }, ...(Object.keys(MUC) as Muc[]).map((m) => ({ key: m, ten: MUC[m].ten, title: MUC[m].title, so: dsDate.filter((l) => mucOf(l.daysLeft) === m).length, canhBao: m === 'expired' || m === 'm7' }))]} />
    : the === 'dc'
      ? <ChipTrangThai chon={tt} onChon={setTt} ds={[{ key: '', ten: 'Tất cả', so: dsDc.length }, ...(['draft', 'shipped', 'received', 'rejected'] as const).map((s) => ({ key: s as string, ten: TT[s]!, so: dsDc.filter((d) => d.status === s).length }))]} />
      : <>
          <ChipTrangThai nhan="Loại lệch" chon={loai} onChon={setLoai} ds={[{ key: '' as const, ten: 'Tất cả', so: dsLech.length }, ...(Object.keys(LECH) as DongLech['kind'][]).map((k) => ({ key: k, ten: LECH[k].ten, title: LECH[k].title, so: dsLech.filter((d) => d.kind === k).length, canhBao: true }))]} />
          <ChipTrangThai nhan="Đi đường quá" rong={180} chon={quaNgay} onChon={setQuaNgay} title="Phiếu đã xuất, chưa nhận, ngày chứng từ cách hôm nay quá số ngày này" ds={(['1', '2', '3', '7'] as const).map((n) => ({ key: n, ten: `${n} ngày` }))} />
        </>;
  const ky = the === 'dc' ? { ...kyDc, onChange: (from: string, to: string) => setKyDc({ from, to }) }
    : the === 'lech' ? { ...kyLech, onChange: (from: string, to: string) => setKyLech({ from, to }) } : undefined;

  return (
    <>
      <PageHeader title="Kiểm soát nội bộ" code="KHO12" helpKey="kho-van-hanh" />
      <div className="card">
        <TheDanhSach chon={the} onChon={setThe} ds={[
          ['date', <span title="Lô còn tồn, hạn dùng còn ≤ 30 ngày hoặc đã hết hạn">Cận date ({dsDate.length})</span>],
          ['dc', <span title="Dòng hàng của phiếu chuyển kho trong kỳ (mặc định hôm nay)">Điều chuyển trong kỳ ({soPhieu(dsDc)} phiếu · {so(dsDc.reduce((s, d) => s + d.qty, 0))})</span>],
          ['lech', <span title="Nhận thiếu, từ chối nhận, hàng đi đường quá hạn">Lệch điều chuyển ({dsLech.length})</span>],
        ] as const} />
        <ThanhDanhSach huongDan="kho-van-hanh" lamMoi={lamMoi} bang={nb} chiNhanh={{ value: cn, onChange: setCnChon, kho: { value: kho, onChange: setKho } }} ky={ky} trai={trai} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading />
          : the === 'date' ? <DataGrid key="date" {...chung} storageKey="kho11-date-v1" exportName="kho11-can-date" rows={rowsDate} rowKey={(l) => `${l.id}|${l.branch}|${l.warehouse}`} columns={cotDate} emptyText="Không có lô nào cận date / hết hạn còn tồn" />
          : the === 'dc' ? <DataGrid key="dc" {...chung} storageKey="kho11-dc-v1" exportName="kho11-dieu-chuyen" rows={rowsDc} rowKey={(r) => `${r.id}|${r.lineKey}`} columns={cotDc} emptyText="Không có phiếu chuyển kho nào trong kỳ" />
          : <DataGrid key="lech" {...chung} storageKey="kho11-lech-v1" exportName="kho11-lech-dieu-chuyen" rows={rowsLech} rowKey={(r) => `${r.kind}|${r.id}|${r.lineKey}`} columns={cotLech} emptyText="Không có lệch điều chuyển" />}
      </div>
    </>
  );
}
