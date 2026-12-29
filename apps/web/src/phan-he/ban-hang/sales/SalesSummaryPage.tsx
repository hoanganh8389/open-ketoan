/**
 * Tổng hợp bán hàng: doanh số bán, hàng trả lại, doanh thu thuần, thuế — xem theo
 * phiếu (mặc định: mỗi phiếu một dòng, kèm tiền đã thu, ghi nợ, hình thức thanh toán) hoặc gom theo
 * ngày / tháng / chi nhánh / mặt hàng / khách hàng / loại thuế (chọn ở hàng thẻ phía trên bảng).
 */
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { date, defaultFrom, defaultTo, money, num } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { FilterLayout } from '@/components/ReportPanel';
import { BranchSelect, DateRange } from '@/components/filters';
import { Empty, ErrorBox, Loading, Money } from '@/components/ui';
import { KindSelect, Qty, ScopeSelect } from '../../../components/salesFilters';
import { DocumentDetail } from '../../../features/documents/DocumentDetail';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ChonNhomHang } from '@/components/CayNhomHang';
import { PrintButton } from '@/components/print';
import { summaryTemplates } from './mauIn/baoCaoBanHang';
import { MaThut, gopNhom, usePartnerFamilies, type GopRow } from '../../../features/catalog/nhomChaCon';
import { useT } from '@bizcity/web-shell/i18n';
// [2026-12-23 10:08 AM Võ Hoàng] S047-20 — PR hai: chữ còn lại qua t() (vùng banhang + khoá ketoan có sẵn), màn vi không đổi chữ (đóng góp)

type GroupBy = 'document' | 'day' | 'month' | 'branch' | 'warehouse' | 'product' | 'customer' | 'taxCode' | 'industry' | 'brand' | 'itemGroup' | 'itemGroup1' | 'itemGroup2' | 'itemGroup3' | 'itemType' | 'customerGroup' | 'department' | 'employee';
/** Mỗi cách nhóm: nhãn thẻ, tiêu đề cột mã / tên / thông tin thêm (để trống = không hiện cột). */
const GROUPS: { key: GroupBy; tab: string; keyHead: string; labelHead?: string; extraHead?: string }[] = [
  { key: 'document', tab: 'Theo phiếu', keyHead: 'Số chứng từ' },
  { key: 'day', tab: 'Theo ngày', keyHead: 'Ngày' },
  { key: 'month', tab: 'Theo tháng', keyHead: 'Tháng' },
  { key: 'branch', tab: 'Theo chi nhánh', keyHead: 'Mã chi nhánh', labelHead: 'Tên chi nhánh' },
  // [2026-11-26 09:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-047: xem theo kho (dòng không ghi kho = kho mặc định của chi nhánh) (đóng góp)
  { key: 'warehouse', tab: 'Theo kho', keyHead: 'Mã kho', labelHead: 'Tên kho', extraHead: 'Chi nhánh' },
  { key: 'product', tab: 'Theo mặt hàng', keyHead: 'Mã hàng', labelHead: 'Tên hàng', extraHead: 'ĐVT' },
  { key: 'customer', tab: 'Theo khách hàng', keyHead: 'Mã khách', labelHead: 'Tên khách hàng', extraHead: 'Mã số thuế' },
  { key: 'taxCode', tab: 'Theo loại thuế', keyHead: 'Loại thuế' },
  // [2026-11-27 08:40 AM Nguyễn Văn Thủy] #65 tab Test: thêm lại tổng hợp theo ngành hàng / nhãn hàng / nhóm hàng (mã phân loại của mặt hàng) cạnh cây nhóm cấp 1–3 (đóng góp)
  { key: 'industry', tab: 'Theo ngành hàng', keyHead: 'Mã ngành', labelHead: 'Ngành hàng' },
  { key: 'brand', tab: 'Theo nhãn hàng', keyHead: 'Mã nhãn', labelHead: 'Nhãn hàng' },
  { key: 'itemGroup', tab: 'Theo nhóm hàng', keyHead: 'Mã nhóm', labelHead: 'Nhóm hàng' },
  // [2026-11-03 04:30 PM Nguyễn Văn Thủy] NHOM — tổng hợp theo cây nhóm hàng cấp 1 / 2 / 3 (cộng dồn nhánh con), thay 3 thẻ ngành / nhãn / nhóm rời
  { key: 'itemGroup1', tab: 'Theo nhóm cấp 1', keyHead: 'Mã nhóm', labelHead: 'Nhóm hàng cấp 1' },
  { key: 'itemGroup2', tab: 'Theo nhóm cấp 2', keyHead: 'Mã nhóm', labelHead: 'Nhóm hàng cấp 2' },
  { key: 'itemGroup3', tab: 'Theo nhóm cấp 3', keyHead: 'Mã nhóm', labelHead: 'Nhóm hàng cấp 3' },
  { key: 'itemType', tab: 'Theo loại hàng', keyHead: 'Mã loại hàng', labelHead: 'Loại hàng' },
  { key: 'customerGroup', tab: 'Theo nhóm khách', keyHead: 'Mã nhóm khách', labelHead: 'Nhóm khách hàng' },
  { key: 'department', tab: 'Theo bộ phận (cửa hàng)', keyHead: 'Mã bộ phận', labelHead: 'Bộ phận' },
  { key: 'employee', tab: 'Theo nhân viên', keyHead: 'Mã nhân viên', labelHead: 'Tên nhân viên' },
];

