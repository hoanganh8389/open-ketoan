// [2026-12-24 05:40 PM Nguyễn Văn Thủy] LOAI-TRU — màn Bảng loại trừ nội bộ: chọn tháng + phạm vi, ma trận đơn vị × đơn vị (Khớp / Đang chuyển / Chưa khớp),
//   dòng theo loại, bấm ô xem chứng từ hai bên, lập bảng → gửi duyệt → duyệt / trả lại; số chỉ trên bảng, không ghi sổ (đóng góp)
/**
 * Nghiệp vụ: docs/nghiep-vu/70-loai-tru-noi-bo.md. API /api/v1/ke-toan/loai-tru-noi-bo (loai-tru-noi-bo.ts).
 *  - Chỉ loại trừ khi CẢ HAI bên trong phạm vi; ghép theo cặp đơn vị (gộp mọi TK nội bộ của cặp).
 *  - Chênh lệch không tự cân: "Đang chuyển" (phiếu chuyển tiền / chuyển kho chưa xác nhận nhận) hoặc "Chưa khớp".
 */
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { date, money } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { useScreenActions } from '@/lib/screenActions';
import { findDocByNo } from '@/lib/sourceDoc';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Loading, Modal } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { BranchMultiSelect, useBranches } from '@/components/filters';
import { DocumentDetail } from '../../../features/documents/DocumentDetail';

type TrangThaiO = 'khop' | 'dang_chuyen' | 'chua_khop';
type TrangThaiBang = 'nhap' | 'cho_duyet' | 'tra_lai' | 'da_duyet';
interface DonVi { code: string; name: string }
interface Dong { unitA: string; unitB: string; kind: string; kindName: string; amountA: number; amountB: number; matched: number; diff: number; inTransit: number; unmatched: number; state: TrangThaiO; accounts: { pos: 'a' | 'b'; account: string; amount: number }[] }
interface O { a: string; b: string; matched: number; inTransit: number; unmatched: number; kinds: string[]; state: TrangThaiO }
interface Tong { matched: number; inTransit: number; unmatched: number; pairs: number }
interface Lan { id: number; docNo: string; lan: number; status: TrangThaiBang; scope: string[]; period: { from: string; to: string; label: string }; totals: Tong; preparer: string; preparerActor: string; approver: string | null; at: string | null; sourceChanged: boolean }
interface Xem { period: { from: string; to: string; label: string }; scope: string[]; units: DonVi[]; rows: Dong[]; cells: O[]; totals: Tong; versions: Lan[] }
interface MotLan extends Lan { units: DonVi[]; rows: Dong[]; cells: O[]; history: { action: string; name: string; at: string; reason?: string }[] }
interface DongCt { kind: string; kindName: string; side: string; docNo: string; docType: string; date: string; branchCode: string; account: string; partnerCode: string; debit: number; credit: number; pending: boolean }
interface ChiTiet { lines: DongCt[]; truncated: boolean; units: DonVi[] }

const URL = '/api/v1/ke-toan/loai-tru-noi-bo';
const NHAN_O: Record<TrangThaiO, { text: string; cls: string }> = {
  khop: { text: 'Khớp', cls: 'badge badge-ok' }, dang_chuyen: { text: 'Đang chuyển', cls: 'badge badge-warn' }, chua_khop: { text: 'Chưa khớp', cls: 'badge badge-bad' },
};
const NHAN_BANG: Record<TrangThaiBang, { text: string; cls: string }> = {
  nhap: { text: 'Nháp', cls: 'badge badge-gray' }, tra_lai: { text: 'Trả lại', cls: 'badge badge-bad' }, cho_duyet: { text: 'Chờ duyệt', cls: 'badge badge-warn' }, da_duyet: { text: 'Đã duyệt', cls: 'badge badge-ok' },
};
const NHAN_LS: Record<string, string> = { lap: 'Lập bảng', gui: 'Gửi duyệt', duyet: 'Duyệt', tra_lai: 'Trả lại' };
const LINK = { background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'var(--brand-700)', textAlign: 'left' } as const;
const so = (v: number) => money(v, { blankZero: true });
const Chip = ({ s }: { s: TrangThaiO }) => <span className={NHAN_O[s].cls}>{NHAN_O[s].text}</span>;

