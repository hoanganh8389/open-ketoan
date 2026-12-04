/**
 * BH18 thẻ Kiểm soát (phiếu NT-BH-085) — chỉ xem: tổng quan chương trình khuyến mại, hạn mức lượt sắp hết (≥ 80 %) / đã hết, chương trình sắp hết
 * hạn (cài đặt số ngày, mặc định 3), đơn máy bán lệch phạm vi chương trình, chiết khấu nhập tay, tặng ít hơn mức chương trình. Bấm ô số → bảng
 * tương ứng; bấm dòng có đơn → chi tiết đơn. Kỳ mặc định tháng này.
 * NT-BH-087 C12: bảng Quà tay (giá bán; giá vốn chỉ khi có quyền xem giá vốn pos:report), người giảm + lý do ở Chiết khấu tay, lý do hạ quà ở
 * Tặng thiếu quà, ô số Quà tay, khối Nhân viên được tặng quà / giảm tay (xem: pos:promo-control; sửa: pos:manual-promo-grant), lý do từng dòng ở chi tiết đơn.
 */
// [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085: thẻ Kiểm soát BH18 (đóng góp)
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: bảng Quà tay, người giảm + lý do, lý do hạ quà, khối nhân viên quà tay / giảm tay (đóng góp)
import { useEffect, useState } from 'react';
import { DataGrid, ErrorBox, KpiCards, Loading, errorText, useApi, useCan, useMutation, useQuery, useQueryClient, type GridColumn } from '@bizcity/ui-kit';
import { M, RangeLayout, useRange, vnd } from '../../lib';
import { NhanVienQuaTay } from './NhanVienQuaTay';

type PolicyRow = { key: string; name: string; from: string; to: string | null; branches: string[]; orders: number; daysLeft: number | null };
type QuotaRow = { key: string; name: string; branch: string; quota: number; used: number; level: 'near' | 'out' };
type Finding = {
  kind: 'branch' | 'sku' | 'date' | 'exclusive' | 'gift-short'; orderId: string; code: string; branch: string; date: string; cashier: string;
  key: string; name: string; sku?: string; entitled?: number; given?: number; message: string; reason?: string;
};
type ManualRow = { orderId: string; code: string; branch: string; date: string; cashier: string; giver?: string; sku: string; name: string; qty: number; kind: 'amount' | 'percent'; value: number; amount: number; reason?: string };
type GiftRow = {
  orderId: string; code: string; branch: string; date: string; time: string; giver: string; lineId: string; sku: string; name: string; unit: string; qty: number;
  unitPrice: number; saleValue: number; reason: string; unitCost?: number | null; costAmount?: number | null; costMonth?: string | null; provisional?: boolean;
};
type Result = {
  summary: Record<'running' | 'unused' | 'expiring' | 'expired' | 'orders' | 'revenue' | 'discount' | 'gifts' | 'manualLines' | 'manualAmount' | 'giftShortOrders' | 'findings' | 'offlinePending' | 'quotaNear' | 'quotaOut' | 'manualGiftLines' | 'manualGiftValue', number>;
  running: PolicyRow[]; unused: PolicyRow[]; expiring: PolicyRow[]; expired: PolicyRow[]; quotas: QuotaRow[]; findings: Finding[]; manual: ManualRow[]; manualGifts?: GiftRow[]; expiryDays: number;
};
type OrderLine = { lineId: string; sku: string; name: string; unit: string; qty: number; unitPrice: number; promoDiscount: number; manualDiscount: number; amount: number; isGift: boolean; policyKey: string; manualGift?: boolean; reason?: string };
type OrderView = { orderId: string; code: string; branch: string; date: string; cashier: string; total: number; lines: OrderLine[]; gifts: { policyKey: string; sku: string; entitled: number; given: number; reason?: string }[] };

const EXPIRY_KEY = 'bizcity.pos.promo_expiry_days';
const KIND_LABEL: Record<Finding['kind'], string> = {
  branch: 'Cửa hàng ngoài phạm vi', sku: 'Mã hàng ngoài phạm vi', date: 'Ngoài thời gian chương trình', exclusive: 'Chồng CT áp riêng', 'gift-short': 'Tặng thiếu quà',
};
type View = 'findings' | 'gift-short' | 'manual' | 'manual-gifts' | 'quotas' | 'expiring' | 'unused' | 'running' | 'expired';
const VIEW_LABEL: Record<View, string> = {
  findings: 'Đơn lệch phạm vi chương trình', 'gift-short': 'Đơn tặng ít hơn mức chương trình', manual: 'Chiết khấu nhập tay', 'manual-gifts': 'Quà tay (quà ngoài chương trình)', quotas: 'Hạn mức lượt sắp hết / đã hết',
  expiring: 'Chương trình sắp hết hạn', unused: 'Chương trình đang chạy chưa phát sinh đơn trong kỳ', running: 'Chương trình đang chạy', expired: 'Chương trình đã hết hạn trong kỳ',
};

