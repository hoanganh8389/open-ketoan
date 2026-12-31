/**
 * NSU06 Bảng công, ca làm việc (PHASE-044 B6): danh sách bảng công theo kỳ × chi nhánh, lập bảng mới, mở bảng để chấm / chốt;
 * danh mục ca làm việc. Đơn nghỉ, làm thêm ở NSU07; bảng lương lấy công từ bảng đã chốt (NSU04).
 */
// [2026-12-12 02:20 PM khanhtd] PHASE-044 — B6 (S044-8): màn danh sách bảng công, ca làm việc (đóng góp)
import { useState } from 'react';
// [2026-12-16 02:19 PM khanhtd] PHASE-044 — khuôn MH11 (BIZCITY-EXTENSION §3g): ThanhDanhSach thay FilterLayout + catalog-toolbar; Kỳ vào Bộ lọc, Lập bảng công vào Thêm, Xem / Chấm vào thanh "Đã chọn N";
//   Ca làm việc có thanh riêng (+ Ca vào Thêm); bảng gọn (đóng góp)
// [2026-12-16 10:58 PM khanhtd] PHASE-044 — nhập Excel: nút Nhập Excel mở trình nhập 4 bước của ui-kit (§3h) (đóng góp)
import { DataGrid, ErrorBox, NhapExcel, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useKhoaQuyen, useChonDong, useNutBang, useQuery, type GridColumn, type ImportKind } from '@ketoan/ui-kit';
import { M, P, TS_STATUS, WEEKDAY, type DanhMuc, type Shift, type Timesheet } from '../lib';
import { nhapNgayCong } from '../nhap-excel';
import { CaForm } from './CaForm';
// [2026-12-24 10:30 AM khanhtd] PHASE-044 — B12 / NT-NS-018: thẻ Chấm công từ POS (đóng góp)
import { ChamCongPosCard } from './ChamCongPosCard';
import { ChamCongForm, type CongMode } from './ChamCongForm';

