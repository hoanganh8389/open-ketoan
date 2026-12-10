/** NSU02 Hồ sơ nhân viên (PHASE-044 B1) — danh sách + form. Danh sách không hiện CCCD / MST / tài khoản: chỉ mở hồ sơ mới thấy. */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): màn hồ sơ nhân viên (đóng góp)
import { useState } from 'react';
import { BranchCheckList, DataGrid, ErrorBox, FilterLayout, PageHeader, errorText, useApi, useCan, useQuery, type GridColumn } from '@bizcity/ui-kit';
import { EMP_STATUS, M, P, REGION, type DanhMuc, type Employee } from '../lib';
import { NhanVienForm } from './NhanVienForm';

export function NhanVienPage() {
  const api = useApi();
  const can = useCan();
  const [branches, setBranches] = useState('');
  const [active, setActive] = useState<'true' | 'false' | 'all'>('true');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Employee | null>(null);
  const [open, setOpen] = useState<{ employee: Employee | null } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const list = useQuery({
    queryKey: ['nhan-su', 'nhan-vien', branches, active, q],
    queryFn: () => api.get<{ items: Employee[] }>(`${M}/nhan-vien`, { branchCodes: branches || undefined, active, q: q || undefined }),
  });
  const openOne = async (e: Employee) => { setNotice(null); setOpen({ employee: await api.get<Employee>(`${M}/nhan-vien/${e.id}`) }); };

  const columns: GridColumn<Employee>[] = [
    { key: 'code', header: <span title="Mã nhân viên (DM04)">Mã NV</span>, type: 'code', width: 110 },
    { key: 'fullName', header: <span title="Họ và tên">Họ tên</span>, width: 220 },
    { key: 'branchCode', header: <span title="Chi nhánh làm việc">Chi nhánh</span>, type: 'code', width: 100 },
    { key: 'hireDate', header: <span title="Ngày vào làm">Ngày vào làm</span>, type: 'date', width: 110 },
    { key: 'wageRegion', header: <span title="Vùng lương tối thiểu">Vùng</span>, width: 70, value: (r) => REGION[r.wageRegion - 1] ?? '' },
    { key: 'status', header: <span title="Tình trạng làm việc">Tình trạng</span>, width: 110, value: (r) => EMP_STATUS[r.status] },
    { key: 'isActive', header: <span title="Đang dùng / ngừng dùng">Dùng</span>, width: 90, value: (r) => (r.isActive ? 'Đang dùng' : 'Ngừng dùng') },
    { key: 'note', header: <span title="Ghi chú">Ghi chú</span>, width: 220 },
  ];

  return (
    <div>
      <PageHeader title="Hồ sơ nhân viên" code="NSU02"
        subtitle="Hồ sơ, người phụ thuộc của nhân viên. Mã nhân viên trùng Danh mục nhân viên (DM04) — mã dùng trên sổ. Hồ sơ không xoá, chỉ ngừng dùng." />
      <ErrorBox error={list.error ? errorText(list.error) : dm.error ? errorText(dm.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <FilterLayout onSearch={() => list.refetch()} filters={<>
        <BranchCheckList value={branches} onChange={setBranches} />
        <label>Tìm <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mã hoặc tên" title="Tìm theo mã hoặc tên" /></label>
        <label>Hiện <select className="input" value={active} onChange={(e) => setActive(e.target.value as 'true' | 'false' | 'all')} title="Lọc đang dùng / ngừng dùng">
          <option value="true">Đang dùng</option><option value="false">Ngừng dùng</option><option value="all">Tất cả</option>
        </select></label>
      </>}>
        <div className="card">
          <div className="catalog-toolbar">
            {can(P.nvLap) && <button type="button" className="btn btn-sm btn-primary" title="Thêm hồ sơ nhân viên" onClick={() => { setNotice(null); setOpen({ employee: null }); }}>+ Thêm</button>}
            <button type="button" className="btn btn-sm" disabled={!sel} title={sel ? 'Mở hồ sơ đang chọn' : 'Chọn một dòng ở bảng'} onClick={() => sel && void openOne(sel)}>{can(P.nvSua) ? 'Sửa' : 'Xem'}</button>
            <button type="button" className="btn btn-sm btn-nap" title="Nạp lại danh sách" onClick={() => void list.refetch()}>⟳ Nạp</button>
          </div>
          <DataGrid<Employee> rows={list.data?.items ?? []} columns={columns} rowKey={(r) => r.id} storageKey="nhan-su-nhan-vien" exportName="ho-so-nhan-vien"
            emptyText="Chưa có hồ sơ nhân viên." onRowClick={(r) => setSel(r)} onRowDoubleClick={(r) => void openOne(r)} />
        </div>
      </FilterLayout>
      {open && <NhanVienForm employee={open.employee} dm={dm.data} onClose={() => setOpen(null)}
        onSaved={(e, m) => { setNotice(m); setSel(e); void openOne(e); }} />}
    </div>
  );
}
