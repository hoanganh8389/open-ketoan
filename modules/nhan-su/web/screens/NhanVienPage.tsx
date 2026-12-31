/** NSU02 Hồ sơ nhân viên (PHASE-044 B1) — danh sách + form. Danh sách không hiện CCCD / MST / tài khoản: chỉ mở hồ sơ mới thấy. */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): màn hồ sơ nhân viên (đóng góp)
// [2026-12-16 02:18 PM khanhtd] PHASE-044 — khuôn MH11 (BIZCITY-EXTENSION §3g): ThanhDanhSach thay FilterLayout + catalog-toolbar; Tìm / Hiện vào Bộ lọc,
//   + Thêm vào nút Thêm, Sửa / Xem vào thanh "Đã chọn N" (useChonDong); bảng gọn (đóng góp)
// [2026-12-16 09:15 PM khanhtd] PHASE-044 — đồng bộ DM04: Hiện "Có ở DM04, chưa có hồ sơ" để lập hồ sơ từ Danh mục nhân viên (đóng góp)
// [2026-12-16 10:58 PM khanhtd] PHASE-044 — nhập Excel: nút Nhập Excel mở trình nhập 4 bước của ui-kit (§3h) (đóng góp)
// [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: Việc cần làm "tài khoản chưa khoá" + mở thẳng hồ sơ theo ?id= (đóng góp)
import { useEffect, useState } from 'react';
import { DataGrid, ErrorBox, NhapExcel, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useKhoaQuyen, useChonDong, useNutBang, useQuery, type GridColumn, type ImportKind } from '@ketoan/ui-kit';
import { EMP_STATUS, M, P, REGION, type DanhMuc, type Employee } from '../lib';
import { chuaCoHoSo, type Dm04Row } from '../dm04';
import { nhapHoSo, nhapNguoiPhuThuoc } from '../nhap-excel';
import { NhanVienForm } from './NhanVienForm';
import { ViecCanLam } from './ViecCanLam';

type Show = 'true' | 'false' | 'all' | 'dm04';
const LIST = '/app/nhan-su/nhan-vien';

const cotHoSo = (chon: GridColumn<Employee>): GridColumn<Employee>[] => [
  chon,
  { key: 'code', header: <span title="Mã nhân viên (DM04)">Mã NV</span>, type: 'code', width: 110 },
  { key: 'fullName', header: <span title="Họ và tên">Họ tên</span>, width: 220 },
  { key: 'branchCode', header: <span title="Chi nhánh làm việc">Chi nhánh</span>, type: 'code', width: 100 },
  { key: 'hireDate', header: <span title="Ngày vào làm">Ngày vào làm</span>, type: 'date', width: 110 },
  { key: 'wageRegion', header: <span title="Vùng lương tối thiểu">Vùng</span>, width: 70, value: (r) => REGION[r.wageRegion - 1] ?? '' },
  { key: 'status', header: <span title="Tình trạng làm việc">Tình trạng</span>, width: 110, value: (r) => EMP_STATUS[r.status] },
  { key: 'isActive', header: <span title="Đang dùng / ngừng dùng">Dùng</span>, width: 90, value: (r) => (r.isActive ? 'Đang dùng' : 'Ngừng dùng') },
  { key: 'note', header: <span title="Ghi chú">Ghi chú</span>, width: 220 },
];
const cotDm04 = (chon: GridColumn<Dm04Row>): GridColumn<Dm04Row>[] => [
  chon,
  { key: 'code', header: <span title="Mã ở Danh mục nhân viên DM04">Mã NV</span>, type: 'code', width: 110 },
  { key: 'name', header: <span title="Tên ở DM04 — điền sẵn vào hồ sơ">Tên ở DM04</span>, width: 260 },
  { key: 'note', header: <span title="Ghi chú ở DM04">Ghi chú</span>, width: 260 },
];