export function ChamCongPage() {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 09:38 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const [branches, setBranches] = useState('');
  const [period, setPeriod] = useState('');
  const [mode, setMode] = useState<CongMode | null>(null);
  const [shift, setShift] = useState<Shift | null | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const [nhap, setNhap] = useState<ImportKind | null>(null);

  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const list = useQuery({
    queryKey: ['nhan-su', 'bang-cong', branches, period],
    queryFn: () => api.get<{ items: Timesheet[] }>(`${M}/bang-cong`, { branchCodes: branches || undefined, period: period || undefined }),
  });
  const shifts = useQuery({ queryKey: ['nhan-su', 'ca'], queryFn: () => api.get<{ items: Shift[] }>(`${M}/ca`) });
  const rows = list.data?.items ?? [];
  const nb = useNutBang();
  const nbCa = useNutBang();
  const ch = useChonDong(rows, (t) => t.id);
  const sel = ch.so === 1 ? ch.daChon[0]! : null;
  const bl = useBoLoc({ period }, (v) => { setPeriod(v.period); ch.boChon(); }, { period: '' });
  const columns: GridColumn<Timesheet>[] = [
    ch.cot,
    { key: 'period', header: <span title="Kỳ công">Kỳ</span>, type: 'code', width: 90 },
    { key: 'branchCode', header: <span title="Chi nhánh">CN</span>, type: 'code', width: 80 },
    { key: 'standardDays', header: <span title="Công chuẩn">Công chuẩn</span>, type: 'number', width: 100, value: (t) => String(t.standardDays) },
    { key: 'weeklyOff', header: <span title="Ngày nghỉ hằng tuần">Nghỉ tuần</span>, width: 110, value: (t) => t.weeklyOff.map((w) => WEEKDAY[w]).join(', ') },
    { key: 'holidays', header: <span title="Ngày lễ trong kỳ">Ngày lễ</span>, width: 140, value: (t) => t.holidays.map((d) => Number(d.slice(8))).join(', ') },
    { key: 'status', header: <span title="Trạng thái">Trạng thái</span>, width: 120, value: (t) => TS_STATUS[t.status] },
    { key: 'closedBy', header: <span title="Người chốt công lần cuối">Người chốt</span>, width: 140, value: (t) => t.closedBy ?? '' },
  ];
  const shiftCols: GridColumn<Shift>[] = [
    { key: 'code', header: 'Mã ca', type: 'code', width: 100 },
    { key: 'name', header: 'Tên ca', width: 180 },
    { key: 'time', header: <span title="Giờ vào – ra">Giờ</span>, width: 120, value: (s) => `${s.startTime}–${s.endTime}` },
    { key: 'breakMinutes', header: <span title="Nghỉ giữa ca (phút)">Nghỉ</span>, type: 'number', width: 70, value: (s) => String(s.breakMinutes) },
    { key: 'workHours', header: <span title="Giờ làm của ca">Giờ làm</span>, type: 'number', width: 80, value: (s) => String(s.workHours) },
    { key: 'nightHours', header: <span title="Giờ đêm của ca">Giờ đêm</span>, type: 'number', width: 80, value: (s) => String(s.nightHours) },
    { key: 'isActive', header: 'Dùng', width: 70, value: (s) => (s.isActive ? 'Có' : 'Ngừng') },
  ];
  return (
    <div>
      <PageHeader title="Bảng công, ca làm việc" code="NSU06"
        subtitle="Lập bảng công một kỳ cho một chi nhánh, chấm từng ngày (mã công, nửa ngày, làm thêm, giờ đêm), chốt công. Bảng lương lấy công từ bảng đã chốt. Đơn nghỉ, làm thêm ở NSU07." />
      <ErrorBox error={list.error ? errorText(list.error) : shifts.error ? errorText(shifts.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach lamMoi={() => void list.refetch()} bang={nb}
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={{ quyen: P.ccLap, chinh: { key: 'lap', label: 'Lập bảng công', onClick: () => { setNotice(null); setMode({ kind: 'new' }); } }, luaChon: [] }}
          boLoc={bl.boLoc(
            <label>Kỳ <input className="input" type="month" value={bl.nhap.period} onChange={(e) => bl.dat('period', e.target.value)} title="Lọc theo kỳ công" /></label>,
          )}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!sel} title={sel ? 'Mở bảng công đang chọn' : 'Chọn một dòng ở bảng'} onClick={() => sel && setMode({ kind: 'open', id: sel.id })}>Xem / Chấm</button>
            <button type="button" className="btn btn-sm" disabled={(!sel || sel.status !== 'open') || !!khoa(P.ccLap)} title={khoa(P.ccLap) ?? (!sel ? 'Chọn một bảng công' : sel.status !== 'open' ? 'Bảng công đã chốt / huỷ — mở lại rồi nhập' : 'Nhập ngày công từ Excel vào bảng đang chọn (tệp mẫu có sẵn ngày công hiện tại)')} onClick={() => sel && setNhap(nhapNgayCong(api, sel, '/app/nhan-su/cham-cong'))}>Nhập Excel</button>
          </> }} />
        <DataGrid<Timesheet> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={columns} rowKey={(t) => t.id} storageKey="nhan-su-bang-cong" exportName="bang-cong"
          emptyText="Chưa có bảng công — kỳ không có bảng công thì bảng lương nhập công tay." onRowDoubleClick={(t) => setMode({ kind: 'open', id: t.id })} />
      </div>
      <div className="card" style={{ marginTop: 12 }}>
        <div className="card-body" style={{ paddingBottom: 0 }}><b>Ca làm việc</b></div>
        <ThanhDanhSach thayDauTrang={false} lamMoi={() => void shifts.refetch()} bang={nbCa}
          them={{ quyen: P.ccLap, chinh: { key: 'ca', label: 'Ca', onClick: () => setShift(null) }, luaChon: [] }} />
        <DataGrid<Shift> gon exportRef={nbCa.xuat} columnsRef={nbCa.cot} rows={shifts.data?.items ?? []} columns={shiftCols} rowKey={(s) => s.id} storageKey="nhan-su-ca" exportName="ca-lam-viec"
          emptyText="Chưa khai ca — chấm công không bắt buộc xếp ca." onRowDoubleClick={(s) => can(P.ccLap) && setShift(s)} />
      </div>
      {can(P.ccXem) && <ChamCongPosCard onNotice={setNotice} />}
      {mode && <ChamCongForm key={mode.kind === 'open' ? mode.id : 'new'} mode={mode} dm={dm.data} onClose={() => setMode(null)} onChanged={(m) => setNotice(m)}
        onOpen={(id) => setMode({ kind: 'open', id })} />}
      {nhap && <NhapExcel loai={nhap} onClose={() => { setNhap(null); void list.refetch(); }} />}
      {shift !== undefined && <CaForm shift={shift} onClose={() => setShift(undefined)} onDone={(m) => setNotice(m)} />}
    </div>
  );
}
