/**
 * Form hồ sơ nghỉ việc NSU12 (PHASE-044 B10, §11 bản mô tả nghiệp vụ): lập hồ sơ (lý do, ngày nộp đơn, ngày làm việc cuối, căn cứ — máy chủ
 * tính thời hạn báo trước, hạn thanh toán), duyệt (chấm dứt hợp đồng), danh sách kiểm bàn giao / thu hồi, bảng quyết toán nghỉ việc
 * (tiền phép, trợ cấp thôi việc, bồi thường, khấu trừ; gửi duyệt, duyệt, ghi sổ như đợt thưởng), đóng hồ sơ.
 * Màn báo trước điều biết chắc (thiếu căn cứ, ngày sai); lỗi máy chủ tô đúng ô theo `error.fields`.
 */
// [2026-12-14 03:40 PM khanhtd] PHASE-044 — B10 (S044-12): form hồ sơ nghỉ việc, bàn giao, bảng quyết toán (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useEffect, useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useCan, useQuery, useQueryClient } from '@ketoan/ui-kit';
import {
  KIND, M, P, RUN_STATUS, TERM_REASON, TERM_STATUS, fieldErrors, focusFirst, money, moneyUnit, type CheckItem, type DanhMuc, type Employee, type TermDetail, type TermReason,
} from '../lib';

/** Một khoản của bảng quyết toán nghỉ việc (hiển thị). */
type SettleRow = { key: string; label: string; amount: number; note: string; bold?: boolean };

