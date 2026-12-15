/**
 * NSU08 Phép năm (PHASE-044 B7, §9 bản mô tả nghiệp vụ): sổ phép theo năm × chi nhánh — được hưởng (cơ bản + thâm niên), tồn năm trước và hạn,
 * đã cộng, điều chỉnh, đã nghỉ, còn lại, đơn chờ; phiếu điều chỉnh phép (lập, duyệt, huỷ); chốt / mở lại phép năm.
 * Sổ phép không nhập tay: cộng / trừ sinh khi chốt công (NSU06), điều chỉnh qua phiếu có người duyệt.
 */
// [2026-12-12 06:35 PM khanhtd] PHASE-044 — B7: màn sổ phép năm, phiếu điều chỉnh, chốt năm (đóng góp)
import { useState, type ReactNode } from 'react';
import { BranchCheckList, DataGrid, ErrorBox, FilterLayout, Modal, PageHeader, errorText, useApi, useCan, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { ENTRY_KIND, ENTRY_STATUS, M, P, type DanhMuc, type EntryStatus, type LeaveBookRow, type LeaveDetail, type LeaveEntry } from '../lib';

/** Dòng sổ phép đã huỷ: mờ + gạch ngang (như bảng cũ). */
const off = (e: LeaveEntry, v: ReactNode) => (e.status === 'cancelled' ? <s style={{ opacity: 0.5 }}>{v}</s> : v);
import { ChotNamPhepForm } from './ChotNamPhepForm';
import { PhieuPhepForm } from './PhieuPhepForm';

const num = (n: number) => (n ? n.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) : '');

