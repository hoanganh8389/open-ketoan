/**
 * ĐỐI CHIẾU ĐƠN ĐẶT ↔ PHIẾU NHẬP (MH21) — theo vết: mỗi dòng = một đơn × một mã: SL đặt / đã nhận (phiếu đã duyệt) / đang chờ
 * (phiếu nháp, chờ duyệt) / chênh, giá đặt / giá nhập bình quân / lệch giá, tình trạng (đủ · thiếu · thừa · ngoài đơn · đổi mã),
 * các phiếu nhập của mã đó. Kèm phiếu nhập NGOÀI ĐƠN trong kỳ. Lọc ngày đơn, NCC, chi nhánh, tình trạng; mặc định chỉ dòng lệch.
 * Bấm số đơn / số phiếu → mở ở Tổng hợp mua hàng (MH11).
 */
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading } from '@/components/ui';
import { PartnerPicker } from '@/components/pickers';
import { NccInfo } from '../thanh-phan/NccInfo';
import { P, STATUS_LABEL, today, useNames } from '../du-lieu';
import { dmy } from '../chung';
import '../mua-hang.css';
// [2026-12-15 02:05 AM Võ Hoàng] PHASE-047 S047-32 — bố cục chung như MH11: thanh ThanhDanhSach (Kỳ · Chỉ dòng lệch | Làm mới · Xuất Excel · Bộ lọc NCC · Cột), bảng gọn (đóng góp)
import { ThanhDanhSach, useBoLoc, useNutBang } from '@/components/khung';
// [2026-12-15 11:17 AM Võ Hoàng] PHASE-047 — S047-40: §3g — ô "Chỉ dòng lệch" (trai), chip Tình trạng và chip Hoá đơn dưới thanh → ngăn Bộ lọc (đóng góp)
import { useT } from '@bizcity/web-shell/i18n';
import { num } from '@/lib/format';
// [2026-12-23 11:55 PM Nguyễn Văn Thủy] BL-09 — thẻ So bốn bên (đặt / nhận / hoá đơn / đã trả, phần chờ chốt, nơi ghi tồn) (đóng góp)
import { SoBonBen } from './SoBonBen';

type State = 'du' | 'thieu' | 'thua' | 'ngoai_don' | 'doi_ma';
interface Rec { id: string; docNo: string; docDate: string; status: string; sku: string; qty: number; unit: string; price: number }
interface Row { orderId: string; orderNo: string; orderDate: string; partnerCode: string; branchCode: string; sku: string; name: string; unit: string; ordered: number; received: number; pending: number; diff: number; state: State; orderPrice: number | null; receivedPrice: number | null; priceDiffPct: number | null; swappedTo: string[]; receipts: Rec[]; outsideReason?: string; invoice?: { state: InvState; text: string } }
// [2026-11-20 khanhtd] MUA-HANG — tình trạng hoá đơn của đơn (gom phiếu nhập của đơn); phiếu ngoài đơn: hoá đơn của chính phiếu (đóng góp)
type InvState = 'chua_nhap' | 'chua_co' | 'mot_phan' | 'du';
const INV_CLS: Record<InvState, string> = { chua_nhap: 'badge-gray', chua_co: 'badge-bad', mot_phan: 'badge-warn', du: 'badge-ok' };
interface Res { rows: Row[]; orders: number; outsideReceipts: number; summary: Record<State | 'lech_gia', number>; invoiceSummary?: Record<InvState, number> }

const STATE: Record<State, [string, string]> = {
  du: ['Đủ', 'badge-ok'], thieu: ['Thiếu — còn phải giao', 'badge-info'], thua: ['Thừa so với đơn', 'badge-warn'], ngoai_don: ['Ngoài đơn', 'badge-warn'], doi_ma: ['Đổi mã', 'badge-bad'],
};
const money = (v: number | null) => (v === null ? '' : num(v, 2));
// Thiếu nhưng phần còn lại đã có phiếu nhập (nháp / chờ duyệt) → hàng đã về, chỉ chờ duyệt phiếu, không phải NCC còn nợ hàng.
const label = (r: Row): [string, string] => (r.state === 'thieu' && r.pending > 0 && r.received + r.pending >= r.ordered - 1e-6 ? ['Đã về — chờ duyệt phiếu', 'badge-gray'] : STATE[r.state]);
const priceOff = (r: Row) => r.priceDiffPct !== null && Math.abs(r.priceDiffPct) >= 0.01;
const isDiff = (r: Row) => r.state !== 'du' || priceOff(r) || r.pending > 0;

