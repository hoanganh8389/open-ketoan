/**
 * NSU19 Chi cộng tác viên, thuê ngoài (PHASE-044 G21, NT-NS-011): danh sách bảng chi thu nhập cho hồ sơ loại cộng tác viên (không HĐLĐ).
 * Khấu trừ thuế TNCN 10% từ ngưỡng vãng lai của thư viện tham số (5.000.000 đ/lần từ 01/07/2026) (20% không cư trú; có cam kết năm thì không trừ). Chi tiền, nộp thuế của bảng đã ghi sổ làm ở NSU05.
 */
// [2026-12-18 12:11 PM khanhtd] PHASE-044 — G21 / NT-NS-011: màn bảng chi cộng tác viên theo khuôn MH11 (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useCan, useChonDong, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { M, P, RUN_STATUS, type CtvRun, type DanhMuc, type Run } from '../lib';
import { ChiCtvForm, ChiCtvLapForm } from './ChiCtvForm';

export function ChiCtvPage() {
  const api = useApi();
  const can = useCan();
  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const [branches, setBranches] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const runs = useQuery({ queryKey: ['nhan-su', 'chi-ctv', branches], queryFn: () => api.get<{ items: Run[] }>(`${M}/chi-ctv`, { branchCodes: branches || undefined }) });
  const rows = runs.data?.items ?? [];
  const nb = useNutBang();
  const ch = useChonDong(rows, (r) => r.id);
  const sel = ch.so === 1 ? ch.daChon[0]! : null;
  const cols: GridColumn<Run>[] = [
    ch.cot,
    { key: 'period', header: 'Kỳ chi', type: 'code', width: 80 },
    { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
    { key: 'title', header: 'Tên bảng chi', width: 220, value: (r) => r.title ?? '' },
    { key: 'basis', header: 'Căn cứ', width: 220, value: (r) => r.basis ?? '' },
    { key: 'count', header: 'Số người', width: 75, value: (r) => String((r.totals as { count?: number }).count ?? 0) },
    { key: 'gross', header: 'Tổng chi trước thuế', type: 'money', width: 130, value: (r) => (r.totals as { gross?: number }).gross ?? 0 },
    { key: 'pit', header: 'Thuế khấu trừ', type: 'money', width: 110, value: (r) => (r.totals as { pit?: number }).pit ?? 0 },
    { key: 'net', header: 'Thực nhận', type: 'money', width: 120, value: (r) => (r.totals as { net?: number }).net ?? 0 },
    { key: 'status', header: 'Trạng thái', width: 110, value: (r) => RUN_STATUS[r.status] },
  ];
  return (
    <div>
      <PageHeader title="Chi cộng tác viên, thuê ngoài" code="NSU19"
        subtitle="Trả tiền công cho hồ sơ loại cộng tác viên / thuê ngoài (không HĐLĐ) theo hợp đồng dịch vụ. Mỗi bảng là một lần chi: khấu trừ thuế TNCN 10% khi số chi từ ngưỡng khấu trừ vãng lai của thư viện tham số pháp lý (5.000.000 đ/lần từ 01/07/2026) (20% với người không cư trú; có cam kết năm ở NSU11 thì không trừ). Không đóng bảo hiểm. Chi tiền, nộp thuế ở NSU05." />
      <ErrorBox error={runs.error ? errorText(runs.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach lamMoi={() => void runs.refetch()} bang={nb}
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={can(P.blLap) ? { chinh: { key: 'bang', label: 'Bảng chi', onClick: () => { setNotice(null); setCreating(true); } }, luaChon: [] } : undefined}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!sel} title={sel ? 'Mở bảng chi đang chọn' : 'Chọn một dòng ở bảng'} onClick={() => sel && setOpen(sel.id)}>Xem</button>
          </> }} />
        <DataGrid<Run> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={cols} rowKey={(r) => r.id} storageKey="nhan-su-chi-ctv" exportName="chi-cong-tac-vien"
          emptyText="Chưa có bảng chi cộng tác viên." onRowDoubleClick={(r) => setOpen(r.id)} />
      </div>
      {creating && <ChiCtvLapForm dm={dm.data} onClose={() => setCreating(false)} onCreated={(r: CtvRun) => { setCreating(false); setOpen(r.id); setNotice(`Đã lập bảng chi "${r.title}"`); }} />}
      {open && <ChiCtvForm key={open} id={open} onClose={() => setOpen(null)} onChanged={(m) => setNotice(m)} />}
    </div>
  );
}