export function PhepNamPage() {
  const api = useApi();
  const can = useCan();
  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const [year, setYear] = useState(() => Number((dm.data?.today ?? new Date().toISOString()).slice(0, 4)));
  const [branches, setBranches] = useState('');
  const [asOf, setAsOf] = useState('');
  const [status, setStatus] = useState<EntryStatus | ''>('submitted');
  const [detail, setDetail] = useState<LeaveBookRow | null>(null);
  const [adjust, setAdjust] = useState<LeaveEntry | null | undefined>(undefined);
  const [closing, setClosing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const book = useQuery({
    queryKey: ['nhan-su', 'phep-nam', year, branches, asOf],
    queryFn: () => api.get<{ items: LeaveBookRow[]; asOf: string }>(`${M}/phep-nam`, { year, branchCodes: branches || undefined, asOf: asOf || undefined }),
  });
  const adjusts = useQuery({
    queryKey: ['nhan-su', 'phieu-phep', year, branches, status],
    queryFn: () => api.get<{ items: LeaveEntry[] }>(`${M}/phieu-phep`, { year, branchCodes: branches || undefined, status: status || undefined }),
  });
  const cols: GridColumn<LeaveBookRow>[] = [
    { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 90 },
    { key: 'employeeName', header: 'Họ tên', width: 160 },
    { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
    { key: 'entitlement', header: <span title="Phép cả năm = cơ bản (12 / 14 / 16) + thâm niên (đủ 5 năm +1)">Được hưởng</span>, width: 95, value: (r) => `${r.baseDays}${r.seniorityDays ? ` + ${r.seniorityDays}` : ''}` },
    { key: 'carryIn', header: <span title="Phép tồn năm trước chuyển sang">Tồn năm trước</span>, width: 95, value: (r) => num(r.carryIn) },
    { key: 'carryExpiresOn', header: 'Hạn tồn', type: 'date', width: 95, value: (r) => (r.carryIn ? r.carryExpiresOn ?? '' : '') },
    { key: 'accrued', header: <span title="Cộng dồn sau mỗi tháng đủ điều kiện đã chốt công">Đã cộng</span>, width: 80, value: (r) => num(r.accrued) },
    { key: 'adjust', header: <span title="Phiếu điều chỉnh đã duyệt (số dư đầu, sửa sai)">Điều chỉnh</span>, width: 85, value: (r) => num(r.adjust) },
    { key: 'used', header: <span title="Số công P ở bảng công đã chốt">Đã nghỉ</span>, width: 75, value: (r) => num(r.used) },
    { key: 'carryExpired', header: <span title="Phép tồn quá hạn chưa dùng — mất">Tồn hết hạn</span>, width: 90, value: (r) => num(r.carryExpired) },
    { key: 'remaining', header: 'Còn lại', width: 75, value: (r) => num(r.remaining) },
    { key: 'pending', header: <span title="Đơn phép năm chờ duyệt / đã duyệt chưa vào bảng công đã chốt">Đơn chưa chốt</span>, width: 95, value: (r) => num(r.pending) },
    { key: 'available', header: <span title="Còn lại − đơn chưa chốt: số ngày còn xin được">Còn xin được</span>, width: 95, value: (r) => num(r.available) },
    { key: 'carryExpiringSoon', header: <span title="Phép tồn còn, hết hạn trong 60 ngày tới">Nhắc</span>, width: 120, value: (r) => (r.carryExpiringSoon ? `Tồn ${num(r.carryLeft)} sắp hết hạn` : '') },
  ];
  const adjCols: GridColumn<LeaveEntry>[] = [
    { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 90 },
    { key: 'employeeName', header: 'Họ tên', width: 160 },
    { key: 'days', header: 'Số ngày', width: 80, value: (r) => (r.days > 0 ? `+${num(r.days)}` : num(r.days)) },
    { key: 'reason', header: 'Lý do', width: 260 },
    { key: 'status', header: 'Trạng thái', width: 100, value: (r) => ENTRY_STATUS[r.status] },
    { key: 'createdBy', header: 'Người lập', width: 140 },
    { key: 'approvedBy', header: 'Người duyệt', width: 140, value: (r) => r.approvedBy ?? '' },
  ];
  return (
    <div>
      <PageHeader title="Phép năm" code="NSU08"
        subtitle="Sổ phép tự cộng sau mỗi tháng đủ điều kiện và trừ số công P khi chốt công (NSU06). Không nhập tay số dư: số dư đầu, sửa sai lập phiếu điều chỉnh, người khác duyệt. Cuối năm chốt phép: số dư chuyển thành phép tồn, hết hạn sau quý I (cài đặt)." />
      <ErrorBox error={book.error ? errorText(book.error) : adjusts.error ? errorText(adjusts.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <FilterLayout onSearch={() => { void book.refetch(); void adjusts.refetch(); }} filters={<>
        <label>Năm <input className="input" type="number" min={2000} max={2100} value={year} onChange={(e) => setYear(Number(e.target.value))} title="Năm phép" style={{ width: 90 }} /></label>
        <BranchCheckList value={branches} onChange={setBranches} />
        <label>Tính tới ngày <input className="input" type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} title="Để trống = hôm nay (hoặc cuối năm đã qua); phép tồn quá hạn tại ngày này thì mất" /></label>
      </>}>
        <div className="card">
          <div className="catalog-toolbar">
            {can(P.pnLap) && <button type="button" className="btn btn-sm btn-primary" title="Lập phiếu điều chỉnh phép (số dư đầu, sửa sai) — chờ người khác duyệt" onClick={() => { setNotice(null); setAdjust(null); }}>+ Phiếu điều chỉnh</button>}
            {can(P.pnDuyet) && <button type="button" className="btn btn-sm" title="Chốt phép năm của một chi nhánh (chuyển phép tồn), hoặc mở lại" onClick={() => { setNotice(null); setClosing(true); }}>Chốt phép năm…</button>}
            <button type="button" className="btn btn-sm btn-nap" title="Nạp lại" onClick={() => { void book.refetch(); void adjusts.refetch(); }}>⟳ Nạp</button>
          </div>
          <DataGrid<LeaveBookRow> rows={book.data?.items ?? []} columns={cols} rowKey={(r) => r.employeeId} storageKey="nhan-su-phep-nam" exportName={`so-phep-${year}`}
            emptyText="Không có nhân viên." onRowClick={(r) => setDetail(r)} onRowDoubleClick={(r) => setDetail(r)} />
        </div>
        <div className="card">
          <div className="catalog-toolbar">
            <b>Phiếu điều chỉnh phép năm {year}</b>
            <label>Trạng thái <select className="input" value={status} onChange={(e) => setStatus(e.target.value as EntryStatus | '')} title="Lọc phiếu theo trạng thái">
              <option value="">Tất cả</option>
              {(Object.keys(ENTRY_STATUS) as EntryStatus[]).map((s) => <option key={s} value={s}>{ENTRY_STATUS[s]}</option>)}
            </select></label>
          </div>
          <DataGrid<LeaveEntry> rows={adjusts.data?.items ?? []} columns={adjCols} rowKey={(r) => r.id} storageKey="nhan-su-phieu-phep" exportName={`phieu-phep-${year}`}
            emptyText="Không có phiếu." onRowClick={(r) => setAdjust(r)} onRowDoubleClick={(r) => setAdjust(r)} />
        </div>
      </FilterLayout>
      {detail && <SoPhepNhanVien row={detail} year={year} onClose={() => setDetail(null)} />}
      {adjust !== undefined && <PhieuPhepForm key={adjust?.id ?? 'new'} entry={adjust} year={year} dm={dm.data} onClose={() => setAdjust(undefined)} onDone={(m) => setNotice(m)} />}
      {closing && <ChotNamPhepForm year={year} dm={dm.data} onClose={() => setClosing(false)} onDone={(m) => setNotice(m)} />}
    </div>
  );
}

/** Từng dòng sổ phép của một nhân viên trong năm (chỉ xem). */
function SoPhepNhanVien({ row, year, onClose }: { row: LeaveBookRow; year: number; onClose: () => void }) {
  const api = useApi();
  const q = useQuery({ queryKey: ['nhan-su', 'phep-nam', 'nv', row.employeeId, year], queryFn: () => api.get<LeaveDetail>(`${M}/phep-nam/${row.employeeId}`, { year }) });
  const d = q.data;
  return (
    <Modal title={`Sổ phép ${year} — ${row.employeeCode} ${row.employeeName}`} onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>Thoát</button>}>
      <div className="full" style={{ display: 'grid', gap: 8 }}>
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {d && <div>
          Vào làm {d.hireDate} · được hưởng {d.baseDays}{d.seniorityDays ? ` + ${d.seniorityDays} thâm niên` : ''} = {d.entitlement} ngày/năm · còn lại {num(d.remaining) || 0}
          {d.pending ? ` · đơn chưa chốt ${num(d.pending)}` : ''}{d.carryIn ? ` · tồn năm trước ${num(d.carryIn)} (hạn ${d.carryExpiresOn}, đã dùng ${num(d.carryUsed) || 0}, mất ${num(d.carryExpired) || 0})` : ''}
        </div>}
        {/* [2026-12-15 10:10 AM khanhtd] PHASE-044 — SC-UI-4 (R-VF-2): DataGrid của ui-kit thay bảng HTML thô; dòng đã huỷ gạch ngang như trước (đóng góp) */}
        <DataGrid<LeaveEntry> rows={d?.entries ?? []} rowKey={(e) => e.id} storageKey="nhan-su-phep-nam-so" exportName="so-phep-nam" footerLabel={false}
          columns={[
            { key: 'kind', header: 'Loại', value: (e) => ENTRY_KIND[e.kind], render: (e) => off(e, ENTRY_KIND[e.kind]) },
            { key: 'period', header: 'Kỳ', value: (e) => e.period ?? (e.expiresOn ? `hạn ${e.expiresOn}` : ''), render: (e) => off(e, e.period ?? (e.expiresOn ? `hạn ${e.expiresOn}` : '')) },
            { key: 'days', header: 'Số ngày', type: 'number', value: (e) => (e.kind === 'used' ? -e.days : e.days),
              render: (e) => off(e, e.kind === 'used' ? `−${num(e.days)}` : e.days > 0 ? `+${num(e.days)}` : num(e.days) || '0') },
            { key: 'status', header: 'Trạng thái', value: (e) => ENTRY_STATUS[e.status], render: (e) => off(e, ENTRY_STATUS[e.status]) },
            { key: 'reason', header: 'Ghi chú', value: (e) => `${e.reason ?? ''}${e.cancelledNote ? ` · huỷ: ${e.cancelledNote}` : ''}`,
              render: (e) => off(e, `${e.reason ?? ''}${e.cancelledNote ? ` · huỷ: ${e.cancelledNote}` : ''}`) },
          ]} />
      </div>
    </Modal>
  );
}
