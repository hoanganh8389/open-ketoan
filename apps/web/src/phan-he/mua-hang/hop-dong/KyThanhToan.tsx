// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ2 tài liệu 30: bước Kỳ thanh toán của hợp đồng (thuê, dịch vụ, vận chuyển, sàn, vay…) — dùng lại lịch thanh toán
// contract_schedules (đề nghị thanh toán lập theo kỳ); chia đều nhanh theo số kỳ; kỳ đã trả giữ nguyên (đóng góp)
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { ErrorBox, Field, Loading, Modal, NumInput } from '@/components/ui';
import { vnd } from '../du-lieu';
import { RequestDialog } from '@/features/catalog/ContractSchedulesPage';
import { useHoiLyDo } from '@/components/HopLyDo';
import { NgayInput } from '@/components/NgayInput';
import { useNavigate } from 'react-router-dom';
import { BangDong } from '@/components/khung';
import { useT } from '@bizcity/web-shell/i18n';
import { date as ngayVN } from '@/lib/format';

interface Recon { revenue: number; fee: number; other: number; net: number; note: string; by: string; at: string }
interface Ky { id?: string; seq: number; dueDate: string; amount: number; taxAmount: number; description: string; status: 'pending' | 'paid' | 'cancelled'; paidDate: string | null; paidRef: string;
  acceptedAt?: string | null; acceptedBy?: string; acceptanceNote?: string; recon?: Recon | null; paymentRequestNo?: string; paymentRequestStatus?: string;
  /** [2026-12-14 06:00 PM Nguyễn Văn Thủy] UXMH — 0244 mốc sử dụng dịch vụ + thẻ chi phí chờ phân bổ đã lập từ kỳ (đóng góp) */
  serviceFrom?: string | null; serviceTo?: string | null; cards?: { code: string; status: string }[];
  /** Chứng từ đã ghi sổ Nợ 242 của NCC hợp đồng chưa lập thẻ (nguồn ghi nhận). */ sources?: { docNo: string; docDate: string; amount: number }[] }
