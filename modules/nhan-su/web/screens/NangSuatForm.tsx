/**
 * Form quỹ lương năng suất NSU13 (PHASE-044 B11, §4.3 bản mô tả nghiệp vụ): lập quỹ kỳ × cửa hàng (doanh thu thuần, chỉ tiêu, tỷ lệ, ngưỡng,
 * trần, hệ số điều chỉnh, nguồn số liệu — dòng gợi ý từ bảng công đã chốt), sửa dòng chia (chức danh, công, giờ hỗ trợ, thêm nhân viên cửa hàng
 * khác hỗ trợ), duyệt / bỏ duyệt / huỷ. Màn báo trước điều biết chắc (thiếu nguồn, số âm); lỗi máy chủ tô đúng ô theo `error.fields`.
 */
// [2026-12-14 06:40 PM khanhtd] PHASE-044 — B11 (S044-13): form quỹ năng suất (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useEffect, useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useCan, useQuery, useQueryClient } from '@ketoan/ui-kit';
import {
  FUND_STATUS, M, P, PROD_ROLE, RUN_STATUS, fieldErrors, focusFirst, money, type DanhMuc, type Employee, type FundDetail, type ProdRole,
} from '../lib';

const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
type Head = { revenue: string; target: string; ratePct: string; thresholdPct: string; capPct: string; shrinkAdjPct: string; mysteryAdjPct: string; source: string; note: string };
type Line = { employeeId: string; employeeCode: string; employeeName: string; homeBranch: string; role: ProdRole; workDays: string; supportHours: string; note: string; amount?: number; weight?: number };
const EMPTY: Head = { revenue: '', target: '', ratePct: '', thresholdPct: '90', capPct: '150', shrinkAdjPct: '100', mysteryAdjPct: '100', source: '', note: '' };
const num = (s: string) => (s.trim() === '' ? NaN : Number(s));
const clean = (s: string) => s.replace(/[^\d.]/g, '');

/** Chữ của dấu ? cạnh nhãn ô (rê chuột để xem). */
const j = (...a: string[]) => a.join('\n');
const H = {
  period: j(
    'Tháng lương của quỹ; mỗi kỳ × cửa hàng chỉ một quỹ chưa huỷ. Không đổi được sau khi lập.',
    'Bảng công của cửa hàng kỳ này phải đã chốt (NSU06): máy lấy công thực tế = công hưởng lương − phép năm − lễ. Kỳ không có bảng công thì công = 0, nhập tay.',
    'Số chia vào bảng lương tháng của kỳ này.',
  ),
  branch: j(
    'Cửa hàng (chi nhánh) có quỹ. Không đổi được sau khi lập.',
    'Máy lấy sẵn nhân viên của cửa hàng có hợp đồng trong kỳ; chức danh theo quỹ gần nhất (lần đầu: thu ngân / bán hàng).',
  ),
  revenue: j(
    'Doanh thu thuần của cửa hàng trong kỳ, nhập theo báo cáo doanh thu POS (phần mềm chưa đọc thẳng từ POS). Không được âm.',
    '% đạt = doanh thu ÷ chỉ tiêu: dưới ngưỡng thì quỹ = 0; vượt trần thì doanh thu chỉ tính tới trần.',
  ),
  target: j(
    'Chỉ tiêu doanh thu của cửa hàng trong kỳ, theo quy chế / kế hoạch giao. Phải lớn hơn 0.',
    'Là mốc để tính % đạt, ngưỡng kích hoạt và trần.',
  ),
  ratePct: j(
    'Phần trăm của phần doanh thu vượt chỉ tiêu đưa vào quỹ, theo quy chế lương năng suất. Lớn hơn 0, tối đa 100.',
    'Quỹ = tỷ lệ × (doanh thu được tính − chỉ tiêu) × hệ số hao hụt × hệ số khách hàng bí mật. Không vượt chỉ tiêu thì quỹ bằng 0.',
  ),
  thresholdPct: j(
    'Phải đạt từ % chỉ tiêu này mới có quỹ (mặc định 90). Từ 0 đến 200.',
    'Dưới ngưỡng: quỹ = 0, màn báo nhắc.',
  ),
  capPct: j(
    'Doanh thu được tính tối đa bằng % chỉ tiêu này (mặc định 150) để tránh chi đột biến. Từ 100 trở lên.',
    'Phần doanh thu vượt trần không vào quỹ.',
  ),
  shrinkAdjPct: j(
    'Điều chỉnh quỹ theo tỷ lệ hao hụt kiểm kê, theo quy chế. Từ 0 đến 200.',
    '100 = giữ nguyên; dưới 100 giảm quỹ, trên 100 tăng quỹ.',
  ),
  mysteryAdjPct: j(
    'Điều chỉnh quỹ theo điểm phiếu chấm khách hàng bí mật, theo quy chế. Từ 0 đến 200.',
    '100 = giữ nguyên; dưới 100 giảm quỹ, trên 100 tăng quỹ.',
  ),
  source: j(
    'Bắt buộc: ghi số / tên báo cáo đã dùng — báo cáo doanh thu POS, biên bản kiểm kê, phiếu chấm khách hàng bí mật.',
    'Số liệu đang nhập tay, người duyệt đối chiếu theo nguồn này trước khi duyệt.',
  ),
  note: 'Ghi chú nội bộ của quỹ; không ảnh hưởng số tính.',
  reason: j(
    'Bắt buộc khi Huỷ quỹ (quỹ nháp) hoặc Bỏ duyệt (quỹ đã duyệt); lý do bỏ duyệt hiện ở đầu quỹ khi về nháp.',
    'Bỏ duyệt đưa quỹ về nháp để sửa; bảng lương tháng có người trong quỹ đã gửi duyệt trở đi thì trả lại bảng đó về nháp trước.',
  ),
};

