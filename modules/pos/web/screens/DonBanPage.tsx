/**
 * BH13 Đơn bán máy POS (NT-BH-008 §5 dòng 1–4): đơn của nhiều chi nhánh theo kỳ, danh sách trên – dưới (bấm một lần: dòng hàng ở
 * nửa dưới), thẻ chỉ số của cả kết quả lọc. Chỉ xem — đơn lập ở máy bán.
 */
import { useMemo, useState } from 'react';
import { ChungTuKeToan, DataGrid, ErrorBox, KpiCards, Loading, TheDanhSach, ThanhDanhSach, errorText, useApi, useChonDong, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { Badge, ChuyenSang, DOC_STATUS, GiftBadge, M, ORDER_STATUS, SideInput, kyThang, useLocThanh, usePage, useRange, vnd } from '../lib';
// [2026-12-01 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-077: thẻ "Đơn mất mạng chờ duyệt" (đóng góp)
import { DonMatMangChoDuyet } from './DonMatMangChoDuyet';
// [2026-12-07 05:30 PM Võ Hoàng] NGHIEM-THU — cột Nguồn = nguồn thật của đơn: POS · <tên shop> hoặc tên kênh online (đóng góp)
import { nguonDonPos, type KenhBan } from '../nguon';

type Line = { lineId: string; sku: string; name: string; isGift?: boolean; unitName: string; unitQty: number; unitPrice: number; amount: number; taxAmount: number; taxRate: number | null };
// [2026-11-30 09:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: đơn giao máy bán — cột Giao hàng, lọc trạng thái giao, cảnh báo treo quá N ngày (đóng góp)
type Delivery = { status: string; statusName: string; carrier: string; trackingNo: string; receiver: string; phone: string; address: string; fee: number; days: number; stale: boolean; failReason: string };
const DELIVERY_STATUS: Record<string, { label: string; tone: string }> = {
  waiting: { label: 'Chờ lấy hàng', tone: 'warn' }, shipping: { label: 'Đang giao', tone: 'info' }, delivered: { label: 'Đã giao', tone: 'ok' }, failed: { label: 'Không thành', tone: 'bad' },
};
const deliveryText = (d: Delivery) => [d.statusName, d.carrier, d.trackingNo].filter(Boolean).join(' · ');
type Row = {
  /** NT-BH-073: thông tin + trạng thái giao (null = đơn tại quầy). */
  delivery?: Delivery | null;
  id: string; code: string; branchCode: string; businessDate: string; createdAt: string; status: string; total: number; taxTotal: number;
  docKey: string; docStatus: string; cashier: string; shiftId: string; customerName: string; customerPhone: string; saleSource: string; saleSourceName: string;
  payments: { method: string; name: string; amount: number }[]; lines: Line[];
  stockShortOffline: { sku: string; need: number; have: number }[];
  priceChangedOffline: { sku: string; unit: string; price: number | null; clientPrice: number }[];
  /** NT-BH-070: tiền đã hoàn của đơn (mọi cửa hàng nhận trả) và các cửa hàng đã nhận trả. */
  returned?: number; returnedAt?: string[];
  /** Ghi chú hoá đơn thu ngân gõ ở máy bán (rỗng = không có). */
  note?: string;
  /** Nguồn thật (tính ở màn): "POS · <tên shop>" hoặc tên kênh online. */
  nguon?: string;
};

const cols: GridColumn<Row>[] = [
  { key: 'code', header: 'Mã phiếu', type: 'code', width: 130 },
// [2026-12-07 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T4: cột Ngày giờ kiểu datetime (dd/mm/yyyy HH:mm giờ Việt Nam, Excel ô ngày giờ thật) (đóng góp)
  { key: 'createdAt', header: 'Ngày giờ', type: 'datetime', width: 130 },
  { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 90 },
  { key: 'cashier', header: 'Thu ngân', width: 130 },
  // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: kênh bán của đơn (tên lúc bán) (đóng góp)
  // [2026-12-07 05:30 PM Võ Hoàng] cột Kênh thành Nguồn: POS · <tên shop> (Gần shop / kênh offline) hoặc tên kênh online (đóng góp)
  { key: 'nguon', header: 'Nguồn', width: 150, title: 'Nguồn thật của đơn: POS · tên shop, hoặc tên kênh online (Website, Shopee…) — kênh lúc bán xem ở ô lọc Kênh bán', value: (r) => r.nguon ?? r.saleSourceName },
  { key: 'delivery', header: 'Giao hàng', width: 190, value: (r) => (r.delivery ? deliveryText(r.delivery) : ''),
    render: (r) => (r.delivery ? (
      <span title={`Người nhận: ${r.delivery.receiver} · ${r.delivery.phone}
Địa chỉ: ${r.delivery.address}
Phí ship thu khách: ${vnd(r.delivery.fee)}${r.delivery.failReason ? `
Lý do không thành: ${r.delivery.failReason}` : ''}
Ở trạng thái này ${r.delivery.days} ngày`}>
        <Badge map={DELIVERY_STATUS} value={r.delivery.status} />{r.delivery.stale ? <span className="badge badge-bad" style={{ marginLeft: 4 }}>Treo {r.delivery.days} ngày</span> : null}
        {r.delivery.carrier ? ` ${r.delivery.carrier}` : ''}{r.delivery.trackingNo ? ` · ${r.delivery.trackingNo}` : ''}
      </span>
    ) : '') },
  { key: 'customerName', header: 'Khách', width: 160, render: (r) => (r.customerPhone ? `${r.customerName} · ${r.customerPhone}` : r.customerName) },
  { key: 'payments', header: 'Hình thức', width: 170, value: (r) => r.payments.map((p) => p.name).join(', '), render: (r) => r.payments.map((p) => `${p.name} ${vnd(p.amount)}`).join(' · ') },
  { key: 'total', header: 'Tổng tiền', type: 'money', sum: true, width: 120 },
  // [2026-11-29 03:25 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 T4: tiền đã hoàn của đơn (gồm trả ở shop khác) và shop đã nhận trả (đóng góp)
  { key: 'returned', header: 'Đã hoàn', type: 'money', sum: true, width: 110, value: (r) => r.returned ?? 0 },
  { key: 'returnedAt', header: 'Trả ở shop', type: 'code', width: 100, value: (r) => (r.returnedAt ?? []).join(', ') },
  { key: 'taxTotal', header: 'Tiền thuế', type: 'money', sum: true, width: 100, hidden: true },
  // [2026-12-14 10:20 AM Võ Hoàng] SUA-LOI — ghi chú hoá đơn của máy bán (đóng góp)
  { key: 'note', header: 'Ghi chú', width: 180, value: (r) => r.note ?? '' },
  { key: 'status', header: 'Trạng thái', width: 110, value: (r) => ORDER_STATUS[r.status]?.label ?? r.status, render: (r) => <Badge map={ORDER_STATUS} value={r.status} /> },
  { key: 'docStatus', header: 'Chứng từ sổ', width: 110, value: (r) => DOC_STATUS[r.docStatus]?.label ?? r.docStatus, render: (r) => <Badge map={DOC_STATUS} value={r.docStatus} /> },
  { key: 'docKey', header: 'Mã chứng từ', type: 'code', width: 200, hidden: true },
  // [2026-11-16 06:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-021: đơn bán dự phòng lúc mất mạng gửi bù mà thiếu tồn (đóng góp)
  { key: 'stockShortOffline', header: 'Lệch khi mất mạng (tồn / giá)', width: 190, value: (r) => r.stockShortOffline.length + r.priceChangedOffline.length,
    render: (r) => [...r.stockShortOffline.map((s) => `${s.sku}: cần ${s.need}, tồn ${s.have}`),
      // [2026-11-17 Võ Hoàng] NGHIEM-THU — NT-BH-022: đơn mất mạng bán giá cũ / chưa có giá (đóng góp)
      ...r.priceChangedOffline.map((p) => `${p.sku} (${p.unit}): bán ${p.clientPrice.toLocaleString('vi-VN')}, bảng giá ${p.price === null ? 'chưa có' : p.price.toLocaleString('vi-VN')}`)].join('; ') },
];

const lineCols: GridColumn<Line>[] = [
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
  // [2026-11-25 06:30 PM Võ Hoàng] NT-BH-034 — dòng quà có badge nổi bật (đóng góp)
  { key: 'name', header: 'Tên hàng', width: 260, render: (l) => (l.isGift ? <>{l.name} <GiftBadge /></> : l.name) },
  { key: 'isGift', header: 'Quà', width: 70, value: (l) => (l.isGift ? 'Quà' : ''), render: (l) => (l.isGift ? <GiftBadge /> : null) },
  { key: 'unitName', header: 'ĐVT', width: 70 },
  { key: 'unitQty', header: 'SL', type: 'qty', width: 60 },
  { key: 'unitPrice', header: 'Đơn giá', type: 'price', width: 100 },
  { key: 'gross', header: 'Thành tiền', type: 'money', sum: true, width: 110, value: (l) => l.amount + l.taxAmount },
  { key: 'taxRate', header: 'Thuế %', type: 'number', width: 60 },
  { key: 'taxAmount', header: 'Tiền thuế', type: 'money', sum: true, width: 100 },
];

/** Ô lọc riêng của BH13 (ngăn Bộ lọc) và giá trị mặc định. */
const LOC_MAC_DINH = { q: '', cashier: '', stockShort: '0', saleSource: '', delivery: '' };

// [2026-12-29 08:25 PM Nguyễn Văn Thủy] POS-VAO-BAN-HANG — thẻ Máy POS của màn lõi (nhận `nhung`, tiêu đề do màn lõi vẽ); đường cũ chuyển sang thẻ (đóng góp)
export function DonBanPage({ nhung }: { nhung?: boolean } = {}) {
  return nhung ? <DonBan /> : <ChuyenSang den="/ban-hang/phieu-ban?nguon=pos" />;
}

function DonBan() {
  // [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: kỳ mặc định tháng hiện tại (trước: hôm nay) (đóng góp)
  const r = useRange({ ...kyThang(), ...LOC_MAC_DINH });
  // NT-BH-073: bấm ô cảnh báo → chỉ đơn giao treo (mọi ngày bán); bấm lại → bỏ.
  const [staleOnly, setStaleOnly] = useState(false);
  const api = useApi();
  const channels = useQuery({ queryKey: ['pos-kenh-ban'], queryFn: () => api.get<{ items: (KenhBan & { active: boolean })[] }>(`${M}/channels`) });
  const branches = useQuery({ queryKey: ['pos-admin', 'branches'], queryFn: () => api.get<{ code: string; name: string }[]>('/api/v1/branches'), staleTime: 300_000 });
  const [pick, setPick] = useState<Row | null>(null);
  const [keToan, setKeToan] = useState<Row | null>(null);
  const q = usePage<Row[]>('orders', '/admin/orders', { ...r.applied, ...(staleOnly ? { delivery: 'stale' } : {}), pageSize: 500 });
  const stale = (q.data?.meta as { deliveryStale?: { days: number; count: number } } | undefined)?.deliveryStale;
  const sums = q.data?.meta?.sums ?? {};
  const rows = useMemo(() => {
    const ten = new Map((branches.data ?? []).map((b) => [b.code, b.name]));
    return (q.data?.data ?? []).map((x) => ({ ...x, nguon: nguonDonPos(x, channels.data?.items ?? [], ten.get(x.branchCode)) }));
  }, [q.data, channels.data, branches.data]);
  // NT-BH-077: thẻ đơn mất mạng chờ duyệt — số đơn chờ (mọi ngày, mọi cửa hàng) hiện trên nhãn thẻ.
  const [tab, setTab] = useState<'orders' | 'offline'>('orders');
  const pending = (usePage<unknown[]>('offline-reviews', '/admin/offline-reviews', { status: 'pending_approval', pageSize: 1 }).data?.meta as { pending?: number } | undefined)?.pending ?? 0;
  // [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit) — Kỳ / Chi nhánh trên thanh, ô lọc khác ở ngăn Bộ lọc (đóng góp)
  const t = useLocThanh(r, LOC_MAC_DINH);
  const nb = useNutBang();
  // [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g): cột ô tích + thanh "Đã chọn N" (Chứng từ kế toán khi chọn một đơn); cảnh báo đơn giao treo thành nút cảnh báo ở `trai` (đóng góp)
  const ch = useChonDong(rows, (x) => x.id);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const n = t.bl.nhap;
  const theDs = [
    ['orders', 'Đơn bán'],
    ['offline', <span title="Đơn bán lúc mất mạng gửi bù bị lệch (khuyến mại bản cũ / tính lại khác, giá, tổng, lượt, kênh, tồn) — đã ghi sổ theo tiền đã thu, chờ quản lý duyệt">
      Đơn mất mạng chờ duyệt{pending ? ` (${pending})` : ''}
    </span>],
  ] as const;
  return (
    <div>
      <div className="card">
      <TheDanhSach ds={theDs} chon={tab} onChon={setTab} />
      {tab === 'offline' ? <DonMatMangChoDuyet /> : (
      <>
        <ThanhDanhSach huongDan="pos-don-ban" lamMoi={() => void q.refetch()} bang={nb} ky={t.ky} chiNhanh={t.chiNhanh}
          trai={stale && stale.count > 0 ? (
            <button type="button" className="btn btn-sm" style={{ color: 'var(--warn, #b45309)' }} onClick={() => setStaleOnly((v) => !v)}
              title={`Đơn giao còn Chờ lấy hàng / Đang giao quá ${stale.days} ngày (mọi ngày bán của các chi nhánh đang lọc) — nhắc shop cập nhật hoặc đòi hãng. Bấm để lọc / bỏ lọc.`}>
              {staleOnly ? `Đang xem ${stale.count} đơn giao treo ✕` : `${stale.count} đơn giao treo quá ${stale.days} ngày`}
            </button>
          ) : undefined}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: (
            <button type="button" className="btn btn-sm" disabled={!mot?.docKey} title={mot ? (mot.docKey ? 'Chứng từ · Bút toán · Nhật ký định khoản của đơn (hoặc bấm đúp dòng)' : 'Đơn chưa có chứng từ sổ') : 'Chọn một đơn'}
              onClick={() => mot?.docKey && setKeToan(mot)}>Chứng từ kế toán</button>
          ) }}
          boLoc={t.bl.boLoc(
          <>
            <SideInput label="Mã phiếu / khách" value={n.q} onChange={(v) => t.bl.dat('q', v)} placeholder="HD…, SĐT, tên khách" />
            <SideInput label="Thu ngân" value={n.cashier} onChange={(v) => t.bl.dat('cashier', v)} />
            <label className="rp-field">
              <span>Kênh bán</span>
              <select className="input" value={n.saleSource} onChange={(e) => t.bl.dat('saleSource', e.target.value)}>
                <option value="">Tất cả</option>
                {(channels.data?.items ?? []).map((c) => <option key={c.code} value={c.code}>{c.active ? c.name : `${c.name} (ngừng)`}</option>)}
              </select>
            </label>
            <label className="row" style={{ gap: 6 }}>
              <input type="checkbox" checked={n.stockShort === '1'} onChange={(e) => t.bl.dat('stockShort', e.target.checked ? '1' : '0')} />
              Chỉ đơn mất mạng bị lệch (tồn / giá)
            </label>
            <label className="rp-field" title="Đơn giao của máy bán (khách trả trước, có thông tin giao). Treo = còn Chờ lấy hàng / Đang giao quá N ngày (N ở Cài đặt bán hàng BH17) — lọc treo xét mọi ngày bán">
              <span>Giao hàng</span>
              <select className="input" value={n.delivery} onChange={(e) => t.bl.dat('delivery', e.target.value)}>
                <option value="">Tất cả đơn</option>
                <option value="any">Chỉ đơn giao</option>
                <option value="open">Chưa giao xong (Chờ lấy + Đang giao)</option>
                <option value="waiting">Chờ lấy hàng</option>
                <option value="shipping">Đang giao</option>
                <option value="delivered">Đã giao</option>
                <option value="failed">Không thành</option>
                <option value="stale">Treo quá N ngày</option>
              </select>
            </label>
          </>,
        )} />
        <KpiCards items={[
          { key: 'n', label: 'Số đơn', value: sums.orders },
          { key: 't', label: 'Doanh thu', value: sums.total, tone: 'info' },
          { key: 'r', label: 'Đã hoàn (theo shop bán gốc)', value: sums.returned, tone: 'warn' },
          { key: 'net', label: 'Thuần', value: sums.net, tone: 'ok' },
          { key: 'ro', label: 'Trong đó trả ở shop khác', value: sums.returnedOtherShop, tone: 'info' },
        ]} />
        {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
          <>
            {/* [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: bấm đúp một đơn mở chứng từ kế toán như BH01 (Chứng từ · Bút toán · Nhật ký định khoản) (đóng góp) */}
            <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...cols]} rowKey={(x) => x.id} storageKey="pos.don-ban" onRowClick={setPick} onRowDoubleClick={(x) => x.docKey && setKeToan(x)}
              rowClassName={(x) => (x.id === pick?.id ? 'selected' : '')} emptyText="Không có đơn trong kỳ" maxHeight="46vh"
              exportName="don-ban-may-pos" exportTitle="Đơn bán máy POS" />
            <div className="card" style={{ marginTop: 8, padding: 8 }}>
              <b>Chi tiết · {pick ? `${pick.code} · ${pick.branchCode} · ca ${pick.shiftId || '—'}` : 'bấm một đơn ở trên'}</b>
              {pick?.note && <div style={{ margin: '4px 0', whiteSpace: 'pre-wrap' }}><span className="muted">Ghi chú hoá đơn:</span> {pick.note}</div>}
              {pick && <DataGrid rows={pick.lines} columns={lineCols} rowKey={(l) => l.lineId} storageKey="pos.don-ban.dong" maxHeight="28vh" exportName={`don-${pick.code}`} />}
            </div>
          </>
        )}
      </>
      )}
      </div>
      {keToan && <ChungTuKeToan docKey={keToan.docKey} title={`Đơn bán ${keToan.code}`} onClose={() => setKeToan(null)} />}
    </div>
  );
}
