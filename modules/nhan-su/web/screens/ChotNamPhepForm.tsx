/**
 * Form chốt phép năm NSU08 (PHASE-044 B7, §9.2 bước 2 và 7 bản mô tả): chốt năm cho một chi nhánh — số dư phép cuối năm chuyển thành phép tồn
 * năm sau, hết hạn theo cài đặt (mặc định hết quý I). Mở lại chốt năm (lý do) khi phép tồn chưa được dùng.
 */
// [2026-12-12 06:45 PM khanhtd] PHASE-044 — B7: form chốt / mở lại phép năm (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useQueryClient } from '@ketoan/ui-kit';
import { M, fieldErrors, focusFirst, type DanhMuc } from '../lib';

type Carried = { employeeCode: string; employeeName: string; remaining: number; carried: number; expiresOn: string };

export function ChotNamPhepForm({ year, dm, onClose, onDone }: { year: number; dm: DanhMuc | undefined; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [v, setV] = useState({ year: String(year), branchCode: dm?.branches[0]?.code ?? '', reason: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Carried[] | null>(null);
  const set = (k: keyof typeof v, val: string) => setV((s) => ({ ...s, [k]: val }));

  async function go(verb: 'chot-nam' | 'mo-lai-nam') {
    const e: Record<string, string> = {};
    if (!/^\d{4}$/.test(v.year)) e.year = 'Năm dạng YYYY';
    if (!v.branchCode) e.branchCode = 'Chọn chi nhánh';
    if (verb === 'mo-lai-nam' && v.reason.trim().length < 3) e.reason = 'Nhập lý do mở lại';
    setErrs(e); setError(null);
    if (Object.keys(e).length) { focusFirst(e); return; }
    setBusy(true);
    try {
      const r = await api.post<{ items?: Carried[]; expiresOn?: string; cancelled?: number }>(`${M}/phep-nam/${verb}`, {
        year: Number(v.year), branchCode: v.branchCode, ...(verb === 'mo-lai-nam' ? { reason: v.reason.trim() } : {}),
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      if (verb === 'chot-nam') {
        setResult(r.items ?? []);
        onDone(`Đã chốt phép năm ${v.year} chi nhánh ${v.branchCode}: phép tồn chuyển sang ${Number(v.year) + 1}, hết hạn ${r.expiresOn}`);
      } else { onDone(`Đã mở lại chốt phép năm ${v.year} chi nhánh ${v.branchCode} (huỷ ${r.cancelled} dòng phép tồn)`); onClose(); }
    } catch (err) {
      const fe = fieldErrors(err);
      setError(errorText(err)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  const box = (f: string) => errs[f] && <div className="field-error" role="alert">{errs[f]}</div>;
  return (
    <Modal title="Chốt phép năm" onClose={onClose} footer={<>
      {!result && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => go('chot-nam')} title="Chuyển số dư cuối năm thành phép tồn năm sau (cần bảng công tháng 12 đã chốt, không còn phiếu chờ duyệt)">Chốt năm</button>}
      {!result && <button type="button" className="btn" disabled={busy} onClick={() => go('mo-lai-nam')} title="Huỷ phép tồn đã chuyển (khi chưa dùng)">Mở lại chốt năm</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="year"><Field label="Năm phép">
            <input className={`input${errs.year ? ' is-invalid' : ''}`} inputMode="numeric" value={v.year} disabled={!!result} onChange={(e) => set('year', e.target.value.replace(/\D/g, '').slice(0, 4))} title="Năm cần chốt" />
          </Field>{box('year')}</div>
          <div data-field="branchCode"><Field label="Chi nhánh">
            <select className={`input${errs.branchCode ? ' is-invalid' : ''}`} value={v.branchCode} disabled={!!result} onChange={(e) => set('branchCode', e.target.value)} title="Chi nhánh cần chốt">
              {(dm?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </Field>{box('branchCode')}</div>
        </div>
        {!result && <div data-field="reason"><Field label="Lý do (khi mở lại)">
          <input className={`input${errs.reason ? ' is-invalid' : ''}`} value={v.reason} onChange={(e) => set('reason', e.target.value)} title="Bắt buộc khi mở lại chốt năm" />
        </Field>{box('reason')}</div>}
        {/* [2026-12-15 10:10 AM khanhtd] PHASE-044 — SC-UI-4 (R-VF-2): DataGrid của ui-kit thay bảng HTML thô (đóng góp) */}
        {result && <DataGrid<Carried> rows={result} rowKey={(x) => x.employeeCode} storageKey="nhan-su-chot-nam-phep" exportName="chot-nam-phep" footerLabel={false}
          columns={[
            { key: 'employeeCode', header: 'Mã NV', type: 'code' },
            { key: 'employeeName', header: 'Họ tên' },
            { key: 'remaining', header: 'Số dư cuối năm', type: 'qty' },
            { key: 'carried', header: 'Chuyển sang năm sau', type: 'qty' },
            { key: 'expiresOn', header: 'Hết hạn', value: (x) => (x.carried ? x.expiresOn : '') },
          ]} />}
        <div className="muted">Phép tồn dùng trước khi nghỉ trong hạn; quá hạn chưa dùng thì mất. Thanh toán phép chưa nghỉ làm ở bảng lương / quyết toán nghỉ việc (B8, B10 — chưa làm).</div>
      </div>
    </Modal>
  );
}
