/**
 * NSU17 — Trợ cấp ốm đau, thai sản, dưỡng sức do BHXH chi trả qua doanh nghiệp (PHASE-044 G12, NT-NS-006).
 * Thêm / sửa một dòng trợ cấp của một người theo quyết định BHXH: trả cùng bảng lương tháng của kỳ trả (số còn phải chi cộng thêm),
 * ghi sổ cùng bảng lương đó (Nợ 3383 / Có 334 theo lý do khai ở NSU09). Bảng của kỳ đã ghi sổ thì không thêm / sửa được (bỏ ghi sổ trước).
 */
// [2026-12-17 03:06 PM khanhtd] PHASE-044 — G12 / NT-NS-006: form trợ cấp BHXH trả thay lương (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useState } from 'react';
import { ErrorBox, Field, Modal, NgayInput, errorText, useApi, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { BENEFIT_KIND, M, fieldErrors, focusFirst, money, type Benefit, type BenefitKind, type DanhMuc, type Employee } from '../lib';

type V = { employeeId: string; kind: BenefitKind; decisionNo: string; decisionDate: string; days: string; amount: string; payPeriod: string; note: string };

const GIAI_THICH: Record<keyof V | 'branch', string[]> = {
  branch: ['Lọc nhân viên theo chi nhánh. Trợ cấp trả cùng bảng lương tháng của chi nhánh này.'],
  employeeId: ['Người hưởng trợ cấp. Phải có tên trong bảng lương tháng của kỳ trả, nếu không thì bảng không ghi sổ được.'],
  kind: ['Ốm đau, thai sản, dưỡng sức phục hồi sức khoẻ — theo quyết định của cơ quan BHXH.'],
  decisionNo: ['Số quyết định / danh sách cơ quan BHXH duyệt. Một người không có hai dòng cùng loại, cùng số quyết định.'],
  decisionDate: ['Ngày quyết định của cơ quan BHXH.'],
  days: ['Không bắt buộc. Số ngày hưởng theo quyết định — chỉ để xem.'],
  amount: ['Số tiền BHXH duyệt trả cho người này. Không vào chi phí, không tính thuế TNCN, không tính BH.'],
  payPeriod: ['Tháng của bảng lương trả kèm. Ghi sổ bảng lương tháng đó thì gửi phiếu Nợ 3383 / Có 334 và cộng vào số còn phải chi.',
    'Bảng của kỳ đã ghi sổ thì không thêm / sửa được — bỏ ghi sổ bảng lương trước.'],
  note: ['Ghi chú.'],
};
const hint = (k: keyof typeof GIAI_THICH) => GIAI_THICH[k].join('\n');

/** Kiểm trước khi gửi — trùng luật máy chủ (action nhan-su.tra-thay.luu). */
export function checkTraThayForm(v: V): Record<string, string> {
  const e: Record<string, string> = {};
  if (!v.employeeId) e.employeeId = 'Chọn nhân viên';
  if (!v.decisionNo.trim()) e.decisionNo = 'Nhập số quyết định / danh sách BHXH duyệt';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.decisionDate)) e.decisionDate = 'Chọn ngày quyết định';
  if (v.days.trim() && !(Number(v.days) >= 0)) e.days = 'Số ngày không âm';
  if (!/^\d+(\.\d{1,2})?$/.test(v.amount.trim()) || !(Number(v.amount) > 0)) e.amount = 'Số tiền phải lớn hơn 0, tối đa 2 số lẻ';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.payPeriod)) e.payPeriod = 'Chọn kỳ trả (tháng)';
  return e;
}

