/** NSU04 Bảng lương tính thử (PHASE-044 B2) — danh sách bảng lương theo kỳ × chi nhánh, lập bảng mới, mở bảng để nhập công và tính lại. */
// [2026-12-09 12:00 PM khanhtd] PHASE-044 — B2 (S044-4): màn danh sách và lập bảng lương tính thử (đóng góp)
import { useState } from 'react';
// [2026-12-12 09:16 PM Nguyễn Văn Thủy] UIKIT-NHAN-SU — đổi gói chuyển tiếp @ketoan/ui-kit sang @ketoan/ui-kit: Dockerfile web không chép packages/ui-kit-chuyen-tiep nên build web hỏng (đóng góp)
// [2026-12-16 02:19 PM khanhtd] PHASE-044 — khuôn MH11 (BIZCITY-EXTENSION §3g): ThanhDanhSach thay FilterLayout + catalog-toolbar; Kỳ vào Bộ lọc, Lập bảng lương vào Thêm, Xem / Tính vào thanh "Đã chọn N"; bảng gọn (đóng góp)
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useChonDong, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { M, P, RUN_STATUS, money, type DanhMuc, type Run } from '../lib';
import { BangLuongForm } from './BangLuongForm';
import { BangLuongLapForm } from './BangLuongLapForm';

export function BangLuongPage() {
  const api = useApi();
  const can = useCan();
  const [branches, setBranches] = useState('');
  const [period, setPeriod] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const list = useQuery({
    queryKey: ['nhan-su', 'bang-luong', branches, period],
    queryFn: () => api.get<{ items: Run[] }>(`${M}/bang-luong`, { branchCodes: branches || undefined, period: period || undefined }),
  });
  const rows = list.data?.items ?? [];
  const nb = useNutBang();
  const ch = useChonDong(rows, (r) => r.id);
  const sel = ch.so === 1 ? ch.daChon[0]! : null;
  const bl = useBoLoc({ period }, (v) => { setPeriod(v.period); ch.boChon(); }, { period: '' });
  const t = (r: Run, k: keyof Run['totals']) => Number((r.totals as Record<string, number>)[k] ?? 0);
  const columns: GridColumn<Run>[] = [
    ch.cot,
    { key: 'period', header: <span title="Kỳ lương">Kỳ</span>, type: 'code', width: 90 },
    { key: 'branchCode', header: <span title="Chi nhánh">CN</span>, type: 'code', width: 80 },
    { key: 'count', header: <span title="Số nhân viên trong bảng">Số NV</span>, type: 'number', width: 70, value: (r) => String((r.totals as Record<string, number>).count ?? 0) },
    { key: 'gross', header: <span title="Tổng thu nhập">Tổng thu nhập</span>, type: 'money', width: 140, value: (r) => t(r, 'gross') },
    { key: 'pit', header: <span title="Thuế TNCN khấu trừ">Thuế TNCN</span>, type: 'money', width: 120, value: (r) => t(r, 'pit') },
    { key: 'net', header: <span title="Thực lĩnh">Thực lĩnh</span>, type: 'money', width: 140, value: (r) => t(r, 'net') },
    { key: 'employerCost', header: <span title="Chi phí doanh nghiệp = tổng thu nhập + phần doanh nghiệp đóng">Chi phí DN</span>, type: 'money', width: 140, value: (r) => t(r, 'employerCost') },
    { key: 'status', header: <span title="Trạng thái">Trạng thái</span>, width: 140, value: (r) => RUN_STATUS[r.status] },
  ];
  return (
    <div>
      <PageHeader title="Bảng lương" code="NSU04"
        subtitle="Lập bảng lương một kỳ cho một chi nhánh, nhập công, làm thêm, khoản khoán rồi tính lại; gửi duyệt, duyệt, ghi sổ. Tham số pháp lý đọc ở thư viện tại ngày cuối kỳ. Chi lương, nộp BH / thuế ở NSU05." />
      <ErrorBox error={list.error ? errorText(list.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach lamMoi={() => void list.refetch()} bang={nb}
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={can(P.blLap) ? { chinh: { key: 'lap', label: 'Lập bảng lương', onClick: () => { setNotice(null); setCreating(true); } }, luaChon: [] } : undefined}
          boLoc={bl.boLoc(
            <label>Kỳ <input className="input" type="month" value={bl.nhap.period} onChange={(e) => bl.dat('period', e.target.value)} title="Lọc theo kỳ lương" /></label>,
          )}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!sel} title={sel ? 'Mở bảng lương đang chọn' : 'Chọn một dòng ở bảng'} onClick={() => sel && setOpenId(sel.id)}>Xem / Tính</button>
          </> }} />
        <DataGrid<Run> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={columns} rowKey={(r) => r.id} storageKey="nhan-su-bang-luong" exportName="bang-luong"
          emptyText="Chưa có bảng lương." onRowDoubleClick={(r) => setOpenId(r.id)} />
      </div>
      {creating && <BangLuongLapForm dm={dm.data} onClose={() => setCreating(false)}
        onCreated={(r) => { setCreating(false); setNotice(`Đã lập bảng lương ${r.period} — ${r.branchCode}`); setOpenId(r.id); }}
        onOpenExisting={(id) => { setCreating(false); setOpenId(id); }} />}
      {openId && <BangLuongForm id={openId} onClose={() => setOpenId(null)} onChanged={(m) => setNotice(m)} />}
    </div>
  );
}
