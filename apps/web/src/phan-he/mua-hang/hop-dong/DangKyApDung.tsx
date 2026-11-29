// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ5 tài liệu 30: bước Đăng ký thực hiện của hợp đồng — từng đơn vị đăng ký giá trị phân bổ, hạn mức công nợ
// (kỳ tuần / tháng), hạn thanh toán, chính sách trong khung HO, thời gian áp dụng; Sao chép từ đơn vị; Gửi duyệt · HO Duyệt · Từ chối · Huỷ (đóng góp)
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Plus } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { ErrorBox, Field, Loading, Modal, NumInput } from '@/components/ui';
import { useBranches } from '@/components/filters';
import type { Policy } from '@bizcity/mua-hang-domain';
import { P, vnd, type ContractRow } from '../du-lieu';
import { ghiLoiForm } from '@/lib/kiemForm';
import { useHoiLyDo } from '@/components/HopLyDo';
import { ChonDonViCay } from '@/components/ChonDonViCay';
import { useCayDonVi } from '@/lib/cayDonVi';
import { useWorkBranch } from '@/lib/workBranch';

interface DangKy {
  id: string; contractCode: string; branchCode: string; branchName: string; allocatedValue: number | null; creditLimit: number | null; purchaseLimit: number | null; purchasePeriod: string; orderLimit: number | null;
  paymentTermDays: number | null; policyCodes: string[]; validFrom: string | null; validTo: string | null; note: string; copiedFrom: string; status: string;
  createdBy: string; submittedBy: string; approvedBy: string; approvedAt: string | null; rejectReason: string; cancelReason: string;
}
const TT: Record<string, [string, string]> = { draft: ['Nháp', 'badge-gray'], pending: ['Chờ duyệt', 'badge-warn'], approved: ['Đã duyệt', 'badge-ok'], cancelled: ['Đã huỷ', 'badge-bad'] };
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1: tách hạn mức — công nợ (dư nợ) · mua hàng theo kỳ · đặt hàng (đóng góp)
const KY: Record<string, string> = { week: 'tuần', month: 'tháng', quarter: 'quý' };
const dmy = (d: string | null | undefined) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
export type DangKyFormValue = Omit<DangKy, 'id' | 'branchName' | 'status' | 'createdBy' | 'submittedBy' | 'approvedBy' | 'approvedAt' | 'rejectReason' | 'cancelReason'> & { id?: string };

