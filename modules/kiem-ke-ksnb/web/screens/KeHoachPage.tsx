/**
 * KK01 Kế hoạch kiểm kê (NT-KHO-020): danh sách nhiệm vụ theo kỳ / chi nhánh / trạng thái; Tạo nhiệm vụ (KK02), mở nhiệm vụ để chốt và
 * đối chiếu (KK06) hoặc lập biên bản chênh lệch (KK07). Khuôn MH11: ThanhDanhSach + DataGrid sát mép, việc trên dòng ở thanh "Đã chọn".
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — màn KK01 kế hoạch kiểm kê (đóng góp)
// [2026-12-22 03:36 PM kiennt] NT-KHO-020 — nhiệm vụ kiểm kê mù (RS-01) để trống cột lệch (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, KpiCards, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useChonDong, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { countersText, KIND, M, P, TASK, dateText, moneyText, monthStart, today, type TaskItem, type TaskStatus } from '../lib';
import { DoiChieuView } from './DoiChieuView';
import { useBranchCodes } from '../useBranchCodes';
import { NhiemVuForm } from './NhiemVuForm';

type ListResp = { items: TaskItem[]; summary: { total: number; counting: number; waiting: number; report: number; done: number; late: number } };

export function KeHoachPage() {
  const api = useApi();
  const can = useCan();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [branches, setBranches] = useState('');
  const [status, setStatus] = useState<TaskStatus | ''>('');
  const [form, setForm] = useState<{ code: string | null; branch: string } | null>(null);
  const [view, setView] = useState<{ code: string; branch: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const branch = branches.split(',').filter(Boolean).length === 1 ? branches : '';
  const { ready, branchCodes } = useBranchCodes(P.kkXem, branches);
  const q = useQuery({
    queryKey: ['kk', 'list', from, to, branchCodes, status], enabled: ready,
    queryFn: () => api.get<ListResp>(`${M}/nhiem-vu`, { from, to, branchCodes, status: status || undefined }),
  });
  const rows = q.data?.items ?? [];
  const s = q.data?.summary;
  const nb = useNutBang();
  const ch = useChonDong(rows, (r) => r.code);
  const sel = ch.so === 1 ? ch.daChon[0]! : null;
  const bl = useBoLoc({ status }, (v) => setStatus(v.status), { status: '' as TaskStatus | '' });
  const editable = (t: TaskItem) => t.status === 'nhap' || (t.status === 'da-giao' && !t.startedAt);
  const header = { title: 'Kế hoạch kiểm kê', code: 'KK01', subtitle: 'Giao nhiệm vụ kiểm kê theo rủi ro, theo dõi tiến độ đếm, chốt kết quả và lập biên bản chênh lệch.' };

  // [2026-12-22 11:00 AM kiennt] NT-KHO-020 — số lệch / vượt ngưỡng chỉ hiện sau khi nhân viên nộp kết quả, như bản thiết kế (đóng góp)
  const daNop = (r: TaskItem) => !r.blind && ['cho-dem-2', 'cho-chot', 'da-chot', 'da-lap-bb', 'hoan-thanh'].includes(r.status);
  const columns: GridColumn<TaskItem>[] = [
    { key: 'code', header: 'Mã nhiệm vụ', type: 'code', width: 170 },
    { key: 'countDate', header: 'Ngày kiểm', type: 'date', width: 95 },
    { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 90 },
    { key: 'warehouseCode', header: 'Phân kho', type: 'code', width: 90 },
    { key: 'kind', header: 'Loại', width: 95, value: (r) => KIND[r.kind] },
    { key: 'status', header: 'Trạng thái', width: 130, value: (r) => TASK[r.status], render: (r) => <span className={`badge ${r.status === 'hoan-thanh' ? 'badge-ok' : r.status === 'da-huy' ? 'badge-gray' : r.late ? 'badge-warn' : 'badge-info'}`}>{TASK[r.status]}{r.late ? ' · trễ' : ''}</span> },
    { key: 'progress', header: 'Đã đếm', width: 85, title: 'SKU đã có số đếm / tổng SKU', value: (r) => `${r.counted}/${r.total}` },
    { key: 'over', header: 'Vượt ngưỡng', type: 'number', width: 90, title: 'Dòng vượt ngưỡng phải đếm lần hai (hiện sau khi nộp kết quả)', value: (r) => (daNop(r) ? r.over : null) },
    { key: 'diff', header: 'Dòng lệch', type: 'number', width: 80, title: 'Hiện sau khi nộp kết quả', value: (r) => (daNop(r) ? r.diff : null) },
    { key: 'diffValue', header: 'Giá trị lệch', type: 'money', width: 120, sum: true, title: 'Hiện sau khi nộp kết quả', value: (r) => (daNop(r) ? r.diffValue : null) },
    { key: 'dueAt', header: 'Hạn', type: 'datetime', width: 130 },
    { key: 'counters', header: 'Người đếm', width: 200, value: (r) => countersText(r) + (r.counter2 ? ` · lần hai: ${r.counter2.name}` : '') },
    { key: 'proposal', header: 'Biên bản KHO02', type: 'code', width: 120, value: (r) => r.proposal?.docNo ?? '' },
    { key: 'createdByName', header: 'Người tạo', width: 140 },
  ];

  return (
    <div>
      <PageHeader {...header} />
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {s && (
        <KpiCards items={[
          { key: 'counting', label: 'Đang đếm', value: s.counting, tone: 'info', onClick: () => setStatus('dang-dem') },
          { key: 'waiting', label: 'Chờ chốt', value: s.waiting, tone: s.waiting ? 'warn' : 'ok', onClick: () => setStatus('cho-chot') },
          { key: 'report', label: 'Chờ biên bản', value: s.report, tone: s.report ? 'warn' : 'ok', onClick: () => setStatus('da-chot') },
          { key: 'done', label: 'Hoàn thành', value: s.done, tone: 'ok', onClick: () => setStatus('hoan-thanh') },
          { key: 'late', label: 'Trễ hạn', value: s.late, tone: s.late ? 'bad' : 'ok' },
        ]} />
      )}
      <div className="card">
        <ThanhDanhSach huongDan="kiem-ke-ksnb" lamMoi={() => void q.refetch()} bang={nb}
          ky={{ from, to, onChange: (f, t) => { setFrom(f); setTo(t); } }}
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={can(P.kkLap) ? { chinh: { key: 'them', label: 'Tạo nhiệm vụ', onClick: () => { setNotice(null); setForm({ code: null, branch }); } }, luaChon: [] } : undefined}
          boLoc={bl.boLoc(
            <label>Trạng thái <select className="input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value as TaskStatus | '')} title="Lọc theo trạng thái nhiệm vụ">
              <option value="">Tất cả</option>
              {(Object.keys(TASK) as TaskStatus[]).map((k) => <option key={k} value={k}>{TASK[k]}</option>)}
            </select></label>,
          )}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: (
            <>
              <button type="button" className="btn btn-sm" disabled={!sel} title={sel ? 'Mở nhiệm vụ: đối chiếu, chốt, biên bản' : 'Chọn một dòng ở bảng'} onClick={() => sel && setView({ code: sel.code, branch: sel.branchCode })}>Mở</button>
              {can(P.kkLap) && (
                <button type="button" className="btn btn-sm" disabled={!sel || !editable(sel)} title={!sel ? 'Chọn một dòng ở bảng' : editable(sel) ? 'Sửa nhiệm vụ' : 'Chỉ sửa nhiệm vụ Nháp, hoặc Đã giao mà chưa ai đếm'}
                  onClick={() => sel && setForm({ code: sel.code, branch: sel.branchCode })}>Sửa</button>
              )}
            </>
          ) }} />
        <DataGrid<TaskItem> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...columns]} rowKey={(r) => r.code} storageKey="kk-ke-hoach" exportName="ke-hoach-kiem-ke"
          emptyText={`Không có nhiệm vụ kiểm kê từ ${dateText(from)} đến ${dateText(to)}.`} onRowDoubleClick={(r) => setView({ code: r.code, branch: r.branchCode })}
          note={s ? `${s.total} nhiệm vụ · giá trị lệch ${moneyText(rows.reduce((a, r) => a + (daNop(r) ? r.diffValue ?? 0 : 0), 0))}` : undefined} />
      </div>
      {form && (
        <NhiemVuForm code={form.code} branchCode={form.branch} onClose={() => setForm(null)}
          onSaved={(code, msg, b) => { setNotice(msg); setForm(null); void q.refetch(); setView({ code, branch: b }); }} />
      )}
      {view && <DoiChieuView code={view.code} branchCode={view.branch} onClose={() => { setView(null); void q.refetch(); }} onEdit={(c) => { setView(null); setForm({ code: c, branch: view.branch }); }} />}
    </div>
  );
}
