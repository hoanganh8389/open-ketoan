/**
 * Form bảng công NSU06 (PHASE-044 B6): lập bảng công một kỳ × chi nhánh; chấm từng ngày (mã công, nửa ngày, ca, làm thêm, giờ đêm);
 * sửa lịch (công chuẩn, nghỉ tuần, lễ) và cập nhật nhân viên; chốt, mở lại, huỷ. Bảng lương (NSU04) lấy công từ bảng đã chốt.
 * Màn báo trước điều biết chắc (mã L ngoài ngày lễ, làm thêm ngày vắng, giờ đêm < giờ làm thêm đêm); máy chủ kiểm lại và trả lỗi `days[k].<ô>`.
 */
// [2026-12-12 02:00 PM khanhtd] PHASE-044 — B6 (S044-8): form lập, chấm, chốt / mở lại / huỷ bảng công (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
// [2026-12-24 11:50 AM khanhtd] PHASE-044 — B12 (S044-38): nút Lấy công từ POS + danh sách ngày cần xem (đóng góp)
// [2026-12-21 09:21 AM khanhtd] PHASE-044 — dòng cần chú ý dùng lớp chung của khung: ct-loi (sai, lệch) / ct-cho (sắp hạn, chờ); lớp cũ không có kiểu nên không hiện màu (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, type GridColumn, errorText, useApi, useCan, useKhoaQuyen, useQuery, useQueryClient, useT } from '@ketoan/ui-kit';
import {
  DAY_CODE, HALF_CODES, M, P, TS_STATUS, WEEKDAY, fieldErrors, focusFirst,
  type DanhMuc, type DayCode, type HalfCode, type Shift, type Timesheet, type TsDay, type TsEmployee,
} from '../lib';

export type CongMode = { kind: 'new' } | { kind: 'open'; id: string };

