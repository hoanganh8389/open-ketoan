// [2026-12-22 04:29 PM kiennt] NT-KHO-018 — màn KSNB06 Giải trình cảnh báo cho cửa hàng (quyền giai-trinh) (đóng góp)
/**
 * KSNB06 Giải trình cảnh báo (NT-KHO-018): cửa hàng xem cảnh báo của chi nhánh mình mà kiểm soát nội bộ yêu cầu giải trình, gửi giải trình và xem lại
 * cảnh báo đã gửi. Máy chủ không trả ghi chú xác minh, kết luận, lý do (RS-03).
 */
import { useState } from 'react';
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { ALERT_KIND, LEVEL, M, leftText, storeState as stateText, timeText, type Alert } from '../lib';
import { CanhBaoForm } from './CanhBaoForm';

const waiting = (a: Alert) => a.status === 'cho-giai-trinh';

export function GiaiTrinhPage() {
  const api = useApi();
  const [open, setOpen] = useState<Alert | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['ksnb', 'canh-bao-cua-toi'], queryFn: () => api.get<{ items: Alert[] }>(`${M}/canh-bao-cua-toi`) });
  const rows = q.data?.items ?? [];
  const count = rows.filter(waiting).length;
  const nb = useNutBang();

  const columns: GridColumn<Alert>[] = [
    { key: 'code', header: 'Mã', type: 'code', width: 115 },
    { key: 'state', header: 'Trạng thái', width: 130, value: stateText, render: (a) => <span className={`badge ${waiting(a) ? 'badge-warn' : 'badge-gray'}`}>{stateText(a)}</span> },
    { key: 'left', header: 'Hạn xử lý', width: 105, value: (a) => (waiting(a) ? leftText(a.leftHours) : ''), render: (a) => (waiting(a) ? <span className={a.overdue ? 'text-danger' : ''}>{leftText(a.leftHours)}</span> : '') },
    { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 85 },
    { key: 'object', header: 'Đối tượng', width: 235 },
    { key: 'kind', header: 'Loại', width: 170, value: (a) => ALERT_KIND[a.kind] },
    { key: 'level', header: 'Mức', width: 90, value: (a) => LEVEL[a.level] },
    { key: 'value', header: 'Giá trị', type: 'money', width: 95 },
    { key: 'raisedAt', header: 'Phát sinh', width: 85, value: (a) => a.raisedAt, render: (a) => timeText(a.raisedAt) },
  ];

  return (
    <div>
      <PageHeader title="Giải trình cảnh báo" code="KSNB06" subtitle="Cảnh báo kiểm soát nội bộ yêu cầu cửa hàng của bạn giải trình. Bấm một dòng để xem yêu cầu và gửi giải trình." />
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach huongDan="kiem-ke-ksnb" lamMoi={() => void q.refetch()} bang={nb} />
        <DataGrid<Alert> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={columns} rowKey={(a) => a.code} storageKey="ksnb-giai-trinh" exportName="giai-trinh-canh-bao"
          onRowClick={(a) => { setNotice(null); setOpen(a); }} rowClassName={(a) => (waiting(a) && a.overdue ? 'mh-bad' : '')}
          emptyText={q.isLoading ? 'Đang tải…' : 'Không có cảnh báo nào cần giải trình.'} note={count ? `${count} cảnh báo chờ giải trình` : undefined} />
      </div>
      {open && <CanhBaoForm storeBranch={open.branchCode} code={open.code} onClose={() => { setOpen(null); void q.refetch(); }}
        onSent={() => { setNotice(`Đã gửi giải trình cảnh báo ${open.code}.`); setOpen(null); void q.refetch(); }} />}
    </div>
  );
}
