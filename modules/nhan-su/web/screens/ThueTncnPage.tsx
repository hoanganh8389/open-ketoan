/**
 * NSU11 Thuế TNCN, quyết toán năm (PHASE-044 B9, §6 bản mô tả nghiệp vụ): bảng kê thuế đã khấu trừ theo tháng / quý (số liệu tờ khai,
 * đối chiếu 3335), cam kết / uỷ quyền theo năm, quyết toán năm thay nhân viên uỷ quyền. Khấu trừ hằng tháng nằm ở NSU04 / NSU10; nộp thuế ở NSU05.
 */
// [2026-12-13 07:00 PM khanhtd] PHASE-044 — B9 (S044-11): màn thuế TNCN — bảng kê, cam kết / uỷ quyền, quyết toán năm (đóng góp)
// [2026-12-16 02:19 PM khanhtd] PHASE-044 — khuôn MH11 (BIZCITY-EXTENSION §3g): ThanhDanhSach thay FilterLayout + catalog-toolbar; ba thẻ thành TheDanhSach,
//   Kỳ / Năm vào Bộ lọc, + Quyết toán năm vào nút Thêm, Nạp thành Làm mới; tóm tắt bảng kê xuống dưới bảng; mở quyết toán bằng bấm đúp (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, PageHeader, TheDanhSach, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { M, P, SETTLE_STATUS, TAX_METHOD, money, type DanhMuc, type Settlement, type TaxList, type TaxListLine, type TaxYear } from '../lib';
import { QuyetToanForm, QuyetToanLapForm } from './QuyetToanForm';
import { ThueNamForm } from './ThueNamForm';
// [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 (S044-21): thẻ Tờ khai 05/KK (đóng góp)
import { ToKhaiTab } from './ToKhaiTab';
// [2026-12-18 08:47 AM khanhtd] PHASE-044 — G16 / NT-NS-008: thẻ chứng từ khấu trừ thuế TNCN (đóng góp)
import { ChungTuTab } from './ChungTuTab';
// [2026-12-18 09:04 PM khanhtd] PHASE-044 — G18 / NT-NS-012: thẻ tờ khai quyết toán năm 05/QTT-TNCN (đóng góp)
import { QttTab } from './QttTab';
import { ViecCanLam } from './ViecCanLam';

