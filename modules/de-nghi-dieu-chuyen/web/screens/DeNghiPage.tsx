/**
 * KHO04 Đề nghị điều chuyển (NT-BH-056) — danh sách + form. Đề nghị lập từ máy bán (thay bảng wp_global_po_adjustment của website) hoặc ở đây;
 * người có quyền duyệt bấm Duyệt → lập phiếu chuyển kho KHO01 (xuất luôn, chờ chi nhánh nhận xác nhận) hoặc Từ chối.
 * Bố cục theo khuôn MH11 (BIZCITY-EXTENSION §3g): một ThanhDanhSach (kỳ, chi nhánh; trạng thái trong Bộ lọc), DataGrid sát mép.
 */
// [2026-11-28 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-056: màn KHO04 đề nghị điều chuyển (đóng góp)
// [2026-12-15 11:46 AM Võ Hoàng] PHASE-047 — S047-42: khuôn MH11 §3g — ThanhDanhSach thay FilterLayout + catalog-toolbar: Kỳ (tháng hiện tại) / Chi nhánh trên thanh,
//   Trạng thái vào Bộ lọc, + Thêm → nút Thêm, Xem / Duyệt / Sửa → thanh "Đã chọn N" (useChonDong), ⟳ Nạp → Làm mới (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useChonDong, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { M, P_DUYET, P_LAP, STATUS, monthStart, qtyText, today, type Phieu, type Status } from '../lib';
import { DeNghiForm } from './DeNghiForm';

export function DeNghiPage() {
  const api = useApi();
  const can = useCan();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [branches, setBranches] = useState('');
  const [status, setStatus] = useState<Status | ''>('');
  const [open, setOpen] = useState<{ phieu: Phieu | null } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ['dndc', 'list', from, to, branches, status],
    queryFn: () => api.get<{ items: Phieu[] }>(`${M}/phieu`, { from, to, branchCodes: branches || undefined, status: status || undefined }),
  });
  const rows = q.data?.items ?? [];
  const firstBranch = branches.split(',').filter(Boolean)[0] ?? '';
  const header = { title: 'Đề nghị điều chuyển', code: 'KHO04',
    subtitle: 'Cửa hàng đề nghị chuyển hàng của mình sang chi nhánh khác; duyệt thì lập phiếu chuyển kho KHO01 (xuất luôn, chi nhánh nhận xác nhận ở Chuyển kho).' };
  const nb = useNutBang();
  const ch = useChonDong(rows, (r) => r.id);
  const sel = ch.so === 1 ? ch.daChon[0]! : null;
  const bl = useBoLoc({ status }, (v) => setStatus(v.status), { status: '' as Status | '' });

  const columns: GridColumn<Phieu>[] = [
    { key: 'docDate', header: <span title="Ngày lập đề nghị">Ngày</span>, type: 'date', width: 95 },
    { key: 'docNo', header: <span title="Số đề nghị">Số đề nghị</span>, type: 'code', width: 170 },
    { key: 'branchCode', header: <span title="Chi nhánh đề nghị (xuất hàng)">Chi nhánh đề nghị</span>, type: 'code', width: 110 },
    { key: 'warehouseCode', header: <span title="Kho xuất">Kho xuất</span>, type: 'code', width: 110 },
    { key: 'toBranchCode', header: <span title="Chi nhánh nhận">Chi nhánh nhận</span>, width: 180, value: (r) => `${r.toBranchCode} ${r.toBranchName}`.trim() },
    { key: 'totalItems', header: <span title="Số dòng hàng">Số mã</span>, type: 'number', width: 70, sum: true },
    { key: 'totalQty', header: <span title="Tổng số lượng (ĐVT nhỏ nhất)">Tổng SL</span>, type: 'number', width: 90, sum: true, value: (r) => qtyText(r.totalQty) },
    { key: 'status', header: <span title="Trạng thái đề nghị">Trạng thái</span>, width: 140, value: (r) => STATUS[r.status] ?? r.status },
    { key: 'transfer', header: <span title="Phiếu chuyển kho KHO01 lập khi duyệt">Phiếu chuyển kho</span>, type: 'code', width: 140, value: (r) => r.transfer?.docNo ?? '' },
    { key: 'source', header: <span title="Nơi lập">Nơi lập</span>, width: 90, value: (r) => (r.source === 'pos' ? 'Máy bán' : 'Kế toán') },
    { key: 'createdByName', header: <span title="Người lập">Người lập</span>, width: 140 },
    { key: 'decidedByName', header: <span title="Người duyệt / từ chối / huỷ">Người xử lý</span>, width: 140 },
    { key: 'note', header: <span title="Ghi chú">Ghi chú</span>, width: 220 },
  ];

  return (
    <div>
      <PageHeader {...header} />
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach huongDan="de-nghi-dieu-chuyen" lamMoi={() => void q.refetch()} bang={nb}
          ky={{ from, to, onChange: (f, t) => { setFrom(f); setTo(t); } }}
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={{ quyen: P_LAP, chinh: { key: 'them', label: header.title, onClick: () => { setNotice(null); setOpen({ phieu: null }); } }, luaChon: [] }}
          boLoc={bl.boLoc(
            <label>Trạng thái <select className="input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value as Status | '')} title="Lọc theo trạng thái">
              <option value="">Tất cả</option>
              {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
            </select></label>,
          )}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: (
            <button type="button" className="btn btn-sm" disabled={!sel} title={sel ? 'Mở đề nghị đang chọn' : 'Chọn một dòng ở bảng'} onClick={() => sel && setOpen({ phieu: sel })}>
              {sel && sel.status === 'pending' && (can(P_LAP) || can(P_DUYET)) ? (can(P_DUYET) ? 'Xem / Duyệt' : 'Sửa') : 'Xem'}
            </button>
          ) }} />
        <DataGrid<Phieu> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...columns]} rowKey={(r) => r.id} storageKey="dndc-list" exportName="de-nghi-dieu-chuyen"
          emptyText="Không có đề nghị điều chuyển trong khoảng đã chọn." onRowDoubleClick={(r) => setOpen({ phieu: r })} />
      </div>
      {open && (
        <DeNghiForm phieu={open.phieu} branchCode={open.phieu?.branchCode ?? firstBranch} onClose={() => setOpen(null)}
          onSaved={(p, m) => { setNotice(m ?? null); setOpen(p.status === 'pending' ? { phieu: p } : null); }} />
      )}
    </div>
  );
}