/** Chữ của dấu ? cạnh nhãn từng ô (rê chuột để xem). */
const H = {
  period: [
    'Tháng của bảng công, trùng kỳ lương ở NSU04.',
    'Mỗi kỳ × chi nhánh chỉ có một bảng công chưa huỷ; đã có thì màn hiện nút "Mở bảng đã có".',
    'Chỉ chọn khi lập, lập xong không đổi được.',
  ].join('\n'),
  branchCode: [
    'Bảng công gồm nhân viên có hồ sơ đang dùng ở chi nhánh này và hợp đồng đã duyệt trong kỳ.',
    'Mỗi người một dòng, chỉ có các ngày nằm trong thời gian hợp đồng.',
    'Bảng lương cùng kỳ, cùng chi nhánh lấy công từ bảng này khi đã chốt.',
  ].join('\n'),
  weeklyOff: [
    'Ngày nghỉ hằng tuần của chi nhánh (mặc định Chủ nhật). Ngày này mặc định mã N và không tính vào công chuẩn tự tính.',
    'Đi làm ngày nghỉ tuần: giữ mã N, nhập giờ làm thêm — máy tính là làm thêm ngày nghỉ tuần.',
    'Đổi sau khi lập: bấm "Cập nhật lịch, nhân viên"; ngày chưa ai sửa đổi mã theo lịch mới, ngày đã sửa giữ nguyên.',
  ].join('\n'),
  holidays: [
    'Gõ số ngày trong tháng, cách nhau dấu phẩy (vd 1, 2).',
    'Ngày lễ mặc định mã L (hưởng lương) và vẫn tính vào công chuẩn. Mã L chỉ chấm được vào ngày có trong danh sách này.',
    'Đi làm ngày lễ: nhập giờ làm thêm — máy tính là làm thêm ngày lễ.',
    'Công hưởng lương của mỗi người không được vượt công chuẩn + số ngày lễ.',
  ].join('\n'),
  standardDays: [
    'Để trống = số ngày trong tháng trừ ngày nghỉ hằng tuần (ngày lễ vẫn tính). Đơn vị quy định khác thì gõ số.',
    'Lớn hơn 0, không quá số ngày của tháng.',
    'Bảng công đã chốt thì bảng lương lấy công chuẩn ở đây: lương cơ bản = lương hợp đồng × công hưởng lương / công chuẩn.',
  ].join('\n'),
  note: 'Ghi chú nội bộ của bảng công, không ảnh hưởng tính công.',
  code: [
    'Mã của cả ngày (hoặc nửa ngày đầu nếu có chọn "Nửa ngày sau").',
    'Hưởng lương: X, P, L, R, HT tính 1 công; X/2 tính 0,5 công.',
    'Không làm, không hưởng lương: RO, Ô, TS, V — cộng vào số ngày nghỉ không lương (mốc không đóng BH ở bảng lương). N không tính.',
    'L chỉ chấm vào ngày lễ của bảng. Đi làm ngày nghỉ tuần / lễ: giữ N / L và nhập giờ làm thêm. P trừ phép năm khi chốt công.',
  ].join('\n'),
  halfCode: [
    'Chia đôi ngày: nửa đầu theo "Mã công", nửa sau theo mã này, mỗi nửa 0,5 (vd X + P = nửa ngày làm, nửa ngày phép).',
    'Không chia đôi ngày N, L, TS, X/2; nửa sau không được trùng mã nửa đầu.',
    'Không chia thì để "cả ngày".',
  ].join('\n'),
  shiftCode: [
    'Ca đã xếp cho ngày này (chỉ hiện ca còn dùng, khai ở phần Ca làm việc).',
    'Chọn ca thì máy điền sẵn "Giờ làm đêm" = giờ đêm của ca + phần làm thêm ban đêm.',
    'Không bắt buộc; không đổi mã công hay giờ làm thêm.',
  ].join('\n'),
  otHours: [
    'Số giờ làm thêm trong ngày (0–24).',
    'Loại làm thêm do lịch quyết định (ngày thường / nghỉ tuần / lễ), không do mã công; mỗi loại có hệ số riêng ở thư viện tham số.',
    'Ngày thường phải có đi làm (X, X/2, HT) mới có giờ làm thêm.',
    'Chỉ phần trong giới hạn ngày (ngày thường ≤ 50% giờ chuẩn và cộng giờ chuẩn ≤ 12 giờ; nghỉ tuần, lễ ≤ 12 giờ) được tính miễn thuế; phần vượt vẫn trả, chịu thuế.',
  ].join('\n'),
  nightHours: [
    'Tổng giờ làm trong khoảng 22h–6h của ngày, gồm cả giờ làm thêm ban đêm.',
    'Không được nhỏ hơn "Làm thêm ban đêm".',
    'Bảng lương tính phụ cấp làm đêm theo tỷ lệ ở thư viện tham số.',
  ].join('\n'),
  otNightHours: [
    'Phần của "Giờ làm thêm" rơi vào 22h–6h.',
    'Không quá "Giờ làm thêm" và không quá "Giờ làm đêm".',
    'Bảng lương tính thêm phụ cấp làm thêm ban đêm theo tỷ lệ riêng ở thư viện tham số.',
  ].join('\n'),
  dayNote: 'Ghi chú cho ngày công này, không ảnh hưởng tính công.',
  supportBranch: [
    'Chỉ hiện khi mã công hoặc nửa ngày sau là HT (đi hỗ trợ cửa hàng khác).',
    'Chọn cửa hàng được hỗ trợ: khi ghi sổ bảng lương tháng, phần chi phí lương theo giờ làm ở cửa hàng đó được chuyển sang (nhân viên bán hàng).',
    'Để trống thì giờ hỗ trợ tính cho cửa hàng nhà. Không chọn chính chi nhánh của bảng công.',
  ].join('\n'),
  reasonCancel: [
    'Bắt buộc khi bấm "Huỷ bảng".',
    'Bảng huỷ được giữ lại để tra, không xoá và không chấm tiếp được; kỳ đó lập được bảng công mới.',
  ].join('\n'),
  reasonReopen: [
    'Bắt buộc khi bấm "Mở lại công".',
    'Chỉ mở được khi bảng lương kỳ này còn nháp — đã gửi duyệt / ghi sổ thì trả lại hoặc bỏ ghi sổ trước.',
    'Mở lại xong: sửa, chốt lại, rồi bấm Tính lại ở bảng lương.',
  ].join('\n'),
};

