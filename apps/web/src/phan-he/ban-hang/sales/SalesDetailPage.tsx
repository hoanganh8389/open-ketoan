/**
 * Báo cáo bán hàng: chi tiết từng dòng hàng đã bán / trả lại trong kỳ.
 * Hàng trả lại hiện số âm; dòng tổng là số thuần của toàn bộ kết quả lọc (không chỉ trang đang xem).
 */
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
// [2026-12-23 10:08 AM Võ Hoàng] S047-20 — PR hai: chữ còn lại qua t() (vùng banhang + khoá ketoan có sẵn), màn vi không đổi chữ (đóng góp)
import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, errorText, ALL_ROWS } from '@/lib/api';
import { date, defaultFrom, defaultTo, num } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { FilterLayout } from '@/components/ReportPanel';
import { BranchSelect, DateRange } from '@/components/filters';
import { Empty, ErrorBox, Loading, Money } from '@/components/ui';
import { DocumentDetail } from '../../../features/documents/DocumentDetail';
import { KindSelect, Qty, ScopeSelect } from '../../../components/salesFilters';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ChonNhomHang } from '@/components/CayNhomHang';
import { PrintButton } from '@/components/print';
import { SALES_DETAIL_TEMPLATES } from './mauIn/baoCaoBanHang';
import { useT } from '@bizcity/web-shell/i18n';

interface Row {
  id: string; docDate: string; sourceDocumentId: string; docNo: string; invoiceNo: string | null; invoiceSerial: string; taxRate: number | null; isReturn: boolean; hasInvoice: boolean;
  branchCode: string; partnerCode: string | null; partnerName: string | null; sku: string; name: string; unit: string;
  qty: number; unitPrice: number; amount: number; discount: number; taxCode: string; tax: number; total: number; isGift: boolean;
  // [2026-11-26 09:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-047: kho, nhóm hàng, lô, hạn dùng, SL theo ĐVT nhỏ nhất (đóng góp)
  warehouseCode: string; groupCode: string; groupName: string; lotNos: string; expDate: string | null; baseUnit: string; baseQty: number;
}
interface Data { rows: Row[]; totals: { lines: number; documents: number; qty: number; amount: number; discount: number; tax: number; total: number } }

