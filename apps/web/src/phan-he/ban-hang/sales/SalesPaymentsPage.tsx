/**
 * Thu tiền theo hình thức thanh toán: mỗi hình thức một cột (thu của khách − trả lại khách),
 * mỗi dòng là một ngày hoặc một chi nhánh. Dùng để đối chiếu tiền nộp quỹ / ngân hàng.
 */
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { date, defaultFrom, defaultTo } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { FilterLayout } from '@/components/ReportPanel';
import { BranchSelect, DateRange } from '@/components/filters';
import { Empty, ErrorBox, Loading, Money } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { PrintButton } from '@/components/print';
import { PAYMENTS_TEMPLATES } from './mauIn/baoCaoBanHang';
import { useT } from '@bizcity/web-shell/i18n';
// [2026-12-23 10:08 AM Võ Hoàng] S047-20 — PR hai: chữ còn lại qua t() (vùng banhang + khoá ketoan có sẵn), màn vi không đổi chữ (đóng góp)

interface Cells { cells: Record<string, number>; received: number; refunded: number; net: number }
interface Data {
  methods: { code: string; name: string; isReceivable: boolean }[];
  rows: (Cells & { key: string; label: string })[];
  totals: Cells;
}

export function SalesPaymentsPage() {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const [f, setF] = useState({ from: defaultFrom(), to: defaultTo(), branchCodes: '', groupBy: 'day' });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const q = useQuery({ queryKey: ['sales-payments', f], queryFn: () => api.get<Data>('/api/v1/reports/sales-payments', f) });
  const d = q.data;
  const byBranch = f.groupBy === 'branch';

  return (
    <>
      <PageHeader
        title={t('banhang:bh03.title')}
        code="BH03"
        subtitle={t('banhang:bh03.subtitle')}
        helpKey="thu-tien-ban-hang"
      />
      <FilterLayout boThamSo={{ value: f, onApply: setF }}
        print={<PrintButton screen="BH03" templates={PAYMENTS_TEMPLATES} disabled={!d} title={!d ? t("bang:khoa.no_data") : undefined} getDocs={() => (d ? [{ ...f, methods: d.methods, rows: d.rows }] : [])} />}
        filters={
          <>
            <DateRange from={f.from} to={f.to} onChange={(from, to) => set({ from, to })} />
            <BranchSelect value={f.branchCodes} onChange={(branchCodes) => set({ branchCodes })} />
            <div className="field">
              <label>{t('banhang:bh03.view_by')}</label>
              <select className="select input w-md" value={f.groupBy} onChange={(e) => set({ groupBy: e.target.value })}>
                <option value="day">{t('doc.date')}</option>
                <option value="branch">{t('ketoan:org.branch')}</option>
              </select>
            </div>
          </>
        }
      >
        {d && (
          <div className="kpis">
            <div className="card kpi"><div className="label">{t('banhang:bh03.kpi_received')}</div><div className="value"><Money value={d.totals.received} blankZero={false} /></div></div>
            <div className="card kpi"><div className="label">{t('banhang:col.refunded')}</div><div className="value"><Money value={d.totals.refunded} blankZero={false} /></div></div>
            <div className="card kpi"><div className="label">{t('banhang:col.net_received')}</div><div className="value"><Money value={d.totals.net} blankZero={false} /></div></div>
          </div>
        )}
        <div className="card">
          <ErrorBox error={q.error ? errorText(q.error) : null} />
          {q.isLoading ? <Loading /> : !d || d.rows.length === 0 ? <Empty text={t('banhang:bh03.empty')} /> : (
            <DataGrid
              storageKey={`bh03-${f.groupBy}`}
              rows={d.rows}
              rowKey={(r) => r.key}
              columns={[
                { key: 'key', header: byBranch ? t('ketoan:org.branch_code') : t('doc.date'), type: byBranch ? 'code' : 'date' },
                ...(byBranch ? [{ key: 'label', header: t('banhang:col.branch_name') }] : []),
                ...d.methods.map((m) => ({ key: `m-${m.code}`, header: `${m.name}${m.isReceivable ? ' *' : ''}`, type: 'money' as const, sum: true, value: (r: (typeof d.rows)[number]) => r.cells[m.code] ?? 0 })),
                { key: 'received', header: t('banhang:col.total_received'), type: 'money', sum: true },
                { key: 'refunded', header: t('banhang:col.refunded'), type: 'money', sum: true },
                { key: 'net', header: t('banhang:col.net_received'), type: 'money', sum: true, bold: true },
              ]}
            />
          )}
          {d?.methods.some((m) => m.isReceivable) && <div className="muted" style={{ padding: '8px 16px', fontSize: 12 }}>{t('banhang:bh03.receivable_note')}</div>}
        </div>
      </FilterLayout>
    </>
  );
}
