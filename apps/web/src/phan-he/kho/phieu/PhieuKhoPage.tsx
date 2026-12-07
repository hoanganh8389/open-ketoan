// [2026-12-07 Nguyễn Văn Thủy] PHIẾU NHẬP KHO (KHO08) / PHIẾU XUẤT KHO (KHO09) — một màn, hai hướng (docs/nghiep-vu/44) (đóng góp)
/**
 * Danh sách MỌI phiếu nhập / xuất kho: lập thẳng ở Kho và sinh từ mua hàng, bán hàng, chuyển kho, kiểm kê, xuất điều chỉnh…
 * Dòng hàng đọc từ sổ kho (một nguồn) — chứng từ cha chỉ tham chiếu. Bấm một phiếu: dòng, lô, chứng từ nguồn, truy vết lô, hành trình HT18.
 * Lập: Phiếu nhập kho khác / Phiếu xuất kho khác ngay tại Kho (lý do = danh mục Mục đích nhập xuất) — một form hai hướng; dòng có
 *   mã hàng (định danh mặt hàng lõi gắn), chi nhánh, phân kho từng dòng, lô. Nhập mua chưa có chứng từ → nút Lập chứng từ mua (nhập trước, mua sau).
 * API: /api/v1/kho/phieu, /api/v1/kho/phieu/chi-tiet, /api/v1/kho/truy-vet, /api/v1/kho/phieu-nhap, /api/v1/kho/phieu-xuat.
 */
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText, newIdempotencyKey } from '@/lib/api';
import { today } from '@/lib/format';
import { workBranch } from '@/lib/workBranch';
import { useAuth } from '@/lib/auth';
import { PageHeader } from '@/components/PageHeader';
import { FilterLayout } from '@/components/ReportPanel';
import { BranchPicker, DateRange } from '@/components/filters';
import { DataGrid } from '@/components/DataGrid';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { NutTao } from '@/components/NutTao';
import { ChonKho } from '@/components/phieu-hang/ChonKho';
import { AccountPicker, PartnerPicker } from '@/components/pickers';
import { HanhTrinhChungTu } from '@/features/documents/HanhTrinhChungTu';
import { NgayInput } from '@/components/NgayInput';

type Huong = 'nhap' | 'xuat';
interface Parent { ref: string; type: string; no: string; title: string }
interface Phieu { ref: string; docKey: string; docNo: string; docDate: string; branchCode: string; partner: string; total: number; status: string; lines: number; source: string; reason: string; purposeCode: string | null; direct: boolean; parents: Parent[]; unpriced: number; parentNo: string }
interface Lot { lotNo: string; expDate: string | null; qty: number }
interface Dong { movementId: string; lineNo: number; sku: string; itemId: string | null; branch: string; name: string; unit: string; warehouse: string; qty: number; amount: number | null; lots: Lot[] }
interface ChiTiet extends Omit<Phieu, 'lines' | 'reason' | 'purposeCode' | 'direct' | 'unpriced' | 'parentNo'> { type: string; lines: Dong[] }
interface TruyVet { lotNo: string; expDate: string | null; sku: string; qty: number; traceable: boolean; note?: string; purchaseName?: string; moves: { date: string; kind: string; branch: string; warehouse: string; qty: number; docNo: string; ref: string }[] }
interface LyDo { code: string; name: string; account: string | null; doiTuong: string | null }

const STATUS: Record<string, [string, string]> = { done: ['Đã ghi sổ', 'badge-ok'], pending: ['Chờ ghi sổ', 'badge-warn'], cancelled: ['Đã huỷ', 'badge-muted'], approved: ['Đã duyệt', 'badge-info'], draft: ['Nháp', 'badge-muted'] };
const KIND: Record<string, string> = {
  purchase: 'Nhập mua', purchase_return: 'Xuất trả NCC', sale: 'Xuất bán', sale_return: 'Nhập hàng bán trả lại', transfer_out: 'Xuất chuyển kho',
  transfer_in: 'Nhập chuyển kho', adjust_in: 'Nhập khác', adjust_out: 'Xuất khác',
};
const n0 = (n: number | null | undefined) => (n === null || n === undefined ? '' : n.toLocaleString('vi-VN', { maximumFractionDigits: 4 }));
const vi = (d?: string | null) => (d ? d.split('-').reverse().join('/') : '');
const monthStart = () => `${today().slice(0, 8)}01`;

