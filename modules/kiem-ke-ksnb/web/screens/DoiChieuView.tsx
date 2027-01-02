// [2026-12-21 04:09 PM kiennt] NT-KHO-020 — thân hộp thoại (.modal-body) là lưới ô: bọc nội dung trong .full, cụm ô dùng .form-grid — hết vỡ bố cục (đóng góp)
// [2026-12-22 11:00 AM kiennt] NT-KHO-020 — lỗi ô dùng lớp o-loi-chu của khung (chữ đỏ) — trước đây field-error không có kiểu, hiện chữ đen (đóng góp)
/**
 * KK06 Chốt và đối chiếu (NT-KHO-020): so số đếm cuối với tồn sổ đã chụp ở lần quét đầu (GĐ-02), dòng vượt ngưỡng, ảnh, nhật ký.
 * Không sửa số đếm trên web (FR-06): cửa hàng trưởng chỉ Chốt hoặc Trả lại đếm bổ sung (ghi lý do). Chờ đếm lần hai → chọn người đếm
 * lần hai (khác người đếm lần một). Đã chốt có lệch → Lập biên bản (KK07).
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — màn KK06 chốt và đối chiếu (đóng góp)
// [2026-12-22 11:00 AM kiennt] NT-KHO-020 — Chốt hỏi xác nhận (MSG-KK-09); cột Kết quả / Đếm lần 2 hiện cả số 0; thẻ Vượt ngưỡng theo kết quả cuối, thêm thẻ Đã đếm lần hai (đóng góp)
// [2026-12-22 03:36 PM kiennt] NT-KHO-020 — BR-01: người không lập / không kiểm soát xem nhiệm vụ chưa chốt chỉ thấy tiến độ (RS-01) (đóng góp)
// [2026-12-22 03:45 PM kiennt] NT-KHO-020 — ảnh hiện thẳng, không mở liên kết data: (RS-02) (đóng góp)
// [2026-12-23 08:32 AM kiennt] NT-KHO-020 — thẻ Đã đếm lần hai hiện số dòng đã đếm / số dòng phải đếm (đóng góp)
// [2026-12-30 02:37 PM kiennt] NT-KHO-020 — chế độ chỉ xem cho tab Phiếu kiểm kê của KSNB01 (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Field, KpiCards, Loading, Modal, errorText, useApi, useCan, useChonDong, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { countersText, KIND, M, P, TASK, dateText, fieldErrors, moneyText, qtyText, timeText, type BlindTask, type FullTask, type Line, type Counter, type Log } from '../lib'; // [2027-01-02 09:25 AM kiennt] NT-KHO-020 — người đếm lần hai theo quyền HT12 (đóng góp)
import { BienBanForm } from './BienBanForm';

type Ask = { kind: 'tra-lai' } | { kind: 'dem2' } | { kind: 'huy' } | { kind: 'chot' } | { kind: 'anh'; sku: string } | null;

export function DoiChieuView({ code, branchCode, onClose, onEdit }: { code: string; branchCode: string; onClose: () => void; /** Bỏ trống = chỉ xem (mở từ KSNB01): không có nút xử lý. */ onEdit?: (code: string) => void }) {
  const api = useApi();
  const can = useCan();
  const [tab, setTab] = useState<'dong' | 'nhat-ky' | 'ngoai'>('dong');
  const [only, setOnly] = useState<'all' | 'diff' | 'over'>('all');
  const [ask, setAsk] = useState<Ask>(null);
  const [reason, setReason] = useState('');
  const [counter2, setCounter2] = useState('');
  const [bb, setBb] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});

  const q = useQuery({ queryKey: ['kk', 'task', code], queryFn: () => api.get<FullTask | BlindTask>(`${M}/nhiem-vu/${encodeURIComponent(code)}`, { branchCode }) });
  const mu = q.data?.blind ? q.data : undefined; // kiểm kê mù: chỉ có tiến độ
  const f = q.data?.blind ? undefined : q.data;
  const t = q.data?.task;
  const overFinal = (l: Line) => l.kind === 'Vượt ngưỡng';
  const lines = (f?.lines ?? []).filter((l) => (only === 'all' ? true : only === 'over' ? overFinal(l) : l.result != null && l.diff !== 0));
  const nOver = (f?.lines ?? []).filter(overFinal).length;
  const nDem2 = (f?.lines ?? []).filter((l) => l.over && l.c2 != null).length;
  const ch = useChonDong(lines, (l) => l.sku);
  const people = useQuery({ queryKey: ['kk', 'nguoi-dem', t?.branchCode], enabled: !!t && t.status === 'cho-dem-2', queryFn: () => api.get<{ items: Counter[] }>(`${M}/nguoi-dem`, { branchCode: t!.branchCode }) });
  const firsts = new Set([...(t?.counters ?? []).map((c) => c.id), ...(f?.lines ?? []).filter((l) => l.over).map((l) => l.c1By ?? '')]);
  const photos = useQuery({ queryKey: ['kk', 'anh', code, ask?.kind === 'anh' ? ask.sku : ''], enabled: ask?.kind === 'anh', queryFn: () => api.get<{ items: { data: string; at: string }[]; logs: Log[] }>(`${M}/nhiem-vu/${encodeURIComponent(code)}/anh`, { branchCode, sku: (ask as { sku: string }).sku }) });
  const lap = can(P.kkLap) && !!onEdit;

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setError(null); setErrs({});
    try { await fn(); setNotice(ok); setAsk(null); setReason(''); await q.refetch(); } catch (e) { setError(errorText(e)); setErrs(fieldErrors(e)); } finally { setBusy(false); }
  };
  const chot = () => run(() => api.post(`${M}/nhiem-vu/${encodeURIComponent(code)}/chot`, {}), 'Đã chốt kết quả kiểm kê — số đếm đã khoá.');
  const traLai = () => run(() => api.post(`${M}/nhiem-vu/${encodeURIComponent(code)}/tra-lai`, { skus: ch.daChon.map((l) => l.sku), reason }), `Đã trả lại ${ch.so} dòng để đếm bổ sung.`);
  const dem2 = () => {
    const p = (people.data?.items ?? []).find((x) => x.id === counter2);
    if (!p) { setErrs({ counter2: 'Chọn người đếm lần hai.' }); return; }
    void run(() => api.post(`${M}/nhiem-vu/${encodeURIComponent(code)}/dem2`, { counter: { id: p.id, name: p.name } }), `Đã giao đếm lần hai cho ${p.name}.`);
  };
  const huy = () => run(() => api.post(`${M}/nhiem-vu/${encodeURIComponent(code)}/cancel`, { reason }), `Đã huỷ nhiệm vụ ${code}.`);

  const columns: GridColumn<Line>[] = [
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
    { key: 'name', header: 'Tên hàng', width: 230 },
    { key: 'risk', header: 'Nhóm', width: 55 },
    { key: 'baseUnit', header: 'ĐVT', width: 55 },
    { key: 'book', header: 'Tồn sổ', type: 'qty', width: 80, title: 'Tồn sổ chụp ở lần quét đầu (GĐ-02)' },
    { key: 'c1', header: 'Đếm lần 1', type: 'qty', width: 85, render: (l) => <span title={l.c1At ? `${timeText(l.c1At)}${l.notFound ? ' · Không tìm thấy hàng' : ''}` : ''}>{qtyText(l.c1)}{l.notFound ? ' ⚑' : ''}</span>, value: (l) => l.c1 },
    { key: 'c2', header: 'Đếm lần 2', type: 'qty', width: 85, render: (l) => (l.c2 == null ? '' : qtyText(l.c2)), value: (l) => l.c2 },
    { key: 'result', header: 'Kết quả', type: 'qty', width: 80, bold: true, render: (l) => (l.result == null ? '' : qtyText(l.result)), value: (l) => l.result },
    { key: 'diff', header: 'Chênh lệch', type: 'qty', width: 85, render: (l) => <span className={l.diff < 0 ? 'text-bad' : ''}>{l.result == null ? '' : `${l.diff > 0 ? '+' : ''}${qtyText(l.diff)}`}</span>, value: (l) => l.diff },
    { key: 'diffValue', header: 'Giá trị lệch', type: 'money', width: 110, sum: true },
    { key: 'kind', header: 'Kết luận dòng', width: 130, render: (l) => <span className={`badge ${l.kind === 'Vượt ngưỡng' ? 'badge-warn' : l.kind === 'Khớp' ? 'badge-ok' : l.kind === 'Chưa đếm' ? 'badge-gray' : 'badge-info'}`}>{l.kind}</span>, value: (l) => l.kind },
    { key: 'photos', header: 'Ảnh', width: 65, render: (l) => (l.photos ? <button type="button" className="btn btn-xs" title="Xem ảnh vị trí hàng và nhật ký dòng" onClick={() => setAsk({ kind: 'anh', sku: l.sku })}>{l.photos} ảnh</button> : <button type="button" className="btn btn-xs" title="Xem nhật ký dòng" onClick={() => setAsk({ kind: 'anh', sku: l.sku })}>Nhật ký</button>), value: (l) => l.photos },
    { key: 'note', header: 'Ghi chú', width: 160 },
  ];
  const logCols: GridColumn<Log>[] = [
    { key: 'at', header: 'Lúc', type: 'datetime', width: 130 },
    { key: 'who', header: 'Người', width: 150 },
    { key: 'action', header: 'Việc', width: 200 },
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
    { key: 'value', header: 'Giá trị trước → sau', width: 260 },
    { key: 'device', header: 'Thiết bị', width: 110 },
  ];

  const canChot = t?.status === 'cho-chot';
  const canTraLai = t ? ['cho-chot', 'cho-dem-2'].includes(t.status) : false;
  const canHuy = t ? ['nhap', 'da-giao', 'dang-dem', 'cho-dem-2', 'cho-chot'].includes(t.status) : false;
  const canBb = t ? ['da-chot', 'da-lap-bb', 'hoan-thanh'].includes(t.status) && (f?.summary.diff ?? 0) > 0 : false;

  return (
    <Modal wide title={t ? `${t.code} — ${TASK[t.status]}` : code} onClose={onClose}
      footer={<>
        <button type="button" className="btn" onClick={onClose}>Đóng</button>
        {lap && t && (t.status === 'nhap' || (t.status === 'da-giao' && !t.startedAt)) && <button type="button" className="btn" onClick={() => onEdit?.(code)}>Sửa / giao</button>}
        {lap && canHuy && <button type="button" className="btn btn-danger" disabled={busy} title="Huỷ nhiệm vụ (ghi lý do)" onClick={() => setAsk({ kind: 'huy' })}>Huỷ nhiệm vụ</button>}
        {lap && t?.status === 'cho-dem-2' && <button type="button" className="btn" disabled={busy} title="Người đếm lần hai phải khác người đếm lần một" onClick={() => setAsk({ kind: 'dem2' })}>{t.counter2 ? `Đổi người đếm lần hai (${t.counter2.name})` : 'Chọn người đếm lần hai'}</button>}
        {lap && canTraLai && <button type="button" className="btn" disabled={busy || ch.so === 0} title={ch.so ? 'Trả lại dòng đã chọn để đếm bổ sung' : 'Tích các dòng cần đếm lại ở bảng'} onClick={() => setAsk({ kind: 'tra-lai' })}>Trả lại đếm bổ sung{ch.so ? ` (${ch.so})` : ''}</button>}
        {lap && canBb && <button type="button" className="btn" onClick={() => setBb(true)}>{t?.status === 'hoan-thanh' ? 'Xem biên bản' : 'Lập biên bản chênh lệch'}</button>}
        {lap && t && <button type="button" className="btn btn-primary" disabled={busy || !canChot} title={canChot ? 'Khoá số đếm, kết thúc đối chiếu' : `Chỉ chốt khi nhiệm vụ Chờ chốt (đang: ${TASK[t.status]})`} onClick={() => setAsk({ kind: 'chot' })}>Chốt kết quả</button>}
      </>}>
      <div className="full">
      <ErrorBox error={error ?? (q.error ? errorText(q.error) : null)} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {!q.data && !q.error && <Loading />}
      {mu && <TienDoMu f={mu} />}
      {f && t && (
        <>
          <div className="muted" style={{ marginBottom: 8 }}>
            {f.branchName} ({t.branchCode}){t.warehouseCode ? ` · kho ${t.warehouseCode}` : ''} · {KIND[t.kind]} · ngày kiểm {dateText(t.countDate)} · hạn {timeText(t.dueAt)} ·
            người đếm {countersText(t)}{t.counter2 ? ` · lần hai: ${t.counter2.name}` : ''}{t.proposal ? ` · biên bản KHO02 ${t.proposal.docNo}` : ''}
            {t.cancelReason ? ` · lý do huỷ: ${t.cancelReason}` : ''}
          </div>
          <KpiCards items={[
            { key: 'counted', label: 'Đã đếm', value: f.summary.counted, tone: f.summary.counted === f.summary.total ? 'ok' : 'warn' },
            { key: 'matched', label: 'Khớp', value: f.summary.matched, tone: 'ok', onClick: () => setOnly('all') },
            { key: 'diff', label: 'Dòng lệch', value: f.summary.diff, tone: f.summary.diff ? 'warn' : 'ok', onClick: () => setOnly('diff') },
            { key: 'over', label: 'Vượt ngưỡng', value: nOver, tone: nOver ? 'bad' : 'ok', onClick: () => setOnly('over') },
            ...(t.counter2 && f.summary.over ? [{ key: 'dem2', label: `Đã đếm lần hai (trên ${f.summary.over} dòng)`, value: nDem2, tone: nDem2 < f.summary.over ? 'warn' as const : 'ok' as const }] : []),
            { key: 'plus', label: 'Thừa (đ)', value: f.summary.plusValue, tone: 'info' },
            { key: 'minus', label: 'Thiếu (đ)', value: f.summary.minusValue, tone: f.summary.minusValue ? 'bad' : 'ok' },
          ]} />
          <div className="tabs" role="tablist" style={{ margin: '8px 0' }}>
            <button type="button" role="tab" className={`tab${tab === 'dong' ? ' active' : ''}`} onClick={() => setTab('dong')}>Đối chiếu ({f.lines.length})</button>
            <button type="button" role="tab" className={`tab${tab === 'nhat-ky' ? ' active' : ''}`} onClick={() => setTab('nhat-ky')}>Nhật ký ({f.logs.length})</button>
            <button type="button" role="tab" className={`tab${tab === 'ngoai' ? ' active' : ''}`} onClick={() => setTab('ngoai')}>Hàng ngoài danh sách ({f.outside.length})</button>
            {tab === 'dong' && (
              <select className="input" style={{ marginLeft: 'auto', maxWidth: 200 }} value={only} onChange={(e) => setOnly(e.target.value as typeof only)} title="Lọc dòng">
                <option value="all">Tất cả dòng</option><option value="diff">Chỉ dòng lệch</option><option value="over">Chỉ dòng vượt ngưỡng</option>
              </select>
            )}
          </div>
          {tab === 'dong' && <DataGrid<Line> rows={lines} columns={canTraLai && lap ? [ch.cot, ...columns] : columns} rowKey={(l) => l.sku} maxHeight="52vh" storageKey="kk-doi-chieu" exportName={`doi-chieu-${t.code}`}
            rowClassName={(l) => (overFinal(l) ? 'mh-bad' : '')} note={`Giá trị sổ ${moneyText(f.summary.bookValue)} · thừa ${moneyText(f.summary.plusValue)} · thiếu ${moneyText(f.summary.minusValue)}`} />}
          {tab === 'nhat-ky' && <DataGrid<Log> rows={f.logs} columns={logCols} rowKey={(_l, i) => String(i)} maxHeight="52vh" storageKey="kk-nhat-ky" exportName={`nhat-ky-${t.code}`} />}
          {tab === 'ngoai' && <DataGrid rows={f.outside} rowKey={(_x, i) => String(i)} maxHeight="52vh" storageKey="kk-hang-ngoai" emptyText="Không có hàng ngoài danh sách."
            columns={[{ key: 'code', header: 'Mã vạch', type: 'code', width: 130 }, { key: 'name', header: 'Mô tả', width: 240 }, { key: 'qty', header: 'Số lượng', type: 'qty', width: 90 },
              { key: 'note', header: 'Ghi chú', width: 200 }, { key: 'photos', header: 'Ảnh', type: 'number', width: 60 }, { key: 'by', header: 'Người ghi', width: 140 }, { key: 'at', header: 'Lúc', type: 'datetime', width: 130 }]} />}
        </>
      )}
      {ask && ask.kind !== 'anh' && (
        <Modal title={ask.kind === 'tra-lai' ? `Trả lại ${ch.so} dòng để đếm bổ sung` : ask.kind === 'dem2' ? 'Chọn người đếm lần hai' : ask.kind === 'chot' ? 'Chốt kiểm kê' : `Huỷ nhiệm vụ ${code}`} onClose={() => setAsk(null)}
          footer={<>
            <button type="button" className="btn" onClick={() => setAsk(null)}>Thôi</button>
            <button type="button" className={`btn ${ask.kind === 'huy' ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={() => void (ask.kind === 'tra-lai' ? traLai() : ask.kind === 'dem2' ? dem2() : ask.kind === 'chot' ? chot() : huy())}>{ask.kind === 'chot' ? 'Chốt kiểm kê' : 'Xác nhận'}</button>
          </>}>
      <div className="full">
          <ErrorBox error={error} />
          {ask.kind === 'chot' ? (
            <p style={{ margin: 0 }}>Sau khi chốt, kết quả đếm không thể thay đổi.{f?.summary.diff ? <> Có <strong>{f.summary.diff} dòng chênh lệch</strong> cần lập biên bản.</> : ' Không có dòng chênh lệch — nhiệm vụ sẽ Hoàn thành.'} Tiếp tục?</p>
          ) : ask.kind === 'dem2' ? (
            <Field label="Người đếm lần hai" hint="Người có quyền đếm tại chi nhánh (HT12), trừ người đã đếm lần một (GĐ-01).">
              <select className="input" value={counter2} onChange={(e) => setCounter2(e.target.value)}>
                <option value="">— Chọn —</option>
                {(people.data?.items ?? []).filter((p) => !firsts.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.role})</option>)}
              </select>
              {people.error && <div className="field-error o-loi-chu" role="alert">{errorText(people.error)}</div>}
              {errs.counter2 && <div className="field-error o-loi-chu" role="alert">{errs.counter2}</div>}
            </Field>
          ) : (
            <Field label={ask.kind === 'tra-lai' ? 'Lý do trả lại' : 'Lý do huỷ'} full>
              <textarea className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
              {errs.reason && <div className="field-error o-loi-chu" role="alert">{errs.reason}</div>}
              {ask.kind === 'tra-lai' && <div className="muted">Dòng trả lại xoá số đếm; nhiệm vụ về Đang đếm, người đếm đếm lại các dòng này.</div>}
            </Field>
          )}
        </div>
    </Modal>
      )}
      {ask?.kind === 'anh' && (
        <Modal wide title={`Ảnh và nhật ký — ${ask.sku}`} onClose={() => setAsk(null)} footer={<button type="button" className="btn" onClick={() => setAsk(null)}>Đóng</button>}>
      <div className="full">
          <ErrorBox error={photos.error ? errorText(photos.error) : null} />
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            {(photos.data?.items ?? []).map((p, i) => <img key={i} src={p.data} alt={`Ảnh ${i + 1}`} title={timeText(p.at)} style={{ maxHeight: 320, maxWidth: '100%', borderRadius: 4 }} />)}
            {photos.data && !photos.data.items.length && <span className="muted">Dòng này chưa có ảnh.</span>}
          </div>
          <DataGrid<Log> rows={photos.data?.logs ?? []} columns={logCols} rowKey={(_l, i) => String(i)} maxHeight="35vh" storageKey="kk-nhat-ky-dong" />
        </div>
    </Modal>
      )}
      {bb && f && <BienBanForm full={f} onSent={() => void q.refetch()} onClose={() => { setBb(false); void q.refetch(); }} />}
    </div>
    </Modal>
  );
}

/** Kiểm kê mù (BR-01): nhiệm vụ chưa chốt, người xem không lập / không kiểm soát — chỉ danh sách hàng và tiến độ, không có số. */
function TienDoMu({ f }: { f: BlindTask }) {
  const t = f.task;
  const columns: GridColumn<BlindTask['lines'][number]>[] = [
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 120 },
    { key: 'name', header: 'Tên hàng', width: 300 },
    { key: 'group', header: 'Nhóm hàng', width: 140 },
    { key: 'baseUnit', header: 'ĐVT', width: 80 },
    { key: 'done', header: 'Tiến độ', width: 120, value: (l) => (l.done ? 'Đã đếm' : 'Chưa đếm'), render: (l) => <span className={`badge ${l.done ? 'badge-ok' : 'badge-gray'}`}>{l.done ? 'Đã đếm' : 'Chưa đếm'}</span> },
  ];
  return (
    <>
      <div className="muted" style={{ marginBottom: 8 }}>
        {f.branchName} ({t.branchCode}){t.warehouseCode ? ` · kho ${t.warehouseCode}` : ''} · {KIND[t.kind]} · ngày kiểm {dateText(t.countDate)} · hạn {timeText(t.dueAt)} ·
        người đếm {countersText(t)}{t.counter2 ? ` · lần hai: ${t.counter2.name}` : ''}
      </div>
      <div className="alert alert-info" role="status">Kiểm kê mù: bạn đang là người đếm nhiệm vụ này, hoặc không có quyền xem số khi đang đếm. Tồn sổ, số đếm và chênh lệch chỉ hiện sau khi nhiệm vụ được chốt.</div>
      <DataGrid rows={f.lines} columns={columns} rowKey={(l) => l.sku} maxHeight="52vh" storageKey="kk-tien-do-mu" note={`Đã đếm ${f.summary.counted}/${f.summary.total} mặt hàng`} />
    </>
  );
}