export function LoaiTruNoiBoPage() {
  const { user } = useAuth();
  const tt = useScreenActions('ke-toan.loai-tru-noi-bo');
  const qc = useQueryClient();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [pham, setPham] = useState('');
  const { data: branches = [] } = useBranches();
  const ky = `year=${year}&month=${month}${pham ? `&branchCodes=${encodeURIComponent(pham)}` : ''}`;
  const q = useQuery({ queryKey: ['loai-tru-noi-bo', ky], queryFn: () => api.get<Xem>(`${URL}?${ky}`) });
  const [o, setO] = useState<{ a: string; b: string; kind?: string } | null>(null);
  const [xemLan, setXemLan] = useState<number | null>(null);
  const [traLai, setTraLai] = useState<Lan | null>(null);
  const lamMoi = () => qc.invalidateQueries({ queryKey: ['loai-tru-noi-bo'] });
  const lap = useMutation({ mutationFn: () => api.post(URL, { year, month, ...(pham ? { branchCodes: pham } : {}) }), onSuccess: lamMoi });
  const buoc = useMutation({ mutationFn: ({ id, b }: { id: number; b: 'gui-duyet' | 'duyet' }) => api.post(`${URL}/bang/${id}/${b}`, {}), onSuccess: lamMoi });
  const actor = user ? `user:${user.id}` : '';
  const d = q.data;
  const moiNhat = d?.versions[0];

  return (
    <div className="page">
      <PageHeader title="Bảng loại trừ nội bộ" code="ACC99L"
        note={d ? `${d.period.label} · ${d.scope.length ? `Phạm vi: ${d.scope.join(', ')}` : 'Phạm vi: tất cả chi nhánh'}` : undefined} />
      <div className="card">
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 8 }}>
          <Field label="Năm"><input className="input" type="number" value={year} onChange={(e) => setYear(Number(e.target.value) || now.getFullYear())} style={{ width: 90 }} /></Field>
          <Field label="Tháng">
            <select className="input" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>Tháng {i + 1}</option>)}
            </select>
          </Field>
          <BranchMultiSelect label="Phạm vi" value={pham} onChange={setPham} branches={branches} emptyText="Tất cả chi nhánh" />
          {tt.create && <button type="button" className="btn btn-primary" disabled={lap.isPending} onClick={() => lap.mutate()}>Lập bảng</button>}
          <button type="button" className="btn" onClick={() => void q.refetch()}>Tính lại theo sổ</button>
          {moiNhat && (
            <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 6, alignItems: 'center' }}>
              Bảng kỳ này: <b>{moiNhat.docNo}</b> <span className={NHAN_BANG[moiNhat.status].cls}>{NHAN_BANG[moiNhat.status].text}</span>
              <NutBuoc lan={moiNhat} actor={actor} tt={tt} busy={buoc.isPending} onBuoc={(b) => buoc.mutate({ id: moiNhat.id, b })} onTraLai={() => setTraLai(moiNhat)} />
            </span>
          )}
        </div>
        <HuongDan />
        {lap.error && <ErrorBox error={errorText(lap.error)} />}
        {buoc.error && <ErrorBox error={errorText(buoc.error)} />}
        {q.error ? <ErrorBox error={errorText(q.error)} /> : q.isLoading || !d ? <Loading /> : (
          <>
            <TongCong t={d.totals} />
            <MaTran units={d.units} cells={d.cells} onChon={(a, b) => setO({ a, b })} />
            <h4 style={{ margin: '12px 0 8px' }}>Dòng loại trừ theo loại</h4>
            <BangDong rows={d.rows} onChon={(r) => setO({ a: r.unitA, b: r.unitB, kind: r.kind })} />
            <h4 style={{ margin: '12px 0 8px' }}>Các lần lập</h4>
            <BangLan rows={d.versions} actor={actor} tt={tt} busy={buoc.isPending} onXem={setXemLan} onBuoc={(id, b) => buoc.mutate({ id, b })} onTraLai={setTraLai} />
          </>
        )}
      </div>
      {o && d && <ChiTietO o={o} from={d.period.from} to={d.period.to} pham={pham} onClose={() => setO(null)} />}
      {xemLan !== null && <XemLan id={xemLan} onClose={() => setXemLan(null)} />}
      {traLai && <TraLai lan={traLai} onClose={() => setTraLai(null)} onDone={() => { setTraLai(null); void lamMoi(); }} />}
    </div>
  );
}