interface Measures { saleDocs: number; returnDocs: number; saleQty: number; saleAmount: number; returnQty: number; returnAmount: number; netAmount: number; tax: number; total: number }
interface Row extends Measures {
  key: string; label: string; extra: string;
  // Chỉ có khi xem theo phiếu.
  docId?: string; docDate?: string; docNo?: string; isReturn?: boolean; invoiceNo?: string; invoiceSerial?: string;
  branchCode?: string; partnerCode?: string; partnerName?: string; methods?: string; paid?: number; onCredit?: number; remaining?: number;
}
interface Data { rows: Row[]; totals: Measures & { paid: number; onCredit: number } }

export function SalesSummaryPage() {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const [f, setF] = useState({ from: defaultFrom(), to: defaultTo(), branchCodes: '', warehouseCodes: '', groups: '', kind: 'all', scope: 'all', groupBy: 'document' as GroupBy });
  const [docId, setDocId] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const q = useQuery({ queryKey: ['sales-summary', f], queryFn: () => api.get<Data>('/api/v1/reports/sales-summary', f) });
  const d = q.data;
  const g = GROUPS.find((x) => x.key === f.groupBy)!;
  const lead = 1 + (g.labelHead ? 1 : 0) + (g.extraHead ? 1 : 0);
  // [2026-11-13 Nguyễn Văn Thủy] theo khách hàng: xem theo nhóm mẹ – chi nhánh, chi nhánh ngay dưới, dòng Cộng nhóm (đóng góp)
  const fam = usePartnerFamilies();
  const [gop, setGop] = useState(false);
  const MEASURES = ['saleDocs', 'returnDocs', 'saleQty', 'saleAmount', 'returnQty', 'returnAmount', 'netAmount', 'tax', 'total'] as const;
  const shown: GopRow<Row>[] = gopNhom(d?.rows ?? [], gop && f.groupBy === 'customer', fam, {
    partnerOf: (r) => r.key, nameKey: 'label',
    merge: (list) => ({ ...list[0]!, key: '', extra: '', ...Object.fromEntries(MEASURES.map((k) => [k, list.reduce((s, x) => s + (x[k] ?? 0), 0)])) }),
  });
  const showKey = (r: Row) => (f.groupBy === 'day' ? date(r.key) : f.groupBy === 'month' ? r.label : r.key || t('banhang:common.none'));

  return (
    <>
      <PageHeader
        title={t('banhang:bh02.title')}
        code="BH02"
        subtitle={t('banhang:bh02.subtitle')}
        helpKey="tong-hop-ban-hang"
      />
      <FilterLayout boThamSo={{ value: f, onApply: setF }}
        print={<PrintButton screen="BH02" templates={summaryTemplates(f.groupBy)} disabled={!d} title={!d ? t("bang:khoa.no_data") : undefined}
          getDocs={() => (d ? [{ ...f, tab: g.tab, keyHead: g.keyHead, labelHead: g.labelHead, extraHead: g.extraHead, rows: d.rows }] : [])} />}
        filters={
          <>
            <DateRange from={f.from} to={f.to} onChange={(from, to) => set({ from, to })} />
            <BranchSelect value={f.branchCodes} onChange={(branchCodes) => set({ branchCodes })} warehouses={{ value: f.warehouseCodes, onChange: (warehouseCodes) => set({ warehouseCodes }) }} />
            <ChonNhomHang value={f.groups} onChange={(groups) => set({ groups })} />
            <KindSelect value={f.kind} onChange={(kind) => set({ kind })} />
            <ScopeSelect value={f.scope} onChange={(scope) => set({ scope })} />
          </>
        }
      >
        {d && (
          <div className="kpis">
            <div className="card kpi"><div className="label">{t('banhang:bh02.kpi_sales', { n: num(d.totals.saleDocs) })}</div><div className="value"><Money value={d.totals.saleAmount} blankZero={false} /></div></div>
            <div className="card kpi"><div className="label">{t('banhang:bh02.kpi_returns', { n: num(d.totals.returnDocs) })}</div><div className="value"><Money value={d.totals.returnAmount} blankZero={false} /></div></div>
            <div className="card kpi"><div className="label">{t('ketoan:ledger.net_revenue')}</div><div className="value"><Money value={d.totals.netAmount} blankZero={false} /></div></div>
            <div className="card kpi"><div className="label">{t('modal.total')}</div><div className="value"><Money value={d.totals.total} blankZero={false} /></div></div>
          </div>
        )}
        <div className="card">
          <div className="tabs" role="tablist">
            {GROUPS.map((x) => (
              <button key={x.key} role="tab" aria-selected={f.groupBy === x.key} className={`tab ${f.groupBy === x.key ? 'active' : ''}`} onClick={() => set({ groupBy: x.key })}>{x.tab}</button>
            ))}
          </div>
          {f.groupBy === 'customer' && fam.count > 0 && <div style={{ padding: '6px 12px' }}><label className="checkbox" title={t('banhang:bh02.family_tip')}><input type="checkbox" checked={gop} onChange={(e) => setGop(e.target.checked)} /> {t('banhang:bh02.family_view', { n: fam.count })}</label></div>}
          <ErrorBox error={q.error ? errorText(q.error) : null} />
          {q.isLoading ? <Loading /> : !d || d.rows.length === 0 ? <Empty text={t('banhang:bh02.empty')} /> : f.groupBy === 'document' ? (
            <DocumentTable d={d} onOpen={setDocId} />
          ) : (
            <DataGrid
              storageKey={`bh02-${f.groupBy}`}
              rows={shown}
              rowKey={(r) => (r._kind ? `cong:${r.label}` : r.key)}
              rowKind={(r) => r._kind ?? 'data'}
              rowClassName={(r) => (r._kind ? 'mh-cong-nhom' : r._head ? 'mh-me' : '')}
              columns={[
                { key: 'key', header: g.keyHead, type: f.groupBy === 'day' ? 'date' : g.labelHead ? 'code' : 'text', value: (r) => (f.groupBy === 'month' ? r.label : r.key), render: (r) => (r._kind ? '' : <MaThut depth={r._depth}>{showKey(r)}</MaThut>) },
                ...(g.labelHead ? [{ key: 'label', header: g.labelHead }] : []),
                ...(g.extraHead ? [{ key: 'extra', header: g.extraHead }] : []),
                { key: 'saleDocs', header: t('banhang:col.sale_docs'), type: 'number', footer: num(d.totals.saleDocs) },
                { key: 'saleQty', header: t('banhang:col.sale_qty'), type: 'qty', sum: true },
                { key: 'saleAmount', header: t('banhang:col.sale_amount'), type: 'money', sum: true },
                { key: 'returnQty', header: t('banhang:col.return_qty'), type: 'qty', sum: true },
                { key: 'returnAmount', header: t('banhang:col.return_amount'), type: 'money', sum: true },
                { key: 'netAmount', header: t('ketoan:ledger.net_revenue'), type: 'money', sum: true, bold: true },
                { key: 'tax', header: t('ketoan:tax.vat'), type: 'money', sum: true },
                { key: 'total', header: t('ketoan:amount.total_payable'), type: 'money', sum: true },
              ] satisfies Column<GopRow<Row>>[]}
            />
          )}
        </div>
      </FilterLayout>
      {docId && <DocumentDetail id={docId} onClose={() => setDocId(null)} />}
    </>
  );
}