/** Giải thích dấu ? cạnh nhãn từng ô (mỗi ý một dòng). Chỉ ghi điều máy chủ / tài liệu NSU12 thật sự làm. */
const dong = (...s: string[]) => s.join('\n');
const GT = {
  reason: dong(
    'Chọn đúng trường hợp chấm dứt: quyết định thời hạn báo trước, trợ cấp thôi việc, bồi thường.',
    'Nhân viên đơn phương nghỉ: máy tính thời hạn báo trước theo loại hợp đồng (Điều 35 BLLĐ); nghỉ sớm hơn thì cảnh báo kèm ngày nghỉ sớm nhất.',
    'Nghỉ trước hạn báo trước mà không thoả thuận là nghỉ trái luật: không trợ cấp thôi việc, phải bồi thường (bảng quyết toán gợi ý sẵn). Hai bên đồng ý thì chọn "Hai bên thoả thuận".',
    'Sa thải, kết thúc thử việc: không trợ cấp thôi việc. "Kết thúc thử việc" chỉ chọn được khi hợp đồng đang hiệu lực là thử việc.',
  ),
  requestDate: dong(
    'Ngày nhân viên nộp đơn, hoặc ngày cửa hàng trưởng ghi nhận nhân viên bỏ việc.',
    'Thời hạn báo trước đếm từ ngày này; ngày làm việc cuối không được trước ngày này (trừ lý do nghỉ không báo trước / bỏ việc).',
  ),
  lastDay: dong(
    'Duyệt hồ sơ thì hợp đồng chấm dứt tại ngày này; từ ngày sau nhân viên không còn ở bảng công, bảng lương.',
    'Hạn thanh toán = 14 ngày làm việc sau ngày này (Điều 48).',
    'Phải có hợp đồng đang hiệu lực vào ngày này. Lý do hết hạn hợp đồng: thường là ngày hết hạn của hợp đồng (khác thì máy nhắc).',
    'Lương đến ngày nghỉ nằm ở bảng lương tháng chứa ngày này (NSU04).',
  ),
  basis: dong(
    'Bắt buộc: giấy tờ làm căn cứ chấm dứt — đơn xin nghỉ, biên bản vắng mặt, quyết định chấm dứt HĐLĐ số …',
    'Lưu cùng hồ sơ để người duyệt đối chiếu.',
  ),
  note: 'Ghi chú nội bộ của hồ sơ nghỉ việc, chỉ xem ở hồ sơ này.',
  branchCode: 'Chi nhánh của nhân viên nghỉ; dùng để lọc danh sách nhân viên ở ô bên cạnh.',
  employeeId: dong(
    'Danh sách là hồ sơ nhân viên của chi nhánh đã chọn.',
    'Nhân viên phải có hợp đồng đang hiệu lực vào ngày làm việc cuối, không thì không lập được hồ sơ.',
    'Hồ sơ lấy hợp đồng đó để tính thời hạn báo trước, tiền phép, trợ cấp, bồi thường.',
  ),
  leaveDays: dong(
    'Ngày phép chưa nghỉ được trả tiền; gợi ý là số dư sổ phép (NSU08) tới ngày làm việc cuối.',
    'Phép tháng cuối chưa cộng (chưa chốt công) thì sửa tay.',
    'Tiền phép = lương theo HĐ / công chuẩn × số ngày; chịu thuế TNCN.',
  ),
  standardDays: dong(
    'Gợi ý là công chuẩn của bảng lương tháng nghỉ; chưa có bảng thì 26. Phải lớn hơn 0.',
    'Đơn giá ngày = lương theo HĐ / công chuẩn — dùng cho tiền phép và phần lương những ngày không báo trước của bồi thường.',
  ),
  insuredMonths: dong(
    'Số tháng này được trừ khỏi thời gian tính trợ cấp thôi việc.',
    'Nhân viên đã đóng BHTN từ trước khi dùng phần mềm thì nhập theo sổ BHXH.',
  ),
  paidBeforeMonths: dong(
    'Cũng được trừ khỏi thời gian tính trợ cấp thôi việc.',
    'Không có thì để 0.',
  ),
  severancePaid: dong(
    'Mức luật (Điều 46): mỗi năm tính trợ cấp được nửa tháng lương bình quân 6 tháng liền kề; chỉ khi làm từ đủ 12 tháng và không nghỉ trái luật, không bị sa thải, không chỉ thử việc.',
    'Phần theo luật không tính thuế. Nhập thấp hơn mức luật thì máy cảnh báo.',
    'Ghi sổ theo lý do trợ cấp thôi việc khai ở NSU09 (Có 33411).',
  ),
  compensation: dong(
    'Gợi ý chỉ có khi lý do là nghỉ không báo trước / bỏ việc.',
    'Trừ vào số quyết toán; ghi sổ Nợ 33411 / Có 711 theo lý do bồi thường khai ở NSU09.',
    'Khấu trừ lớn hơn số quyết toán thì bị chặn: giảm khấu trừ, phần còn lại thu bằng phiếu thu ở Quỹ.',
  ),
  shortage: dong(
    'Nhập số thì bắt buộc ghi số biên bản ở ô "Căn cứ khấu trừ / ghi chú".',
    'Trừ vào số quyết toán; ghi sổ Nợ 33411 / Có 1388.',
  ),
  settleNote: dong(
    'Số biên bản kiểm quỹ, quyết định bồi thường… làm căn cứ khấu trừ.',
    'Bắt buộc khi có thiếu hụt quỹ / tài sản.',
  ),
  actReason: dong(
    'Bắt buộc khi huỷ hồ sơ nháp, trả lại, bỏ ghi sổ hoặc huỷ bảng quyết toán.',
    'Lý do lưu cùng thao tác: hồ sơ huỷ hiện lý do huỷ; bảng bị trả lại / bỏ ghi sổ hiện lý do khi về nháp.',
  ),
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
type Head = { reason: TermReason; requestDate: string; lastDay: string; basis: string; note: string };

function precheckHead(v: Head & { employeeId?: string }, needEmployee: boolean) {
  const e: Record<string, string> = {};
  if (needEmployee && !v.employeeId) e.employeeId = 'Chọn nhân viên';
  if (!DAY.test(v.requestDate)) e.requestDate = 'Chọn ngày nộp đơn / ghi nhận';
  if (!DAY.test(v.lastDay)) e.lastDay = 'Chọn ngày làm việc cuối';
  if (!e.requestDate && !e.lastDay && v.lastDay < v.requestDate && v.reason !== 'resign_unlawful') e.lastDay = 'Ngày làm việc cuối trước ngày nộp đơn';
  if (!v.basis.trim()) e.basis = 'Nhập căn cứ: đơn xin nghỉ, biên bản vắng mặt, quyết định chấm dứt HĐLĐ số …';
  return e;
}

function HeadFields({ v, set, errs, disabled }: { v: Head; set: (k: keyof Head, val: string) => void; errs: Record<string, string>; disabled?: boolean }) {
  const msg = (f: string) => (errs[f] ? <div className="o-loi-chu" role="alert">{errs[f]}</div> : null);
  const bad = (f: string) => (errs[f] ? ' o-loi' : '');
  return <>
    <div data-field="reason" style={{ gridColumn: 'span 2' }}><Field label="Lý do chấm dứt (bắt buộc)" hint={GT.reason}>
      <select className={`input${bad('reason')}`} disabled={disabled} value={v.reason} onChange={(e) => set('reason', e.target.value)} title="Lý do chấm dứt hợp đồng">
        {(Object.keys(TERM_REASON) as TermReason[]).map((k) => <option key={k} value={k}>{TERM_REASON[k]}</option>)}
      </select>
    </Field>{msg('reason')}</div>
    <div data-field="requestDate"><Field label="Ngày nộp đơn / ghi nhận (bắt buộc)" hint={GT.requestDate}>
      <input className={`input${bad('requestDate')}`} type="date" disabled={disabled} value={v.requestDate} onChange={(e) => set('requestDate', e.target.value)} title="Ngày nhân viên nộp đơn hoặc cửa hàng trưởng ghi nhận bỏ việc" />
    </Field>{msg('requestDate')}</div>
    <div data-field="lastDay"><Field label="Ngày làm việc cuối (bắt buộc)" hint={`= ngày chấm dứt hợp đồng; hạn thanh toán tính từ ngày này\n${GT.lastDay}`}>
      <input className={`input${bad('lastDay')}`} type="date" disabled={disabled} value={v.lastDay} onChange={(e) => set('lastDay', e.target.value)} title="Ngày làm việc cuối" />
    </Field>{msg('lastDay')}</div>
    <div data-field="basis" style={{ gridColumn: 'span 2' }}><Field label="Căn cứ (bắt buộc)" hint={GT.basis}>
      <input className={`input${bad('basis')}`} disabled={disabled} value={v.basis} onChange={(e) => set('basis', e.target.value)} title="Đơn xin nghỉ, biên bản vắng mặt, quyết định chấm dứt HĐLĐ số …" />
    </Field>{msg('basis')}</div>
    <div style={{ gridColumn: 'span 3' }}><Field label="Ghi chú" hint={GT.note}><input className="input" disabled={disabled} value={v.note} onChange={(e) => set('note', e.target.value)} title="Ghi chú" /></Field></div>
  </>;
}

/** Lập hồ sơ nghỉ việc. */
export function NghiViecLapForm({ dm, onClose, onCreated }: { dm: DanhMuc | undefined; onClose: () => void; onCreated: (t: TermDetail) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const today = dm?.today ?? '';
  const [branch, setBranch] = useState(dm?.branches[0]?.code ?? '');
  const [v, setV] = useState<Head & { employeeId: string }>({ employeeId: '', reason: 'resign', requestDate: today, lastDay: '', basis: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const emps = useQuery({ queryKey: ['nhan-su', 'nhan-vien', 'chon', branch], enabled: !!branch,
    queryFn: () => api.get<{ items: Employee[] }>(`${M}/nhan-vien`, { branchCodes: branch }) });
  const set = (k: keyof typeof v, val: string) => setV((s) => ({ ...s, [k]: val }));

  async function save() {
    const pre = precheckHead(v, true);
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    try {
      const t = await api.post<TermDetail>(`${M}/nghi-viec`, { ...v, basis: v.basis.trim(), note: v.note.trim() });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'nghi-viec'] });
      onCreated(t);
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  return (
    <Modal wide title="Lập hồ sơ nghỉ việc" onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lập hồ sơ nháp: máy chủ tính thời hạn báo trước, hạn thanh toán, tạo danh sách kiểm bàn giao">Lập hồ sơ</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={error} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="branchCode"><Field label="Chi nhánh" hint={GT.branchCode}>
            <select className="input" value={branch} onChange={(e) => { setBranch(e.target.value); set('employeeId', ''); }} title="Chi nhánh của nhân viên">
              {(dm?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </Field></div>
          <div data-field="employeeId" style={{ gridColumn: 'span 2' }}><Field label="Nhân viên (bắt buộc)" hint={GT.employeeId}>
            <select className={`input${errs.employeeId ? ' o-loi' : ''}`} value={v.employeeId} onChange={(e) => set('employeeId', e.target.value)} title="Nhân viên nghỉ việc">
              <option value="">— Chọn nhân viên —</option>
              {(emps.data?.items ?? []).map((x) => <option key={x.id} value={x.id}>{x.code} — {x.fullName}</option>)}
            </select>
          </Field>{errs.employeeId && <div className="o-loi-chu" role="alert">{errs.employeeId}</div>}</div>
          <HeadFields v={v} set={(k, val) => set(k, val)} errs={errs} />
        </div>
      </div>
    </Modal>
  );
}

type Settle = { leaveDays: string; standardDays: string; insuredMonths: string; paidBeforeMonths: string; severancePaid: string; compensation: string; shortage: string; note: string };
const num = (s: string) => (s.trim() === '' ? null : Number(s));

/** Xem / xử lý một hồ sơ nghỉ việc. */
export function NghiViecForm({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: (msg: string) => void }) {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['nhan-su', 'nghi-viec', 'mot', id], queryFn: () => api.get<TermDetail>(`${M}/nghi-viec/${id}`) });
  const t = q.data;
  const [head, setHead] = useState<Head | null>(null);
  const [items, setItems] = useState<CheckItem[]>([]);
  const [st, setSt] = useState<Settle | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!t) return;
    setHead({ reason: t.reason, requestDate: t.requestDate, lastDay: t.lastDay, basis: t.basis, note: t.note });
    setItems(t.checklist);
    const inp = t.run?.lines[0]?.inputs;
    const s = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));
    setSt({
      leaveDays: s(inp?.leaveDays ?? t.suggest.leaveDays), standardDays: s(inp?.standardDays ?? t.suggest.standardDays),
      insuredMonths: s(inp?.insuredMonths ?? t.suggest.insuredMonths), paidBeforeMonths: s(inp?.paidBeforeMonths ?? 0),
      severancePaid: s(inp?.severancePaid), compensation: s(inp?.compensation), shortage: s(inp?.shortage ?? 0), note: inp?.note ?? '',
    });
    setErrs({}); setError(null);
  }, [t]);

  const draft = t?.status === 'draft';
  const approved = t?.status === 'approved';
  const run = t?.run ?? null;
  const rs = run?.status;
  const runDraft = rs === 'draft';
  const canLap = can(P.nvViecLap);
  const canDuyet = can(P.nvViecDuyet);
  const line = run?.lines[0];
  const x = line?.result;
  const bad = (f: string) => (errs[f] ? ' o-loi' : '');
  const msg = (f: string) => (errs[f] ? <div className="o-loi-chu" role="alert">{errs[f]}</div> : null);

  async function act(path: string, body: Record<string, unknown>, done: string, opts: { ask?: string; close?: boolean } = {}) {
    if (opts.ask && !window.confirm(opts.ask)) return;
    setBusy(true); setError(null); setErrs({});
    try {
      await api.post<TermDetail>(`${M}/nghi-viec/${path}`, body);
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'nghi-viec'] });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'bang-luong'] });
      setReason('');
      onChanged(`${done} — ${t?.employeeCode ?? ''} ${t?.employeeName ?? ''}`);
      if (opts.close) onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setError(errorText(err)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  const needReason = (f: () => void) => () => {
    if (!reason.trim()) { const e = { reason: 'Nhập lý do' }; setErrs(e); focusFirst(e); return; }
    f();
  };

  function saveHead() {
    if (!t || !head) return;
    const pre = precheckHead(head, false);
    setErrs(pre);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    void act(t.id, { version: t.version, ...head, basis: head.basis.trim(), note: head.note.trim() }, 'Đã lưu hồ sơ');
  }
  function settleBody() {
    if (!st) return null;
    const e: Record<string, string> = {};
    const chk = (k: keyof Settle, label: string, min = 0) => { const n = num(st[k]); if (n !== null && !(n >= min)) e[k] = `${label} không hợp lệ`; };
    chk('leaveDays', 'Số ngày phép'); chk('standardDays', 'Công chuẩn', 1); chk('insuredMonths', 'Số tháng BHTN'); chk('paidBeforeMonths', 'Số tháng đã chi trợ cấp');
    chk('severancePaid', 'Trợ cấp thực chi'); chk('compensation', 'Bồi thường'); chk('shortage', 'Thiếu hụt');
    if ((num(st.shortage) ?? 0) > 0 && !st.note.trim()) e.note = 'Ghi số biên bản kiểm quỹ / xác nhận của nhân viên';
    setErrs(e);
    if (Object.keys(e).length) { focusFirst(e); return null; }
    return {
      leaveDays: num(st.leaveDays) ?? undefined, standardDays: num(st.standardDays) ?? undefined, insuredMonths: num(st.insuredMonths) ?? undefined,
      paidBeforeMonths: num(st.paidBeforeMonths) ?? undefined, severancePaid: num(st.severancePaid), compensation: num(st.compensation),
      shortage: num(st.shortage) ?? 0, note: st.note.trim(),
    };
  }
  const runStep = (verb: string, done: string, ask?: string, withReason = false) => {
    if (!run) return;
    const go = () => act(`quyet-toan/${run.id}/${verb}`, { version: run.version, ...(withReason ? { reason: reason.trim() } : {}) }, done, { ask });
    return withReason ? needReason(go)() : go();
  };
  const sev = x?.termination?.severance;
  const title = t ? `Nghỉ việc: ${t.employeeCode} ${t.employeeName} — ${t.lastDay} · ${t.branchCode} · ${TERM_STATUS[t.status]}` : 'Hồ sơ nghỉ việc';
  const setS = (k: keyof Settle, val: string) => setSt((s) => (s ? { ...s, [k]: val } : s));
  const settleInput = (k: keyof Settle, label: string, hint: string, ph = '') => (
    <div data-field={k}><Field label={label} hint={hint}>
      <input className={`input${bad(k)}`} inputMode="decimal" disabled={!(runDraft || !run) || !canLap} value={st?.[k] ?? ''} placeholder={ph}
        onChange={(e) => setS(k, e.target.value.replace(/[^\d.]/g, ''))} title={label} />
    </Field>{msg(k)}</div>
  );

  return (
    <Modal wide title={title} onClose={onClose} footer={<>
      {draft && canLap && <button type="button" className="btn btn-primary" disabled={busy} onClick={saveHead} title="Lưu lý do, ngày, căn cứ của hồ sơ nháp">Lưu</button>}
      {draft && canDuyet && <button type="button" className="btn btn-primary" disabled={busy} title="Duyệt (người lập không tự duyệt): hợp đồng chấm dứt tại ngày làm việc cuối"
        onClick={() => t && act(`${t.id}/duyet`, { version: t.version }, 'Đã duyệt hồ sơ', { ask: `Duyệt hồ sơ? Hợp đồng ${t.contractNo} chấm dứt ngày ${t.lastDay}.` })}>Duyệt hồ sơ</button>}
      {(draft || approved) && canLap && <button type="button" className="btn" disabled={busy} title="Lưu đánh dấu bàn giao / thu hồi"
        onClick={() => t && act(`${t.id}/ban-giao`, { version: t.version, items: items.map((c) => ({ key: c.key, done: c.done, note: c.note })) }, 'Đã lưu bàn giao')}>Lưu bàn giao</button>}
      {approved && canDuyet && <button type="button" className="btn btn-primary" disabled={busy} title="Đóng khi bàn giao xong, lương tháng nghỉ đã ghi sổ, quyết toán đã chi đủ; hồ sơ nhân viên chuyển ngừng dùng"
        onClick={() => t && act(`${t.id}/dong`, { version: t.version }, 'Đã đóng hồ sơ', { ask: 'Đóng hồ sơ nghỉ việc? Hồ sơ nhân viên sẽ ngừng dùng.' })}>Đóng hồ sơ</button>}
      {draft && canLap && <button type="button" className="btn" disabled={busy} title="Huỷ hồ sơ nháp (nhập lý do)"
        onClick={needReason(() => t && act(`${t.id}/huy`, { version: t.version, reason: reason.trim() }, 'Đã huỷ hồ sơ', { ask: 'Huỷ hồ sơ nghỉ việc nháp?', close: true }))}>Huỷ hồ sơ</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={q.error ? errorText(q.error) : error} />
        {t && <div className={`alert ${t.overdue ? 'alert-bad' : 'alert-warn'}`} role="note">
          {draft ? 'Nháp — chưa duyệt, hợp đồng còn hiệu lực.' : approved ? `Đã duyệt — hợp đồng ${t.contractNo} chấm dứt ngày ${t.lastDay}.` : t.status === 'closed' ? 'Đã đóng hồ sơ.' : `Đã huỷ${t.cancelledReason ? `: ${t.cancelledReason}` : ''}.`}{' '}
          Hợp đồng {t.contractNo} ({KIND[t.contractKind]}){t.noticeRequired ? `, báo trước: ${t.noticeRequired}` : ''}{t.earliestLastDay ? ` — ngày nghỉ sớm nhất ${t.earliestLastDay}` : ''}.{' '}
          Hạn thanh toán <b>{t.payDeadline}</b>{t.daysLeft !== null ? (t.overdue ? ` — quá hạn ${-t.daysLeft} ngày làm việc` : ` — còn ${t.daysLeft} ngày làm việc`) : ''}.
          {t.findings.map((f) => <div key={f.code}>⚠ {f.title}</div>)}
        </div>}
        {head && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <HeadFields v={head} set={(k, val) => setHead({ ...head, [k]: val })} errs={errs} disabled={!(draft && canLap)} />
        </div>}

        {t && <fieldset className="card card-body" data-field="checklist"><legend><b>Bàn giao, thu hồi</b> <span className="muted">— mục chưa xong chặn đóng hồ sơ</span></legend>
          {/* [2026-12-15 10:10 AM khanhtd] PHASE-044 — SC-UI-4 (R-VF-2): DataGrid của ui-kit thay bảng HTML thô (đóng góp) */}
          <DataGrid<CheckItem> rows={items} rowKey={(c) => c.key} storageKey="nhan-su-nghi-viec-ban-giao" exportName="ban-giao-nghi-viec" footerLabel={false}
            columns={[
              { key: 'done', header: 'Xong', type: 'check', width: 56, noSort: true,
                render: (c) => <input type="checkbox" checked={c.done} disabled={!((draft || approved) && canLap)} title={c.label}
                  onChange={(e) => setItems((s) => s.map((y) => (y.key === c.key ? { ...y, done: e.target.checked } : y)))} /> },
              { key: 'label', header: 'Việc' },
              { key: 'note', header: 'Ghi chú (số biên bản, phiếu thu hồi…)', noSort: true,
                render: (c) => <input className="input" disabled={!((draft || approved) && canLap)} value={c.note} title="Ghi chú"
                  onChange={(e) => setItems((s) => s.map((y) => (y.key === c.key ? { ...y, note: e.target.value } : y)))} /> },
            ]} />
        </fieldset>}

        {t && t.status !== 'draft' && t.status !== 'cancelled' && <fieldset className="card card-body" data-field="salary"><legend><b>Lương đến ngày nghỉ</b> <span className="muted">— bảng lương tháng {t.lastDay.slice(0, 7)} (NSU04)</span></legend>
          {t.salary ? <div>Tổng thu nhập {money(t.salary.gross)} · thuế {money(t.salary.pit)} · thực lĩnh <b>{money(t.salary.net)}</b> · {RUN_STATUS[t.salary.status]} ·{' '}
            {t.salary.insured ? 'có đóng BH tháng nghỉ' : 'không đóng BH tháng nghỉ (không làm việc, không hưởng lương từ 14 ngày làm việc)'}</div>
            : <div className="muted">Chưa có dòng của nhân viên ở bảng lương tháng {t.lastDay.slice(0, 7)} — lập / tính bảng lương tháng; hạn 14 ngày đến trước ngày trả lương thì chi trước bằng tạm ứng (NSU05).</div>}
          {msg('salary')}
        </fieldset>}

        {t && approved && st && <fieldset className="card card-body" data-field="run"><legend><b>Bảng quyết toán nghỉ việc</b>{run ? <span className="muted"> — {RUN_STATUS[run.status]}{run.docNo ? ` · ${run.docNo}` : ''}</span> : null}</legend>
          {run && runDraft && run.returnedReason && <div className="alert" role="note">Bị trả lại / bỏ ghi sổ: {run.returnedReason}</div>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px 16px' }}>
            {settleInput('leaveDays', 'Ngày phép còn lại', `Sổ phép tới ngày nghỉ: ${t.suggest.leaveDays} ngày\n${GT.leaveDays}`)}
            {settleInput('standardDays', 'Công chuẩn', GT.standardDays)}
            {settleInput('insuredMonths', 'Số tháng đã đóng BHTN', `Theo sổ BHXH; phần mềm thấy ${t.suggest.insuredMonths} tháng ở hợp đồng có đóng BH\n${GT.insuredMonths}`)}
            {settleInput('paidBeforeMonths', 'Tháng đã được chi trợ cấp', `Thời gian đã được chi trợ cấp thôi việc / mất việc trước đây\n${GT.paidBeforeMonths}`)}
            {settleInput('severancePaid', 'Trợ cấp thực chi', `Trống = đúng mức luật; cao hơn thì phần vượt chịu thuế\n${GT.severancePaid}`, sev ? String(sev.legal) : '')}
            {settleInput('compensation', 'Bồi thường (trừ)', `Nghỉ trái luật: nửa tháng lương + lương ngày không báo trước; trống = theo gợi ý\n${GT.compensation}`, String(t.suggest.compensation.amount))}
            {settleInput('shortage', 'Thiếu hụt quỹ / tài sản (trừ)', `Chỉ khi có biên bản và nhân viên xác nhận\n${GT.shortage}`)}
            <div data-field="note"><Field label="Căn cứ khấu trừ / ghi chú" hint={GT.settleNote}><input className={`input${bad('note')}`} disabled={!(runDraft || !run) || !canLap} value={st.note}
              onChange={(e) => setS('note', e.target.value)} title="Số biên bản kiểm quỹ, quyết định bồi thường…" /></Field>{msg('note')}</div>
          </div>
          {/* [2026-12-15 10:10 AM khanhtd] PHASE-044 — SC-UI-4 (R-VF-2): DataGrid của ui-kit thay bảng HTML thô (đóng góp) — bảng khoản quyết toán: nhãn | số tiền | căn cứ */}
          {x && <DataGrid<SettleRow> storageKey="nhan-su-nghi-viec-khoan" exportName="quyet-toan-nghi-viec" footerLabel={false} rowKey={(r) => r.key}
            rows={[
              { key: 'leave', label: 'Tiền phép chưa nghỉ', amount: x.termination?.leaveAmount ?? 0, note: `${line?.inputs?.leaveDays ?? 0} ngày × ${moneyUnit(x.termination?.leaveRate ?? 0)} đ/ngày — chịu thuế` },
              { key: 'severance', label: 'Trợ cấp thôi việc', amount: x.termination?.severancePaid ?? 0, note: sev?.eligible ? `Luật định ${money(sev.legal)}: ${sev.years} năm × 1/2 × bình quân 6 tháng ${money(sev.avgSalary)} (làm ${sev.serviceMonths} tháng, tính ${sev.countedMonths} tháng chưa đóng BHTN) — không tính thuế, phần vượt chịu thuế` : `Không có: ${sev?.reasons.join('; ') ?? ''}` },
              { key: 'pit', label: 'Thuế TNCN', amount: x.pit, note: `Tính gộp thu nhập cả tháng ${run?.period ?? ''} (lương + quyết toán), trừ số đã khấu trừ` },
              { key: 'shortage', label: 'Khấu trừ thiếu hụt', amount: x.termination?.shortage ?? 0, note: '' },
              { key: 'compensation', label: 'Bồi thường do nghỉ trái luật', amount: x.termination?.compensation ?? 0, note: '' },
              { key: 'net', label: 'Thực lĩnh bảng quyết toán', amount: x.net, note: '', bold: true },
              { key: 'totalNet', label: 'Thực lĩnh quyết toán (cả lương tháng nghỉ)', amount: t.totalNet, note: `Chi ở NSU05 trước hạn ${t.payDeadline}`, bold: true },
            ]}
            columns={[
              { key: 'label', header: 'Khoản', bold: (r) => !!r.bold, noSort: true },
              { key: 'amount', header: 'Số tiền', type: 'money', bold: (r) => !!r.bold, noSort: true },
              { key: 'note', header: 'Căn cứ', noSort: true, render: (r) => <span className="muted">{r.note}</span> },
            ]} />}
          <div className="catalog-toolbar" style={{ marginTop: 8 }}>
            {!run && canLap && <button type="button" className="btn btn-sm btn-primary" disabled={busy} title="Lập bảng quyết toán nháp theo số trên"
              onClick={() => { const b = settleBody(); if (b) void act(`${t.id}/quyet-toan`, b, 'Đã lập bảng quyết toán'); }}>+ Bảng quyết toán</button>}
            {run && runDraft && canLap && <button type="button" className="btn btn-sm btn-primary" disabled={busy} title="Lưu số và tính lại thuế"
              onClick={() => { const b = settleBody(); if (b) void act(`quyet-toan/${run.id}/tinh`, { version: run.version, ...b }, 'Đã tính lại bảng quyết toán'); }}>Tính lại</button>}
            {run && runDraft && canLap && <button type="button" className="btn btn-sm" disabled={busy} title="Gửi duyệt: khoá bảng"
              onClick={() => void runStep('gui-duyet', 'Đã gửi duyệt bảng quyết toán', 'Gửi duyệt? Bảng bị khoá; muốn sửa phải nhờ người duyệt trả lại.')}>Gửi duyệt</button>}
            {rs === 'submitted' && canDuyet && <button type="button" className="btn btn-sm btn-primary" disabled={busy} title="Duyệt (người tính và người gửi duyệt không được duyệt)"
              onClick={() => void runStep('duyet', 'Đã duyệt bảng quyết toán')}>{run?.approvalLevels === 2 && !run.approved1By ? 'Duyệt cấp 1' : 'Duyệt'}</button>}
            {(rs === 'submitted' || rs === 'approved') && canDuyet && <button type="button" className="btn btn-sm" disabled={busy} title="Trả về nháp (nhập lý do)"
              onClick={() => void runStep('tra-lai', 'Đã trả lại bảng quyết toán', undefined, true)}>Trả lại</button>}
            {rs === 'approved' && canDuyet && <button type="button" className="btn btn-sm btn-primary" disabled={busy} title="Một phiếu kế toán: phép, trợ cấp (Nợ chi phí / Có 33411); thuế (Nợ 33411 / Có 3335); thiếu hụt (Có 1388); bồi thường (Có 711)"
              onClick={() => void runStep('ghi-so', 'Đã ghi sổ bảng quyết toán', 'Ghi sổ bảng quyết toán? Bút toán vào sổ ngay.')}>Ghi sổ</button>}
            {rs === 'posted' && canDuyet && <button type="button" className="btn btn-sm" disabled={busy} title="Đảo phiếu quyết toán, bảng về nháp — chỉ khi chưa chi"
              onClick={() => void runStep('bo-ghi-so', 'Đã bỏ ghi sổ bảng quyết toán', 'Bỏ ghi sổ? Bút toán bị đảo.', true)}>Bỏ ghi sổ</button>}
            {run && runDraft && canLap && <button type="button" className="btn btn-sm" disabled={busy} title="Huỷ bảng nháp (nhập lý do); lập lại được"
              onClick={() => void runStep('huy', 'Đã huỷ bảng quyết toán', 'Huỷ bảng quyết toán nháp?', true)}>Huỷ bảng</button>}
          </div>
        </fieldset>}

        {t && (draft || approved) && (canLap || canDuyet) && <div data-field="reason"><Field label="Lý do (huỷ hồ sơ, trả lại, bỏ ghi sổ, huỷ bảng)" hint={GT.actReason}>
          <input className={`input${bad('reason')}`} value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do" />
        </Field>{msg('reason')}</div>}
      </div>
    </Modal>
  );
}
