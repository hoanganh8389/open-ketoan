/**
 * Form đợt thưởng NSU10 (PHASE-044 B8, §10 bản mô tả nghiệp vụ): lập đợt (loại, căn cứ, loại miễn thuế, năm hưởng), nhập số thưởng từng người,
 * tính thuế TNCN trên tổng thu nhập của tháng chi, gửi duyệt, duyệt, ghi sổ (kèm hoàn nhập trích trước 335), bỏ ghi sổ, huỷ.
 * Màn báo trước điều biết chắc (thiếu căn cứ, thiếu năm hưởng, số âm); lỗi máy chủ tô đúng ô theo `lines[k].amount`.
 */
// [2026-12-11 04:10 PM khanhtd] PHASE-044 — B8 (S044-10): form đợt thưởng, lương tháng 13 (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useEffect, useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useCan, useKhoaQuyen, useQuery, useQueryClient } from '@ketoan/ui-kit';
import {
  BONUS_KIND, EXEMPT_CATEGORY, M, P, RUN_STATUS, fieldErrors, focusFirst, money, type BonusKind, type BonusRun, type DanhMuc, type ExemptCategory,
} from '../lib';

/** Chữ của dấu ? cạnh nhãn ô (rê chuột để xem). */
const H_LOAI = [
  'Lương tháng 13, Thưởng Tết hoặc Thưởng khác. Không đổi được sau khi lập.',
  'Lương tháng 13: máy điền sẵn số gợi ý từng người = tổng lương cơ bản các tháng có hợp đồng trong năm hưởng ÷ 12; sửa được sau khi lập.',
  'Lương 13, thưởng Tết: danh sách gồm người có hợp đồng từ đầu năm hưởng tới hết kỳ chi (kể cả người đã nghỉ); ghi sổ đợt thì hoàn nhập số đã trích trước của năm hưởng.',
  'Thưởng khác: không có năm hưởng, không gắn trích trước; danh sách là người có hợp đồng trong tháng chi.',
].join('\n');
const H_KY = [
  'Tháng chi thưởng. Không đổi được sau khi lập.',
  'Thuế TNCN của đợt tính trên tổng thu nhập cả tháng này: lương tháng + các đợt thưởng cùng tháng đã gửi duyệt trở đi, rồi trừ số thuế các bảng đó đã khấu trừ.',
  'Phiếu kế toán của đợt lấy ngày cuối tháng này.',
].join('\n');
const H_CN = [
  'Chi nhánh của đợt: nhân viên lấy theo hợp đồng đã duyệt của chi nhánh này; phiếu kế toán ghi cho chi nhánh này.',
  'Chi nhánh không có ai có hợp đồng trong khoảng tính thì không lập được đợt.',
].join('\n');
const H_TEN = [
  'Tên hiển thị của đợt, vd "Lương tháng 13 năm 2026" (đổi loại thưởng thì máy gợi ý lại tên).',
  'Tên in vào diễn giải phiếu kế toán của từng người.',
].join('\n');
const H_NAM = [
  'Năm làm việc được thưởng — chỉ lương tháng 13 và thưởng Tết có ô này.',
  'Phải là năm của kỳ chi hoặc năm trước đó.',
  'Lương 13 gợi ý theo lương cơ bản các tháng của năm này. Ghi sổ đợt thì hoàn nhập toàn bộ số đã trích trước còn lại của năm này ở chi nhánh (Nợ 335 / Có chi phí, theo lý do hoàn nhập khai ở NSU09).',
].join('\n');
const H_CAN_CU = [
  'Bắt buộc: mọi khoản thưởng phải có căn cứ.',
  'Ghi quy chế thưởng, HĐLĐ, thoả ước hoặc quyết định khen thưởng số … để người duyệt đối chiếu.',
].join('\n');
const H_MIEN = [
  'Để "Chịu thuế": số thưởng cộng vào thu nhập chịu thuế TNCN của tháng chi.',
  'Chỉ chọn khi thưởng thuộc một trong năm loại kế toán trưởng đã xác nhận: danh hiệu Nhà nước; thi đua, khen thưởng; giải thưởng quốc gia / quốc tế; cải tiến, sáng chế được công nhận; phát hiện, khai báo vi phạm pháp luật.',
  'Chọn một loại thì cả đợt (mọi người trong đợt) không tính thuế TNCN.',
  'Thưởng không tính đóng BHXH dù chọn hay không.',
].join('\n');
const H_GHI_CHU = 'Ghi chú nội bộ của đợt; không ảnh hưởng số tính.';
const H_SUA = 'Sửa khi đợt còn nháp, rồi bấm Tính lại để lưu.';
const H_LY_DO = [
  'Bắt buộc khi Trả lại, Bỏ ghi sổ hoặc Huỷ đợt; lý do hiện ở đầu đợt.',
  'Bỏ ghi sổ đảo mọi phiếu của đợt (kể cả phiếu hoàn nhập trích trước), đợt về nháp. Đã có phiếu chi thì huỷ phiếu chi ở NSU05 trước.',
  'Quý đã ghi nhận nộp tờ khai 05/KK-TNCN thì đợt có kỳ chi trong quý không bỏ ghi sổ được.',
].join('\n');

