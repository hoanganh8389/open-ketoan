/** NSU07 Đơn từ (PHASE-044 B6): danh sách đơn nghỉ, làm thêm, quên chấm công; lập đơn; mở đơn để duyệt / từ chối / huỷ. */
// [2026-12-12 02:40 PM khanhtd] PHASE-044 — B6 (S044-8): màn danh sách đơn từ (đóng góp)
// [2026-12-16 02:18 PM khanhtd] PHASE-044 — khuôn MH11 (BIZCITY-EXTENSION §3g): ThanhDanhSach thay FilterLayout + catalog-toolbar; Từ – Đến thành ô kỳ,
//   Trạng thái vào Bộ lọc, + Lập đơn vào nút Thêm; bấm đúp mở đơn; bảng gọn (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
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
  const nb = useNutBang();
  const bl = useBoLoc({ status }, (v) => setStatus(v.status), { status: 'submitted' as ReqStatus | '' });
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
      <div className="card">
        <ThanhDanhSach lamMoi={() => void list.refetch()} bang={nb}
          chiNhanh={{ value: branches, onChange: setBranches }}
          ky={{ from, to, onChange: (f, t) => { setFrom(f); setTo(t); } }}
          them={can(P.ccLap) ? { chinh: { key: 'them', label: 'Đơn cho một nhân viên', onClick: () => { setNotice(null); setOpen(null); } }, luaChon: [] } : undefined}
          boLoc={bl.boLoc(
            <label>Trạng thái <select className="input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value as ReqStatus | '')} title="Lọc theo trạng thái đơn">
              <option value="">Tất cả</option>
              {(Object.keys(REQ_STATUS) as ReqStatus[]).map((s) => <option key={s} value={s}>{REQ_STATUS[s]}</option>)}
            </select></label>,
          )} />
        <DataGrid<LeaveRequest> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={list.data?.items ?? []} columns={columns} rowKey={(r) => r.id} storageKey="nhan-su-don-tu" exportName="don-tu"
          emptyText="Không có đơn." onRowDoubleClick={(r) => setOpen(r)} />
      </div>
      {open !== undefined && <DonTuForm key={open?.id ?? 'new'} req={open} dm={dm.data} onClose={() => setOpen(undefined)} onDone={(m) => setNotice(m)} />}
    </div>
  );
}
