/**
 * Form lập bảng lương NSU04 (PHASE-044 B2): chọn kỳ, chi nhánh, công chuẩn, nhập chính sách đơn vị chưa có ở thư viện (00 §8.3).
 * Máy chủ lấy nhân viên có hợp đồng đã duyệt trong kỳ, mặc định đủ công, tính ngay. Kỳ × chi nhánh đã có bảng → mở bảng đó.
 */
// [2026-12-09 12:00 PM khanhtd] PHASE-044 — B2 (S044-4): form lập bảng lương tính thử (đóng góp)
// [2026-12-12 02:45 PM khanhtd] PHASE-044 — B6: gợi ý công chuẩn lấy từ bảng công đã chốt (đóng góp)
// [2026-12-11 11:40 AM khanhtd] PHASE-044 — trả lời kế toán trưởng 2026-12-11: trần làm thêm năm 200/300 giờ; BH người vào giữa tháng (đóng góp)
import { useState } from 'react';
// [2026-12-12 09:16 PM Nguyễn Văn Thủy] UIKIT-NHAN-SU — đổi gói chuyển tiếp @ketoan/ui-kit sang @ketoan/ui-kit: Dockerfile web không chép packages/ui-kit-chuyen-tiep nên build web hỏng (đóng góp)
import { ErrorBox, Field, Modal, errorText, useApi, useQueryClient } from '@ketoan/ui-kit';
import { M, fieldErrors, focusFirst, type DanhMuc, type Policy, type Run } from '../lib';

/** Chính sách đơn vị gợi ý khi lập (00 §8.3: chưa có ở thư viện — người lập xác nhận theo quy chế của đơn vị). */
const POLICY_HINT: Policy = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: null, recoveryMaxPct: 30, otYearCap: 200 };