type Edit = Pick<TsDay, 'code' | 'halfCode' | 'shiftCode' | 'otHours' | 'nightHours' | 'otNightHours' | 'note' | 'workHours'> & { supportBranch?: string | null };
const isHt = (d: Pick<Edit, 'code' | 'halfCode'>) => d.code === 'HT' || d.halfCode === 'HT';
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
  const khoa = useKhoaQuyen(); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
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
  // [2026-12-30 09:19 AM khanhtd] PHASE-044 — ô giờ (G, làm thêm, đêm) giữ chữ đang gõ để nhập được số lẻ, nhận cả dấu phẩy (đóng góp)
  const [hText, setHText] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [existing, setExisting] = useState<string | null>(null);
  const { t } = useT();
  const [pos, setPos] = useState<LayPos | null>(null);
  useEffect(() => {
    if (!ts) return;
    setWeeklyOff(ts.weeklyOff); setHolidays(showHolidays(ts.holidays)); setStd(String(ts.standardDays)); setNote(ts.note); setDirty(new Map());
  }, [ts]);
  const per = ts?.period ?? period;
  const autoStd = stdOf(per, weeklyOff);
  const open = ts?.status === 'open';
  const canEdit = open && can(P.ccLap); const khoaLap = khoa(P.ccLap); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — trạng thái quyết định nút hiện, quyền chỉ khoá kèm lý do (đóng góp)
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
      if (d.code === 'G' && !((d.workHours ?? 0) > 0 && (d.workHours ?? 0) <= 24)) e[`days[${k}].workHours`] = t('nhan-su:g.hours_need');
      if (d.code === 'G' && d.halfCode) e[`days[${k}].halfCode`] = t('nhan-su:g.no_half');
      if (isHt(d) && d.supportBranch && d.supportBranch === ts?.branchCode) e[`days[${k}].supportBranch`] = `Cửa hàng được hỗ trợ phải khác chi nhánh nhà ${ts?.branchCode}`;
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
        otHours: d.otHours, nightHours: d.nightHours, otNightHours: d.otNightHours, note: d.note, supportBranch: isHt(d) ? d.supportBranch || null : null, workHours: d.code === 'G' ? d.workHours ?? 0 : 0 })),
    }), `Đã lưu ${dirty.size} ngày công`);
  }
  async function layPos() {
    if (!ts) return;
    if (dirty.size) { setError(t('nhan-su:ccpos.lay.unsaved')); return; }
    if (!window.confirm(t('nhan-su:ccpos.lay.ask', { period: ts.period }))) return;
    setBusy(true); setError(null); setErrs({}); setPos(null);
    try {
      const r = await api.post<{ result: LayPos }>(`${M}/bang-cong/${ts.id}/lay-pos`, { version: ts.version });
      setPos(r.result);
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      const x = r.result;
      onChanged(t('nhan-su:ccpos.lay.done', { filled: x.filled, unchanged: x.unchanged, reset: x.reset, skipped: x.skippedEdited }));
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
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

  const box = (f: string) => errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>;
  /** Ô số giờ của ngày đang chọn: hiện chữ đang gõ ("1,", "2,5") khi còn khớp số đã lưu; ca tự điền số khác thì hiện số mới. */
  type HourKey = 'workHours' | 'otHours' | 'nightHours' | 'otNightHours';
  const hourProps = (f: HourKey) => {
    if (!cell || !sel) return {};
    const k = `${key(cell.employeeId, cell.date)}|${f}`;
    const cur = Number(sel[f] ?? 0);
    const txt = hText[k];
    const toNum = (v: string) => Number(v.replace(',', '.')) || 0;
    return {
      value: txt !== undefined && toNum(txt) === cur ? txt : cur ? String(cur).replace('.', ',') : '',
      onChange: (e: { target: { value: string } }) => { const v = e.target.value.replace(/[^\d.,]/g, '').replace(/[.,](?=.*[.,])/g, ''); setHText((m) => ({ ...m, [k]: v })); edit(cell.employeeId, cell.date, { [f]: toNum(v) }); },
    };
  };
  const errAt = (e: string, d: string) => {
    const k = dirtyList.findIndex((x) => x.employeeId === e && x.date === d);
    return k >= 0 ? Object.entries(errs).filter(([f]) => f.startsWith(`days[${k}].`)).map(([, m]) => m) : [];
  };
  const calendar = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px 16px' }}>
      {mode.kind === 'new' && <>
        <div data-field="period"><Field label="Kỳ công (bắt buộc)" hint={H.period}>
          <input className={`input${errs.period ? ' o-loi' : ''}`} type="month" value={period} onChange={(e) => setPeriod(e.target.value)} title="Kỳ công trùng kỳ lương" />
        </Field>{box('period')}</div>
        <div data-field="branchCode"><Field label="Chi nhánh (bắt buộc)" hint={H.branchCode}>
          <select className={`input${errs.branchCode ? ' o-loi' : ''}`} value={branchCode} onChange={(e) => setBranchCode(e.target.value)} title="Bảng công gồm nhân viên có hợp đồng đã duyệt của chi nhánh">
            <option value="">— Chọn chi nhánh —</option>
            {(dm?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
          </select>
        </Field>{box('branchCode')}</div>
      </>}
      <div data-field="weeklyOff"><Field label="Nghỉ hằng tuần" hint={H.weeklyOff}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{WEEKDAY.map((w, i) => (
          <label key={w} title={`Nghỉ ${w} hằng tuần`}><input type="checkbox" disabled={mode.kind === 'open' && !canEdit} checked={weeklyOff.includes(i)}
            onChange={(e) => setWeeklyOff((o) => (e.target.checked ? [...o, i].sort() : o.filter((x) => x !== i)))} /> {w}</label>
        ))}</div>
      </Field>{box('weeklyOff')}</div>
      <div data-field="holidays"><Field label="Ngày lễ trong kỳ" hint={H.holidays}>
        <input className={`input${errs.holidays ? ' o-loi' : ''}`} value={holidays} disabled={mode.kind === 'open' && !canEdit} onChange={(e) => setHolidays(e.target.value.replace(/[^\d,; ]/g, ''))}
          title="Ngày lễ, tết hưởng lương (mã L); làm việc ngày này là làm thêm ngày lễ" />
      </Field>{box('holidays')}</div>
      <div data-field="standardDays"><Field label="Công chuẩn (ngày)" hint={`Theo lịch: ${autoStd || '—'}\n${H.standardDays}`}>
        <input className={`input${errs.standardDays ? ' o-loi' : ''}`} inputMode="decimal" value={std} placeholder={String(autoStd || '')} disabled={mode.kind === 'open' && !canEdit}
          onChange={(e) => setStd(e.target.value.replace(/[^\d.]/g, ''))} title="Trống = số ngày trong tháng trừ ngày nghỉ hằng tuần (Q044-8: đơn vị có thể quy định khác)" />
      </Field>{box('standardDays')}</div>
      <div><Field label="Ghi chú" hint={H.note}><input className="input" value={note} disabled={mode.kind === 'open' && !canEdit} onChange={(e) => setNote(e.target.value)} title="Ghi chú bảng công" /></Field></div>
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
      {open && <button type="button" className="btn btn-primary" disabled={(busy || !dirty.size) || !!khoaLap} onClick={saveDays} title={khoaLap ?? "Lưu các ngày công vừa sửa"}>Lưu ngày công{dirty.size ? ` (${dirty.size})` : ''}</button>}
      {open && <button type="button" className="btn" disabled={(busy) || !!khoaLap} onClick={layPos} title={khoaLap ?? t('nhan-su:ccpos.lay.hint')}>{t('nhan-su:ccpos.lay.button')}</button>}
      {open && <button type="button" className="btn" disabled={(busy) || !!khoaLap} onClick={saveCalendar} title={khoaLap ?? "Lưu lịch (công chuẩn, nghỉ tuần, lễ), thêm / bỏ nhân viên theo hợp đồng hiện hành"}>Cập nhật lịch, nhân viên</button>}
      {open && <button type="button" className="btn btn-primary" disabled={(busy) || !!khoa(P.ccDuyet)} title={khoa(P.ccDuyet) ?? "Chốt công: bảng lương lấy công từ đây"}
        onClick={() => step('chot', `Đã chốt bảng công ${ts?.period}`, 'Chốt công? Bảng công bị khoá; bảng lương kỳ này phải bấm Tính lại để lấy công.')}>Chốt công</button>}
      {ts?.status === 'closed' && <button type="button" className="btn" disabled={(busy) || !!khoa(P.ccDuyet)} title={khoa(P.ccDuyet) ?? "Mở lại để sửa (nhập lý do) — chỉ khi bảng lương kỳ này còn nháp"}
        onClick={() => step('mo-lai', `Đã mở lại bảng công ${ts?.period}`, 'Mở lại công? Bảng lương kỳ này phải tính lại sau khi chốt lại.')}>Mở lại công</button>}
      {open && <button type="button" className="btn" disabled={(busy) || !!khoa(P.ccDuyet)} title={khoa(P.ccDuyet) ?? "Huỷ bảng công (giữ lại, không xoá)"}
        onClick={() => step('huy', `Đã huỷ bảng công ${ts?.period}`, 'Huỷ bảng công này?')}>Huỷ bảng</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={q.error ? errorText(q.error) : error} />
        {/* [2026-12-30 08:35 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc thuần (gây nhiễu), chỉ giữ báo lỗi / khoá / việc làm ngay (đóng góp) */}
        {ts?.status === 'cancelled' && <div className="alert" role="note">Đã huỷ{ts.cancelledReason ? `: ${ts.cancelledReason}` : ''}.</div>}
        {ts?.staffChanged && <div className="alert alert-warn" role="note">Nhân viên / hợp đồng đã đổi — bấm "Cập nhật lịch, nhân viên".</div>}
        {!!ts?.otOverCount && <div className="alert alert-bad" role="alert" data-field="ot-warn">{t('nhan-su:otw.banner', { n: ts.otOverCount, h: ts.otWarnHours ?? '' })}</div>}
        {pos && <PosResult r={pos} ts={ts} t={t} />}
        {ts && calendar}
        {ts && <div style={{ minWidth: 0, overflowX: 'auto' }} data-field="employees">
          {/* [2026-12-15 10:40 AM khanhtd] PHASE-044 — SC-UI-4 (R-VF-2): DataGrid của ui-kit thay bảng HTML thô; cột ngày sinh theo kỳ, bấm ô để sửa (đóng góp) */}
          <DataGrid<TsEmployee>
            rows={ts.employees ?? []}
            rowKey={(e) => e.employeeId}
            storageKey="nhan-su.cham-cong.luoi"
            rowClassName={(e) => (e.otOver ? 'ct-loi' : !e.inStaff ? 'ct-cho' : '')}
            footerLabel={false}
            exportName={`bang-cong-${ts.period}`}
            columns={[
              { key: 'code', header: 'Mã NV', title: 'Mã nhân viên', type: 'code', value: (e) => e.employeeCode,
                render: (e) => <span title={!e.inStaff ? 'Không còn thuộc bảng (hồ sơ ngừng dùng / đổi chi nhánh / hết hợp đồng)' : `${e.employeeName}${e.fromDate ? ` — chấm ${e.fromDate} → ${e.toDate}` : ''}`}>{e.employeeCode}</span> },
              ...dates.map((d): GridColumn<TsEmployee> => ({
                key: `d${d}`, noSort: true, noFilter: true, title: `${d}${hol.has(d) ? ' — ngày lễ' : ''}`,
                header: <span className={hol.has(d) || weeklyOff.includes(wd(d)) ? 'muted' : ''}>{Number(d.slice(8))}<br />{WEEKDAY[wd(d)]}</span>,
                value: (e) => { const x = dayOf(e.employeeId, d); return x ? `${x.code}${x.code === 'G' ? String(x.workHours ?? '').replace('.', ',') : ''}${x.halfCode ? `/${x.halfCode}` : ''}` : ''; },
                render: (e) => {
                  const x = dayOf(e.employeeId, d);
                  if (!x) return <span className="muted" title="Ngoài thời gian hợp đồng">·</span>;
                  const bad = errAt(e.employeeId, d);
                  const on = cell?.employeeId === e.employeeId && cell.date === d;
                  return (
                    <span role="button" tabIndex={0} onClick={() => setCell({ employeeId: e.employeeId, date: d })}
                      onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') setCell({ employeeId: e.employeeId, date: d }); }}
                      title={[`${d}: ${DAY_CODE[x.code]}${x.code === 'G' ? ` ${String(x.workHours ?? 0).replace('.', ',')}h` : ''}${x.halfCode ? ` + ½ ${DAY_CODE[x.halfCode]}` : ''}`, x.otHours ? `làm thêm ${String(x.otHours).replace('.', ',')}h` : '', ...bad].filter(Boolean).join('\n')}
                      style={{ display: 'block', cursor: 'pointer', outline: on ? '2px solid var(--accent, #0f766e)' : undefined, background: bad.length ? 'var(--danger-bg, #fde2e2)' : dirty.has(key(e.employeeId, d)) ? 'var(--warn-bg, #fff4d6)' : undefined }}>
                      {x.code}{x.code === 'G' ? String(x.workHours ?? '').replace('.', ',') : ''}{x.halfCode ? `/${x.halfCode}` : ''}{x.otHours ? <sup>+{String(x.otHours).replace('.', ',')}</sup> : null}
                    </span>
                  );
                },
              })),
              { key: 'paid', header: 'Công', title: 'Công hưởng lương (X + X/2 + P + L + R + HT + NB; G = giờ ÷ giờ làm việc/ngày)', type: 'qty', value: (e) => e.summary.paidDays },
              { key: 'unpaid', header: 'KL', title: 'Không làm, không hưởng lương (RO + Ô + TS + V)', type: 'qty', value: (e) => e.summary.unpaidDays },
              { key: 'annual', header: 'P', title: 'Phép năm', type: 'qty', value: (e) => e.summary.annualDays },
              { key: 'ot', header: 'LT', title: 'Giờ làm thêm: ngày thường / nghỉ tuần / lễ', value: (e) => [e.summary.otWeekday, e.summary.otWeekend, e.summary.otHoliday].map((h) => String(h).replace('.', ',')).join('/'),
                // [2026-12-29 02:10 PM khanhtd] PHASE-044 — đỏ khi tổng giờ làm thêm tháng vượt mốc cảnh báo (NSU09) (đóng góp)
                render: (e) => <span style={e.otOver ? { color: 'var(--danger, #b91c1c)', fontWeight: 600 } : undefined}
                  title={e.otOver ? t('nhan-su:otw.cell', { ot: e.otHours ?? 0, h: ts.otWarnHours ?? '' }) : undefined}>{[e.summary.otWeekday, e.summary.otWeekend, e.summary.otHoliday].map((h) => String(h).replace('.', ',')).join('/')}</span> },
              { key: 'night', header: 'Đêm', title: 'Giờ làm đêm', type: 'qty', value: (e) => e.summary.nightHours },
            ]}
          />
          <div className="muted">Bấm vào ô để sửa ngày. Tổng ở cuối dòng tính theo dữ liệu đã lưu. Mã: {Object.entries(DAY_CODE).map(([c, l]) => `${c} ${l}`).join(' · ')}.</div>
        </div>}
        {ts && cell && sel && <div className="card card-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div style={{ gridColumn: 'span 4' }}><b>{selEmp?.employeeCode} {selEmp?.employeeName} — {cell.date} ({WEEKDAY[wd(cell.date)]}{hol.has(cell.date) ? ', ngày lễ' : ''})</b></div>
          <Field label="Mã công" hint={H.code}><select className="input" value={sel.code} disabled={!canEdit} title="Mã công cả ngày (hoặc nửa ngày đầu)"
            onChange={(e) => edit(cell.employeeId, cell.date, { code: e.target.value as DayCode, ...(e.target.value === 'G' ? { halfCode: null } : { workHours: 0 }) })}>
            {(Object.keys(DAY_CODE) as DayCode[]).map((c) => <option key={c} value={c}>{c} — {DAY_CODE[c]}</option>)}
          </select></Field>
          <Field label="Nửa ngày sau" hint={H.halfCode}><select className="input" value={sel.halfCode ?? ''} disabled={!canEdit} title="Chia đôi ngày: nửa sau theo mã này"
            onChange={(e) => edit(cell.employeeId, cell.date, { halfCode: (e.target.value || null) as HalfCode | null })}>
            <option value="">— cả ngày —</option>
            {HALF_CODES.map((c) => <option key={c} value={c}>{c} — {DAY_CODE[c]}</option>)}
          </select></Field>
          <Field label="Ca" hint={H.shiftCode}><select className="input" value={sel.shiftCode ?? ''} disabled={!canEdit} title="Ca đã xếp (điền sẵn giờ đêm của ca)"
            onChange={(e) => { const sh = (shifts.data?.items ?? []).find((s) => s.code === e.target.value); edit(cell.employeeId, cell.date, { shiftCode: e.target.value || null, ...(sh ? { nightHours: sh.nightHours + sel.otNightHours } : {}) }); }}>
            <option value="">— không —</option>
            {(shifts.data?.items ?? []).filter((s) => s.isActive).map((s) => <option key={s.code} value={s.code}>{s.code} — {s.name} ({s.startTime}–{s.endTime})</option>)}
          </select></Field>
          {sel.code === 'G' && (() => {
            const ek = `days[${dirtyList.findIndex((x) => x.employeeId === cell.employeeId && x.date === cell.date)}].workHours`;
            return <div data-field="workHours"><Field label={t('nhan-su:g.label')} hint={t('nhan-su:g.hint')}><input className={`input${errs[ek] ? ' o-loi' : ''}`} inputMode="decimal" {...hourProps('workHours')} disabled={!canEdit} /></Field>{box(ek)}</div>;
          })()}
          <Field label="Giờ làm thêm" hint={H.otHours}><input className="input" inputMode="decimal" {...hourProps('otHours')} disabled={!canEdit} title="Giờ làm thêm trong ngày; loại tính theo lịch (thường / nghỉ tuần / lễ)" /></Field>
          <Field label="Giờ làm đêm" hint={H.nightHours}><input className="input" inputMode="decimal" {...hourProps('nightHours')} disabled={!canEdit} title="Giờ làm ban đêm (22h–6h), kể cả làm thêm ban đêm" /></Field>
          <Field label="Làm thêm ban đêm" hint={H.otNightHours}><input className="input" inputMode="decimal" {...hourProps('otNightHours')} disabled={!canEdit} title="Phần giờ làm thêm rơi vào ban đêm" /></Field>
          <div style={{ gridColumn: 'span 2' }}><Field label="Ghi chú" hint={H.dayNote}><input className="input" value={sel.note} disabled={!canEdit} title="Ghi chú ngày công"
            onChange={(e) => edit(cell.employeeId, cell.date, { note: e.target.value })} /></Field></div>
          {isHt(sel) && <Field label="Cửa hàng được hỗ trợ" hint={H.supportBranch}><select className="input" value={sel.supportBranch ?? ''} disabled={!canEdit} title="Cửa hàng nhận chi phí lương theo giờ hỗ trợ"
            onChange={(e) => edit(cell.employeeId, cell.date, { supportBranch: e.target.value || null })}>
            <option value="">— cửa hàng nhà —</option>
            {(dm?.branches ?? []).filter((b) => b.code !== ts.branchCode).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
          </select></Field>}
        </div>}
        {ts && canDuyet && ts.status !== 'cancelled' && <div data-field="reason" style={{ maxWidth: 480 }}><Field label={open ? 'Lý do huỷ' : 'Lý do mở lại'} hint={open ? H.reasonCancel : H.reasonReopen}>
          <input className={`input${errs.reason ? ' o-loi' : ''}`} value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do (bắt buộc khi mở lại / huỷ)" />
        </Field>{box('reason')}</div>}
      </div>
    </Modal>
  );
}

type LayPos = {
  filled: number; unchanged: number; reset: number; skippedEdited: number; unmatched: number;
  review: { employeeId: string; date: string; reason: string }[]; outside: { employeeId: string; date: string }[];
};

/** Kết quả "Lấy công từ POS": số lượt chưa ghép, ngày cần xem (theo mã lý do), ngày ngoài hợp đồng. */
function PosResult({ r, ts, t }: { r: LayPos; ts?: Timesheet; t: ReturnType<typeof useT>['t'] }) {
  const code = (id: string) => ts?.employees?.find((e) => e.employeeId === id)?.employeeCode ?? id;
  if (!r.unmatched && !r.review.length && !r.outside.length) return null;
  return (
    <div className="alert alert-warn" role="note" data-field="lay-pos">
      {r.unmatched > 0 && <div>{t('nhan-su:ccpos.lay.unmatched', { n: r.unmatched })}</div>}
      {r.outside.length > 0 && <div>{t('nhan-su:ccpos.lay.outside', { n: r.outside.length })}</div>}
      {r.review.length > 0 && <div>
        <strong>{t('nhan-su:ccpos.lay.review_title', { n: r.review.length })}</strong>
        <ul style={{ margin: '4px 0 0 18px' }}>
          {r.review.slice(0, 50).map((x) => <li key={`${x.employeeId}|${x.date}`}>{code(x.employeeId)} · {x.date} — {t(`nhan-su:ccpos.lay.ly.${x.reason}`)}</li>)}
        </ul>
      </div>}
    </div>
  );
}
