// [2026-12-22 10:15 AM kiennt] NT-KHO-020 — tên màn bằng tiếng Việt: KSNB01 Tổng quan kiểm soát nội bộ, KSNB05 Xử lý cảnh báo kiểm soát (đóng góp)
// [2026-12-22 11:00 AM kiennt] NT-KHO-020 — lỗi ô dùng lớp o-loi-chu của khung (chữ đỏ) — trước đây field-error không có kiểu, hiện chữ đen (đóng góp)
// [2026-12-21 04:09 PM kiennt] NT-KHO-020 — thân hộp thoại (.modal-body) là lưới ô: bọc nội dung trong .full, cụm ô dùng .form-grid — hết vỡ bố cục (đóng góp)
/**
 * KSNB05 Xử lý cảnh báo (NT-KHO-020): danh sách cảnh báo theo kỳ / cửa hàng / trạng thái / mức / loại; Tạo cảnh báo thủ công, Quét cảnh báo
 * cận hạn; mở cảnh báo để xử lý. Cửa hàng giải trình ở màn riêng KSNB06 (GiaiTrinhPage).
 */
// [2026-12-22 04:29 PM kiennt] NT-KHO-020 — bỏ nhánh cửa hàng khỏi KSNB05 (màn khoá theo control-read), chuyển sang KSNB06 (đóng góp)
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — màn KSNB05 xử lý cảnh báo (đóng góp)
import { useState } from 'react';
import { BranchPicker, DataGrid, ErrorBox, Field, KpiCards, Modal, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { ALERT, ALERT_KIND, LEVEL, M, P, fieldErrors, leftText, moneyText, monthStart, today, type Alert, type AlertKind, type AlertLevel, type AlertStatus } from '../lib';
import { useBranchCodes } from '../useBranchCodes';
import { CanhBaoForm } from './CanhBaoForm';

type Resp = { items: Alert[]; summary: { moi: number; dangXacMinh: number; choGiaiTrinh: number; daKetLuan: number; overdue: number } };
type Loc = { status: AlertStatus | ''; level: AlertLevel | ''; kind: AlertKind | '' };

export function CanhBaoPage() {
  const api = useApi();
  const can = useCan();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [branches, setBranches] = useState('');
  const [loc, setLoc] = useState<Loc>({ status: '', level: '', kind: '' });
  const [open, setOpen] = useState<{ code: string; branchCode: string } | null>(null);
  const [tao, setTao] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { ready, branchCodes } = useBranchCodes(P.ksnbXem, branches);
  const q = useQuery({
    queryKey: ['ksnb', 'canh-bao', from, to, branchCodes, loc], enabled: ready,
    queryFn: () => api.get<Resp>(`${M}/canh-bao`, { from, to, branchCodes, status: loc.status || undefined, level: loc.level || undefined, kind: loc.kind || undefined }),
  });
  const rows = q.data?.items ?? [];
  const s = q.data?.summary;
  const nb = useNutBang();
  const bl = useBoLoc(loc, setLoc, { status: '', level: '', kind: '' } as Loc);
  const quet = async () => {
    setError(null);
    try {
      const r = await api.post<{ created: string[]; skipped: number; lots: number }>(`${M}/canh-bao/quet`, {});
      setNotice(`Quét ${r.lots} lô cận hạn: sinh ${r.created.length} cảnh báo${r.skipped ? `, ${r.skipped} cửa hàng đã có cảnh báo đang mở` : ''}.`);
      void q.refetch();
    } catch (e) { setError(errorText(e)); }
  };

  const columns: GridColumn<Alert>[] = [
    { key: 'code', header: 'Mã', type: 'code', width: 110 },
    { key: 'raisedAt', header: 'Phát sinh', type: 'datetime', width: 130 },
    { key: 'level', header: 'Mức', width: 95, value: (a) => LEVEL[a.level], render: (a) => <span className={`badge ${a.level === 'cao' ? 'badge-warn' : a.level === 'trung-binh' ? 'badge-info' : 'badge-gray'}`}>{LEVEL[a.level]}</span> },
    { key: 'kind', header: 'Loại', width: 210, value: (a) => ALERT_KIND[a.kind] },
    { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 85 },
    { key: 'object', header: 'Đối tượng', width: 320 },
    { key: 'value', header: 'Giá trị', type: 'money', width: 110 },
    { key: 'status', header: 'Trạng thái', width: 125, value: (a) => ALERT[a.status] },
    { key: 'left', header: 'Hạn xử lý', width: 120, value: (a) => leftText(a.leftHours), render: (a) => <span className={a.overdue ? 'text-danger' : ''}>{leftText(a.leftHours)}</span> },
    { key: 'assignee', header: 'Người xử lý', width: 140, value: (a) => a.assignee?.name ?? '' },
  ];

  return (
    <div>
      <PageHeader title="Xử lý cảnh báo kiểm soát" code="KSNB05" subtitle="Nhận xử lý, yêu cầu cửa hàng giải trình, kết luận cảnh báo kiểm soát nội bộ trong hạn SLA (Cao 24 giờ · Trung bình 72 giờ · Rà soát 7 ngày)." />
      <ErrorBox error={error ?? (q.error ? errorText(q.error) : null)} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {s && (
        <KpiCards items={[
          { key: 'moi', label: 'Mới', value: s.moi, tone: s.moi ? 'warn' : 'ok', onClick: () => setLoc({ ...loc, status: 'moi' }) },
          { key: 'xm', label: 'Đang xác minh', value: s.dangXacMinh, tone: 'info', onClick: () => setLoc({ ...loc, status: 'dang-xac-minh' }) },
          { key: 'gt', label: 'Chờ giải trình', value: s.choGiaiTrinh, tone: 'info', onClick: () => setLoc({ ...loc, status: 'cho-giai-trinh' }) },
          { key: 'kl', label: 'Đã kết luận', value: s.daKetLuan, tone: 'ok', onClick: () => setLoc({ ...loc, status: 'da-ket-luan' }) },
          { key: 'qh', label: 'Quá hạn', value: s.overdue, tone: s.overdue ? 'bad' : 'ok' },
        ]} />
      )}
      <div className="card">
        <ThanhDanhSach huongDan="kiem-ke-ksnb" lamMoi={() => void q.refetch()} bang={nb}
          ky={{ from, to, onChange: (f, t) => { setFrom(f); setTo(t); } }}
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={can(P.ksnbXuLy) ? { chinh: { key: 'tao', label: 'Tạo cảnh báo', onClick: () => setTao(true) }, luaChon: [{ key: 'quet', label: 'Quét cảnh báo cận hạn', onClick: () => void quet() }] } : undefined}
          boLoc={bl.boLoc(
            <>
              <label>Trạng thái <select className="input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value as AlertStatus | '')}><option value="">Tất cả</option>{(Object.keys(ALERT) as AlertStatus[]).map((k) => <option key={k} value={k}>{ALERT[k]}</option>)}</select></label>
              <label>Mức <select className="input" value={bl.nhap.level} onChange={(e) => bl.dat('level', e.target.value as AlertLevel | '')}><option value="">Tất cả</option>{(Object.keys(LEVEL) as AlertLevel[]).map((k) => <option key={k} value={k}>{LEVEL[k]}</option>)}</select></label>
              <label>Loại <select className="input" value={bl.nhap.kind} onChange={(e) => bl.dat('kind', e.target.value as AlertKind | '')}><option value="">Tất cả</option>{(Object.keys(ALERT_KIND) as AlertKind[]).map((k) => <option key={k} value={k}>{ALERT_KIND[k]}</option>)}</select></label>
            </>,
          )} />
        <DataGrid<Alert> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={columns} rowKey={(a) => a.code} storageKey="ksnb-canh-bao" exportName="canh-bao-ksnb"
          onRowClick={(a) => setOpen({ code: a.code, branchCode: a.branchCode })} rowClassName={(a) => (a.overdue ? 'mh-bad' : '')} emptyText="Không có cảnh báo."
          note={rows.length ? `Tổng giá trị ${moneyText(rows.reduce((x, a) => x + a.value, 0))}` : undefined} />
      </div>
      {open && <CanhBaoForm code={open.code} branchCode={open.branchCode} onClose={() => { setOpen(null); void q.refetch(); }} />}
      {tao && <TaoCanhBao onClose={() => setTao(false)} onDone={(c, b) => { setTao(false); setNotice(`Đã tạo cảnh báo ${c}.`); void q.refetch(); setOpen({ code: c, branchCode: b }); }} />}
    </div>
  );
}

function TaoCanhBao({ onClose, onDone }: { onClose: () => void; onDone: (code: string, branch: string) => void }) {
  const api = useApi();
  const [branch, setBranch] = useState('');
  const [object, setObject] = useState('');
  const [level, setLevel] = useState<AlertLevel>('trung-binh');
  const [rule, setRule] = useState('');
  const [sku, setSku] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const save = async () => {
    const e: Record<string, string> = {};
    if (!branch) e.branchCode = 'Chưa chọn cửa hàng.';
    if (!object.trim()) e.object = 'Nhập đối tượng cảnh báo.';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true); setError(null);
    try {
      const r = await api.post<{ alert: Alert }>(`${M}/canh-bao`, { branchCode: branch, object, level, rule, sku: sku || undefined, note: note || undefined });
      onDone(r.alert.code, branch);
    } catch (err) { setError(errorText(err)); setErrs(fieldErrors(err)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Tạo cảnh báo thủ công" onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Thôi</button><button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>Tạo</button></>}>
      <div className="full">
      <ErrorBox error={error} />
      <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <Field label="Cửa hàng"><BranchPicker value={branch} onChange={setBranch} />{errs.branchCode && <div className="field-error o-loi-chu" role="alert">{errs.branchCode}</div>}</Field>
        <Field label="Mức">
          <select className="input" value={level} onChange={(e) => setLevel(e.target.value as AlertLevel)}>{(Object.keys(LEVEL) as AlertLevel[]).map((k) => <option key={k} value={k}>{LEVEL[k]}</option>)}</select>
        </Field>
        <Field label="Đối tượng" full><input className="input" value={object} onChange={(e) => setObject(e.target.value)} placeholder="Ví dụ: Thu ngân ca chiều huỷ nhiều hoá đơn" />{errs.object && <div className="field-error o-loi-chu" role="alert">{errs.object}</div>}</Field>
        <Field label="Quy tắc / căn cứ" full><input className="input" value={rule} onChange={(e) => setRule(e.target.value)} /></Field>
        <Field label="Mã hàng (nếu có)"><input className="input" value={sku} onChange={(e) => setSku(e.target.value)} /></Field>
        <Field label="Ghi chú" full><textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </div>
    </Modal>
  );
}