export function PhieuKhoPage({ huong }: { huong: Huong }) {
  const nhap = huong === 'nhap';
  const nav = useNavigate();
  const qc = useQueryClient();
  const { can } = useAuth();
  const coLap = can('kho:dieu-chinh-lap');
  const [f, setF] = useState({ from: monthStart(), to: today(), search: '' });
  const [search, setSearch] = useState('');
  const [sel, setSel] = useState<Phieu | null>(null);
  const [lap, setLap] = useState(false);
  const exportRef = useRef<(() => void) | null>(null);
  const params = { huong, from: f.from, to: f.to, ...(f.search ? { search: f.search } : {}) };
  const q = useQuery({ queryKey: ['kho-phieu', params], queryFn: () => api.get<Phieu[]>('/api/v1/kho/phieu', params) });
  const rows = q.data ?? [];
  const title = nhap ? 'Phiếu nhập kho' : 'Phiếu xuất kho';
  return (
    <div className="page">
      <PageHeader title={title} code={nhap ? 'KHO08' : 'KHO09'} helpKey={nhap ? 'phieu-nhap-kho' : 'phieu-xuat-kho'}
        subtitle={nhap ? 'Mọi lần hàng vào kho: nhập mua, nhận chuyển kho, hàng bán trả lại, thừa kiểm kê, nhập khác' : 'Mọi lần hàng ra kho: xuất bán, xuất chuyển kho, trả nhà cung cấp, thiếu kiểm kê, xuất dùng, xuất khác'} />
      <FilterLayout onSearch={() => setF((o) => ({ ...o, search: search.trim() }))}
        filters={
          <form className="rp-form" onSubmit={(e) => { e.preventDefault(); setF((o) => ({ ...o, search: search.trim() })); }}>
            <DateRange from={f.from} to={f.to} onChange={(from, to) => setF((o) => ({ ...o, from, to }))} remember={false} />
            <div className="field"><label>Tìm</label><input className="input" placeholder="Số phiếu, mã hàng, tên hàng" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          </form>
        }>
        <div className="card">
          <div className="row ck-toolbar">
            {nhap
              ? <NutTao disabled={!coLap} title={coLap ? 'Nhập kho không qua mua hàng: chọn lý do nhập' : 'Chưa có quyền lập phiếu điều chỉnh kho (kho:dieu-chinh-lap)'} onClick={() => setLap(true)}
                  menu={[{ key: 'mua', label: 'Mua hàng nhập kho', onClick: () => nav('/mua-hang/tong-hop?moi=receipt') }, { key: 'ck', label: 'Nhận hàng chuyển kho', onClick: () => nav('/kho/chuyen-kho') }, { key: 'kk', label: 'Thừa kiểm kê', onClick: () => nav('/kho/kiem-ke') }]}>Phiếu nhập kho</NutTao>
              : <NutTao disabled={!coLap} title={coLap ? 'Xuất dùng, huỷ hàng, tặng, xuất bán chưa có chứng từ, xuất khác: chọn lý do xuất' : 'Chưa có quyền lập phiếu điều chỉnh kho (kho:dieu-chinh-lap)'} onClick={() => setLap(true)}
                  menu={[{ key: 'gia', label: 'Xuất kho có giá (bán nội bộ, BH06)', onClick: () => nav('/app/xuat-dieu-chinh') }, { key: 'ck', label: 'Xuất chuyển kho', onClick: () => nav('/kho/chuyen-kho') }, { key: 'tra', label: 'Trả hàng nhà cung cấp', onClick: () => nav('/mua-hang/tong-hop?moi=return') }, { key: 'kk', label: 'Thiếu kiểm kê', onClick: () => nav('/kho/kiem-ke') }]}>Phiếu xuất kho</NutTao>}
            <button className="btn btn-sm btn-nap" onClick={() => void q.refetch()} title="Nạp lại dữ liệu mới nhất từ máy chủ"><RefreshCw size={14} /> Nạp</button>
            <button className="btn btn-sm" onClick={() => exportRef.current?.()}>Xuất Excel</button>
          </div>
          <ErrorBox error={q.error ? errorText(q.error) : null} />
          {q.isLoading ? <Loading /> : (
            <DataGrid storageKey={`kho-phieu-${huong}-v1`} exportName={`${nhap ? 'phieu-nhap' : 'phieu-xuat'}-${f.from}-${f.to}`} exportRef={exportRef}
              rows={rows} rowKey={(r) => r.ref} onSelect={setSel} maxHeight="calc(50vh - 120px)" footerLabel="Cộng"
              emptyText={`Chưa có ${title.toLowerCase()} trong khoảng này`}
              columns={[
                { key: 'docDate', header: 'Ngày', type: 'date', width: 95 },
                { key: 'docNo', header: 'Số phiếu', type: 'code', width: 130 },
                { key: 'reason', header: nhap ? 'Lý do nhập' : 'Lý do xuất', title: 'Lý do: theo chứng từ nguồn, hoặc Mục đích nhập xuất khi lập ở Kho', width: 210 },
                { key: 'parent', header: 'Chứng từ nguồn', title: 'Chứng từ cha sinh ra phiếu (mua, bán, chuyển kho, kiểm kê…); trống = lập thẳng ở Kho', width: 170, value: (r) => r.parents.map((p) => p.no || p.title).join(', ') },
                { key: 'branchCode', header: 'Đơn vị', type: 'code', width: 100 },
                { key: 'lines', header: 'Số dòng', type: 'number', width: 70 },
                { key: 'total', header: 'Giá trị', title: 'Giá trị hàng theo sổ kho', type: 'money', width: 120, sum: true },
                { key: 'unpriced', header: 'Định giá', title: 'Dòng chưa có giá trị: chờ Tính giá vốn định giá theo bình quân (không coi 0 là giá nhập)', width: 120,
                  value: (r) => (r.unpriced ? `Chưa định giá ${r.unpriced} dòng` : ''), render: (r) => (r.unpriced ? <span className="text-warn">Chưa định giá ({r.unpriced})</span> : null) },
                { key: 'status', header: 'Trạng thái', width: 110, value: (r) => STATUS[r.status]?.[0] ?? r.status, render: (r) => <span className={`badge ${STATUS[r.status]?.[1] ?? ''}`}>{STATUS[r.status]?.[0] ?? r.status}</span> },
              ]} />
          )}
        </div>
        {sel && <ChiTietPhieu key={sel.ref} phieu={sel} onChanged={() => void qc.invalidateQueries({ queryKey: ['kho-phieu'] })} />}
      </FilterLayout>
      {lap && <PhieuKhoForm huong={huong} onClose={() => setLap(false)} onSaved={() => { setLap(false); void qc.invalidateQueries({ queryKey: ['kho-phieu'] }); }} />}
    </div>
  );
}

