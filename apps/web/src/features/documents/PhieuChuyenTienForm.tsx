// [2026-12-24 07:00 AM Nguyễn Văn Thủy] S048-20 — Q2 form lập phiếu chuyển tiền nội bộ: từ chi nhánh / tài khoản → đến chi nhánh / tài khoản, mục đích Cấp vốn / Trả nợ nội bộ (đóng góp)
/**
 * Lập phiếu chuyển tiền nội bộ (Q2). Ghi qua POST /api/v1/quy/phieu-chuyen-tien (quyền quy:internal-transfer-create), ghi sổ ngay.
 * Mục đích quyết định tài khoản khi hai chi nhánh khác đơn vị công nợ nội bộ: Cấp vốn = phải thu / phải trả nội bộ mới;
 * Trả nợ nội bộ = trừ vào khoản nội bộ đang có. Cùng đơn vị: qua tiền đang chuyển, mục đích chỉ là nhãn.
 * Điền sẵn: chi nhánh đang làm việc, ngày hôm nay, tiền mặt, Cấp vốn. Bấm Ghi mà thiếu → ô đỏ, báo tại ô.
 */
import { useState } from 'react';
import { api, ApiError, errorText, newIdempotencyKey } from '@/lib/api';
import { today } from '@/lib/format';
import { workBranch } from '@/lib/workBranch';
import { Field, Modal, NumInput } from '@/components/ui';
import { NgayInput } from '@/components/NgayInput';
import { BranchPicker, useBranches } from '@/components/filters';
import { useBankAccounts } from '../catalog/BankAccountsPage';

type MucDich = 'funding' | 'settlement';
interface Phieu { branchCode: string; fromBankCode: string; toBranchCode: string; toBankCode: string; docDate: string; amount: number; internalPurpose: MucDich; description: string; received: boolean }
type Loi = Partial<Record<keyof Phieu, string>>;

const moi = (branchCode: string): Phieu => ({ branchCode, fromBankCode: '', toBranchCode: '', toBankCode: '', docDate: today(), amount: 0, internalPurpose: 'funding', description: '', received: false });

