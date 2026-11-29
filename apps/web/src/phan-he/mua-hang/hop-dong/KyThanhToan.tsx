// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ2 tài liệu 30: bước Kỳ thanh toán của hợp đồng (thuê, dịch vụ, vận chuyển, sàn, vay…) — dùng lại lịch thanh toán
// contract_schedules (đề nghị thanh toán lập theo kỳ); chia đều nhanh theo số kỳ; kỳ đã trả giữ nguyên (đóng góp)
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { ErrorBox, Loading, NumInput } from '@/components/ui';
import { vnd } from '../du-lieu';

interface Ky { seq: number; dueDate: string; amount: number; taxAmount: number; description: string; status: 'pending' | 'paid' | 'cancelled'; paidDate: string | null; paidRef: string }
const TRANG_THAI: Record<Ky['status'], string> = { pending: 'Chưa trả', paid: 'Đã trả', cancelled: 'Huỷ' };
const congThang = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00`); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };

export function KyThanhToan({ code, value, readOnly }: { code: string; value: number | null; readOnly?: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['contract-schedules', code], queryFn: () => api.get<Ky[]>(`/api/v1/contracts/${encodeURIComponent(code)}/schedules`) });
  const [rows, setRows] = useState<Ky[] | null>(null);
  const [sua, setSua] = useState(false);
  const [chia, setChia] = useState({ soKy: 12, tu: new Date().toISOString().slice(0, 10), cachThang: 1 });
  useEffect(() => { if (q.data && !sua) setRows(q.data); }, [q.data, sua]);
  const ghi = useMutation({
    mutationFn: (list: Ky[]) => api.put(`/api/v1/contracts/${encodeURIComponent(code)}/schedules`, { schedules: list.map((k, i) => ({ ...k, seq: i + 1 })) }),
    onSuccess: () => { setSua(false); void qc.invalidateQueries({ queryKey: ['contract-schedules'] }); },
  });
  if (!rows) return q.error ? <ErrorBox error={errorText(q.error)} /> : <Loading />;
  const set = (i: number, p: Partial<Ky>) => setRows(rows.map((k, j) => (j === i ? { ...k, ...p } : k)));
  const daTra = rows.filter((k) => k.status === 'paid');
  const chiaDeu = () => {
    const con = Math.max(0, (value ?? 0) - daTra.reduce((t, k) => t + k.amount, 0));
    const moi = Array.from({ length: chia.soKy }, (_, i) => ({ seq: 0, dueDate: congThang(chia.tu, i * chia.cachThang), amount: i < chia.soKy - 1 ? Math.round(con / chia.soKy) : con - Math.round(con / chia.soKy) * (chia.soKy - 1), taxAmount: 0, description: `Kỳ ${daTra.length + i + 1}`, status: 'pending' as const, paidDate: null, paidRef: '' }));
    setRows([...daTra, ...moi]);
  };
  const tong = rows.filter((k) => k.status !== 'cancelled').reduce((t, k) => t + k.amount, 0);
  return (
    <div>
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
        <span>Tổng các kỳ: <b>{vnd(tong)}</b>{value ? <> / giá trị hợp đồng <b>{vnd(value)}</b>{Math.abs(tong - value) >= 1 && <span className="mh-warn"> (lệch {vnd(tong - value)})</span>}</> : null}</span>
        <span style={{ flex: 1 }} />
        {!readOnly && !sua && <button className="btn btn-primary btn-sm" onClick={() => setSua(true)}>Sửa</button>}
        {sua && <>
          <span className="muted" style={{ fontSize: 12 }}>Chia đều phần chưa trả:</span>
          <NumInput style={{ width: 60 }} value={chia.soKy} decimals={0} onChange={(n) => setChia({ ...chia, soKy: Math.max(1, Math.min(120, n ?? 1)) })} /> kỳ, từ
          <input className="input" type="date" style={{ width: 140 }} value={chia.tu} onChange={(e) => setChia({ ...chia, tu: e.target.value })} />, cách
          <NumInput style={{ width: 50 }} value={chia.cachThang} decimals={0} onChange={(n) => setChia({ ...chia, cachThang: Math.max(1, Math.min(12, n ?? 1)) })} /> tháng
          <button className="btn btn-sm" disabled={!value} title={value ? 'Thay các kỳ chưa trả bằng các kỳ chia đều' : 'Nhập giá trị hợp đồng ở bước 1 trước'} onClick={chiaDeu}>Chia</button>
          <button className="btn btn-primary btn-sm" disabled={ghi.isPending || rows.some((k) => !k.dueDate)} title={rows.some((k) => !k.dueDate) ? "Còn kỳ chưa có ngày đến hạn — nhập ngày rồi Ghi" : undefined} onClick={() => ghi.mutate(rows)}>Ghi</button>
          <button className="btn btn-sm" onClick={() => { setSua(false); setRows(q.data ?? []); }}>Huỷ</button>
        </>}
      </div>
      <ErrorBox error={ghi.error ? errorText(ghi.error) : null} />
      <table className="mh-mini" style={{ width: '100%' }}>
        <thead><tr><th>Kỳ</th><th>Đến hạn</th><th>Diễn giải</th><th className="num">Số tiền (chưa thuế)</th><th className="num">Thuế</th><th>Tình trạng</th><th>Đã trả ngày / chứng từ</th>{sua && <th />}</tr></thead>
        <tbody>
          {rows.map((k, i) => {
            const khoa = !sua || k.status === 'paid';
            return (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>{khoa ? k.dueDate.split('-').reverse().join('/') : <input className="input" type="date" value={k.dueDate} onChange={(e) => set(i, { dueDate: e.target.value })} />}</td>
                <td>{khoa ? k.description : <input className="input" value={k.description} onChange={(e) => set(i, { description: e.target.value })} />}</td>
                <td className="num">{khoa ? vnd(k.amount) : <NumInput value={k.amount} decimals={0} onChange={(n) => set(i, { amount: n ?? 0 })} />}</td>
                <td className="num">{khoa ? vnd(k.taxAmount) : <NumInput value={k.taxAmount} decimals={0} onChange={(n) => set(i, { taxAmount: n ?? 0 })} />}</td>
                <td><span className={`badge ${k.status === 'paid' ? 'badge-ok' : k.status === 'cancelled' ? 'badge-gray' : k.dueDate < new Date().toISOString().slice(0, 10) ? 'badge-bad' : 'badge-warn'}`}>{k.status === 'pending' && k.dueDate < new Date().toISOString().slice(0, 10) ? 'Quá hạn' : TRANG_THAI[k.status]}</span></td>
                <td className="muted" style={{ fontSize: 12 }}>{k.paidDate ? k.paidDate.split('-').reverse().join('/') : ''} {k.paidRef}</td>
                {sua && <td>{k.status !== 'paid' && <button type="button" className="btn btn-xs btn-ghost" title="Bỏ kỳ này" onClick={() => setRows(rows.filter((_, j) => j !== i))}><X size={11} /></button>}</td>}
              </tr>
            );
          })}
          {!rows.length && <tr><td colSpan={sua ? 8 : 7} className="muted">Chưa có kỳ thanh toán — bấm Sửa, chia đều theo số kỳ hoặc thêm từng kỳ.</td></tr>}
        </tbody>
      </table>
      {sua && <button type="button" className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => setRows([...rows, { seq: 0, dueDate: rows.at(-1)?.dueDate ? congThang(rows.at(-1)!.dueDate, 1) : new Date().toISOString().slice(0, 10), amount: 0, taxAmount: 0, description: `Kỳ ${rows.length + 1}`, status: 'pending', paidDate: null, paidRef: '' }])}><Plus size={13} /> Thêm kỳ</button>}
      <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Kỳ đã trả giữ nguyên. Đến hạn lập <b>Đề nghị thanh toán</b> theo kỳ; theo dõi tất cả kỳ ở báo cáo Lịch thanh toán hợp đồng (HD01).</div>
    </div>
  );
}
