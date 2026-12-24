/**
 * NSU09 — Đợt trả lương (PHASE-044 G14, NT-NS-002): tối đa 4 đợt, mỗi đợt có ngày trả, tháng trả (cùng tháng của kỳ lương / tháng sau) và loại
 * (tạm ứng qua NSU15 / chi phần còn lại qua lệnh chi NSU16). Chỉ để nhắc hạn ở khối "Việc cần làm" và chuông, không tự chi. Lưu cả danh sách
 * một lần; số thứ tự đợt không trùng (NS_DT_SEQ_DUP), ngày 1–31 (NS_DT_DAY).
 */
// [2026-12-17 12:15 PM khanhtd] PHASE-044 — G14 / NT-NS-002: bảng sửa đợt trả lương ở NSU09 (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useEffect, useState } from 'react';
import { ErrorBox, Field, errorText, useApi, useCan, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { M, P, fieldErrors, type PayRound } from '../lib';

const GIAI_THICH = {
  label: ['Tên đợt hiện trên khối "Việc cần làm" và chuông, ví dụ "Tạm ứng lương cứng", "Chi lương, thưởng còn lại". Tối đa 100 ký tự.'],
  payDay: [
    'Ngày trong tháng phải trả, 1–31. Tháng không đủ ngày (vd ngày 30 của tháng 2) thì lấy ngày cuối tháng.',
    'Còn ≤ số ngày nhắc (nhóm "Nhắc hạn" ở trên) mà chưa trả xong thì nhắc; qua ngày này là quá hạn; chậm từ 15 ngày là phải trả lãi cho người lao động (BLLĐ Điều 97 khoản 4).',
  ],
  monthOffset: ['Cùng tháng: ngày trả nằm trong tháng của kỳ lương (kỳ 01 → tháng 01). Tháng sau: kỳ 01 trả trong tháng 02.'],
  kind: [
    'Tạm ứng: xong khi mọi nhân viên có hợp đồng trong kỳ đã có phiếu tạm ứng của kỳ (NSU15). Cách tính số tạm ứng không đổi.',
    'Chi lương: xong khi bảng lương tháng của mọi chi nhánh có nhân viên đã ở trạng thái "đã chi" (lệnh chi NSU16 đã chuyển đủ).',
  ],
};

const blank = (seq: number): PayRound => ({ seq, label: '', payDay: 15, monthOffset: 1, kind: 'salary' });

/** Khối "Đợt trả lương" trên NSU09 (quyền ghi nhan-su:setting-update). */
export function DotTraLuongPanel() {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['nhan-su', 'dot-tra-luong'], queryFn: () => api.get<{ items: PayRound[]; remindDays: number }>(`${M}/dot-tra-luong`) });
  const [rows, setRows] = useState<PayRound[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const writable = can(P.cdSua);
  useEffect(() => { if (q.data) setRows(q.data.items); }, [q.data]);
  const set = (k: number, patch: Partial<PayRound>) => setRows((r) => r.map((x, i) => (i === k ? { ...x, ...patch } : x)));

  function precheck() {
    const e: Record<string, string> = {};
    rows.forEach((r, k) => {
      if (!r.label.trim()) e[`rounds.${k}.label`] = 'Nhập tên đợt';
      if (!(Number.isInteger(r.payDay) && r.payDay >= 1 && r.payDay <= 31)) e[`rounds.${k}.payDay`] = 'Ngày 1–31';
    });
    return e;
  }
  async function save() {
    const pre = precheck();
    setErrs(pre); setError(null); setNotice(null);
    if (Object.keys(pre).length) return;
    setBusy(true);
    try {
      const r = await api.post<{ items: PayRound[] }>(`${M}/dot-tra-luong`, { rounds: rows.map((x, k) => ({ ...x, seq: k + 1, label: x.label.trim() })) });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      setNotice(r.items.length ? `Đã lưu ${r.items.length} đợt trả lương` : 'Đã bỏ hết đợt — không nhắc trả lương');
    } catch (e) {
      setError(errorText(e)); setErrs(fieldErrors(e));
    } finally { setBusy(false); }
  }
  const box = (f: string) => errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>;
  return (
    <div className="card card-body" style={{ marginBottom: 12 }}>
      <h3 style={{ marginTop: 0 }}>Đợt trả lương</h3>
      <div className="muted" style={{ marginBottom: 8 }}>
        Ngày trả lương của mỗi kỳ, để nhắc ở khối "Việc cần làm" và chuông — không tự chi. Ví dụ trả 2 lần: đợt 1 ngày 30 cùng tháng, tạm ứng lương cứng; đợt 2 ngày 15 tháng sau, chi lương và thưởng còn lại. Chưa khai đợt nào thì không nhắc trả lương.
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : error} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {rows.length === 0 && <div className="muted">Chưa khai đợt trả lương.</div>}
      {rows.map((r, k) => (
        <div key={k} style={{ display: 'grid', gridTemplateColumns: '60px minmax(0, 2fr) 110px 150px 200px auto', gap: '6px 12px', alignItems: 'end', marginBottom: 6 }}>
          <div className="muted">Đợt {k + 1}</div>
          <div data-field={`rounds.${k}.label`}><Field label="Tên đợt" hint={GIAI_THICH.label.join('\n')}>
            <input className={`input${errs[`rounds.${k}.label`] ? ' o-loi' : ''}`} value={r.label} disabled={!writable} title="Tên đợt" onChange={(e) => set(k, { label: e.target.value })} />
          </Field>{box(`rounds.${k}.label`)}</div>
          <div data-field={`rounds.${k}.payDay`}><Field label="Ngày trả" hint={GIAI_THICH.payDay.join('\n')}>
            <input className={`input${errs[`rounds.${k}.payDay`] ? ' o-loi' : ''}`} type="number" min={1} max={31} value={r.payDay} disabled={!writable} title="Ngày 1–31"
              onChange={(e) => set(k, { payDay: Number(e.target.value) })} />
          </Field>{box(`rounds.${k}.payDay`)}</div>
          <Field label="Tháng trả" hint={GIAI_THICH.monthOffset.join('\n')}>
            <select className="input" value={r.monthOffset} disabled={!writable} title="Cùng tháng của kỳ lương hay tháng sau" onChange={(e) => set(k, { monthOffset: Number(e.target.value) as 0 | 1 })}>
              <option value={0}>Cùng tháng của kỳ</option><option value={1}>Tháng sau</option>
            </select>
          </Field>
          <Field label="Loại đợt" hint={GIAI_THICH.kind.join('\n')}>
            <select className="input" value={r.kind} disabled={!writable} title="Tạm ứng (NSU15) hay chi phần còn lại (NSU16)" onChange={(e) => set(k, { kind: e.target.value as PayRound['kind'] })}>
              <option value="advance">Tạm ứng (NSU15)</option><option value="salary">Chi lương còn lại (NSU16)</option>
            </select>
          </Field>
          {writable && <button type="button" className="btn btn-sm" title="Bỏ đợt này" onClick={() => setRows((x) => x.filter((_, i) => i !== k))}>Bỏ</button>}
        </div>
      ))}
      {writable && (
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          {rows.length < 4 && <button type="button" className="btn btn-sm" onClick={() => setRows((x) => [...x, blank(x.length + 1)])} title="Thêm một đợt (tối đa 4)">+ Thêm đợt</button>}
          <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={save} title="Lưu cả danh sách đợt">Lưu đợt trả lương</button>
        </div>
      )}
    </div>
  );
}
