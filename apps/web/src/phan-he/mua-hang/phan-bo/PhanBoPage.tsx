/**
 * PHÂN BỔ & GIÁ VỐN THỰC TẾ (MH07)
 *   Chi phí mua hàng: phiếu chi phí (vận chuyển, bốc xếp…) gắn phiếu nhập → phân bổ theo giá trị / số lượng, tổng khớp tới
 *   đồng → giá vốn trước / sau từng mã (khi duyệt: kho ghi điều chỉnh giá trị, SL 0). Cảnh báo chi phí chưa gắn phiếu nhập,
 *   một phiếu nhập có nhiều phiếu chi phí.
 *   Thưởng: các phiếu thưởng (MH06) và phần phân bổ theo mã.
 *   Giá vốn thực tế: giá gốc → CK → quà chia giá → chi phí → giá cuối từng mã của một phiếu nhập.
 */
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading } from '@/components/ui';
import { P, STATUS_LABEL, useMuaHang, useNames, vnd, type MhData, type StoredDoc } from '../du-lieu';
import { dmy } from '../chung';
import { pbCua, tienChiPhi } from '../du-lieu/chi-phi-mua';
import { ChonChungTu, OChonChungTu } from '../thanh-phan/ChonChungTu';
import { cotChiNhanh, cotHopDong, duoiCnHd, nhanHd } from '../thanh-phan/xuyenSuot';
import '../mua-hang.css';
import { BangNho } from '@/components/khung';

interface Alloc { cost: { docNo: string; amount?: number }; receipts: { docNo: string; docDate: string; partnerCode: string }[]; basis?: string; rows: { sku: string; name: string; qty: number; value: number; amount: number; ratio: number; unitBefore: number; unitAfter: number }[]; warnings: string[] }
interface Real { receipt: { docNo: string }; adjustments: { docNo: string; kind: string; amount?: number }[]; rows: { sku: string; name: string; qty: number; giftQty: number; gross: number; disc: number; before: number; cost: number; rebate: number }[] }

export function PhanBoPage() {
  const { data, isLoading } = useMuaHang();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'chi-phi';
  return (
    <>
      <PageHeader title="Phân bổ & giá vốn thực tế" code="MH07" helpKey="mua-hang-phan-bo" subtitle="Phân bổ chi phí mua hàng (tăng giá vốn), thưởng (giảm giá vốn) theo mã; giá thực tế từng mã sau CK, quà, chi phí" />
      <div className="card">
        <div className="tabs">
          {[['chi-phi', 'Chi phí mua hàng'], ['thuong', 'Thưởng giảm giá vốn'], ['gia-von', 'Giá vốn thực tế theo phiếu']].map(([k, l]) => <button key={k} className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setParams(k === 'chi-phi' ? {} : { tab: k! })}>{l}</button>)}
        </div>
        <div className="card-body">{isLoading || !data ? <Loading /> : tab === 'thuong' ? <Rebates data={data} /> : tab === 'gia-von' ? <RealCost data={data} /> : <Costs data={data} />}</div>
      </div>
    </>
  );
}

