/**
 * NSU16 Duyệt lệnh chi lương (PHASE-044 G02; mockup "Duyệt lệnh chi lương" của tài liệu nghiệp vụ lương bản 15/12/2026).
 * Danh sách lệnh chi (lọc chi nhánh, kỳ, trạng thái) → chi tiết: tiến trình Lập → Duyệt cấp 1 → Duyệt cấp 2 → Chuyển ngân hàng, bảng kê từng người.
 * Nút theo trạng thái và quyền: nháp — sửa, gửi duyệt, huỷ; chờ duyệt — duyệt (cấp 1: kế toán trưởng, cấp 2: chủ đơn vị), trả lại; đã duyệt —
 * ghi đã chuyển (ghi sổ), trả lại; đã chuyển — ghi ngân hàng trả về (cả lệnh hoặc một số người, G13); bị trả về — chi lại. Máy chủ chặn người lập tự duyệt và một người duyệt cả hai cấp (NS_LC_SOD).
 * Khối "Lương treo": người thuộc lệnh bị trả về mà bảng lương chưa chi lại đủ.
 */
// [2026-12-16 01:56 PM khanhtd] PHASE-044 — G02 (S044-15): màn duyệt lệnh chi lương theo mockup (đóng góp)
// [2026-12-16 02:19 PM khanhtd] PHASE-044 — khuôn MH11 (BIZCITY-EXTENSION §3g): ThanhDanhSach thay FilterLayout + catalog-toolbar; Kỳ, Trạng thái vào Bộ lọc,
//   Nạp thành Làm mới; chi tiết theo dòng tích (useChonDong) hoặc bấm đúp, nút duyệt giữ trong khung chi tiết (đóng góp)
// [2026-12-17 02:07 PM khanhtd] PHASE-044 — G13 / NT-NS-004: nút Ngân hàng trả về, trạng thái "Ngân hàng trả về", khối Lương treo (đóng góp)
// [2026-12-21 08:29 PM khanhtd] PHASE-044 — G13 / NT-NS-004: trả về một phần thì tách lệnh, nút Chi lại trên lệnh bị trả về (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useChonDong, useNutBang, useQuery, useQueryClient, useT } from '@ketoan/ui-kit';
import { M, P, money, type HangingPay, type Order, type OrderLine, type OrderStatus } from '../lib';
import { LenhChiForm } from './LenhChiForm';
import { LenhChiTraVeForm } from './LenhChiTraVeForm';
import { ViecCanLam } from './ViecCanLam';

