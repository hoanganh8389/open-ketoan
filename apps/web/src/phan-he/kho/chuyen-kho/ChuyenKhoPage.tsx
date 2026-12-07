// [2026-11-10 08:30 PM Nguyễn Văn Thủy] PHASE-026 — KHO01 chạy API thật: lưu là xuất, thủ kho nhập xác nhận, từ chối, huỷ; bảng lọc trái như MH11 (đóng góp)
/**
 * Phiếu chuyển kho (KHO01) — lập trên phần mềm kế toán (phần mềm kế toán là gốc). API: /api/v1/kho/transfers.
 *   Bảng lọc bên trái: ngày, chi nhánh + mã kho (xuất hoặc nhập), trạng thái, tìm số phiếu / mã hàng / diễn giải.
 *   Thao tác: + Thêm (chi nhánh đang làm việc điền sẵn) · Xem / Sửa · Nhận hàng (thủ kho nhập) · Bỏ nhận · Từ chối · Huỷ · In.
 *   Ghi phiếu = xuất (tồn bên chuyển giảm ngay); nhận hàng = nhập (tồn bên nhận tăng theo số thực nhận).
 * Phiếu chuyển từ website bán hàng vẫn vào sổ qua cầu nối — xem ở Bảng kê chuyển kho (HH01).
 */
import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { today } from '@/lib/format';
import { workBranch } from '@/lib/workBranch';
import { dongChungTu } from '@/lib/trangThai';
import { useThemTuDiaChi } from '@/lib/themNhanh';
import { useThaoTac } from '@/lib/manHinh';
import { PageHeader } from '@/components/PageHeader';
import { FilterLayout } from '@/components/ReportPanel';
import { BranchSelect, DateRange } from '@/components/filters';
import { DataGrid } from '@/components/DataGrid';
import { ErrorBox, Loading, openNextInEdit } from '@/components/ui';
import { PrintButton } from '@/components/print';
import { TRADE_TEMPLATES } from '@/components/phieu-hang/printTemplates';
import { ckApi, qtyText, statusClass, statusText, toPrintDoc, viDate, type CkDoc, type CkInput } from './api';
import { PhieuChuyenKhoForm } from './PhieuChuyenKhoForm';
import { NhanHangModal } from './NhanHangModal';
import './chuyen-kho.css';

const monthStart = () => `${today().slice(0, 8)}01`;
/** Phiếu mới: chi nhánh xuất = chi nhánh đang làm việc; chưa chọn thì chi nhánh đầu tiên đang lọc. */
const emptyDoc = (filterBranches = ''): CkDoc => ({
  id: '', docNo: '', docDate: today(), fromBranchCode: workBranch.get() || (filterBranches !== '-' ? filterBranches.split(',')[0] ?? '' : ''), fromWarehouse: '', toBranchCode: '', toWarehouse: '', note: '',
  status: 'draft', lines: [], totalQty: 0, totalReceived: 0, short: false,
});

/** [2026-11-15 Nguyễn Văn Thủy] trạng thái từng đầu: [chữ, lớp nhãn, chú thích] (đóng góp) */
function dauXuat(r: CkDoc): [string, string, string] {
  if (r.adjust) return ['Đang điều chỉnh', 'badge-warn', `Lý do: ${r.adjust.reason} — sổ còn theo bản đã duyệt`];
  if (r.status === 'draft') return ['Nháp', 'badge-gray', 'Chưa trừ tồn, chưa vào sổ'];
  if (r.status === 'cancelled') return ['Đã huỷ', 'badge-bad', 'Đã đảo bút toán'];
  if (r.status === 'rejected') return ['Trả lại tồn', 'badge-bad', 'Bên nhận từ chối: đầu xuất đã huỷ'];
  return ['Đã duyệt xuất', 'badge-ok', r.adjustments?.some((h) => h.kind === 'adjust') ? 'Có điều chỉnh đã duyệt (xem lịch sử trên phiếu)' : 'Đã trừ tồn bên chuyển'];
}
function dauNhan(r: CkDoc): [string, string, string] {
  if (r.status === 'draft' || r.status === 'cancelled') return ['—', 'badge-gray', r.status === 'draft' ? 'Bên xuất chưa duyệt xuất' : 'Phiếu đã huỷ'];
  if (r.status === 'rejected') return ['Từ chối', 'badge-bad', r.receivedNote || ''];
  if (r.adjust) return r.adjust.both ? [r.adjust.confirmedBy ? 'Đã xác nhận điều chỉnh' : 'Chờ xác nhận điều chỉnh', 'badge-warn', 'Điều chỉnh hai đầu: bên nhận xác nhận rồi mới duyệt'] : ['Khoá nhận', 'badge-warn', 'Bên xuất đang điều chỉnh'];
  if (r.status === 'shipped') return ['Chờ nhận', 'badge-warn', 'Hàng đang chuyển'];
  return r.short ? ['Nhận thiếu', 'badge-warn', r.receivedNote || ''] : ['Đã nhận', 'badge-ok', r.adjustments?.some((h) => h.kind === 'chenh_lech') ? 'Có biên bản chênh lệch' : ''];
}

