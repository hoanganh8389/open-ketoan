/**
 * KK03 Nhiệm vụ của tôi (NT-KHO-020) — giao diện điện thoại: nhiệm vụ đếm lần một (được giao) và đếm lần hai (được chọn). Mở nhiệm vụ → KK04 / KK05.
 * Mở màn này là ghi tên người đếm vào danh sách chọn của chi nhánh (KK02).
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — màn KK03 nhiệm vụ của tôi (đóng góp)
// [2026-12-22 02:10 PM kiennt] NT-KHO-020 — máy tính hiện danh sách dạng bảng (ThanhDanhSach + DataGrid gọn), điện thoại giữ dạng thẻ (đóng góp)
// [2026-12-22 03:36 PM kiennt] NT-KHO-020 — thu độ rộng cột, hết thanh cuộn ngang trên máy tính (đóng góp)
// [2026-12-23 09:26 AM kiennt] NT-KHO-020 — đánh dấu trễ hạn, bị trả lại; báo kết quả sau khi nộp (đóng góp)
// [2026-12-30 03:43 PM kiennt] NT-KHO-020 — điện thoại theo bản thiết kế: lời chào, nhãn đồng bộ, tab Đếm lần đầu / Đếm lần hai, nút Tiếp tục (đóng góp)
import { useEffect, useState } from 'react';
import { DataGrid, ErrorBox, Loading, PageHeader, ThanhDanhSach, errorText, useApi, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { KIND, M, TASK, dueText, pendingCount, readQueue, returnText, timeText, useWide, type Person, type Returned, type TaskKind, type TaskStatus } from '../lib';
import { DemForm } from './DemForm';

type MyTask = { code: string; branchCode: string; branchName: string; warehouseCode: string; kind: TaskKind; dueAt: string; status: TaskStatus; mode: 1 | 2; total: number; done: number; note: string; late: boolean; returned: Returned[] };

export function DemPage() {
  const api = useApi();
  const [open, setOpen] = useState<{ code: string; branchCode: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['kk', 'dem'], queryFn: () => api.get<{ items: MyTask[]; me: Person }>(`${M}/dem`) });
  const me = q.data?.me;
  const wide = useWide();
  const [tab, setTab] = useState<1 | 2 | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    window.addEventListener('online', on); window.addEventListener('offline', on);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on); };
  }, []);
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
            <span style={{ flex: 1, height: 6, background: 'var(--line)', borderRadius: 3, minWidth: 50 }}><span style={{ display: 'block', width: `${t.total ? (t.done * 100) / t.total : 0}%`, height: 6, background: 'var(--brand-600)', borderRadius: 3 }} /></span>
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
  const items = q.data?.items ?? [];
  const soLan = (m: 1 | 2) => items.filter((t) => t.mode === m).length;
  // Chưa chọn tab: mở tab đang có việc, ưu tiên lần đầu.
  const mode = tab ?? (!soLan(1) && soLan(2) ? 2 : 1);
  const list = items.filter((t) => t.mode === mode);
  const cho = me ? pendingCount(me.id) : 0;
  const shops = [...new Map(items.map((t) => [t.branchCode, `${t.branchCode} – ${t.branchName}`])).values()];
  const ten = (me?.name ?? '').trim().split(/\s+/).filter(Boolean);
  const viet = ten.length > 1 ? `${ten[ten.length - 2]![0]}${ten[ten.length - 1]![0]}` : (ten[0] ?? '').slice(0, 2);
  return (
    <div style={{ maxWidth: 560, margin: '0 auto' }}>
      <div style={{ background: 'var(--brand-700)', color: 'var(--surface)', borderRadius: 12, padding: 14, marginBottom: 10 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--surface)', color: 'var(--brand-700)', display: 'grid', placeItems: 'center', fontWeight: 700, flex: 'none' }}>{viet.toUpperCase()}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ fontSize: 17, lineHeight: '22px', margin: 0, color: 'inherit', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Xin chào{ten.length ? `, ${ten[ten.length - 1]}` : ''}</h1>
            <div style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{shops.length === 1 ? shops[0] : shops.length ? `${shops.length} cửa hàng` : 'Nhiệm vụ kiểm kê của tôi'}</div>
          </div>
          <span role="status" title={cho ? 'Mở lại nhiệm vụ khi có mạng để gửi số đếm còn nằm trên máy' : undefined}
            style={{ flex: 'none', fontSize: 12.5, fontWeight: 600, padding: '4px 10px', borderRadius: 999, background: cho || !online ? 'var(--warn-bg)' : 'color-mix(in srgb, var(--surface) 18%, transparent)', color: cho || !online ? 'var(--warn)' : 'inherit' }}>
            {cho ? `${cho} lần đếm chờ gửi` : online ? '✓ Đã đồng bộ' : 'Mất mạng'}
          </span>
        </div>
        <div role="tablist" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, marginTop: 14, padding: 4, borderRadius: 10, background: 'color-mix(in srgb, var(--surface) 18%, transparent)' }}>
          {([1, 2] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setTab(m)}
              style={{ minHeight: 44, border: 0, borderRadius: 8, font: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer', background: mode === m ? 'var(--surface)' : 'transparent', color: mode === m ? 'var(--brand-700)' : 'inherit' }}>
              {m === 1 ? 'Đếm lần đầu' : 'Đếm lần hai'} ({soLan(m)})
            </button>
          ))}
        </div>
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {doneBox}
      {q.isLoading && <Loading />}
      {list.map((t) => {
        const pending = me ? readQueue(me.id, t.code).length : 0;
        return (
          <div key={t.code} className="card" style={{ borderRadius: 12, padding: 14, margin: '0 0 10px' }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <strong style={{ fontSize: 16, overflowWrap: 'anywhere' }}>{t.code}</strong>
              <span className={`badge ${t.returned.length || t.late ? 'badge-warn' : 'badge-info'}`} style={{ flex: 'none' }}>{t.returned.length ? 'Bị trả lại' : t.late ? 'Trễ hạn' : TASK[t.status]}</span>
            </div>
            <div className="muted" style={{ margin: '6px 0' }}>{t.branchCode} – {t.branchName}{t.warehouseCode ? ` · kho ${t.warehouseCode}` : ''} · <span className={t.late ? 'text-bad' : ''}>Hạn {dueText(t.dueAt)}</span></div>
            {t.returned.length > 0 && <div style={{ margin: '6px 0' }}>{returnText(t.returned)}</div>}
            {t.note && <div style={{ margin: '6px 0' }}>{t.note}</div>}
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span>{t.done}/{t.total} SKU{pending ? ` · ${pending} chờ gửi` : ''}</span>
              <span className="muted" title="Màn đếm không hiện tồn sổ sách">Kiểm kê mù</span>
            </div>
            <div role="progressbar" aria-label={`Tiến độ ${t.code}`} aria-valuenow={t.done} aria-valuemin={0} aria-valuemax={t.total} style={{ height: 8, background: 'var(--line)', borderRadius: 4, margin: '8px 0 12px', overflow: 'hidden' }}>
              <div style={{ width: `${t.total ? (t.done * 100) / t.total : 0}%`, height: '100%', background: 'var(--brand-600)', borderRadius: 4 }} />
            </div>
            <button type="button" className="btn btn-primary" style={{ width: '100%', height: 48, borderRadius: 10, fontSize: 16, fontWeight: 600, justifyContent: 'center' }} onClick={() => setOpen({ code: t.code, branchCode: t.branchCode })}>{t.done || pending ? 'Tiếp tục' : 'Bắt đầu đếm'}</button>
          </div>
        );
      })}
      {q.data && !list.length && <div className="card card-body muted" style={{ margin: '0 0 10px' }}>{mode === 2 ? 'Không có nhiệm vụ đếm lần hai.' : 'Bạn chưa có nhiệm vụ kiểm kê nào.'}</div>}
      <button type="button" className="btn" style={{ width: '100%', height: 44, justifyContent: 'center' }} disabled={q.isFetching} onClick={() => void q.refetch()}>Làm mới</button>
    </div>
  );
}