function ChiTietPhieu({ phieu, onChanged }: { phieu: Phieu; onChanged: () => void }) {
  const [the, setThe] = useState<'dong' | 'hanh-trinh'>('dong');
  const [tv, setTv] = useState<Dong | null>(null);
  const [huy, setHuy] = useState(false);
  const { can } = useAuth();
  const q = useQuery({ queryKey: ['kho-phieu-ct', phieu.ref], queryFn: () => api.get<ChiTiet>('/api/v1/kho/phieu/chi-tiet', { ref: phieu.ref }) });
  const d = q.data;
  const coHuy = phieu.direct && phieu.status !== 'cancelled' && can('kho:dieu-chinh-huy');
  return (
    <div className="card" style={{ marginTop: 8 }}>
      <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <b>{phieu.docNo}</b><span className="muted">{vi(phieu.docDate)} · {phieu.reason}</span>
        {phieu.parents.map((p) => <Link key={p.ref} to={`/he-thong/so-chung-tu?q=${encodeURIComponent(p.no)}`} className="btn btn-sm" title={`Mở chứng từ nguồn ${p.title} ${p.no} ở Sổ chứng từ`}>{p.title} {p.no}</Link>)}
        <span style={{ flex: 1 }} />
        <div className="tabs">
          <button className={the === 'dong' ? 'active' : ''} onClick={() => setThe('dong')}>Hàng ({phieu.lines})</button>
          <button className={the === 'hanh-trinh' ? 'active' : ''} onClick={() => setThe('hanh-trinh')}>Hành trình</button>
        </div>
        {phieu.purposeCode === 'NHAP-CHO-MUA' && phieu.status !== 'cancelled' && (phieu.parents.some((p) => p.ref.startsWith('mua-hang.'))
          ? <span className="badge badge-ok" title="Đã có chứng từ mua hoàn thiện phiếu (giá thực, hoá đơn, công nợ)">Đã có chứng từ mua</span>
          : <Link className="btn btn-sm btn-primary" to={`/mua-hang/tong-hop?tu-phieu-nhap=${encodeURIComponent(phieu.docKey)}`} title="Hàng về trước chứng từ: lập chứng từ mua từ phiếu này — ghi giá thực, hoá đơn, công nợ; không nhập kho lần hai">Lập chứng từ mua</Link>)}
        {phieu.direct && <button className="btn btn-sm" disabled={!coHuy} title={coHuy ? `Huỷ phiếu ${phieu.ref.startsWith('kho.nhap') ? 'nhập: đảo bút toán, gỡ tồn kho' : 'xuất: đảo bút toán, trả tồn kho'}` : phieu.status === 'cancelled' ? 'Phiếu đã huỷ' : 'Chưa có quyền huỷ phiếu điều chỉnh kho (kho:dieu-chinh-huy)'} onClick={() => setHuy(true)}>Huỷ phiếu</button>}
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {the === 'dong' ? (q.isLoading || !d ? <Loading /> : (
        <table className="grid" style={{ marginTop: 6, width: "100%" }}>
          <thead><tr><th title="Mã hàng (rê chuột xem mã định danh mặt hàng xuyên suốt)">Mã hàng</th><th>Tên hàng</th><th>ĐVT</th><th title="Chi nhánh của dòng sổ kho">Chi nhánh</th><th title="Phân kho của dòng">Phân kho</th><th className="num" title="Số lượng thực nhập / thực xuất theo sổ kho">Số lượng</th><th className="num" title="Giá trị theo sổ kho">Giá trị</th><th title="Lô, hạn dùng và số lượng phân vào từng lô">Lô</th><th /></tr></thead>
          <tbody>{d.lines.map((l) => (
            <tr key={l.movementId}>
              <td className="mono" title={l.itemId ? `Mã định danh mặt hàng: ${l.itemId}` : 'Chưa gắn mã định danh'}>{l.sku}</td><td>{l.name}</td><td>{l.unit}</td><td className="mono">{l.branch}</td><td className="mono">{l.warehouse}</td>
              <td className="num">{n0(l.qty)}</td><td className="num">{l.amount ? n0(l.amount) : ''}</td>
              <td>{l.lots.map((x) => `${x.lotNo || 'không số'}${x.expDate ? ` (HSD ${vi(x.expDate)})` : ''}: ${n0(x.qty)}`).join('; ')}</td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <button className="btn btn-sm btn-link" onClick={() => setTv(l)} title="Lô của dòng này đã vào / ra những kho nào, theo chứng từ nào">Truy vết lô</button>
                <Link className="btn btn-sm btn-link" to={`/he-thong/so-chung-tu?mat-hang=${encodeURIComponent(l.sku)}&xem=hanh-trinh`} title="Mọi chứng từ của mặt hàng này ở Sổ chứng từ (mua, nhập, xuất, chuyển kho, bán, kiểm kê…)">Chứng từ mặt hàng</Link>
              </td>
            </tr>))}
          </tbody>
        </table>
      )) : <HanhTrinhChungTu params={{ docRef: phieu.ref, limit: 300 }} onOpen={() => undefined} />}
      {tv && <TruyVetLo dong={tv} onClose={() => setTv(null)} />}
      {huy && <HuyPhieu phieu={phieu} onClose={() => setHuy(false)} onDone={() => { setHuy(false); onChanged(); }} />}
    </div>
  );
}