type StatusFilter = OrderStatus | 'all';
const when = (s: string | null) => (s ? new Date(s).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

/** Bốn bước của lệnh: xong / đang chờ / chưa tới. */
function steps(o: Order): { label: string; who: string; at: 'done' | 'now' | 'todo' }[] {
  const order = ['draft', 'submitted', 'approved1', 'approved', 'transferred'];
  const i = order.indexOf(o.state);
  const st = (k: number) => (o.status === 'cancelled' ? 'todo' : o.status === 'bounced' ? 'done' : i > k ? 'done' : i === k ? 'now' : 'todo');
  return [
    { label: 'Lập', who: `${o.createdBy} · ${when(o.createdAt)}`, at: i >= 1 || o.status === 'transferred' ? 'done' : 'now' },
    { label: 'Duyệt cấp 1', who: o.approved1By ? `${o.approved1By} · ${when(o.approved1At)}` : 'Kế toán trưởng', at: st(1) },
    { label: 'Duyệt cấp 2', who: o.approvedBy ? `${o.approvedBy} · ${when(o.approvedAt)}` : 'Chủ đơn vị / GĐTC', at: st(2) },
    { label: 'Chuyển ngân hàng', who: o.transferredBy ? `${o.transferredBy} · ${when(o.transferredAt)}` : 'làm tay theo bảng kê', at: st(3) },
  ];
}
const STEP_STYLE = {
  done: { background: '#EAF6EF', color: '#165C35' }, now: { background: '#FFF4DB', color: '#5C3B00' }, todo: { background: '#F3F4F6', color: '#5B6470' },
} as const;
const MARK = { done: '✓', now: '●', todo: '○' } as const;

export function LenhChiPage() {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const [branches, setBranches] = useState('');
  const [period, setPeriod] = useState('');
  const [status, setStatus] = useState<StatusFilter>('submitted');
  const [mo, setMo] = useState<string | null>(null);
  const [edit, setEdit] = useState<Order | null>(null);
  const [bounce, setBounce] = useState<Order | null>(null);
  const [retry, setRetry] = useState<Order | null>(null);
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ['nhan-su', 'lenh-chi', branches, period, status],
    queryFn: () => api.get<{ items: Order[] }>(`${M}/lenh-chi`, { branchCodes: branches || undefined, period: period || undefined, status: status === 'all' ? undefined : status }),
  });
  const rows = list.data?.items ?? [];
  const nb = useNutBang();
  const ch = useChonDong(rows, (r) => r.id);
  // Chi tiết theo đúng một dòng tích; không tích thì theo dòng bấm đúp / lệnh vừa xử lý.
  const selId = ch.so === 1 ? ch.daChon[0]!.id : ch.so === 0 ? mo : null;
  const boChon = () => { ch.boChon(); setMo(null); };
  const bl = useBoLoc({ period, status }, (v) => { setPeriod(v.period); setStatus(v.status); boChon(); }, { period: '', status: 'submitted' as StatusFilter });
  const one = useQuery({ queryKey: ['nhan-su', 'lenh-chi', 'xem', selId], enabled: !!selId, queryFn: () => api.get<Order>(`${M}/lenh-chi/${selId}`) });
  const o = one.data;
  const treo = useQuery({ queryKey: ['nhan-su', 'luong-treo', branches], queryFn: () => api.get<{ items: HangingPay[] }>(`${M}/luong-treo`, { branchCodes: branches || undefined }) });
  const hanging = treo.data?.items ?? [];

  async function act(verb: 'gui-duyet' | 'duyet' | 'tra-lai' | 'huy' | 'da-chuyen') {
    if (!o) return;
    let reason: string | undefined;
    if (verb === 'tra-lai' || verb === 'huy') {
      reason = window.prompt(verb === 'tra-lai' ? `Lý do trả lệnh chi ${o.docNo} về người lập` : `Lý do huỷ lệnh chi nháp ${o.docNo}`)?.trim();
      if (!reason) return;
    }
    if (verb === 'da-chuyen' && !window.confirm(`Ngân hàng đã chuyển lệnh ${o.docNo} (${money(o.total)} đ)? Phần mềm sẽ ghi sổ chi lương từng người.`)) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const r = await api.post<Order>(`${M}/lenh-chi/${o.id}/${verb}`, { version: o.version, ...(reason ? { reason } : {}) });
      setNotice(`Lệnh chi ${r.docNo}: ${r.stateLabel.toLowerCase()}`);
      setMo(o.id); // lệnh đổi trạng thái có thể rời bộ lọc — vẫn giữ khung chi tiết như trước
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  const st = o?.state;
  return (
    <div>
      <PageHeader title="Duyệt lệnh chi lương" code="NSU16"
        subtitle="Lệnh chi lập ở Chi lương (NSU05) từ bảng lương đã ghi sổ. Kế toán trưởng duyệt cấp 1, chủ đơn vị duyệt cấp 2; người lập không duyệt. Ngân hàng chuyển xong thì bấm Ghi đã chuyển để ghi sổ." />
      {/* [2026-12-17 12:25 PM khanhtd] PHASE-044 — G14 / NT-NS-002: việc sắp hạn / quá hạn (đóng góp) */}
      <ViecCanLam kinds={['luong']} />
      <ErrorBox error={error ?? (list.error ? errorText(list.error) : one.error ? errorText(one.error) : null)} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach lamMoi={() => void list.refetch()} bang={nb}
          chiNhanh={{ value: branches, onChange: setBranches }}
          boLoc={bl.boLoc(<>
            <label>Kỳ <input className="input" type="month" value={bl.nhap.period} onChange={(e) => bl.dat('period', e.target.value)} title="Lọc theo kỳ lương" /></label>
            <label>Trạng thái <select className="input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value as StatusFilter)} title="Lọc theo trạng thái lệnh">
              <option value="submitted">Chờ duyệt</option><option value="approved">Đã duyệt — chờ chuyển</option><option value="draft">Nháp / bị trả lại</option>
              <option value="transferred">Đã chuyển</option><option value="bounced">Ngân hàng trả về</option><option value="cancelled">Đã huỷ</option><option value="all">Tất cả</option>
            </select></label>
          </>)}
          chon={{ so: ch.so, boChon, thaoTac: null }} />
        <DataGrid<Order> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} rowKey={(r) => r.id} storageKey="nhan-su-lenh-chi" exportName="lenh-chi-luong"
          emptyText="Không có lệnh chi." onRowDoubleClick={(r) => { ch.boChon(); setMo(r.id); }}
          columns={[
            ch.cot,
            { key: 'docNo', header: 'Số lệnh', type: 'code', width: 170 },
            { key: 'branchCode', header: 'CN', type: 'code', width: 80 },
            { key: 'period', header: 'Kỳ', type: 'code', width: 90 },
            { key: 'lineCount', header: 'Số người', type: 'number', width: 90 },
            { key: 'total', header: 'Tổng chi', type: 'money', sum: true, width: 140 },
            { key: 'payDate', header: 'Ngày chi', type: 'date', width: 100 },
            { key: 'stateLabel', header: 'Trạng thái', width: 170 },
            { key: 'createdBy', header: 'Người lập', width: 140 },
          ]} />
      </div>
      {o && <div className="card card-body" style={{ marginTop: 12, display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ margin: 0 }}>{o.docNo} · {money(o.total)} đ</h3>
            <div className="muted">Kỳ {o.period} · CN {o.branchCode} · ngày chi {o.payDate} · lý do {o.reasonCode}{o.cashReasonCode ? ` / tiền mặt ${o.cashReasonCode}` : ''}{o.note ? ` · ${o.note}` : ''}</div>
            {o.splitFromNo && <div className="muted">{t('nhan-su:pay_order.split_from', { doc: o.splitFromNo })}</div>}
            {o.retryOfNo && <div className="muted">{t('nhan-su:pay_order.retry_of', { doc: o.retryOfNo })}</div>}
          </div>
          <span className="badge">{o.stateLabel}</span>
        </div>
        <ol aria-label="Tiến trình duyệt" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 8 }}>
          {steps(o).map((s) => <li key={s.label} style={{ padding: '8px 10px', borderRadius: 6, fontSize: 12, ...STEP_STYLE[s.at] }}><b>{MARK[s.at]} {s.label}</b><br />{s.who}</li>)}
        </ol>
        {o.returnedReason && o.status === 'draft' && <div className="alert alert-warn" role="note">Bị trả lại: {o.returnedReason}</div>}
        {o.cancelledReason && <div className="muted">Đã huỷ: {o.cancelledReason}</div>}
        {o.status === 'bounced' && <div className="alert alert-warn" role="note">Ngân hàng trả về ngày {o.bouncedOn?.split('-').reverse().join('/')} ({o.bouncedBy}): {o.bouncedReason}. Phiếu chi đã đảo; kiểm lại số tài khoản rồi bấm Chi lại.</div>}
        <DataGrid<OrderLine> rows={o.lines ?? []} rowKey={(l) => l.id} storageKey="nhan-su-lenh-chi-bang-ke" exportName={`bang-ke-${o.docNo}`} gon
          columns={[
            { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 90 },
            { key: 'employeeName', header: 'Họ tên', width: 180 },
            { key: 'bank', header: 'STK nhận', width: 200, value: (l) => (l.method === 'cash' ? 'Tiền mặt' : [l.bankAccount, l.bankName].filter(Boolean).join(' · ')) },
            { key: 'cashNote', header: 'Lý do tiền mặt', width: 180, value: (l) => l.cashNote ?? '' },
            { key: 'amount', header: 'Số chi', type: 'money', sum: true, bold: true, width: 140 },
          ]} />
        <div className="muted">Tổng lệnh chi = tổng số chi các dòng, không sửa ở bước duyệt — trả lại người lập để sửa. Bảng kê xuất ở nút Xuất của bảng.</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {st === 'draft' && can(P.chiLap) && <>
            <button type="button" className="btn btn-sm" disabled={busy} title="Huỷ lệnh nháp (ghi lý do)" onClick={() => void act('huy')}>Huỷ lệnh</button>
            <button type="button" className="btn btn-sm" disabled={busy} title="Sửa bảng kê, ngày chi, lý do" onClick={() => setEdit(o)}>Sửa</button>
            <button type="button" className="btn btn-sm btn-primary" disabled={busy} title="Gửi kế toán trưởng duyệt cấp 1" onClick={() => void act('gui-duyet')}>Gửi duyệt</button>
          </>}
          {(st === 'submitted' || st === 'approved1' || st === 'approved') && can(P.lcDuyet) &&
            <button type="button" className="btn btn-sm" style={{ color: '#B3261E' }} disabled={busy} title="Trả lệnh về người lập (bắt buộc lý do); các cấp đã duyệt bị xoá" onClick={() => void act('tra-lai')}>Trả lại người lập</button>}
          {st === 'submitted' && can(P.lcDuyet) &&
            <button type="button" className="btn btn-sm btn-primary" disabled={busy} title="Duyệt cấp 1 (kế toán trưởng); người lập không duyệt" onClick={() => void act('duyet')}>Duyệt cấp 1</button>}
          {st === 'approved1' && can(P.lcDuyet2) &&
            <button type="button" className="btn btn-sm btn-primary" disabled={busy} title="Duyệt cấp 2 (chủ đơn vị / giám đốc tài chính); khác người duyệt cấp 1" onClick={() => void act('duyet')}>Duyệt cấp 2</button>}
          {st === 'approved' && can(P.chiLap) &&
            <button type="button" className="btn btn-sm btn-primary" disabled={busy} title="Ngân hàng đã chuyển: ghi sổ chi lương từng người" onClick={() => void act('da-chuyen')}>Ghi đã chuyển</button>}
          {st === 'transferred' && can(P.chiHuy) &&
            <button type="button" className="btn btn-sm" style={{ color: '#B3261E' }} disabled={busy} title="Ngân hàng trả lại tiền của cả lệnh hoặc một số người: đảo phiếu chi của những người đó" onClick={() => setBounce(o)}>Ngân hàng trả về</button>}
          {st === 'bounced' && can(P.chiLap) && hanging.some((h) => h.orderId === o.id) &&
            <button type="button" className="btn btn-sm btn-primary" disabled={busy} title={t('nhan-su:pay_order.retry_hint')} onClick={() => setRetry(o)}>{t('nhan-su:pay_order.retry')}</button>}
        </div>
      </div>}
      {hanging.length > 0 && <div className="card card-body" style={{ marginTop: 12 }}>
        <h3 style={{ marginTop: 0 }}>Lương treo ({hanging.length} người)</h3>
        <div className="muted" style={{ marginBottom: 8 }}>Lệnh chi bị ngân hàng trả về, bảng lương chưa chi lại đủ. Kiểm lại số tài khoản (NSU02), rồi mở lệnh bị trả về và bấm Chi lại; chuyển đủ thì tự rời danh sách.</div>
        <DataGrid<HangingPay> gon rows={hanging} rowKey={(r) => `${r.orderId}-${r.employeeId}`} storageKey="nhan-su-luong-treo" exportName="luong-treo"
          onRowDoubleClick={(r) => { ch.boChon(); setMo(r.orderId); }}
          columns={[
            { key: 'docNo', header: 'Lệnh bị trả về', type: 'code', width: 170 },
            { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
            { key: 'period', header: 'Kỳ', type: 'code', width: 90 },
            { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 90 },
            { key: 'employeeName', header: 'Họ tên', width: 170 },
            { key: 'amount', header: 'Số bị trả về', type: 'money', sum: true, width: 130 },
            { key: 'due', header: 'Còn phải chi', type: 'money', sum: true, bold: true, width: 130 },
            { key: 'bouncedOn', header: 'Ngày trả về', type: 'date', width: 100 },
            { key: 'days', header: 'Số ngày treo', type: 'number', width: 100 },
            { key: 'reason', header: 'Lý do', width: 200 },
          ]} />
      </div>}
      {bounce && <LenhChiTraVeForm order={bounce} onClose={() => setBounce(null)} onDone={(m, r) => { ch.boChon(); setNotice(m); setMo(r.id); }} />}
      {retry && <LenhChiForm runId={retry.runId} retryOf={retry} onClose={() => setRetry(null)} onDone={(m, r) => { ch.boChon(); setNotice(m); setMo(r.id); }} />}
      {edit && <LenhChiForm runId={edit.runId} order={edit} onClose={() => setEdit(null)} onDone={(m) => setNotice(m)} />}
    </div>
  );
}
