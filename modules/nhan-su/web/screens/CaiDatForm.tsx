/**
 * NSU09 Cài đặt nhân sự – lương (PHASE-044 B4–B5): số cấp duyệt bảng lương, cơ quan nhận khoản phải nộp, lý do khoản trừ lương, lý do chi / nộp.
 * Đọc GET /api/v1/m/nhan-su/cai-dat; ghi từng khoá qua đường cấu hình chung PUT /api/v1/settings/values/:key (quyền settings:write, có lịch sử).
 * Module không viết số tài khoản: lý do (mang cặp Nợ / Có) khai ở Lý do – tài khoản (ACC18); cơ quan nhận phải có sẵn ở danh mục đối tượng.
 */
// [2026-12-11 04:50 PM khanhtd] PHASE-044 — B4–B5: màn cài đặt nhân sự – lương (đóng góp)
// [2026-12-12 07:10 PM khanhtd] PHASE-044 — B7: ô hạn dùng phép tồn (MM-DD) (đóng góp)
import { useEffect, useState } from 'react';
import { ErrorBox, Field, PageHeader, errorText, useApi, useCan, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { M, SETTING_GROUPS, type Settings } from '../lib';

const asText = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export function CaiDatForm() {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['nhan-su', 'cai-dat'], queryFn: () => api.get<Settings>(`${M}/cai-dat`) });
  const [vals, setVals] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  useEffect(() => {
    if (q.data) setVals(Object.fromEntries(Object.entries(q.data).map(([k, v]) => [k, asText(v.value)])));
  }, [q.data]);
  const writable = can('settings:write');

  /** Báo trước: số cấp duyệt chỉ 1 hoặc 2; mã chỉ gồm chữ, số, - _ . (khớp khuôn mã của danh mục). */
  function precheck() {
    const e: Record<string, string> = {};
    if (!['1', '2'].includes(vals.approvalLevels ?? '1')) e.approvalLevels = 'Chỉ chọn 1 hoặc 2 cấp';
    for (const g of SETTING_GROUPS) for (const it of g.items) {
      const v = (vals[it.name] ?? '').trim();
      if (it.kind === 'mmdd') { if (v && !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v)) e[it.name] = 'Dạng MM-DD, ví dụ 03-31'; continue; }
      if (it.kind !== 'levels' && v && !/^[A-Za-z0-9._-]{1,64}$/.test(v)) e[it.name] = 'Mã chỉ gồm chữ, số, dấu chấm, gạch nối, gạch dưới';
    }
    return e;
  }
  async function save() {
    if (!q.data) return;
    const pre = precheck();
    setErrs(pre); setError(null); setNotice(null);
    if (Object.keys(pre).length) return;
    const changed = Object.entries(q.data).filter(([name, v]) => (vals[name] ?? '').trim() !== asText(v.value));
    if (!changed.length) { setNotice('Không có gì thay đổi'); return; }
    setBusy(true);
    let done = 0;
    try {
      for (const [name, v] of changed) {
        const raw = (vals[name] ?? '').trim();
        const value = name === 'approvalLevels' ? Number(raw || 1) : raw;
        try {
          await api.put(`/api/v1/settings/values/${v.key}`, { value, ...(reason.trim() ? { reason: reason.trim() } : {}) });
          done++;
        } catch (e) {
          setErrs({ [name]: errorText(e) });
          throw e;
        }
      }
      setNotice(`Đã lưu ${done} cài đặt`);
    } catch (e) {
      setError(`${done ? `Đã lưu ${done} cài đặt; ` : ''}${errorText(e)}`);
    } finally {
      setBusy(false);
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'cai-dat'] });
    }
  }

  return (
    <div>
      <PageHeader title="Cài đặt nhân sự – lương" code="NSU09"
        subtitle="Số cấp duyệt bảng lương, cơ quan nhận BH / KPCĐ / thuế, lý do khoản trừ và lý do chi / nộp. Lý do (cặp tài khoản Nợ / Có) khai ở Lý do – tài khoản; module không tự đặt tài khoản." />
      <ErrorBox error={q.error ? errorText(q.error) : error} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {!writable && <div className="alert alert-warn" role="note">Bạn chỉ xem được: ghi cài đặt cần quyền settings:write (chủ đơn vị, kế toán trưởng).</div>}
      {q.data && SETTING_GROUPS.map((g) => (
        <div className="card" key={g.title} style={{ marginBottom: 12 }}>
          <h3 style={{ marginTop: 0 }}>{g.title}</h3>
          <div className="muted" style={{ marginBottom: 8 }}>{g.note}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
            {g.items.map((it) => (
              <div key={it.name} data-field={it.name}>
                <Field label={it.label}>
                  {it.kind === 'levels'
                    ? <select className={`input${errs[it.name] ? ' is-invalid' : ''}`} value={vals[it.name] || '1'} disabled={!writable}
                        onChange={(e) => setVals((v) => ({ ...v, [it.name]: e.target.value }))} title={it.hint}>
                        <option value="1">1 cấp</option><option value="2">2 cấp</option>
                      </select>
                    : <input className={`input${errs[it.name] ? ' is-invalid' : ''}`} value={vals[it.name] ?? ''} disabled={!writable} placeholder={it.kind === 'reason' ? 'Mã lý do' : it.kind === 'mmdd' ? '03-31' : 'Mã đối tượng'}
                        onChange={(e) => setVals((v) => ({ ...v, [it.name]: e.target.value }))} title={it.hint} />}
                </Field>
                <div className="muted">{it.hint}</div>
                {errs[it.name] && <div className="field-error" role="alert">{errs[it.name]}</div>}
              </div>
            ))}
          </div>
        </div>
      ))}
      {q.data && writable && <div className="card">
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
          <div style={{ flex: 1, maxWidth: 480 }}><Field label="Lý do đổi (ghi vào lịch sử cấu hình)">
            <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do đổi cài đặt — bắt buộc khi đổi khoá ảnh hưởng sổ có hiệu lực lùi" />
          </Field></div>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lưu các khoá đã đổi (mỗi khoá một phiên bản mới, giữ lịch sử)">Lưu cài đặt</button>
        </div>
      </div>}
    </div>
  );
}