function TruyVetLo({ dong, onClose }: { dong: Dong; onClose: () => void }) {
  const q = useQuery({ queryKey: ['kho-truy-vet', dong.movementId], queryFn: () => api.get<TruyVet[]>('/api/v1/kho/truy-vet', { movementId: dong.movementId }) });
  return (
    <Modal wide title={`Truy vết ${dong.sku} — ${dong.name}`} onClose={onClose} footer={<button onClick={onClose}>Đóng</button>}>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : (q.data ?? []).map((l) => (
        <div key={`${l.lotNo}-${l.expDate}`} style={{ marginBottom: 12 }}>
          <div><b>Lô {l.lotNo || 'không số'}</b>{l.expDate ? ` · HSD ${vi(l.expDate)}` : ''} · dòng này {n0(l.qty)}{l.purchaseName ? ` · tên lúc mua: ${l.purchaseName}` : ''}</div>
          {!l.traceable ? <div className="muted">{l.note}</div> : (
            <table className="grid" style={{ width: "100%" }}>
              <thead><tr><th>Ngày</th><th>Nghiệp vụ</th><th>Đơn vị</th><th>Kho</th><th className="num" title="Dương = vào kho, âm = ra kho">Số lượng</th><th>Chứng từ</th></tr></thead>
              <tbody>{l.moves.map((m, i) => <tr key={i}><td>{vi(m.date)}</td><td>{KIND[m.kind] ?? m.kind}</td><td className="mono">{m.branch}</td><td className="mono">{m.warehouse}</td><td className="num">{n0(m.qty)}</td><td className="mono">{m.docNo}</td></tr>)}</tbody>
            </table>
          )}
        </div>
      ))}
    </Modal>
  );
}