function precheckHead(v: Head) {
  const e: Record<string, string> = {};
  if (!(num(v.revenue) >= 0)) e.revenue = 'Nhập doanh thu thuần (≥ 0)';
  if (!(num(v.target) > 0)) e.target = 'Nhập chỉ tiêu doanh thu (> 0)';
  if (!(num(v.ratePct) > 0 && num(v.ratePct) <= 100)) e.ratePct = 'Tỷ lệ quỹ trong (0; 100] %';
  if (!(num(v.thresholdPct) >= 0 && num(v.thresholdPct) <= 200)) e.thresholdPct = 'Ngưỡng trong [0; 200] %';
  if (!(num(v.capPct) >= 100)) e.capPct = 'Trần từ 100% chỉ tiêu';
  if (!(num(v.shrinkAdjPct) >= 0 && num(v.shrinkAdjPct) <= 200)) e.shrinkAdjPct = 'Hệ số trong [0; 200] %';
  if (!(num(v.mysteryAdjPct) >= 0 && num(v.mysteryAdjPct) <= 200)) e.mysteryAdjPct = 'Hệ số trong [0; 200] %';
  if (!v.source.trim()) e.source = 'Ghi nguồn: báo cáo doanh thu POS, biên bản kiểm kê, phiếu chấm khách hàng bí mật';
  return e;
}
const headBody = (v: Head) => ({
  revenue: num(v.revenue), target: num(v.target), ratePct: num(v.ratePct), thresholdPct: num(v.thresholdPct), capPct: num(v.capPct),
  shrinkAdjPct: num(v.shrinkAdjPct), mysteryAdjPct: num(v.mysteryAdjPct), source: v.source.trim(), note: v.note.trim(),
});

