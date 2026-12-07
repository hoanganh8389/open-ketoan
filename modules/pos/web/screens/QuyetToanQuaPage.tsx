/**
 * BH25 Quyết toán quà (phiếu NT-BH-069): dòng quà trên đơn máy bán / phiếu bán BH10, trừ phiếu trả (dòng âm). Bản chi tiết — mỗi lần nhận
 * một dòng (ngày, cửa hàng, khách, SĐT, chứng từ, chương trình, mã quà, SL, giá bán lẻ, giá vốn tháng / tạm tính); bản tổng hợp — theo khách /
 * chương trình / mã quà / cửa hàng. Xuất Excel cả hai bản. Chỉ ở open-ketoan (quyền pos:report) — máy bán không có vì có giá vốn.
 */
// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-069: màn Quyết toán quà (đóng góp)
import { DataGrid, ErrorBox, Loading, PageHeader, errorText, useApi, useQuery, type GridColumn } from '@bizcity/ui-kit';
// [2026-12-07 11:58 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 H5 (P10): kỳ trong tiêu đề Excel dd/mm/yyyy (đóng góp)
import { M, RangeLayout, SideStats, ky, useRange } from '../lib';

type Col<T> = GridColumn<T> & { title?: string };
type Detail = {
  source: string; kind: 'sale' | 'return'; refId: string; refCode: string; originalCode: string; date: string; branchCode: string;
  customerCode: string; customerName: string; phone: string; programKey: string; programName: string; sku: string; name: string; unit: string;
  qty: number; baseQty: number; retailPrice: number | null; retailValue: number | null; unitCost: number | null; cost: number; costMonth: string | null; provisional: boolean;
};
type Summary = { key: string; label: string; extra: string; times: number; qtyIn: number; qtyBack: number; qtyNet: number; retailValue: number; cost: number; provisional: number; uncosted: number };
type Totals = { lines: number; times: number; customers: number; qtyNet: number; retailValue: number; cost: number; provisional: number; uncosted: number };

const costState = (r: Detail) => (r.unitCost === null ? 'Chưa có giá vốn' : r.provisional ? `Tạm tính (${r.costMonth})` : r.costMonth ?? '');
const detailCols: Col<Detail>[] = [
  { key: 'date', header: 'Ngày', type: 'date', width: 90, title: 'Ngày chứng từ bán (lần nhận) / ngày phiếu trả' },
  { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 80 },
  { key: 'customerCode', header: 'Mã khách', type: 'code', width: 100 }, { key: 'customerName', header: 'Tên khách', width: 160 },
  { key: 'phone', header: 'SĐT', width: 100 },
  { key: 'refCode', header: 'Chứng từ', type: 'code', width: 130, title: 'Số đơn máy bán / phiếu bán BH10 / phiếu trả' },
  { key: 'kind', header: 'Loại', width: 70, value: (r) => (r.kind === 'return' ? 'Trả lại' : 'Nhận'), title: 'Trả lại = khách trả quà (dòng âm)' },
  { key: 'originalCode', header: 'Đơn gốc', type: 'code', width: 120, title: 'Chứng từ bán gốc của phiếu trả' },
  { key: 'programKey', header: 'Mã chương trình', type: 'code', width: 130 }, { key: 'programName', header: 'Chương trình', width: 180 },
  { key: 'sku', header: 'Mã quà', type: 'code', width: 90 }, { key: 'name', header: 'Tên quà', width: 180 }, { key: 'unit', header: 'ĐVT', width: 60 },
  { key: 'qty', header: 'SL', type: 'qty', sum: true, width: 60, title: 'Số lượng theo ĐVT của chứng từ (âm = trả lại)' },
  { key: 'baseQty', header: 'SL (ĐVT nhỏ nhất)', type: 'qty', sum: true, width: 90, title: 'Số lượng quy ĐVT nhỏ nhất — dùng tính giá vốn' },
  { key: 'retailPrice', header: 'Giá bán lẻ', type: 'money', width: 90, title: 'Giá bán hiện hành của cửa hàng theo ĐVT (gồm thuế)' },
  { key: 'retailValue', header: 'Trị giá bán lẻ', type: 'money', sum: true, width: 110, title: 'Giá bán lẻ × SL' },
  { key: 'unitCost', header: 'Đơn giá vốn', type: 'money', width: 90, title: 'Giá vốn bình quân tháng / ĐVT nhỏ nhất của cửa hàng' },
  { key: 'cost', header: 'Giá vốn', type: 'money', sum: true, width: 110, bold: true, title: 'SL (ĐVT nhỏ nhất) × đơn giá vốn' },
  { key: 'costMonth', header: 'Tháng giá vốn', width: 120, value: (r) => costState(r), title: 'Tháng lấy giá vốn; "Tạm tính" = tháng bán chưa tính giá vốn, lấy tháng gần nhất' },
];
const GROUP: Record<string, { label: string; extra: string; key: string }> = {
  customer: { key: 'Mã khách', label: 'Tên khách', extra: 'SĐT' }, program: { key: 'Mã chương trình', label: 'Chương trình', extra: '' },
  sku: { key: 'Mã quà', label: 'Tên quà', extra: 'ĐVT' }, shop: { key: 'Cửa hàng', label: '', extra: '' },
};
const summaryCols = (by: string): Col<Summary>[] => {
  const g = GROUP[by] ?? GROUP.customer!;
  return [
    { key: 'key', header: g.key, type: 'code', width: 130 },
    ...(g.label ? [{ key: 'label', header: g.label, width: 200 } as Col<Summary>] : []),
    ...(g.extra ? [{ key: 'extra', header: g.extra, width: 100 } as Col<Summary>] : []),
    { key: 'times', header: 'Số lần nhận', type: 'number', sum: true, width: 80, title: 'Số chứng từ bán có quà (một đơn hai mã quà tính một lần)' },
    { key: 'qtyIn', header: 'SL nhận', type: 'qty', sum: true, width: 80, title: 'ĐVT nhỏ nhất' },
    { key: 'qtyBack', header: 'SL trả lại', type: 'qty', sum: true, width: 80, title: 'Quà khách trả lại (phiếu trả)' },
    { key: 'qtyNet', header: 'SL thực nhận', type: 'qty', sum: true, width: 90, bold: true },
    { key: 'retailValue', header: 'Trị giá bán lẻ', type: 'money', sum: true, width: 110 },
    { key: 'cost', header: 'Giá vốn', type: 'money', sum: true, width: 110, bold: true },
    { key: 'note', header: 'Ghi chú giá vốn', width: 130, value: (r) => [r.provisional ? `tạm tính ${r.provisional}` : '', r.uncosted ? `chưa có giá vốn ${r.uncosted}` : ''].filter(Boolean).join(' · ') },
  ];
};

