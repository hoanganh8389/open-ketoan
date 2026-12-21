/**
 * NSU17 — Đối chiếu thông báo C12-TS của cơ quan BHXH (PHASE-044 G11, NT-NS-005).
 * Nhập số phải đóng phát sinh trong kỳ từng quỹ trên C12-TS của đơn vị × kỳ; màn so với số trích trên bảng lương (tổng phải nộp ở thẻ Phải nộp).
 * Còn lệch chưa chấp nhận thì không nộp BH được (NS_C12_MISMATCH). Kế toán trưởng / chủ đơn vị ghi lý do chấp nhận lệch; sửa số sau đó thì phải
 * chấp nhận lại. Số dư sổ theo tài khoản người xem nhập (vd 33831, 3384, 3386) chỉ để tham khảo cạnh số còn phải nộp cuối kỳ trên C12.
 */
// [2026-12-17 02:45 PM khanhtd] PHASE-044 — G11 / NT-NS-005: form nhập C12-TS, đối chiếu từng quỹ, chấp nhận lệch (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useEffect, useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useCan, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { C12_STATUS, M, P, fieldErrors, focusFirst, money, type C12Fund, type C12View } from '../lib';

const FUND_LABEL = { bhxh: 'BHXH (gồm TNLĐ-BNN)', bhyt: 'BHYT', bhtn: 'BHTN' } as const;
type Key = 'bhxh' | 'bhyt' | 'bhtn' | 'closingDue';

const GIAI_THICH: Record<Key | 'note' | 'reason' | 'accounts', string[]> = {
  bhxh: ['Số phải đóng phát sinh trong kỳ của quỹ BHXH trên thông báo C12-TS (phần doanh nghiệp + người lao động, gồm quỹ TNLĐ-BNN).'],
  bhyt: ['Số phải đóng phát sinh trong kỳ của quỹ BHYT trên C12-TS (doanh nghiệp + người lao động).'],
  bhtn: ['Số phải đóng phát sinh trong kỳ của quỹ BHTN trên C12-TS (doanh nghiệp + người lao động).'],
  closingDue: ['Không bắt buộc. Số còn phải nộp cuối kỳ trên C12-TS — để so với số dư sổ, không chặn.'],
  note: ['Ghi chú (vd số thông báo, ngày nhận).'],
  reason: ['Lý do chấp nhận số lệch (vd C12 đã tính người tăng tháng sau, truy đóng). Có lý do thì nộp BH theo số trên bảng lương.', 'Sửa số C12 sau khi chấp nhận thì phải chấp nhận lại.'],
  accounts: ['Không bắt buộc. Số tài khoản phải nộp BH để xem số dư sổ theo các chi nhánh của đơn vị tới cuối kỳ, cách nhau dấu phẩy (vd 33831,3384,3386).'],
};
const hint = (k: keyof typeof GIAI_THICH) => GIAI_THICH[k].join('\n');

/** Kiểm trước khi gửi — trùng luật máy chủ (checkC12Amounts). */
export function checkC12Form(v: Record<Key, string>): Record<string, string> {
  const e: Record<string, string> = {};
  for (const k of ['bhxh', 'bhyt', 'bhtn', 'closingDue'] as const) {
    const s = v[k].trim();
    if (!s) { if (k !== 'closingDue') e[k] = `Nhập số ${k.toUpperCase()} phải đóng trên C12-TS`; continue; }
    if (!/^\d+(\.\d{1,2})?$/.test(s)) e[k] = k === 'closingDue' ? 'Số còn phải nộp cuối kỳ không âm, tối đa 2 số lẻ' : `Số ${k.toUpperCase()} không âm, tối đa 2 số lẻ`;
  }
  return e;
}