export function PhieuChuyenTienForm({ onClose, onSaved }: { onClose: () => void; onSaved: (docNo: string) => void }) {
  const branches = useBranches().data ?? [];
  const banks = (useBankAccounts().data ?? []).filter((b) => b.isActive);
  const macDinh = workBranch.get() || branches.find((b) => b.isActive)?.code || '';
  const [v, setV] = useState<Phieu>(() => moi(macDinh));
  const [key, setKey] = useState(() => `ct-${newIdempotencyKey()}`);
  const [loi, setLoi] = useState<Loi>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const branchCode = v.branchCode || macDinh;
  const set = (p: Partial<Phieu>) => { setV((o) => ({ ...o, ...p })); setLoi((o) => { const n = { ...o }; for (const k of Object.keys(p)) delete n[k as keyof Phieu]; return n; }); };
  const tkCua = (cn: string) => banks.filter((b) => !b.branchCode || b.branchCode === cn);

  const kiem = (): Loi => {
    const l: Loi = {};
    if (!branchCode) l.branchCode = 'Chọn chi nhánh chuyển';
    if (!v.toBranchCode) l.toBranchCode = 'Chọn chi nhánh nhận';
    if (!v.docDate) l.docDate = 'Nhập ngày';
    if (!(v.amount > 0)) l.amount = 'Số tiền phải lớn hơn 0';
    if (branchCode && branchCode === v.toBranchCode && v.fromBankCode === v.toBankCode) l.toBankCode = 'Cùng chi nhánh: chọn tài khoản nhận khác tài khoản chuyển';
    return l;
  };
  const ghi = async (themTiep: boolean) => {
    const l = kiem();
    setLoi(l);
    if (Object.keys(l).length) { setErr('Còn ô chưa đúng — xem ô tô đỏ'); return; }
    setBusy(true); setErr(null);
    try {
      const r = await api.post<{ docNo: string }>('/api/v1/quy/phieu-chuyen-tien', {
        key, docDate: v.docDate, branchCode, fromBankCode: v.fromBankCode, toBranchCode: v.toBranchCode, toBankCode: v.toBankCode,
        amount: v.amount, internalPurpose: v.internalPurpose, description: v.description, received: v.received,
      });
      onSaved(r.docNo);
      if (themTiep) { setV({ ...moi(branchCode), docDate: v.docDate, internalPurpose: v.internalPurpose }); setKey(`ct-${newIdempotencyKey()}`); setLoi({}); }
      else onClose();
    } catch (e) {
      const f = e instanceof ApiError ? (e.details as { fields?: Loi } | undefined)?.fields : undefined;
      if (f) setLoi(f);
      setErr(errorText(e));
    } finally { setBusy(false); }
  };

  return (
    <Modal small title="Phiếu chuyển tiền nội bộ" onClose={onClose} helpKey="phieu-chuyen-tien"
      footer={<>
        {err && <span className="text-bad" style={{ marginRight: 'auto' }}>{err}</span>}
        <button type="button" className="btn" onClick={onClose}>Huỷ bỏ</button>
        <button type="button" className="btn" disabled={busy} onClick={() => void ghi(true)}>Ghi và thêm</button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void ghi(false)}>Ghi</button>
      </>}>
      <Field label="Ngày chuyển (*)" error={loi.docDate}><NgayInput className="input" value={v.docDate} onChange={(e) => set({ docDate: e.target.value })} /></Field>
      <Field label="Mục đích (*)" tip="Cấp vốn: chi nhánh chuyển ghi phải thu nội bộ, nơi nhận ghi phải trả nội bộ. Trả nợ nội bộ: trừ vào khoản nội bộ đang có. Cùng đơn vị công nợ thì qua tiền đang chuyển.">
        <select className="select input" value={v.internalPurpose} onChange={(e) => set({ internalPurpose: e.target.value as MucDich })}>
          <option value="funding">Cấp vốn</option>
          <option value="settlement">Trả nợ nội bộ</option>
        </select>
      </Field>
      <Field label="Từ chi nhánh (*)" error={loi.branchCode} truong="branchCode">
        <BranchPicker activeOnly value={branchCode} onChange={(c) => set({ branchCode: c, fromBankCode: '' })} />
      </Field>
      <Field label="Từ tài khoản" tip="Trống = tiền mặt; chọn tài khoản ngân hàng để chuyển khoản." error={loi.fromBankCode} truong="fromBankCode">
        <select className="select input" value={v.fromBankCode} onChange={(e) => set({ fromBankCode: e.target.value })}>
          <option value="">Tiền mặt</option>
          {tkCua(branchCode).map((b) => <option key={b.code} value={b.code}>{b.code} · {b.bankName} {b.accountNo}</option>)}
        </select>
      </Field>
      <Field label="Đến chi nhánh (*)" error={loi.toBranchCode} truong="toBranchCode">
        <BranchPicker activeOnly value={v.toBranchCode} onChange={(c) => set({ toBranchCode: c, toBankCode: '' })} />
      </Field>
      <Field label="Đến tài khoản" tip="Trống = tiền mặt; chọn tài khoản ngân hàng nơi nhận." error={loi.toBankCode} truong="toBankCode">
        <select className="select input" value={v.toBankCode} onChange={(e) => set({ toBankCode: e.target.value })}>
          <option value="">Tiền mặt</option>
          {tkCua(v.toBranchCode).map((b) => <option key={b.code} value={b.code}>{b.code} · {b.bankName} {b.accountNo}</option>)}
        </select>
      </Field>
      <Field label="Số tiền (*)" error={loi.amount} truong="amount">
        <NumInput className={`input num${loi.amount ? ' input-error' : ''}`} decimals={0} value={v.amount} onChange={(n) => set({ amount: n ?? 0 })} />
      </Field>
      <Field label="Nơi nhận đã nhận tiền" tip="Tích: ghi luôn bút toán nơi nhận. Không tích: phiếu vào thẻ Chờ xác nhận, kế toán xác nhận sau khi đối chiếu quỹ / sao kê.">
        <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={v.received} onChange={(e) => set({ received: e.target.checked })} /> Đã nhận</label>
      </Field>
      <Field label="Diễn giải" full><input className="input" value={v.description} placeholder="Trống = theo mục đích và hai chi nhánh" onChange={(e) => set({ description: e.target.value })} /></Field>
    </Modal>
  );
}