function HuyPhieu({ phieu, onClose, onDone }: { phieu: Phieu; onClose: () => void; onDone: () => void }) {
  const [lyDo, setLyDo] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!lyDo.trim()) { setErr('Nhập lý do huỷ'); return; }
    setBusy(true);
    try { await api.post(phieu.ref.startsWith('kho.nhap') ? '/api/v1/kho/phieu-nhap/huy' : '/api/v1/kho/phieu-xuat/huy', { docKey: phieu.docKey, reason: lyDo.trim() }); onDone(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal small title={`Huỷ ${phieu.ref.startsWith('kho.nhap') ? 'phiếu nhập kho' : 'phiếu xuất kho'} ${phieu.docNo}`} onClose={onClose}
      footer={<><button className="btn btn-danger" disabled={busy} title={busy ? 'Đang huỷ…' : undefined} onClick={() => void go()}>Huỷ phiếu</button><button onClick={onClose}>Đóng</button></>}>
      <div className="field"><label>Lý do huỷ</label><input className={`input${err ? ' input-error' : ''}`} value={lyDo} onChange={(e) => { setLyDo(e.target.value); setErr(null); }} autoFocus /></div>
      {err && <div className="text-bad">{err}</div>}
    </Modal>
  );
}

// [2026-12-07 Nguyễn Văn Thủy] KHO08 / KHO09 — một form lập phiếu nhập kho khác / phiếu xuất kho khác: dòng có mã hàng, chi nhánh (của phiếu),
//   phân kho TỪNG DÒNG (trống = kho đầu phiếu), lô; lý do theo danh mục Mục đích nhập xuất; lý do nhập trước / xuất trước bắt buộc đối tượng (đóng góp)
interface DongPhieu { lineKey: string; sku: string; name: string; unit: string; qty: number; price: number; warehouseCode: string; lotNo: string; expDate: string }
const dongMoi = (): DongPhieu => ({ lineKey: newIdempotencyKey().slice(0, 12), sku: '', name: '', unit: '', qty: 1, price: 0, warehouseCode: '', lotNo: '', expDate: '' });

interface GoiYTk { counter: { code: string; name: string; source: string }; lines: { sku: string; debit: string; credit: string; debitName: string; creditName: string}[]; errors: string[] }