// [2026-12-24 10:30 PM Nguyễn Văn Thủy] HOP-NHAT — chữ Đang chuyển gồm cả hàng chuyển kho chưa nhận (đóng góp)
function HuongDan() {
  return (
    <div className="alert alert-info" style={{ marginBottom: 8 }}>
      <b>Cách dùng:</b> chọn tháng và phạm vi (≥ 2 chi nhánh) → xem ma trận → bấm ô để xem chứng từ hai bên → <b>Lập bảng</b> → <b>Gửi duyệt</b> → kế toán trưởng <b>Duyệt</b>.
      {' '}Chỉ loại trừ khi cả hai bên cùng trong phạm vi. <b>Đang chuyển</b>: tiền chưa xác nhận nhận hoặc hàng chuyển kho chưa nhận. <b>Chưa khớp</b>: hai bên ghi lệch — kiểm tra chứng từ, không tự cân. Bảng không ghi vào sổ.
    </div>
  );
}

function TongCong({ t }: { t: Tong }) {
  return (
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', margin: '4px 0 8px' }}>
      <span title="Số hai bên ghi khớp nhau — loại khỏi báo cáo gộp">Loại trừ: <b>{money(t.matched)}</b></span>
      <span title="Phiếu chuyển tiền / chuyển kho bên nhận chưa xác nhận">Đang chuyển: <b className={t.inTransit ? 'text-warn' : ''}>{money(t.inTransit)}</b></span>
      <span title="Hai bên ghi lệch, không do đang chuyển">Chưa khớp: <b className={t.unmatched ? 'text-bad' : ''}>{money(t.unmatched)}</b></span>
      <span>Cặp đơn vị: <b>{t.pairs}</b></span>
    </div>
  );
}

/** Ma trận đơn vị × đơn vị: ô (dòng, cột) và (cột, dòng) cùng một cặp. */
function MaTran({ units, cells, onChon }: { units: DonVi[]; cells: O[]; onChon: (a: string, b: string) => void }) {
  const map = useMemo(() => new Map(cells.flatMap((c) => [[`${c.a}|${c.b}`, c], [`${c.b}|${c.a}`, c]] as [string, O][])), [cells]);
  const cols: Column<DonVi>[] = [
    { key: 'code', header: 'Đơn vị', width: 170, value: (r) => r.code, render: (r) => <span title={r.name}><b>{r.code}</b> <span className="muted">{r.name}</span></span> },
    ...units.map<Column<DonVi>>((u) => ({
      key: `u_${u.code}`, header: u.code, width: 150, title: u.name, value: (r) => map.get(`${r.code}|${u.code}`)?.matched ?? 0,
      render: (r) => {
        if (r.code === u.code) return <span className="muted">—</span>;
        const c = map.get(`${r.code}|${u.code}`);
        if (!c) return '';
        const lech = c.inTransit + c.unmatched;
        return (
          <button type="button" className="btn-link" style={LINK} onClick={() => onChon(c.a, c.b)} title="Bấm xem chứng từ hai bên">
            <Chip s={c.state} /> {so(c.matched)}{lech ? <span className="muted"> (lệch {so(lech)})</span> : null}
          </button>
        );
      },
    })),
  ];
  return <DataGrid gon rows={units} columns={cols} rowKey={(r) => r.code} storageKey="loai-tru-ma-tran-v1" emptyText="Kỳ này không có số nội bộ giữa các đơn vị trong phạm vi." />;
}