/** [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9: cờ loại hợp đồng + thông tin hợp đồng dùng cho nghiệm thu, đối soát, cọc, yêu cầu thanh toán (đóng góp) */
export interface KyCo { hasAcceptance?: boolean; hasReconcile?: boolean; hasDeposit?: boolean; group?: string }
export interface KyHd { partnerCode: string; partnerName: string; deposit: number | null; startDate: string | null; custom?: Record<string, string> }
const TRANG_THAI: Record<Ky['status'], string> = { pending: 'Chưa trả', paid: 'Đã trả', cancelled: 'Huỷ' };
const congThang = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00`); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };

export function KyThanhToan({ code, value, readOnly, co = {}, hd, batDauSua, hieuLuc }: { code: string; value: number | null; readOnly?: boolean; co?: KyCo; hd?: KyHd; /** Hợp đồng đã duyệt, đang hiệu lực (đủ điều kiện lập thẻ chi phí từ kỳ). */ hieuLuc?: boolean; /** Mở sẵn chế độ sửa (bấm Lập thủ công khi chưa có kỳ). */ batDauSua?: boolean }) {
  const { t } = useT();
  const qc = useQueryClient();
  const [ycFor, setYcFor] = useState<Ky | null>(null);
  const [dsFor, setDsFor] = useState<Ky | null>(null);
  const [loi, setLoi] = useState('');
  const lam = useMutation({
    mutationFn: ({ id, path, body }: { id: string; path: string; body: object }) => api.patch(`/api/v1/contract-schedules/${id}/${path}`, body),
    onSuccess: () => { setLoi(''); void qc.invalidateQueries({ queryKey: ['contract-schedules'] }); },
    onError: (e) => setLoi(errorText(e)),
  });
  const lyDo = useHoiLyDo();
  const nghiemThu = async (k: Ky, accepted: boolean) => {
    if (!k.id) return;
    if (accepted) { const note = await lyDo.hoi({ title: `Nghiệm thu kỳ ${k.seq}`, label: 'Biên bản nghiệm thu', placeholder: 'Số / nội dung biên bản, vd BB nghiệm thu số 01/11', okText: 'Nghiệm thu' }); if (!note) return; lam.mutate({ id: k.id, path: 'acceptance', body: { accepted: true, note } }); }
    else if (window.confirm(`Bỏ nghiệm thu kỳ ${k.seq}?`)) lam.mutate({ id: k.id, path: 'acceptance', body: { accepted: false } });
  };
  const laBan = co.group === 'sale';
  const navigate = useNavigate();
  // [2026-12-14 09:40 PM Nguyễn Văn Thủy] CPTT — nguồn Nợ 242 đã tự ghép cho từng kỳ (cùng hàm với cảnh báo ở ACC23) (đóng góp)
  const choQ = useQuery({ queryKey: ['assets', 'ky-cho-lap-the', code], queryFn: () => api.get<{ rows: { seq: number; lyDo: string; nguon: { eventId: string; lineNo: number; docNo: string } | null }[] }>('/api/v1/assets/ky-cho-lap-the', { contractCode: code }) });
  const choCua = (seq: number) => choQ.data?.rows.find((x) => x.seq === seq);
  const q = useQuery({ queryKey: ['contract-schedules', code], queryFn: () => api.get<Ky[]>(`/api/v1/contracts/${encodeURIComponent(code)}/schedules`) });
  const [rows, setRows] = useState<Ky[] | null>(null);
  const [sua, setSua] = useState(Boolean(batDauSua) && !readOnly);
  const [chia, setChia] = useState({ soKy: 12, tu: new Date().toISOString().slice(0, 10), cachThang: 1 });
  // mở sẵn chế độ sửa (Lập thủ công) thì vẫn nạp danh sách lần đầu
  useEffect(() => { if (q.data && (!sua || rows === null)) setRows(q.data); }, [q.data, sua]); // eslint-disable-line react-hooks/exhaustive-deps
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
      {lyDo.hop}
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
        <span>Tổng các kỳ: <b>{vnd(tong)}</b>{value ? <> / giá trị hợp đồng <b>{vnd(value)}</b>{Math.abs(tong - value) >= 1 && <span className="mh-warn"> (lệch {vnd(tong - value)})</span>}</> : null}</span>
        <span style={{ flex: 1 }} />
        {!readOnly && !sua && <button className="btn btn-primary btn-sm" onClick={() => setSua(true)}>Sửa</button>}
        {sua && <>
          <span className="muted" style={{ fontSize: 12 }}>Chia đều phần chưa trả:</span>
          <NumInput style={{ width: 60 }} value={chia.soKy} decimals={0} onChange={(n) => setChia({ ...chia, soKy: Math.max(1, Math.min(120, n ?? 1)) })} /> kỳ, từ
          <NgayInput className="input" style={{ width: 140 }} value={chia.tu} onChange={(e) => setChia({ ...chia, tu: e.target.value })} />,
          {/* [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — mục 7: chu kỳ thanh toán định kỳ chọn sẵn; đổi chu kỳ gợi ý số kỳ cho một năm (đóng góp) */}
          <select className="select input" style={{ width: 120 }} title="Chu kỳ thanh toán" value={chia.cachThang} onChange={(e) => { const c = Number(e.target.value); setChia({ ...chia, cachThang: c, soKy: Math.max(1, Math.round(12 / c)) }); }}>
            {[[1, 'Hằng tháng'], [2, '2 tháng'], [3, 'Hằng quý'], [6, '6 tháng'], [12, 'Hằng năm']].map(([n, l]) => <option key={n} value={n}>{l}</option>)}
          </select>
          <button className="btn btn-sm" disabled={!value} title={value ? 'Thay các kỳ chưa trả bằng các kỳ chia đều' : 'Nhập giá trị hợp đồng ở bước 1 trước'} onClick={chiaDeu}>Chia</button>
          <button className="btn btn-primary btn-sm" disabled={ghi.isPending || rows.some((k) => !k.dueDate)} title={rows.some((k) => !k.dueDate) ? "Còn kỳ chưa có ngày đến hạn — nhập ngày rồi Ghi" : undefined} onClick={() => ghi.mutate(rows)}>Ghi</button>
          <button className="btn btn-sm" onClick={() => { setSua(false); setRows(q.data ?? []); }}>Huỷ</button>
        </>}
      </div>
      <ErrorBox error={ghi.error ? errorText(ghi.error) : null} />
      <BangDong
        rows={rows}
        rowKey={(_k, i) => String(i)}
        trong="Chưa có kỳ thanh toán — bấm Sửa, chia đều theo số kỳ hoặc thêm từng kỳ."
        cot={[
          { key: 'ky', ten: 'Kỳ', o: (_k, i) => i + 1 },
          { key: 'han', ten: 'Đến hạn', o: (k, i) => (!sua || k.status === 'paid' ? k.dueDate.split('-').reverse().join('/') : <NgayInput className="input" value={k.dueDate} onChange={(e) => set(i, { dueDate: e.target.value })} />) },
          { key: 'dg', ten: 'Diễn giải', o: (k, i) => (!sua || k.status === 'paid' ? k.description : <input className="input" aria-label={t('ketoan:voucher.description')} value={k.description} onChange={(e) => set(i, { description: e.target.value })} />) },
          { key: 'sd', ten: 'Sử dụng từ – đến', title: 'Thời gian sử dụng dịch vụ của kỳ (thuê nhà, bảo hiểm…) — mốc phân bổ chi phí', o: (k, i) => (!sua ? (k.serviceFrom ? `${k.serviceFrom.split('-').reverse().join('/')} – ${k.serviceTo ? k.serviceTo.split('-').reverse().join('/') : ''}` : '')
            : <span className="row" style={{ gap: 4 }}><NgayInput className="input" value={k.serviceFrom ?? ''} onChange={(e) => set(i, { serviceFrom: e.target.value || null })} /><NgayInput className="input" value={k.serviceTo ?? ''} onChange={(e) => set(i, { serviceTo: e.target.value || null })} /></span>) },
          { key: 'tien', ten: 'Số tiền (chưa thuế)', so: true, o: (k, i) => (!sua || k.status === 'paid' ? vnd(k.amount) : <NumInput value={k.amount} decimals={0} onChange={(n) => set(i, { amount: n ?? 0 })} />) },
          { key: 'thue', ten: 'Thuế', so: true, o: (k, i) => (!sua || k.status === 'paid' ? vnd(k.taxAmount) : <NumInput value={k.taxAmount} decimals={0} onChange={(n) => set(i, { taxAmount: n ?? 0 })} />) },
          { key: 'tt', ten: 'Tình trạng', o: (k) => <span className={`badge ${k.status === 'paid' ? 'badge-ok' : k.status === 'cancelled' ? 'badge-gray' : k.dueDate < new Date().toISOString().slice(0, 10) ? 'badge-bad' : 'badge-warn'}`}>{k.status === 'pending' && k.dueDate < new Date().toISOString().slice(0, 10) ? 'Quá hạn' : TRANG_THAI[k.status]}</span> },
          { key: 'tra', ten: 'Đã trả ngày / chứng từ', oClass: () => 'muted', o: (k) => <span style={{ fontSize: 12 }}>{k.paidDate ? k.paidDate.split('-').reverse().join('/') : ''} {k.paidRef}</span> },
          { key: 'nt', ten: 'Nghiệm thu', title: 'Kỳ phải nghiệm thu mới lập yêu cầu thanh toán', an: sua || !co.hasAcceptance, o: (k) => <span style={{ fontSize: 12 }}>{k.acceptedAt
                  ? <><span className="badge badge-ok" title={`${k.acceptanceNote ?? ''} — ${k.acceptedBy ?? ''} ${ngayVN(k.acceptedAt)}`}>Đã nghiệm thu</span>{!readOnly && k.status === 'pending' && !k.paymentRequestNo && <> <button className="btn btn-xs" onClick={() => void nghiemThu(k, false)}>Bỏ</button></>}</>
                  : k.status === 'pending' && !readOnly && k.id ? <button className="btn btn-xs btn-primary" disabled={lam.isPending} onClick={() => void nghiemThu(k, true)}>Nghiệm thu</button> : <span className="muted">—</span>}</span> },
          { key: 'ds', ten: 'Đối soát (còn thu)', title: 'Doanh thu − phí − khấu trừ = còn thu', so: true, an: sua || !co.hasReconcile, o: (k) => <span style={{ fontSize: 12 }}>{k.recon ? <span title={`Doanh thu ${vnd(k.recon.revenue)} − phí ${vnd(k.recon.fee)} − khấu trừ ${vnd(k.recon.other)}${k.recon.note ? ` · ${k.recon.note}` : ''}`}>{vnd(k.recon.net)}</span> : <span className="muted">chưa</span>}
                  {!readOnly && k.status === 'pending' && k.id && <> <button className="btn btn-xs" onClick={() => setDsFor(k)}>{k.recon ? 'Sửa' : 'Đối soát'}</button></>}</span> },
          { key: 'yc', ten: 'Yêu cầu thanh toán', an: sua || laBan, o: (k) => <span style={{ fontSize: 12 }}>{k.paymentRequestNo ? <span className="mono" title={`Tình trạng: ${k.paymentRequestStatus}`}>{k.paymentRequestNo}</span>
                  : k.status === 'pending' && !readOnly && k.id && hd ? <button className="btn btn-xs" disabled={Boolean(co.hasAcceptance && !k.acceptedAt)} title={co.hasAcceptance && !k.acceptedAt ? 'Nghiệm thu kỳ trước rồi mới lập yêu cầu thanh toán' : 'Lập yêu cầu thanh toán (CN05) cho kỳ này'} onClick={() => setYcFor(k)}>Lập yêu cầu TT</button> : null}</span> },
          { key: 'cp', ten: 'Chi phí chờ phân bổ', title: 'Thẻ chi phí chờ phân bổ (ACC23) lập từ kỳ', an: sua || laBan, o: (k) => <span style={{ fontSize: 12 }}>{k.cards?.length
                  ? k.cards.map((c) => <button key={c.code} type="button" className="btn btn-xs" title={`Mở thẻ ${c.code} (ACC23)`} onClick={() => navigate(`/tai-san/chi-phi-tra-truoc?the=${encodeURIComponent(c.code)}`)}>Mở thẻ chi phí đã liên kết</button>)
                  : (() => {
                    const cho = choCua(k.seq);
                    const nguon = cho ? (cho.nguon ? [{ docNo: cho.nguon.docNo, docDate: '', amount: 0 }] : []) : k.sources ?? [];
                    const ly = !hieuLuc ? 'hợp đồng chưa duyệt / chưa hiệu lực' : !k.serviceFrom || !k.serviceTo ? 'kỳ chưa có thời gian sử dụng (bấm Sửa lịch, ghi Sử dụng từ – đến)' : k.status === 'cancelled' ? 'kỳ đã huỷ' : !k.id ? 'lưu lịch trước' : '';
                    // [2026-12-14 08:10 PM Nguyễn Văn Thủy] CPTT — bước 2: chưa có chứng từ đã ghi sổ Nợ 242 của NCC → "Chờ chứng từ" kèm lý do; có thì bấm số chứng từ để mở (đóng góp)
                    if (!ly && !nguon.length) return <span className="text-bad" title={`Chưa có chứng từ đã ghi sổ Nợ 242 của ${hd?.partnerName ?? 'nhà cung cấp'} (phiếu chi, phiếu kế toán hoặc chứng từ mua Nợ 242 / Có 331, 111, 112) — lập và ghi sổ chứng từ đó trước`}>Chờ chứng từ Nợ 242</span>;
                    return <span className="row" style={{ gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-xs" disabled={Boolean(ly) || readOnly} title={ly ? `Chưa đủ điều kiện lập thẻ: ${ly}` : 'Lập thẻ chi phí chờ phân bổ từ kỳ này: chọn chứng từ đã ghi sổ Nợ 242 làm nguồn, hợp đồng / kỳ / thời gian sử dụng điền sẵn'}
                        onClick={() => navigate(`/tai-san/chi-phi-tra-truoc?lap-tu-hd=${encodeURIComponent(code)}&ky=${k.seq}${hd?.partnerCode ? `&ncc=${encodeURIComponent(hd.partnerCode)}` : ''}${cho?.nguon ? `&nguon=${cho.nguon.eventId}:${cho.nguon.lineNo}` : ''}`)}>Lập thẻ chi phí chờ phân bổ</button>
                      {!ly && nguon.slice(0, 2).map((n) => <button key={n.docNo} type="button" className="ct-link mono" title={`Mở chứng từ nguồn ${n.docNo}`} onClick={() => navigate(`/he-thong/so-chung-tu?q=${encodeURIComponent(n.docNo)}&xem=danh-sach&trang-thai=all`)}>{n.docNo}</button>)}
                    </span>;
                  })()}</span> },
          { key: 'bo', ten: '', an: !sua, o: (k, i) => <>{k.status !== 'paid' && !(rows.some((x, j) => j >= i && x.cards?.length)) && <button type="button" className="btn btn-xs btn-ghost" title="Bỏ kỳ này" onClick={() => setRows(rows.filter((_, j) => j !== i))}><X size={11} /></button>}</> },
        ]}
      />
      {/* [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9: hợp đồng có cọc — thêm một kỳ Đặt cọc đúng số tiền cọc (đóng góp) */}
      {sua && co.hasDeposit && Number(hd?.deposit) > 0 && !rows.some((k) => /^đặt cọc/i.test(k.description)) && <button type="button" className="btn btn-sm" style={{ marginTop: 6, marginRight: 6 }} onClick={() => setRows([{ seq: 0, dueDate: hd?.startDate || new Date().toISOString().slice(0, 10), amount: Number(hd!.deposit), taxAmount: 0, description: 'Đặt cọc', status: 'pending', paidDate: null, paidRef: '' }, ...rows])}><Plus size={13} /> Kỳ đặt cọc ({vnd(Number(hd!.deposit))})</button>}
      {sua && <button type="button" className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => setRows([...rows, { seq: 0, dueDate: rows.at(-1)?.dueDate ? congThang(rows.at(-1)!.dueDate, 1) : new Date().toISOString().slice(0, 10), amount: 0, taxAmount: 0, description: `Kỳ ${rows.length + 1}`, status: 'pending', paidDate: null, paidRef: '' }])}><Plus size={13} /> Thêm kỳ</button>}
      <ErrorBox error={loi || null} />
      {ycFor && hd && ycFor.id && <RequestDialog row={{ id: ycFor.id, contractCode: code, partnerCode: hd.partnerCode, partnerName: hd.partnerName, seq: ycFor.seq, dueDate: ycFor.dueDate, amount: ycFor.amount, taxAmount: ycFor.taxAmount, description: ycFor.description, serviceFrom: ycFor.serviceFrom, serviceTo: ycFor.serviceTo }} onClose={() => { setYcFor(null); void qc.invalidateQueries({ queryKey: ['contract-schedules'] }); }} />}
      {dsFor && dsFor.id && <DoiSoatKy ky={dsFor} feePct={Number(String(hd?.custom?.['Phí / hoa hồng (%)'] ?? '').replace(',', '.')) || 0} onClose={() => setDsFor(null)} />}
      <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Kỳ đã trả giữ nguyên. Đến hạn lập <b>Đề nghị thanh toán</b> theo kỳ; theo dõi tất cả kỳ ở báo cáo Lịch thanh toán hợp đồng (HD01).</div>
    </div>
  );
}

// [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9: đối soát một kỳ — doanh thu, phí (gợi ý theo % phí của hợp đồng), khấu trừ khác → còn thu (đóng góp)
function DoiSoatKy({ ky, feePct, onClose }: { ky: Ky; feePct: number; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState({ revenue: ky.recon?.revenue ?? 0, fee: ky.recon?.fee ?? 0, other: ky.recon?.other ?? 0, note: ky.recon?.note ?? '' });
  const ghi = useMutation({
    mutationFn: () => api.patch(`/api/v1/contract-schedules/${ky.id}/reconcile`, v),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['contract-schedules'] }); onClose(); },
  });
  const con = v.revenue - v.fee - v.other;
  const loiSo = con < 0 ? 'Phí và khấu trừ lớn hơn doanh thu' : null;
  return (
    <Modal title={`Đối soát kỳ ${ky.seq} — ${ky.description}`} onClose={onClose} helpKey="hop-dong-doi-soat"
      footer={<><span style={{ marginRight: 'auto' }}>Còn thu: <b className={con < 0 ? 'mh-bad' : ''}>{vnd(con)}</b></span><button className="btn btn-primary" disabled={ghi.isPending || Boolean(loiSo) || !v.revenue} title={!v.revenue ? 'Nhập doanh thu' : loiSo ?? undefined} onClick={() => ghi.mutate()}>Ghi</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <ErrorBox error={ghi.error ? errorText(ghi.error) : null} />
      <Field label="Doanh thu kỳ"><NumInput value={v.revenue} decimals={0} onChange={(n) => setV({ ...v, revenue: n ?? 0, fee: feePct && !ky.recon ? Math.round(((n ?? 0) * feePct) / 100) : v.fee })} /></Field>
      <Field label="Phí sàn / hoa hồng" tip={feePct ? `Gợi ý ${feePct}% doanh thu theo hợp đồng` : 'Phí theo bảng đối soát của sàn'} error={loiSo}><NumInput value={v.fee} decimals={0} onChange={(n) => setV({ ...v, fee: n ?? 0 })} /></Field>
      <Field label="Khấu trừ khác" tip="Hoàn tiền, phí vận chuyển, khuyến mại sàn trừ…"><NumInput value={v.other} decimals={0} onChange={(n) => setV({ ...v, other: n ?? 0 })} /></Field>
      <Field label="Ghi chú / số bảng đối soát" full><input className="input" value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /></Field>
    </Modal>
  );
}