/** Đầu tháng → hôm nay (K11). */
export function monthStart(today: string): string {
  return `${today.slice(0, 8)}01`;
}

const policyCols: GridColumn<PolicyRow>[] = [
  { key: 'key', header: 'Mã', type: 'code', width: 130 },
  { key: 'name', header: 'Chương trình', width: 240 },
  { key: 'from', header: 'Từ ngày', type: 'date', width: 90 },
  { key: 'to', header: 'Đến ngày', type: 'date', width: 90, value: (r) => r.to ?? '', render: (r) => r.to ?? 'không hạn' },
  { key: 'daysLeft', header: 'Còn (ngày)', type: 'number', width: 80, value: (r) => r.daysLeft },
  { key: 'branches', header: 'Cửa hàng', width: 160, value: (r) => (r.branches.length ? r.branches.join(', ') : 'Mọi cửa hàng') },
  { key: 'orders', header: 'Số đơn trong kỳ', type: 'number', sum: true, width: 90 },
];
const quotaCols: GridColumn<QuotaRow>[] = [
  { key: 'level', header: 'Mức', width: 90, value: (r) => (r.level === 'out' ? 'Đã hết' : 'Sắp hết'), render: (r) => <span className={`badge ${r.level === 'out' ? 'badge-red' : 'badge-yellow'}`}>{r.level === 'out' ? 'Đã hết' : 'Sắp hết'}</span> },
  { key: 'key', header: 'Mã', type: 'code', width: 130 },
  { key: 'name', header: 'Chương trình', width: 220 },
  { key: 'branch', header: 'Cửa hàng', type: 'code', width: 90 },
  { key: 'used', header: 'Đã dùng', type: 'number', width: 80 },
  { key: 'quota', header: 'Hạn mức', type: 'number', width: 80 },
  { key: 'pct', header: '% đã dùng', type: 'number', width: 80, value: (r) => (r.quota ? Math.round((r.used / r.quota) * 100) : 100), render: (r) => `${r.quota ? Math.round((r.used / r.quota) * 100) : 100} %` },
];
const orderBase = <T extends { date: string; code: string; branch: string; cashier: string }>(): GridColumn<T>[] => [
  { key: 'date', header: 'Ngày', type: 'date', width: 90 },
  { key: 'code', header: 'Đơn', type: 'code', width: 130 },
  { key: 'branch', header: 'Cửa hàng', type: 'code', width: 80 },
  { key: 'cashier', header: 'Thu ngân', width: 130 },
];
const findingCols: GridColumn<Finding>[] = [
  ...orderBase<Finding>(),
  { key: 'kind', header: 'Loại', width: 170, value: (r) => KIND_LABEL[r.kind] },
  { key: 'key', header: 'Chương trình', type: 'code', width: 130 },
  { key: 'name', header: 'Tên chương trình', width: 180 },
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110, value: (r) => r.sku ?? '' },
  { key: 'message', header: 'Nội dung', width: 320 },
];
const shortCols: GridColumn<Finding>[] = [
  ...orderBase<Finding>(),
  { key: 'key', header: 'Chương trình', type: 'code', width: 130 },
  { key: 'name', header: 'Tên chương trình', width: 180 },
  { key: 'sku', header: 'Mã quà', type: 'code', width: 110, value: (r) => r.sku ?? '' },
  { key: 'entitled', header: 'CT cho', type: 'qty', sum: true, width: 70, value: (r) => r.entitled ?? 0 },
  { key: 'given', header: 'Đã tặng', type: 'qty', sum: true, width: 70, value: (r) => r.given ?? 0 },
  { key: 'short', header: 'Thiếu', type: 'qty', sum: true, width: 70, value: (r) => (r.entitled ?? 0) - (r.given ?? 0) },
  { key: 'reason', header: 'Lý do hạ quà', width: 220, value: (r) => r.reason ?? '', title: 'Lý do thu ngân gõ khi tặng ít hơn mức chương trình (bắt buộc từ NT-BH-087; đơn cũ để trống)' },
];
const manualCols: GridColumn<ManualRow>[] = [
  ...orderBase<ManualRow>(),
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
  { key: 'name', header: 'Tên hàng', width: 200 },
  { key: 'qty', header: 'SL', type: 'qty', width: 60 },
  { key: 'how', header: 'Nhập tay', width: 100, value: (r) => (r.kind === 'percent' ? `${r.value} %` : vnd(r.value)) },
  { key: 'amount', header: 'Tiền giảm', type: 'money', sum: true, width: 110 },
  { key: 'giver', header: 'Người giảm', width: 130, value: (r) => r.giver ?? r.cashier, title: 'Tài khoản máy bán gửi đơn (người có tên trong danh sách được giảm tay)' },
  { key: 'reason', header: 'Lý do', width: 220, value: (r) => r.reason ?? '', title: 'Lý do gõ tự do khi giảm tay (bắt buộc từ NT-BH-087; đơn cũ để trống)' },
];
/** Bảng Quà tay: cột giá vốn chỉ thêm khi người xem có quyền xem giá vốn (pos:report). */
const giftCols = (cost: boolean): GridColumn<GiftRow>[] => [
  { key: 'date', header: 'Ngày', type: 'date', width: 90 },
  { key: 'time', header: 'Giờ', width: 60, value: (r) => r.time.slice(11, 16), title: 'Giờ máy chủ nhận đơn' },
  { key: 'code', header: 'Đơn', type: 'code', width: 130 },
  { key: 'branch', header: 'Cửa hàng', type: 'code', width: 80 },
  { key: 'giver', header: 'Người tặng', width: 130, title: 'Tài khoản máy bán gửi đơn' },
  { key: 'sku', header: 'Mã quà', type: 'code', width: 110 },
  { key: 'name', header: 'Tên hàng', width: 200 },
  { key: 'qty', header: 'SL', type: 'qty', sum: true, width: 60 },
  { key: 'saleValue', header: 'Giá bán', type: 'money', sum: true, width: 110, title: 'Giá bảng giá cửa hàng lúc tặng × SL (chỉ để xem — dòng quà 0đ, không thu tiền)' },
  ...(cost ? ([
    { key: 'unitCost', header: 'Đơn giá vốn', type: 'money', width: 100, value: (r) => r.unitCost ?? null, title: 'Giá vốn bình quân tháng của cửa hàng (ĐVT nhỏ nhất); tháng chưa tính → tháng gần nhất (tạm tính)' },
    {
      key: 'costAmount', header: 'Giá vốn', type: 'money', sum: true, width: 110, value: (r) => r.costAmount ?? null,
      render: (r) => (r.costAmount === null || r.costAmount === undefined ? 'chưa có' : `${vnd(r.costAmount)}${r.provisional ? ' (tạm tính)' : ''}`),
      title: 'SL quy ĐVT nhỏ nhất × đơn giá vốn — vào tài khoản giá vốn quà chung',
    },
  ] as GridColumn<GiftRow>[]) : []),
  { key: 'reason', header: 'Lý do', width: 240, title: 'Lý do gõ tự do khi thêm quà ngoài chương trình' },
];
const lineCols: GridColumn<OrderLine>[] = [
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
  { key: 'name', header: 'Tên hàng', width: 200, render: (l) => <>{l.name}{l.isGift && <span className="badge badge-gray"> {l.manualGift ? 'quà tay' : 'quà'}</span>}</>, value: (l) => l.name },
  { key: 'unit', header: 'ĐVT', width: 60 },
  { key: 'qty', header: 'SL', type: 'qty', width: 60 },
  { key: 'unitPrice', header: 'Đơn giá', type: 'money', width: 100 },
  { key: 'policyKey', header: 'Chương trình', type: 'code', width: 130 },
  { key: 'promoDiscount', header: 'Giảm theo CT', type: 'money', sum: true, width: 100 },
  { key: 'manualDiscount', header: 'CK tay', type: 'money', sum: true, width: 90 },
  { key: 'amount', header: 'Thành tiền', type: 'money', sum: true, width: 110 },
  { key: 'reason', header: 'Lý do', width: 200, value: (l) => l.reason ?? '', title: 'Lý do giảm tay / quà tay của dòng (NT-BH-087)' },
];