function BangDong({ rows, onChon }: { rows: Dong[]; onChon: (r: Dong) => void }) {
  const cols: Column<Dong>[] = [
    { key: 'cap', header: 'Cặp đơn vị', width: 170, value: (r) => `${r.unitA} – ${r.unitB}`, title: 'Bấm dòng xem chứng từ hai bên. Bán nội bộ: bên bán – bên mua' },
    { key: 'kindName', header: 'Loại', width: 140 },
    { key: 'amountA', header: 'Số bên A', width: 140, type: 'money', title: 'Bên A ghi (theo tài khoản ở cột Tài khoản)' },
    { key: 'amountB', header: 'Số bên B', width: 140, type: 'money' },
    { key: 'matched', header: 'Loại trừ', width: 140, type: 'money', title: 'Phần hai bên khớp nhau' },
    { key: 'diff', header: 'Chênh lệch', width: 130, type: 'money', title: 'Bên A − bên B' },
    { key: 'state', header: 'Trạng thái', width: 110, value: (r) => NHAN_O[r.state].text, render: (r) => <Chip s={r.state} /> },
    { key: 'tk', header: 'Tài khoản', width: 220, value: (r) => r.accounts.map((a) => `${a.pos === 'a' ? r.unitA : r.unitB} ${a.account}`).join(', '),
      title: 'Mọi tài khoản nội bộ của cặp được gộp (136x, 336x…)' },
  ];
  return <DataGrid gon rows={rows} columns={cols} rowKey={(r) => `${r.unitA}|${r.unitB}|${r.kind}`} storageKey="loai-tru-dong-v1"
    onRowClick={onChon} emptyText="Không có dòng loại trừ" />;
}

type Tt = Record<string, boolean>;
function duocLam(r: Lan, actor: string, tt: Tt) {
  const laNguoiLap = r.preparerActor === actor;
  return { gui: tt.create && laNguoiLap && (r.status === 'nhap' || r.status === 'tra_lai'), duyet: tt.approve && r.status === 'cho_duyet', traLai: tt.approve && r.status === 'cho_duyet', tuDuyet: laNguoiLap };
}

function NutBuoc({ lan, actor, tt, busy, onBuoc, onTraLai }: { lan: Lan; actor: string; tt: Tt; busy: boolean; onBuoc: (b: 'gui-duyet' | 'duyet') => void; onTraLai: () => void }) {
  const d = duocLam(lan, actor, tt);
  return (
    <>
      {d.gui && <button type="button" className="btn btn-sm" disabled={busy} onClick={() => onBuoc('gui-duyet')}>Gửi duyệt</button>}
      {d.duyet && <button type="button" className="btn btn-sm btn-primary" disabled={busy || d.tuDuyet} title={d.tuDuyet ? 'Người lập không được tự duyệt' : undefined} onClick={() => onBuoc('duyet')}>Duyệt</button>}
      {d.traLai && <button type="button" className="btn btn-sm" onClick={onTraLai}>Trả lại</button>}
    </>
  );
}

