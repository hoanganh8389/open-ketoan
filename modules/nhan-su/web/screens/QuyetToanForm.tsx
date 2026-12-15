/**
 * Form quyết toán thuế TNCN năm NSU11 (PHASE-044 B9, bản mô tả §6.4 bước 8, ví dụ §10.3): lập bản nháp cho cả đơn vị, tính từ bảng lương /
 * đợt thưởng đã ghi sổ trong năm, ghi sổ thiếu / thừa từng người, bù trừ vào bảng lương kỳ bù trừ.
 */
// [2026-12-13 06:50 PM khanhtd] PHASE-044 — B9 (S044-11): form lập / tính / ghi sổ quyết toán thuế năm (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useCan, useQuery, useQueryClient, type GridColumn } from '@ketoan/ui-kit';
import { M, P, SETTLE_STATUS, fieldErrors, focusFirst, money, type DanhMuc, type SettleLine, type Settlement } from '../lib';

const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Kiểm trước khi gửi (máy chủ kiểm lại): kỳ bù trừ và ngày chứng từ sau năm quyết toán. */
function checkHead(v: { year: number; applyPeriod: string; settleDate: string }): Record<string, string> {
  const e: Record<string, string> = {};
  if (!(v.year >= 2000 && v.year <= 2100)) e.year = 'Năm quyết toán không đúng';
  if (!PERIOD.test(v.applyPeriod) || Number(v.applyPeriod.slice(0, 4)) <= v.year) e.applyPeriod = `Kỳ lương bù trừ phải là một tháng sau năm ${v.year}`;
  if (!DAY.test(v.settleDate) || Number(v.settleDate.slice(0, 4)) <= v.year) e.settleDate = `Ngày quyết toán phải sau năm ${v.year}`;
  return e;
}