export function NhanVienPage() {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 09:38 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const [branches, setBranches] = useState('');
  const [active, setActive] = useState<Show>('true');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<{ employee: Employee | null; preset?: { code: string; fullName: string } } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nhap, setNhap] = useState<ImportKind | null>(null);

  const dm04Mode = active === 'dm04';
  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const list = useQuery({
    queryKey: ['nhan-su', 'nhan-vien', branches, active, q],
    queryFn: () => api.get<{ items: Employee[] }>(`${M}/nhan-vien`, { branchCodes: dm04Mode ? undefined : branches || undefined, active: dm04Mode ? 'all' : active, q: dm04Mode ? undefined : q || undefined }),
  });
  // Chế độ "Có ở DM04, chưa có hồ sơ": so Danh mục nhân viên với mọi hồ sơ (cùng khoá query với form để dùng chung bộ đệm).
  const dm04 = useQuery({ queryKey: ['nhan-su', 'dm04'], enabled: dm04Mode, retry: false, queryFn: () => api.get<Dm04Row[]>('/api/v1/dimensions/employee') });
  const rows = list.data?.items ?? [];
  const thieu = chuaCoHoSo(dm04.data ?? [], rows).filter((d) => !q || `${d.code} ${d.name}`.toLowerCase().includes(q.toLowerCase()));
  const nb = useNutBang();
  const ch = useChonDong(rows, (r) => r.id);
  const chThieu = useChonDong(thieu, (r) => r.code);
  const sel = ch.so === 1 ? ch.daChon[0]! : null;
  const selThieu = chThieu.so === 1 ? chThieu.daChon[0]! : null;
  const bl = useBoLoc({ q, active }, (v) => { setQ(v.q); setActive(v.active); ch.boChon(); chThieu.boChon(); }, { q: '', active: 'true' as Show });
  const lapTuDm04 = (d: Dm04Row) => { setNotice(null); setOpen({ employee: null, preset: { code: d.code, fullName: d.name } }); };
  const openOne = async (e: Employee) => { setNotice(null); setOpen({ employee: await api.get<Employee>(`${M}/nhan-vien/${e.id}`) }); };
  // Link từ Việc cần làm: /app/nhan-su/nhan-vien?id=<hồ sơ> — mở hồ sơ đó một lần.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id');
    if (id && /^\d{1,18}$/.test(id)) void api.get<Employee>(`${M}/nhan-vien/${id}`).then((employee) => setOpen({ employee })).catch((e: unknown) => setNotice(errorText(e)));
  }, [api]);

  const columns = cotHoSo(ch.cot);
  const colsThieu = cotDm04(chThieu.cot);

  return (
    <div>
      <PageHeader title="Hồ sơ nhân viên" code="NSU02"
        subtitle="Hồ sơ, người phụ thuộc của nhân viên. Hồ sơ là gốc của Danh mục nhân viên (DM04): lưu, ngừng dùng hồ sơ thì DM04 cập nhật theo — các ô chọn nhân viên ở phân hệ khác đọc DM04. Hồ sơ không xoá, chỉ ngừng dùng." />
      <ViecCanLam kinds={['tk']} />
      <ErrorBox error={list.error ? errorText(list.error) : dm.error ? errorText(dm.error) : dm04.error ? errorText(dm04.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach lamMoi={() => void list.refetch()} bang={nb}
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={{ quyen: P.nvLap, chinh: { key: 'them', label: 'Hồ sơ nhân viên', onClick: () => { setNotice(null); setOpen({ employee: null }); } },
            luaChon: can(P.nvSua) ? [{ key: 'npt', label: 'Người phụ thuộc từ Excel', onClick: () => setNhap(nhapNguoiPhuThuoc(api, LIST)) }] : [] }}
          // [2026-12-29 10:26 PM Nguyễn Văn Thủy] Đ2 — Nhập Excel luôn hiện, khung khoá theo quyền màn (đóng góp)
          nhapExcel={() => setNhap(nhapHoSo(api, can, LIST))}
          boLoc={bl.boLoc(<>
            <label>Tìm <input className="input" value={bl.nhap.q} onChange={(e) => bl.dat('q', e.target.value)} placeholder="Mã hoặc tên" title="Tìm theo mã hoặc tên" /></label>
            <label>Hiện <select className="input" value={bl.nhap.active} onChange={(e) => bl.dat('active', e.target.value as Show)} title="Lọc đang dùng / ngừng dùng, hoặc nhân viên có ở Danh mục nhân viên mà chưa có hồ sơ">
              <option value="true">Đang dùng</option><option value="false">Ngừng dùng</option><option value="all">Tất cả</option>
              <option value="dm04">Có ở DM04, chưa có hồ sơ</option>
            </select></label>
          </>)}
          chon={dm04Mode ? { so: chThieu.so, boChon: chThieu.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={(!selThieu) || !!khoa(P.nvLap)} title={khoa(P.nvLap) ?? (selThieu ? 'Lập hồ sơ, điền sẵn mã và tên từ DM04' : 'Chọn một dòng ở bảng')} onClick={() => selThieu && lapTuDm04(selThieu)}>Lập hồ sơ</button>
          </> } : { so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!sel} title={sel ? 'Mở hồ sơ đang chọn' : 'Chọn một dòng ở bảng'} onClick={() => sel && void openOne(sel)}>{can(P.nvSua) ? 'Sửa' : 'Xem'}</button>
          </> }} />
        {dm04Mode
          ? <DataGrid<Dm04Row> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={thieu} columns={colsThieu} rowKey={(r) => r.code} storageKey="nhan-su-dm04-chua-ho-so" exportName="dm04-chua-co-ho-so"
              emptyText={dm04.isLoading ? 'Đang tải Danh mục nhân viên…' : 'Mọi nhân viên đang dùng ở DM04 đã có hồ sơ.'} onRowDoubleClick={(r) => can(P.nvLap) && lapTuDm04(r)} />
          : <DataGrid<Employee> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={columns} rowKey={(r) => r.id} storageKey="nhan-su-nhan-vien" exportName="ho-so-nhan-vien"
              emptyText="Chưa có hồ sơ nhân viên." onRowDoubleClick={(r) => void openOne(r)} />}
      </div>
      {/* [2026-12-24 06:20 PM khanhtd] PHASE-044 — B12: thông báo sau khi lưu không bị openOne xoá, hiện trong cửa sổ hồ sơ đang mở lại (đóng góp) */}
      {open && <NhanVienForm employee={open.employee} preset={open.preset} dm={dm.data} onClose={() => setOpen(null)} notice={notice}
        onSaved={(e, m) => { void openOne(e).then(() => setNotice(m)); }} />}
      {nhap && <NhapExcel loai={nhap} onClose={() => { setNhap(null); void list.refetch(); }} />}
    </div>
  );
}
