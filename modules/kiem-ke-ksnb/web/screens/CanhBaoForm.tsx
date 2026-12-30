// [2026-12-21 04:09 PM kiennt] NT-KHO-020 — thân hộp thoại (.modal-body) là lưới ô: bọc nội dung trong .full, cụm ô dùng .form-grid — hết vỡ bố cục (đóng góp)
// [2026-12-22 11:00 AM kiennt] NT-KHO-020 — lỗi ô dùng lớp o-loi-chu của khung (chữ đỏ) — trước đây field-error không có kiểu, hiện chữ đen (đóng góp)
/**
 * Ngăn xử lý một cảnh báo (KSNB05, NT-KHO-020): thông tin, dòng kiểm kê liên quan, lịch sử; Nhận xử lý → Yêu cầu giải trình → (cửa hàng)
 * Gửi giải trình → Kết luận (bắt buộc lý do — MSG-DB-01). Giao cho người khác: đang khoá như bản thiết kế (chỉ Trưởng KSNB, đợt sau).
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — form xử lý cảnh báo KSNB05 (đóng góp)
// [2026-12-22 03:45 PM kiennt] NT-KHO-020 — cửa hàng (không có quyền control-read) đọc cảnh báo bằng lệnh riêng (RS-03) (đóng góp)
// [2026-12-22 04:29 PM kiennt] NT-KHO-020 — màn KSNB06 mở form ở chế độ cửa hàng (prop storeBranch = chi nhánh của cảnh báo): đọc bằng lệnh riêng, hiện yêu cầu của kiểm soát nội bộ, không có nút xử lý (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Field, Loading, Modal, errorText, useApi, useQuery } from '@ketoan/ui-kit';
import { ALERT, ALERT_KIND, CONCLUSION, LEVEL, M, fieldErrors, leftText, moneyText, qtyText, storeState, timeText, type Alert, type Conclusion, type Line } from '../lib';

type Full = { alert: Alert; branchName: string; history: { at: string; action: string; who: string }[]; line: Line | null; can: { xuLy: boolean; giaiTrinh: boolean } };

export function CanhBaoForm({ code, branchCode, storeBranch, onClose, onOpenRef, onSent }: { code: string; branchCode?: string; storeBranch?: string; onClose: () => void; onOpenRef?: (ref: string) => void; onSent?: () => void }) {
  const api = useApi();
  const store = storeBranch !== undefined;
  const q = useQuery({ queryKey: ['ksnb', 'canh-bao', store, code], queryFn: () => api.get<Full>(`${M}/${store ? 'canh-bao-cua-toi' : 'canh-bao'}/${encodeURIComponent(code)}`, { branchCode: store ? storeBranch : branchCode }) });
  const [note, setNote] = useState('');
  const [conclusion, setConclusion] = useState<Conclusion | ''>('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const d = q.data;
  const a = d?.alert;
  const xuLy = !!d?.can.xuLy && !store;
  const request = store ? d?.history.filter((h) => h.action.startsWith('Yêu cầu giải trình')).sort((x, y) => x.at.localeCompare(y.at)).at(-1) : undefined;

  const step = async (verb: 'nhan' | 'yeu-cau' | 'giai-trinh' | 'ket-luan' | 'ghi-chu') => {
    const e: Record<string, string> = {};
    if (verb === 'ket-luan' && !conclusion) e.conclusion = 'Chọn kết luận.';
    if (verb === 'ket-luan' && !reason.trim()) e.reason = 'Vui lòng nhập lý do kết luận.';
    if (['yeu-cau', 'giai-trinh', 'ghi-chu'].includes(verb) && !note.trim()) e.note = verb === 'giai-trinh' ? 'Vui lòng nhập nội dung giải trình.' : 'Nhập nội dung.';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true); setError(null);
    try {
      await api.post(`${M}/canh-bao/${encodeURIComponent(code)}/${verb}`, verb === 'ket-luan' ? { version: a?.version, conclusion, reason } : verb === 'nhan' ? { version: a?.version } : { version: a?.version, note });
      setNote(''); setReason(''); setConclusion('');
      if (verb === 'giai-trinh' && onSent) { onSent(); return; }
      await q.refetch();
    } catch (err) { setError(errorText(err)); setErrs(fieldErrors(err)); } finally { setBusy(false); }
  };
  const ref = a?.docRef ?? (a?.taskCode ? `KK:${a.taskCode}` : null);

  return (
    <Modal wide title={a ? `${a.code} — ${store ? storeState(a) : ALERT[a.status]}` : code} onClose={onClose}
      footer={<>
        <button type="button" className="btn" onClick={onClose}>Đóng</button>
        {a && xuLy && a.status !== 'da-ket-luan' && <button type="button" className="btn" disabled title="Chỉ Trưởng KSNB giao cảnh báo cho người khác — giai đoạn sau">Giao cho người khác</button>}
        {a && xuLy && a.status === 'moi' && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void step('nhan')}>Nhận xử lý</button>}
      </>}>
      <div className="full">
      <ErrorBox error={error ?? (q.error ? errorText(q.error) : null)} />
      {!d && !q.error && <Loading />}
      {d && a && (
        <>
          <div className="form-grid" style={{ maxWidth: 'none' }}>
            <Field label="Loại">{ALERT_KIND[a.kind]}</Field>
            <Field label="Mức"><span className={`badge ${a.level === 'cao' ? 'badge-warn' : 'badge-info'}`}>{LEVEL[a.level]}</span></Field>
            <Field label="Cửa hàng">{a.branchCode} {d.branchName}</Field>
            <Field label="Phát sinh">{timeText(a.raisedAt)}</Field>
            <Field label="Hạn xử lý"><span className={a.overdue ? 'text-danger' : ''}>{timeText(a.dueAt)} {a.status !== 'da-ket-luan' ? `(${leftText(a.leftHours)})` : ''}</span></Field>
            <Field label="Người xử lý">{a.assignee?.name ?? '—'}</Field>
            <Field label="Đối tượng" full>{a.object}</Field>
            <Field label="Quy tắc" full>{a.rule}</Field>
            {a.value > 0 && <Field label="Giá trị">{moneyText(a.value)}</Field>}
            {ref && <Field label="Chứng từ">{onOpenRef ? <button type="button" className="btn btn-xs" onClick={() => onOpenRef(ref)}>{ref}</button> : ref}</Field>}
          </div>
          {d.line && (
            <div className="card card-body" style={{ margin: '8px 0' }}>
              <strong>{d.line.sku} {d.line.name}</strong> — tồn sổ {qtyText(d.line.book)} · lần 1 {qtyText(d.line.c1)} · lần 2 {qtyText(d.line.c2)} · chênh lệch {qtyText(d.line.diff)} {d.line.baseUnit} ({moneyText(d.line.diffValue)})
            </div>
          )}
          {request && <Field label="Yêu cầu của kiểm soát nội bộ" full><div style={{ whiteSpace: 'pre-wrap' }}>{request.action.replace(/^Yêu cầu giải trình:?\s*/, '')} <span className="muted">({request.who}, {timeText(request.at)})</span></div></Field>}
          {a.notes && <Field label="Ghi chú xác minh" full><pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{a.notes}</pre></Field>}
          {a.explanation && <Field label="Giải trình của cửa hàng" full><div style={{ whiteSpace: 'pre-wrap' }}>{a.explanation}</div></Field>}
          {a.status === 'da-ket-luan' && !store && <Field label="Kết luận" full><strong>{a.conclusion ? CONCLUSION[a.conclusion] : ''}</strong> — {a.reason} <span className="muted">({timeText(a.concludedAt)})</span></Field>}

          {a.status === 'dang-xac-minh' && xuLy && (
            <div className="card card-body" style={{ margin: '8px 0' }}>
              <Field label="Nội dung (yêu cầu giải trình / ghi chú)" full>
                <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
                {errs.note && <div className="field-error o-loi-chu" role="alert">{errs.note}</div>}
              </Field>
              <div className="row" style={{ gap: 6, marginBottom: 8 }}>
                <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void step('ghi-chu')}>Thêm ghi chú</button>
                <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void step('yeu-cau')}>Yêu cầu cửa hàng giải trình</button>
              </div>
              <div className="form-grid" style={{ maxWidth: 'none' }}>
                <Field label="Kết luận">
                  <select className="input" value={conclusion} onChange={(e) => setConclusion(e.target.value as Conclusion | '')}>
                    <option value="">— Chọn —</option>{(Object.keys(CONCLUSION) as Conclusion[]).map((c) => <option key={c} value={c}>{CONCLUSION[c]}</option>)}
                  </select>
                  {errs.conclusion && <div className="field-error o-loi-chu" role="alert">{errs.conclusion}</div>}
                </Field>
                <Field label="Lý do kết luận" full>
                  <textarea className="input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
                  {errs.reason && <div className="field-error o-loi-chu" role="alert">{errs.reason}</div>}
                </Field>
              </div>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void step('ket-luan')}>Kết luận</button>
            </div>
          )}
          {a.status === 'cho-giai-trinh' && d.can.giaiTrinh && (
            <div className="card card-body" style={{ margin: '8px 0' }}>
              <Field label="Giải trình của cửa hàng" full>
                <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
                {errs.note && <div className="field-error o-loi-chu" role="alert">{errs.note}</div>}
              </Field>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void step('giai-trinh')}>Gửi giải trình</button>
            </div>
          )}
          <div className="tieu-de-the" style={{ marginTop: 8 }}>Lịch sử xử lý</div>
          <DataGrid rows={d.history} rowKey={(_h, i) => String(i)} maxHeight="30vh" storageKey="ksnb-canh-bao-ls" footerLabel={false}
            columns={[{ key: 'at', header: 'Lúc', type: 'datetime', width: 130 }, { key: 'who', header: 'Người', width: 160 }, { key: 'action', header: 'Việc', width: 420 }]} />
        </>
      )}
    </div>
    </Modal>
  );
}