type Head = { title: string; basis: string; exemptCategory: ExemptCategory | ''; accrualYear: string; note: string };
type Row = { employeeId: string; employeeCode: string; employeeName: string; amount: string; masked: boolean };

/** Lập đợt thưởng mới. */
export function ThuongLapForm({ dm, onClose, onCreated }: { dm: DanhMuc | undefined; onClose: () => void; onCreated: (r: BonusRun) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const year = Number((dm?.today ?? '2026').slice(0, 4));
  const [v, setV] = useState({
    period: (dm?.today ?? '').slice(0, 7), branchCode: dm?.branches[0]?.code ?? '', bonusKind: '13th' as BonusKind,
    title: `Lương tháng 13 năm ${year}`, basis: '', exemptCategory: '' as ExemptCategory | '', accrualYear: String(year), note: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v, val: string) => setV((s) => ({ ...s, [k]: val }));
  const msg = (f: string) => (errs[f] ? <div className="o-loi-chu" role="alert">{errs[f]}</div> : null);
  const bad = (f: string) => (errs[f] ? ' o-loi' : '');

  function precheck() {
    const e: Record<string, string> = {};
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.period)) e.period = 'Chọn kỳ chi thưởng';
    if (!v.branchCode) e.branchCode = 'Chọn chi nhánh';
    if (!v.title.trim()) e.title = 'Nhập tên đợt';
    if (!v.basis.trim()) e.basis = 'Nhập căn cứ: quy chế thưởng, HĐLĐ hoặc quyết định khen thưởng số …';
    if (v.bonusKind !== 'other' && !/^\d{4}$/.test(v.accrualYear)) e.accrualYear = 'Chọn năm hưởng';
    return e;
  }
  async function save() {
    const pre = precheck();
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    try {
      const r = await api.post<BonusRun>(`${M}/thuong`, {
        period: v.period, branchCode: v.branchCode, bonusKind: v.bonusKind, title: v.title.trim(), basis: v.basis.trim(), note: v.note.trim(),
        exemptCategory: v.exemptCategory || null, accrualYear: v.bonusKind === 'other' ? null : Number(v.accrualYear),
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'thuong'] });
      onCreated(r);
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  return (
    <Modal wide title="Lập đợt thưởng" onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lập đợt nháp: lương 13 gợi ý số theo lương cơ bản các tháng có hợp đồng / 12; loại khác nhập số sau">Lập đợt</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={error} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="bonusKind"><Field label="Loại thưởng (bắt buộc)" hint={H_LOAI}>
            <select className="input" value={v.bonusKind} title="Loại thưởng" onChange={(e) => {
              const k = e.target.value as BonusKind;
              setV((s) => ({ ...s, bonusKind: k, title: k === 'other' ? '' : `${BONUS_KIND[k]} năm ${s.accrualYear}` }));
            }}>
              {(Object.keys(BONUS_KIND) as BonusKind[]).map((k) => <option key={k} value={k}>{BONUS_KIND[k]}</option>)}
            </select>
          </Field></div>
          <div data-field="period"><Field label="Kỳ chi (bắt buộc)" hint={H_KY}>
            <input className={`input${bad('period')}`} type="month" value={v.period} onChange={(e) => set('period', e.target.value)} title="Tháng chi thưởng" />
          </Field>{msg('period')}</div>
          <div data-field="branchCode"><Field label="Chi nhánh (bắt buộc)" hint={H_CN}>
            <select className={`input${bad('branchCode')}`} value={v.branchCode} onChange={(e) => set('branchCode', e.target.value)} title="Chi nhánh">
              <option value="">— Chọn chi nhánh —</option>
              {(dm?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </Field>{msg('branchCode')}</div>
          <div data-field="title" style={{ gridColumn: 'span 2' }}><Field label="Tên đợt (bắt buộc)" hint={H_TEN}>
            <input className={`input${bad('title')}`} value={v.title} onChange={(e) => set('title', e.target.value)} title="Tên đợt thưởng" />
          </Field>{msg('title')}</div>
          {v.bonusKind !== 'other' && <div data-field="accrualYear"><Field label="Năm hưởng (bắt buộc)" hint={H_NAM}>
            <input className={`input${bad('accrualYear')}`} inputMode="numeric" value={v.accrualYear} onChange={(e) => set('accrualYear', e.target.value.replace(/\D/g, '').slice(0, 4))} title="Năm hưởng" />
          </Field>{msg('accrualYear')}</div>}
          <div data-field="basis" style={{ gridColumn: 'span 3' }}><Field label="Căn cứ (bắt buộc)" hint={H_CAN_CU}>
            <input className={`input${bad('basis')}`} value={v.basis} onChange={(e) => set('basis', e.target.value)} title="Căn cứ của khoản thưởng" />
          </Field>{msg('basis')}</div>
          <div data-field="exemptCategory" style={{ gridColumn: 'span 3' }}><Field label="Không tính thuế TNCN" hint={H_MIEN}>
            <select className={`input${bad('exemptCategory')}`} value={v.exemptCategory} onChange={(e) => set('exemptCategory', e.target.value)} title="Loại thưởng không tính thuế">
              <option value="">— Chịu thuế —</option>
              {(Object.keys(EXEMPT_CATEGORY) as ExemptCategory[]).map((k) => <option key={k} value={k}>{EXEMPT_CATEGORY[k]}</option>)}
            </select>
          </Field>{msg('exemptCategory')}</div>
          <div style={{ gridColumn: 'span 3' }}><Field label="Ghi chú" hint={H_GHI_CHU}><input className="input" value={v.note} onChange={(e) => set('note', e.target.value)} title="Ghi chú" /></Field></div>
        </div>
      </div>
    </Modal>
  );
}

/** Xem / sửa một đợt thưởng. */
export function ThuongForm({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: (msg: string) => void }) {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['nhan-su', 'thuong', 'mot', id], queryFn: () => api.get<BonusRun>(`${M}/thuong/${id}`) });
  const run = q.data;
  const [head, setHead] = useState<Head | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!run) return;
    setHead({ title: run.title ?? '', basis: run.basis ?? '', exemptCategory: run.exemptCategory ?? '', accrualYear: run.accrualYear ? String(run.accrualYear) : '', note: run.note });
    // Thứ tự dòng = thứ tự máy chủ (mã nhân viên) để lỗi lines[k] trỏ đúng dòng
    const byId = new Map(run.lines.map((l) => [l.employeeId, l]));
    const cand = new Map(run.candidates.map((c) => [c.employeeId, c]));
    setRows(run.order.map((eid) => {
      const l = byId.get(eid);
      const c = cand.get(eid);
      return { employeeId: eid, employeeCode: l?.employeeCode ?? c?.employeeCode ?? '', employeeName: l?.employeeName ?? c?.employeeName ?? '',
        amount: l?.inputs ? String(l.inputs.amount) : l ? '' : '0', masked: Boolean(l?.masked) };
    }));
    setErrs({}); setError(null);
  }, [run]);

  const draft = run?.status === 'draft';
  const editable = draft && can(P.thLap);
  const st = run?.status;
  const canDuyet = can(P.thDuyet);
  const res = new Map((run?.lines ?? []).map((l) => [l.employeeId, l]));
  const tot = (run?.totals ?? {}) as Record<string, number>;

  async function recompute() {
    if (!run || !head) return;
    const e: Record<string, string> = {};
    if (!head.title.trim()) e.title = 'Nhập tên đợt';
    if (!head.basis.trim()) e.basis = 'Nhập căn cứ';
    if (run.bonusKind !== 'other' && !/^\d{4}$/.test(head.accrualYear)) e.accrualYear = 'Chọn năm hưởng';
    rows.forEach((r, k) => { if (!r.masked && r.amount !== '' && !(Number(r.amount) >= 0)) e[`lines[${k}].amount`] = 'Số thưởng không âm'; });
    setErrs(e); setError(null);
    if (Object.keys(e).length) { focusFirst(e); return; }
    setBusy(true);
    try {
      await api.post<BonusRun>(`${M}/thuong/${run.id}/tinh`, {
        version: run.version, title: head.title.trim(), basis: head.basis.trim(), note: head.note.trim(), exemptCategory: head.exemptCategory || null,
        accrualYear: run.bonusKind === 'other' ? null : Number(head.accrualYear),
        lines: rows.filter((r) => !r.masked && r.amount !== '').map((r) => ({ employeeId: r.employeeId, amount: Number(r.amount) })),
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'thuong'] });
      onChanged(`Đã tính lại đợt "${head.title.trim()}"`);
    } catch (err) {
      const fe = fieldErrors(err);
      setError(errorText(err)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }

  /** Chuyển trạng thái: gửi duyệt, duyệt, trả lại, ghi sổ, bỏ ghi sổ, huỷ. Lý do bắt buộc khi trả lại / bỏ ghi sổ / huỷ. */
  async function step(verb: 'gui-duyet' | 'duyet' | 'tra-lai' | 'ghi-so' | 'bo-ghi-so' | 'huy', done: string, ask?: string) {
    if (!run) return;
    const needReason = verb === 'tra-lai' || verb === 'bo-ghi-so' || verb === 'huy';
    if (needReason && !reason.trim()) { const e = { reason: 'Nhập lý do' }; setErrs(e); focusFirst(e); return; }
    if (ask && !window.confirm(ask)) return;
    setBusy(true); setError(null); setErrs({});
    try {
      await api.post<BonusRun>(`${M}/thuong/${run.id}/${verb}`, { version: run.version, ...(needReason ? { reason: reason.trim() } : {}) });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'thuong'] });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'bang-luong'] });
      setReason('');
      onChanged(`${done} đợt "${run.title}"`);
      if (verb === 'huy') onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setError(errorText(err)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  const needReasonBox = (draft && can(P.thLap)) || ((st === 'submitted' || st === 'approved' || st === 'posted') && canDuyet);
  const bad = (f: string) => (errs[f] ? ' o-loi' : '');
  const title = run ? `${BONUS_KIND[run.bonusKind ?? 'other']}: ${run.title} — ${run.period} · ${run.branchCode} · ${RUN_STATUS[run.status]}` : 'Đợt thưởng';

  return (
    <Modal wide title={title} onClose={onClose} footer={<>
      {editable && <button type="button" className="btn btn-primary" disabled={busy || !run} onClick={recompute} title="Lưu số thưởng và tính thuế trên tổng thu nhập của tháng chi">Tính lại</button>}
      {editable && <button type="button" className="btn" disabled={busy} title="Gửi duyệt: khoá đợt; bảng khác cùng tháng gửi duyệt sau đó thì phải tính lại"
        onClick={() => step('gui-duyet', 'Đã gửi duyệt', 'Gửi duyệt? Đợt bị khoá; muốn sửa phải nhờ người duyệt trả lại.')}>Gửi duyệt</button>}
      {st === 'submitted' && canDuyet && <button type="button" className="btn btn-primary" disabled={busy} title="Duyệt (người tính và người gửi duyệt không được duyệt)"
        onClick={() => step('duyet', 'Đã duyệt')}>{run?.approvalLevels === 2 && !run.approved1By ? 'Duyệt cấp 1' : 'Duyệt'}</button>}
      {(st === 'submitted' || st === 'approved') && canDuyet && <button type="button" className="btn" disabled={busy} title="Trả về nháp (nhập lý do)" onClick={() => step('tra-lai', 'Đã trả lại')}>Trả lại</button>}
      {st === 'approved' && canDuyet && <button type="button" className="btn btn-primary" disabled={busy} title="Mỗi người một phiếu kế toán (thưởng Nợ chi phí / Có 33411; thuế Nợ 33411 / Có 3335) và hoàn nhập trích trước 335 nếu có"
        onClick={() => step('ghi-so', 'Đã ghi sổ', 'Ghi sổ đợt thưởng? Bút toán vào sổ ngay.')}>Ghi sổ</button>}
      {st === 'posted' && canDuyet && <button type="button" className="btn" disabled={busy} title="Đảo chứng từ đợt thưởng và hoàn nhập, đợt về nháp — chỉ khi chưa chi / nộp"
        onClick={() => step('bo-ghi-so', 'Đã bỏ ghi sổ', 'Bỏ ghi sổ? Bút toán đợt thưởng và hoàn nhập bị đảo.')}>Bỏ ghi sổ</button>}
      {draft && <button type="button" className="btn" disabled={(busy) || !!khoa(P.thLap)} title={khoa(P.thLap) ?? "Huỷ đợt nháp (giữ lại, không xoá)"}
        onClick={() => step('huy', 'Đã huỷ', 'Huỷ đợt thưởng nháp?')}>Huỷ đợt</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={q.error ? errorText(q.error) : error} />
        {run && <div className="alert alert-warn" role="note">
          {draft ? 'Nháp — chưa duyệt, chưa ghi sổ.' : st === 'submitted' ? 'Chờ duyệt — đợt đã khoá.' : st === 'approved' ? 'Đã duyệt — chờ ghi sổ.'
            : st === 'posted' ? `Đã ghi sổ (${run.docNo ?? ''}) — chi thưởng, nộp thuế ở NSU05.` : st === 'paid' ? 'Đã chi đủ.' : ''}{' '}
          Thuế TNCN tính trên tổng thu nhập của tháng {run.period} (lương + các đợt thưởng đã gửi duyệt), trừ số đã khấu trừ — phần "tăng thêm do thưởng" là cột Thuế.
          Thưởng không đóng BHXH. {run.exemptCategory ? <b>Không tính thuế: {EXEMPT_CATEGORY[run.exemptCategory]}.</b> : ''}
          {run.accrual ? ` Trích trước năm ${run.accrual.year}: ${money(run.accrual.accrued)} đ, sẽ hoàn nhập ${money(st === 'posted' || st === 'paid' ? run.releaseAmount ?? 0 : run.accrual.due)} đ khi ghi sổ.` : ''}
        </div>}
        {run?.status === 'cancelled' && <div className="alert" role="note">Đã huỷ{run.cancelledReason ? `: ${run.cancelledReason}` : ''}.</div>}
        {draft && run?.returnedReason && <div className="alert" role="note">Bị trả lại / bỏ ghi sổ: {run.returnedReason}</div>}
        {head && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="title"><Field label="Tên đợt" hint={`${H_TEN}\n${H_SUA}`}><input className={`input${bad('title')}`} disabled={!editable} value={head.title} onChange={(e) => setHead({ ...head, title: e.target.value })} title="Tên đợt" /></Field></div>
          <div data-field="basis" style={{ gridColumn: 'span 2' }}><Field label="Căn cứ" hint={`${H_CAN_CU}\n${H_SUA}`}><input className={`input${bad('basis')}`} disabled={!editable} value={head.basis} onChange={(e) => setHead({ ...head, basis: e.target.value })} title="Quy chế / quyết định" /></Field></div>
          <div data-field="exemptCategory" style={{ gridColumn: 'span 2' }}><Field label="Không tính thuế TNCN" hint={`${H_MIEN}\n${H_SUA}`}>
            <select className={`input${bad('exemptCategory')}`} disabled={!editable} value={head.exemptCategory} onChange={(e) => setHead({ ...head, exemptCategory: e.target.value as ExemptCategory | '' })} title="Loại thưởng không tính thuế">
              <option value="">— Chịu thuế —</option>
              {(Object.keys(EXEMPT_CATEGORY) as ExemptCategory[]).map((k) => <option key={k} value={k}>{EXEMPT_CATEGORY[k]}</option>)}
            </select>
          </Field></div>
          {run?.bonusKind !== 'other' && <div data-field="accrualYear"><Field label="Năm hưởng" hint={`${H_NAM}\n${H_SUA}`}>
            <input className={`input${bad('accrualYear')}`} disabled={!editable} value={head.accrualYear} onChange={(e) => setHead({ ...head, accrualYear: e.target.value.replace(/\D/g, '').slice(0, 4) })} title="Năm hưởng" />
          </Field></div>}
        </div>}
        {run && <div style={{ minWidth: 0, overflowX: 'auto' }}>
          {/* [2026-12-15 10:10 AM khanhtd] PHASE-044 — SC-UI-4 (R-VF-2): DataGrid của ui-kit thay bảng HTML thô; data-field giữ trong ô để focusFirst vẫn cuộn tới lỗi (đóng góp) */}
          <DataGrid<Row> rows={rows} rowKey={(r) => r.employeeId} storageKey="nhan-su-dot-thuong-dong" exportName="dot-thuong" footerLabel={false}
            note={<b>Cộng {tot.count ?? 0} người · thưởng {money(tot.gross ?? 0)} · thuế {money(tot.pit ?? 0)} · thực lĩnh {money(tot.net ?? 0)}</b>}
            columns={[
              { key: 'employeeCode', header: 'Mã NV', type: 'code' },
              { key: 'employeeName', header: 'Họ tên' },
              { key: 'amount', header: 'Số thưởng', title: 'Số thưởng (0 hoặc trống = không thưởng)', noSort: true, noFilter: true,
                render: (r) => {
                  const k = rows.indexOf(r);
                  const f = `lines[${k}].amount`;
                  const l = res.get(r.employeeId);
                  return <div data-field={f}>
                    {r.masked ? <span className="muted" title="Nhóm lương bảo mật">—</span>
                      : <input className={`input${bad(f)}`} inputMode="decimal" style={{ width: 130 }} disabled={!editable} value={r.amount} title="Số thưởng (đồng)"
                        onChange={(e) => setRows((s) => s.map((y, j) => (j === k ? { ...y, amount: e.target.value.replace(/[^\d.]/g, '') } : y)))} />}
                    {errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>}
                    {l?.warnings?.length ? <div className="muted">{l.warnings.map((w) => w.title).join('; ')}</div> : null}
                  </div>;
                } },
              { key: 'assessable', header: 'TNTT tháng', title: 'Thu nhập tính thuế cả tháng (lương + các đợt)', type: 'money', value: (r) => res.get(r.employeeId)?.result?.monthTax?.assessable ?? null },
              { key: 'monthPit', header: 'Thuế tháng', title: 'Thuế cả tháng', type: 'money', value: (r) => res.get(r.employeeId)?.result?.monthTax?.pit ?? null },
              { key: 'withheld', header: 'Đã khấu trừ', title: 'Đã khấu trừ ở bảng lương / đợt khác cùng tháng', type: 'money', value: (r) => res.get(r.employeeId)?.result?.monthTax?.withheldBefore ?? null },
              { key: 'pit', header: 'Thuế', title: 'Thuế khấu trừ ở đợt này', type: 'money', value: (r) => res.get(r.employeeId)?.result?.pit ?? null },
              { key: 'net', header: 'Thực lĩnh', type: 'money', value: (r) => res.get(r.employeeId)?.result?.net ?? null },
            ]} />
        </div>}
        {needReasonBox && <div data-field="reason"><Field label="Lý do (trả lại, bỏ ghi sổ, huỷ)" hint={H_LY_DO}>
          <input className={`input${bad('reason')}`} value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do" />
        </Field>{errs.reason && <div className="o-loi-chu" role="alert">{errs.reason}</div>}</div>}
      </div>
    </Modal>
  );
}