export function DangKyApDung({ contract, coSua, coDuyet }: { contract: ContractRow; coSua: boolean; coDuyet: boolean }) {
  const qc = useQueryClient();
  const work = useWorkBranch();
  const cay = useCayDonVi();
  const q = useQuery({ queryKey: ['mua-hang', 'contract-applications', contract.code], queryFn: () => api.get<{ rows: DangKy[] }>(`${P}/contract-applications`, { contractCode: contract.code }) });
  const [mo, setMo] = useState<DangKyFormValue | null>(null);
  const [err, setErr] = useState('');
  const lam = useMutation({
    mutationFn: ({ id, act, reason }: { id: string; act: string; reason?: string }) => api.post(`${P}/contract-applications/${id}/${act}`, { reason: reason ?? '' }),
    onSuccess: () => { setErr(''); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract-applications'] }); },
    onError: (e) => setErr(errorText(e)),
  });
  const sinh = useMutation({
    mutationFn: () => api.post<{ created: string[] }>(`${P}/contract-applications/generate`, { contractCode: contract.code }),
    onSuccess: (r) => { setErr(r.created.length ? '' : 'Mọi chi nhánh áp dụng đã có đăng ký'); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract-applications'] }); },
    onError: (e) => setErr(errorText(e)),
  });
  const lyDo = useHoiLyDo();
  const chuyen = async (d: DangKy, act: 'submit' | 'approve' | 'reject' | 'cancel') => {
    if (act === 'reject' || act === 'cancel') { const r = await lyDo.hoi(act === 'reject' ? { title: `Từ chối đăng ký ${d.branchCode}`, label: 'Lý do từ chối', placeholder: 'Người lập sẽ thấy để sửa' } : { title: `Huỷ đăng ký ${d.branchCode}`, label: 'Lý do huỷ' }); if (r === null) return; lam.mutate({ id: d.id, act, reason: r }); return; }
    lam.mutate({ id: d.id, act });
  };
  if (!q.data) return q.error ? <ErrorBox error={errorText(q.error)} /> : <Loading />;
  const rows = q.data.rows;
  const song = rows.filter((r) => r.status !== 'cancelled');
  const tongPb = song.reduce((t, r) => t + (r.allocatedValue ?? 0), 0);
  // GĐ14 tài liệu 31 §2.4: điền sẵn đơn vị đang làm việc (nếu thuộc phạm vi, chưa đăng ký) và áp dụng từ hôm nay.
  const hn = new Date().toISOString().slice(0, 10);
  const trongPv = (c: string) => Boolean(c) && (!contract.branchCodes.length || contract.branchCodes.some((p) => p === c || cay.conCua(p).includes(c)));
  const moiTu = (src?: DangKy): DangKyFormValue => ({
    contractCode: contract.code, branchCode: !src && trongPv(work) && !song.some((r) => r.branchCode === work) ? work : '', allocatedValue: src?.allocatedValue ?? null, creditLimit: src?.creditLimit ?? null, purchaseLimit: src?.purchaseLimit ?? null, purchasePeriod: src?.purchasePeriod ?? 'month', orderLimit: src?.orderLimit ?? null,
    paymentTermDays: src?.paymentTermDays ?? null, policyCodes: src?.policyCodes ?? [], validFrom: src?.validFrom ?? (contract.startDate && contract.startDate > hn ? contract.startDate : hn),
    validTo: src?.validTo ?? contract.endDate ?? null, note: '', copiedFrom: src ? src.branchCode : '',
  });
  const choLap = contract.status === 'active' || contract.status === 'draft';
  return (
    <div>
      {lyDo.hop}
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
        {coSua && <button className="btn btn-primary btn-sm" disabled={!choLap} title={choLap ? 'Đơn vị đăng ký áp dụng hợp đồng này' : 'Hợp đồng đã thanh lý / huỷ'} onClick={() => setMo(moiTu())}><Plus size={13} /> Đăng ký thực hiện</button>}
        {coSua && contract.branchCodes.length > 0 && <button className="btn btn-sm" disabled={!choLap || sinh.isPending} title="Lập nháp đăng ký cho mọi chi nhánh áp dụng của hợp đồng chưa đăng ký — kế thừa hạn thanh toán, hiệu lực, hạn mức tối đa của HO" onClick={() => sinh.mutate()}>Sinh từ khung HO</button>}
        <span className="muted" style={{ fontSize: 12 }}>
          Đã phân bổ <b>{vnd(tongPb)}</b>{contract.value ? <> / {vnd(contract.value)} đ ({contract.valueMode === 'cap' ? 'hạn mức cứng — không vượt' : 'dự kiến'})</> : ' đ'}
          {contract.branchCreditMax ? <> · Hạn mức tối đa mỗi đơn vị {vnd(contract.branchCreditMax)} đ</> : null}
          {contract.branchCodes.length ? <> · Chỉ đơn vị: {contract.branchCodes.join(', ')}</> : null}
        </span>
      </div>
      <ErrorBox error={err || null} />
      <table className="mh-mini" style={{ width: '100%' }}>
        <thead><tr><th>Đơn vị</th><th className="num" title="Giá trị chưa thuế phân bổ cho đơn vị">Phân bổ</th><th className="num" title="Dư nợ phải trả tối đa của đơn vị theo hợp đồng">HM công nợ</th><th className="num" title="Tổng giá trị nhập tối đa trong kỳ">HM mua / kỳ</th><th className="num" title="Đơn đặt chưa nhận + chờ duyệt tối đa">HM đặt hàng</th><th className="num" title="Hạn thanh toán (ngày)">Hạn TT</th><th>Chính sách</th><th>Áp dụng</th><th>Tình trạng</th><th>Người lập / duyệt</th><th /></tr></thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id} style={d.status === 'cancelled' ? { opacity: 0.55 } : undefined}>
              <td><b className="mono">{d.branchCode}</b> {d.branchName}{d.copiedFrom && <div className="muted" style={{ fontSize: 11 }}>sao chép từ {d.copiedFrom}</div>}</td>
              <td className="num">{d.allocatedValue ? vnd(d.allocatedValue) : '—'}</td>
              <td className="num">{d.creditLimit ? vnd(d.creditLimit) : '—'}</td>
              <td className="num">{d.purchaseLimit ? <>{vnd(d.purchaseLimit)} <span className="muted">/ {KY[d.purchasePeriod] ?? d.purchasePeriod}</span></> : '—'}</td>
              <td className="num">{d.orderLimit ? vnd(d.orderLimit) : '—'}</td>
              <td className="num">{d.paymentTermDays ?? '—'}</td>
              <td style={{ fontSize: 12 }}>{d.policyCodes.join(', ') || '—'}</td>
              <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{dmy(d.validFrom)}{d.validTo ? ` → ${dmy(d.validTo)}` : ''}</td>
              <td><span className={`badge ${TT[d.status]?.[1] ?? ''}`}>{TT[d.status]?.[0] ?? d.status}</span>{d.rejectReason && <div className="mh-bad" style={{ fontSize: 11 }}>Từ chối: {d.rejectReason}</div>}{d.cancelReason && <div className="muted" style={{ fontSize: 11 }}>Huỷ: {d.cancelReason}</div>}</td>
              <td className="muted" style={{ fontSize: 12 }}>{d.createdBy}{d.approvedBy ? ` · duyệt: ${d.approvedBy} ${dmy(d.approvedAt)}` : d.submittedBy ? ` · gửi: ${d.submittedBy}` : ''}</td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {d.status === 'draft' && coSua && <><button className="btn btn-xs" onClick={() => setMo({ ...d })}>Sửa</button> <button className="btn btn-xs btn-primary" disabled={lam.isPending} onClick={() => void chuyen(d, 'submit')}>Gửi duyệt</button> </>}
                {d.status === 'pending' && coDuyet && <><button className="btn btn-xs btn-primary" disabled={lam.isPending} onClick={() => void chuyen(d, 'approve')}>Duyệt</button> <button className="btn btn-xs" onClick={() => void chuyen(d, 'reject')}>Từ chối</button> </>}
                {coSua && d.status !== 'cancelled' && <button className="btn btn-xs" title="Lập đăng ký cho đơn vị khác với cùng cấu hình (không chép chứng từ, công nợ, lịch sử)" disabled={!choLap} onClick={() => setMo(moiTu(d))}><Copy size={11} /> Sao chép</button>}
                {((coSua && (d.status === 'draft' || d.status === 'pending')) || (coDuyet && d.status === 'approved')) && <> <button className="btn btn-xs" onClick={() => void chuyen(d, 'cancel')}>Huỷ</button></>}
              </td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={11} className="muted">Chưa có đơn vị đăng ký áp dụng.</td></tr>}
        </tbody>
      </table>
      {mo && <DangKyForm contract={contract} value={mo} daCo={song.map((r) => r.branchCode)} onClose={() => setMo(null)} />}
    </div>
  );
}

