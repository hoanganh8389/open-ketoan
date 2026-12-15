/**
 * Form lập phiếu NSU05 (PHASE-044 B5): tạm ứng lương, chi lương từ bảng đã ghi sổ, nộp BH / KPCĐ / thuế TNCN.
 * Mỗi phiếu gửi sổ một chứng từ manual_journal theo lý do loại journal (Nợ 334 / 338x / 3335 — Có tiền); lý do trống = lý do mặc định ở NSU09.
 * Màn báo trước điều biết chắc (số tiền, ngày, vượt số còn phải nộp); số còn phải chi / nộp và sổ do máy chủ kiểm lại.
 */
// [2026-12-11 05:00 PM khanhtd] PHASE-044 — B5: form phiếu tạm ứng, chi lương, nộp cơ quan (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { M, PAY_KIND, fieldErrors, focusFirst, money, type Due, type Employee, type RemitKind } from '../lib';

export type ChiMode = { kind: 'advance'; branchCode: string; period: string } | { kind: 'salary'; due: Due } | { kind: 'remit'; due: Due; remit: RemitKind };

const today = () => new Date().toISOString().slice(0, 10);

export function ChiLuongForm({ mode, onClose, onDone }: { mode: ChiMode; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const remitRow = mode.kind === 'remit' ? mode.due.remit.find((r) => r.kind === mode.remit) : undefined;
  const payable = mode.kind === 'salary' ? mode.due.salary.filter((s) => s.due > 0) : [];
  const [payDate, setPayDate] = useState(today());
  const [reasonCode, setReasonCode] = useState('');
  const [amount, setAmount] = useState(remitRow ? String(remitRow.due) : '');
  const [period, setPeriod] = useState(mode.kind === 'advance' ? mode.period : '');
  const [employeeId, setEmployeeId] = useState('');
  const [pick, setPick] = useState<Set<string>>(new Set(payable.map((s) => s.employeeId)));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const emps = useQuery({
    queryKey: ['nhan-su', 'nhan-vien', 'chon', mode.kind === 'advance' ? mode.branchCode : ''],
    enabled: mode.kind === 'advance',
    queryFn: () => api.get<{ items: Employee[] }>(`${M}/nhan-vien`, { branchCodes: mode.kind === 'advance' ? mode.branchCode : undefined }),
  });

  function precheck() {
    const e: Record<string, string> = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payDate)) e.payDate = 'Chọn ngày chi';
    if (mode.kind === 'advance') {
      if (!employeeId) e.employeeId = 'Chọn nhân viên';
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) e.period = 'Chọn kỳ lương';
      if (!(Number(amount) > 0)) e.amount = 'Số tiền phải lớn hơn 0';
    }
    if (mode.kind === 'salary' && !pick.size) e.employeeIds = 'Chọn ít nhất một người';
    if (mode.kind === 'remit') {
      if (!(Number(amount) > 0)) e.amount = 'Số tiền phải lớn hơn 0';
      else if (remitRow && Number(amount) > remitRow.due) e.amount = `Vượt số còn phải nộp ${money(remitRow.due)}`;
    }
    return e;
  }
  async function submit() {
    const pre = precheck();
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    const base = { payDate, ...(reasonCode.trim() ? { reasonCode: reasonCode.trim() } : {}), ...(note.trim() ? { note: note.trim() } : {}) };
    try {
      if (mode.kind === 'advance') {
        await api.post(`${M}/tam-ung`, { ...base, employeeId, period, amount: Number(amount) });
        onDone(`Đã chi tạm ứng ${money(Number(amount))} kỳ ${period}`);
      } else if (mode.kind === 'salary') {
        const r = await api.post<{ count: number }>(`${M}/bang-luong/${mode.due.runId}/chi-luong`, { ...base, employeeIds: [...pick] });
        onDone(`Đã lập ${r.count} phiếu chi lương kỳ ${mode.due.period}`);
      } else {
        await api.post(`${M}/bang-luong/${mode.due.runId}/nop`, { ...base, kind: mode.remit, amount: Number(amount) });
        onDone(`${PAY_KIND[mode.remit]} ${money(Number(amount))} kỳ ${mode.due.period}`);
      }
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }

  const title = mode.kind === 'advance' ? 'Tạm ứng lương' : mode.kind === 'salary' ? `Chi lương kỳ ${mode.due.period} — ${mode.due.branchCode}` : `${PAY_KIND[mode.remit]} kỳ ${mode.due.period} — ${mode.due.branchCode}`;
  const box = (f: string) => errs[f] && <div className="field-error" role="alert">{errs[f]}</div>;
  return (
    <Modal title={title} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={submit} title="Lập phiếu và ghi sổ ngay">Lập phiếu</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error} />
        {mode.kind === 'advance' && <div className="alert alert-warn" role="note">Tạm ứng ghi Nợ 334 của nhân viên. Chỉ lập được khi bảng lương kỳ đó còn nháp (hoặc chưa lập); bảng lương trừ tạm ứng khi tính lại.</div>}
        {mode.kind === 'advance' && <>
          <div data-field="employeeId"><Field label="Nhân viên">
            <select className={`input${errs.employeeId ? ' is-invalid' : ''}`} value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} title="Nhân viên đang dùng của chi nhánh">
              <option value="">— chọn —</option>
              {(emps.data?.items ?? []).filter((x) => x.isActive).map((x) => <option key={x.id} value={x.id}>{x.code} — {x.fullName}</option>)}
            </select>
          </Field>{box('employeeId')}</div>
          <div data-field="period"><Field label="Kỳ lương trừ tạm ứng">
            <input className={`input${errs.period ? ' is-invalid' : ''}`} type="month" value={period} onChange={(e) => setPeriod(e.target.value)} title="Kỳ lương sẽ trừ khoản tạm ứng này" />
          </Field>{box('period')}</div>
        </>}
        {mode.kind === 'salary' && <div data-field="employeeIds">
          {/* [2026-12-15 10:10 AM khanhtd] PHASE-044 — SC-UI-4 (R-VF-2): DataGrid của ui-kit thay bảng HTML thô (đóng góp) */}
          <DataGrid<Due['salary'][number]> rows={payable} rowKey={(s) => s.employeeId} storageKey="nhan-su-chi-luong-chon" exportName="chi-luong-chon"
            columns={[
              { key: 'pick', header: '', type: 'check', noFilter: true, noSort: true, width: 36, value: (s) => pick.has(s.employeeId),
                render: (s) => <input type="checkbox" checked={pick.has(s.employeeId)} title="Chi cho người này"
                  onChange={(e) => setPick((p) => { const n = new Set(p); if (e.target.checked) n.add(s.employeeId); else n.delete(s.employeeId); return n; })} /> },
              { key: 'employeeCode', header: 'Mã NV', type: 'code' },
              { key: 'net', header: 'Thực lĩnh', type: 'money', sum: true },
              { key: 'advance', header: 'Tạm ứng', title: 'Tạm ứng đã chi + nhập tay', type: 'money', sum: true, value: (s) => s.manualAdvance + s.recordedAdvance },
              { key: 'paid', header: 'Đã chi', title: 'Đã chi lương', type: 'money', sum: true },
              { key: 'due', header: 'Còn phải chi', type: 'money', sum: true, bold: true },
            ]} />
          {!payable.length && <div className="muted">Không còn ai phải chi.</div>}
          {box('employeeIds')}
          <div className="muted">Mỗi người một phiếu đúng số còn phải chi.</div>
        </div>}
        {(mode.kind === 'advance' || mode.kind === 'remit') && <div data-field="amount"><Field label={mode.kind === 'remit' ? `Số nộp (còn phải nộp ${money(remitRow?.due ?? 0)})` : 'Số tiền'}>
          <input className={`input${errs.amount ? ' is-invalid' : ''}`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} title="Số tiền (đồng)" />
        </Field>{box('amount')}</div>}
        <div data-field="payDate"><Field label="Ngày chi">
          <input className={`input${errs.payDate ? ' is-invalid' : ''}`} type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} title="Ngày chứng từ chi" />
        </Field>{box('payDate')}</div>
        <div data-field="reasonCode"><Field label="Lý do chi (trống = mặc định ở NSU09)">
          <input className={`input${errs.reasonCode ? ' is-invalid' : ''}`} value={reasonCode} onChange={(e) => setReasonCode(e.target.value)} title="Mã lý do loại journal: chọn lý do tiền mặt hoặc chuyển khoản" />
        </Field>{box('reasonCode')}</div>
        <Field label="Ghi chú"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} title="Ghi chú phiếu" /></Field>
      </div>
    </Modal>
  );
}