type Tab = 'bang-ke' | 'to-khai' | 'to-khai-qtt' | 'chung-tu' | 'thue-nam' | 'quyet-toan';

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
  const [tkError, setTkError] = useState<string | null>(null);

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
  const nbKe = useNutBang();
  const nbNam = useNutBang();
  const nbQt = useNutBang();
  const blKe = useBoLoc({ period }, (v) => setPeriod(v.period), { period: today.slice(0, 7) });
  const blNam = useBoLoc({ year }, (v) => setYear(v.year), { year: Number(today.slice(0, 4)) });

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
    // [2026-12-21 09:09 AM khanhtd] PHASE-044 — cột ngày dùng kiểu date của lưới (dd/mm/yyyy, lọc theo ngày) như các màn khác (đóng góp)
    { key: 'settleDate', header: 'Ngày chứng từ', type: 'date', width: 110 },
    { key: 'status', header: 'Trạng thái', width: 110, value: (s) => SETTLE_STATUS[s.status] },
    { key: 'note', header: 'Ghi chú', width: 240, value: (s) => s.note || (s.cancelledReason ?? '') },
  ];
  const sm = list.data?.summary;
  return (
    <div>
      <PageHeader title="Thuế TNCN, tờ khai, quyết toán năm" code="NSU11"
        subtitle="Thuế khấu trừ trên bảng lương / đợt thưởng theo kỳ chi trả: cư trú HĐLĐ từ 3 tháng theo biểu lũy tiến (gộp cả tháng), không cư trú 20% không giảm trừ, HĐLĐ dưới 3 tháng 10% mỗi lần chi từ ngưỡng (có cam kết thì không khấu trừ). Bảng kê và tờ khai 05/KK-TNCN (quý) lấy bảng đã ghi sổ. Quyết toán năm thay người uỷ quyền; thiếu / thừa bù trừ vào bảng lương kỳ bù trừ." />
      {/* [2026-12-17 12:25 PM khanhtd] PHASE-044 — G14 / NT-NS-002: việc sắp hạn / quá hạn (đóng góp) */}
      <ViecCanLam kinds={['thue']} />
      <ErrorBox error={tkError ?? (err ? errorText(err) : null)} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <TheDanhSach<Tab> chon={tab} onChon={setTab} ds={[
          ['bang-ke', <span title="Thuế đã khấu trừ theo tháng / quý">Bảng kê đã khấu trừ</span>],
          ['to-khai', <span title="Tờ khai khấu trừ 05/KK-TNCN theo quý, các lần nộp">Tờ khai 05/KK</span>],
          ['to-khai-qtt', <span title="Tờ khai quyết toán thuế TNCN năm 05/QTT-TNCN (tờ khai chính), các lần nộp">Tờ khai 05/QTT</span>],
          ['chung-tu', <span title="Chứng từ khấu trừ thuế TNCN đã cấp cho người lao động">Chứng từ khấu trừ</span>],
          ['thue-nam', <span title="Cam kết, uỷ quyền theo năm">Cam kết, uỷ quyền</span>],
          ['quyet-toan', <span title="Quyết toán thuế năm">Quyết toán năm</span>],
        ]} />
        {tab === 'bang-ke' && <>
          <ThanhDanhSach lamMoi={() => void list.refetch()} bang={nbKe}
            chiNhanh={{ value: branches, onChange: setBranches }}
            boLoc={blKe.boLoc(
              <label>Kỳ <input className="input" value={blKe.nhap.period} onChange={(e) => blKe.dat('period', e.target.value.trim())} placeholder="YYYY-MM hoặc YYYY-Q1" title="Tháng YYYY-MM hoặc quý YYYY-Q1…Q4" style={{ width: 110 }} /></label>,
            )} />
          <DataGrid<TaxListLine> gon exportRef={nbKe.xuat} columnsRef={nbKe.cot} rows={list.data?.lines ?? []} columns={listCols} rowKey={(l) => `${l.employeeId}-${l.taxMethod}`} storageKey="nhan-su-bang-ke-tncn"
            exportName={`bang-ke-tncn-${period}`} emptyText="Không có bảng lương / đợt thưởng đã ghi sổ trong kỳ." />
          {sm && <div className="muted" style={{ padding: '6px 10px' }}>
            {sm.people} người có thu nhập, {sm.withheldPeople} người bị khấu trừ · Thu nhập chịu thuế {money(sm.taxableIncome)} đ · Thuế đã khấu trừ <b>{money(sm.pit)} đ</b>
            {' '}(lũy tiến {money(sm.byMethod.progressive.pit)} · không cư trú {money(sm.byMethod.non_resident.pit)} · vãng lai {money(sm.byMethod.casual.pit)})
          </div>}
          <div className="muted" style={{ padding: '6px 10px' }}>Đối chiếu: tổng thuế đã khấu trừ phải khớp số phát sinh Có 3335 từ bảng lương / đợt thưởng của kỳ.</div>
        </>}
        {tab === 'to-khai' && (dm.data?.can.allBranches
          ? <ToKhaiTab today={today} onNotice={(m) => { setTkError(null); setNotice(m); }} onError={setTkError} />
          : <div className="muted" style={{ padding: '6px 10px' }}>Tờ khai 05/KK-TNCN lập cho cả đơn vị — cần quyền với mọi chi nhánh.</div>)}
        {tab === 'to-khai-qtt' && (dm.data?.can.allBranches
          ? <QttTab today={today} onNotice={(m) => { setTkError(null); setNotice(m); }} onError={setTkError} />
          : <div className="muted" style={{ padding: '6px 10px' }}>Tờ khai 05/QTT-TNCN lập cho cả đơn vị — cần quyền với mọi chi nhánh.</div>)}
        {tab === 'chung-tu' && (dm.data?.can.allBranches
          ? <ChungTuTab today={today} onNotice={(m) => { setTkError(null); setNotice(m); }} onError={setTkError} />
          : <div className="muted" style={{ padding: '6px 10px' }}>Chứng từ khấu trừ cấp cho cả đơn vị — cần quyền với mọi chi nhánh.</div>)}
        {tab === 'thue-nam' && <>
          <ThanhDanhSach lamMoi={() => void years.refetch()} bang={nbNam}
            chiNhanh={{ value: branches, onChange: setBranches }}
            boLoc={blNam.boLoc(
              <label>Năm <input className="input" type="number" min={2000} max={2100} value={blNam.nhap.year} onChange={(e) => blNam.dat('year', Number(e.target.value))} title="Năm tính thuế" style={{ width: 90 }} /></label>,
            )} />
          <DataGrid<TaxYear> gon exportRef={nbNam.xuat} columnsRef={nbNam.cot} rows={years.data?.items ?? []} columns={yearCols} rowKey={(r) => r.employeeId} storageKey="nhan-su-thue-nam" exportName={`thue-nam-${year}`}
            emptyText="Không có nhân viên có hợp đồng trong năm." onRowDoubleClick={(r) => { if (can(P.tncnLap)) { setNotice(null); setEditing(r); } }} />
          {can(P.tncnLap) && <div className="muted" style={{ padding: '6px 10px' }}>Bấm đúp một dòng để sửa cam kết / uỷ quyền.</div>}
        </>}
        {tab === 'quyet-toan' && <>
          <ThanhDanhSach lamMoi={() => void qts.refetch()} bang={nbQt}
            them={can(P.tncnLap) && dm.data?.can.allBranches ? { chinh: { key: 'quyet-toan', label: '+ Quyết toán năm', onClick: () => { setNotice(null); setCreating(true); } }, luaChon: [] } : undefined} />
          <DataGrid<Settlement> gon exportRef={nbQt.xuat} columnsRef={nbQt.cot} rows={qts.data?.items ?? []} columns={qtCols} rowKey={(s) => s.id} storageKey="nhan-su-quyet-toan-list" exportName="quyet-toan"
            emptyText="Chưa có bản quyết toán." onRowDoubleClick={(s) => { if (dm.data?.can.allBranches) setOpen(s.id); }} />
          {!dm.data?.can.allBranches
            ? <div className="muted" style={{ padding: '6px 10px' }}>Quyết toán tính cho cả đơn vị — cần quyền với mọi chi nhánh.</div>
            : <div className="muted" style={{ padding: '6px 10px' }}>Bấm đúp một dòng để mở bản quyết toán.</div>}
        </>}
      </div>
      {editing && <ThueNamForm row={editing} year={year} onClose={() => setEditing(null)} onDone={(m) => setNotice(m)} />}
      {creating && <QuyetToanLapForm dm={dm.data} onClose={() => setCreating(false)} onCreated={(s) => { setCreating(false); setOpen(s.id); setNotice(`Đã lập quyết toán năm ${s.year}`); }} />}
      {open && <QuyetToanForm key={open} id={open} onClose={() => setOpen(null)} onChanged={(m) => setNotice(m)} />}
    </div>
  );
}
