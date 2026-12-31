/**
 * Form đơn từ NSU07 (PHASE-044 B6): lập đơn nghỉ phép năm, việc riêng có lương, không lương, ốm, làm thêm, quên chấm công cho một nhân viên;
 * xem đơn và duyệt / từ chối / huỷ. Duyệt thì ghi vào bảng công đang mở; kỳ đã chốt công thì không duyệt / huỷ được (mở lại công trước).
 * Người lập không tự duyệt đơn của mình.
 */
// [2026-12-12 02:30 PM khanhtd] PHASE-044 — B6 (S044-8): form lập, duyệt, từ chối, huỷ đơn từ (đóng góp)
// [2026-12-12 06:55 PM khanhtd] PHASE-044 — B7: hiện số ngày phép năm còn xin được (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useState } from 'react';
import { ErrorBox, Field, Modal, errorText, useApi, useCan, useKhoaQuyen, useQuery, useQueryClient, useT } from '@ketoan/ui-kit';
import { LEAVE_KIND, M, P, REQ_STATUS, fieldErrors, focusFirst, type DanhMuc, type Employee, type LeaveDetail, type LeaveKind, type LeaveRequest } from '../lib';

/** Chữ của dấu ? cạnh nhãn từng ô (rê chuột để xem). */
const H = {
  note: [
    'Bắt buộc khi Từ chối hoặc Huỷ đơn; khi Duyệt thì không bắt buộc.',
    'Lưu kèm đơn, hiện ở dòng người quyết.',
    'Huỷ đơn đã duyệt thì ngày công ở bảng công đang mở trở về như trước khi ghi đơn.',
  ].join('\n'),
  branch: [
    'Chỉ để lọc danh sách nhân viên bên dưới.',
    'Đơn ghi vào bảng công của chi nhánh theo hồ sơ của nhân viên.',
  ].join('\n'),
  employeeId: [
    'Người xin nghỉ / làm thêm; chỉ hiện nhân viên đang dùng của chi nhánh đã chọn.',
    'Đơn nghỉ trùng ngày với đơn nghỉ khác đang chờ duyệt hoặc đã duyệt của cùng người thì bị chặn.',
  ].join('\n'),
  kind: [
    'Quyết định mã công ghi vào ngày khi duyệt: phép năm → P, việc riêng có lương → R, không lương → RO, ốm có chứng từ → Ô, thai sản → TS, hỗ trợ cửa hàng khác → HT, quên chấm công → X.',
    'Làm thêm giờ không đổi mã công, chỉ cộng giờ làm thêm vào ngày.',
    'Đơn nghỉ bỏ qua ngày nghỉ tuần / lễ của bảng công. Phép năm không được vượt số ngày còn xin được (NSU08).',
  ].join('\n'),
  fromDate: [
    'Ngày đầu của đơn (gồm cả ngày này). Đơn làm thêm, quên chấm công, nghỉ nửa ngày chỉ cho một ngày.',
    'Bảng công của kỳ đã chốt thì không duyệt / huỷ được đơn — mở lại công trước.',
  ].join('\n'),
  toDate: [
    'Ngày cuối của đơn (gồm cả ngày này), không trước "Từ ngày".',
    'Ngày nghỉ tuần, ngày lễ nằm trong khoảng không bị tính là ngày nghỉ của đơn.',
  ].join('\n'),
  hours: [
    'Số giờ làm thêm trong ngày (lớn hơn 0, tối đa 24).',
    'Duyệt thì cộng vào "Giờ làm thêm" của ngày ở bảng công; loại làm thêm (ngày thường / nghỉ tuần / lễ) theo lịch của bảng công.',
  ].join('\n'),
  nightHours: [
    'Phần giờ làm thêm rơi vào 22h–6h, không quá "Giờ làm thêm".',
    'Duyệt thì cộng vào cả "Giờ làm đêm" và "Làm thêm ban đêm" của ngày.',
  ].join('\n'),
  reason: 'Lý do của người xin, hiện cho người duyệt. Không bắt buộc.',
  supportBranch: [
    'Đơn hỗ trợ cửa hàng khác: chọn cửa hàng được hỗ trợ, khác chi nhánh của nhân viên.',
    'Duyệt đơn thì ghi vào ngày HT của bảng công; khi ghi sổ bảng lương tháng, chi phí lương theo giờ hỗ trợ được chuyển sang cửa hàng đó (nhân viên bán hàng).',
    'Để trống thì giờ hỗ trợ tính cho cửa hàng nhà.',
  ].join('\n'),
};

