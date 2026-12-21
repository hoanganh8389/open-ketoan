/**
 * NSU16 — Ghi ngân hàng trả về (PHASE-044 G13, NT-NS-004): lệnh chi đã chuyển bị ngân hàng trả lại thì huỷ cả lệnh. Mọi phiếu chi lương của lệnh
 * bị đảo bút toán, số còn phải chi trở lại, bảng lương về "đã ghi sổ" và hiện ở "Lương treo" tới khi có lệnh chi mới chuyển đủ.
 * Ngày trả về không trước ngày chi của lệnh (NS_LC_BOUNCE_DATE, báo trước khi bấm); lý do bắt buộc. Quyền nhan-su:chi-luong-huy.
 */
// [2026-12-17 02:07 PM khanhtd] PHASE-044 — G13 / NT-NS-004: hộp ghi ngân hàng trả về, huỷ cả lệnh chi (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useState } from 'react';
import { ErrorBox, Field, Modal, NgayInput, errorText, useApi, useQueryClient } from '@ketoan/ui-kit';
import { M, fieldErrors, money, type Order } from '../lib';

/** Kiểm trước khi gửi: trùng luật máy chủ (traVeLenhChi). */
export function checkBounce(o: Pick<Order, 'payDate'>, bouncedOn: string, reason: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bouncedOn)) e.bouncedOn = 'Nhập ngày ngân hàng trả về.';
  else if (bouncedOn < o.payDate) e.bouncedOn = `Ngày trả về không được trước ngày chi của lệnh (${o.payDate.split('-').reverse().join('/')}).`;
  if (!reason.trim()) e.reason = 'Ghi lý do ngân hàng trả về (vd sai số tài khoản, tài khoản đã đóng).';
  return e;
}

export function LenhChiTraVeForm({ order, onClose, onDone }: { order: Order; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [bouncedOn, setBouncedOn] = useState(order.payDate);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});

  async function save() {
    const pre = checkBounce(order, bouncedOn, reason);
    setErrs(pre);
    if (Object.keys(pre).length) return;
    setBusy(true); setError(null);
    try {
      const r = await api.post<Order>(`${M}/lenh-chi/${order.id}/tra-ve`, { version: order.version, bouncedOn, reason: reason.trim() });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(`Lệnh chi ${r.docNo}: ${r.stateLabel.toLowerCase()} — phiếu chi đã đảo, ${order.lineCount} người vào Lương treo`);
      onClose();
    } catch (e) { setErrs(fieldErrors(e)); setError(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <Modal title={`Ngân hàng trả về — lệnh ${order.docNo}`} onClose={onClose}
      footer={<>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Đóng</button>
        <button type="button" className="btn btn-primary" style={{ background: '#B3261E', borderColor: '#B3261E' }} disabled={busy} onClick={() => void save()}>Huỷ cả lệnh</button>
      </>}>
      <div className="alert alert-warn" role="note">
        Huỷ cả lệnh {money(order.total)} đ ({order.lineCount} người): mọi phiếu chi lương của lệnh bị đảo bút toán, số còn phải chi trở lại,
        bảng lương về "đã ghi sổ". Lập lệnh chi mới ở Chi lương (NSU05) để chi lại.
      </div>
      <ErrorBox error={error} />
      <div className="form-grid">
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
