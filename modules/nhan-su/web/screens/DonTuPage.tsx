/** NSU07 Đơn từ (PHASE-044 B6): danh sách đơn nghỉ, làm thêm, quên chấm công; lập đơn; mở đơn để duyệt / từ chối / huỷ. */
// [2026-12-12 02:40 PM khanhtd] PHASE-044 — B6 (S044-8): màn danh sách đơn từ (đóng góp)
import { useState } from 'react';
import { BranchCheckList, DataGrid, ErrorBox, FilterLayout, PageHeader, errorText, useApi, useCan, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { LEAVE_KIND, M, P, REQ_STATUS, type DanhMuc, type LeaveRequest, type ReqStatus } from '../lib';
import { DonTuForm } from './DonTuForm';

export function DonTuPage() {
  const api = useApi();
  const can = useCan();
  const [branches, setBranches] = useState('');
  const [status, setStatus] = useState<ReqStatus | ''>('submitted');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [open, setOpen] = useState<LeaveRequest | null | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const list = useQuery({
    queryKey: ['nhan-su', 'don-tu', branches, status, from, to],
    queryFn: () => api.get<{ items: LeaveRequest[] }>(`${M}/don-tu`, { branchCodes: branches || undefined, status: status || undefined, from: from || undefined, to: to || undefined }),
  });
  const columns: GridColumn<LeaveRequest>[] = [
    { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 90 },
    { key: 'employeeName', header: 'Họ tên', width: 160 },
    { key: 'kind', header: 'Loại đơn', width: 190, value: (r) => LEAVE_KIND[r.kind] },
    { key: 'fromDate', header: 'Từ ngày', type: 'date', width: 100 },
    { key: 'toDate', header: 'Đến ngày', type: 'date', width: 100 },
    { key: 'qty', header: <span title="Nửa ngày / số giờ làm thêm">Ghi chú</span>, width: 110, value: (r) => (r.kind === 'ot' ? `${r.hours} giờ` : r.halfDay ? 'Nửa ngày' : '') },
    { key: 'status', header: 'Trạng thái', width: 110, value: (r) => REQ_STATUS[r.status] },
    { key: 'createdBy', header: 'Người lập', width: 140 },
    { key: 'decidedBy', header: 'Người quyết', width: 140, value: (r) => r.decidedBy ?? '' },
  ];
  return (
    <div>
      <PageHeader title="Đơn từ (nghỉ, làm thêm)" code="NSU07"
        subtitle="Lập đơn nghỉ phép năm, việc riêng có lương, không lương, ốm, làm thêm, quên chấm công; duyệt thì ghi vào bảng công đang mở (NSU06). Kỳ đã chốt công phải mở lại công mới duyệt được." />
      <ErrorBox error={list.error ? errorText(list.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <FilterLayout onSearch={() => list.refetch()} filters={<>
        <BranchCheckList value={branches} onChange={setBranches} />
        <label>Trạng thái <select className="input" value={status} onChange={(e) => setStatus(e.target.value as ReqStatus | '')} title="Lọc theo trạng thái đơn">
          <option value="">Tất cả</option>
          {(Object.keys(REQ_STATUS) as ReqStatus[]).map((s) => <option key={s} value={s}>{REQ_STATUS[s]}</option>)}
        </select></label>
        <label>Từ <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="Đơn có ngày từ ngày này" /></label>
        <label>Đến <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} title="Đơn có ngày tới ngày này" /></label>
      </>}>
        <div className="card">
          <div className="catalog-toolbar">
            {can(P.ccLap) && <button type="button" className="btn btn-sm btn-primary" title="Lập đơn cho một nhân viên" onClick={() => { setNotice(null); setOpen(null); }}>+ Lập đơn</button>}
            <button type="button" className="btn btn-sm btn-nap" title="Nạp lại danh sách" onClick={() => void list.refetch()}>⟳ Nạp</button>
          </div>
          <DataGrid<LeaveRequest> rows={list.data?.items ?? []} columns={columns} rowKey={(r) => r.id} storageKey="nhan-su-don-tu" exportName="don-tu"
            emptyText="Không có đơn." onRowDoubleClick={(r) => setOpen(r)} onRowClick={(r) => setOpen(r)} />
        </div>
      </FilterLayout>
      {open !== undefined && <DonTuForm key={open?.id ?? 'new'} req={open} dm={dm.data} onClose={() => setOpen(undefined)} onDone={(m) => setNotice(m)} />}
    </div>
  );
}