export function C12Form({ unitId, unitCode, period, onClose, onDone }: { unitId: string; unitCode: string; period: string; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const [accounts, setAccounts] = useState('');
  const [shown, setShown] = useState('');
  const q = useQuery({ queryKey: ['nhan-su', 'c12', unitId, period, shown], queryFn: () => api.get<C12View>(`${M}/c12`, { unitId, period, accounts: shown || undefined }) });
  const [v, setV] = useState<Record<Key, string>>({ bhxh: '', bhyt: '', bhtn: '', closingDue: '' });
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const d = q.data;
  useEffect(() => {
    const n = d?.notice;
    if (!n) return;
    setV({ bhxh: String(n.bhxh), bhyt: String(n.bhyt), bhtn: String(n.bhtn), closingDue: n.closingDue === null ? '' : String(n.closingDue) });
    setNote(n.note);
  }, [d?.notice?.rowVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  async function run(fn: () => Promise<C12View>, msg: (r: C12View) => string) {
    setBusy(true); setError(null);
    try {
      const r = await fn();
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(msg(r));
    } catch (e) { const fe = fieldErrors(e); setErrs(fe); focusFirst(fe); setError(errorText(e)); } finally { setBusy(false); }
  }
  function save() {
    const pre = checkC12Form(v);
    setErrs(pre);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    void run(() => api.put<C12View>(`${M}/c12`, {
      unitId, period, bhxh: Number(v.bhxh), bhyt: Number(v.bhyt), bhtn: Number(v.bhtn), closingDue: v.closingDue.trim() ? Number(v.closingDue) : null,
      ...(note.trim() ? { note: note.trim() } : {}), ...(d?.notice ? { rowVersion: d.notice.rowVersion } : {}),
    }), (r) => `C12-TS đơn vị ${unitCode} kỳ ${period}: ${C12_STATUS[r.status].label.toLowerCase()}`);
  }
  function accept() {
    if (!reason.trim()) { setErrs({ reason: 'Ghi lý do chấp nhận lệch' }); focusFirst({ reason: 'x' }); return; }
    void run(() => api.post<C12View>(`${M}/c12/chap-nhan`, { unitId, period, reason: reason.trim(), rowVersion: d!.notice!.rowVersion }),
      () => `Đã chấp nhận lệch C12-TS đơn vị ${unitCode} kỳ ${period} — nộp BH theo số trên bảng lương`);
  }
  const box = (f: string) => errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>;
  const writable = can(P.chiLap);
  const input = (k: Key, label: string) => (
    <div data-field={k}><Field label={label} hint={hint(k)}>
      <input className={`input${errs[k] ? ' o-loi' : ''}`} inputMode="decimal" value={v[k]} disabled={!writable} title={label}
        onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value.replace(/[^\d.]/g, '') }))} />
    </Field>{box(k)}</div>
  );

  return (
    <Modal wide title={`Đối chiếu C12-TS — đơn vị ${unitCode}, kỳ ${period}`} onClose={onClose} footer={<>
      {writable && <button type="button" className="btn btn-primary" disabled={busy || !d} onClick={save} title="Lưu số C12-TS và đối chiếu lại">Lưu số C12</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error ?? (q.error ? errorText(q.error) : null)} />
        {d && <div>Trạng thái <span className="badge" style={C12_STATUS[d.status].style}>{C12_STATUS[d.status].label}</span>
          {d.notice?.acceptedReason && <span className="muted"> · chấp nhận bởi {d.notice.acceptedBy}: {d.notice.acceptedReason}</span>}</div>}
        {d && d.notPosted.length > 0 && <div className="alert alert-warn" role="note">Chi nhánh {d.notPosted.join(', ')} chưa ghi sổ bảng lương kỳ {period} — số trích trên bảng lương chưa gồm các chi nhánh này.</div>}
        <DataGrid<C12Fund> gon rows={d?.funds ?? []} rowKey={(r) => r.kind} storageKey="nhan-su-c12" exportName={`c12-${unitCode}-${period}`}
          columns={[
            { key: 'kind', header: 'Quỹ', width: 170, value: (r) => FUND_LABEL[r.kind] },
            { key: 'payroll', header: 'Trích trên bảng lương', type: 'money', sum: true, width: 170 },
            { key: 'notice', header: 'Trên C12-TS', type: 'money', sum: true, width: 150, value: (r) => r.notice ?? '' },
            { key: 'diff', header: 'Chênh (C12 − bảng)', type: 'money', sum: true, bold: true, width: 160, value: (r) => r.diff ?? '' },
          ]} />
        <div className="form-grid">
          {input('bhxh', 'BHXH trên C12')}{input('bhyt', 'BHYT trên C12')}{input('bhtn', 'BHTN trên C12')}{input('closingDue', 'Còn phải nộp cuối kỳ (C12)')}
          <div data-field="note"><Field label="Ghi chú" hint={hint('note')}><input className="input" value={note} disabled={!writable} onChange={(e) => setNote(e.target.value)} title="Ghi chú" /></Field></div>
        </div>
        {d?.status === 'mismatch' && can(P.chiHuy) && <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }} data-field="reason">
          <div style={{ flex: 1 }}><Field label="Lý do chấp nhận lệch" hint={hint('reason')}>
            <input className={`input${errs.reason ? ' o-loi' : ''}`} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do chấp nhận lệch" />
          </Field>{box('reason')}</div>
          <button type="button" className="btn" disabled={busy} onClick={accept} title="Cho nộp BH theo số trên bảng lương dù C12-TS lệch">Chấp nhận lệch</button>
        </div>}
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}><Field label="Số dư sổ — tài khoản" hint={hint('accounts')}>
            <input className="input" value={accounts} onChange={(e) => setAccounts(e.target.value.replace(/[^\d,]/g, ''))} title="Tài khoản phải nộp BH, cách nhau dấu phẩy" />
          </Field></div>
          <button type="button" className="btn btn-sm" disabled={!/^\d{1,10}(,\d{1,10}){0,9}$/.test(accounts)} onClick={() => setShown(accounts)} title="Xem số dư sổ tới cuối kỳ">Xem số dư</button>
        </div>
        {d?.ledger && <div className="muted">
          Số dư Có tới cuối kỳ ({d.unit.branchCodes.join(', ')}): {d.ledger.map((x) => `${x.account}: ${money(x.balance)} đ`).join(' · ')} · tổng {money(d.ledgerTotal ?? 0)} đ
          {d.notice?.closingDue != null && <> · C12 còn phải nộp cuối kỳ {money(d.notice.closingDue)} đ</>}. Chỉ để tham khảo, không chặn.
        </div>}
      </div>
    </Modal>
  );
}
