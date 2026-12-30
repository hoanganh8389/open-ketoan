// [2026-12-23 11:55 PM Nguyễn Văn Thủy] BL-09 — MH21 thẻ "So bốn bên": đặt / nhận / hoá đơn / đã trả trên cùng đơn, phần khớp, phần chờ chốt, nơi ghi tồn (FR38–40) (đóng góp)
/**
 * So bốn bên của đơn đặt (mua HO, giao thẳng cửa hàng): mỗi dòng = một đơn × một mã.
 *  - Đặt, Nhận (phiếu nhập đã ghi sổ — căn cứ ghi kho), Hoá đơn (SL trên hoá đơn NCC gắn phiếu nhập), Đã trả (cả đơn).
 *  - Phần khớp = min(nhận, hoá đơn) gồm thuế; Chờ chốt = hoá đơn vượt thực nhận, không trả; Còn nợ = phần khớp − đã trả.
 *  - Nơi ghi tồn: chi nhánh của phiếu nhập. Giá nhập gồm cước (chưa thuế).
 * Người không có quyền xem giá kho: máy chủ che tiền / giá (masked) → bỏ hẳn các cột đó.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { useQuyenMan } from '@/lib/auth';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading } from '@/components/ui';
import { num } from '@/lib/format';
import { P } from '../du-lieu';
import { dmy } from '../chung';

interface Line {
  sku: string; name: string; unit: string; price: number | null; ordered: number; received: number; invoiced: number | null;
  matchedQty: number; overQty: number; pendingQty: number; matchedValue: number | null; pendingValue: number | null;
  stockQty: number; stockPlaces: { branchCode: string; qty: number }[]; freight: number | null; unitCost: number | null;
}
interface Close { method: string; label: string; note: string; by: string; at: string }
interface Order {
  orderId: string; orderNo: string; orderDate: string; partnerCode: string; buyerBranch: string; receiveBranches: string[];
  receipts: { id: string; docNo: string }[]; paid: number | null; matchedValue: number | null; pendingValue: number | null; debt: number | null;
  stockQty: number; close: Close | null; lines: Line[];
}
interface Res { orders: Order[]; masked: string[] }
type Row = Line & { key: string; o: Order; first: boolean };

const CACH: [string, string][] = [['ncc_giam', 'NCC điều chỉnh giảm'], ['ncc_giao_bu', 'NCC giao bù']];
const tien = (v: number | null | undefined) => (v === null || v === undefined ? '' : num(v, 0));

export function SoBonBen({ from, to, partner }: { from: string; to: string; partner: string }) {
  const qm = useQuyenMan('mua-hang.doi-chieu'); // [2026-12-29 06:02 PM Nguyễn Văn Thủy] VFER-G4 — Chốt theo khai báo màn MH21 (đóng góp)
  const q = useQuery({ queryKey: ['mua-hang', 'order-four-way', from, to, partner], queryFn: () => api.get<Res>(`${P}/order-four-way`, { from: from || undefined, to: to || undefined, partnerCode: partner || undefined }) });
  const [cach, setCach] = useState<Record<string, string>>({});
  const [loi, setLoi] = useState<string | null>(null);
  const chot = async (o: Order) => {
    setLoi(null);
    try { await api.post(`${P}/order-four-way/${o.orderId}/close`, { method: cach[o.orderId] ?? 'ncc_giam' }); await q.refetch(); }
    catch (e) { setLoi(errorText(e)); }
  };
  const coGia = !(q.data?.masked?.length);
  const rows: Row[] = (q.data?.orders ?? []).flatMap((o) => o.lines.map((l, i) => ({ ...l, key: `${o.orderId}-${l.sku}`, o, first: i === 0 })));
  const moDon = (r: Row) => <Link to={`/mua-hang/chung-tu?mo=${encodeURIComponent(r.o.orderId)}`} title="Mở ở Chứng từ mua hàng">{r.o.orderNo}</Link>;
  const cot: Column<Row>[] = [
    { key: 'orderDate', header: 'Ngày đơn', width: 90, value: (r) => dmy(r.o.orderDate) },
    { key: 'orderNo', header: 'Đơn đặt', width: 110, value: (r) => r.o.orderNo, render: moDon },
    { key: 'partner', header: 'Nhà cung cấp', type: 'code', width: 110, value: (r) => r.o.partnerCode },
    { key: 'buyer', header: 'Đứng tên mua', width: 100, title: 'Chi nhánh lập đơn, chịu nợ nhà cung cấp — không phải nơi có hàng', value: (r) => r.o.buyerBranch },
    { key: 'sku', header: 'Mã', type: 'code', width: 100 },
    { key: 'name', header: 'Tên hàng', width: 200 },
    { key: 'unit', header: 'ĐVT', width: 60 },
    { key: 'ordered', header: 'Đặt', type: 'qty', width: 75, title: 'Số lượng trên đơn đặt' },
    { key: 'received', header: 'Nhận', type: 'qty', width: 75, title: 'Thực nhận theo phiếu nhập đã ghi sổ — căn cứ duy nhất để ghi kho' },
    { key: 'invoiced', header: 'Hoá đơn', type: 'qty', width: 80, title: 'Số lượng trên hoá đơn nhà cung cấp gắn ở phiếu nhập của đơn. Trống = chưa có hoá đơn',
      value: (r) => r.invoiced ?? '', render: (r) => (r.invoiced === null ? <span className="muted">Chưa có</span> : num(r.invoiced, 4)) },
    { key: 'paid', header: 'Đã trả', type: 'money', width: 110, title: 'Tiền đã trả nhà cung cấp cho cả đơn (phiếu trả tiền đã ghi sổ gắn đơn hoặc phiếu nhập của đơn)',
      value: (r) => (r.first ? r.o.paid : null), render: (r) => (r.first ? tien(r.o.paid) : '') },
    { key: 'matchedValue', header: 'Phần khớp', type: 'money', width: 115, title: 'Giá trị gồm thuế của phần vừa nhận vừa có hoá đơn = min(nhận, hoá đơn) × đơn giá gồm thuế', render: (r) => tien(r.matchedValue) },
    { key: 'pendingValue', header: 'Chờ chốt', type: 'money', width: 105, title: 'Hoá đơn vượt thực nhận, gồm thuế — chưa trả; chốt (NCC điều chỉnh giảm / giao bù) thì về 0',
      render: (r) => (r.pendingValue ? <span className="mh-warn">{tien(r.pendingValue)}</span> : r.overQty && r.o.close ? <span className="muted" title={`${r.o.close.by} · ${dmy(r.o.close.at.slice(0, 10))}${r.o.close.note ? ` · ${r.o.close.note}` : ''}`}>{r.o.close.label}</span> : '') },
    { key: 'debt', header: 'Còn nợ', type: 'money', width: 110, title: 'Nợ phần khớp = phần khớp − đã trả (cả đơn); không tính phần chờ chốt',
      value: (r) => (r.first ? r.o.debt : null), render: (r) => (r.first ? tien(r.o.debt) : '') },
    { key: 'stock', header: 'Nơi ghi tồn', width: 150, title: 'Chi nhánh của phiếu nhập — nơi thật sự có hàng', value: (r) => r.stockPlaces.map((p) => `${p.branchCode}: ${num(p.qty, 4)}`).join('; '),
      render: (r) => (r.stockPlaces.length ? r.stockPlaces.map((p) => `${p.branchCode}: ${num(p.qty, 4)}`).join('; ') : <span className="muted">Chưa nhận</span>) },
    { key: 'unitCost', header: 'Giá nhập gồm cước', type: 'price', width: 120, title: 'Đơn giá chưa thuế cộng cước / chi phí mua phân bổ theo số thực nhận', render: (r) => (r.unitCost === null ? '' : num(r.unitCost, 2)) },
    { key: 'chot', header: 'Chốt', width: 220, noFilter: true, noSort: true, value: (r) => r.o.close?.label ?? '',
      render: (r) => (!r.first || !r.o.pendingValue || r.o.close ? null : (
        <span className="row" style={{ gap: 4, alignItems: 'center' }}>
          <select className="select input" value={cach[r.o.orderId] ?? 'ncc_giam'} title="Cách xử lý phần hoá đơn vượt thực nhận" onChange={(e) => setCach({ ...cach, [r.o.orderId]: e.target.value })}>
            {CACH.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <button type="button" className="btn btn-sm" disabled={!!qm.lyDo('orderClose')} title={qm.lyDo('orderClose')} onClick={() => void chot(r.o)}>Chốt</button>
        </span>)) },
  ];
  const cols = coGia ? cot : cot.filter((c) => c.type !== 'money' && c.type !== 'price' && c.key !== 'chot');
  return (
    <>
      <ErrorBox error={q.error ? errorText(q.error) : loi} />
      {q.isLoading ? <Loading /> : (
        <DataGrid gon storageKey="mh-so-bon-ben" exportName="so-bon-ben-don-dat" rows={rows} rowKey={(r) => r.key} columns={cols}
          emptyText="Không có đơn đặt đã duyệt trong kỳ" />
      )}
    </>
  );
}
