/** KHO18 Quét VnUid theo phiếu (NT-KHO-019) — phiếu xuất, trả, chuyển kho đã ghi sổ kho; quét là tuỳ chọn. Khuôn MH11 (BIZCITY-EXTENSION §3g). */
// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: màn quét VnUid theo phiếu (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useChonDong, useNutBang, useQuery, useT, type GridColumn } from '@ketoan/ui-kit';
import { M, labelOf, monthStart, today, type DocRow } from '../lib';
import { QuetPhieu } from './QuetPhieu';

export function QuetUidPage() {
  const api = useApi();
  const { t } = useT();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [branches, setBranches] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<DocRow | null>(null);
  const list = useQuery({ queryKey: ['trace3', 'phieu-quet', from, to, branches, q], queryFn: () => api.get<{ items: DocRow[] }>(`${M}/phieu`, { dir: 'scan', from, to, branchCodes: branches || undefined, q: q || undefined }) });
  const rows = list.data?.items ?? [];
  const nb = useNutBang();
  const ch = useChonDong(rows, (r) => r.docKey);
  const bl = useBoLoc({ q }, (v) => setQ(v.q.trim()), { q: '' });
  const columns: GridColumn<DocRow>[] = [
    { key: 'docDate', header: t('trace3:col.date'), type: 'date', width: 95 },
    { key: 'docNo', header: t('trace3:col.doc_no'), type: 'code', width: 150 },
    { key: 'docType', header: t('trace3:col.doc_type'), width: 130, value: (r) => labelOf(t, 'doc', r.docType) },
    { key: 'partnerName', header: t('trace3:col.partner'), width: 220 },
    { key: 'branchCode', header: t('trace3:col.branch'), type: 'code', width: 100 },
    { key: 'warehouseCode', header: t('trace3:col.warehouse'), type: 'code', width: 110 },
    { key: 'items', header: t('trace3:col.items'), type: 'qty', width: 100 },
    { key: 'outQty', header: t('trace3:col.out_qty'), type: 'qty', width: 90 },
    { key: 'inQty', header: t('trace3:col.in_qty'), type: 'qty', width: 90 },
    { key: 'scanned', header: t('trace3:col.scanned'), type: 'qty', width: 100, sum: true },
  ];
  return (
    <div>
      <PageHeader title={t('trace3:menu.scan')} code="KHO18" subtitle={t('trace3:scan.subtitle')} />
      <ErrorBox error={list.error ? errorText(list.error) : null} />
      <div className="card">
        <ThanhDanhSach huongDan="trace3" lamMoi={() => void list.refetch()} bang={nb}
          ky={{ from, to, onChange: (f, v) => { setFrom(f); setTo(v); } }}
          chiNhanh={{ value: branches, onChange: setBranches }}
          boLoc={bl.boLoc(<label>{t('trace3:filter.search')} <input className="input" value={bl.nhap.q} placeholder={t('trace3:filter.search_doc')} onChange={(e) => bl.dat('q', e.target.value)} /></label>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <button type="button" className="btn btn-sm" disabled={ch.so !== 1} onClick={() => setOpen(ch.daChon[0]!)}>{t('trace3:scan.open')}</button> }} />
        <DataGrid<DocRow> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...columns]} rowKey={(r) => r.docKey} storageKey="trace3-phieu-quet" exportName="trace3-phieu-quet"
          emptyText={t('trace3:scan.empty')} onRowDoubleClick={setOpen} />
      </div>
      {open && <QuetPhieu docKey={open.docKey} docNo={open.docNo} onClose={() => setOpen(null)} />}
    </div>
  );
}
