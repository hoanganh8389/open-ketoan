/**
 * Form ca làm việc NSU06 (PHASE-044 B6): mã, tên, giờ vào / ra, nghỉ giữa ca, giờ đêm của ca, còn dùng. Giờ làm máy chủ tính
 * = (ra − vào, ca qua đêm cộng 24h) − nghỉ giữa ca; màn tính trước để người nhập thấy. Mã không đổi sau khi lập.
 */
// [2026-12-12 02:10 PM khanhtd] PHASE-044 — B6 (S044-8): form thêm / sửa ca làm việc (đóng góp)
import { useState } from 'react';
import { ErrorBox, Field, Modal, errorText, useApi, useQueryClient } from '@ketoan/ui-kit';
import { M, fieldErrors, focusFirst, type Shift } from '../lib';

const mins = (t: string) => { const [h, m] = t.split(':').map(Number) as [number, number]; return h * 60 + m; };
export const shiftHours = (start: string, end: string, brk: number) => {
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return 0;
  let span = mins(end) - mins(start);
  if (span <= 0) span += 1440;
  return Math.round(((span - brk) / 60) * 100) / 100;
};

export function CaForm({ shift, onClose, onDone }: { shift: Shift | null; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [v, setV] = useState({
    code: shift?.code ?? '', name: shift?.name ?? '', startTime: shift?.startTime ?? '08:00', endTime: shift?.endTime ?? '17:00',
    breakMinutes: String(shift?.breakMinutes ?? 60), nightHours: String(shift?.nightHours ?? 0), isActive: shift?.isActive ?? true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v, val: string | boolean) => setV((s) => ({ ...s, [k]: val }));
  const hours = shiftHours(v.startTime, v.endTime, Number(v.breakMinutes || 0));

  function precheck() {
    const e: Record<string, string> = {};
    if (!/^[A-Za-z0-9._-]{1,32}$/.test(v.code)) e.code = 'Mã ca: chữ, số, . _ - (tối đa 32)';
    if (!v.name.trim()) e.name = 'Nhập tên ca';
    if (!(hours > 0)) e.breakMinutes = 'Nghỉ giữa ca dài hơn cả ca — kiểm tra giờ vào / ra';
    if (Number(v.nightHours || 0) > hours) e.nightHours = `Giờ đêm không quá giờ làm (${hours})`;
    return e;
  }
  async function save() {
    const pre = precheck();
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    try {
      await api.post<Shift>(`${M}/ca`, {
        ...(shift ? { id: shift.id, version: shift.version } : {}), code: v.code, name: v.name.trim(), startTime: v.startTime, endTime: v.endTime,
        breakMinutes: Number(v.breakMinutes || 0), nightHours: Number(v.nightHours || 0), isActive: v.isActive,
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'ca'] });
      onDone(`Đã lưu ca ${v.code}`);
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  const box = (f: string) => errs[f] && <div className="field-error" role="alert">{errs[f]}</div>;
  const inp = (k: 'code' | 'name' | 'startTime' | 'endTime' | 'breakMinutes' | 'nightHours', label: string, title: string, type = 'text') => (
    <div data-field={k}><Field label={label}>
      <input className={`input${errs[k] ? ' is-invalid' : ''}`} type={type} value={v[k]} disabled={k === 'code' && !!shift} title={title}
        onChange={(e) => set(k, k === 'breakMinutes' || k === 'nightHours' ? e.target.value.replace(/[^\d.]/g, '') : e.target.value)} />
    </Field>{box(k)}</div>
  );
  return (
    <Modal title={shift ? `Sửa ca ${shift.code}` : 'Thêm ca làm việc'} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lưu ca">Lưu</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error} />
        {inp('code', 'Mã ca (bắt buộc, không đổi sau khi lập)', 'Mã ca')}
        {inp('name', 'Tên ca (bắt buộc)', 'Tên ca')}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px 16px' }}>
          {inp('startTime', 'Giờ vào', 'Giờ vào ca', 'time')}
          {inp('endTime', 'Giờ ra (nhỏ hơn giờ vào = qua đêm)', 'Giờ ra ca', 'time')}
          {inp('breakMinutes', 'Nghỉ giữa ca (phút)', 'Phút nghỉ giữa ca, không tính công')}
          {inp('nightHours', 'Giờ đêm của ca (22h–6h)', 'Số giờ của ca rơi vào ban đêm — điền sẵn giờ đêm cho ngày xếp ca này')}
        </div>
        <div className="muted">Giờ làm của ca: <b>{hours > 0 ? hours : '—'}</b> giờ.</div>
        <label title="Ca ngừng dùng không xếp được nữa; ngày công cũ giữ nguyên"><input type="checkbox" checked={v.isActive} onChange={(e) => set('isActive', e.target.checked)} /> Còn dùng</label>
      </div>
    </Modal>
  );
}
