/** NSU03 Hợp đồng lao động (PHASE-044 B1) — danh sách (cờ sắp hết hạn) + form lập / duyệt / huỷ / chấm dứt. */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): màn hợp đồng lao động (đóng góp)
// [2026-12-16 02:18 PM khanhtd] PHASE-044 — khuôn MH11 (BIZCITY-EXTENSION §3g): ThanhDanhSach thay FilterLayout + catalog-toolbar; Tìm / Trạng thái vào Bộ lọc,
//   + Thêm vào nút Thêm, Xem / Xử lý vào thanh "Đã chọn N" (useChonDong); bảng gọn (đóng góp)
// [2026-12-16 10:58 PM khanhtd] PHASE-044 — nhập Excel: nút Nhập Excel mở trình nhập 4 bước của ui-kit (§3h) (đóng góp)
// [2026-12-21 09:21 AM khanhtd] PHASE-044 — dòng cần chú ý dùng lớp chung của khung: ct-loi (sai, lệch) / ct-cho (sắp hạn, chờ); lớp cũ không có kiểu nên không hiện màu (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, NhapExcel, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useChonDong, useNutBang, useQuery, type GridColumn, type ImportKind } from '@ketoan/ui-kit';
import { C_STATUS, KIND, M, P, money, type CStatus, type Contract, type DanhMuc } from '../lib';
import { nhapHopDong } from '../nhap-excel';
import { HopDongForm } from './HopDongForm';

export function HopDongPage() {
  const api = useApi();
  const can = useCan();
  const [branches, setBranches] = useState('');
  const [status, setStatus] = useState<CStatus | ''>('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<{ contract: Contract | null } | null>(null);
  const [nhap, setNhap] = useState<ImportKind | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const list = useQuery({
    queryKey: ['nhan-su', 'hop-dong', branches, status, q],
    queryFn: () => api.get<{ items: Contract[] }>(`${M}/hop-dong`, { branchCodes: branches || undefined, status: status || undefined, q: q || undefined }),
  });
  const rows = list.data?.items ?? [];
  const nb = useNutBang();
  const ch = useChonDong(rows, (r) => r.id);
  const sel = ch.so === 1 ? ch.daChon[0]! : null;
  const bl = useBoLoc({ q, status }, (v) => { setQ(v.q); setStatus(v.status); ch.boChon(); }, { q: '', status: '' as CStatus | '' });
  const columns: GridColumn<Contract>[] = [
    ch.cot,
    { key: 'contractNo', header: <span title="Số hợp đồng">Số HĐ</span>, type: 'code', width: 130 },
    { key: 'employeeCode', header: <span title="Mã nhân viên">Mã NV</span>, type: 'code', width: 100 },
    { key: 'employeeName', header: <span title="Họ tên nhân viên">Nhân viên</span>, width: 200 },
    { key: 'kind', header: <span title="Loại hợp đồng">Loại</span>, width: 170, value: (r) => KIND[r.kind] },
    { key: 'startDate', header: <span title="Ngày bắt đầu">Từ ngày</span>, type: 'date', width: 100 },
    { key: 'endDate', header: <span title="Ngày kết thúc (trống = không thời hạn)">Đến ngày</span>, type: 'date', width: 100 },
    { key: 'baseSalary', header: <span title="Lương cơ bản tháng">Lương cơ bản</span>, type: 'money', width: 130, value: (r) => r.baseSalary },
    { key: 'status', header: <span title="Trạng thái">Trạng thái</span>, width: 160, value: (r) => C_STATUS[r.status] + (r.expiringSoon ? ' · sắp hết hạn' : '') },
  ];
  return (
    <div>
      <PageHeader title="Hợp đồng lao động" code="NSU03"
        subtitle="Lập bản nháp, kế toán trưởng duyệt. Kiểm lương tối thiểu vùng, thời hạn thử việc, hợp đồng xác định thời hạn theo thư viện tham số pháp lý. Hợp đồng đã duyệt không sửa — lập hợp đồng mới." />
      <ErrorBox error={list.error ? errorText(list.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach lamMoi={() => void list.refetch()} bang={nb}
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={{ quyen: P.hdLap, chinh: { key: 'them', label: 'Hợp đồng lao động', onClick: () => { setNotice(null); setOpen({ contract: null }); } }, luaChon: [] }}
          // [2026-12-29 10:26 PM Nguyễn Văn Thủy] Đ2 — Nhập Excel luôn hiện, khung khoá theo quyền màn (đóng góp)
          nhapExcel={() => setNhap(nhapHopDong(api, '/app/nhan-su/hop-dong'))}
          boLoc={bl.boLoc(<>
            <label>Tìm <input className="input" value={bl.nhap.q} onChange={(e) => bl.dat('q', e.target.value)} placeholder="Số HĐ, mã, tên" title="Tìm theo số hợp đồng, mã hoặc tên nhân viên" /></label>
            <label>Trạng thái <select className="input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value as CStatus | '')} title="Lọc theo trạng thái">
              <option value="">Tất cả</option>{(Object.keys(C_STATUS) as CStatus[]).map((s) => <option key={s} value={s}>{C_STATUS[s]}</option>)}
            </select></label>
          </>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!sel} title={sel ? 'Mở hợp đồng đang chọn' : 'Chọn một dòng ở bảng'} onClick={() => sel && setOpen({ contract: sel })}>Xem / Xử lý</button>
          </> }} />
        <DataGrid<Contract> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={columns} rowKey={(r) => r.id} storageKey="nhan-su-hop-dong" exportName="hop-dong-lao-dong"
          emptyText="Chưa có hợp đồng lao động." onRowDoubleClick={(r) => setOpen({ contract: r })}
          rowClassName={(r) => (r.expiringSoon ? 'ct-cho' : '')} />
      </div>
      {open && <HopDongForm contract={open.contract} dm={dm.data} onClose={() => setOpen(null)}
        onSaved={(c, m) => { setNotice(m); setOpen(c.status === 'draft' ? { contract: c } : null); }} />}
      {nhap && <NhapExcel loai={nhap} onClose={() => { setNhap(null); void list.refetch(); }} />}
    </div>
  );
}