export function DoiChieuDonPage() {
  const names = useNames();
  const { t } = useT();
  const [params] = useSearchParams();
  const [from, setFrom] = useState(`${today().slice(0, 7)}-01`);
  const [to, setTo] = useState(today());
  const [partner, setPartner] = useState(params.get('ncc') ?? '');
  const [state, setState] = useState<'' | State | 'lech_gia' | 'cho'>('');
  const [onlyDiff, setOnlyDiff] = useState(true);
  const [hdF, setHdF] = useState<'' | InvState | 'chua_du'>('');
  const [xem, setXem] = useState<'ma' | 'bon-ben'>(params.get('xem') === 'bon-ben' ? 'bon-ben' : 'ma');
  const bl = useBoLoc({ partner, onlyDiff, state, hdF }, (v) => { setPartner(v.partner); setOnlyDiff(v.onlyDiff); setState(v.state); setHdF(v.hdF); },
    { partner: '', onlyDiff: true, state: '' as typeof state, hdF: '' as typeof hdF });
  const nb = useNutBang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['mua-hang', 'order-reconcile', from, to, partner], queryFn: () => api.get<Res>(`${P}/order-reconcile`, { from: from || undefined, to: to || undefined, partnerCode: partner || undefined }) });
  const rows = (q.data?.rows ?? []).filter((r) => (!onlyDiff || hdF || isDiff(r)) && (!hdF || (hdF === 'chua_du' ? r.invoice?.state === 'chua_co' || r.invoice?.state === 'mot_phan' : r.invoice?.state === hdF)) && (!state || (state === 'lech_gia' ? priceOff(r) : state === 'cho' ? r.pending > 0 : r.state === state)))
    .map((r, i) => ({ ...r, key: `${r.orderId || r.receipts[0]?.id}-${r.sku}-${i}` }));
  const open = (id: string, no: string) => <Link to={`/mua-hang/chung-tu?mo=${encodeURIComponent(id)}`} title="Mở ở Chứng từ mua hàng">{no}</Link>;
  const columns: Column<Row & { key: string }>[] = [
    { key: 'orderDate', header: 'Ngày đơn', width: 90, value: (r) => dmy(r.orderDate) },
    { key: 'orderNo', header: 'Đơn đặt', width: 110, value: (r) => r.orderNo || '(không có đơn)', render: (r) => (r.orderId ? open(r.orderId, r.orderNo) : <span className="badge badge-warn" title={r.outsideReason ? `Lý do: ${r.outsideReason}` : 'Phiếu nhập không theo đơn nào'}>Nhập ngoài đơn</span>) },
    { key: 'partner', header: 'Mã nhà cung cấp', type: 'code', width: 120, value: (r) => r.partnerCode, render: (r) => <span className="row" style={{ gap: 4, alignItems: 'center' }}>{r.partnerCode}<NccInfo code={r.partnerCode} showName={false} /></span> },
    { key: 'partnerName', header: 'Tên nhà cung cấp', width: 230, value: (r) => names.partnerName(r.partnerCode), render: (r) => <span title={names.partnerName(r.partnerCode)}>{names.partnerName(r.partnerCode)}</span> },
    { key: 'partnerTax', header: 'MST NCC', type: 'code', width: 110, value: (r) => names.partner(r.partnerCode)?.taxCode ?? '' },
    { key: 'partnerPhone', header: 'SĐT NCC', type: 'code', width: 110, value: (r) => names.partner(r.partnerCode)?.phone ?? '' },
    { key: 'partnerAddress', header: 'Địa chỉ NCC', width: 240, value: (r) => names.partner(r.partnerCode)?.address ?? '', render: (r) => <span title={names.partner(r.partnerCode)?.address ?? ''}>{names.partner(r.partnerCode)?.address}</span> },
    { key: 'branch', header: 'Chi nhánh', width: 90, value: (r) => r.branchCode },
    { key: 'sku', header: 'Mã', type: 'code', width: 100 },
    { key: 'name', header: 'Tên hàng', width: 220 },
    { key: 'unit', header: 'ĐVT', width: 60, title: 'ĐVT của dòng đơn (mã ngoài đơn: ĐVT trên phiếu nhập) — SL đặt / nhận / chờ / chênh theo ĐVT này' },
    { key: 'ordered', header: 'SL đặt', type: 'qty', width: 80 },
    { key: 'received', header: 'Đã nhận', type: 'qty', width: 80, title: 'Từ phiếu nhập ĐÃ DUYỆT' },
    { key: 'pending', header: 'Đang chờ', type: 'qty', width: 80, title: 'Phiếu nhập nháp / chờ duyệt theo đơn — chưa vào sổ' },
    { key: 'diff', header: 'Chênh', type: 'qty', width: 80, title: 'Đã nhận − đặt (âm = còn thiếu, dương = giao thừa)', render: (r) => <span className={r.diff < 0 ? 'mh-warn' : r.diff > 0 ? 'mh-bad' : ''}>{r.diff ? num(r.diff, 4) : ''}</span> },
    { key: 'state', header: 'Tình trạng', width: 170, value: (r) => label(r)[0] + (r.swappedTo.length ? ` → ${r.swappedTo.join(', ')}` : ''), render: (r) => <span className={`badge ${label(r)[1]}`} title={r.swappedTo.length ? `Nhận bằng mã ${r.swappedTo.join(', ')} thay cho ${r.sku}` : undefined}>{label(r)[0]}{r.swappedTo.length ? ` → ${r.swappedTo.join(', ')}` : ''}</span> },
    { key: 'invoice', header: 'Hoá đơn', width: 190, title: 'Hoá đơn NCC của đơn, gom từ các phiếu nhập theo đơn (hoá đơn ghi trên phiếu nhập / lập từ MH22). Phiếu nhập ngoài đơn: hoá đơn của chính phiếu',
      value: (r) => r.invoice?.text ?? '', render: (r) => (r.invoice ? <span className={`badge ${INV_CLS[r.invoice.state]}`}>{r.invoice.text}</span> : null) },
    { key: 'orderPrice', header: 'Giá đặt', type: 'price', width: 100, value: (r) => r.orderPrice ?? '', render: (r) => money(r.orderPrice) },
    { key: 'receivedPrice', header: 'Giá nhập (BQ)', type: 'price', width: 110, title: 'Đơn giá nhập bình quân các phiếu đã duyệt, quy về ĐVT và loại giá (gồm / chưa thuế) của đơn', value: (r) => r.receivedPrice ?? '', render: (r) => money(r.receivedPrice) },
    { key: 'priceDiffPct', header: 'Lệch giá %', type: 'number', width: 85, value: (r) => r.priceDiffPct ?? '', render: (r) => (priceOff(r) ? <span className={Math.abs(r.priceDiffPct!) >= 2 ? 'mh-bad' : 'mh-warn'}>{r.priceDiffPct! > 0 ? '+' : ''}{num(r.priceDiffPct!)}%</span> : '') },
    { key: 'receipts', header: 'Phiếu nhập (theo vết)', width: 280, value: (r) => r.receipts.map((x) => `${x.docNo} ${dmy(x.docDate)} ${x.qty} ${x.unit}${x.status !== 'approved' ? ` (${STATUS_LABEL[x.status as keyof typeof STATUS_LABEL] ?? x.status})` : ''}`).join('; '),
      render: (r) => <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '2px 8px' }}>{r.receipts.map((x, i) => <span key={i} title={`${dmy(x.docDate)} · ${x.sku} · ${x.qty} ${x.unit} × ${money(x.price)}`}>{open(x.id, x.docNo || '(nháp)')}{x.status !== 'approved' && <span className="muted"> ({STATUS_LABEL[x.status as keyof typeof STATUS_LABEL] ?? x.status})</span>}</span>)}{!r.receipts.length && <span className="muted">chưa giao</span>}</span> },
  ];
  const s = q.data?.summary;
  const so = (label: string, n?: number) => `${label}${n !== undefined ? ` (${n})` : ''}`;
  const hs = q.data?.invoiceSummary;
  return (
    <>
      <PageHeader title="Đối chiếu đơn đặt hàng và phiếu nhập kho" code="MH21" helpKey="mua-hang-doi-chieu"
        subtitle="Theo vết từng đơn đặt: đặt bao nhiêu, đã nhận / đang chờ, giao thiếu, thừa, mã ngoài đơn, đổi mã, lệch giá — kèm phiếu nhập ngoài đơn" />
      <div className="card">
        <div className="tabs" style={{ marginBottom: 6 }}>
          <button type="button" className={`tab ${xem === 'ma' ? 'active' : ''}`} onClick={() => setXem('ma')} title="Đặt / đã nhận / đang chờ / chênh / lệch giá theo từng mã">Theo mã</button>
          <button type="button" className={`tab ${xem === 'bon-ben' ? 'active' : ''}`} onClick={() => setXem('bon-ben')} title="Đặt, nhận, hoá đơn, đã trả trên cùng đơn; phần khớp, phần chờ chốt, nơi ghi tồn">So bốn bên</button>
        </div>
        <ThanhDanhSach huongDan="mua-hang-doi-chieu" lamMoi={() => { void q.refetch(); void qc.invalidateQueries({ queryKey: ['mua-hang', 'order-four-way'] }); }} bang={nb} inDs={false}
          ky={{ from, to, onChange: (a, b) => { setFrom(a); setTo(b); } }}
          boLoc={bl.boLoc(<>
            <PartnerPicker kind="supplier" value={bl.nhap.partner} onChange={(v) => bl.dat('partner', v)} placeholder="Mọi nhà cung cấp" />
            <label className="row" style={{ gap: 4, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={bl.nhap.onlyDiff} onChange={(e) => bl.dat('onlyDiff', e.target.checked)} /> Chỉ dòng lệch / chưa xong</label>
            <select className="select input" value={bl.nhap.state} title={t('ketoan:status.condition')} onChange={(e) => bl.dat('state', e.target.value as typeof state)}>
              <option value="">{t('ketoan:choice.any_status')}</option>
              <option value="thieu">{so('Thiếu', s?.thieu)}</option><option value="thua">{so('Thừa', s?.thua)}</option><option value="ngoai_don">{so('Ngoài đơn', s?.ngoai_don)}</option>
              <option value="doi_ma">{so('Đổi mã', s?.doi_ma)}</option><option value="lech_gia">{so('Lệch giá', s?.lech_gia)}</option><option value="cho">{so('Có phiếu đang chờ')}</option>
            </select>
            <div className="field"><label>Hoá đơn (số đơn):</label>
              <select className="select input" value={bl.nhap.hdF} title='Lọc theo hoá đơn (bỏ qua ô "Chỉ dòng lệch")' onChange={(e) => bl.dat('hdF', e.target.value as typeof hdF)}>
                <option value="">{t('ketoan:choice.all')}</option>
                {([['chua_du', 'Chưa đủ HĐ', hs ? hs.chua_co + hs.mot_phan : undefined], ['chua_co', 'Chưa có HĐ', hs?.chua_co], ['mot_phan', 'Có HĐ một phần', hs?.mot_phan], ['du', 'Đủ HĐ', hs?.du], ['chua_nhap', 'Chưa nhập hàng', hs?.chua_nhap]] as const).map(([k, l, n]) =>
                  <option key={k} value={k}>{so(l, n)}</option>)}
              </select></div>
            {q.data && <span className="muted" style={{ fontSize: 12 }}>{q.data.orders} đơn đã duyệt · {q.data.outsideReceipts} phiếu nhập ngoài đơn trong kỳ</span>}
          </>)} />
        {xem === 'bon-ben' ? <SoBonBen from={from} to={to} partner={partner} /> : <>
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (
          <DataGrid gon columnsRef={nb.cot} storageKey="mh-doi-chieu-don" exportName="doi-chieu-don-dat-phieu-nhap" exportRef={nb.xuat} rows={rows} rowKey={(r) => r.key} columns={columns}
            emptyText={onlyDiff ? 'Không có dòng lệch — mọi đơn trong kỳ đã giao đủ, đúng giá' : 'Không có đơn đặt / phiếu nhập ngoài đơn trong kỳ'} />
        )}
        </>}
      </div>
    </>
  );
}