function ChiTietDon({ orderId }: { orderId: string }) {
  const api = useApi();
  const q = useQuery({ queryKey: ['pos-admin', 'promo-control-order', orderId], queryFn: () => api.get<OrderView>(`${M}/reports/promo-control`, { orderId }) });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={errorText(q.error)} />;
  const o = q.data!;
  return (
    <div className="card" style={{ marginTop: 8, padding: 8 }}>
      <b>Đơn {o.code} · {o.branch} · {o.date} · {o.cashier} · tổng {vnd(o.total)}</b>
      <DataGrid rows={o.lines} columns={lineCols} rowKey={(l) => l.lineId} storageKey="pos.kiem-soat.dong" maxHeight="28vh" exportName={`don-${o.code}`} />
      {o.gifts.length > 0 && (
        <div className="muted" style={{ marginTop: 4 }}>
          Quà máy bán tính: {o.gifts.map((g) => `${g.policyKey} · ${g.sku}: CT cho ${g.entitled}, tặng ${g.given}${g.reason ? ` (lý do: ${g.reason})` : ''}`).join(' — ')}
        </div>
      )}
    </div>
  );
}

function ExpiryDays({ value }: { value: number }) {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const [v, setV] = useState(String(value));
  const writable = can('settings:write');
  const save = useMutation({
    mutationFn: async () => {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 60) throw new Error('Số ngày 0–60');
      await api.put(`/api/v1/settings/values/${EXPIRY_KEY}`, { key: EXPIRY_KEY, value: n });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pos-admin', 'promo-control'] }),
  });
  return (
    <span className="row" style={{ gap: 6, alignItems: 'center' }} title={writable ? 'Chương trình còn ≤ số ngày này đến ngày kết thúc thì báo Sắp hết hạn' : 'Cần quyền ghi cấu hình (settings:write)'}>
      Báo sắp hết hạn trước
      <input className="input" style={{ width: 56 }} type="number" min={0} max={60} value={v} disabled={!writable} onChange={(e) => setV(e.target.value)} />
      ngày
      {writable && <button type="button" className="btn btn-sm" disabled={save.isPending || v === String(value)} onClick={() => save.mutate()}>Lưu</button>}
      {save.error && <span className="text-danger">{errorText(save.error)}</span>}
    </span>
  );
}