function Costs({ data }: { data: MhData }) {
  const names = useNames();
  // [2026-12-23 02:30 PM Nguyễn Văn Thủy] LOI-HDSD-#2 — gồm cả chứng từ mua dịch vụ, chi phí lập từ thẻ Chi phí của phiếu nhập (phân bổ vào phiếu nhập) (đóng góp)
  const costs = data.docs.filter((d) => d.status !== 'cancelled' && (d.kind === 'cost' || (d.kind === 'receipt' && pbCua(d).length > 0)));
  const [id, setId] = useState('');
  const cur = id || costs[0]?.id || '';
  const [basis, setBasis] = useState<'' | 'value' | 'qty'>('');
  const [pick, setPick] = useState(false);
  const q = useQuery({ queryKey: ['mua-hang', 'alloc', cur, basis], enabled: Boolean(cur), queryFn: () => api.get<Alloc>(`${P}/allocations/${cur}`, { basis: basis || undefined }) });
  if (!costs.length) return <div className="muted">Chưa có chứng từ chi phí mua hàng — mở phiếu nhập đã ghi sổ ở Chứng từ mua hàng (MH11) → thẻ Chi phí → + Lập chứng từ chi phí (hoặc Chọn chứng từ chi phí).</div>;
  const r = q.data;
  return (
    <>
      <div className="row" style={{ gap: 8, alignItems: 'flex-end', marginBottom: 8, flexWrap: 'wrap' }}>
        <div className="field" style={{ width: 460 }}><label>Phiếu chi phí</label>
          <OChonChungTu count={costs.length} onOpen={() => setPick(true)} placeholder="Chọn phiếu chi phí…"
            text={(() => { const d = costs.find((x) => x.id === cur); return d ? `${d.docNo} · ${dmy(d.docDate)} · ${names.partnerName(d.partnerCode)}${duoiCnHd(d, names)} · ${vnd(tienChiPhi(d))} · ${STATUS_LABEL[d.status]}` : undefined; })()} /></div>
        {pick && <ChonChungTu<StoredDoc> title="Chọn phiếu chi phí mua hàng" storageKey="mh-chon-chi-phi" rows={costs} rowKey={(d) => d.id} dateOf={(d) => d.docDate}
          searchOf={(d) => [d.docNo, d.note, d.partnerCode, names.partnerName(d.partnerCode)].join(' ')} onPick={(d) => setId(d.id)} onClose={() => setPick(false)}
          columns={[
            { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 120 },
            { key: 'docDate', header: 'Ngày chứng từ', width: 104, value: (d) => dmy(d.docDate) },
            { key: 'partner', header: 'Đơn vị nhận tiền', width: 220, value: (d) => names.partnerName(d.partnerCode) },
            cotChiNhanh<StoredDoc>(names), cotHopDong<StoredDoc>(),
            { key: 'refs', header: 'Phân bổ vào phiếu nhập', width: 200, value: (d) => data.docs.filter((x) => (d.kind === 'cost' ? d.refIds ?? [] : pbCua(d)).includes(x.id)).map((x) => `${x.docNo} (CN ${x.branchCode})`).join(', ') },
            { key: 'amount', header: 'Số tiền', type: 'money', width: 120, value: (d) => tienChiPhi(d) },
            { key: 'status', header: 'Trạng thái', width: 110, value: (d) => STATUS_LABEL[d.status] },
            { key: 'note', header: 'Ghi chú', width: 220, value: (d) => d.note ?? '' },
          ]} />}
        <div className="field"><label>Tiêu thức</label><select className="select input" value={basis || r?.basis || 'value'} onChange={(e) => setBasis(e.target.value as 'value')}><option value="value">Theo giá trị hàng</option><option value="qty">Theo số lượng</option></select></div>
        {r?.receipts.length ? <span className="muted" style={{ fontSize: 12 }}>→ phiếu nhập {r.receipts.map((x) => { const d = data.docs.find((y) => y.docNo === x.docNo); return <span key={x.docNo}><b>{x.docNo}</b>{d ? ` (CN ${d.branchCode} · ${nhanHd(d.contractCode)})` : ''} </span>; })}— NCC {r.receipts.map((x) => names.partnerName(x.partnerCode)).filter((v, i, a) => a.indexOf(v) === i).join(', ')}</span> : null}
      </div>
      {q.error && <ErrorBox error={errorText(q.error)} />}
      {r?.warnings.map((w, i) => <div key={i} className="mh-check warn">⚠ {w}</div>)}
      {q.isLoading ? <Loading /> : r && (
        <>
        {/* // [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); dòng Cộng tính trên mọi dòng của phiếu như cũ (đối chiếu với tiền phiếu chi phí), không theo dòng đang lọc (đóng góp) */}
        <BangNho rows={r.rows} rowKey={(l) => l.sku} footerLabel={r.rows.length ? 'Cộng' : false} columns={[
          { key: 'sku', header: 'Mã hàng', value: (l) => `${l.sku} ${l.name}`, render: (l) => <>{l.sku} <span className="muted">{l.name}</span></> },
          { key: 'qty', header: 'SL', className: 'num', render: (l) => l.qty, footer: () => r.rows.reduce((s, l) => s + l.qty, 0) },
          { key: 'value', header: 'Giá trị hàng', className: 'num', render: (l) => vnd(l.value), footer: () => vnd(r.rows.reduce((s, l) => s + l.value, 0)) },
          { key: 'ratio', header: 'Tỷ lệ', className: 'num', render: (l) => `${l.ratio}%`, footer: '100%' },
          { key: 'amount', header: 'Chi phí phân bổ', className: 'num', render: (l) => <b>{vnd(l.amount)}</b>,
            footer: () => <span className={r.rows.reduce((s, l) => s + l.amount, 0) === r.cost.amount ? 'mh-ok' : 'mh-bad'}><b>{vnd(r.rows.reduce((s, l) => s + l.amount, 0))}</b> / {vnd(r.cost.amount)}</span> },
          { key: 'unitBefore', header: 'Giá vốn / ĐVT trước', className: 'num', render: (l) => vnd(l.unitBefore) },
          { key: 'unitAfter', header: 'Giá vốn / ĐVT sau', className: 'num', render: (l) => <b>{vnd(l.unitAfter)}</b> },
        ]} />
        </>
      )}
      <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Khi duyệt phiếu chi phí: Nợ 1561 theo từng mã (kho ghi điều chỉnh giá trị, SL 0) · Nợ 1331 nếu có hoá đơn / Có 331 đơn vị dịch vụ. Giá vốn bình quân tự nhận phần tăng.</div>
    </>
  );
}