// [2026-12-03 08:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-084: thành thẻ của BH18 — `embedded` bỏ tiêu đề màn, giữ dòng mô tả (đóng góp)
export function QuyetToanQuaPage({ embedded = false }: { embedded?: boolean } = {}) {
  const r = useRange({ view: 'detail', groupBy: 'customer', program: '', customer: '', sku: '', source: '' });
  const api = useApi();
  const a = r.applied;
  const view = a.view === 'summary' ? 'summary' : 'detail';
  const query = {
    from: a.from, to: a.to, branchCodes: a.branches, view, ...(view === 'summary' ? { groupBy: a.groupBy || 'customer' } : {}),
    program: a.program ?? '', customer: a.customer ?? '', sku: a.sku ?? '', source: a.source ?? '',
  };
  const q = useQuery({
    queryKey: ['pos-admin', 'gift-settlement', query],
    queryFn: () => api.getPage<unknown[]>(`${M}/reports/gift-settlement`, Object.fromEntries(Object.entries(query).filter(([, v]) => v))) as Promise<{ data: unknown[]; meta?: { totals?: Totals; phieuBan?: string } }>,
  });
  const t = q.data?.meta?.totals;
  const set = (k: string, v: string) => r.setDraft({ ...r.draft, [k]: v });
  const by = a.groupBy || 'customer';
  return (
    <div>
      {embedded ? <div className="muted" style={{ fontSize: 12, margin: '0 0 6px' }}>Quà khách đã nhận theo từng lần nhận (đơn máy bán, phiếu bán BH10), trừ quà trả lại; tổng hợp theo khách / chương trình / mã quà / cửa hàng; giá bán lẻ và giá vốn tháng. Xuất Excel từ bảng.</div>
        : <PageHeader title="Quyết toán quà" code="BH25" subtitle="Quà khách đã nhận theo từng lần nhận (đơn máy bán, phiếu bán BH10), trừ quà trả lại; tổng hợp theo khách / chương trình / mã quà / cửa hàng; giá bán lẻ và giá vốn tháng. Xuất Excel từ bảng." />}
      {/* [2026-12-07 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G3: bảng lọc ghim bên trái, số tổng xếp dọc dưới nút Tìm kiếm, bảng bên phải (đóng góp) */}
      <RangeLayout r={r} id="pos-quyet-toan-qua" ghim side={t ? (
        <SideStats title="Số tổng trong kỳ" items={[
          { key: 't', label: 'Số lần nhận', value: t.times, hint: 'Số chứng từ bán có quà trong kỳ (đơn máy bán, phiếu BH10)' },
          { key: 'c', label: 'Số khách', value: t.customers, hint: 'Số khách khác nhau đã nhận quà' },
          { key: 'q', label: 'SL thực nhận', value: t.qtyNet, hint: 'Số quà đã nhận trừ quà trả lại' },
          { key: 'r', label: 'Trị giá bán lẻ', value: t.retailValue, tone: 'info', hint: 'SL thực nhận × giá bán lẻ hiện hành của cửa hàng' },
          { key: 'v', label: t.provisional ? `Giá vốn (tạm tính ${t.provisional})` : 'Giá vốn', value: t.cost, tone: t.provisional || t.uncosted ? 'warn' : 'ok', hint: 'SL thực nhận × giá vốn bình quân tháng của cửa hàng; tháng chưa tính giá vốn lấy tháng gần nhất (tạm tính)' },
        ]} />
      ) : undefined} more={(
        <>
          <label className="rp-field">
            <span>Bản</span>
            <select className="input" value={r.draft.view ?? 'detail'} onChange={(e) => set('view', e.target.value)}>
              <option value="detail">Chi tiết từng lần nhận</option><option value="summary">Tổng hợp</option>
            </select>
          </label>
          {r.draft.view === 'summary' && (
            <label className="rp-field">
              <span>Tổng hợp theo</span>
              <select className="input" value={r.draft.groupBy ?? 'customer'} onChange={(e) => set('groupBy', e.target.value)}>
                <option value="customer">Khách</option><option value="program">Chương trình</option><option value="sku">Mã quà</option><option value="shop">Cửa hàng</option>
              </select>
            </label>
          )}
          <label className="rp-field"><span>Chương trình (mã / tên)</span><input className="input" value={r.draft.program ?? ''} placeholder="Gõ một phần" onChange={(e) => set('program', e.target.value)} /></label>
          <label className="rp-field"><span>Khách (mã / tên / SĐT)</span><input className="input" value={r.draft.customer ?? ''} placeholder="Gõ một phần" onChange={(e) => set('customer', e.target.value)} /></label>
          <label className="rp-field"><span>Mã quà</span><input className="input" value={r.draft.sku ?? ''} onChange={(e) => set('sku', e.target.value)} /></label>
          <label className="rp-field">
            <span>Nguồn quà</span>
            <select className="input" value={r.draft.source ?? ''} onChange={(e) => set('source', e.target.value)}>
              <option value="">Tất cả</option><option value="promo">Khuyến mại</option><option value="loyalty">Đổi điểm</option>
            </select>
          </label>
        </>
      )}>
        {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : view === 'summary' ? (
          <DataGrid rows={(q.data?.data ?? []) as Summary[]} columns={summaryCols(by) as GridColumn<Summary>[]} rowKey={(x) => x.key || '-'} storageKey={`pos.quyet-toan-qua.${by}`}
            maxHeight="60vh" emptyText="Không có quà trong kỳ" exportName={`quyet-toan-qua-tong-hop-${by}`} exportTitle={`Quyết toán quà — tổng hợp theo ${({ customer: 'khách', program: 'chương trình', sku: 'mã quà', shop: 'cửa hàng' } as Record<string, string>)[by]} ${ky(a.from, a.to)}`} />
        ) : (
          <DataGrid rows={(q.data?.data ?? []) as Detail[]} columns={detailCols as GridColumn<Detail>[]} rowKey={(x, i) => `${x.source}|${x.refId}|${x.sku}|${i}`} storageKey="pos.quyet-toan-qua.ct"
            rowClassName={(x) => (x.kind === 'return' ? 'muted' : '')} maxHeight="60vh" emptyText="Không có quà trong kỳ"
            exportName="quyet-toan-qua-chi-tiet" exportTitle={`Quyết toán quà — chi tiết từng lần nhận ${ky(a.from, a.to)}`} />
        )}
        <p className="muted">
          Một lần nhận = một chứng từ bán có quà. Quà trả lại (phiếu trả) là dòng âm, ghi ở ngày trả. Giá bán lẻ theo giá hiện hành của cửa hàng; giá vốn bình quân tháng của cửa hàng,
          tháng chưa tính giá vốn lấy tháng gần nhất có giá ("Tạm tính"). Chương trình chưa có ô nhà cung cấp nên chưa tổng hợp theo NCC.
          {q.data?.meta?.phieuBan === 'unavailable' && <b> Chưa gồm phiếu BH10 (module Phiếu bán nhập tay chưa bật hoặc bạn chưa có quyền xem).</b>}
        </p>
      </RangeLayout>
    </div>
  );
}
