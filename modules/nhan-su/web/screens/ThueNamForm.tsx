/**
 * Form cam kết / uỷ quyền thuế TNCN theo năm NSU11 (PHASE-044 B9, bản mô tả §6.1): một nhân viên một năm.
 * Cam kết thu nhập dưới ngưỡng → người khấu trừ vãng lai tạm không khấu trừ. Uỷ quyền quyết toán → doanh nghiệp quyết toán thay.
 */
// [2026-12-13 06:45 PM khanhtd] PHASE-044 — B9 (S044-11): form cam kết / uỷ quyền thuế năm (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useState } from 'react';
import { ErrorBox, Field, Modal, errorText, useApi, useQueryClient } from '@ketoan/ui-kit';
import { M, fieldErrors, focusFirst, type TaxYear } from '../lib';

/** Chữ của dấu ? cạnh nhãn ô (rê chuột để xem). */
const H_GHI_CHU = [
  'Ghi số giấy cam kết / giấy uỷ quyền và ngày nhận để tra lại khi cần.',
  'Chỉ lưu để tra, không ảnh hưởng số tính thuế. Tối đa 500 ký tự.',
].join('\n');

export function ThueNamForm({ row, year, onClose, onDone }: { row: TaxYear; year: number; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [v, setV] = useState({ commitment: row.commitment, authorized: row.authorized, note: row.note });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const msg = (f: string) => (errs[f] ? <div className="o-loi-chu" role="alert">{errs[f]}</div> : null);
  const authBlocked = !row.taxResident;

  async function save() {
    const e: Record<string, string> = {};
    if (v.authorized && authBlocked) e.authorized = 'Cá nhân không cư trú không uỷ quyền quyết toán được';
    setErrs(e); setError(null);
    if (Object.keys(e).length) { focusFirst(e); return; }
    setBusy(true);
    try {
      await api.post(`${M}/thue-nam`, { employeeId: row.employeeId, year, commitment: v.commitment, authorized: v.authorized, note: v.note.trim(), version: row.version });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'thue-nam'] });
      onDone(`Đã lưu dữ liệu thuế năm ${year} của ${row.employeeCode}`);
      onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setError(errorText(err)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  return (
    <Modal title={`Thuế TNCN năm ${year} — ${row.employeeCode} ${row.employeeName}`} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lưu cam kết / uỷ quyền">Lưu</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error} />
        <div data-field="commitment"><label title="Bản cam kết thu nhập cả năm dưới ngưỡng phải nộp thuế">
          <input type="checkbox" checked={v.commitment} onChange={(e) => setV({ ...v, commitment: e.target.checked })} /> Có bản cam kết thu nhập dưới ngưỡng (người HĐLĐ dưới 3 tháng: tạm không khấu trừ 10%)
        </label>{msg('commitment')}</div>
        <div data-field="authorized"><label title={authBlocked ? 'Cá nhân không cư trú không uỷ quyền quyết toán được' : 'Giấy uỷ quyền quyết toán thuế năm'}>
          <input type="checkbox" checked={v.authorized} disabled={authBlocked && !v.authorized} onChange={(e) => setV({ ...v, authorized: e.target.checked })} /> Đã nhận giấy uỷ quyền quyết toán thuế năm {year}
        </label>{authBlocked && <div className="muted">Hồ sơ là cá nhân không cư trú — không nhận uỷ quyền (sửa hồ sơ ở NSU02 nếu nhầm).</div>}{msg('authorized')}</div>
        <Field label="Ghi chú (số giấy, ngày nhận)" hint={H_GHI_CHU}><input className="input" value={v.note} maxLength={500} onChange={(e) => setV({ ...v, note: e.target.value })} title="Ghi chú" /></Field>
      </div>
    </Modal>
  );
}
