/**
 * Form bảng chi cộng tác viên NSU19 (PHASE-044 G21, NT-NS-011): lập bảng (kỳ, chi nhánh, tiêu đề, căn cứ), nhập số chi trước thuế từng người,
 * tính khấu trừ (10% từ ngưỡng / 20% không cư trú / 0 khi có cam kết năm), gửi duyệt, duyệt, ghi sổ, bỏ ghi sổ, huỷ.
 * Màn báo trước điều biết chắc (thiếu tên, căn cứ, số âm); lỗi máy chủ tô đúng ô theo `lines[k].amount`.
 */
// [2026-12-18 12:12 PM khanhtd] PHASE-044 — G21 / NT-NS-011: form bảng chi cộng tác viên theo khuôn đợt thưởng (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
// [2026-12-21 08:29 PM khanhtd] PHASE-044 — G21 / NT-NS-011: người lập chọn lý do chi phí theo từng bảng (đóng góp)
import { useEffect, useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useCan, useKhoaQuyen, useQuery, useQueryClient, useT } from '@ketoan/ui-kit';
import { M, P, RUN_STATUS, TAX_METHOD, fieldErrors, focusFirst, money, type CtvRun, type DanhMuc, type TaxMethod } from '../lib';

const dong = (...s: string[]) => s.join('\n');
const H_KY = dong('Tháng chi tiền. Không đổi được sau khi lập.', 'Phiếu kế toán của bảng lấy ngày cuối tháng này; bảng kê TNCN, tờ khai 05/KK tính theo tháng này.');
const H_CN = dong('Chi nhánh của bảng: danh sách lấy hồ sơ cộng tác viên đang dùng của chi nhánh này; phiếu kế toán ghi cho chi nhánh này.', 'Chi nhánh chưa có hồ sơ cộng tác viên thì không lập được bảng — lập hồ sơ ở NSU02, chọn Loại hồ sơ = Cộng tác viên.');
const H_TEN = dong('Tên hiển thị của bảng, vd "Chi cộng tác viên tháng 01/2027".', 'Tên in vào diễn giải phiếu kế toán của từng người.');
const H_CAN_CU = dong('Bắt buộc: số hợp đồng dịch vụ / khoán việc, biên bản nghiệm thu … để người duyệt đối chiếu.');
const H_GHI_CHU = 'Ghi chú nội bộ của bảng; không ảnh hưởng số tính.';
const H_SUA = 'Sửa khi bảng còn nháp, rồi bấm Tính lại để lưu.';
const H_LY_DO = dong(
  'Bắt buộc khi Trả lại, Bỏ ghi sổ hoặc Huỷ bảng; lý do hiện ở đầu bảng.',
  'Bỏ ghi sổ đảo mọi phiếu của bảng, bảng về nháp. Đã có phiếu chi / nộp thuế thì huỷ ở NSU05 trước.',
  'Quý đã ghi nhận nộp tờ khai 05/KK-TNCN thì bảng có kỳ chi trong quý không bỏ ghi sổ được.',
);

type Head = { title: string; basis: string; reasonCode: string; note: string };
type Row = { employeeId: string; employeeCode: string; employeeName: string; amount: string; masked: boolean };