export function QuyetToanLapForm({ dm, onClose, onCreated }: { dm: DanhMuc | undefined; onClose: () => void; onCreated: (s: Settlement) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const today = dm?.today ?? new Date().toISOString().slice(0, 10);
  const [v, setV] = useState({ year: Number(today.slice(0, 4)) - 1, applyPeriod: today.slice(0, 7), settleDate: today, note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const msg = (f: string) => (errs[f] ? <div className="field-error" role="alert">{errs[f]}</div> : null);
  const bad = (f: string) => (errs[f] ? ' is-invalid' : '');
  async function save() {
    const e = checkHead(v);
    setErrs(e); setError(null);
    if (Object.keys(e).length) { focusFirst(e); return; }
    setBusy(true);
    try {
      const s = await api.post<Settlement>(`${M}/quyet-toan`, { ...v, note: v.note.trim() });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'quyet-toan'] });
      onCreated(s);
    } catch (err) {
      const fe = fieldErrors(err);
      setError(errorText(err)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  return (
    <Modal title="Lập quyết toán thuế TNCN năm" onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lập bản nháp và tính ngay">Lập và tính</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error} />
        <div className="muted" role="note">Tính cho cả đơn vị từ bảng lương / đợt thưởng đã ghi sổ có kỳ chi trong năm. Chỉ quyết toán thay người đã uỷ quyền, cư trú, cả năm khấu trừ lũy tiến, còn làm việc. Mỗi năm một bản.</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="year"><Field label="Năm quyết toán (bắt buộc)"><input className={`input${bad('year')}`} type="number" min={2000} max={2100} value={v.year} onChange={(e) => setV({ ...v, year: Number(e.target.value) })} title="Năm quyết toán" /></Field>{msg('year')}</div>
          <div data-field="applyPeriod"><Field label="Kỳ lương bù trừ (bắt buộc)" hint="Thuế thiếu trừ / thừa cộng vào số còn phải chi của bảng lương kỳ này">
            <input className={`input${bad('applyPeriod')}`} type="month" value={v.applyPeriod} onChange={(e) => setV({ ...v, applyPeriod: e.target.value })} title="Kỳ lương bù trừ" />
          </Field>{msg('applyPeriod')}</div>
          <div data-field="settleDate"><Field label="Ngày chứng từ (bắt buộc)"><input className={`input${bad('settleDate')}`} type="date" value={v.settleDate} onChange={(e) => setV({ ...v, settleDate: e.target.value })} title="Ngày quyết toán" /></Field>{msg('settleDate')}</div>
          <div style={{ gridColumn: 'span 3' }}><Field label="Ghi chú"><input className="input" value={v.note} maxLength={2000} onChange={(e) => setV({ ...v, note: e.target.value })} title="Ghi chú" /></Field></div>
        </div>
      </div>
    </Modal>
  );
}

export function QuyetToanForm({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: (msg: string) => void }) {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['nhan-su', 'quyet-toan', id], queryFn: () => api.get<Settlement>(`${M}/quyet-toan/${id}`) });
  const s = q.data;
  const [head, setHead] = useState<{ applyPeriod: string; settleDate: string } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const msg = (f: string) => (errs[f] ? <div className="field-error" role="alert">{errs[f]}</div> : null);
  const bad = (f: string) => (errs[f] ? ' is-invalid' : '');
  const h = head ?? (s ? { applyPeriod: s.applyPeriod, settleDate: s.settleDate } : { applyPeriod: '', settleDate: '' });
  const draft = s?.status === 'draft';
  const posted = s?.status === 'posted';

  async function act(verb: 'tinh' | 'ghi-so' | 'bo-ghi-so' | 'huy', done: string) {
    if (!s) return;
    const e: Record<string, string> = verb === 'tinh' ? checkHead({ year: s.year, ...h }) : {};
    if ((verb === 'bo-ghi-so' || verb === 'huy') && !reason.trim()) e.reason = 'Nhập lý do';
    setErrs(e); setError(null);
    if (Object.keys(e).length) { focusFirst(e); return; }
    if (verb === 'ghi-so' && !window.confirm(`Ghi sổ quyết toán năm ${s.year}: thu thêm ${money(s.totals?.due ?? 0)} đ, hoàn ${money(s.totals?.refund ?? 0)} đ, bù trừ kỳ lương ${s.applyPeriod}?`)) return;
    setBusy(true);
    try {
      const body: Record<string, unknown> = { version: s.version };
      if (verb === 'tinh') Object.assign(body, h);
      if (verb === 'bo-ghi-so' || verb === 'huy') body.reason = reason.trim();
      await api.post<Settlement>(`${M}/quyet-toan/${s.id}/${verb}`, body);
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'quyet-toan'] });
      setHead(null); setReason('');
      onChanged(done);
    } catch (err) {
      const fe = fieldErrors(err);
      setError(errorText(err)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }

  const cols: GridColumn<SettleLine>[] = [
    { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 80 },
    { key: 'employeeName', header: 'Họ tên', width: 170 },
    { key: 'taxCode', header: 'MST', type: 'code', width: 110, value: (l) => l.taxCode ?? '' },
    { key: 'taxable', header: 'Thu nhập chịu thuế', type: 'money', width: 125, value: (l) => l.taxable },
    { key: 'deductions', header: <span title="Bản thân 12 tháng + người phụ thuộc + BH bắt buộc">Giảm trừ</span>, type: 'money', width: 120, value: (l) => l.selfDeduction + l.dependentDeduction + l.insurance },
    { key: 'assessable', header: 'Thu nhập tính thuế', type: 'money', width: 125, value: (l) => l.assessable },
    { key: 'annualTax', header: 'Thuế cả năm', type: 'money', width: 105, value: (l) => l.annualTax },
    { key: 'withheld', header: 'Đã khấu trừ', type: 'money', width: 105, value: (l) => l.withheld },
    { key: 'diff', header: <span title="Dương = thiếu (thu thêm); âm = thừa (hoàn)">Thiếu (+) / thừa (−)</span>, type: 'money', width: 120, value: (l) => l.diff },
    { key: 'eligible', header: 'Quyết toán thay', width: 260, value: (l) => (l.eligible ? 'Có' : `Không — ${l.reasons.join('; ')}`) },
  ];
  return (
    <Modal title={s ? `Quyết toán thuế TNCN năm ${s.year} — ${SETTLE_STATUS[s.status]}` : 'Quyết toán thuế TNCN năm'} onClose={onClose} wide footer={<>
      {draft && can(P.tncnLap) && <button type="button" className="btn" disabled={busy} onClick={() => act('tinh', 'Đã tính lại quyết toán')} title="Đọc lại bảng đã ghi sổ, uỷ quyền, tham số tại 31/12">Tính lại</button>}
      {draft && can(P.tncnDuyet) && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act('ghi-so', 'Đã ghi sổ quyết toán')} title="Mỗi người thiếu / thừa một phiếu kế toán">Ghi sổ</button>}
      {posted && can(P.tncnDuyet) && <button type="button" className="btn" disabled={busy} onClick={() => act('bo-ghi-so', 'Đã bỏ ghi sổ quyết toán')} title="Đảo các phiếu, bản về nháp (cần lý do)">Bỏ ghi sổ</button>}
      {draft && can(P.tncnLap) && <button type="button" className="btn" disabled={busy} onClick={() => act('huy', 'Đã huỷ bản quyết toán')} title="Huỷ bản nháp (cần lý do)">Huỷ</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={q.error ? errorText(q.error) : error} />
        {s && <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px 16px' }}>
            <div data-field="applyPeriod"><Field label="Kỳ lương bù trừ"><input className={`input${bad('applyPeriod')}`} type="month" disabled={!draft} value={h.applyPeriod} onChange={(e) => setHead({ ...h, applyPeriod: e.target.value })} title="Kỳ lương bù trừ" /></Field>{msg('applyPeriod')}</div>
            <div data-field="settleDate"><Field label="Ngày chứng từ"><input className={`input${bad('settleDate')}`} type="date" disabled={!draft} value={h.settleDate} onChange={(e) => setHead({ ...h, settleDate: e.target.value })} title="Ngày quyết toán" /></Field>{msg('settleDate')}</div>
            <div><Field label="Quyết toán thay"><span>{s.totals?.eligible ?? 0} / {s.totals?.people ?? 0} người</span></Field></div>
            <div><Field label="Thu thêm / hoàn"><span>{money(s.totals?.due ?? 0)} đ / {money(s.totals?.refund ?? 0)} đ</span></Field></div>
          </div>
          {draft && head && <div className="muted" role="note">Đổi kỳ / ngày rồi bấm Tính lại để lưu.</div>}
          {s.cancelledReason && <div className="muted">Lý do lần huỷ / bỏ ghi sổ gần nhất: {s.cancelledReason}</div>}
          <div data-field="lines">
            <DataGrid<SettleLine> rows={s.lines ?? []} columns={cols} rowKey={(l) => l.id} storageKey="nhan-su-quyet-toan" exportName={`quyet-toan-${s.year}`} emptyText="Không có ai có thu nhập ở bảng đã ghi sổ trong năm." />
            {msg('lines')}
          </div>
          {(draft || posted) && <div data-field="reason"><Field label="Lý do (bỏ ghi sổ, huỷ)"><input className={`input${bad('reason')}`} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} title="Lý do" /></Field>{msg('reason')}</div>}
        </>}
      </div>
    </Modal>
  );
}
