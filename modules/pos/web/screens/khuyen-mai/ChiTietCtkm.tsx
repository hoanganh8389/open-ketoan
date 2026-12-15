/**
 * Thẻ CTKM — xem đủ khai báo một chương trình (NT-BH-099 B3), chế độ xem trước rồi mới sửa (§7): thông tin chung, phạm vi cửa hàng,
 * phạm vi hàng / quà / điều kiện, hạn mức + ngân sách, lịch sử (các bản đã phát hành + nhật ký lập / gửi / duyệt), đơn đã áp theo cửa hàng.
 * Nút Sửa / Nhân bản / Dừng / Thử tính do màn truyền vào (cùng thanh nút danh sách).
 */
// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099 B3: chi tiết chương trình ở chế độ xem (đóng góp)
import { useState, type ReactNode } from 'react';
import { DataGrid, ErrorBox, Loading, errorText, useApi, useCan, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { M, ngay, vnd } from '../../lib';
import { phamViCuaHang, phamViHang, thongTinChung, type DongXem } from './chi-tiet';
import { HanMucSoLuong } from './HanMucForm';
import { LOG_LABEL } from './model';
import type { OldForm } from './old-types';
import type { Draft } from './Drafts';

export type BanPhatHanh = { version: number; effectiveFrom: string | null; effectiveTo: string | null; status: string; reason: string | null; applied: number; publishedBy: string; publishedAt: string };
type LogRow = { action: string; actorName: string; actor: string; note: string; at: string };
type ShopRow = { key: string; branchCode: string; unit?: string; orders: number; discount: number; gifts: number; released: number };
type UseRow = { source: string; refId: string; code: string; businessDate: string; discount: number; gifts: number; released: boolean };

const THE = [['chung', 'Thông tin chung'], ['hang', 'Hàng / quà / điều kiện'], ['han-muc', 'Hạn mức + ngân sách'], ['lich-su', 'Lịch sử'], ['don', 'Đơn đã áp']] as const;
type The = (typeof THE)[number][0];

function Bang({ rows }: { rows: DongXem[] }) {
  return (
    // vf-ngoai-le: khối nhãn · giá trị của màn chi tiết (không tiêu đề cột), không phải danh sách — chờ thành phần nhãn / giá trị của lõi — [2026-12-14 06:10 PM Võ Hoàng] PHASE-047 S047-15 (đóng góp)
    <table className="grid-table" style={{ width: '100%', maxWidth: 900 }}>
      <tbody>{rows.map((r, i) => <tr key={`${r.muc}-${i}`}><td style={{ width: 240 }} className="muted">{r.muc}</td><td>{r.giaTri}</td></tr>)}</tbody>
    </table>
  );
}

const verCols: GridColumn<BanPhatHanh>[] = [
  { key: 'version', header: 'Bản', type: 'number', width: 60 },
  { key: 'effectiveFrom', header: 'Áp từ', type: 'date', width: 100 },
  { key: 'effectiveTo', header: 'Áp đến', type: 'date', width: 100, render: (v) => (v.effectiveTo ? ngay(v.effectiveTo) : <span className="muted">không hạn</span>) },
  { key: 'reason', header: 'Tên / lý do', width: 280, value: (v) => v.reason ?? '' },
  { key: 'publishedBy', header: 'Người phát hành', width: 150 },
  { key: 'publishedAt', header: 'Lúc phát hành', type: 'datetime', width: 130 },
  { key: 'applied', header: 'Chứng từ đã áp', type: 'number', width: 110, sum: true },
];
const logCols: GridColumn<LogRow & { ban: string }>[] = [
  { key: 'at', header: 'Lúc', type: 'datetime', width: 130 },
  { key: 'ban', header: 'Bản nháp', width: 110 },
  { key: 'action', header: 'Việc', width: 120, value: (r) => LOG_LABEL[r.action] ?? r.action },
  { key: 'actorName', header: 'Người làm', width: 160, value: (r) => r.actorName || r.actor },
  { key: 'note', header: 'Ghi chú', width: 280 },
];
const shopCols: GridColumn<ShopRow>[] = [
  { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 100 },
  { key: 'unit', header: 'Chi nhánh', type: 'code', width: 90, value: (r) => r.unit ?? '' },
  { key: 'orders', header: 'Số đơn áp', type: 'number', sum: true, width: 90 },
  { key: 'discount', header: 'Tiền giảm', type: 'money', sum: true, width: 120 },
  { key: 'gifts', header: 'Số quà', type: 'qty', sum: true, width: 80 },
  { key: 'released', header: 'Đơn đã trả lượt', type: 'number', sum: true, width: 110 },
];
const useCols: GridColumn<UseRow>[] = [
  { key: 'code', header: 'Số phiếu', type: 'code', width: 130 },
  { key: 'source', header: 'Nguồn', width: 120, value: (r) => (r.source === 'pos' ? 'Máy bán' : 'Phiếu bán BH10') },
  { key: 'businessDate', header: 'Ngày bán', type: 'date', width: 100 },
  { key: 'discount', header: 'Tiền giảm', type: 'money', sum: true, width: 110 },
  { key: 'gifts', header: 'Số quà', type: 'qty', sum: true, width: 80 },
  { key: 'released', header: 'Trả lượt', width: 90, value: (r) => (r.released ? 'Đã trả' : '') },
];

export function ChiTietCtkm({ policyKey, form, loading, error, versions, from, today, actions, onBack }: {
  policyKey: string; form: OldForm | null; loading: boolean; error: unknown; versions: readonly BanPhatHanh[];
  /** Ngày bắt đầu chương trình — kỳ của "Đơn đã áp" (tới hôm nay). */
  from: string; today: string; actions: ReactNode; onBack: () => void;
}) {
  const api = useApi();
  const can = useCan();
  const [the, setThe] = useState<The>('chung');
  const [shop, setShop] = useState<string | null>(null);
  const kyFrom = from && from <= today ? from : `${today.slice(0, 8)}01`;
  // Lịch sử nhật ký: các bản nháp đã phát hành / chưa phát hành của mã (mỗi bản một nhật ký).
  const drafts = useQuery({
    queryKey: ['km', 'chi-tiet-nhap', policyKey], enabled: the === 'lich-su',
    queryFn: async () => {
      const lists = await Promise.all([api.get<Draft[]>(`${M}/promo/drafts`, { q: policyKey }), api.get<Draft[]>(`${M}/promo/drafts`, { status: 'published', q: policyKey })]);
      const mine = [...lists[0], ...lists[1]].filter((d, i, a) => d.key === policyKey && a.findIndex((x) => x.id === d.id) === i);
      const logs = await Promise.all(mine.map((d) => api.get<Draft & { log: LogRow[] }>(`${M}/promo/drafts/${d.id}`)
        .then((x) => (x.log ?? []).map((l) => ({ ...l, ban: d.publishedVersion ? `bản ${d.publishedVersion}` : 'chưa phát hành' })))
        // nuot-loi: một bản nháp đọc nhật ký lỗi thì bỏ qua bản đó, các bản khác vẫn hiện
        .catch(() => [] as (LogRow & { ban: string })[])));
      return logs.flat().sort((a, b) => b.at.localeCompare(a.at));
    },
  });
  const shops = useQuery({
    queryKey: ['km', 'chi-tiet-don', policyKey, kyFrom, today], enabled: the === 'don',
    queryFn: () => api.get<ShopRow[]>(`${M}/promo/report`, { key: policyKey, from: kyFrom, to: today }),
  });
  const canOrders = can('pos:report');
  const orders = useQuery({
    queryKey: ['km', 'chi-tiet-don-shop', policyKey, shop, kyFrom, today], enabled: the === 'don' && Boolean(shop) && canOrders,
    queryFn: () => api.get<UseRow[]>(`${M}/promo/report/orders`, { key: policyKey, branchCodes: shop!, from: kyFrom, to: today }),
  });
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {/* NT-BH-099 B8 (11): thanh nút danh mục của Core — cùng cỡ nút với danh sách CTKM */}
      {/* [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: bỏ CatalogToolbar (§3g) — thanh nút của màn chi tiết là một hàng ct-toolbar: ← Danh sách · mã — tên · nút chương trình (đóng góp) */}
      <div className="ct-toolbar" role="toolbar" aria-label="Việc với chương trình đang xem">
        {/* [2026-12-08 01:39 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: nút về danh sách nổi rõ (btn-dieu-huong) (đóng góp) */}
        <button type="button" className="btn btn-sm btn-dieu-huong" onClick={onBack} title="Về danh sách chương trình">← Danh sách</button>
        <b style={{ marginRight: 8, alignSelf: 'center' }}>{policyKey}{form?.name ? ` — ${form.name}` : ''}</b>
        {actions}
      </div>
      <div className="tabs" role="tablist">
        {THE.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={the === k} className={`tab ${the === k ? 'active' : ''}`} onClick={() => setThe(k)}>{l}</button>)}
      </div>
      {loading ? <Loading /> : error ? <ErrorBox error={errorText(error)} /> : !form ? <p className="muted">Chương trình không thuộc 8 loại của form — không đọc được nội dung ở màn.</p> : (
        <>
          {the === 'chung' && <Bang rows={[...thongTinChung(form), { muc: 'Phạm vi cửa hàng', giaTri: phamViCuaHang(form) }]} />}
          {the === 'hang' && <Bang rows={phamViHang(form)} />}
        </>
      )}
      {the === 'han-muc' && <HanMucSoLuong policyKey={policyKey} />}
      {the === 'lich-su' && (
        <>
          <b>Các bản đã phát hành</b>
          <DataGrid rows={[...versions].reverse()} columns={verCols} rowKey={(v) => String(v.version)} storageKey="pos.ctkm.chi-tiet.ban" maxHeight="30vh" exportName={`ban-${policyKey}`} />
          <b>Nhật ký lập / gửi duyệt / duyệt / từ chối / ngừng</b>
          {drafts.isLoading ? <Loading /> : drafts.error ? <ErrorBox error={errorText(drafts.error)} /> : (
            <DataGrid rows={drafts.data ?? []} columns={logCols} rowKey={(r, i) => `${r.at}-${r.action}-${i}`} storageKey="pos.ctkm.chi-tiet.nhat-ky" maxHeight="30vh" emptyText="Chưa có nhật ký (chương trình chuyển từ website hoặc trước khi có nháp)" exportName={`nhat-ky-${policyKey}`} />
          )}
        </>
      )}
      {the === 'don' && (
        <>
          <span className="muted" title={`Đơn còn tính lượt (không gồm đơn đã trả cả đơn, đã huỷ, phiếu đã bỏ duyệt). Bấm một cửa hàng để xem đơn${canOrders ? '' : ' (cần quyền báo cáo máy bán)'}`}>Từ {ngay(kyFrom)} đến {ngay(today)}</span>
          {shops.isLoading ? <Loading /> : shops.error ? <ErrorBox error={errorText(shops.error)} /> : (
            <DataGrid rows={(shops.data ?? []).filter((r) => r.key === policyKey)} columns={shopCols} rowKey={(r) => r.branchCode} storageKey="pos.ctkm.chi-tiet.shop" onRowClick={(r) => setShop(r.branchCode)}
              rowClassName={(r) => (r.branchCode === shop ? 'selected' : '')} maxHeight="30vh" emptyText="Chưa có đơn áp chương trình" exportName={`don-ap-${policyKey}`} />
          )}
          {shop && canOrders && (orders.isLoading ? <Loading /> : orders.error ? <ErrorBox error={errorText(orders.error)} /> : (
            <DataGrid rows={orders.data ?? []} columns={useCols} rowKey={(x) => `${x.source}-${x.refId}`} storageKey="pos.ctkm.chi-tiet.don" maxHeight="30vh"
              exportName={`don-ap-${policyKey}-${shop}`} note={`${vnd((orders.data ?? []).length)} đơn ở ${shop}`} />
          ))}
        </>
      )}
    </div>
  );
}