function PhieuKhoForm({ huong, onClose, onSaved }: { huong: Huong; onClose: () => void; onSaved: () => void }) {
  const nhap = huong === 'nhap';
  const [key] = useState(() => `${nhap ? 'nk' : 'xk'}-${newIdempotencyKey()}`);
  const ly = useQuery({ queryKey: ['kho-ly-do', huong], queryFn: () => api.get<LyDo[]>('/api/v1/kho/phieu/ly-do', { huong }) });
  const [v, setV] = useState({ docDate: today(), branchCode: workBranch.get() || '', warehouseCode: '', purposeCode: '', partnerCode: '', partnerName: '', description: '', counterAccount: '' });
  const [lines, setLines] = useState<DongPhieu[]>([dongMoi()]);
  const [loi, setLoi] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const md = (ly.data ?? []).find((x) => x.code === v.purposeCode);
  // [2026-12-07 06:00 PM Nguyễn Văn Thủy] HT — kế toán NHÌN THẤY Nợ / Có trên từng dòng: TK kho theo Quy tắc hạch toán (ACC41),
  // TK đối ứng theo mục đích, sửa được ở ô "TK đối ứng". Đổi lý do / mã hàng / TK là tính lại ngay (không lưu) (đóng góp)
  const skus = [...new Set(lines.map((l) => l.sku.trim()).filter(Boolean))].sort();
  const goiY = useQuery({
    queryKey: ['kho-goi-y-tk', huong, v.purposeCode, v.counterAccount, v.docDate, skus.join(',')], enabled: Boolean(v.purposeCode || v.counterAccount),
    queryFn: () => api.post<GoiYTk>('/api/v1/posting/goi-y-tai-khoan', { direction: nhap ? 'increase' : 'decrease', purposeCode: v.purposeCode || undefined, counterAccount: v.counterAccount || undefined, skus, docDate: v.docDate }),
  });
  const tkDong = (sku: string) => goiY.data?.lines.find((x) => x.sku === sku.trim());
  const setLine = (i: number, p: Partial<DongPhieu>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const theoMa = async (i: number, sku: string) => {
    if (!sku.trim()) return;
    try {
      const p = await api.get<{ name: string; unit: string }>(`/api/v1/catalog/products/${encodeURIComponent(sku.trim())}`);
      setLine(i, { name: p.name, unit: p.unit });
    } catch { setLoi((o) => ({ ...o, [`sku${i}`]: 'Không có mã hàng này' })); }
  };
  const ghi = async () => {
    const e: Record<string, string> = {};
    if (!v.branchCode) e.branchCode = 'Chọn đơn vị';
    if (!v.purposeCode) e.purposeCode = nhap ? 'Chọn lý do nhập' : 'Chọn lý do xuất';
    if (md?.doiTuong && !v.partnerCode) e.partnerCode = `Chọn ${md.doiTuong}`;
    const dung = lines.filter((l) => l.sku.trim());
    if (!dung.length) e.sku0 = 'Nhập ít nhất một mã hàng';
    lines.forEach((l, i) => { if (l.sku.trim() && !(l.qty > 0)) e[`qty${i}`] = 'Số lượng phải lớn hơn 0'; });
    setLoi(e);
    if (Object.keys(e).length) return;
    setBusy(true); setErr(null);
    try {
      const dau = { key, docDate: v.docDate, branchCode: v.branchCode, warehouseCode: v.warehouseCode || undefined, purposeCode: v.purposeCode, partnerCode: v.partnerCode || undefined, description: v.description, counterAccount: v.counterAccount || undefined };
      const ls = dung.map((l) => ({ lineKey: l.lineKey, sku: l.sku.trim(), name: l.name, unit: l.unit, qty: l.qty, lotNo: l.lotNo || undefined, expDate: l.expDate || undefined, warehouseCode: l.warehouseCode || undefined }));
      if (nhap) await api.post('/api/v1/kho/phieu-nhap', { ...dau, partnerName: v.partnerName, lines: ls.map((l, i) => ({ ...l, price: dung[i]!.price })) });
      else await api.post('/api/v1/kho/phieu-xuat', { ...dau, receiverName: v.partnerName, lines: ls });
      onSaved();
    } catch (x) { setErr(errorText(x)); } finally { setBusy(false); }
  };
  const tong = lines.reduce((s, l) => s + Math.round(l.qty * l.price), 0);
  return (
    <Modal wide title={nhap ? 'Phiếu nhập kho' : 'Phiếu xuất kho'} helpKey={nhap ? 'phieu-nhap-kho' : 'phieu-xuat-kho'} onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={busy} title={busy ? 'Đang ghi…' : nhap ? 'Ghi phiếu: tăng tồn kho, hạch toán theo lý do nhập' : 'Ghi phiếu: giảm tồn kho (kiểm tồn từng phân kho), giá vốn tính cuối kỳ'} onClick={() => void ghi()}>Ghi</button><button onClick={onClose}>Đóng</button></>}>
      <div style={{ gridColumn: '1 / -1', display: 'block', width: '100%' }}>
      <div className="grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        <div className="field"><label title={`Lý do ${nhap ? 'nhập' : 'xuất'} = danh mục Mục đích nhập xuất (tài khoản đối ứng khai ở đó)`}>Lý do {nhap ? 'nhập' : 'xuất'}</label>
          <select className={`input${loi.purposeCode ? ' input-error' : ''}`} value={v.purposeCode} onChange={(e) => { setV({ ...v, purposeCode: e.target.value }); setLoi((o) => ({ ...o, purposeCode: '', partnerCode: '' })); }}>
            <option value="">— Chọn —</option>
            {(ly.data ?? []).map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
          </select>
          {loi.purposeCode ? <small className="text-bad">{loi.purposeCode}</small> : <small><Link to="/cau-hinh/quy-tac-hach-toan" target="_blank" title="Thêm lý do mới ở Quy tắc hạch toán → Mục đích nhập xuất">+ Thêm lý do</Link></small>}
        </div>
        <div className="field"><label>Ngày {nhap ? 'nhập' : 'xuất'}</label><input type="date" className="input" value={v.docDate} onChange={(e) => setV({ ...v, docDate: e.target.value })} /></div>
        <div className="field"><label title="Chi nhánh của phiếu — mọi dòng thuộc chi nhánh này">Chi nhánh</label><BranchPicker activeOnly className={loi.branchCode ? 'input-error' : undefined} value={v.branchCode} onChange={(c) => { setV({ ...v, branchCode: c.trim(), warehouseCode: '' }); setLines((ls) => ls.map((l) => ({ ...l, warehouseCode: '' }))); setLoi((o) => ({ ...o, branchCode: '' })); }} />{loi.branchCode && <small className="text-bad">{loi.branchCode}</small>}</div>
        <div className="field"><label title="Kho đầu phiếu: dòng không chọn phân kho riêng thì theo kho này">Phân kho (đầu phiếu)</label><ChonKho branchCode={v.branchCode} value={v.warehouseCode} onChange={(c) => setV({ ...v, warehouseCode: c })} /></div>
        {md?.doiTuong
          ? <div className="field"><label title={`Lý do "${md.name}": chứng từ ${nhap ? 'mua' : 'bán'} lập sau đối chiếu theo đối tượng này`}>{md.doiTuong === 'nhà cung cấp' ? 'Nhà cung cấp (*)' : 'Khách hàng (*)'}</label>
              <div className={loi.partnerCode ? 'input-error' : ''}><PartnerPicker kind={md.doiTuong === 'nhà cung cấp' ? 'supplier' : 'customer'} value={v.partnerCode} onChange={(c) => { setV({ ...v, partnerCode: c }); setLoi((o) => ({ ...o, partnerCode: '' })); }} placeholder={`Chọn ${md.doiTuong}`} /></div>
              {loi.partnerCode && <small className="text-bad">{loi.partnerCode}</small>}</div>
          : <div className="field"><label>{nhap ? 'Người giao' : 'Người nhận'}</label><input className="input" value={v.partnerName} onChange={(e) => setV({ ...v, partnerName: e.target.value })} /></div>}
        <div className="field"><label>Diễn giải</label><input className="input" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></div>
        <div className="field"><label title={`TK ${nhap ? 'Có' : 'Nợ'} đối ứng với TK kho — để trống thì theo lý do (Mục đích nhập xuất); chọn TK khác khi nghiệp vụ thực tế khác`}>TK đối ứng</label>
          <AccountPicker postingOnly value={v.counterAccount} onChange={(c) => setV({ ...v, counterAccount: c })} placeholder={goiY.data?.counter.code ? `${goiY.data.counter.code} — ${goiY.data.counter.source}` : 'Theo lý do'} />
          {goiY.data?.errors.length ? <small className="text-bad">{goiY.data.errors[0]}</small> : v.counterAccount ? <small><button type="button" className="btn btn-sm btn-link" title="Bỏ TK tự chọn, lấy lại TK theo lý do" onClick={() => setV({ ...v, counterAccount: '' })}>Lấy lại theo lý do</button></small> : null}
        </div>
      </div>
      {v.purposeCode === 'NHAP-CHO-MUA' && <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>Hàng về trước chứng từ: ghi giá tạm tính (để 0 nếu chưa biết). Có hoá đơn thì bấm <b>Lập chứng từ mua</b> ở phiếu này — giá thực cập nhật vào phiếu, không nhập kho lần hai.</div>}
      <table className="grid-table" style={{ marginTop: 8 }}>
        <thead><tr><th>Mã hàng</th><th>Tên hàng</th><th>ĐVT</th><th title="Phân kho của dòng — trống = phân kho đầu phiếu">Phân kho</th><th className="num">Số lượng</th>
          {nhap && <><th className="num" title="Đơn giá nhập (giá vốn) — để 0 nếu chưa biết, tính giá vốn sẽ định giá">Đơn giá</th><th className="num">Thành tiền</th></>}
          <th title={nhap ? 'Số lô hàng nhập' : 'Lô xuất — trống thì tự lấy lô hạn sớm nhất'}>Số lô</th><th>Hạn dùng</th>
          <th title="TK Nợ tự điền: nhập kho = TK kho (Quy tắc hạch toán); xuất kho = TK đối ứng">TK Nợ</th><th title="TK Có tự điền: nhập kho = TK đối ứng; xuất kho = TK kho (Quy tắc hạch toán)">TK Có</th></tr></thead>
        <tbody>{lines.map((l, i) => (
          <tr key={l.lineKey}>
            <td><input className={`input${loi[`sku${i}`] ? ' input-error' : ''}`} value={l.sku} title={loi[`sku${i}`]} onChange={(e) => { setLine(i, { sku: e.target.value }); setLoi((o) => ({ ...o, [`sku${i}`]: '' })); }} onBlur={(e) => void theoMa(i, e.target.value)} /></td>
            <td><input className="input" value={l.name} onChange={(e) => setLine(i, { name: e.target.value })} /></td>
            <td><input className="input" style={{ width: 70 }} value={l.unit} onChange={(e) => setLine(i, { unit: e.target.value })} /></td>
            <td style={{ minWidth: 130 }}><ChonKho branchCode={v.branchCode} value={l.warehouseCode} onChange={(c) => setLine(i, { warehouseCode: c })} /></td>
            <td><input className={`input num${loi[`qty${i}`] ? ' input-error' : ''}`} title={loi[`qty${i}`]} style={{ width: 90 }} type="number" value={l.qty} onChange={(e) => setLine(i, { qty: Number(e.target.value) })} /></td>
            {nhap && <><td><input className="input num" style={{ width: 110 }} type="number" value={l.price} onChange={(e) => setLine(i, { price: Number(e.target.value) })} /></td>
              <td className="num">{n0(Math.round(l.qty * l.price))}</td></>}
            <td><input className="input" style={{ width: 100 }} value={l.lotNo} onChange={(e) => setLine(i, { lotNo: e.target.value })} /></td>
            <td><input type="date" className="input" value={l.expDate} onChange={(e) => setLine(i, { expDate: e.target.value })} /></td>
            <td className="mono" title={tkDong(l.sku) ? `${tkDong(l.sku)!.debit} ${tkDong(l.sku)!.debitName}` : 'Chọn lý do và mã hàng để xem TK'}>{tkDong(l.sku)?.debit ?? ''}</td>
            <td className="mono" title={tkDong(l.sku) ? `${tkDong(l.sku)!.credit} ${tkDong(l.sku)!.creditName}` : 'Chọn lý do và mã hàng để xem TK'}>{tkDong(l.sku)?.credit ?? ''}</td>
          </tr>))}
        </tbody>
        <tfoot><tr><td colSpan={nhap ? 6 : 5}><button className="btn btn-sm btn-link" onClick={() => setLines((ls) => [...ls, dongMoi()])}>+ Thêm dòng</button></td>{nhap && <td className="num"><b>{n0(tong)}</b></td>}<td colSpan={4} /></tr></tfoot>
      </table>
      {err && <ErrorBox error={err} />}
      </div>
    </Modal>
  );
}
