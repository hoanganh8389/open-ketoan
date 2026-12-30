/**
 * NSU12 Nghỉ việc, quyết toán nghỉ việc (PHASE-044 B10, §11 bản mô tả nghiệp vụ): danh sách hồ sơ nghỉ việc, hạn thanh toán 14 ngày làm việc,
 * trạng thái bàn giao và quyết toán. Lương đến ngày nghỉ tính ở NSU04; chi quyết toán ở NSU05.
 */
// [2026-12-14 03:20 PM khanhtd] PHASE-044 — B10 (S044-12): màn hồ sơ nghỉ việc (đóng góp)
// [2026-12-16 02:18 PM khanhtd] PHASE-044 — khuôn MH11 (BIZCITY-EXTENSION §3g): ThanhDanhSach thay FilterLayout + catalog-toolbar; Trạng thái / Tìm vào Bộ lọc,
//   + Hồ sơ nghỉ việc vào nút Thêm; bấm đúp mở hồ sơ; bảng gọn (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { M, P, RUN_STATUS, TERM_STATUS, type DanhMuc, type TermStatus, type Termination } from '../lib';
import { NghiViecForm, NghiViecLapForm } from './NghiViecForm';

export function NghiViecPage() {
  const api = useApi();
  const can = useCan();
  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const [branches, setBranches] = useState('');
  const [status, setStatus] = useState<TermStatus | ''>('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ['nhan-su', 'nghi-viec', branches, status, q],
    queryFn: () => api.get<{ items: Termination[] }>(`${M}/nghi-viec`, { branchCodes: branches || undefined, status: status || undefined, q: q.trim() || undefined }),
  });
  const nb = useNutBang();
  const bl = useBoLoc({ status, q }, (v) => { setStatus(v.status); setQ(v.q); }, { status: '' as TermStatus | '', q: '' });
  const due = (t: Termination) => (t.daysLeft === null ? '' : t.overdue ? `Quá hạn ${-t.daysLeft} ngày` : `Còn ${t.daysLeft} ngày`);
  const cols: GridColumn<Termination>[] = [
    { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 80 },
    { key: 'employeeName', header: 'Họ tên', width: 170 },
    { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
    { key: 'reasonLabel', header: 'Lý do', width: 210 },
    { key: 'lastDay', header: 'Ngày làm việc cuối', type: 'date', width: 120 },
    { key: 'payDeadline', header: <span title="14 ngày làm việc kể từ ngày chấm dứt (Điều 48 BLLĐ)">Hạn thanh toán</span>, type: 'date', width: 110 },
    { key: 'daysLeft', header: 'Còn lại', width: 110, value: (t) => (t.dueSoon ? `⚠ ${due(t)}` : due(t)) }, // nhắc trước hạn 3 ngày làm việc
    { key: 'checklistOpen', header: 'Bàn giao', width: 110, value: (t) => (t.checklistOpen ? `Còn ${t.checklistOpen} mục` : 'Xong') },
    { key: 'runStatus', header: 'Quyết toán', width: 120, value: (t) => (t.runStatus ? RUN_STATUS[t.runStatus] : 'Chưa lập') },
    { key: 'status', header: 'Trạng thái', width: 120, value: (t) => TERM_STATUS[t.status] },
  ];
  return (
    <div>
      <PageHeader title="Nghỉ việc, quyết toán nghỉ việc" code="NSU12"
        subtitle="Mỗi trường hợp nghỉ việc một hồ sơ: bàn giao / thu hồi và quyết toán tiền chạy song song, đóng hồ sơ khi cả hai xong. Duyệt hồ sơ = chấm dứt hợp đồng tại ngày làm việc cuối. Lương đến ngày nghỉ ở bảng lương tháng (NSU04); bảng quyết toán gồm tiền phép chưa nghỉ, trợ cấp thôi việc, bồi thường, khấu trừ; chi ở NSU05 trong 14 ngày làm việc." />
      <ErrorBox error={list.error ? errorText(list.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach lamMoi={() => void list.refetch()} bang={nb}
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={can(P.nvViecLap) ? { chinh: { key: 'them', label: 'Hồ sơ nghỉ việc nháp', onClick: () => { setNotice(null); setCreating(true); } }, luaChon: [] } : undefined}
          boLoc={bl.boLoc(<>
            <label>Trạng thái <select className="input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value as TermStatus | '')} title="Trạng thái hồ sơ">
              <option value="">— Tất cả —</option>
              {(Object.keys(TERM_STATUS) as TermStatus[]).map((k) => <option key={k} value={k}>{TERM_STATUS[k]}</option>)}
            </select></label>
            <label>Tìm <input className="input" value={bl.nhap.q} onChange={(e) => bl.dat('q', e.target.value)} placeholder="Mã / tên nhân viên" title="Tìm theo mã hoặc tên" /></label>
          </>)} />
        <DataGrid<Termination> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={list.data?.items ?? []} columns={cols} rowKey={(t) => t.id} storageKey="nhan-su-nghi-viec" exportName="nghi-viec"
          emptyText="Chưa có hồ sơ nghỉ việc." onRowDoubleClick={(t) => setOpen(t.id)} />
      </div>
      {creating && <NghiViecLapForm dm={dm.data} onClose={() => setCreating(false)} onCreated={(t) => { setCreating(false); setOpen(t.id); setNotice(`Đã lập hồ sơ nghỉ việc ${t.employeeCode}`); }} />}
      {open && <NghiViecForm key={open} id={open} onClose={() => setOpen(null)} onChanged={(m) => setNotice(m)} />}
    </div>
  );
}