export function SalesDetailPage() {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  // [2026-11-03 04:30 PM Nguyễn Văn Thủy] NHOM — lọc theo nhóm hàng (groups, tích nhóm cha = cả nhánh con)
  const [f, setF] = useState({ from: defaultFrom(), to: defaultTo(), branchCodes: '', warehouseCodes: '', groups: '', kind: 'all', scope: 'all', search: '', page: 1 });
  const [searchText, setSearchText] = useState('');
  const [docId, setDocId] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch, page: patch.page ?? 1 }));

  const q = useQuery({
    queryKey: ['sales-detail', f],
    queryFn: () => api.getPage<Data>('/api/v1/reports/sales-detail', { ...f, pageSize: ALL_ROWS }),
    placeholderData: keepPreviousData,
  });
  const d = q.data?.data;
  const total = Number(q.data?.meta?.total ?? 0);

  return (
    <>
      <PageHeader
        title={t('banhang:bh01.title')}
        code="BH01"
        subtitle={t('banhang:bh01.subtitle')}
        helpKey="bao-cao-ban-hang"
      />
      <FilterLayout boThamSo={{ value: f, onApply: setF }}
        print={<PrintButton screen="BH01" templates={SALES_DETAIL_TEMPLATES} disabled={!d} title={!d ? t("bang:khoa.no_data") : undefined} getDocs={() => (d ? [{ ...f, rows: d.rows }] : [])} />}
        filters={
          <>
            <form className="rp-form" onSubmit={(e) => { e.preventDefault(); set({ search: searchText.trim() }); }}>
              <DateRange from={f.from} to={f.to} onChange={(from, to) => set({ from, to })} />
              <BranchSelect value={f.branchCodes} onChange={(branchCodes) => set({ branchCodes })} warehouses={{ value: f.warehouseCodes, onChange: (warehouseCodes) => set({ warehouseCodes }) }} />
              <ChonNhomHang value={f.groups} onChange={(groups) => set({ groups })} />
              <KindSelect value={f.kind} onChange={(kind) => set({ kind })} />
              <ScopeSelect value={f.scope} onChange={(scope) => set({ scope })} />
              <div className="field">
                <label>{t('filter.search')}</label>
                <input className="input w-lg" placeholder={t('banhang:bh01.search_ph')} value={searchText} onChange={(e) => setSearchText(e.target.value)} />
              </div>
              <button className="btn btn-primary" type="submit">{t('ketoan:action.search')}</button>
            </form>
          </>
        }
      >
        {d && (
          <div className="kpis">
            <div className="card kpi"><div className="label">{t('ketoan:voucher.number')}</div><div className="value">{num(d.totals.documents)}</div></div>
            <div className="card kpi"><div className="label">{t('banhang:bh01.goods_before_tax')}</div><div className="value"><Money value={d.totals.amount} blankZero={false} /></div></div>
            <div className="card kpi"><div className="label">{t('ketoan:tax.vat')}</div><div className="value"><Money value={d.totals.tax} blankZero={false} /></div></div>
            <div className="card kpi"><div className="label">{t('ketoan:amount.total_payable')}</div><div className="value"><Money value={d.totals.total} blankZero={false} /></div></div>
          </div>
        )}
        <div className="card">
          <ErrorBox error={q.error ? errorText(q.error) : null} />
          {q.isLoading ? <Loading /> : !d || d.rows.length === 0 ? <Empty text={t('banhang:bh01.empty')} /> : (
            <>
              <DataGrid
                storageKey="bh01"
                rows={d.rows}
                rowKey={(r) => String(r.id)}
                onRowClick={(r) => setDocId(r.sourceDocumentId)}
                note={t('banhang:bh01.period_lines', { n: num(d.totals.lines) })}
                columns={[
                  { key: 'docDate', header: t('ketoan:voucher.date'), type: 'date' },
                  { key: 'docNo', header: t('ketoan:voucher.number'), type: 'code', render: (r) => <>{r.docNo}{r.isReturn && <span className="badge badge-warn" style={{ marginLeft: 6 }}>{t('ketoan:trade.returned')}</span>}</> },
                  { key: 'invoiceSerial', header: t('ketoan:invoice.series'), type: 'code' },
                  { key: 'invoiceNo', header: t('ketoan:invoice.number'), type: 'code' },
                  { key: 'branchCode', header: t('ketoan:org.branch'), type: 'code' },
                  { key: 'warehouseCode', header: t('ketoan:stock.warehouse'), type: 'code', title: t('banhang:bh01.warehouse_tip') },
                  { key: 'partnerCode', header: t('ketoan:partner.customer_code'), type: 'code', hidden: true },
                  { key: 'partnerName', header: t('ketoan:partner.customer') },
                  { key: 'sku', header: t('ketoan:item.code'), type: 'code' },
                  { key: 'name', header: t('ketoan:item.name'), render: (r) => <>{r.name}{r.isGift && <span className="badge badge-gray" style={{ marginLeft: 6 }}>{t('ketoan:trade.free')}</span>}</> },
                  { key: 'unit', header: t('ketoan:item.unit_short') },
                  { key: 'groupName', header: t('ketoan:item.group'), title: t('banhang:bh01.group_tip'), value: (r) => (r.groupCode ? `${r.groupCode} — ${r.groupName}` : '') },
                  { key: 'qty', header: t('ketoan:item.quantity'), type: 'qty', sum: true },
                  { key: 'baseQty', header: t('banhang:bh01.base_qty'), type: 'qty', sum: true, title: t('banhang:bh01.base_qty_tip'), value: (r) => r.baseQty },
                  { key: 'baseUnit', header: t('banhang:bh01.base_unit'), hidden: true },
                  { key: 'lotNos', header: t('ketoan:stock.lot_number'), type: 'code', title: t('banhang:bh01.lot_tip') },
                  { key: 'expDate', header: t('ketoan:stock.expiry'), type: 'date', title: t('banhang:bh01.expiry_tip') },
                  { key: 'unitPrice', header: t('ketoan:amount.unit_price'), type: 'money' },
                  { key: 'discount', header: t('ketoan:amount.discount'), type: 'money', sum: true, hidden: true },
                  { key: 'amount', header: t('ketoan:amount.goods'), type: 'money', sum: true },
                  { key: 'taxRate', header: t('ketoan:tax.rate'), value: (r) => (r.taxRate === null ? r.taxCode : r.taxCode === 'KCT' ? 'KCT' : `${r.taxRate}%`) },
                  { key: 'tax', header: t('ketoan:tax.amount'), type: 'money', sum: true },
                  { key: 'total', header: t('ketoan:amount.total'), type: 'money', sum: true },
                ] satisfies Column<Row>[]}
              />
            </>
          )}
        </div>
      </FilterLayout>
      {docId && <DocumentDetail id={docId} onClose={() => setDocId(null)} />}
    </>
  );
}