function BangLan({ rows, actor, tt, busy, onXem, onBuoc, onTraLai }: { rows: Lan[]; actor: string; tt: Tt; busy: boolean; onXem: (id: number) => void; onBuoc: (id: number, b: 'gui-duyet' | 'duyet') => void; onTraLai: (r: Lan) => void }) {
  const cols: Column<Lan>[] = [
    { key: 'docNo', header: 'Số bảng', width: 150, type: 'code' },
    { key: 'status', header: 'Trạng thái', width: 100, value: (r) => NHAN_BANG[r.status].text, render: (r) => <span className={NHAN_BANG[r.status].cls}>{NHAN_BANG[r.status].text}</span> },
    { key: 'scope', header: 'Phạm vi', width: 160, value: (r) => (r.scope.length ? r.scope.join(', ') : 'Tất cả') },
    { key: 'matched', header: 'Loại trừ', width: 140, type: 'money', value: (r) => r.totals.matched },
    { key: 'unmatched', header: 'Chưa khớp', width: 130, type: 'money', value: (r) => r.totals.unmatched },
    { key: 'preparer', header: 'Người lập', width: 150 },
    { key: 'approver', header: 'Người duyệt', width: 150, value: (r) => r.approver ?? '' },
    { key: 'sourceChanged', header: 'Sổ sau khi lập', width: 120, value: (r) => (r.sourceChanged ? 'Đã đổi' : 'Chưa đổi'), title: 'Đã đổi: số của bảng giữ nguyên, muốn số mới thì lập lại' },
    {
      key: 'tt', header: '', width: 240, value: () => '', render: (r) => (
        <span style={{ display: 'inline-flex', gap: 4 }}>
          <button type="button" className="btn btn-sm" onClick={() => onXem(r.id)}>Xem</button>
          <NutBuoc lan={r} actor={actor} tt={tt} busy={busy} onBuoc={(b) => onBuoc(r.id, b)} onTraLai={() => onTraLai(r)} />
        </span>
      ),
    },
  ];
  return <DataGrid gon rows={rows} columns={cols} rowKey={(r) => String(r.id)} storageKey="loai-tru-lan-v1" emptyText="Chưa lập bảng kỳ này. Bấm Lập bảng để chụp số hiện tại." />;
}