/** Theo phiếu: mỗi hoá đơn bán / phiếu trả lại một dòng (phiếu trả lại ghi số âm). */
function DocumentTable({ d, onOpen }: { d: Data; onOpen: (id: string) => void }) {
  const { t } = useT();
  return (
    <DataGrid
      storageKey="bh02-document"
      rows={d.rows}
      rowKey={(r) => r.key}
      onRowClick={(r) => r.docId && onOpen(r.docId)}
      columns={[
        { key: 'docDate', header: t('ketoan:voucher.date'), type: 'date' },
        { key: 'docNo', header: t('ketoan:voucher.number'), type: 'code', value: (r) => r.docNo ?? r.label },
        { key: 'isReturn', header: t('ketoan:field.type'), value: (r) => (r.isReturn ? t('ketoan:trade.returned') : t('ketoan:trade.sell')), render: (r) => (r.isReturn ? <span className="badge badge-warn">{t('ketoan:trade.returned')}</span> : t('ketoan:trade.sell')) },
        { key: 'invoiceSerial', header: t('ketoan:invoice.series'), type: 'code' },
        { key: 'invoiceNo', header: t('ketoan:invoice.number_short'), type: 'code' },
        { key: 'branchCode', header: t('ketoan:org.branch'), type: 'code' },
        { key: 'partnerCode', header: t('ketoan:partner.customer_code'), type: 'code' },
        { key: 'partnerName', header: t('banhang:col.customer_name') },
        { key: 'qty', header: t('ketoan:item.quantity'), type: 'qty', sum: true, value: (r) => r.saleQty - r.returnQty },
        { key: 'netAmount', header: t('ketoan:amount.goods'), type: 'money', sum: true, showZero: true },
        { key: 'tax', header: t('ketoan:tax.vat'), type: 'money', sum: true },
        { key: 'total', header: t('ketoan:amount.total_payable'), type: 'money', sum: true, bold: true, showZero: true },
        { key: 'paid', header: t('banhang:col.paid'), type: 'money', sum: true },
        { key: 'onCredit', header: t('banhang:col.on_credit'), type: 'money', sum: true },
        // Còn nợ = Tổng thanh toán − Đã thu − đối trừ đổi trả (phiếu thu chưa định khoản chưa tính là đã thu).
        { key: 'remaining', header: t('banhang:col.remaining'), type: 'money', sum: true, render: (r) => (r.remaining ? <b className={r.remaining > 0 ? 'text-bad' : ''}>{money(r.remaining)}</b> : '') },
        { key: 'methods', header: t('banhang:col.payment_method_short') },
      ] satisfies Column<Row>[]}
    />
  );
}