export function DonTuForm({ req, dm, onClose, onDone }: { req: LeaveRequest | null; dm: DanhMuc | undefined; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const [branch, setBranch] = useState(dm?.branches[0]?.code ?? '');
  const [v, setV] = useState({ employeeId: '', kind: 'annual' as LeaveKind, fromDate: dm?.today ?? '', toDate: dm?.today ?? '', halfDay: false, hours: '', nightHours: '', reason: '', supportBranch: '' });
  const [note, setNote] = useState('');
  // [2026-12-29 04:27 PM khanhtd] PHASE-044 — đơn làm thêm: người duyệt chọn tính tiền theo giờ / tính nghỉ bù; đơn Nghỉ bù xem quỹ (đóng góp)
  const { t } = useT();
  const [otMode, setOtMode] = useState<'pay' | 'comp'>('pay');
  const nbEmp = req ? (req.kind === 'comp' || req.kind === 'ot' ? req.employeeId : '') : v.kind === 'comp' ? v.employeeId : '';
  const nb = useQuery({ queryKey: ['nhan-su', 'nghi-bu', nbEmp], enabled: !!nbEmp && can(P.ccXem),
    queryFn: () => api.get<{ earned: number; used: number; pending: number; available: number }>(`${M}/nghi-bu/${nbEmp}`) });
  const nbLine = nb.data && <div className="muted" data-field="nghi-bu">{t('nhan-su:nb.balance', { earned: nb.data.earned, used: nb.data.used, pending: nb.data.pending, available: nb.data.available })}</div>;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const emps = useQuery({ queryKey: ['nhan-su', 'nhan-vien', 'chon', branch], enabled: !req && !!branch,
    queryFn: () => api.get<{ items: Employee[] }>(`${M}/nhan-vien`, { branchCodes: branch }) });
  const set = (k: keyof typeof v, val: string | boolean) => setV((s) => ({ ...s, [k]: val }));
  // Phép năm (B7): số ngày còn xin được của năm đơn bắt đầu — máy chủ chặn vượt (NS_PN_OVER_BALANCE)
  const balEmp = req ? (req.kind === 'annual' ? req.employeeId : '') : v.kind === 'annual' ? v.employeeId : '';
  const balYear = Number((req?.fromDate ?? v.fromDate).slice(0, 4));
  const bal = useQuery({ queryKey: ['nhan-su', 'phep-nam', 'nv', balEmp, balYear], enabled: !!balEmp && balYear >= 2000 && can(P.pnXem),
    queryFn: () => api.get<LeaveDetail>(`${M}/phep-nam/${balEmp}`, { year: balYear }) });
  const balLine = bal.data && <div className="muted" data-field="toDate">Phép năm {balYear}: còn lại {bal.data.remaining}, đơn phép chưa chốt công {bal.data.pending}, còn xin được {bal.data.available} ngày.</div>;
  const oneDay = v.kind === 'ot' || v.kind === 'forgot_punch' || v.halfDay;

  function precheck() {
    const e: Record<string, string> = {};
    if (!v.employeeId) e.employeeId = 'Chọn nhân viên';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.fromDate)) e.fromDate = 'Chọn từ ngày';
    const to = oneDay ? v.fromDate : v.toDate;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(to)) e.toDate = 'Chọn đến ngày';
    else if (to < v.fromDate) e.toDate = 'Đến ngày phải từ "Từ ngày" trở đi';
    if (v.kind === 'ot' && !(Number(v.hours) > 0)) e.hours = 'Nhập số giờ làm thêm';
    if (v.kind === 'ot' && Number(v.nightHours || 0) > Number(v.hours || 0)) e.nightHours = 'Giờ làm thêm ban đêm không quá giờ làm thêm';
    if (v.kind === 'support' && v.supportBranch && v.supportBranch === branch) e.supportBranch = `Cửa hàng được hỗ trợ phải khác chi nhánh nhà ${branch}`;
    return e;
  }
  async function create() {
    const pre = precheck();
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    try {
      const r = await api.post<LeaveRequest>(`${M}/don-tu`, {
        employeeId: v.employeeId, kind: v.kind, fromDate: v.fromDate, toDate: oneDay ? v.fromDate : v.toDate, halfDay: v.kind !== 'ot' && v.kind !== 'forgot_punch' && v.kind !== 'maternity' && v.halfDay,
        hours: v.kind === 'ot' ? Number(v.hours) : 0, nightHours: v.kind === 'ot' ? Number(v.nightHours || 0) : 0, reason: v.reason.trim(),
        supportBranch: v.kind === 'support' ? v.supportBranch || null : null,
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'don-tu'] });
      onDone(`Đã lập đơn ${LEAVE_KIND[r.kind]} của ${r.employeeCode} — chờ duyệt`);
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  async function decide(verb: 'duyet' | 'tu-choi' | 'huy', done: string) {
    if (!req) return;
    if (verb !== 'duyet' && !note.trim()) { const e = { note: 'Nhập lý do' }; setErrs(e); focusFirst(e); return; }
    setBusy(true); setError(null); setErrs({});
    try {
      await api.post(`${M}/don-tu/${req.id}/${verb}`, { version: req.version, ...(note.trim() ? { note: note.trim() } : {}), ...(verb === 'duyet' && req.kind === 'ot' ? { otMode } : {}) });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(`${done} đơn của ${req.employeeCode}`);
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  const box = (f: string) => errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>;

  if (req) {
    const pending = req.status === 'submitted';
    const live = pending || req.status === 'approved';
    return (
      <Modal title={`Đơn ${LEAVE_KIND[req.kind]} — ${req.employeeCode} · ${REQ_STATUS[req.status]}`} onClose={onClose} footer={<>
        {pending && <button type="button" className="btn btn-primary" disabled={(busy) || !!khoa(P.ccDuyet)} onClick={() => decide('duyet', 'Đã duyệt')} title={khoa(P.ccDuyet) ?? "Duyệt và ghi vào bảng công đang mở (người lập không tự duyệt)"}>Duyệt</button>}
        {pending && <button type="button" className="btn" disabled={(busy) || !!khoa(P.ccDuyet)} onClick={() => decide('tu-choi', 'Đã từ chối')} title={khoa(P.ccDuyet) ?? "Từ chối (nhập lý do)"}>Từ chối</button>}
        {live && <button type="button" className="btn" disabled={(busy) || !!khoa(P.ccLap)} onClick={() => decide('huy', 'Đã huỷ')} title={khoa(P.ccLap) ?? "Huỷ đơn (nhập lý do); đơn đã duyệt thì gỡ khỏi bảng công đang mở"}>Huỷ đơn</button>}
        <button type="button" className="btn" onClick={onClose}>Thoát</button>
      </>}>
        <div className="full" style={{ display: 'grid', gap: 8 }}>
          <ErrorBox error={error} />
          <div>{req.employeeCode} — {req.employeeName} · chi nhánh {req.branchCode}</div>
          <div>{req.fromDate === req.toDate ? `Ngày ${req.fromDate}` : `Từ ${req.fromDate} đến ${req.toDate}`}{req.halfDay ? ' (nửa ngày)' : ''}{req.kind === 'ot' ? ` · ${req.hours} giờ (đêm ${req.nightHours})` : ''}{req.supportBranch ? ` · hỗ trợ ${req.supportBranch}` : ''}</div>
          {req.reason && <div className="muted">Lý do: {req.reason}</div>}
          {balLine}{box('toDate')}
          {req.kind === 'ot' && req.status === 'approved' && <div data-field="ot-mode">{req.otMode === 'comp' ? t('nhan-su:nb.approved_comp', { h: req.compHours ?? 0 }) : t('nhan-su:nb.approved_pay')}</div>}
          {req.kind === 'comp' && <div data-field="nghi-bu-gio">{t('nhan-su:nb.req_hours', { h: req.compHours ?? 0 })}</div>}
          {pending && req.kind === 'ot' && can(P.ccDuyet) && <div data-field="otMode"><Field label={t('nhan-su:nb.mode_label')} hint={t('nhan-su:nb.mode_hint')}>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <label><input type="radio" name="otMode" checked={otMode === 'pay'} onChange={() => setOtMode('pay')} /> {t('nhan-su:nb.mode_pay')}</label>
              <label><input type="radio" name="otMode" checked={otMode === 'comp'} onChange={() => setOtMode('comp')} /> {t('nhan-su:nb.mode_comp')}</label>
            </div>
          </Field></div>}
          {nbLine}
          <div className="muted">Lập bởi {req.createdBy}{req.decidedBy ? ` · ${REQ_STATUS[req.status]} bởi ${req.decidedBy}${req.decidedNote ? `: ${req.decidedNote}` : ''}` : ''}</div>
          {live && (can(P.ccDuyet) || can(P.ccLap)) && <div data-field="note"><Field label="Ghi chú / lý do (bắt buộc khi từ chối, huỷ)" hint={H.note}>
            <input className={`input${errs.note ? ' o-loi' : ''}`} value={note} onChange={(e) => setNote(e.target.value)} title="Ghi chú của người quyết" />
          </Field>{box('note')}</div>}
        </div>
      </Modal>
    );
  }
  return (
    <Modal title="Lập đơn" onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={create} title="Lập đơn chờ duyệt">Lập đơn</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error} />
        <Field label="Chi nhánh" hint={H.branch}><select className="input" value={branch} onChange={(e) => { setBranch(e.target.value); set('employeeId', ''); }} title="Lọc nhân viên theo chi nhánh">
          {(dm?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
        </select></Field>
        <div data-field="employeeId"><Field label="Nhân viên (bắt buộc)" hint={H.employeeId}>
          <select className={`input${errs.employeeId ? ' o-loi' : ''}`} value={v.employeeId} onChange={(e) => set('employeeId', e.target.value)} title="Nhân viên đang dùng của chi nhánh">
            <option value="">— chọn —</option>
            {(emps.data?.items ?? []).filter((x) => x.isActive).map((x) => <option key={x.id} value={x.id}>{x.code} — {x.fullName}</option>)}
          </select>
        </Field>{box('employeeId')}</div>
        <div data-field="kind"><Field label="Loại đơn" hint={H.kind}>
          <select className="input" value={v.kind} onChange={(e) => set('kind', e.target.value)} title="Loại đơn quyết định mã công ghi vào ngày">
            {(Object.keys(LEAVE_KIND) as LeaveKind[]).map((k) => <option key={k} value={k}>{LEAVE_KIND[k]}</option>)}
          </select>
        </Field></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="fromDate"><Field label={oneDay ? 'Ngày' : 'Từ ngày'} hint={H.fromDate}>
            <input className={`input${errs.fromDate ? ' o-loi' : ''}`} type="date" value={v.fromDate} onChange={(e) => set('fromDate', e.target.value)} title="Ngày bắt đầu" />
          </Field>{box('fromDate')}</div>
          {!oneDay && <div data-field="toDate"><Field label="Đến ngày" hint={H.toDate}>
            <input className={`input${errs.toDate ? ' o-loi' : ''}`} type="date" value={v.toDate} onChange={(e) => set('toDate', e.target.value)} title="Ngày kết thúc (gồm cả ngày này)" />
          </Field>{box('toDate')}</div>}
          {v.kind === 'ot' && <>
            <div data-field="hours"><Field label="Giờ làm thêm" hint={H.hours}>
              <input className={`input${errs.hours ? ' o-loi' : ''}`} inputMode="decimal" value={v.hours} onChange={(e) => set('hours', e.target.value.replace(/[^\d.]/g, ''))} title="Số giờ làm thêm trong ngày" />
            </Field>{box('hours')}</div>
            <div data-field="nightHours"><Field label="Trong đó ban đêm" hint={H.nightHours}>
              <input className={`input${errs.nightHours ? ' o-loi' : ''}`} inputMode="decimal" value={v.nightHours} onChange={(e) => set('nightHours', e.target.value.replace(/[^\d.]/g, ''))} title="Phần giờ làm thêm rơi vào ban đêm (22h–6h)" />
            </Field>{box('nightHours')}</div>
          </>}
        </div>
        {v.kind !== 'ot' && v.kind !== 'forgot_punch' && v.kind !== 'maternity' && <label data-field="halfDay" title="Nghỉ nửa ngày (đơn một ngày): nửa còn lại là làm việc">
          <input type="checkbox" checked={v.halfDay} onChange={(e) => set('halfDay', e.target.checked)} /> Nghỉ nửa ngày</label>}
        {v.kind === 'support' && <div data-field="supportBranch"><Field label="Cửa hàng được hỗ trợ" hint={H.supportBranch}>
          <select className={`input${errs.supportBranch ? ' o-loi' : ''}`} value={v.supportBranch} onChange={(e) => set('supportBranch', e.target.value)} title="Cửa hàng nhận chi phí lương theo giờ hỗ trợ">
            <option value="">— cửa hàng nhà —</option>
            {(dm?.branches ?? []).filter((b) => b.code !== branch).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
          </select>
        </Field>{box('supportBranch')}</div>}
        <Field label="Lý do" hint={H.reason}><input className="input" value={v.reason} onChange={(e) => set('reason', e.target.value)} title="Lý do của người xin" /></Field>
        {balLine}{v.kind === 'comp' && nbLine}{oneDay && box('toDate')}
        <div className="muted">Đơn nghỉ không trừ vào ngày nghỉ tuần / lễ. Đi làm ngày nghỉ: lập đơn làm thêm. Đơn phép năm vượt số ngày còn xin được thì bị chặn (xem NSU08 Phép năm).</div>
      </div>
    </Modal>
  );
}