/** Chứng từ hai bên của một ô (cặp đơn vị), lọc loại nếu bấm từ dòng. */
function ChiTietO({ o, from, to, pham, onClose }: { o: { a: string; b: string; kind?: string }; from: string; to: string; pham: string; onClose: () => void }) {
  const qs = new URLSearchParams({ from, to, a: o.a, b: o.b, ...(o.kind ? { kind: o.kind } : {}), ...(pham ? { branchCodes: pham } : {}) });
  const q = useQuery({ queryKey: ['loai-tru-noi-bo', 'chi-tiet', qs.toString()], queryFn: () => api.get<ChiTiet>(`${URL}/chi-tiet?${qs.toString()}`) });
  const [docId, setDocId] = useState<string | null>(null);
  const [loiMo, setLoiMo] = useState<string | null>(null);
  const mo = async (r: DongCt) => {
    setLoiMo(null);
    const hit = await findDocByNo(r.docNo, r.branchCode);
    if (hit) setDocId(hit.id); else setLoiMo(`Không tìm thấy chứng từ ${r.docNo}`);
  };
  const ten = new Map((q.data?.units ?? []).map((u) => [u.code, u.name]));
  const cols: Column<DongCt>[] = [
    { key: 'side', header: 'Bên', width: 90, title: 'Đơn vị ghi dòng này' },
    { key: 'kindName', header: 'Loại', width: 130 },
    { key: 'docNo', header: 'Số chứng từ', width: 150, render: (r) => <button type="button" className="btn-link" style={LINK} onClick={() => void mo(r)}>{r.docNo}</button> },
    { key: 'date', header: 'Ngày', width: 100, type: 'date' },
    { key: 'account', header: 'Tài khoản', width: 90, type: 'code' },
    { key: 'partnerCode', header: 'Đối tượng', width: 110 },
    { key: 'debit', header: 'Nợ', width: 130, type: 'money' },
    { key: 'credit', header: 'Có', width: 130, type: 'money' },
    { key: 'pending', header: 'Ghi chú', width: 120, value: (r) => (r.pending ? 'Chưa xác nhận nhận' : '') },
  ];
  return (
    <Modal wide title={`Chứng từ hai bên: ${o.a} ${ten.get(o.a) ?? ''} – ${o.b} ${ten.get(o.b) ?? ''}`} onClose={onClose}
      footer={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      {q.error ? <ErrorBox error={errorText(q.error)} /> : q.isLoading || !q.data ? <Loading /> : (
        <>
          {loiMo && <ErrorBox error={loiMo} />}
          {q.data.truncated && <div className="muted">Chỉ hiện 1.000 dòng đầu.</div>}
          <DataGrid gon rows={q.data.lines} columns={cols} rowKey={(r, i) => `${r.docNo}|${r.account}|${i}`} storageKey="loai-tru-chi-tiet-v1" emptyText="Không có chứng từ" />
        </>
      )}
      {docId && <DocumentDetail id={docId} onClose={() => setDocId(null)} />}
    </Modal>
  );
}

function XemLan({ id, onClose }: { id: number; onClose: () => void }) {
  const q = useQuery({ queryKey: ['loai-tru-noi-bo', 'bang', id], queryFn: () => api.get<MotLan>(`${URL}/bang/${id}`) });
  const [o, setO] = useState<{ a: string; b: string; kind?: string } | null>(null);
  const d = q.data;
  return (
    <Modal wide title={d ? `${d.docNo} — ${d.period.label}` : 'Bảng loại trừ nội bộ'} onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      {q.error ? <ErrorBox error={errorText(q.error)} /> : q.isLoading || !d ? <Loading /> : (
        <>
          <div style={{ marginBottom: 8 }}>
            <span className={NHAN_BANG[d.status].cls}>{NHAN_BANG[d.status].text}</span>
            {d.sourceChanged && <span className="badge badge-warn" style={{ marginLeft: 6 }}>Sổ đã đổi sau khi lập</span>}
            <span className="muted" style={{ marginLeft: 8 }}>{d.history.map((h) => `${NHAN_LS[h.action] ?? h.action}: ${h.name} ${date(h.at.slice(0, 10))}${h.reason ? ` (${h.reason})` : ''}`).join(' · ')}</span>
          </div>
          <TongCong t={d.totals} />
          <MaTran units={d.units} cells={d.cells} onChon={(a, b) => setO({ a, b })} />
          <h4 style={{ margin: '12px 0 8px' }}>Dòng loại trừ theo loại</h4>
          <BangDong rows={d.rows} onChon={(r) => setO({ a: r.unitA, b: r.unitB, kind: r.kind })} />
          {o && <ChiTietO o={o} from={d.period.from} to={d.period.to} pham={d.scope.join(',')} onClose={() => setO(null)} />}
        </>
      )}
    </Modal>
  );
}

function TraLai({ lan, onClose, onDone }: { lan: Lan; onClose: () => void; onDone: () => void }) {
  const [lyDo, setLyDo] = useState('');
  const [loi, setLoi] = useState<string | null>(null);
  const m = useMutation({ mutationFn: () => api.post(`${URL}/bang/${lan.id}/tra-lai`, { reason: lyDo.trim() }), onSuccess: onDone });
  const ghi = () => { if (!lyDo.trim()) { setLoi('Nhập lý do trả lại'); return; } m.mutate(); };
  return (
    <Modal small title={`Trả lại ${lan.docNo}`} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Huỷ</button><button type="button" className="btn btn-primary" disabled={m.isPending} onClick={ghi}>Trả lại</button></>}>
      <Field label="Lý do trả lại" error={loi}><textarea className="input" rows={3} value={lyDo} onChange={(e) => { setLyDo(e.target.value); setLoi(null); }} autoFocus /></Field>
      {m.error && <ErrorBox error={errorText(m.error)} />}
    </Modal>
  );
}
