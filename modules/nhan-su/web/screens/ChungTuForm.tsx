/**
 * NSU11 — Lập chứng từ khấu trừ thuế TNCN (PHASE-044 G16, NT-NS-008): một người × một năm × khoảng tháng; số liệu lấy từ bảng lương / đợt
 * thưởng đã ghi sổ, cấp số ngay khi lập. Lập thay thế (chứng từ đã huỷ) thì giữ người, năm, tháng của chứng từ cũ. Chưa ký số.
 */
// [2026-12-18 08:47 AM khanhtd] PHASE-044 — G16 / NT-NS-008: form lập chứng từ khấu trừ (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useState } from 'react';
import { ErrorBox, Field, Modal, errorText, useApi, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { M, fieldErrors, focusFirst, money, type Employee, type PitCert } from '../lib';

type V = { employeeId: string; year: string; fromMonth: string; toMonth: string };

const GIAI_THICH: Record<keyof V, string[]> = {
  employeeId: ['Người được cấp chứng từ. Số liệu lấy từ mọi chi nhánh của người này.'],
  year: ['Năm trả thu nhập.'],
  fromMonth: ['Tháng trả thu nhập đầu tiên. Người ký HĐLĐ từ 3 tháng thường cấp một chứng từ cả năm (tháng 1–12).',
    'Một người không có hai chứng từ còn hiệu lực trùng tháng trong năm — huỷ chứng từ cũ rồi lập thay thế.'],
  toMonth: ['Tháng trả thu nhập cuối cùng (từ tháng đầu trở đi).'],
};
const hint = (k: keyof V) => GIAI_THICH[k].join('\n');
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1));

/** Kiểm trước khi gửi — trùng luật máy chủ (action nhan-su.chung-tu-kt.lap). */
export function checkChungTuForm(v: V, active: readonly PitCert[] = []): Record<string, string> {
  const e: Record<string, string> = {};
  if (!v.employeeId) e.employeeId = 'Chọn nhân viên';
  if (!/^\d{4}$/.test(v.year)) e.year = 'Năm 4 chữ số';
  if (Number(v.fromMonth) > Number(v.toMonth)) e.toMonth = 'Tháng cuối phải từ tháng đầu trở đi';
  const clash = active.find((c) => c.status === 'active' && c.employeeId === v.employeeId && c.year === Number(v.year)
    && c.fromMonth <= Number(v.toMonth) && Number(v.fromMonth) <= c.toMonth);
  if (clash && !e.toMonth) e.fromMonth = `Đã có chứng từ số ${clash.no} còn hiệu lực cho tháng ${clash.fromMonth}–${clash.toMonth} — huỷ rồi lập thay thế`;
  return e;
}

export function ChungTuForm({ year, replaces, existing, onClose, onDone }: { year: number; replaces: PitCert | null; existing: readonly PitCert[]; onClose: () => void; onDone: (c: PitCert) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const emps = useQuery({ queryKey: ['nhan-su', 'nhan-vien', 'chon', 'tat-ca'], enabled: !replaces, queryFn: () => api.get<{ items: Employee[] }>(`${M}/nhan-vien`) });
  const [v, setV] = useState<V>({
    employeeId: replaces?.employeeId ?? '', year: String(replaces?.year ?? year),
    fromMonth: String(replaces?.fromMonth ?? 1), toMonth: String(replaces?.toMonth ?? 12),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const set = <K extends keyof V>(k: K, val: V[K]) => setV((s) => ({ ...s, [k]: val }));
  const box = (f: string) => errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>;
  const bad = (f: string) => (errs[f] ? ' o-loi' : '');

  async function save() {
    const pre = checkChungTuForm(v, existing);
    setErrs(pre);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true); setError(null);
    try {
      const r = await api.post<PitCert>(`${M}/thue-tncn/chung-tu`, {
        employeeId: v.employeeId, year: Number(v.year), fromMonth: Number(v.fromMonth), toMonth: Number(v.toMonth), ...(replaces ? { replacesId: replaces.id } : {}),
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'chung-tu'] });
      onDone(r);
    } catch (e) { const fe = fieldErrors(e); setErrs(fe); focusFirst(fe); setError(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <Modal title={replaces ? `Lập chứng từ thay thế số ${replaces.no}` : 'Lập chứng từ khấu trừ thuế TNCN'} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()} title="Lập và cấp số chứng từ từ bảng lương / đợt thưởng đã ghi sổ">Lập chứng từ</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error ?? (emps.error ? errorText(emps.error) : null)} />
        {replaces
          ? <div className="muted">{replaces.snapshot.employee.code} — {replaces.snapshot.employee.name} · tháng {replaces.fromMonth}–{replaces.toMonth}/{replaces.year} · thuế cũ {money(replaces.snapshot.figures.pit)} đ</div>
          : <div data-field="employeeId"><Field label="Nhân viên (bắt buộc)" hint={hint('employeeId')}>
            <select className={`input${bad('employeeId')}`} value={v.employeeId} onChange={(e) => set('employeeId', e.target.value)} title="Người được cấp chứng từ">
              <option value="">— chọn —</option>
              {(emps.data?.items ?? []).map((x) => <option key={x.id} value={x.id}>{x.code} — {x.fullName}{x.isActive ? '' : ' (đã nghỉ)'}</option>)}
            </select>
          </Field>{box('employeeId')}</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="year"><Field label="Năm" hint={hint('year')}>
            <input className={`input${bad('year')}`} type="number" min={2000} max={2100} value={v.year} disabled={!!replaces} onChange={(e) => set('year', e.target.value)} title="Năm trả thu nhập" />
          </Field>{box('year')}</div>
          <div data-field="fromMonth"><Field label="Từ tháng" hint={hint('fromMonth')}>
            <select className={`input${bad('fromMonth')}`} value={v.fromMonth} disabled={!!replaces} onChange={(e) => set('fromMonth', e.target.value)} title="Tháng đầu">
              {MONTHS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>{box('fromMonth')}</div>
          <div data-field="toMonth"><Field label="Đến tháng" hint={hint('toMonth')}>
            <select className={`input${bad('toMonth')}`} value={v.toMonth} disabled={!!replaces} onChange={(e) => set('toMonth', e.target.value)} title="Tháng cuối">
              {MONTHS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>{box('toMonth')}</div>
        </div>
        <div className="muted">Số liệu lấy từ bảng lương / đợt thưởng đã ghi sổ và lưu lại lúc lập; bảng sửa sau thì chứng từ hiện "lệch" để huỷ và lập thay thế.</div>
      </div>
    </Modal>
  );
}
