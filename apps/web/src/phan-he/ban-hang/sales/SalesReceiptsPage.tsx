/**
 * Báo cáo thu tiền bán hàng: mỗi dòng là một phiếu thu (hoặc phiếu trả tiền khách) và phiếu bán / hoàn được thanh toán,
 * lọc theo ngày thu và chi nhánh của phiếu bán. Bấm dòng mở phiếu thu.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { defaultFrom, defaultTo } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { FilterLayout } from '@/components/ReportPanel';
import { BranchSelect, DateRange } from '@/components/filters';
import { Empty, ErrorBox, Loading } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { DocumentDetail } from '../../../features/documents/DocumentDetail';
import { PrintButton } from '@/components/print';
import { RECEIPTS_TEMPLATES } from './mauIn/baoCaoBanHang';
import { useT } from '@bizcity/web-shell/i18n';
// [2026-12-23 10:08 AM Võ Hoàng] S047-20 — PR hai: chữ còn lại qua t() (vùng banhang + khoá ketoan có sẵn), màn vi không đổi chữ (đóng góp)

interface Row {
  id: string; payId: string; payNo: string; payDate: string; invNo: string; invDate: string; invTotal: number; paid: number;
  partnerCode: string; partnerName: string; branchName: string; bank: string; method: string; invBranchName: string; reasonCode: string; note: string; kind: string;
}
interface Data { rows: Row[]; totals: { paid: number } }

export function SalesReceiptsPage() {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const [f, setF] = useState({ from: defaultFrom(), to: defaultTo(), branchCodes: '' });
  const [docId, setDocId] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const q = useQuery({ queryKey: ['sales-receipts', f], queryFn: () => api.get<Data>('/api/v1/reports/sales-receipts', f) });
  const d = q.data;

  return (
    <>
      <PageHeader title={t('banhang:bh05.title')} code="BH05" subtitle={t('banhang:bh05.subtitle')} />
      <FilterLayout boThamSo={{ value: f, onApply: setF }}
        print={<PrintButton screen="BH05" templates={RECEIPTS_TEMPLATES} disabled={!d} title={!d ? t("bang:khoa.no_data") : undefined} getDocs={() => (d ? [{ ...f, rows: d.rows }] : [])} />}
        filters={
          <>
            <DateRange from={f.from} to={f.to} onChange={(from, to) => set({ from, to })} />
            <BranchSelect value={f.branchCodes} onChange={(branchCodes) => set({ branchCodes })} />
          </>
        }
      >
        <div className="card">
          <ErrorBox error={q.error ? errorText(q.error) : null} />
          {q.isLoading ? <Loading /> : !d || d.rows.length === 0 ? <Empty text={t('banhang:bh05.empty')} /> : (
            <DataGrid
              storageKey="bh05"
              rows={d.rows}
              rowKey={(r) => r.id}
              onRowClick={(r) => setDocId(r.payId)}
              columns={[
                { key: 'payNo', header: t('banhang:bh05.receipt_no'), type: 'code' },
                { key: 'payDate', header: t('banhang:bh05.receipt_date'), type: 'date' },
                { key: 'invNo', header: t('banhang:bh05.sale_no'), type: 'code' },
                { key: 'invDate', header: t('banhang:bh05.sale_date'), type: 'date' },
                { key: 'invTotal', header: t('ketoan:amount.total'), type: 'money' },
                { key: 'paid', header: t('banhang:bh05.paid_amount'), type: 'money', sum: true },
                { key: 'partnerCode', header: t('banhang:col.customer_code'), type: 'code' },
                { key: 'partnerName', header: t('banhang:col.customer_name') },
                { key: 'branchName', header: t('ketoan:org.branch') },
                { key: 'bank', header: t('ketoan:account.bank_name'), type: 'code' },
                { key: 'method', header: t('banhang:col.payment_method_short') },
                { key: 'invBranchName', header: t('banhang:bh05.sale_branch') },
                { key: 'reasonCode', header: t('banhang:bh05.reason'), type: 'code' },
                { key: 'note', header: t('banhang:bh05.note') },
                { key: 'kind', header: t('ketoan:voucher.slip_type') },
              ] satisfies Column<Row>[]}
            />
          )}
        </div>
      </FilterLayout>
      {docId && <DocumentDetail id={docId} onClose={() => setDocId(null)} />}
    </>
  );
}