export function KiemSoatTab({ today }: { today: string }) {
  const base = useRange({});
  // K11: kỳ mặc định tháng này (đầu tháng → hôm nay) cho tới lần bấm Tìm kiếm đầu tiên.
  const [first, setFirst] = useState(true);
  useEffect(() => { base.setDraft({ ...base.draft, from: monthStart(today), to: today }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const r = { ...base, apply: () => { setFirst(false); base.apply(); } };
  const api = useApi();
  const can = useCan();
  const a = first ? { ...base.applied, from: monthStart(today), to: today } : base.applied;
  const query = Object.fromEntries(Object.entries({ from: a.from, to: a.to, branchCodes: a.branches }).filter(([, x]) => x));
  const q = useQuery({ queryKey: ['pos-admin', 'promo-control', query], queryFn: () => api.get<Result>(`${M}/reports/promo-control`, query) });
  const [view, setView] = useState<View>('findings');
  const [order, setOrder] = useState<string | null>(null);
  const d = q.data;
  const s = d?.summary;
  const pickView = (v: View) => { setView(v); setOrder(null); };
  const onOrder = (x: { orderId: string }) => setOrder(x.orderId);
  return (
    <RangeLayout r={r} id="pos-kiem-soat-km">
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : d && s && (
        <>
          <KpiCards items={[
            { key: 'running', label: 'CT đang chạy', value: s.running, tone: 'info', onClick: () => pickView('running') },
            { key: 'unused', label: 'Đang chạy chưa có đơn', value: s.unused, tone: s.unused ? 'warn' : 'ok', onClick: () => pickView('unused') },
            { key: 'expiring', label: `Sắp hết hạn (≤ ${d.expiryDays} ngày)`, value: s.expiring, tone: s.expiring ? 'warn' : 'ok', onClick: () => pickView('expiring') },
            { key: 'expired', label: 'Hết hạn trong kỳ', value: s.expired, onClick: () => pickView('expired') },
            { key: 'quota', label: 'Hạn mức sắp hết / đã hết', value: s.quotaNear + s.quotaOut, tone: s.quotaOut ? 'bad' : s.quotaNear ? 'warn' : 'ok', onClick: () => pickView('quotas') },
          ]} />
          <KpiCards items={[
            { key: 'orders', label: 'Đơn có áp', value: s.orders },
            { key: 'revenue', label: 'Doanh thu đơn có áp', value: s.revenue, tone: 'info' },
            { key: 'discount', label: 'Tiền giảm theo CT', value: s.discount },
            { key: 'gifts', label: 'Số quà theo CT', value: s.gifts },
            { key: 'findings', label: 'Dòng lệch phạm vi CT', value: s.findings, tone: s.findings ? 'bad' : 'ok', onClick: () => pickView('findings') },
            { key: 'short', label: 'Đơn tặng thiếu quà', value: s.giftShortOrders, tone: s.giftShortOrders ? 'warn' : 'ok', onClick: () => pickView('gift-short') },
            { key: 'manual', label: 'Dòng chiết khấu tay', value: s.manualLines, tone: s.manualLines ? 'warn' : 'ok', onClick: () => pickView('manual') },
            { key: 'manual-gifts', label: 'Quà tay', value: s.manualGiftLines ?? 0, tone: s.manualGiftLines ? 'warn' : 'ok', onClick: () => pickView('manual-gifts') },
            { key: 'offline', label: 'Đơn mất mạng lệch KM chờ duyệt', value: s.offlinePending, tone: s.offlinePending ? 'warn' : 'ok' },
          ]} />
          <div className="row" style={{ justifyContent: 'space-between', margin: '8px 0', gap: 8, flexWrap: 'wrap' }}>
            <b>{VIEW_LABEL[view]}{view === 'manual' ? ` · ${vnd(s.manualAmount)}đ` : view === 'manual-gifts' ? ` · giá bán ${vnd(s.manualGiftValue ?? 0)}đ` : ''}</b>
            <ExpiryDays key={d.expiryDays} value={d.expiryDays} />
          </div>
          {view === 'findings' && <DataGrid rows={d.findings.filter((x) => x.kind !== 'gift-short')} columns={findingCols} rowKey={(x, i) => `${x.orderId}-${x.kind}-${x.key}-${x.sku ?? ''}-${i}`} storageKey="pos.kiem-soat.lech" onRowClick={onOrder} emptyText="Không có đơn lệch phạm vi chương trình" maxHeight="40vh" exportName="kiem-soat-don-lech" />}
          {view === 'gift-short' && <DataGrid rows={d.findings.filter((x) => x.kind === 'gift-short')} columns={shortCols} rowKey={(x, i) => `${x.orderId}-${x.key}-${x.sku ?? ''}-${i}`} storageKey="pos.kiem-soat.thieu-qua" onRowClick={onOrder} emptyText="Không có đơn tặng thiếu quà (chỉ có số từ khi máy bán gửi số quà được hưởng)" maxHeight="40vh" exportName="kiem-soat-thieu-qua" />}
          {view === 'manual' && <DataGrid rows={d.manual} columns={manualCols} rowKey={(x, i) => `${x.orderId}-${x.sku}-${i}`} storageKey="pos.kiem-soat.ck-tay" onRowClick={onOrder} emptyText="Không có chiết khấu nhập tay" maxHeight="40vh" exportName="kiem-soat-ck-tay" />}
          {view === 'manual-gifts' && <DataGrid rows={d.manualGifts ?? []} columns={giftCols(can('pos:report'))} rowKey={(x) => `${x.orderId}-${x.lineId}`} storageKey="pos.kiem-soat.qua-tay" onRowClick={onOrder} emptyText="Không có quà tay trong kỳ" maxHeight="40vh" exportName="kiem-soat-qua-tay" />}
          {view === 'quotas' && <DataGrid rows={d.quotas} columns={quotaCols} rowKey={(x) => `${x.key}-${x.branch}`} storageKey="pos.kiem-soat.han-muc" emptyText="Không có hạn mức lượt sắp hết" maxHeight="40vh" exportName="kiem-soat-han-muc" />}
          {(view === 'expiring' || view === 'unused' || view === 'running' || view === 'expired') && (
            <DataGrid rows={d[view]} columns={policyCols} rowKey={(x) => x.key} storageKey="pos.kiem-soat.ct" emptyText="Không có chương trình" maxHeight="40vh" exportName={`kiem-soat-${view}`} />
          )}
          {order && <ChiTietDon orderId={order} />}
          <NhanVienQuaTay />
        </>
      )}
    </RangeLayout>
  );
}