function HeadFields({ v, set, errs, disabled }: { v: Head; set: (k: keyof Head, val: string) => void; errs: Record<string, string>; disabled?: boolean }) {
  const msg = (f: string) => (errs[f] ? <div className="o-loi-chu" role="alert">{errs[f]}</div> : null);
  const bad = (f: string) => (errs[f] ? ' o-loi' : '');
  const n = (k: keyof Head, label: string, hint: string) => (
    <div data-field={k}><Field label={label} hint={hint}>
      <input className={`input${bad(k)}`} inputMode="decimal" disabled={disabled} value={v[k]} onChange={(e) => set(k, clean(e.target.value))} title={label} />
    </Field>{msg(k)}</div>
  );
  return <>
    {n('revenue', 'Doanh thu thuần (bắt buộc)', H.revenue)}
    {n('target', 'Chỉ tiêu (bắt buộc)', H.target)}
    {n('ratePct', 'Tỷ lệ quỹ % (bắt buộc)', H.ratePct)}
    {n('thresholdPct', 'Ngưỡng kích hoạt %', H.thresholdPct)}
    {n('capPct', 'Trần %', H.capPct)}
    {n('shrinkAdjPct', 'Hệ số hao hụt %', H.shrinkAdjPct)}
    {n('mysteryAdjPct', 'Hệ số khách hàng bí mật %', H.mysteryAdjPct)}
    <div data-field="source" style={{ gridColumn: 'span 2' }}><Field label="Nguồn số liệu (bắt buộc)" hint={H.source}>
      <input className={`input${bad('source')}`} disabled={disabled} value={v.source} onChange={(e) => set('source', e.target.value)} title="Báo cáo doanh thu POS, biên bản kiểm kê, phiếu chấm khách hàng bí mật" />
    </Field>{msg('source')}</div>
    <div style={{ gridColumn: 'span 3' }}><Field label="Ghi chú" hint={H.note}><input className="input" disabled={disabled} value={v.note} onChange={(e) => set('note', e.target.value)} title="Ghi chú" /></Field></div>
  </>;
}

