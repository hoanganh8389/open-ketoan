/**
 * Form bảng công NSU06 (PHASE-044 B6): lập bảng công một kỳ × chi nhánh; chấm từng ngày (mã công, nửa ngày, ca, làm thêm, giờ đêm);
 * sửa lịch (công chuẩn, nghỉ tuần, lễ) và cập nhật nhân viên; chốt, mở lại, huỷ. Bảng lương (NSU04) lấy công từ bảng đã chốt.
 * Màn báo trước điều biết chắc (mã L ngoài ngày lễ, làm thêm ngày vắng, giờ đêm < giờ làm thêm đêm); máy chủ kiểm lại và trả lỗi `days[k].<ô>`.
 */
// [2026-12-12 02:00 PM khanhtd] PHASE-044 — B6 (S044-8): form lập, chấm, chốt / mở lại / huỷ bảng công (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, type GridColumn, errorText, useApi, useCan, useQuery, useQueryClient } from '@ketoan/ui-kit';
import {
  DAY_CODE, HALF_CODES, M, P, TS_STATUS, WEEKDAY, fieldErrors, focusFirst,
  type DanhMuc, type DayCode, type HalfCode, type Shift, type Timesheet, type TsDay, type TsEmployee,
} from '../lib';

export type CongMode = { kind: 'new' } | { kind: 'open'; id: string };

type Edit = Pick<TsDay, 'code' | 'halfCode' | 'shiftCode' | 'otHours' | 'nightHours' | 'otNightHours' | 'note'>;
const wd = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const daysIn = (period: string) => { const [y, m] = period.split('-').map(Number) as [number, number]; return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
const stdOf = (period: string, off: number[]) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return 0;
  let n = 0;
  for (let d = 1; d <= daysIn(period); d++) if (!off.includes(wd(`${period}-${String(d).padStart(2, '0')}`))) n++;
  return n;
};
/** "1, 2, 30" → ngày YYYY-MM-DD của kỳ. */
const parseHolidays = (period: string, s: string) => [...new Set(s.split(/[\s,;]+/).filter(Boolean).map((x) => `${period}-${x.padStart(2, '0')}`))].sort();
const showHolidays = (h: string[]) => h.map((d) => String(Number(d.slice(8)))).join(', ');