export function BangLuongLapForm({ dm, onClose, onCreated, onOpenExisting }: { dm: DanhMuc | undefined; onClose: () => void; onCreated: (r: Run) => void; onOpenExisting: (id: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [v, setV] = useState({
    period: (dm?.today ?? '').slice(0, 7), branchCode: dm?.branches[0]?.code ?? '', standardDays: '26',
    unionFeePct: String(POLICY_HINT.unionFeePct), unionFeeCapPctOfBaseRef: String(POLICY_HINT.unionFeeCapPctOfBaseRef),
    noContribDays: String(POLICY_HINT.noContribDays), mealExemptMax: '', recoveryMaxPct: String(POLICY_HINT.recoveryMaxPct), otYearCap: '200', note: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [existing, setExisting] = useState<string | null>(null);
  const set = (k: keyof typeof v, val: string) => setV((s) => ({ ...s, [k]: val }));
  const msg = (f: string) => (errs[f] ? <div className="field-error" role="alert">{errs[f]}</div> : null);
  const bad = (f: string) => (errs[f] ? ' is-invalid' : '');

  function precheck() {
    const e: Record<string, string> = {};
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v.period)) e.period = 'Chọn kỳ lương';
    if (!v.branchCode) e.branchCode = 'Chọn chi nhánh';
    const d = Number(v.standardDays);
    if (!(d > 0 && d <= 31)) e.standardDays = 'Công chuẩn từ 1 đến 31 ngày';
    return e;
  }
  async function save() {
    const pre = precheck();
    setErrs(pre); setError(null); setExisting(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    try {
      const r = await api.post<Run>(`${M}/bang-luong`, {
        period: v.period, branchCode: v.branchCode, standardDays: Number(v.standardDays), note: v.note,
        policy: {
          unionFeePct: Number(v.unionFeePct), unionFeeCapPctOfBaseRef: Number(v.unionFeeCapPctOfBaseRef), noContribDays: Number(v.noContribDays),
          mealExemptMax: v.mealExemptMax === '' ? null : Number(v.mealExemptMax), recoveryMaxPct: Number(v.recoveryMaxPct), otYearCap: Number(v.otYearCap),
        },
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'bang-luong'] });
      onCreated(r);
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
      const runId = (e as { details?: { runId?: string } } | null)?.details?.runId;
      if (runId) setExisting(runId);
    } finally { setBusy(false); }
  }
  const num = (k: keyof typeof v, label: string, hint: string, title: string) => (
    <div data-field={k === 'standardDays' ? k : `policy.${k}`}><Field label={label} hint={hint}>
      <input className={`input${bad(k === 'standardDays' ? k : `policy.${k}`)}`} inputMode="decimal" value={v[k]} onChange={(e) => set(k, e.target.value.replace(/[^\d.]/g, ''))} title={title} />
    </Field>{msg(k === 'standardDays' ? k : `policy.${k}`)}</div>
  );
  return (
    <Modal wide title="Lập bảng lương (tính thử)" onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lập bảng: lấy nhân viên có hợp đồng đã duyệt trong kỳ, mặc định đủ công, tính ngay">Lập bảng</button>
      {existing && <button type="button" className="btn" onClick={() => onOpenExisting(existing)} title="Mở bảng lương đã có của kỳ này">Mở bảng đã có</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={error} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="period"><Field label="Kỳ lương (bắt buộc)">
            <input className={`input${bad('period')}`} type="month" value={v.period} onChange={(e) => set('period', e.target.value)} title="Kỳ lương YYYY-MM" />
          </Field>{msg('period')}</div>
          <div data-field="branchCode"><Field label="Chi nhánh (bắt buộc)">
            <select className={`input${bad('branchCode')}`} value={v.branchCode} onChange={(e) => set('branchCode', e.target.value)} title="Chi nhánh — bảng gồm nhân viên làm việc ở đây">
              <option value="">— Chọn chi nhánh —</option>
              {(dm?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </Field>{msg('branchCode')}</div>
          {num('standardDays', 'Công chuẩn (ngày)', 'Kỳ có bảng công đã chốt (NSU06) thì lấy công chuẩn ở đó', 'Số ngày công chuẩn của kỳ')}
        </div>
        <div className="alert" role="note">Chính sách của đơn vị, chưa có ở thư viện tham số pháp lý: số gợi ý theo bản mô tả nghiệp vụ — kế toán trưởng xác nhận theo quy chế của đơn vị.</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          {num('unionFeePct', 'Đoàn phí (% lương đóng BHXH)', 'Quy chế công đoàn', 'Tỷ lệ đoàn phí')}
          {num('unionFeeCapPctOfBaseRef', 'Trần đoàn phí (% lương cơ sở)', 'Quy chế công đoàn', 'Trần đoàn phí theo % lương cơ sở')}
          {num('noContribDays', 'Mốc ngày không đóng BH', 'Đủ tháng: nghỉ không lương từ số ngày này thì không đóng. Vào / nghỉ giữa tháng: đóng khi công hưởng lương ≥ số ngày này', 'Mốc 14 ngày theo luật BHXH (kế toán trưởng xác nhận 2026-12-11)')}
          {num('mealExemptMax', 'Mức miễn thuế tiền ăn ca (đồng)', 'Để trống = không miễn; kế toán thuế xác nhận', 'Mức miễn thuế TNCN tiền ăn giữa ca')}
          {num('recoveryMaxPct', 'Trần thu hồi bồi thường (%)', 'Điều 102 BLLĐ', 'Thu hồi bồi thường mỗi tháng tối đa % lương thực trả')}
          <div data-field="policy.otYearCap"><Field label="Trần làm thêm cả năm (giờ)" hint="Điều 107 BLLĐ: 200 giờ, ngành được phép 300 giờ">
            <select className={`input${bad('policy.otYearCap')}`} value={v.otYearCap} onChange={(e) => set('otYearCap', e.target.value)} title="Giờ làm thêm trong giới hạn năm mới được miễn thuế TNCN phần trả cao hơn">
              <option value="200">200 giờ</option><option value="300">300 giờ</option>
            </select>
          </Field>{msg('otYearCap')}</div>
          <div><Field label="Ghi chú"><input className="input" value={v.note} onChange={(e) => set('note', e.target.value)} title="Ghi chú" /></Field></div>
        </div>
      </div>
    </Modal>
  );
}
