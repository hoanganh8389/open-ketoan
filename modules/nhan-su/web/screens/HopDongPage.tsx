/** NSU03 Hợp đồng lao động (PHASE-044 B1) — danh sách (cờ sắp hết hạn) + form lập / duyệt / huỷ / chấm dứt. */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): màn hợp đồng lao động (đóng góp)
import { useState } from 'react';
import { BranchCheckList, DataGrid, ErrorBox, FilterLayout, PageHeader, errorText, useApi, useCan, useQuery, type GridColumn } from '@bizcity/ui-kit';
import { C_STATUS, KIND, M, P, money, type CStatus, type Contract, type DanhMuc } from '../lib';
import { HopDongForm } from './HopDongForm';

export function HopDongPage() {
  const api = useApi();
  const can = useCan();
  const [branches, setBranches] = useState('');
  const [status, setStatus] = useState<CStatus | ''>('');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Contract | null>(null);
  const [open, setOpen] = useState<{ contract: Contract | null } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const list = useQuery({
    queryKey: ['nhan-su', 'hop-dong', branches, status, q],
    queryFn: () => api.get<{ items: Contract[] }>(`${M}/hop-dong`, { branchCodes: branches || undefined, status: status || undefined, q: q || undefined }),
  });
  const columns: GridColumn<Contract>[] = [
    { key: 'contractNo', header: <span title="Số hợp đồng">Số HĐ</span>, type: 'code', width: 130 },
    { key: 'employeeCode', header: <span title="Mã nhân viên">Mã NV</span>, type: 'code', width: 100 },
    { key: 'employeeName', header: <span title="Họ tên nhân viên">Nhân viên</span>, width: 200 },
    { key: 'kind', header: <span title="Loại hợp đồng">Loại</span>, width: 170, value: (r) => KIND[r.kind] },
    { key: 'startDate', header: <span title="Ngày bắt đầu">Từ ngày</span>, type: 'date', width: 100 },
    { key: 'endDate', header: <span title="Ngày kết thúc (trống = không thời hạn)">Đến ngày</span>, type: 'date', width: 100 },
    { key: 'baseSalary', header: <span title="Lương cơ bản tháng">Lương cơ bản</span>, type: 'number', width: 130, value: (r) => money(r.baseSalary) },
    { key: 'status', header: <span title="Trạng thái">Trạng thái</span>, width: 160, value: (r) => C_STATUS[r.status] + (r.expiringSoon ? ' · sắp hết hạn' : '') },
  ];
  return (
    <div>
      <PageHeader title="Hợp đồng lao động" code="NSU03"
        subtitle="Lập bản nháp, kế toán trưởng duyệt. Kiểm lương tối thiểu vùng, thời hạn thử việc, hợp đồng xác định thời hạn theo thư viện tham số pháp lý. Hợp đồng đã duyệt không sửa — lập hợp đồng mới." />
      <ErrorBox error={list.error ? errorText(list.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <FilterLayout onSearch={() => list.refetch()} filters={<>
        <BranchCheckList value={branches} onChange={setBranches} />
        <label>Tìm <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Số HĐ, mã, tên" title="Tìm theo số hợp đồng, mã hoặc tên nhân viên" /></label>
        <label>Trạng thái <select className="input" value={status} onChange={(e) => setStatus(e.target.value as CStatus | '')} title="Lọc theo trạng thái">
          <option value="">Tất cả</option>{(Object.keys(C_STATUS) as CStatus[]).map((s) => <option key={s} value={s}>{C_STATUS[s]}</option>)}
        </select></label>
      </>}>
        <div className="card">
          <div className="catalog-toolbar">
            {can(P.hdLap) && <button type="button" className="btn btn-sm btn-primary" title="Lập hợp đồng lao động (bản nháp)" onClick={() => { setNotice(null); setOpen({ contract: null }); }}>+ Thêm</button>}
            <button type="button" className="btn btn-sm" disabled={!sel} title={sel ? 'Mở hợp đồng đang chọn' : 'Chọn một dòng ở bảng'} onClick={() => sel && setOpen({ contract: sel })}>Xem / Xử lý</button>
            <button type="button" className="btn btn-sm btn-nap" title="Nạp lại danh sách" onClick={() => void list.refetch()}>⟳ Nạp</button>
          </div>
          <DataGrid<Contract> rows={list.data?.items ?? []} columns={columns} rowKey={(r) => r.id} storageKey="nhan-su-hop-dong" exportName="hop-dong-lao-dong"
            emptyText="Chưa có hợp đồng lao động." onRowClick={(r) => setSel(r)} onRowDoubleClick={(r) => setOpen({ contract: r })}
            rowClassName={(r) => (r.expiringSoon ? 'row-warn' : '')} />
        </div>
      </FilterLayout>
      {open && <HopDongForm contract={open.contract} dm={dm.data} onClose={() => setOpen(null)}
        onSaved={(c, m) => { setNotice(m); setSel(c); setOpen(c.status === 'draft' ? { contract: c } : null); }} />}
    </div>
  );
}