export function ChamCongForm({ mode, dm, onClose, onChanged, onOpen }: {
  mode: CongMode; dm: DanhMuc | undefined; onClose: () => void; onChanged: (msg: string) => void; onOpen: (id: string) => void;
}) {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['nhan-su', 'bang-cong', 'mot', mode.kind === 'open' ? mode.id : ''], enabled: mode.kind === 'open',
    queryFn: () => api.get<Timesheet>(`${M}/bang-cong/${mode.kind === 'open' ? mode.id : ''}`) });
  const shifts = useQuery({ queryKey: ['nhan-su', 'ca'], queryFn: () => api.get<{ items: Shift[] }>(`${M}/ca`) });
  const ts = q.data;
  const [period, setPeriod] = useState((dm?.today ?? '').slice(0, 7));
  const [branchCode, setBranchCode] = useState(dm?.branches[0]?.code ?? '');
  const [weeklyOff, setWeeklyOff] = useState<number[]>([0]);
  const [holidays, setHolidays] = useState('');
  const [std, setStd] = useState('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [dirty, setDirty] = useState<Map<string, Edit & { employeeId: string; date: string }>>(new Map());
  const [cell, setCell] = useState<{ employeeId: string; date: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [existing, setExisting] = useState<string | null>(null);
  useEffect(() => {
    if (!ts) return;
    setWeeklyOff(ts.weeklyOff); setHolidays(showHolidays(ts.holidays)); setStd(String(ts.standardDays)); setNote(ts.note); setDirty(new Map());
  }, [ts]);
  const per = ts?.period ?? period;
  const autoStd = stdOf(per, weeklyOff);
  const open = ts?.status === 'open';
  const canEdit = open && can(P.ccLap);
  const canDuyet = can(P.ccDuyet);
  const key = (e: string, d: string) => `${e}|${d}`;
  const dirtyList = useMemo(() => [...dirty.values()], [dirty]);
  const dayOf = (e: string, d: string): Edit | undefined => dirty.get(key(e, d)) ?? ts?.employees?.find((x) => x.employeeId === e)?.days.find((x) => x.date === d);
  const hol = new Set(ts?.holidays ?? []);

  function edit(e: string, d: string, patch: Partial<Edit>) {
    const cur = dayOf(e, d);
    if (!cur) return;
    setDirty((m) => new Map(m).set(key(e, d), { ...cur, ...patch, employeeId: e, date: d }));
  }
  /** Báo trước: lịch kỳ; ngày công biết chắc sai. */
  function precheckCalendar() {
    const e: Record<string, string> = {};
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(per)) e.period = 'Chọn kỳ công';
    if (mode.kind === 'new' && !branchCode) e.branchCode = 'Chọn chi nhánh';
    const n = std === '' ? autoStd : Number(std);
    if (!(n > 0 && n <= (e.period ? 31 : daysIn(per)))) e.standardDays = 'Công chuẩn lớn hơn 0, không quá số ngày của tháng';
    if (!e.period && holidays.split(/[\s,;]+/).filter(Boolean).some((x) => !(Number(x) >= 1 && Number(x) <= daysIn(per)))) e.holidays = `Ngày lễ là số ngày trong tháng (1–${daysIn(per)}), cách nhau dấu phẩy`;
    return e;
  }
  function precheckDays() {
    const e: Record<string, string> = {};
    dirtyList.forEach((d, k) => {
      if (d.code === 'L' && !hol.has(d.date)) e[`days[${k}].code`] = `Ngày ${d.date} không phải ngày lễ của bảng`;
      if (d.otNightHours > d.otHours) e[`days[${k}].otNightHours`] = 'Giờ làm thêm đêm không quá giờ làm thêm';
      if (d.halfCode && (d.code === 'N' || d.code === 'L')) e[`days[${k}].halfCode`] = 'Ngày nghỉ tuần / lễ không chia nửa ngày';
    });
    return e;
  }
  async function run(fn: () => Promise<unknown>, done: string, close = false) {
    setBusy(true); setError(null); setErrs({}); setExisting(null);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onChanged(done);
      if (close) onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
      const id = (e as { details?: { timesheetId?: string } } | null)?.details?.timesheetId;
      if (id) setExisting(id);
    } finally { setBusy(false); }
  }
  const calendarBody = () => ({ standardDays: std === '' ? autoStd : Number(std), weeklyOff, holidays: parseHolidays(per, holidays), note: note.trim() });
  async function create() {
    const pre = precheckCalendar(); setErrs(pre);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true); setError(null);
    try {
      const r = await api.post<Timesheet>(`${M}/bang-cong`, { period, branchCode, ...calendarBody() });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'bang-cong'] });
      onChanged(`Đã lập bảng công ${r.period} — ${r.branchCode}`);
      onOpen(r.id);
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
      const id = (e as { details?: { timesheetId?: string } } | null)?.details?.timesheetId;
      if (id) setExisting(id);
    } finally { setBusy(false); }
  }
  async function saveCalendar() {
    if (!ts) return;
    const pre = precheckCalendar(); setErrs(pre);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    if (dirty.size && !window.confirm('Còn ngày công chưa lưu — cập nhật lịch sẽ bỏ các thay đổi đó. Tiếp tục?')) return;
    await run(() => api.post(`${M}/bang-cong/${ts.id}/sua`, { version: ts.version, ...calendarBody() }), `Đã cập nhật lịch, nhân viên bảng công ${ts.period}`);
  }
  async function saveDays() {
    if (!ts || !dirty.size) return;
    const pre = precheckDays(); setErrs(pre);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    await run(() => api.post(`${M}/bang-cong/${ts.id}/ngay`, {
      version: ts.version, days: dirtyList.map((d) => ({ employeeId: d.employeeId, date: d.date, code: d.code, halfCode: d.halfCode, shiftCode: d.shiftCode || null,
        otHours: d.otHours, nightHours: d.nightHours, otNightHours: d.otNightHours, note: d.note })),
    }), `Đã lưu ${dirty.size} ngày công`);
  }
  async function step(verb: 'chot' | 'mo-lai' | 'huy', done: string, ask: string) {
    if (!ts) return;
    const needReason = verb !== 'chot';
    if (needReason && !reason.trim()) { const e = { reason: 'Nhập lý do' }; setErrs(e); focusFirst(e); return; }
    if (verb === 'chot' && dirty.size) { setError('Còn ngày công chưa lưu — bấm Lưu ngày công trước khi chốt'); return; }
    if (!window.confirm(ask)) return;
    await run(() => api.post(`${M}/bang-cong/${ts.id}/${verb}`, { version: ts.version, ...(needReason ? { reason: reason.trim() } : {}) }), done, verb === 'huy');
    setReason('');
  }

  const box = (f: string) => errs[f] && <div className="field-error" role="alert">{errs[f]}</div>;
  const errAt = (e: string, d: string) => {
    const k = dirtyList.findIndex((x) => x.employeeId === e && x.date === d);
    return k >= 0 ? Object.entries(errs).filter(([f]) => f.startsWith(`days[${k}].`)).map(([, m]) => m) : [];
  };
  const calendar = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px 16px' }}>
      {mode.kind === 'new' && <>
        <div data-field="period"><Field label="Kỳ công (bắt buộc)">
          <input className={`input${errs.period ? ' is-invalid' : ''}`} type="month" value={period} onChange={(e) => setPeriod(e.target.value)} title="Kỳ công trùng kỳ lương" />
        </Field>{box('period')}</div>
        <div data-field="branchCode"><Field label="Chi nhánh (bắt buộc)">
          <select className={`input${errs.branchCode ? ' is-invalid' : ''}`} value={branchCode} onChange={(e) => setBranchCode(e.target.value)} title="Bảng công gồm nhân viên có hợp đồng đã duyệt của chi nhánh">
            <option value="">— Chọn chi nhánh —</option>
            {(dm?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
          </select>
        </Field>{box('branchCode')}</div>
      </>}
      <div data-field="weeklyOff"><Field label="Nghỉ hằng tuần">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{WEEKDAY.map((w, i) => (
          <label key={w} title={`Nghỉ ${w} hằng tuần`}><input type="checkbox" disabled={mode.kind === 'open' && !canEdit} checked={weeklyOff.includes(i)}
            onChange={(e) => setWeeklyOff((o) => (e.target.checked ? [...o, i].sort() : o.filter((x) => x !== i)))} /> {w}</label>
        ))}</div>
      </Field>{box('weeklyOff')}</div>
      <div data-field="holidays"><Field label="Ngày lễ trong kỳ" hint="Số ngày, cách nhau dấu phẩy (vd 1, 2)">
        <input className={`input${errs.holidays ? ' is-invalid' : ''}`} value={holidays} disabled={mode.kind === 'open' && !canEdit} onChange={(e) => setHolidays(e.target.value.replace(/[^\d,; ]/g, ''))}
          title="Ngày lễ, tết hưởng lương (mã L); làm việc ngày này là làm thêm ngày lễ" />
      </Field>{box('holidays')}</div>
      <div data-field="standardDays"><Field label="Công chuẩn (ngày)" hint={`Theo lịch: ${autoStd || '—'}`}>
        <input className={`input${errs.standardDays ? ' is-invalid' : ''}`} inputMode="decimal" value={std} placeholder={String(autoStd || '')} disabled={mode.kind === 'open' && !canEdit}
          onChange={(e) => setStd(e.target.value.replace(/[^\d.]/g, ''))} title="Trống = số ngày trong tháng trừ ngày nghỉ hằng tuần (Q044-8: đơn vị có thể quy định khác)" />
      </Field>{box('standardDays')}</div>
      <div><Field label="Ghi chú"><input className="input" value={note} disabled={mode.kind === 'open' && !canEdit} onChange={(e) => setNote(e.target.value)} title="Ghi chú bảng công" /></Field></div>
    </div>
  );

  if (mode.kind === 'new') {
    return (
      <Modal wide title="Lập bảng công" onClose={onClose} footer={<>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={create} title="Lập bảng: ngày công mặc định theo lịch, ghi đơn đã duyệt">Lập bảng công</button>
        {existing && <button type="button" className="btn" onClick={() => onOpen(existing)} title="Mở bảng công đã có của kỳ này">Mở bảng đã có</button>}
        <button type="button" className="btn" onClick={onClose}>Thoát</button>
      </>}>
        <div className="full" style={{ display: 'grid', gap: 10 }}>
          <ErrorBox error={error} />
          {calendar}
          <div className="muted">Mỗi nhân viên có hợp đồng đã duyệt trong kỳ một dòng mỗi ngày trong thời gian hợp đồng: X ngày thường, N nghỉ tuần, L ngày lễ. Đơn đã duyệt ghi sẵn vào ngày.</div>
        </div>
      </Modal>
    );
  }

  const dates = ts?.dates ?? [];
  const sel = cell ? dayOf(cell.employeeId, cell.date) : undefined;
  const selEmp = cell ? ts?.employees?.find((x) => x.employeeId === cell.employeeId) : undefined;
  const title = ts ? `Bảng công ${ts.period} — ${ts.branchCode} · ${TS_STATUS[ts.status]}` : 'Bảng công';
  return (
    <Modal wide title={title} onClose={onClose} footer={<>
      {canEdit && <button type="button" className="btn btn-primary" disabled={busy || !dirty.size} onClick={saveDays} title="Lưu các ngày công vừa sửa">Lưu ngày công{dirty.size ? ` (${dirty.size})` : ''}</button>}
      {canEdit && <button type="button" className="btn" disabled={busy} onClick={saveCalendar} title="Lưu lịch (công chuẩn, nghỉ tuần, lễ), thêm / bỏ nhân viên theo hợp đồng hiện hành">Cập nhật lịch, nhân viên</button>}
      {open && canDuyet && <button type="button" className="btn btn-primary" disabled={busy} title="Chốt công: bảng lương lấy công từ đây"
        onClick={() => step('chot', `Đã chốt bảng công ${ts?.period}`, 'Chốt công? Bảng công bị khoá; bảng lương kỳ này phải bấm Tính lại để lấy công.')}>Chốt công</button>}
      {ts?.status === 'closed' && canDuyet && <button type="button" className="btn" disabled={busy} title="Mở lại để sửa (nhập lý do) — chỉ khi bảng lương kỳ này còn nháp"
        onClick={() => step('mo-lai', `Đã mở lại bảng công ${ts?.period}`, 'Mở lại công? Bảng lương kỳ này phải tính lại sau khi chốt lại.')}>Mở lại công</button>}
      {open && canDuyet && <button type="button" className="btn" disabled={busy} title="Huỷ bảng công (giữ lại, không xoá)"
        onClick={() => step('huy', `Đã huỷ bảng công ${ts?.period}`, 'Huỷ bảng công này?')}>Huỷ bảng</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={q.error ? errorText(q.error) : error} />
        {ts && <div className={`alert${open ? ' alert-warn' : ''}`} role="note">
          {open ? 'Đang chấm — bảng lương chưa lấy công từ bảng này; chốt công rồi Tính lại bảng lương.' : ts.status === 'closed' ? `Đã chốt${ts.closedBy ? ` bởi ${ts.closedBy}` : ''} — bảng lương lấy công từ đây.` : `Đã huỷ${ts.cancelledReason ? `: ${ts.cancelledReason}` : ''}.`}
          {ts.pendingRequests ? ` Còn ${ts.pendingRequests} đơn chờ duyệt (NSU07).` : ''}
          {ts.staffChanged ? ' Nhân viên / hợp đồng đã đổi — bấm "Cập nhật lịch, nhân viên".' : ''}
          {open && ts.reopenedReason ? ` Mở lại: ${ts.reopenedReason}.` : ''}
        </div>}
        {ts && calendar}
        {ts && <div style={{ minWidth: 0, overflowX: 'auto' }} data-field="employees">
          {/* [2026-12-15 10:40 AM khanhtd] PHASE-044 — SC-UI-4 (R-VF-2): DataGrid của ui-kit thay bảng HTML thô; cột ngày sinh theo kỳ, bấm ô để sửa (đóng góp) */}
          <DataGrid<TsEmployee>
            rows={ts.employees ?? []}
            rowKey={(e) => e.employeeId}
            storageKey="nhan-su.cham-cong.luoi"
            rowClassName={(e) => (!e.inStaff ? 'row-warn' : '')}
            footerLabel={false}
            exportName={`bang-cong-${ts.period}`}
            columns={[
              { key: 'code', header: 'Mã NV', title: 'Mã nhân viên', type: 'code', value: (e) => e.employeeCode,
                render: (e) => <span title={!e.inStaff ? 'Không còn thuộc bảng (hồ sơ ngừng dùng / đổi chi nhánh / hết hợp đồng)' : `${e.employeeName}${e.fromDate ? ` — chấm ${e.fromDate} → ${e.toDate}` : ''}`}>{e.employeeCode}</span> },
              ...dates.map((d): GridColumn<TsEmployee> => ({
                key: `d${d}`, noSort: true, noFilter: true, title: `${d}${hol.has(d) ? ' — ngày lễ' : ''}`,
                header: <span className={hol.has(d) || weeklyOff.includes(wd(d)) ? 'muted' : ''}>{Number(d.slice(8))}<br />{WEEKDAY[wd(d)]}</span>,
                value: (e) => { const x = dayOf(e.employeeId, d); return x ? `${x.code}${x.halfCode ? `/${x.halfCode}` : ''}` : ''; },
                render: (e) => {
                  const x = dayOf(e.employeeId, d);
                  if (!x) return <span className="muted" title="Ngoài thời gian hợp đồng">·</span>;
                  const bad = errAt(e.employeeId, d);
                  const on = cell?.employeeId === e.employeeId && cell.date === d;
                  return (
                    <span role="button" tabIndex={0} onClick={() => setCell({ employeeId: e.employeeId, date: d })}
                      onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') setCell({ employeeId: e.employeeId, date: d }); }}
                      title={[`${d}: ${DAY_CODE[x.code]}${x.halfCode ? ` + ½ ${DAY_CODE[x.halfCode]}` : ''}`, x.otHours ? `làm thêm ${x.otHours}h` : '', ...bad].filter(Boolean).join('\n')}
                      style={{ display: 'block', cursor: 'pointer', outline: on ? '2px solid var(--accent, #0f766e)' : undefined, background: bad.length ? 'var(--danger-bg, #fde2e2)' : dirty.has(key(e.employeeId, d)) ? 'var(--warn-bg, #fff4d6)' : undefined }}>
                      {x.code}{x.halfCode ? `/${x.halfCode}` : ''}{x.otHours ? <sup>+{x.otHours}</sup> : null}
                    </span>
                  );
                },
              })),
              { key: 'paid', header: 'Công', title: 'Công hưởng lương (X + X/2 + P + L + R + HT)', type: 'qty', value: (e) => e.summary.paidDays },
              { key: 'unpaid', header: 'KL', title: 'Không làm, không hưởng lương (RO + Ô + TS + V)', type: 'qty', value: (e) => e.summary.unpaidDays },
              { key: 'annual', header: 'P', title: 'Phép năm', type: 'qty', value: (e) => e.summary.annualDays },
              { key: 'ot', header: 'LT', title: 'Giờ làm thêm: ngày thường / nghỉ tuần / lễ', value: (e) => `${e.summary.otWeekday}/${e.summary.otWeekend}/${e.summary.otHoliday}` },
              { key: 'night', header: 'Đêm', title: 'Giờ làm đêm', type: 'qty', value: (e) => e.summary.nightHours },
            ]}
          />
          <div className="muted">Bấm vào ô để sửa ngày. Tổng ở cuối dòng tính theo dữ liệu đã lưu. Mã: {Object.entries(DAY_CODE).map(([c, l]) => `${c} ${l}`).join(' · ')}.</div>
        </div>}
        {ts && cell && sel && <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div style={{ gridColumn: 'span 4' }}><b>{selEmp?.employeeCode} {selEmp?.employeeName} — {cell.date} ({WEEKDAY[wd(cell.date)]}{hol.has(cell.date) ? ', ngày lễ' : ''})</b></div>
          <Field label="Mã công"><select className="input" value={sel.code} disabled={!canEdit} title="Mã công cả ngày (hoặc nửa ngày đầu)"
            onChange={(e) => edit(cell.employeeId, cell.date, { code: e.target.value as DayCode })}>
            {(Object.keys(DAY_CODE) as DayCode[]).map((c) => <option key={c} value={c}>{c} — {DAY_CODE[c]}</option>)}
          </select></Field>
          <Field label="Nửa ngày sau"><select className="input" value={sel.halfCode ?? ''} disabled={!canEdit} title="Chia đôi ngày: nửa sau theo mã này"
            onChange={(e) => edit(cell.employeeId, cell.date, { halfCode: (e.target.value || null) as HalfCode | null })}>
            <option value="">— cả ngày —</option>
            {HALF_CODES.map((c) => <option key={c} value={c}>{c} — {DAY_CODE[c]}</option>)}
          </select></Field>
          <Field label="Ca"><select className="input" value={sel.shiftCode ?? ''} disabled={!canEdit} title="Ca đã xếp (điền sẵn giờ đêm của ca)"
            onChange={(e) => { const sh = (shifts.data?.items ?? []).find((s) => s.code === e.target.value); edit(cell.employeeId, cell.date, { shiftCode: e.target.value || null, ...(sh ? { nightHours: sh.nightHours + sel.otNightHours } : {}) }); }}>
            <option value="">— không —</option>
            {(shifts.data?.items ?? []).filter((s) => s.isActive).map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name} ({s.startTime}–{s.endTime})</option>)}
          </select></Field>
          <Field label="Giờ làm thêm"><input className="input" inputMode="decimal" value={sel.otHours} disabled={!canEdit} title="Giờ làm thêm trong ngày; loại tính theo lịch (thường / nghỉ tuần / lễ)"
            onChange={(e) => edit(cell.employeeId, cell.date, { otHours: Number(e.target.value.replace(/[^\d.]/g, '') || 0) })} /></Field>
          <Field label="Giờ làm đêm"><input className="input" inputMode="decimal" value={sel.nightHours} disabled={!canEdit} title="Giờ làm ban đêm (22h–6h), kể cả làm thêm ban đêm"
            onChange={(e) => edit(cell.employeeId, cell.date, { nightHours: Number(e.target.value.replace(/[^\d.]/g, '') || 0) })} /></Field>
          <Field label="Làm thêm ban đêm"><input className="input" inputMode="decimal" value={sel.otNightHours} disabled={!canEdit} title="Phần giờ làm thêm rơi vào ban đêm"
            onChange={(e) => edit(cell.employeeId, cell.date, { otNightHours: Number(e.target.value.replace(/[^\d.]/g, '') || 0) })} /></Field>
          <div style={{ gridColumn: 'span 2' }}><Field label="Ghi chú"><input className="input" value={sel.note} disabled={!canEdit} title="Ghi chú ngày công"
            onChange={(e) => edit(cell.employeeId, cell.date, { note: e.target.value })} /></Field></div>
        </div>}
        {ts && canDuyet && ts.status !== 'cancelled' && <div data-field="reason" style={{ maxWidth: 480 }}><Field label={open ? 'Lý do huỷ' : 'Lý do mở lại'}>
          <input className={`input${errs.reason ? ' is-invalid' : ''}`} value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do (bắt buộc khi mở lại / huỷ)" />
        </Field>{box('reason')}</div>}
      </div>
    </Modal>
  );
}