function Rebates({ data }: { data: MhData }) {
  const names = useNames();
  const docs = data.docs.filter((d) => d.kind === 'rebate' && d.status !== 'cancelled');
  if (!docs.length) return <div className="muted">Chưa có phiếu thưởng — tính ở màn "Tính thưởng cuối kỳ" (MH06), bấm "Tạo phiếu thưởng".</div>;
  return (
    <>
    {/* // [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
    <BangNho rows={docs} rowKey={(d) => d.id} columns={[
      { key: 'docNo', header: 'Phiếu', className: 'mono' },
      { key: 'docDate', header: 'Ngày', render: (d) => dmy(d.docDate) },
      { key: 'partnerCode', header: 'NCC', value: (d) => names.partnerName(d.partnerCode) },
      { key: 'branchCode', header: 'Chi nhánh' },
      { key: 'contractCode', header: 'Hợp đồng', render: (d) => (d.contractCode ? <span className="mono">{d.contractCode}</span> : <span className="muted">không theo HĐ</span>) },
      { key: 'rebate', header: 'Chính sách · kỳ', value: (d) => `${d.rebate?.policyCode ?? ''} · ${d.rebate?.period ?? ''}`, render: (d) => <>{d.rebate?.policyCode} · {d.rebate?.period}</> },
      { key: 'amount', header: 'Tiền thưởng', className: 'num', value: (d) => d.amount, render: (d) => <b>{vnd(d.amount)}</b> },
      { key: 'allocation', header: 'Phân bổ theo mã', value: (d) => (d.allocation ?? []).map((a) => `${a.sku}: ${vnd(a.amount)}`).join(' · '), render: (d) => <span style={{ fontSize: 12 }}>{(d.allocation ?? []).map((a) => `${a.sku}: ${vnd(a.amount)}`).join(' · ')}</span> },
      { key: 'status', header: 'Trạng thái', value: (d) => STATUS_LABEL[d.status] },
    ]} />
    </>
  );
}

function RealCost({ data }: { data: MhData }) {
  const names = useNames();
  const receipts = data.docs.filter((d) => d.kind === 'receipt' && d.status === 'approved');
  const [pick, setPick] = useState(false);
  const [id, setId] = useState('');
  const cur = id || receipts[0]?.id || '';
  const q = useQuery({ queryKey: ['mua-hang', 'real', cur], enabled: Boolean(cur), queryFn: () => api.get<Real>(`${P}/real-cost/${cur}`) });
  if (!receipts.length) return <div className="muted">Chưa có phiếu nhập đã duyệt.</div>;
  const rows = q.data?.rows ?? [];
  return (
    <>
      <div className="field" style={{ marginBottom: 8, width: 520 }}><label>Phiếu nhập</label>
        <OChonChungTu count={receipts.length} onOpen={() => setPick(true)} placeholder="Chọn phiếu nhập…"
          text={(() => { const d = receipts.find((x) => x.id === cur); return d ? `${d.docNo} · ${dmy(d.docDate)} · ${names.partnerName(d.partnerCode)}${duoiCnHd(d, names)} · ${vnd(d.totals.total)}` : undefined; })()} /></div>
      {pick && <ChonChungTu<StoredDoc> title="Chọn phiếu nhập đã duyệt" storageKey="mh-chon-phieu-nhap-gv" rows={receipts} rowKey={(d) => d.id} dateOf={(d) => d.docDate}
        searchOf={(d) => [d.docNo, d.note, d.invoice?.no, d.partnerCode, names.partnerName(d.partnerCode), d.branchCode, ...d.lines.flatMap((l) => [l.sku, l.name])].join(' ')}
        onPick={(d) => setId(d.id)} onClose={() => setPick(false)}
        columns={[
          { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 120 },
          { key: 'docDate', header: 'Ngày chứng từ', width: 104, value: (d) => dmy(d.docDate) },
          { key: 'partner', header: 'Nhà cung cấp', width: 220, value: (d) => names.partnerName(d.partnerCode) },
          cotChiNhanh<StoredDoc>(names), cotHopDong<StoredDoc>(),
          { key: 'invoice', header: 'Số HĐ', type: 'code', width: 110, value: (d) => d.invoice?.no ?? '' },
          { key: 'total', header: 'Tổng tiền', type: 'money', width: 120, value: (d) => d.totals.total },
          { key: 'items', header: 'Mặt hàng', width: 280, value: (d) => d.lines.filter((l) => l.sku).map((l) => `${l.sku} ${l.name}`).join('; ') },
        ]} />}
      {q.error && <ErrorBox error={errorText(q.error)} />}
      {q.isLoading ? <Loading /> : (
        <>
        {/* // [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); dòng Cộng giá trị tính trên mọi dòng như cũ (khớp chứng từ) (đóng góp) */}
        <BangNho rows={rows} rowKey={(x) => x.sku} footerLabel="Cộng giá trị" columns={[
          { key: 'sku', header: 'Mã hàng', value: (x) => `${x.sku} ${x.name}`, render: (x) => <>{x.sku} <span className="muted">{x.name}</span></> },
          { key: 'qty', header: 'SL mua', className: 'num', render: (x) => x.qty },
          { key: 'giftQty', header: 'SL quà chia giá', className: 'num', render: (x) => x.giftQty || '' },
          { key: 'gross', header: 'Giá gốc / ĐVT', className: 'num', render: (x) => vnd(x.qty ? x.gross / x.qty : 0) },
          { key: 'disc', header: 'CK / ĐVT', className: 'num', render: (x) => (x.disc ? `− ${vnd(x.disc / x.qty)}` : '') },
          { key: 'before', header: 'Sau CK, chia quà', className: 'num', render: (x) => vnd(x.before / (x.qty + x.giftQty)), footer: () => vnd(rows.reduce((s, x) => s + x.before, 0)) },
          { key: 'cost', header: '+ Chi phí / ĐVT', className: 'num', render: (x) => (x.cost ? `+ ${vnd(x.cost / (x.qty + x.giftQty))}` : ''), footer: () => vnd(rows.reduce((s, x) => s + x.cost, 0)) },
          { key: 'rebate', header: '− CK sau mua / ĐVT', className: 'num', render: (x) => (x.rebate ? `− ${vnd(x.rebate / (x.qty + x.giftQty))}` : ''), footer: () => vnd(rows.reduce((s, x) => s + x.rebate, 0)) },
          { key: 'cuoi', header: 'Giá thực tế cuối', className: 'num', value: (x) => (x.before + x.cost - x.rebate) / (x.qty + x.giftQty), render: (x) => <b>{vnd((x.before + x.cost - x.rebate) / (x.qty + x.giftQty))}</b>, footer: () => <b>{vnd(rows.reduce((s, x) => s + x.before + x.cost - x.rebate, 0))}</b> },
        ]} />
        </>
      )}
      <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Tổng giá trị khớp chứng từ (tiền hàng sau CK + chi phí đã phân bổ). Chi phí và chiết khấu / giảm giá sau mua gắn phiếu này đã tính vào; thưởng cuối kỳ phân bổ theo kỳ (tab Thưởng, báo cáo Tổng hợp mua hàng). Trước thuế, đơn vị đồng.</div>
    </>
  );
}