/** Lập bảng chi mới. */
export function ChiCtvLapForm({ dm, onClose, onCreated }: { dm: DanhMuc | undefined; onClose: () => void; onCreated: (r: CtvRun) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const { t } = useT();
  const period0 = (dm?.today ?? '').slice(0, 7);
  const [v, setV] = useState({ period: period0, branchCode: dm?.branches[0]?.code ?? '', title: period0 ? `Chi cộng tác viên tháng ${period0.slice(5)}/${period0.slice(0, 4)}` : '', basis: '', reasonCode: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v, val: string) => setV((s) => ({ ...s, [k]: val }));
  const msg = (f: string) => (errs[f] ? <div className="o-loi-chu" role="alert">{errs[f]}</div> : null);
  const bad = (f: string) => (errs[f] ? ' o-loi' : '');

  async function save() {
    const e: Record<string, string> = {};
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.period)) e.period = 'Chọn kỳ chi';
    if (!v.branchCode) e.branchCode = 'Chọn chi nhánh';
    if (!v.title.trim()) e.title = 'Nhập tên bảng chi';
    if (!v.basis.trim()) e.basis = 'Nhập căn cứ: hợp đồng dịch vụ / biên bản nghiệm thu số …';
    setErrs(e); setError(null);
    if (Object.keys(e).length) { focusFirst(e); return; }
    setBusy(true);
    try {
      const r = await api.post<CtvRun>(`${M}/chi-ctv`, { period: v.period, branchCode: v.branchCode, title: v.title.trim(), basis: v.basis.trim(), reasonCode: v.reasonCode.trim(), note: v.note.trim() });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'chi-ctv'] });
      onCreated(r);
    } catch (err) {
      const fe = fieldErrors(err);
      setError(errorText(err)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  return (
    <Modal wide title="Lập bảng chi cộng tác viên" onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lập bảng nháp, rồi nhập số chi từng người">Lập bảng</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={error} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="period"><Field label="Kỳ chi (bắt buộc)" hint={H_KY}>
            <input className={`input${bad('period')}`} type="month" value={v.period} onChange={(e) => set('period', e.target.value)} title="Tháng chi" />
          </Field>{msg('period')}</div>
          <div data-field="branchCode"><Field label="Chi nhánh (bắt buộc)" hint={H_CN}>
            <select className={`input${bad('branchCode')}`} value={v.branchCode} onChange={(e) => set('branchCode', e.target.value)} title="Chi nhánh">
              <option value="">— Chọn chi nhánh —</option>
              {(dm?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </Field>{msg('branchCode')}</div>
          <div data-field="title"><Field label="Tên bảng chi (bắt buộc)" hint={H_TEN}>
            <input className={`input${bad('title')}`} value={v.title} onChange={(e) => set('title', e.target.value)} title="Tên bảng chi" />
          </Field>{msg('title')}</div>
          <div data-field="basis" style={{ gridColumn: 'span 3' }}><Field label="Căn cứ (bắt buộc)" hint={H_CAN_CU}>
            <input className={`input${bad('basis')}`} value={v.basis} onChange={(e) => set('basis', e.target.value)} title="Hợp đồng dịch vụ / biên bản nghiệm thu" />
          </Field>{msg('basis')}</div>
          <div data-field="reasonCode"><Field label={t('nhan-su:ctv.reason')} hint={t('nhan-su:ctv.reason_hint')}>
            <input className={`input${bad('reasonCode')}`} value={v.reasonCode} maxLength={64} onChange={(e) => set('reasonCode', e.target.value)} />
          </Field>{msg('reasonCode')}</div>
          <div style={{ gridColumn: 'span 2' }}><Field label="Ghi chú" hint={H_GHI_CHU}><input className="input" value={v.note} onChange={(e) => set('note', e.target.value)} title="Ghi chú" /></Field></div>
        </div>
      </div>
    </Modal>
  );
}

/** Xem / sửa một bảng chi. */
export function ChiCtvForm({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: (msg: string) => void }) {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const { t } = useT();
  const q = useQuery({ queryKey: ['nhan-su', 'chi-ctv', 'mot', id], queryFn: () => api.get<CtvRun>(`${M}/chi-ctv/${id}`) });
  const run = q.data;
  const [head, setHead] = useState<Head | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!run) return;
    setHead({ title: run.title ?? '', basis: run.basis ?? '', reasonCode: run.reasonCode ?? '', note: run.note });
    // Thứ tự dòng = thứ tự máy chủ (mã nhân viên) để lỗi lines[k] trỏ đúng dòng
    const byId = new Map(run.lines.map((l) => [l.employeeId, l]));
    const cand = new Map(run.candidates.map((c) => [c.employeeId, c]));
    const ids = [...run.order, ...run.lines.map((l) => l.employeeId).filter((x) => !run.order.includes(x))];
    setRows(ids.map((eid) => {
      const l = byId.get(eid);
      const c = cand.get(eid);
      return { employeeId: eid, employeeCode: l?.employeeCode ?? c?.employeeCode ?? '', employeeName: l?.employeeName ?? c?.employeeName ?? '',
        amount: l?.inputs ? String(l.inputs.amount) : '', masked: Boolean(l?.masked) };
    }));
    setErrs({}); setError(null);
  }, [run]);

  const draft = run?.status === 'draft';
  const editable = draft && can(P.blLap);
  const st = run?.status;
  const canDuyet = can(P.blDuyet);
  const res = new Map((run?.lines ?? []).map((l) => [l.employeeId, l]));
  const tot = (run?.totals ?? {}) as Record<string, number>;

  async function recompute() {
    if (!run || !head) return;
    const e: Record<string, string> = {};
    if (!head.title.trim()) e.title = 'Nhập tên bảng chi';
    if (!head.basis.trim()) e.basis = 'Nhập căn cứ';
    rows.forEach((r, k) => { if (!r.masked && r.amount !== '' && !(Number(r.amount) >= 0)) e[`lines[${k}].amount`] = 'Số chi không âm'; });
    setErrs(e); setError(null);
    if (Object.keys(e).length) { focusFirst(e); return; }
    setBusy(true);
    try {
      await api.post<CtvRun>(`${M}/chi-ctv/${run.id}/tinh`, {
        version: run.version, title: head.title.trim(), basis: head.basis.trim(), reasonCode: head.reasonCode.trim(), note: head.note.trim(),
        lines: rows.filter((r) => !r.masked && r.amount !== '').map((r) => ({ employeeId: r.employeeId, amount: Number(r.amount) })),
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'chi-ctv'] });
      onChanged(`Đã tính lại bảng chi "${head.title.trim()}"`);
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
      await api.post<CtvRun>(`${M}/chi-ctv/${run.id}/${verb}`, { version: run.version, ...(needReason ? { reason: reason.trim() } : {}) });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'chi-ctv'] });
      setReason('');
      onChanged(`${done} bảng chi "${run.title}"`);
      if (verb === 'huy') onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setError(errorText(err)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  const needReasonBox = (draft && can(P.blLap)) || ((st === 'submitted' || st === 'approved') && canDuyet) || (st === 'posted' && can(P.blBoDuyet));
  const bad = (f: string) => (errs[f] ? ' o-loi' : '');
  const title = run ? `Chi cộng tác viên: ${run.title} — ${run.period} · ${run.branchCode} · ${RUN_STATUS[run.status]}` : 'Bảng chi cộng tác viên';

  return (
    <Modal wide title={title} onClose={onClose} footer={<>
      {editable && <button type="button" className="btn btn-primary" disabled={busy || !run} onClick={recompute} title="Lưu số chi và tính thuế khấu trừ của lần chi này">Tính lại</button>}
      {editable && <button type="button" className="btn" disabled={busy} title="Gửi duyệt: khoá bảng"
        onClick={() => step('gui-duyet', 'Đã gửi duyệt', 'Gửi duyệt? Bảng bị khoá; muốn sửa phải nhờ người duyệt trả lại.')}>Gửi duyệt</button>}
      {st === 'submitted' && canDuyet && <button type="button" className="btn btn-primary" disabled={busy} title="Duyệt (người tính và người gửi duyệt không được duyệt)"
        onClick={() => step('duyet', 'Đã duyệt')}>{run?.approvalLevels === 2 && !run.approved1By ? 'Duyệt cấp 1' : 'Duyệt'}</button>}
      {(st === 'submitted' || st === 'approved') && canDuyet && <button type="button" className="btn" disabled={busy} title="Trả về nháp (nhập lý do)" onClick={() => step('tra-lai', 'Đã trả lại')}>Trả lại</button>}
      {st === 'approved' && canDuyet && <button type="button" className="btn btn-primary" disabled={busy} title="Mỗi người một phiếu kế toán: chi phí Nợ 641 / 642 / Có 33411; thuế Nợ 33411 / Có 3335"
        onClick={() => step('ghi-so', 'Đã ghi sổ', 'Ghi sổ bảng chi? Bút toán vào sổ ngay.')}>Ghi sổ</button>}
      {st === 'posted' && <button type="button" className="btn" disabled={(busy) || !!khoa(P.blBoDuyet)} title={khoa(P.blBoDuyet) ?? "Đảo chứng từ của bảng, bảng về nháp — chỉ khi chưa chi / nộp"}
        onClick={() => step('bo-ghi-so', 'Đã bỏ ghi sổ', 'Bỏ ghi sổ? Bút toán của bảng bị đảo.')}>Bỏ ghi sổ</button>}
      {draft && <button type="button" className="btn" disabled={(busy) || !!khoa(P.blHuy)} title={khoa(P.blHuy) ?? "Huỷ bảng nháp (giữ lại, không xoá)"}
        onClick={() => step('huy', 'Đã huỷ', 'Huỷ bảng chi nháp?')}>Huỷ bảng</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={q.error ? errorText(q.error) : error} />
        {run && <div className="alert alert-warn" role="note">
          {draft ? 'Nháp — chưa duyệt, chưa ghi sổ.' : st === 'submitted' ? 'Chờ duyệt — bảng đã khoá.' : st === 'approved' ? 'Đã duyệt — chờ ghi sổ.'
            : st === 'posted' ? `Đã ghi sổ (${run.docNo ?? ''}) — chi tiền, nộp thuế ở NSU05.` : st === 'paid' ? 'Đã chi đủ.' : ''}{' '}
          Mỗi bảng là một lần chi: khấu trừ 10% trên toàn bộ số chi khi từ ngưỡng khấu trừ vãng lai của thư viện tham số pháp lý (5.000.000 đ/lần từ 01/07/2026) (người cư trú), 20% với người không cư trú, 0 khi có cam kết năm (NSU11). Không đóng bảo hiểm.
        </div>}
        {run?.status === 'cancelled' && <div className="alert" role="note">Đã huỷ{run.cancelledReason ? `: ${run.cancelledReason}` : ''}.</div>}
        {draft && run?.returnedReason && <div className="alert" role="note">Bị trả lại / bỏ ghi sổ: {run.returnedReason}</div>}
        {head && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="title"><Field label="Tên bảng chi" hint={`${H_TEN}\n${H_SUA}`}><input className={`input${bad('title')}`} disabled={!editable} value={head.title} onChange={(e) => setHead({ ...head, title: e.target.value })} title="Tên bảng chi" /></Field></div>
          <div data-field="basis" style={{ gridColumn: 'span 2' }}><Field label="Căn cứ" hint={`${H_CAN_CU}\n${H_SUA}`}><input className={`input${bad('basis')}`} disabled={!editable} value={head.basis} onChange={(e) => setHead({ ...head, basis: e.target.value })} title="Hợp đồng dịch vụ / biên bản nghiệm thu" /></Field></div>
          <div data-field="reasonCode"><Field label={t('nhan-su:ctv.reason')} hint={`${t('nhan-su:ctv.reason_hint')}\n${H_SUA}`}><input className={`input${bad('reasonCode')}`} disabled={!editable} value={head.reasonCode} maxLength={64} onChange={(e) => setHead({ ...head, reasonCode: e.target.value })} /></Field></div>
        </div>}
        {run && <div style={{ minWidth: 0, overflowX: 'auto' }}>
          <DataGrid<Row> rows={rows} rowKey={(r) => r.employeeId} storageKey="nhan-su-chi-ctv-dong" exportName="chi-cong-tac-vien" footerLabel={false}
            emptyText="Chi nhánh chưa có hồ sơ cộng tác viên đang dùng."
            note={<b>Cộng {tot.count ?? 0} người · chi {money(tot.gross ?? 0)} · thuế {money(tot.pit ?? 0)} · thực nhận {money(tot.net ?? 0)}</b>}
            columns={[
              { key: 'employeeCode', header: 'Mã', type: 'code' },
              { key: 'employeeName', header: 'Họ tên' },
              { key: 'amount', header: 'Số chi trước thuế', title: 'Số chi lần này (trống hoặc 0 = không chi)', noSort: true, noFilter: true,
                render: (r) => {
                  const k = rows.indexOf(r);
                  const f = `lines[${k}].amount`;
                  const l = res.get(r.employeeId);
                  return <div data-field={f}>
                    {r.masked ? <span className="muted" title="Nhóm lương bảo mật">—</span>
                      : <input className={`input${bad(f)}`} inputMode="decimal" style={{ width: 130 }} disabled={!editable} value={r.amount} title="Số chi trước thuế (đồng)"
                        onChange={(e) => setRows((s) => s.map((y, j) => (j === k ? { ...y, amount: e.target.value.replace(/[^\d.]/g, '') } : y)))} />}
                    {errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>}
                    {l?.warnings?.length ? <div className="muted">{l.warnings.map((w) => w.title).join('; ')}</div> : null}
                  </div>;
                } },
              { key: 'method', header: 'Cách khấu trừ', value: (r) => {
                const m = (res.get(r.employeeId)?.result as { taxMethod?: TaxMethod } | null | undefined)?.taxMethod;
                return m ? TAX_METHOD[m] : '';
              } },
              { key: 'pit', header: 'Thuế', title: 'Thuế TNCN khấu trừ ở lần chi này', type: 'money', value: (r) => res.get(r.employeeId)?.result?.pit ?? null },
              { key: 'net', header: 'Thực nhận', type: 'money', value: (r) => res.get(r.employeeId)?.result?.net ?? null },
            ]} />
        </div>}
        {needReasonBox && <div data-field="reason"><Field label="Lý do (trả lại, bỏ ghi sổ, huỷ)" hint={H_LY_DO}>
          <input className={`input${bad('reason')}`} value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do" />
        </Field>{errs.reason && <div className="o-loi-chu" role="alert">{errs.reason}</div>}</div>}
      </div>
    </Modal>
  );
}
