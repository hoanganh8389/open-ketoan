/**
 * Form phiếu trích trước NSU10 (PHASE-044 B8, §10.2 bước 3): trích lương tháng 13 / thưởng Tết một kỳ × chi nhánh, ghi sổ ngay
 * (Nợ chi phí lương / Có 335 theo lý do). Lương 13 gợi ý Σ lương cơ bản cuối kỳ / 12; người lập sửa được.
 */
// [2026-12-11 04:20 PM khanhtd] PHASE-044 — B8 (S044-10): form lập phiếu trích trước (đóng góp)
import { useState } from 'react';
import { ErrorBox, Field, Modal, errorText, useApi, useQueryClient } from '@ketoan/ui-kit';
import { BONUS_KIND, M, fieldErrors, focusFirst, money, type Accrual, type DanhMuc } from '../lib';

export function TrichTruocForm({ dm, onClose, onDone }: { dm: DanhMuc | undefined; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [v, setV] = useState({ period: (dm?.today ?? '').slice(0, 7), branchCode: dm?.branches[0]?.code ?? '', bonusKind: '13th' as '13th' | 'tet', amount: '', basis: '', reasonCode: '' });
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v, val: string) => setV((s) => ({ ...s, [k]: val }));
  const msg = (f: string) => (errs[f] ? <div className="field-error" role="alert">{errs[f]}</div> : null);
  const bad = (f: string) => (errs[f] ? ' is-invalid' : '');

  async function suggest() {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.period) || !v.branchCode) { const e = { period: 'Chọn kỳ và chi nhánh trước' }; setErrs(e); focusFirst(e); return; }
    try {
      const g = await api.get<{ count: number; suggested13th: number }>(`${M}/trich-truoc/goi-y`, { period: v.period, branchCode: v.branchCode });
      setV((s) => ({ ...s, amount: String(g.suggested13th), basis: s.basis || `Σ lương cơ bản ${g.count} người / 12` }));
      setHint(`${g.count} người có hợp đồng cuối kỳ — gợi ý ${money(g.suggested13th)} đ`);
    } catch (e) { setError(errorText(e)); }
  }
  async function save() {
    const e: Record<string, string> = {};
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.period)) e.period = 'Chọn kỳ trích';
    if (!v.branchCode) e.branchCode = 'Chọn chi nhánh';
    if (!(Number(v.amount) > 0)) e.amount = 'Số trích phải lớn hơn 0';
    setErrs(e); setError(null);
    if (Object.keys(e).length) { focusFirst(e); return; }
    if (!window.confirm(`Ghi sổ trích trước ${BONUS_KIND[v.bonusKind]} ${money(Number(v.amount))} đ kỳ ${v.period}?`)) return;
    setBusy(true);
    try {
      const a = await api.post<Accrual>(`${M}/trich-truoc`, {
        period: v.period, branchCode: v.branchCode, bonusKind: v.bonusKind, amount: Number(v.amount), basis: v.basis.trim(), reasonCode: v.reasonCode.trim() || undefined,
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'trich-truoc'] });
      onDone(`Đã ghi sổ trích trước ${a.docNo}`);
      onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setError(errorText(err)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  return (
    <Modal title="Trích trước lương tháng 13 / thưởng Tết" onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Ghi sổ ngay: Nợ chi phí lương / Có 335 theo lý do">Ghi sổ phiếu trích</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error} />
        <div className="muted" role="note">Mỗi kỳ × chi nhánh × loại một phiếu. Ghi sổ đợt thưởng của năm đó thì hoàn nhập toàn bộ số đã trích (335 về 0); sau đó không trích thêm cho năm đó.</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="bonusKind"><Field label="Loại">
            <select className="input" value={v.bonusKind} onChange={(e) => set('bonusKind', e.target.value)} title="Loại khoản trích">
              <option value="13th">{BONUS_KIND['13th']}</option><option value="tet">{BONUS_KIND.tet}</option>
            </select>
          </Field></div>
          <div data-field="period"><Field label="Kỳ trích (bắt buộc)"><input className={`input${bad('period')}`} type="month" value={v.period} onChange={(e) => set('period', e.target.value)} title="Kỳ trích" /></Field>{msg('period')}</div>
          <div data-field="branchCode"><Field label="Chi nhánh (bắt buộc)">
            <select className={`input${bad('branchCode')}`} value={v.branchCode} onChange={(e) => set('branchCode', e.target.value)} title="Chi nhánh">
              <option value="">— Chọn chi nhánh —</option>
              {(dm?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </Field>{msg('branchCode')}</div>
          <div data-field="amount"><Field label="Số trích (đồng, bắt buộc)" hint={hint ?? 'Lương 13: bấm Gợi ý'}>
            <div style={{ display: 'flex', gap: 6 }}>
              <input className={`input${bad('amount')}`} inputMode="decimal" value={v.amount} onChange={(e) => set('amount', e.target.value.replace(/[^\d.]/g, ''))} title="Số trích kỳ này" />
              {v.bonusKind === '13th' && <button type="button" className="btn btn-sm" onClick={suggest} title="Σ lương cơ bản hợp đồng còn hiệu lực cuối kỳ / 12">Gợi ý</button>}
            </div>
          </Field>{msg('amount')}</div>
          <div style={{ gridColumn: 'span 2' }}><Field label="Cách tính / căn cứ"><input className="input" value={v.basis} onChange={(e) => set('basis', e.target.value)} title="Ghi cách tính" /></Field></div>
          <div data-field="reasonCode" style={{ gridColumn: 'span 2' }}><Field label="Lý do (loại journal)" hint="Trống = lý do trích trước ở Cài đặt nhân sự – lương (NSU09)">
            <input className={`input${bad('reasonCode')}`} value={v.reasonCode} onChange={(e) => set('reasonCode', e.target.value)} title="Mã lý do Nợ chi phí / Có 335" />
          </Field>{msg('reasonCode')}</div>
        </div>
      </div>
    </Modal>
  );
}
