/**
 * Form hợp đồng lao động NSU03 (PHASE-044 B1): lập / sửa bản nháp, duyệt (kế toán trưởng), huỷ bản nháp, chấm dứt hợp đồng đang hiệu lực.
 * Hợp đồng đã duyệt không sửa — lập hợp đồng mới. Luật (lương tối thiểu vùng, thời hạn thử việc, xác định thời hạn, chồng thời gian) kiểm ở máy chủ
 * theo thư viện tham số pháp lý; màn chỉ báo trước những gì biết chắc (thiếu ô, ngày ngược).
 */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): form hợp đồng lao động (đóng góp)
// [2026-12-09 11:50 AM khanhtd] PHASE-044 — B2 (S044-4): ô phụ cấp tính đóng BHXH (đóng góp)
import { useState } from 'react';
import { ErrorBox, Field, Modal, errorText, useApi, useCan, useQuery, useQueryClient } from '@bizcity/ui-kit';
import { C_STATUS, KIND, LEVEL, M, P, fieldErrors, focusFirst, money, type Contract, type DanhMuc, type Employee, type Finding, type Kind } from '../lib';

export function HopDongForm({ contract, dm, onClose, onSaved }: { contract: Contract | null; dm: DanhMuc | undefined; onClose: () => void; onSaved: (c: Contract, msg: string) => void }) {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const isNew = !contract;
  const draft = isNew || contract.status === 'draft';
  const editable = draft && can(P.hdLap);
  const [v, setV] = useState({
    employeeId: contract?.employeeId ?? '', contractNo: contract?.contractNo ?? '', kind: (contract?.kind ?? 'probation') as Kind,
    probationLevel: contract?.probationLevel ?? 'khac', startDate: contract?.startDate ?? dm?.today ?? '', endDate: contract?.endDate ?? '',
    baseSalary: contract ? String(contract.baseSalary) : '', insAllowance: contract ? String(contract.insAllowance ?? 0) : '0', insured: contract?.insured ?? true, note: contract?.note ?? '',
  });
  const [endedOn, setEndedOn] = useState(dm?.today ?? '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [warnings, setWarnings] = useState<Finding[]>([]);
  const emps = useQuery({ queryKey: ['nhan-su', 'nhan-vien', 'chon'], enabled: editable,
    queryFn: () => api.get<{ items: Employee[] }>(`${M}/nhan-vien`, { active: 'true' }) });

  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((s) => ({ ...s, [k]: val }));
  const msg = (f: string) => (errs[f] ? <div className="field-error" role="alert">{errs[f]}</div> : null);
  const bad = (f: string) => (errs[f] ? ' is-invalid' : '');
  const fail = (e: unknown) => { const fe = fieldErrors(e); setError(errorText(e)); setErrs(fe); focusFirst(fe); };

  /** Báo trước khi bấm: những gì biết chắc mà không cần tham số pháp lý. */
  function precheck(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!v.employeeId) e.employeeId = 'Chưa chọn nhân viên';
    if (!v.contractNo.trim()) e.contractNo = 'Thiếu số hợp đồng';
    if (!v.startDate) e.startDate = 'Thiếu ngày bắt đầu';
    if (v.kind !== 'indefinite' && !v.endDate) e.endDate = 'Hợp đồng thử việc / xác định thời hạn cần ngày kết thúc';
    if (v.endDate && v.startDate && v.endDate < v.startDate) e.endDate = 'Ngày kết thúc trước ngày bắt đầu';
    if (!(Number(v.baseSalary) > 0)) e.baseSalary = 'Lương cơ bản phải lớn hơn 0';
    return e;
  }
  async function save() {
    const pre = precheck();
    setError(null); setWarnings([]); setErrs(pre);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    try {
      const r = await api.post<{ contract: Contract; warnings: Finding[] }>(`${M}/hop-dong`, {
        ...(contract ? { id: contract.id, version: contract.version } : {}), ...v, contractNo: v.contractNo.trim(),
        probationLevel: v.kind === 'probation' ? v.probationLevel : null, endDate: v.kind === 'indefinite' ? null : v.endDate || null,
        baseSalary: Number(v.baseSalary), insAllowance: Number(v.insAllowance || 0),
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      setWarnings(r.warnings);
      onSaved(r.contract, `Đã lưu bản nháp ${r.contract.contractNo}`);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function approve() {
    if (!contract || !window.confirm(`Duyệt hợp đồng ${contract.contractNo}? Đã duyệt thì không sửa được.`)) return;
    setBusy(true); setError(null); setErrs({});
    try {
      const c = await api.post<Contract>(`${M}/hop-dong/${contract.id}/duyet`, { version: contract.version });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onSaved(c, `Đã duyệt ${c.contractNo}`);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function cancelOrEnd() {
    if (!contract) return;
    const ending = contract.status === 'running';
    const pre: Record<string, string> = {};
    if (!reason.trim()) pre.reason = 'Nhập lý do';
    if (ending && !endedOn) pre.endedOn = 'Chấm dứt hợp đồng đang hiệu lực cần ngày chấm dứt';
    if (ending && endedOn && endedOn < contract.startDate) pre.endedOn = `Ngày chấm dứt trước ngày bắt đầu hợp đồng (${contract.startDate})`;
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    if (!window.confirm(ending ? `Chấm dứt hợp đồng ${contract.contractNo} từ ${endedOn}?` : `Huỷ bản nháp ${contract.contractNo}?`)) return;
    setBusy(true);
    try {
      const c = await api.post<Contract>(`${M}/hop-dong/${contract.id}/huy`, { version: contract.version, reason: reason.trim(), ...(ending ? { endedOn } : {}) });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onSaved(c, ending ? `Đã chấm dứt ${c.contractNo}` : `Đã huỷ ${c.contractNo}`);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  const canEnd = !isNew && can(P.hdHuy) && (contract.status === 'draft' || contract.status === 'running');
  const title = isNew ? 'Lập hợp đồng lao động' : `Hợp đồng ${contract.contractNo} — ${contract.employeeCode} ${contract.employeeName} · ${C_STATUS[contract.status]}`;
  return (
    <Modal wide title={title} onClose={onClose} footer={<>
      {editable && <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lưu bản nháp (máy chủ kiểm luật lao động)">Lưu nháp</button>}
      {!isNew && contract.status === 'draft' && can(P.hdDuyet) && <button type="button" className="btn btn-primary" disabled={busy} onClick={approve}
        title="Kế toán trưởng duyệt — kiểm lại luật với tham số tại thời điểm duyệt">Duyệt</button>}
      {canEnd && <button type="button" className="btn" disabled={busy} onClick={cancelOrEnd}
        title={contract.status === 'draft' ? 'Huỷ bản nháp (giữ lại, không xoá)' : 'Chấm dứt hợp đồng đang hiệu lực'}>{contract.status === 'draft' ? 'Huỷ nháp' : 'Chấm dứt'}</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={error} />
        {warnings.length > 0 && <div className="alert alert-warn" role="status">{warnings.map((w) => <div key={w.code + (w.field ?? '')}>{w.title}</div>)}</div>}
        {!isNew && contract.expiringSoon && <div className="alert alert-warn" role="status">Hợp đồng sắp hết hạn ({contract.endDate}) — chuẩn bị gia hạn hoặc lập hợp đồng mới.</div>}
        {!draft && <div className="alert" role="note">Hợp đồng đã duyệt không sửa được. Thay đổi điều khoản: lập hợp đồng mới.</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="employeeId"><Field label="Nhân viên (bắt buộc)">
            {editable ? (
              <select className={`input${bad('employeeId')}`} name="employeeId" value={v.employeeId} disabled={!isNew} onChange={(e) => set('employeeId', e.target.value)} title="Nhân viên ký hợp đồng (hồ sơ đang dùng)">
                <option value="">— Chọn nhân viên —</option>
                {(emps.data?.items ?? []).map((e) => <option key={e.id} value={e.id}>{e.code} — {e.fullName}</option>)}
              </select>
            ) : <input className="input" disabled value={`${contract?.employeeCode ?? ''} — ${contract?.employeeName ?? ''}`} />}
          </Field>{msg('employeeId')}</div>
          <div data-field="contractNo"><Field label="Số hợp đồng (bắt buộc)">
            <input className={`input${bad('contractNo')}`} name="contractNo" value={v.contractNo} disabled={!editable} onChange={(e) => set('contractNo', e.target.value)} title="Số hợp đồng — không trùng trong đơn vị" />
          </Field>{msg('contractNo')}</div>
          <div data-field="kind"><Field label="Loại hợp đồng">
            <select className={`input${bad('kind')}`} name="kind" value={v.kind} disabled={!editable} onChange={(e) => set('kind', e.target.value as Kind)} title="Loại hợp đồng">
              {(Object.keys(KIND) as Kind[]).map((k) => <option key={k} value={k}>{KIND[k]}</option>)}
            </select>
          </Field>{msg('kind')}</div>
          {v.kind === 'probation' && <div data-field="probationLevel"><Field label="Mức công việc thử việc" hint="Quyết định thời hạn thử việc tối đa">
            <select className={`input${bad('probationLevel')}`} name="probationLevel" value={v.probationLevel} disabled={!editable} onChange={(e) => set('probationLevel', e.target.value)} title="Mức công việc thử việc">
              {Object.entries(LEVEL).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
          </Field>{msg('probationLevel')}</div>}
          <div data-field="startDate"><Field label="Từ ngày (bắt buộc)">
            <input className={`input${bad('startDate')}`} type="date" name="startDate" value={v.startDate} disabled={!editable} onChange={(e) => set('startDate', e.target.value)} title="Ngày bắt đầu" />
          </Field>{msg('startDate')}</div>
          {v.kind !== 'indefinite' && <div data-field="endDate"><Field label="Đến ngày (bắt buộc)">
            <input className={`input${bad('endDate')}`} type="date" name="endDate" value={v.endDate} disabled={!editable} onChange={(e) => set('endDate', e.target.value)} title="Ngày kết thúc" />
          </Field>{msg('endDate')}</div>}
          <div data-field="baseSalary"><Field label="Lương cơ bản tháng (bắt buộc)" hint={v.baseSalary && Number(v.baseSalary) > 0 ? `${money(Number(v.baseSalary))} đ` : 'Không thấp hơn lương tối thiểu vùng'}>
            <input className={`input${bad('baseSalary')}`} inputMode="numeric" name="baseSalary" value={v.baseSalary} disabled={!editable} onChange={(e) => set('baseSalary', e.target.value.replace(/[^\d]/g, ''))} title="Lương cơ bản tháng (đồng)" />
          </Field>{msg('baseSalary')}</div>
          <div data-field="insAllowance"><Field label="Phụ cấp tính đóng BHXH" hint={Number(v.insAllowance) > 0 ? `${money(Number(v.insAllowance))} đ / tháng` : 'Chức vụ, trách nhiệm… — cộng vào lương đóng bảo hiểm'}>
            <input className={`input${bad('insAllowance')}`} inputMode="numeric" name="insAllowance" value={v.insAllowance} disabled={!editable} onChange={(e) => set('insAllowance', e.target.value.replace(/[^\d]/g, ''))} title="Phụ cấp tính đóng BHXH (đồng / tháng)" />
          </Field>{msg('insAllowance')}</div>
          <div><Field label="Tham gia bảo hiểm">
            <label><input type="checkbox" checked={v.insured} disabled={!editable} onChange={(e) => set('insured', e.target.checked)} /> Đóng BHXH, BHYT, BHTN</label>
          </Field></div>
          <div><Field label="Ghi chú">
            <input className="input" name="note" value={v.note} disabled={!editable} onChange={(e) => set('note', e.target.value)} title="Ghi chú" />
          </Field></div>
        </div>
        {!isNew && contract.endedOn && <div className="muted">Chấm dứt ngày {contract.endedOn}{contract.endedReason ? ` — ${contract.endedReason}` : ''}</div>}
        {!isNew && contract.status === 'cancelled' && contract.endedReason && <div className="muted">Lý do huỷ: {contract.endedReason}</div>}
        {canEnd && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px', borderTop: '1px solid var(--border, #ddd)', paddingTop: 10 }}>
            {contract.status === 'running' && <div data-field="endedOn"><Field label="Ngày chấm dứt">
              <input className={`input${bad('endedOn')}`} type="date" value={endedOn} onChange={(e) => setEndedOn(e.target.value)} title="Ngày chấm dứt hợp đồng" />
            </Field>{msg('endedOn')}</div>}
            <div data-field="reason" style={{ gridColumn: 'span 2' }}><Field label={contract.status === 'running' ? 'Lý do chấm dứt' : 'Lý do huỷ'}>
              <input className={`input${bad('reason')}`} value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do (bắt buộc)" />
            </Field>{msg('reason')}</div>
          </div>
        )}
      </div>
    </Modal>
  );
}