export function TraThayForm({ item, period, onClose, onDone }: { item: Benefit | null; period: string; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const [branch, setBranch] = useState(item?.branchCode ?? '');
  const br = branch || dm.data?.branches[0]?.code || '';
  const emps = useQuery({ queryKey: ['nhan-su', 'nhan-vien', 'chon', br], enabled: !item && !!br,
    queryFn: () => api.get<{ items: Employee[] }>(`${M}/nhan-vien`, { branchCodes: br }) });
  const [v, setV] = useState<V>({
    employeeId: item?.employeeId ?? '', kind: item?.kind ?? 'sickness', decisionNo: item?.decisionNo ?? '', decisionDate: item?.decisionDate ?? '',
    days: item?.days == null ? '' : String(item.days), amount: item ? String(item.amount) : '', payPeriod: item?.payPeriod ?? period, note: item?.note ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const set = <K extends keyof V>(k: K, val: V[K]) => setV((s) => ({ ...s, [k]: val }));
  const box = (f: string) => errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>;
  const bad = (f: string) => (errs[f] ? ' o-loi' : '');

  async function save() {
    const pre = checkTraThayForm(v);
    setErrs(pre);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true); setError(null);
    try {
      const r = await api.post<Benefit>(`${M}/tra-thay`, {
        ...(item ? { id: item.id, rowVersion: item.rowVersion } : {}), employeeId: v.employeeId, kind: v.kind, decisionNo: v.decisionNo.trim(),
        decisionDate: v.decisionDate, days: v.days.trim() ? Number(v.days) : null, amount: Number(v.amount), payPeriod: v.payPeriod,
        ...(v.note.trim() ? { note: v.note.trim() } : {}),
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(`Đã lưu trợ cấp ${BENEFIT_KIND[r.kind].toLowerCase()} ${r.employeeCode} — ${money(r.amount)} đ, trả cùng bảng lương ${r.payPeriod}`);
    } catch (e) { const fe = fieldErrors(e); setErrs(fe); focusFirst(fe); setError(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <Modal title={item ? `Sửa trợ cấp BHXH trả thay — ${item.employeeCode}` : 'Thêm trợ cấp BHXH trả thay lương'} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()} title="Lưu dòng trợ cấp; ghi sổ cùng bảng lương tháng của kỳ trả">Lưu</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error ?? (dm.error ? errorText(dm.error) : null)} />
        {item
          ? <div className="muted">{item.employeeCode} — {item.employeeName} · chi nhánh {item.branchCode}</div>
          : <>
            <Field label="Chi nhánh" hint={hint('branch')}><select className="input" value={br} onChange={(e) => { setBranch(e.target.value); set('employeeId', ''); }} title="Lọc nhân viên theo chi nhánh">
              {(dm.data?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select></Field>
            <div data-field="employeeId"><Field label="Nhân viên (bắt buộc)" hint={hint('employeeId')}>
              <select className={`input${bad('employeeId')}`} value={v.employeeId} onChange={(e) => set('employeeId', e.target.value)} title="Người hưởng trợ cấp">
                <option value="">— chọn —</option>
                {(emps.data?.items ?? []).filter((x) => x.isActive).map((x) => <option key={x.id} value={x.id}>{x.code} — {x.fullName}</option>)}
              </select>
            </Field>{box('employeeId')}</div>
          </>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="kind"><Field label="Loại trợ cấp" hint={hint('kind')}>
            <select className="input" value={v.kind} onChange={(e) => set('kind', e.target.value as BenefitKind)} title="Loại trợ cấp">
              {(Object.keys(BENEFIT_KIND) as BenefitKind[]).map((k) => <option key={k} value={k}>{BENEFIT_KIND[k]}</option>)}
            </select>
          </Field></div>
          <div data-field="decisionNo"><Field label="Số quyết định (bắt buộc)" hint={hint('decisionNo')}>
            <input className={`input${bad('decisionNo')}`} maxLength={64} value={v.decisionNo} onChange={(e) => set('decisionNo', e.target.value)} title="Số quyết định / danh sách BHXH duyệt" />
          </Field>{box('decisionNo')}</div>
          <div data-field="decisionDate"><Field label="Ngày quyết định (bắt buộc)" hint={hint('decisionDate')}>
            <NgayInput className={`input${bad('decisionDate')}`} value={v.decisionDate} onValueChange={(x) => set('decisionDate', x)} title="Ngày quyết định" />
          </Field>{box('decisionDate')}</div>
          <div data-field="days"><Field label="Số ngày hưởng" hint={hint('days')}>
            <input className={`input${bad('days')}`} inputMode="decimal" value={v.days} onChange={(e) => set('days', e.target.value.replace(/[^\d.]/g, ''))} title="Số ngày hưởng" />
          </Field>{box('days')}</div>
          <div data-field="amount"><Field label="Số tiền (bắt buộc)" hint={hint('amount')}>
            <input className={`input${bad('amount')}`} inputMode="decimal" value={v.amount} onChange={(e) => set('amount', e.target.value.replace(/[^\d.]/g, ''))} title="Số tiền BHXH duyệt" />
          </Field>{box('amount')}</div>
          <div data-field="payPeriod"><Field label="Kỳ trả (bắt buộc)" hint={hint('payPeriod')}>
            <input className={`input${bad('payPeriod')}`} type="month" value={v.payPeriod} onChange={(e) => set('payPeriod', e.target.value)} title="Tháng của bảng lương trả kèm" />
          </Field>{box('payPeriod')}</div>
        </div>
        <div data-field="note"><Field label="Ghi chú" hint={hint('note')}>
          <input className="input" maxLength={500} value={v.note} onChange={(e) => set('note', e.target.value)} title="Ghi chú" />
        </Field></div>
      </div>
    </Modal>
  );
}
