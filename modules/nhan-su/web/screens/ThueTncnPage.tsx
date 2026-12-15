/**
 * NSU11 Thuế TNCN, quyết toán năm (PHASE-044 B9, §6 bản mô tả nghiệp vụ): bảng kê thuế đã khấu trừ theo tháng / quý (số liệu tờ khai,
 * đối chiếu 3335), cam kết / uỷ quyền theo năm, quyết toán năm thay nhân viên uỷ quyền. Khấu trừ hằng tháng nằm ở NSU04 / NSU10; nộp thuế ở NSU05.
 */
// [2026-12-13 07:00 PM khanhtd] PHASE-044 — B9 (S044-11): màn thuế TNCN — bảng kê, cam kết / uỷ quyền, quyết toán năm (đóng góp)
import { useState } from 'react';
import { BranchCheckList, DataGrid, ErrorBox, FilterLayout, PageHeader, errorText, useApi, useCan, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { M, P, SETTLE_STATUS, TAX_METHOD, money, type DanhMuc, type Settlement, type TaxList, type TaxListLine, type TaxYear } from '../lib';
import { QuyetToanForm, QuyetToanLapForm } from './QuyetToanForm';
import { ThueNamForm } from './ThueNamForm';

type Tab = 'bang-ke' | 'thue-nam' | 'quyet-toan';

export function ThueTncnPage() {
  const api = useApi();
  const can = useCan();
  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const today = dm.data?.today ?? new Date().toISOString().slice(0, 10);
  const [tab, setTab] = useState<Tab>('bang-ke');
  const [period, setPeriod] = useState(() => today.slice(0, 7));
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const [branches, setBranches] = useState('');
  const [editing, setEditing] = useState<TaxYear | null>(null);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ['nhan-su', 'bang-ke', period, branches], enabled: tab === 'bang-ke',
    queryFn: () => api.get<TaxList>(`${M}/thue-tncn/bang-ke`, { period, branchCodes: branches || undefined }),
  });
  const years = useQuery({
    queryKey: ['nhan-su', 'thue-nam', year, branches], enabled: tab === 'thue-nam',
    queryFn: () => api.get<{ items: TaxYear[] }>(`${M}/thue-nam`, { year, branchCodes: branches || undefined }),
  });
  const qts = useQuery({ queryKey: ['nhan-su', 'quyet-toan', 'list'], enabled: tab === 'quyet-toan', queryFn: () => api.get<{ items: Settlement[] }>(`${M}/quyet-toan`, { all: 'true' }) });
  const err = list.error ?? years.error ?? qts.error;

  const listCols: GridColumn<TaxListLine>[] = [
    { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 80 },
    { key: 'employeeName', header: 'Họ tên', width: 180 },
    { key: 'taxCode', header: 'MST', type: 'code', width: 110, value: (l) => l.taxCode ?? '' },
    { key: 'taxMethod', header: 'Cách khấu trừ', width: 130, value: (l) => TAX_METHOD[l.taxMethod] },
    { key: 'taxableIncome', header: 'Thu nhập chịu thuế', type: 'money', width: 130, value: (l) => l.taxableIncome },
    { key: 'deductions', header: <span title="Giảm trừ gia cảnh (mỗi tháng một lần) + BH bắt buộc">Giảm trừ</span>, type: 'money', width: 120, value: (l) => l.deductions },
    { key: 'assessable', header: 'Thu nhập tính thuế', type: 'money', width: 130, value: (l) => l.assessable },
    { key: 'pit', header: 'Thuế đã khấu trừ', type: 'money', width: 120, value: (l) => l.pit },
    { key: 'runs', header: 'Số bảng', width: 70, value: (l) => String(l.runs) },
  ];
  const yearCols: GridColumn<TaxYear>[] = [
    { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 80 },
    { key: 'employeeName', header: 'Họ tên', width: 180 },
    { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
    { key: 'taxResident', header: 'Cư trú', width: 70, value: (r) => (r.taxResident ? 'Có' : 'Không') },
    { key: 'isActive', header: 'Đang làm', width: 80, value: (r) => (r.isActive ? 'Có' : 'Đã nghỉ') },
    { key: 'commitment', header: <span title="Cam kết thu nhập dưới ngưỡng: vãng lai tạm không khấu trừ">Cam kết</span>, width: 80, value: (r) => (r.commitment ? '✓' : '') },
    { key: 'authorized', header: 'Uỷ quyền quyết toán', width: 130, value: (r) => (r.authorized ? '✓' : '') },
    { key: 'note', header: 'Ghi chú', width: 200 },
  ];
  const qtCols: GridColumn<Settlement>[] = [
    { key: 'year', header: 'Năm', type: 'code', width: 70, value: (s) => String(s.year) },
    { key: 'applyPeriod', header: 'Kỳ bù trừ', type: 'code', width: 90 },
    { key: 'settleDate', header: 'Ngày chứng từ', type: 'code', width: 110 },
    { key: 'status', header: 'Trạng thái', width: 110, value: (s) => SETTLE_STATUS[s.status] },
    { key: 'note', header: 'Ghi chú', width: 240, value: (s) => s.note || (s.cancelledReason ?? '') },
  ];
  const sm = list.data?.summary;
  return (
    <div>
      <PageHeader title="Thuế TNCN, quyết toán năm" code="NSU11"
        subtitle="Thuế khấu trừ trên bảng lương / đợt thưởng theo kỳ chi trả: cư trú HĐLĐ từ 3 tháng theo biểu lũy tiến (gộp cả tháng), không cư trú 20% không giảm trừ, HĐLĐ dưới 3 tháng 10% mỗi lần chi từ ngưỡng (có cam kết thì không khấu trừ). Bảng kê lấy bảng đã ghi sổ. Quyết toán năm thay người uỷ quyền; thiếu / thừa bù trừ vào bảng lương kỳ bù trừ." />
      <ErrorBox error={err ? errorText(err) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="catalog-toolbar" role="tablist">
        {(['bang-ke', 'thue-nam', 'quyet-toan'] as Tab[]).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={`btn btn-sm${tab === t ? ' btn-primary' : ''}`} onClick={() => setTab(t)}
            title={t === 'bang-ke' ? 'Thuế đã khấu trừ theo tháng / quý' : t === 'thue-nam' ? 'Cam kết, uỷ quyền theo năm' : 'Quyết toán thuế năm'}>
            {t === 'bang-ke' ? 'Bảng kê đã khấu trừ' : t === 'thue-nam' ? 'Cam kết, uỷ quyền' : 'Quyết toán năm'}
          </button>
        ))}
      </div>
      {tab === 'bang-ke' && <FilterLayout onSearch={() => void list.refetch()} filters={<>
        <BranchCheckList value={branches} onChange={setBranches} />
        <label>Kỳ <input className="input" value={period} onChange={(e) => setPeriod(e.target.value.trim())} placeholder="YYYY-MM hoặc YYYY-Q1" title="Tháng YYYY-MM hoặc quý YYYY-Q1…Q4" style={{ width: 110 }} /></label>
      </>}>
        <div className="card">
          {sm && <div className="catalog-toolbar"><span className="muted">
            {sm.people} người có thu nhập, {sm.withheldPeople} người bị khấu trừ · Thu nhập chịu thuế {money(sm.taxableIncome)} đ · Thuế đã khấu trừ <b>{money(sm.pit)} đ</b>
            {' '}(lũy tiến {money(sm.byMethod.progressive.pit)} · không cư trú {money(sm.byMethod.non_resident.pit)} · vãng lai {money(sm.byMethod.casual.pit)})
          </span></div>}
          <DataGrid<TaxListLine> rows={list.data?.lines ?? []} columns={listCols} rowKey={(l) => `${l.employeeId}-${l.taxMethod}`} storageKey="nhan-su-bang-ke-tncn"
            exportName={`bang-ke-tncn-${period}`} emptyText="Không có bảng lương / đợt thưởng đã ghi sổ trong kỳ." />
          <div className="muted">Đối chiếu: tổng thuế đã khấu trừ phải khớp số phát sinh Có 3335 từ bảng lương / đợt thưởng của kỳ.</div>
        </div>
      </FilterLayout>}
      {tab === 'thue-nam' && <FilterLayout onSearch={() => void years.refetch()} filters={<>
        <BranchCheckList value={branches} onChange={setBranches} />
        <label>Năm <input className="input" type="number" min={2000} max={2100} value={year} onChange={(e) => setYear(Number(e.target.value))} title="Năm tính thuế" style={{ width: 90 }} /></label>
      </>}>
        <div className="card">
          <DataGrid<TaxYear> rows={years.data?.items ?? []} columns={yearCols} rowKey={(r) => r.employeeId} storageKey="nhan-su-thue-nam" exportName={`thue-nam-${year}`}
            emptyText="Không có nhân viên có hợp đồng trong năm." onRowDoubleClick={(r) => { if (can(P.tncnLap)) { setNotice(null); setEditing(r); } }} />
          {can(P.tncnLap) && <div className="muted">Bấm đúp một dòng để sửa cam kết / uỷ quyền.</div>}
        </div>
      </FilterLayout>}
      {tab === 'quyet-toan' && <div className="card">
        <div className="catalog-toolbar">
          {can(P.tncnLap) && dm.data?.can.allBranches && <button type="button" className="btn btn-sm btn-primary" title="Lập quyết toán thuế năm cho cả đơn vị" onClick={() => { setNotice(null); setCreating(true); }}>+ Quyết toán năm</button>}
          {!dm.data?.can.allBranches && <span className="muted">Quyết toán tính cho cả đơn vị — cần quyền với mọi chi nhánh.</span>}
          <button type="button" className="btn btn-sm btn-nap" title="Nạp lại" onClick={() => void qts.refetch()}>⟳ Nạp</button>
        </div>
        <DataGrid<Settlement> rows={qts.data?.items ?? []} columns={qtCols} rowKey={(s) => s.id} storageKey="nhan-su-quyet-toan-list" exportName="quyet-toan"
          emptyText="Chưa có bản quyết toán." onRowClick={(s) => { if (dm.data?.can.allBranches) setOpen(s.id); }} />
      </div>}
      {editing && <ThueNamForm row={editing} year={year} onClose={() => setEditing(null)} onDone={(m) => setNotice(m)} />}
      {creating && <QuyetToanLapForm dm={dm.data} onClose={() => setCreating(false)} onCreated={(s) => { setCreating(false); setOpen(s.id); setNotice(`Đã lập quyết toán năm ${s.year}`); }} />}
      {open && <QuyetToanForm key={open} id={open} onClose={() => setOpen(null)} onChanged={(m) => setNotice(m)} />}
    </div>
  );
}