/** Lập quỹ năng suất: dòng chia gợi ý từ bảng công đã chốt của cửa hàng (chưa có bảng công thì công = 0, nhập sau). */
export function NangSuatLapForm({ dm, onClose, onCreated }: { dm: DanhMuc | undefined; onClose: () => void; onCreated: (f: FundDetail) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [branch, setBranch] = useState(dm?.branches[0]?.code ?? '');
  const [period, setPeriod] = useState((dm?.today ?? '').slice(0, 7));
  const [v, setV] = useState<Head>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});

  async function save() {
    const pre = precheckHead(v);
    if (!PERIOD.test(period)) pre.period = 'Chọn kỳ';
    if (!branch) pre.branchCode = 'Chọn cửa hàng';
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    try {
      const f = await api.post<FundDetail>(`${M}/nang-suat`, { period, branchCode: branch, ...headBody(v) });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'nang-suat'] });
      onCreated(f);
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  return (
    <Modal wide title="Lập quỹ năng suất" onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lập quỹ nháp: máy chủ tính quỹ, lấy công từ bảng công đã chốt và chức danh ở quỹ gần nhất">Lập quỹ</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={error} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="period"><Field label="Kỳ (bắt buộc)" hint={H.period}>
            <input className={`input${errs.period ? ' o-loi' : ''}`} type="month" value={period} onChange={(e) => setPeriod(e.target.value)} title="Kỳ lương" />
          </Field>{errs.period && <div className="o-loi-chu" role="alert">{errs.period}</div>}</div>
          <div data-field="branchCode" style={{ gridColumn: 'span 2' }}><Field label="Cửa hàng (bắt buộc)" hint={H.branch}>
            <select className={`input${errs.branchCode ? ' o-loi' : ''}`} value={branch} onChange={(e) => setBranch(e.target.value)} title="Cửa hàng của quỹ">
              {(dm?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </Field>{errs.branchCode && <div className="o-loi-chu" role="alert">{errs.branchCode}</div>}</div>
          <HeadFields v={v} set={(k, val) => setV((s) => ({ ...s, [k]: val }))} errs={errs} />
        </div>
      </div>
    </Modal>
  );
}

/** Xem / sửa / duyệt một quỹ năng suất. */
export function NangSuatForm({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: (msg: string) => void }) {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['nhan-su', 'nang-suat', 'mot', id], queryFn: () => api.get<FundDetail>(`${M}/nang-suat/${id}`) });
  const f = q.data;
  const [head, setHead] = useState<Head | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [pick, setPick] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const draft = f?.status === 'draft';
  const canLap = can(P.nsLap);
  const canDuyet = can(P.nsDuyet);
  const edit = draft && canLap;
  // Nhân viên cửa hàng khác hỗ trợ: chọn trong mọi nhân viên đang dùng mà người dùng được xem
  const emps = useQuery({ queryKey: ['nhan-su', 'nhan-vien', 'chon', 'tat-ca'], enabled: !!edit,
    queryFn: () => api.get<{ items: Employee[] }>(`${M}/nhan-vien`) });

  useEffect(() => {
    if (!f) return;
    const s = (n: number) => String(n);
    setHead({
      revenue: s(f.revenue), target: s(f.target), ratePct: s(f.ratePct), thresholdPct: s(f.thresholdPct), capPct: s(f.capPct),
      shrinkAdjPct: s(f.shrinkAdjPct), mysteryAdjPct: s(f.mysteryAdjPct), source: f.source, note: f.note,
    });
    setLines(f.lines.map((l) => ({
      employeeId: l.employeeId, employeeCode: l.employeeCode, employeeName: l.employeeName, homeBranch: l.homeBranch, role: l.role,
      workDays: s(l.workDays), supportHours: s(l.supportHours), note: l.note, amount: l.amount, weight: l.weight,
    })));
    setErrs({}); setError(null);
  }, [f]);

  const bad = (k: string) => (errs[k] ? ' o-loi' : '');
  const msg = (k: string) => (errs[k] ? <div className="o-loi-chu" role="alert">{errs[k]}</div> : null);
  const setL = (k: number, patch: Partial<Line>) => setLines((s) => s.map((x, j) => (j === k ? { ...x, ...patch } : x)));

  async function act(path: string, body: Record<string, unknown>, done: string, opts: { ask?: string; close?: boolean } = {}) {
    if (opts.ask && !window.confirm(opts.ask)) return;
    setBusy(true); setError(null); setErrs({});
    try {
      await api.post<FundDetail>(`${M}/nang-suat/${path}`, body);
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'nang-suat'] });
      setReason('');
      onChanged(`${done} — ${f?.period ?? ''} · ${f?.branchCode ?? ''}`);
      if (opts.close) onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setError(errorText(err)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  const needReason = (go: () => void) => () => {
    if (!reason.trim()) { const e = { reason: 'Nhập lý do' }; setErrs(e); focusFirst(e); return; }
    go();
  };

  function save() {
    if (!f || !head) return;
    const e = precheckHead(head);
    lines.forEach((l, k) => {
      if (!(num(l.workDays) >= 0 && num(l.workDays) <= 31)) e[`lines[${k}].workDays`] = 'Công trong [0; 31]';
      if (!(num(l.supportHours) >= 0)) e[`lines[${k}].supportHours`] = 'Giờ hỗ trợ ≥ 0';
      if (l.homeBranch !== f.branchCode && num(l.workDays) > 0) e[`lines[${k}].workDays`] = 'Nhân viên cửa hàng khác: nhập giờ hỗ trợ, không nhập công';
    });
    setErrs(e);
    if (Object.keys(e).length) { focusFirst(e); return; }
    void act(f.id, {
      version: f.version, ...headBody(head),
      lines: lines.map((l) => ({ employeeId: l.employeeId, role: l.role, workDays: num(l.workDays), supportHours: num(l.supportHours), note: l.note.trim() })),
    }, 'Đã lưu và tính lại quỹ');
  }
  function addSupport() {
    const e = (emps.data?.items ?? []).find((x) => x.id === pick);
    if (!e || lines.some((l) => l.employeeId === e.id)) return;
    setLines((s) => [...s, { employeeId: e.id, employeeCode: e.code, employeeName: e.fullName, homeBranch: e.branchCode, role: 'staff', workDays: '0', supportHours: '', note: '' }]);
    setPick('');
  }

  const title = f ? `Quỹ năng suất ${f.period} · ${f.branchCode} — ${FUND_STATUS[f.status]}` : 'Quỹ năng suất';
  return (
    <Modal wide title={title} onClose={onClose} footer={<>
      {edit && <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lưu số liệu, dòng chia và tính lại quỹ">Lưu</button>}
      {draft && canDuyet && <button type="button" className="btn btn-primary" disabled={busy} title="Duyệt (người lập / sửa cuối không tự duyệt): số chia vào bảng lương tháng khi tính lại"
        onClick={() => f && act(`${f.id}/duyet`, { version: f.version }, 'Đã duyệt quỹ', { ask: `Duyệt quỹ năng suất ${money(f.fund)}? Bảng lương tháng ${f.period} phải tính lại để nhận số chia.` })}>Duyệt</button>}
      {f?.status === 'approved' && canDuyet && <button type="button" className="btn" disabled={busy} title="Về nháp để sửa (nhập lý do) — chặn khi bảng lương tháng đã gửi duyệt"
        onClick={needReason(() => f && act(`${f.id}/bo-duyet`, { version: f.version, reason: reason.trim() }, 'Đã bỏ duyệt quỹ'))}>Bỏ duyệt</button>}
      {edit && <button type="button" className="btn" disabled={busy} title="Huỷ quỹ nháp (nhập lý do); lập lại được"
        onClick={needReason(() => f && act(`${f.id}/huy`, { version: f.version, reason: reason.trim() }, 'Đã huỷ quỹ', { ask: 'Huỷ quỹ năng suất nháp?', close: true }))}>Huỷ quỹ</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={q.error ? errorText(q.error) : error} />
        {f && <div className={`alert ${f.fund > 0 ? 'alert-info' : 'alert-warn'}`} role="note">
          Đạt <b>{f.attainmentPct}%</b> chỉ tiêu · quỹ <b>{money(f.fund)}</b> · Σ trọng số {f.totalWeight}
          {f.status === 'approved' ? ' — đã duyệt: bảng lương tháng nhận khoản năng suất khi tính lại.' : f.status === 'draft' ? ' — nháp: bảng lương tháng của cửa hàng chưa gửi duyệt được tới khi duyệt / huỷ quỹ.' : `${f.cancelledReason ? ` — ${f.cancelledReason}` : ''}.`}
          {f.status === 'draft' && f.cancelledReason ? <div>Bỏ duyệt lần trước: {f.cancelledReason}</div> : null}
          {f.findings.map((x) => <div key={x.code}>⚠ {x.title}</div>)}
          {f.lockedRuns.length > 0 && <div>Bảng lương tháng đã khoá: {f.lockedRuns.map((r) => `${r.branchCode} (${RUN_STATUS[r.status]})`).join(', ')} — trả lại bảng đó trước khi đổi quỹ.</div>}
        </div>}
        {head && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <HeadFields v={head} set={(k, val) => setHead({ ...head, [k]: val })} errs={errs} disabled={!edit} />
        </div>}

        {f && <fieldset className="card card-body" data-field="lines"><legend><b>Chia quỹ</b> <span className="muted">— hệ số chức danh × (công thực tế + giờ hỗ trợ / giờ làm việc ngày)</span></legend>
          {msg('lines')}
          {/* [2026-12-15 10:10 AM khanhtd] PHASE-044 — SC-UI-4 (R-VF-2): DataGrid của ui-kit thay bảng HTML thô; data-field giữ trong ô để focusFirst vẫn cuộn tới lỗi (đóng góp) */}
          <DataGrid<Line> rows={lines} rowKey={(l) => l.employeeId} storageKey="nhan-su-nang-suat-chia" exportName="chia-quy-nang-suat" footerLabel="Tổng (số chia của lần lưu gần nhất)"
            columns={[
              { key: 'employee', header: 'Nhân viên', value: (l) => `${l.employeeCode} — ${l.employeeName}` },
              { key: 'homeBranch', header: 'CH gốc', value: (l) => `${l.homeBranch}${l.homeBranch !== f.branchCode ? ' (hỗ trợ)' : ''}` },
              { key: 'role', header: 'Chức danh (hệ số)', noSort: true, value: (l) => PROD_ROLE[l.role],
                render: (l) => { const k = lines.indexOf(l); return <div data-field={`lines[${k}].role`}><select className={`input${bad(`lines[${k}].role`)}`} disabled={!edit} value={l.role} title="Chức danh tính hệ số"
                  onChange={(e) => setL(k, { role: e.target.value as ProdRole })}>
                  {(Object.keys(PROD_ROLE) as ProdRole[]).map((r) => <option key={r} value={r}>{PROD_ROLE[r]}</option>)}
                </select></div>; } },
              { key: 'workDays', header: 'Công thực tế', noSort: true,
                render: (l) => { const k = lines.indexOf(l); return <div data-field={`lines[${k}].workDays`}><input className={`input${bad(`lines[${k}].workDays`)}`} inputMode="decimal" disabled={!edit || l.homeBranch !== f.branchCode} value={l.workDays}
                  onChange={(e) => setL(k, { workDays: clean(e.target.value) })} title="Công thực tế tại cửa hàng (gợi ý từ bảng công đã chốt)" />{msg(`lines[${k}].workDays`)}</div>; } },
              { key: 'supportHours', header: 'Giờ hỗ trợ', noSort: true,
                render: (l) => { const k = lines.indexOf(l); return <div data-field={`lines[${k}].supportHours`}><input className={`input${bad(`lines[${k}].supportHours`)}`} inputMode="decimal" disabled={!edit} value={l.supportHours}
                  onChange={(e) => setL(k, { supportHours: clean(e.target.value) })} title="Giờ hỗ trợ tại cửa hàng này" />{msg(`lines[${k}].supportHours`)}</div>; } },
              { key: 'weight', header: 'Trọng số', type: 'number', value: (l) => l.weight ?? null },
              { key: 'amount', header: 'Số được chia', type: 'money', sum: true, bold: true, value: (l) => l.amount ?? null },
              { key: 'note', header: 'Ghi chú', noSort: true,
                render: (l) => { const k = lines.indexOf(l); return <input className="input" disabled={!edit} value={l.note} onChange={(e) => setL(k, { note: e.target.value })} title="Ghi chú (vd không hưởng do kỷ luật: công = 0)" />; } },
              ...(edit ? [{ key: 'remove', header: '', noSort: true, noFilter: true, width: 40,
                render: (l: Line) => <button type="button" className="btn btn-sm" title="Bỏ dòng này" onClick={() => setLines((s) => s.filter((y) => y.employeeId !== l.employeeId))}>✕</button> }] : []),
            ]} />
          {edit && <div className="catalog-toolbar" style={{ marginTop: 8 }}>
            <select className="input" value={pick} onChange={(e) => setPick(e.target.value)} title="Nhân viên cửa hàng khác đến hỗ trợ">
              <option value="">— Thêm nhân viên hỗ trợ —</option>
              {(emps.data?.items ?? []).filter((x) => !lines.some((l) => l.employeeId === x.id)).map((x) => <option key={x.id} value={x.id}>{x.code} — {x.fullName} ({x.branchCode})</option>)}
            </select>
            <button type="button" className="btn btn-sm" disabled={!pick} onClick={addSupport} title="Thêm dòng; nhập giờ hỗ trợ rồi Lưu">+ Dòng</button>
          </div>}
        </fieldset>}

        {f && (draft || f.status === 'approved') && (canLap || canDuyet) && <div data-field="reason"><Field label="Lý do (huỷ quỹ, bỏ duyệt)" hint={H.reason}>
          <input className={`input${bad('reason')}`} value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do" />
        </Field>{msg('reason')}</div>}
      </div>
    </Modal>
  );
}