export function ChuyenKhoPage() {
  const tt = useThaoTac('kho.chuyen-kho'); // [2026-11-13 05:30 PM kiennt] PHAN-QUYEN — bản thử: nút theo thao tác đã đăng ký của màn KHO01 (đóng góp)
  const qc = useQueryClient();
  const [f, setF] = useState({ from: monthStart(), to: today(), branchCodes: '', warehouses: '', status: '', search: '' });
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  const [search, setSearch] = useState('');
  const [sel, setSel] = useState<CkDoc | null>(null);
  const [editing, setEditing] = useState<CkDoc | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [receiving, setReceiving] = useState<CkDoc | null>(null);
  // [2026-11-11 Nguyễn Văn Thủy] tích nhiều phiếu → Nhận đủ hàng loạt; nửa dưới hiện dòng hàng phiếu đang chọn (đóng góp)
  const [tich, setTich] = useState<Set<string>>(new Set());
  const [bao, setBao] = useState<string | null>(null);
  const [nhanLoat, setNhanLoat] = useState(false);
  const exportRef = useRef<(() => void) | null>(null);
  // [2026-11-26 kiennt] NT-MH-019 — mở từ đề nghị chuyển hàng (MH19): ?tu-de-nghi=<id>&cn=<chi nhánh xuất> → phiếu mới điền sẵn;
  // phiếu đó duyệt xuất (trong lần mở này) thì đánh dấu đề nghị "Đã lên phiếu". Gọi thẳng API đề nghị, không import mã phân hệ Mua hàng (đóng góp)
  const [urlParams] = useSearchParams();
  const tuDeNghi = useRef<{ id: string; code: string; docId?: string } | null>(null);
  const daMo = useRef('');
  useEffect(() => {
    const id = urlParams.get('tu-de-nghi'); const cn = urlParams.get('cn') ?? '';
    if (!id || !tt.them || daMo.current === id) return;
    daMo.current = id;
    type DeNghi = { id: string; code: string; status: string; fromBranch: string; fromWarehouse: string; toBranch: string; toWarehouse: string; lines: { sku: string; name: string; unit: string; qty: number; note?: string }[] };
    void api.get<DeNghi[]>('/api/v1/stock/transfer-requests', { from: '2000-01-01', to: today(), status: 'open', branchCode: cn || undefined }).then((ds) => {
      const r = ds.find((x) => x.id === id);
      if (!r) { setBao('Không tìm thấy đề nghị chuyển hàng đang chờ lên phiếu (có thể đã lên phiếu / đã huỷ).'); return; }
      tuDeNghi.current = { id: r.id, code: r.code };
      save.reset();
      setEditing({ ...emptyDoc(), fromBranchCode: r.fromBranch, fromWarehouse: r.fromWarehouse, toBranchCode: r.toBranch, toWarehouse: r.toWarehouse, note: `Theo đề nghị chuyển ${r.code}`,
        lines: r.lines.map((l, i) => ({ lineKey: `dn${i + 1}`, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, ...(l.note ? { note: l.note } : {}) })) });
      setFormKey((k) => k + 1);
    }).catch((e) => setBao(`Không mở được đề nghị chuyển hàng: ${errorText(e)}`));
  }, [urlParams, tt.them]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Phiếu lập từ đề nghị đã duyệt xuất → đề nghị "Đã lên phiếu" (một lần). */
  const danhDauDeNghi = (d: CkDoc) => {
    const dn = tuDeNghi.current; if (!dn) return;
    if (!dn.docId) dn.docId = d.id;
    if (dn.docId !== d.id || d.status === 'draft' || d.status === 'cancelled') return;
    tuDeNghi.current = null;
    void api.post(`/api/v1/stock/transfer-requests/${encodeURIComponent(dn.id)}/done`)
      .then(() => { setBao(`Đề nghị ${dn.code} đã chuyển sang Đã lên phiếu (phiếu ${d.docNo}).`); void qc.invalidateQueries({ queryKey: ['ton-max'] }); })
      .catch((e) => setBao(`Phiếu ${d.docNo} đã ghi, nhưng chưa đánh dấu được đề nghị ${dn.code}: ${errorText(e)} — đánh dấu ở MH19.`));
  };
  const params = {
    from: f.from, to: f.to, ...(f.branchCodes && f.branchCodes !== '-' ? { branchCodes: f.branchCodes } : {}), ...(f.warehouses ? { warehouses: f.warehouses } : {}),
    ...(f.status ? { status: f.status } : {}), ...(f.search ? { search: f.search } : {}),
  };
  const q = useQuery({ queryKey: ['kho-transfers', params], queryFn: () => ckApi.list(params) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['kho-transfers'] });
  const after = (d: CkDoc) => { setSel(d); void refresh(); void qc.invalidateQueries({ queryKey: ['kho-transfer-stock'] }); };

  const save = useMutation({
    mutationFn: ({ d }: { d: CkInput; close: boolean }) => (editing?.id ? ckApi.update(editing.id, d) : ckApi.create(d)),
    onSuccess: (saved, { close }) => { after(saved); danhDauDeNghi(saved); if (close) setEditing(null); else { setEditing(saved); setFormKey((k) => k + 1); } },
  });
  const receive = useMutation({
    mutationFn: (b: Parameters<typeof ckApi.receive>[1]) => ckApi.receive(receiving!.id, b),
    onSuccess: (d) => { after(d); setReceiving(null); if (editing?.id === d.id) { setEditing(d); setFormKey((k) => k + 1); } },
  });
  const act = useMutation({
    mutationFn: (p: { kind: 'unreceive' | 'reject' | 'cancel'; id: string; reason?: string }) =>
      p.kind === 'unreceive' ? ckApi.unreceive(p.id) : p.kind === 'reject' ? ckApi.reject(p.id, p.reason ?? '') : ckApi.cancel(p.id, p.reason ?? ''),
    onSuccess: after,
  });
  // [2026-11-15 Nguyễn Văn Thủy] thao tác trên phiếu đang mở (duyệt xuất, điều chỉnh, xác nhận, phiếu điện tử): xong thì mở lại đúng phiếu (đóng góp)
  const run = useMutation({
    mutationFn: (fn: () => Promise<CkDoc>) => fn(),
    onSuccess: (d) => { after(d); danhDauDeNghi(d); setEditing(d); setFormKey((k) => k + 1); },
  });
  useThemTuDiaChi(() => { if (!tt.them) return; setEditing(emptyDoc(f.branchCodes)); setFormKey((k) => k + 1); });
  /** Nhận đủ hàng loạt: mỗi phiếu chờ nhận đã tích nhận đủ số lượng xuất; phiếu lỗi báo riêng. */
  const nhanDu = async () => {
    const list = rows.filter((r) => tich.has(r.id) && r.status === 'shipped' && !r.adjust);
    if (!list.length || !window.confirm(`Xác nhận NHẬN ĐỦ ${list.length} phiếu chuyển kho (ngày nhận hôm nay)? Tồn bên nhận sẽ cộng.`)) return;
    setNhanLoat(true); setBao(null);
    const loi: string[] = [];
    let ok = 0;
    for (const r of list) {
      try { await ckApi.receive(r.id, { receivedDate: today(), lines: r.lines.map((l) => ({ lineKey: l.lineKey, receivedQty: l.qty })), note: '' }); ok++; } catch (e) { loi.push(`${r.docNo}: ${errorText(e)}`); }
    }
    setNhanLoat(false); setTich(new Set());
    void qc.invalidateQueries({ queryKey: ['kho-transfers'] });
    setBao(`Đã nhận đủ ${ok} phiếu.${loi.length ? ` ${loi.length} phiếu chưa nhận được — ${loi.slice(0, 5).join('; ')}` : ''}`);
  };
  const open = async (row: CkDoc, edit = false) => { if (edit) openNextInEdit(); setEditing(await ckApi.get(row.id)); setFormKey((k) => k + 1); };
  const openReceive = async (row: CkDoc) => { receive.reset(); setReceiving(await ckApi.get(row.id)); };
  const ask = (text: string, need = false) => { const r = window.prompt(text, ''); if (r === null) return null; if (need && !r.trim()) { window.alert('Cần ghi lý do'); return null; } return r.trim(); };

  const rows = q.data ?? [];
  const live = sel && sel.status !== 'cancelled' && sel.status !== 'rejected';
  return (
    <div className="page">
      <PageHeader title="Phiếu chuyển kho" code="KHO01" helpKey="kho-phieu-chuyen-kho"
        subtitle="Ghi phiếu là xuất kho (trừ tồn bên chuyển ngay); thủ kho nhập xác nhận thì nhập kho bên nhận theo số thực nhận. Lô hạn sớm trước tự gợi ý, sửa được." />
      <FilterLayout
        onSearch={() => set({ search: search.trim() })}
        filters={
          <form className="rp-form" onSubmit={(e) => { e.preventDefault(); set({ search: search.trim() }); }}>
            <DateRange from={f.from} to={f.to} onChange={(from, to) => set({ from, to })} remember={false} />
            <BranchSelect value={f.branchCodes} onChange={(branchCodes) => set({ branchCodes })} warehouses={{ value: f.warehouses, onChange: (warehouses) => set({ warehouses }) }} />
            <div className="field"><label title="Chờ nhận = đã xuất, thủ kho nhập chưa xác nhận">Trạng thái</label>
              <select className="select input" value={f.status} onChange={(e) => set({ status: e.target.value })}>
                <option value="">Mọi trạng thái</option><option value="draft">Nháp</option><option value="pending">Đã xuất, chờ nhận</option><option value="received">Đã nhận</option>
                <option value="rejected">Bên nhận từ chối</option><option value="cancelled">Đã huỷ</option>
              </select>
            </div>
            <div className="field"><label>Số phiếu / mã hàng</label><input className="input" placeholder="Số phiếu, mã hàng, diễn giải" value={search} onChange={(e) => setSearch(e.target.value)} onBlur={() => set({ search: search.trim() })} /></div>
          </form>
        }
      >
        <div className="card">
          <div className="row ck-toolbar">
            {tt.them && <button className="btn btn-sm btn-primary" onClick={() => { save.reset(); setEditing(emptyDoc(f.branchCodes)); setFormKey((k) => k + 1); }} title="Lập phiếu mới — chi nhánh xuất điền sẵn chi nhánh đang làm việc">+ Thêm</button>}
            <button className="btn btn-sm" disabled={!sel} onClick={() => sel && void open(sel, Boolean(live) && tt.sua)}>{live && tt.sua ? 'Sửa' : 'Xem'}</button>
            {tt.nhan && <button className="btn btn-sm" disabled={!sel || sel.status !== 'shipped'} title="Thủ kho nhập xác nhận đã nhận hàng (nhận đủ hoặc ghi số thực nhận)" onClick={() => sel && void openReceive(sel)}>Nhận hàng</button>}
            {tt.nhan && <button className="btn btn-sm" disabled={!sel || sel.status !== 'received' || act.isPending} title="Huỷ phần nhập (tồn bên nhận trả lại), phiếu về chờ nhận"
              onClick={() => sel && window.confirm(`Bỏ xác nhận nhận phiếu ${sel.docNo}? Tồn bên nhận sẽ trừ lại.`) && act.mutate({ kind: 'unreceive', id: sel.id })}>Bỏ nhận</button>}
            {tt.huy && <button className="btn btn-sm" disabled={!sel || sel.status !== 'shipped' || act.isPending} title="Bên nhận không nhận: huỷ phần xuất, tồn bên chuyển được trả lại"
              onClick={() => { if (!sel) return; const r = ask(`Từ chối nhận phiếu ${sel.docNo} — lý do:`, true); if (r !== null) act.mutate({ kind: 'reject', id: sel.id, reason: r }); }}>Từ chối</button>}
            {tt.huy && <button className="btn btn-sm" disabled={!live || act.isPending} title="Huỷ cả phần xuất và phần nhập (đảo bút toán bằng số âm), giữ phiếu để tra cứu"
              onClick={() => { if (!sel) return; const r = ask(`Huỷ phiếu chuyển kho ${sel.docNo}? Tồn hai bên trả lại như trước khi chuyển.\nLý do huỷ:`); if (r !== null) act.mutate({ kind: 'cancel', id: sel.id, reason: r }); }}>Huỷ phiếu</button>}
            <PrintButton small screen="KHO01" templates={TRADE_TEMPLATES.transfer!} disabled={!sel} title="In phiếu đang chọn" getDocs={async () => (sel ? [toPrintDoc(await ckApi.get(sel.id))] : [])} />
            {tt.nhan && <button className="btn btn-sm" disabled={nhanLoat || !rows.some((r) => tich.has(r.id) && r.status === 'shipped' && !r.adjust)}
              title="Thủ kho nhập: xác nhận NHẬN ĐỦ số lượng các phiếu chờ nhận đã tích (ngày nhận = hôm nay). Nhận thiếu thì mở từng phiếu, bấm Nhận hàng."
              onClick={() => void nhanDu()}>{nhanLoat ? 'Đang nhận…' : `Nhận đủ ${rows.filter((r) => tich.has(r.id) && r.status === 'shipped' && !r.adjust).length || ''} phiếu đã tích`}</button>}
            <button className="btn btn-sm btn-nap" onClick={() => void q.refetch()} title="Làm mới dữ liệu từ máy chủ"><RefreshCw size={14} /> Làm mới</button>
            <button className="btn btn-sm" onClick={() => exportRef.current?.()}>Xuất Excel</button>
            <span className="muted" style={{ marginLeft: 'auto', fontSize: 12 }}>Phiếu chuyển từ website xem ở <Link to="/bao-cao/chuyen-kho">Bảng kê chuyển kho (HH01)</Link></span>
          </div>
          {bao && <div className="alert alert-ok" style={{ margin: '6px 0' }}>{bao}</div>}
          <ErrorBox error={q.error ? errorText(q.error) : act.error ? errorText(act.error) : null} />
          {q.isLoading ? <Loading /> : (
            <DataGrid
              storageKey="kho01-phieu-chuyen-v2" exportName={`phieu-chuyen-kho-${f.from}-${f.to}`} exportRef={exportRef}
              rows={rows} rowKey={(r) => r.id} onSelect={setSel} onRowDoubleClick={(r) => void open(r)} maxHeight="calc(100vh - 480px)"
              rowClassName={(r) => dongChungTu(r.status)} footerLabel="Cộng"
              emptyText='Chưa có phiếu chuyển kho trong khoảng này — bấm "+ Thêm"'
              columns={[
                { key: 'tich', noFilter: true, noSort: true, width: 46, value: () => '',
                  header: <label className="checkbox" title="Tích tất cả phiếu đang hiện"><input type="checkbox" checked={rows.length > 0 && rows.every((r) => tich.has(r.id))} onChange={(e) => setTich(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /> Chọn</label>,
                  render: (r) => <input type="checkbox" checked={tich.has(r.id)} onClick={(e) => e.stopPropagation()} onChange={(e) => setTich((t) => { const n = new Set(t); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })} /> },
                { key: 'docDate', header: 'Ngày chứng từ', title: 'Ngày xuất', type: 'date', width: 95 },
                { key: 'docNo', header: 'Số chứng từ', title: 'Số phiếu chuyển kho', type: 'code', width: 115 },
                // [2026-11-15 Nguyễn Văn Thủy] hai đầu tách rõ: Xuất từ / Nhập vào gộp chi nhánh · kho; trạng thái riêng từng đầu; phiếu điện tử (đóng góp)
                { key: 'from', header: 'Xuất từ', title: 'Chi nhánh · phân kho giao hàng', type: 'code', width: 150, value: (r) => [r.fromBranchCode, r.fromWarehouse].filter(Boolean).join(' · ') },
                { key: 'to', header: 'Nhập vào', title: 'Chi nhánh · phân kho nhận hàng', type: 'code', width: 150, value: (r) => [r.toBranchCode, r.toWarehouse].filter(Boolean).join(' · ') },
                { key: 'outState', header: 'Đầu xuất', title: 'Nháp (chưa trừ tồn) · Đã duyệt xuất · Đang điều chỉnh · Đã huỷ', width: 130, value: (r) => dauXuat(r)[0], render: (r) => { const [t, c, tip] = dauXuat(r); return <span className={`badge ${c}`} title={tip}>{t}</span>; } },
                { key: 'inState', header: 'Đầu nhận', title: 'Chưa nhận được (nháp) · Chờ nhận · Khoá nhận (bên xuất đang điều chỉnh) · Đã nhận · Nhận thiếu · Từ chối', width: 140, value: (r) => dauNhan(r)[0], render: (r) => { const [t, c, tip] = dauNhan(r); return <span className={`badge ${c}`} title={tip}>{t}</span>; } },
                { key: 'totalQty', header: 'SL xuất', title: 'Tổng số lượng xuất (đơn vị tính tồn kho)', type: 'number', width: 85, sum: true },
                { key: 'totalReceived', header: 'SL nhận', title: 'Tổng số thủ kho nhập xác nhận; trống = chưa nhận', type: 'number', width: 85, sum: true, value: (r) => (r.status === 'received' ? r.totalReceived : null) },
                { key: 'einvoice', header: 'Phiếu điện tử', title: 'Số phiếu xuất kho kiêm vận chuyển nội bộ điện tử đã phát hành', type: 'code', width: 110, value: (r) => r.einvoice?.no ?? '' },
                { key: 'lines', header: 'Số dòng', title: 'Số dòng hàng trên phiếu', type: 'number', width: 70, hidden: true, value: (r) => r.lines.length },
                { key: 'status', header: 'Trạng thái chung', title: 'Trạng thái gộp của phiếu', width: 135, hidden: true, value: (r) => statusText(r), render: (r) => <span className={`badge ${statusClass(r)}`}>{statusText(r)}</span> },
                { key: 'receivedDate', header: 'Ngày nhận', title: 'Ngày thủ kho nhập xác nhận', type: 'date', width: 95 },
                { key: 'note', header: 'Diễn giải', title: 'Diễn giải của phiếu; khi nhận thiếu / từ chối thì kèm ghi chú bên nhận', width: 220, value: (r) => [r.note, r.receivedNote].filter(Boolean).join(' · ') },
                { key: 'createdBy', header: 'Người lập', title: 'Người lập phiếu', width: 120, hidden: true },
                { key: 'receivedBy', header: 'Người nhận', title: 'Người xác nhận nhận hàng', width: 120, hidden: true },
              ]}
            />
          )}
          {sel && rows.some((r) => r.id === sel.id) && (
            <div className="card ct-duoi">
              <div className="ct-duoi-head" style={{ cursor: 'default' }}><b>Chi tiết · {sel.docNo}</b><span className="muted">bấm đúp phiếu ở trên để mở</span></div>
              <DataGrid storageKey="kho01-chi-tiet-v1" rows={sel.lines} rowKey={(l) => l.lineKey} maxHeight="210px" footerLabel="Cộng"
                columns={[
                  { key: 'sku', header: 'Mã hàng', type: 'code', width: 120 },
                  { key: 'name', header: 'Tên hàng', width: 300 },
                  { key: 'unit', header: 'ĐVT', width: 70 },
                  { key: 'lotNo', header: 'Số lô', type: 'code', width: 110 },
                  { key: 'expDate', header: 'Hạn dùng', type: 'date', width: 95 },
                  { key: 'qty', header: 'SL xuất', type: 'number', width: 90, sum: true },
                  { key: 'receivedQty', header: 'SL nhận', type: 'number', width: 90, sum: true, value: (l) => (sel.status === 'received' ? l.receivedQty ?? l.qty : null) },
                  { key: 'note', header: 'Ghi chú', width: 200 },
                ]} />
            </div>
          )}
          {sel && <div className="muted ck-sel">Đang chọn {sel.docNo}: {viDate(sel.docDate)} · {sel.fromBranchCode}{sel.fromWarehouse ? ` · ${sel.fromWarehouse}` : ''} → {sel.toBranchCode}{sel.toWarehouse ? ` · ${sel.toWarehouse}` : ''} · {qtyText(sel.totalQty)} xuất{sel.status === 'received' ? ` · ${qtyText(sel.totalReceived)} nhận` : ''}</div>}
        </div>
      </FilterLayout>
      {editing && (
        <PhieuChuyenKhoForm key={formKey} value={editing} saving={save.isPending || run.isPending} error={save.error ?? run.error} onAction={(fn) => { save.reset(); run.mutate(fn); }}
          onSave={(d, close) => save.mutate({ d, close })} onClose={() => { setEditing(null); save.reset(); tuDeNghi.current = null; }}
          onReceive={editing.id ? () => void openReceive(editing) : undefined} />
      )}
      {receiving && <NhanHangModal doc={receiving} saving={receive.isPending} error={receive.error} onOk={(b) => receive.mutate(b)} onClose={() => setReceiving(null)} />}
    </div>
  );
}