export function DangKyForm({ contract, value, daCo, onClose, khoaDonVi }: { contract: ContractRow; value: DangKyFormValue; daCo: string[]; onClose: () => void; /** Màn chi nhánh: đơn vị khoá theo chi nhánh đang xem. */ khoaDonVi?: boolean }) {
  const qc = useQueryClient();
  const [v, setV] = useState<DangKyFormValue>(value);
  const set = (p: Partial<DangKyFormValue>) => setV({ ...v, ...p });
  const branches = useBranches().data ?? [];
  const pol = useQuery({ queryKey: ['mua-hang', 'policies-raw'], queryFn: () => api.get<Policy[]>(`${P}/policies`) });
  // [2026-11-30 12:30 AM Nguyễn Văn Thủy] HD — GĐ11: form gọn — hạn mức đơn vị ≤ hạn mức cả hợp đồng; hạn mức mua / đặt hàng ẩn sau nút; hạn TT trống = theo hợp đồng (đóng góp)
  const cuaHd = (pol.data ?? []).filter((p) => p.scope.contractCode === contract.code && p.isActive);
  const khung = cuaHd.filter((p) => p.kind !== 'credit_limit' && p.kind !== 'payment_term');
  const hmHd = cuaHd.filter((p) => p.kind === 'credit_limit').map((p) => Number((p.rule as { limit?: number }).limit ?? 0)).filter((n) => n > 0).sort((a, z) => z - a)[0] ?? null;
  const capHm = contract.branchCreditMax ?? hmHd;
  const [themHm, setThemHm] = useState(Boolean(value.purchaseLimit || value.orderLimit));
  const [canh, setCanh] = useState<string[]>([]);
  const ghi = useMutation({
    mutationFn: () => api.put<{ id: string; warnings: string[] }>(`${P}/contract-applications`, { ...v, allocatedValue: v.allocatedValue || null, creditLimit: v.creditLimit || null, purchaseLimit: v.purchaseLimit || null, orderLimit: v.orderLimit || null }),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract-applications'] }); if (r.warnings?.length) setCanh(r.warnings); else onClose(); },
    onError: (e) => ghiLoiForm('purchase/contract-applications', [errorText(e)], { key: `${contract.code}/${v.branchCode}`, code: 'HD-DK-GHI' }),
  });
  const cay = useCayDonVi();
  // Đơn vị được đăng ký: trong phạm vi hợp đồng (gồm đơn vị con của đơn vị ghi trong phạm vi), chưa có đăng ký.
  const chon = contract.branchCodes.length ? [...new Set(contract.branchCodes.flatMap((p) => [p, ...cay.conCua(p)]))] : branches.map((b) => b.code);
  const duoc = chon.filter((c) => c === v.branchCode || !daCo.includes(c));
  const vuotKhung = Boolean(capHm && (v.creditLimit ?? 0) > capHm);
  const [daBam, setDaBam] = useState(false);
  const loiDv = daBam && !v.branchCode ? 'Chọn đơn vị' : null;
  const loiHm = vuotKhung ? `Tối đa ${vnd(capHm)} đ (${contract.branchCreditMax ? 'khung HO' : 'hạn mức cả hợp đồng'})` : null;
  const loiNgay = v.validFrom && v.validTo && v.validTo < v.validFrom ? 'Phải từ ngày áp dụng từ trở đi' : null;
  const thieu = !v.branchCode ? 'Chọn đơn vị' : loiHm || loiNgay ? 'Sửa ô báo đỏ' : '';
  return (
    <Modal wide title={v.id ? `Đăng ký thực hiện — ${v.branchCode} · hợp đồng ${contract.code}` : `Đăng ký thực hiện hợp đồng ${contract.code}${v.copiedFrom ? ` (sao chép từ ${v.copiedFrom})` : ''}`} onClose={onClose} helpKey="hop-dong-dang-ky"
      footer={<>{(thieu || canh.length > 0) && <span className={canh.length ? '' : 'muted'} style={{ marginRight: 'auto', fontSize: 12, color: canh.length ? '#b06a00' : undefined }}>{canh.length ? `Đã ghi. ${canh.join('; ')}` : thieu}</span>}
        {!canh.length && <button className="btn btn-primary" disabled={ghi.isPending} onClick={() => { setDaBam(true); if (!thieu) ghi.mutate(); }}>Lưu nháp</button>}<button className="btn" onClick={onClose}>{canh.length ? 'Đóng' : 'Thoát'}</button></>}>
      <ErrorBox error={ghi.error ? errorText(ghi.error) : null} />
      <Field label="Đơn vị (*)" error={loiDv} tip="Chi nhánh / shop đăng ký; chỉ hiện đơn vị trong danh sách chi nhánh của hợp đồng và chưa đăng ký">
        <ChonDonViCay value={v.branchCode} allowed={duoc} width={420} disabled={Boolean(v.id) || khoaDonVi} title={v.id ? 'Không đổi đơn vị của đăng ký đã lập — huỷ rồi đăng ký cho đơn vị khác' : khoaDonVi ? 'Đăng ký cho đơn vị đang xem' : undefined} onChange={(c) => set({ branchCode: c })} />
      </Field>
      <Field label="Giá trị phân bổ (chưa thuế)" tip="Phần giá trị hợp đồng giao cho đơn vị; tổng các đơn vị không vượt giá trị hợp đồng khi hợp đồng là hạn mức cứng"><NumInput value={v.allocatedValue ?? 0} decimals={0} onChange={(n) => set({ allocatedValue: n || null })} /></Field>
      <Field label="Hạn mức công nợ" error={loiHm} tip={`Dư nợ phải trả tối đa của đơn vị theo hợp đồng (bỏ trống = không đặt)${capHm ? ` — không vượt ${vnd(capHm)} đ` : ''}`}><NumInput value={v.creditLimit || null} placeholder={capHm ? `Tối đa ${vnd(capHm)}` : 'Không giới hạn'} decimals={0} onChange={(n) => set({ creditLimit: n || null })} /></Field>
      <Field label="Thời hạn thanh toán (ngày)" tip="Trống = theo điều khoản thanh toán của hợp đồng; nhập khi đơn vị này được hạn khác"><NumInput value={v.paymentTermDays || null} placeholder={contract.paymentTermDays ? `Theo hợp đồng: ${contract.paymentTermDays} ngày` : 'Theo hợp đồng'} decimals={0} onChange={(n) => set({ paymentTermDays: n || null })} /></Field>
      {themHm ? <>
        <Field label="Hạn mức mua hàng / kỳ" tip="Tổng giá trị nhập tối đa trong một kỳ (bỏ trống = không đặt)">
          <div style={{ display: 'flex', gap: 4 }}><NumInput value={v.purchaseLimit ?? 0} decimals={0} onChange={(n) => set({ purchaseLimit: n || null })} />
            <select className="select input" style={{ width: 90 }} value={v.purchasePeriod} onChange={(e) => set({ purchasePeriod: e.target.value })}>{Object.entries(KY).map(([k, l]) => <option key={k} value={k}>/ {l}</option>)}</select></div>
        </Field>
        <Field label="Hạn mức đặt hàng" tip="Giá trị đơn đặt chưa nhận + đang chờ duyệt tối đa (bỏ trống = không đặt)"><NumInput value={v.orderLimit ?? 0} decimals={0} onChange={(n) => set({ orderLimit: n || null })} /></Field>
      </> : <div className="field"><label>&nbsp;</label><button type="button" className="btn btn-sm" style={{ alignSelf: 'flex-start', width: 'auto' }} title="Giới hạn giá trị nhập trong tuần / tháng / quý, hoặc giá trị đơn đặt đang mở của đơn vị" onClick={() => setThemHm(true)}>+ Hạn mức mua / đặt hàng</button></div>}
      <Field label="Áp dụng từ"><input className="input" type="date" value={v.validFrom ?? ''} min={contract.startDate ?? undefined} max={contract.endDate ?? undefined} onChange={(e) => set({ validFrom: e.target.value || null })} /></Field>
      <Field label="Áp dụng đến" error={loiNgay}><input className="input" type="date" value={v.validTo ?? ''} min={contract.startDate ?? undefined} max={contract.endDate ?? undefined} onChange={(e) => set({ validTo: e.target.value || null })} /></Field>
      {khung.length > 0 && <div className="field full">
        <label>Chính sách áp dụng (trong khung hợp đồng)</label>
        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>{khung.map((p) => (
          <label key={p.code} className="checkbox" title={p.name}><input type="checkbox" checked={v.policyCodes.includes(p.code)} onChange={(e) => set({ policyCodes: e.target.checked ? [...v.policyCodes, p.code] : v.policyCodes.filter((c) => c !== p.code) })} /> {p.code} — {p.name}</label>
        ))}</div>
      </div>}
      <Field label="Ghi chú" full><input className="input" value={v.note} onChange={(e) => set({ note: e.target.value })} /></Field>
    </Modal>
  );
}
