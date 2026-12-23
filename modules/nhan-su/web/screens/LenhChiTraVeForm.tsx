/**
 * NSU16 — Ghi ngân hàng trả về (PHASE-044 G13, NT-NS-004): chọn người bị trả về (lệnh nhiều người thì chưa chọn sẵn ai). Trả cả lệnh thì huỷ lệnh; trả một phần thì tách:
 * lệnh gốc giữ người đã nhận tiền, lệnh mới gồm người bị trả về. Phiếu chi của người bị trả về đảo bút toán, số còn phải chi trở lại, bảng lương về
 * "đã ghi sổ" và hiện ở "Lương treo" tới khi có lệnh chi mới chuyển đủ.
 * Ngày trả về không trước ngày chi của lệnh (NS_LC_BOUNCE_DATE, báo trước khi bấm); lý do bắt buộc. Quyền nhan-su:salary-payment-cancel.
 */
// [2026-12-17 02:07 PM khanhtd] PHASE-044 — G13 / NT-NS-004: hộp ghi ngân hàng trả về, huỷ cả lệnh chi (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
// [2026-12-21 08:29 PM khanhtd] PHASE-044 — G13 / NT-NS-004: chọn người bị trả về, tách lệnh (kế toán trả lời 21/12) (đóng góp)
import { useState } from 'react';
import { ErrorBox, Field, Modal, NgayInput, errorText, useApi, useQueryClient, useT } from '@ketoan/ui-kit';
import { M, fieldErrors, money, type Order } from '../lib';

/** Kiểm trước khi gửi: trùng luật máy chủ (traVeLenhChi). */
export function checkBounce(o: Pick<Order, 'payDate'>, bouncedOn: string, reason: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bouncedOn)) e.bouncedOn = 'Nhập ngày ngân hàng trả về.';
  else if (bouncedOn < o.payDate) e.bouncedOn = `Ngày trả về không được trước ngày chi của lệnh (${o.payDate.split('-').reverse().join('/')}).`;
  if (!reason.trim()) e.reason = 'Ghi lý do ngân hàng trả về (vd sai số tài khoản, tài khoản đã đóng).';
  return e;
}

export function LenhChiTraVeForm({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: (msg: string, bounced: Order) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [bouncedOn, setBouncedOn] = useState(order.payDate);
  const [reason, setReason] = useState('');
  const { t } = useT();
  const lines = order.lines ?? [];
  const [back, setBack] = useState<string[]>(() => (lines.length > 1 ? [] : lines.map((l) => l.employeeId))); // nhiều người: để trống, tránh huỷ nhầm cả lệnh
  const picked = lines.filter((l) => back.includes(l.employeeId));
  const all = picked.length === lines.length; // lệnh không có bảng kê (lines rỗng) cũng là cả lệnh
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});

  async function save() {
    const pre = checkBounce(order, bouncedOn, reason);
    if (lines.length && !picked.length) pre.employeeIds = t('nhan-su:pay_order.bounce_none');
    setErrs(pre);
    if (Object.keys(pre).length) return;
    setBusy(true); setError(null);
    try {
      const r = await api.post<Order>(`${M}/lenh-chi/${order.id}/tra-ve`, { version: order.version, bouncedOn, reason: reason.trim(), ...(all ? {} : { employeeIds: back }) });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(`Lệnh chi ${r.docNo}: ${r.stateLabel.toLowerCase()} — phiếu chi đã đảo, ${r.lineCount} người vào Lương treo`, r);
      onClose();
    } catch (e) { setErrs(fieldErrors(e)); setError(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <Modal title={`Ngân hàng trả về — lệnh ${order.docNo}`} onClose={onClose}
      footer={<>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Đóng</button>
        <button type="button" className="btn btn-primary" style={{ background: '#B3261E', borderColor: '#B3261E' }} disabled={busy} onClick={() => void save()}>{all ? 'Huỷ cả lệnh' : t('nhan-su:pay_order.bounce_save', { count: picked.length })}</button>
      </>}>
      <div className="alert alert-warn" role="note">
        Trả về {money(lines.length ? picked.reduce((a, l) => a + l.amount, 0) : order.total)} đ ({lines.length ? picked.length : order.lineCount} người): phiếu chi của những người này bị đảo bút toán, số còn phải chi trở lại,
        bảng lương về "đã ghi sổ". Sau đó bấm Chi lại ở lệnh bị trả về.
      </div>
      <ErrorBox error={error} />
      <div className="form-grid">
        {lines.length > 1 && <Field label={t('nhan-su:pay_order.bounce_who')} full hint={t('nhan-su:pay_order.bounce_pick')}>
          <div data-field="employeeIds" style={{ display: 'grid', gap: 4, maxHeight: 220, overflowY: 'auto' }}>
            <label><input type="checkbox" checked={all} onChange={() => setBack(all ? [] : lines.map((l) => l.employeeId))} /> <b>{t('nhan-su:pay_order.bounce_all')}</b></label>
            {lines.map((l) => <label key={l.employeeId}><input type="checkbox" checked={back.includes(l.employeeId)}
              onChange={(e) => setBack((s) => (e.target.checked ? [...s, l.employeeId] : s.filter((x) => x !== l.employeeId)))} /> {l.employeeCode} {l.employeeName}: {money(l.amount)} đ</label>)}
          </div>
          {errs.employeeIds && <div className="o-loi-chu" role="alert">{errs.employeeIds}</div>}
        </Field>}
        <Field label="Ngày ngân hàng trả về" hint={`Từ ngày chi ${order.payDate.split('-').reverse().join('/')} trở đi; dùng làm ngày bắt đầu treo`}>
          <NgayInput className={`input${errs.bouncedOn ? ' o-loi' : ''}`} value={bouncedOn} min={order.payDate} onValueChange={setBouncedOn} title="Ngày ngân hàng báo trả về" />
          {errs.bouncedOn && <div className="o-loi-chu" role="alert">{errs.bouncedOn}</div>}
        </Field>
        <Field label="Lý do" full hint="Ghi vào lý do đảo bút toán của từng phiếu chi">
          <textarea className={`input${errs.reason ? ' o-loi' : ''}`} rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do ngân hàng trả về" />
          {errs.reason && <div className="o-loi-chu" role="alert">{errs.reason}</div>}
        </Field>
      </div>
    </Modal>
  );
}
