/**
 * KK03 Nhiệm vụ của tôi (NT-KHO-020) — giao diện điện thoại: nhiệm vụ đếm lần một (được giao) và đếm lần hai (được chọn). Mở nhiệm vụ → KK04 / KK05.
 * Mở màn này là ghi tên người đếm vào danh sách chọn của chi nhánh (KK02).
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — màn KK03 nhiệm vụ của tôi (đóng góp)
// [2026-12-22 02:10 PM kiennt] NT-KHO-020 — máy tính hiện danh sách dạng bảng (ThanhDanhSach + DataGrid gọn), điện thoại giữ dạng thẻ (đóng góp)
// [2026-12-22 03:36 PM kiennt] NT-KHO-020 — thu độ rộng cột, hết thanh cuộn ngang trên máy tính (đóng góp)
// [2026-12-23 09:26 AM kiennt] NT-KHO-020 — đánh dấu trễ hạn, bị trả lại; báo kết quả sau khi nộp (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Loading, PageHeader, ThanhDanhSach, errorText, useApi, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { KIND, M, TASK, readQueue, returnText, timeText, useWide, type Person, type Returned, type TaskKind, type TaskStatus } from '../lib';
import { DemForm } from './DemForm';

type MyTask = { code: string; branchCode: string; branchName: string; warehouseCode: string; kind: TaskKind; dueAt: string; status: TaskStatus; mode: 1 | 2; total: number; done: number; note: string; late: boolean; returned: Returned[] };

export function DemPage() {
  const api = useApi();
  const [open, setOpen] = useState<{ code: string; branchCode: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['kk', 'dem'], queryFn: () => api.get<{ items: MyTask[]; me: Person }>(`${M}/dem`) });
  const me = q.data?.me;
  const wide = useWide();
  const nb = useNutBang();
  const header = { title: 'Nhiệm vụ của tôi', code: 'KK03', subtitle: 'Đếm hàng theo nhiệm vụ được giao. Màn đếm không hiện số tồn sổ sách.' };

  if (open && me) return <DemForm code={open.code} branchCode={open.branchCode} me={me} onBack={(m) => { setOpen(null); setDone(m ?? null); void q.refetch(); }} />;
  const doneBox = done && <div className="alert alert-ok" role="status">{done}</div>;
  if (wide) {
    const columns: GridColumn<MyTask>[] = [
      { key: 'code', header: 'Mã nhiệm vụ', width: 155, bold: true, render: (t) => <span className="mono">{t.code}</span> },
      { key: 'branchName', header: 'Cửa hàng', width: 145 },
      { key: 'warehouseCode', header: 'Phân kho', width: 85 },
      { key: 'kind', header: 'Loại', width: 90, value: (t) => KIND[t.kind] },
      { key: 'mode', header: 'Việc của tôi', width: 115, value: (t) => (t.mode === 2 ? 'Đếm lần hai' : 'Đếm lần một'),
        render: (t) => <span className={`badge ${t.mode === 2 ? 'badge-warn' : 'badge-info'}`}>{t.mode === 2 ? 'Đếm lần hai' : 'Đếm lần một'}</span> },
      { key: 'status', header: 'Trạng thái', width: 110, value: (t) => (t.returned.length ? 'Bị trả lại' : TASK[t.status]),
        render: (t) => (t.returned.length ? <span className="text-bad" title={returnText(t.returned)}>Bị trả lại</span> : TASK[t.status]) },
      { key: 'dueAt', header: 'Hạn', width: 130, value: (t) => t.dueAt,
        render: (t) => (t.late ? <span className="text-bad" title="Đã quá hạn hoàn thành">Trễ · {timeText(t.dueAt)}</span> : timeText(t.dueAt)) },
      { key: 'done', header: 'Đã đếm', width: 120, type: 'number', value: (t) => t.done,
        render: (t) => (
          <span className="row" style={{ gap: 6, alignItems: 'center' }}>
            <span style={{ flex: 1, height: 6, background: '#e0e0e0', borderRadius: 3, minWidth: 50 }}><span style={{ display: 'block', width: `${t.total ? (t.done * 100) / t.total : 0}%`, height: 6, background: '#00796b', borderRadius: 3 }} /></span>
            <span>{t.done}/{t.total}</span>
          </span>
        ) },
      { key: 'pending', header: 'Chờ gửi', width: 80, type: 'number', value: (t) => (me ? readQueue(me.id, t.code).length : 0) || null },
      { key: 'note', header: 'Ghi chú', width: 130 },
    ];
    return (
      <>
        <PageHeader {...header} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        <div className="card">
          {doneBox}
          <ThanhDanhSach huongDan="kiem-ke-ksnb" lamMoi={() => void q.refetch()} bang={nb} />
          <DataGrid<MyTask> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={q.data?.items ?? []} columns={columns} rowKey={(t) => t.code} storageKey="kk-dem-cua-toi"
            exportName="nhiem-vu-kiem-ke-cua-toi" footerLabel={false} emptyText={q.isLoading ? 'Đang tải…' : 'Bạn chưa có nhiệm vụ kiểm kê nào.'}
            onRowDoubleClick={(t) => setOpen({ code: t.code, branchCode: t.branchCode })}
            note="Nhấp đúp một nhiệm vụ để bắt đầu đếm." />
        </div>
      </>
    );
  }
  return (
    <div style={{ maxWidth: 560, margin: '0 auto' }}>
      <PageHeader {...header} />
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {doneBox}
      {q.isLoading && <Loading />}
      <button type="button" className="btn btn-sm" style={{ marginBottom: 8 }} onClick={() => void q.refetch()}>Làm mới</button>
      {(q.data?.items ?? []).map((t) => {
        const pending = me ? readQueue(me.id, t.code).length : 0;
        return (
          <button key={t.code} type="button" className="card card-body" style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: 10 }} onClick={() => setOpen({ code: t.code, branchCode: t.branchCode })}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong className="mono">{t.code}</strong>
              <span className={`badge ${t.mode === 2 ? 'badge-warn' : 'badge-info'}`}>{t.mode === 2 ? 'Đếm lần hai' : TASK[t.status]}</span>
            </div>
            <div className="muted">{t.branchName}{t.warehouseCode ? ` · kho ${t.warehouseCode}` : ''} · {KIND[t.kind]} · hạn {timeText(t.dueAt)}{t.late && <> <span className="badge badge-bad">Trễ hạn</span></>}</div>
            {t.returned.length > 0 && <div style={{ marginTop: 4 }}><span className="badge badge-warn">Bị trả lại</span> {returnText(t.returned)}</div>}
            <div style={{ margin: '6px 0 2px' }}>Đã đếm {t.done}/{t.total} SKU{pending ? ` · ${pending} lần đếm chờ gửi` : ''}</div>
            <div style={{ height: 6, background: '#e0e0e0', borderRadius: 3 }}><div style={{ width: `${t.total ? (t.done * 100) / t.total : 0}%`, height: 6, background: '#00796b', borderRadius: 3 }} /></div>
            {t.note && <div className="muted" style={{ marginTop: 4 }}>{t.note}</div>}
          </button>
        );
      })}
      {q.data && !q.data.items.length && <div className="card card-body muted">Bạn chưa có nhiệm vụ kiểm kê nào.</div>}
    </div>
  );
}
